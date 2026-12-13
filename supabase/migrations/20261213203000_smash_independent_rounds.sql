create table public.smash_rounds (
  id uuid primary key default gen_random_uuid(),
  legacy_season_id uuid references public.seasons(id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  starts_at timestamptz not null,
  voting_opens_at timestamptz not null,
  voting_closes_at timestamptz not null,
  archived_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (voting_closes_at > voting_opens_at)
);

insert into public.smash_rounds (
  id,
  legacy_season_id,
  name,
  starts_at,
  voting_opens_at,
  voting_closes_at,
  archived_at,
  created_at
)
select
  s.id,
  s.id,
  s.name,
  s.starts_at,
  s.voting_opens_at,
  s.voting_closes_at,
  case
    when s.archived_at is not null then s.archived_at
    when s.voting_closes_at <= now() then now()
    else null
  end,
  s.created_at
from public.seasons s;

create unique index one_open_smash_round
  on public.smash_rounds ((true))
  where archived_at is null;

create index smash_rounds_history_idx
  on public.smash_rounds (voting_closes_at desc)
  where archived_at is not null;

alter table public.smash_entries
  add column round_id uuid references public.smash_rounds(id);

drop trigger lock_closed_smash_gallery on public.smash_entries;

alter table public.smash_entries
  alter column season_id drop not null;

update public.smash_entries
set round_id = season_id,
    season_id = null;

alter table public.smash_entries
  alter column round_id set not null;

create index smash_entries_round_visible_idx
  on public.smash_entries (round_id, is_visible, created_at);

alter table public.smash_rounds enable row level security;

create policy "Approved members can read Smash rounds"
  on public.smash_rounds for select to authenticated
  using ((select public.is_approved_member()) or (select public.is_main_admin()));

revoke all on public.smash_rounds from anon, authenticated;
grant select on public.smash_rounds to authenticated;
grant all on public.smash_rounds to service_role;

create function public.lock_closed_smash_round_schedule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.voting_closes_at <= now()
    and (
      new.starts_at is distinct from old.starts_at
      or new.voting_opens_at is distinct from old.voting_opens_at
      or new.voting_closes_at is distinct from old.voting_closes_at
    ) then
    raise exception 'a closed Smash round cannot be rescheduled';
  end if;

  if old.archived_at is null
    and new.archived_at is not null
    and old.voting_closes_at > now() then
    raise exception 'a Smash round cannot be archived before voting closes';
  end if;

  return new;
end;
$$;

create trigger lock_closed_smash_round_schedule
  before update on public.smash_rounds
  for each row execute function public.lock_closed_smash_round_schedule();

create or replace function public.lock_closed_smash_gallery()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and exists (
    select 1
    from public.smash_rounds r
    where r.id = old.round_id
      and r.voting_closes_at <= now()
  ) then
    raise exception 'the Smash gallery is locked after the poll closes';
  end if;

  if exists (
    select 1
    from public.smash_rounds r
    where r.id = new.round_id
      and r.voting_closes_at <= now()
  ) then
    raise exception 'the Smash gallery is locked after the poll closes';
  end if;

  return new;
end;
$$;

create trigger lock_closed_smash_gallery
  before insert or update on public.smash_entries
  for each row execute function public.lock_closed_smash_gallery();

create or replace function public.cast_smash_vote(
  p_entry_id uuid,
  p_choice public.smash_choice,
  p_feedback text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  feedback_text text := btrim(coalesce(p_feedback, ''));
begin
  if current_user_id is null then
    raise exception 'authentication required';
  end if;

  if not (select public.is_approved_member()) then
    raise exception 'approved membership required';
  end if;

  if p_entry_id is null or p_choice is null then
    raise exception 'entry and vote choice are required';
  end if;

  if char_length(feedback_text) > 300 then
    raise exception 'feedback must be 300 characters or fewer';
  end if;

  if not exists (
    select 1
    from public.smash_entries e
    join public.smash_rounds r on r.id = e.round_id
    where e.id = p_entry_id
      and e.is_visible
      and r.archived_at is null
      and r.voting_opens_at <= now()
      and r.voting_closes_at > now()
  ) then
    raise exception 'voting is not currently open for this card';
  end if;

  insert into public.smash_votes (entry_id, voter_id, choice, feedback)
  values (p_entry_id, current_user_id, p_choice, feedback_text)
  on conflict (entry_id, voter_id)
  do update set
    choice = excluded.choice,
    feedback = excluded.feedback,
    updated_at = now();

  return true;
end;
$$;

revoke all on function public.cast_smash_vote(uuid, public.smash_choice, text)
  from public, anon;
grant execute on function public.cast_smash_vote(uuid, public.smash_choice, text)
  to authenticated;
