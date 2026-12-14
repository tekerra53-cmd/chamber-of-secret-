do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'smash_lounge_messages'
  ) then
    alter publication supabase_realtime add table public.smash_lounge_messages;
  end if;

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
