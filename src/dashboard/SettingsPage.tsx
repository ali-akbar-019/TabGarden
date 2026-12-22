import { useId, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import { exportFileName, exportWorkspaces, parseImportText, serializeExport, type ExportFile } from '@/core/import-export';
import type { RestoreBehavior, Settings } from '@/types/models';
import { useApp } from '@/ui/app-context';
import { Button, ConfirmDialog, PageHeader } from '@/ui/components';
import { plural } from '@/ui/format';
import { ImportDialog } from './dialogs';
import { downloadText } from './useWorkspaceActions';

function appVersion(): string {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return '0.1.0';
  }
}

export function SettingsPage() {
  const { db, mutate, attempt, storage, toast } = useApp();
  const [form, setForm] = useState<Settings>(db.settings);
  const [saving, setSaving] = useState(false);
  const [importState, setImportState] = useState<{ data: ExportFile; warnings: string[] } | null>(null);
  const [importErrors, setImportErrors] = useState<string[] | null>(null);
  const [wiping, setWiping] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ids = { restore: useId(), threshold: useId(), retention: useId() };

  const thresholdOk = Number.isInteger(form.large_session_threshold) && form.large_session_threshold >= 0;
  const retentionOk = Number.isInteger(form.snapshot_retention) && form.snapshot_retention >= 0;
  const dirty = JSON.stringify(form) !== JSON.stringify(db.settings);

  const save = async () => {
    setSaving(true);
    await mutate((d) => {
      d.settings = { ...form };
    }, 'Settings saved.');
    setSaving(false);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportText(text);
    if (parsed.ok) {
      setImportErrors(null);
      setImportState({ data: parsed.data, warnings: parsed.warnings });
    } else {
      setImportErrors(parsed.errors);
    }
    if (fileInput.current) fileInput.current.value = '';
  };

  return (
    <>
      <PageHeader title="Settings" />

      <form
        className="panel stack"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2>Restoring tabs</h2>
        <div className="field">
          <label htmlFor={ids.restore}>Default restore behavior</label>
          <select
            id={ids.restore}
            className="input input-auto"
            value={form.restore_behavior}
            onChange={(e) => setForm({ ...form, restore_behavior: e.target.value as RestoreBehavior })}
          >
            <option value="ask">Ask each time</option>
            <option value="current-window">Open in this window</option>
            <option value="new-window">Open in a new window</option>
          </select>
          <p className="muted small">Restoring never closes your current tabs. You can still change the choice each time.</p>
        </div>
        <div className="field">
          <label htmlFor={ids.threshold}>Warn before opening this many tabs</label>
          <input
            id={ids.threshold}
            className="input input-small"
            type="number"
            min={0}
            value={Number.isNaN(form.large_session_threshold) ? '' : form.large_session_threshold}
            onChange={(e) => setForm({ ...form, large_session_threshold: e.target.valueAsNumber })}
          />
          <p className="muted small">Use 0 to never warn.</p>
        </div>

        <h2>Session backups</h2>
        <div className="field">
          <label htmlFor={ids.retention}>Snapshots to keep per workspace</label>
          <input
            id={ids.retention}
            className="input input-small"
            type="number"
            min={0}
            value={Number.isNaN(form.snapshot_retention) ? '' : form.snapshot_retention}
            onChange={(e) => setForm({ ...form, snapshot_retention: e.target.valueAsNumber })}
          />
          <p className="muted small">
            Use 0 to keep every snapshot. With a limit, the oldest snapshots of a workspace are removed when you save a new one.
          </p>
        </div>
        <div>
          <Button variant="primary" type="submit" loading={saving} disabled={!dirty || !thresholdOk || !retentionOk}>
            Save settings
          </Button>
        </div>
      </form>

      <section className="panel stack" aria-labelledby="data-heading">
        <h2 id="data-heading">Your data</h2>
        <p className="muted">Everything lives on this device. Export a copy any time, or remove it all.</p>
        <div className="row">
          <Button
            icon="download"
            disabled={db.workspaces.length === 0}
            onClick={() => {
              downloadText(exportFileName(), serializeExport(exportWorkspaces(db)));
              toast('success', `Exported ${plural(db.workspaces.length, 'workspace')}.`);
            }}
          >
            Export all workspaces
          </Button>
          <Button icon="upload" onClick={() => fileInput.current?.click()}>
            Import from file
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a TabGarden export file"
            data-testid="import-file"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button variant="danger" icon="trash" onClick={() => setWiping(true)}>
            Delete all data
          </Button>
        </div>
        {importErrors && (
          <div className="notice notice-error" role="alert">
            <p>This file could not be imported.</p>
            <ul>
              {importErrors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="panel stack" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Privacy</h2>
        <p>TabGarden keeps your workspaces on this device. It has no account, no server, and no tracking, and it never uploads your browsing data.</p>
        <dl className="defs">
          <dt>Tabs permission</dt>
          <dd className="muted">Lets TabGarden read the titles and addresses of your open tabs so you can save them, and open saved ones. It never reads page contents.</dd>
          <dt>Storage permission</dt>
          <dd className="muted">Lets TabGarden keep your workspaces in this browser.</dd>
          <dt>Browsing history</dt>
          <dd className="muted">Not requested. TabGarden cannot see pages you have closed.</dd>
        </dl>
      </section>

      <section className="panel stack" aria-labelledby="about-heading">
        <h2 id="about-heading">About TabGarden</h2>
        <p>
          Version {appVersion()}. Open source under the MIT license. Built by Ali Akbar.
        </p>
        <p>
          <a href="https://github.com/ali-akbar-019" target="_blank" rel="noopener noreferrer">
            ali-akbar-019 on GitHub
          </a>
        </p>
      </section>

      {importState && <ImportDialog data={importState.data} warnings={importState.warnings} onClose={() => setImportState(null)} />}
      {wiping && (
        <ConfirmDialog
          title="Delete all TabGarden data?"
          confirmLabel="Delete everything"
          danger
          onClose={() => setWiping(false)}
          onConfirm={async () => (await attempt(() => storage.clearAll(), 'All TabGarden data deleted.')).ok}
        >
          <p>
            This permanently removes {plural(db.workspaces.length, 'workspace')}, {plural(db.tabs.length, 'saved tab')} and {plural(db.snapshots.length, 'snapshot')}, and resets your settings.
          </p>
          <p className="muted">Tabs open in your browser are not affected. Export first if you want a copy.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
