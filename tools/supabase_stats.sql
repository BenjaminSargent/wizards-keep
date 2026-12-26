-- One-time setup for Wizard's Keep play stats. Safe to run again: it keeps the stats and the report key.
-- What is stored: a random number per device, the day, and what happened in the game. No names, save codes, or addresses.
-- The table cannot be read or listed from the game. The game can only add to it (keep_track), and the report needs the key shown at the end.
create table if not exists public.keep_stats (
  who text not null, n int not null, day date not null, kind text not null, data jsonb not null default '{}', at timestamptz not null default now(),
  primary key (who, n)
);
create index if not exists keep_stats_day on public.keep_stats (day);
create table if not exists public.keep_stats_key (one boolean primary key default true check (one), key text not null);
insert into public.keep_stats_key (key) values (replace(gen_random_uuid()::text, '-', '')) on conflict do nothing;
alter table public.keep_stats enable row level security;
alter table public.keep_stats_key enable row level security;
revoke all on public.keep_stats, public.keep_stats_key from public, anon, authenticated;

-- Add a few events from one device. Sending the same ones twice changes nothing.
create or replace function public.keep_track(p_who text, p_events jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_who !~ '^[a-z0-9]{16}$' or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 60 or octet_length(p_events::text) > 20000 then raise exception 'bad stats'; end if;
  if (select count(*) from public.keep_stats s where s.who = p_who and s.at > now() - interval '1 day') > 600 then return false; end if;
  if (select c.reltuples from pg_catalog.pg_class c where c.oid = 'public.keep_stats'::regclass) > 1000000 then return false; end if;
  insert into public.keep_stats (who, n, day, kind, data)
  select p_who, (e->>'n')::int, least(greatest((e->>'day')::date, current_date - 30), current_date + 1), e->>'k', coalesce(e->'d', '{}')
  from jsonb_array_elements(p_events) e
  where e->>'k' in ('open', 'leave', 'end', 'reach', 'event') and octet_length(coalesce(e->'d', '{}')::text) < 600
  on conflict do nothing;
  return true;
end $$;

-- A player who turns the stats off takes everything from their device along.
create or replace function public.keep_forget(p_who text) returns void
language sql security definer set search_path = '' as $$ delete from public.keep_stats s where s.who = p_who $$;

-- Totals only, never single players. Null when the key is wrong.
create or replace function public.keep_report(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not exists (select 1 from public.keep_stats_key k where k.key = p_key) then return null; end if;
  with ev as (select s.*, case when jsonb_typeof(data->'t') = 'number' then (data->>'t')::numeric end t, case when jsonb_typeof(data->'w') = 'number' then (data->>'w')::numeric end w, case when jsonb_typeof(data->'s') = 'number' then least((data->>'s')::numeric, 86400) end s from public.keep_stats s),
  p as (select who, min(day) first, max(day) last, bool_or(kind = 'open' and data->>'new' = 'true') fresh, max(t * 1000 + w) filter (where kind in ('reach', 'end', 'leave')) far, sum(s) filter (where kind = 'leave') secs, count(*) filter (where kind = 'end') sieges from ev group by who),
  days as (select distinct who, day from ev where kind = 'open')
  select jsonb_build_object(
    'players', (select count(*) from p), 'fresh', (select count(*) from p where fresh), 'today', (select count(distinct who) from days where day = current_date), 'week', (select count(distinct who) from days where day > current_date - 7),
    'minutes', (select round(percentile_cont(0.5) within group (order by m)::numeric, 1) from (select sum(s) / 60 m from ev where kind = 'leave' group by who, day) x),
    'hours', (select round(percentile_cont(0.5) within group (order by secs / 3600)::numeric, 2) from p where secs is not null),
    'back', (select jsonb_agg(jsonb_build_object('day', g, 'of', (select count(*) from p where fresh and first + g < current_date), 'back', (select count(*) from p where fresh and first + g < current_date and exists (select 1 from days d where d.who = p.who and d.day = p.first + g))) order by g) from unnest(array[1, 3, 7, 14, 30]) g),
    'steps', (select jsonb_agg(jsonb_build_object('t', a, 'w', b, 'n', (select count(*) from p where fresh and far >= a * 1000 + b)) order by a, b) from (values (1, 2), (1, 5), (1, 10), (1, 20), (1, 30), (1, 40), (2, 10), (2, 30), (2, 60), (3, 30), (3, 60), (4, 30), (5, 30)) v(a, b)),
    'quit', (select coalesce(jsonb_agg(x), '[]') from (select floor(far / 1000)::int t, (floor(mod(far, 1000) / 5) * 5)::int w, count(*) n from p where fresh and last < current_date - 3 and far is not null group by 1, 2 order by n desc, 1, 2 limit 8) x),
    'killers', (select coalesce(jsonb_agg(x), '[]') from (select left(data->>'by', 20) k, count(*) n from ev where kind = 'end' and data->>'by' is not null group by 1 order by n desc limit 6) x),
    'daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (select day, count(distinct who) players, (select count(*) from p where p.first = d.day and fresh) fresh from days d where day > current_date - 14 group by day) x),
    'event', (select coalesce(jsonb_agg(x), '[]') from (select left(data->>'id', 20) id, count(distinct who) players, round(avg(l), 1) lit, count(*) filter (where l >= 14) done from (select who, data, max((data->>'lit')::numeric) over (partition by who, data->>'id') l, row_number() over (partition by who, data->>'id' order by n desc) rn from ev where kind = 'event' and jsonb_typeof(data->'lit') = 'number') y where rn = 1 group by 1 order by 1 desc) x)
  ) into r;
  return r;
end $$;

revoke all on function public.keep_track(text, jsonb), public.keep_forget(text), public.keep_report(text) from public;
grant execute on function public.keep_track(text, jsonb), public.keep_forget(text), public.keep_report(text) to anon;
notify pgrst, 'reload schema';
select key as "Your report key: keep it private" from public.keep_stats_key;
