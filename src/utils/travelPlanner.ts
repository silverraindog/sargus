import { AbroadItem, FlightSpeedMode, RestockPrediction, TravelPlannerConfig, TravelRunAnalysis } from '../types/torn';

export const COUNTRY_ONE_WAY_MINUTES: Record<string, { standard: number; airstrip: number }> = {
  mex: { standard: 26, airstrip: 18 },
  cay: { standard: 35, airstrip: 25 },
  can: { standard: 41, airstrip: 29 },
  haw: { standard: 134, airstrip: 94 },
  uni: { standard: 159, airstrip: 111 },
  arg: { standard: 167, airstrip: 117 },
  swi: { standard: 175, airstrip: 123 },
  jap: { standard: 225, airstrip: 158 },
  chi: { standard: 242, airstrip: 169 },
  uae: { standard: 271, airstrip: 190 },
  sou: { standard: 297, airstrip: 208 },
};

export const CAPACITY_PRESETS = [
  { label: '5 (Standard)', value: 5, description: 'Default carry limit' },
  { label: '19 (Large Suitcase)', value: 19, description: 'With Large Suitcase' },
  { label: '24 (7* Cruise)', value: 24, description: 'Suitcase + Cruise Agency perks' },
  { label: '29 (Max Faction)', value: 29, description: 'Suitcase + Max Faction excursion perks' },
] as const;

export function formatFlightMinutes(totalMins: number): string {
  if (totalMins < 60) return `${totalMins}m`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function getFlightMinutes(countryCode: string, mode: FlightSpeedMode): number {
  const meta = COUNTRY_ONE_WAY_MINUTES[countryCode.toLowerCase()] || { standard: 120, airstrip: 84 };
  if (mode === 'standard') return meta.standard;
  if (mode === 'airstrip') return meta.airstrip;
  if (mode === 'wlt') return Math.max(10, Math.round(meta.airstrip * 0.9)); // WLT book / agency discount
  return meta.standard;
}

export function calculateTravelRun(item: AbroadItem, config: TravelPlannerConfig): TravelRunAnalysis {
  const oneWayMinutes = getFlightMinutes(item.countryCode, config.flightSpeedMode);
  const roundTripMinutes = oneWayMinutes * 2;
  const roundTripFormatted = formatFlightMinutes(roundTripMinutes);

  const capacity = config.capacity > 0 ? config.capacity : 19;
  const buyableUnits = capacity;
  const unitProfit = item.profit ?? 0;
  const tripProfit = unitProfit > 0 ? unitProfit * buyableUnits : 0;
  const totalTripCost = item.cost * buyableUnits;

  const roundTripHours = roundTripMinutes / 60;
  const profitPerHour = roundTripHours > 0 ? Math.round(tripProfit / roundTripHours) : 0;

  let stockSafetyScore: 'High Risk' | 'Moderate' | 'Safe' | 'Out of Stock' = 'Out of Stock';
  if (item.currentStock <= 0) {
    stockSafetyScore = 'Out of Stock';
  } else if (item.currentStock >= capacity * 10) {
    stockSafetyScore = 'Safe';
  } else if (item.currentStock >= capacity * 3) {
    stockSafetyScore = 'Moderate';
  } else {
    stockSafetyScore = 'High Risk';
  }

  return {
    oneWayMinutes,
    roundTripMinutes,
    roundTripFormatted,
    capacity,
    buyableUnits,
    tripProfit,
    profitPerHour,
    totalTripCost,
    stockSafetyScore,
  };
}

export function calculateRestockPrediction(item: AbroadItem): RestockPrediction {
  const events = item.restockEvents || [];
  const now = Date.now();

  const lastRestockedAgo = item.lastRestockedTimestamp
    ? formatFlightMinutes(Math.max(1, Math.floor((now - item.lastRestockedTimestamp) / 60000))) + ' ago'
    : 'Never observed';

  if (events.length === 0) {
    return {
      averageIntervalHours: null,
      averageBatchSize: null,
      restockCount: 0,
      lastRestockedAgo,
      predictedNextRestockText: 'Awaiting first observed restock event',
      isOverdue: false,
      confidence: 'Insufficient Data',
    };
  }

  // Calculate intervals between chronological restock events
  const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp);
  const intervalsHours: number[] = [];
  let totalAdded = 0;

  for (let i = 1; i < sorted.length; i++) {
    const diffHours = (sorted[i].timestamp - sorted[i - 1].timestamp) / (1000 * 3600);
    if (diffHours >= 0.1 && diffHours <= 48) {
      intervalsHours.push(diffHours);
    }
  }

  for (const ev of events) {
    totalAdded += ev.added;
  }

  const averageBatchSize = Math.round(totalAdded / events.length);

  if (intervalsHours.length === 0) {
    return {
      averageIntervalHours: null,
      averageBatchSize,
      restockCount: events.length,
      lastRestockedAgo,
      predictedNextRestockText: '1 restock observed so far. Further samples needed for cadence.',
      isOverdue: false,
      confidence: 'Low',
    };
  }

  const avgIntervalHours = intervalsHours.reduce((sum, h) => sum + h, 0) / intervalsHours.length;
  const lastTs = sorted[sorted.length - 1].timestamp;
  const expectedNextTs = lastTs + avgIntervalHours * 3600 * 1000;
  const timeToNextMs = expectedNextTs - now;

  let predictedNextRestockText = '';
  let isOverdue = false;

  if (timeToNextMs <= 0) {
    isOverdue = true;
    const overdueMins = Math.floor(Math.abs(timeToNextMs) / 60000);
    predictedNextRestockText = `Overdue by ~${formatFlightMinutes(overdueMins)} (Average cadence: ~${avgIntervalHours.toFixed(1)}h)`;
  } else {
    const remainingMins = Math.floor(timeToNextMs / 60000);
    predictedNextRestockText = `In ~${formatFlightMinutes(remainingMins)} (Cadence: ~${avgIntervalHours.toFixed(1)}h)`;
  }

  const confidence: 'High' | 'Medium' | 'Low' =
    intervalsHours.length >= 5 ? 'High' : intervalsHours.length >= 2 ? 'Medium' : 'Low';

  return {
    averageIntervalHours: Math.round(avgIntervalHours * 10) / 10,
    averageBatchSize,
    restockCount: events.length,
    lastRestockedAgo,
    predictedNextRestockText,
    isOverdue,
    confidence,
  };
}

export function getBestAbroadRuns(
  items: AbroadItem[],
  config: TravelPlannerConfig,
  limit = 5
): { item: AbroadItem; analysis: TravelRunAnalysis }[] {
  const eligible = items.filter(
    (i) => i.currentStock > 0 && i.marketPrice !== null && (i.profit ?? 0) > 0
  );

  const scored = eligible.map((item) => ({
    item,
    analysis: calculateTravelRun(item, config),
  }));

  scored.sort((a, b) => b.analysis.profitPerHour - a.analysis.profitPerHour);
  return scored.slice(0, limit);
}
