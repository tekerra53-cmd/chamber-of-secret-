# Chamber of Secrets

Next.js + Supabase foundation for the private gaming community. The application intentionally has no browser-local account system or simulated Council tools.

## Requirements

- Node.js 20.9+
- A Supabase project

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `RATE_LIMIT_SECRET` in `.env.local`. Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Never expose the service-role key or rate-limit secret to the browser or commit them. Without these values the application directs auth flows to a setup page.
3. If the foundation migration has not been applied yet, run `supabase/migrations/20261209200000_foundation.sql` once. Then run `supabase/migrations/20261210011500_admin_console.sql` once in the same project. Use the Supabase Dashboard SQL Editor; do not rerun the original migration against an existing installation.
4. Configure Google OAuth in Supabase and Google Cloud as described in [Google sign-in](#google-sign-in).
5. Sign in with Google using the email for your admin account. If it is an existing Supabase account, verify Google is linked to that same user before continuing. Then promote the account in the Supabase SQL editor:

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

6. Install and run:

   ```sh
   npm install
   npm run dev
   ```

## Security notes

- Sign-in is handled by Supabase Google OAuth. Google verifies the email address; new profiles are still created as `pending` and require Council approval.
- New profiles are created by a database trigger in `pending` state. Client roles cannot update profiles, assign roles, or approve accounts.
- RLS is enabled on all application tables. Council approval uses a server action that checks the authenticated user's database role before using the server-only service key.
- Council actions have atomic Postgres-backed fixed-window rate limits. HMAC keys use a server-only secret; raw network addresses are not stored. Configure trusted proxy IP forwarding in production; do not trust user-controlled forwarding headers on a directly exposed server.
- Keep the rate-limit table bounded with scheduled cleanup of expired rows. For example, schedule `delete from public.rate_limits where reset_at < now() - interval '1 day'` with Supabase Cron.
- Google OAuth, MFA for administrators, database backups, and monitoring must also be configured before production.
- The main-admin console includes searchable member moderation, role assignment with last-admin protection, fixed teams and 14-day season administration, announcements, and an append-only audit history. Administrative changes require main-admin verification server-side and are rate-limited.
- The database migration is a foundation, not a finished competitive platform. Server-authoritative scoring, game rooms, automated season rollover, and fine-grained moderator scopes remain future implementation work.

## Google sign-in

1. In Google Cloud Console, create an OAuth 2.0 Client ID for a **Web application**. Add the Supabase project's callback URL shown in **Supabase → Authentication → Sign In / Providers → Google** to **Authorized redirect URIs**. It normally looks like `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In Supabase, enable the Google provider and enter the Google Client ID and Client Secret. Keep the secret in Supabase; never put it in this repository or share it in chat.
3. In **Supabase → Authentication → URL Configuration**, set the production Site URL and allow the app callback URL, for example `https://your-domain/auth/callback`. Add the exact localhost callback URL for local development.
4. Save the settings and try Google sign-in. For an existing admin account, choose the Google account with the same verified email and confirm in **Authentication → Users** that Google is linked to the existing user. If it appears as a separate user, stop before promoting it; the admin role belongs to the original user ID.
5. After verifying Google sign-in works for the admin, disable email/password sign-in in Supabase if you want to enforce Google-only authentication at the provider level.

## Deployment

Set the same environment variables in the deployment platform and apply database migrations before publishing. Do not deploy publicly until Google sign-in, authorization, backups, and production redirect URLs have been verified.
