import type { Workspace } from '@/types/models';
import { Menu, WorkspaceMark, type MenuItem } from '@/ui/components';
import { plural, relativeTime } from '@/ui/format';
import { href } from '@/ui/route';

export function WorkspaceCard({ workspace, tabCount, menu, selected = false }: { workspace: Workspace; tabCount: number; menu: MenuItem[]; selected?: boolean }) {
  return (
    <li className={`ws-card ${selected ? 'is-selected' : ''}`.trim()}>
      <WorkspaceMark workspace={workspace} size={32} />
      <div className="ws-card-body">
        <a className="ws-card-title" href={href.workspace(workspace.id)}>
          {workspace.name}
        </a>
        {workspace.description && <p className="muted small clamp">{workspace.description}</p>}
        <p className="muted small">
          {plural(tabCount, 'tab')}, used {relativeTime(workspace.last_used_at)}
        </p>
      </div>
      <Menu label={`More actions for ${workspace.name}`} items={menu} />
    </li>
  );
}
