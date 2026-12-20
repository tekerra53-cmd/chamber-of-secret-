create or replace function public.ludo_move_token(
  p_match_id uuid,
  p_token_id integer,
  p_die_indexes integer[]
)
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
  v_token jsonb;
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
  v_blocked boolean;
  v_captured boolean := false;
  v_remaining integer;
  v_all_home boolean;
  v_next_seat smallint;
  v_token_index integer;
  v_tokens jsonb;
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
  v_dice := v_state->'dice';
  if v_dice is null or v_dice = 'null'::jsonb then
    raise exception 'Roll the dice first';
  end if;

  if p_die_indexes is null
      or array_length(p_die_indexes, 1) is null
      or array_length(p_die_indexes, 1) > 2 then
    raise exception 'Choose one die or both dice';
  end if;
  if array_length(p_die_indexes, 1) = 2
      and p_die_indexes[1] = p_die_indexes[2] then
    raise exception 'A die cannot be used twice';
  end if;
  if array_length(p_die_indexes, 1) = 1
      and p_die_indexes[1] not in (1, 2) then
    raise exception 'Invalid die';
  end if;
  if array_length(p_die_indexes, 1) = 1
      and p_die_indexes[1] = 1
      and coalesce(v_dice->>0, 'null') in ('', 'null') then
    raise exception 'That die has already been used';
  end if;
  if array_length(p_die_indexes, 1) = 1
      and p_die_indexes[1] = 2
      and coalesce(v_dice->>1, 'null') in ('', 'null') then
    raise exception 'That die has already been used';
  end if;
  if array_length(p_die_indexes, 1) = 2
      and (coalesce(v_dice->>0, 'null') in ('', 'null')
        or coalesce(v_dice->>1, 'null') in ('', 'null')) then
    raise exception 'Both dice must still be available';
  end if;

  v_first := (v_dice->>0)::integer;
  v_second := (v_dice->>1)::integer;
  v_color := (array['red', 'green', 'yellow', 'blue'])[v_seat + 1];

  select element into v_token
  from jsonb_array_elements(v_state->'tokens'->v_color) as element
  where (element->>'id')::integer = p_token_id;
  if v_token is null then
    raise exception 'Invalid token';
  end if;

  v_progress := (v_token->>'progress')::integer;
  if array_length(p_die_indexes, 1) = 1 then
    v_value := case p_die_indexes[1] when 1 then v_first else v_second end;
  else
    v_value := v_first + v_second;
  end if;

  if v_progress = -1 then
    if array_length(p_die_indexes, 1) = 1 then
      if v_value <> 6 then
        raise exception 'A 6 is required to leave the yard';
      end if;
      v_destination := 0;
    else
      if v_first <> 6 and v_second <> 6 then
        raise exception 'A 6 is required to leave the yard';
      end if;
      v_destination := v_value - 6;
      if v_destination < 0 then
        raise exception 'Invalid combined movement';
      end if;
    end if;
  else
    v_destination := v_progress + v_value;
  end if;

  if v_destination > 57 then
    raise exception 'Movement beyond final home is not allowed';
  end if;

  if v_destination <= 51 then
    v_ring := public.ludo_ring_index(v_seat, v_destination);

    if v_progress = -1 then
      for v_opponent_seat in 0..3 loop
        if v_opponent_seat <> v_seat then
          v_opponent_color := (array['red', 'green', 'yellow', 'blue'])[v_opponent_seat + 1];
          select count(*) >= 2 into v_blocked
          from jsonb_array_elements(v_state->'tokens'->v_opponent_color) opponent
          where (opponent->>'progress')::integer between 0 and 51
            and public.ludo_ring_index(
              v_opponent_seat,
              (opponent->>'progress')::integer
            ) = v_ring;
          if v_blocked then
            raise exception 'The move cannot land on an opponent blockade';
          end if;
        end if;
      end loop;
    else
      for v_step in (v_progress + 1)..v_destination loop
        v_ring := public.ludo_ring_index(v_seat, v_step);
        for v_opponent_seat in 0..3 loop
          if v_opponent_seat <> v_seat then
            v_opponent_color := (array['red', 'green', 'yellow', 'blue'])[v_opponent_seat + 1];
            select count(*) >= 2 into v_blocked
            from jsonb_array_elements(v_state->'tokens'->v_opponent_color) opponent
            where (opponent->>'progress')::integer between 0 and 51
              and public.ludo_ring_index(
                v_opponent_seat,
                (opponent->>'progress')::integer
              ) = v_ring;
            if v_blocked then
              raise exception 'The move cannot cross an opponent blockade';
            end if;
          end if;
        end loop;
      end loop;
    end if;
  end if;

  v_tokens := v_state->'tokens';
  select item.ordinality - 1 into v_token_index
  from jsonb_array_elements(v_tokens->v_color) with ordinality as item(value, ordinality)
  where (item.value->>'id')::integer = p_token_id;
  v_tokens := jsonb_set(
    v_tokens,
    array[v_color, v_token_index::text],
    jsonb_build_object('id', p_token_id, 'progress', v_destination),
    true
  );
  v_state := jsonb_set(v_state, '{tokens}', v_tokens);

  if v_destination <= 51 then
    v_ring := public.ludo_ring_index(v_seat, v_destination);
    if not public.ludo_safe_ring(v_ring) then
      for v_opponent_seat in 0..3 loop
        if v_opponent_seat <> v_seat then
          v_opponent_color := (array['red', 'green', 'yellow', 'blue'])[v_opponent_seat + 1];
          for v_opponent_progress in
            select (opponent->>'progress')::integer
            from jsonb_array_elements(v_state->'tokens'->v_opponent_color) opponent
            where (opponent->>'progress')::integer between 0 and 51
          loop
            if public.ludo_ring_index(v_opponent_seat, v_opponent_progress) = v_ring then
              v_captured := true;
              v_tokens := v_state->'tokens';
              v_tokens := jsonb_set(
                v_tokens,
                array[v_opponent_color],
                (
                  select jsonb_agg(
                    case
                      when (opponent->>'progress')::integer between 0 and 51
                        and public.ludo_ring_index(
                          v_opponent_seat,
                          (opponent->>'progress')::integer
                        ) = v_ring
                      then jsonb_build_object(
                        'id', (opponent->>'id')::integer,
                        'progress', -1
                      )
                      else opponent
                    end
                    order by (opponent->>'id')::integer
                  )
                  from jsonb_array_elements(v_tokens->v_opponent_color) opponent
                ),
                true
              );
              v_state := jsonb_set(v_state, '{tokens}', v_tokens);
            end if;
          end loop;
        end if;
      end loop;
    end if;
  end if;

  for v_step in 1..array_length(p_die_indexes, 1) loop
    v_dice := jsonb_set(
      v_dice,
      array[cast(p_die_indexes[v_step] - 1 as text)],
      'null'::jsonb
    );
  end loop;
  v_state := jsonb_set(v_state, '{dice}', v_dice);

  select count(*) into v_remaining
  from jsonb_array_elements(v_dice) die
  where die is distinct from 'null'::jsonb;

  select bool_and((token->>'progress')::integer = 57)
  into v_all_home
  from jsonb_array_elements(v_state->'tokens'->v_color) token;

  if v_all_home then
    v_state := jsonb_set(v_state, '{winner}', to_jsonb(v_color));
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb);
    v_state := jsonb_set(v_state, '{event}', to_jsonb('Winner: ' || initcap(v_color)));
    update public.ludo_matches
    set status = 'finished', game_state = v_state
    where id = p_match_id;
    return v_state;
  end if;

  if v_remaining > 0 then
    v_state := jsonb_set(
      v_state,
      '{event}',
      to_jsonb(
        case
          when v_captured then 'Capture! Use your remaining die.'
          when v_destination = 57 then 'Token home! Use your remaining die.'
          else 'Move completed. Use your remaining die.'
        end
      )
    );
  else
    v_next_seat := v_match.turn_seat;
    if v_captured
        or v_destination = 57
        or coalesce((v_state->>'consecutiveDoubles')::integer, 0) > 0 then
      v_state := jsonb_set(
        v_state,
        '{event}',
        to_jsonb(
          case
            when v_captured then 'Capture grants an extra turn.'
            when v_destination = 57 then 'Final home grants an extra turn.'
            else 'Doubles grant an extra turn.'
          end
        )
      );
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

grant execute on function public.ludo_move_token(uuid, integer, integer[]) to authenticated;
