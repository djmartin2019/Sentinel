import 'server-only';
import { prisma } from '@/lib/db';
import type { PublicServerSummary } from './types';

const BUCKET_MS = 5 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const STALE_AFTER_MS = 20 * 60_000;

/**
 * Safe for anonymous visitors: whole percentages from completed 5-minute buckets,
 * so nobody can watch the effect of an attack in real time. Never reads raw samples.
 */
export async function getPublicServerSummary(): Promise<PublicServerSummary | null> {
  const rows = await prisma.hostSample5m.findMany({
    where: { bucketStart: { gte: new Date(Date.now() - DAY_MS) } },
    orderBy: { bucketStart: 'asc' },
    select: { bucketStart: true, cpuAvg: true, memAvg: true, diskUsedPct: true },
  });
  const latest = rows.at(-1);
  if (!latest) return null;

  const updatedAt = latest.bucketStart.getTime() + BUCKET_MS;
  return {
    updatedAt: new Date(updatedAt).toISOString(),
    stale: Date.now() - updatedAt > STALE_AFTER_MS,
    cpuPct: Math.round(latest.cpuAvg),
    memPct: Math.round(latest.memAvg),
    diskPct: Math.round(latest.diskUsedPct),
    trend: rows.map((r) => ({
      t: r.bucketStart.getTime(),
      cpu: Math.round(r.cpuAvg),
      mem: Math.round(r.memAvg),
    })),
  };
}
