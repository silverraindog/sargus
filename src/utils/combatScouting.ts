import { InactiveTarget } from '../types/torn';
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

