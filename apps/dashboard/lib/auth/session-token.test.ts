import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSessionToken, isValidSessionToken } from './session-token';

const keys = { secret: 's'.repeat(32), pin: '1234567890' };
const NOW = 1_800_000_000_000;
const token = createSessionToken(keys, NOW + 1000);

test('accepts its own token until it expires', () => {
  assert.equal(isValidSessionToken(token, keys, NOW), true);
  assert.equal(isValidSessionToken(token, keys, NOW + 1000), false);
});

test('rejects tampering', () => {
  const [v, exp, mac] = token.split('.') as [string, string, string];
  const flipped = (mac[0] === 'A' ? 'B' : 'A') + mac.slice(1);
  for (const bad of [
    `${v}.${Number(exp) + 1}.${mac}`, `${v}.${exp}.${flipped}`, `v2.${exp}.${mac}`,
    `${v}.${exp}`, `${v}.${exp}.`, `${token}x`, '', undefined,
  ]) assert.equal(isValidSessionToken(bad, keys, NOW), false, String(bad));
});

test('changing the PIN or the secret ends the session', () => {
  assert.equal(isValidSessionToken(token, { ...keys, pin: 'other' }, NOW), false);
  assert.equal(isValidSessionToken(token, { ...keys, secret: 'x'.repeat(32) }, NOW), false);
});
