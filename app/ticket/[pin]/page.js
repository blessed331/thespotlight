'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { Header } from '@/lib/ui';

export default function Ticket({ params }) {
  const pin = params.pin;
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [mine, setMine] = useState(null);
  const [name, setName] = useState('');
  const [department, setDept] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [recover, setRecover] = useState(false);

  useEffect(() => {
    try { const t = JSON.parse(localStorage.getItem('qk.t.' + pin) || 'null'); if (t) setMine(t); } catch {}
    api('ticketinfo', { pin }).then(setInfo).catch((e) => setErr(e.message));
  }, [pin]);

  async function claim(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const t = await api('claim', { pin, name, department });
      localStorage.setItem('qk.t.' + pin, JSON.stringify(t));
      setMine(t);
    } catch (x) { setErr(x.message); }
    setBusy(false);
  }

  async function recoverIt(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const t = await api('recoverticket', { pin, name, department });
      localStorage.setItem('qk.t.' + pin, JSON.stringify(t));
      setMine(t); setRecover(false);
    } catch (x) { setErr(x.message); }
    setBusy(false);
  }

  let body;
  if (err && !info) body = <div className="center"><h1 className="big">Game not found</h1><p className="lede">{err}</p></div>;
  else if (!info) body = <p className="muted">Loading…</p>;
  else if (mine) body = (
    <>
      <h1 className="big">You’re in</h1>
      <div className="ticket">
        <p className="muted">{info.title}</p>
        <h2 style={{ fontSize: 34, margin: '4px 0 2px' }}>{mine.name}</h2>
        <p className="muted">Hosted by {info.host}</p>
        {info.scheduledMs && <p className="muted">Starts {new Date(info.scheduledMs).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>}
        <div className="stub">
          <p className="muted">Your ticket code</p>
          <div className="code">{mine.code}</div>
        </div>
      </div>
      <p className="lede" style={{ maxWidth: 'none' }}>Keep this code. When the host opens the lobby, enter it on the join screen with PIN {pin}.</p>
      <div className="row" style={{ marginTop: 22 }}>
        <a className="btn" href={`/play/${pin}`} onClick={() => localStorage.setItem('qk.c.' + pin, mine.code)}>Join the game</a>
        <button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(mine.code); setCopied(true); }}>{copied ? 'Code copied' : 'Copy code'}</button>
      </div>
    </>
  );
  else if (recover) body = (
    <>
      <h1 className="big">Find my ticket</h1>
      <p className="lede" style={{ margin: '12px 0 4px' }}>Enter the name and department you used when you got your ticket.</p>
      <form onSubmit={recoverIt} className="stack" style={{ marginTop: 26 }}>
        <div><label htmlFor="rn">Your name</label><input id="rn" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
        <div><label htmlFor="rd">Department</label><input id="rd" value={department} maxLength={24} onChange={(e) => setDept(e.target.value)} placeholder="Leave empty if you gave none" /></div>
        <button className="btn" disabled={!name.trim() || busy} style={{ width: '100%' }}>{busy ? 'Looking…' : 'Show my ticket'}</button>
        {err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="btn ghost" onClick={() => { setRecover(false); setErr(''); }}>Back</button>
      </form>
    </>
  );
  else if (!info.requireTicket) body = <div className="center"><h1 className="big">No ticket needed</h1><p className="lede">This game is open. Join with PIN {pin} when the host starts the lobby.</p><div><a className="btn" href={`/play/${pin}`}>Join with PIN</a></div></div>;
  else if (!info.open) body = (
    <div className="center"><h1 className="big">{info.full ? 'All tickets taken' : 'Tickets are closed'}</h1>
      <p className="lede">{info.full ? 'Every seat for this game has been claimed.' : 'The host is not issuing tickets for this game right now.'}</p>
      <div><button className="btn ghost" onClick={() => { setRecover(true); setErr(''); }}>Already have a ticket? Find it</button></div></div>
  );
  else body = (
    <>
      <h1 className="big">Get your ticket</h1>
      <p className="lede" style={{ margin: '12px 0 4px' }}>{info.title}, hosted by {info.host}.</p>
      {info.scheduledMs && <p className="muted">Starts {new Date(info.scheduledMs).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>}
      <p className="muted">{info.limit != null ? `${Math.max(0, info.limit - info.claimed)} of ${info.limit} tickets left.` : `${info.claimed} ${info.claimed === 1 ? 'ticket' : 'tickets'} claimed so far.`}</p>
      <form onSubmit={claim} className="stack" style={{ marginTop: 26 }}>
        <div><label htmlFor="n">Your name</label><input id="n" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
        <div><label htmlFor="d">Department</label><input id="d" value={department} maxLength={24} onChange={(e) => setDept(e.target.value)} placeholder="e.g. Sales" /></div>
        <button className="btn" disabled={!name.trim() || busy} style={{ width: '100%' }}>{busy ? 'Getting your ticket…' : 'Get my ticket'}</button>
        {err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="btn ghost" onClick={() => { setRecover(true); setErr(''); }}>Already have a ticket? Find it</button>
      </form>
    </>
  );

  return <main className="wrap" style={{ paddingBottom: 40 }}><Header />{body}</main>;
}
