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

The Worker is connected to this repo with Cloudflare Workers Builds: every push or merge to `main` builds and deploys to the live site automatically (deploy command `npm run deploy`). Pushes to other branches make preview versions. Only merge to `main` what is ready for participants.

Database migrations are **not** applied automatically. If a change adds a file under `migrations/`, apply it before merging:

```bash
npm run db:migrate:remote
```

To deploy by hand from your machine instead: `npm run deploy`.

## Running the study

1. Log in at `/admin` with `ADMIN_PASSWORD`.
2. **Settings**: tick the active dilemmas, choose dilemmas per participant and the turn limit, set a session code, and open the study.
3. Give participants the site URL and the session code. Each gets a personal code to resume with.
4. Before opening the study, replace the placeholder rubric and dilemma (the results page warns while the rubric is a placeholder). Each score records the rubric version it was given under.
5. Close the study in Settings when you're done. People already in can still finish.

To try the flow yourself without touching the rotation or the results, use **Start as verdict / reasons / socratic** on the admin overview. Those participants are flagged as test.

## Content

Everything participants read lives in `content/` and is validated at build time (`npm run content`). A malformed file stops the build with a message naming the file and field.

- `content/dilemmas/<id>.json`: one file per dilemma. The `id` must match the file name. Bump `version` when you change the text.
- `content/prompts/{verdict,reasons,socratic}.md`: system prompts with a `version:` front matter. Allowed variables: `{{advisorName}}`, `{{scenario}}`, `{{optionA}}`, `{{optionB}}`, `{{considerations}}`, `{{recommendedLabel}}`, `{{socraticOpening}}`, `{{maxWords}}`.
- `content/rubric.json`: scoring criteria (integer `min` and `max` for each).
- `content/copy/{consent,instructions,debrief}.md`: anything between `<!-- verdict-only -->` and `<!-- /verdict-only -->` in the debrief is shown only to Verdict participants.

After changing content: `npm test`, then `npm run deploy`.

## Checks

```bash
npm test                 # unit tests (shift, rotation, blame, steps, manipulation check, breakdowns, content, prompts, CSV)
npm run check:modes      # 10 adversarial messages per mode against the real model; needs ANTHROPIC_API_KEY
npm run preview          # then, in another terminal:
npm run e2e -- --runs 3 --admin <local admin password>
```

`npm run e2e` drives a real browser through the whole flow against the local Workers runtime. It checks resume after closing the tab, the back button after the chat, a replayed attempt to change a locked first answer, the saved rows in D1, the admin pages, the exports, and two-scorer disagreement. Against the deployed Worker, add `--base https://<worker-url> --db remote`. Scores are only written in local runs.

The model is set in `lib/config.ts` (`MODEL_ID`). Current Claude models don't accept a temperature setting, so consistency comes from the fixed prompts, low effort and the word cap. Each saved advisor message records its prompt version and the model that answered.
