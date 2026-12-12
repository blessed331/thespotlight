'use client';
import { ROUND_PCT } from '@/lib/config';
import { blankQuestion } from '@/lib/parse';

const LET = ['A', 'B', 'C', 'D'];

// Questions grouped by round. `qs` is a flat list; each question has a `round`.
export default function RoundsEditor({ qs, setQs }) {
  const edit = (i, patch) => setQs((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setOpt = (i, k, v) => setQs((l) => l.map((x, j) => (j === i ? { ...x, options: x.options.map((o, m) => (m === k ? v : o)) } : x)));
  const move = (i, d) => setQs((l) => {
    const r = l[i].round; let j = i + d;
    while (j >= 0 && j < l.length && l[j].round !== r) j += d;
    if (j < 0 || j >= l.length) return l;
    const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  return ROUND_PCT.map((pct, ri) => {
    const r = ri + 1;
    const idxs = qs.map((_, i) => i).filter((i) => qs[i].round === r);
    return (
      <section className="rsec" key={r} aria-label={`Round ${r}`}>
        <div className="head2">
          <div>
            <h2 style={{ fontSize: 30 }}>Round {r}</h2>
            <p className="muted" style={{ fontSize: 15 }}>{r === 1 ? 'Everyone with a ticket plays.' : `The top ${pct}% of Round 1’s players qualify.`} {idxs.length} {idxs.length === 1 ? 'question' : 'questions'}</p>
          </div>
          <button className="btn ghost sm" onClick={() => setQs((l) => [...l, blankQuestion(r)])}>Add question to round {r}</button>
        </div>
        {idxs.length === 0 && <div className="card"><p className="muted">No questions in this round yet.</p></div>}
        {idxs.map((i, n) => {
          const x = qs[i];
          return (
            <div className="card" key={i}>
              <div className="head"><span>Round {r}, question {n + 1}</span>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select className="rsel" aria-label="Move to round" value={x.round} onChange={(e) => edit(i, { round: +e.target.value })}>{ROUND_PCT.map((_, k) => <option key={k} value={k + 1}>Round {k + 1}</option>)}</select>
                  <button className="btn ghost sm" aria-label="Move up" onClick={() => move(i, -1)}>Up</button>
                  <button className="btn ghost sm" aria-label="Move down" onClick={() => move(i, 1)}>Down</button>
                  <button className="btn ghost sm" aria-label="Delete question" onClick={() => setQs((l) => l.filter((_, j) => j !== i))}>Delete</button>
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
          );
        })}
      </section>
    );
  });
}
