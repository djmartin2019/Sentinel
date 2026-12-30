import pino from "pino";

export const log = pino({ name: "collector", level: process.env.LOG_LEVEL ?? "info" });
