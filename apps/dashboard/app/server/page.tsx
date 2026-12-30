import type { Metadata } from 'next';
import Link from 'next/link';
import { lockServerDetail } from '@/app/actions/session';
import Header from '@/components/layout/Header';
import ForecastCard from '@/components/server/ForecastCard';
import LivePanel from '@/components/server/LivePanel';
import PublicSummary from '@/components/server/PublicSummary';
import TimeSeriesChart from '@/components/server/TimeSeriesChart';
import UnlockForm from '@/components/server/UnlockForm';
import { hasSession, isUnlockConfigured } from '@/lib/auth/session';
import { chartTheme } from '@/lib/chart-theme';
import { getDiskForecast, getLiveSnapshot, getTimeline } from '@/lib/data/server/private';
import { getPublicServerSummary } from '@/lib/data/server/public';
import { TIMELINE_RANGES, parseTimelineRange, type TimelineRange } from '@/lib/data/server/types';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Server — Sentinel' };

const RANGE_LABEL: Record<TimelineRange, string> = {
  '6h': 'Last 6 hours',
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
};

function Empty() {
  return (
    <div className="card px-4 py-12 text-center">
      <p className="text-sm text-text-primary">No server readings yet</p>
      <p className="mt-1 text-xs text-text-muted">
        They appear here within about 10 minutes of the telemetry agent starting.
      </p>
    </div>
  );
}

async function PublicView() {
  const summary = await getPublicServerSummary();
  return (
    <>
      {summary ? <PublicSummary summary={summary} /> : <Empty />}
      {isUnlockConfigured() && <UnlockForm />}
    </>
  );
}

async function DetailView({ range }: { range: TimelineRange }) {
  const [live, timeline, forecast] = await Promise.all([
    getLiveSnapshot(),
    getTimeline(range),
    getDiskForecast(),
  ]);
  const hasPressure = timeline?.points.some((p) => p.psiCpu !== null);

  return (
    <>
      {live ? <LivePanel initial={live} /> : <Empty />}
      {forecast && live && <ForecastCard forecast={forecast} />}

      {timeline && (
        <section className="space-y-3">
          <nav aria-label="Time range" className="flex gap-1">
            {TIMELINE_RANGES.map((r) => (
              <Link
                key={r}
                href={`/server?range=${r}`}
                scroll={false}
                aria-current={r === range ? 'page' : undefined}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs transition-colors',
                  r === range
                    ? 'border-accent-cyan/40 bg-accent-cyan/10 text-text-primary'
                    : 'border-border text-text-secondary hover:text-text-primary',
                )}
              >
                {RANGE_LABEL[r]}
              </Link>
            ))}
          </nav>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <TimeSeriesChart
              title="CPU and memory"
              subtitle="Peak in each interval"
              data={timeline.points}
              series={[
                { key: 'cpu', name: 'CPU', color: chartTheme.cpu },
                { key: 'mem', name: 'Memory', color: chartTheme.memory },
              ]}
              outages={timeline.outages}
              from={timeline.from}
              to={timeline.to}
              fullScale
            />
            {hasPressure ? (
              <TimeSeriesChart
                title="Pressure"
                subtitle="Peak share of time work was stuck waiting"
                data={timeline.points}
                series={[
                  { key: 'psiCpu', name: 'CPU', color: chartTheme.cpu },
                  { key: 'psiMem', name: 'Memory', color: chartTheme.memory },
                  { key: 'psiIo', name: 'Disk', color: chartTheme.disk },
                ]}
                outages={timeline.outages}
                from={timeline.from}
                to={timeline.to}
              />
            ) : (
              <div className="card flex items-center justify-center p-8 text-center text-xs text-text-muted">
                No pressure data for this period. The server&apos;s kernel may not report it.
              </div>
            )}
          </div>
        </section>
      )}

      <form action={lockServerDetail}>
        <button
          type="submit"
          className="text-xs text-text-muted transition-colors hover:text-text-primary"
        >
          Lock live detail
        </button>
      </form>
    </>
  );
}

export default async function ServerPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const [{ range }, unlocked] = await Promise.all([searchParams, hasSession()]);
  return (
    <>
      <Header title="Server" subtitle="Health of the machine Sentinel runs on" />
      <div className="mx-auto max-w-[1400px] space-y-5 p-4 sm:p-6">
        {unlocked ? <DetailView range={parseTimelineRange(range)} /> : <PublicView />}
      </div>
    </>
  );
}
