/** Pure parsers for Linux /proc text. No I/O, so they can be tested with saved samples. */

export type CpuTimes = { busy: number; steal: number; iowait: number; total: number };
export type IoCounters = { read: number; written: number };

const SECTOR_BYTES = 512; // /proc/diskstats always counts 512-byte sectors
const WHOLE_DISK = /^(sd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme\d+n\d+|mmcblk\d+)$/;

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return round(Math.min(100, Math.max(0, value)));
}

function parseCpuLine(fields: string[]): CpuTimes {
  const n = fields.map(Number);
  // user nice system idle iowait irq softirq steal (guest time is already inside user)
  const [user = 0, nice = 0, system = 0, idle = 0, iowait = 0, irq = 0, softirq = 0, steal = 0] = n;
  const busy = user + nice + system + irq + softirq;
  return { busy, steal, iowait, total: busy + idle + iowait + steal };
}

export function parseStat(text: string): { all: CpuTimes; cores: CpuTimes[] } {
  let all: CpuTimes | undefined;
  const cores: CpuTimes[] = [];
  for (const line of text.split("\n")) {
    const [name, ...fields] = line.trim().split(/\s+/);
    if (name === "cpu") all = parseCpuLine(fields);
    else if (name && /^cpu\d+$/.test(name)) cores.push(parseCpuLine(fields));
  }
  if (!all) throw new Error("/proc/stat has no cpu line");
  return { all, cores };
}

/** Share of elapsed CPU time between two readings. */
export function cpuShare(prev: CpuTimes, next: CpuTimes, key: "busy" | "steal" | "iowait"): number {
  const total = next.total - prev.total;
  return total > 0 ? clampPct(((next[key] - prev[key]) / total) * 100) : 0;
}

export function parseMeminfo(text: string): {
  usedPct: number;
  totalBytes: number;
  swapUsedPct: number;
} {
  const kb = new Map<string, number>();
  for (const line of text.split("\n")) {
    const match = /^(\w+):\s+(\d+)/.exec(line);
    if (match) kb.set(match[1]!, Number(match[2]));
  }
  const total = kb.get("MemTotal");
  const available = kb.get("MemAvailable");
  if (!total || available === undefined) throw new Error("/proc/meminfo is missing memory totals");
  const swapTotal = kb.get("SwapTotal") ?? 0;
  const swapFree = kb.get("SwapFree") ?? 0;
  return {
    usedPct: clampPct(((total - available) / total) * 100),
    totalBytes: total * 1024,
    swapUsedPct: swapTotal > 0 ? clampPct(((swapTotal - swapFree) / swapTotal) * 100) : 0,
  };
}

/** Totals over whole disks only, so partitions and LVM layers aren't counted twice. */
export function parseDiskstats(text: string): IoCounters {
  const totals = { read: 0, written: 0 };
  for (const line of text.split("\n")) {
    const f = line.trim().split(/\s+/);
    if (!f[2] || !WHOLE_DISK.test(f[2])) continue;
    totals.read += Number(f[5] ?? 0) * SECTOR_BYTES;
    totals.written += Number(f[9] ?? 0) * SECTOR_BYTES;
  }
  return totals;
}

/** The `some avg10` figure: % of the last 10s in which at least one task was stalled. */
export function parsePressure(text: string): number | undefined {
  const match = /^some avg10=([\d.]+)/m.exec(text);
  return match ? clampPct(Number(match[1])) : undefined;
}

/** Bytes per second. A counter that went backwards was reset, so report 0, not a spike. */
export function ratePerSec(prev: number, next: number, elapsedMs: number): number {
  if (elapsedMs <= 0 || next < prev) return 0;
  return Math.round(((next - prev) / elapsedMs) * 1000);
}

export function firstNumber(text: string): number {
  const value = Number(text.trim().split(/\s+/)[0]);
  if (!Number.isFinite(value)) throw new Error("expected a number");
  return value;
}
