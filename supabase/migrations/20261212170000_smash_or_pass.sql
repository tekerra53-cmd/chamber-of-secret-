create type public.smash_choice as enum ('smash', 'pass');
create type public.smash_media_type as enum ('photo', 'video');

create function public.is_approved_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'approved' and username_set
  );
$$;

create policy "Approved members can read fellow member profiles"
  on public.profiles for select to authenticated
  using ((select public.is_approved_member()) and status = 'approved');

create table public.smash_entries (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_url text not null check (char_length(media_url) between 1 and 2048),
  media_type public.smash_media_type not null,
  caption text not null default '' check (char_length(caption) <= 240),
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id, user_id)
);

create index smash_entries_season_visible_idx
  on public.smash_entries (season_id, is_visible, created_at);

create trigger set_smash_entry_updated_at
  before update on public.smash_entries
  for each row execute function public.set_updated_at();

create table public.smash_votes (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.smash_entries(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  choice public.smash_choice not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entry_id, voter_id)
);

create index smash_votes_entry_idx on public.smash_votes (entry_id);

create trigger set_smash_vote_updated_at
  before update on public.smash_votes
  for each row execute function public.set_updated_at();

create table public.smash_comments (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.smash_entries(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index smash_comments_entry_created_idx
  on public.smash_comments (entry_id, created_at);

alter table public.smash_entries enable row level security;
alter table public.smash_votes enable row level security;
alter table public.smash_comments enable row level security;

create policy "Approved members can read visible Smash entries"
  on public.smash_entries for select to authenticated
  using (
    (select public.is_main_admin())
    or (
      (select public.is_approved_member())
      and (is_visible or user_id = (select auth.uid()))
    )
  );

create policy "Members can enter their own Smash entry"
  on public.smash_entries for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1 from public.seasons
      where id = season_id and archived_at is null
    )
  );

create policy "Members can update their own Smash entry"
  on public.smash_entries for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved_member()))
  with check (
    user_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1 from public.seasons
      where id = season_id and archived_at is null
    )
  );

create policy "Members can withdraw their own Smash entry"
  on public.smash_entries for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Approved members can read Smash votes"
  on public.smash_votes for select to authenticated
  using ((select public.is_approved_member()) or (select public.is_main_admin()));

create policy "Members can vote on open Smash entries"
  on public.smash_votes for insert to authenticated
  with check (
    voter_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1 from public.smash_entries e
      join public.seasons s on s.id = e.season_id
      where e.id = entry_id
        and e.is_visible
        and e.user_id <> (select auth.uid())
        and s.archived_at is null
    )
  );

create policy "Members can change their own Smash votes"
  on public.smash_votes for update to authenticated
  using (voter_id = (select auth.uid()) and (select public.is_approved_member()))
  with check (
    voter_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1 from public.smash_entries e
      join public.seasons s on s.id = e.season_id
      where e.id = entry_id
        and e.is_visible
        and e.user_id <> (select auth.uid())
        and s.archived_at is null
    )
  );

create policy "Members can delete their own Smash votes"
  on public.smash_votes for delete to authenticated
  using (voter_id = (select auth.uid()));

create policy "Approved members can read Smash comments"
  on public.smash_comments for select to authenticated
  using ((select public.is_approved_member()) or (select public.is_main_admin()));

create policy "Members can comment on visible Smash entries"
  on public.smash_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select public.is_approved_member())
    and exists (
      select 1 from public.smash_entries e
      where e.id = entry_id and (e.is_visible or e.user_id = (select auth.uid()))
    )
  );

create policy "Members can edit their own Smash comments"
  on public.smash_comments for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create policy "Members can delete their own Smash comments"
  on public.smash_comments for delete to authenticated
  using (author_id = (select auth.uid()));

revoke all on public.smash_entries, public.smash_votes, public.smash_comments
  from anon, authenticated;
grant select, insert, update, delete
  on public.smash_entries, public.smash_votes, public.smash_comments
  to authenticated;
grant all on public.smash_entries, public.smash_votes, public.smash_comments
  to service_role;

revoke all on function public.is_approved_member() from public, anon;
grant execute on function public.is_approved_member() to authenticated;

insert into storage.buckets (id, name, public)
values ('smash-media', 'smash-media', true)
on conflict (id) do update set public = true;

create policy "Smash media is publicly readable"
  on storage.objects for select to public
  using (bucket_id = 'smash-media');

create policy "Members can upload their own Smash media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Members can replace their own Smash media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Members can remove their own Smash media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
