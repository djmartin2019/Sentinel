import { HardDrive } from 'lucide-react';
import type { DiskForecast } from '@/lib/data/server/types';
import { cn } from '@/lib/utils';

function describe(f: DiskForecast): { headline: string; detail: string; urgent?: boolean } {
  switch (f.kind) {
    case 'filling':
      return {
        headline: f.days === 0 ? 'Disk is full' : `Disk full in about ${f.days} ${f.days === 1 ? 'day' : 'days'}`,
        detail: 'If the trend of the last 30 days continues',
        urgent: f.days <= 14,
      };
    case 'stable':
      return { headline: 'Disk use is steady', detail: 'Not on track to fill up within a year' };
    case 'unclear':
      return { headline: 'No clear disk trend', detail: 'Usage moves around too much to predict' };
    case 'collecting':
      return {
        headline: 'Disk forecast needs a week of data',
        detail: `${f.daysCollected} of 7 days collected`,
      };
  }
}

export default function ForecastCard({ forecast }: { forecast: DiskForecast }) {
  const { headline, detail, urgent } = describe(forecast);
  return (
    <div className={cn('card flex items-center gap-3 p-4', urgent && 'border-status-degraded/40')}>
      <HardDrive
        className={cn('h-5 w-5 shrink-0', urgent ? 'text-status-degraded' : 'text-text-muted')}
        strokeWidth={1.75}
        aria-hidden
      />
      <div>
        <h2 className="text-sm font-semibold text-text-primary">{headline}</h2>
        <p className="mt-0.5 text-xs text-text-muted">{detail}</p>
      </div>
    </div>
  );
}
