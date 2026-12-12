-- Qwik v3 schema for a FRESH Neon database. WARNING: deletes existing Qwik tables.
-- Already running v2? Use neon/migrate-v3.sql instead.
drop table if exists answers, tickets, players, games, sessions, hosts cascade;
drop function if exists standings(uuid);

create table hosts (id uuid primary key default gen_random_uuid(), email text not null, name text not null, pw text not null, created_at timestamptz not null default now());
create unique index hosts_email on hosts (lower(email));
create table sessions (token text primary key, host_id uuid not null references hosts(id) on delete cascade, expires_at timestamptz not null);

create table games (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references hosts(id) on delete cascade,
  pin text unique not null, title text not null,
  status text not null default 'lobby', idx int not null default -1, starts_ms bigint,
  limit_s int not null default 15, questions jsonb not null,
  require_ticket boolean not null default true, tickets_open boolean not null default true, ticket_limit int,
  locked boolean not null default false, scheduled_ms bigint, lobby_open boolean not null default false,
  created_at timestamptz not null default now()
);
create index games_by_host on games (host_id, created_at desc);

create table players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  name text not null, department text, round_out int, joined_at timestamptz not null default now()
);
create unique index players_unique_name on players (game_id, lower(name));

create table tickets (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  code text not null, name text not null, department text,
  player_id uuid references players(id) on delete set null, created_at timestamptz not null default now()
);
create unique index tickets_name on tickets (game_id, lower(name));
create unique index tickets_code on tickets (code);

create table answers (
  game_id uuid not null references games(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  q int not null, choice int not null, points int not null, ms int not null default 0,
  primary key (player_id, q)
);
create index answers_by_game on answers (game_id, q);

create function standings(gid uuid)
returns table (pid uuid, name text, department text, score bigint, correct bigint, total_ms bigint, round_out int, pos bigint)
language sql stable as $$
  select p.id, p.name, p.department,
    coalesce(sum(a.points), 0), count(a.points) filter (where a.points > 0), coalesce(sum(a.ms), 0), p.round_out,
    row_number() over (order by coalesce(sum(a.points), 0) desc, coalesce(sum(a.ms), 0) asc, p.joined_at)
  from players p left join answers a on a.player_id = p.id
  where p.game_id = gid group by p.id
  order by 4 desc, 6 asc, p.joined_at
$$;
