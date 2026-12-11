'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Header } from '@/lib/ui';
import { blankQuestion, finalize, parseFile, CSV_TEMPLATE, JSON_TEMPLATE } from '@/lib/parse';

const LET = ['A', 'B', 'C', 'D'];
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click(); }

export default function EditQuestions({ params }) {
  const pin = params.pin;
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [title, setTitle] = useState('');
  const [limit, setLimit] = useState(15);
  const [qs, setQs] = useState([]);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  useEffect(() => {
    api('loadquestions', { pin })
      .then((r) => { setTitle(r.title); setLimit(r.limit); setQs(r.questions); setLocked(r.status !== 'lobby'); setReady(true); })
      .catch((e) => { if (e.status === 401) router.replace('/host/login'); else setErr(e.message); setReady(true); });
  }, [pin, router]);

  const update = (fn) => { setSaved(false); setQs(fn); };
  const edit = (i, patch) => update((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setOpt = (i, k, v) => update((l) => l.map((x, j) => (j === i ? { ...x, options: x.options.map((o, m) => (m === k ? v : o)) } : x)));
  const move = (i, d) => update((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });

  async function load(file) {
    if (!file) return;
    try { const list = parseFile(file.name, await file.text()); if (!list.length) throw new Error('empty'); update(() => list); setErr(''); }
    catch { setErr('Could not read that file. Use the CSV or JSON template.'); }
  }

  async function save() {
    const r = finalize(qs);
    if (r.error) return setErr(r.error);
    setBusy(true); setErr('');
    try { await api('savequestions', { pin, title, limit, questions: r.questions }); setSaved(true); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  }

  const back = <a className="btn ghost sm" href={`/host/${pin}`}>Back to lobby</a>;
  if (!ready) return <div className="paper"><main className="wrap"><Header /><p className="muted">Loading…</p></main></div>;
  if (locked || (err && !qs.length && !title)) return (
    <div className="paper"><main className="wrap"><Header right={back} />
      <h1 className="big">{locked ? 'Questions are locked' : 'Can’t open this game'}</h1>
      <p className="lede" style={{ marginTop: 10 }}>{locked ? 'The game has started, so the questions can’t be changed now.' : err}</p></main></div>
  );

  return (
    <div className="paper"><div className="wrap" style={{ maxWidth: 900 }}>
      <Header right={back} />
      <h1 className="big" style={{ marginBottom: 8 }}>Edit questions</h1>
      <p className="lede" style={{ maxWidth: '46ch' }}>Game {pin}. Ticket holders can keep joining while you work. Changes apply when you save.</p>

      <div className="row" style={{ marginTop: 28 }}>
        <div style={{ flex: 3 }}><label htmlFor="t">Game title</label><input id="t" value={title} onChange={(e) => { setSaved(false); setTitle(e.target.value); }} /></div>
        <div><label htmlFor="s">Time per question</label>
          <select id="s" value={limit} onChange={(e) => { setSaved(false); setLimit(+e.target.value); }}>{[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select></div>
      </div>

      <h2 style={{ fontSize: 30, margin: '34px 0 12px' }}>Questions file</h2>
      <label className={'drop' + (over ? ' over' : '')}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); load(e.dataTransfer.files[0]); }}>
        <b>Upload questions</b><br /><span className="muted">Drop a CSV or JSON file here, or click to choose one. This replaces the questions below.</span>
        <input type="file" accept=".csv,.json" hidden onChange={(e) => load(e.target.files[0])} />
      </label>
      <p className="muted" style={{ marginTop: 10, fontSize: 15 }}>
        Templates: <a href="#" onClick={(e) => { e.preventDefault(); download('qwik-questions.csv', CSV_TEMPLATE); }}>CSV</a> and <a href="#" onClick={(e) => { e.preventDefault(); download('qwik-questions.json', JSON_TEMPLATE); }}>JSON</a>.
      </p>

      <div className="row" style={{ alignItems: 'center', marginTop: 34 }}>
        <h2 style={{ fontSize: 30 }}>Questions ({qs.length})</h2>
        <button className="btn ghost sm fit" style={{ flex: 'none' }} onClick={() => update((l) => [...l, blankQuestion()])}>Add question</button>
      </div>
      {qs.length === 0 && <div className="card"><p className="muted">No questions yet. Add one, or upload a file.</p></div>}

      {qs.map((x, i) => (
        <div className="card" key={i}>
          <div className="head"><span>{i + 1}</span>
            <span>
              <button className="btn ghost sm" aria-label={`Move question ${i + 1} up`} onClick={() => move(i, -1)}>Up</button>{' '}
              <button className="btn ghost sm" aria-label={`Move question ${i + 1} down`} onClick={() => move(i, 1)}>Down</button>{' '}
              <button className="btn ghost sm" aria-label={`Delete question ${i + 1}`} onClick={() => update((l) => l.filter((_, j) => j !== i))}>Delete</button>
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
        <span className="muted" role="status">{saved ? 'Saved. Your changes are live.' : `${qs.length} questions`}{err && <span className="err" role="alert" style={{ marginLeft: 14 }}>{err}</span>}</span>
        <span className="right">{saved && <a className="btn ghost" href={`/host/${pin}`}>Back to lobby</a>}<button className="btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save questions'}</button></span>
      </div>
    </div></div>
  );
}
