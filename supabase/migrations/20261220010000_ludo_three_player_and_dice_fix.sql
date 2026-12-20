alter table public.ludo_matches drop constraint if exists ludo_matches_player_count_check;
alter table public.ludo_matches add constraint ludo_matches_player_count_check check (player_count in (2, 3, 4));

alter table public.ludo_matches drop constraint if exists ludo_matches_mode_check;
alter table public.ludo_matches add constraint ludo_matches_mode_check check (mode in ('duo', 'trio', 'squad'));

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
  if p_mode not in ('duo', 'trio', 'squad') then
    raise exception 'Choose a two-player, three-player, or four-player table';
  end if;
  select * into v_profile
  from public.profiles
  where id = (select auth.uid()) and status = 'approved';
  if not found then raise exception 'Only approved members can start a match'; end if;

  v_count := case p_mode
    when 'duo' then 2
    when 'trio' then 3
    else 4
  end;

  insert into public.ludo_matches (host_id, player_count, mode, status)
  values (v_profile.id, v_count, p_mode, 'waiting')
  returning id into v_match_id;

  insert into public.ludo_match_players
    (match_id, user_id, username, seat, color, player_type, status)
  values
    (v_match_id, v_profile.id, v_profile.username, 0, 'red', 'human', 'accepted');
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
  select * into v_profile
  from public.profiles
  where id = (select auth.uid()) and status = 'approved';
  if not found then raise exception 'Only approved members can join a match'; end if;

  select * into v_match
  from public.ludo_matches
  where id = p_match_id
  for update;
  if not found or v_match.status <> 'waiting' then
    raise exception 'This table is no longer open';
  end if;
  if exists (
    select 1 from public.ludo_match_players
    where match_id = p_match_id and user_id = v_profile.id
  ) then
    raise exception 'You are already seated at this table';
  end if;

  select slots.seat into v_seat
  from generate_series(0, 3) as slots(seat)
  where slots.seat < v_match.player_count
    and not exists (
      select 1 from public.ludo_match_players
      where match_id = p_match_id and seat = slots.seat
    )
  order by slots.seat
  limit 1;
  if v_seat is null then raise exception 'This table is full'; end if;

  insert into public.ludo_match_players
    (match_id, user_id, username, seat, color, player_type, status)
  values
    (p_match_id, v_profile.id, v_profile.username, v_seat,
     (array['red','green','yellow','blue'])[v_seat + 1],
     'human', 'accepted');

  if (
    select count(*)
    from public.ludo_match_players
    where match_id = p_match_id and status = 'accepted'
  ) = v_match.player_count then
    update public.ludo_matches
    set status = 'active', turn_seat = 0
    where id = p_match_id;
  end if;
end;
$$;

create or replace function public.ludo_roll_dice(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.ludo_matches%rowtype;
  v_seat smallint;
  v_state jsonb;
  v_first integer;
  v_second integer;
  v_doubles boolean;
  v_count integer;
  v_next_seat smallint;
  v_move_exists boolean := false;
  v_color text;
  v_token jsonb;
  v_progress integer;
begin
  select * into v_match
  from public.ludo_matches
  where id = p_match_id
  for update;
  if not found or v_match.status <> 'active' then
    raise exception 'This match is not active';
  end if;

  select seat into v_seat
  from public.ludo_match_players
  where match_id = p_match_id
    and user_id = (select auth.uid())
    and status = 'accepted';
  if v_seat is null or v_seat <> v_match.turn_seat then
    raise exception 'It is not your turn';
  end if;

  v_state := v_match.game_state;
  if v_state->'tokens' is null or v_state->'tokens' = '{}'::jsonb then
    v_state := public.ludo_initial_game_state();
  end if;
  if v_state->'dice' is not null and v_state->'dice' <> 'null'::jsonb then
    raise exception 'Dice are already rolled';
  end if;

  v_first := 1 + floor(random() * 6)::integer;
  v_second := 1 + floor(random() * 6)::integer;
  v_doubles := v_first = v_second;
  v_count := case
    when v_doubles then coalesce((v_state->>'consecutiveDoubles')::integer, 0) + 1
    else 0
  end;

  if v_count >= 3 then
    v_next_seat := ((v_match.turn_seat + 1) % v_match.player_count)::smallint;
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb);
    v_state := jsonb_set(v_state, '{consecutiveDoubles}', '0');
    v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_next_seat));
    v_state := jsonb_set(v_state, '{event}', to_jsonb('Three consecutive doubles forfeited the third roll. Turn passed.'));
    update public.ludo_matches
    set turn_seat = v_next_seat, game_state = v_state
    where id = p_match_id;
    return v_state;
  end if;

  v_state := jsonb_set(v_state, '{dice}', jsonb_build_array(v_first, v_second));
  v_state := jsonb_set(v_state, '{consecutiveDoubles}', to_jsonb(v_count));
  v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_match.turn_seat));

  v_color := (array['red','green','yellow','blue'])[v_seat + 1];
  for v_token in select * from jsonb_array_elements(v_state->'tokens'->v_color) loop
    v_progress := (v_token->>'progress')::integer;
    if v_progress = 57 then
      continue;
    end if;
    if v_progress = -1 and (v_first = 6 or v_second = 6) then
      v_move_exists := true;
    elsif v_progress >= 0 and (v_progress + v_first <= 57 or v_progress + v_second <= 57) then
      v_move_exists := true;
    end if;
  end loop;

  if not v_move_exists then
    v_next_seat := ((v_match.turn_seat + 1) % v_match.player_count)::smallint;
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb);
    v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_next_seat));
    v_state := jsonb_set(v_state, '{event}', to_jsonb('No legal move. Turn skipped.'));
    update public.ludo_matches
    set turn_seat = v_next_seat, game_state = v_state
    where id = p_match_id;
    return v_state;
  end if;
  v_state := jsonb_set(
    v_state,
    '{event}',
    to_jsonb(case
      when v_doubles then 'Doubles rolled. Extra turn available after moves.'
      else 'Choose a legal die and token.'
    end)
  );

  update public.ludo_matches
  set game_state = v_state
  where id = p_match_id;
  return v_state;
end;
$$;
