import { describe, expect, it } from 'vitest';
import { search } from '@/core/search-engine';
import { addTab, getTabs, togglePin } from '@/core/tab-manager';
import { archiveWorkspace, createWorkspace, updateWorkspace } from '@/core/workspace-manager';
import { dbWith } from './helpers/factories';

function seeded() {
  const db = dbWith('University', 'Development');
  const [uni, dev] = [db.workspaces[0]!.id, db.workspaces[1]!.id];
  updateWorkspace(db, uni, { description: 'Lectures and study resources' });
  addTab(db, uni, { url: 'https://example.com/os-notes', title: 'Operating Systems Notes' });
  addTab(db, dev, { url: 'https://react.dev/', title: 'React Documentation' });
  addTab(db, dev, { url: 'https://www.typescriptlang.org/docs/', title: 'TypeScript Documentation' });
  return { db, uni, dev };
}

describe('search', () => {
  it('finds workspaces by name and description', () => {
    const { db } = seeded();
    expect(search(db, 'univ').workspaces.map((r) => r.workspace.name)).toEqual(['University']);
    expect(search(db, 'lectures').workspaces.map((r) => r.workspace.name)).toEqual(['University']);
  });

  it('finds tabs by title, domain and URL, ignoring case and accents', () => {
    const { db } = seeded();
    expect(search(db, 'REACT').tabs.map((r) => r.tab.title)).toEqual(['React Documentation']);
    expect(search(db, 'typescriptlang').tabs).toHaveLength(1);
    expect(search(db, 'os-notes').tabs).toHaveLength(1);
    expect(search(db, 'operating notes').tabs).toHaveLength(1);
  });

  it('requires every word to match and reports counts', () => {
    const { db } = seeded();
    const r = search(db, 'documentation');
    expect(r.counts).toEqual({ workspaces: 0, tabs: 2, total: 2 });
    expect(search(db, 'documentation python').counts.total).toBe(0);
  });

  it('filters pinned tabs', () => {
    const { db, dev } = seeded();
    togglePin(db, getTabs(db, dev)[0]!.id);
    const r = search(db, '', { pinnedOnly: true });
    expect(r.tabs.map((t) => t.tab.title)).toEqual(['React Documentation']);
    expect(r.workspaces).toHaveLength(0);
  });

  it('handles archived workspaces by filter', () => {
    const { db, dev } = seeded();
    archiveWorkspace(db, dev);
    expect(search(db, 'react').counts.total).toBe(0);
    expect(search(db, 'react', { archived: 'include' }).counts.tabs).toBe(1);
    expect(search(db, '', { archived: 'only' }).workspaces.map((w) => w.workspace.name)).toEqual(['Development']);
  });

  it('ranks title matches above URL-only matches', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    addTab(db, id, { url: 'https://site.example/guide', title: 'Unrelated page' });
    addTab(db, id, { url: 'https://other.example/', title: 'Guide to gardens' });
    expect(search(db, 'guide').tabs.map((t) => t.tab.title)).toEqual(['Guide to gardens', 'Unrelated page']);
  });

  it('returns all workspaces for an empty query', () => {
    const db = dbWith('A', 'B');
    createWorkspace(db, { name: 'C' });
    expect(search(db, '').workspaces).toHaveLength(3);
  });
});
