# Chamber of Secrets

Next.js + Supabase foundation for the private gaming community. The application intentionally has no browser-local account system or simulated Council tools.

## Requirements

- Node.js 20.9+
- A Supabase project

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `RATE_LIMIT_SECRET` in `.env.local`. Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Never expose the service-role key or rate-limit secret to the browser or commit them. Without these values the application directs auth flows to a setup page.
3. Apply `supabase/migrations/20261209200000_foundation.sql` using the Supabase CLI or SQL editor.
4. In Supabase Auth, configure email confirmation and production redirect URLs.
5. Register your admin account and confirm its email. Then promote that account in the Supabase SQL editor:

   ```sql
   insert into public.admin_roles (user_id, role)
   select id, 'main_admin'
   from auth.users
   where lower(email) = lower('YOUR_SIGNUP_EMAIL')
   on conflict (user_id) do update set role = excluded.role;

   update public.profiles
   set status = 'approved'
   where id = (
     select id from auth.users
     where lower(email) = lower('YOUR_SIGNUP_EMAIL')
   );
   ```

   The password is created through Supabase Auth and is never placed in SQL or source control. The app accepts passwords of at least six characters; longer unique passwords are strongly recommended, especially for administrators.

6. Install and run:

   ```sh
   npm install
   npm run dev
   ```

## Security notes

- Password authentication and verification are handled by Supabase Auth; passwords are never stored in application tables. Recovery uses one-time Supabase email links and neutral responses to reduce account enumeration.
- New profiles are created by a database trigger in `pending` state. Client roles cannot update profiles, assign roles, or approve accounts.
- RLS is enabled on all application tables. Council approval uses a server action that checks the authenticated user's database role before using the server-only service key.
- Login, registration, recovery, password changes, and Council actions have atomic Postgres-backed fixed-window rate limits. HMAC keys use a server-only secret; raw network addresses are not stored. Configure trusted proxy IP forwarding in production; do not trust user-controlled forwarding headers on a directly exposed server.
- Keep the rate-limit table bounded with scheduled cleanup of expired rows. For example, schedule `delete from public.rate_limits where reset_at < now() - interval '1 day'` with Supabase Cron.
- Supabase Auth's own rate limits, email confirmation, secure SMTP, MFA for administrators, database backups, and monitoring must also be configured before production.
- The database migration is a foundation, not a finished competitive platform. Server-authoritative scoring, game rooms, season rollover, moderator scopes, and audit history remain future implementation work.

## Deployment

Set the same environment variables in the deployment platform and apply database migrations before publishing. Do not deploy publicly until authentication, email delivery, rate-limit behavior, authorization, backups, and production redirect URLs have been verified.
