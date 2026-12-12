drop policy if exists "Approved members can read visible Smash entries"
  on public.smash_entries;
drop policy if exists "Members can enter their own Smash entry"
  on public.smash_entries;
drop policy if exists "Members can update their own Smash entry"
  on public.smash_entries;
drop policy if exists "Members can withdraw their own Smash entry"
  on public.smash_entries;

drop policy if exists "Members can vote on open Smash entries"
  on public.smash_votes;
drop policy if exists "Members can change their own Smash votes"
  on public.smash_votes;

drop policy if exists "Members can comment on visible Smash entries"
  on public.smash_comments;
drop policy if exists "Approved members can read Smash comments"
  on public.smash_comments;
drop policy if exists "Members can edit their own Smash comments"
  on public.smash_comments;
drop policy if exists "Members can delete their own Smash comments"
  on public.smash_comments;

alter table public.smash_entries
  drop constraint smash_entries_season_id_user_id_key;

alter table public.smash_entries
  rename column user_id to uploaded_by;

update public.smash_entries
set is_visible = false;

create policy "Approved members can read visible Smash entries"
  on public.smash_entries for select to authenticated
  using (
    (select public.is_main_admin())
    or ((select public.is_approved_member()) and is_visible)
  );

revoke insert, update, delete on public.smash_entries from authenticated;
grant select on public.smash_entries to authenticated;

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
        and s.archived_at is null
    )
  );

revoke all on public.smash_comments from anon, authenticated;
grant all on public.smash_comments to service_role;

drop policy if exists "Members can upload their own Smash media"
  on storage.objects;
drop policy if exists "Members can replace their own Smash media"
  on storage.objects;
drop policy if exists "Members can remove their own Smash media"
  on storage.objects;

create policy "Main admins can upload Smash media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_main_admin())
    and (select public.is_approved_member())
  );

create policy "Main admins can replace Smash media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_main_admin())
    and (select public.is_approved_member())
  )
  with check (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_main_admin())
    and (select public.is_approved_member())
  );

create policy "Main admins can remove Smash media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'smash-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_main_admin())
    and (select public.is_approved_member())
  );
