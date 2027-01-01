// The Compare plans table and the lower Plans sections, as data. Pure: the page passes what it read (the catalogue's
// comparison, the free server's computers, the Bare metal facts of one whole market read, the regions) and words the
// result itself. A price or a limit is shown only from one of those reads: where the Hub has no live value the cell is
// "Not listed", never a number copied from the website. The website's words are used only for what no read carries
// (the kind of hardware, virtual machines). The Email row is GET /mail/plans' own answer for each kind of purchase.
import { LEGAL, PLAN_REALMS, listingRules, type commerceRules } from '@core';
import { formatMemory, formatNumber, formatStorage } from '@kit/pure';
import { cardTerm, cardTermLines, priceShort, rowKeepsCents, termOffer, type CompareCell, type Comparison, type PlanCard } from './logic';
import { type MailPlanLimits, type MailPlans, type PurchaseKind, paidPlanLimits } from './mail-plans';
import type { BareFacts, Span } from './plans-next';
import type { PlanRegion, PlanRegions } from './plans-regions';
import { money } from './servers/logic';
import type { AiTier, Key, Vars, Word } from './types';

type FactId = commerceRules.PlanFactId;

/** A row of the table: the price, a catalogue fact, or one of the rows only the website words. */
export type CmpRowId = 'price' | FactId | 'hardware' | 'regions' | 'email' | 'realms' | 'vms';

/** The headings the rows stand under, in their order. The price has none: it leads the table. */
export const CMP_GROUPS = [
  { id: 'hardware', label: 'plans.cmp.group.hardware' },
  { id: 'ai', label: 'plans.cmp.group.ai' },
  { id: 'email', label: 'plans.cmp.group.email' },
  { id: 'account', label: 'plans.cmp.group.account' },
] as const satisfies readonly { id: string; label: Key }[];
export type CmpGroupId = (typeof CMP_GROUPS)[number]['id'];

/** Each row's heading and its place under it. The record is exhaustive, so a new fact in core fails to compile here until
 *  it is placed. Disk speed is no row of its own while the catalogue has a Disk row: each plan's speed is the tip of its
 *  Disk value. */
const ROW_PLACE: Record<Exclude<CmpRowId, 'price'>, { group: CmpGroupId; n: number }> = {
  computers: { group: 'hardware', n: 0 },
  hardware: { group: 'hardware', n: 1 },
  cores: { group: 'hardware', n: 2 },
  ram: { group: 'hardware', n: 3 },
  disk: { group: 'hardware', n: 4 },
  io: { group: 'hardware', n: 5 },
  net: { group: 'hardware', n: 6 },
  snapshots: { group: 'hardware', n: 7 },
  vms: { group: 'hardware', n: 8 },
  regions: { group: 'hardware', n: 9 },
  ai: { group: 'ai', n: 0 },
  boturls: { group: 'ai', n: 1 },
  email: { group: 'email', n: 0 },
  aliases: { group: 'email', n: 1 },
  realms: { group: 'account', n: 0 },
};

/** The heading a row stands under; none for the price. */
export const groupOfRow = (id: CmpRowId): CmpGroupId | undefined => (id === 'price' ? undefined : ROW_PLACE[id].group);

/** What a rented server (Bare metal) allows by default: the ONE place these numbers stand in the billing pages, for the web
 *  and the terminal. No read before buying gives them (the catalogue lists shared plans only), so they are public plan
 *  terms, as core's PLAN_REALMS. Each is the platform's default, and a test in app/ compares them with it: when a default
 *  changes, change its line here and nothing else (no text and no test repeats a number). One server
 *  can have a limit of its own: the value's tip says so. */
export const BARE_LIMITS: Readonly<Record<'snapshots' | 'boturls' | 'aliases', number>> = {
  snapshots: 1000, // snapshots of one computer
  boturls: 5000, // Bot URLs of one server
  aliases: 5000, // custom URLs of one server
};

/** One of them as Bare metal's cell: "Up to 1,000", with "per server" where the row's label does not say of what. */
const bareLimit = (id: keyof typeof BARE_LIMITS, k: Key): CmpCell => ({ kind: 'word', word: { k, v: { n: formatNumber(BARE_LIMITS[id]) } }, tip: { k: 'plans.cmp.bareLimitTip' } });

/** The sentence a value shows on hover or focus: its key, with the value it is about as `{{speed}}` (a string, or a
 *  sentence the page words first) when it names one. */
export interface CmpTip {
  k: Key;
  speed?: string | Word;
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
  /** A value with its lines under it (a price: how the term is billed, what it saves; the machines' countries: how one is
   *  picked): each a whole sentence or a standalone offer. */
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

/** A whole number of four digits or more inside a value, written as every other number is (1,000 as well as 2,000); a
 *  value the kit already wrote (its separators and decimals) stays as it is. */
const grouped = (s: string): string => s.replace(/(?<![\d.,])\d{4,}(?![\d.,])/g, (d) => formatNumber(Number(d)));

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
  return typeof c.value === 'string' ? text(grouped(c.value)) : { kind: 'word', word: c.value };
};

/** The facts Bare metal's column reads from the market: only these draw a row the catalogue has no row for. */
const BARE_MARKET: ReadonlySet<FactId> = new Set<FactId>(['cores', 'ram', 'disk', 'net']);

/** A market span in words: a range as it is ("32 GB–512 GB"); one value worded "From", as the column's price is, since one
 *  machine on sale is no fixed size (the next listing may be larger) and a bare "32 GB" reads as a plan's spec. */
const bareSpan = ([a, b]: Span, f: (n: number) => string): CmpCell =>
  (a === b ? word('plans.cmp.bareFrom', { value: f(a) }) : text(`${f(a)}–${f(b)}`));

/** Only SSD and NVMe: always on a plan, on Bare metal where every machine on sale says so. */
const DRIVES: CmpTip = { k: 'plans.cmp.drivesTip' };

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
      return bare?.diskGb ? withTip(bareSpan(bare.diskGb, (n) => formatStorage(n)), bare.ssdOnly ? DRIVES : null) : NOT_LISTED;
    case 'net':
      return bare?.netMbps ? bareSpan(bare.netMbps, listingRules.bandwidthLine) : NOT_LISTED;
    case 'ai':
      return { kind: 'ai', tier: 'bare_metal', mult: null };
    case 'snapshots':
      return bareLimit(id, 'plans.cmp.upTo');
    case 'boturls':
    case 'aliases':
      return bareLimit(id, 'plans.cmp.upToServer');
    default:
      return NOT_LISTED;
  }
}

/** The realms an account on this plan may use: a plan that costs nothing is the free one, a plan with a price is a
 *  paid one; a plan without a price shows no number. */
function planRealms(p: PlanCard): CmpCell {
  if (p.priceCents === 0) return text(formatNumber(PLAN_REALMS.free));
  if (p.priceCents !== null && p.priceCents > 0) return text(formatNumber(PLAN_REALMS.paid));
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
const speedOf = (c: CompareCell | undefined): string | Word | null => (c && c.kind === 'value' ? (typeof c.value === 'string' ? grouped(c.value) : c.value) : null);

/** How many plan columns a row's first cell answers for: all of them where every plan has the same locations (or the same
 *  words about them), so a list of places is said once and not down each column; else its own. */
export function sharedSpan(row: CmpRow, plans: number): number {
  if (row.id !== 'regions' || plans < 2) return 1;
  const [first, ...rest] = row.cells.slice(0, plans).map((c) => JSON.stringify(c.kind === 'regions' ? c.regions.map((r) => r.id).sort() : c));
  return rest.every((x) => x === first) ? plans : 1;
}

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
      return speed === null ? DRIVES : { k: 'plans.cmp.diskTip', speed };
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
  const facts = (Object.keys(FACT_LABEL) as FactId[]).map(factRow).filter((r): r is CmpRow => r !== null);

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
    // A machine's place is its listing's: how many countries the whole market read holds, once it is in.
    cells: across(
      (p) => regionsCell(regions[p.id]),
      bare && bare.countries > 0
        ? { kind: 'priced', word: { k: 'story.where', v: { count: bare.countries } }, notes: [{ k: 'plans.regionsBare' }] }
        : word('plans.regionsBare'),
    ),
  };
  // Realms are counted per account, not per server, so the catalogue's plan rows carry no figure for them: the row
  // reads core's one table of the realms each plan includes (public plan terms).
  const realms: CmpRow = { id: 'realms', label: 'plans.cmp.realms', cells: across((p) => planRealms(p), text(formatNumber(PLAN_REALMS.bareMetal))) };
  const vms: CmpRow = { id: 'vms', label: 'plans.cmp.vms', cells: across(() => NOT_INCLUDED, word('plans.cmp.vmsBare')) };
  // The cards' own label and kinds of purchase: every plan column is a plan on sale (Free is no column: the catalogue
  // reads only plans with a price), so that plan's own email (else a subserver plan's); Bare metal's is a rented server's.
  const email: CmpRow = { id: 'email', label: 'plans.email', cells: across((p) => planEmailCell(mail, p.tier), emailCell(mail, 'server_rental')) };

  // The price leads; the other rows stand under their headings, each heading's in its own order.
  const group = (r: CmpRow): number => CMP_GROUPS.findIndex((g) => g.id === groupOfRow(r.id));
  const place = (r: CmpRow): number => (r.id === 'price' ? 0 : ROW_PLACE[r.id].n);
  const rows = [...facts, hardware, where, email, realms, vms].sort((a, b) => group(a) - group(b) || place(a) - place(b));
  return { columns, rows: [price, ...rows] };
}

/** The same table with one column alone (`only`, by its id) and without the rows said elsewhere. An id that is no column
 *  leaves no column: another plan's figures never stand in for it. */
export function oneColumn(table: CmpTable, only?: string, skip: readonly CmpRowId[] = []): CmpTable {
  if (only === undefined && !skip.length) return table;
  const keep = table.columns.map((c) => only === undefined || c.id === only);
  return {
    columns: table.columns.filter((_, i) => keep[i]),
    rows: table.rows.filter((r) => !skip.includes(r.id)).map((r) => ({ ...r, cells: r.cells.filter((_, i) => keep[i]) })),
  };
}

/** The least width (px) at which the table keeps every column as a column; below it the page asks the kit for cards,
 *  which keep every plan's value on its own line. */
export const CMP_LABEL_MIN = 190;
export const CMP_COLUMN_MIN = 132;
/** Bare metal's column where the table has no plan heads (the terminal): its longest value, "Up to 5,000 per server", on
 *  one line. */
export const CMP_BARE_MIN = 208;
/** The same column on the web in a window without plan heads ("Get a server", 656 px inside): its values wrap, and the
 *  column stays beside two plans. */
export const CMP_BARE_WINDOW = 176;
/** The room the table itself needs in that window; in less, every plan stands in the list instead. */
export const compareWindowWidth = (columns: number): number => CMP_LABEL_MIN + (columns - 1) * CMP_COLUMN_MIN + CMP_BARE_WINDOW;
/** A column whose head holds the plan's button (the web's table): the longest button whole, inside the column's inset. */
export const CMP_HEAD_MIN = 168;
/** The page gutters around the table (the measure is the page region, wider than the table by its padding), and the two
 *  cells (16 px) by which the terminal's table sets a group's rows in, and the fold it stands in there (48 px): without
 *  them its last column, Bare metal, is dropped without a word. */
const CMP_GUTTER = 64 + 16 + 48;
/** The page's own padding on both sides of the web's table. */
const CMP_PAGE_PAD = 48;
/** `leads`: the heads hold name, price and button, and the label column is a third of the table, so the plans share two
 *  thirds. */
export const compareMinWidth = (columns: number, leads = false): number =>
  leads ? Math.max(3 * CMP_LABEL_MIN, 1.5 * columns * CMP_HEAD_MIN) + CMP_PAGE_PAD : CMP_LABEL_MIN + (columns - 1) * CMP_COLUMN_MIN + CMP_BARE_MIN + CMP_GUTTER;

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
