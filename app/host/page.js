'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { SAMPLE, blankQuestion, finalize, parseFile, CSV_TEMPLATE, JSON_TEMPLATE } from '@/lib/parse';

const LET = ['A', 'B', 'C', 'D'];
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text]));
  a.download = name; a.click();
}

export default function Setup() {
  const router = useRouter();
  const [title, setTitle] = useState('The Spotlight Trivia');
  const [limit, setLimit] = useState(15);
  const [qs, setQs] = useState(SAMPLE.map((x) => ({ ...x, options: [...x.options] })));
  const [password, setPassword] = useState('');
  const [needPw, setNeedPw] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  const edit = (i, patch) => setQs((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setOpt = (i, k, v) => edit(i, { options: qs[i].options.map((o, j) => (j === k ? v : o)) });
  const move = (i, d) => setQs((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });

  async function load(file) {
    if (!file) return;
    try {
      const list = parseFile(file.name, await file.text());
      if (!list.length) throw new Error('empty');
      setQs(list); setErr('');
    } catch { setErr('Could not read that file. Use the CSV or JSON template below.'); }
  }

  async function open() {
    const r = finalize(qs);
    if (r.error) return setErr(r.error);
    setBusy(true); setErr('');
    try {
      const { pin, hostToken } = await api('create', { title, limit, questions: r.questions, password });
      localStorage.setItem('sl.h.' + pin, hostToken);
      router.push('/host/' + pin);
    } catch (e) {
      if (e.status === 401) setNeedPw(true);
      setErr(e.message); setBusy(false);
    }
  }

  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <div className="top"><a className="mark" href="/" style={{ textDecoration: 'none' }}>The Spotlight</a><span className="muted">Host setup</span></div>
      <h1 className="hero" style={{ fontSize: 'clamp(44px,8vw,76px)', margin: '0 0 12px' }}>Set up a game</h1>
      <p className="lede" style={{ maxWidth: '44ch' }}>Load your questions, check them, then open the game. Players join with the PIN shown on the main screen.</p>

      <div className="row" style={{ marginTop: 32 }}>
        <div style={{ flex: 3 }}><label htmlFor="t">Game title</label><input id="t" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div><label htmlFor="s">Time per question</label>
          <select id="s" value={limit} onChange={(e) => setLimit(+e.target.value)}>{[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select></div>
      </div>
      {needPw && <div style={{ marginTop: 18 }}><label htmlFor="p">Host password</label><input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>}

      <h2 style={{ fontSize: 34, margin: '40px 0 14px' }}>Questions file</h2>
      <label className={'drop' + (over ? ' over' : '')} style={{ color: 'var(--white)', fontSize: 17 }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); load(e.dataTransfer.files[0]); }}>
        <b>Upload your questions</b><br /><span className="muted">Drop a CSV or JSON file here, or click to choose one.</span>
        <input type="file" accept=".csv,.json" hidden onChange={(e) => load(e.target.files[0])} />
      </label>
      <p className="muted" style={{ marginTop: 10, fontSize: 15 }}>
        Templates: <a href="#" onClick={(e) => { e.preventDefault(); download('spotlight-questions.csv', CSV_TEMPLATE); }}>CSV</a> and <a href="#" onClick={(e) => { e.preventDefault(); download('spotlight-questions.json', JSON_TEMPLATE); }}>JSON</a>. You can also edit the sample questions below.
      </p>

      <div className="row" style={{ alignItems: 'center', margin: '40px 0 0' }}>
        <h2 style={{ fontSize: 34 }}>Questions ({qs.length})</h2>
        <button className="btn ghost sm" style={{ flex: 'none' }} onClick={() => setQs([...qs, blankQuestion()])}>Add question</button>
      </div>

      {qs.map((x, i) => (
        <div className="card" key={i}>
          <div className="head"><span>{i + 1}</span>
            <span>
              <button className="btn ghost sm" aria-label="Move up" onClick={() => move(i, -1)}>Up</button>{' '}
              <button className="btn ghost sm" aria-label="Move down" onClick={() => move(i, 1)}>Down</button>{' '}
              <button className="btn ghost sm" aria-label="Delete question" onClick={() => setQs(qs.filter((_, j) => j !== i))}>Delete</button>
            </span></div>
          <label htmlFor={'q' + i}>Question</label>
          <textarea id={'q' + i} value={x.q} onChange={(e) => edit(i, { q: e.target.value })} />
          <p className="muted" style={{ margin: '16px 0 8px', fontSize: 15 }}>Answers. Select the correct one. Leave C and D empty for a two-answer question.</p>
          <div className="opts">
            {x.options.map((o, k) => (
              <div className="oi" key={k}>
                <input type="radio" name={'c' + i} checked={x.correct === k} onChange={() => edit(i, { correct: k })} aria-label={`Answer ${LET[k]} is correct`} />
                <input value={o} placeholder={`Answer ${LET[k]}`} onChange={(e) => setOpt(i, k, e.target.value)} aria-label={`Answer ${LET[k]}`} />
              </div>
            ))}
          </div>
          <label htmlFor={'n' + i} style={{ marginTop: 16 }}>Note shown with the answer (optional)</label>
          <input id={'n' + i} value={x.note} onChange={(e) => edit(i, { note: e.target.value })} />
        </div>
      ))}

      <div className="sticky">
        <span className="muted">{qs.length} questions, {limit} seconds each{err && <span className="err" style={{ marginLeft: 14 }}>{err}</span>}</span>
        <button className="btn" onClick={open} disabled={busy}>{busy ? 'Opening…' : `Open game with ${qs.length} questions`}</button>
      </div>
    </div>
  );
}
