create table public.ludo_matches (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  player_count smallint not null check (player_count in (2, 4)),
  mode text not null check (mode in ('solo', 'duo', 'squad')),
  status text not null default 'waiting' check (status in ('waiting', 'active', 'finished', 'cancelled')),
  turn_seat smallint not null default 0 check (turn_seat between 0 and 3),
  game_state jsonb not null default '{"tokens":{},"dice":null,"winner":null}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ludo_match_players (
  match_id uuid not null references public.ludo_matches(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  username text not null,
  seat smallint not null check (seat between 0 and 3),
  color text not null check (color in ('red', 'green', 'yellow', 'blue')),
  player_type text not null default 'human' check (player_type in ('human', 'computer')),
  status text not null default 'invited' check (status in ('invited', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  primary key (match_id, seat),
  unique (match_id, user_id),
  check ((player_type = 'computer' and user_id is null) or (player_type = 'human' and user_id is not null))
);

create index ludo_match_players_user_idx on public.ludo_match_players(user_id, status);
create index ludo_matches_host_idx on public.ludo_matches(host_id, status);

create trigger set_ludo_match_updated_at
  before update on public.ludo_matches
  for each row execute function public.set_updated_at();

create function public.is_ludo_participant(p_match_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ludo_match_players
    where match_id = p_match_id and user_id = (select auth.uid())
  );
$$;

create function public.create_ludo_match(p_mode text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match_id uuid;
  v_profile public.profiles%rowtype;
  v_count smallint;
begin
  if p_mode not in ('solo', 'duo', 'squad') then raise exception 'Invalid Ludo mode'; end if;
  select * into v_profile from public.profiles where id = (select auth.uid()) and status = 'approved';
  if not found then raise exception 'Only approved members can start a match'; end if;
  v_count := case when p_mode = 'squad' then 4 else 2 end;
  insert into public.ludo_matches (host_id, player_count, mode, status)
  values (v_profile.id, v_count, p_mode, case when p_mode = 'solo' then 'active' else 'waiting' end)
  returning id into v_match_id;
  insert into public.ludo_match_players (match_id, user_id, username, seat, color, status)
  values (v_match_id, v_profile.id, v_profile.username, 0, 'red', 'accepted');
  if p_mode = 'solo' then
    insert into public.ludo_match_players (match_id, username, seat, color, player_type, status)
    values (v_match_id, 'OmoBot', 1, 'green', 'computer', 'accepted');
  end if;
  return v_match_id;
end;
$$;

create function public.invite_ludo_player(p_match_id uuid, p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.profiles%rowtype;
  v_seat smallint;
begin
  if not exists (select 1 from public.ludo_matches where id = p_match_id and host_id = (select auth.uid()) and status = 'waiting') then
    raise exception 'Only the host can invite players to this waiting match';
  end if;
  select * into v_target from public.profiles where lower(username) = lower(trim(p_username)) and status = 'approved';
  if not found then raise exception 'No approved member has that username'; end if;
  if exists (select 1 from public.ludo_match_players where match_id = p_match_id and user_id = v_target.id) then raise exception 'This member is already in the match'; end if;
  select slots.seat into v_seat from generate_series(1, 3) as slots(seat)
  where slots.seat < (select player_count from public.ludo_matches where id = p_match_id)
    and not exists (select 1 from public.ludo_match_players where match_id = p_match_id and ludo_match_players.seat = slots.seat)
  order by slots.seat limit 1;
  if v_seat is null then raise exception 'All seats are already filled'; end if;
  insert into public.ludo_match_players (match_id, user_id, username, seat, color)
  values (p_match_id, v_target.id, v_target.username, v_seat, (array['red','green','yellow','blue'])[v_seat + 1]);
end;
$$;

create function public.respond_ludo_invite(p_match_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ludo_match_players
  set status = case when p_accept then 'accepted' else 'declined' end
  where match_id = p_match_id and user_id = (select auth.uid()) and status = 'invited';
  if not found then raise exception 'No pending invitation for this match'; end if;
  if not p_accept then
    update public.ludo_matches set status = 'cancelled' where id = p_match_id;
  elsif (select count(*) from public.ludo_match_players where match_id = p_match_id and status = 'accepted') = (select player_count from public.ludo_matches where id = p_match_id) then
    update public.ludo_matches set status = 'active', turn_seat = 0 where id = p_match_id;
  end if;
end;
$$;

alter table public.ludo_matches enable row level security;
alter table public.ludo_match_players enable row level security;

create policy "Ludo participants can view their matches" on public.ludo_matches for select to authenticated using (public.is_ludo_participant(id));
create policy "Ludo participants can view match players" on public.ludo_match_players for select to authenticated using (public.is_ludo_participant(match_id));
create policy "Current Ludo player or host can update match state" on public.ludo_matches for update to authenticated
  using (public.is_ludo_participant(id))
  with check (public.is_ludo_participant(id));

revoke all on public.ludo_matches, public.ludo_match_players from anon;
grant select, update on public.ludo_matches, public.ludo_match_players to authenticated;
revoke all on function public.is_ludo_participant(uuid), public.create_ludo_match(text), public.invite_ludo_player(uuid, text), public.respond_ludo_invite(uuid, boolean) from public, anon;
grant execute on function public.is_ludo_participant(uuid), public.create_ludo_match(text), public.invite_ludo_player(uuid, text), public.respond_ludo_invite(uuid, boolean) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ludo_matches') then
    alter publication supabase_realtime add table public.ludo_matches;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ludo_match_players') then
    alter publication supabase_realtime add table public.ludo_match_players;
  end if;
end $$;
