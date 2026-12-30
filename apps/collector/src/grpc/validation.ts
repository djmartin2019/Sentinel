import { z } from "zod";

export const MAX_BATCH = 120;
const MAX_AGE_MS = 15 * 60_000;
const MAX_FUTURE_MS = 60_000;

const pct = z.number().min(0).max(100);
const amount = z.number().min(0).max(1e18);

const hostSample = z.object({
  timestampMs: z.number().int(),
  cpuPct: pct,
  cpuStealPct: pct,
  cpuIowaitPct: pct,
  corePcts: z.array(pct).max(256),
  load1: z.number().min(0).max(1e6),
  memUsedPct: pct,
  memTotalBytes: amount,
  swapUsedPct: pct,
  diskUsedPct: pct,
  diskUsedBytes: amount,
  diskReadBps: amount,
  diskWriteBps: amount,
  netRxBps: amount.optional(),
  netTxBps: amount.optional(),
  psiCpuPct: pct.optional(),
  psiMemPct: pct.optional(),
  psiIoPct: pct.optional(),
  uptimeSec: amount,
});

export type ValidSample = z.infer<typeof hostSample>;

const request = z.object({ samples: z.array(hostSample).min(1).max(MAX_BATCH) });

/** All or nothing: returns undefined if any sample is malformed or its clock is implausible. */
export function parseSamples(input: unknown, now = Date.now()): ValidSample[] | undefined {
  const parsed = request.safeParse(input);
  if (!parsed.success) return undefined;
  const { samples } = parsed.data;
  const plausible = samples.every(
    (s) => s.timestampMs >= now - MAX_AGE_MS && s.timestampMs <= now + MAX_FUTURE_MS,
  );
  return plausible ? samples : undefined;
}
