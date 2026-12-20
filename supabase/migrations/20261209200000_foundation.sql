create extension if not exists pgcrypto;

create type public.member_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.platform_role as enum ('main_admin', 'moderator');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 3 and 24),
  status public.member_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_username_lower_idx on public.profiles (lower(username));

create table public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.platform_role not null,
  created_at timestamptz not null default now()
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create unique index one_open_season on public.seasons ((true))
  where archived_at is null;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id),
  name text not null,
  emblem text not null default '♜',
  description text not null default '',
  captain_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (season_id, name)
);

create table public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table public.rate_limits (
  key_hash text primary key check (char_length(key_hash) = 64),
  request_count integer not null check (request_count > 0),
  reset_at timestamptz not null
);

create index rate_limits_reset_at_idx on public.rate_limits(reset_at);

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
begin
  requested_username := coalesce(new.raw_user_meta_data ->> 'username', '');
  if requested_username !~ '^[[:alnum:]_-]{3,24}$' then
    requested_username := 'member_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;

  insert into public.profiles (id, username)
  values (new.id, requested_username);
  return new;
end;
$$;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_profile_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_count integer;
begin
  if p_key !~ '^[a-f0-9]{64}$'
    or p_limit < 1 or p_limit > 100
    or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'invalid rate limit parameters';
  end if;

  insert into public.rate_limits as limits (key_hash, request_count, reset_at)
  values (p_key, 1, clock_timestamp() + make_interval(secs => p_window_seconds))
  on conflict (key_hash) do update set
    request_count = case
      when limits.reset_at <= clock_timestamp() then 1
      else limits.request_count + 1
    end,
    reset_at = case
      when limits.reset_at <= clock_timestamp()
        then clock_timestamp() + make_interval(secs => p_window_seconds)
      else limits.reset_at
    end
  returning request_count into current_count;

  return current_count <= p_limit;
end;
$$;

create function public.is_main_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid()) and role = 'main_admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.seasons enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.rate_limits enable row level security;

create policy "Members can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_main_admin()));

create policy "Members can read own council role"
  on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Approved members can read seasons"
  on public.seasons for select to authenticated
  using (
    exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status = 'approved'
    )
    or (select public.is_main_admin())
  );

create policy "Approved members can read teams"
  on public.teams for select to authenticated
  using (
    exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status = 'approved'
    )
    or (select public.is_main_admin())
  );

create policy "Approved members can read team assignments"
  on public.team_members for select to authenticated
  using (
    exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status = 'approved'
    )
    or (select public.is_main_admin())
  );

revoke all on public.profiles, public.admin_roles, public.seasons, public.teams,
  public.team_members, public.rate_limits from anon, authenticated;
grant select on public.profiles, public.admin_roles, public.seasons, public.teams,
  public.team_members to authenticated;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.consume_rate_limit(text, integer, integer) from public;
grant execute on function public.consume_rate_limit(text, integer, integer) to anon, authenticated;
revoke all on function public.is_main_admin() from public, anon;
grant execute on function public.is_main_admin() to authenticated;

insert into public.seasons (name, starts_at, ends_at)
values ('Season I', now(), now() + interval '14 days')
on conflict do nothing;

select to_regprocedure('public.consume_rate_limit(text,integer,integer)');
