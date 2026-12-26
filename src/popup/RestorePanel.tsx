import { useEffect, useId, useState } from 'react';
import type { RestoreRunner } from '@/background/messages';
import { CoreError } from '@/core/errors';
import { errorMessage } from '@/core/error-message';
import type { RestorePlan, RestoreResult, RestoreTarget } from '@/core/session-manager';
import type { Workspace } from '@/types/models';
import { useApp } from '@/ui/app-context';
import { Button } from '@/ui/components';
import { plural } from '@/ui/format';

/** Inline restore for the popup. The tabs are opened by the background worker. */
export function RestorePanel({
  workspace,
  windowId,
  runRestore,
  onClose,
}: {
  workspace: Workspace;
  windowId: number | null;
  runRestore: RestoreRunner;
  onClose: () => void;
}) {
  const { db, garden, reload, refreshLive } = useApp();
  const [target, setTarget] = useState<RestoreTarget>(db.settings.restore_behavior === 'new-window' ? 'new-window' : 'current-window');
  const [skipOpen, setSkipOpen] = useState(true);
  const [snapshotFirst, setSnapshotFirst] = useState(false);
  const [confirmLarge, setConfirmLarge] = useState(false);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [stage, setStage] = useState<'choose' | 'running' | 'done'>('choose');
  const [result, setResult] = useState<RestoreResult | null>(null);
  const radio = useId();

  useEffect(() => {
    let cancelled = false;
    setPlan(null);
    garden
      .planWorkspaceRestore(workspace.id, { target, skipAlreadyOpen: skipOpen })
      .then((p) => !cancelled && setPlan(p))
      .catch((e: unknown) => !cancelled && setProblem(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [garden, workspace.id, target, skipOpen]);

  const count = plan?.toOpen.length ?? 0;
  const canRun = !!plan && count > 0 && (!plan.needsConfirmation || confirmLarge);

  const run = async () => {
    setProblem(null);
    setStage('running');
    if (snapshotFirst) {
      try {
        await garden.snapshotCurrentWindow(null, `Before switching to ${workspace.name}`);
      } catch (error) {
        // An empty window has nothing to save. That should not block the switch.
        if (!(error instanceof CoreError && error.code === 'validation')) {
          setProblem(errorMessage(error));
          setStage('choose');
          return;
        }
      }
    }
    const response = await runRestore({
      type: 'tabgarden/restore',
      kind: 'workspace',
      id: workspace.id,
      target,
      skipAlreadyOpen: skipOpen,
      confirmLarge,
      windowId,
    });
    if (response.ok) {
      setResult(response.result);
      setStage('done');
    } else {
      setProblem(response.message);
      setStage('choose');
    }
    await reload();
    void refreshLive();
  };

  if (stage === 'running') {
    return (
      <div className="pop-panel" role="status">
        <p>Opening {plural(count, 'tab')}</p>
        <progress className="progress" aria-label="Restoring tabs" />
      </div>
    );
  }

  if (stage === 'done' && result) {
    return (
      <div className="pop-panel stack-sm" role="status">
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
        <Button onClick={onClose}>Done</Button>
      </div>
    );
  }

  return (
    <div className="pop-panel stack-sm">
      <p className="muted small">Your current tabs stay open.</p>
      <fieldset className="field">
        <legend className="sr-only">Where should the tabs open?</legend>
        <label className="choice">
          <input type="radio" name={radio} checked={target === 'current-window'} onChange={() => setTarget('current-window')} />
          This window
        </label>
        <label className="choice">
          <input type="radio" name={radio} checked={target === 'new-window'} onChange={() => setTarget('new-window')} />
          A new window
        </label>
      </fieldset>
      {target === 'current-window' && (
        <label className="choice">
          <input type="checkbox" checked={skipOpen} onChange={(e) => setSkipOpen(e.target.checked)} />
          Skip tabs that are already open
        </label>
      )}
      <label className="choice">
        <input type="checkbox" checked={snapshotFirst} onChange={(e) => setSnapshotFirst(e.target.checked)} />
        Save a snapshot of this window first
      </label>

      {problem && (
        <p className="notice notice-error" role="alert">
          {problem}
        </p>
      )}
      {!plan && !problem && <p className="muted small" role="status">Checking your open tabs</p>}
      {plan && (
        <p className="small" aria-live="polite">
          <strong>{plural(count, 'tab')}</strong> will open.
          {plan.alreadyOpen.length > 0 && ` ${plural(plan.alreadyOpen.length, 'tab')} already open.`}
          {plan.skipped.length > 0 && ` ${plural(plan.skipped.length, 'saved page')} cannot be restored.`}
          {count === 0 && ' There is nothing new to open.'}
        </p>
      )}
      {plan?.needsConfirmation && (
        <div className="notice notice-warning">
          <p className="small">Opening many tabs at once can slow your browser down.</p>
          <label className="choice">
            <input type="checkbox" checked={confirmLarge} onChange={(e) => setConfirmLarge(e.target.checked)} />
            Yes, open all {count} tabs
          </label>
        </div>
      )}
      <div className="row">
        <Button variant="primary" icon="restore" disabled={!canRun} onClick={() => void run()}>
          {count > 0 ? `Open ${plural(count, 'tab')}` : 'Open tabs'}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </div>
  );
}
