import assert from "node:assert/strict";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";

import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

import { createRateLimiter } from "./rateLimit.js";
import { createServer } from "./server.js";
import { MAX_BATCH, type ValidSample } from "./validation.js";

const TOKEN = "t".repeat(40);
let server: grpc.Server;
let client: any;
let saved: ValidSample[][] = [];
let failSave = false;

const sample = (over: object = {}) => ({
  timestampMs: Date.now(), cpuPct: 1, cpuStealPct: 0, cpuIowaitPct: 0, corePcts: [1, 2], load1: 0.5,
  memUsedPct: 40, memTotalBytes: 1e9, swapUsedPct: 0, diskUsedPct: 50, diskUsedBytes: 1e10,
  diskReadBps: 0, diskWriteBps: 0, uptimeSec: 10, ...over,
});

function send(samples: object[], auth: string | null = `Bearer ${TOKEN}`): Promise<any> {
  const metadata = new grpc.Metadata();
  if (auth) metadata.set("authorization", auth);
  return new Promise((resolve, reject) =>
    client.SendSamples({ samples }, metadata, (e: Error | null, r: unknown) => (e ? reject(e) : resolve(r))));
}
const code = (c: grpc.status) => (e: any) => e.code === c;

before(async () => {
  server = createServer({
    token: TOKEN,
    save: async (s) => { if (failSave) throw new Error("secret db detail"); saved.push(s); },
  });
  const port = await new Promise<number>((res, rej) =>
    server.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? rej(e) : res(p))));
  const def = protoLoader.loadSync(path.resolve(process.cwd(), "../../packages/proto/telemetry.proto"));
  const Svc = (grpc.loadPackageDefinition(def) as any).telemetry.v1.TelemetryService;
  client = new Svc(`127.0.0.1:${port}`, grpc.credentials.createInsecure());
});
after(() => { client.close(); server.forceShutdown(); });
beforeEach(() => { saved = []; failSave = false; });

test("stores a valid batch and leaves unset optional metrics undefined", async () => {
  assert.equal((await send([sample(), sample({ psiMemPct: 0 })])).accepted, 2);
  assert.equal(saved[0]![0]!.psiMemPct, undefined);
  assert.equal(saved[0]![1]!.psiMemPct, 0);
  assert.deepEqual(saved[0]![0]!.corePcts, [1, 2]);
});

test("rejects missing, wrong and malformed tokens", async () => {
  for (const auth of [null, "Bearer wrong", TOKEN, `Bearer ${TOKEN}x`]) {
    await assert.rejects(send([sample()], auth), code(grpc.status.UNAUTHENTICATED));
  }
  assert.equal(saved.length, 0);
});

test("rejects bad values, bad clocks and empty or oversized batches", async () => {
  const bad = [
    [sample({ cpuPct: 101 })], [sample({ memUsedPct: NaN })], [sample({ diskUsedBytes: -1 })],
    [sample({ load1: Infinity })], [sample({ timestampMs: Date.now() - 3_600_000 })],
    [sample({ timestampMs: Date.now() + 3_600_000 })], [sample(), sample({ psiIoPct: 500 })], [],
    Array.from({ length: MAX_BATCH + 1 }, () => sample()),
  ];
  for (const batch of bad) await assert.rejects(send(batch), code(grpc.status.INVALID_ARGUMENT));
  assert.equal(saved.length, 0);
});

test("rejects messages over the size cap", async () => {
  await assert.rejects(send([sample({ corePcts: Array(50_000).fill(1) })]), code(grpc.status.RESOURCE_EXHAUSTED));
  assert.equal(saved.length, 0);
});

test("storage errors never reach the client", async () => {
  failSave = true;
  await assert.rejects(send([sample()]), (e: any) =>
    e.code === grpc.status.INTERNAL && !e.message.includes("secret"));
});

test("rate limiter allows a burst, then refills", () => {
  let t = 0;
  const allow = createRateLimiter(2, 3, () => t);
  assert.deepEqual([allow(), allow(), allow(), allow()], [true, true, true, false]);
  t = 500;
  assert.deepEqual([allow(), allow()], [true, false]);
});
