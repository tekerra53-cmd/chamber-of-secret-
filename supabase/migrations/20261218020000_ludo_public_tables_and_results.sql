-- Human-only Ludo tables that members can discover and join.
delete from public.ludo_match_players where player_type = 'computer';
update public.ludo_matches
set mode = 'duo', status = 'waiting', turn_seat = 0,
    game_state = '{"tokens":{},"dice":null,"winner":null}'::jsonb
where mode = 'solo';

alter table public.ludo_matches drop constraint if exists ludo_matches_mode_check;
alter table public.ludo_matches add constraint ludo_matches_mode_check check (mode in ('duo', 'squad'));
alter table public.ludo_match_players drop constraint if exists ludo_match_players_player_type_check;
alter table public.ludo_match_players add constraint ludo_match_players_player_type_check check (player_type = 'human');

create or replace function public.create_ludo_match(p_mode text)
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
  if p_mode not in ('duo', 'squad') then raise exception 'Choose a two-player or four-player table'; end if;
  select * into v_profile from public.profiles where id = (select auth.uid()) and status = 'approved';
  if not found then raise exception 'Only approved members can start a match'; end if;
  v_count := case when p_mode = 'squad' then 4 else 2 end;
  insert into public.ludo_matches (host_id, player_count, mode, status)
  values (v_profile.id, v_count, p_mode, 'waiting')
  returning id into v_match_id;
  insert into public.ludo_match_players (match_id, user_id, username, seat, color, player_type, status)
  values (v_match_id, v_profile.id, v_profile.username, 0, 'red', 'human', 'accepted');
  return v_match_id;
end;
$$;

create or replace function public.join_ludo_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_match public.ludo_matches%rowtype;
  v_seat smallint;
begin
  select * into v_profile from public.profiles where id = (select auth.uid()) and status = 'approved';
  if not found then raise exception 'Only approved members can join a match'; end if;
  select * into v_match from public.ludo_matches where id = p_match_id for update;
  if not found or v_match.status <> 'waiting' then raise exception 'This table is no longer open'; end if;
  if exists (select 1 from public.ludo_match_players where match_id = p_match_id and user_id = v_profile.id) then raise exception 'You are already seated at this table'; end if;
  select slots.seat into v_seat from generate_series(1, 3) as slots(seat)
  where slots.seat < v_match.player_count
    and not exists (select 1 from public.ludo_match_players where match_id = p_match_id and seat = slots.seat)
  order by slots.seat limit 1;
  if v_seat is null then raise exception 'This table is full'; end if;
  insert into public.ludo_match_players (match_id, user_id, username, seat, color, player_type, status)
  values (p_match_id, v_profile.id, v_profile.username, v_seat, (array['red','green','yellow','blue'])[v_seat + 1], 'human', 'accepted');
  if (select count(*) from public.ludo_match_players where match_id = p_match_id and status = 'accepted') = v_match.player_count then
    update public.ludo_matches set status = 'active', turn_seat = 0 where id = p_match_id;
  end if;
end;
$$;

create table public.ludo_match_posts (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.ludo_matches(id) on delete cascade,
  winner_id uuid not null references public.profiles(id) on delete cascade,
  winner_username text not null,
  opponents text not null,
  created_at timestamptz not null default now()
);
create index ludo_match_posts_created_idx on public.ludo_match_posts(created_at desc);

create or replace function public.finish_ludo_match(p_match_id uuid, p_winner_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_winner public.ludo_match_players%rowtype;
begin
  select * into v_winner from public.ludo_match_players
  where match_id = p_match_id and user_id = (select auth.uid()) and color = p_winner_color and status = 'accepted';
  if not found then raise exception 'Only the winning player can finish this match'; end if;
  update public.ludo_matches
  set status = 'finished', game_state = jsonb_set(game_state, '{winner}', to_jsonb(p_winner_color))
  where id = p_match_id and status = 'active';
  if not found then raise exception 'This match is not active'; end if;
end;
$$;

create or replace function public.publish_ludo_result(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.ludo_matches%rowtype;
  v_winner public.ludo_match_players%rowtype;
  v_opponents text;
begin
  select * into v_match from public.ludo_matches where id = p_match_id and status = 'finished';
  if not found then raise exception 'Finish the match before posting a result'; end if;
  select * into v_winner from public.ludo_match_players
  where match_id = p_match_id and color = v_match.game_state ->> 'winner';
  if not found or v_winner.user_id <> (select auth.uid()) then raise exception 'Only the winner can post this result'; end if;
  select string_agg(username, ', ' order by seat) into v_opponents from public.ludo_match_players
  where match_id = p_match_id and user_id <> v_winner.user_id;
  insert into public.ludo_match_posts (match_id, winner_id, winner_username, opponents)
  values (p_match_id, v_winner.user_id, v_winner.username, coalesce(v_opponents, 'the table'));
end;
$$;

drop policy if exists "Ludo participants can view their matches" on public.ludo_matches;
create policy "Members can discover Ludo tables" on public.ludo_matches for select to authenticated
  using (status in ('waiting', 'active', 'finished'));
create policy "Members can see players at discoverable Ludo tables" on public.ludo_match_players for select to authenticated
  using (exists (select 1 from public.ludo_matches where id = match_id and status in ('waiting', 'active', 'finished')));

alter table public.ludo_match_posts enable row level security;
create policy "Members can view shared Ludo results" on public.ludo_match_posts for select to authenticated using (true);

revoke all on function public.join_ludo_match(uuid), public.finish_ludo_match(uuid, text), public.publish_ludo_result(uuid) from public, anon;
grant execute on function public.create_ludo_match(text), public.join_ludo_match(uuid), public.finish_ludo_match(uuid, text), public.publish_ludo_result(uuid) to authenticated;
