import { cn } from '@/lib/utils';

export type Level = 'ok' | 'warn' | 'critical';

export function levelFor(pct: number, warnAt = 75, criticalAt = 90): Level {
  if (pct >= criticalAt) return 'critical';
  return pct >= warnAt ? 'warn' : 'ok';
}

const FILL: Record<Level, string> = {
  ok: 'bg-accent-cyan',
  warn: 'bg-status-degraded',
  critical: 'bg-status-down',
};
const TRACK: Record<Level, string> = {
  ok: 'bg-accent-cyan/15',
  warn: 'bg-status-degraded/15',
  critical: 'bg-status-down/15',
};
const LEVEL_TEXT: Record<Level, string | null> = { ok: null, warn: 'High', critical: 'Critical' };

export function LevelTag({ level }: { level: Level }) {
  const text = LEVEL_TEXT[level];
  if (!text) return null;
  return (
    <span
      className={cn(
        'text-[11px] font-medium',
        level === 'warn' ? 'text-status-degraded' : 'text-status-down',
      )}
    >
      {text}
    </span>
  );
}

export function Meter({ label, pct, level }: { label: string; pct: number; level: Level }) {
  const value = Math.min(100, Math.max(0, pct));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className={cn('h-2 w-full overflow-hidden rounded-full', TRACK[level])}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-700 ease-out', FILL[level])}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}
