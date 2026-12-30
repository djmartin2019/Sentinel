import type { DiskForecast } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_DAYS = 7;
const MIN_R2 = 0.6;
const MAX_DAYS_AHEAD = 365;
/** Moving less than this share of the disk per month counts as steady. */
const STABLE_MONTHLY_SHARE = 0.01;

/** Least-squares trend over daily averages. Says nothing rather than guessing from weak data. */
export function forecastDiskFull(
  days: { t: number; usedBytes: number }[],
  capacityBytes: number,
): DiskForecast {
  if (days.length < MIN_DAYS || capacityBytes <= 0) {
    return { kind: 'collecting', daysCollected: days.length };
  }

  const n = days.length;
  const x = days.map((d) => (d.t - days[0]!.t) / DAY_MS);
  const y = days.map((d) => d.usedBytes);
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i]! - mx) ** 2;
    sxy += (x[i]! - mx) * (y[i]! - my);
    syy += (y[i]! - my) ** 2;
  }
  if (sxx === 0) return { kind: 'collecting', daysCollected: days.length };

  const slope = sxy / sxx;
  if (Math.abs(slope) * 30 < capacityBytes * STABLE_MONTHLY_SHARE) return { kind: 'stable' };

  const r2 = syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  if (r2 < MIN_R2) return { kind: 'unclear' };
  if (slope < 0) return { kind: 'stable' };

  const daysLeft = Math.max(0, (capacityBytes - y[n - 1]!) / slope);
  return daysLeft > MAX_DAYS_AHEAD ? { kind: 'stable' } : { kind: 'filling', days: Math.round(daysLeft) };
}
