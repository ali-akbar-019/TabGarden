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

/**
 * Everything TabGarden needs from the browser. UI code depends on this
 * interface, never on browser.* directly, so the demo can swap in a fake.
 */
export interface BrowserAdapter {
  getCurrentWindowTabs(): Promise<LiveTab[]>;
  findOpenTab(url: string): Promise<LiveTab | null>;
  openTab(url: string, options?: { active?: boolean }): Promise<void>;
  openWindow(urls: string[]): Promise<void>;
  focusTab(tabId: number): Promise<void>;
}

export class WebExtensionAdapter implements BrowserAdapter {
  async getCurrentWindowTabs(): Promise<LiveTab[]> {
    try {
      const tabs = await browser.tabs.query({ currentWindow: true });
      return tabs.map(toLiveTab);
    } catch (cause) {
      throw new BrowserError('TabGarden could not read your open tabs. Check that tab access is allowed.', { cause });
    }
  }

  async findOpenTab(url: string): Promise<LiveTab | null> {
    const tabs = await this.getCurrentWindowTabs();
    return tabs.find((tab) => tab.url === url) ?? null;
  }

  async openTab(url: string, options: { active?: boolean } = {}): Promise<void> {
    try {
      await browser.tabs.create({ url, active: options.active ?? true });
    } catch (cause) {
      throw new BrowserError(`TabGarden could not open ${url}.`, { cause });
    }
  }

  async openWindow(urls: string[]): Promise<void> {
    try {
      await browser.windows.create({ url: urls });
    } catch (cause) {
      throw new BrowserError('TabGarden could not open a new window.', { cause });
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
