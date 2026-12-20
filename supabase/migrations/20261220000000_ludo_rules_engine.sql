create or replace function public.ludo_ring_index(p_seat smallint, p_progress integer)
returns integer
language sql
immutable
strict
as $$
  select (case p_seat
    when 0 then 0
    when 1 then 13
    when 2 then 26
    when 3 then 39
  end + p_progress) % 52;
$$;

create or replace function public.ludo_safe_ring(p_ring_index integer)
returns boolean
language sql
immutable
strict
as $$
  select p_ring_index in (0, 8, 13, 21, 26, 34, 39, 47);
$$;

create or replace function public.ludo_initial_game_state()
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'tokens', jsonb_build_object(
      'red', jsonb_build_array(jsonb_build_object('id',0,'progress',-1),jsonb_build_object('id',1,'progress',-1),jsonb_build_object('id',2,'progress',-1),jsonb_build_object('id',3,'progress',-1)),
      'green', jsonb_build_array(jsonb_build_object('id',0,'progress',-1),jsonb_build_object('id',1,'progress',-1),jsonb_build_object('id',2,'progress',-1),jsonb_build_object('id',3,'progress',-1)),
      'yellow', jsonb_build_array(jsonb_build_object('id',0,'progress',-1),jsonb_build_object('id',1,'progress',-1),jsonb_build_object('id',2,'progress',-1),jsonb_build_object('id',3,'progress',-1)),
      'blue', jsonb_build_array(jsonb_build_object('id',0,'progress',-1),jsonb_build_object('id',1,'progress',-1),jsonb_build_object('id',2,'progress',-1),jsonb_build_object('id',3,'progress',-1))),
    'dice', null,
    'winner', null,
    'consecutiveDoubles', 0,
    'turnSeat', 0,
    'event', 'Red begins. Roll both dice.'
  );
$$;

create or replace function public.ludo_next_seat(p_match_id uuid, p_current_seat smallint)
returns smallint
language sql
stable
as $$
  select ((p_current_seat + 1) % player_count)::smallint
  from public.ludo_matches
  where id = p_match_id;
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
  v_first integer;
  v_second integer;
  v_state jsonb;
  v_doubles boolean;
  v_count integer;
  v_next_seat smallint;
  v_color text;
  v_move_exists boolean := false;
  v_token jsonb;
  v_progress integer;
  v_value integer;
begin
  select * into v_match from public.ludo_matches where id = p_match_id for update;
  if not found or v_match.status <> 'active' then raise exception 'This match is not active'; end if;
  select seat into v_seat from public.ludo_match_players
  where match_id = p_match_id and user_id = (select auth.uid()) and status = 'accepted';
  if v_seat is null or v_seat <> v_match.turn_seat then raise exception 'It is not your turn'; end if;

  v_state := v_match.game_state;
  if v_state->'tokens' is null or v_state->'tokens' = '{}'::jsonb then
    v_state := public.ludo_initial_game_state();
  end if;
  v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_match.turn_seat));
  if v_state->'dice' is not null and v_state->'dice' <> 'null'::jsonb then
    raise exception 'Dice are already rolled';
  end if;

  v_first := 1 + floor(random() * 6)::integer;
  v_second := 1 + floor(random() * 6)::integer;
  v_doubles := v_first = v_second;
  v_count := case when v_doubles then coalesce((v_state->>'consecutiveDoubles')::integer, 0) + 1 else 0 end;

  if v_count >= 3 then
    v_next_seat := public.ludo_next_seat(p_match_id, v_match.turn_seat);
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb);
    v_state := jsonb_set(v_state, '{consecutiveDoubles}', '0');
    v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_next_seat));
    v_state := jsonb_set(v_state, '{event}', to_jsonb('Three consecutive doubles forfeited the third roll. Turn passed.'));
    update public.ludo_matches set turn_seat = v_next_seat, game_state = v_state where id = p_match_id;
    return v_state;
  end if;

  v_state := jsonb_set(v_state, '{dice}', jsonb_build_array(v_first, v_second));
  v_state := jsonb_set(v_state, '{consecutiveDoubles}', to_jsonb(v_count));
  v_color := (array['red','green','yellow','blue'])[v_seat + 1];

  for v_token in select * from jsonb_array_elements(v_state->'tokens'->v_color) loop
    v_progress := (v_token->>'progress')::integer;
    if v_progress = 57 then continue; end if;
    if v_progress = -1 and (v_first = 6 or v_second = 6) then
      v_move_exists := true;
    elsif v_progress >= 0 and (v_progress + v_first <= 57 or v_progress + v_second <= 57) then
      v_move_exists := true;
    end if;
  end loop;

  if not v_move_exists then
    v_next_seat := public.ludo_next_seat(p_match_id, v_match.turn_seat);
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb);
    v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_next_seat));
    v_state := jsonb_set(v_state, '{event}', to_jsonb('No legal move. Turn skipped.'));
    update public.ludo_matches set turn_seat = v_next_seat, game_state = v_state where id = p_match_id;
  else
    v_state := jsonb_set(v_state, '{event}', to_jsonb(case when v_doubles then 'Doubles rolled. Extra turn available after moves.' else 'Choose a legal die and token.' end));
    update public.ludo_matches set game_state = v_state where id = p_match_id;
  end if;
  return v_state;
end;
$$;

create or replace function public.ludo_move_token(p_match_id uuid, p_token_id integer, p_die_indexes integer[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.ludo_matches%rowtype;
  v_seat smallint;
  v_state jsonb;
  v_dice jsonb;
  v_color text;
  v_progress integer;
  v_first integer;
  v_second integer;
  v_value integer;
  v_destination integer;
  v_ring integer;
  v_step integer;
  v_opponent_seat smallint;
  v_opponent_color text;
  v_opponent_progress integer;
  v_opponent_ring integer;
  v_blocked boolean := false;
  v_captured boolean := false;
  v_next_seat smallint;
  v_remaining integer;
  v_all_home boolean := true;
  v_token jsonb;
  v_tokens jsonb;
  v_token_index integer;
begin
  select * into v_match from public.ludo_matches where id = p_match_id for update;
  if not found or v_match.status <> 'active' then raise exception 'This match is not active'; end if;
  select seat into v_seat from public.ludo_match_players
  where match_id = p_match_id and user_id = (select auth.uid()) and status = 'accepted';
  if v_seat is null or v_seat <> v_match.turn_seat then raise exception 'It is not your turn'; end if;

  v_state := v_match.game_state;
  v_dice := v_state->'dice';
  if v_dice is null or v_dice = 'null'::jsonb then raise exception 'Roll the dice first'; end if;
  if p_die_indexes is null or array_length(p_die_indexes,1) is null or array_length(p_die_indexes,1) > 2 then raise exception 'Choose one die or both dice'; end if;
  if array_length(p_die_indexes,1) = 2 and p_die_indexes[1] = p_die_indexes[2] then raise exception 'A die cannot be used twice'; end if;
  if array_length(p_die_indexes,1) = 1 and p_die_indexes[1] = 1 and (v_dice->>0) in ('','null') then
    raise exception 'That die has already been used';
  end if;
  if array_length(p_die_indexes,1) = 1 and p_die_indexes[1] = 2 and (v_dice->>1) in ('','null') then
    raise exception 'That die has already been used';
  end if;
  if array_length(p_die_indexes,1) = 2 and ((v_dice->>0) in ('','null') or (v_dice->>1) in ('','null')) then
    raise exception 'Both dice must still be available';
  end if;

  v_color := (array['red','green','yellow','blue'])[v_seat + 1];
  select element into v_token
  from jsonb_array_elements(v_state->'tokens'->v_color) as element
  where (element->>'id')::integer = p_token_id;
  if v_token is null then raise exception 'Invalid token'; end if;
  v_progress := (v_token->>'progress')::integer;
  v_first := (v_dice->>0)::integer;
  v_second := (v_dice->>1)::integer;

  if array_length(p_die_indexes,1) = 1 then
    if p_die_indexes[1] not in (1,2) then raise exception 'Invalid die'; end if;
    v_value := case p_die_indexes[1] when 1 then v_first else v_second end;
  else
    v_value := v_first + v_second;
  end if;

  if v_progress = -1 then
    if array_length(p_die_indexes,1) = 1 and p_die_indexes[1] = 1 and v_first <> 6 then
      raise exception 'A 6 is required to leave the yard';
    end if;
    if array_length(p_die_indexes,1) = 1 and p_die_indexes[1] = 2 and v_second <> 6 then
      raise exception 'A 6 is required to leave the yard';
    end if;
    if array_length(p_die_indexes,1) = 2 and v_first <> 6 and v_second <> 6 then
      raise exception 'A 6 is required to leave the yard';
    end if;
    v_destination := case
      when array_length(p_die_indexes,1) = 2 then v_value - 6
      else 0
    end;
  else
    v_destination := v_progress + v_value;
  end if;

  if v_destination > 57 then raise exception 'Movement beyond final home is not allowed'; end if;
  if v_destination < 0 then raise exception 'Invalid movement'; end if;

  if v_progress = -1 and v_destination <= 51 then
    v_ring := public.ludo_ring_index(v_seat, v_destination);
    for v_opponent_seat in 0..3 loop
      if v_opponent_seat <> v_seat then
        v_opponent_color := (array['red','green','yellow','blue'])[v_opponent_seat + 1];
        select count(*) > 1 into v_blocked
        from jsonb_array_elements(v_state->'tokens'->v_opponent_color) opponent
        where (opponent->>'progress')::integer between 0 and 51
          and public.ludo_ring_index(v_opponent_seat, (opponent->>'progress')::integer) = v_ring;
        if v_blocked then raise exception 'The move cannot land on an opponent blockade'; end if;
      end if;
    end loop;
  end if;

  if v_progress <> -1 and v_destination <= 51 then
    for v_step in (v_progress + 1)..v_destination loop
      v_ring := public.ludo_ring_index(v_seat, v_step);
      for v_opponent_seat in 0..3 loop
        if v_opponent_seat <> v_seat then
          v_opponent_color := (array['red','green','yellow','blue'])[v_opponent_seat + 1];
          select count(*) > 1 into v_blocked
          from jsonb_array_elements(v_state->'tokens'->v_opponent_color) opponent
          where (opponent->>'progress')::integer between 0 and 51
            and public.ludo_ring_index(v_opponent_seat, (opponent->>'progress')::integer) = v_ring;
          if v_blocked then raise exception 'The move cannot cross an opponent blockade'; end if;
        end if;
      end loop;
    end loop;
  end if;

  v_tokens := v_state->'tokens';
  select item.ordinality - 1 into v_token_index
  from jsonb_array_elements(v_tokens->v_color) with ordinality as item(value, ordinality)
  where (item.value->>'id')::integer = p_token_id;
  v_tokens := jsonb_set(
    v_tokens,
    array[v_color, v_token_index::text],
    jsonb_build_object('id',p_token_id,'progress',v_destination),
    true
  );
  v_state := jsonb_set(v_state, '{tokens}', v_tokens);

  if v_destination <= 51 then
    v_ring := public.ludo_ring_index(v_seat, v_destination);
    if public.ludo_safe_ring(v_ring) = false then
      for v_opponent_seat in 0..3 loop
        if v_opponent_seat <> v_seat then
          v_opponent_color := (array['red','green','yellow','blue'])[v_opponent_seat + 1];
          for v_opponent_progress in
            select (opponent->>'progress')::integer
            from jsonb_array_elements(v_state->'tokens'->v_opponent_color) opponent
            where (opponent->>'progress')::integer between 0 and 51
          loop
            if public.ludo_ring_index(v_opponent_seat, v_opponent_progress) = v_ring then
              v_captured := true;
              v_tokens := v_state->'tokens';
              v_tokens := jsonb_set(v_tokens, array[v_opponent_color],
                (select jsonb_agg(
                  case when (opponent->>'progress')::integer between 0 and 51
                        and public.ludo_ring_index(v_opponent_seat, (opponent->>'progress')::integer) = v_ring
                    then jsonb_build_object('id',(opponent->>'id')::integer,'progress',-1)
                    else opponent end
                ) from jsonb_array_elements(v_tokens->v_opponent_color) opponent),
                true);
              v_state := jsonb_set(v_state, '{tokens}', v_tokens);
            end if;
          end loop;
        end if;
      end loop;
    end if;
  end if;

  for v_first in 1..array_length(p_die_indexes,1) loop
    v_dice := jsonb_set(v_dice, array[cast(p_die_indexes[v_first] - 1 as text)], 'null'::jsonb);
  end loop;
  v_state := jsonb_set(v_state, '{dice}', v_dice);

  v_remaining := 0;
  select count(*) into v_remaining
  from jsonb_array_elements(v_dice) die
  where die <> 'null'::jsonb;

  select bool_and((token->>'progress')::integer = 57)
  into v_all_home
  from jsonb_array_elements(v_state->'tokens'->v_color) token;
  if v_all_home then
    v_state := jsonb_set(v_state, '{winner}', to_jsonb(v_color));
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb);
    v_state := jsonb_set(v_state, '{event}', to_jsonb('Winner: ' || initcap(v_color)));
    update public.ludo_matches set status = 'finished', game_state = v_state where id = p_match_id;
    return v_state;
  end if;

  if v_remaining > 0 then
    v_state := jsonb_set(v_state, '{event}', to_jsonb(case when v_captured then 'Capture! Use your remaining die.' when v_destination = 57 then 'Token home! Use your remaining die.' else 'Move completed. Use your remaining die.' end));
  else
    v_next_seat := v_match.turn_seat;
    if v_captured or v_destination = 57 or coalesce((v_state->>'consecutiveDoubles')::integer,0) > 0 then
      v_state := jsonb_set(v_state, '{event}', to_jsonb(case when v_captured then 'Capture grants an extra turn.' when v_destination = 57 then 'Final home grants an extra turn.' else 'Doubles grant an extra turn.' end));
    else
      v_next_seat := public.ludo_next_seat(p_match_id, v_match.turn_seat);
      v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_next_seat));
      v_state := jsonb_set(v_state, '{consecutiveDoubles}', '0');
      v_state := jsonb_set(v_state, '{event}', to_jsonb('Turn passed.'));
    end if;
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb);
  end if;

  update public.ludo_matches
  set turn_seat = coalesce((v_state->>'turnSeat')::smallint, v_match.turn_seat),
      game_state = v_state
  where id = p_match_id;
  return v_state;
end;
$$;

revoke all on function public.ludo_ring_index(smallint,integer), public.ludo_safe_ring(integer),
  public.ludo_initial_game_state(), public.ludo_next_seat(uuid,smallint),
  public.ludo_roll_dice(uuid), public.ludo_move_token(uuid,integer,integer[])
  from public, anon;
grant execute on function public.ludo_roll_dice(uuid), public.ludo_move_token(uuid,integer,integer[])
  to authenticated;
