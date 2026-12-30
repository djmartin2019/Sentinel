# Collector app

The **collector** is the only way telemetry gets into Postgres. It receives samples from the [agent](./agent.md) over gRPC, checks them, and writes `HostSample` rows. Contract: [`packages/proto/telemetry.proto`](../packages/proto/telemetry.proto).

## What it enforces

| Check | Rule |
|-------|------|
| Authentication | `authorization: Bearer <TELEMETRY_TOKEN>`, compared in constant time |
| Host identity | Set by `TELEMETRY_HOST_ID` here; the agent can't choose it |
| Values | Percentages 0–100; other numbers finite and non-negative |
| Clock | Samples up to 15 minutes old or 1 minute ahead |
| Size | 128 KB per message, 1–120 samples per batch |
| Rate | 2 requests per second, bursts of 20 |

A batch is stored whole or not at all. Retries don't create duplicates (`hostId` + `sampledAt` is unique). Callers only get a status and a fixed message; database errors stay in the collector's log. It won't start without a token of 32+ characters.

## Network

Traffic is **plaintext**, which is acceptable only because agent and collector share a private Docker network on one machine. Never publish port 50051 in production.

**Before adding a second server**, add TLS and a separate token per host. The tables are already keyed by `hostId`; the dashboard and incident context assume a single host and would need a host filter.

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | — | Postgres |
| `TELEMETRY_TOKEN` | — | Shared with the agent. `openssl rand -hex 32` |
| `TELEMETRY_HOST_ID` | `vps` | Name stored on each row |
| `GRPC_HOST`, `GRPC_PORT` | `0.0.0.0`, `50051` | Bind address inside the container |

Tests: `pnpm --filter collector test`
