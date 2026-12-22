# Xenixbet
A campus match-prediction demo. Students stake virtual coins only; the coins have no cash value and cannot be purchased or withdrawn.

New accounts start with 5 virtual coins. Each wager is fixed at 2 coins. When hosted on Node.js, admin-published fixtures and school branding (including uploaded logos) are stored by the server and shared with browsers using the same hosted site. On static hosting such as GitHub Pages, the site falls back to browser-local storage so the website and admin page still work, but those changes are not shared across browsers. Student accounts, balances, bets and leaderboard entries use browser local storage in either mode.

## Run locally

Run `node server.js`, then open `http://localhost:4173/` for the student page or `http://localhost:4173/admin.html` for the admin page. If the server was already running before these changes, stop and restart it. Keep the server running; it saves shared fixtures and school branding in `data/shared-data.json`. The first admin login imports existing fixtures and branding from that browser if the server has no shared data yet. Do not open the HTML files directly with `file://`.

On GitHub Pages, use the normal site URL. Admin changes work in the current browser using local storage, but cannot update students on other browsers without a hosted Node API.

For local development, the admin password defaults to `TOAA`. Before deploying, set `XENIX_ADMIN_PASSWORD` to a strong secret and `XENIX_SESSION_SECRET` to a separate random secret. The server binds to all network interfaces by default; set `HOST=127.0.0.1` if it should only be reachable from the same computer. Use HTTPS for a public deployment and set `XENIX_COOKIE_SECURE=true` when TLS is terminated by a reverse proxy.

## Limitations before public use

Cross-browser fixture and branding sync requires hosting the Node.js API; GitHub Pages alone is static and cannot provide it. Use persistent disk storage for `data/shared-data.json`, and back it up. Student accounts, balances, bets and leaderboard data remain browser-local, so match settlement/refunds are not synchronized between users. The supplied ad script's load event cannot verify that an ad was watched. Before public launch, use production-grade authentication, a shared database, server-enforced coin and settlement rules, and a provider-approved verified rewarded-ad callback.

Complete relevant school-policy, privacy and legal review before launch. This is a virtual-coin prediction game, not a real-money gambling product.
