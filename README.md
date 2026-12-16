# Chamber of Secrets

Next.js + Supabase foundation for the private gaming community. The application intentionally has no browser-local account system or simulated Council tools.

## Requirements

- Node.js 20.9+
- A Supabase project

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `RATE_LIMIT_SECRET` in `.env.local`. Generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Never expose the service-role key or rate-limit secret to the browser or commit them. Without these values the application directs auth flows to a setup page.
3. If the foundation migration has not been applied yet, run `supabase/migrations/20261209200000_foundation.sql` once. Then run `supabase/migrations/20261210011500_admin_console.sql`, `supabase/migrations/20261212160000_username_onboarding.sql`, `supabase/migrations/20261212170000_smash_or_pass.sql`, `supabase/migrations/20261212180000_smash_admin_curation.sql`, `supabase/migrations/20261212190000_profile_avatars.sql`, `supabase/migrations/20261212200000_smash_vote_feedback.sql`, and `supabase/migrations/20261212210000_smash_poll_schedule.sql` once each, in that order, in the same project. Use the Supabase Dashboard SQL Editor; do not rerun the original migration against an existing installation. The Smash or Pass migrations create the public `smash-media` storage bucket for curated photos and videos.
4. Configure Google OAuth in Supabase and Google Cloud as described in [Google sign-in](#google-sign-in).
5. Sign in with Google using the email for your admin account and choose a public username. If it is an existing Supabase account, verify Google is linked to that same user before continuing. Then grant that account its administrator role in the Supabase SQL editor:

   ```sql
   insert into public.admin_roles (user_id, role)
   select id, 'main_admin'
   from auth.users
   where lower(email) = lower('YOUR_SIGNUP_EMAIL')
   on conflict (user_id) do update set role = excluded.role;
   ```

6. Install and run:

   ```sh
   npm install
   npm run dev
   ```

## Security notes

- Sign-in is handled by Supabase Google OAuth. New profiles are automatically enabled and must choose a unique public username before accessing the app; the internal Supabase user ID remains private.
- New profiles are created as enabled by a database trigger. Client roles cannot update profiles or assign privileged roles.
- RLS is enabled on all application tables. Council tools check the authenticated user's database role before using the server-only service key. Administrators can suspend accounts but do not approve new members.
- Council actions have atomic Postgres-backed fixed-window rate limits. HMAC keys use a server-only secret; raw network addresses are not stored. Configure trusted proxy IP forwarding in production; do not trust user-controlled forwarding headers on a directly exposed server.
- Keep the rate-limit table bounded with scheduled cleanup of expired rows. For example, schedule `delete from public.rate_limits where reset_at < now() - interval '1 day'` with Supabase Cron.
- Google OAuth, MFA for administrators, database backups, and monitoring must also be configured before production.
- The main-admin console includes searchable member moderation, role assignment with last-admin protection, fixed teams and 14-day season administration, announcements, and an append-only audit history. Administrative changes require main-admin verification server-side and are rate-limited.
- Member profiles show their account details and one of ten built-in illustrated avatars. Avatar choices are validated and saved to the signed-in member's profile by a database function.
- Members can vote on any number of Smash or Pass cards, including multiple Smash and Pass picks, but each member has only one active vote per card and can change it while the poll is open. Optional feedback is public without voter names and is limited to 300 characters; the database exposes only anonymous summaries to members.
- Main admins set each season's voting open and close times in Nigerian time (WAT, UTC+1). Votes are accepted only during that window; at close, the entry or entries with the most Smash votes are declared joint winners in case of a tie. No Smash votes means no winner. The final result is calculated from locked vote totals without a scheduled job.
- The database migration is a foundation, not a finished competitive platform. Server-authoritative scoring, game rooms, automated season rollover, and fine-grained moderator scopes remain future implementation work.

## Google sign-in

1. In Google Cloud Console, create an OAuth 2.0 Client ID for a **Web application**. Add the Supabase project's callback URL shown in **Supabase → Authentication → Sign In / Providers → Google** to **Authorized redirect URIs**. It normally looks like `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In Supabase, enable the Google provider and enter the Google Client ID and Client Secret. Keep the secret in Supabase; never put it in this repository or share it in chat.
3. In **Supabase → Authentication → URL Configuration**, set the production Site URL and allow the app callback URL, for example `https://your-domain/auth/callback`. Add the exact localhost callback URL for local development.
4. Save the settings and try Google sign-in. For an existing admin account, choose the Google account with the same verified email and confirm in **Authentication → Users** that Google is linked to the existing user. If it appears as a separate user, stop before promoting it; the admin role belongs to the original user ID.
5. After verifying Google sign-in works for the admin, disable email/password sign-in in Supabase if you want to enforce Google-only authentication at the provider level.

## Deployment

Set the same environment variables in the deployment platform and apply database migrations before publishing. Do not deploy publicly until Google sign-in, authorization, backups, and production redirect URLs have been verified.

## Install as an app

The site is installable as a Progressive Web App when served over HTTPS. On supported browsers, choose **Install app** in the site or the browser menu. On iPhone or iPad, open the site in Safari, tap **Share**, then choose **Add to Home Screen**. The installed app still needs an internet connection; it does not cache game or account data for offline use.
