'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api, usePoll, useNow, fmtTime } from '@/lib/client';

const LET = ['A', 'B', 'C', 'D'];
const GRACE = 800;

export default function Host({ params }) {
  const pin = params.pin;
  const [token, setToken] = useState(undefined);
  useEffect(() => setToken(localStorage.getItem('sl.h.' + pin) || null), [pin]);
  if (token === undefined) return null;
  if (!token) return (
    <main className="wrap center"><h1 className="big">Not your game</h1><p className="lede">Only the device that set up game {pin} can run it.</p><div><a className="btn" href="/host" style={{ textDecoration: 'none', display: 'inline-block' }}>Set up a game</a></div></main>
  );
  return <Screen pin={pin} token={token} />;
}

function Screen({ pin, token }) {
  const { data: s, error, off, refresh } = usePoll({ pin, hostToken: token }, 1000);
  const now = useNow(off);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const sent = useRef('');
  const joinUrl = typeof window !== 'undefined' ? `${location.origin}/play/${pin}` : '';

  useEffect(() => {
    if (joinUrl) QRCode.toDataURL(joinUrl, { margin: 0, width: 520, color: { dark: '#0A1633', light: '#F7F8FC' } }).then(setQr);
  }, [joinUrl]);

  const next = async () => {
    await api('next', { pin, hostToken: token, from: s.status, idx: s.idx }).catch(() => {});
    refresh();
  };

  // Reveal automatically when time runs out or everyone has answered.
  useEffect(() => {
    if (!s || s.status !== 'question') return;
    const over = now >= s.startsAt + s.limitMs + GRACE;
    const all = s.playerCount > 0 && s.answered >= s.playerCount && now >= s.startsAt;
    const key = `${s.idx}`;
    if ((over || all) && sent.current !== key) { sent.current = key; next(); }
  });

  useEffect(() => {
    const k = (e) => { if (e.code === 'Space' && s && s.status !== 'question' && s.status !== 'finished' && e.target === document.body) { e.preventDefault(); next(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (error?.status === 404) return <main className="wrap center"><h1 className="big">Game not found</h1><a href="/host">Set up a game</a></main>;
  if (!s) return <main className="wrap center"><p className="muted">Loading…</p></main>;

  const last = s.idx >= s.total - 1;
  const head = (
    <div className="top"><span className="mark">The Spotlight</span>
      {s.status !== 'lobby' && <span className="muted">Join with PIN <b style={{ color: 'var(--white)' }}>{pin}</b></span>}</div>
  );

  if (s.status === 'lobby') return (
    <div className="wide">{head}
      <div className="lobby">
        <div>
          <p className="lede" style={{ maxWidth: 'none' }}>Go to <b style={{ color: 'var(--white)' }}>{typeof window !== 'undefined' ? location.host : ''}</b> or scan the code, then enter</p>
          <div className="pin">{pin}</div>
        </div>
        <div className="qr">{qr && <img src={qr} alt={`QR code to join game ${pin}`} />}</div>
      </div>
      <div className="foot" style={{ justifyContent: 'flex-start', borderTop: 0, gap: 22 }}>
        <button className="btn" onClick={next} disabled={s.playerCount === 0}>Start the quiz</button>
        <span className="muted">{s.total} questions ready</span>
        <button className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(joinUrl); setCopied(true); }}>{copied ? 'Link copied' : 'Copy join link'}</button>
      </div>
      <div className="foot"><p><b>{s.playerCount}</b> {s.playerCount === 1 ? 'player has' : 'players have'} joined</p></div>
      <div className="chips">{s.players.map((p, i) => <span className="tag" key={i}>{p.name}{p.department && <small>{p.department}</small>}</span>)}</div>
    </div>
  );

  if (s.status === 'question' || s.status === 'reveal') {
    const reveal = s.status === 'reveal';
    const wait = s.startsAt - now, left = s.startsAt + s.limitMs - now;
    const total = reveal ? s.counts.reduce((a, b) => a + b, 0) : 0;
    return (
      <div className="wide">{head}
        <div className="row" style={{ alignItems: 'center' }}>
          <p className="muted" style={{ flex: 'none' }}>Question {s.idx + 1} of {s.total}</p>
          {!reveal && wait <= 0 && <div className="bar"><i style={{ width: Math.max(0, left / s.limitMs) * 100 + '%' }} /></div>}
          {!reveal && wait <= 0 && <h2 style={{ flex: 'none', fontSize: 44 }}>{Math.max(0, Math.ceil(left / 1000))}</h2>}
        </div>
        <h1 className="q">{s.q.text}</h1>
        {!reveal && wait > 0 ? <div className="count">{Math.ceil(wait / 1000)}</div> : (
          <div className="grid4">
            {s.q.options.map((o, i) => (
              <div key={i} className={`tile c${i}` + (reveal && i !== s.correct ? ' out' : '') + (reveal && i === s.correct ? ' right' : '')}>
                <b>{reveal && i === s.correct ? '✓' : LET[i]}</b>{o}
                {reveal && <span className="n">{s.counts[i]}{total ? <small style={{ fontSize: 18, fontWeight: 600 }}> {Math.round((s.counts[i] / total) * 100)}%</small> : null}</span>}
              </div>
            ))}
          </div>
        )}
        {reveal && s.note && <p className="lede" style={{ marginTop: 24, maxWidth: 'none' }}>{s.note}</p>}
        <div className="foot">
          <p className="muted">{reveal ? `${total} of ${s.playerCount} answered` : `${s.answered ?? 0} of ${s.playerCount} answered`}</p>
          <button className="btn" onClick={next}>{reveal ? (last ? 'Final results' : 'Leaderboard') : 'Reveal now'}</button>
        </div>
      </div>
    );
  }

  if (s.status === 'leaderboard') return (
    <div className="wide">{head}
      <div className="row" style={{ alignItems: 'flex-end', marginTop: 40 }}>
        <div><p className="lede">After question {s.idx + 1} of {s.total}</p><h1 className="hero" style={{ margin: 0 }}>Top five</h1></div>
        <button className="btn" onClick={next}>Next question</button>
      </div>
      <ol className="board">{s.standings.map((p, i) => (
        <li key={i}><span className="rank">{i + 1}</span><span className="nm">{p.name}<small className="muted" style={{ display: 'block', fontSize: 16, fontWeight: 500 }}>{[p.department, `${p.correct} correct`, fmtTime(p.total_ms)].filter(Boolean).join(', ')}</small></span><span className="sc">{p.score}</span></li>
      ))}</ol>
    </div>
  );

  const top = s.standings.slice(0, 3);
  const order = [1, 0, 2].filter((i) => top[i]);
  const csv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Rank', 'Name', 'Department', 'Score', 'Correct answers', 'Total time (seconds)'], ...s.standings.map((p, i) => [i + 1, p.name, p.department, p.score, p.correct, (p.total_ms / 1000).toFixed(1)])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `results-${pin}.csv`; a.click();
  };
  return (
    <div className="wide">{head}
      <h1 className="hero" style={{ textAlign: 'center' }}>Final results</h1>
      <div className="podium">{order.map((i) => (
        <div className="pod" key={i}><div className="who">{top[i].name}<small className="muted" style={{ display: 'block', fontSize: 16 }}>{top[i].score} pts, {fmtTime(top[i].total_ms)}</small></div>
          <div className="blk" style={{ height: [190, 140, 100][i] }}>{i + 1}</div></div>
      ))}</div>
      <ol className="board" style={{ maxWidth: 760, margin: '0 auto' }} start={4}>{s.standings.slice(3).map((p, i) => (
        <li key={i}><span className="rank" style={{ fontSize: 28 }}>{i + 4}</span><span className="nm" style={{ fontSize: 22 }}>{p.name}<small className="muted" style={{ display: 'block', fontSize: 15, fontWeight: 500 }}>{fmtTime(p.total_ms)}</small></span><span className="sc" style={{ fontSize: 28 }}>{p.score}</span></li>
      ))}</ol>
      <div className="row" style={{ justifyContent: 'center', margin: '30px 0' }}>
        <button className="btn ghost" onClick={csv}>Download results (CSV)</button>
        <a className="btn" href="/host" style={{ textDecoration: 'none' }}>Set up another game</a>
      </div>
    </div>
  );
}
