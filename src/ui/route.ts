import { useMemo, useSyncExternalStore } from 'react';

export type Route =
  | { name: 'garden' }
  | { name: 'workspace'; id: string }
  | { name: 'sessions'; workspaceId: string | null }
  | { name: 'search' }
  | { name: 'archive' }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  switch (parts[0]) {
    case 'workspace':
      return parts[1] ? { name: 'workspace', id: decodeURIComponent(parts[1]) } : { name: 'garden' };
    case 'sessions':
      return { name: 'sessions', workspaceId: new URLSearchParams(query).get('workspace') };
    case 'search':
      return { name: 'search' };
    case 'archive':
      return { name: 'archive' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'garden' };
  }
}

export const href = {
  garden: () => '#/',
  workspace: (id: string) => `#/workspace/${encodeURIComponent(id)}`,
  sessions: (workspaceId?: string) => (workspaceId ? `#/sessions?workspace=${encodeURIComponent(workspaceId)}` : '#/sessions'),
  search: () => '#/search',
  archive: () => '#/archive',
  settings: () => '#/settings',
};

export function navigate(to: string): void {
  window.location.hash = to;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return useMemo(() => parseHash(hash), [hash]);
}
