/** Everything an anonymous visitor may see. Add fields here only if they're safe to publish. */
export type PublicServerSummary = {
  /** End of the newest completed 5-minute bucket. */
  updatedAt: string;
  stale: boolean;
  cpuPct: number;
  memPct: number;
  diskPct: number;
  trend: { t: number; cpu: number; mem: number }[];
};

export type LivePoint = { t: number; cpu: number; mem: number };

/** Private: send only to a valid session. */
export type LiveSnapshot = {
  sampledAt: number;
  /** Age when sent, measured on the server so a wrong browser clock doesn't matter. */
  ageMs: number;
  cpuPct: number;
  stealPct: number;
  corePcts: number[];
  load1: number;
  memPct: number;
  memTotalBytes: number;
  swapPct: number;
  diskPct: number;
  diskReadBps: number;
  diskWriteBps: number;
  netRxBps: number | null;
  netTxBps: number | null;
  psiCpuPct: number | null;
  psiMemPct: number | null;
  psiIoPct: number | null;
  uptimeSec: number;
  /** About the last 5 minutes, oldest first. */
  history: LivePoint[];
};

export type TimelinePoint = {
  t: number;
  cpu: number;
  mem: number;
  steal: number;
  psiCpu: number | null;
  psiMem: number | null;
  psiIo: number | null;
};

export type Outage = { id: string; targetName: string; start: number; end: number };

export type DiskForecast =
  | { kind: 'collecting'; daysCollected: number }
  | { kind: 'stable' }
  | { kind: 'unclear' }
  | { kind: 'filling'; days: number };

export type HostContextPeak = {
  cpuPct: number | null;
  cpuStealPct: number | null;
  memUsedPct: number | null;
  diskUsedPct: number | null;
  psiCpuPct: number | null;
  psiMemPct: number | null;
  psiIoPct: number | null;
};

export const TIMELINE_RANGES = ['6h', '24h', '7d'] as const;
export type TimelineRange = (typeof TIMELINE_RANGES)[number];

export function parseTimelineRange(value: unknown): TimelineRange {
  return TIMELINE_RANGES.find((r) => r === value) ?? '24h';
}
