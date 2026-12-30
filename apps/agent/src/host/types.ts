/** Mirrors telemetry.v1.HostSample in packages/proto/telemetry.proto. */
export type HostSample = {
  timestampMs: number;
  cpuPct: number;
  cpuStealPct: number;
  cpuIowaitPct: number;
  corePcts: number[];
  load1: number;
  memUsedPct: number;
  memTotalBytes: number;
  swapUsedPct: number;
  diskUsedPct: number;
  diskUsedBytes: number;
  diskReadBps: number;
  diskWriteBps: number;
  netRxBps?: number;
  netTxBps?: number;
  psiCpuPct?: number;
  psiMemPct?: number;
  psiIoPct?: number;
  uptimeSec: number;
};
