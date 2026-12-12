'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Header } from '@/lib/ui';
import RoundsEditor from '@/lib/rounds';
import { finalize, parseFile, CSV_TEMPLATE, JSON_TEMPLATE } from '@/lib/parse';

function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text])); a.download = name; a.click(); }

export default function EditQuestions({ params }) {
  const pin = params.pin;
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [title, setTitle] = useState('');
  const [limit, setLimit] = useState(15);
  const [qs, setQsRaw] = useState([]);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const setQs = (v) => { setSaved(false); setQsRaw(v); };

  useEffect(() => {
    api('loadquestions', { pin })
      .then((r) => { setTitle(r.title); setLimit(r.limit); setQsRaw(r.questions); setLocked(r.status !== 'lobby'); setReady(true); })
      .catch((e) => { if (e.status === 401) router.replace('/host/login'); else setErr(e.message); setReady(true); });
  }, [pin, router]);

  async function load(file) {
    if (!file) return;
    try { const list = parseFile(file.name, await file.text()); if (!list.length) throw new Error('empty'); setQs(list); setErr(''); }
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

      <RoundsEditor qs={qs} setQs={setQs} />

      <div className="sticky">
        <span className="muted" role="status">{saved ? 'Saved. Your changes are live.' : `${qs.length} questions`}{err && <span className="err" role="alert" style={{ marginLeft: 14 }}>{err}</span>}</span>
        <span className="right">{saved && <a className="btn ghost" href={`/host/${pin}`}>Back to lobby</a>}<button className="btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save questions'}</button></span>
      </div>
    </div></div>
  );
}
