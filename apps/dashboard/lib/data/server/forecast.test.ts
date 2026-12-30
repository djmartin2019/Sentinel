import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forecastDiskFull } from './forecast';

const DAY = 86_400_000;
const series = (n: number, f: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => ({ t: i * DAY, usedBytes: f(i) }));

test('needs a week of data', () =>
  assert.deepEqual(forecastDiskFull(series(6, (i) => i), 100), { kind: 'collecting', daysCollected: 6 }));

test('projects steady growth', () =>
  assert.deepEqual(forecastDiskFull(series(11, (i) => 500 + i * 10), 1000), { kind: 'filling', days: 40 }));

test('flat, shrinking and very slow growth are stable', () => {
  assert.equal(forecastDiskFull(series(14, () => 500), 1000).kind, 'stable');
  assert.equal(forecastDiskFull(series(14, (i) => 900 - i * 20), 1000).kind, 'stable');
  assert.equal(forecastDiskFull(series(14, (i) => 500 + i * 0.1), 1000).kind, 'stable');
  assert.equal(forecastDiskFull(series(14, (i) => 100 + i), 1000).kind, 'stable');
});

test('noisy data gives no prediction', () =>
  assert.equal(forecastDiskFull(series(14, (i) => 500 + i * 2 + (i % 2 ? 200 : 0)), 1000).kind, 'unclear'));

test('an already full disk reports 0 days, not a negative number', () =>
  assert.deepEqual(forecastDiskFull(series(8, (i) => 930 + i * 10), 1000), { kind: 'filling', days: 0 }));
