# Xenixbet
A browser-based campus match-prediction demo. Students stake virtual coins only; the coins have no cash value and cannot be purchased or withdrawn.

New accounts start with 5 virtual coins. Each wager is fixed at 2 coins. Accounts, balances, fixtures, bets and leaderboard entries are stored in the browser's local storage, so this demo works without a Supabase project but does not share data across devices.

## Run locally

Serve this folder over HTTPS or `localhost` (password hashing may not work when opening the pages as `file://`). Open `index.html` for the student page and use its admin link to open `admin.html`. Use the same browser profile and site origin on both pages; local storage is browser-specific.

The admin demo password is `TOAA`, embedded in the page and not secure for public use. Admin-created fixtures, branding and logos are saved in that browser's local storage.

## Limitations before public use

This is not a production multi-user service. Browser data can be edited and is not shared across players or devices. The supplied ad script's load event cannot verify that an ad was watched. Before public launch, use server-side authentication, a shared database, server-enforced coin and settlement rules, and a provider-approved verified rewarded-ad callback. Never put administrator credentials or service-role keys in browser code.

Complete relevant school-policy, privacy and legal review before launch. This is a virtual-coin prediction game, not a real-money gambling product.
