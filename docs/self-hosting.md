# On your own server

One program and one folder of data. No other services are needed, and 1 GB of memory is enough.

## With Docker

```sh
docker compose up -d
```

Open http://localhost:4400. The first build takes a few minutes, mostly to download a browser. Only this machine can reach it, and sign-in codes are shown on screen, since there's no mail yet.

### Putting it on the internet

You need two domains. One is for the app. The other is used only for pages: each page runs on its own subdomain, so nothing a page does can reach the app or your other sites. Point both at the server: the app's name, and `*` on the pages domain.

Copy `.env.example` to `.env` and fill in the first two parts:

```sh
APP_URL=https://artifacts.example.com
CONTENT_HOST=example-pages.com
TRUST_PROXY=on
DNS_PROVIDER=cloudflare     # or another from https://github.com/caddy-dns
DNS_TOKEN=…                 # a token that can edit the pages domain's DNS
```

```sh
docker compose --profile web up -d
```

This adds Caddy, which gets the certificates and renews them. Pages share one wildcard certificate, and that can only be proven through DNS, which is what the token is for.

Then add mail, so other people can sign in, and set `ADMIN_EMAILS` to yourself. If it's for you or your team, also set `SIGNUPS=invite` and `ANONYMOUS=off`. Everything else is in [settings.md](settings.md).

**Behind your own proxy instead:** start it without the profile and send both names to `127.0.0.1:4400`, with the `Host` header unchanged and WebSockets allowed. The proxy must set `X-Forwarded-For`. A Cloudflare Tunnel works too, and brings its own certificates.

## Without Docker

Node 22.13 or newer.

```sh
npm install
npm run build
npx playwright-core install --with-deps --only-shell chromium
npm start
```

Data goes in `./data`. Settings come from the environment: `APP_URL=… CONTENT_HOST=… npm start`.

## The browser

Artifactor opens every page it publishes in Chromium, to take pictures and find faults. Those pages may be written by strangers, so Chromium's own sandbox stays on, and the browser can't reach your machine or your network.

With Docker this works as it is: `compose.yaml` allows what the sandbox needs and nothing more.

Without Docker, Ubuntu 23.10 and later stop programs from making a sandbox unless a rule names them. The log then says "Pages aren't being proofed", and pages are published without a check. To add a rule for this browser only:

```sh
sudo tee /etc/apparmor.d/artifactor-chromium <<'END'
abi <abi/4.0>,
include <tunables/global>
profile artifactor-chromium @{HOME}/.cache/ms-playwright/chromium*/** flags=(unconfined) {
  userns,
}
END
sudo systemctl reload apparmor
```

Then restart Artifactor. If only people you trust publish here, you can set `CHROMIUM_SANDBOX=off` instead. To go without a browser, set `BROWSER=off`.

## Backups

Everything is in the data folder: stop it, copy the folder, start it.

```sh
docker compose stop && docker compose cp artifactor:/data ./backup && docker compose start
```

Keep the copy private. It holds the secret that unlocks saved API keys.

## Updating

```sh
git pull && docker compose up -d --build
```

The database updates itself on start.
