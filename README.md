# Peer-Anchor Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/q15577788845/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/q15577788845/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over DefiLlama's frozen protocol snapshot. It ranks protocols that record
no token yet by an implied value, and gives every row a farm plan with concrete steps, costs and
durations.

**The model (peer-anchor-2).** A pre-token protocol's implied value is anchored to what the
market already pays for tokenised protocols in the same category: the anchor is the median
market-cap-to-TVL ratio of that category's tokenised peers in the snapshot itself (a category
needs at least four peers, otherwise the global median applies; anchors are clamped to
0.05×–3×). The anchored TVL is then adjusted by seven-day TVL momentum on a saturating curve
(at most ±45%), by track record — how long the protocol has run with no token recorded,
log-scaled from 0.8× to about 1.1× over five years — and by chain breadth (+2% per extra chain,
up to five). No protocol name is special-cased; one function scores every row, and the dashboard
shows the full breakdown for each protocol. Protocols whose token already trades are never
ranked: they form the live reference set the anchors come from.

**The board.** All 40 watchlist protocols, plus every other pre-token protocol with at least
$10M TVL that is not a wrapped, staked or bridged product of an asset that already trades (the
watchlist rule's own tests) — 154 rows, each with a farm plan assembled from its category's
playbook, its main chain's cost profile and a position size matched to its TVL tier.

**The dashboard.** A static page with no framework and no network: a searchable, filterable,
sortable board, a detail view per protocol with the model's working, and the live anchor set for
sanity-checking the multiples.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node.js 22.18 or later, standard library only. The program reads the sealed snapshot, writes
`board.json` and `data.js`, copies `dashboard/` and `screenshots/` into the output directory,
and writes `dossier.json` last.

## Layout

- `main.ts` — entrypoint
- `lib/model.ts` — the peer-anchored value model
- `lib/farm.ts` — farm plan generation (category playbooks, chain costs, TVL-tier sizing)
- `lib/board.ts` — board assembly, dashboard data, gate-shape self-check
- `dashboard/` — the static page (index.html, radar.css, radar.js)
- `vendor/makefun-board.ts` — the make.fun dossier library, vendored from the competition kit

---
<sub>Entered on [make.fun](https://make.fun/?ref=fdp1531s&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
