alter table public.profiles
  add column username_set boolean not null default true;

update public.profiles
set username_set = false
where username = 'member_' || substr(replace(id::text, '-', ''), 1, 12);

update public.profiles
set status = 'approved'
where status in ('pending', 'rejected');

alter table public.profiles
  alter column status set default 'approved';

create or replace function public.create_profile_for_new_user()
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

  insert into public.profiles (id, username, status, username_set)
  values (new.id, requested_username, 'approved', false);
  return new;
end;
$$;

create function public.claim_username(p_username text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_username text := btrim(p_username);
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'authentication required';
  end if;

  if normalized_username is null
    or normalized_username !~ '^[A-Za-z0-9_-]{3,24}$' then
    raise exception 'username must be 3-24 letters, numbers, underscores, or hyphens';
  end if;

  update public.profiles
  set username = normalized_username,
      username_set = true
  where id = current_user_id
    and status = 'approved'
    and username_set = false;

  if not found then
    raise exception 'profile is not eligible to claim a username';
  end if;

  return true;
exception
  when unique_violation then
    return false;
end;
$$;

revoke all on function public.claim_username(text) from public, anon;
grant execute on function public.claim_username(text) to authenticated;
