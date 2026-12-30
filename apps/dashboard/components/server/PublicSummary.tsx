import { chartTheme } from '@/lib/chart-theme';
import type { PublicServerSummary } from '@/lib/data/server/types';
import { formatRelativeTime } from '@/lib/utils';
import { LevelTag, Meter, levelFor } from './Meter';
import TimeSeriesChart from './TimeSeriesChart';

export default function PublicSummary({ summary }: { summary: PublicServerSummary }) {
  const stats = [
    { label: 'CPU', pct: summary.cpuPct, level: levelFor(summary.cpuPct) },
    { label: 'Memory', pct: summary.memPct, level: levelFor(summary.memPct) },
    { label: 'Disk', pct: summary.diskPct, level: levelFor(summary.diskPct, 85, 95) },
  ];
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-medium text-text-muted">{s.label}</p>
              <LevelTag level={s.level} />
            </div>
            <p className="mb-3 mt-1 text-3xl font-semibold tracking-tight text-text-primary">
              {s.pct}
              <span className="ml-0.5 text-lg text-text-muted">%</span>
            </p>
            <Meter label={`${s.label} used`} pct={s.pct} level={s.level} />
          </div>
        ))}
      </div>
      <p className="text-xs text-text-muted">
        {summary.stale ? 'Readings have stopped. Last update ' : '5-minute averages, updated '}
        {formatRelativeTime(summary.updatedAt)}
      </p>
      <TimeSeriesChart
        title="CPU and memory"
        subtitle="Last 24 hours, 5-minute averages"
        data={summary.trend}
        series={[
          { key: 'cpu', name: 'CPU', color: chartTheme.cpu },
          { key: 'mem', name: 'Memory', color: chartTheme.memory },
        ]}
        fullScale
      />
    </>
  );
}
