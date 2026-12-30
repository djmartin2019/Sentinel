import { z } from "zod";

const schema = z.object({
  COLLECTOR_GRPC_URL: z.string().min(1).default("127.0.0.1:50051"),
  TELEMETRY_TOKEN: z.string().trim().min(32, "must be at least 32 characters"),
  METRICS_INTERVAL_MS: z.coerce.number().int().min(1000).default(5000),
  GRPC_RPC_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
  TICK_TIMEOUT_MS: z.coerce.number().int().positive().default(4500),
  /** Where the host's /sys/class/net is mounted. */
  HOST_NET_PATH: z.string().default("/host/sys/class/net"),
  /** Any directory on the filesystem to measure. */
  HOST_DISK_PATH: z.string().default("/host/disk"),
});

export type AgentEnv = z.infer<typeof schema>;

export function loadEnv(): AgentEnv {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Name the variables, never echo their values.
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid agent configuration — ${problems.join("; ")}`);
  }
  return parsed.data;
}
