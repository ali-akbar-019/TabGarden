import type { BrowserAdapter } from '@/browser/browser-adapter';
import { errorMessage } from '@/core/error-message';
import { Garden } from '@/core/garden';
import type { StorageManager } from '@/storage/storage-manager';
import { type RestoreRequest, type RestoreResponse } from './messages';

/**
 * Runs a restore on behalf of the popup. The popup closes as soon as the
 * browser focus moves, which would stop a restore half way, so the work
 * happens here. The plan is built again from saved data so it is never stale.
 */
export async function handleRestoreRequest(
  storage: StorageManager,
  adapterFor: (windowId: number | null) => BrowserAdapter,
  request: RestoreRequest,
): Promise<RestoreResponse> {
  try {
    const garden = new Garden(storage, adapterFor(request.windowId));
    const options = { target: request.target, skipAlreadyOpen: request.skipAlreadyOpen };
    const plan =
      request.kind === 'workspace'
        ? await garden.planWorkspaceRestore(request.id, options)
        : await garden.planSnapshotRestore(request.id, options);

    if (plan.needsConfirmation && !request.confirmLarge) {
      return {
        ok: false,
        needsConfirmation: true,
        message: `This would open ${plan.toOpen.length} tabs. Confirm that you want to open them all.`,
      };
    }
    if (plan.toOpen.length === 0) return { ok: false, message: 'There is nothing new to open.' };

    const result =
      request.kind === 'workspace' ? await garden.restoreWorkspace(request.id, plan) : await garden.restoreSnapshot(request.id, plan);
    return { ok: true, result };
  } catch (error) {
    return { ok: false, message: errorMessage(error) };
  }
}
