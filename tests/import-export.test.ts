import { describe, expect, it } from 'vitest';
import {
  applyImport,
  exportFileName,
  exportWorkspaces,
  parseImportText,
  planImport,
  serializeExport,
  validateImport,
  type ExportFile,
} from '@/core/import-export';
import { createSnapshot } from '@/core/session-manager';
import { createCollection, getTabs, moveTabToCollection, saveTabs, togglePin } from '@/core/tab-manager';
import { emptyDatabase } from '@/types/models';
import { dbWith, live } from './helpers/factories';

function populated() {
  const db = dbWith('University');
  const id = db.workspaces[0]!.id;
  saveTabs(db, id, [live('https://a.example/', 0), live('https://b.example/', 1)]);
  const col = createCollection(db, id, 'Reading');
  moveTabToCollection(db, getTabs(db, id)[0]!.id, col.id);
  togglePin(db, getTabs(db, id)[0]!.id);
  createSnapshot(db, { workspaceId: id, name: 'Snap', tabs: [live('https://a.example/', 0, { active: true })] });
  return { db, id };
}

describe('export and import round trip', () => {
  it('exports then imports into an empty database without losing structure', () => {
    const { db } = populated();
    const text = serializeExport(exportWorkspaces(db));
    const parsed = parseImportText(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.warnings).toEqual([]);

    const target = emptyDatabase();
    expect(applyImport(target, parsed.data)).toEqual({ created: 1, replaced: 0, skipped: 0 });
    expect(target.workspaces[0]!.name).toBe('University');
    expect(target.tabs.map((t) => t.url).sort()).toEqual(['https://a.example/', 'https://b.example/']);
    expect(target.collections).toHaveLength(1);
    expect(target.snapshots[0]!.name).toBe('Snap');
    const movedTab = target.tabs.find((t) => t.collection_id !== null)!;
    expect(movedTab.collection_id).toBe(target.collections[0]!.id);
    expect(movedTab.workspace_id).toBe(target.workspaces[0]!.id);
  });

  it('can export a chosen subset and names the file by date', () => {
    const db = dbWith('A', 'B');
    expect(exportWorkspaces(db, [db.workspaces[1]!.id]).workspaces.map((w) => w.name)).toEqual(['B']);
    expect(exportFileName(new Date('2026-03-04T10:00:00Z'))).toBe('tabgarden-export-2026-03-04.json');
  });
});

describe('validation', () => {
  it('rejects bad files with clear messages', () => {
    expect(parseImportText('{oops')).toEqual({ ok: false, errors: ['That file is not valid JSON.'] });
    expect(validateImport({ hello: 1 })).toMatchObject({ ok: false });
    expect(validateImport({ format: 'tabgarden-export', version: 99, workspaces: [] })).toMatchObject({
      ok: false,
      errors: [expect.stringMatching(/newer version/)],
    });
    expect(validateImport({ format: 'tabgarden-export', version: 1, workspaces: [] })).toMatchObject({ ok: false });
  });

  it('keeps good data and warns about bad URLs, unknown colors and nameless workspaces', () => {
    const result = validateImport({
      format: 'tabgarden-export',
      version: 1,
      workspaces: [
        {
          name: 'Mixed',
          color: 'neon',
          tabs: [
            { url: 'https://ok.example/', title: 'Ok' },
            { url: 'javascript:alert(1)', title: 'Bad' },
            { url: 'not a url' },
            { url: 'chrome://settings' },
          ],
        },
        { tabs: [] },
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.workspaces).toHaveLength(1);
    expect(result.data.workspaces[0]!.color).toBe('sage');
    expect(result.data.workspaces[0]!.tabs.map((t) => t.url)).toEqual(['https://ok.example/']);
    expect(result.warnings.length).toBeGreaterThanOrEqual(5);
  });
});

describe('conflicts', () => {
  function setup(): { db: ReturnType<typeof populated>['db']; id: string; data: ExportFile } {
    const { db, id } = populated();
    const parsed = parseImportText(serializeExport(exportWorkspaces(db)));
    if (!parsed.ok) throw new Error('setup failed');
    return { db, id, data: parsed.data };
  }

  it('imports a conflicting workspace as a separate copy by default', () => {
    const { db, data } = setup();
    expect(planImport(db, data)[0]!.conflict).toBe('same-id');
    applyImport(db, data);
    expect(db.workspaces.map((w) => w.name).sort()).toEqual(['University', 'University (imported)']);
    expect(db.tabs).toHaveLength(4);
  });

  it('never overwrites unless asked, and replace swaps the data', () => {
    const { db, id, data } = setup();
    data.workspaces[0]!.tabs = data.workspaces[0]!.tabs.slice(0, 1);
    expect(applyImport(db, data, { [data.workspaces[0]!.id]: 'skip' })).toEqual({ created: 0, replaced: 0, skipped: 1 });
    expect(db.tabs).toHaveLength(2);
    expect(applyImport(db, data, { [data.workspaces[0]!.id]: 'replace' })).toEqual({ created: 0, replaced: 1, skipped: 0 });
    expect(db.workspaces).toHaveLength(1);
    expect(db.workspaces[0]!.id).not.toBe(id);
    expect(db.tabs).toHaveLength(1);
  });

  it('detects same-name conflicts case-insensitively', () => {
    const { data } = setup();
    const db = dbWith('university');
    expect(planImport(db, data)[0]).toMatchObject({ conflict: 'same-name', existingId: db.workspaces[0]!.id });
  });
});
