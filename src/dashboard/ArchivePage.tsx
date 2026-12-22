import { unarchiveWorkspace, listWorkspaces, tabCount } from '@/core/workspace-manager';
import { useApp } from '@/ui/app-context';
import { Button, EmptyState, Menu, PageHeader, WorkspaceMark } from '@/ui/components';
import { formatDate, plural } from '@/ui/format';
import { href } from '@/ui/route';
import { useWorkspaceActions } from './useWorkspaceActions';

export function ArchivePage() {
  const { db, mutate } = useApp();
  const actions = useWorkspaceActions();
  const archived = listWorkspaces(db, { archived: true, sortBy: 'name' });

  return (
    <>
      <PageHeader title="Archive" subtitle="Finished workspaces, kept out of the way. Nothing here is deleted." />
      {archived.length === 0 ? (
        <EmptyState title="Nothing here yet">Archive a workspace from its menu when you are done with it. It will wait here until you want it back.</EmptyState>
      ) : (
        <ul className="row-list">
          {archived.map((w) => (
            <li key={w.id} className="row-item">
              <div className="title-with-mark">
                <WorkspaceMark workspace={w} />
                <div>
                  <a href={href.workspace(w.id)}>
                    <strong>{w.name}</strong>
                  </a>
                  <p className="muted small">
                    {plural(tabCount(db, w.id), 'tab')}, archived {w.archived_at ? formatDate(w.archived_at) : ''}
                  </p>
                </div>
              </div>
              <div className="row">
                <Button icon="leaf" onClick={() => void mutate((d) => unarchiveWorkspace(d, w.id), `${w.name} is back in your garden.`)}>
                  Return to garden
                </Button>
                <Menu label={`More actions for ${w.name}`} items={actions.menuFor(w).filter((i) => i.label !== 'Return to garden')} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {actions.dialog}
    </>
  );
}
