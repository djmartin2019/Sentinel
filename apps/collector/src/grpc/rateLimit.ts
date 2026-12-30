/** Token bucket: allows short bursts, then `perSecond` calls. */
export function createRateLimiter(perSecond: number, burst: number, now = Date.now) {
  let tokens = burst;
  let last = now();
  return function allow(): boolean {
    const t = now();
    tokens = Math.min(burst, tokens + ((t - last) / 1000) * perSecond);
    last = t;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
