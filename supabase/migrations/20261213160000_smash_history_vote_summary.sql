create or replace function public.get_smash_vote_summary(p_entry_ids uuid[])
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
    where e.id = any(coalesce(p_entry_ids, '{}'::uuid[]))
      and e.is_visible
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
