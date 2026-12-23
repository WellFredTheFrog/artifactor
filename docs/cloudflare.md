# On Cloudflare

Artifactor runs as one Worker, with nothing to keep up between visits.

| Part | Where it lives |
|---|---|
| Accounts, pages, versions, comments | D1 |
| Files and pictures | R2 |
| Each page's records, and who's on it now | A Durable Object per page |
| Proofs and PDF, picture and PowerPoint exports | Browser Run |
| The app's own files | Static assets, served without running the Worker |

## Before you start

- **Two domains on your Cloudflare account.** One for the app (a subdomain is fine), and one used only for pages. Every page runs on its own subdomain of the second one, so nothing a page does can reach the app or your other sites. A cheap domain will do. Use the domain itself, not a subdomain of it: the free certificate covers `*.example-pages.com`, but not `*.pages.example.com`.
- **The Workers Paid plan**, $5 a month. The Free plan stops a request after 10 ms of processor time, and checking a published page takes longer than that.
- Node 22.13 or newer.

## Deploy

```sh
npm install
npx wrangler login
npm run deploy:cloudflare -- --app artifacts.example.com --pages example-pages.com --admin you@example.com
```

The first deploy makes the database, the storage and a secret. It ends by checking both addresses, and tells you the one DNS record to add for pages:

```
Type AAAA   Name *   Address 100::   Proxied
```

Your answers are kept in `wrangler.local.json`. To deploy again, after an update or to change a setting:

```sh
npm run deploy:cloudflare
npm run deploy:cloudflare -- --signups invite
```

`--check` builds and checks everything without sending it. `--help` lists the rest. All the settings are in [settings.md](settings.md).

## Mail

Until mail is set up, sign-in codes are only written to the Worker's log: `npx wrangler tail artifactor`. That's enough to sign in yourself.

- **Resend, or anything like it:** `RESEND_API_KEY=… npm run deploy:cloudflare -- --secret RESEND_API_KEY --var "MAIL_FROM=Artifactor <hello@example.com>"`
- **Cloudflare Email Sending**, in beta: set the domain up in the dashboard, then `npm run deploy:cloudflare -- --mail-from hello@example.com`

## What it costs

Prices from Cloudflare's own pages in December 2026. The $5 covers, each month:

| | Included | After that |
|---|---|---|
| Requests | 10 million | $0.30 a million |
| Processor time | 30 million ms | $0.02 a million ms |
| Durable Object requests | 1 million | $0.15 a million |
| Browser time | 10 hours | $0.09 an hour |
| Files in R2 | 10 GB, and downloads are free | $0.0185 a GB |
| D1 | 5 GB, 25 billion rows read, 50 million written | $0.75 a GB, $0.001 a million read, $1 a million written |

Browser time runs out first. A proof takes a few seconds, so 10 hours is several thousand of them. To spend less: `--anonymous off` keeps strangers from publishing, and `--no-proofs` leaves the browser out.

People on a page cost next to nothing while nothing happens: their connections stay open while the Durable Object sleeps.

The model is billed separately, by Anthropic, and only if you add a key: `ANTHROPIC_API_KEY=… npm run deploy:cloudflare -- --secret ANTHROPIC_API_KEY`. Agents that connect use their own.

## Backups

D1 keeps 30 days of history you can go back to (`npx wrangler d1 time-travel`). `npx wrangler d1 export artifactor --remote --output backup.sql` makes a copy. Files are in the `artifactor-files` bucket. What a page stores lives in its Durable Object; to copy it, export the page as JSON.
