import {
  BrowserError,
  type BrowserAdapter,
  type LiveTab,
  type OpenTabOptions,
  type OpenedWindow,
} from './browser-adapter';

interface FakeTab extends LiveTab {
  windowId: number;
}

/**
 * An in-memory browser. Used by unit tests and by the interactive demo, so the
 * demo never touches the real browser's tabs.
 */
export class FakeBrowserAdapter implements BrowserAdapter {
  private nextTabId = 1;
  private nextWindowId = 2;
  private tabs: FakeTab[] = [];
  /** URLs that fail to open, to exercise partial restore. */
  failUrls = new Set<string>();
  readonly currentWindowId = 1;
  readonly log: string[] = [];
  readonly dashboardVisits: string[] = [];

  constructor(initial: { url: string; title?: string; active?: boolean }[] = []) {
    initial.forEach((t) => this.add(this.currentWindowId, t.url, t.title, t.active ?? false));
  }

  private add(windowId: number, url: string, title?: string, active = false): FakeTab {
    const index = this.tabs.filter((t) => t.windowId === windowId).length;
    const tab: FakeTab = {
      id: this.nextTabId++,
      windowId,
      url,
      title: title ?? url,
      favicon_url: null,
      index,
      active,
      pinned: false,
    };
    if (active) this.tabs.filter((t) => t.windowId === windowId).forEach((t) => (t.active = false));
    this.tabs.push(tab);
    return tab;
  }

  windows(): number[] {
    return [...new Set(this.tabs.map((t) => t.windowId))];
  }

  urlsInWindow(windowId: number): string[] {
    return this.tabs.filter((t) => t.windowId === windowId).map((t) => t.url);
  }

  activeUrl(windowId: number): string | null {
    return this.tabs.find((t) => t.windowId === windowId && t.active)?.url ?? null;
  }

  async getCurrentWindowTabs(): Promise<LiveTab[]> {
    return this.tabs
      .filter((t) => t.windowId === this.currentWindowId)
      .map(({ windowId: _w, ...tab }) => ({ ...tab }));
  }

  async findOpenTab(url: string): Promise<LiveTab | null> {
    return (await this.getCurrentWindowTabs()).find((t) => t.url === url) ?? null;
  }

  async openTab(url: string, options: OpenTabOptions = {}): Promise<number | null> {
    if (this.failUrls.has(url)) throw new BrowserError(`TabGarden could not open ${url}.`);
    this.log.push(`tab:${url}`);
    return this.add(options.windowId ?? this.currentWindowId, url, undefined, options.active ?? true).id;
  }

  async openWindow(url: string): Promise<OpenedWindow> {
    if (this.failUrls.has(url)) throw new BrowserError('TabGarden could not open a new window.');
    this.log.push(`window:${url}`);
    const windowId = this.nextWindowId++;
    return { windowId, tabId: this.add(windowId, url, undefined, true).id };
  }

  async openDashboard(hash = ''): Promise<void> {
    this.dashboardVisits.push(hash);
  }

  async focusTab(tabId: number): Promise<void> {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) throw new BrowserError('TabGarden could not switch to that tab.');
    this.tabs.filter((t) => t.windowId === tab.windowId).forEach((t) => (t.active = false));
    tab.active = true;
    this.log.push(`focus:${tab.url}`);
  }
}
