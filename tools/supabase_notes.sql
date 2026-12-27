-- One-time setup for player feedback in Wizard's Keep. Safe to run again: it keeps the notes.
-- Run tools/supabase_stats.sql first: reading the notes uses the same private report key.
-- What is stored: the mood picked, the words typed, and how far the player was. Nothing that says who wrote it.
create table if not exists public.keep_notes_box (
  id uuid primary key, mood smallint not null, body text not null, about jsonb not null default '{}', at timestamptz not null default now()
);
create index if not exists keep_notes_box_at on public.keep_notes_box (at);
alter table public.keep_notes_box enable row level security;
revoke all on public.keep_notes_box from public, anon, authenticated;

-- Leave one note. Sending it twice changes nothing. False means the box is full for now.
create or replace function public.keep_note(p_id uuid, p_mood int, p_text text, p_at jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_id is null or p_mood is null or p_mood not between 0 and 2 or p_text is null or char_length(p_text) > 1000 or p_at is null or jsonb_typeof(p_at) <> 'object' or octet_length(p_at::text) > 400 then raise exception 'bad note'; end if;
  if (select count(*) from public.keep_notes_box b where b.at > now() - interval '1 hour') >= 200 or (select count(*) from public.keep_notes_box) >= 20000 then return false; end if;
  insert into public.keep_notes_box (id, mood, body, about) values (p_id, p_mood, p_text, p_at) on conflict do nothing;
  return true;
end $$;

-- The newest notes, for whoever has the report key. Null when the key is wrong.
create or replace function public.keep_notes(p_key text, p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.keep_stats_key k where k.key = p_key) then return null; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (select b.mood, b.body, b.about, b.at from public.keep_notes_box b where b.at > now() - make_interval(days => p_days) order by b.at desc limit 200) x);
end $$;

revoke all on function public.keep_note(uuid, int, text, jsonb), public.keep_notes(text, int) from public;
grant execute on function public.keep_note(uuid, int, text, jsonb), public.keep_notes(text, int) to anon;
notify pgrst, 'reload schema';
select 'Feedback is ready' as result;
