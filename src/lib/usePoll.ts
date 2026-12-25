import { useCallback, useEffect, useRef, useState } from 'react';
import { errorCode } from './api';

export interface PollState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
  setData: (next: T | ((current: T | null) => T | null)) => void;
}

export function usePoll<T>(
  load: () => Promise<T>,
  intervalMs: number,
  deps: readonly unknown[],
): PollState<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(() => {
    setError(null);
    setLoading(true);
    setTick((value) => value + 1);
  }, []);
  const setData = useCallback(
    (next: T | ((current: T | null) => T | null)) => {
      setDataState((current) =>
        typeof next === 'function'
          ? (next as (current: T | null) => T | null)(current)
          : next,
      );
    },
    [],
  );

  const depsKey = JSON.stringify(deps);
  const previousDeps = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    if (previousDeps.current !== depsKey) {
      previousDeps.current = depsKey;
      setDataState(null);
      setError(null);
      setLoading(true);
    }

    const run = async () => {
      try {
        const result = await loadRef.current();
        if (cancelled) return;
        setDataState(result);
        setError(null);
      } catch (cause) {
        if (cancelled) return;
        setError(errorCode(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    if (intervalMs > 0) {
      timer = window.setInterval(() => {
        if (document.visibilityState === 'visible') void run();
      }, intervalMs);
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs, tick, depsKey]);

  return { data, error, loading, reload, setData };
}
