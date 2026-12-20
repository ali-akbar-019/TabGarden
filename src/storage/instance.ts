import { BrowserStorageArea } from './storage-area';
import { StorageManager } from './storage-manager';

/** Shared manager for the real extension. The demo uses its own in-memory manager. */
export const storage = new StorageManager(new BrowserStorageArea());
