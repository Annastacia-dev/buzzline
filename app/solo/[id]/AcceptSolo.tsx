'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { startGame } from '@/lib/solo-client';
import styles from '@/app/draw/draw.module.css';

/** Starts the same five questions or drawings against the friend's game. */
export default function AcceptSolo({ id, draw }: { id: string; draw: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function play() {
    if (busy) return;
    setErr(''); setBusy(true);
    try { await startGame({ ...(draw ? { game: 'draw' } : {}), friend: id, rival: 'recording' }); router.push('/solo/play'); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <div className={styles.go}>
      <button type="button" className={styles.host} onClick={play} disabled={busy} aria-busy={busy}>{busy ? 'Getting ready…' : <>Take them on <span aria-hidden>→</span></>}</button>
      {err && <div className="error" role="alert">{err}</div>}
    </div>
  );
}
