import { useState } from 'react';
import type { BrowserAdapter } from '@/browser/browser-adapter';
import type { RestoreRunner } from '@/background/messages';
import { createWorkspace, listWorkspaces, recentWorkspaces, tabCount } from '@/core/workspace-manager';
import { skipReasonLabel, type SkippedTab } from '@/core/tab-manager';
import type { StorageManager } from '@/storage/storage-manager';
import { AppProvider, useApp } from '@/ui/app-context';
import { Button, WorkspaceMark } from '@/ui/components';
import { Icon } from '@/ui/icons';
import { plural } from '@/ui/format';
import { href } from '@/ui/route';
import '@/ui/ui.css';
import './popup.css';
import { RestorePanel } from './RestorePanel';

export interface PopupAppProps {
  storage: StorageManager;
  browser: BrowserAdapter;
  runRestore: RestoreRunner;
  windowId: number | null;
  watch?: (onChange: () => void) => () => void;
  /** Called after the full view is opened. The real popup closes itself. */
  onLeave?: () => void;
}

export function PopupApp({ storage, browser, runRestore, windowId, watch, onLeave }: PopupAppProps) {
  return (
    <AppProvider storage={storage} browser={browser} watch={watch}>
      <Popup runRestore={runRestore} windowId={windowId} onLeave={onLeave} />
    </AppProvider>
  );
}

interface Notice {
  kind: 'success' | 'warning';
  text: string;
  skipped: SkippedTab[];
}

function describeSkipped(skipped: SkippedTab[]): string {
  const counts = new Map<SkippedTab['reason'], number>();
  for (const s of skipped) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1);
  const describe = (reason: SkippedTab['reason'], n: number): string => {
    switch (reason) {
      case 'duplicate':
        return `${n} already saved`;
      case 'internal':
        return plural(n, 'browser page');
      case 'unsupported':
        return plural(n, 'unsupported page');
      case 'invalid':
        return plural(n, 'invalid address', 'invalid addresses');
    }
  };
  return [...counts].map(([reason, n]) => describe(reason, n)).join(', ');
}

function Popup({ runRestore, windowId, onLeave }: { runRestore: RestoreRunner; windowId: number | null; onLeave?: () => void }) {
  const { db, browser, garden, liveTabs, liveError, attempt, storage } = useApp();
  const workspaces = listWorkspaces(db, { sortBy: 'last_used' });
  const recent = recentWorkspaces(db, 5);
  const [chosen, setChosen] = useState('');
  const selected = workspaces.find((w) => w.id === chosen)?.id ?? workspaces[0]?.id ?? '';
  const selectedName = workspaces.find((w) => w.id === selected)?.name ?? '';
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState<'save' | 'snapshot' | 'create' | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const open = async (hash = '') => {
    const result = await attempt(() => browser.openDashboard(hash));
    if (result.ok) {
      onLeave?.();
    }
  };

  const reportSave = (saved: number, skipped: SkippedTab[], name: string) => {
    const left = describeSkipped(skipped);
    const nothingNew = saved === 0 && skipped.some((s) => s.reason === 'duplicate');
    setNotice({
      kind: saved > 0 ? 'success' : 'warning',
      text: nothingNew
        ? `Everything was already saved in ${name}.`
        : `${plural(saved, 'tab')} saved to ${name}.${left ? ` Left out: ${left}.` : ''}`,
      skipped,
    });
  };

  const save = async () => {
    setNotice(null);
    setBusy('save');
    const result = await attempt(() => garden.saveCurrentTabs(selected));
    setBusy(null);
    if (result.ok) reportSave(result.value.saved.length, result.value.skipped, selectedName);
  };

  const createAndSave = async () => {
    setNotice(null);
    setBusy('create');
    const result = await attempt(async () => {
      const workspace = await storage.transaction((d) => createWorkspace(d, { name: newName }));
      const saved = await garden.saveCurrentTabs(workspace.id);
      return { workspace, saved };
    });
    setBusy(null);
    if (result.ok) {
      setNewName('');
      reportSave(result.value.saved.saved.length, result.value.saved.skipped, result.value.workspace.name);
    }
  };

  const snapshot = async () => {
    setNotice(null);
    setBusy('snapshot');
    const result = await attempt(() => garden.snapshotCurrentWindow(selected || null));
    setBusy(null);
    if (result.ok) {
      const { snapshot: s, skipped } = result.value;
      setNotice({ kind: 'success', text: `Snapshot saved with ${plural(s.tabs.length, 'tab')}.`, skipped });
    }
  };

  const tabsOpen = liveTabs?.length ?? 0;

  return (
    <main className="popup">
      <header className="pop-head">
        <span className="brand">
          <Icon name="leaf" size={18} />
          TabGarden
        </span>
        <Button variant="ghost" icon="external" onClick={() => void open()}>
          Open full view
        </Button>
      </header>

      <section aria-labelledby="pop-window" className="pop-section">
        <h2 id="pop-window">This window</h2>
        {liveError ? (
          <p className="notice notice-error" role="alert">
            {liveError}
          </p>
        ) : liveTabs === null ? (
          <p className="muted small" role="status">
            Reading your open tabs
          </p>
        ) : (
          <p className="muted small">
            {tabsOpen === 0 ? 'No tabs are open in this window.' : `${plural(tabsOpen, 'tab')} open. These are live tabs, not saved yet.`}
          </p>
        )}

        {workspaces.length > 0 ? (
          <>
            <div className="field">
              <label className="small" htmlFor="pop-target">
                Save to
              </label>
              <select id="pop-target" className="input" value={selected} onChange={(e) => setChosen(e.target.value)}>
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="row">
              <Button variant="primary" loading={busy === 'save'} disabled={tabsOpen === 0 || busy !== null} onClick={() => void save()}>
                Save current tabs
              </Button>
              <Button
                icon="camera"
                loading={busy === 'snapshot'}
                disabled={tabsOpen === 0 || busy !== null}
                onClick={() => void snapshot()}
                title={`Save a snapshot of this window to ${selectedName}`}
              >
                Save snapshot
              </Button>
            </div>
          </>
        ) : (
          <form
            className="stack-sm"
            onSubmit={(event) => {
              event.preventDefault();
              void createAndSave();
            }}
          >
            <div className="field">
              <label className="small" htmlFor="pop-new">
                Name your first workspace
              </label>
              <input id="pop-new" className="input" value={newName} maxLength={60} placeholder="University, Research, Work" onChange={(e) => setNewName(e.target.value)} />
            </div>
            <Button variant="primary" type="submit" loading={busy === 'create'} disabled={tabsOpen === 0 || busy !== null}>
              Create workspace and save tabs
            </Button>
          </form>
        )}

        {notice && (
          <div className={`notice notice-${notice.kind}`} role="status">
            <p className="small">{notice.text}</p>
            {notice.skipped.length > 0 && (
              <details>
                <summary className="small">Details</summary>
                <ul className="plain-list">
                  {notice.skipped.map((s, i) => (
                    <li key={`${s.url}-${i}`}>
                      <span className="clip small">{s.title || s.url}</span>
                      <span className="muted small">{skipReasonLabel(s.reason)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="pop-recent" className="pop-section">
        <h2 id="pop-recent">Recent workspaces</h2>
        {recent.length === 0 ? (
          <p className="muted small">Nothing here yet. Your workspaces will show up here once you create one.</p>
        ) : (
          <ul className="pop-list">
            {recent.map((w) => (
              <li key={w.id}>
                <div className="pop-ws">
                  <WorkspaceMark workspace={w} size={24} />
                  <button type="button" className="pop-ws-name" onClick={() => void open(href.workspace(w.id))} title={`Open ${w.name} in the full view`}>
                    <span className="clip">{w.name}</span>
                    <span className="muted small">{plural(tabCount(db, w.id), 'tab')}</span>
                  </button>
                  <Button
                    icon="restore"
                    aria-label={`Restore ${w.name}`}
                    aria-expanded={restoringId === w.id}
                    disabled={tabCount(db, w.id) === 0}
                    onClick={() => setRestoringId(restoringId === w.id ? null : w.id)}
                  >
                    Restore
                  </Button>
                </div>
                {restoringId === w.id && (
                  <RestorePanel key={w.id} workspace={w} windowId={windowId} runRestore={runRestore} onClose={() => setRestoringId(null)} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="pop-foot">
        <button type="button" className="link-btn" onClick={() => void open(href.search())}>
          Search
        </button>
        <button type="button" className="link-btn" onClick={() => void open(href.sessions())}>
          Sessions
        </button>
        <button type="button" className="link-btn" onClick={() => void open(href.settings())}>
          Settings
        </button>
      </footer>
    </main>
  );
}
