// Board assembly: turn the model's scores into the ranked board, the dashboard's data and a
// self-check that refuses a board the gate would refuse. Everything here is a pure function of
// the snapshot, and every ordering carries an explicit tie-break, so two runs of the program
// write byte-identical output.

import { farmPlan, stepLine, type FarmStep } from './farm.ts';
import {
  ageInDays,
  peerAnchors,
  recordsNoToken,
  scoreProtocol,
  EARLY_TVL_FLOOR_USD,
  LIVE_SET_SIZE,
  MODEL_VERSION,
  type Protocol,
  type Snapshot,
} from './model.ts';

/** One row of board.json, in the gate's shape. */
export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
}

/** One row as the dashboard shows it: the board row plus the model's working. */
export interface DashRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  tvl_usd: number;
  change_7d: number | null;
  age_days: number;
  category: string | null;
  chains: string[];
  on_watchlist: boolean;
  multiple: number;
  multiple_source: string;
  momentum: number;
  age_factor: number;
  breadth_factor: number;
  steps: FarmStep[];
}

/** A live-token protocol kept as the already-trading reference set (never ranked). */
export interface LiveRow {
  name: string;
  symbol: string | null;
  mcap_usd: number | null;
  tvl_usd: number;
  category: string | null;
  chains: string[];
}

export interface RadarData {
  as_of: string;
  floor_usd: number;
  model_version: string;
  board_size: number;
  watchlist_size: number;
  global_multiple: number;
  global_peers: number;
  category_anchors: number;
  rows: DashRow[];
  live: LiveRow[];
}

export interface Radar {
  board: BoardRow[];
  data: RadarData;
}

function round4(x: number): number {
  return Math.round(x * 10_000) / 10_000;
}

/** Categories whose products are claims on an asset that already trades, per the watchlist's own rule. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** Exchange names the watchlist rule treats as product prefixes, not independent protocols. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * True when a protocol looks like a wrapped, staked or bridged product of an asset whose token
 * already trades — the same tests the snapshot's watchlist rule states (category, the whole
 * words wrapped/staked/staking in the name, a trailing version marker, an exchange prefix).
 * Such products are not launch candidates: their value already trades under the parent asset.
 * The test never applies to watchlist members, which the house's rule already kept.
 */
export function isTokenisedProduct(p: Protocol): boolean {
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return true;
  if (/(^|\s)(wrapped|staked|staking)(\s|$)/i.test(p.name)) return true;
  if (/\s(?:[Vv]\d+|\d+\.\d+)$/.test(p.name)) return true;
  return EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x));
}

/** Build the ranked board and the dashboard data from one snapshot. */
export function buildRadar(snapshot: Snapshot): Radar {
  const anchors = peerAnchors(snapshot);
  const watch = new Set(snapshot.watchlist);

  const chosen: Protocol[] = snapshot.protocols.filter(
    (p) => recordsNoToken(p) && (watch.has(p.slug) || (p.tvl_usd >= EARLY_TVL_FLOOR_USD && !isTokenisedProduct(p))),
  );

  const scored = chosen.map((p) => ({ p, score: scoreProtocol(p, anchors, snapshot.as_of) }));
  scored.sort((a, b) => b.score.implied - a.score.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));

  const board: BoardRow[] = [];
  const rows: DashRow[] = [];
  scored.forEach(({ p, score }, i) => {
    const steps = farmPlan(p);
    board.push({
      slug: p.slug,
      name: p.name,
      rank: i + 1,
      implied_value_usd: score.implied,
      farm_steps: steps.map(stepLine),
    });
    rows.push({
      slug: p.slug,
      name: p.name,
      rank: i + 1,
      implied_value_usd: score.implied,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_days: ageInDays(p, snapshot.as_of),
      category: p.category,
      chains: p.chains,
      on_watchlist: watch.has(p.slug),
      multiple: round4(score.multiple),
      multiple_source: score.multipleSource,
      momentum: round4(score.momentum),
      age_factor: round4(score.ageFactor),
      breadth_factor: round4(score.breadthFactor),
      steps,
    });
  });

  const live: LiveRow[] = snapshot.protocols
    .filter((p) => !recordsNoToken(p) && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || (a.slug < b.slug ? -1 : 1))
    .slice(0, LIVE_SET_SIZE)
    .map((p) => ({
      name: p.name,
      symbol: p.symbol,
      mcap_usd: p.mcap_usd,
      tvl_usd: p.tvl_usd,
      category: p.category,
      chains: p.chains,
    }));

  return {
    board,
    data: {
      as_of: snapshot.as_of,
      floor_usd: snapshot.floor_usd,
      model_version: MODEL_VERSION,
      board_size: board.length,
      watchlist_size: snapshot.watchlist.length,
      global_multiple: round4(anchors.global),
      global_peers: anchors.globalPeers,
      category_anchors: anchors.byCategory.size,
      rows,
      live,
    },
  };
}

/** The dashboard's data file: one assignment, no network, everything the page shows. */
export function dataScript(data: RadarData): string {
  return `window.RADAR=${JSON.stringify(data)};\n`;
}

/** Refuse a board the gate would refuse; returns the reason, or null when the board is sound. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows, outside 100..4000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let previous = Number.POSITIVE_INFINITY;
  let allSame = true;
  for (let i = 0; i < board.length; i++) {
    const row = board[i]!;
    if (!known.has(row.slug)) return `row ${i + 1}: slug ${row.slug} is not in the snapshot`;
    if (seen.has(row.slug)) return `slug ${row.slug} appears twice`;
    seen.add(row.slug);
    if (row.rank !== i + 1) return `row ${i + 1}: rank is ${row.rank}, ranks must run 1..N`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0) return `row ${i + 1}: implied value is not a positive whole number`;
    if (row.implied_value_usd > previous) return `row ${i + 1}: implied value rises as rank ascends`;
    if (row.implied_value_usd !== board[0]!.implied_value_usd) allSame = false;
    previous = row.implied_value_usd;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `row ${i + 1}: farm_steps holds ${row.farm_steps.length} steps, outside 3..12`;
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `row ${i + 1}: a farm step is ${len} characters, outside 20..600`;
    }
  }
  if (allSame) return 'every implied value is the same: the board ranks nothing';
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `watchlist slug ${slug} is missing from the board`;
  }
  return null;
}
