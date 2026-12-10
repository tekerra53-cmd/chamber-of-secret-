create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  action text not null check (char_length(action) between 1 and 80),
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_log_created_at_idx
  on public.admin_audit_log (created_at desc);

create function public.reject_admin_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Council audit entries are immutable';
end;
$$;

create trigger admin_audit_log_is_immutable
  before update or delete on public.admin_audit_log
  for each row execute function public.reject_admin_audit_mutation();

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 5000),
  published_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_announcement_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

alter table public.admin_audit_log enable row level security;
alter table public.announcements enable row level security;

create policy "Main admins can read audit history"
  on public.admin_audit_log for select to authenticated
  using ((select public.is_main_admin()));

create policy "Approved members can read published announcements"
  on public.announcements for select to authenticated
  using (
    (published_at is not null and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status = 'approved'
    ))
    or (select public.is_main_admin())
  );

revoke all on public.admin_audit_log, public.announcements from anon, authenticated;
grant select on public.admin_audit_log, public.announcements to authenticated;
grant all on public.admin_audit_log, public.announcements to service_role;
grant usage, select on sequence public.admin_audit_log_id_seq to service_role;

create function public.admin_set_role(
  p_actor_id uuid,
  p_target_id uuid,
  p_role public.platform_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_role public.platform_role;
  main_admin_count integer;
begin
  if not exists (
    select 1 from public.admin_roles
    where user_id = p_actor_id and role = 'main_admin'
  ) then
    raise exception 'main administrator permission required';
  end if;

  if not exists (select 1 from public.profiles where id = p_target_id) then
    raise exception 'target member not found';
  end if;

  perform pg_advisory_xact_lock(81724, 19531);
  select role into existing_role
  from public.admin_roles
  where user_id = p_target_id
  for update;

  if p_role is null then
    if existing_role = 'main_admin' then
      select count(*) into main_admin_count
      from public.admin_roles
      where role = 'main_admin';
      if main_admin_count <= 1 then
        raise exception 'cannot remove the last main administrator';
      end if;
    end if;
    delete from public.admin_roles where user_id = p_target_id;
  else
    insert into public.admin_roles (user_id, role)
    values (p_target_id, p_role)
    on conflict (user_id) do update set role = excluded.role;
  end if;

  insert into public.admin_audit_log (actor_id, action, target_id, details)
  values (
    p_actor_id,
    'admin_role.changed',
    p_target_id,
    jsonb_build_object('role', coalesce(p_role::text, 'player'))
  );
end;
$$;

create function public.admin_assign_member_to_team(
  p_actor_id uuid,
  p_user_id uuid,
  p_team_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  active_season_id uuid;
  target_season_id uuid;
begin
  if not exists (
    select 1 from public.admin_roles
    where user_id = p_actor_id and role = 'main_admin'
  ) then
    raise exception 'main administrator permission required';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_user_id and status = 'approved'
  ) then
    raise exception 'approved member not found';
  end if;

  perform pg_advisory_xact_lock(81725, hashtext(p_user_id::text));
  select id into active_season_id
  from public.seasons
  where archived_at is null;

  if active_season_id is null then
    raise exception 'no open season';
  end if;

  if p_team_id is not null then
    select season_id into target_season_id
    from public.teams
    where id = p_team_id;
    if target_season_id is distinct from active_season_id then
      raise exception 'team is not part of the open season';
    end if;
  end if;

  delete from public.team_members tm
  using public.teams t
  where tm.team_id = t.id
    and tm.user_id = p_user_id
    and t.season_id = active_season_id;

  if p_team_id is not null then
    insert into public.team_members (team_id, user_id)
    values (p_team_id, p_user_id);
  end if;

  insert into public.admin_audit_log (actor_id, action, target_id, details)
  values (
    p_actor_id,
    case when p_team_id is null then 'team.member_removed' else 'team.member_assigned' end,
    p_user_id,
    jsonb_build_object('team_id', p_team_id, 'season_id', active_season_id)
  );
end;
$$;

revoke all on function public.admin_set_role(uuid, uuid, public.platform_role)
  from public, anon, authenticated;
grant execute on function public.admin_set_role(uuid, uuid, public.platform_role)
  to service_role;

revoke all on function public.admin_assign_member_to_team(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.admin_assign_member_to_team(uuid, uuid, uuid)
  to service_role;
