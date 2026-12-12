-- Run this if you already have the v2 database (keeps your games and tickets).
alter table players add column if not exists round_out int;
alter table games add column if not exists scheduled_ms bigint;
alter table games add column if not exists lobby_open boolean not null default false;
update games set lobby_open = true where lobby_open = false and status <> 'lobby';
drop function if exists standings(uuid);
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
