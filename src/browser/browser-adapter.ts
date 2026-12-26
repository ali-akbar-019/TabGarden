import { browser } from 'wxt/browser';

export interface LiveTab {
  id: number | null;
  url: string;
  title: string;
  favicon_url: string | null;
  index: number;
  active: boolean;
  pinned: boolean;
}

export class BrowserError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'BrowserError';
  }
}

export interface OpenTabOptions {
  active?: boolean;
  windowId?: number | null;
}

export interface OpenedWindow {
  windowId: number | null;
  tabId: number | null;
}

/**
 * Everything TabGarden needs from the browser. UI and core code depend on
 * this interface, never on browser.* directly, so the demo and tests can
 * swap in a fake.
 */
export interface BrowserAdapter {
  getCurrentWindowTabs(): Promise<LiveTab[]>;
  findOpenTab(url: string): Promise<LiveTab | null>;
  /** Returns the new tab id when the browser reports one. */
  openTab(url: string, options?: OpenTabOptions): Promise<number | null>;
  /** Opens a new window with a single tab. */
  openWindow(url: string): Promise<OpenedWindow>;
  focusTab(tabId: number): Promise<void>;
  /** Opens the full TabGarden page, reusing an open one. hash looks like "#/search". */
  openDashboard(hash?: string): Promise<void>;
}

export class WebExtensionAdapter implements BrowserAdapter {
  /**
   * The background worker has no window of its own, so callers that run there
   * pass the window the user was in. Pages and popups can leave it out.
   */
  constructor(private readonly options: { windowId?: number | null } = {}) {}

  async getCurrentWindowTabs(): Promise<LiveTab[]> {
    try {
      const windowId = this.options.windowId;
      const tabs = await browser.tabs.query(windowId != null ? { windowId } : { currentWindow: true });
      const own = browser.runtime.getURL('/');
      return tabs.filter((tab) => !tab.url?.startsWith(own)).map(toLiveTab);
    } catch (cause) {
      throw new BrowserError('TabGarden could not read your open tabs. Check that tab access is allowed.', { cause });
    }
  }

  async findOpenTab(url: string): Promise<LiveTab | null> {
    const tabs = await this.getCurrentWindowTabs();
    return tabs.find((tab) => tab.url === url) ?? null;
  }

  async openTab(url: string, options: OpenTabOptions = {}): Promise<number | null> {
    try {
      const tab = await browser.tabs.create({
        url,
        active: options.active ?? true,
        ...(options.windowId != null
          ? { windowId: options.windowId }
          : this.options.windowId != null
            ? { windowId: this.options.windowId }
            : {}),
      });
      return tab.id ?? null;
    } catch (cause) {
      throw new BrowserError(`TabGarden could not open ${url}.`, { cause });
    }
  }

  async openWindow(url: string): Promise<OpenedWindow> {
    try {
      const win = await browser.windows.create({ url });
      return { windowId: win?.id ?? null, tabId: win?.tabs?.[0]?.id ?? null };
    } catch (cause) {
      throw new BrowserError('TabGarden could not open a new window.', { cause });
    }
  }

  async openDashboard(hash = ''): Promise<void> {
    const base = browser.runtime.getURL('/dashboard.html');
    const url = `${base}${hash}`;
    try {
      const existing = await browser.tabs.query({ url: `${base}*` }).catch(() => []);
      const tab = existing[0];
      if (tab?.id != null) {
        await browser.tabs.update(tab.id, { url, active: true });
        if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
      } else {
        await browser.tabs.create({ url });
      }
    } catch (cause) {
      throw new BrowserError('TabGarden could not open its full view.', { cause });
    }
  }

  async focusTab(tabId: number): Promise<void> {
    try {
      const tab = await browser.tabs.update(tabId, { active: true });
      if (tab?.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
    } catch (cause) {
      throw new BrowserError('TabGarden could not switch to that tab.', { cause });
    }
  }
}

function toLiveTab(tab: {
  id?: number;
  url?: string;
  title?: string;
  favIconUrl?: string;
  index: number;
  active: boolean;
  pinned: boolean;
}): LiveTab {
  return {
    id: tab.id ?? null,
    url: tab.url ?? '',
    title: tab.title || tab.url || 'Untitled',
    favicon_url: tab.favIconUrl ? tab.favIconUrl : null,
    index: tab.index,
    active: tab.active,
    pinned: tab.pinned,
  };
}
