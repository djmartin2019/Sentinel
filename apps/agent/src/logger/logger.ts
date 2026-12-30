import pino from "pino";

export const log = pino({ name: "agent", level: process.env.LOG_LEVEL ?? "info" });
