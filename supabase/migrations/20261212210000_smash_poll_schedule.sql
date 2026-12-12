alter table public.seasons
  add column voting_opens_at timestamptz,
  add column voting_closes_at timestamptz;

update public.seasons
set
  voting_opens_at = starts_at,
  voting_closes_at = ends_at;

alter table public.seasons
  alter column voting_opens_at set not null,
  alter column voting_closes_at set not null,
  add constraint seasons_voting_window_check
    check (voting_closes_at > voting_opens_at);

create function public.lock_closed_smash_schedule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.voting_closes_at <= now()
    and (
      new.voting_opens_at is distinct from old.voting_opens_at
      or new.voting_closes_at is distinct from old.voting_closes_at
    ) then
    raise exception 'a closed Smash poll cannot be rescheduled';
  end if;
  return new;
end;
$$;

create trigger lock_closed_smash_schedule
  before update of voting_opens_at, voting_closes_at on public.seasons
  for each row execute function public.lock_closed_smash_schedule();

create function public.lock_closed_smash_gallery()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and exists (
    select 1
    from public.seasons s
    where s.id = old.season_id
      and s.voting_closes_at <= now()
  ) then
    raise exception 'the Smash gallery is locked after the poll closes';
  end if;

  if exists (
    select 1
    from public.seasons s
    where s.id = new.season_id
      and s.voting_closes_at <= now()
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
    join public.seasons s on s.id = e.season_id
    where e.id = p_entry_id
      and e.is_visible
      and s.archived_at is null
      and s.voting_opens_at <= now()
      and s.voting_closes_at > now()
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
