import { AbroadAlertRule, AbroadItem } from '../types/torn';

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function playStockAlertChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const now = ctx.currentTime;
    const notes = [659.25, 880, 1174.66]; // E5 -> A5 -> D6 crisp chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio context autoplay restrictions cleanly
  }
}

export function sendBrowserStockNotification(params: {
  title: string;
  body: string;
  tag?: string;
  onClick?: () => void;
}): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    const notification = new Notification(params.title, {
      body: params.body,
      tag: params.tag,
      renotify: true,
    } as NotificationOptions);

    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      if (params.onClick) params.onClick();
      notification.close();
    };
    return true;
  } catch {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification
    return false;
  }
}

export function doesRuleMatchItem(rule: AbroadAlertRule, item: AbroadItem): boolean {
  if (rule.countryCode !== 'all' && rule.countryCode !== item.countryCode) {
    return false;
  }

  if (rule.itemId && rule.itemId === item.itemId) {
    return true;
  }

  const ruleName = rule.itemName.trim().toLowerCase();
  const itemName = item.name.trim().toLowerCase();
  return itemName === ruleName || (ruleName.length >= 3 && itemName.includes(ruleName));
}

export function meetsThreshold(stock: number, rule: AbroadAlertRule): boolean {
  if (rule.operator === 'gte') {
    return stock >= rule.threshold;
  }
  return stock > rule.threshold;
}

export const DEFAULT_STARTER_ALERT_RULES: Omit<AbroadAlertRule, 'createdAt'>[] = [
  {
    id: 'preset_sou_xanax',
    itemName: 'Xanax',
    itemId: 206,
    countryCode: 'sou',
    countryName: 'South Africa',
    operator: 'gt',
    threshold: 50,
    enabled: false,
    soundEnabled: true,
  },
  {
    id: 'preset_sou_ivory',
    itemName: 'Raw Ivory',
    itemId: 358,
    countryCode: 'sou',
    countryName: 'South Africa',
    operator: 'gt',
    threshold: 100,
    enabled: false,
    soundEnabled: true,
  },
  {
    id: 'preset_jap_xanax',
    itemName: 'Xanax',
    itemId: 206,
    countryCode: 'jap',
    countryName: 'Japan',
    operator: 'gt',
    threshold: 250,
    enabled: false,
    soundEnabled: true,
  },
  {
    id: 'preset_jap_manga',
    itemName: 'Counterfeit Manga',
    itemId: 1492,
    countryCode: 'jap',
    countryName: 'Japan',
    operator: 'gt',
    threshold: 200,
    enabled: false,
    soundEnabled: true,
  },
];
