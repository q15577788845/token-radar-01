// Farm plans: one concrete plan per protocol, assembled from its category playbook, the cost
// profile of its main chain and a position size matched to its TVL tier. Every step states the
// action, what it costs and how long it takes; the same builder writes both the board's plain
// step strings and the dashboard's structured steps, so the two can never disagree.

import type { Protocol } from './model.ts';

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The board's plain-string form of a step: action, cost and duration in one line. */
export function stepLine(step: FarmStep): string {
  return `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
}

interface ChainProfile {
  gas: string;
  funding: string;
}

const CHAIN_PROFILES: Record<string, ChainProfile> = {
  Ethereum: { gas: '$25–60 in mainnet gas for the full route', funding: 'bridge in only if you start elsewhere' },
  Arbitrum: { gas: '$1–4 in gas for the full route', funding: 'bridge from Ethereum in about 10 minutes' },
  Base: { gas: '$1–3 in gas for the full route', funding: 'fund from a Coinbase account or bridge in about 10 minutes' },
  Optimism: { gas: '$1–4 in gas for the full route', funding: 'bridge from Ethereum in about 10 minutes' },
  Solana: { gas: 'under $1 in network fees for the full route', funding: 'fund a Solana wallet from an exchange in about 5 minutes' },
  Binance: { gas: '$1–3 in gas for the full route', funding: 'fund from a Binance account in about 5 minutes' },
  Avalanche: { gas: '$2–6 in gas for the full route', funding: 'bridge from Ethereum in about 15 minutes' },
  Polygon: { gas: '$1–3 in gas for the full route', funding: 'bridge from Ethereum in about 10 minutes' },
  'Hyperliquid L1': { gas: 'under $1 in fees for the full route', funding: 'bridge USDC from Arbitrum in about 5 minutes' },
};

const DEFAULT_CHAIN: ChainProfile = { gas: '$3–10 in gas for the full route', funding: 'bridge from Ethereum in about 15 minutes' };

function chainProfile(chain: string): ChainProfile {
  return CHAIN_PROFILES[chain] ?? DEFAULT_CHAIN;
}

interface SizeTier {
  label: string;
  position: string;
}

/** Position sizing by TVL tier: deep protocols can carry a real position, thin ones only a test. */
function sizeTier(tvl: number): SizeTier {
  if (tvl >= 100_000_000) return { label: 'deep', position: '$5,000–25,000' };
  if (tvl >= 25_000_000) return { label: 'mid-sized', position: '$1,000–5,000' };
  return { label: 'thin', position: '$250–1,000' };
}

function money(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  return `$${Math.round(n)}`;
}

type Playbook = (p: Protocol, chain: string, size: SizeTier) => FarmStep[];

const PLAYBOOKS: Record<string, Playbook> = {
  Lending: (p, chain, size) => [
    { text: `Supply the main lending market on ${chain}: deposit ETH or a major stablecoin into ${p.name} and keep the position open`, cost: `${size.position} supplied, plus gas`, time: '20 minutes to set up, then held' },
    { text: `Borrow a small, safe amount against the deposit (keep health factor above 2) and re-supply it once, so the account shows both sides of the market`, cost: 'interest spread of roughly 1–3% a year on the borrowed leg', time: '15 minutes' },
    { text: `Repay and re-borrow on a weekly rhythm so the account history shows steady, real use rather than one deposit left idle`, cost: 'a few dollars of gas per week', time: '10 minutes a week for 6–10 weeks' },
  ],
  Dexs: (p, chain, size) => [
    { text: `Add liquidity to the busiest pair on ${p.name} (${chain}) inside a tight range, so the position earns fees from real flow`, cost: `${size.position} split across both sides of the pair`, time: '25 minutes to set up' },
    { text: `Route your ordinary swaps through ${p.name} instead of an aggregator default, a few trades a week at sizes you would trade anyway`, cost: 'normal swap fees, no extra outlay', time: '5 minutes per trade, over 6–10 weeks' },
    { text: `Rebalance or re-range the liquidity position weekly and claim fees into the same wallet, keeping one continuous position history`, cost: 'a few dollars of gas per rebalance', time: '15 minutes a week' },
  ],
  'Liquid Staking': (p, chain, size) => [
    { text: `Stake the base asset through ${p.name} on ${chain} and hold the liquid staking token in the same wallet`, cost: `${size.position} staked, plus gas`, time: '15 minutes, then held' },
    { text: `Put part of the staking token to work in one integrated market the protocol lists (a lending market or liquidity pool), so the wallet shows ecosystem use`, cost: 'gas only, position stays the same size', time: '20 minutes' },
    { text: `Add a small top-up stake each month and never split the holding across fresh wallets, so tenure and balance both grow on one address`, cost: `${size.position} is the total, added in parts`, time: '10 minutes a month for a season' },
  ],
  Bridge: (p, chain, size) => [
    { text: `Route a real transfer through ${p.name}: bridge the asset you actually move (ETH or a stablecoin) to ${chain} instead of using your usual bridge`, cost: `${size.position} in transit, plus the bridge fee of roughly 0.05–0.3%`, time: '15 minutes per crossing' },
    { text: `Bridge back or onward on a different corridor each week, so the wallet shows varied routes rather than one repeated hop`, cost: 'the same bridge fee per crossing', time: '15 minutes a week for 6–8 weeks' },
    { text: `Keep a small balance resting on the far side between crossings, so the history shows holding, not just passing through`, cost: 'the resting balance only', time: 'no extra time' },
  ],
  Yield: (p, chain, size) => [
    { text: `Deposit into the flagship vault of ${p.name} on ${chain} and hold the vault share token`, cost: `${size.position} deposited, plus gas`, time: '15 minutes to set up, then held' },
    { text: `Rotate a minority of the position into a second vault of the same protocol each month, so the wallet shows breadth across its products`, cost: 'gas only, no new capital', time: '15 minutes a month' },
    { text: `Harvest and re-deposit rewards on a monthly rhythm rather than selling them, keeping the position compounding in one wallet`, cost: 'a few dollars of gas per harvest', time: '10 minutes a month for a season' },
  ],
  Derivatives: (p, chain, size) => [
    { text: `Open a small, hedged perpetual position on ${p.name} (${chain}): long the asset you hold spot, sized so liquidation sits far away`, cost: `${size.position} as margin`, time: '20 minutes to set up' },
    { text: `Trade modest size on a weekly rhythm — open, adjust, close — so the account shows real trading history, not one parked position`, cost: 'trading fees of roughly 0.05% per side', time: '15 minutes a week for 6–10 weeks' },
    { text: `Keep margin topped up above twice the maintenance level and record every close, so the account never shows a liquidation`, cost: 'the margin buffer only', time: '5 minutes a week to check' },
  ],
  CDP: (p, chain, size) => [
    { text: `Open a vault in ${p.name} on ${chain}: deposit ETH or a liquid staking token as collateral at a conservative ratio (above 250%)`, cost: `${size.position} of collateral locked`, time: '20 minutes to set up' },
    { text: `Mint a modest amount of the protocol's stablecoin and put it in the protocol's own stability or liquidity pool`, cost: 'mint fee of roughly 0.5–1% on the minted amount', time: '15 minutes' },
    { text: `Top up collateral whenever the ratio drifts under 250% and repay part of the debt monthly, so the vault shows active, careful management`, cost: 'gas per top-up', time: '10 minutes a month for a season' },
  ],
};

const FALLBACK: Playbook = (p, chain, size) => [
  { text: `Take the protocol's core action on ${chain}: use ${p.name}'s main product the way its own documentation describes, with a real position`, cost: `${size.position} committed, plus gas`, time: '25 minutes to set up' },
  { text: `Repeat the core action on a weekly rhythm at modest size, so the wallet builds a steady usage history instead of a single visit`, cost: 'a few dollars of gas per week', time: '15 minutes a week for 6–10 weeks' },
  { text: `Hold part of whatever the protocol issues for using it (receipts, shares or points balances) in the same wallet for the whole season`, cost: 'no extra outlay', time: 'no extra time' },
];

/** The steps every plan shares: wallet setup first, points tracking and exit readiness last. */
function frameSteps(p: Protocol, chain: string, profile: ChainProfile): { first: FarmStep; last: FarmStep } {
  const multi = p.chains.length > 1 ? ` It runs on ${p.chains.length} chains; farm it where its TVL sits, on ${chain}` : '';
  return {
    first: {
      text: `Set up one wallet for ${p.name} and fund it on ${chain} (${profile.funding}).${multi} Use this same wallet for every step that follows`,
      cost: profile.gas,
      time: '30 minutes once',
    },
    last: {
      text: `Track the position monthly: screenshot the wallet's ${p.name} balances, follow the protocol's official announcements for a points or token programme, and keep an unwind path priced (exit gas and any lock-up) before any deadline`,
      cost: 'no outlay; exit costs are the gas already counted',
      time: '15 minutes a month, ongoing',
    },
  };
}

/** Categories with no playbook of their own borrow the closest one. */
const PLAYBOOK_ALIASES: Record<string, string> = {
  'Yield Aggregator': 'Yield',
  'Risk Curators': 'Yield',
  'Onchain Capital Allocator': 'Yield',
  'Staking Pool': 'Liquid Staking',
  'Canonical Bridge': 'Bridge',
  'Leveraged Farming': 'Derivatives',
};

function playbookFor(category: string | null): Playbook {
  if (category === null) return FALLBACK;
  return PLAYBOOKS[category] ?? PLAYBOOKS[PLAYBOOK_ALIASES[category] ?? ''] ?? FALLBACK;
}

/** Build the plan for one protocol: frame steps around its category playbook. */
export function farmPlan(p: Protocol): FarmStep[] {
  const chain = p.chains[0] ?? 'Ethereum';
  const profile = chainProfile(chain);
  const size = sizeTier(p.tvl_usd);
  const middle = playbookFor(p.category)(p, chain, size);
  const { first, last } = frameSteps(p, chain, profile);
  const sizeNote: FarmStep = {
    text: `Size the whole plan to a ${size.label} protocol (${money(p.tvl_usd)} TVL): ${size.position} in total across all steps, never more than you can leave untouched for a season`,
    cost: size.position,
    time: 'decided once, at the start',
  };
  return [first, ...middle, sizeNote, last];
}
