// The Compare plans table and the lower Plans sections, as data. Pure: the page passes what it read (the catalogue's
// comparison, the free server's computers, the Bare metal facts of one whole market read, the regions) and words the
// result itself. A price or a limit is shown only from one of those reads: where the Hub has no live value the cell is
// "Not listed", never a number copied from the website. The website's words are used only for what no read carries
// (the kind of hardware, virtual machines). The Email row is GET /mail/plans' own answer for each kind of purchase.
import { LEGAL, PLAN_REALMS, type commerceRules } from '@core';
import { formatMemory, formatStorage } from '@kit/pure';
import { cardTerm, cardTermLines, priceShort, rowKeepsCents, termOffer, type CompareCell, type Comparison, type PlanCard } from './logic';
import { type MailPlanLimits, type MailPlans, type PurchaseKind, paidPlanLimits } from './mail-plans';
import type { BareFacts, Span } from './plans-next';
import type { PlanRegion, PlanRegions } from './plans-regions';
import { money } from './servers/logic';
import type { AiTier, Key, Vars, Word } from './types';

type FactId = commerceRules.PlanFactId;

/** A row of the table: the price, a catalogue fact, or one of the rows only the website words. */
export type CmpRowId = 'price' | FactId | 'hardware' | 'regions' | 'email' | 'realms' | 'vms';

/** The sentence a plan's value shows on hover or focus: its key, with the value it is about as `{{speed}}` (a string,
 *  or a sentence the page words first). */
export interface CmpTip {
  k: Key;
  speed: string | Word;
}

/** One column's answer in one row. `none` says which it is in words: not included, or not listed (no live value). A
 *  value may carry a tip: Disk the plan's disk speed, Network what its speed means. */
export type CmpCell =
  | { kind: 'text'; text: string; tip?: CmpTip }
  | { kind: 'word'; word: Word; tip?: CmpTip }
  | { kind: 'ai'; tier: AiTier | null; mult: number | null }
  | { kind: 'regions'; regions: readonly PlanRegion[] }
  /** The email a kind of purchase includes, as GET /mail/plans answers it (the page words it as the plan cards do). */
  | { kind: 'email'; limits: MailPlanLimits }
  /** A price with its lines under it (how the term is billed, what it saves): each a whole sentence or a standalone offer. */
  | { kind: 'priced'; word: Word; notes: Word[] }
  | { kind: 'none'; why: 'notIncluded' | 'notListed' };

export interface CmpColumn {
  id: string;
  kind: 'plan' | 'bare';
  /** A plan's own title from the catalogue ('' when it has none); Bare metal is worded by the page. */
  title: string;
}

export interface CmpRow {
  id: CmpRowId;
  label: Key;
  /** One cell per column, in the columns' order. */
  cells: CmpCell[];
}

export interface CmpTable {
  columns: CmpColumn[];
  rows: CmpRow[];
}

export interface CmpInput {
  /** The catalogue's comparison; null while it is unread or failed (Bare metal still has its column). */
  cmp: Comparison | null;
  /** The Bare metal facts of one whole market read; null without one (then no number shows in that column). */
  bare: BareFacts | null;
  /** Where each paid shared plan can run now, by the plan column's id (plans-regions.ts: the API's list per plan). A
   *  plan with no entry is unknown: no location is named on a guess. */
  regions: Readonly<Record<string, PlanRegions>>;
  /** The billing term the Plans view shows (months); null or absent: each plan's shortest term. */
  term?: number | null;
  /** GET /mail/plans, as the plan cards read it; null or absent while it is unread or when it failed (the row's cells are
   *  then dashes). */
  mail?: MailPlans | null;
}

/** One plan's price cell for the term shown: its per-month figure for that term (the API's), how the term is billed
 *  and what it saves; a plan that does not sell the term shows its own shortest one and says it is sold only so. A plan
 *  with no term read keeps its monthly price. */
export function priceCell(p: PlanCard, term: number | null, keepCents = false): CmpCell {
  const ct = cardTerm(p, term);
  if (!ct) return p.priceCents === null ? NOT_LISTED : word('plans.cmp.price', { price: priceShort(p.priceCents, keepCents) });
  // The cards' words in the cards' order: the price, how the term is billed (in the term's own name), then the offer.
  const lines = cardTermLines(ct, term);
  const offer = lines.save ? termOffer(ct.term) : null;
  const notes = [ct.term.termMonths === 1 && !ct.only && !ct.fallback ? null : lines.note, offer].filter((x): x is Word => x !== null);
  const main: Word = { k: 'plans.cmp.price', v: { price: priceShort(ct.term.effectiveCentsPerMonth, keepCents) } };
  return notes.length ? { kind: 'priced', word: main, notes } : { kind: 'word', word: main };
}

/** One plan's Locations cell: its locations with room; else the words for still reading, not readable, or all full. */
export function regionsCell(r: PlanRegions | undefined): CmpCell {
  if (r && r.state === 'refused') return word('plans.regionsRefused');
  if (!r || r.state === 'unknown') return word('plans.regionsUnknown');
  if (r.state === 'loading') return word('plans.regionsLoading');
  return r.regions.length > 0 ? { kind: 'regions', regions: r.regions } : word('plans.regionsFull');
}

const word = (k: Key, v?: Vars): CmpCell => ({ kind: 'word', word: v ? { k, v } : { k } });
const text = (s: string): CmpCell => ({ kind: 'text', text: s });
const NOT_LISTED: CmpCell = { kind: 'none', why: 'notListed' };
const NOT_INCLUDED: CmpCell = { kind: 'none', why: 'notIncluded' };

/** The catalogue facts in the table's order, before and after the two rows about hardware and regions. Every fact id
 *  has a place (the record is exhaustive, so a new fact in core fails to compile here until it is placed). Disk speed
 *  is no row of its own while the catalogue has a Disk row: each plan's speed is the tip of its Disk value. */
const FACT_PLACE: Record<FactId, { at: 'top' | 'bottom'; n: number }> = {
  computers: { at: 'top', n: 0 },
  cores: { at: 'top', n: 1 },
  ram: { at: 'top', n: 2 },
  disk: { at: 'top', n: 3 },
  io: { at: 'top', n: 4 },
  net: { at: 'top', n: 5 },
  snapshots: { at: 'bottom', n: 0 },
  boturls: { at: 'bottom', n: 1 },
  aliases: { at: 'bottom', n: 2 },
  ai: { at: 'bottom', n: 3 },
};

/** The rows' labels for facts the catalogue has no row for (an empty catalogue): the labels comparison() would give. */
const FACT_LABEL: Record<FactId, Key> = {
  computers: 'buy.resComputers',
  cores: 'buy.resCpu',
  ram: 'buy.resRam',
  disk: 'buy.resDisk',
  io: 'buy.resDiskIo',
  net: 'buy.resNetwork',
  snapshots: 'buy.resSnapshots',
  boturls: 'buy.resBotUrls',
  aliases: 'buy.resAliases',
  ai: 'plans.includedAi',
};

const fromCompare = (c: CompareCell | undefined): CmpCell => {
  if (!c) return NOT_LISTED;
  if (c.kind === 'none') return c.why === 'notIncluded' ? NOT_INCLUDED : NOT_LISTED;
  if (c.kind === 'ai') return { kind: 'ai', tier: c.tier, mult: c.mult };
  return typeof c.value === 'string' ? text(c.value) : { kind: 'word', word: c.value };
};

/** The facts Bare metal's column reads from the market: only these draw a row the catalogue has no row for. */
const BARE_MARKET: ReadonlySet<FactId> = new Set<FactId>(['cores', 'ram', 'disk', 'net']);

/** A market span in words: a range as it is ("32 GB–512 GB", "500–1000 Mbps" with `unit` once at the end); one value
 *  worded "From", as the column's price is, since one machine on sale is no fixed size (the next listing may be larger)
 *  and a bare "32 GB" reads as a plan's spec. */
const bareSpan = ([a, b]: Span, f: (n: number) => string, unit = ''): CmpCell =>
  a === b ? word('plans.cmp.bareFrom', { value: `${f(a)}${unit}` }) : text(`${f(a)}–${f(b)}${unit}`);

/** Bare metal's cell for a fact, when one whole market read gave it. Its cores are a machine's own physical cores, so
 *  the cell names them dedicated, as the plans' cells name theirs vCPU. */
function bareFact(id: FactId, bare: BareFacts | null): CmpCell {
  switch (id) {
    case 'computers':
      return word('plans.cmp.bareComputers');
    case 'cores': {
      if (!bare?.cores) return NOT_LISTED;
      const [a, b] = bare.cores;
      return a === b ? word('plans.cmp.bareCores', { count: a }) : word('plans.cmp.bareCoresRange', { from: a, to: b });
    }
    case 'ram':
      return bare?.ramGb ? bareSpan(bare.ramGb, (n) => formatMemory(n)) : NOT_LISTED;
    case 'disk':
      return bare?.diskGb ? bareSpan(bare.diskGb, (n) => formatStorage(n)) : NOT_LISTED;
    case 'net':
      // In the plans' own unit (their cells read "500 Mbps").
      return bare?.netMbps ? bareSpan(bare.netMbps, String, ' Mbps') : NOT_LISTED;
    case 'ai':
      return { kind: 'ai', tier: 'bare_metal', mult: null };
    default:
      return NOT_LISTED;
  }
}

/** The realms an account on this plan may use: a plan that costs nothing is the free one, a plan with a price is a
 *  paid one; a plan without a price shows no number. */
function planRealms(p: PlanCard): CmpCell {
  if (p.priceCents === 0) return text(String(PLAN_REALMS.free));
  if (p.priceCents !== null && p.priceCents > 0) return text(String(PLAN_REALMS.paid));
  return NOT_LISTED;
}

const hasValue = (c: CmpCell): boolean => c.kind !== 'none';

/** One column's Email cell: the limits the answer names for that kind of purchase, or a dash without them. */
const emailCell = (mail: MailPlans | null, kind: PurchaseKind): CmpCell => {
  const limits = mail?.[kind];
  return limits ? { kind: 'email', limits } : NOT_LISTED;
};

/** A plan column's Email cell: that plan's own limits (by its ai_tier) when the answer gives them, else the subserver
 *  plan's, as its card says; a dash without either. */
const planEmailCell = (mail: MailPlans | null, tier: string | null): CmpCell => {
  const limits = paidPlanLimits(mail, tier);
  return limits ? { kind: 'email', limits } : NOT_LISTED;
};

/** A plan's cores cell as vCPUs ("3 vCPU"): the catalogue gives a count as text; anything that is not a whole count
 *  stays as given. */
const vcpuCell = (c: CmpCell): CmpCell => (c.kind === 'text' && /^\d+$/.test(c.text.trim()) ? word('plans.cmp.vcpu', { n: Number(c.text.trim()) }) : c);

/** A plan's value with its tip; a dash or a cell of another kind stays as it is. */
const withTip = (c: CmpCell, tip: CmpTip | null): CmpCell => (tip && (c.kind === 'text' || c.kind === 'word') ? { ...c, tip } : c);

/** A catalogue value as the tip's `{{speed}}`; null for a dash. */
const speedOf = (c: CompareCell | undefined): string | Word | null => (c && c.kind === 'value' ? c.value : null);

/** An AI allowance's multiple as the page draws it: the catalogue's multiple; without one, the Free tier's is 1 by
 *  definition (every multiple is of Free's allowance) and any other tier has none (its tier alone, no scale). */
export const aiMultiple = (tier: AiTier | null, mult: number | null): number | null => mult ?? (tier === 'free' ? 1 : null);

/** The end of the AI scale: the largest multiple among the cells compared (at least 1), so each plan's bars show its
 *  allowance beside the others' (Free 1, a plan of 2, a plan of 5: the largest fills its scale). Read from the data,
 *  never a fixed number. */
export function aiScale(cells: readonly (CmpCell | CompareCell | undefined)[]): number {
  let end = 1;
  for (const c of cells) {
    if (!c || c.kind !== 'ai') continue;
    const m = aiMultiple(c.tier, c.mult);
    if (m !== null && Number.isFinite(m) && m > end) end = m;
  }
  return end;
}

/**
 * The table compares what is for sale: each plan on sale in the catalogue's order, then Bare metal. Free is not a
 * column (its card above says what it has). Rows: the price, the catalogue's facts (labels as the plan cards word
 * them), the Email row (GET /mail/plans) and the rows the website words. A fact row is drawn when the catalogue has it
 * or when Bare metal has a live value for it; the AI and Email rows always are.
 */
export function compareTable({ cmp, bare, regions, term = null, mail = null }: CmpInput): CmpTable {
  const plans: readonly PlanCard[] = cmp?.plans ?? [];
  const columns: CmpColumn[] = [
    ...plans.map((p): CmpColumn => ({ id: `plan:${p.id}`, kind: 'plan', title: p.title })),
    { id: 'bare', kind: 'bare', title: '' },
  ];
  const across = (plan: (p: PlanCard, i: number) => CmpCell, last: CmpCell): CmpCell[] => [...plans.map(plan), last];
  // One precision for the row of prices, the cards' own (PlansSection keepCents): cents on every plan when any figure of any
  // term has them, so the table neither disagrees with the cards nor changes precision when the term does.
  const keep = rowKeepsCents(plans.flatMap((p) => [p.priceCents, ...p.terms.map((x) => x.effectiveCentsPerMonth)]));

  const catalogue = new Map((cmp?.groups ?? []).flatMap((g) => g.rows).map((r) => [r.id, r] as const));
  const io = catalogue.get('io');
  // A plan's tip in a row: Disk names the plan's disk speed (when the catalogue gives one), Network says its speed is
  // an upper bound and where a guaranteed one is. Bare metal's column has none.
  const tipOf = (id: FactId, own: CompareCell | undefined, i: number): CmpTip | null => {
    if (id === 'disk') {
      const speed = speedOf(io?.cells[i]);
      return speed === null ? null : { k: 'plans.cmp.diskTip', speed };
    }
    if (id === 'net') {
      const speed = speedOf(own);
      return speed === null ? null : { k: 'plans.cmp.netTip', speed };
    }
    return null;
  };
  const factRow = (id: FactId): CmpRow | null => {
    const own = catalogue.get(id);
    // Disk speed shows as the Disk values' tip; only a catalogue without a Disk row keeps it as a row.
    if (id === 'io' && catalogue.has('disk')) return null;
    const last = bareFact(id, bare);
    if (!own && id !== 'ai' && !(BARE_MARKET.has(id) && hasValue(last))) return null;
    // The cores row holds two kinds of core (the plans' vCPUs, Bare metal's dedicated ones), so its label names neither
    // and each cell says its own: "3 vCPU", "From 6 dedicated cores".
    if (id === 'cores') return { id, label: 'plans.cmp.cores', cells: across((_p, i) => vcpuCell(fromCompare(own?.cells[i])), last) };
    return {
      id,
      label: id === 'ai' ? 'plans.includedAi' : (own?.label ?? FACT_LABEL[id]),
      cells: across((_p, i) => withTip(fromCompare(own?.cells[i]), tipOf(id, own?.cells[i], i)), last),
    };
  };
  const facts = (at: 'top' | 'bottom'): CmpRow[] =>
    (Object.keys(FACT_PLACE) as FactId[])
      .filter((id) => FACT_PLACE[id].at === at)
      .sort((a, b) => FACT_PLACE[a].n - FACT_PLACE[b].n)
      .map(factRow)
      .filter((r): r is CmpRow => r !== null);

  const price: CmpRow = {
    id: 'price',
    label: 'col.price',
    cells: across(
      (p) => priceCell(p, term, keep),
      bare ? word('plans.cmp.priceFrom', { price: money(bare.fromCents) }) : NOT_LISTED,
    ),
  };
  const hardware: CmpRow = { id: 'hardware', label: 'plans.hardware', cells: across(() => word('plans.cmp.shared'), word('plans.cmp.dedicated')) };
  const where: CmpRow = {
    id: 'regions',
    label: 'plans.regions',
    cells: across((p) => regionsCell(regions[p.id]), word('plans.regionsBare')),
  };
  // Realms are counted per account, not per server, so the catalogue's plan rows carry no figure for them: the row
  // reads core's one table of the realms each plan includes (public plan terms).
  const realms: CmpRow = { id: 'realms', label: 'plans.cmp.realms', cells: across((p) => planRealms(p), text(String(PLAN_REALMS.bareMetal))) };
  const vms: CmpRow = { id: 'vms', label: 'plans.cmp.vms', cells: across(() => NOT_INCLUDED, word('plans.cmp.vmsBare')) };
  // The cards' own label and kinds of purchase: every plan column is a plan on sale (Free is no column: the catalogue
  // reads only plans with a price), so that plan's own email (else a subserver plan's); Bare metal's is a rented server's.
  const email: CmpRow = { id: 'email', label: 'plans.email', cells: across((p) => planEmailCell(mail, p.tier), emailCell(mail, 'server_rental')) };

  return { columns, rows: [price, ...facts('top'), hardware, where, ...facts('bottom'), email, realms, vms] };
}

/** The least width (px) at which the table keeps every column as a column; below it the page asks the kit for cards,
 *  which keep every plan's value on its own line. */
export const CMP_LABEL_MIN = 190;
export const CMP_COLUMN_MIN = 132;
/** The page gutters around the table (the measure is the page region, wider than the table by its padding). */
const CMP_GUTTER = 64;
export const compareMinWidth = (columns: number): number => CMP_LABEL_MIN + columns * CMP_COLUMN_MIN + CMP_GUTTER;

/** The plans on sale as "name is price a month" facts for the page to word; a plan without a title or a price is left out. */
export function planPrices(cmp: Comparison | null): { plan: string; price: string }[] {
  // The lowest per-month figure the plan is sold at (the API's effective_cents_per_month of its terms; the monthly price
  // when no term is read): "from", whatever term that is.
  const from = (p: PlanCard): number | null => (p.terms.length ? Math.min(...p.terms.map((x) => x.effectiveCentsPerMonth)) : p.priceCents);
  return (cmp?.plans ?? []).filter((p) => p.title && from(p) !== null).map((p) => ({ plan: p.title, price: priceShort(from(p)) }));
}

/** The site's pages the lower sections link to. Absolute https only (the kit Link opens them in a new tab). */
export const SITE = {
  infrastructure: 'https://hoody.com/infrastructure/',
  terms: LEGAL.terms,
  privacy: LEGAL.privacy,
  aup: 'https://hoody.com/aup/',
  subprocessors: 'https://hoody.com/subprocessors/',
} as const;

export const DOCS = {
  servers: 'https://docs.hoody.com/foundation/servers',
  files: 'https://docs.hoody.com/kit/files',
  computers: 'https://docs.hoody.com/concepts/containers',
  domains: 'https://docs.hoody.com/foundation/proxy/connect-domain',
  storage: 'https://docs.hoody.com/foundation/storage',
  kit: 'https://docs.hoody.com/kit',
  billing: 'https://docs.hoody.com/foundation/billing',
  security: 'https://docs.hoody.com/concepts/security',
} as const;
