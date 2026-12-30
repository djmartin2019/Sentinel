import path from "node:path";

import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

import { log } from "../logger/logger.js";
import { createTokenCheck } from "./auth.js";
import { createRateLimiter } from "./rateLimit.js";
import { parseSamples, type ValidSample } from "./validation.js";

const PROTO_PATH = path.resolve(process.cwd(), "../../packages/proto/telemetry.proto");
const MAX_MESSAGE_BYTES = 128 * 1024;

type Reply = { accepted: number };

/** Clients only ever see a status and a fixed message; details stay in our logs. */
const fail = (code: grpc.status, details: string) => ({ code, details });

export function createServer(options: {
  token: string;
  save: (samples: ValidSample[]) => Promise<void>;
}): grpc.Server {
  const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    keepCase: false,
    longs: Number,
    defaults: true,
  });
  const service = (
    (grpc.loadPackageDefinition(packageDefinition).telemetry as grpc.GrpcObject)
      .v1 as grpc.GrpcObject
  ).TelemetryService as grpc.ServiceClientConstructor;

  const isAuthorized = createTokenCheck(options.token);
  const allow = createRateLimiter(2, 20);
  const logRejection = createRateLimiter(1 / 60, 5);

  const server = new grpc.Server({
    "grpc.max_receive_message_length": MAX_MESSAGE_BYTES,
    "grpc.max_concurrent_streams": 10,
  });

  server.addService(service.service, {
    SendSamples: async (
      call: grpc.ServerUnaryCall<unknown, Reply>,
      callback: grpc.sendUnaryData<Reply>,
    ) => {
      const reject = (code: grpc.status, details: string) => {
        if (logRejection()) log.warn({ code: grpc.status[code] }, "Rejected telemetry request");
        callback(fail(code, details));
      };

      if (!isAuthorized(call.metadata.get("authorization")[0])) {
        return reject(grpc.status.UNAUTHENTICATED, "unauthenticated");
      }
      if (!allow()) return reject(grpc.status.RESOURCE_EXHAUSTED, "rate limited");

      const samples = parseSamples(call.request);
      if (!samples) return reject(grpc.status.INVALID_ARGUMENT, "invalid samples");

      try {
        await options.save(samples);
        callback(null, { accepted: samples.length });
      } catch (error) {
        log.error({ err: error }, "Failed to store samples");
        callback(fail(grpc.status.INTERNAL, "internal error"));
      }
    },
  });

  return server;
}
