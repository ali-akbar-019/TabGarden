import type { ReactNode } from 'react';
import type { BrowserAdapter } from '@/browser/browser-adapter';
import type { StorageManager } from '@/storage/storage-manager';
import { AppProvider } from '@/ui/app-context';
import { Shell } from './Shell';
import '@/ui/ui.css';
import './dashboard.css';

export interface DashboardAppProps {
  storage: StorageManager;
  browser: BrowserAdapter;
  watch?: (onChange: () => void) => () => void;
  /** Rendered above the app, inside the same data context. The demo uses it. */
  banner?: ReactNode;
}

export function DashboardApp({ storage, browser, watch, banner }: DashboardAppProps) {
  return (
    <AppProvider storage={storage} browser={browser} watch={watch}>
      {banner}
      <Shell />
    </AppProvider>
  );
}
