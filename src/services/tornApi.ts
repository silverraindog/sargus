import { AttackHistoryItem, BattleStats, FactionChainInfo, InactiveTarget, PlayerBars, PlayerCooldowns, PlayerProfile, PlayerTravel } from '../types/torn';
import { calculateDaysOffline, calculateFFScouterEstimate, calculatePlayerXpProgress, extractTargetCountry } from '../utils/ffscouter';
import { getInactivePresets } from '../data/inactivePresets';
import { safeFetchJson } from '../utils/apiClient';

const STORAGE_KEY_NAME = 'sargus_api_key';

export function getStoredApiKey(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(STORAGE_KEY_NAME) || '';
}

export function setStoredApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY_NAME, key.trim());
}

export function clearStoredApiKey(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY_NAME);
}

/**
 * Fetches the authenticated user's profile and battle stats using their official Torn API key.
 */
export async function fetchSelfProfile(apiKey: string, force = false): Promise<{ profile: PlayerProfile | null; battleStats: BattleStats | null; error?: string }> {
  if (!apiKey || !apiKey.trim()) {
    return {
      profile: null,
      battleStats: null,
      error: 'No API Key set. Please enter your Torn API Key to fetch your live player name, level, and battle stats.',
    };
  }

  try {
    const query = `key=${encodeURIComponent(apiKey.trim())}${force ? '&force=1' : ''}`;
    const result = await safeFetchJson<any>(`/api/torn/user?${query}`);
    
    if (!result.ok || !result.data) {
      return {
        profile: null,
        battleStats: null,
        error: result.error || 'Failed to connect to Torn API. Please check your key.',
      };
    }

    const data = result.data;
    if (data.error) {
      const msg = typeof data.error === 'string' ? data.error : (data.error.error || 'Invalid API Key or Torn API Error');
      return {
        profile: null,
        battleStats: null,
        error: msg,
      };
    }

    const battleStats: BattleStats = {
      strength: data.strength || 15000,
      defense: data.defense || 15000,
      speed: data.speed || 15000,
      dexterity: data.dexterity || 15000,
      total: (data.strength || 15000) + (data.defense || 15000) + (data.speed || 15000) + (data.dexterity || 15000),
    };

    // Calculate XP progress from profile basic and stats
    const xpStats = calculatePlayerXpProgress(data.level || 1, data.personalstats, data);

    const bars: PlayerBars | undefined =
      data.energy || data.nerve || data.happy || data.life || data.chain
        ? {
            energy: data.energy,
            nerve: data.nerve,
            happy: data.happy,
            life: data.life,
            chain: data.chain,
          }
        : undefined;

    const cooldowns: PlayerCooldowns | undefined = data.cooldowns
      ? {
          drug: Number(data.cooldowns.drug) || 0,
          medical: Number(data.cooldowns.medical) || 0,
          booster: Number(data.cooldowns.booster) || 0,
        }
      : undefined;

    const travel: PlayerTravel | undefined = data.travel
      ? {
          destination: data.travel.destination || 'Torn',
          timestamp: Number(data.travel.timestamp) || 0,
          departed: Number(data.travel.departed) || 0,
          time_left: Number(data.travel.time_left) || 0,
          method: data.travel.method,
        }
      : undefined;

    const profile: PlayerProfile = {
      player_id: data.player_id || 0,
      name: data.name || (data.player_id ? `TornUser_${data.player_id}` : 'Torn Player'),
      level: data.level || 1,
      gender: data.gender || 'Unknown',
      age: data.age || 1,
      rank: data.rank || 'Citizen',
      faction: data.faction,
      last_action: data.last_action || { status: 'Online', timestamp: Math.floor(Date.now() / 1000), relative: 'Online' },
      status: data.status || { description: 'Okay', details: '', state: 'Okay', until: 0 },
      battleStats,
      personalstats: data.personalstats,
      currentXp: xpStats.currentXp,
      xpRequired: xpStats.xpRequired,
      levelProgress: xpStats.levelProgress,
      current_xp: xpStats.currentXp,
      next_level_xp: xpStats.xpRequired,
      xp_required: xpStats.xpRequired,
      bars,
      cooldowns,
      travel,
      telemetryUpdatedAt: data._fetchedAt || Date.now(),
      telemetryRestricted: Boolean(data._telemetryRestricted),
    };

    return { profile, battleStats };
  } catch (err: any) {
    console.warn('API Key validation error:', err.message);
    return {
      profile: null,
      battleStats: null,
      error: err.message || 'Failed to connect to Torn API. Please check your key.',
    };
  }
}

/**
 * Scans a given Faction ID for members and processes their offline status and FFScouter estimate.
 */
export async function scanFactionMembers(
  factionId: number,
  apiKey: string,
  playerStats: BattleStats
): Promise<InactiveTarget[]> {
  try {
    const result = await safeFetchJson<any>(`/api/torn/faction/${factionId}?key=${encodeURIComponent(apiKey)}`);
    if (!result.ok || !result.data) {
      throw new Error(result.error || 'Failed to scan faction');
    }
    const data = result.data;

    if (data.error || !data.members) {
      throw new Error(data.error || 'No members found in faction');
    }

    const membersMap = data.members;
    const memberIds = Object.keys(membersMap);

    const targets: InactiveTarget[] = memberIds.map((idStr) => {
      const m = membersMap[idStr];
      const pid = parseInt(idStr, 10);
      const daysOffline = calculateDaysOffline(m.last_action || { relative: '0 days' });
      const country = extractTargetCountry(m);

      const rawProfile: Partial<PlayerProfile> = {
        player_id: pid,
        name: m.name || `User_${pid}`,
        level: m.level || 1,
        rank: m.position || 'Member',
        age: m.days_in_faction ? m.days_in_faction * 2 : 100,
        last_action: m.last_action || { status: 'Offline', relative: `${daysOffline} days ago`, timestamp: 0 },
        status: m.status || { description: 'Okay', details: '', state: 'Okay', until: 0 },
        faction: {
          faction_id: factionId,
          faction_name: data.name || `Faction ${factionId}`,
          position: m.position || 'Member',
          days_in_faction: m.days_in_faction || 0,
        },
      };

      const ffScouter = calculateFFScouterEstimate(rawProfile, playerStats);

      return {
        ...rawProfile,
        daysOffline,
        ffScouter,
        country,
        attackUrl: `https://www.torn.com/page.php?sid=attack&user2ID=${pid}`,
        profileUrl: `https://www.torn.com/profiles.php?XID=${pid}`,
      } as InactiveTarget;
    });

    return targets;
  } catch (err: any) {
    console.error('Scan Faction Error:', err);
    throw err;
  }
}

/**
 * Loads inactive target presets.
 */
export function loadInitialTargets(playerStats: BattleStats): InactiveTarget[] {
  return getInactivePresets(playerStats);
}

/**
 * Fetches recent outgoing attacks from the Torn API and maps them into AttackHistoryItem entries.
 */
export async function fetchRecentAttacks(
  apiKey: string,
  selfPlayerId: number,
  knownTargets: InactiveTarget[],
  force = false
): Promise<{ items: AttackHistoryItem[]; error?: string }> {
  if (!apiKey.trim()) return { items: [], error: 'API Key required to sync Torn attacks.' };

  const query = `key=${encodeURIComponent(apiKey.trim())}${force ? '&force=1' : ''}`;
  const res = await safeFetchJson<any>(`/api/torn/attacks?${query}`);
  if (!res.ok || !res.data) {
    return { items: [], error: res.error || 'Failed to sync Torn attacks.' };
  }

  const attacksObj = res.data.attacks;
  if (!attacksObj || typeof attacksObj !== 'object') {
    return { items: [], error: 'No attack data returned. Ensure your API key allows Attacks selection.' };
  }

  const targetById = new Map<number, InactiveTarget>();
  for (const t of knownTargets) targetById.set(t.player_id, t);

  const winResults = new Set(['Attacked', 'Mugged', 'Hospitalized', 'Arrested', 'Special']);
  const items: AttackHistoryItem[] = [];

  for (const raw of Object.values<any>(attacksObj)) {
    if (!raw || typeof raw !== 'object') continue;
    // Focus on outgoing attacks made by the player
    if (selfPlayerId && raw.attacker_id && Number(raw.attacker_id) !== selfPlayerId) continue;

    const targetId = Number(raw.defender_id) || 0;
    if (!targetId) continue;

    const known = targetById.get(targetId);
    const resultLabel = String(raw.result || 'Unknown');
    const isWin = winResults.has(resultLabel);
    const isLoss = ['Lost', 'Stalemate', 'Escape', 'Timeout', 'Interrupted'].includes(resultLabel);

    const respectEarned = Number(raw.respect_gain ?? raw.respect ?? 0) || 0;
    const muggedCash =
      raw.money_mugged !== undefined
        ? Number(raw.money_mugged) || 0
        : raw.modifiers?.mug !== undefined
        ? 0
        : undefined;
    const ffMult = Number(raw.modifiers?.fair_fight) || known?.ffScouter.estimatedFFMultiplier || 1;
    const endedSec = Number(raw.timestamp_ended || raw.timestamp_started) || Math.floor(Date.now() / 1000);

    items.push({
      id: `api_${raw.code || `${targetId}_${endedSec}`}`,
      tornAttackCode: raw.code ? String(raw.code) : undefined,
      targetId,
      targetName: raw.defender_name || known?.name || `User_${targetId}`,
      targetLevel: Number(raw.defender_level) || known?.level || 1,
      factionName: raw.defender_factionname || known?.faction?.faction_name,
      estimatedTotalStats: known?.ffScouter.estimatedTotalStats || 0,
      difficulty: known?.ffScouter.difficulty || 'MEDIUM',
      difficultyLabel: known?.ffScouter.difficultyLabel || 'Synced',
      estimatedFFMultiplier: ffMult,
      attackUrl: `https://www.torn.com/page.php?sid=attack&user2ID=${targetId}`,
      timestamp: endedSec * 1000,
      result: isWin ? 'SUCCESS' : isLoss ? 'FAILURE' : 'PENDING',
      respectEarned: respectEarned > 0 ? Math.round(respectEarned * 100) / 100 : undefined,
      muggedCash: muggedCash && muggedCash > 0 ? muggedCash : undefined,
      resultDetail: resultLabel,
      syncedFromApi: true,
    });
  }

  items.sort((a, b) => b.timestamp - a.timestamp);
  return { items };
}

/**
 * Fetches live faction chain state from Torn API.
 */
export async function fetchFactionChain(
  apiKey: string,
  force = false
): Promise<{ chain: FactionChainInfo | null; error?: string }> {
  if (!apiKey.trim()) return { chain: null, error: 'API Key required.' };

  const query = `key=${encodeURIComponent(apiKey.trim())}${force ? '&force=1' : ''}`;
  const res = await safeFetchJson<any>(`/api/torn/faction-chain?${query}`);
  if (!res.ok || !res.data || !res.data.chain) {
    return { chain: null, error: res.error || 'No live faction chain data returned.' };
  }

  const c = res.data.chain;
  return {
    chain: {
      current: Number(c.current) || 0,
      max: Number(c.max) || 0,
      timeout: Number(c.timeout) || 0,
      modifier: Number(c.modifier) || 1,
      cooldown: Number(c.cooldown) || 0,
      start: c.start ? Number(c.start) : undefined,
      end: c.end ? Number(c.end) : undefined,
      fetchedAt: Date.now(),
    },
  };
}

/**
 * Refreshes a single target's live status, location, and last action from Torn API.
 */
export async function refreshTargetProfile(
  targetId: number,
  apiKey: string
): Promise<Partial<InactiveTarget> | null> {
  if (!apiKey.trim()) return null;
  const res = await safeFetchJson<any>(`/api/torn/user?id=${targetId}&key=${encodeURIComponent(apiKey.trim())}&force=1`);
  if (!res.ok || !res.data) return null;

  const u = res.data;
  const lastAction = u.last_action || { status: 'Offline', timestamp: 0, relative: '' };
  return {
    player_id: Number(u.player_id) || targetId,
    name: u.name,
    level: u.level,
    age: u.age,
    rank: u.rank,
    faction: u.faction,
    status: u.status,
    last_action: lastAction,
    daysOffline: calculateDaysOffline(lastAction),
    country: extractTargetCountry(u),
    personalstats: u.personalstats,
  };
}

