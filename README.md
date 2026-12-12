# PointCompass

**[pointcompass.vercel.app](https://pointcompass.vercel.app)**

Points or cash? Know before you book. PointCompass tells you whether to pay cash, use points, or wait on a trip, based on your points *and* your cash cushion. It covers Chase, Capital One, American Express, Citi, Bank of America and Bilt.

Other points tools answer "which seat can my points get?" PointCompass answers "should I spend points on this trip at all, given my money right now?" It's a decision layer, not an award search engine: it never fetches fares or award space, it works from the prices you enter.

## What it does

**The recommendation** (`/app`, "Check a trip"): enter a trip's cash price, optionally your cash details (cash for travel now, what's left each month, monthly spending), and optionally a points price from an airline or hotel. You get one of:

- **Pay cash**: points are worth more elsewhere, or only match their usual value
- **Transfer points**: moving points to an airline or hotel clearly beats what the points are usually worth
- **Book in Chase Travel**: Chase Travel wins, at or below the most points worth paying, which the page shows
- **Book on a card's travel site**: another bank's travel site wins (e.g. when cash is tight)
- **Wait to book**: paying cash would strain you and no points option holds its value

Each verdict comes with a one-line reason, cents per point against the usual value, what paying cash leaves in your cushion, and every assumption behind it. For Chase, it shows your Points Boost range and the **most worth paying** in Chase Travel (called the breakeven in the code). Paste the price Chase shows you and it checks it exactly.

**Value check with no cards** (`/app` before any cards are added in Portfolio): every airline and hotel program is offered, with no bank named, and the answer rates the points price by cents per point: poor (under 1¢), fair (from 1¢), decent (from 1.5¢) or good (from 2¢). The bands are heuristics in [`src/data/verdict-config.json`](src/data/verdict-config.json). Fair starts at what most cards get on their own travel site; decent at 1.2 × the best such rate in `cards.json` (1.25¢), rounded; good at the highest Points Boost rate. It assumes 1 card point = 1 program point and adds a caveat for the 12 programs that some bank transfers to at another rate. The rating is colour-coded (red, amber, green, teal, each with its own symbol so colour isn't the only signal), with the cents per point shown large and a scale marking where the trip sits. My trips shows the same ratings as badges, and Ask PointCompass gets the rating, not a recommendation. A notice and a button point to Portfolio for a personal recommendation.

**Chase Travel price check**: after a recommendation, enter the points price Chase Travel shows and the recommendation re-checks it. Sharing that price is optional and anonymous (see Privacy).

**For AI assistants** (`/api/mcp`): PointCompass as a remote MCP server, so Claude (or any MCP client) can call five read-only tools: `recommend_payment`, `list_transfer_partners`, `compute_cents_per_point`, `chase_travel_breakeven` and `points_boost_rules`. Same engine and data as the website; every fact carries `source_url` and `verified_on`. `recommend_payment` also returns `open_in_app`, a link that opens the trip in PointCompass (after the `#`, with no balances or cash). See [/agents](https://pointcompass.vercel.app/agents).

**Ranked paths**: below the verdict, every way to pay with points (each airline or hotel and each bank's travel site) ranked by cost.

**Portfolio** (`/portfolio`): what each card's balance is worth, from its cash value to its travel value, with an optional "transfer estimate". (In the code these are the `cashBack`, `guaranteed` and `transfer` bases.)

**My trips** (`/trips`): save trips from Check a trip, compare up to 5 side by side, and plan points: which saved trips to spend points on and which to pay cash for, without spending more of any bank's points than you have. It only chooses between answers the verdict engine already gives. "Copy my trips for Claude" copies the saved trips' prices and programs as text, with a link back to each.

**AI features** (on Check a trip; optional, off unless the server has a Gemini key):

- **Describe your trip**: type a trip in your own words ("60k United miles + $85 taxes") and it fills in the form. It uses the AI built into Chrome when it is already on the device, then Gemini, then a plain text reader with no AI. Afterwards it lists what it read and flags anything that looks off (such as "6k" where "60k" was likely meant). It changes nothing on its own.
- **Ask PointCompass**: a chat about the trip in the form and your saved trips. Its tools run in your browser on PointCompass's own engine, and it answers only from their results. When it wants to change something (fill in the trip, save it, compare trips), it shows an Apply / Dismiss card. Nothing changes until you tap Apply. A what-if tool re-runs the trip as if you had other cards or more points, without changing your Portfolio.
- **Next steps**: it also suggests what to do next. The panel adds a "Next step" card by itself when one applies (Go to Portfolio when no cards are saved; Add cash details when a recommendation went without them), once a conversation, and the assistant is asked to suggest the most useful follow-up as a reply you can tap. Its opening examples fit what's on the page. The card logic is app code, not the AI, so it shows every time.

## Privacy

On the web, everything you type stays in your browser (`localStorage`); share links carry the trip, never balances or cash figures. Sharing a Chase Travel price is opt-in and stores only the fields listed on the privacy page, for 24 months. Usage is counted anonymously (no inputs), skipped under Do Not Track, and can be switched off on the privacy page. The AI features send trip details and the results of PointCompass's calculations to Google Gemini, but never balances or cash amounts; nothing sent is stored or logged. No bank logins, ever. Full details: [/privacy](https://pointcompass.vercel.app/privacy).

## Valuation model

The app's own transparent assumptions, not a claim to match The Points Guy, NerdWallet or any other published guide. The full breakdown, with live numbers, is in "Methodology & assumptions" at the bottom of the app.

- Chase Points Boost and the Sapphire Reserve legacy rate live in [`src/data/chase-points-boost.json`](src/data/chase-points-boost.json), only as Chase states them: each rule carries its chase.com link, Chase's exact wording and the date it was checked.
- Verdict thresholds (the 1.2× "clearly beats" bar, what counts as strained cash) are heuristics in [`src/data/verdict-config.json`](src/data/verdict-config.json), not code.
- Transfer bonuses live in [`src/data/transferBonuses.json`](src/data/transferBonuses.json), each with its bank, program, percent, start and end dates (US Eastern, inclusive) and sources. While one runs, it's multiplied into that bank's ratio everywhere a transfer is priced, and the recommendation says so; from the day after it ends, the usual ratio applies on its own. A ratio change or removal a bank has announced for a later date (e.g. Bilt to World of Hyatt at 4:3 from January 1, 2027) goes in that program's `scheduledRatios`; a ratio of 0 ends that route on that date. Both go through [`src/lib/transfers.ts`](src/lib/transfers.ts) (`transferPartnersOn(date)`).
- A scheduled task re-checks transfer partners (additions, removals and ratio changes) and bonuses on the 1st and 15th of each month, following [`docs/monthly-transfer-check.md`](docs/monthly-transfer-check.md), and merges the update itself if every check passes.
- Transfer ratios and card terms carry verification dates. A test fails once any of them, or any Chase rule, ages past six months.

## Code layout

| Path | What |
|---|---|
| `src/lib/verdict/` | The verdict engine: pure functions, no UI, shared by the web app and the server |
| `src/utils/valuation.ts` | Point valuation and ranked redemption paths |
| `src/data/` | Cards, transfer partners, transfer bonuses, Chase Boost rules, verdict thresholds |
| `src/lib/transfers.ts` | Transfer ratios as they stand on a given day: usual ratios, scheduled changes and running bonuses |
| `src/lib/trips.ts`, `tripLink.ts` | Saved trips and comparison (in `localStorage`); trips as link parameters, after `#` for links made outside the app |
| `src/lib/planPoints.ts`, `whatIf.ts` | Plan points across saved trips; re-run a trip with made-up cards or balances |
| `src/lib/generalValue.ts` | The no-cards value check: bands from `verdict-config.json`, their colours and the scale; shown by `GeneralValueCard` and `ValueBand` (badges) |
| `src/lib/ai/` | The AI features' browser side: `protocol.ts` (prompts and tool list, shared with the server), `tools.ts` (the tools, including `propose_*` and `what_if`), `checks.ts` ("looks off" warnings), `client.ts` (on-device model, then `/api/ai`), `readTrip.ts` (the no-AI text reader), `handoff.ts` ("Copy my trips for Claude"), `nextSteps.ts` (the panel's Next step cards and page-fitted examples) |
| `src/pages/` | Landing page (`/`), `/privacy`, `/agents` |
| `src/components/` | `TripOptimizerView` (`/app`, with `DescribeTrip` and `AskPanel`), `PortfolioView` (`/portfolio`), `TripsView` (`/trips`), and the shared header and footer |
| `server/` | Usage counts (`analytics.ts`, `event/`), price reports, the Gemini endpoint (`ai/`), the agent tool (`mcp/`) and the Plaid sandbox (TypeScript source) |
| `scripts/` | `stats`, price report import and export, and the `api/` bundler |
| `experiment/` | Kit for testing AI assistants on points facts, with and without PointCompass |
| `api/` | The same, bundled for Vercel by `npm run build:api` (generated; committed) |

## Tech stack

Vite + React 19 + TypeScript + Tailwind CSS v4, routed with a small pushState router. Vercel functions in `api/` (including a remote MCP server built on `@modelcontextprotocol/server`), Upstash Redis (free tier) for usage counts and price reports, and Vercel Web Analytics (Hobby allowance) for page views. The AI features use Google Gemini's free tier through `/api/ai`: models are tried in order (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.6-flash` by default; `GEMINI_MODEL` takes a comma-separated list), limited to 60 calls an hour per sender and `AI_DAILY_LIMIT` (400 by default) a day in all. Nothing paid. Plaid is sandbox-only, behind `ENABLE_PLAID_SANDBOX`.

## Running locally

```bash
npm install
npm run dev        # start the dev server (the web app needs no env vars)
npm test           # run the vitest suite
npm run build      # type-check and produce a production build
npm run build:api  # rebundle server/ into api/ after changing server code
npm run stats           # weekly funnel, visits by source, 30-day comeback rate and all counts (needs the database keys in .env.local)
npm run export-reports  # all shared Chase Travel prices as CSV
npm run import-reports -- price-reports/my-prices.csv   # add your own price entries (see price-reports/README.md)
npm run experiment:generate   # build the experiment's answer key (kept out of git)
```

Add `/?internal=1` to the site address once in your own browser so your visits aren't counted. Tag links you share with `?utm_source=` (for example `reddit`, `qr` or `interview`) so `npm run stats` can tell those visits apart; untagged visits are grouped by the kind of site they came from (search, AI assistant, Reddit, direct and so on).

Without `GEMINI_API_KEY`, Ask PointCompass is hidden and Describe your trip uses the browser's AI or the plain text reader.

Environment variables for the functions are listed in [`.env.example`](.env.example); put real values in Vercel, never in the repo.

## License

MIT. See [LICENSE](LICENSE).

## Disclaimer

PointCompass is an independent estimation tool and is not affiliated with, endorsed by, or sponsored by Chase, Capital One, American Express, Citi, Bank of America, Bilt, or any airline or hotel program referenced in the app. Figures are estimates based on this app's own assumptions, not financial advice. Verify prices and current terms before booking.
