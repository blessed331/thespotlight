import { ROUND_PCT } from '@/lib/config';

const L = ['A', 'B', 'C', 'D'];

export const SAMPLE = [
  { q: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1, note: 'Iron oxide on its surface gives Mars its colour.', round: 1 },
  { q: 'How many minutes are in a full day?', options: ['1,240', '1,440', '1,640', '2,400'], correct: 1, note: '24 hours x 60 minutes.', round: 1 },
  { q: 'Which of these is the largest ocean?', options: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], correct: 3, note: '', round: 2 },
  { q: 'What does "ROI" stand for in business?', options: ['Rate of Interest', 'Return on Investment', 'Reach of Influence', 'Round of Income'], correct: 1, note: '', round: 2 },
  { q: 'Which element has the chemical symbol "Au"?', options: ['Silver', 'Aluminium', 'Gold', 'Argon'], correct: 2, note: 'From the Latin "aurum".', round: 3 },
];

export const blankQuestion = (round = 1) => ({ q: '', options: ['', '', '', ''], correct: 0, note: '', round });

function pickCorrect(c, opts) {
  const s = String(c ?? '').trim();
  if (!s) return -1;
  const i = L.indexOf(s.toUpperCase());
  if (s.length === 1 && i >= 0) return i;
  if (/^[1-4]$/.test(s)) return +s - 1;
  return opts.findIndex((o) => o.trim().toLowerCase() === s.toLowerCase());
}

// Turns loose input into editor-ready questions (always 4 option slots).
export function fromRaw(items) {
  return items.map((r) => {
    const opts = Array.isArray(r.options) ? r.options : [r.option_a, r.option_b, r.option_c, r.option_d];
    const options = [0, 1, 2, 3].map((i) => String(opts[i] ?? '').trim());
    const c = pickCorrect(r.correct, options);
    const rd = Math.floor(+r.round);
    return { q: String(r.question ?? r.q ?? '').trim(), options, correct: c < 0 ? 0 : c, note: String(r.note ?? '').trim(), round: rd >= 1 && rd <= ROUND_PCT.length ? rd : 1 };
  });
}

// Validates the editor list and returns what the server stores.
export function finalize(list) {
  if (!list.length) return { questions: [] };
  const questions = [];
  for (let n = 0; n < list.length; n++) {
    const x = list[n];
    const filled = x.options.map((o, i) => ({ o: o.trim(), i })).filter((p) => p.o);
    if (!x.q.trim()) return { error: `Question ${n + 1} has no text.` };
    if (filled.length < 2) return { error: `Question ${n + 1} needs at least two answers.` };
    const correct = filled.findIndex((p) => p.i === x.correct);
    if (correct < 0) return { error: `Question ${n + 1}: the correct answer is blank.` };
    questions.push({ q: x.q.trim(), options: filled.map((p) => p.o), correct, note: x.note.trim(), round: x.round || 1 });
  }
  questions.sort((a, b) => a.round - b.round);
  const used = [...new Set(questions.map((x) => x.round))];
  for (let i = 0; i < used.length; i++) if (used[i] !== i + 1) return { error: `Round ${i + 1} has no questions, but a later round does. Fill the rounds in order.` };
  return { questions };
}

export function parseCSV(text) {
  const rows = []; let r = [], c = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else quoted = false; } else c += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { r.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; r.push(c); c = ''; rows.push(r); r = []; }
    else c += ch;
  }
  if (c || r.length) { r.push(c); rows.push(r); }
  return rows.filter((row) => row.some((x) => x.trim()));
}

export function parseFile(name, text) {
  if (/\.json$/i.test(name)) {
    const j = JSON.parse(text);
    return fromRaw(Array.isArray(j) ? j : j.questions);
  }
  let rows = parseCSV(text);
  if (rows.length && /^question$/i.test(rows[0][0].trim())) rows = rows.slice(1);
  return fromRaw(rows.map((c) => ({ question: c[0], option_a: c[1], option_b: c[2], option_c: c[3], option_d: c[4], correct: c[5], note: c[6], round: c[7] })));
}

export const CSV_TEMPLATE =
  'question,option_a,option_b,option_c,option_d,correct,note,round\n' +
  '"Which planet is known as the Red Planet?",Venus,Mars,Jupiter,Mercury,B,Optional note shown with the answer,1\n';

export const JSON_TEMPLATE = JSON.stringify(
  [{ question: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 'B', note: 'Optional note shown with the answer', round: 1 }],
  null, 2);
