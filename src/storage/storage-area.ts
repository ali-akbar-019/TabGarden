import { browser } from 'wxt/browser';

/** Minimal key-value surface so storage can run on browser.storage or in memory. */
export interface KeyValueArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

export class BrowserStorageArea implements KeyValueArea {
  get(keys: string[]): Promise<Record<string, unknown>> {
    return browser.storage.local.get(keys);
  }
  set(items: Record<string, unknown>): Promise<void> {
    return browser.storage.local.set(items);
  }
  remove(keys: string[]): Promise<void> {
    return browser.storage.local.remove(keys);
  }
}

export class MemoryStorageArea implements KeyValueArea {
  private data = new Map<string, unknown>();

  async get(keys: string[]): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      if (this.data.has(key)) out[key] = structuredClone(this.data.get(key));
    }
    return out;
  }
  async set(items: Record<string, unknown>): Promise<void> {
    for (const [key, value] of Object.entries(items)) {
      this.data.set(key, structuredClone(value));
    }
  }
  async remove(keys: string[]): Promise<void> {
    for (const key of keys) this.data.delete(key);
  }
}
