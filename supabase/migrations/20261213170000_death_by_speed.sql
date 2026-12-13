create table public.death_by_speed_scores (
  season_id uuid not null references public.seasons(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  best_score integer not null check (best_score between 0 and 12000),
  best_seals integer not null check (best_seals between 0 and 70),
  best_dodges integer not null check (best_dodges between 0 and 161),
  best_duration_ms integer not null check (best_duration_ms between 0 and 90000),
  updated_at timestamptz not null default now(),
  primary key (season_id, user_id)
);

create index death_by_speed_scores_season_rank_idx
  on public.death_by_speed_scores (season_id, best_score desc, best_duration_ms asc);

alter table public.death_by_speed_scores enable row level security;

create policy "Approved members can read Death by Speed scores"
  on public.death_by_speed_scores for select to authenticated
  using ((select public.is_approved_member()));

revoke all on public.death_by_speed_scores from anon, authenticated;
grant select on public.death_by_speed_scores to authenticated;
grant all on public.death_by_speed_scores to service_role;

create function public.submit_death_by_speed_score(
  p_score integer,
  p_seals integer,
  p_dodges integer,
  p_duration_ms integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  current_season_id uuid;
  saved_best integer;
begin
  if current_user_id is null or not (select public.is_approved_member()) then
    raise exception 'approved membership required';
  end if;

  if p_score is null or p_seals is null or p_dodges is null or p_duration_ms is null
    or p_score < 0 or p_score > 12000
    or p_seals < 0 or p_seals > 70
    or p_dodges < 0 or p_dodges > 161
    or p_duration_ms < 1000 or p_duration_ms > 90000
    or p_seals > p_duration_ms / 1300 + 1
    or p_dodges > p_duration_ms / 560 + 1
    or p_score <> p_duration_ms / 100 + p_seals * 100 + p_dodges * 25 then
    raise exception 'invalid Death by Speed score';
  end if;

  select s.id into current_season_id
  from public.seasons s
  where s.archived_at is null
    and s.starts_at <= now()
    and s.ends_at > now()
  limit 1;
  if current_season_id is null then
    raise exception 'there is no active Death by Speed season';
  end if;

  insert into public.death_by_speed_scores (
    season_id,
    user_id,
    best_score,
    best_seals,
    best_dodges,
    best_duration_ms
  )
  values (
    current_season_id,
    current_user_id,
    p_score,
    p_seals,
    p_dodges,
    p_duration_ms
  )
  on conflict (season_id, user_id) do update
  set
    best_score = excluded.best_score,
    best_seals = excluded.best_seals,
    best_dodges = excluded.best_dodges,
    best_duration_ms = excluded.best_duration_ms,
    updated_at = now()
  where excluded.best_score > public.death_by_speed_scores.best_score
  returning best_score into saved_best;

  if saved_best is null then
    select score.best_score into saved_best
    from public.death_by_speed_scores score
    where score.season_id = current_season_id
      and score.user_id = current_user_id;
  end if;

  return saved_best;
end;
$$;

revoke all on function public.submit_death_by_speed_score(integer, integer, integer, integer)
  from public, anon;
grant execute on function public.submit_death_by_speed_score(integer, integer, integer, integer)
  to authenticated;
