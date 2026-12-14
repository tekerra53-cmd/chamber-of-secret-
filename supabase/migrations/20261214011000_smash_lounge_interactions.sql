create or replace function public.is_smash_lounge_participant_removed(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.smash_lounge_participant_controls c
    where c.room_id = p_room_id
      and c.user_id = (select auth.uid())
      and c.removed_at is not null
  );
$$;

create or replace function public.is_smash_lounge_message_removed_for_user(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.smash_lounge_messages m
    join public.smash_lounge_participant_controls c on c.room_id = m.room_id
    where m.id = p_message_id
      and c.user_id = (select auth.uid())
      and c.removed_at is not null
  );
$$;

revoke all on function public.is_smash_lounge_participant_removed(uuid) from public, anon;
revoke all on function public.is_smash_lounge_message_removed_for_user(uuid) from public, anon;
grant execute on function public.is_smash_lounge_participant_removed(uuid) to authenticated;
grant execute on function public.is_smash_lounge_message_removed_for_user(uuid) to authenticated;

alter table public.smash_lounge_messages
  add column if not exists reply_to_message_id uuid
  references public.smash_lounge_messages(id) on delete set null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.smash_lounge_messages'::regclass
      and conname = 'smash_lounge_messages_reply_to_message_id_fkey'
  ) then
    alter table public.smash_lounge_messages
      add constraint smash_lounge_messages_reply_to_message_id_fkey
      foreign key (reply_to_message_id)
      references public.smash_lounge_messages(id)
      on delete set null;
  end if;
end
$$;

create index if not exists smash_lounge_messages_reply_to_idx
  on public.smash_lounge_messages (reply_to_message_id);

drop policy if exists "Approved members can read Smash lounge messages"
  on public.smash_lounge_messages;

create policy "Approved members can read Smash lounge messages"
  on public.smash_lounge_messages for select to authenticated
  using (
    (select public.is_approved_member())
    and exists (
      select 1
      from public.smash_lounge_rooms r
      where r.id = room_id and r.ended_at is null
    )
    and not (select public.is_smash_lounge_participant_removed(room_id))
  );

drop policy if exists "Members can post their own Smash lounge messages"
  on public.smash_lounge_messages;

create policy "Members can post their own Smash lounge messages"
  on public.smash_lounge_messages for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1
      from public.smash_lounge_rooms r
      where r.id = room_id and r.ended_at is null
    )
    and not (select public.is_smash_lounge_participant_removed(room_id))
    and (
      reply_to_message_id is null
      or exists (
        select 1
        from public.smash_lounge_messages replied
        where replied.id = public.smash_lounge_messages.reply_to_message_id
          and replied.room_id = public.smash_lounge_messages.room_id
          and replied.moderated_at is null
      )
    )
  );

create table if not exists public.smash_lounge_message_reactions (
  message_id uuid not null references public.smash_lounge_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '😂', '🔥', '👏', '😮', '🥰')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index if not exists smash_lounge_message_reactions_message_idx
  on public.smash_lounge_message_reactions (message_id);

alter table public.smash_lounge_message_reactions enable row level security;
alter table public.smash_lounge_message_reactions replica identity full;

drop policy if exists "Approved members can read active lounge reactions"
  on public.smash_lounge_message_reactions;

create policy "Approved members can read active lounge reactions"
  on public.smash_lounge_message_reactions for select to authenticated
  using (
    (select public.is_approved_member())
    and exists (
      select 1
      from public.smash_lounge_messages m
      join public.smash_lounge_rooms r on r.id = m.room_id
      where m.id = message_id and r.ended_at is null
    )
    and not (select public.is_smash_lounge_message_removed_for_user(message_id))
  );

drop policy if exists "Members can add their own lounge reactions"
  on public.smash_lounge_message_reactions;

create policy "Members can add their own lounge reactions"
  on public.smash_lounge_message_reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1
      from public.smash_lounge_messages m
      join public.smash_lounge_rooms r on r.id = m.room_id
      where m.id = message_id
        and r.ended_at is null
        and m.moderated_at is null
    )
    and not (select public.is_smash_lounge_message_removed_for_user(message_id))
  );

drop policy if exists "Members can remove their own lounge reactions"
  on public.smash_lounge_message_reactions;

create policy "Members can remove their own lounge reactions"
  on public.smash_lounge_message_reactions for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1
      from public.smash_lounge_messages m
      join public.smash_lounge_rooms r on r.id = m.room_id
      where m.id = message_id and r.ended_at is null
    )
    and not (select public.is_smash_lounge_message_removed_for_user(message_id))
  );

revoke all on public.smash_lounge_message_reactions from anon, authenticated;
grant select, insert, delete on public.smash_lounge_message_reactions to authenticated;
grant all on public.smash_lounge_message_reactions to service_role;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'smash_lounge_message_reactions'
  ) then
    alter publication supabase_realtime add table public.smash_lounge_message_reactions;
  end if;
end
$$;
