'use client';
import { useEffect, useState } from 'react';
import { api, usePoll, useNow, fmtTime } from '@/lib/client';

const LET = ['A', 'B', 'C', 'D'];

export default function Play({ params }) {
  const pin = params.pin;
  const [pid, setPid] = useState(undefined);
  useEffect(() => setPid(localStorage.getItem('sl.p.' + pin) || null), [pin]);
  if (pid === undefined) return null;
  if (!pid) return <Join pin={pin} onJoined={(id) => { localStorage.setItem('sl.p.' + pin, id); setPid(id); }} />;
  return <Game pin={pin} pid={pid} leave={() => { localStorage.removeItem('sl.p.' + pin); setPid(null); }} />;
}

function Join({ pin, onJoined }) {
  const [name, setName] = useState('');
  const [department, setDept] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { onJoined((await api('join', { pin, name, department })).playerId); }
    catch (x) { setErr(x.message); setBusy(false); }
  }
  return (
    <main className="wrap">
      <div className="mark">The Spotlight</div>
      <h1 className="hero" style={{ fontSize: 'clamp(40px,11vw,72px)' }}>Join game {pin}</h1>
      <form onSubmit={go} className="stack">
        <div><label htmlFor="n">Your name</label><input id="n" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></div>
        <div><label htmlFor="d">Department</label><input id="d" value={department} maxLength={24} onChange={(e) => setDept(e.target.value)} placeholder="e.g. Sales" /></div>
        <button className="btn" disabled={!name.trim() || busy} style={{ width: '100%' }}>Join quiz</button>
        {err && <p className="err">{err}</p>}
      </form>
    </main>
  );
}

function Game({ pin, pid, leave }) {
  const { data: s, error, off } = usePoll({ pin, playerId: pid }, 1000);
  const now = useNow(off);
  const [picked, setPicked] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { setPicked(null); setMsg(''); }, [s?.idx]);

  if (error && error.status === 404) return (
    <main className="wrap center"><h1 className="big">Game not found</h1><p className="muted">This game has ended or you were removed.</p><div><button className="btn" onClick={leave}>Join again</button></div></main>
  );
  if (!s) return <main className="wrap center"><p className="muted">Connecting…</p></main>;

  const choice = s.myChoice ?? picked;
  async function pick(i) {
    setPicked(i); setMsg('');
    try { await api('answer', { pin, playerId: pid, choice: i }); } catch (e) { setMsg(e.message); setPicked(null); }
  }

  let body;
  if (s.status === 'lobby') body = (
    <div className="center"><h1 className="big">You’re in, {s.me.name}</h1><p className="lede">Look at the main screen. The host will start the quiz shortly.</p></div>
  );
  else if (s.status === 'question') {
    const wait = s.startsAt - now, left = s.startsAt + s.limitMs - now;
    if (wait > 0) body = <div className="center"><p className="muted">Question {s.idx + 1} of {s.total}</p><h1 className="count">{Math.ceil(wait / 1000)}</h1><p className="lede">Get ready</p></div>;
    else if (choice != null) body = (
      <div className="center"><p className="muted">Answer locked in</p><h1 className="big">{LET[choice]}</h1><p className="lede">Wait for the others. The result shows when time is up.</p></div>
    );
    else if (left <= 0) body = <div className="center"><h1 className="big">Time’s up</h1><p className="lede">Wait for the next question.</p></div>;
    else body = (
      <div className="stack">
        <div className="bar" aria-hidden><i style={{ width: Math.max(0, left / s.limitMs) * 100 + '%' }} /></div>
        <p className="muted">Question {s.idx + 1} of {s.total}, {Math.ceil(left / 1000)}s left</p>
        <h2 style={{ fontSize: 28 }}>{s.q.text}</h2>
        <div className="ans">{s.q.options.map((o, i) => <button key={i} className={`opt c${i}`} onClick={() => pick(i)}><b>{LET[i]}</b>{o}</button>)}</div>
        {msg && <p className="err">{msg}</p>}
      </div>
    );
  } else if (s.status === 'reveal' || s.status === 'leaderboard') {
    const right = s.myChoice === s.correct;
    body = (
      <div className="center">
        <h1 className="big">{s.myChoice == null ? 'No answer' : right ? 'Correct' : 'Not quite'}</h1>
        //{right && <p className="lede">+{s.gained} points</p>}
                  {right && <p className="lede">+{s.gained} points</p>}
        {s.myMs != null && <p className="lede">Answered in {fmtTime(s.myMs)}</p>}
                <div className="result"><p className="muted">Your score</p><h2 className="big">{s.score}</h2><p className="muted" style={{ marginTop: 10 }}>Total time: {fmtTime(s.totalMs)}</p></div>
        <p className="lede">Wait for the next question.</p>
      </div>
    );
  } else body = (
    <div className="center"><h1 className="big">That’s the quiz</h1><div className="result"><p className="muted">Your final score</p><h2 className="big">{s.score}</h2><p className="muted" style={{ marginTop: 10 }}>Total time: {fmtTime(s.totalMs)}</p></div><p className="lede">Thanks for playing, {s.me.name}. Final results are on the main screen.</p></div>
  );

  return (
    <main className="wrap" style={{ paddingBottom: 40 }}>
      <div className="top"><span className="mark">The Spotlight</span><span className="muted">{s.me?.name}, {s.score ?? 0} pts</span></div>
      {body}
    </main>
  );
}
