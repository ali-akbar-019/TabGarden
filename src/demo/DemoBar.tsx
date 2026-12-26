import { useEffect, useReducer, useState } from 'react';
import type { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { getDomain } from '@/lib/url';
import { useApp } from '@/ui/app-context';
import { Button, ConfirmDialog, IconButton } from '@/ui/components';
import { plural } from '@/ui/format';
import { DEMO_BROWSER_TABS, seedDemo } from './seed';
import './demo.css';

const SAMPLE_PAGES = [
  ['Weather this week', 'weather'],
  ['Local events', 'events'],
  ['Music playlist', 'playlist'],
  ['Travel ideas', 'travel'],
  ['Cooking notes', 'cooking'],
  ['Budget planner', 'budget'],
] as const;

/** The strip across the top of the demo: says what this is, shows the simulated browser, and resets it. */
export function DemoBar({ fake }: { fake: FakeBrowserAdapter }) {
  const { storage, reload, refreshLive, toast } = useApp();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [showBrowser, setShowBrowser] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [added, setAdded] = useState(0);

  useEffect(
    () =>
      fake.subscribe(() => {
        rerender();
        void refreshLive();
      }),
    [fake, refreshLive],
  );

  const windows = fake.snapshotWindows();
  const total = windows.reduce((n, w) => n + w.tabs.length, 0);

  return (
    <div className="demo-bar">
      <div className="demo-bar-main">
        <span className="demo-badge">Demo</span>
        <p>
          You are exploring sample data in a simulated browser. Nothing here touches your real tabs, and nothing is saved when you close this page.
        </p>
        <div className="row">
          <Button aria-expanded={showBrowser} onClick={() => setShowBrowser((v) => !v)}>
            Simulated browser ({total})
          </Button>
          <Button onClick={() => setResetting(true)}>Reset demo data</Button>
          <a href="./index.html">Back to site</a>
        </div>
      </div>

      {showBrowser && (
        <div className="demo-browser" aria-label="Simulated browser windows">
          <div className="row-between">
            <p className="muted small">These are fake tabs. Save them to a workspace, close some, then restore to see how TabGarden behaves.</p>
            <Button
              icon="plus"
              onClick={() => {
                const [title, slug] = SAMPLE_PAGES[added % SAMPLE_PAGES.length]!;
                fake.addSyntheticTab(`https://example.com/${slug}-${added + 1}`, added >= SAMPLE_PAGES.length ? `${title} ${added + 1}` : title);
                setAdded((n) => n + 1);
              }}
            >
              Add synthetic tab
            </Button>
          </div>
          <div className="demo-windows">
            {windows.map((w) => (
              <section key={w.windowId} className="demo-window" aria-label={w.windowId === fake.currentWindowId ? 'This window' : `Window ${w.windowId}`}>
                <h3>{w.windowId === fake.currentWindowId ? 'This window' : `New window ${w.windowId - 1}`}</h3>
                <ul>
                  {w.tabs.map((t) => (
                    <li key={t.id} className={t.active ? 'is-active' : undefined}>
                      <span className="clip">{t.title}</span>
                      <span className="mono muted small">{getDomain(t.url) || t.url}</span>
                      <IconButton icon="x" label={`Close ${t.title}`} onClick={() => fake.closeTab(t.id)} />
                    </li>
                  ))}
                  {w.tabs.length === 0 && <li className="muted small">No tabs</li>}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}

      {resetting && (
        <ConfirmDialog
          title="Reset demo data?"
          confirmLabel="Reset demo"
          onClose={() => setResetting(false)}
          onConfirm={async () => {
            await storage.clearAll();
            await seedDemo(storage);
            fake.reset(DEMO_BROWSER_TABS);
            setAdded(0);
            window.location.hash = '#/';
            await reload();
            void refreshLive();
            toast('success', `Demo reset. ${plural(DEMO_BROWSER_TABS.length, 'tab')} open in the simulated browser.`);
            return true;
          }}
        >
          <p>This puts the sample workspaces, sessions and the simulated browser back to how they were when the page loaded. Your changes in the demo will be lost.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
