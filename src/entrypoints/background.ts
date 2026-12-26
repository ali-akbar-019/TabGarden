import { browser } from 'wxt/browser';
import { isRestoreRequest } from '@/background/messages';
import { handleRestoreRequest } from '@/background/restore-handler';
import { WebExtensionAdapter } from '@/browser/browser-adapter';
import { storage } from '@/storage/instance';

export default defineBackground(() => {
  // The worker can be suspended at any time, so nothing is kept in memory
  // between messages. Every request reads saved data again.
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isRestoreRequest(message)) return undefined;
    void handleRestoreRequest(storage, (windowId) => new WebExtensionAdapter({ windowId }), message).then(sendResponse);
    return true;
  });
});
