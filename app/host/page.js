'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, useHost } from '@/lib/client';
import { Header, Badge, Modal } from '@/lib/ui';

const LABEL = { lobby: 'In the lobby', question: 'Live', reveal: 'Live', leaderboard: 'Live', roundend: 'Live', finished: 'Finished' };

export default function Dashboard() {
  const router = useRouter();
  const host = useHost(router);
  const [games, setGames] = useState(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [del, setDel] = useState(null);

  useEffect(() => { if (host) api('games').then((r) => setGames(r.games || [])).catch((e) => setErr(e.message)); }, [host]);
  async function out() { await api('logout').catch(() => {}); router.push('/host/login'); }
  async function removeGame() {
    const pin = del.pin;
    try { await api('deletegame', { pin }); setGames((l) => (l || []).filter((g) => g.pin !== pin)); }
    catch (e) { setErr(e.message); }
    setDel(null);
  }
  if (!host) return <div className="paper" />;

  const list = (games || []).filter((g) => g.title.toLowerCase().includes(q.toLowerCase()) || g.pin.includes(q));
  return (
    <div className="paper"><main className="wrap" style={{ maxWidth: 860 }}>
      <Header right={<><span className="muted">{host.name}</span><button className="btn ghost sm" onClick={out}>Sign out</button></>} />
      <div className="row" style={{ alignItems: 'center' }}>
        <h1 className="big">Your games</h1>
        <a className="btn fit" href="/host/new" style={{ flex: 'none' }}>Create game</a>
      </div>
      {games && games.length > 0 && <div style={{ marginTop: 22 }}><label htmlFor="s">Search by title or PIN</label><input id="s" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {del && (
        <Modal title="Delete this game?" onClose={() => setDel(null)}>
          <p className="muted">“{del.title}” (PIN {del.pin}) will be removed along with its tickets, players and results. This can’t be undone.</p>
          <div className="row"><button className="btn ghost" onClick={() => setDel(null)}>Keep it</button><button className="btn danger" onClick={removeGame}>Delete game</button></div>
        </Modal>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      {!games && !err && <p className="muted" style={{ marginTop: 24 }}>Loading your games…</p>}
      {games && games.length === 0 && (
        <div className="card" style={{ marginTop: 28 }}><h3 style={{ fontSize: 24 }}>No games yet</h3>
          <p className="muted" style={{ margin: '6px 0 16px' }}>Create a game, share its ticket link, then start it when everyone has joined.</p>
          <a className="btn" href="/host/new">Create your first game</a></div>
      )}
      {games && games.length > 0 && list.length === 0 && <p className="muted" style={{ marginTop: 20 }}>No games match that search.</p>}
      <div className="glist">{list.map((g) => (
        <div className="card g" key={g.pin} style={{ marginTop: 0 }}>
          <div><h3>{g.title}</h3>
            <p className="muted" style={{ fontSize: 15 }}>PIN {g.pin}, {g.total} questions, {g.require_ticket ? `${g.tickets} tickets, ` : ''}{g.players} played, {new Date(g.created_at).toLocaleDateString()}</p></div>
          <div className="right"><Badge tone={g.status === 'finished' ? '' : 'live'}>{LABEL[g.status]}</Badge>
            <a className="btn sm" href={`/host/${g.pin}`}>{g.status === 'finished' ? 'View results' : 'Open'}</a>
            <button className="btn ghost sm" onClick={() => setDel(g)}>Delete</button></div>
        </div>
      ))}</div>
    </main></div>
  );
}
