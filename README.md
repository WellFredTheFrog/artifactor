<img src="web/public/icon.svg" width="72" alt="">

# Artifactor

**Keep your pages. Choose any model.** Artifactor is a free, open-source, self-hosted alternative to Claude Artifacts. Bring your own agent: it makes the page with whatever model you use, and Artifactor opens it in a real browser, tells the agent what's wrong, keeps it in your brand and publishes it at a link. It has no model of its own and never asks for a model API key. Run it on your own machine or on Cloudflare.

![The front page: "Keep your pages. Choose any model." above an arcade of pages that agents made](docs/images/front.png)

## Try it

```sh
docker compose up -d        # then open http://localhost:4400
```

Connect the agent you already use:

```sh
claude mcp add --transport http artifactor http://localhost:4400/mcp
```

Or use the command line, with no account:

```sh
curl -s http://localhost:4400/cli.mjs -o artifactor.mjs
node artifactor.mjs publish page.html
```

## What it does

- **Looks before you do.** Every version is opened at desktop, dark and phone sizes. The agent gets the picture and a list of measured faults: broken scripts, blocked requests, sideways scrolling, unreadable or overlapping text, colours that aren't in the brand. It can also click and type its way through the page.
- **Guides the design.** Before writing, the agent gets advice for that kind of page, plus your brand or three directions that suit the subject and differ from the last few pages.
- **Keeps to your brand.** Give a website or a tokens file, and it reads the colours, type and shape. Change the brand later and every page follows, with no rewriting.
- **Makes many kinds of page.** Documents, dashboards, decks, sheets, boards, small apps, games, explainers, posters. Kits do the hard parts, such as charts, slides and formulas.
- **Gives pages a memory.** Shared records with rules about who can write, who's here right now, uploads, and API calls whose keys stay on the server.
- **Works with people.** Comments on any element, text edits on the page itself, versions you can compare and bring back, edits that merge instead of overwriting.
- **Shares safely.** Private, by link, by email or company, with a password or an end date. Every page runs on its own address, away from the app and from other pages.
- **Lets you leave.** Export to one HTML file that keeps working offline, PDF, PowerPoint, picture, Markdown, or the source and data.
- **Runs many Claude artifacts.** Pages that use `window.claude` for data, presence and files work as they are. Ones that ask Claude for answers or use its connectors don't, because there's no model here.

![A page on the left. On the right, what the proof found: pale text, a missing picture, a blocked address, a table wider than a phone](docs/images/proof.png)

## Hosting

| | Your own server | Cloudflare |
|---|---|---|
| Start | `docker compose up -d` | `npm run deploy:cloudflare` |
| Runs on | One Node program | One Worker |
| Database | SQLite | D1 |
| Files | A folder, or any S3 storage | R2 |
| Live pages | In the same program | A Durable Object per page |
| Browser | Chromium | Browser Run |
| Cost | Your machine | From $5 a month |
| Guide | [docs/self-hosting.md](docs/self-hosting.md) | [docs/cloudflare.md](docs/cloudflare.md) |

Both run the same code, and the same tests. All settings are in [docs/settings.md](docs/settings.md).

## Working on it

Node 22.13 or newer.

```sh
npm install
npx playwright-core install chromium
npm run dev                 # http://localhost:4400, rebuilt when you save
npm test                    # against the Node server
npm run test:cloudflare     # the same tests against the Worker, on this machine
npm run typecheck
```

| Folder | What's in it |
|---|---|
| `server/` | The service. `platform.ts` says what a host has to offer; `node.ts` and `worker.ts` offer it. |
| `runtime/` | The script inside every page, and the one that measures faults. |
| `kit/` | Charts, decks, boards, sheets, documents, canvases, drawings, codes to scan. |
| `craft/` | What agents read before they design. Plain Markdown: change it and every new page changes. |
| `web/` | The app people see. |
| `cli/` | The command line, and the text for agents. |
| `showcase/` | The example pages. `node scripts/seed.mjs URL TOKEN` publishes them to your server. |

To run it somewhere else, write one more file like `node.ts`: a database that speaks SQLite, somewhere to put files, and optionally a browser and mail.

## Licence

The service is under the [GNU AGPL 3.0](LICENSE): if you change it and run it for others, offer them your version. What ends up in people's pages and terminals (`runtime/`, `kit/` and `cli/`) is under the [MIT licence](LICENSE-MIT), so pages you make are yours.

`docker/chromium-seccomp.json` comes from [Playwright](https://github.com/microsoft/playwright) (Apache 2.0). The app's typeface is [Mona Sans](https://github.com/github/mona-sans) (SIL OFL 1.1).

Artifactor isn't connected to Anthropic, or to JFrog's Artifactory.

The check that counts printed sheets uses Mozilla's [pdf.js](https://github.com/mozilla/pdf.js), under the Apache License 2.0. It runs on the server only.
