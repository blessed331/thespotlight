create table games (
  id uuid primary key default gen_random_uuid(),
  pin text unique not null,
  title text not null,
  host_token text not null,
  status text not null default 'lobby',
  idx int not null default -1,
  starts_at timestamptz,
  limit_s int not null default 15,
  questions jsonb not null,
  created_at timestamptz not null default now()
);
create table players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  name text not null,
  department text,
  joined_at timestamptz not null default now()
);
create unique index players_unique_name on players (game_id, lower(name));
create table answers (
  game_id uuid not null references games(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  q int not null,
  choice int not null,
  points int not null,
  primary key (player_id, q)
);
create index answers_by_game on answers (game_id, q);

create or replace function standings(gid uuid)
returns table (name text, department text, score bigint, correct bigint)
language sql stable as $$
  select p.name, p.department, coalesce(sum(a.points), 0), count(a.points) filter (where a.points > 0)
  from players p left join answers a on a.player_id = p.id
  where p.game_id = gid group by p.id order by 3 desc, 4 desc, p.joined_at
$$;

-- Lock the tables: only the server (service role key) can read or write.
alter table games enable row level security;
alter table players enable row level security;
alter table answers enable row level security;
