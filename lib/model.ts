// Peer-anchored implied-value model for the token launch radar.
//
// Idea: a pre-token protocol's would-be token value is anchored to what the market already pays
// for tokenised protocols in the same line of business. For every category, the model reads the
// snapshot's own tokenised protocols and takes the median market-cap-to-TVL ratio as that
// category's anchor multiple. A protocol's implied value is then its TVL carried by that anchor,
// adjusted by three snapshot facts: its seven-day TVL momentum (a saturating curve, so one wild
// week cannot dominate), its track record (how long DefiLlama has followed it with no token
// recorded, log-scaled so the first year counts most), and its chain breadth (a small premium
// for protocols live on several chains). No protocol name is ever special-cased: one function
// scores every row, and every constant is stated here and on the dashboard.
//
// A protocol is "pre-token" here when the snapshot records no token for it (gecko_id and symbol
// both null). That is a statement about the record, never about the world: the board says
// "records no token", and protocols whose token already trades are set aside as the live
// reference set, never mixed into the ranked board.

/** One protocol entry of the sealed snapshot: exactly the ten fields the input carries. */
export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export const MODEL_VERSION = 'peer-anchor-2';

/** Board selection: every watchlist slug, plus every other pre-token protocol at or above this TVL. */
export const EARLY_TVL_FLOOR_USD = 10_000_000;

/** How many live-token protocols the dashboard keeps as its already-trading reference set. */
export const LIVE_SET_SIZE = 24;

/** Anchor multiples are clamped to this band so a thin or frothy category cannot explode the board. */
const MULTIPLE_MIN = 0.05;
const MULTIPLE_MAX = 3.0;

/** A category needs at least this many tokenised peers before its own anchor is trusted. */
const MIN_PEERS = 4;

/** Momentum: implied value moves by at most this share, on a tanh curve over weekly TVL change. */
const MOMENTUM_WEIGHT = 0.45;
const MOMENTUM_SCALE_PCT = 30;
/** Weekly moves inside this band are treated as noise and earn no momentum either way. */
const MOMENTUM_DEADBAND_PCT = 2;

/** Track record: the age factor runs from AGE_BASE up to AGE_BASE + AGE_SPAN over AGE_HORIZON_DAYS. */
const AGE_BASE = 0.8;
const AGE_SPAN = 0.3;
const AGE_HORIZON_DAYS = 1826;
/** Protocols whose listing day the snapshot does not carry are scored as if tracked this long. */
const UNKNOWN_AGE_DAYS = 180;

/** Chain breadth: this much per extra chain, up to BREADTH_MAX_EXTRA extra chains. */
const BREADTH_PER_CHAIN = 0.02;
const BREADTH_MAX_EXTRA = 5;

/** Implied values are whole dollars and never below this, so every row states a positive claim. */
const IMPLIED_FLOOR_USD = 1000;

/** True when the snapshot records no token for the protocol. */
export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** Median of a non-empty list, computed on a sorted copy so the caller's order never matters. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The anchor multiple of one ratio list: the median mcap/TVL, clamped to the stated band. */
function anchorMultiple(ratios: number[]): number {
  return clamp(median(ratios), MULTIPLE_MIN, MULTIPLE_MAX);
}

/** Category anchors derived from the snapshot's tokenised protocols, plus the global fallback. */
export interface PeerAnchors {
  global: number;
  globalPeers: number;
  byCategory: Map<string, { multiple: number; peers: number }>;
}

export function peerAnchors(snapshot: Snapshot): PeerAnchors {
  const ratiosByCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (recordsNoToken(p) || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    all.push(ratio);
    if (p.category !== null) {
      const list = ratiosByCategory.get(p.category) ?? [];
      list.push(ratio);
      ratiosByCategory.set(p.category, list);
    }
  }
  const byCategory = new Map<string, { multiple: number; peers: number }>();
  for (const [category, ratios] of ratiosByCategory) {
    if (ratios.length >= MIN_PEERS) {
      byCategory.set(category, { multiple: anchorMultiple(ratios), peers: ratios.length });
    }
  }
  return { global: anchorMultiple(all), globalPeers: all.length, byCategory };
}

/** Whole days between the snapshot's as_of date and a protocol's listing day (UTC, date only). */
export function ageInDays(p: Protocol, asOf: string): number {
  if (p.listed_at === null) return UNKNOWN_AGE_DAYS;
  const start = Date.parse(`${p.listed_at}T00:00:00Z`);
  const end = Date.parse(`${asOf}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return UNKNOWN_AGE_DAYS;
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

/** The model's full breakdown for one pre-token protocol. */
export interface Score {
  multiple: number;
  multipleSource: string;
  peers: number;
  momentum: number;
  ageDays: number;
  ageFactor: number;
  breadthFactor: number;
  implied: number;
}

export function scoreProtocol(p: Protocol, anchors: PeerAnchors, asOf: string): Score {
  const own = p.category !== null ? anchors.byCategory.get(p.category) : undefined;
  const multiple = own !== undefined ? own.multiple : anchors.global;
  const multipleSource =
    own !== undefined ? `category median of ${own.peers} tokenised peers` : `global median of ${anchors.globalPeers} tokenised protocols`;
  const peers = own !== undefined ? own.peers : anchors.globalPeers;

  const rawChange = p.change_7d ?? 0;
  const change = Math.sign(rawChange) * Math.max(0, Math.abs(rawChange) - MOMENTUM_DEADBAND_PCT);
  const momentum = 1 + MOMENTUM_WEIGHT * Math.tanh(change / MOMENTUM_SCALE_PCT);

  const ageDays = ageInDays(p, asOf);
  const ageFactor = AGE_BASE + AGE_SPAN * (Math.log1p(ageDays) / Math.log1p(AGE_HORIZON_DAYS));

  const extraChains = Math.min(Math.max(p.chains.length - 1, 0), BREADTH_MAX_EXTRA);
  const breadthFactor = 1 + BREADTH_PER_CHAIN * extraChains;

  const implied = Math.max(IMPLIED_FLOOR_USD, Math.round(p.tvl_usd * multiple * momentum * ageFactor * breadthFactor));
  return { multiple, multipleSource, peers, momentum, ageDays, ageFactor, breadthFactor, implied };
}

/** Parse and lightly validate the sealed snapshot text. */
export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist) || typeof raw.as_of !== 'string') {
    throw new Error('snapshot does not carry the expected protocols, watchlist and as_of fields');
  }
  return raw;
}
