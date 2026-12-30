import { Server } from 'lucide-react';
import type { HostContextPeak } from '@/lib/data/server/types';

const pct = (v: number) => `${Math.round(v)}%`;

/** Correlation only: never word this as the cause of the outage. */
export default function HostContextLine({ peak }: { peak: HostContextPeak }) {
  const parts: string[] = [];
  if (peak.cpuPct !== null) parts.push(`CPU ${pct(peak.cpuPct)}`);
  if (peak.memUsedPct !== null) parts.push(`memory ${pct(peak.memUsedPct)}`);
  if (peak.diskUsedPct !== null) parts.push(`disk ${pct(peak.diskUsedPct)} full`);
  // The rest are normally near zero, so mention them only when they stand out.
  if ((peak.cpuStealPct ?? 0) >= 10) parts.push(`${pct(peak.cpuStealPct!)} of CPU taken by other VMs`);
  if ((peak.psiCpuPct ?? 0) >= 10) parts.push(`stalled on CPU ${pct(peak.psiCpuPct!)} of the time`);
  if ((peak.psiMemPct ?? 0) >= 10) parts.push(`stalled on memory ${pct(peak.psiMemPct!)} of the time`);
  if ((peak.psiIoPct ?? 0) >= 10) parts.push(`stalled on disk ${pct(peak.psiIoPct!)} of the time`);
  if (parts.length === 0) return null;

  return (
    <p className="mt-2 flex items-start gap-1.5 text-xs text-text-secondary">
      <Server className="mt-0.5 h-3 w-3 shrink-0 text-text-muted" strokeWidth={1.75} aria-hidden />
      <span>
        <span className="text-text-muted">Server peak as this began: </span>
        {parts.join(', ')}
      </span>
    </p>
  );
}
