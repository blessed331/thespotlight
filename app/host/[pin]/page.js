'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api, usePoll, useNow, fmtTime } from '@/lib/client';
import { Header, Segments, Modal, Badge } from '@/lib/ui';
import { ROUND_PCT } from '@/lib/config';

const LET = ['A', 'B', 'C', 'D'];
const GRACE = 800;

export default function Host({ params }) {
  const pin = params.pin;
  const { data: s, error, off, refresh } = usePoll({ pin }, 1000);
  const now = useNow(off);
  const [mode, setMode] = useState(null);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState('');
  const [cap, setCap] = useState('');
  const [find, setFind] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const sent = useRef('');
  const audio = useRef(null);
  const lastTick = useRef(-1);

  const origin = typeof window !== 'undefined' ? location.origin : '';
  const eff = mode ?? (s?.requireTicket && s?.ticketsOpen && !s?.lobbyOpen ? 'ticket' : 'join');
  const url = `${origin}/${eff === 'ticket' ? 'ticket' : 'play'}/${pin}`;

  useEffect(() => {
    if (origin) QRCode.toDataURL(url, { margin: 0, width: 500, color: { dark: '#101827', light: '#F3F6FC' } }).then(setQr).catch(() => {});
  }, [url, origin]);

  const beep = () => {
    try {
      const c = audio.current; if (!c) return;
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + 0.08);
    } catch {}
  };

  const next = async () => {
    if (!audio.current) { try { audio.current = new (window.AudioContext || window.webkitAudioContext)(); } catch {} }
    await api('next', { pin, from: s.status, idx: s.idx }).catch(() => {});
    refresh();
  };
  const settings = async (patch) => { await api('settings', { pin, ...patch }).catch(() => {}); refresh(); };
  const endGame = async () => { setConfirmEnd(false); await api('next', { pin, end: true }).catch(() => {}); refresh(); };

  // Double tick once a second in the last 10 seconds.
  useEffect(() => {
    if (!s || s.status !== 'question' || s.startsAt > now) return;
    const left = Math.ceil((s.startsAt + s.limitMs - now) / 1000);
    const key = s.idx * 100 + left;
    if (left >= 1 && left <= 10 && lastTick.current !== key) { lastTick.current = key; beep(); setTimeout(beep, 150); }
  });

  // Lock answers (reveal) when time runs out or every active player has answered. Moving on is always the host's call.
  useEffect(() => {
    if (!s || s.status !== 'question') return;
    const over = now >= s.startsAt + s.limitMs + GRACE;
    const all = s.activeCount > 0 && s.answered >= s.activeCount && now >= s.startsAt;
    if ((over || all) && sent.current !== String(s.idx)) { sent.current = String(s.idx); next(); }
  });

  useEffect(() => {
    const k = (e) => { if (e.code === 'Space' && s && s.status !== 'finished' && s.status !== 'lobby' && e.target === document.body) { e.preventDefault(); next(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (error && (error.status === 403 || error.status === 401)) return (
    <main className="wrap"><Header /><div className="center"><h1 className="big">Host sign in needed</h1><p className="lede">Only the host who created game {pin} can run it.</p><div><a className="btn" href="/host/login">Sign in</a></div></div></main>
  );
  if (error?.status === 404) return <main className="wrap"><Header /><div className="center"><h1 className="big">Game not found</h1><div><a className="btn" href="/host">Your games</a></div></div></main>;
  if (!s) return <main className="wrap"><Header /><p className="muted" role="status">Loading…</p></main>;

  const last = s.idx >= s.total - 1;
  const copy = (what, text) => { navigator.clipboard?.writeText(text); setCopied(what); };
  const dash = <a className="btn ghost sm" href="/host">Your games</a>;
  const headRight = s.status === 'lobby' || s.status === 'finished' ? dash : <span className="muted">Join with PIN <b style={{ color: 'var(--paper)' }}>{pin}</b></span>;
  const endBtn = s.status !== 'lobby' && s.status !== 'finished' && <button className="btn ghost sm" onClick={() => setConfirmEnd(true)}>End session</button>;
  const modal = confirmEnd && (
    <Modal title="End this session?" onClose={() => setConfirmEnd(false)}>
      <p className="muted">The game stops now and the final results are shown with the scores so far. This can’t be undone.</p>
      <div className="row"><button className="btn ghost" onClick={() => setConfirmEnd(false)}>Keep playing</button><button className="btn danger" onClick={endGame}>End session</button></div>
    </Modal>
  );
  const where = s.round ? `Round ${s.round} of ${s.rounds}, question ${s.qn} of ${s.roundTotal}` : '';

  if (s.status === 'lobby') return (
    <div className="wide"><Header right={headRight} />
      <div className="lobby">
        <div>
          <p className="muted" style={{ fontSize: 19 }}>{s.title}</p>
          <p className="lede" style={{ maxWidth: 'none', margin: '6px 0 14px' }}>
            {eff === 'ticket' ? <>Scan to get a ticket, or go to <b style={{ color: 'var(--paper)' }}>{origin.replace(/^https?:\/\//, '')}/ticket/{pin}</b></> : <>Scan to join, or go to <b style={{ color: 'var(--paper)' }}>{origin.replace(/^https?:\/\//, '')}</b> and enter your ticket code</>}
          </p>
          <div className="pin" aria-label={`Game PIN ${pin}`}>{pin}</div>
        </div>
        <div>
          <div className="qr">{qr && <img src={qr} alt={`QR code to ${eff === 'ticket' ? 'get a ticket for' : 'join'} game ${pin}`} />}</div>
          {s.requireTicket && (
            <div className="row" style={{ marginTop: 12 }} role="group" aria-label="QR code shows">
              <button className={'btn sm ' + (eff === 'ticket' ? '' : 'ghost')} onClick={() => setMode('ticket')}>Ticket link</button>
              <button className={'btn sm ' + (eff === 'join' ? '' : 'ghost')} onClick={() => setMode('join')}>Join link</button>
            </div>
          )}
        </div>
      </div>

      {s.total === 0 && <p className="err" role="status" style={{ marginTop: 22 }}>No questions yet. <a href={`/host/${pin}/edit`}>Add questions</a> before you start.</p>}

      <div className="stats">
        {s.requireTicket && <div className="stat"><span className="muted">Tickets claimed</span><b>{s.ticketCount}{s.ticketLimit != null ? ` of ${s.ticketLimit}` : ''}</b>
          <Badge tone={s.ticketsOpen ? 'ok' : ''}>{s.ticketsOpen ? 'Open' : 'Closed'}</Badge></div>}
        <div className="stat"><span className="muted">In the lobby</span><b>{s.playerCount}</b><Badge tone={s.locked || !s.lobbyOpen ? 'gold' : 'ok'}>{!s.lobbyOpen ? 'Lobby closed' : s.locked ? 'Locked' : 'Open to join'}</Badge></div>
        <div className="stat"><span className="muted">Questions</span><b>{s.total}</b><span className="muted">{s.limitMs / 1000} seconds each</span></div>
        {s.roundSizes?.map((n, i) => {
          const goes = i === 0 ? s.playerCount : Math.max(1, Math.ceil((s.playerCount * ROUND_PCT[i]) / 100));
          return <div className="stat" key={i}><span className="muted">Round {i + 1}</span><b>{n}</b><span className="muted">{n === 1 ? 'question' : 'questions'}, {i === 0 ? 'everyone plays' : `top ${goes} of ${s.playerCount}`}</span></div>;
        })}
      </div>

      <div className="glass ctrl">
        {s.lobbyOpen
          ? <button className="btn" onClick={next} disabled={s.playerCount === 0 || s.total === 0}>Start the quiz</button>
          : <button className="btn" onClick={() => settings({ lobbyOpen: true })}>Open the lobby</button>}
        {s.requireTicket && <button className="btn ghost" onClick={() => settings({ ticketsOpen: !s.ticketsOpen })}>{s.ticketsOpen ? 'Close tickets' : 'Reopen tickets'}</button>}
        <button className="btn ghost" onClick={() => settings({ locked: !s.locked })}>{s.locked ? 'Unlock lobby' : 'Lock lobby'}</button>
        {s.requireTicket && <span className="row" style={{ flex: 'none', alignItems: 'center', gap: 8 }}>
          <input type="number" min="1" value={cap} onChange={(e) => setCap(e.target.value)} placeholder={s.ticketLimit != null ? `Limit: ${s.ticketLimit}` : 'No limit'} aria-label="Ticket limit" style={{ width: 140 }} />
          <button className="btn ghost sm" onClick={() => settings({ ticketLimit: cap === '' ? null : +cap })}>{cap === '' ? 'Remove limit' : 'Set limit'}</button>
        </span>}
        {s.requireTicket && <button className="btn ghost sm" onClick={() => copy('t', `${origin}/ticket/${pin}`)}>{copied === 't' ? 'Ticket link copied' : 'Copy ticket link'}</button>}
        <button className="btn ghost sm" onClick={() => copy('j', `${origin}/play/${pin}`)}>{copied === 'j' ? 'Join link copied' : 'Copy join link'}</button>
        <a className="btn ghost sm" href={`/host/${pin}/edit`}>Edit questions</a>
      </div>
      {!s.lobbyOpen
        ? <p className="muted" style={{ marginTop: 10 }}>The lobby is closed. Ticket holders see a countdown{s.scheduledMs ? ` to ${new Date(s.scheduledMs).toLocaleString()}` : ''} and are let in as soon as you open it.</p>
        : s.playerCount === 0 && <p className="muted" style={{ marginTop: 10 }}>You can start once at least one person is in the lobby.</p>}

      <div className="foot"><p>{s.people.length === 0 ? (s.requireTicket ? 'No tickets claimed yet. Share the ticket link.' : 'Nobody has joined yet.') : <><b>{s.people.length}</b> {s.requireTicket ? (s.people.length === 1 ? 'ticket holder' : 'ticket holders') : (s.people.length === 1 ? 'player' : 'players')}</>}</p></div>
      {s.requireTicket && s.people.length > 8 && <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search by name, department or code" aria-label="Search tickets" style={{ margin: '12px 0 0', maxWidth: 420 }} />}
      <div className="chips">{s.people.filter((p) => !find || [p.name, p.department, p.code].some((v) => (v || '').toLowerCase().includes(find.trim().toLowerCase()))).map((p, i) => (
        <span className="tag" key={i}>{p.name}{p.department && <small>{p.department}</small>}{p.code && <code style={{ fontWeight: 800, letterSpacing: '.08em', userSelect: 'all' }}>{p.code}</code>}{s.requireTicket && <Badge tone={p.joined ? 'ok' : ''}>{p.joined ? 'In lobby' : 'Has ticket'}</Badge>}</span>
      ))}</div>
    </div>
  );

  if (s.status === 'question' || s.status === 'reveal') {
    const reveal = s.status === 'reveal';
    const wait = s.startsAt - now, left = s.startsAt + s.limitMs - now;
    const total = reveal ? s.counts.reduce((a, b) => a + b, 0) : 0;
    const urgent = !reveal && wait <= 0 && left > 0 && left <= 10000;
    return (
      <div className="wide"><Header right={<>{headRight}{endBtn}</>} />{modal}
        <Segments total={s.roundTotal} idx={s.qn - 1} />
        <div className="row" style={{ alignItems: 'center', marginTop: 14 }}>
          <p className="muted" style={{ flex: 'none' }}>{where}</p>
          <span />
          {!reveal && wait <= 0 && <div className="timer" role="timer" style={{ flex: 'none', fontSize: 48 }}>{Math.max(0, Math.ceil(left / 1000))}</div>}
        </div>
        {urgent && (
          <div className="urgent" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}>
            <div className="hot"><b>{Math.ceil(left / 1000)}</b><span>seconds left</span></div>
          </div>
        )}
        <h1 className="q">{s.q.text}</h1>
        {!reveal && wait > 0 ? <div className="count" role="timer">{Math.ceil(wait / 1000)}</div> : (
          <div className="grid4">{s.q.options.map((o, i) => (
            <div key={i} className={`tile t${i}` + (reveal && i !== s.correct ? ' out' : '') + (reveal && i === s.correct ? ' right' : '')}>
              <b>{reveal && i === s.correct ? '✓' : LET[i]}</b>{o}
              {reveal && <span className="n">{s.counts[i]}{total ? <small style={{ fontSize: 18, fontWeight: 600 }}> {Math.round((s.counts[i] / total) * 100)}%</small> : null}</span>}
            </div>
          ))}</div>
        )}
        {reveal && s.note && <p className="lede" style={{ marginTop: 22, maxWidth: 'none' }}>{s.note}</p>}
        <div className="foot">
          <p className="muted">{reveal ? `${total} of ${s.activeCount} answered` : `${s.answered ?? 0} of ${s.activeCount} answered`}</p>
          <button className="btn" onClick={next}>{reveal ? (last ? 'Final results' : 'Continue') : 'End question now'}</button>
        </div>
      </div>
    );
  }

  if (s.status === 'leaderboard') return (
    <div className="wide"><Header right={<>{headRight}{endBtn}</>} />{modal}
      <Segments total={s.roundTotal} idx={s.qn - 1} />
      <div className="row" style={{ alignItems: 'flex-end', marginTop: 30 }}>
        <div><p className="lede">After {where.toLowerCase()}</p><h1 className="hero" style={{ margin: 0 }}>Top five</h1></div>
        <button className="btn" onClick={next}>Next question</button>
      </div>
      <ol className="board">{s.standings.map((p, i) => (
        <li key={i}><span className="rank">{p.pos}</span>
          <span className="nm">{p.name}<small className="muted" style={{ display: 'block', fontSize: 16, fontWeight: 500 }}>{[p.department, `${p.correct} correct`, fmtTime(p.total_ms)].filter(Boolean).join(', ')}</small></span>
          <span className="sc">{p.score}</span></li>
      ))}</ol>
    </div>
  );

  if (s.status === 'roundend') return (
    <div className="wide"><Header right={<>{headRight}{endBtn}</>} />{modal}
      <div className="row" style={{ alignItems: 'flex-end', marginTop: 20 }}>
        <div><p className="lede">Round {s.round} of {s.rounds} complete</p><h1 className="hero" style={{ margin: 0 }}>Standings</h1>
          <p className="muted" style={{ marginTop: 8 }}>{s.through} {s.through === 1 ? 'player goes' : 'players go'} through to round {s.round + 1}.</p></div>
        <button className="btn" onClick={next}>Start round {s.round + 1}</button>
      </div>
      <ol className="board">{s.standings.map((p, i) => (
        <li key={i} className={p.round_out != null ? 'out' : ''}><span className="rank">{p.pos}</span>
          <span className="nm" style={{ fontSize: 22 }}>{p.name}<small className="muted" style={{ display: 'block', fontSize: 15, fontWeight: 500 }}>{[p.department, `${p.correct} correct`, fmtTime(p.total_ms)].filter(Boolean).join(', ')}</small></span>
          <Badge tone={p.round_out == null ? 'ok' : ''}>{p.round_out == null ? `Through to round ${s.round + 1}` : p.round_out === s.round ? 'Out' : 'Out earlier'}</Badge>
          <span className="sc">{p.score}</span></li>
      ))}</ol>
    </div>
  );

  const top = s.standings.slice(0, 3);
  const order = [1, 0, 2].filter((i) => top[i]);
  const csv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Rank', 'Name', 'Department', 'Score', 'Correct answers', 'Total time (seconds)', 'Reached'], ...s.standings.map((p) => [p.pos, p.name, p.department, p.score, p.correct, (p.total_ms / 1000).toFixed(1), p.round_out == null ? `Round ${s.rounds}` : `Out after round ${p.round_out}`])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `qwik-results-${pin}.csv`; a.click();
  };
  return (
    <div className="wide"><Header right={dash} />
      <h1 className="hero" style={{ textAlign: 'center' }}>Final results</h1>
      <p className="lede" style={{ textAlign: 'center', margin: '0 auto' }}>{s.title}</p>
      {s.standings.length === 0 && <p className="muted" style={{ textAlign: 'center', marginTop: 30 }}>Nobody played this game.</p>}
      <div className="podium">{order.map((i) => (
        <div className={'pod p' + i} key={i}><div className="who">{top[i].name}<small className="muted" style={{ display: 'block', fontSize: 16 }}>{top[i].score} pts, {fmtTime(top[i].total_ms)}</small></div>
          <div className="blk" style={{ height: [190, 140, 100][i] }}>{i + 1}</div></div>
      ))}</div>
      <ol className="board" style={{ maxWidth: 760, margin: '0 auto' }}>{s.standings.slice(3).map((p, i) => (
        <li key={i} className={p.round_out != null ? 'out' : ''}><span className="rank" style={{ fontSize: 28 }}>{p.pos}</span>
          <span className="nm" style={{ fontSize: 22 }}>{p.name}<small className="muted" style={{ display: 'block', fontSize: 15, fontWeight: 500 }}>{fmtTime(p.total_ms)}</small></span>
          <span className="sc" style={{ fontSize: 28 }}>{p.score}</span></li>
      ))}</ol>
      <div className="row" style={{ justifyContent: 'center', margin: '30px 0' }}>
        <button className="btn ghost fit" onClick={csv}>Download results (CSV)</button>
        <a className="btn fit" href="/host/new">Create another game</a>
      </div>
    </div>
  );
}
