import { config } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const rootEnv = resolve(__dirname, "../../../.env");
if (existsSync(rootEnv)) {
  config({ path: rootEnv, quiet: true });
}

import * as grpc from "@grpc/grpc-js";
import { PrismaClient } from "@prisma/client";

import { loadEnv } from "./config/env.js";
import { insertSamples } from "./db/samples.repository.js";
import { createServer } from "./grpc/server.js";
import { log } from "./logger/logger.js";

async function main() {
  const env = loadEnv();
  const prisma = new PrismaClient();
  const server = createServer({
    token: env.TELEMETRY_TOKEN,
    save: (samples) => insertSamples(prisma, env.TELEMETRY_HOST_ID, samples),
  });

  const port = await new Promise<number>((resolvePort, reject) => {
    server.bindAsync(
      `${env.GRPC_HOST}:${env.GRPC_PORT}`,
      // Plaintext: only reachable on the private telemetry network. See docs/collector.md.
      grpc.ServerCredentials.createInsecure(),
      (error, bound) => (error ? reject(error) : resolvePort(bound)),
    );
  });
  log.info({ port, hostId: env.TELEMETRY_HOST_ID }, "Collector listening");

  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => {
      server.tryShutdown(() => {
        void prisma.$disconnect().finally(() => process.exit(0));
      });
      setTimeout(() => process.exit(0), 5000).unref();
    });
  }
}

main().catch((error: unknown) => {
  log.fatal({ err: error }, "Collector failed to start");
  process.exit(1);
});
