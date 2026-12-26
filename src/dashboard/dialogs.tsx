import { useEffect, useId, useState } from 'react';
import { applyImport, planImport, type ExportFile, type Resolution } from '@/core/import-export';
import type { RestorePlan, RestoreProgress, RestoreResult, RestoreTarget } from '@/core/session-manager';
import { skipReasonLabel, type SkippedTab } from '@/core/tab-manager';
import { createWorkspace, updateWorkspace } from '@/core/workspace-manager';
import { addTab, getCollections, moveTabToWorkspace, placeTab } from '@/core/tab-manager';
import { WORKSPACE_COLORS, WORKSPACE_ICONS, type SavedTab, type Workspace, type WorkspaceColor, type WorkspaceIcon } from '@/types/models';
import { errorMessage, useApp } from '@/ui/app-context';
import { Button, COLOR_NAMES, Dialog, WorkspaceMark } from '@/ui/components';
import { Icon } from '@/ui/icons';
import { plural } from '@/ui/format';

// ---- create and edit workspace ----

const ICON_LABELS: Record<WorkspaceIcon, string> = {
  'graduation-cap': 'Study',
  code: 'Code',
  'book-open': 'Reading',
  leaf: 'Leaf',
  briefcase: 'Work',
  'shopping-bag': 'Shopping',
  music: 'Music',
  home: 'Home',
  flask: 'Science',
  globe: 'Web',
  folder: 'Folder',
  star: 'Favorites',
};

export function WorkspaceFormDialog({
  workspace,
  onClose,
  onSaved,
}: {
  workspace?: Workspace;
  onClose: () => void;
  onSaved?: (workspace: Workspace) => void;
}) {
  const { mutate, db } = useApp();
  const [name, setName] = useState(workspace?.name ?? '');
  const [description, setDescription] = useState(workspace?.description ?? '');
  const [color, setColor] = useState<WorkspaceColor>(workspace?.color ?? WORKSPACE_COLORS[db.workspaces.length % WORKSPACE_COLORS.length]!);
  const [icon, setIcon] = useState<WorkspaceIcon>(workspace?.icon ?? 'folder');
  const [busy, setBusy] = useState(false);
  const ids = { name: useId(), desc: useId() };

  const submit = async () => {
    setBusy(true);
    const result = await mutate(
      (d) =>
        workspace
          ? updateWorkspace(d, workspace.id, { name, description, color, icon })
          : createWorkspace(d, { name, description, color, icon }),
      workspace ? 'Workspace updated.' : 'Workspace created.',
    );
    setBusy(false);
    if (result.ok) {
      onSaved?.(result.value);
      onClose();
    }
  };

  return (
    <Dialog title={workspace ? 'Edit workspace' : 'Create a workspace'} onClose={onClose} locked={busy}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="field">
          <label htmlFor={ids.name}>Name</label>
          <input id={ids.name} className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label htmlFor={ids.desc}>Description</label>
          <textarea id={ids.desc} className="input" rows={2} value={description} maxLength={280} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <fieldset className="field">
          <legend>Color</legend>
          <div className="swatches">
            {WORKSPACE_COLORS.map((c) => (
              <label key={c} className="swatch" title={COLOR_NAMES[c]}>
                <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} />
                <span style={{ background: `var(--tg-ws-${c})` }}>{color === c && <Icon name="check" size={14} />}</span>
                <span className="sr-only">{COLOR_NAMES[c]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend>Icon</legend>
          <div className="icon-grid">
            {WORKSPACE_ICONS.map((i) => (
              <label key={i} className="icon-choice" title={ICON_LABELS[i]}>
                <input type="radio" name="icon" value={i} checked={icon === i} onChange={() => setIcon(i)} />
                <span>
                  <Icon name={i} size={18} />
                </span>
                <span className="sr-only">{ICON_LABELS[i]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="preview">
          <WorkspaceMark workspace={{ color, icon }} />
          <strong>{name.trim() || 'Untitled workspace'}</strong>
        </div>
        <div className="dialog-actions">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={busy}>
            {workspace ? 'Save changes' : 'Create workspace'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---- save result ----

export function SaveResultDialog({ saved, skipped, workspaceName, onClose }: { saved: number; skipped: SkippedTab[]; workspaceName: string; onClose: () => void }) {
  return (
    <Dialog title="Tabs saved" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <p>
        {saved > 0 ? `${plural(saved, 'tab')} saved to ${workspaceName}.` : `No new tabs were saved to ${workspaceName}.`} Your open tabs were not changed.
      </p>
      {skipped.length > 0 && (
        <>
          <h3 className="subhead">{plural(skipped.length, 'tab')} not saved</h3>
          <ul className="plain-list">
            {skipped.map((tab, i) => (
              <li key={`${tab.url}-${i}`}>
                <span className="clip">{tab.title || tab.url}</span>
                <span className="muted small">{skipReasonLabel(tab.reason)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}

// ---- snapshot ----

export function SnapshotDialog({ defaultWorkspaceId, onClose }: { defaultWorkspaceId: string | null; onClose: () => void }) {
  const { db, garden, attempt, toast } = useApp();
  const [name, setName] = useState('');
  const [workspaceId, setWorkspaceId] = useState(defaultWorkspaceId ?? '');
  const [busy, setBusy] = useState(false);
  const ids = { name: useId(), ws: useId() };
  const active = db.workspaces.filter((w) => !w.is_archived);

  const submit = async () => {
    setBusy(true);
    const result = await attempt(() => garden.snapshotCurrentWindow(workspaceId || null, name));
    setBusy(false);
    if (result.ok) {
      const left = result.value.skipped.length;
      toast(
        'success',
        left > 0
          ? `Snapshot saved. ${plural(left, 'page')} left out because they cannot be reopened.`
          : 'Snapshot saved.',
      );
      onClose();
    }
  };

  return (
    <Dialog title="Save a snapshot" onClose={onClose} locked={busy}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <p className="muted">A snapshot remembers every page in this window, in order, so you can bring it back later. Your open tabs are not changed.</p>
        <div className="field">
          <label htmlFor={ids.name}>Name (optional)</label>
          <input id={ids.name} className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label htmlFor={ids.ws}>Workspace</label>
          <select id={ids.ws} className="input" value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)}>
            <option value="">No workspace</option>
            {active.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div className="dialog-actions">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={busy} icon="camera">
            Save snapshot
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ---- restore ----

export function RestoreDialog({
  kind,
  id,
  title,
  onClose,
}: {
  kind: 'workspace' | 'snapshot';
  id: string;
  title: string;
  onClose: () => void;
}) {
  const { db, garden, reload, refreshLive } = useApp();
  const [target, setTarget] = useState<RestoreTarget>(db.settings.restore_behavior === 'new-window' ? 'new-window' : 'current-window');
  const [skipOpen, setSkipOpen] = useState(true);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmLarge, setConfirmLarge] = useState(false);
  const [stage, setStage] = useState<'choose' | 'running' | 'done'>('choose');
  const [progress, setProgress] = useState<RestoreProgress | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const radioName = useId();

  useEffect(() => {
    let cancelled = false;
    setPlan(null);
    const request = { target, skipAlreadyOpen: skipOpen };
    const pending = kind === 'workspace' ? garden.planWorkspaceRestore(id, request) : garden.planSnapshotRestore(id, request);
    pending
      .then((p) => !cancelled && setPlan(p))
      .catch((e: unknown) => !cancelled && setProblem(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [garden, kind, id, target, skipOpen]);

  const run = async () => {
    if (!plan) return;
    setStage('running');
    try {
      const outcome =
        kind === 'workspace' ? await garden.restoreWorkspace(id, plan, setProgress) : await garden.restoreSnapshot(id, plan, setProgress);
      setResult(outcome);
    } catch (e) {
      setProblem(errorMessage(e));
    }
    setStage('done');
    await reload();
    void refreshLive();
  };

  const count = plan?.toOpen.length ?? 0;
  const canRun = !!plan && count > 0 && (!plan.needsConfirmation || confirmLarge);

  const footer =
    stage === 'choose' ? (
      <>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" icon="restore" disabled={!canRun} onClick={() => void run()}>
          {count > 0 ? `Open ${plural(count, 'tab')}` : 'Open tabs'}
        </Button>
      </>
    ) : stage === 'done' ? (
      <Button variant="primary" onClick={onClose}>
        Done
      </Button>
    ) : undefined;

  return (
    <Dialog title={`Restore ${title}`} onClose={onClose} locked={stage === 'running'} footer={footer} wide>
      {problem && (
        <p className="notice notice-error" role="alert">
          {problem}
        </p>
      )}

      {stage === 'choose' && (
        <div className="stack">
          <p className="muted">Your current tabs stay open. Nothing is closed.</p>
          <fieldset className="field">
            <legend>Where should the tabs open?</legend>
            <label className="choice">
              <input type="radio" name={radioName} checked={target === 'current-window'} onChange={() => setTarget('current-window')} />
              This window
            </label>
            <label className="choice">
              <input type="radio" name={radioName} checked={target === 'new-window'} onChange={() => setTarget('new-window')} />
              A new window
            </label>
          </fieldset>
          {target === 'current-window' && (
            <label className="choice">
              <input type="checkbox" checked={skipOpen} onChange={(e) => setSkipOpen(e.target.checked)} />
              Skip tabs that are already open
            </label>
          )}

          {!plan && !problem && <p className="muted" role="status">Checking your open tabs</p>}
          {plan && (
            <div className="plan" aria-live="polite">
              <p>
                <strong>{plural(count, 'tab')}</strong> will open.
                {plan.alreadyOpen.length > 0 && ` ${plural(plan.alreadyOpen.length, 'tab')} already open.`}
              </p>
              {plan.skipped.length > 0 && (
                <details>
                  <summary>{plural(plan.skipped.length, 'saved page')} cannot be restored</summary>
                  <ul className="plain-list">
                    {plan.skipped.map((s, i) => (
                      <li key={`${s.url}-${i}`}>
                        <span className="clip">{s.title || s.url}</span>
                        <span className="muted small">{skipReasonLabel(s.reason)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {count === 0 && <p className="muted">There is nothing new to open.</p>}
              {plan.needsConfirmation && (
                <div className="notice notice-warning">
                  <p>
                    This will open {plural(count, 'tab')}. Opening many tabs at once can slow your browser down.
                  </p>
                  <label className="choice">
                    <input type="checkbox" checked={confirmLarge} onChange={(e) => setConfirmLarge(e.target.checked)} />
                    Yes, open all {count} tabs
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {stage === 'running' && (
        <div className="stack" role="status">
          <p>
            Opening tabs{progress ? `: ${progress.done} of ${progress.total}` : ''}
          </p>
          <progress className="progress" max={progress?.total ?? count} value={progress?.done ?? 0} aria-label="Restore progress" />
        </div>
      )}

      {stage === 'done' && result && (
        <div className="stack" role="status">
          {result.failed.length === 0 ? (
            <p className="notice notice-success">{plural(result.opened, 'tab')} restored.</p>
          ) : (
            <>
              <p className="notice notice-warning">
                {result.opened > 0 ? `${plural(result.opened, 'tab')} restored, ${result.failed.length} failed.` : 'No tabs could be restored.'}
              </p>
              <ul className="plain-list">
                {result.failed.map((f, i) => (
                  <li key={`${f.url}-${i}`}>
                    <span className="clip mono">{f.url}</span>
                    <span className="muted small">{f.message}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}

// ---- tabs ----

export function AddTabDialog({ workspaceId, onClose }: { workspaceId: string; onClose: () => void }) {
  const { mutate } = useApp();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const ids = { url: useId(), title: useId() };
  return (
    <Dialog title="Add a tab" onClose={onClose} locked={busy}>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          const result = await mutate((d) => addTab(d, workspaceId, { url, title }), 'Tab added.');
          setBusy(false);
          if (result.ok) onClose();
        }}
      >
        <div className="field">
          <label htmlFor={ids.url}>Web address</label>
          <input id={ids.url} className="input mono" value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label htmlFor={ids.title}>Title (optional)</label>
          <input id={ids.title} className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="dialog-actions">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={busy}>
            Add tab
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function MoveTabDialog({ tab, onClose }: { tab: SavedTab; onClose: () => void }) {
  const { db, mutate } = useApp();
  const targets = db.workspaces.filter((w) => !w.is_archived && w.id !== tab.workspace_id);
  const [target, setTarget] = useState(targets[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const id = useId();
  return (
    <Dialog title="Move to another workspace" onClose={onClose} locked={busy}>
      {targets.length === 0 ? (
        <p className="muted">Create another workspace first, then you can move tabs between them.</p>
      ) : (
        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            const name = targets.find((w) => w.id === target)?.name ?? 'workspace';
            const result = await mutate((d) => moveTabToWorkspace(d, tab.id, target), `Moved to ${name}.`);
            setBusy(false);
            if (result.ok) onClose();
          }}
        >
          <p className="clip">{tab.title}</p>
          <div className="field">
            <label htmlFor={id}>Move to</label>
            <select id={id} className="input" value={target} onChange={(e) => setTarget(e.target.value)} autoFocus>
              {targets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div className="dialog-actions">
            <Button onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={busy}>
              Move tab
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

// ---- import ----

export function ImportDialog({ data, warnings, onClose }: { data: ExportFile; warnings: string[]; onClose: () => void }) {
  const { db, mutate } = useApp();
  const items = planImport(db, data);
  const [choices, setChoices] = useState<Record<string, Resolution>>({});
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const result = await mutate((d) => applyImport(d, data, choices));
    setBusy(false);
    if (result.ok) {
      const { created, replaced, skipped } = result.value;
      const parts = [created && `${plural(created, 'workspace')} added`, replaced && `${replaced} replaced`, skipped && `${skipped} skipped`].filter(Boolean);
      onClose();
      return parts.join(', ');
    }
    return null;
  };
  const { toast } = useApp();

  return (
    <Dialog
      title="Import workspaces"
      onClose={onClose}
      locked={busy}
      wide
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              const summary = await confirm();
              if (summary) toast('success', `Import finished: ${summary}.`);
            }}
          >
            Import
          </Button>
        </>
      }
    >
      <div className="stack">
        <p className="muted">Nothing in your garden is overwritten unless you choose Replace below.</p>
        <ul className="plain-list">
          {items.map((item) => (
            <li key={item.importId} className="import-row">
              <div>
                <strong>{item.name}</strong>
                <span className="muted small"> {plural(item.tabCount, 'tab')}</span>
                {item.conflict !== 'none' && (
                  <p className="small muted">
                    {item.conflict === 'same-id' ? 'This workspace is already in your garden.' : 'A workspace with this name already exists.'}
                  </p>
                )}
              </div>
              {item.conflict !== 'none' && (
                <select
                  className="input input-small"
                  aria-label={`What to do with ${item.name}`}
                  value={choices[item.importId] ?? 'duplicate'}
                  onChange={(e) => setChoices((c) => ({ ...c, [item.importId]: e.target.value as Resolution }))}
                >
                  <option value="duplicate">Keep both</option>
                  <option value="replace">Replace existing</option>
                  <option value="skip">Skip</option>
                </select>
              )}
            </li>
          ))}
        </ul>
        {warnings.length > 0 && (
          <details>
            <summary>{plural(warnings.length, 'warning')}</summary>
            <ul className="plain-list">
              {warnings.map((w, i) => (
                <li key={i} className="small">
                  {w}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Dialog>
  );
}

export function MoveToCollectionDialog({ tab, onClose }: { tab: SavedTab; onClose: () => void }) {
  const { db, mutate } = useApp();
  const collections = getCollections(db, tab.workspace_id);
  const [target, setTarget] = useState(tab.collection_id ?? '');
  const [busy, setBusy] = useState(false);
  const id = useId();
  return (
    <Dialog title="Move to a collection" onClose={onClose} locked={busy}>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          const result = await mutate((d) => placeTab(d, tab.id, target || null), 'Tab moved.');
          setBusy(false);
          if (result.ok) onClose();
        }}
      >
        <p className="clip">{tab.title}</p>
        <div className="field">
          <label htmlFor={id}>Collection</label>
          <select id={id} className="input" value={target} onChange={(e) => setTarget(e.target.value)} autoFocus>
            <option value="">No collection</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="dialog-actions">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={busy}>
            Move tab
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
