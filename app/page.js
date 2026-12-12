'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Header } from '@/lib/ui';

export default function Home() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState('');

  async function getTicket(e) {
    e.preventDefault(); setBusy('t'); setErr({});
    try { await api('ticketinfo', { pin }); router.push('/ticket/' + pin); }
    catch (x) { setErr({ t: x.status === 404 ? 'No game with that PIN. Check the number from the host.' : x.message }); setBusy(''); }
  }

  async function joinGame(e) {
    e.preventDefault(); setBusy('j'); setErr({});
    try {
      const c = code.trim().toUpperCase();
      const r = await api('findticket', { code: c });
      localStorage.setItem('qk.c.' + r.pin, c);
      router.push('/play/' + r.pin);
    } catch (x) { setErr({ j: x.message }); setBusy(''); }
  }

  return (
    <main className="wrap">
      <Header right={<a className="btn ghost sm" href="/host">Host sign in</a>} />
      <h1 className="hero">Think fast.<br />Answer faster.</h1>
      <p className="lede">Live quiz games you play from your phone. The quicker you lock in the right answer, the more you score.</p>

      <form onSubmit={getTicket} className="card" style={{ marginTop: 30 }}>
        <h2 style={{ fontSize: 26 }}>1. Get your ticket</h2>
        <p className="muted" style={{ margin: '4px 0 14px' }}>Enter the game PIN from the host to claim your seat.</p>
        <div className="row">
          <input inputMode="numeric" autoComplete="off" placeholder="Game PIN" value={pin} maxLength={6} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="Game PIN" />
          <button className="btn" disabled={pin.length < 6 || busy === 't'}>Get ticket</button>
        </div>
        {err.t && <p className="err" role="alert">{err.t}</p>}
      </form>

      <form onSubmit={joinGame} className="card">
        <h2 style={{ fontSize: 26 }}>2. Join the game</h2>
        <p className="muted" style={{ margin: '4px 0 14px' }}>Already have a ticket? Enter your ticket code. If the game hasn’t started yet, you’ll see a countdown.</p>
        <div className="row">
          <input autoComplete="off" autoCapitalize="characters" placeholder="Ticket code" value={code} maxLength={12} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="Ticket code" />
          <button className="btn ghost" disabled={code.trim().length < 4 || busy === 'j'}>Join game</button>
        </div>
        {err.j && <p className="err" role="alert">{err.j}</p>}
        <p className="muted" style={{ marginTop: 12 }}>Lost your code? Enter the game PIN above and tap Get ticket, then choose “Already have a ticket? Find it”.</p>
      </form>
    </main>
  );
}
