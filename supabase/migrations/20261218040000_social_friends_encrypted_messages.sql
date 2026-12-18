create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (sender_id <> recipient_id)
);

create unique index friend_requests_one_pending_direction_idx
  on public.friend_requests (sender_id, recipient_id) where status = 'pending';
create index friend_requests_recipient_pending_idx
  on public.friend_requests (recipient_id, created_at desc) where status = 'pending';

create table public.friendships (
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create index friendships_friend_idx on public.friendships (friend_id);

create table public.member_public_keys (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  public_key text not null check (char_length(public_key) between 1 and 2048),
  updated_at timestamptz not null default now()
);

create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  ciphertext text not null check (char_length(ciphertext) between 1 and 12000),
  iv text not null check (char_length(iv) between 1 and 64),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index direct_messages_pair_created_idx
  on public.direct_messages (sender_id, recipient_id, created_at);
create index direct_messages_recipient_pair_created_idx
  on public.direct_messages (recipient_id, sender_id, created_at);

create table public.death_by_speed_result_posts (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  username text not null,
  season_name text not null,
  score integer not null check (score between 0 and 12000),
  created_at timestamptz not null default now(),
  unique (season_id, user_id)
);

create index death_by_speed_result_posts_created_idx
  on public.death_by_speed_result_posts (created_at desc);

create or replace function public.publish_death_by_speed_result(p_season_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
  v_season_name text;
  v_score integer;
begin
  if not (select public.is_approved_member()) then
    raise exception 'Only approved members can share game results';
  end if;

  select profile.username, season.name, score.best_score
  into v_username, v_season_name, v_score
  from public.death_by_speed_scores as score
  join public.profiles as profile on profile.id = score.user_id
  join public.seasons as season on season.id = score.season_id
  where score.season_id = p_season_id
    and score.user_id = (select auth.uid())
    and score.verified_at is not null
    and profile.status = 'approved';
  if not found then
    raise exception 'No verified score is available to share for this season';
  end if;

  insert into public.death_by_speed_result_posts
    (season_id, user_id, username, season_name, score)
  values
    (p_season_id, (select auth.uid()), v_username, v_season_name, v_score)
  on conflict (season_id, user_id) do update
  set username = excluded.username,
      season_name = excluded.season_name,
      score = excluded.score,
      created_at = now();
end;
$$;

create or replace function public.send_friend_request(p_recipient_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender_id uuid := (select auth.uid());
  v_request_id uuid;
begin
  if v_sender_id is null or not (select public.is_approved_member()) then
    raise exception 'Only approved members can add friends';
  end if;
  if p_recipient_id is null or p_recipient_id = v_sender_id then
    raise exception 'Choose another member';
  end if;

  perform 1
  from public.profiles
  where id in (v_sender_id, p_recipient_id)
  order by id
  for update;

  if not exists (
    select 1 from public.profiles
    where id = p_recipient_id and status = 'approved' and username_set
  ) then
    raise exception 'That member is not available';
  end if;
  if (
    select count(*) from public.friend_requests
    where sender_id = v_sender_id
      and created_at > now() - interval '24 hours'
  ) >= 50 then
    raise exception 'You have reached the daily friend request limit';
  end if;
  if exists (
    select 1 from public.friendships
    where user_id = v_sender_id and friend_id = p_recipient_id
  ) then
    raise exception 'You are already friends';
  end if;
  if exists (
    select 1 from public.friend_requests
    where status = 'pending'
      and ((sender_id = v_sender_id and recipient_id = p_recipient_id)
        or (sender_id = p_recipient_id and recipient_id = v_sender_id))
  ) then
    raise exception 'A friend request is already pending';
  end if;

  insert into public.friend_requests (sender_id, recipient_id)
  values (v_sender_id, p_recipient_id)
  returning id into v_request_id;
  return v_request_id;
end;
$$;

create or replace function public.respond_to_friend_request(p_request_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.friend_requests%rowtype;
begin
  if not (select public.is_approved_member()) then
    raise exception 'Only approved members can respond to friend requests';
  end if;

  select * into v_request
  from public.friend_requests
  where id = p_request_id
    and recipient_id = (select auth.uid())
    and status = 'pending'
  for update;
  if not found then
    raise exception 'Friend request is no longer available';
  end if;

  update public.friend_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      responded_at = now()
  where id = p_request_id;

  if p_accept then
    insert into public.friendships (user_id, friend_id)
    values
      (v_request.sender_id, v_request.recipient_id),
      (v_request.recipient_id, v_request.sender_id)
    on conflict do nothing;
  end if;
end;
$$;

alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.member_public_keys enable row level security;
alter table public.direct_messages enable row level security;
alter table public.death_by_speed_result_posts enable row level security;

drop policy if exists "Members can view shared Ludo results" on public.ludo_match_posts;
create policy "Members read own and friends shared Ludo results"
  on public.ludo_match_posts for select to authenticated
  using (
    (select public.is_approved_member())
    and (
      public.ludo_match_posts.winner_id = (select auth.uid())
      or exists (
        select 1 from public.friendships as friendship
        where friendship.user_id = (select auth.uid())
          and friendship.friend_id = public.ludo_match_posts.winner_id
      )
    )
  );

create policy "Members read their friend requests"
  on public.friend_requests for select to authenticated
  using (
    (select public.is_approved_member())
    and (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  );

create policy "Members read their friendships"
  on public.friendships for select to authenticated
  using ((select public.is_approved_member()) and user_id = (select auth.uid()));

create policy "Friends read member encryption keys"
  on public.member_public_keys for select to authenticated
  using (
    (select public.is_approved_member())
    and (
      user_id = (select auth.uid())
      or exists (
        select 1 from public.friendships as friendship
        where friendship.user_id = (select auth.uid())
          and friendship.friend_id = public.member_public_keys.user_id
      )
    )
  );
create policy "Members register their own public key"
  on public.member_public_keys for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_approved_member()));
create policy "Members update their own public key"
  on public.member_public_keys for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved_member()))
  with check (user_id = (select auth.uid()) and (select public.is_approved_member()));

create policy "Friends read encrypted direct messages"
  on public.direct_messages for select to authenticated
  using (
    (select public.is_approved_member())
    and ((sender_id = (select auth.uid())) or (recipient_id = (select auth.uid())))
  );
create policy "Friends send encrypted direct messages"
  on public.direct_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1 from public.friendships
      where user_id = (select auth.uid()) and friend_id = recipient_id
    )
    and exists (
      select 1 from public.profiles as recipient
      where recipient.id = direct_messages.recipient_id
        and recipient.status = 'approved'
        and recipient.username_set
    )
  );

create policy "Approved members read shared Death by Speed results"
  on public.death_by_speed_result_posts for select to authenticated
  using (
    (select public.is_approved_member())
    and (
      public.death_by_speed_result_posts.user_id = (select auth.uid())
      or exists (
        select 1 from public.friendships as friendship
        where friendship.user_id = (select auth.uid())
          and friendship.friend_id = public.death_by_speed_result_posts.user_id
      )
    )
  );

revoke all on public.friend_requests, public.friendships,
  public.member_public_keys, public.direct_messages,
  public.death_by_speed_result_posts from anon, authenticated;
grant select on public.friend_requests, public.friendships to authenticated;
grant select, insert, update on public.member_public_keys to authenticated;
grant select, insert on public.direct_messages to authenticated;
grant select on public.death_by_speed_result_posts to authenticated;

revoke all on function public.send_friend_request(uuid),
  public.respond_to_friend_request(uuid, boolean),
  public.publish_death_by_speed_result(uuid) from public, anon;
grant execute on function public.send_friend_request(uuid),
  public.respond_to_friend_request(uuid, boolean),
  public.publish_death_by_speed_result(uuid) to authenticated;
