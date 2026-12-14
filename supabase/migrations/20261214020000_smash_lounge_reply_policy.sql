create or replace function public.is_smash_lounge_reply_valid(
  p_reply_to_message_id uuid,
  p_room_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.smash_lounge_messages replied
    join public.smash_lounge_rooms lounge on lounge.id = replied.room_id
    where replied.id = p_reply_to_message_id
      and replied.room_id = p_room_id
      and replied.moderated_at is null
      and lounge.ended_at is null
  );
$$;

revoke all on function public.is_smash_lounge_reply_valid(uuid, uuid) from public, anon;
grant execute on function public.is_smash_lounge_reply_valid(uuid, uuid) to authenticated;

drop policy if exists "Members can post their own Smash lounge messages"
  on public.smash_lounge_messages;

create policy "Members can post their own Smash lounge messages"
  on public.smash_lounge_messages for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1
      from public.smash_lounge_rooms lounge
      where lounge.id = room_id and lounge.ended_at is null
    )
    and not (select public.is_smash_lounge_participant_removed(room_id))
    and (
      reply_to_message_id is null
      or (
        select public.is_smash_lounge_reply_valid(reply_to_message_id, room_id)
      )
    )
  );
