/** Pure alert decisions, kept free of I/O so they can be tested. */

export const DISK_WARN_PCT = 85;
export const DISK_CRITICAL_PCT = 95;
const DISK_CLEAR_MARGIN = 5;

export const MEM_HIGH_PCT = 90; // i.e. less than 10% available
const MEM_CLEAR_PCT = 85;

export const WINDOW_MS = 5 * 60_000;
/** Ignore windows with too little data to call a condition sustained. */
const MIN_WINDOW_SAMPLES = 20;

export const SILENT_AFTER_MS = 3 * 60_000;

export type HostAlert = "silent" | "memory" | "disk-warn" | "disk-critical";

export type Reading = { sampledAt: Date; memUsedPct: number; diskUsedPct: number };

/** true = should be active, false = has clearly recovered, undefined = leave as is. */
export type Verdict = boolean | undefined;

function threshold(value: number, raiseAt: number, clearBelow: number): Verdict {
    if (value >= raiseAt) return true;
    if (value < clearBelow) return false;
    return undefined;
}

/** `readings` is newest first and limited to the last WINDOW_MS. */
export function evaluate(
    lastSeen: Date,
    readings: Reading[],
    now: number,
): Record<HostAlert, Verdict> {
    const silent = now - lastSeen.getTime() > SILENT_AFTER_MS;
    const latest = readings[0];
    if (silent || !latest) {
        // Old readings say nothing about disk or memory right now.
        return { silent, memory: undefined, "disk-warn": undefined, "disk-critical": undefined };
    }

    let memory: Verdict;
    if (readings.length >= MIN_WINDOW_SAMPLES) {
        if (readings.every((r) => r.memUsedPct > MEM_HIGH_PCT)) memory = true;
        else if (readings.every((r) => r.memUsedPct < MEM_CLEAR_PCT)) memory = false;
    }

    return {
        silent: false,
        memory,
        "disk-warn": threshold(latest.diskUsedPct, DISK_WARN_PCT, DISK_WARN_PCT - DISK_CLEAR_MARGIN),
        "disk-critical": threshold(
            latest.diskUsedPct,
            DISK_CRITICAL_PCT,
            DISK_CRITICAL_PCT - DISK_CLEAR_MARGIN,
        ),
    };
}
