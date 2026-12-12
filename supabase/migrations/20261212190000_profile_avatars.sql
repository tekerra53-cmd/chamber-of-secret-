alter table public.profiles
  add column avatar_id text not null default 'avatar-01'
  check (avatar_id in (
    'avatar-01',
    'avatar-02',
    'avatar-03',
    'avatar-04',
    'avatar-05',
    'avatar-06',
    'avatar-07',
    'avatar-08',
    'avatar-09',
    'avatar-10'
  ));

create function public.set_profile_avatar(p_avatar_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required';
  end if;

  if p_avatar_id is null or p_avatar_id not in (
    'avatar-01',
    'avatar-02',
    'avatar-03',
    'avatar-04',
    'avatar-05',
    'avatar-06',
    'avatar-07',
    'avatar-08',
    'avatar-09',
    'avatar-10'
  ) then
    raise exception 'invalid profile avatar';
  end if;

  update public.profiles
  set avatar_id = p_avatar_id,
      updated_at = now()
  where id = (select auth.uid())
    and status = 'approved'
    and username_set;

  if not found then
    raise exception 'approved member profile not found';
  end if;

  return true;
end;
$$;

revoke all on function public.set_profile_avatar(text) from public, anon;
grant execute on function public.set_profile_avatar(text) to authenticated;
