export type DifficultyLevel = 'VERY_EASY' | 'EASY' | 'MEDIUM' | 'HARD' | 'DANGER' | 'UNAVAILABLE';

export interface BattleStats {
  strength: number;
  defense: number;
  speed: number;
  dexterity: number;
  total: number;
}

export interface LiveBar {
  current: number;
  maximum: number;
  increment: number;
  interval: number;
  ticktime: number;
  fulltime: number;
}

export interface PlayerBars {
  energy?: LiveBar;
  nerve?: LiveBar;
  happy?: LiveBar;
  life?: LiveBar;
  chain?: {
    current: number;
    maximum: number;
    timeout: number;
    modifier: number;
    cooldown: number;
  };
}

export interface PlayerCooldowns {
  drug: number; // seconds remaining
  medical: number; // seconds remaining
  booster: number; // seconds remaining
}

export interface PlayerTravel {
  destination: string;
  timestamp: number; // arrival unix seconds
  departed: number; // departure unix seconds
  time_left: number; // seconds remaining
  method?: string;
}

export interface FactionChainInfo {
  current: number;
  max: number;
  timeout: number; // seconds left
  modifier: number;
  cooldown: number; // seconds left if in cooldown
  start?: number;
  end?: number;
  fetchedAt: number; // client unix ms
}

export interface PlayerProfile {
  player_id: number;
  name: string;
  level: number;
  gender?: string;
  age: number; // in days
  rank: string;
  faction?: {
    faction_id: number;
    faction_name: string;
    position: string;
    days_in_faction: number;
  };
  last_action: {
    status: 'Offline' | 'Idle' | 'Online';
    timestamp: number;
    relative: string;
  };
  status: {
    description: string;
    details: string;
    state: 'Okay' | 'Hospital' | 'Jail' | 'Traveling' | 'Fallen' | 'Abroad';
    until: number;
  };
  battleStats?: BattleStats;
  personalstats?: {
    attackswon?: number;
    xantaken?: number;
    refills?: number;
    statenhancers?: number;
    totalworkingstats?: number;
    useractivity?: number;
    networth?: number;
    totalcrimes?: number;
  };
  jobstats?: {
    manual_labor: number;
    intelligence: number;
    endurance: number;
  };
  // XP Progress fields
  currentXp?: number;
  xpRequired?: number;
  levelProgress?: number; // 0 to 100 percentage
  current_xp?: number;
  next_level_xp?: number;
  xp_required?: number;
  // Live telemetry fields (when Limited Access API key provides them)
  bars?: PlayerBars;
  cooldowns?: PlayerCooldowns;
  travel?: PlayerTravel;
  telemetryUpdatedAt?: number;
  telemetryRestricted?: boolean;
}

export interface FFScouterEstimate {
  estimatedTotalStats: number;
  minEstStats: number;
  maxEstStats: number;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  statRatio: number; // targetEst / playerTotal
  estimatedFFMultiplier: number; // Fair Fight multiplier (e.g. 1.0x to 3.0x)
  confidence: 'High' | 'Medium' | 'Low';
  breakdown: {
    baseLevelStats: number;
    xanaxBoost: number;
    refillBoost: number;
    seBoost: number;
    workingStatsBoost: number;
    ageFactor: number;
  };
}

export interface InactiveTarget extends PlayerProfile {
  ffScouter: FFScouterEstimate;
  attackUrl: string;
  profileUrl: string;
  daysOffline: number;
  notes?: string;
  tag?: 'High Value' | 'Easy Respect' | 'Farm' | 'Caution';
  isBookmarked?: boolean;
  lastAttackedTimestamp?: number;
  country?: string; // Target player's country / location (e.g. 'Torn', 'Canada', 'Mexico')
}

export interface AttackHistoryItem {
  id: string;
  targetId: number;
  targetName: string;
  targetLevel: number;
  factionName?: string;
  estimatedTotalStats: number;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  estimatedFFMultiplier: number;
  attackUrl: string;
  timestamp: number;
  result?: 'SUCCESS' | 'FAILURE' | 'PENDING';
  lootProfit?: number;
  respectEarned?: number;
  muggedCash?: number;
  resultDetail?: string;
  tornAttackCode?: string;
  syncedFromApi?: boolean;
}

export interface GenericAlertToast {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  badge: string;
  tone: 'emerald' | 'amber' | 'rose' | 'indigo';
  actionLabel?: string;
  itemKey?: string;
  targetId?: number;
  timestamp: number;
}

export interface HourlyStockPoint {
  hourKey: string; // e.g. '2026-12-20T18'
  timestamp: number;
  hourLabel: string; // e.g. '12/20 18:00'
  stock: number | null; // null if hour has not been observed yet
  minStock: number | null;
  maxStock: number | null;
  purchased: number; // total observed stock decreases during this hour
  restocked: number; // total observed stock increases during this hour
  restockEvent: boolean; // true if a restock jump occurred during this hour
  samples: number; // number of real polls recorded in this hour
  recorded: boolean; // true if backed by at least one live poll
}

export interface RestockEvent {
  timestamp: number;
  fromStock: number;
  toStock: number;
  added: number;
}

export interface AbroadItem {
  key: string; // composite `${countryCode}:${itemId}`
  itemId: number;
  name: string;
  category: string;
  countryCode: string; // e.g. 'sou'
  country: string; // e.g. 'South Africa'
  countryFlag: string;
  flightTimeStandard: string;
  flightTimeAirstrip: string;
  cost: number;
  marketPrice: number | null; // live Torn market_value when API key available
  profit: number | null; // marketPrice - cost (null if marketPrice unavailable)
  roi: number | null; // percentage ROI (null if unavailable)
  currentStock: number;
  maxStockObserved: number;
  countryUpdatedAt: number; // unix ms from YATA
  lastRestockedTimestamp: number | null;
  lastSeenInStockTimestamp: number | null;
  totalPurchased7d: number;
  totalRestocked7d: number;
  restockCount7d: number;
  recordedHours: number;
  peakBuyingHour: string | null;
  peakBuyingAmount: number;
  restockEvents: RestockEvent[];
  history: HourlyStockPoint[];
}

export interface AbroadCountrySummary {
  code: string;
  name: string;
  flag: string;
  flightTimeStandard: string;
  flightTimeAirstrip: string;
  totalItems: number;
  inStockItems: number;
  updatedAt: number; // unix ms
}

export interface AbroadStockResponse {
  items: AbroadItem[];
  countries: AbroadCountrySummary[];
  categories: string[];
  meta: {
    source: string;
    lastPolledAt: number;
    nextPollAt: number;
    pollIntervalSec: number;
    marketPricesLoaded: boolean;
    marketPricesUpdatedAt: number | null;
    totalItems: number;
    totalInStock: number;
    recordedHoursSpan: number;
    recordingStartedAt: number;
    historyError: string | null;
  };
}

export interface AbroadAlertRule {
  id: string;
  itemName: string;
  itemId?: number;
  countryCode: string; // 'all' or specific country code like 'sou', 'jap'
  countryName: string;
  operator: 'gt' | 'gte'; // '>' or '>='
  threshold: number;
  enabled: boolean;
  soundEnabled: boolean;
  createdAt: number;
  lastTriggeredAt?: number;
  lastTriggeredStock?: number;
}

export interface AbroadAlertEvent {
  id: string;
  ruleId: string;
  itemKey: string;
  itemName: string;
  country: string;
  countryFlag: string;
  stock: number;
  threshold: number;
  timestamp: number;
  read: boolean;
}

export interface FilterOptions {
  minDaysOffline: number; // 30 = 1 month
  minLevel: number;
  maxLevel: number;
  difficultyFilter: DifficultyLevel | 'ALL';
  statusFilter: 'ALL' | 'OKAY_ONLY' | 'INCLUDE_HOSPITAL'; // TODO: deprecate
  hiddenStatuses: ('Hospital' | 'Jail' | 'Traveling' | 'Fallen' | 'Abroad')[];

  searchQuery: string;
  sortBy: 'DAYS_OFFLINE' | 'LEVEL' | 'EST_STATS' | 'DIFFICULTY' | 'FAIR_FIGHT';
  sortOrder: 'asc' | 'desc';
  sourceCategory: 'ALL' | 'INACTIVE_FACTIONS' | 'STARTER_TARGETS' | 'CUSTOM_SCAN';
}

export type FlightSpeedMode = 'standard' | 'airstrip' | 'wlt';

export interface TravelPlannerConfig {
  capacity: number; // default 19 (Large Suitcase)
  flightSpeedMode: FlightSpeedMode;
  customCapacity?: number;
}

export interface TravelRunAnalysis {
  oneWayMinutes: number;
  roundTripMinutes: number;
  roundTripFormatted: string;
  capacity: number;
  buyableUnits: number;
  tripProfit: number;
  profitPerHour: number;
  totalTripCost: number;
  stockSafetyScore: 'High Risk' | 'Moderate' | 'Safe' | 'Out of Stock';
}

export interface RestockPrediction {
  averageIntervalHours: number | null;
  averageBatchSize: number | null;
  restockCount: number;
  lastRestockedAgo: string;
  predictedNextRestockText: string;
  isOverdue: boolean;
  confidence: 'High' | 'Medium' | 'Low' | 'Insufficient Data';
}

export interface ChainState {
  count: number;
  secondsRemaining: number;
  isRunning: boolean;
  audioAlertsEnabled: boolean;
  lastHitAt?: number;
}

export interface WatchedFaction {
  factionId: number;
  name: string;
  tag?: string;
  notes?: string;
  addedAt: number;
  lastScannedAt?: number;
}

export interface FlightLogEntry {
  id: string;
  timestamp: number;
  countryCode: string;
  countryName: string;
  countryFlag: string;
  itemName: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  roundTripMinutes: number;
  totalProfit: number;
  profitPerHour: number;
  notes?: string;
}

export interface FavoriteFlightRoute {
  id: string;
  label: string;
  countryCode: string;
  countryName: string;
  countryFlag: string;
  itemName: string;
  capacity: number;
  defaultBuyPrice: number;
  defaultSellPrice: number;
  roundTripMinutes: number;
  createdAt: number;
}

export interface SpyReport {
  playerId: number;
  strength?: number;
  defense?: number;
  speed?: number;
  dexterity?: number;
  total: number;
  spiedAt: number;
  source?: 'manual' | 'tornstats' | 'faction';
}

export interface CombatSimulation {
  winProbability: number; // 0..100
  expectedTurns: number;
  expectedRespect: number;
  energyRoi: number; // respect per 25 energy hit
  verdict: 'Dominant' | 'Favored' | 'Even' | 'Risky' | 'Outmatched';
  edgeNotes: string[];
}

export interface TargetActivitySample {
  timestamp: number;
  state: string;
  lastActionStatus: 'Online' | 'Idle' | 'Offline';
}

export interface FilterPreset {
  id: string;
  name: string;
  filters: Partial<FilterOptions>;
  isChainSaversOnly?: boolean;
  createdAt: number;
}

export interface WarRoom {
  roomCode: string;
  factionId: number;
  factionName: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WarClaim {
  targetId: number;
  targetName: string;
  roomCode: string;
  claimedByUid: string;
  claimedByName: string;
  note?: string;
  claimedAt?: unknown;
  expiresAt: number;
}

export interface MarketSpreadDeal {
  itemId: number;
  itemName: string;
  countryCode: string;
  countryName: string;
  countryFlag: string;
  abroadCost: number;
  abroadStock: number;
  marketValue: number;
  lowestBazaarPrice: number | null;
  lowestItemMarketPrice: number | null;
  bestSellPrice: number;
  bestVenue: 'Bazaar (0% fee)' | 'Item Market (5% fee)' | 'Market Value';
  netSellPrice: number;
  netProfitPerUnit: number;
  roiPct: number;
  bazaarListingsCount: number;
}

export interface UserBackupData {
  version: number;
  timestamp: number;
  apiKey?: string;
  bookmarks: number[];
  tags: Record<number, 'High Value' | 'Easy Respect' | 'Farm' | 'Caution'>;
  notes: Record<number, string>;
  attackHistory: AttackHistoryItem[];
  abroadAlertRules: AbroadAlertRule[];
  chainState?: Partial<ChainState>;
  travelConfig?: Partial<TravelPlannerConfig>;
  watchedFactions?: WatchedFaction[];
  flightLogs?: FlightLogEntry[];
  favoriteRoutes?: FavoriteFlightRoute[];
  hospWatchIds?: number[];
  warMode?: boolean;
  spyReports?: Record<number, SpyReport>;
  filterPresets?: FilterPreset[];
  joinedWarRoomCode?: string;
}

