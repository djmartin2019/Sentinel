import { access, readdir, readFile, statfs } from "node:fs/promises";
import path from "node:path";

import {
  clampPct,
  cpuShare,
  firstNumber,
  parseDiskstats,
  parseMeminfo,
  parsePressure,
  parseStat,
  ratePerSec,
  round,
  type IoCounters,
} from "./parsers.js";
import type { HostSample } from "./types.js";

type Counters = {
  at: number;
  cpu: ReturnType<typeof parseStat>;
  disk: IoCounters;
  net?: { rx: number; tx: number };
};

const read = (file: string) => readFile(file, "utf8");

async function readPressure(resource: "cpu" | "memory" | "io"): Promise<number | undefined> {
  try {
    return parsePressure(await read(`/proc/pressure/${resource}`));
  } catch {
    return undefined; // kernel built or booted without PSI
  }
}

/** Sums physical interfaces only (they have a `device` link); names never leave this function. */
async function readNet(netPath: string): Promise<{ rx: number; tx: number } | undefined> {
  try {
    const totals = { rx: 0, tx: 0 };
    let found = false;
    for (const name of await readdir(netPath)) {
      const dir = path.join(netPath, name);
      try {
        await access(path.join(dir, "device"));
        const [rx, tx] = await Promise.all([
          read(path.join(dir, "statistics/rx_bytes")),
          read(path.join(dir, "statistics/tx_bytes")),
        ]);
        totals.rx += firstNumber(rx);
        totals.tx += firstNumber(tx);
        found = true;
      } catch {
        continue; // virtual interface (docker bridges, veth, loopback)
      }
    }
    return found ? totals : undefined;
  } catch {
    return undefined;
  }
}

async function readCounters(netPath: string): Promise<Counters> {
  const [stat, disk, net] = await Promise.all([
    read("/proc/stat"),
    read("/proc/diskstats"),
    readNet(netPath),
  ]);
  return { at: Date.now(), cpu: parseStat(stat), disk: parseDiskstats(disk), net };
}

/**
 * Reads host health from /proc, /sys and statfs. Runs no commands and needs no privileges:
 * these /proc files describe the whole machine even inside a container.
 */
export function createSampler(paths: { net: string; disk: string }) {
  let prev: Counters | undefined;

  /** Returns undefined on the first call, because rates need two readings. */
  return async function sample(): Promise<HostSample | undefined> {
    const [next, meminfo, loadavg, uptime, fs, psiCpuPct, psiMemPct, psiIoPct] = await Promise.all([
      readCounters(paths.net),
      read("/proc/meminfo"),
      read("/proc/loadavg"),
      read("/proc/uptime"),
      statfs(paths.disk),
      readPressure("cpu"),
      readPressure("memory"),
      readPressure("io"),
    ]);
    const last = prev;
    prev = next;
    if (!last) return undefined;

    const elapsed = next.at - last.at;
    const mem = parseMeminfo(meminfo);
    const usedBlocks = fs.blocks - fs.bfree;
    const net =
      next.net && last.net
        ? {
            netRxBps: ratePerSec(last.net.rx, next.net.rx, elapsed),
            netTxBps: ratePerSec(last.net.tx, next.net.tx, elapsed),
          }
        : {};

    return {
      timestampMs: next.at,
      cpuPct: cpuShare(last.cpu.all, next.cpu.all, "busy"),
      cpuStealPct: cpuShare(last.cpu.all, next.cpu.all, "steal"),
      cpuIowaitPct: cpuShare(last.cpu.all, next.cpu.all, "iowait"),
      corePcts: next.cpu.cores.map((core, i) =>
        last.cpu.cores[i] ? cpuShare(last.cpu.cores[i], core, "busy") : 0,
      ),
      load1: round(firstNumber(loadavg)),
      memUsedPct: mem.usedPct,
      memTotalBytes: mem.totalBytes,
      swapUsedPct: mem.swapUsedPct,
      // Same basis as `df`: space reserved for root doesn't count as available.
      diskUsedPct: clampPct((usedBlocks / (usedBlocks + fs.bavail)) * 100),
      // Exact on ext4/xfs/btrfs. Some network mounts scale it by a constant, which the
      // disk forecast tolerates because it only uses this relative to diskUsedPct.
      diskUsedBytes: usedBlocks * fs.bsize,
      diskReadBps: ratePerSec(last.disk.read, next.disk.read, elapsed),
      diskWriteBps: ratePerSec(last.disk.written, next.disk.written, elapsed),
      ...net,
      ...(psiCpuPct !== undefined && { psiCpuPct }),
      ...(psiMemPct !== undefined && { psiMemPct }),
      ...(psiIoPct !== undefined && { psiIoPct }),
      uptimeSec: Math.floor(firstNumber(uptime)),
    };
  };
}
