'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, useHost } from '@/lib/client';
import { Header } from '@/lib/ui';
import { SAMPLE, blankQuestion, finalize, parseFile, CSV_TEMPLATE, JSON_TEMPLATE } from '@/lib/parse';

const LET = ['A', 'B', 'C', 'D'];
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click(); }

export default function NewGame() {
  const router = useRouter();
  const host = useHost(router);
  const [title, setTitle] = useState('Qwik Game');
  const [limit, setLimit] = useState(15);
  const [requireTicket, setRequire] = useState(true);
  const [capped, setCapped] = useState(false);
  const [cap, setCap] = useState(50);
  const [startAt, setStartAt] = useState('');
  const [qs, setQs] = useState(SAMPLE.map((x) => ({ ...x, options: [...x.options] })));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  if (!host) return <div className="paper" />;

  const edit = (i, patch) => setQs((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setOpt = (i, k, v) => edit(i, { options: qs[i].options.map((o, j) => (j === k ? v : o)) });
  const move = (i, d) => setQs((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });

  async function load(file) {
    if (!file) return;
    try { const list = parseFile(file.name, await file.text()); if (!list.length) throw new Error('empty'); setQs(list); setErr(''); }
    catch { setErr('Could not read that file. Use the CSV or JSON template.'); }
  }

  async function open() {
    const r = finalize(qs);
    if (r.error) return setErr(r.error);
    setBusy(true); setErr('');
    try {
      const { pin } = await api('create', { title, limit, questions: r.questions, requireTicket, ticketLimit: requireTicket && capped ? +cap : null, scheduledMs: startAt ? new Date(startAt).getTime() : null });
      router.push('/host/' + pin);
    } catch (e) { setErr(e.message); setBusy(false); }
  }

  return (
    <div className="paper"><div className="wrap" style={{ maxWidth: 900 }}>
      <Header right={<a className="btn ghost sm" href="/host">Your games</a>} />
      <h1 className="big" style={{ marginBottom: 8 }}>Create a game</h1>
      <p className="lede" style={{ maxWidth: '46ch' }}>Add your questions, choose how people get in, then open the lobby.</p>

      <div className="row" style={{ marginTop: 28 }}>
        <div style={{ flex: 3 }}><label htmlFor="t">Game title</label><input id="t" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div><label htmlFor="s">Time per question</label>
          <select id="s" value={limit} onChange={(e) => setLimit(+e.target.value)}>{[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select></div>
      </div>

      <div className="card">
                <div className="head">Tickets and start time</div>
        <div style={{ marginBottom: 16, maxWidth: 320 }}>
          <label htmlFor="st">Game start time (optional)</label>
          <input id="st" type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          <p className="muted" style={{ fontSize: 15, marginTop: 6 }}>Ticket holders see a countdown to this time until you open the lobby.</p>
        </div>
        <label className="check"><input type="checkbox" checked={requireTicket} onChange={(e) => setRequire(e.target.checked)} /> Players need a ticket to join</label>
        <p className="muted" style={{ margin: '6px 0 0 32px', fontSize: 15 }}>You get a ticket link to share. Tickets stay open until you close them or the game starts. You can change this from the lobby.</p>
        {requireTicket && (
          <div style={{ marginTop: 16 }}>
            <label className="check"><input type="checkbox" checked={capped} onChange={(e) => setCapped(e.target.checked)} /> Limit the number of tickets</label>
            {capped && <div style={{ margin: '10px 0 0 32px', maxWidth: 200 }}><label htmlFor="c">Maximum tickets</label><input id="c" type="number" min="1" value={cap} onChange={(e) => setCap(e.target.value)} /></div>}
          </div>
        )}
      </div>

      <h2 style={{ fontSize: 30, margin: '34px 0 12px' }}>Questions file</h2>
      <label className={'drop' + (over ? ' over' : '')}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); load(e.dataTransfer.files[0]); }}>
        <b>Upload your questions</b><br /><span className="muted">Drop a CSV or JSON file here, or click to choose one.</span>
        <input type="file" accept=".csv,.json" hidden onChange={(e) => load(e.target.files[0])} />
      </label>
      <p className="muted" style={{ marginTop: 10, fontSize: 15 }}>
        Templates: <a href="#" onClick={(e) => { e.preventDefault(); download('qwik-questions.csv', CSV_TEMPLATE); }}>CSV</a> and <a href="#" onClick={(e) => { e.preventDefault(); download('qwik-questions.json', JSON_TEMPLATE); }}>JSON</a>. Or edit the sample questions below.
      </p>

      <div className="row" style={{ alignItems: 'center', marginTop: 34 }}>
        <h2 style={{ fontSize: 30 }}>Questions ({qs.length})</h2>
        <span className="right" style={{ flex: 'none' }}>
          <button className="btn ghost sm" onClick={() => setQs([])}>Clear all</button>
          <button className="btn ghost sm" onClick={() => setQs([...qs, blankQuestion()])}>Add question</button>
        </span>
      </div>

      {qs.map((x, i) => (
        <div className="card" key={i}>
          <div className="head"><span>{i + 1}</span>
            <span>
              <button className="btn ghost sm" aria-label={`Move question ${i + 1} up`} onClick={() => move(i, -1)}>Up</button>{' '}
              <button className="btn ghost sm" aria-label={`Move question ${i + 1} down`} onClick={() => move(i, 1)}>Down</button>{' '}
              <button className="btn ghost sm" aria-label={`Delete question ${i + 1}`} onClick={() => setQs(qs.filter((_, j) => j !== i))}>Delete</button>
            </span></div>
          <label htmlFor={'q' + i}>Question</label>
          <textarea id={'q' + i} value={x.q} onChange={(e) => edit(i, { q: e.target.value })} />
          <p className="muted" style={{ margin: '14px 0 8px', fontSize: 15 }}>Answers. Select the correct one. Leave C and D empty for a two-answer question.</p>
          <div className="opts">{x.options.map((o, k) => (
            <div className="oi" key={k}>
              <input type="radio" name={'c' + i} checked={x.correct === k} onChange={() => edit(i, { correct: k })} aria-label={`Answer ${LET[k]} is correct`} />
              <input value={o} placeholder={`Answer ${LET[k]}`} onChange={(e) => setOpt(i, k, e.target.value)} aria-label={`Answer ${LET[k]}`} />
            </div>
          ))}</div>
          <label htmlFor={'n' + i} style={{ marginTop: 14 }}>Note shown with the answer (optional)</label>
          <input id={'n' + i} value={x.note} onChange={(e) => edit(i, { note: e.target.value })} />
        </div>
      ))}

      <div className="sticky">
        <span className="muted">{qs.length} questions, {limit} seconds each{err && <span className="err" role="alert" style={{ marginLeft: 14 }}>{err}</span>}</span>
        <button className="btn" onClick={open} disabled={busy}>{busy ? 'Creating…' : 'Create game'}</button>
      </div>
    </div></div>
  );
}
