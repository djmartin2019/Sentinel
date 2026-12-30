function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`tick timed out after ${ms}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Runs `task` now and then on an interval, never overlapping. Returns a stop function. */
export function startScheduler(
  task: () => Promise<void>,
  options: { intervalMs: number; timeoutMs: number; onError: (error: unknown) => void },
): () => void {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await withTimeout(task(), options.timeoutMs);
    } catch (error) {
      options.onError(error);
    } finally {
      running = false;
    }
  };

  void tick();
  const timer = setInterval(() => void tick(), options.intervalMs);
  return () => clearInterval(timer);
}
