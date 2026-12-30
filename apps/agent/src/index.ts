import { config } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const rootEnv = resolve(__dirname, "../../../.env");
if (existsSync(rootEnv)) {
  config({ path: rootEnv, quiet: true });
}

import { loadEnv } from "./config/env.js";
import {
  createTelemetryClient,
  isPermanentRejection,
  sendSamples,
} from "./grpc/telemetry.client.js";
import { SampleBuffer } from "./host/buffer.js";
import { createSampler } from "./host/sampler.js";
import type { HostSample } from "./host/types.js";
import { log } from "./logger/logger.js";
import { startScheduler } from "./scheduler/scheduler.js";

const BUFFER_SAMPLES = 60; // 5 minutes at the default interval

const env = loadEnv();
const client = createTelemetryClient(env.COLLECTOR_GRPC_URL);
const sample = createSampler({ net: env.HOST_NET_PATH, disk: env.HOST_DISK_PATH });
const buffer = new SampleBuffer<HostSample>(BUFFER_SAMPLES);
let failing = false;

async function tick(): Promise<void> {
  const reading = await sample();
  if (reading) buffer.push(reading);
  const batch = buffer.peekAll();
  if (batch.length === 0) return;

  try {
    await sendSamples(client, batch, env.TELEMETRY_TOKEN, env.GRPC_RPC_TIMEOUT_MS);
    buffer.remove(batch);
  } catch (error) {
    if (isPermanentRejection(error)) buffer.remove(batch);
    throw error;
  }

  if (failing) log.info({ sent: batch.length }, "Collector reachable again");
  failing = false;
}

log.info({ intervalMs: env.METRICS_INTERVAL_MS }, "Starting telemetry agent");

const stop = startScheduler(tick, {
  intervalMs: env.METRICS_INTERVAL_MS,
  timeoutMs: env.TICK_TIMEOUT_MS,
  onError: (error) => {
    // Log the first failure, not one line every 5 seconds.
    if (!failing) log.error({ err: error, buffered: buffer.size }, "Failed to report samples");
    failing = true;
  },
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    stop();
    client.close();
    process.exit(0);
  });
}
