create table public.smash_lounge_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  host_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create unique index one_active_smash_lounge
  on public.smash_lounge_rooms ((true))
  where ended_at is null;

create table public.smash_lounge_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.smash_lounge_rooms(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  moderated_by uuid references public.profiles(id) on delete set null
);

create index smash_lounge_messages_room_created_idx
  on public.smash_lounge_messages (room_id, created_at);

create table public.smash_lounge_participant_controls (
  room_id uuid not null references public.smash_lounge_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  is_muted boolean not null default false,
  removed_at timestamptz,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.smash_lounge_rooms enable row level security;
alter table public.smash_lounge_messages enable row level security;
alter table public.smash_lounge_participant_controls enable row level security;

create policy "Approved members can read Smash lounge rooms"
  on public.smash_lounge_rooms for select to authenticated
  using ((select public.is_approved_member()) and ended_at is null);

create policy "Approved members can read Smash lounge messages"
  on public.smash_lounge_messages for select to authenticated
  using (
    (select public.is_approved_member())
    and exists (
      select 1
      from public.smash_lounge_rooms r
      where r.id = smash_lounge_messages.room_id and r.ended_at is null
    )
    and not exists (
      select 1
      from public.smash_lounge_participant_controls c
      where c.room_id = smash_lounge_messages.room_id
        and c.user_id = (select auth.uid())
        and c.removed_at is not null
    )
  );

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
    and not exists (
      select 1
      from public.smash_lounge_participant_controls c
      where c.room_id = room_id
        and c.user_id = (select auth.uid())
        and c.removed_at is not null
    )
  );

revoke all on public.smash_lounge_rooms, public.smash_lounge_messages,
  public.smash_lounge_participant_controls from anon, authenticated;
grant select on public.smash_lounge_rooms, public.smash_lounge_messages to authenticated;
grant insert on public.smash_lounge_messages to authenticated;
grant all on public.smash_lounge_rooms, public.smash_lounge_messages,
  public.smash_lounge_participant_controls to service_role;

alter publication supabase_realtime add table public.smash_lounge_messages;
