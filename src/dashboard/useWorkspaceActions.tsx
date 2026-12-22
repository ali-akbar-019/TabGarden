import { useState, type ReactNode } from 'react';
import { archiveWorkspace, deleteWorkspace, describeWorkspaceDeletion, unarchiveWorkspace } from '@/core/workspace-manager';
import { exportFileName, exportWorkspaces, serializeExport } from '@/core/import-export';
import type { Workspace } from '@/types/models';
import { useApp } from '@/ui/app-context';
import { ConfirmDialog, type MenuItem } from '@/ui/components';
import { plural } from '@/ui/format';
import { navigate, href } from '@/ui/route';
import { RestoreDialog, WorkspaceFormDialog } from './dialogs';

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

type Active =
  | { kind: 'edit'; workspace: Workspace }
  | { kind: 'restore'; workspace: Workspace }
  | { kind: 'delete'; workspace: Workspace }
  | null;

/**
 * Shared workspace actions (edit, restore, archive, export, delete) so the
 * garden, the workspace page and the archive all behave the same way.
 */
export function useWorkspaceActions(options: { afterDelete?: () => void; afterArchive?: () => void } = {}) {
  const { db, mutate, toast } = useApp();
  const [active, setActive] = useState<Active>(null);

  const menuFor = (workspace: Workspace): MenuItem[] => [
    { label: 'Restore tabs', icon: 'restore', hidden: workspace.is_archived, onSelect: () => setActive({ kind: 'restore', workspace }) },
    { label: 'Edit', icon: 'edit', onSelect: () => setActive({ kind: 'edit', workspace }) },
    {
      label: 'Export as JSON',
      icon: 'download',
      onSelect: () => {
        downloadText(exportFileName(), serializeExport(exportWorkspaces(db, [workspace.id])));
        toast('success', `Exported ${workspace.name}.`);
      },
    },
    {
      label: 'Archive',
      icon: 'archive',
      hidden: workspace.is_archived,
      onSelect: async () => {
        const result = await mutate((d) => archiveWorkspace(d, workspace.id), `${workspace.name} archived.`);
        if (result.ok) options.afterArchive?.();
      },
    },
    {
      label: 'Return to garden',
      icon: 'leaf',
      hidden: !workspace.is_archived,
      onSelect: () => void mutate((d) => unarchiveWorkspace(d, workspace.id), `${workspace.name} is back in your garden.`),
    },
    { label: 'Delete', icon: 'trash', danger: true, onSelect: () => setActive({ kind: 'delete', workspace }) },
  ];

  let dialog: ReactNode = null;
  if (active?.kind === 'edit') dialog = <WorkspaceFormDialog workspace={active.workspace} onClose={() => setActive(null)} />;
  if (active?.kind === 'restore') dialog = <RestoreDialog kind="workspace" id={active.workspace.id} title={active.workspace.name} onClose={() => setActive(null)} />;
  if (active?.kind === 'delete') {
    const { workspace } = active;
    const summary = describeWorkspaceDeletion(db, workspace.id);
    dialog = (
      <ConfirmDialog
        title={`Delete ${workspace.name}?`}
        confirmLabel="Delete workspace"
        danger
        onClose={() => setActive(null)}
        onConfirm={async () => {
          const result = await mutate((d) => deleteWorkspace(d, workspace.id), `${workspace.name} deleted.`);
          if (result.ok) options.afterDelete?.();
          return result.ok;
        }}
      >
        <p>
          This permanently removes the workspace from TabGarden, including {plural(summary.tabs, 'saved tab')}
          {summary.collections > 0 && `, ${plural(summary.collections, 'collection')}`} and {plural(summary.snapshots, 'snapshot')}.
        </p>
        <p className="muted">Tabs open in your browser are not affected. You can export the workspace first if you want a copy.</p>
      </ConfirmDialog>
    );
  }

  return { menuFor, dialog, openGarden: () => navigate(href.garden()) };
}
