# Decision study prototype (CSCI E-221, Group 3)

Next.js (App Router) on Cloudflare Workers via OpenNext, with D1 for data.
The build brief is in `docs/claude-code-prompt.md`.

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars      # then put real values in .dev.vars (never commit it)
npm run db:migrate:local
npm run dev                          # Next.js dev server, uses local D1 via Wrangler
npm run preview                      # production build in the local Workers runtime (port 8787)
npm test
```

`npm run dev` and `npm run preview` share the same local D1 database in `.wrangler/`.

## First deploy (one time)

```bash
npx wrangler login
npx wrangler d1 create cs221-study                 # copy the database_id into wrangler.jsonc
npm run db:migrate:remote
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put ADMIN_PASSWORD
npm run deploy
```

Secrets live only in Cloudflare (and in your local `.dev.vars`). They are never in the repo or sent to the browser.

## Later deploys

```bash
npm run db:migrate:remote   # only when a new file was added under migrations/
npm run deploy
```
