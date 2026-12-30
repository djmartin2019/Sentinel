import { prisma } from "../db/prisma";
import { logger } from "../logger/logger";
import { formatDuration, notify } from "../notifications/push";
import { evaluate, WINDOW_MS, type HostAlert, type Reading } from "./alert-rules";

type Message = { title: string; body: string };

function raisedMessage(alert: HostAlert, lastSeen: Date, latest: Reading | undefined): Message {
    const disk = `${Math.round(latest?.diskUsedPct ?? 0)}% used`;
    switch (alert) {
        case "silent":
            return {
                title: "🟠 Server telemetry stopped",
                body: `No readings for ${formatDuration(Date.now() - lastSeen.getTime())}. Uptime checks are still running.`,
            };
        case "memory":
            return {
                title: "🟠 Server is low on memory",
                body: `${Math.round(latest?.memUsedPct ?? 0)}% used for at least 5 minutes`,
            };
        case "disk-warn":
            return { title: "🟠 Server disk is filling up", body: disk };
        case "disk-critical":
            return { title: "🔴 Server disk is almost full", body: disk };
    }
}

async function reconcileHost(hostId: string, lastSeen: Date): Promise<void> {
    const now = Date.now();
    const [readings, states] = await Promise.all([
        prisma.hostSample.findMany({
            where: { hostId, sampledAt: { gte: new Date(now - WINDOW_MS) } },
            orderBy: { sampledAt: "desc" },
            select: { sampledAt: true, memUsedPct: true, diskUsedPct: true },
        }),
        prisma.hostAlertState.findMany({ where: { hostId } }),
    ]);
    const active = new Set(states.filter((s) => s.active).map((s) => s.alert));
    const verdicts = evaluate(lastSeen, readings, now);

    const raised: HostAlert[] = [];
    for (const [alert, verdict] of Object.entries(verdicts) as [HostAlert, boolean | undefined][]) {
        if (verdict === undefined || verdict === active.has(alert)) continue;
        await prisma.hostAlertState.upsert({
            where: { hostId_alert: { hostId, alert } },
            create: { hostId, alert, active: verdict },
            update: { active: verdict },
        });
        if (verdict) raised.push(alert);
        logger.info({ hostId, alert, active: verdict }, "Host alert changed");
    }

    for (const alert of raised) {
        // Jumping straight to critical shouldn't send two notifications.
        if (alert === "disk-warn" && raised.includes("disk-critical")) continue;
        await notify({
            ...raisedMessage(alert, lastSeen, readings[0]),
            url: "/server",
            tag: `host-${alert}`,
        });
    }
}

/** Does nothing until telemetry has reported at least once. */
export async function runHostAlerts(): Promise<void> {
    const hosts = await prisma.hostSample.groupBy({ by: ["hostId"], _max: { sampledAt: true } });
    for (const host of hosts) {
        if (host._max.sampledAt) await reconcileHost(host.hostId, host._max.sampledAt);
    }
}
