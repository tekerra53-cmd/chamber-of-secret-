drop index if exists public.one_active_smash_lounge;

alter table public.smash_lounge_rooms
  add column if not exists expires_at timestamptz,
  add column if not exists extension_count integer not null default 0;

update public.smash_lounge_rooms
set expires_at = coalesce(expires_at, created_at + interval '2 hours')
where expires_at is null;

alter table public.smash_lounge_rooms alter column expires_at set not null;
create index if not exists smash_lounge_rooms_active_expiry_idx
  on public.smash_lounge_rooms (expires_at) where ended_at is null;

create or replace function public.extend_smash_lounge_room(p_room_id uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_expires_at timestamptz;
begin
  update public.smash_lounge_rooms
  set expires_at = expires_at + interval '2 hours', extension_count = extension_count + 1
  where id = p_room_id and host_id = (select auth.uid()) and ended_at is null
    and now() >= expires_at - interval '20 seconds' and now() < expires_at
  returning expires_at into v_expires_at;
  if v_expires_at is null then raise exception 'Spaces can only be continued during their final 20 seconds'; end if;
  return v_expires_at;
end;
$$;

revoke all on function public.extend_smash_lounge_room(uuid) from public, anon;
grant execute on function public.extend_smash_lounge_room(uuid) to authenticated;
