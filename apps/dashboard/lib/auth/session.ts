import 'server-only';
import { cookies } from 'next/headers';
import { createSessionToken, isValidSessionToken, type SessionKeys } from './session-token';

// `__Host-` makes browsers refuse the cookie unless it is Secure, host-only and Path=/.
const COOKIE = '__Host-sentinel-session';
const TTL_SECONDS = 12 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

function sessionKeys(): SessionKeys | null {
  const secret = process.env.SESSION_SECRET?.trim() ?? '';
  const pin = process.env.ALERTS_PIN?.trim() ?? '';
  return secret.length >= MIN_SECRET_LENGTH && pin ? { secret, pin } : null;
}

/** False when SESSION_SECRET or ALERTS_PIN is missing: private data then stays locked. */
export function isUnlockConfigured(): boolean {
  return sessionKeys() !== null;
}

export async function hasSession(): Promise<boolean> {
  const keys = sessionKeys();
  if (!keys) return false;
  return isValidSessionToken((await cookies()).get(COOKIE)?.value, keys);
}

/** Call only after verifyPin succeeds. */
export async function startSession(): Promise<void> {
  const keys = sessionKeys();
  if (!keys) throw new Error('SESSION_SECRET and ALERTS_PIN must be set');
  const token = createSessionToken(keys, Date.now() + TTL_SECONDS * 1000);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: TTL_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  // A `__Host-` cookie is only replaced when the same attributes are sent.
  (await cookies()).set(COOKIE, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
}
