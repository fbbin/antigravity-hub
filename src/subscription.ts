import type { AgyHubConfig, AgyStdin, SubscriptionInfo } from './types.js';

function normalizeTier(raw?: string): string {
  if (!raw) return 'Pro';
  const cleaned = raw
    .replace(/^Google\s+AI\s+/i, '')
    .replace(/^Antigravity\s+/i, '')
    .trim();
  return cleaned || 'Pro';
}

function parseYmdLocal(ymd: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function computeSubscription(
  stdin: AgyStdin,
  config: AgyHubConfig,
  now: Date = new Date(),
): SubscriptionInfo | null {
  if (!config.subscription.enabled) return null;

  const tier = normalizeTier(
    stdin.subscription?.tier || stdin.plan_tier || config.subscription.tier,
  );

  const expiresRaw = stdin.subscription?.expires_at || config.subscription.expiresAt;
  if (!expiresRaw) {
    if (typeof stdin.subscription?.remaining_days === 'number') {
      const daysLeft = Math.round(stdin.subscription.remaining_days);
      const level = daysLeft <= 3 ? 'critical' : daysLeft <= 7 ? 'warn' : 'ok';
      return {
        tier,
        daysLeft,
        dateLabel: '',
        text: `${tier} 剩${daysLeft}天`,
        level,
      };
    }
    return null;
  }

  const parsed = parseYmdLocal(expiresRaw);
  if (!parsed) return null;

  // Use UTC midnight of local calendar dates to avoid DST off-by-one errors
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
  const daysLeft = Math.round((targetUtc - todayUtc) / 86_400_000);

  const mm = String(parsed.month).padStart(2, '0');
  const dd = String(parsed.day).padStart(2, '0');
  const dateLabel = `${mm}-${dd}`;

  let text: string;
  if (daysLeft > 0) {
    text = `${tier} 剩${daysLeft}天(${dateLabel})`;
  } else if (daysLeft === 0) {
    text = `${tier} 今日到期(${dateLabel})`;
  } else {
    text = `${tier} 已过期${Math.abs(daysLeft)}天(${dateLabel})`;
  }

  const level: SubscriptionInfo['level'] =
    daysLeft <= 3 ? 'critical' : daysLeft <= 7 ? 'warn' : 'ok';

  return {
    tier,
    daysLeft,
    dateLabel,
    text,
    level,
  };
}
