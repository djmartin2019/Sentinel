import type { Prisma } from "@prisma/client";

import { prisma } from "../db/prisma";
import { logger } from "../logger/logger";

const BEFORE_MS = 5 * 60_000;
const AFTER_MS = 60_000;

/**
 * Peak server load around the start of an outage, stored on the incident because
 * raw samples are pruned after 48h. Returns undefined when there's no telemetry, and
 * never throws: context must not stop an incident from being recorded.
 */
export async function captureHostContext(
    startedAt: Date,
): Promise<Prisma.InputJsonObject | undefined> {
    try {
        const from = new Date(startedAt.getTime() - BEFORE_MS);
        const to = new Date(startedAt.getTime() + AFTER_MS);
        const peak = await prisma.hostSample.aggregate({
            where: { sampledAt: { gte: from, lte: to } },
            _count: true,
            _max: {
                cpuPct: true,
                cpuStealPct: true,
                memUsedPct: true,
                diskUsedPct: true,
                psiCpuPct: true,
                psiMemPct: true,
                psiIoPct: true,
            },
        });
        if (peak._count === 0) return undefined;
        return { from: from.toISOString(), to: to.toISOString(), samples: peak._count, peak: peak._max };
    } catch (err) {
        logger.error({ err }, "Could not capture server health for incident");
        return undefined;
    }
}
