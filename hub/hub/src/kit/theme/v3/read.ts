// The v3 pipeline, one entry per mode; no caller sequences the steps:
//   1. parse: json.ts scanBounded, the one reader of theme text (byte cap counted as it reads, depth cap, strict JSON,
//      no exponent, no repeated or reserved key); proposal 32 KiB, stored 24 KiB, both 12 deep;
//   2. v / cv;
//   3. source walk against the document's own cv catalogue (proposal: unknown id refused; stored: skipped);
//   4. migrate(cv -> current): block renames, removed blocks and regions (proposal `id`; stored skipped `removed`, a
//      tier or state naming a removed region falls back to "inherit"), new keys -> sentinel;
//   5. strict read against the current catalogue (same walker, same mode) + the reader's checks: shell rectangles and
//      `main` (refused in both modes), account reachability per tier (proposal `account-reach`; stored: the tier falls back
//      to "inherit"), place / duplicate (BlockSpec.at, slots), block sizes, required blocks (proposal `required`;
//      stored: put back at FULL's place); then the CANONICAL SAVE (the strict
//      document, compact JSON) must fit the stored cap in both modes, so what readProposal accepts readStored reads;
//   6. normalize (structural "default" from FULL, shell ids, inherited tiers, FULL placement for blocks new since the
//      document's cv, by their current names). "account" stays: it is expanded in resolve (step 7) only.
import { scanBounded } from '../json';
import { blockIds, blockOf, catalogueAt, CURRENT, knownBlocksAsCurrent, PAGE_SPECS, renamed, requiredBlocks, SHIPPED, STATE_IDS, TIER_IDS, type Catalogue, type CatalogueSet } from './catalogue';
import { documentContract, TEXT_LIMITS_V3, THEME_VERSION, type ContractNode } from './contract';
import { BUILTIN_SHELLS, buildFull, buildSimple, FULL_SHELL, FULL_TOKENS, fullPages } from './documents';
import { copyJson, fillToContract, Refused, walkRoot, type Json, type Mode, type Skipped, type V3Code } from './walk';

type O = Record<string, Json>;
export type Normalized = O;
export type ReadV3 =
  | {
      ok: true;
      /** Steps 1-6: what resolve and the preview take. */
      value: Normalized;
      /** The strict document at the current cv, sentinels kept: what Keep saves (canonicalText), what conform reads. */
      canonical: Json;
      sourceCv: number;
      skipped: Skipped[];
    }
  | { ok: false; code: V3Code; path: string };
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => copyJson(v as Json) as T;

const contracts = new WeakMap<Catalogue, ContractNode>();
const contractOf = (cat: Catalogue): ContractNode => {
  let c = contracts.get(cat);
  if (!c) contracts.set(cat, (c = documentContract(cat)));
  return c;
};

function parse(text: unknown, mode: Mode): Json {
  const r = scanBounded(text, mode === 'proposal' ? 'v3-proposal' : 'v3-document');
  if (!r.ok) throw new Refused(`text:${r.refusal}`, '');
  return r.value;
}

/** The text Keep saves: the canonical document as compact JSON. */
export const canonicalText = (doc: Json): string => JSON.stringify(doc);
/** Its size in UTF-8 bytes (for Keep and the designer's card). The reader refuses a document over
 *  TEXT_LIMITS_V3.document by this measure in both modes (`text:too-big`, path ""). */
export const canonicalSize = (doc: Json): number => new TextEncoder().encode(canonicalText(doc)).length;

/** The migration chain applied to the arrangements (block renames and removals) and the shell (removed regions), then
 *  the current contract's new keys filled with their sentinel and its removed keys dropped. */
export function migrate(doc: Json, fromCv: number, mode: Mode, notes: Skipped[], set: CatalogueSet = SHIPPED): Json {
  let cur = clone(doc) as O;
  for (let cv = fromCv; cv < CURRENT.cv; cv++) {
    const m = set.migrations.find((x) => x.from === cv);
    const from = catalogueAt(set, cv);
    const to = catalogueAt(set, cv + 1);
    if (!m || !from || !to) throw new Refused('version', '/cv');
    const visit = (v: Json, path: string): Json => {
      if (Array.isArray(v)) {
        const out: Json[] = [];
        v.forEach((x, i) => {
          if (isObj(x) && typeof x.block === 'string' && Object.hasOwn(x, 'size')) {
            const id = renamed(m, x.block);
            if (m.removedBlocks.includes(id)) {
              if (mode === 'proposal') throw new Refused('id', `${path}/${i}/block`);
              notes.push({ id, path: `${path}/${i}`, why: 'removed' });
              return;
            }
            out.push({ ...x, block: id });
          } else out.push(visit(x, `${path}/${i}`));
        });
        return out;
      }
      if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, visit(x, `${path}/${key}`)]));
      return v;
    };
    cur = visit(cur, '') as O;
    if (m.removedRegions.length && isObj(cur.layout) && isObj((cur.layout as O).shell)) dropRemovedRegions((cur.layout as O).shell as O, m.removedRegions, mode, notes);
    // Blocks new at cv+1 get FULL's place in the templates the document arranges, so the canonical save (at the
    // current cv, where they are known) still shows them.
    const was = new Set([...blockIds(from)].map((id) => renamed(m, id)).filter((id) => !m.removedBlocks.includes(id)));
    placeNewBlocks(cur, to, was);
    cur.cv = cv + 1;
  }
  const dropped: Skipped[] = [];
  const filled = fillToContract(contractOf(CURRENT), cur, '', dropped) as O;
  if (dropped.length && mode === 'proposal') throw new Refused('id', dropped[0]!.path);
  notes.push(...dropped);
  return filled;
}

/** The one shell fallback is for a region a migration removed. A tier or state whose areas (or a
 *  tier's sticky list) name one: proposal refuses `id` at the first cell; stored mode sets it to "inherit". */
function dropRemovedRegions(shell: O, removed: readonly string[], mode: Mode, notes: Skipped[]): void {
  const scan = (group: 'tiers' | 'states') => {
    const parts = shell[group] as O;
    for (const [name, part] of Object.entries(parts)) {
      if (!isObj(part)) continue;
      const base = `/layout/shell/${group}/${name}`;
      let hit: { id: string; path: string } | null = null;
      if (Array.isArray(part.areas))
        (part.areas as Json[][]).forEach((row, r) => row.forEach((c, i) => void (!hit && removed.includes(c as string) && (hit = { id: c as string, path: `${base}/areas/${r}/${i}` }))));
      if (!hit && Array.isArray(part.sticky)) (part.sticky as Json[]).forEach((c, i) => void (!hit && removed.includes(c as string) && (hit = { id: c as string, path: `${base}/sticky/${i}` })));
      if (!hit) continue;
      const h = hit as { id: string; path: string };
      if (mode === 'proposal') throw new Refused('id', h.path);
      notes.push({ id: h.id, path: base, why: 'removed' });
      parts[name] = 'inherit';
    }
  };
  scan('tiers');
  scan('states');
}

/** Each region's cells form one filled rectangle; rows are equally long. */
export function rectangular(areas: readonly (readonly string[])[]): boolean {
  const w = areas[0]?.length ?? 0;
  if (!w || areas.some((r) => r.length !== w)) return false;
  for (const id of new Set(areas.flat().filter((x) => x !== '.'))) {
    let r0 = Infinity;
    let r1 = -1;
    let c0 = Infinity;
    let c1 = -1;
    let n = 0;
    areas.forEach((row, r) =>
      row.forEach((x, c) => {
        if (x !== id) return;
        r0 = Math.min(r0, r);
        r1 = Math.max(r1, r);
        c0 = Math.min(c0, c);
        c1 = Math.max(c1, c);
        n++;
      }),
    );
    if (n !== (r1 - r0 + 1) * (c1 - c0 + 1)) return false;
  }
  return true;
}

/** The ready-made navs a document's nav "account" may stand for (the account follows FULL or SIMPLE), built once. */
let readyNavs: O[] | null = null;
const READY_NAVS = (): O[] => (readyNavs ??= [(buildFull() as O).nav as O, (buildSimple() as O).nav as O]);
/** The navs a tier must reach the account through: "default" is FULL's; "account" is whichever ready-made nav the
 *  account follows, so every one of them. */
const navsOf = (nav: Json): O[] => (nav === 'account' ? READY_NAVS() : [isObj(nav) ? nav : READY_NAVS()[0]!]);
/** Whether the nav lists the Account destination. */
export const navListsAccount = (nav: O): boolean => (nav.groups as O[]).some((g) => (g.entries as O[]).some((e) => e.id === 'account'));

/** The way back to the account (a person can always reach Account to reset the theme): a tier reaches the account
 *  through `top` with its `account`
 *  zone (AccountMenu, TopBar.tsx:153-154), or through a nav that lists the Account destination AND can be opened: an
 *  inline nav needs `side` placed; the drawer (phone only) needs its opener, the tab bar's More (tabbar "tabs" with
 *  nav.more "drawer", BottomNav.tsx:102). The top bar has no drawer opener (TopBar.tsx:145-157), so no top opener
 *  counts. A nav of "account" must give the way under every ready-made nav. */
export function reachesAccount(tier: O, nav: Json): boolean {
  const cells = (tier.areas as string[][]).flat();
  if (cells.includes('top') && (tier.topbar as string[]).includes('account')) return true;
  if (tier.nav === 'none') return false;
  return navsOf(nav).every((n) => {
    if (!navListsAccount(n)) return false;
    if (tier.navAt === 'inline') return cells.includes('side');
    return tier.tabbar === 'tabs' && n.more === 'drawer';
  });
}

/** Every tier as normalize gives it: tablet and wide follow desktop, desktop and phone FULL's. */
function effectiveTiers(tiers: O): Record<Tier, O> {
  const full = (FULL_SHELL as O).tiers as O;
  const desktop = (isObj(tiers.desktop) ? tiers.desktop : full.desktop) as O;
  return {
    phone: (isObj(tiers.phone) ? tiers.phone : full.phone) as O,
    tablet: (isObj(tiers.tablet) ? tiers.tablet : desktop) as O,
    desktop,
    wide: (isObj(tiers.wide) ? tiers.wide : desktop) as O,
  };
}

/** A grid's own checks: its areas rectangular, as many cols and rows as the areas have, and `main` placed. */
function gridFault(g: O): 'areas' | 'cols' | null {
  const areas = g.areas as string[][];
  if (!rectangular(areas)) return 'areas';
  if ((g.cols as Json[]).length !== areas[0]!.length || (g.rows as Json[]).length !== areas.length) return 'cols';
  return areas.flat().includes('main') ? null : 'areas';
}

/** The product states each state patch is drawn on top of (shellFor applies rail, then focus, then focusPinned). */
const STATE_RUNS: Readonly<Record<(typeof STATE_IDS)[number], readonly ShellState[]>> = {
  rail: [{ rail: true, focus: false, pinned: false }],
  focus: [
    { rail: false, focus: true, pinned: false },
    { rail: true, focus: true, pinned: false },
  ],
  focusPinned: [
    { rail: false, focus: true, pinned: true },
    { rail: true, focus: true, pinned: true },
  ],
};

/** The shell checks. Rectangles, row/column counts and `main` on every tier, and on every tier under every state
 *  patch (the grid the patch draws over that tier, its "inherit" keys the tier's): refused in both modes (`shell`: no
 *  fallback repairs a grid). Account reachability on every tier and on every inline tier with the rail on (the
 *  focus states are exempt: focus has its own exit): proposal refuses `account-reach` at the tier or at the rail
 *  state; stored mode sets that tier (tablet and wide then follow desktop, desktop and phone FULL's) or the rail
 *  state to "inherit" and records it. */
function checkShell(doc: O, mode: Mode, skipped: Skipped[]): void {
  if (!isObj(doc.layout)) return;
  const shell = (doc.layout as O).shell!;
  if (!isObj(shell)) return; // "default" or a shell id: built in
  const tiers = shell.tiers as O;
  for (const t of TIER_IDS) {
    const tier = tiers[t];
    if (!isObj(tier)) continue;
    const p = `/layout/shell/tiers/${t}`;
    const fault = gridFault(tier);
    if (fault) throw new Refused('shell', `${p}/${fault}`);
    if (reachesAccount(tier, doc.nav!)) continue;
    if (mode === 'proposal') throw new Refused('account-reach', p);
    tiers[t] = 'inherit';
    skipped.push({ id: t, path: p, why: 'account-reach' });
  }
  const states = shell.states as O;
  const fullStates = (FULL_SHELL as O).states as O;
  const eff = { tiers: effectiveTiers(tiers) as unknown as O, states: Object.fromEntries(STATE_IDS.map((s) => [s, isObj(states[s]) ? states[s]! : fullStates[s]!])) };
  for (const s of STATE_IDS) {
    if (!isObj(states[s])) continue;
    const p = `/layout/shell/states/${s}`;
    for (const t of TIER_IDS)
      for (const st of STATE_RUNS[s]) {
        if (st.rail && (eff.tiers[t] as O).navAt !== 'inline') continue;
        const fault = gridFault(shellFor(eff, t, st));
        if (fault) throw new Refused('shell', `${p}/${fault}`);
      }
  }
  if (!isObj(states.rail)) return;
  for (const t of TIER_IDS) {
    if ((eff.tiers[t] as O).navAt !== 'inline' || reachesAccount(shellFor(eff, t, { rail: true, focus: false, pinned: false }), doc.nav!)) continue;
    const p = '/layout/shell/states/rail';
    if (mode === 'proposal') throw new Refused('account-reach', p);
    states.rail = 'inherit';
    skipped.push({ id: 'rail', path: p, why: 'account-reach' });
    return;
  }
}

/** Every template arrangement of a page with its address. */
function templates(page: Json, base: string, out: { addr: string; path: string; t: O }[]): void {
  if (!isObj(page)) return;
  for (const [v, screens] of Object.entries(page.views as O)) {
    if (!isObj(screens)) continue;
    for (const [sc, t] of Object.entries(screens)) {
      if (!isObj(t)) continue;
      out.push({ addr: `${v}/${sc}`, path: `${base}/views/${v}/${sc}`, t });
      for (const [n, nt] of Object.entries(t.nested as O)) if (isObj(nt)) out.push({ addr: `${v}/${sc}/${n}`, path: `${base}/views/${v}/${sc}/nested/${n}`, t: nt });
    }
  }
}

/** place: a block outside its `at` and `slots`; duplicate: a block twice in one template arrangement; size: a size
 *  the block does not take. Proposal mode refuses; stored mode drops the placement (size: keeps it at "default") and
 *  records it. */
function checkPlacements(doc: O, cat: Catalogue, mode: Mode, skipped: Skipped[]): void {
  if (!isObj(doc.layout)) return;
  const pages = (doc.layout as O).pages as O;
  for (const id of Object.keys(cat.pages)) {
    const all: { addr: string; path: string; t: O }[] = [];
    templates(pages[id]!, `/layout/pages/${id}`, all);
    for (const { addr, path, t } of all) {
      const seen = new Set<string>();
      for (const [slot, list] of Object.entries(t.slots as O)) {
        const keep: Json[] = [];
        (list as O[]).forEach((pl, i) => {
          const p = `${path}/slots/${slot}/${i}`;
          const b = blockOf(cat, pl.block as string);
          let why: 'place' | 'duplicate' | 'size' | null = null;
          if (!b || !b.at.includes(addr) || !b.slots.includes(slot)) why = 'place';
          else if (seen.has(b.id)) why = 'duplicate';
          else if (pl.size !== 'default' && !(b.sizes as readonly string[]).includes(pl.size as string)) why = 'size';
          if (why) {
            if (mode === 'proposal') throw new Refused(why, why === 'size' ? `${p}/size` : `${p}/block`);
            skipped.push({ id: pl.block as string, path: why === 'size' ? `${p}/size` : p, why });
            // A size the block no longer takes (a later catalogue narrowed its sizes): the block's own size.
            if (why === 'size') {
              seen.add(b!.id);
              keep.push({ ...pl, size: 'default' });
            }
            return;
          }
          seen.add(b!.id);
          keep.push(pl);
        });
        (t.slots as O)[slot] = keep;
      }
    }
  }
}

/** The document path of a template address ("<view>/<screen>[/<nest>]") of a page. */
const templatePath = (page: string, addr: string): string => {
  const [v, s, n] = addr.split('/');
  return `/layout/pages/${page}/views/${v}/${s}${n ? `/nested/${n}` : ''}`;
};

/** Required blocks (BlockSpec.required: every page header; Home's loading, error, setup-error and empty-realm states,
 *  held setup and setup panel; a program's wait and problem lines; a computer's lifecycle notice: error visibility and
 *  the page's h1, not layout policing) may be moved to another of their slots and resized, never left out of a template
 *  arrangement the document writes out at one of their addresses ("default" there is FULL's, which holds them).
 *  Proposal mode refuses `required` at the template's default slot; stored mode puts the block back at FULL's place
 *  (FULL's slot and index there) and records the skip. Runs after checkPlacements, so a misplaced required block
 *  dropped in stored mode comes back at its FULL place. */
function checkRequired(doc: O, cat: Catalogue, mode: Mode, skipped: Skipped[]): void {
  if (!isObj(doc.layout)) return;
  const pages = (doc.layout as O).pages as O;
  const full = fullPages(cat);
  for (const b of requiredBlocks(cat))
    for (const addr of b.at) {
      const t = templateAt(pages[b.page]!, addr);
      if (!t) continue;
      if (Object.values(t.slots as O).some((l) => (l as O[]).some((x) => x.block === b.id))) continue;
      const ft = templateAt(full[b.page]!, addr)!;
      const [slot, list] = Object.entries(ft.slots as O).find(([, l]) => (l as O[]).some((x) => x.block === b.id))!;
      const path = `${templatePath(b.page, addr)}/slots/${slot}`;
      if (mode === 'proposal') throw new Refused('required', path);
      const into = (t.slots as O)[slot] as Json[];
      const i = (list as O[]).findIndex((x) => x.block === b.id);
      into.splice(Math.min(i, into.length), 0, { block: b.id, size: 'default', params: 'default' });
      skipped.push({ id: b.id, path, why: 'required' });
    }
}

function strict(text: unknown, mode: Mode, ready: boolean, set: CatalogueSet): { doc: O; cv: number; skipped: Skipped[] } {
  const raw = parse(text, mode);
  if (!isObj(raw)) throw new Refused('shape', '');
  if (raw.v !== THEME_VERSION) throw new Refused('version', '/v');
  const cv = raw.cv;
  const src = typeof cv === 'number' ? catalogueAt(set, cv) : undefined;
  if (typeof cv !== 'number' || !src) throw new Refused('version', '/cv');
  if (ready) for (const key of ['look', 'nav', 'layout']) if (raw[key] === 'account') throw new Refused('account-word', `/${key}`);
  const skipped: Skipped[] = [];
  const checked = walkRoot(contractOf(src), raw, { mode, skipped, knownBlocks: blockIds(src) });
  const migrated = migrate(checked, cv, mode, skipped, set);
  const doc = walkRoot(contractOf(CURRENT), migrated, { mode, skipped, knownBlocks: blockIds(CURRENT) }) as O;
  checkShell(doc, mode, skipped);
  checkPlacements(doc, CURRENT, mode, skipped);
  checkRequired(doc, CURRENT, mode, skipped);
  if (canonicalSize(doc) > TEXT_LIMITS_V3.document) throw new Refused('text:too-big', '');
  return { doc, cv, skipped };
}

function entry(text: unknown, mode: Mode, ready: boolean, set: CatalogueSet): ReadV3 {
  try {
    const { doc, cv, skipped } = strict(text, mode, ready, set);
    return { ok: true, value: normalize(doc, cv, set), canonical: doc, sourceCv: cv, skipped };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, code: e.code, path: e.path };
    throw e;
  }
}

// `set`: the catalogue versions read (SHIPPED; the tests pass an older fixture version through it).
/** Designer output: steps 1-6, unknown ids refused (`id` + path). */
export const readProposal = (text: unknown, set: CatalogueSet = SHIPPED): ReadV3 => entry(text, 'proposal', false, set);
/** Saved themes: steps 1-6, unknown ids skipped (`skipped`). */
export const readStored = (text: unknown, set: CatalogueSet = SHIPPED): ReadV3 => entry(text, 'stored', false, set);
/** A ready-made document (FULL, SIMPLE, a golden): proposal strictness, and "account" refused (code `account-word`). */
export const readReadyMade = (text: unknown, set: CatalogueSet = SHIPPED): ReadV3 => entry(text, 'proposal', true, set);

// ---------------------------------------------------------------- normalize (step 6)
/** Structural "default" from FULL (a leaf "default" stays: the template's own value), shell ids to their grids, tiers
 *  that inherit (tablet, wide <- desktop; desktop, phone <- FULL's), states that inherit from FULL's, and FULL
 *  placement for blocks new since the document's cv ("known at cv" uses the migrated ids, so a block the
 *  document left out stays hidden after a rename). "account" is never expanded here (resolve does it). */
export function normalize(doc: Json, sourceCv: number, set: CatalogueSet = SHIPPED): Normalized {
  const full = buildFull(CURRENT) as O;
  const d = clone(doc) as O;
  if (d.nav === 'default') d.nav = clone(full.nav!);
  if (d.layout === 'default') d.layout = clone(full.layout!);
  if (!isObj(d.layout)) return d;
  const L = d.layout;
  const fl = full.layout as O;
  L.shell = L.shell === 'default' ? clone(FULL_SHELL) : typeof L.shell === 'string' ? clone(BUILTIN_SHELLS[L.shell]!) : L.shell!;
  const tiers = (L.shell as O).tiers as O;
  const fullTiers = (FULL_SHELL as O).tiers as O;
  if (tiers.desktop === 'inherit') tiers.desktop = clone(fullTiers.desktop!);
  if (tiers.tablet === 'inherit') tiers.tablet = clone(tiers.desktop!);
  if (tiers.wide === 'inherit') tiers.wide = clone(tiers.desktop!);
  if (tiers.phone === 'inherit') tiers.phone = clone(fullTiers.phone!);
  const states = (L.shell as O).states as O;
  const fullStates = (FULL_SHELL as O).states as O;
  for (const s of Object.keys(states)) if (states[s] === 'inherit') states[s] = clone(fullStates[s]!);
  if (L.tokens === 'default') L.tokens = clone(FULL_TOKENS);
  const pages = L.pages as O;
  const fullArr = fl.pages as O;
  for (const [p, arr] of Object.entries(pages)) {
    if (arr === 'default') {
      pages[p] = clone(fullArr[p]!);
      continue;
    }
    if (!isObj(arr)) continue;
    const fa = fullArr[p] as O;
    if (arr.view === 'default') arr.view = fa.view!;
    const views = arr.views as O;
    for (const [v, screens] of Object.entries(views)) {
      const fv = (fa.views as O)[v] as O;
      if (screens === 'default') {
        views[v] = clone(fv);
        continue;
      }
      for (const [sc, t] of Object.entries(screens as O)) {
        if (t === 'default') (screens as O)[sc] = clone(fv[sc]!);
        else if (isObj(t)) {
          const nested = t.nested as O;
          for (const [n, nt] of Object.entries(nested)) if (nt === 'default') nested[n] = clone(((fv[sc] as O).nested as O)[n]!);
        }
      }
    }
  }
  // A canonical document already holds them (migrate placed them); kept for a document handed in at an older cv's
  // block set. Idempotent.
  placeNewBlocks(d, CURRENT, knownBlocksAsCurrent(sourceCv, set));
  return d;
}

/** The template arrangement at "<view>/<screen>[/<nest>]" of a page arrangement, if the document writes one out. */
function templateAt(page: Json, addr: string): O | null {
  if (!isObj(page) || !isObj(page.views)) return null;
  const [v, s, n] = addr.split('/');
  const screens = (page.views as O)[v!];
  if (!isObj(screens)) return null;
  let t = screens[s!];
  if (!isObj(t)) return null;
  if (n) t = (t.nested as O)[n];
  return isObj(t) ? t : null;
}

/** Give every block of `cat` outside `known` FULL's place (its default address and slot, at FULL's index) in the
 *  template arrangements the document writes out; a "default" one is FULL's already. */
function placeNewBlocks(doc: O, cat: Catalogue, known: ReadonlySet<string>): void {
  if (!isObj(doc.layout) || !isObj((doc.layout as O).pages)) return;
  const pages = (doc.layout as O).pages as O;
  const full = fullPages(cat);
  for (const b of Object.values(cat.blocksByPage).flat()) {
    if (known.has(b.id)) continue;
    const t = templateAt(pages[b.page]!, b.defaultAt);
    const ft = templateAt(full[b.page]!, b.defaultAt);
    if (!t || !ft) continue;
    const slot = (t.slots as O)[b.defaultSlot];
    if (!Array.isArray(slot) || slot.some((x) => isObj(x) && x.block === b.id)) continue;
    const i = ((ft.slots as O)[b.defaultSlot] as O[]).findIndex((x) => x.block === b.id);
    slot.splice(Math.min(i < 0 ? slot.length : i, slot.length), 0, { block: b.id, size: 'default', params: 'default' });
  }
}

// ---------------------------------------------------------------- resolve (step 7)
export interface Served {
  /** Pages this load serves (an unserved page's arrangement is a conform note, never drawn). */
  pages: ReadonlySet<string>;
  destinations: ReadonlySet<string>;
  blocks: ReadonlySet<string>;
}
export interface Personal {
  sidebarW?: number;
  density?: 'normal' | 'compact';
}
export type Tier = (typeof TIER_IDS)[number];
export interface ShellState {
  rail: boolean;
  focus: boolean;
  pinned: boolean;
}

/** One tier's grid under the product state, in precedence order: the tier's own grid, then the rail patch (only with
 *  navAt inline; FULL has none: {runtime: sidebar} narrows itself), then focus over all, then focusPinned over focus. */
export function shellFor(shell: O, tier: Tier, st: ShellState): O {
  const t = clone((shell.tiers as O)[tier] as O);
  const apply = (patch: Json) => {
    if (!isObj(patch)) return;
    for (const key of ['areas', 'cols', 'rows'] as const) if (patch[key] !== 'inherit') t[key] = clone(patch[key]!);
  };
  const states = shell.states as O;
  if (st.rail && t.navAt === 'inline') apply(states.rail!);
  if (st.focus) {
    apply(states.focus!);
    if (st.pinned) apply(states.focusPinned!);
  }
  return t;
}

/** Pure; 6 arguments. "account" is expanded here, and only here, from the ready-made document. A nav
 *  group's `heading` is null for the generic group (label "default": no heading). */
export function resolve(normalized: Normalized, ready: Normalized, served: Served, catalogue: Catalogue, tier: Tier, personal: Personal) {
  const look = normalized.look === 'account' ? ready.look! : normalized.look!;
  const navSrc = (normalized.nav === 'account' ? ready.nav : normalized.nav) as O;
  const layout = (normalized.layout === 'account' ? ready.layout : normalized.layout) as O;
  const groups = (navSrc.groups as O[])
    .map((g) => ({ ...g, heading: g.label === 'default' ? null : g.label!, entries: (g.entries as O[]).filter((e) => served.destinations.has(e.id as string)) }))
    .filter((g) => g.entries.length > 0);
  const tabs = (navSrc.tabs as string[]).filter((t) => served.destinations.has(t));
  const tokens = { ...(layout.tokens as O), ...(personal.sidebarW !== undefined ? { 'sidebar-w': personal.sidebarW } : {}) };
  const strip = (v: Json): Json => {
    if (Array.isArray(v)) return v.filter((x) => !(isObj(x) && typeof x.block === 'string' && 'size' in x && !served.blocks.has(x.block))).map(strip);
    if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, strip(x)]));
    return v;
  };
  const shell = clone(layout.shell as O);
  const pages = strip(layout.pages!) as O;
  // The pages that draw exactly FULL's arrangement here (FULL's with the same blocks left out): a page hook hands
  // those pages nothing, so they draw as without a theme (Home keeps its own card order there).
  const fullHere = strip(fullPages(catalogue)) as O;
  const asFull = Object.keys(pages).filter((p) => sameJson(pages[p]!, fullHere[p]!));
  return {
    cv: catalogue.cv,
    look: clone(look),
    nav: clone({ ...navSrc, groups, tabs } as O),
    shell,
    tier: (shell.tiers as O)[tier] as O,
    tokens,
    density: personal.density ?? (layout.density as string),
    pages,
    asFull,
  };
}

/** Deep equality of two JSON values, key order aside. */
export function sameJson(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameJson(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && sameJson(a[k], b[k]));
  }
  return false;
}

/** The designer's single gate: readProposal + resolve (normalize and `ready` cannot be skipped). */
export function preview(text: string, ready: Normalized, served: Served, tier: Tier, personal: Personal) {
  const r = readProposal(text);
  if (!r.ok) return r;
  return { ok: true as const, resolved: resolve(r.value, ready, served, CURRENT, tier, personal) };
}

// ---------------------------------------------------------------- conform (notes, never a gate)
/** The conform notes, closed (meanings at conform below; the card words its line per code from its own strings).
 *  Notes are never refusals; the reader's refusal codes (walk.ts V3_CODES) are a separate set. */
export const CONFORM_CODES = ['unserved-page', 'unserved-entry', 'unserved-block', 'empty-nav', 'empty-page'] as const;
export type ConformCode = (typeof CONFORM_CODES)[number];
export interface ConformNote {
  code: ConformCode;
  path: string;
}

/** conform(doc, served): notes on what this load would not draw of what the document SAYS (shown on
 *  the card, never a refusal, never a repair). `doc` is a read's `canonical` (current cv, sentinels kept); a
 *  sentinel ("default", "account") says nothing, so it gets no note.
 *    unserved-page   a page the document arranges that this load does not serve;
 *    unserved-entry  a nav entry or tab whose destination is not served;
 *    unserved-block  a block the document places that is not served;
 *    empty-nav       the document's nav has no served entry left;
 *    empty-page      a served page the document arranges where no served block is left and no hand-written screen
 *                    draws (FULL's placement counts for the parts the document leaves at "default"). */
export function conform(doc: Json, served: Served): ConformNote[] {
  const notes: ConformNote[] = [];
  if (!isObj(doc)) return notes;
  const nav = doc.nav;
  if (isObj(nav)) {
    let left = 0;
    (nav.groups as O[]).forEach((g, gi) =>
      (g.entries as O[]).forEach((e, ei) => {
        if (served.destinations.has(e.id as string)) left++;
        else notes.push({ code: 'unserved-entry', path: `/nav/groups/${gi}/entries/${ei}` });
      }),
    );
    (nav.tabs as string[]).forEach((t, i) => void (!served.destinations.has(t) && notes.push({ code: 'unserved-entry', path: `/nav/tabs/${i}` })));
    if (left === 0) notes.push({ code: 'empty-nav', path: '/nav' });
  }
  if (!isObj(doc.layout)) return notes;
  const pages = (doc.layout as O).pages as O;
  const normalPages = ((normalize(doc, CURRENT.cv).layout as O).pages as O) ?? {};
  for (const [p, arr] of Object.entries(pages)) {
    if (arr === 'default') continue;
    const base = `/layout/pages/${p}`;
    if (!served.pages.has(p)) {
      notes.push({ code: 'unserved-page', path: base });
      continue;
    }
    const placed = (v: Json, path: string, onBlock: (id: string, path: string) => void): void => {
      if (Array.isArray(v)) v.forEach((x, i) => placed(x, `${path}/${i}`, onBlock));
      else if (isObj(v)) {
        if (typeof v.block === 'string' && 'size' in v) onBlock(v.block, path);
        else for (const [key, x] of Object.entries(v)) placed(x, `${path}/${key}`, onBlock);
      }
    };
    placed(arr, base, (id, path) => void (!served.blocks.has(id) && notes.push({ code: 'unserved-block', path })));
    const spec = PAGE_SPECS[p];
    const hand = !!spec && Object.values(spec.views).some((screens) => Object.values(screens).some((s) => s.template === 'hand'));
    let left = 0;
    placed(normalPages[p]!, base, (id) => void (served.blocks.has(id) && left++));
    if (!hand && left === 0) notes.push({ code: 'empty-page', path: base });
  }
  return notes;
}
