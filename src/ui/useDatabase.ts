import { useEffect, useState } from 'react';
import type { Database } from '@/types/models';
import type { StorageManager } from '@/storage/storage-manager';

export type DatabaseState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; db: Database };

export function useDatabase(manager: StorageManager): DatabaseState {
  const [state, setState] = useState<DatabaseState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    manager
      .read()
      .then((db) => {
        if (!cancelled) setState({ status: 'ready', db });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : 'TabGarden could not read its saved data.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [manager]);

  return state;
}
