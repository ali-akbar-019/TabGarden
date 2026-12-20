import { storage } from '@/storage/instance';
import { StatusShell } from '@/ui/StatusShell';
import { useDatabase } from '@/ui/useDatabase';

export default function App() {
  const state = useDatabase(storage);
  return (
    <main style={{ width: 340, minHeight: 160, padding: 'var(--tg-space-4)' }}>
      <h1>TabGarden</h1>
      <p className="muted" style={{ marginBottom: 'var(--tg-space-3)' }}>A little space for every task.</p>
      <StatusShell state={state} />
    </main>
  );
}
