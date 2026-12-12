import { NextResponse } from 'next/server';
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { sql, score, LEAD_MS, GRACE_MS } from '@/lib/server';
import { ROUND_PCT } from '@/lib/config';

export const dynamic = 'force-dynamic';

const COOKIE = 'qk_s';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BAD_Q = 'The questions are not valid. Fill the rounds in order and give every question text and two answers.';

const fail = (error, status = 400) => NextResponse.json({ error }, { status });
const ok = (d = {}) => NextResponse.json(d);
const clean = (s, n) => String(s ?? '').trim().slice(0, n);
const makeCode = () => Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
const num = (v) => (v == null ? null : Number(v));

function hashPw(pw) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(pw, salt, 64).toString('hex');
}
function checkPw(pw, stored) {
  const [salt, h] = stored.split(':');
  const a = Buffer.from(h, 'hex'), b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function sessionHost(req) {
  const t = req.cookies.get(COOKIE)?.value;
  if (!t) return null;
  const r = await sql`select h.id, h.name, h.email from sessions s join hosts h on h.id = s.host_id where s.token = ${t} and s.expires_at > now()`;
  return r[0] || null;
}

async function loginAs(host) {
  const token = randomBytes(24).toString('hex');
  await sql`insert into sessions (token, host_id, expires_at) values (${token}, ${host.id}, now() + interval '30 days')`;
  const res = ok({ host: { name: host.name, email: host.email } });
  res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
  return res;
}

async function getGame(pin) {
  const r = await sql`select * from games where pin = ${String(pin)}`;
  const g = r[0];
  if (g) g.questions = g.questions.map((x) => ({ ...x, round: x.round || 1 })); // older games have no rounds: treat as round 1
  return g;
}

async function ownGame(b, ctx) {
  if (!ctx.host) return [null, fail('Sign in to continue.', 401)];
  const g = await getGame(b.pin);
  if (!g || g.host_id !== ctx.host.id) return [null, fail('Not allowed.', 403)];
  return [g, null];
}

function checkQuestions(qs) {
  if (!Array.isArray(qs) || qs.length > 100) return null;
  const out = [];
  for (const x of qs) {
    const options = Array.isArray(x.options) ? x.options.map((o) => clean(o, 120)).filter(Boolean) : [];
    if (!clean(x.q, 300) || options.length < 2 || options.length > 4) return null;
    if (!Number.isInteger(x.correct) || x.correct < 0 || x.correct >= options.length) return null;
    const round = Number.isInteger(x.round) && x.round >= 1 && x.round <= ROUND_PCT.length ? x.round : 1;
    out.push({ q: clean(x.q, 300), options, correct: x.correct, note: clean(x.note, 300), round });
  }
  out.sort((a, b) => a.round - b.round);
  const used = [...new Set(out.map((x) => x.round))];
  if (used.some((r, i) => r !== i + 1)) return null;
  return out;
}

// End of round r: only the top share of Round 1's players go on. Everyone else is marked out.
async function cutRound(g, r) {
  const c = (await sql`select count(*)::int as n, count(*) filter (where round_out is null)::int as active from players where game_id = ${g.id}`)[0];
  const k = Math.min(c.active, Math.max(1, Math.ceil((c.n * (ROUND_PCT[r] ?? 100)) / 100)));
  await sql`update players p set round_out = ${r} from standings(${g.id}::uuid) s where p.id = s.pid and s.pos > ${k} and p.round_out is null`;
}

const actions = {
  // ---------- host accounts ----------
  async me(b, ctx) {
    return ok({ host: ctx.host ? { name: ctx.host.name, email: ctx.host.email } : null, signupCodeRequired: !!process.env.HOST_SIGNUP_CODE });
  },

  async signup(b) {
    if (process.env.HOST_SIGNUP_CODE && b.code !== process.env.HOST_SIGNUP_CODE) return fail('That invite code is not right.', 401);
    const name = clean(b.name, 60), email = clean(b.email, 120).toLowerCase(), pw = String(b.password ?? '');
    if (!name) return fail('Enter your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Enter a valid email address.');
    if (pw.length < 8) return fail('Use a password of at least 8 characters.');
    const r = await sql`insert into hosts (email, name, pw) values (${email}, ${name}, ${hashPw(pw)}) on conflict do nothing returning id, name, email`;
    if (!r.length) return fail('An account with that email already exists. Sign in instead.');
    return loginAs(r[0]);
  },

  async login(b) {
    const email = clean(b.email, 120).toLowerCase();
    const r = await sql`select id, name, email, pw from hosts where lower(email) = ${email}`;
    if (!r.length || !checkPw(String(b.password ?? ''), r[0].pw)) return fail('Wrong email or password.', 401);
    return loginAs(r[0]);
  },

  async logout(b, ctx) {
    const t = ctx.req.cookies.get(COOKIE)?.value;
    if (t) await sql`delete from sessions where token = ${t}`;
    const res = ok();
    res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
    return res;
  },

  async games(b, ctx) {
    if (!ctx.host) return fail('Sign in to continue.', 401);
    const rows = await sql`
      select g.pin, g.title, g.status, g.created_at, g.require_ticket, jsonb_array_length(g.questions) as total,
        (select count(*)::int from tickets t where t.game_id = g.id) as tickets,
        (select count(*)::int from players p where p.game_id = g.id) as players
      from games g where g.host_id = ${ctx.host.id} order by g.created_at desc limit 50`;
    return ok({ games: rows });
  },

  async deletegame(b, ctx) {
    const [g, err] = await ownGame(b, ctx);
    if (err) return err;
    await sql`delete from games where id = ${g.id}`;
    return ok();
  },

  // ---------- creating and managing a game ----------
  async create(b, ctx) {
    if (!ctx.host) return fail('Sign in to continue.', 401);
    const questions = checkQuestions(b.questions);
    if (!questions) return fail(BAD_Q);
    const limit = [10, 15, 20, 30, 45, 60].includes(b.limit) ? b.limit : 15;
    const title = clean(b.title, 80) || 'Qwik Game';
    const requireTicket = b.requireTicket !== false;
    const ticketLimit = requireTicket && b.ticketLimit ? Math.max(1, Math.floor(+b.ticketLimit) || 1) : null;
    const sched = Number.isFinite(+b.scheduledMs) && +b.scheduledMs > 0 ? Math.floor(+b.scheduledMs) : null;
    for (let i = 0; i < 8; i++) {
      const pin = String(100000 + Math.floor(Math.random() * 900000));
      const r = await sql`
        insert into games (host_id, pin, title, limit_s, questions, require_ticket, ticket_limit, scheduled_ms)
        values (${ctx.host.id}, ${pin}, ${title}, ${limit}, ${JSON.stringify(questions)}::jsonb, ${requireTicket}, ${ticketLimit}, ${sched})
        on conflict (pin) do nothing returning pin`;
      if (r.length) return ok({ pin });
    }
    return fail('Could not create a game. Try again.', 500);
  },

  async settings(b, ctx) {
    const [g, err] = await ownGame(b, ctx);
    if (err) return err;
    if (typeof b.ticketsOpen === 'boolean') await sql`update games set tickets_open = ${b.ticketsOpen} where id = ${g.id}`;
    if (typeof b.locked === 'boolean') await sql`update games set locked = ${b.locked} where id = ${g.id}`;
    if (b.lobbyOpen === true) await sql`update games set lobby_open = true where id = ${g.id}`;
    if ('ticketLimit' in b) {
      const n = b.ticketLimit == null || b.ticketLimit === '' ? null : Math.max(1, Math.floor(+b.ticketLimit) || 1);
      await sql`update games set ticket_limit = ${n} where id = ${g.id}`;
    }
    return ok();
  },

  async loadquestions(b, ctx) {
    const [g, err] = await ownGame(b, ctx);
    if (err) return err;
    return ok({
      title: g.title, limit: g.limit_s, status: g.status,
      questions: g.questions.map((x) => ({ q: x.q, options: [0, 1, 2, 3].map((i) => x.options[i] ?? ''), correct: x.correct, note: x.note || '', round: x.round })),
    });
  },

  async savequestions(b, ctx) {
    const [g, err] = await ownGame(b, ctx);
    if (err) return err;
    if (g.status !== 'lobby') return fail('The game has started, so the questions are locked.');
    const questions = checkQuestions(b.questions);
    if (!questions) return fail(BAD_Q);
    const limit = [10, 15, 20, 30, 45, 60].includes(b.limit) ? b.limit : g.limit_s;
    const title = clean(b.title, 80) || g.title;
    await sql`update games set questions = ${JSON.stringify(questions)}::jsonb, limit_s = ${limit}, title = ${title} where id = ${g.id}`;
    return ok();
  },

  // ---------- tickets (public) ----------
  async ticketinfo(b) {
    const r = await sql`select g.title, g.status, g.require_ticket, g.tickets_open, g.ticket_limit, g.locked, g.scheduled_ms, g.lobby_open, h.name as host,
        (select count(*)::int from tickets t where t.game_id = g.id) as claimed
      from games g join hosts h on h.id = g.host_id where g.pin = ${String(b.pin)}`;
    const g = r[0];
    if (!g) return fail('No game with that PIN.', 404);
    const full = g.ticket_limit != null && g.claimed >= g.ticket_limit;
    return ok({
      title: g.title, host: g.host, requireTicket: g.require_ticket, status: g.status, locked: g.locked,
      limit: g.ticket_limit, claimed: g.claimed, full, scheduledMs: num(g.scheduled_ms), lobbyOpen: g.lobby_open,
      open: g.require_ticket && g.tickets_open && g.status === 'lobby' && !full,
    });
  },

  async claim(b) {
    const g = await getGame(b.pin);
    if (!g) return fail('No game with that PIN.', 404);
    if (!g.require_ticket) return fail('This game does not use tickets. Join with the PIN when the host opens the game.');
    if (g.status !== 'lobby' || !g.tickets_open) return fail('Tickets for this game are closed.');
    const name = clean(b.name, 24);
    if (!name) return fail('Enter your name.');
    const dept = clean(b.department, 24) || null;
    for (let i = 0; i < 3; i++) {
      const code = makeCode();
      try {
        const r = await sql`
          insert into tickets (game_id, code, name, department)
          select ${g.id}::uuid, ${code}, ${name}, ${dept}
          where ${g.ticket_limit}::int is null or (select count(*) from tickets where game_id = ${g.id}::uuid) < ${g.ticket_limit}::int
          returning code`;
        if (!r.length) return fail('All tickets for this game have been taken.');
        return ok({ code: r[0].code, name, title: g.title });
      } catch (e) {
        if (e.code === '23505' && e.constraint === 'tickets_name') return fail('That name already has a ticket. Add an initial or use another name.');
        if (e.code !== '23505') throw e;
      }
    }
    return fail('Could not issue a ticket. Try again.', 500);
  },

  // Lost your code (closed the tab, cleared storage, new phone)? Name, plus department if the ticket has one, gets it back.
  async recoverticket(b) {
    const g = await getGame(b.pin);
    if (!g) return fail('No game with that PIN.', 404);
    const name = clean(b.name, 24).toLowerCase();
    const dept = clean(b.department, 24).toLowerCase();
    const NOPE = 'No ticket matches those details. Use the exact name and department you signed up with, or ask the host, who can see every ticket code.';
    if (!name) return fail(NOPE, 404);
    const t = (await sql`select code, name, department from tickets where game_id = ${g.id} and lower(name) = ${name}`)[0];
    if (!t || (t.department && t.department.toLowerCase() !== dept)) return fail(NOPE, 404);
    return ok({ code: t.code, name: t.name, title: g.title });
  },

  async findticket(b) {
    const code = clean(b.code, 12).toUpperCase();
    const r = await sql`select g.pin from tickets t join games g on g.id = t.game_id where t.code = ${code}`;
    if (!r.length) return fail('That ticket code was not found. Check it and try again.', 404);
    return ok({ pin: r[0].pin });
  },

  // ---------- joining ----------
  async join(b) {
    const g = await getGame(b.pin);
    if (!g) return fail('No game with that PIN.', 404);
    if (g.require_ticket) {
      const code = clean(b.ticket, 12).toUpperCase();
      const t = (await sql`select * from tickets where game_id = ${g.id} and code = ${code}`)[0];
      if (!t) return fail('That ticket code was not found. Check it and try again.');
      if (t.player_id) return ok({ playerId: t.player_id }); // coming back after a refresh
      if (!g.lobby_open) return ok({ waiting: true, scheduledMs: num(g.scheduled_ms), now: Date.now() });
      if (g.status !== 'lobby') return fail('This game has already started.');
      if (g.locked) return fail('The host has locked the lobby.');
      const p = await sql`insert into players (game_id, name, department) values (${g.id}, ${t.name}, ${t.department}) returning id`;
      await sql`update tickets set player_id = ${p[0].id} where id = ${t.id}`;
      return ok({ playerId: p[0].id });
    }
    if (!g.lobby_open) return fail('The host has not opened the lobby yet.');
    if (g.status !== 'lobby') return fail('This game has already started.');
    if (g.locked) return fail('The host has locked the lobby.');
    const name = clean(b.name, 24);
    if (!name) return fail('Enter your name.');
    try {
      const r = await sql`insert into players (game_id, name, department) values (${g.id}, ${name}, ${clean(b.department, 24) || null}) returning id`;
      return ok({ playerId: r[0].id });
    } catch (e) {
      if (e.code === '23505') return fail('That name is taken. Add an initial or pick another.');
      throw e;
    }
  },

  // ---------- live game ----------
  async state(b, ctx) {
    const g = await getGame(b.pin);
    if (!g) return fail('Game not found.', 404);
    const host = !!ctx.host && ctx.host.id === g.host_id;
    if (!host && !b.playerId) return fail('Sign in as the host of this game.', 403);
    const qs = g.questions;
    const q = qs[g.idx];
    const live = g.status !== 'lobby' && g.status !== 'finished' && q;
    const rounds = qs.length ? qs[qs.length - 1].round : 0;
    const out = {
      now: Date.now(), status: g.status, idx: g.idx, total: qs.length, title: g.title, rounds,
      startsAt: num(g.starts_ms), limitMs: g.limit_s * 1000,
      q: live ? { text: q.q, options: q.options } : null,
    };
    if (q) {
      const first = qs.findIndex((x) => x.round === q.round);
      out.round = q.round;
      out.qn = g.idx - first + 1;
      out.roundTotal = qs.filter((x) => x.round === q.round).length;
    }
    const c = (await sql`select count(*)::int as n, count(*) filter (where round_out is null)::int as active from players where game_id = ${g.id}`)[0];
    out.playerCount = c.n;
    out.activeCount = c.active;

    if (host) {
      out.host = true;
      out.requireTicket = g.require_ticket; out.ticketsOpen = g.tickets_open; out.ticketLimit = g.ticket_limit; out.locked = g.locked;
      out.lobbyOpen = g.lobby_open; out.scheduledMs = num(g.scheduled_ms);
      if (g.status === 'lobby') {
        out.roundSizes = Array.from({ length: rounds }, (_, i) => qs.filter((x) => x.round === i + 1).length);
        out.people = g.require_ticket
          ? await sql`select name, department, code, (player_id is not null) as joined from tickets where game_id = ${g.id} order by created_at`
          : await sql`select name, department, true as joined from players where game_id = ${g.id} order by joined_at`;
        out.ticketCount = g.require_ticket ? out.people.length : 0;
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
      if (g.status === 'leaderboard' || g.status === 'roundend' || g.status === 'finished') {
        const data = await sql`select name, department, score::int as score, correct::int as correct, total_ms::int as total_ms, round_out, pos::int as pos from standings(${g.id}::uuid)`;
        out.standings = g.status === 'leaderboard' ? data.slice(0, 5) : data;
        if (g.status === 'roundend') out.through = data.filter((p) => p.round_out == null).length;
      }
      return ok(out);
    }

    if (!UUID.test(String(b.playerId))) return fail('Player not found.', 404);
    const me = (await sql`select id, name, round_out from players where id = ${b.playerId}::uuid and game_id = ${g.id}`)[0];
    if (!me) return fail('Player not found.', 404);
    const mine = await sql`select q, choice, points, ms from answers where player_id = ${me.id}`;
    const cur = mine.find((a) => a.q === g.idx);
    out.me = { name: me.name };
    out.score = mine.reduce((s, a) => s + a.points, 0);
    out.totalMs = mine.reduce((s, a) => s + a.ms, 0);
    out.myChoice = cur ? cur.choice : null;
    out.myMs = cur ? cur.ms : null;
    out.outAfter = me.round_out; // null = still in the game
    if (g.status === 'reveal' || g.status === 'leaderboard') {
      out.correct = q.correct;
      out.gained = cur ? cur.points : 0;
    }
    if (g.status === 'roundend') {
      // Rank is shown after rounds that lead to another round, so players know if they qualified.
      const r = await sql`select pos::int as pos from standings(${g.id}::uuid) where pid = ${me.id}::uuid`;
      out.pos = r[0]?.pos;
      out.through = me.round_out == null;
    }
    return ok(out);
  },

  async next(b, ctx) {
    const [g, err] = await ownGame(b, ctx);
    if (err) return err;
    if (b.end) {
      await sql`update games set status = 'finished' where id = ${g.id} and status <> 'finished'`;
      return ok();
    }
    if (g.status !== b.from || g.idx !== b.idx) return ok(); // already moved on
    if (g.status === 'lobby' && !g.questions.length) return fail('Add at least one question before starting.');
    const last = g.idx >= g.questions.length - 1;
    if (g.status === 'lobby' || g.status === 'leaderboard' || g.status === 'roundend') {
      await sql`update games set status = 'question', idx = ${g.idx + 1}, starts_ms = ${Date.now() + LEAD_MS}, locked = true
                where id = ${g.id} and status = ${g.status} and idx = ${g.idx}`;
    } else if (g.status === 'question') {
      await sql`update games set status = 'reveal' where id = ${g.id} and status = ${g.status} and idx = ${g.idx}`;
    } else if (g.status === 'reveal') {
      const round = g.questions[g.idx].round;
      const endOfRound = !last && g.questions[g.idx + 1].round !== round;
      const to = last ? 'finished' : endOfRound ? 'roundend' : 'leaderboard';
      const u = await sql`update games set status = ${to} where id = ${g.id} and status = ${g.status} and idx = ${g.idx} returning id`;
      if (u.length && to === 'roundend') await cutRound(g, round);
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
      from players p where p.id = ${b.playerId}::uuid and p.game_id = ${g.id}::uuid and p.round_out is null
      on conflict do nothing`;
    return ok();
  },
};

export async function POST(req, { params }) {
  const run = actions[params.action];
  if (!run) return fail('Unknown action.', 404);
  let body = {};
  try { body = await req.json(); } catch {}
  try {
    const host = req.cookies.get(COOKIE) ? await sessionHost(req) : null;
    return await run(body, { req, host });
  } catch (e) { return fail('Server error: ' + e.message, 500); }
}
