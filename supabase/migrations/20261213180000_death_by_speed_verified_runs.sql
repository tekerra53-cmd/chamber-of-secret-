drop function if exists public.submit_death_by_speed_score(integer, integer, integer, integer);

alter table public.death_by_speed_scores
  add column verified_at timestamptz;

create table public.death_by_speed_runs (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seed integer not null check (seed between 1 and 2147483646),
  status text not null default 'running'
    check (status in ('running', 'completed', 'expired')),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '2 minutes',
  completed_at timestamptz,
  verified_score integer,
  verified_seals integer,
  verified_dodges integer,
  duration_ms integer,
  input_log jsonb not null default '[]'::jsonb
    check (jsonb_typeof(input_log) = 'array')
);

create index death_by_speed_runs_user_active_idx
  on public.death_by_speed_runs (user_id, status, expires_at);

create unique index death_by_speed_one_active_run_per_user_idx
  on public.death_by_speed_runs (user_id)
  where status = 'running';

alter table public.death_by_speed_runs enable row level security;
revoke all on public.death_by_speed_runs from anon, authenticated;
grant all on public.death_by_speed_runs to service_role;

create function public.complete_death_by_speed_run(
  p_run_id uuid,
  p_user_id uuid,
  p_score integer,
  p_seals integer,
  p_dodges integer,
  p_duration_ms integer,
  p_input_log jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  run_row public.death_by_speed_runs%rowtype;
  saved_best integer;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'verified run processing is restricted to the game server';
  end if;

  if p_run_id is null or p_user_id is null
    or p_score is null or p_seals is null or p_dodges is null
    or p_duration_ms is null or p_input_log is null
    or jsonb_typeof(p_input_log) <> 'array'
    or jsonb_array_length(p_input_log) > 1000
    or p_score < 0 or p_score > 12000
    or p_seals < 0 or p_seals > 70
    or p_dodges < 0 or p_dodges > 161
    or p_duration_ms < 1000 or p_duration_ms > 90000
    or p_seals > p_duration_ms / 1300 + 1
    or p_dodges > p_duration_ms / 560 + 1
    or p_score <> p_duration_ms / 100 + p_seals * 100 + p_dodges * 25 then
    raise exception 'invalid verified Death by Speed result';
  end if;

  select r.* into run_row
  from public.death_by_speed_runs r
  where r.id = p_run_id
    and r.user_id = p_user_id
    and r.status = 'running'
  for update;
  if not found then
    raise exception 'Death by Speed run is missing or already used';
  end if;
  if run_row.expires_at <= now() then
    update public.death_by_speed_runs
    set status = 'expired'
    where id = run_row.id;
    raise exception 'Death by Speed run expired';
  end if;
  if extract(epoch from (now() - run_row.started_at)) * 1000 + 2000 < p_duration_ms then
    raise exception 'Death by Speed run was submitted too quickly';
  end if;
  if not exists (
    select 1
    from public.seasons s
    where s.id = run_row.season_id
      and s.archived_at is null
      and s.starts_at <= now()
      and s.ends_at > now()
  ) then
    raise exception 'Death by Speed season is closed';
  end if;

  update public.death_by_speed_runs
  set
    status = 'completed',
    completed_at = now(),
    verified_score = p_score,
    verified_seals = p_seals,
    verified_dodges = p_dodges,
    duration_ms = p_duration_ms,
    input_log = p_input_log
  where id = run_row.id;

  insert into public.death_by_speed_scores (
    season_id,
    user_id,
    best_score,
    best_seals,
    best_dodges,
    best_duration_ms,
    verified_at
  )
  values (
    run_row.season_id,
    p_user_id,
    p_score,
    p_seals,
    p_dodges,
    p_duration_ms,
    now()
  )
  on conflict (season_id, user_id) do update
  set
    best_score = excluded.best_score,
    best_seals = excluded.best_seals,
    best_dodges = excluded.best_dodges,
    best_duration_ms = excluded.best_duration_ms,
    verified_at = excluded.verified_at,
    updated_at = now()
  where public.death_by_speed_scores.verified_at is null
    or excluded.best_score > public.death_by_speed_scores.best_score;

  select s.best_score into saved_best
  from public.death_by_speed_scores s
  where s.season_id = run_row.season_id
    and s.user_id = p_user_id;

  return saved_best;
end;
$$;

revoke all on function public.complete_death_by_speed_run(
  uuid, uuid, integer, integer, integer, integer, jsonb
) from public, anon, authenticated;
grant execute on function public.complete_death_by_speed_run(
  uuid, uuid, integer, integer, integer, integer, jsonb
) to service_role;
