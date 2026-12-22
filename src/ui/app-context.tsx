import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BrowserError, type BrowserAdapter, type LiveTab } from '@/browser/browser-adapter';
import { CoreError } from '@/core/errors';
import { Garden } from '@/core/garden';
import { StorageError, type StorageManager } from '@/storage/storage-manager';
import type { Database } from '@/types/models';

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false };

interface AppValue {
  db: Database;
  storage: StorageManager;
  browser: BrowserAdapter;
  garden: Garden;
  /** Tabs open in the current window right now. Null until first read. */
  liveTabs: LiveTab[] | null;
  liveError: string | null;
  refreshLive: () => Promise<void>;
  reload: () => Promise<void>;
  /** Runs a storage change, reloads, and reports errors as a toast. */
  mutate: <T>(fn: (db: Database) => T, success?: string) => Promise<Result<T>>;
  /** Same as mutate for any async operation, such as ones that use the browser. */
  attempt: <T>(fn: () => Promise<T>, success?: string) => Promise<Result<T>>;
  toast: (kind: Toast['kind'], message: string) => void;
}

const AppContext = createContext<AppValue | null>(null);

export function useApp(): AppValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

export function errorMessage(error: unknown): string {
  if (error instanceof CoreError || error instanceof StorageError || error instanceof BrowserError) return error.message;
  return 'Something went wrong. Try again.';
}

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; db: Database };

interface ProviderProps {
  storage: StorageManager;
  browser: BrowserAdapter;
  /** Calls back when saved data changes somewhere else, such as the popup. Returns an unsubscribe. */
  watch?: (onChange: () => void) => () => void;
  children: ReactNode;
}

export function AppProvider({ storage, browser, watch, children }: ProviderProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [liveTabs, setLiveTabs] = useState<LiveTab[] | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextToast = useRef(1);
  const garden = useMemo(() => new Garden(storage, browser), [storage, browser]);

  const load = useCallback(async () => {
    try {
      setState({ status: 'ready', db: await storage.read() });
    } catch (error) {
      setState({ status: 'error', message: errorMessage(error) });
    }
  }, [storage]);

  const reload = useCallback(async () => {
    try {
      const db = await storage.read();
      setState({ status: 'ready', db });
    } catch (error) {
      setState((current) => (current.status === 'ready' ? current : { status: 'error', message: errorMessage(error) }));
    }
  }, [storage]);

  const refreshLive = useCallback(async () => {
    try {
      setLiveTabs(await browser.getCurrentWindowTabs());
      setLiveError(null);
    } catch (error) {
      setLiveTabs(null);
      setLiveError(errorMessage(error));
    }
  }, [browser]);

  useEffect(() => {
    void load();
    void refreshLive();
  }, [load, refreshLive]);

  useEffect(() => {
    const onFocus = () => void refreshLive();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshLive]);

  useEffect(() => (watch ? watch(() => void reload()) : undefined), [watch, reload]);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback(
    (kind: Toast['kind'], message: string) => {
      const id = nextToast.current++;
      setToasts((list) => [...list, { id, kind, message }]);
      window.setTimeout(() => dismiss(id), kind === 'error' ? 9000 : 4500);
    },
    [dismiss],
  );

  const attempt = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string): Promise<Result<T>> => {
      try {
        const value = await fn();
        await reload();
        void refreshLive();
        if (success) toast('success', success);
        return { ok: true, value };
      } catch (error) {
        await reload();
        toast('error', errorMessage(error));
        return { ok: false };
      }
    },
    [reload, refreshLive, toast],
  );

  const mutate = useCallback(
    <T,>(fn: (db: Database) => T, success?: string) => attempt(() => storage.transaction(fn), success),
    [attempt, storage],
  );

  if (state.status === 'loading') {
    return (
      <div className="boot" role="status">
        Loading saved data
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="boot" role="alert">
        <p>{state.message}</p>
        <button className="btn btn-secondary" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  }

  const value: AppValue = {
    db: state.db,
    storage,
    browser,
    garden,
    liveTabs,
    liveError,
    refreshLive,
    reload,
    mutate,
    attempt,
    toast,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <span>{t.message}</span>
            <button className="toast-close" aria-label="Dismiss message" onClick={() => dismiss(t.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
