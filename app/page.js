'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Header } from '@/lib/ui';

export default function Home() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function go(dest) {
    setBusy(true); setErr('');
    try { await api('ticketinfo', { pin }); router.push(dest + pin); }
    catch (e) { setErr(e.status === 404 ? 'No game with that PIN. Check the number on the main screen.' : e.message); setBusy(false); }
  }

  return (
    <main className="wrap">
      <Header right={<a className="btn ghost sm" href="/host">Host sign in</a>} />
      <h1 className="hero">Think fast.<br />Answer faster.</h1>
      <p className="lede">Live quiz games you play from your phone. The quicker you lock in the right answer, the more you score.</p>
      <div className="row" style={{ marginTop: 32 }}>
        <input inputMode="numeric" autoComplete="off" placeholder="Game PIN" value={pin} maxLength={6} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="Game PIN" />
        <button className="btn" disabled={pin.length < 6 || busy} onClick={() => go('/play/')}>Join game</button>
      </div>
      <p style={{ marginTop: 14 }}><button className="btn ghost sm" disabled={pin.length < 6 || busy} onClick={() => go('/ticket/')}>Get a ticket for this game</button></p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="steps">
        <div className="step"><b>1. Get a ticket</b><span className="muted">Claim your seat before the game starts.</span></div>
        <div className="step"><b>2. Join with the PIN</b><span className="muted">Enter your ticket code when the host opens the lobby.</span></div>
        <div className="step"><b>3. Tap to answer</b><span className="muted">Right and fast earns up to 1,000 points.</span></div>
      </div>
    </main>
  );
}
