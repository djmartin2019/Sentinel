# Agent app

The **agent** measures the health of the server it runs on and pushes a sample to the **collector** every 5 seconds. It has no database access, no internet access, and accepts no commands.

It is off unless `TELEMETRY_TOKEN` is set. See [deployment.md](./deployment.md#server-health-telemetry).

## What it reads

| Metric | Source |
|--------|--------|
| CPU, per-core, steal, I/O wait | `/proc/stat` |
| Load, uptime | `/proc/loadavg`, `/proc/uptime` |
| Memory, swap | `/proc/meminfo` |
| Disk throughput | `/proc/diskstats` (whole disks only) |
| Pressure (PSI, `some avg10`) | `/proc/pressure/{cpu,memory,io}` |
| Disk space | `statfs` on `/host/disk` |
| Network throughput | `/host/sys/class/net/*/statistics` (physical interfaces only) |

Those `/proc` files describe the whole machine even inside a container, so nothing from the host's `/proc` is mounted. The agent runs no shell commands.

**Never collected:** hostnames, IP addresses, interface names, OS or kernel versions, processes, command lines, environment variables, logs.

If the kernel doesn't expose pressure, or no physical interface is found, those fields are left unset and the dashboard says "Not available".

## How it works

```text
index.ts → scheduler (no overlap, tick timeout)
             ├── host/sampler.ts     two readings → rates and percentages
             ├── host/buffer.ts      holds up to 60 unsent samples (5 minutes)
             └── grpc/telemetry.client.ts   SendSamples + bearer token
```

- The first tick only takes a baseline, because rates need two readings.
- If the collector is down, samples are buffered and sent when it returns. In longer outages the oldest are dropped.
- A batch the collector calls invalid is dropped, so it can't block newer samples.
- The first failure and the recovery are logged, not every tick.

## Container hardening

Set in `docker-compose.prod.yml`: non-root user, read-only filesystem, all capabilities dropped, `no-new-privileges`, CPU, memory and process limits, and only the internal `telemetry` network.

**Do not add** the Docker socket (it is equivalent to root on the host), the host's root filesystem, `privileged`, host networking or the host PID namespace. `deploy/host-disk-probe/` is an empty folder mounted only to identify which filesystem to measure.

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `TELEMETRY_TOKEN` | — | Required, 32+ characters, same as the collector's |
| `COLLECTOR_GRPC_URL` | `127.0.0.1:50051` | `host:port`, no scheme |
| `METRICS_INTERVAL_MS` | `5000` | Time between samples |
| `GRPC_RPC_TIMEOUT_MS` | `3000` | Per-request deadline |
| `TICK_TIMEOUT_MS` | `4500` | Limit for one sample and send |
| `HOST_NET_PATH`, `HOST_DISK_PATH` | `/host/sys/class/net`, `/host/disk` | Mount points |

Keep `GRPC_RPC_TIMEOUT_MS` < `TICK_TIMEOUT_MS` < `METRICS_INTERVAL_MS`.

## Running locally

```bash
docker compose --profile telemetry up -d --build
docker compose logs -f agent collector
```

In Docker Desktop this reports Docker's Linux VM, not your computer. The agent needs Linux, so it can't run directly on macOS.

Tests: `pnpm --filter agent test`
