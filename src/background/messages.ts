import type { RestoreResult, RestoreTarget } from '@/core/session-manager';

export const RESTORE_MESSAGE = 'tabgarden/restore';

export interface RestoreRequest {
  type: typeof RESTORE_MESSAGE;
  kind: 'workspace' | 'snapshot';
  id: string;
  target: RestoreTarget;
  skipAlreadyOpen: boolean;
  /** The user ticked the box that confirms opening a large number of tabs. */
  confirmLarge: boolean;
  /** The window the user is in, so tabs open there and not in some other window. */
  windowId: number | null;
}

export type RestoreResponse =
  | { ok: true; result: RestoreResult }
  | { ok: false; message: string; needsConfirmation?: boolean };

/** Sends a restore request to wherever it runs. The popup uses the background worker. */
export type RestoreRunner = (request: RestoreRequest) => Promise<RestoreResponse>;

export function isRestoreRequest(value: unknown): value is RestoreRequest {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.type === RESTORE_MESSAGE &&
    (v.kind === 'workspace' || v.kind === 'snapshot') &&
    typeof v.id === 'string' &&
    (v.target === 'current-window' || v.target === 'new-window') &&
    typeof v.skipAlreadyOpen === 'boolean' &&
    typeof v.confirmLarge === 'boolean' &&
    (v.windowId === null || typeof v.windowId === 'number')
  );
}
