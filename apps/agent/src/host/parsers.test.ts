import assert from "node:assert/strict";
import { test } from "node:test";

import { SampleBuffer } from "./buffer.js";
import { cpuShare, parseDiskstats, parseMeminfo, parsePressure, parseStat, ratePerSec } from "./parsers.js";

const STAT = `cpu  100 0 50 800 40 0 10 0 0 0
cpu0 60 0 20 400 10 0 5 0 0 0
cpu1 40 0 30 400 30 0 5 0 0 0
intr 12345
ctxt 999`;

test("cpu share separates busy, iowait and steal", () => {
  const prev = parseStat(STAT);
  assert.equal(prev.cores.length, 2);
  const next = parseStat("cpu  140 0 60 830 50 0 10 10 0 0");
  assert.equal(cpuShare(prev.all, next.all, "busy"), 50);
  assert.equal(cpuShare(prev.all, next.all, "iowait"), 10);
  assert.equal(cpuShare(prev.all, next.all, "steal"), 10);
});

test("cpu share is 0 for no elapsed time and after a counter reset", () => {
  const a = parseStat(STAT).all;
  assert.equal(cpuShare(a, a, "busy"), 0);
  assert.equal(cpuShare(a, parseStat("cpu 1 0 1 1 0 0 0 0").all, "busy"), 0);
});

test("missing cpu line throws", () => assert.throws(() => parseStat("intr 1")));

test("meminfo uses MemAvailable and tolerates no swap", () => {
  const mem = parseMeminfo("MemTotal: 1000 kB\nMemFree: 100 kB\nMemAvailable: 250 kB\nSwapTotal: 0 kB\nSwapFree: 0 kB");
  assert.deepEqual(mem, { usedPct: 75, totalBytes: 1024000, swapUsedPct: 0 });
});

test("diskstats counts whole disks, not partitions, loops or LVM", () => {
  const io = parseDiskstats(`   8 0 sda 10 0 100 0 5 0 200 0 0 0 0
   8 1 sda1 10 0 100 0 5 0 200 0 0 0 0
 259 0 nvme0n1 1 0 1 0 1 0 2 0 0 0 0
 259 1 nvme0n1p1 1 0 1 0 1 0 2 0 0 0 0
   7 0 loop0 9 0 9 0 9 0 9 0 0 0 0
 253 0 dm-0 9 0 9 0 9 0 9 0 0 0 0`);
  assert.deepEqual(io, { read: 101 * 512, written: 202 * 512 });
});

test("pressure reads `some avg10`, or undefined when absent", () => {
  assert.equal(parsePressure("some avg10=12.34 avg60=1.00 avg300=0.00 total=1\nfull avg10=9.00 avg60=0 avg300=0 total=1"), 12.34);
  assert.equal(parsePressure(""), undefined);
});

test("rates use elapsed time and ignore counter resets", () => {
  assert.equal(ratePerSec(0, 5000, 5000), 1000);
  assert.equal(ratePerSec(5000, 10, 5000), 0);
  assert.equal(ratePerSec(0, 10, 0), 0);
});

test("buffer is bounded and keeps samples pushed while a send was in flight", () => {
  const buffer = new SampleBuffer<{ n: number }>(3);
  for (let n = 1; n <= 4; n++) buffer.push({ n });
  const batch = buffer.peekAll();
  assert.deepEqual(batch.map((x) => x.n), [2, 3, 4]);
  buffer.push({ n: 5 });
  buffer.remove(batch);
  assert.deepEqual(buffer.peekAll().map((x) => x.n), [5]);
});
