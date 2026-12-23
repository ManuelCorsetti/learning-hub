# Learning Studio

A personal learning map. You keep track of what you want to learn, Claude helps
capture, group and order it, and every AI change waits for your approval.
Status comes from measurement, not from what you type in: lessons test you, and
your answers drive a spaced-repetition scheduler (FSRS) that measures mastery.

- [docs/phase-1-plan.md](docs/phase-1-plan.md): what is built now, and why
- [docs/data-model.md](docs/data-model.md): conceptual, logical and physical data model
- [docs/phase-2-3-plan.md](docs/phase-2-3-plan.md): lessons, spaced repetition, co-authoring

## Run locally

Needs Node 26 or later (`.nvmrc` pins 26). `npm install` refuses older versions.

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>. The API runs on port 8787, and Vite proxies `/api` to it.

On first start the app creates `data/learning-studio.db` and loads a small
starter map: three areas, plus the four v0.1 articles as backlog topics. The
dimensional-modelling article is imported as a lesson (text only, no questions yet).

**AI features** (Capture, Organise, Build lesson, the "why" lines on Next up) need an
Anthropic API key. Set `ANTHROPIC_API_KEY` in your shell, or copy `.env.example`
to `.env`. Without a key everything else works and the AI buttons are disabled.
The default model is `claude-opus-5-6`; set `LEARNING_MODEL` to change it. Opus 5.6
needs 30-day data retention on your Anthropic organization; under zero data retention,
set `LEARNING_MODEL=claude-opus-5-5`.

## Try it

1. **Capture**: paste a messy brain-dump on the home page. Try the one in
   `seed/sample-brain-dump.txt`.
2. **Review**: accept or reject each suggestion, or accept a whole run. A topic
   in a new area is applied after its area.
3. **Organise**: Claude suggests links (prerequisites first), moves and merges
   across the map.
4. Open an area and switch between **List** and **Graph**. Click a topic for its
   panel: status override, links, goals, resources and history.
5. Add a **goal** and link topics to it. They move up in **Next up**.
6. Fill in your profile in **Settings** (your role, stack and goals) and pick
   Opus 5.6 or Sonnet 5.6. Every Claude request uses both.
7. Open a topic page and click **Build lesson**: choose a level, write a brief,
   and plan it with Claude, who may ask a question or two before writing. For
   the imported dimensional-modelling lesson, use **Add questions** on the
   lesson page instead.
8. Answer the questions. Pick how sure you are before the answer is revealed;
   that sets the scheduler rating. Mastery and status update from your answers.
9. **Practice** lists every review that is due, across all topics.
10. On a lesson, **Notes & edits** (or **Note** on a block): tell Claude what to
    change. It suggests an edit as a diff; accept to save a new version. The
    History tab restores older versions.
11. **Learn from my answers** (Practice or Review): Claude reads where you were
    wrong while certain or keep forgetting, and suggests map changes such as a
    missing prerequisite.
12. **Test out** on a topic page: a short placement test for something you
    already know, which turns a self-assessment into measured mastery.
13. Settings → Review scheduler: after 300 reviews, fit the scheduler to your
    own memory.
14. Group related topics under a parent (area › topic › sub-topic): Capture and
    Organise suggest it, or add sub-topics on a topic page. Prerequisites between
    sub-topics set the order of the parent's learning path.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API (restarts on change) and Vite dev server |
| `npm run build` then `npm start` | Build the UI and serve it from the API on port 8787 |
| `npm test` | Backend tests (Vitest, in-memory database) |
| `npm run typecheck` | TypeScript across `backend`, `frontend` and `shared` |
| `npm run smoke` | After `npm run build`: opens the main pages in headless Chromium on a throwaway database (AI off). Needs `npx playwright install chromium` once, or `SMOKE_BROWSER_CHANNEL=msedge` (or `chrome`) to use an installed browser. `SMOKE_SCREENSHOTS=<folder>` saves a screenshot of each page |
| `npm run ai:smoke` | Run Capture on the sample brain-dump against a throwaway database and print the suggestions (calls the API) |
| `npm run ai:lesson` | Generate a lesson in a throwaway database and print it for prompt review (calls the API). Pass a topic title, `--brief "…"` (and `--level applied`) to run the planner first, or `--questions` for the imported article |
| `npm run db:reset` | Delete the local database and reload the starter map |
| `npm run ai:runs` | List recent Claude calls and their errors; pass a run id for the full request and raw output (also in Settings) |
| `npm run db:replay` | Rebuild every review schedule by replaying attempts (after changing scheduler parameters) |

Every Claude call is logged in the `ai_runs` table, including the prompt hash,
each attempt's raw output and validation errors, and token counts. Use that log
when tuning the prompts in `prompts/`.
