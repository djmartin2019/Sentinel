import assert from "node:assert/strict";
import { test } from "node:test";

import { evaluate, type Reading } from "./alert-rules";

const NOW = Date.UTC(2026, 11, 30, 12);
const readings = (n: number, mem: number, disk = 50): Reading[] =>
    Array.from({ length: n }, (_, i) => ({
        sampledAt: new Date(NOW - i * 5000), memUsedPct: mem, diskUsedPct: disk,
    }));
const run = (r: Reading[]) => evaluate(r[0]!.sampledAt, r, NOW);

test("healthy host clears everything", () =>
    assert.deepEqual(run(readings(60, 40)), {
        silent: false, memory: false, "disk-warn": false, "disk-critical": false,
    }));

test("memory must stay high for the whole window", () => {
    assert.equal(run(readings(60, 95)).memory, true);
    const dip = readings(60, 95);
    dip[30]!.memUsedPct = 80;
    assert.equal(run(dip).memory, undefined);
    assert.equal(run(readings(5, 95)).memory, undefined);
    assert.equal(run(readings(60, 87)).memory, undefined);
});

test("disk raises at each threshold and clears only after a clear drop", () => {
    const disk = (pct: number) => {
        const v = run(readings(60, 40, pct));
        return [v["disk-warn"], v["disk-critical"]];
    };
    assert.deepEqual(disk(96), [true, true]);
    assert.deepEqual(disk(92), [true, undefined]);
    assert.deepEqual(disk(86), [true, false]);
    assert.deepEqual(disk(82), [undefined, false]);
    assert.deepEqual(disk(79), [false, false]);
});

test("a silent agent raises only the silent alert", () => {
    const v = evaluate(new Date(NOW - 200_000), readings(60, 99, 99), NOW);
    assert.deepEqual(v, {
        silent: true, memory: undefined, "disk-warn": undefined, "disk-critical": undefined,
    });
});
