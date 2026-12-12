alter table public.smash_votes
  add column feedback text not null default ''
  check (char_length(feedback) <= 300);

drop policy if exists "Approved members can read Smash votes"
  on public.smash_votes;
drop policy if exists "Members can vote on open Smash entries"
  on public.smash_votes;
drop policy if exists "Members can change their own Smash votes"
  on public.smash_votes;
drop policy if exists "Members can delete their own Smash votes"
  on public.smash_votes;

revoke all on public.smash_votes from anon, authenticated;
grant all on public.smash_votes to service_role;

create function public.cast_smash_vote(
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
  ) then
    raise exception 'gallery card is not open for voting';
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

create function public.get_smash_vote_summary(p_entry_ids uuid[])
returns table (
  entry_id uuid,
  smash_count bigint,
  pass_count bigint,
  my_vote public.smash_choice,
  my_feedback text,
  feedback jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with visible_entries as (
    select e.id
    from public.smash_entries e
    join public.seasons s on s.id = e.season_id
    where e.id = any(coalesce(p_entry_ids, '{}'::uuid[]))
      and e.is_visible
      and s.archived_at is null
      and (select public.is_approved_member())
  ),
  vote_stats as (
    select
      v.entry_id,
      count(*) filter (where v.choice = 'smash') as smash_count,
      count(*) filter (where v.choice = 'pass') as pass_count,
      (array_agg(v.choice order by v.updated_at desc)
        filter (where v.voter_id = (select auth.uid())))[1] as my_vote,
      (array_agg(v.feedback order by v.updated_at desc)
        filter (where v.voter_id = (select auth.uid())))[1] as my_feedback
    from public.smash_votes v
    join visible_entries e on e.id = v.entry_id
    group by v.entry_id
  ),
  feedback_ranked as (
    select
      v.entry_id,
      v.choice,
      v.feedback,
      v.updated_at,
      row_number() over (
        partition by v.entry_id
        order by v.updated_at desc
      ) as feedback_rank
    from public.smash_votes v
    join visible_entries e on e.id = v.entry_id
    where nullif(btrim(v.feedback), '') is not null
  ),
  feedback_feed as (
    select
      f.entry_id,
      jsonb_agg(
        jsonb_build_object('choice', f.choice, 'text', f.feedback)
        order by f.updated_at desc
      ) as feedback
    from feedback_ranked f
    where f.feedback_rank <= 10
    group by f.entry_id
  )
  select
    e.id,
    coalesce(s.smash_count, 0::bigint),
    coalesce(s.pass_count, 0::bigint),
    s.my_vote,
    s.my_feedback,
    coalesce(f.feedback, '[]'::jsonb)
  from visible_entries e
  left join vote_stats s on s.entry_id = e.id
  left join feedback_feed f on f.entry_id = e.id;
$$;

revoke all on function public.cast_smash_vote(uuid, public.smash_choice, text)
  from public, anon;
grant execute on function public.cast_smash_vote(uuid, public.smash_choice, text)
  to authenticated;

revoke all on function public.get_smash_vote_summary(uuid[])
  from public, anon;
grant execute on function public.get_smash_vote_summary(uuid[])
  to authenticated;
