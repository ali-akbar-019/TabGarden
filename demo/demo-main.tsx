import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/400.css';
import '@/styles/tokens.css';
import '@/styles/base.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { DashboardApp } from '@/dashboard/DashboardApp';
import { DemoBar } from '@/demo/DemoBar';
import { DEMO_BROWSER_TABS, seedDemo } from '@/demo/seed';
import { MemoryStorageArea } from '@/storage/storage-area';
import { StorageManager } from '@/storage/storage-manager';

// Everything here is in memory and separate from any real extension storage.
const storage = new StorageManager(new MemoryStorageArea());
const fake = new FakeBrowserAdapter(DEMO_BROWSER_TABS);

seedDemo(storage).then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <DashboardApp storage={storage} browser={fake} banner={<DemoBar fake={fake} />} />
    </React.StrictMode>,
  );
});
