import {
  BattleStats,
  CombatSimulation,
  DifficultyLevel,
  InactiveTarget,
  SpyReport,
  TargetActivitySample,
} from '../types/torn';
import { formatStatNumber } from './ffscouter';

export interface MugEstimate {
  minMug: number;
  maxMug: number;
  label: string;
  tier: 'High' | 'Medium' | 'Low';
}

export interface HospitalStatus {
  isHospital: boolean;
  secondsLeft: number;
  formatted: string;
  readySoon: boolean; // less than 3 minutes left
}

export function calculateEstimatedMug(target: InactiveTarget): MugEstimate {
  // Torn mug mechanic steals 5% to 10% of cash on hand (or up to 15% with merits/mastery).
  // Inactive targets often accumulate bank payouts, company pay, or leave cash unbanked.
  const level = target.level || 1;
  const age = target.age || 100;
  const daysOffline = target.daysOffline || 30;

  // Base cash-on-hand proxy based on level and age
  const baseCash = Math.min(2_000_000, level * 12_000 + age * 150);
  const inactiveFactor = Math.min(2.5, 0.8 + daysOffline / 120);

  const estimatedCash = baseCash * inactiveFactor;
  const minMug = Math.max(1_000, Math.round(estimatedCash * 0.05));
  const maxMug = Math.max(minMug, Math.round(estimatedCash * 0.11));

  let tier: 'High' | 'Medium' | 'Low' = 'Low';
  if (maxMug >= 100_000) {
    tier = 'High';
  } else if (maxMug >= 25_000) {
    tier = 'Medium';
  }

  const formatCash = (v: number) => {
    if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `$${Math.round(v / 1_000)}k`;
    return `$${v}`;
  };

  return {
    minMug,
    maxMug,
    label: `${formatCash(minMug)} – ${formatCash(maxMug)}`,
    tier,
  };
}

export function getHospitalStatus(target: InactiveTarget): HospitalStatus {
  const isHospital = (target.status.state || '').toLowerCase() === 'hospital';
  if (!isHospital) {
    return {
      isHospital: false,
      secondsLeft: 0,
      formatted: 'Not in hospital',
      readySoon: false,
    };
  }

  const untilSec = target.status.until || 0;
  if (!untilSec) {
    return {
      isHospital: true,
      secondsLeft: 0,
      formatted: 'Hospitalized',
      readySoon: false,
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const secondsLeft = Math.max(0, untilSec - nowSec);

  if (secondsLeft === 0) {
    return {
      isHospital: true,
      secondsLeft: 0,
      formatted: 'Releasing now',
      readySoon: true,
    };
  }

  const hours = Math.floor(secondsLeft / 3600);
  const mins = Math.floor((secondsLeft % 3600) / 60);
  const secs = secondsLeft % 60;

  let formatted = '';
  if (hours > 0) {
    formatted = `${hours}h ${mins}m`;
  } else if (mins > 0) {
    formatted = `${mins}m ${secs}s`;
  } else {
    formatted = `${secs}s`;
  }

  return {
    isHospital: true,
    secondsLeft,
    formatted: `Out in ${formatted}`,
    readySoon: secondsLeft <= 180, // under 3 minutes
  };
}

export function formatDiscordShare(targets: InactiveTarget[], title = 'Sargus Scouter - Inactive Targets'): string {
  const lines: string[] = [
    `🎯 **${title}** (${targets.length} targets)`,
    '```',
    'Name              | Lvl | Est. Stats  | Difficulty  | Location',
    '------------------+-----+-------------+-------------+---------',
  ];

  for (const t of targets.slice(0, 25)) {
    const name = t.name.padEnd(17).slice(0, 17);
    const lvl = String(t.level).padStart(3);
    const stats = `~${formatStatNumber(t.ffScouter.estimatedTotalStats)}`.padStart(11);
    const diff = t.ffScouter.difficultyLabel.padEnd(11).slice(0, 11);
    const loc = (t.country || 'Torn').slice(0, 7);
    lines.push(`${name} | ${lvl} | ${stats} | ${diff} | ${loc}`);
  }

  lines.push('```');
  lines.push('Direct Attack Links:');
  for (const t of targets.slice(0, 15)) {
    lines.push(`• **${t.name}** [${t.player_id}]: <${t.attackUrl}>`);
  }
  if (targets.length > 15) {
    lines.push(`_...and ${targets.length - 15} more targets available in Sargus Scouter_`);
  }

  return lines.join('\n');
}

export function formatBBCodeShare(targets: InactiveTarget[], title = 'Sargus Inactive Target Roster'): string {
  const lines: string[] = [
    `[b][color=red]⚔️ ${title} (${targets.length} targets)[/color][/b]`,
    '[table]',
    '[tr][td][b]Target[/b][/td][td][b]Level[/b][/td][td][b]Est. Stats[/b][/td][td][b]Difficulty[/b][/td][td][b]Status[/b][/td][td][b]Action[/b][/td][/tr]',
  ];

  for (const t of targets.slice(0, 20)) {
    const statusText = t.status.state || 'Okay';
    lines.push(
      `[tr][td][b]${t.name}[/b] [${t.player_id}][/td][td]${t.level}[/td][td]~${formatStatNumber(
        t.ffScouter.estimatedTotalStats
      )}[/td][td]${t.ffScouter.difficultyLabel}[/td][td]${statusText}[/td][td][url=${t.attackUrl}]ATTACK[/url][/td][/tr]`
    );
  }

  lines.push('[/table]');
  return lines.join('\n');
}

export function calculateChainRespect(target: InactiveTarget): { respect: number; label: string; badgeBg: string } {
  const level = target.level || 1;
  const isInFaction = Boolean(target.faction && target.faction.faction_id);
  const ffMult = target.ffScouter?.estimatedFFMultiplier || 1.0;

  const factionBonus = isInFaction ? 1.3 : 1.0;
  const respect = Number(Math.max(0.5, (0.5 + (level / 9.0) * factionBonus * Math.min(3.0, ffMult))).toFixed(2));

  let badgeBg = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  if (respect >= 3.0) {
    badgeBg = 'bg-purple-500/20 text-purple-300 border-purple-500/40';
  } else if (respect >= 2.0) {
    badgeBg = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  }

  return {
    respect,
    label: `${respect.toFixed(2)} rep`,
    badgeBg,
  };
}

export function applySpyOverride(
  target: InactiveTarget,
  playerStats: BattleStats | null,
  spyMap: Record<number, SpyReport>
): InactiveTarget & { isSpied?: boolean; spyReport?: SpyReport } {
  const spy = spyMap?.[target.player_id];
  if (!spy || spy.total <= 0) {
    return target;
  }

  const playerTotal = playerStats && playerStats.total > 0 ? playerStats.total : 50000;
  const statRatio = spy.total / playerTotal;
  const state = target.status?.state || 'Okay';
  const isUnavailable =
    state === 'Hospital' || state === 'Jail' || state === 'Traveling' || state === 'Abroad';

  let difficulty: DifficultyLevel = target.ffScouter.difficulty;
  let difficultyLabel = target.ffScouter.difficultyLabel;
  let estimatedFFMultiplier = 1.0;

  if (isUnavailable) {
    difficulty = 'UNAVAILABLE';
    difficultyLabel = state.toUpperCase();
    estimatedFFMultiplier = 0;
  } else if (statRatio < 0.35) {
    difficulty = 'VERY_EASY';
    difficultyLabel = 'VERY EASY (Spied)';
    estimatedFFMultiplier = Number((1.0 + (1 - statRatio) * 0.3).toFixed(1));
  } else if (statRatio < 0.75) {
    difficulty = 'EASY';
    difficultyLabel = 'EASY (Spied)';
    estimatedFFMultiplier = Number((1.4 + (0.75 - statRatio) * 1.5).toFixed(1));
  } else if (statRatio < 1.25) {
    difficulty = 'MEDIUM';
    difficultyLabel = 'FAIR FIGHT (Spied)';
    estimatedFFMultiplier = Number((2.0 + (1.25 - statRatio) * 2.0).toFixed(1));
  } else if (statRatio < 2.0) {
    difficulty = 'HARD';
    difficultyLabel = 'HARD (Spied)';
    estimatedFFMultiplier = 3.0;
  } else {
    difficulty = 'DANGER';
    difficultyLabel = 'DANGER (Spied)';
    estimatedFFMultiplier = 3.0;
  }

  return {
    ...target,
    isSpied: true,
    spyReport: spy,
    ffScouter: {
      ...target.ffScouter,
      estimatedTotalStats: spy.total,
      minEstStats: spy.total,
      maxEstStats: spy.total,
      statRatio,
      difficulty,
      difficultyLabel,
      estimatedFFMultiplier,
      confidence: 'High',
    },
  };
}

export function simulateCombatOdds(
  playerStats: BattleStats | null,
  target: InactiveTarget,
  spy?: SpyReport
): CombatSimulation {
  const playerTotal = playerStats && playerStats.total > 0 ? playerStats.total : 50000;
  const targetTotal = Math.max(10, spy?.total || target.ffScouter?.estimatedTotalStats || 10000);
  const edgeRatio = playerTotal / targetTotal;

  // Logistic curve tuned for Torn fair-fight stat advantage
  const logAdvantage = Math.log10(Math.max(0.05, edgeRatio));
  let rawProb = 100 / (1 + Math.exp(-3.8 * logAdvantage));

  const edgeNotes: string[] = [];
  if (spy?.total) {
    edgeNotes.push('Backed by verified spy battle stats');
  } else {
    edgeNotes.push('Estimated from FFScouter heuristics');
  }

  if (playerStats && spy?.speed && spy?.defense) {
    if (playerStats.speed > spy.dexterity! * 1.4 && spy.dexterity) {
      rawProb += 4;
      edgeNotes.push('Strong hit accuracy edge (Speed > target Dex)');
    }
    if (playerStats.strength > spy.defense * 1.5) {
      rawProb += 4;
      edgeNotes.push('High armor-penetration margin (Str > target Def)');
    }
  } else if (edgeRatio >= 1.5) {
    edgeNotes.push(`${edgeRatio.toFixed(1)}x overall stat advantage`);
  } else if (edgeRatio < 0.8) {
    edgeNotes.push('Target out-stats you — bring temps/boosts');
  }

  const winProbability = Math.min(99, Math.max(2, Math.round(rawProb)));
  const expectedTurns = edgeRatio >= 3 ? 2 : edgeRatio >= 1.5 ? 4 : edgeRatio >= 0.9 ? 8 : 14;
  const expectedRespect = calculateChainRespect(target).respect;
  const energyRoi = Number(((expectedRespect * (winProbability / 100)) / 25 * 100).toFixed(2));

  let verdict: CombatSimulation['verdict'] = 'Even';
  if (winProbability >= 90) verdict = 'Dominant';
  else if (winProbability >= 72) verdict = 'Favored';
  else if (winProbability >= 48) verdict = 'Even';
  else if (winProbability >= 25) verdict = 'Risky';
  else verdict = 'Outmatched';

  return {
    winProbability,
    expectedTurns,
    expectedRespect,
    energyRoi,
    verdict,
    edgeNotes: edgeNotes.slice(0, 3),
  };
}

function parseStatToken(raw?: string | number): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'number') return isFinite(raw) && raw >= 0 ? Math.round(raw) : undefined;
  const cleaned = String(raw).trim().toLowerCase().replace(/,/g, '');
  if (!cleaned) return undefined;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*([kmb])?$/);
  if (!match) return undefined;
  const num = parseFloat(match[1]);
  const suffix = match[2];
  const mult = suffix === 'b' ? 1_000_000_000 : suffix === 'm' ? 1_000_000 : suffix === 'k' ? 1_000 : 1;
  return Math.round(num * mult);
}

export function parseBulkSpyReports(raw: string): SpyReport[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const results: SpyReport[] = [];
  const now = Date.now();

  // Attempt JSON array or object first
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Object.entries(parsed).map(([k, v]) =>
            typeof v === 'object' && v !== null ? { playerId: Number(k), ...(v as any) } : { playerId: Number(k), total: v }
          );

      for (const item of list) {
        const playerId = Number(item.playerId ?? item.player_id ?? item.id ?? 0);
        if (!playerId || isNaN(playerId)) continue;
        const strength = parseStatToken(item.strength ?? item.str);
        const defense = parseStatToken(item.defense ?? item.def);
        const speed = parseStatToken(item.speed ?? item.spd);
        const dexterity = parseStatToken(item.dexterity ?? item.dex);
        const explicitTotal = parseStatToken(item.total ?? item.bs ?? item.battleStats);
        const summed = (strength || 0) + (defense || 0) + (speed || 0) + (dexterity || 0);
        const total = explicitTotal || summed;
        if (total > 0) {
          results.push({
            playerId,
            strength,
            defense,
            speed,
            dexterity,
            total,
            spiedAt: now,
            source: 'tornstats',
          });
        }
      }
      if (results.length > 0) return results;
    } catch {
      // Fall through to line-by-line parser
    }
  }

  for (const line of trimmed.split(/\r?\n/)) {
    const row = line.trim();
    if (!row) continue;

    // Extract detailed format: Name [182763] Str: 10k Def: 12k Spd: 11k Dex: 9k Total: 42k
    const bracketId = row.match(/\[(\d{3,10})\]/);
    const strMatch = row.match(/\bstr(?:ength)?\s*[:=]?\s*([\d.,]+[kmb]?)/i);
    const defMatch = row.match(/\bdef(?:ense)?\s*[:=]?\s*([\d.,]+[kmb]?)/i);
    const spdMatch = row.match(/\bspd|speed\s*[:=]?\s*([\d.,]+[kmb]?)/i);
    const dexMatch = row.match(/\bdex(?:terity)?\s*[:=]?\s*([\d.,]+[kmb]?)/i);
    const totMatch = row.match(/\btot(?:al)?\s*[:=]?\s*([\d.,]+[kmb]?)/i);

    if (bracketId && (strMatch || defMatch || spdMatch || dexMatch || totMatch)) {
      const playerId = parseInt(bracketId[1], 10);
      const strength = parseStatToken(strMatch?.[1]);
      const defense = parseStatToken(defMatch?.[1]);
      const speed = parseStatToken(spdMatch?.[1]);
      const dexterity = parseStatToken(dexMatch?.[1]);
      const total =
        parseStatToken(totMatch?.[1]) ||
        (strength || 0) + (defense || 0) + (speed || 0) + (dexterity || 0);
      if (playerId > 0 && total > 0) {
        results.push({ playerId, strength, defense, speed, dexterity, total, spiedAt: now, source: 'manual' });
        continue;
      }
    }

    // CSV / TSV / colon formats:
    // "182763, 45200" OR "182763: 45.2k" OR "182763, 10k, 12k, 11k, 9k"
    const parts = row.split(/[\s,;:\t|]+/).filter(Boolean);
    const idCandidate = parseInt(parts[0]?.replace(/\D/g, '') || '', 10);
    if (!idCandidate || idCandidate < 10) continue;

    if (parts.length >= 5) {
      const strength = parseStatToken(parts[1]);
      const defense = parseStatToken(parts[2]);
      const speed = parseStatToken(parts[3]);
      const dexterity = parseStatToken(parts[4]);
      const total = (strength || 0) + (defense || 0) + (speed || 0) + (dexterity || 0);
      if (total > 0) {
        results.push({ playerId: idCandidate, strength, defense, speed, dexterity, total, spiedAt: now, source: 'manual' });
      }
    } else if (parts.length >= 2) {
      const total = parseStatToken(parts[1]);
      if (total && total > 0) {
        results.push({ playerId: idCandidate, total, spiedAt: now, source: 'manual' });
      }
    }
  }

  return results;
}

export function summarizeActivityWindow(samples: TargetActivitySample[]): {
  windowLabel: string;
  onlineCount: number;
  totalSamples: number;
  bestHitNote: string;
} {
  if (!samples || samples.length === 0) {
    return {
      windowLabel: 'Sampling started',
      onlineCount: 0,
      totalSamples: 0,
      bestHitNote: 'Keep target active across refreshes to map online habits.',
    };
  }

  const onlineSamples = samples.filter((s) => s.lastActionStatus !== 'Offline');
  const onlinePct = Math.round((onlineSamples.length / samples.length) * 100);

  if (onlineSamples.length === 0) {
    return {
      windowLabel: '100% Offline',
      onlineCount: 0,
      totalSamples: samples.length,
      bestHitNote: 'Zero online detections across recent polls — safe any hour.',
    };
  }

  // Group observed online hours in UTC
  const hourBuckets = new Map<number, number>();
  for (const s of onlineSamples) {
    const h = new Date(s.timestamp).getHours();
    hourBuckets.set(h, (hourBuckets.get(h) || 0) + 1);
  }
  const peakHour = [...hourBuckets.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  return {
    windowLabel: `${onlinePct}% Active`,
    onlineCount: onlineSamples.length,
    totalSamples: samples.length,
    bestHitNote:
      peakHour !== undefined
        ? `Observed active near ${String(peakHour).padStart(2, '0')}:00 local — hit outside that window.`
        : 'Sporadic recent activity observed.',
  };
}

