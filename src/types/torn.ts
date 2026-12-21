export type DifficultyLevel = 'VERY_EASY' | 'EASY' | 'MEDIUM' | 'HARD' | 'DANGER' | 'UNAVAILABLE';

export interface BattleStats {
  strength: number;
  defense: number;
  speed: number;
  dexterity: number;
  total: number;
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
