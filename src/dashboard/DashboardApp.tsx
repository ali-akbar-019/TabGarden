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
}

export function DashboardApp({ storage, browser, watch }: DashboardAppProps) {
  return (
    <AppProvider storage={storage} browser={browser} watch={watch}>
      <Shell />
    </AppProvider>
  );
}
