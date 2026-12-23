import fs from 'fs';
import path from 'path';

export interface CountryMeta {
  code: string;
  name: string;
  flag: string;
  flightTimeStandard: string;
  flightTimeAirstrip: string;
  order: number;
}

export const COUNTRY_META: Record<string, CountryMeta> = {
  mex: { code: 'mex', name: 'Mexico', flag: '🇲🇽', flightTimeStandard: '26m', flightTimeAirstrip: '18m', order: 1 },
  cay: { code: 'cay', name: 'Cayman Islands', flag: '🇰🇾', flightTimeStandard: '35m', flightTimeAirstrip: '25m', order: 2 },
  can: { code: 'can', name: 'Canada', flag: '🇨🇦', flightTimeStandard: '41m', flightTimeAirstrip: '29m', order: 3 },
  haw: { code: 'haw', name: 'Hawaii', flag: '🇺🇸', flightTimeStandard: '2h 14m', flightTimeAirstrip: '1h 34m', order: 4 },
  uni: { code: 'uni', name: 'United Kingdom', flag: '🇬🇧', flightTimeStandard: '2h 39m', flightTimeAirstrip: '1h 51m', order: 5 },
  arg: { code: 'arg', name: 'Argentina', flag: '🇦🇷', flightTimeStandard: '2h 47m', flightTimeAirstrip: '1h 57m', order: 6 },
  swi: { code: 'swi', name: 'Switzerland', flag: '🇨🇭', flightTimeStandard: '2h 55m', flightTimeAirstrip: '2h 03m', order: 7 },
  jap: { code: 'jap', name: 'Japan', flag: '🇯🇵', flightTimeStandard: '3h 45m', flightTimeAirstrip: '2h 38m', order: 8 },
  chi: { code: 'chi', name: 'China', flag: '🇨🇳', flightTimeStandard: '4h 02m', flightTimeAirstrip: '2h 49m', order: 9 },
  uae: { code: 'uae', name: 'UAE', flag: '🇦🇪', flightTimeStandard: '4h 31m', flightTimeAirstrip: '3h 10m', order: 10 },
  sou: { code: 'sou', name: 'South Africa', flag: '🇿🇦', flightTimeStandard: '4h 57m', flightTimeAirstrip: '3h 28m', order: 11 },
};

interface StoredHourBucket {
  stock: number;
  minStock: number;
  maxStock: number;
  purchased: number;
  restocked: number;
  restockEvent: boolean;
  samples: number;
}

interface StoredRestockEvent {
  timestamp: number;
  fromStock: number;
  toStock: number;
  added: number;
}

interface StoredItemRecord {
  itemId: number;
  name: string;
  countryCode: string;
  cost: number;
  lastQuantity: number;
  maxStockObserved: number;
  lastUpdatedAt: number;
  lastRestockedTimestamp: number | null;
  lastSeenInStockTimestamp: number | null;
  lastCountryUpdateSec: number;
  hours: Record<string, StoredHourBucket>; // keyed by hourKey 'YYYY-MM-DDTHH' (UTC)
  restockEvents: StoredRestockEvent[];
}

interface StoredAbroadDb {
  version: number;
  recordingStartedAt: number;
  lastPolledAt: number;
  items: Record<string, StoredItemRecord>; // keyed by `${countryCode}:${itemId}`
}

interface TornItemCatalogEntry {
  name: string;
  type: string;
  market_value: number;
}

const YATA_EXPORT_URL = 'https://yata.yt/api/v1/travel/export/';
const PROMBOT_EXPORT_URL = 'https://api.prombot.co.uk/api/travel';
const POLL_INTERVAL_MS = 5 * 60 * 1000; // Poll live stock every 5 minutes
const MARKET_CACHE_TTL_MS = 30 * 60 * 1000; // Refresh Torn market prices every 30 minutes
const HOURS_TO_KEEP = 168; // 7 days * 24 hours
const MAX_RESTOCK_EVENTS = 25;

type TravelExportPayload = {
  stocks?: Record<
    string,
    {
      update?: number;
      stocks?: Array<{ id: number; name: string; quantity: number; cost: number }>;
    }
  >;
};

const STOCK_PROVIDERS: Array<{ name: string; url: string; timeoutMs: number }> = [
  { name: 'YATA Live Foreign Stock Export', url: YATA_EXPORT_URL, timeoutMs: 8000 },
  { name: 'Prometheus (Prombot) Live Foreign Stock', url: PROMBOT_EXPORT_URL, timeoutMs: 12000 },
];

let dbPath = '';
let dbCache: StoredAbroadDb | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let inFlightPoll: Promise<{ ok: boolean; error?: string }> | null = null;
let lastPollError: string | null = null;
let lastActiveSource = 'YATA Live Foreign Stock Export';
let nextPollAt = 0;

let marketCatalog: Record<number, TornItemCatalogEntry> = {};
let marketCatalogUpdatedAt: number | null = null;
let isFetchingMarket = false;

const pad2 = (n: number) => String(n).padStart(2, '0');

function getHourKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}`;
}

function getHourStartMs(timestampMs: number): number {
  const d = new Date(timestampMs);
  d.setUTCMinutes(0, 0, 0);
  return d.getTime();
}

function formatHourLabel(timestampMs: number): string {
  const d = new Date(timestampMs);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${pad2(d.getUTCHours())}:00`;
}

function inferCategory(name: string, tornType?: string): string {
  if (tornType) {
    const t = tornType.trim();
    if (t === 'Primary' || t === 'Secondary' || t === 'Melee') return 'Weapon';
    if (t === 'Defensive') return 'Armor';
    if (t === 'Medical') return 'Medical';
    if (t === 'Drug' || t === 'Plushie' || t === 'Flower' || t === 'Temporary' || t === 'Alcohol' || t === 'Candy' || t === 'Supply Pack') {
      return t;
    }
    if (t === 'Other') return 'Other';
    return t;
  }

  const lower = name.toLowerCase();
  if (lower.includes('plushie')) return 'Plushie';
  if (['xanax', 'ecstasy', 'cannabis', 'ketamine', 'lsd', 'opium', 'pcp', 'shrooms', 'speed', 'vicodin', 'love juice'].some((k) => lower.includes(k))) {
    return 'Drug';
  }
  if (
    ['dahlia', 'orchid', 'crocus', 'heather', 'ceibo', 'edelweiss', 'cherry blossom', 'peony', 'tribulus', 'african violet', 'flower', 'lotus'].some((k) =>
      lower.includes(k)
    )
  ) {
    return 'Flower';
  }
  if (['grenade', 'tear gas', 'claymore', 'smoke', 'flash', 'molotov', 'pepper spray', 'he ', 'brick', 'snowball'].some((k) => lower.includes(k))) {
    return 'Temporary';
  }
  if (['vest', 'helmet', 'pants', 'boots', 'gloves', 'jacket', 'armor', 'kevlar', 'coat'].some((k) => lower.includes(k))) {
    return 'Armor';
  }
  if (
    [
      'ak-47',
      'm4a',
      'armalite',
      'rifle',
      'pistol',
      'sword',
      'knife',
      'axe',
      'minigun',
      'uzi',
      'mp5',
      'shotgun',
      'tavor',
      'harpoon',
      'cutlass',
      'eagle',
      'm249',
      'sl8',
      '1911',
      'derringer',
      'flare gun',
      'claws',
      'whip',
      'katana',
      'nunchaku',
      'sniper',
      'sig ',
      'glock',
      'magnum',
      'bat',
      'spear',
      'mac-10',
      'p90',
      'enfield',
      'steyr',
      'benelli',
      'bushmaster',
      'bt mp9',
    ].some((k) => lower.includes(k))
  ) {
    return 'Weapon';
  }
  if (['tequila', 'sake', 'vodka', 'beer', 'wine', 'rum', 'whiskey', 'champagne', 'absinthe', 'bottle of'].some((k) => lower.includes(k))) {
    return 'Alcohol';
  }
  return 'Other';
}

function loadDb(): StoredAbroadDb {
  if (dbCache) return dbCache;
  try {
    if (dbPath && fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 2 && parsed.items && typeof parsed.items === 'object') {
        const validDb = parsed as StoredAbroadDb;
        dbCache = validDb;
        return validDb;
      }
    }
  } catch (err) {
    console.error('[AbroadStock] Failed to load history DB:', err);
  }

  dbCache = {
    version: 2,
    recordingStartedAt: Date.now(),
    lastPolledAt: 0,
    items: {},
  };
  return dbCache;
}

function saveDb(db: StoredAbroadDb) {
  if (!dbPath) return;
  try {
    fs.writeFileSync(dbPath, JSON.stringify(db), 'utf-8');
  } catch (err) {
    console.error('[AbroadStock] Failed to save history DB:', err);
  }
}

function pruneOldHours(hours: Record<string, StoredHourBucket>, nowMs: number) {
  const cutoffMs = getHourStartMs(nowMs) - (HOURS_TO_KEEP - 1) * 3600 * 1000;
  const cutoffKey = getHourKey(cutoffMs);
  for (const key of Object.keys(hours)) {
    if (key < cutoffKey) {
      delete hours[key];
    }
  }
}

async function fetchForeignStockFromProviders(): Promise<{
  payload: TravelExportPayload;
  sourceName: string;
}> {
  const failures: string[] = [];

  for (const provider of STOCK_PROVIDERS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), provider.timeoutMs);

    try {
      const res = await fetch(provider.url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SargusScouter/2.5 (+https://torn.com)',
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const payload = (await res.json()) as TravelExportPayload;
      if (!payload?.stocks || typeof payload.stocks !== 'object') {
        throw new Error('Unexpected travel export response format');
      }

      return { payload, sourceName: provider.name };
    } catch (err: any) {
      const reason =
        err?.name === 'AbortError'
          ? `timed out after ${Math.round(provider.timeoutMs / 1000)}s`
          : err?.message || 'request failed';
      failures.push(`${provider.name}: ${reason}`);
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error(failures.join(' | ') || 'All abroad stock providers failed');
}

export async function pollYataAbroadStock(force = false): Promise<{ ok: boolean; error?: string }> {
  if (inFlightPoll) return inFlightPoll;

  const db = loadDb();
  if (!force && db.lastPolledAt && Date.now() - db.lastPolledAt < 60 * 1000) {
    return { ok: true };
  }

  inFlightPoll = (async () => {
    try {
      const { payload, sourceName } = await fetchForeignStockFromProviders();
      if (!payload?.stocks || typeof payload.stocks !== 'object') {
        throw new Error('Unexpected travel export response format');
      }

    const nowMs = Date.now();
    const hourKey = getHourKey(nowMs);
    let updatedCount = 0;

    for (const [countryCode, countryData] of Object.entries(payload.stocks)) {
      if (!COUNTRY_META[countryCode] || !Array.isArray(countryData?.stocks)) continue;
      const countryUpdateSec = Number(countryData.update) || Math.floor(nowMs / 1000);
      const countryUpdateMs = countryUpdateSec * 1000;

      for (const stockItem of countryData.stocks) {
        const itemId = Number(stockItem.id);
        const qty = Math.max(0, Number(stockItem.quantity) || 0);
        const cost = Math.max(0, Number(stockItem.cost) || 0);
        if (!itemId || !stockItem.name) continue;

        const key = `${countryCode}:${itemId}`;
        const existing = db.items[key];

        if (!existing) {
          db.items[key] = {
            itemId,
            name: stockItem.name,
            countryCode,
            cost,
            lastQuantity: qty,
            maxStockObserved: qty,
            lastUpdatedAt: countryUpdateMs,
            lastRestockedTimestamp: qty > 0 ? countryUpdateMs : null,
            lastSeenInStockTimestamp: qty > 0 ? countryUpdateMs : null,
            lastCountryUpdateSec: countryUpdateSec,
            hours: {
              [hourKey]: {
                stock: qty,
                minStock: qty,
                maxStock: qty,
                purchased: 0,
                restocked: 0,
                restockEvent: false,
                samples: 1,
              },
            },
            restockEvents: [],
          };
          updatedCount++;
          continue;
        }

        // Only compute delta if YATA has a newer report for this country (or first sample in this hour)
        const isNewReport = countryUpdateSec > (existing.lastCountryUpdateSec || 0);
        const prevQty = existing.lastQuantity;
        const delta = isNewReport ? qty - prevQty : 0;

        existing.name = stockItem.name;
        existing.cost = cost;
        existing.lastQuantity = qty;
        existing.maxStockObserved = Math.max(existing.maxStockObserved || 0, qty);
        existing.lastUpdatedAt = Math.max(existing.lastUpdatedAt || 0, countryUpdateMs);
        if (qty > 0) {
          existing.lastSeenInStockTimestamp = Math.max(existing.lastSeenInStockTimestamp || 0, countryUpdateMs);
        }
        if (isNewReport) {
          existing.lastCountryUpdateSec = countryUpdateSec;
        }

        const bucket = existing.hours[hourKey];
        if (!bucket) {
          existing.hours[hourKey] = {
            stock: qty,
            minStock: qty,
            maxStock: qty,
            purchased: delta < 0 ? Math.abs(delta) : 0,
            restocked: delta > 0 ? delta : 0,
            restockEvent: delta > 0,
            samples: 1,
          };
        } else {
          bucket.stock = qty;
          bucket.minStock = Math.min(bucket.minStock, qty);
          bucket.maxStock = Math.max(bucket.maxStock, qty);
          bucket.samples += 1;
          if (delta < 0) {
            bucket.purchased += Math.abs(delta);
          } else if (delta > 0) {
            bucket.restocked += delta;
            bucket.restockEvent = true;
          }
        }

        if (delta > 0) {
          existing.lastRestockedTimestamp = countryUpdateMs;
          existing.restockEvents.unshift({
            timestamp: countryUpdateMs,
            fromStock: prevQty,
            toStock: qty,
            added: delta,
          });
          if (existing.restockEvents.length > MAX_RESTOCK_EVENTS) {
            existing.restockEvents = existing.restockEvents.slice(0, MAX_RESTOCK_EVENTS);
          }
        }

        pruneOldHours(existing.hours, nowMs);
        updatedCount++;
      }
    }

      if (!db.recordingStartedAt) {
        db.recordingStartedAt = nowMs;
      }
      db.lastPolledAt = nowMs;
      nextPollAt = nowMs + POLL_INTERVAL_MS;
      lastPollError = null;
      lastActiveSource = sourceName;
      saveDb(db);

      console.log(`[AbroadStock] Synced ${updatedCount} live items across ${Object.keys(COUNTRY_META).length} countries from ${sourceName}.`);
      return { ok: true };
    } catch (err: any) {
      lastPollError = err?.message || 'Failed to sync foreign stock feeds';
      console.warn('[AbroadStock] Poll error:', lastPollError);
      nextPollAt = Date.now() + 60 * 1000;
      return { ok: false, error: lastPollError ?? undefined };
    } finally {
      inFlightPoll = null;
    }
  })();

  return inFlightPoll;
}

export async function refreshTornMarketPrices(apiKey?: string): Promise<void> {
  if (!apiKey || isFetchingMarket) return;
  if (marketCatalogUpdatedAt && Date.now() - marketCatalogUpdatedAt < MARKET_CACHE_TTL_MS && Object.keys(marketCatalog).length > 0) {
    return;
  }

  isFetchingMarket = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(`https://api.torn.com/torn/?selections=items&key=${encodeURIComponent(apiKey)}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'SargusScouter/2.5 (+https://torn.com)',
        Accept: 'application/json',
      },
    });
    clearTimeout(timeout);
    const data = (await res.json()) as any;
    if (!data?.error && data?.items && typeof data.items === 'object') {
      const nextCatalog: Record<number, TornItemCatalogEntry> = {};
      for (const [idStr, item] of Object.entries<any>(data.items)) {
        const id = Number(idStr);
        if (!id || !item) continue;
        nextCatalog[id] = {
          name: item.name || '',
          type: item.type || '',
          market_value: Number(item.market_value) || 0,
        };
      }
      marketCatalog = nextCatalog;
      marketCatalogUpdatedAt = Date.now();
      console.log(`[AbroadStock] Refreshed ${Object.keys(nextCatalog).length} Torn City market values.`);
    }
  } catch (err: any) {
    clearTimeout(timeout);
    console.warn('[AbroadStock] Failed to fetch Torn market prices:', err?.message || err);
  } finally {
    isFetchingMarket = false;
  }
}

export function initAbroadStockService(dataDir: string, initialApiKey?: string) {
  dbPath = path.join(dataDir, 'abroad_stock_history.json');
  loadDb();

  // Trigger initial live poll immediately on startup
  pollYataAbroadStock(true);
  if (initialApiKey) {
    refreshTornMarketPrices(initialApiKey);
  }

  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    pollYataAbroadStock(false);
  }, POLL_INTERVAL_MS);
}

export function buildAbroadStockResponse() {
  const db = loadDb();
  const nowMs = Date.now();
  const currentHourStart = getHourStartMs(nowMs);

  // Build canonical 168 hourly slots (oldest -> newest)
  const timelineSlots: Array<{ hourKey: string; timestamp: number; hourLabel: string }> = [];
  for (let i = HOURS_TO_KEEP - 1; i >= 0; i--) {
    const ts = currentHourStart - i * 3600 * 1000;
    timelineSlots.push({
      hourKey: getHourKey(ts),
      timestamp: ts,
      hourLabel: formatHourLabel(ts),
    });
  }

  const categorySet = new Set<string>();
  const countryStats = new Map<string, { total: number; inStock: number; updatedAt: number }>();

  const items = Object.entries(db.items)
    .filter(([, rec]) => Boolean(COUNTRY_META[rec.countryCode]))
    .map(([key, rec]) => {
      const cMeta = COUNTRY_META[rec.countryCode];
      const marketInfo = marketCatalog[rec.itemId];
      const category = inferCategory(rec.name, marketInfo?.type);
      categorySet.add(category);

      const cs = countryStats.get(rec.countryCode) || { total: 0, inStock: 0, updatedAt: 0 };
      cs.total += 1;
      if (rec.lastQuantity > 0) cs.inStock += 1;
      cs.updatedAt = Math.max(cs.updatedAt, rec.lastUpdatedAt || 0);
      countryStats.set(rec.countryCode, cs);

      const marketPrice = marketInfo && marketInfo.market_value > 0 ? marketInfo.market_value : null;
      const profit = marketPrice !== null ? marketPrice - rec.cost : null;
      const roi = profit !== null && rec.cost > 0 ? Number(((profit / rec.cost) * 100).toFixed(1)) : null;

      let totalPurchased7d = 0;
      let totalRestocked7d = 0;
      let restockCount7d = 0;
      let recordedHours = 0;
      let peakBuyingHour: string | null = null;
      let peakBuyingAmount = 0;

      const history = timelineSlots.map((slot) => {
        const b = rec.hours[slot.hourKey];
        if (!b) {
          return {
            hourKey: slot.hourKey,
            timestamp: slot.timestamp,
            hourLabel: slot.hourLabel,
            stock: null,
            minStock: null,
            maxStock: null,
            purchased: 0,
            restocked: 0,
            restockEvent: false,
            samples: 0,
            recorded: false,
          };
        }

        recordedHours += 1;
        totalPurchased7d += b.purchased || 0;
        totalRestocked7d += b.restocked || 0;
        if (b.restockEvent) restockCount7d += 1;
        if ((b.purchased || 0) > peakBuyingAmount) {
          peakBuyingAmount = b.purchased;
          peakBuyingHour = slot.hourLabel;
        }

        return {
          hourKey: slot.hourKey,
          timestamp: slot.timestamp,
          hourLabel: slot.hourLabel,
          stock: b.stock,
          minStock: b.minStock,
          maxStock: b.maxStock,
          purchased: b.purchased || 0,
          restocked: b.restocked || 0,
          restockEvent: Boolean(b.restockEvent),
          samples: b.samples || 0,
          recorded: true,
        };
      });

      return {
        key,
        itemId: rec.itemId,
        name: rec.name,
        category,
        countryCode: rec.countryCode,
        country: cMeta.name,
        countryFlag: cMeta.flag,
        flightTimeStandard: cMeta.flightTimeStandard,
        flightTimeAirstrip: cMeta.flightTimeAirstrip,
        cost: rec.cost,
        marketPrice,
        profit,
        roi,
        currentStock: rec.lastQuantity,
        maxStockObserved: rec.maxStockObserved || rec.lastQuantity,
        countryUpdatedAt: rec.lastUpdatedAt || db.lastPolledAt,
        lastRestockedTimestamp: rec.lastRestockedTimestamp,
        lastSeenInStockTimestamp: rec.lastSeenInStockTimestamp,
        totalPurchased7d,
        totalRestocked7d,
        restockCount7d,
        recordedHours,
        peakBuyingHour,
        peakBuyingAmount,
        restockEvents: rec.restockEvents || [],
        history,
      };
    })
    .sort((a, b) => {
      const orderDiff = (COUNTRY_META[a.countryCode]?.order || 99) - (COUNTRY_META[b.countryCode]?.order || 99);
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name);
    });

  const countries = Object.values(COUNTRY_META)
    .sort((a, b) => a.order - b.order)
    .map((c) => {
      const s = countryStats.get(c.code) || { total: 0, inStock: 0, updatedAt: 0 };
      return {
        code: c.code,
        name: c.name,
        flag: c.flag,
        flightTimeStandard: c.flightTimeStandard,
        flightTimeAirstrip: c.flightTimeAirstrip,
        totalItems: s.total,
        inStockItems: s.inStock,
        updatedAt: s.updatedAt,
      };
    });

  const categories = Array.from(categorySet).sort((a, b) => a.localeCompare(b));
  const totalInStock = items.filter((i) => i.currentStock > 0).length;
  const recordedHoursSpan = items.reduce((max, i) => Math.max(max, i.recordedHours), 0);

  return {
    items,
    countries,
    categories,
    meta: {
      source: lastActiveSource,
      lastPolledAt: db.lastPolledAt,
      nextPollAt: nextPollAt || db.lastPolledAt + POLL_INTERVAL_MS,
      pollIntervalSec: Math.round(POLL_INTERVAL_MS / 1000),
      marketPricesLoaded: Object.keys(marketCatalog).length > 0,
      marketPricesUpdatedAt: marketCatalogUpdatedAt,
      totalItems: items.length,
      totalInStock,
      recordedHoursSpan,
      recordingStartedAt: db.recordingStartedAt,
      historyError: lastPollError,
    },
  };
}
