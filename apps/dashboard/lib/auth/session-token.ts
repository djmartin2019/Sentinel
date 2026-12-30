import { createHash, createHmac, timingSafeEqual } from 'crypto';

/** Stateless signed tokens: `v1.<expiry ms>.<mac>`. No I/O, so this can be tested directly. */

export type SessionKeys = { secret: string; pin: string };

function mac(payload: string, { secret, pin }: SessionKeys): Buffer {
  // The PIN is part of the signed message, so changing it ends every session.
  const pinDigest = createHash('sha256').update(pin).digest('hex');
  return createHmac('sha256', secret).update(`${payload}|${pinDigest}`).digest();
}

export function createSessionToken(keys: SessionKeys, expiresAt: number): string {
  const payload = `v1.${expiresAt}`;
  return `${payload}.${mac(payload, keys).toString('base64url')}`;
}

export function isValidSessionToken(
  token: string | undefined,
  keys: SessionKeys,
  now = Date.now(),
): boolean {
  const match = /^(v1\.(\d{1,16}))\.([A-Za-z0-9_-]{43})$/.exec(token ?? '');
  if (!match) return false;
  const given = Buffer.from(match[3]!, 'base64url');
  const expected = mac(match[1]!, keys);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  return Number(match[2]) > now;
}
