# Xenixbet
A campus match-prediction demo. Students stake virtual coins only; the coins have no cash value and cannot be purchased or withdrawn.

New accounts start with 5 virtual coins. Each wager is fixed at 2 coins. Fixtures and school branding (including uploaded logos) are shared through the Node API or Supabase. New Supabase Auth profiles and coin balances can be used across devices; bet history and leaderboard entries are still browser-local.

## Supabase cross-user setup

The public project URL and publishable key are configured in `supabase-config.js`. Run `supabase.sql` once in the Supabase project's SQL Editor. This creates the shared fixture and school-branding tables and enables the demo public-read/demo-write policies.

Run the entire updated SQL file in the Supabase SQL Editor; it creates the Auth profile table and signup trigger as well as shared fixture and branding tables. In Supabase Authentication settings, enable email signup, set the Site URL to the deployed student-site URL, and add that URL to the redirect URL allowlist. Email confirmation is currently required, so users must confirm the signup email before signing in. Cross-device sign-in uses the student email and password. Accounts created before Supabase Auth remain local to their original browser; sign up through the updated page to create a cloud account.

After running the SQL, deploy or open the pages through the Node service or GitHub Pages. Static hosting uses Supabase automatically when `/api/shared-data` is unavailable.

The included demo policies allow browser writes. Replace them with Supabase Auth and role-based admin policies before public use.

## Run locally

Run `npm start`, then open `http://localhost:4173/` for the student page or `http://localhost:4173/admin.html` for the admin page. If the server was already running before these changes, stop and restart it. Keep the server running; it saves shared fixtures and school branding in `data/shared-data.json`. The first admin login imports existing fixtures and branding from that browser if the server has no shared data yet. Do not open the HTML files directly with `file://`.

## Deploy for cross-browser sharing

Deploy this repository as a Node.js web service on a host that provides persistent disk storage. Use `npm start` as the start command, configure `NODE_ENV=production`, set strong `XENIX_ADMIN_PASSWORD` and `XENIX_SESSION_SECRET` environment variables, and set `XENIX_DATA_FILE` to a path on the persistent disk. Students and admins must use the Node service's public URL for the pages and API. GitHub Pages can remain the source repository, but its static URL will only use browser-local storage and will not sync updates to other users.

For local development, the admin password defaults to `TOAA`. Set `XENIX_COOKIE_SECURE=true` when TLS is terminated by a reverse proxy.

## Limitations before public use

Cross-browser fixture and branding sync requires hosting the Node.js API; GitHub Pages alone is static and cannot provide it. Use persistent disk storage for `data/shared-data.json`, and back it up. Student accounts, balances, bets and leaderboard data remain browser-local, so match settlement/refunds are not synchronized between users. The supplied ad script's load event cannot verify that an ad was watched. Before public launch, use production-grade authentication, a shared database, server-enforced coin and settlement rules, and a provider-approved verified rewarded-ad callback.

Complete relevant school-policy, privacy and legal review before launch. This is a virtual-coin prediction game, not a real-money gambling product.
