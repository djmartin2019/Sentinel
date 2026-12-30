import 'server-only';
import { createHash, timingSafeEqual } from 'crypto';
import { headers } from 'next/headers';

// ALERTS_PIN guards both push alerts and server detail. Both go through verifyPin,
// so guesses against either one count toward the same lockout.

// ── PIN brute-force protection ───────────────────────────────────────────────
// In-memory is enough: a single dashboard container. Resets on restart.
const MAX_FAILS_PER_IP = 5;
const MAX_FAILS_GLOBAL = 50; // caps attackers rotating IPs
const WINDOW_MS = 15 * 60 * 1000;

type Bucket = { fails: number; resetAt: number };
type LockoutState = { failsByIp: Map<string, Bucket>; globalFails: Bucket };

// Kept on globalThis because Next.js can bundle this module more than once (pages and
// client-invoked actions are separate layers). Module variables would give each copy
// its own counters, and attackers extra guesses.
const store = globalThis as typeof globalThis & { __sentinelPinLockout?: LockoutState };
const { failsByIp, globalFails } = (store.__sentinelPinLockout ??= {
  failsByIp: new Map(),
  globalFails: { fails: 0, resetAt: 0 },
});

function liveBucket(b: Bucket | undefined, now: number): Bucket {
  if (!b || now >= b.resetAt) return { fails: 0, resetAt: now + WINDOW_MS };
  return b;
}

/**
 * Traffic arrives Cloudflare → Apache → Next, so the TCP peer Apache sees (and
 * puts in X-Forwarded-For) is a Cloudflare edge. Cloudflare sends the real
 * visitor in CF-Connecting-IP. A request that bypasses Cloudflare could spoof
 * that header, but the global cap below still bounds total guesses.
 */
async function clientIp(): Promise<string> {
  const h = await headers();
  const cf = h.get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  // Apache appends the peer it saw as the LAST entry; earlier ones are client-supplied.
  const xff = h.get('x-forwarded-for');
  const last = xff?.split(',').map((s) => s.trim()).filter(Boolean).pop();
  return last || h.get('x-real-ip') || 'unknown';
}

function lockedOutFor(ip: string, now: number): number | null {
  const ipBucket = liveBucket(failsByIp.get(ip), now);
  const global = liveBucket(globalFails, now);
  if (ipBucket.fails >= MAX_FAILS_PER_IP) return ipBucket.resetAt - now;
  if (global.fails >= MAX_FAILS_GLOBAL) return global.resetAt - now;
  return null;
}

function recordFailure(ip: string, now: number) {
  const ipBucket = liveBucket(failsByIp.get(ip), now);
  ipBucket.fails++;
  failsByIp.set(ip, ipBucket);

  const global = liveBucket(globalFails, now);
  global.fails++;
  Object.assign(globalFails, global);

  // Keep the map from growing unbounded.
  if (failsByIp.size > 1000) {
    for (const [key, b] of failsByIp) if (now >= b.resetAt) failsByIp.delete(key);
  }
}

function pinMatches(input: string): boolean {
  const expected = process.env.ALERTS_PIN?.trim();
  if (!expected) return false;
  // Hash both sides so lengths match for timingSafeEqual.
  const a = createHash('sha256').update(input.trim()).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Checks a PIN guess against ALERTS_PIN, applying and updating the lockout. */
export async function verifyPin(pin: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const ip = await clientIp();
  const now = Date.now();
  const lockedMs = lockedOutFor(ip, now);
  if (lockedMs !== null) {
    const mins = Math.ceil(lockedMs / 60_000);
    return { ok: false, error: `Too many attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` };
  }

  if (typeof pin !== 'string' || !pinMatches(pin)) {
    recordFailure(ip, now);
    return { ok: false, error: 'Incorrect PIN.' };
  }
  failsByIp.delete(ip);
  return { ok: true };
}
