'use client';

import { useActionState } from 'react';
import { Lock } from 'lucide-react';
import { unlockServerDetail } from '@/app/actions/session';

export default function UnlockForm() {
  const [state, action, pending] = useActionState(unlockServerDetail, { error: null });
  return (
    <form action={action} className="card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <Lock className="h-4 w-4 shrink-0 text-text-muted" strokeWidth={1.75} aria-hidden />
      <div className="min-w-[200px] flex-1">
        <h2 className="text-sm font-semibold text-text-primary">Live detail</h2>
        <p className="mt-0.5 text-xs text-text-muted">
          Per-core load, pressure, outage timeline and disk forecast. Uses your alerts PIN.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="server-pin" className="sr-only">
          PIN
        </label>
        <input
          id="server-pin"
          name="pin"
          type="password"
          autoComplete="current-password"
          placeholder="PIN"
          required
          aria-describedby={state.error ? 'server-pin-error' : undefined}
          className="w-32 rounded-md border border-border bg-bg-elevated px-2.5 py-1.5 text-base text-text-primary placeholder:text-text-muted focus:border-accent-cyan/50 focus:outline-none sm:text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-3 py-1.5 text-sm text-text-primary transition-colors hover:bg-accent-cyan/20 disabled:opacity-60"
        >
          {pending ? 'Unlocking…' : 'Unlock'}
        </button>
      </div>
      {state.error && (
        <p id="server-pin-error" role="alert" className="w-full text-xs text-status-down">
          {state.error}
        </p>
      )}
    </form>
  );
}
