import { storage } from '@/storage/instance';
import { StatusShell } from '@/ui/StatusShell';
import { useDatabase } from '@/ui/useDatabase';

export default function App() {
  const state = useDatabase(storage);
  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 'var(--tg-space-8) var(--tg-space-6)' }}>
      <h1>My Garden</h1>
      <p className="muted" style={{ marginBottom: 'var(--tg-space-5)' }}>A little space for every task.</p>
      <section className="card">
        <StatusShell state={state} />
      </section>
    </main>
  );
}
