'use client';
import { useEffect, useRef, useState } from 'react';
import { api, usePoll, useNow, fmtTime, fmtCountdown } from '@/lib/client';
import { Header, Segments } from '@/lib/ui';

const LET = ['A', 'B', 'C', 'D'];

export default function Play({ params }) {
  const pin = params.pin;
  const [pid, setPid] = useState(undefined);
  useEffect(() => setPid(localStorage.getItem('qk.p.' + pin) || null), [pin]);
  if (pid === undefined) return null;
  if (!pid) return <Join pin={pin} onJoined={(id) => { localStorage.setItem('qk.p.' + pin, id); setPid(id); }} />;
  return <Game pin={pin} pid={pid} leave={() => { localStorage.removeItem('qk.p.' + pin); setPid(null); }} />;
}

function Join({ pin, onJoined }) {
  const [info, setInfo] = useState(null);
  const [ticket, setTicket] = useState('');
  const [name, setName] = useState('');
  const [department, setDept] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(null);
  const auto = useRef(null);
  const off = useRef(0);
  const now = useNow(off);

  async function tryJoin(silent, code = ticket) {
    if (!silent) { setBusy(true); setErr(''); }
    try {
      const r = await api('join', { pin, ticket: code, name, department });
      if (r.waiting) { off.current = r.now - Date.now(); setWait({ scheduledMs: r.scheduledMs }); }
      else onJoined(r.playerId);
    } catch (x) { if (!silent) setErr(x.message); }
    if (!silent) setBusy(false);
  }

  useEffect(() => {
    const c = localStorage.getItem('qk.c.' + pin);
    if (c) { localStorage.removeItem('qk.c.' + pin); setTicket(c); auto.current = c; }
    else { try { const t = JSON.parse(localStorage.getItem('qk.t.' + pin) || 'null'); if (t) setTicket(t.code); } catch {} }
    api('ticketinfo', { pin }).then(setInfo).catch((e) => setErr(e.message));
  }, [pin]);

  useEffect(() => { if (info && auto.current) { const c = auto.current; auto.current = null; tryJoin(false, c); } }, [info]);

  // While waiting, keep checking until the host opens the lobby.
  useEffect(() => {
    if (!wait) return;
    const i = setInterval(() => tryJoin(true), 3000);
    return () => clearInterval(i);
  }, [wait]);

  if (wait) {
    const left = wait.scheduledMs ? wait.scheduledMs - (now) : null;
    return (
      <main className="wrap" style={{ paddingBottom: 40 }}>
        <Header />
        <div className="center">
          <div><span className="badge ok">Ticket confirmed</span></div>
          <h1 className="big">The game hasn’t started yet</h1>
          {left != null && left > 0 ? (
            <>
              <p className="lede">Starts in</p>
              <div className="count" role="timer" style={{ fontSize: 'clamp(44px,13vw,96px)' }}>{fmtCountdown(left)}</div>
              <p className="muted">{new Date(wait.scheduledMs).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
            </>
          ) : (
            <p className="lede">{left != null ? 'The start time has arrived. Waiting for the host to open the lobby.' : 'Waiting for the host to open the lobby.'}</p>
          )}
          <p className="muted">Keep this page open. You’ll be let in automatically.</p>
        </div>
      </main>
    );
  }

  if (!info) return <main className="wrap"><Header />{err ? <div className="center"><h1 className="big">Game not found</h1><p className="lede">{err}</p></div> : <p className="muted">Loading…</p>}</main>;
  return (
    <main className="wrap" style={{ paddingBottom: 40 }}>
      <Header />
      <p className="muted">{info.title}, hosted by {info.host}</p>
      <h1 className="big" style={{ margin: '6px 0 24px' }}>Join game</h1>
      <form onSubmit={(e) => { e.preventDefault(); tryJoin(false); }} className="stack">
        {info.requireTicket ? (
          <div><label htmlFor="t">Ticket code</label>
            <input id="t" value={ticket} maxLength={12} autoCapitalize="characters" autoComplete="off" onChange={(e) => setTicket(e.target.value.toUpperCase())} placeholder="e.g. K7M2XQ" style={{ fontSize: 24, letterSpacing: '.1em' }} /></div>
        ) : (
          <>
            <div><label htmlFor="n">Your name</label><input id="n" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
            <div><label htmlFor="d">Department</label><input id="d" value={department} maxLength={24} onChange={(e) => setDept(e.target.value)} placeholder="e.g. Sales" /></div>
          </>
        )}
        <button className="btn" disabled={busy || (info.requireTicket ? ticket.length < 4 : !name.trim())} style={{ width: '100%' }}>{busy ? 'Joining…' : 'Join quiz'}</button>
        {err && <p className="err" role="alert">{err}</p>}
        {info.requireTicket && info.open && <p className="muted">No ticket yet? <a href={`/ticket/${pin}`}>Get one first</a></p>}
      </form>
    </main>
  );
}

function Game({ pin, pid, leave }) {
  const { data: s, error, off } = usePoll({ pin, playerId: pid }, 1500);
  const now = useNow(off);
  const [picked, setPicked] = useState(null);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { setPicked(null); setSending(false); setMsg(''); }, [s?.idx]);

  if (error && error.status === 404) return (
    <main className="wrap"><Header /><div className="center"><h1 className="big">Game not found</h1><p className="lede">This game has ended or your ticket was removed.</p><div><button className="btn" onClick={leave}>Join again</button></div></div></main>
  );
  if (!s) return <main className="wrap"><Header /><p className="muted" role="status">Connecting…</p></main>;
  const offline = !!error;
  const choice = s.myChoice ?? picked;

  async function pick(i) {
    if (sending || choice != null) return;
    setPicked(i); setSending(true); setMsg('');
    try { await api('answer', { pin, playerId: pid, choice: i }); }
    catch (e) { setMsg(e.status ? e.message : 'No connection. Tap your answer again.'); setPicked(null); }
    setSending(false);
  }

  let body;
  if (s.status === 'lobby') body = (
    <div className="center"><h1 className="big">You’re in, {s.me.name}</h1>
      <p className="lede">{s.playerCount} {s.playerCount === 1 ? 'player is' : 'players are'} in the lobby. Watch the main screen. The host will start the quiz.</p></div>
  );
  else if (s.status === 'question') {
    const wait = s.startsAt - now, left = s.startsAt + s.limitMs - now, hot = left <= 10000;
    if (wait > 0) body = <div className="center"><p className="muted">Question {s.idx + 1} of {s.total}</p><div className="count" role="timer">{Math.ceil(wait / 1000)}</div><p className="lede">Get ready</p></div>;
    else if (choice != null) body = (
      <div className="center"><p className="muted">{sending ? 'Sending your answer…' : 'Answer locked in'}</p><h1 className="big">{LET[choice]}</h1>
        <p className="lede">{sending ? 'Hold on a moment.' : 'You can’t change it now. The result shows when time is up.'}</p></div>
    );
    else if (left <= 0) body = <div className="center"><h1 className="big">Time’s up</h1><p className="lede">No answer recorded. Wait for the next question.</p></div>;
    else body = (
      <div className="stack">
        <Segments total={s.total} idx={s.idx} />
        <div className="row" style={{ alignItems: 'center' }}>
          <p className="muted">Question {s.idx + 1} of {s.total}{hot ? ', last 10 seconds' : ''}</p>
          <div className={'timer' + (hot ? ' hot' : '')} role="timer" style={{ flex: 'none', textAlign: 'right' }}>{Math.max(0, Math.ceil(left / 1000))}</div>
        </div>
        <div className="qcard"><h2 style={{ fontSize: 26 }}>{s.q.text}</h2></div>
        <div className="ans">{s.q.options.map((o, i) => <button key={i} className={`opt t${i}`} onClick={() => pick(i)}><b>{LET[i]}</b>{o}</button>)}</div>
        {msg && <p className="err" role="alert">{msg}</p>}
      </div>
    );
  } else if (s.status === 'reveal' || s.status === 'leaderboard') {
    const none = s.myChoice == null, right = s.myChoice === s.correct;
    body = (
      <div className="stack" style={{ paddingTop: 18 }}>
        <div><span className={'badge ' + (right ? 'ok' : '')}>{none ? 'Unanswered' : right ? 'Correct' : 'Incorrect'}</span></div>
        <h1 className="big">{none ? 'No answer' : right ? `+${s.gained} points` : 'Not this time'}</h1>
        {s.myMs != null && <p className="lede">You answered in {fmtTime(s.myMs)}.</p>}
        <div className="result"><p className="muted">Your score</p><h2 className="big">{s.score}</h2><p className="muted" style={{ marginTop: 8 }}>Total time: {fmtTime(s.totalMs)}</p></div>
        <p className="lede">The host moves the game on. Wait for the next question.</p>
      </div>
    );
  } else body = (
    <div className="stack" style={{ paddingTop: 18 }}>
      <h1 className="big">That’s the quiz</h1>
      <div className="result"><p className="muted">Your final score</p><h2 className="big">{s.score}</h2><p className="muted" style={{ marginTop: 8 }}>Total time: {fmtTime(s.totalMs)}</p></div>
      <p className="lede">Thanks for playing, {s.me.name}. Final results are on the main screen.</p>
    </div>
  );

  return (
    <main className="wrap" style={{ paddingBottom: 40 }}>
      {offline && <div className="glass banner" role="status">Reconnecting…</div>}
      <Header right={<span className="muted">{s.me?.name}, {s.score ?? 0} pts</span>} />
      {body}
    </main>
  );
}
