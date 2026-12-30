import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  TELEMETRY_TOKEN: z.string().trim().min(32, "must be at least 32 characters"),
  /** Name stored for the host that holds TELEMETRY_TOKEN. Not taken from the agent. */
  TELEMETRY_HOST_ID: z
    .string()
    .regex(/^[a-z0-9-]{1,32}$/)
    .default("vps"),
  GRPC_HOST: z.string().default("0.0.0.0"),
  GRPC_PORT: z.coerce.number().int().min(0).max(65535).default(50051),
});

export type CollectorEnv = z.infer<typeof schema>;

export function loadEnv(): CollectorEnv {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Name the variables, never echo their values.
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid collector configuration — ${problems.join("; ")}`);
  }
  return parsed.data;
}
