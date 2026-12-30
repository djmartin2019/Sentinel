import path from "node:path";

import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

import type { HostSample } from "../host/types.js";

const PROTO_PATH = path.resolve(process.cwd(), "../../packages/proto/telemetry.proto");

// Load proto ONCE when this file is imported
const packageDefinition = protoLoader.loadSync(PROTO_PATH, { keepCase: false, longs: Number });
const TelemetryService = (
  (grpc.loadPackageDefinition(packageDefinition).telemetry as grpc.GrpcObject).v1 as grpc.GrpcObject
).TelemetryService as grpc.ServiceClientConstructor;

export type TelemetryClient = grpc.Client & {
  SendSamples: (
    request: { samples: HostSample[] },
    metadata: grpc.Metadata,
    options: grpc.CallOptions,
    callback: grpc.requestCallback<{ accepted: number }>,
  ) => void;
};

/**
 * Plaintext by design: agent and collector share a private, single-host Docker network.
 * Switch to TLS with per-host credentials before sending samples between machines.
 */
export function createTelemetryClient(collectorUrl: string): TelemetryClient {
  return new TelemetryService(collectorUrl, grpc.credentials.createInsecure(), {
    "grpc.keepalive_time_ms": 30_000,
    "grpc.keepalive_timeout_ms": 5_000,
    "grpc.max_reconnect_backoff_ms": 10_000,
  }) as unknown as TelemetryClient;
}

export function sendSamples(
  client: TelemetryClient,
  samples: HostSample[],
  token: string,
  timeoutMs: number,
): Promise<number> {
  const metadata = new grpc.Metadata();
  metadata.set("authorization", `Bearer ${token}`);
  const deadline = new Date(Date.now() + timeoutMs);
  return new Promise((resolve, reject) => {
    client.SendSamples({ samples }, metadata, { deadline }, (error, response) => {
      if (error) reject(error);
      else resolve(response?.accepted ?? 0);
    });
  });
}

/** The collector will never accept this batch, so retrying it would block newer samples. */
export function isPermanentRejection(error: unknown): boolean {
  return (error as Partial<grpc.ServiceError>)?.code === grpc.status.INVALID_ARGUMENT;
}
