-- One-time setup for Wizard's Keep cloud saves. Safe to run again.
-- The table cannot be read or listed from the game. The only way in is the two functions below, and both need the save code.
-- Codes are stored scrambled (hashed), so a code cannot be read back from this table.
create table if not exists public.keep_saves (
  id text primary key,
  data jsonb not null,
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.keep_saves enable row level security;
revoke all on public.keep_saves from public, anon, authenticated;

-- Fetch a save. Leaves the contents out when the device already has that revision. Null when no save has this code.
create or replace function public.keep_load(p_code text, p_known bigint default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rev', s.rev, 'at', s.updated_at, 'data', case when s.rev <> p_known then s.data end)
  from public.keep_saves s where s.id = encode(sha256(convert_to(p_code, 'UTF8')), 'hex')
$$;

-- Store a save. p_base is the revision the device last saw; if another device has saved since, nothing changes and that newer save comes back.
create or replace function public.keep_save(p_code text, p_data jsonb, p_base bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k text := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  s public.keep_saves%rowtype;
begin
  if p_code !~ '^[2-9A-HJKMNP-Z]{12}$' then raise exception 'bad code'; end if;
  if p_data is null or octet_length(p_data::text) > 300000 then raise exception 'bad save'; end if;
  select * into s from public.keep_saves t where t.id = k for update;
  if not found then
    if (select count(*) from public.keep_saves) >= 2000 then raise exception 'full'; end if;
    insert into public.keep_saves as t (id, data) values (k, p_data) on conflict (id) do nothing returning * into s;
    if found then return jsonb_build_object('ok', true, 'rev', s.rev, 'at', s.updated_at); end if;
    select * into s from public.keep_saves t where t.id = k for update;
  end if;
  if s.rev <> p_base then
    return jsonb_build_object('ok', false, 'rev', s.rev, 'at', s.updated_at, 'data', s.data);
  end if;
  update public.keep_saves t set data = p_data, rev = t.rev + 1, updated_at = now() where t.id = k returning * into s;
  return jsonb_build_object('ok', true, 'rev', s.rev, 'at', s.updated_at);
end $$;

revoke all on function public.keep_load(text, bigint) from public;
revoke all on function public.keep_save(text, jsonb, bigint) from public;
grant execute on function public.keep_load(text, bigint) to anon;
grant execute on function public.keep_save(text, jsonb, bigint) to anon;
notify pgrst, 'reload schema';
