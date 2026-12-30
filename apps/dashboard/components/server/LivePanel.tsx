'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';
import { chartTheme } from '@/lib/chart-theme';
import type { LivePoint, LiveSnapshot } from '@/lib/data/server/types';
import { cn } from '@/lib/utils';
import { LevelTag, Meter, levelFor, type Level } from './Meter';

const POLL_MS = 5_000;
const STALE_MS = 30_000;

const pct = (v: number) => `${v < 10 ? Number(v.toFixed(1)) : Math.round(v)}%`;

function bytes(value: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = value;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${v < 10 && u > 0 ? v.toFixed(1) : Math.round(v)} ${units[u]}`;
}

function duration(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  if (days > 0) return `${days}d ${hours}h`;
  return hours > 0 ? `${hours}h ${Math.floor((seconds % 3_600) / 60)}m` : `${Math.floor(seconds / 60)}m`;
}

/** Keeps the snapshot fresh while the tab is visible. */
function useLiveSnapshot(initial: LiveSnapshot) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState(initial);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const res = await fetch('/api/server/live', { cache: 'no-store' });
        if (cancelled) return;
        if (res.status === 401) {
          router.refresh(); // session ended: fall back to the public view
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const next = (await res.json()) as LiveSnapshot | null;
        if (cancelled) return;
        if (next) setSnapshot(next);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
      schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (!cancelled && !document.hidden) timer = setTimeout(poll, POLL_MS);
    }
    function onVisibility() {
      clearTimeout(timer);
      if (!document.hidden) void poll();
    }

    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [router]);

  return { snapshot, failed };
}

function Sparkline({ data, dataKey, color }: { data: LivePoint[]; dataKey: 'cpu' | 'mem'; color: string }) {
  return (
    <div className="h-9" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
          <YAxis hide domain={[0, 100]} />
          <Line dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function BigStat({
  label,
  value,
  detail,
  level,
  children,
}: {
  label: string;
  value: number;
  detail: string;
  level: Level;
  children?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-xs font-medium text-text-muted">{label}</p>
        <LevelTag level={level} />
      </div>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-text-primary">
        {Math.round(value)}
        <span className="ml-0.5 text-lg text-text-muted">%</span>
      </p>
      <p className="mb-3 text-xs text-text-muted">{detail}</p>
      <div className="mt-auto space-y-2">
        {children}
        <Meter label={`${label} used`} pct={value} level={level} />
      </div>
    </div>
  );
}

function PressureRow({ label, value }: { label: string; value: number | null }) {
  // Sustained stalls of even 10% are noticeable, so these warn far earlier than usage does.
  const level = levelFor(value ?? 0, 10, 40);
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-xs">
        <span className="text-text-secondary">{label}</span>
        <span className="flex items-baseline gap-2">
          <LevelTag level={level} />
          <span className="font-medium tabular-nums text-text-primary">
            {value === null ? 'Not available' : pct(value)}
          </span>
        </span>
      </div>
      <Meter label={`${label} pressure`} pct={value ?? 0} level={level} />
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
      <dt className="text-text-muted">{label}</dt>
      <dd className="tabular-nums text-text-primary">{value}</dd>
    </div>
  );
}

export default function LivePanel({ initial }: { initial: LiveSnapshot }) {
  const { snapshot: s, failed } = useLiveSnapshot(initial);
  const stale = failed || s.ageMs > STALE_MS;
  const cores = s.corePcts.length;

  return (
    <section aria-label="Live server health" className="space-y-3">
      <p className="flex items-center gap-2 text-xs text-text-secondary">
        <span
          className={cn(
            'h-2 w-2 rounded-full',
            stale ? 'bg-status-degraded' : 'bg-status-up motion-safe:animate-pulse',
          )}
        />
        {failed
          ? 'Connection lost. Retrying…'
          : stale
            ? `The agent has stopped reporting. These readings are ${duration(s.ageMs / 1000)} old.`
            : 'Live, every 5 seconds'}
      </p>

      <div className={cn('space-y-3 transition-opacity', stale && 'opacity-60')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <BigStat
            label="CPU"
            value={s.cpuPct}
            level={levelFor(s.cpuPct)}
            detail={`Load ${s.load1.toFixed(2)} across ${cores} ${cores === 1 ? 'core' : 'cores'}`}
          >
            <Sparkline data={s.history} dataKey="cpu" color={chartTheme.cpu} />
          </BigStat>
          <BigStat
            label="Memory"
            value={s.memPct}
            level={levelFor(s.memPct)}
            detail={`${bytes((s.memTotalBytes * s.memPct) / 100)} of ${bytes(s.memTotalBytes)}, swap ${pct(s.swapPct)}`}
          >
            <Sparkline data={s.history} dataKey="mem" color={chartTheme.memory} />
          </BigStat>
          <BigStat
            label="Disk"
            value={s.diskPct}
            level={levelFor(s.diskPct, 85, 95)}
            detail={`Reading ${bytes(s.diskReadBps)}/s, writing ${bytes(s.diskWriteBps)}/s`}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="card p-4">
            <h2 className="text-sm font-semibold text-text-primary">Cores</h2>
            <p className="mb-3 mt-0.5 text-xs text-text-muted">Darker is idle, brighter is busy</p>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-0.5">
              {s.corePcts.map((v, i) => (
                <li
                  key={i}
                  title={`Core ${i + 1}: ${pct(v)}`}
                  className="flex h-11 items-center justify-center rounded text-xs font-medium tabular-nums text-text-primary transition-colors duration-700"
                  style={{ backgroundColor: `rgba(21, 144, 224, ${0.08 + (v / 100) * 0.72})` }}
                >
                  <span className="sr-only">Core {i + 1}: </span>
                  {Math.round(v)}
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-4">
            <h2 className="text-sm font-semibold text-text-primary">Pressure</h2>
            <p className="mb-3 mt-0.5 text-xs text-text-muted">
              Share of the last 10 seconds that work was stuck waiting
            </p>
            <div className="space-y-3">
              <PressureRow label="CPU" value={s.psiCpuPct} />
              <PressureRow label="Memory" value={s.psiMemPct} />
              <PressureRow label="Disk" value={s.psiIoPct} />
            </div>
          </div>

          <div className="card p-4">
            <h2 className="mb-2 text-sm font-semibold text-text-primary">Machine</h2>
            <dl className="divide-y divide-border/50">
              <Fact label="Running for" value={duration(s.uptimeSec)} />
              <Fact label="CPU taken by other VMs" value={pct(s.stealPct)} />
              <Fact label="Network in" value={s.netRxBps === null ? 'Not available' : `${bytes(s.netRxBps)}/s`} />
              <Fact label="Network out" value={s.netTxBps === null ? 'Not available' : `${bytes(s.netTxBps)}/s`} />
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
