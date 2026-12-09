import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { db, score, LEAD_MS, GRACE_MS } from '@/lib/server';

export const dynamic = 'force-dynamic';

const fail = (error, status = 400) => NextResponse.json({ error }, { status });
const ok = (d = {}) => NextResponse.json(d);
const clean = (s, n) => String(s ?? '').trim().slice(0, n);

async function getGame(pin) {
  const { data } = await db.from('games').select('*').eq('pin', String(pin)).maybeSingle();
  return data;
}

function checkQuestions(qs) {
  if (!Array.isArray(qs) || !qs.length || qs.length > 100) return null;
  const out = [];
  for (const x of qs) {
    const options = Array.isArray(x.options) ? x.options.map((o) => clean(o, 120)).filter(Boolean) : [];
    if (!clean(x.q, 300) || options.length < 2 || options.length > 4) return null;
    if (!Number.isInteger(x.correct) || x.correct < 0 || x.correct >= options.length) return null;
    out.push({ q: clean(x.q, 300), options, correct: x.correct, note: clean(x.note, 300) });
  }
  return out;
}

const actions = {
  async create(b) {
    if (process.env.HOST_PASSWORD && b.password !== process.env.HOST_PASSWORD) return fail('Wrong host password.', 401);
    const questions = checkQuestions(b.questions);
    if (!questions) return fail('The questions are not valid.');
    const limit = [10, 15, 20, 30, 45, 60].includes(b.limit) ? b.limit : 15;
    await db.from('games').delete().lt('created_at', new Date(Date.now() - 3 * 864e5).toISOString());
    for (let i = 0; i < 8; i++) {
      const pin = String(100000 + Math.floor(Math.random() * 900000));
      const hostToken = randomBytes(12).toString('hex');
      const { error } = await db.from('games').insert({
        pin, title: clean(b.title, 80) || 'The Spotlight Quiz', host_token: hostToken, limit_s: limit, questions,
      });
      if (!error) return ok({ pin, hostToken });
      if (error.code !== '23505') return fail(error.message, 500);
    }
    return fail('Could not create a game. Try again.', 500);
  },

  async join(b) {
    const g = await getGame(b.pin);
    if (!g) return fail('No game with that PIN.', 404);
    if (g.status !== 'lobby') return fail('This game has already started.');
    const name = clean(b.name, 24);
    if (!name) return fail('Enter your name.');
    const { data, error } = await db.from('players')
      .insert({ game_id: g.id, name, department: clean(b.department, 24) || null }).select('id').single();
    if (error) return fail(error.code === '23505' ? 'That name is taken. Add an initial or pick another.' : error.message);
    return ok({ playerId: data.id });
  },

  async state(b) {
    const g = await getGame(b.pin);
    if (!g) return fail('Game not found.', 404);
    const host = !!b.hostToken && b.hostToken === g.host_token;
    const q = g.questions[g.idx];
    const live = g.status !== 'lobby' && g.status !== 'finished' && q;
    const out = {
      now: Date.now(), status: g.status, idx: g.idx, total: g.questions.length, title: g.title,
      startsAt: g.starts_at ? Date.parse(g.starts_at) : null, limitMs: g.limit_s * 1000,
      q: live ? { text: q.q, options: q.options } : null,
    };
    const { data: players } = await db.from('players').select('id,name,department').eq('game_id', g.id);
    out.playerCount = players.length;

    if (host) {
      out.host = true;
      if (g.status === 'lobby') out.players = players.map((p) => ({ name: p.name, department: p.department }));
      if (g.status === 'question') {
        const { count } = await db.from('answers').select('*', { count: 'exact', head: true }).eq('game_id', g.id).eq('q', g.idx);
        out.answered = count || 0;
      }
      if (g.status === 'reveal') {
        const { data } = await db.from('answers').select('choice').eq('game_id', g.id).eq('q', g.idx);
        out.counts = q.options.map((_, i) => data.filter((a) => a.choice === i).length);
        out.correct = q.correct;
        out.note = q.note;
      }
      if (g.status === 'leaderboard' || g.status === 'finished') {
        const { data } = await db.rpc('standings', { gid: g.id });
        out.standings = g.status === 'finished' ? data : data.slice(0, 5);
      }
      return ok(out);
    }

    const me = players.find((p) => p.id === b.playerId);
    if (!me) return fail('Player not found.', 404);
    const { data: mine } = await db.from('answers').select('q,choice,points').eq('player_id', me.id);
    const cur = mine.find((a) => a.q === g.idx);
    out.me = { name: me.name };
    out.score = mine.reduce((s, a) => s + a.points, 0);
    out.myChoice = cur ? cur.choice : null;
    if (g.status === 'reveal' || g.status === 'leaderboard') {
      out.correct = q.correct;
      out.gained = cur ? cur.points : 0;
    }
    return ok(out);
  },

  async next(b) {
    const g = await getGame(b.pin);
    if (!g || b.hostToken !== g.host_token) return fail('Not allowed.', 403);
    if (g.status !== b.from || g.idx !== b.idx) return ok(); // already moved on
    const last = g.idx >= g.questions.length - 1;
    let u;
    if (g.status === 'lobby' || g.status === 'leaderboard')
      u = { status: 'question', idx: g.idx + 1, starts_at: new Date(Date.now() + LEAD_MS).toISOString() };
    else if (g.status === 'question') u = { status: 'reveal' };
    else if (g.status === 'reveal') u = { status: last ? 'finished' : 'leaderboard' };
    else return ok();
    await db.from('games').update(u).eq('id', g.id).eq('status', g.status).eq('idx', g.idx);
    return ok();
  },

  async answer(b) {
    const g = await getGame(b.pin);
    if (!g || g.status !== 'question') return fail('Too late.');
    const q = g.questions[g.idx];
    const limit = g.limit_s * 1000;
    const elapsed = Date.now() - Date.parse(g.starts_at);
    if (elapsed < -300 || elapsed > limit + GRACE_MS) return fail('Too late.');
    const c = Number(b.choice);
    if (!Number.isInteger(c) || c < 0 || c >= q.options.length) return fail('Pick one of the answers.');
    const points = c === q.correct ? score(Math.max(0, elapsed), limit) : 0;
    const { error } = await db.from('answers').insert({ game_id: g.id, player_id: b.playerId, q: g.idx, choice: c, points });
    if (error && error.code !== '23505') return fail('Could not save your answer.', 500);
    return ok();
  },
};

export async function POST(req, { params }) {
  const run = actions[params.action];
  if (!run) return fail('Unknown action.', 404);
  let body = {};
  try { body = await req.json(); } catch {}
  try { return await run(body); } catch (e) { return fail('Server error: ' + e.message, 500); }
}
