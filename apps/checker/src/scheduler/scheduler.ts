import { runHostAlerts } from "../host/alerts";
import { runChecks } from "../services/checker.service";
import { logger } from "../logger/logger";

function runChecksSafe() {
    runChecks().catch((err) => {
        logger.error({ err }, "Check cycle failed");
    });
}

/** On its own timer so slow or failing host alerts never delay uptime checks. */
let hostAlertsRunning = false;
async function runHostAlertsSafe() {
    if (hostAlertsRunning) return;
    hostAlertsRunning = true;
    try {
        await runHostAlerts();
    } catch (err) {
        logger.error({ err }, "Host alerts failed");
    } finally {
        hostAlertsRunning = false;
    }
}

export function startScheduler() {
    logger.info("Starting scheduler");

    runChecksSafe();

    setInterval(runChecksSafe, 60_000);
    setInterval(() => void runHostAlertsSafe(), 60_000);
}
