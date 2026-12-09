'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';

export default function Home() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function join(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await api('state', { pin: pin.trim() }).catch((x) => { if (x.status === 404 && /Game/.test(x.message)) throw x; }); router.push('/play/' + pin.trim()); }
    catch { setErr('No game with that PIN. Check the number on the main screen.'); setBusy(false); }
  }

  return (
    <main className="wrap">
      <div className="mark">The Spotlight</div>
      <h1 className="hero">Trivia night</h1>
      <p className="lede">Enter the PIN on the main screen and play from your phone. No sign-up, just your name and department.</p>
      <form onSubmit={join} className="row" style={{ marginTop: 34 }}>
        <input inputMode="numeric" autoComplete="off" placeholder="Game PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="Game PIN" />
        <button className="btn" disabled={pin.length < 6 || busy}>Join game</button>
      </form>
      {err && <p className="err">{err}</p>}
      <p className="muted" style={{ marginTop: 40 }}>Running the quiz? <a href="/host">Set up a game</a></p>
    </main>
  );
}
