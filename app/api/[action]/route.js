import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { sql, score, LEAD_MS, GRACE_MS } from '@/lib/server';

export const dynamic = 'force-dynamic';

const fail = (error, status = 400) => NextResponse.json({ error }, { status });
const ok = (d = {}) => NextResponse.json(d);
const clean = (s, n) => String(s ?? '').trim().slice(0, n);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getGame(pin) {
  const r = await sql`select * from games where pin = ${String(pin)}`;
  return r[0];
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
    const title = clean(b.title, 80) || 'The Spotlight Quiz';
    await sql`delete from games where created_at < now() - interval '3 days'`;
    for (let i = 0; i < 8; i++) {
      const pin = String(100000 + Math.floor(Math.random() * 900000));
      const hostToken = randomBytes(12).toString('hex');
      const r = await sql`
        insert into games (pin, title, host_token, limit_s, questions)
        values (${pin}, ${title}, ${hostToken}, ${limit}, ${JSON.stringify(questions)}::jsonb)
        on conflict (pin) do nothing returning pin`;
      if (r.length) return ok({ pin, hostToken });
    }
    return fail('Could not create a game. Try again.', 500);
  },

  async join(b) {
    const g = await getGame(b.pin);
    if (!g) return fail('No game with that PIN.', 404);
    if (g.status !== 'lobby') return fail('This game has already started.');
    const name = clean(b.name, 24);
    if (!name) return fail('Enter your name.');
    const dept = clean(b.department, 24) || null;
    try {
      const r = await sql`insert into players (game_id, name, department) values (${g.id}, ${name}, ${dept}) returning id`;
      return ok({ playerId: r[0].id });
    } catch (e) {
      if (e.code === '23505') return fail('That name is taken. Add an initial or pick another.');
      throw e;
    }
  },

  async state(b) {
    const g = await getGame(b.pin);
    if (!g) return fail('Game not found.', 404);
    const host = !!b.hostToken && b.hostToken === g.host_token;
    const q = g.questions[g.idx];
    const live = g.status !== 'lobby' && g.status !== 'finished' && q;
    const out = {
      now: Date.now(), status: g.status, idx: g.idx, total: g.questions.length, title: g.title,
      startsAt: g.starts_ms == null ? null : Number(g.starts_ms), limitMs: g.limit_s * 1000,
      q: live ? { text: q.q, options: q.options } : null,
    };
    const cnt = await sql`select count(*)::int as n from players where game_id = ${g.id}`;
    out.playerCount = cnt[0].n;

    if (host) {
      out.host = true;
      if (g.status === 'lobby') {
        out.players = await sql`select name, department from players where game_id = ${g.id} order by joined_at`;
      }
      if (g.status === 'question') {
        const r = await sql`select count(*)::int as n from answers where game_id = ${g.id} and q = ${g.idx}`;
        out.answered = r[0].n;
      }
      if (g.status === 'reveal') {
        const data = await sql`select choice from answers where game_id = ${g.id} and q = ${g.idx}`;
        out.counts = q.options.map((_, i) => data.filter((a) => a.choice === i).length);
        out.correct = q.correct;
        out.note = q.note;
      }
      if (g.status === 'leaderboard' || g.status === 'finished') {
       // const data = await sql`select name, department, score::int as score, correct::int as correct from standings(${g.id}::uuid)`;
                const data = await sql`select name, department, score::int as score, correct::int as correct, total_ms::int as total_ms from standings(${g.id}::uuid)`;
        out.standings = g.status === 'finished' ? data : data.slice(0, 5);
      }
      return ok(out);
    }

    if (!UUID.test(String(b.playerId))) return fail('Player not found.', 404);
    const meRows = await sql`select id, name from players where id = ${b.playerId}::uuid and game_id = ${g.id}`;
    const me = meRows[0];
    if (!me) return fail('Player not found.', 404);
    //const mine = await sql`select q, choice, points from answers where player_id = ${me.id}`;
        const mine = await sql`select q, choice, points, ms from answers where player_id = ${me.id}`;
    const cur = mine.find((a) => a.q === g.idx);
    out.me = { name: me.name };
    out.score = mine.reduce((s, a) => s + a.points, 0);
    out.totalMs = mine.reduce((s, a) => s + a.ms, 0);
    out.myMs = cur ? cur.ms : null;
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
    if (g.status === 'lobby' || g.status === 'leaderboard') {
      await sql`update games set status = 'question', idx = ${g.idx + 1}, starts_ms = ${Date.now() + LEAD_MS}
                where id = ${g.id} and status = ${g.status} and idx = ${g.idx}`;
    } else if (g.status === 'question') {
      await sql`update games set status = 'reveal' where id = ${g.id} and status = ${g.status} and idx = ${g.idx}`;
    } else if (g.status === 'reveal') {
      const to = last ? 'finished' : 'leaderboard';
      await sql`update games set status = ${to} where id = ${g.id} and status = ${g.status} and idx = ${g.idx}`;
    }
    return ok();
  },

  async answer(b) {
    const g = await getGame(b.pin);
    if (!g || g.status !== 'question') return fail('Too late.');
    if (!UUID.test(String(b.playerId))) return fail('Player not found.', 404);
    const q = g.questions[g.idx];
    const limit = g.limit_s * 1000;
    const elapsed = Date.now() - Number(g.starts_ms);
    if (elapsed < -300 || elapsed > limit + GRACE_MS) return fail('Too late.');
    const c = Number(b.choice);
    if (!Number.isInteger(c) || c < 0 || c >= q.options.length) return fail('Pick one of the answers.');
    const points = c === q.correct ? score(Math.max(0, elapsed), limit) : 0;
    await sql`
        insert into answers (game_id, player_id, q, choice, points, ms)
      select ${g.id}::uuid, p.id, ${g.idx}::int, ${c}::int, ${points}::int, ${Math.max(0, Math.round(elapsed))}::int
      from players p where p.id = ${b.playerId}::uuid and p.game_id = ${g.id}::uuid
      on conflict do nothing`;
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
