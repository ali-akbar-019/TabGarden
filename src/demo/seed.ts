import { createSnapshot } from '@/core/session-manager';
import { addTab, getTabs, togglePin } from '@/core/tab-manager';
import { createWorkspace } from '@/core/workspace-manager';
import type { StorageManager } from '@/storage/storage-manager';
import type { WorkspaceColor, WorkspaceIcon } from '@/types/models';

interface SampleWorkspace {
  name: string;
  description: string;
  color: WorkspaceColor;
  icon: WorkspaceIcon;
  hoursAgo: number;
  tabs: { title: string; url: string }[];
}

export const SAMPLE_WORKSPACES: SampleWorkspace[] = [
  {
    name: 'University',
    description: 'Lectures, assignments, and study resources.',
    color: 'sage',
    icon: 'graduation-cap',
    hoursAgo: 1,
    tabs: [
      { title: 'Operating Systems Notes', url: 'https://example.com/os-notes' },
      { title: 'Database Systems', url: 'https://example.com/database' },
      { title: 'Research Paper', url: 'https://example.com/paper' },
    ],
  },
  {
    name: 'Development',
    description: 'Documentation, repositories, and coding resources.',
    color: 'blue-gray',
    icon: 'code',
    hoursAgo: 26,
    tabs: [
      { title: 'GitHub Repository', url: 'https://github.com/' },
      { title: 'TypeScript Documentation', url: 'https://www.typescriptlang.org/docs/' },
      { title: 'React Documentation', url: 'https://react.dev/' },
    ],
  },
  {
    name: 'Research',
    description: 'Articles, papers, and reference material.',
    color: 'terracotta',
    icon: 'book-open',
    hoursAgo: 72,
    tabs: [
      { title: 'Research Library', url: 'https://example.com/library' },
      { title: 'Academic Article', url: 'https://example.com/article' },
    ],
  },
];

/** The tabs open in the simulated browser window when the demo starts or resets. */
export const DEMO_BROWSER_TABS = [
  { url: 'https://react.dev/', title: 'React Documentation', active: true },
  { url: 'https://example.com/daily-news', title: 'Daily News' },
  { url: 'https://example.com/recipes', title: 'Recipe Ideas' },
  { url: 'chrome://extensions', title: 'Extensions' },
];

/** Fills an empty (in memory) store with the sample workspaces and one sample session. */
export async function seedDemo(storage: StorageManager): Promise<void> {
  await storage.transaction((db) => {
    for (const sample of [...SAMPLE_WORKSPACES].reverse()) {
      const workspace = createWorkspace(db, { name: sample.name, description: sample.description, color: sample.color, icon: sample.icon });
      workspace.last_used_at = new Date(Date.now() - sample.hoursAgo * 3_600_000).toISOString();
      for (const tab of sample.tabs) addTab(db, workspace.id, tab);
      if (sample.name === 'Development') {
        const react = getTabs(db, workspace.id).find((t) => t.title === 'React Documentation');
        if (react) togglePin(db, react.id, true);
      }
      if (sample.name === 'University') {
        createSnapshot(db, {
          workspaceId: workspace.id,
          name: 'Morning study session',
          tabs: sample.tabs.map((t, index) => ({
            id: index + 1,
            url: t.url,
            title: t.title,
            favicon_url: null,
            index,
            active: index === 1,
            pinned: false,
          })),
        });
      }
    }
  });
}
