# Build the best token launch radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/DJNEUHF/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/DJNEUHF/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for the [make.fun bounty "Build the best token launch radar"](https://make.fun/bounty/token-radar-01) (competition `token-radar-01`, $1,325, deadline 2026-12-14T10:00:00Z).

## The radar

A dashboard that ranks the pre-token protocols in the sealed snapshot by implied value, so a farmer can see at a glance which launches are worth chasing and how to farm each one.

- **195 rows scored**: the full 40-protocol watchlist (every protocol with at least $50M of TVL and no token on record), plus **143 early rows** below the floor — every rankable pre-token protocol, not a top-160 cut — plus **12 above-floor rows** that pass the watchlist's own screen (the watchlist is the floor, never the ceiling). Seven more above-floor protocols pass the snapshot's fields but are held back on judgement — a product line, a regional shell, a second product of a protocol already ranked, an exchange, or a wrapped product — and are named with their reasons on the dashboard's model panel.
- **43 wrapped and staked products set aside below the floor** (bridges, liquid staking, restaking), and 73 more at or above it: they wrap or stake a token that already trades, so they are no launch of their own. **24 live-token protocols set aside** and shown with their market caps, not a model's number.
- **Top 5 by implied value**: Steakhouse Financial ($493.3M), Gauntlet ($293.8M), USDD ($156.4M), BitFi Basis ($121.1M), OnRe ($69.0M).
- Every row carries a **7-step farm plan** with a cost and a time for each step, derived from the protocol's own category, chains, TVL and age — including a step that checks the points program exists on the protocol's own site before more money goes in. The plans are branched by category, chain family and size, so a Bitcoin row is told to hold BTC for gas and a basis trader is told to hold a delta-neutral hedge, not to deposit into a vault.
- The page is sortable and filterable (search, category, watchlist-only, pre-token / live-token tabs), each row opens a detail view with the model's inputs and its farm plan, and the page recomputes a row's implied value from the snapshot figures and checks it against the board. Rows whose multiple is the overall median are marked with how many live comps their category has, and rows with a missing figure show the implied-value range the gap allows.

## The model — radar-3

The starter scored every protocol with one flat multiple of TVL (0.25) and ranked bridges and liquid staking at the top of its board. radar-2 fixed both, with nothing hardcoded by name; radar-3 keeps the radar-2 formula untouched and changes what the board covers and how the farm plans read:

```
implied = round( tvl_usd x category_multiple
                 x (1 + clamp(change_7d, -50, 80) / 100 x 0.5)
                 x (0.5 + min(age_days, 1095) / 1095 x 0.7) )
```

- **category_multiple** is the market's own: the median market-cap / TVL of the live-token protocols in that category, computed from this snapshot at run time (categories with fewer than 2 live comps use the overall median of 0.2138), clamped to 0.05–0.80. Examples: Basis Trading 0.6544, Dexs 0.3424, RWA 0.2748, Lending 0.1324; a +4,448% week is a data spike, so growth saturates at 80%.
- **Age** is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses 365 days.
- The farm plan is carried per row in `data.js` (derived in `lib/model.ts`), never regenerated in the page, so the screenshots and `board.json` can never drift apart.

## How it is made

`main.ts` (Node 22, standard library only) reads the sealed snapshot (`/input/snapshot.json`, or `--input <snapshot.json|directory>`), scores the board with `lib/model.ts`, writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` with the vendored `vendor/makefun-board.ts`. The dashboard is a static page (no framework, no network) that renders `data.js`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

## Verified locally

- Two runs produce byte-identical output (`board.json`, `data.js`, `dashboard/`, `screenshots/`, `dossier.json`).
- Board: 195 rows, ranks 1..195, sorted by implied value, all 40 watchlist slugs covered, implied values $207,409–$493,324,316, every farm plan 7 steps of 20–600 characters.
- Dashboard source (index.html + app.css + app.js) is 30,562 bytes, under the 64 KB dossier-text cap; dossier is 708,614 bytes, under the 1.5 MiB cap.
- Screenshots (1440×900, each under 512 KiB): `1-board.png` — the ranked board; `2-detail.png` — the detail view of rank #1, Steakhouse Financial, with its model and farm plan; `3-filtered.png` — the board filtered to Lending. All three were taken in headless Chromium from this dashboard and inspected visually; the detail dialog's recompute line agrees with the board to within rounding.
- Snapshot: DefiLlama protocol index, `as_of` 2026-11-14, 758 protocols, floor $50,000,000, watchlist 40. Every number on the board comes from that snapshot; nothing is invented beyond it.
