import { browser } from 'wxt/browser';
import { WebExtensionAdapter } from '@/browser/browser-adapter';
import { DashboardApp } from '@/dashboard/DashboardApp';
import { storage, STORAGE_PREFIX } from '@/storage/instance';

const adapter = new WebExtensionAdapter();

/** Refreshes the dashboard when the popup or another window changes saved data. */
function watch(onChange: () => void): () => void {
  const listener = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(STORAGE_PREFIX))) onChange();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

export default function App() {
  return <DashboardApp storage={storage} browser={adapter} watch={watch} />;
}
