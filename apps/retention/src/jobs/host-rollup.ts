import { prisma } from "../db/prisma";
import { logger } from "../logger/logger";

export const RAW_HOST_RETENTION_HOURS = 48;
export const HOST_5M_RETENTION_DAYS = 90;

// Stay an hour inside the raw window: a bucket whose samples are partly pruned
// must never be recomputed from what's left.
const LOOKBACK_HOURS = RAW_HOST_RETENTION_HOURS - 1;

const BUCKET = `to_timestamp(floor(extract(epoch FROM s."sampledAt") / 300) * 300) AT TIME ZONE 'UTC'`;
const NOW_UTC = `(NOW() AT TIME ZONE 'UTC')`;

const METRICS: Record<string, string> = {
    samples: "COUNT(*)::int",
    cpuAvg: 'AVG(s."cpuPct")',
    cpuMax: 'MAX(s."cpuPct")',
    stealAvg: 'AVG(s."cpuStealPct")',
    stealMax: 'MAX(s."cpuStealPct")',
    memAvg: 'AVG(s."memUsedPct")',
    memMax: 'MAX(s."memUsedPct")',
    diskUsedPct: 'AVG(s."diskUsedPct")',
    diskUsedBytes: 'AVG(s."diskUsedBytes")',
    psiCpuAvg: 'AVG(s."psiCpuPct")',
    psiCpuMax: 'MAX(s."psiCpuPct")',
    psiMemAvg: 'AVG(s."psiMemPct")',
    psiMemMax: 'MAX(s."psiMemPct")',
    psiIoAvg: 'AVG(s."psiIoPct")',
    psiIoMax: 'MAX(s."psiIoPct")',
};

const columns = Object.keys(METRICS);

/** Upserts every completed 5-minute bucket in the lookback window. */
const ROLLUP_SQL = `
INSERT INTO "HostSample5m" ("hostId", "bucketStart", ${columns.map((c) => `"${c}"`).join(", ")})
SELECT s."hostId", ${BUCKET} AS bucket, ${Object.values(METRICS).join(", ")}
FROM "HostSample" s
WHERE s."sampledAt" >= to_timestamp(ceil(extract(epoch FROM NOW() - interval '${LOOKBACK_HOURS} hours') / 300) * 300) AT TIME ZONE 'UTC'
  AND s."sampledAt" < to_timestamp(floor(extract(epoch FROM NOW()) / 300) * 300) AT TIME ZONE 'UTC'
GROUP BY s."hostId", bucket
ON CONFLICT ("hostId", "bucketStart") DO UPDATE SET
  ${columns.map((c) => `"${c}" = EXCLUDED."${c}"`).join(",\n  ")}`;

const PRUNE_RAW_SQL = `
DELETE FROM "HostSample"
WHERE "sampledAt" < ${NOW_UTC} - interval '${RAW_HOST_RETENTION_HOURS} hours'`;

const PRUNE_5M_SQL = `
DELETE FROM "HostSample5m"
WHERE "bucketStart" < ${NOW_UTC} - interval '${HOST_5M_RETENTION_DAYS} days'`;

export async function runHostTelemetryRetention(): Promise<void> {
    const rolledUp = await prisma.$executeRawUnsafe(ROLLUP_SQL);
    const prunedRaw = await prisma.$executeRawUnsafe(PRUNE_RAW_SQL);
    const pruned5m = await prisma.$executeRawUnsafe(PRUNE_5M_SQL);
    logger.info({ rolledUp, prunedRaw, pruned5m }, "Host telemetry retention finished");
}
