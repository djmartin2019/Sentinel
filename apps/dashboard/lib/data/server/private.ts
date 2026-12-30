import 'server-only';
import { hasSession } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { forecastDiskFull } from './forecast';
import type {
  DiskForecast,
  HostContextPeak,
  LiveSnapshot,
  Outage,
  TimelinePoint,
  TimelineRange,
} from './types';

// Every export checks the session itself and returns null without one, so a page or
// route that forgets to check still can't leak anything.

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const LIVE_WINDOW_MS = 5 * 60_000;
const LIVE_CACHE_MS = 4_000;
const MAX_POINTS = 336;

const RANGE_MS: Record<TimelineRange, number> = { '6h': 6 * HOUR_MS, '24h': DAY_MS, '7d': 7 * DAY_MS };

async function loadLive(): Promise<Omit<LiveSnapshot, 'ageMs'> | null> {
  const latest = await prisma.hostSample.findFirst({ orderBy: { sampledAt: 'desc' } });
  if (!latest) return null;
  const history = await prisma.hostSample.findMany({
    where: {
      hostId: latest.hostId,
      sampledAt: { gte: new Date(latest.sampledAt.getTime() - LIVE_WINDOW_MS) },
    },
    orderBy: { sampledAt: 'asc' },
    select: { sampledAt: true, cpuPct: true, memUsedPct: true },
  });
  return {
    sampledAt: latest.sampledAt.getTime(),
    cpuPct: latest.cpuPct,
    stealPct: latest.cpuStealPct,
    corePcts: latest.corePcts,
    load1: latest.load1,
    memPct: latest.memUsedPct,
    memTotalBytes: latest.memTotalBytes,
    swapPct: latest.swapUsedPct,
    diskPct: latest.diskUsedPct,
    diskReadBps: latest.diskReadBps,
    diskWriteBps: latest.diskWriteBps,
    netRxBps: latest.netRxBps,
    netTxBps: latest.netTxBps,
    psiCpuPct: latest.psiCpuPct,
    psiMemPct: latest.psiMemPct,
    psiIoPct: latest.psiIoPct,
    uptimeSec: latest.uptimeSec,
    history: history.map((h) => ({ t: h.sampledAt.getTime(), cpu: h.cpuPct, mem: h.memUsedPct })),
  };
}

let liveCache: { at: number; value: ReturnType<typeof loadLive> } | null = null;

/** Cached briefly so many open tabs cost the same as one. */
export async function getLiveSnapshot(): Promise<LiveSnapshot | null> {
  if (!(await hasSession())) return null;
  const now = Date.now();
  if (!liveCache || now - liveCache.at > LIVE_CACHE_MS) {
    const value = loadLive();
    liveCache = { at: now, value };
    value.catch(() => {
      liveCache = null; // don't serve a failed query for the rest of the window
    });
  }
  const snapshot = await liveCache.value;
  return snapshot && { ...snapshot, ageMs: Math.max(0, now - snapshot.sampledAt) };
}

const maxOrNull = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? Math.max(...known) : null;
};

/** Peaks, not averages: a 30-second spike is exactly what you're looking for here. */
export async function getTimeline(
  range: TimelineRange,
): Promise<{ points: TimelinePoint[]; outages: Outage[]; from: number; to: number } | null> {
  if (!(await hasSession())) return null;
  const to = Date.now();
  const from = to - RANGE_MS[range];

  const [rows, incidents] = await Promise.all([
    prisma.hostSample5m.findMany({
      where: { bucketStart: { gte: new Date(from) } },
      orderBy: { bucketStart: 'asc' },
    }),
    prisma.incident.findMany({
      where: {
        startedAt: { lte: new Date(to) },
        OR: [{ resolvedAt: null }, { resolvedAt: { gte: new Date(from) } }],
      },
      select: { id: true, startedAt: true, resolvedAt: true, target: { select: { name: true } } },
      orderBy: { startedAt: 'asc' },
    }),
  ]);

  const groupSize = Math.max(1, Math.ceil(rows.length / MAX_POINTS));
  const points: TimelinePoint[] = [];
  for (let i = 0; i < rows.length; i += groupSize) {
    const group = rows.slice(i, i + groupSize);
    points.push({
      t: group[0]!.bucketStart.getTime(),
      cpu: Math.max(...group.map((r) => r.cpuMax)),
      mem: Math.max(...group.map((r) => r.memMax)),
      steal: Math.max(...group.map((r) => r.stealMax)),
      psiCpu: maxOrNull(group.map((r) => r.psiCpuMax)),
      psiMem: maxOrNull(group.map((r) => r.psiMemMax)),
      psiIo: maxOrNull(group.map((r) => r.psiIoMax)),
    });
  }

  return {
    points,
    from,
    to,
    outages: incidents.map((i) => ({
      id: i.id,
      targetName: i.target.name,
      start: Math.max(from, i.startedAt.getTime()),
      end: i.resolvedAt?.getTime() ?? to,
    })),
  };
}

export async function getDiskForecast(): Promise<DiskForecast | null> {
  if (!(await hasSession())) return null;
  const rows = await prisma.$queryRaw<{ day: Date; used: number; pct: number }[]>`
    SELECT date_trunc('day', "bucketStart") AS day,
           AVG("diskUsedBytes") AS used,
           AVG("diskUsedPct") AS pct
    FROM "HostSample5m"
    WHERE "bucketStart" >= ${new Date(Date.now() - 30 * DAY_MS)}
    GROUP BY 1
    ORDER BY 1
  `;
  const latest = rows.at(-1);
  const capacity = latest && latest.pct > 0 ? latest.used / (latest.pct / 100) : 0;
  return forecastDiskFull(
    rows.map((r) => ({ t: r.day.getTime(), usedBytes: r.used })),
    capacity,
  );
}

const PEAK_KEYS = [
  'cpuPct',
  'cpuStealPct',
  'memUsedPct',
  'diskUsedPct',
  'psiCpuPct',
  'psiMemPct',
  'psiIoPct',
] as const satisfies readonly (keyof HostContextPeak)[];

/** Written by apps/checker/src/host/incident-context.ts. */
function parsePeak(json: unknown): HostContextPeak | null {
  const peak = (json as { peak?: Record<string, unknown> } | null)?.peak;
  if (!peak || typeof peak !== 'object') return null;
  const entries = PEAK_KEYS.map((k) => [k, typeof peak[k] === 'number' ? peak[k] : null]);
  return Object.fromEntries(entries) as HostContextPeak;
}

/** Peak server load around the start of each incident, keyed by incident id. */
export async function getIncidentHostContext(
  incidentIds: string[],
): Promise<Map<string, HostContextPeak> | null> {
  if (!(await hasSession())) return null;
  const rows = await prisma.incident.findMany({
    where: { id: { in: incidentIds } },
    select: { id: true, hostContext: true },
  });
  const result = new Map<string, HostContextPeak>();
  for (const row of rows) {
    const peak = parsePeak(row.hostContext);
    if (peak) result.set(row.id, peak);
  }
  return result;
}
