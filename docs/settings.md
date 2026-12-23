# Settings

Set these as environment variables, in `.env` with Docker, or with `--var NAME=VALUE` and `--secret NAME` when you deploy to Cloudflare. Everything has a working default on your own computer.

## Addresses

| Name | Default | What it does |
|---|---|---|
| `APP_URL` | `http://localhost:4400` | Where people and agents go. |
| `CONTENT_HOST` | `view.localhost:4400` | Pages run on their own subdomains of this. Use a second domain, and nothing else on it. |
| `CONTENT_SCHEME` | same as `APP_URL` | `https` or `http`, for pages. |
| `PORT`, `HOST` | `4400`, `127.0.0.1` | What the server listens on. The Docker image listens on `0.0.0.0`. |
| `TRUST_PROXY` | `off` | `on` when a proxy you run is in front. The caller's address then comes from the last entry in `X-Forwarded-For`. Leave it off otherwise, or anyone can claim any address. |

## People

| Name | Default | What it does |
|---|---|---|
| `SIGNUPS` | `open` | `invite` lets in only admins and people something was shared with. |
| `ANONYMOUS` | `on` | `off` means publishing needs an account. When on, unclaimed pages last a day. |
| `ADMIN_EMAILS` | | Who can handle reports and pick the pages in Explore. Separate with commas. |
| `SECRET` | made on first start | Signs page addresses and encrypts saved API keys. Keep it the same, or people have to enter their keys again. On a server it lives in `DATA_DIR/secret`. |
| `SOURCE_URL` | | Shown as "Source" in the footer. If you change the code and run it for others, the AGPL asks you to offer them yours. |

## Mail

Sign-in codes and invitations. Without mail, a code is shown on screen only to someone at the server's own machine. For everyone else it's written to the server's log.

| Name | What it does |
|---|---|
| `MAIL_FROM` | The sender, e.g. `Artifactor <hello@example.com>`. |
| `SMTP_URL` | Any mail server, e.g. `smtps://user:password@smtp.example.com`. Not on Cloudflare. |
| `RESEND_API_KEY` | Sends through Resend. |
| `MAIL_API_URL`, `MAIL_API_KEY` | Any service that takes a POST of `{from, to, subject, text}` with a bearer key. |
| `SHOW_CODES` | `on` shows every code on screen, to anyone. Only for a network where you trust everybody. |

## The browser that proofs pages

| Name | Default | What it does |
|---|---|---|
| `BROWSER` | `on` | `off` turns proofs, `look`, and PDF and picture exports off. |
| `CHROMIUM_PATH` | Playwright's own | Another Chromium or Chrome. |
| `CHROMIUM_SANDBOX` | `on` | `off` only if you trust everyone who can publish. See [self-hosting](self-hosting.md#the-browser). |
| `PROOFS_AT_ONCE` | `3` | How many pages are checked at the same time. With three, everything together peaks at about 400 MB of memory. |
| `INSIDE_HOSTS` | | Names on your own network that pages, brands and API routes may reach. Everything private is refused otherwise. |

## Files

| Name | Default | What it does |
|---|---|---|
| `DATA_DIR` | `data` | The databases, and files unless you use S3. |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | | Keeps files in any S3-compatible storage. |
| `MAX_FILE_MB`, `MAX_PUBLISH_MB` | `32`, `64` | The largest file, and the largest page with all its files. 24 and 24 on Cloudflare, where a Worker has 128 MB of memory. |
| `MAX_DATA_MB` | `100` | What one page can store as records. |
| `GUEST_PAGES` | `25` | Pages someone can keep before adding an email. |

## The model

Used for making pages inside the app, and by pages that ask a model. Connected agents don't need it. Without a key here, each person can add their own in Settings.

| Name | Default | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | | You pay for everyone who hasn't added their own. |
| `ANTHROPIC_BASE_URL` | | A gateway that speaks the Messages API. |
| `STUDIO_MODEL`, `STUDIO_EFFORT` | `claude-opus-5-6`, `high` | For making pages in the app. |
| `PAGE_AI_MODEL` | `claude-opus-5-6` | For pages that call `artifactor.ai`. |
| `AI_CALLS_PER_VIEWER_HOUR` | `40` | A cap for each viewer of a page. |
