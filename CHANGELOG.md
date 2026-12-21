# Changelog

The pilot's success measure includes "at least one product change made because of observed behavior." Those go under **Changes from the pilot**, each with what was observed and why the change follows from it. Everything else goes under its release.

## Changes from the pilot

_None yet. Format:_

```
### YYYY-MM-DD: <the change>
- Observed: <what users did, with the count or event behind it>
- Change: <what changed>
- Why: <how the change follows from the observation>
```

## 3.0.0 (in progress)

- **Transfer partners checked (December 12, 2026)**: Chase now transfers to Cathay Pacific Asia Miles and Qantas Frequent Flyer at 1:1 (since November 18). Bilt now transfers to Lufthansa Miles & More at 1:1 (since December 10), a new program in the app. Bilt to World of Hyatt goes to 4:3 on January 1, 2027, and the app switches on that date. Amex, Capital One, Citi and Bank of America were unchanged, and no bank dropped a program we list. Every program's check date moved to December 12, 2026.
- **Transfer bonuses**: counted in every answer while they run, then dropped on their own the day after they end (dates read in US Eastern time, as banks state them). Shown in the program list ("Chase +40%"), under the points price, on the ranked option, in the recommendation's assumptions, in the methodology, and in the assistant's and the Claude connector's partner lists. Running now: Chase to Virgin Atlantic +40% (to Dec 30), Amex to Avianca +10% (to Dec 16), Capital One to Qatar +15% (to Dec 14), Capital One to Copa +30% (to Dec 31). Tests check every bonus names a real route, has dates and sources, doesn't overlap another, and is removed within 60 days of ending.
- **Transfer check (December 21, 2026)**: Amex to Hilton +30% added (to Dec 31, confirmed by three trackers). Capital One to Qatar (ended Dec 14) and Amex to Avianca (ended Dec 16) removed. No partner changes were found on December 15. Tests no longer depend on which bonuses are running: the December 15 run was blocked by one that did, and eight more would have failed on January 1.
- **Transfer check (December 21, 2026, second run)**: partner lists and ratios compared for every bank, with no additions, removals or ratio changes. Bonuses unchanged: Chase to Virgin Atlantic +40% (to Dec 30), Capital One to Copa +30% and Amex to Hilton +30% (both to Dec 31). Partner check dates updated.
- **Twice-monthly check**: a scheduled task on the 1st and 15th of each month (Pacific time) re-checks partners in both directions (additions and removals, including ones announced for later dates) and bonuses, following `docs/monthly-transfer-check.md`, and merges the update itself when tests, lint and the build pass. Removals announced for a future date go in `scheduledRatios` with a ratio of 0, and the app drops that route on that date. No removals were found on December 12, 2026: every program listed for each bank appears in that bank's current guide (Citi to Copa, added October 25, is newer than TPG's Citi page).

- **Chase Travel price check** after each recommendation, with the Points Boost question, and **opt-in anonymous price reports** (only the fields on the privacy page; kept 24 months; not published).
- **Agent tool**: `/api/mcp`, a read-only remote MCP server with five tools on the same engine and data, for Claude custom connectors and other MCP clients. Explained at `/agents`.
- **Bulk import** of your own Chase Travel price entries (`npm run import-reports`), checked with the website's rules and marked `source = admin`; every report now records whether a visitor or an admin entered it.
- **Experiment kit** in `experiment/`: 15 objective questions with engine-computed answers, a results template, run and scoring rules, and a summary script.
- **Usage tracking**: page views via Vercel Web Analytics; trip checks, active and returning users, price checks and reports counted in Upstash. Your own browser is excluded via `/?internal=1`; visitors can opt out on the privacy page. Read with `npm run stats`; no public stats page.
- **My trips** (`/trips`): save trips, compare up to 5 side by side, and plan points across them (which to book with points and which with cash, within each bank's balance). Uses only the verdict engine's own answers.
- **Describe your trip**: type a trip in plain words to fill in the form. Read by Chrome's built-in AI when it is already on the device, else Gemini, else a plain text reader with no AI. It then shows what it read and flags anything that looks off.
- **Ask PointCompass**: a chat on Check a trip, backed by Gemini's free tier through `/api/ai`. Its tools run in the browser on the verdict engine and send back results without balances or cash amounts. Changes are suggested as Apply / Dismiss cards and never made by the assistant itself. A what-if tool re-runs a trip with other cards or more points. Hidden when the server has no `GEMINI_API_KEY`.
- **`/api/ai` limits**: a model chain (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.6-flash`; set with `GEMINI_MODEL`), 60 calls an hour per sender, and `AI_DAILY_LIMIT` (400 by default) a day across everyone. Nothing sent is stored or logged.
- **Back to the app from Claude**: the connector's `recommend_payment` returns `open_in_app`, a link that opens the trip in PointCompass. "Copy my trips for Claude" on My trips goes the other way. Both carry prices only, after the `#`.
- **More usage counts**: visits by source (the link's `utm_source` tag, or else the kind of site that sent it), trips started, trips saved and compared, assistant questions and AI calls, and the share of new users who check a trip again within 30 days. `npm run stats` now shows these as a weekly funnel, visits by source and a comeback table.
- **Plainer copy** on every page: no slogans, fragments or overclaims.
- **Value check with no cards**: before any cards are added, Check a trip used to have an empty program list and always said "Pay cash". It now offers every program (no bank named) and rates the points price by cents per point: poor under 1¢, fair from 1¢, decent from 1.5¢, good from 2¢ (bands in `verdict-config.json`), with a caveat for programs not every bank transfers to at 1:1. The Portfolio notice stays up. My trips does the same with no cards: each trip shows its value check (or the recommendation saved with it, if it had one), the comparison is labelled "Value check", and Plan your points asks for cards instead. Ask PointCompass's tools return the value check, marked `no_cards_added`, and its instructions say not to turn that into advice; planning points and points-only what-ifs say cards are needed. On phones, a "Value check" shortcut leads to the answer. Prompted by testing in a private window and by one other person; not yet backed by usage counts.
- **Colour-coded ratings**: poor (red), fair (amber), decent (green) and good (teal), each with its own symbol so it doesn't rely on colour alone. The answer card shows the cents per point large in the rating's colour, and a coloured scale with a marker where the trip sits; My trips uses matching badges.
- **A more proactive assistant**: after an answer, the panel itself adds a "Next step" card when one applies: Go to Portfolio when no cards are saved, or Add cash details when a recommendation went without them, each once a conversation. The assistant is told to suggest the most useful next step as a reply to tap, and to say what's missing for a better answer. Its opening examples now fit the page (a trip in the form, saved trips, the banks held), and with no cards it opens by pointing to Portfolio.
- **New count**: `general_check`, a value check shown with no cards saved (no prices or result). In `npm run stats` as "Value check (no cards)". Trip checks are no longer counted for people with no cards, since they no longer see a recommendation.
- **Less jargon**: travel portal → travel site, award price → points price, cash position → cash details, breakeven → most worth paying, legacy rate → older 1.5¢ rate; the value settings are now Cash value, Travel value and Transfer estimate. New landing headline. The verdict wording is shared with the Claude connector, so its answers use the same words.

## 2.1.0 (October 2026)

- Removed: the WhatsApp version, which never launched. The landing page said a pilot was running, which wasn't true. The code is kept on the `parked/whatsapp` branch.

## 2.0.0 (October 2026): "Should I spend points on this trip?"

- **Verdict engine** (`src/lib/verdict/`): pay cash / transfer points / book in Chase Travel / book through a portal / wait to book, weighing points against what they're usually worth and the user's cash cushion. Shared by the web app and WhatsApp.
- **Chase Points Boost awareness**: Boost ranges per Chase card, the Sapphire Reserve legacy 1.5× rate (with its Oct 26, 2027 end date enforced automatically), and a Chase Travel breakeven price. Rules come only from chase.com, with sources, quotes and dates.
- **Cash runway**, adapted from Centsible's idea (cash ÷ burn), not its code: months of spending left after paying, and a strain rule kept in config.
- **Landing page** at `/`; the tool moved to `/app`, and old `/?price=…` links redirect there. New `/privacy` page.
- **WhatsApp pilot**: Meta Cloud API webhook with signature checks, a one-question-at-a-time conversation, saved answers, and `UPDATE` / `RESET` / `HELP`.
- **Pilot measurement**: anonymous counts of verdicts shown, pasted prices used and WhatsApp conversations started.
- **Plaid sandbox** (off by default): demo balances, stateless, sandbox host only.
- **Sources for every fact**: each card links to its issuer's page and each transfer ratio to where it was checked (Capital One's own list; recent public guides for Chase, Amex, Citi and Bilt, whose lists need a login). All 18 annual fees re-confirmed on Oct 22, 2026.
- Fixed: Citi → Aeromexico removed (Citi ended it on Jan 25, 2026, and the app was still offering it). Citi → Japan Airlines added at 1:1 (launched Sep 20, 2026).
- Changed: a thin cash cushion with weak points value now says "wait to book" instead of "pay cash", since paying would strain the cushion that the strain rule exists to protect.
