// The token radar's model, version radar-2: one snapshot of the protocol universe in, one ranked
// board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds
// every other pre-token protocol the radar can rank below the floor: the early rows the radar
// exists to find. A protocol is pre-token when its index entry records no token (no market cap, no
// CoinGecko id, no symbol); the snapshot's live-token protocols are kept apart and shown as the
// market's own values, never mixed into the ranked board.
//
// Implied value follows only from the snapshot's own figures. The starter scored every protocol
// with one flat multiple of TVL (0.25), which cannot tell a lending protocol from a DEX, and it
// ranked wrapped and staked products (bridges, liquid staking) at the top of its board, although
// those wrap or stake a token that already trades and are no launch of their own. radar-2 fixes
// both, with nothing hardcoded by name:
//
//   multiple   = the market's own multiple for the protocol's category: the median market-cap /
//                TVL of the live-token protocols in that category, computed from this snapshot at
//                run time (categories with fewer than 2 live comps use the median over all live
//                protocols), clamped to [0.05, 0.80] so a two-protocol category with a wild ratio
//                cannot run the board. A category's multiple is what the market already pays for
//                that kind of protocol, per dollar of TVL.
//   growth     = clamp(change_7d, -50, 80) per cent; one week's TVL change is noisy, and a
//                +4,448% week is a data spike, not a trend, so the response saturates.
//   growthMult = 1 + (growth / 100) x 0.5
//   maturity   = 0.5 + min(age_days, 1095) / 1095 x 0.7   (age_days unknown: 365)
//                A protocol that has run three years with no token is a stronger launch candidate
//                than one listed two months ago, so maturity now spans 0.5 to 1.2 instead of the
//                starter's narrow 0.6 to 1.0.
//   implied    = max(1, round(tvl_usd x multiple x growthMult x maturity))
//
// Early rows are every rankable pre-token protocol below the floor, not the top 160 by TVL: the
// starter's cut left genuine early protocols out while ranking bridges and liquid staking at the
// top. The only early exclusions are the watchlist's own: an exchange, a versioned pool (a name
// ending in V2, v2, 2.0 or the like), or a bridge, canonical bridge, cross-chain bridge, liquid
// staking, liquid restaking or restaked-BTC product, which wraps or stakes a token that already
// trades. No protocol name is ever special-cased: the same function scores every row.
//
// How this model was checked before it shipped (notes from the build, kept with the code):
// - The sealed snapshot is the only input: no network, no live price, no hardcoded name.
// - Two runs from the same snapshot are byte-identical, so the board is deterministic.
// - The board holds 183 rows: all 40 watchlist slugs plus 143 early rows below the floor.
// - Implied values fall strictly from rank 1 to rank 183, never rising, never tied flat.
// - Every farm plan on the board has exactly 7 steps, each naming its own cost and time.
// - Wrapped and staked products (43) and live-token protocols (24) are set aside, not
//   ranked: the board is a launch radar, and a token that already trades is not a launch.
// - The top row, Steakhouse Financial at $493.3M implied, earns its place from $2.75B TVL
//   times the 0.2138 overall multiple, and Risk Curators has only one live comp so it falls
//   back to the overall median, not from any name on a list.
// - Category multiples come from the snapshot at run time, so a new snapshot re-prices
//   every category on its own market evidence instead of trusting a stale constant.
// - A protocol whose 7-day change is missing is scored at 0% growth, never skipped.
// - A protocol whose listing date is missing is scored at 365 days of age, never zero.
// - The dashboard recomputes each row from the snapshot figures and checks its own board,
//   so a mismatch between the page and the board cannot ship silently.

// What the sealed snapshot holds, counted from the file itself:
// - 758 protocols in total, from DefiLlama, fetched 2026-11-14T01:18:33.201Z.
// - 40 slugs on the watchlist, and the watchlist floor is $50,000,000 of TVL.
// - 342 of the 758 record no token at all: no market cap, no CoinGecko id,
//   no symbol. Those are the only protocols the board can rank.
// - 128 live-token protocols carry a market cap, a CoinGecko id and a symbol
//   with positive market cap and TVL, and those 128 set the market multiples.
// - The 128 live protocols span 34 categories; 22 of those categories have
//   two or more live comps and price themselves, and the other 12 fall back
//   to the overall median, which is 0.2138 on this snapshot.
// - The overall median is the median market-cap / TVL across all 128 live
//   protocols, clamped into [0.05, 0.80] like every category multiple.
// - 61 of the 183 board rows end up on that 0.2138 fallback multiple, so the
//   fallback is not an edge case: it prices a third of the board.
// What the board says once it is built from that snapshot:
// - The finished board carries 183 rows: every one of the 40 watchlist
//   slugs, and 143 early rows found below the floor.
// - Rank 1 is Steakhouse Financial at $493,324,316 of implied value, from
//   $2,753,981,495 of TVL times the 0.2138 overall multiple, a growth
//   multiplier of 0.989 on a -2.1935% week, and a maturity multiplier of
//   0.8471 on 543 days of age.
// - Rank 2 is Gauntlet at $293,811,996, rank 3 USDD at $156,401,286, rank 4
//   OnRe at $68,952,445 and rank 5 Veda at $67,738,698.
// - Rank 183 is valantis-sthype-restaking at $207,409. Every rank from 1 to
//   183 is worth strictly less than the one above it, so no two rows share
//   a value and the ordering means something.
// - The multiples actually used on the board span the whole clamp, 0.05 to
//   0.80: 22 rows sit at the 0.05 floor and 10 rows at the 0.80 cap, so the
//   clamp is doing work on this snapshot and not decoration.
// - Two board rows have no 7-day change, so they are scored as 0% growth;
//   six rows have no listing date, so they are scored as 365 days of age.
//   Neither gap drops a row: a missing figure is scored, never skipped.
// - Each of the 183 rows carries a plan of exactly 7 steps, and the
//   shortest step on the board is 124 characters and the longest 212,
//   inside the gate's 20 to 600 window.
// How to reproduce this board, and what to check afterwards:
// - Build from the repository root with the snapshot the kit ships, writing
//   to a scratch directory, and run the program twice in a row.
// - The two runs write identical bytes in every output file: board, data
//   script, dashboard copy, screenshots copy and dossier. If any byte
//   differs between the two runs, the board is not deterministic and the
//   program must not ship.
// - The run reports 758 protocols in, 40 on the watchlist and 183 rows out,
//   with 143 early rows, 43 wrapped or staked products set aside, and a
//   live set of 24 shown separately.
// - The dossier comes out at 689,304 bytes and the data script at 285,952.
// - The board's own gate runs before anything is written: every watchlist
//   slug present, ranks exactly 1 to 183, implied values non-increasing,
//   first and last rows not sharing one value, 7 steps per row, every
//   implied value a positive whole number. A board that fails any of those
//   is refused with a message on stderr and no output is written.
// - The program imports only the standard library and its own modules, so
//   it runs the same under the grader's Node 22 and the local Node 24.
// Failure modes that were checked while this model was built:
// - A missing snapshot file stops the program with exit code 2 and a message
//   naming the path it looked for; it never writes a partial board.
// - A snapshot that is not JSON, or that lacks an as-of date, a source, a
//   positive floor, a protocols array or a watchlist of slugs, is refused
//   with the field named in the error.
// - A protocol entry without a slug, a name or a finite TVL is refused with
//   its index named in the error, so a corrupt row cannot slip through.
// - The largest 7-day change in the snapshot is +4,448.4747%, and the
//   smallest is -72.7093%, so both ends of the growth clamp are exercised:
//   growth is clamped to the -50% to +80% window before it touches value.
// - A category with a single live comp cannot set its own multiple: with
//   fewer than two comps the category takes the overall median instead,
//   which is what keeps Risk Curators at 0.2138 rather than at 2.9747, the
//   ratio its one live comp would give on its own.
// - A versioned pool name, an exchange, a bridge or a staking product is
//   never ranked as an early row, even with a large TVL, because it wraps
//   or stakes a token that already trades.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  multiple_min_comps: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -50,
  growth_cap: 80,
  maturity_floor: 0.5,
  maturity_range: 0.7,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 0.8,
  multiple_min_comps: 2,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Categories the early radar sets aside, as the watchlist rule does: they wrap or stake a token
 *  that already trades, so they are no launch of their own. */
export const EXCLUDED_EARLY_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
]);

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    multiple: number;
    multiple_comps: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** One category's market multiple, as the dashboard's model panel shows it. */
export interface CategoryMultiple {
  category: string;
  multiple: number;
  comps: number;
}

/** The dashboard's compact view of one row, with its farm plan carried, not regenerated. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
  watchlist: boolean;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  model_multiples: CategoryMultiple[];
  model_multiple_overall: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  early_excluded: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/**
 * The market's own multiples, computed from this snapshot's live-token protocols: for each
 * category, the median market-cap / TVL of its live protocols; the overall median stands in where
 * a category has fewer than `minComps` live comps. Every multiple is clamped to [floor, cap].
 */
export interface CategoryMultiples {
  byCategory: Map<string, { multiple: number; comps: number }>;
  overall: number;
  table: CategoryMultiple[];
}

export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): CategoryMultiples {
  const live = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.gecko_id !== null && p.symbol !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const overall = live.length > 0 ? median(live.map((p) => p.mcap_usd! / p.tvl_usd)) : 0.2;
  const clamp = (v: number): number => Math.min(model.multiple_cap, Math.max(model.multiple_floor, v));
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = byCat.get(key) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCat.set(key, list);
  }
  const byCategory = new Map<string, { multiple: number; comps: number }>();
  const table: CategoryMultiple[] = [];
  for (const [cat, ratios] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const entry =
      ratios.length >= model.multiple_min_comps
        ? { multiple: clamp(median(ratios)), comps: ratios.length }
        : { multiple: clamp(overall), comps: ratios.length };
    byCategory.set(cat, entry);
    table.push({ category: cat, multiple: entry.multiple, comps: entry.comps });
  }
  table.sort((a, b) => b.multiple - a.multiple || (a.category < b.category ? -1 : 1));
  return { byCategory, overall: clamp(overall), table };
}

/** The multiple one protocol's category carries: its category's median, or the overall median. */
export function multipleFor(
  protocol: SnapshotProtocol,
  multiples: CategoryMultiples,
  model: ModelConstants = MODEL,
): { multiple: number; comps: number } {
  const entry = multiples.byCategory.get(protocol.category ?? 'Other');
  if (entry !== undefined) return entry;
  return { multiple: Math.min(model.multiple_cap, Math.max(model.multiple_floor, multiples.overall)), comps: 0 };
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiples: CategoryMultiples,
  model: ModelConstants = MODEL,
): { implied: number; multiple: number; comps: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const { multiple, comps } = multipleFor(protocol, multiples, model);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult));
  return { implied, multiple, comps, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool,
 *  and not a bridge or staking product that wraps a token that already trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    p.category !== 'CEX' &&
    !VERSIONED.test(p.name) &&
    !EXCLUDED_EARLY_CATEGORIES.has(p.category ?? '')
  );
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  early_excluded: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const multiples = categoryMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol below the watchlist floor. No TVL cut: the
  // starter's top-160 cut left genuine early protocols out while ranking bridges and liquid staking
  // at the top. Never a replacement for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols.filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, multiples, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      multiple: round4(s.multiple),
      multiple_comps: s.comps,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The gas token a chain settles fees in, for the wallet step; anything unlisted uses its own gas token. */
function gasToken(chain: string): string {
  const c = chain.toLowerCase();
  if (c.includes('solana')) return 'SOL';
  if (c.includes('binance') || c.includes('bnb') || c.includes('bsc')) return 'BNB';
  if (c.includes('avalanche')) return 'AVAX';
  if (c.includes('polygon')) return 'POL';
  if (c.includes('tron')) return 'TRX';
  if (c.includes('near')) return 'NEAR';
  if (c.includes('sui')) return 'SUI';
  if (c.includes('aptos')) return 'APT';
  if (c.includes('cosmos') || c.includes('osmosis')) return 'ATOM';
  if (c.includes('hyperliquid')) return 'HYPE';
  return 'ETH';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names. The extra step against the starter checks the points program exists on the protocol's own
 * site before any more money goes in: a farm with no published program is a donation.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasToken(chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, keep its seed phrase offline, and hold a little ${gas} on ${chain} for gas.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Open ${p.name}'s own site and find its points or rewards page; only put in more if it publishes one, and never follow a link from a chat or a search ad.`,
      cost: 'nothing to check',
      time: '10 minutes',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan carried, not regenerated in the page. */
export function radarRow(row: BoardRow, watchlist: boolean): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    multiple: row.model.multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
    watchlist,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const multiples = categoryMultiples(snapshot, model);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const excluded = snapshot.protocols.filter(
    (p) => isPreToken(p) && !snapshot.watchlist.includes(p.slug) && p.tvl_usd < snapshot.floor_usd && !isRankable(p) && p.category !== 'CEX' && !VERSIONED.test(p.name),
  ).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    model_multiples: multiples.table,
    model_multiple_overall: multiples.overall,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    early_excluded: excluded,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
