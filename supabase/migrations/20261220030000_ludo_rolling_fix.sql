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

  v_state := coalesce(v_match.game_state, '{}'::jsonb);

  if v_state->'tokens' is null
      or v_state->'tokens' = 'null'::jsonb
      or v_state->'tokens' = '{}'::jsonb then
    v_state := public.ludo_initial_game_state();
  end if;

  if v_state->'dice' is not null
      and v_state->'dice' <> 'null'::jsonb
      and jsonb_typeof(v_state->'dice') = 'array' then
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
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb, true);
    v_state := jsonb_set(v_state, '{consecutiveDoubles}', '0'::jsonb, true);
    v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_next_seat), true);
    v_state := jsonb_set(
      v_state,
      '{event}',
      to_jsonb('Three consecutive doubles forfeited the third roll. Turn passed.'),
      true
    );

    update public.ludo_matches
    set turn_seat = v_next_seat,
        game_state = v_state
    where id = p_match_id;

    return v_state;
  end if;

  v_state := jsonb_set(
    v_state,
    '{dice}',
    jsonb_build_array(v_first, v_second),
    true
  );
  v_state := jsonb_set(
    v_state,
    '{consecutiveDoubles}',
    to_jsonb(v_count),
    true
  );
  v_state := jsonb_set(
    v_state,
    '{turnSeat}',
    to_jsonb(v_match.turn_seat),
    true
  );

  v_color := (array['red', 'green', 'yellow', 'blue'])[v_seat + 1];

  for v_token in select * from jsonb_array_elements(v_state->'tokens'->v_color) loop
    v_progress := (v_token->>'progress')::integer;

    if v_progress = 57 then
      continue;
    end if;

    if v_progress = -1
        and (v_first = 6 or v_second = 6) then
      v_move_exists := true;
    elsif v_progress >= 0
        and (v_progress + v_first <= 57 or v_progress + v_second <= 57) then
      v_move_exists := true;
    end if;
  end loop;

  if not v_move_exists then
    v_next_seat := ((v_match.turn_seat + 1) % v_match.player_count)::smallint;
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb, true);
    v_state := jsonb_set(v_state, '{turnSeat}', to_jsonb(v_next_seat), true);
    v_state := jsonb_set(
      v_state,
      '{consecutiveDoubles}',
      '0'::jsonb,
      true
    );
    v_state := jsonb_set(
      v_state,
      '{event}',
      to_jsonb('No legal move. Turn skipped.'),
      true
    );

    update public.ludo_matches
    set turn_seat = v_next_seat,
        game_state = v_state
    where id = p_match_id;

    return v_state;
  end if;

  v_state := jsonb_set(
    v_state,
    '{event}',
    to_jsonb(
      case
        when v_doubles then 'Doubles rolled. Extra turn available after moves.'
        else 'Choose a legal die and token.'
      end
    ),
    true
  );

  update public.ludo_matches
  set game_state = v_state
  where id = p_match_id;

  return v_state;
end;
$$;

revoke all on function public.ludo_roll_dice(uuid) from public, anon;
grant execute on function public.ludo_roll_dice(uuid) to authenticated;
