import type { DatabaseState } from './useDatabase';

export function StatusShell({ state }: { state: DatabaseState }) {
  if (state.status === 'loading') {
    return <p className="muted" role="status">Loading saved data</p>;
  }
  if (state.status === 'error') {
    return <p role="alert" style={{ color: 'var(--tg-error)' }}>{state.message}</p>;
  }
  const count = state.db.workspaces.filter((w) => !w.is_archived).length;
  if (count === 0) {
    return <p className="muted">Nothing here yet. Workspaces you create will appear here.</p>;
  }
  return <p>{count === 1 ? '1 workspace' : `${count} workspaces`}</p>;
}
