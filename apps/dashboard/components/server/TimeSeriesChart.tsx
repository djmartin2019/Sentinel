'use client';

import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axisTick, chartTheme } from '@/lib/chart-theme';
import type { Outage } from '@/lib/data/server/types';

type Point = { t: number } & Record<string, number | null | undefined>;
export type Series = { key: string; name: string; color: string };

interface TimeSeriesChartProps {
  title: string;
  subtitle: string;
  data: Point[];
  series: Series[];
  outages?: Outage[];
  /** x-axis range; defaults to the data's own. */
  from?: number;
  to?: number;
  /** Fixed 0–100 for utilization; pressure is usually tiny, so it scales to the data. */
  fullScale?: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const TABLE_ROWS = 48;

const formatPct = (v: number | null | undefined) =>
  v == null ? '—' : `${v < 10 ? Number(v.toFixed(1)) : Math.round(v)}%`;

/** Breaks the line where readings are missing, instead of drawing straight across. */
function withGaps(data: Point[]): Point[] {
  if (data.length < 3) return data;
  const steps = data.slice(1).map((p, i) => p.t - data[i]!.t).sort((a, b) => a - b);
  const usual = steps[Math.floor(steps.length / 2)]!;
  return data.flatMap((p, i) => {
    const prev = data[i - 1];
    return prev && p.t - prev.t > usual * 2.5 ? [{ t: prev.t + usual }, p] : [p];
  });
}

function formatTick(t: number, spanMs: number): string {
  return new Date(t).toLocaleString('en-US',
    spanMs > 2 * DAY_MS
      ? { month: 'short', day: 'numeric' }
      : { hour: '2-digit', minute: '2-digit', hour12: false },
  );
}

function formatFull(t: number): string {
  return new Date(t).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function outagesAt(outages: Outage[], t: number, slackMs: number): string[] {
  return [
    ...new Set(
      outages
        .filter((o) => t >= o.start - slackMs && t <= o.end + slackMs)
        .map((o) => o.targetName),
    ),
  ];
}

function ChartTooltip({
  active,
  payload,
  series,
  outages,
  slackMs,
}: {
  active?: boolean;
  payload?: readonly { payload?: Point }[];
  series: Series[];
  outages: Outage[];
  slackMs: number;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point || series.every((s) => point[s.key] == null)) return null;
  const down = outagesAt(outages, point.t, slackMs);
  return (
    <div className="rounded-md border border-border-strong bg-bg-elevated/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <p className="mb-1.5 text-text-muted">{formatFull(point.t)}</p>
      {series.map((s) => (
        <div key={s.key} className="flex items-center gap-2">
          <span className="h-0.5 w-2.5 rounded" style={{ backgroundColor: s.color }} />
          <span className="text-text-secondary">{s.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-text-primary">
            {formatPct(point[s.key])}
          </span>
        </div>
      ))}
      {down.length > 0 && <p className="mt-1.5 text-status-down">Down: {down.join(', ')}</p>}
    </div>
  );
}

export default function TimeSeriesChart({
  title,
  subtitle,
  data,
  series,
  outages = [],
  from,
  to,
  fullScale = false,
}: TimeSeriesChartProps) {
  const [showTable, setShowTable] = useState(false);
  const start = from ?? data[0]?.t ?? 0;
  const end = to ?? data.at(-1)?.t ?? 0;
  const span = end - start;
  const slackMs = data.length > 1 ? (data[1]!.t - data[0]!.t) / 2 : 0;
  const every = Math.max(1, Math.ceil(data.length / TABLE_ROWS));
  const rows = showTable ? data.filter((_, i) => i % every === 0).reverse() : [];

  return (
    <div className="card min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">{title}</h2>
          <p className="mt-0.5 text-xs text-text-muted">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="rounded-md border border-border px-2 py-1 text-xs text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
        >
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {data.length < 2 ? (
        <p className="flex h-[200px] items-center justify-center text-center text-xs text-text-muted">
          Not enough data yet. This fills in after about 10 minutes.
        </p>
      ) : showTable ? (
        <div className="h-[224px] overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-bg-card text-left text-text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Time</th>
                {series.map((s) => (
                  <th key={s.key} className="py-1.5 pr-3 font-medium">{s.name}</th>
                ))}
                {outages.length > 0 && <th className="py-1.5 font-medium">Down</th>}
              </tr>
            </thead>
            <tbody className="tabular-nums text-text-secondary">
              {rows.map((p) => (
                <tr key={p.t} className="border-t border-border/50">
                  <td className="py-1.5 pr-3 text-text-muted">{formatFull(p.t)}</td>
                  {series.map((s) => (
                    <td key={s.key} className="py-1.5 pr-3">{formatPct(p[s.key])}</td>
                  ))}
                  {outages.length > 0 && (
                    <td className="py-1.5">
                      {outagesAt(outages, p.t, slackMs * every).join(', ') || '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={withGaps(data)} margin={{ top: 4, right: 24, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              {outages.map((o) => (
                <ReferenceArea
                  key={o.id}
                  // A short outage would be thinner than a pixel, so widen it to be visible.
                  x1={Math.max(start, Math.min(o.start, o.end - span / 200))}
                  x2={Math.min(end, o.end)}
                  fill={chartTheme.down}
                  fillOpacity={0.18}
                  strokeOpacity={0}
                />
              ))}
              <XAxis
                dataKey="t"
                type="number"
                domain={[start, end]}
                scale="time"
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                minTickGap={48}
                tickFormatter={(t: number) => formatTick(t, span)}
              />
              <YAxis
                domain={
                  fullScale ? [0, 100] : [0, (max: number) => Math.min(100, Math.max(5, Math.ceil(max / 5) * 5))]
                }
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v}%`}
              />
              <Tooltip
                cursor={{ stroke: chartTheme.axis, strokeWidth: 1 }}
                content={<ChartTooltip series={series} outages={outages} slackMs={slackMs} />}
              />
              {series.map((s) => (
                <Line
                  key={s.key}
                  type="linear"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: s.color, stroke: '#0a0a0a', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 rounded" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
            {outages.length > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-3 rounded-sm bg-status-down/30" />
                A site was down
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
