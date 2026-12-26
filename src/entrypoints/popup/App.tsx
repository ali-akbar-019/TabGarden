import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { RESTORE_MESSAGE, type RestoreRequest, type RestoreResponse } from '@/background/messages';
import { WebExtensionAdapter } from '@/browser/browser-adapter';
import { PopupApp } from '@/popup/PopupApp';
import { STORAGE_PREFIX, storage } from '@/storage/instance';

const adapter = new WebExtensionAdapter();

async function runRestore(request: RestoreRequest): Promise<RestoreResponse> {
  try {
    const response = (await browser.runtime.sendMessage({ ...request, type: RESTORE_MESSAGE })) as RestoreResponse | undefined;
    return response ?? { ok: false, message: 'TabGarden did not get a reply. Try again.' };
  } catch {
    return { ok: false, message: 'TabGarden could not reach its background service. Reload the extension and try again.' };
  }
}

function watch(onChange: () => void): () => void {
  const listener = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(STORAGE_PREFIX))) onChange();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

export default function App() {
  const [windowId, setWindowId] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    browser.windows
      .getCurrent()
      .then((w) => setWindowId(w.id ?? null))
      .catch(() => setWindowId(null));
  }, []);

  if (windowId === undefined) return null;
  return <PopupApp storage={storage} browser={adapter} runRestore={runRestore} windowId={windowId} watch={watch} onLeave={() => window.close()} />;
}
