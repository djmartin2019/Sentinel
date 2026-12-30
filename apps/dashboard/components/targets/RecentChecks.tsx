"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { StatusPill } from "@/components/status/StatusPill";
import {
  DEGRADED_LATENCY_MS,
  RECENT_CHECKS_PAGE_SIZE,
} from "@/lib/data/shared/constants";
import type { HealthCheck } from "@/lib/types";
import { getLatencyColor } from "@/lib/utils";

/** `timeLabel` is formatted on the server so it hydrates identically in any browser timezone. */
export type RecentCheckRow = HealthCheck & { timeLabel: string };

const COLUMNS = ["Time", "Status", "HTTP Code", "Latency", "Error"];

const BUTTON_CLASS =
  "flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-text-secondary transition-colors enabled:hover:text-text-primary enabled:hover:border-border-strong disabled:opacity-40 disabled:cursor-not-allowed";

export default function RecentChecks({ checks }: { checks: RecentCheckRow[] }) {
  const [requestedPage, setPage] = useState(0);

  const lastPage = Math.max(
    0,
    Math.ceil(checks.length / RECENT_CHECKS_PAGE_SIZE) - 1,
  );
  const page = Math.min(requestedPage, lastPage);
  const start = page * RECENT_CHECKS_PAGE_SIZE;
  const visible = checks.slice(start, start + RECENT_CHECKS_PAGE_SIZE);

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-border">
        <h2 className="text-sm font-semibold text-text-primary">
          Recent Checks
        </h2>
      </div>
      {checks.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-text-muted">
          No checks recorded yet
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  {COLUMNS.map((h) => (
                    <th
                      key={h}
                      className="px-4 py-2.5 text-left text-[11px] font-medium text-text-muted"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((check) => {
                  const displayStatus =
                    check.status === "UP" &&
                    (check.latencyMs ?? 0) > DEGRADED_LATENCY_MS
                      ? "DEGRADED"
                      : check.status;
                  return (
                    <tr
                      key={check.id}
                      className="border-b border-border/50 last:border-b-0 hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs text-text-muted">
                        {check.timeLabel}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusPill status={displayStatus} size="sm" />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-text-secondary">
                        {check.statusCode ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs">
                        <span
                          className={
                            check.status === "DOWN"
                              ? "text-text-muted"
                              : getLatencyColor(check.latencyMs ?? 0)
                          }
                        >
                          {check.status === "DOWN"
                            ? "—"
                            : `${check.latencyMs ?? 0}ms`}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-status-down">
                        {check.errorMessage ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-border">
            <p className="text-xs text-text-muted" aria-live="polite">
              {`${start + 1}–${start + visible.length} of ${checks.length}`}
            </p>
            {lastPage > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Show newer checks"
                  className={BUTTON_CLASS}
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Newer
                </button>
                <button
                  type="button"
                  aria-label="Show older checks"
                  className={BUTTON_CLASS}
                  disabled={page === lastPage}
                  onClick={() => setPage(page + 1)}
                >
                  Older
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
