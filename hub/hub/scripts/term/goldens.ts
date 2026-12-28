// Page goldens: the acceptance run of every page. Cases come from the shared manifests the web uses: every fixture state
// of the page's fixtures.ts (the `fx` names) and every shot of its shots.ts that needs no web action (a state and/or a
// path such as `?sel=...`), each drawn headless at 80x24 and 120x40 and compared to plain-text frames kept beside it:
//
//   src/pages/<id>/term-golden/<case>.80x24.txt, <case>.120x40.txt   the frames (trailing spaces trimmed)
//   src/pages/<id>/term-golden/allowance.json                        the page's reviewed, shrink-only debt
//
// READ-ONLY unless --update (the only command that writes). Without it, each of these FAILS:
//   a missing golden or allowance file, a changed frame, a frame for a case that no longer exists, a render that did not
//   settle before its deadline, a crash or error screen, and anything beyond the allowance: placeholder components
//   drawn, holes touched, strict-global traps, refused element members, unsupported raw-HTML events, console errors,
//   and the count of untranslatable classes, and the kit table check on every frame (table-gate.ts: list `tableFaults`,
//   rows `<cols>x<rows>|<kind>`; a row that no longer happens fails too). --update writes missing/changed frames and SHRINKS the allowance (what is
//   gone is dropped); it never adds to an existing allowance (a reviewed hand edit is the only way, and it shows in the
//   diff). A first allowance is written by --update only.
// Frames are drawn on a frozen clock (clock.ts); every message is passed through safeDiagnostic (prim/safe.ts).
import './netns-first'; // the OS boundary before anything else (netns.term.test.ts 'every entry')
import { installGroupReaper, spawnGroup, stopGroup } from './child-group';
import { LOCKFILES, globalChangeWhy, hashGlobalInputs } from './global-inputs';
import { frameRefusal, REVEAL_CASES, secretToolsFor, type SecretTools } from './golden-guard';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HUB, SRC, existingSibling, stemOf } from './resolve';
import { FIXTURE_WEB_ORIGIN } from './fixture-origin';
import type * as SafeMod from '../../src/term/prim/safe';
import type * as TableCheckMod from '../../src/term/prim/TableCheck';
import type * as LayoutcheckMod from '../../src/term/prim/layoutcheck';
import type * as DomMod from '../../src/term/jsx/dom';
import type * as SemanticsMod from '../../src/term/prim/semantics';
import type * as FixturesMod from '../../src/app/fixtures';

const FIXTURE_HOST = new URL(FIXTURE_WEB_ORIGIN).host;
/** The sidebar's own last row (src/term/shell/Sidebar.tsx): the web Hub's address, drawn by the shell on every frame with
 *  a sidebar. It is not a hand-off's link form, so it never decides the `-no-origin` case: a row that starts with the
 *  fixture host and runs to the sidebar's rule is left out of that check. */
const SHELL_ADDRESS_ROW = new RegExp(`^${FIXTURE_HOST.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\S*\\s*│`);
/** Whether a frame shows the fixture origin anywhere but the sidebar's address row (a hand-off's link form). */
export const handoffShown = (frame: string): boolean => frame.split('\n').some((l) => l.replace(SHELL_ADDRESS_ROW, '').includes(FIXTURE_HOST));
import { ACT_WARNING, type PageSession } from './render';
import { tableProblems, type TableHit } from './table-gate';
import { holdFixtureClock } from './clock';
import { actionNoop, awaitText, debtListed, waitShown, WAIT_SIZE, waitTextProblems, type WaitDebt, type WaitHit } from './wait-text';
import { replay, replayEnvOf, shotSteps, staticSkip, type ReplayStep } from './shot-replay';
import { crashShown } from './crash-shown';
import { sameAsDefault, sameAsDefaultProblems } from './same-as-default';
import { casesOfPart, joinParts, parsePart, type CaseSeen, type PageDrawn, type Part, type SeenProblem } from './goldens-parts';
import type * as BootMod from '../../src/term/app/boot';
import { closureOf as importClosure } from './static-imports';

export const SIZES: ReadonlyArray<readonly [number, number]> = [[80, 24], [120, 40]];
/** A larger terminal, for a page's wide cases only (its default state and main states, `wide` on the case): stored
 *  frames like SIZES (not just by looks). */
export const WIDE_SIZE = [200, 50] as const;
/** Wider still, layout only: the layout and table gates judge the frame, nothing is stored (no golden file). */
export const LAYOUT_SIZE = [240, 67] as const;
/** The sizes a case is drawn at: SIZES; a wide case also WIDE_SIZE (stored) and LAYOUT_SIZE (judged, never stored). */
export const sizesOf = (c: Pick<Case, 'wide'>): ReadonlyArray<readonly [number, number]> => (c.wide ? [...SIZES, WIDE_SIZE, LAYOUT_SIZE] : SIZES);
const layoutOnly = (cols: number, rows: number): boolean => cols === LAYOUT_SIZE[0] && rows === LAYOUT_SIZE[1];
export const GOLDEN_DIR = 'term-golden';

export interface Problem { file: string; rule: string; message: string; fix: string }
export type ListKey = 'crashes' | 'placeholders' | 'holes' | 'traps' | 'domRefused' | 'domUnsupported' | 'consoleErrors' | 'tableFaults';
const LISTS: readonly ListKey[] = ['crashes', 'placeholders', 'holes', 'traps', 'domRefused', 'domUnsupported', 'consoleErrors', 'tableFaults'];
export type Allowance = { _doc?: string; untranslatable: number; /** Shots whose waitForText the frame lacks (wait-text.ts), owned rows. */ waitTextDebt?: WaitDebt[];
  /** States that draw the page's default screen (same-as-default.ts), reviewed rows. */ sameAsDefault?: string[] } & Record<ListKey, string[]>;
export interface Case { name: string; fx: string | null; path?: string;
  /** The world the case opens in when it is not the one the fixtures boot (a shot's `realm` / `computer: false`, a
   *  state's `stateOpens`): 'all' or a realm id; false = no current computer. */ realm?: string; computer?: false;
  /** A fixture state of the page (not a shot): judged by same-as-default.ts. */ state?: true; /** The case opens scrolled on purpose (a shot's `scrolled: true`, e.g. a deep link to an anchor). */ scrolled?: boolean;
  /** null: the host gives no web origin (an added `-no-origin` case); absent: FIXTURE_WEB_ORIGIN. */ webOrigin?: null;
  /** A deliberate loading state (the page's fixtures.ts `loadingStates`): drawn after a short deadline, never settles. */ loading?: boolean;
  /** Also drawn at WIDE_SIZE (stored) and LAYOUT_SIZE (layout only): the page's default state and its main states. */ wide?: boolean;
  /** A shot's waitForText: the frame at WAIT_SIZE must show it (wait-text.ts); an acting shot's frame BEFORE its steps. */ waitForText?: string;
  /** An acting shot that expects its steps to change nothing (else `shot-action-noop`). */ noChange?: boolean;
  /** A shot's web action after load (click, keys, act), replayed on the semantics tree before the frame (shot-replay.ts). */ steps?: ReplayStep[] }
export interface PageResult { page: string; states: string[]; cases: string[]; crashes: Record<string, string>; frames: number; changed: number; problems: Problem[]; zeroPlaceholders: boolean; placeholders: string[]; ms: number;
  /** Layout faults by kind over every case and size (overdraw, cut, text-cut, offscreen, top-row). */
  layout: Record<string, number>;
  /** Time split summed over every draw: fixture boot, mount, settle loop, and settle frames rendered. */
  timing?: { boot: number; mount: number; settle: number; settleFrames: number };
  /** Every hub/src module this page's run loaded (relative to hub/): the --affected closure. */
  closure?: string[];
  /** Table faults seen (`<cols>x<rows>|<kind>`, table-gate.ts): what `table-gate.ts --seed` writes. */
  tableSeen?: string[];
  /** Shot cases not drawn, with why: an action the terminal cannot replay (shot-replay.ts), found when the cases are
   *  read or when a replay finds no target. Never drawn without the action, never a golden. */
  skipped?: Record<string, string>;
  /** Every frame file this run had to judge (`<case>.<cols>x<rows>.txt`: each case at each stored size, skipped shots
   *  left out): what an identity copy (--frames-out) must hold, less `unstored`. */
  frameFiles: string[];
  /** Frame files of `frameFiles` this run wrote no identity copy of, with why: `reveal` (a reveal case shows its
   *  secret on purpose: never on disk), `secret` (a frame showing a fixture secret), `wait-text` (the shot's text
   *  never came: the frame is some other screen). Only `reveal` is an omission a clean run has. */
  unstored: Record<string, string> }

const DOC = 'The terminal page\'s known gaps, which may only shrink: `bun scripts/term/check.ts --page <id> --update` drops what is gone and never adds. Fix the cause instead of listing it.';

export const goldenDir = (page: string): string => path.join(SRC, 'pages', page, GOLDEN_DIR);
const rel = (f: string): string => path.relative(HUB, f);
const normal = (frame: string): string => frame.split('\n').map((l) => l.trimEnd()).join('\n').trimEnd() + '\n';
const fileSafe = (s: string): string => s.replace(/[^a-zA-Z0-9._-]/g, '_');
let diag: (t: unknown, n?: number) => string = (t) => String(t);
/** Error text as a stable allowance key: digits and hex ids masked, one line, bounded. */
const keyOf = (m: string): string => diag(m, 160).split('\n')[0]!.replace(/\b[0-9a-f]{8,}\b/gi, '<id>').replace(/\d+/g, '0');

async function boot(): Promise<void> {
  (await import('./loader')).installTermLoader({ flavour: 'dev', fixtures: true });
  await import(path.join(SRC, 'term/env/preinstall.ts'));
  diag = ((await import(path.join(SRC, 'term/prim/safe.ts'))) as typeof SafeMod).safeDiagnostic;
}

/** The fixture states of a page: its default first, then the rest in declaration order. */
export async function statesOf(page: string): Promise<string[]> {
  await boot();
  const fx = await import(path.join(SRC, 'app/fixtures.ts')) as typeof FixturesMod;
  const f = (await fx.loadFixtures(page)) as unknown as { default: string; states: Record<string, unknown> } | null;
  if (!f) return ['default'];
  return [f.default, ...Object.keys(f.states).filter((s) => s !== f.default)];
}

/** Every case of a page: its fixture states, then the shots of its shots.ts that need no web action. */
/** Fixture states a page declares as deliberately loading for ever (`export const loadingStates = ['loading']` in its
 *  fixtures.ts): the gate draws them after LOADING_MS and does not fail them as unsettled; one that settles fails. */
export async function loadingStatesOf(page: string): Promise<string[]> {
  const f = path.join(SRC, 'pages', page, 'fixtures.ts');
  if (!fs.existsSync(f)) return [];
  const m = (await import(f)) as { loadingStates?: unknown };
  return Array.isArray(m.loadingStates) ? m.loadingStates.filter((x): x is string => typeof x === 'string') : [];
}
const LOADING_MS = 3000;
/** A page's main states, drawn wide too (fixtures.ts `wideStates`, optional). Without it: the dense list states
 *  `many` and `long` where the page has them. The default state is always wide. */
export async function wideStatesOf(page: string): Promise<string[] | null> {
  const f = path.join(SRC, 'pages', page, 'fixtures.ts');
  if (!fs.existsSync(f)) return null;
  const m = (await import(f)) as { wideStates?: unknown };
  return Array.isArray(m.wideStates) ? m.wideStates.filter((x): x is string => typeof x === 'string') : null;
}
const DEFAULT_WIDE = ['many', 'long'];

export async function casesOf(page: string, skipped?: Record<string, string>): Promise<Case[]> {
  const states = await statesOf(page);
  const loading = new Set(await loadingStatesOf(page));
  const wide = new Set([states[0]!, ...((await wideStatesOf(page)) ?? DEFAULT_WIDE)]);
  const cases: Case[] = states.map((s) => ({ name: s, fx: s === 'default' ? null : s, state: true as const, ...(loading.has(s) ? { loading: true } : {}), ...(wide.has(s) && !loading.has(s) ? { wide: true } : {}) }));
  const shotsFile = path.join(SRC, 'pages', page, 'shots.ts');
  const shots = fs.existsSync(shotsFile) ? ((await import(shotsFile)) as { default: ShotLike[] }).default : [];
  // Where each state is seen: the page's own `stateOpens`, else the world of its state-only shot.
  const own = (await stateOpensOf(page)) ?? {};
  const fromShots = shotWorlds(shots, states[0]!);
  if (!shots.length && !Object.keys(own).length) return cases;
  const pagePath = ((await import(path.join(SRC, 'pages', page, 'page.ts'))) as { default: { path: string } }).default.path;
  const taken = new Set<string>();
  for (const c of cases) {
    if (c.name === states[0]) continue;
    const at: StateOpen | undefined = own[c.name] ?? fromShots[c.name];
    if (!at) continue;
    if (!own[c.name]) taken.add(fromShots[c.name]!.shot);
    if (at.path) c.path = pagePath + at.path;
    if (at.realm) c.realm = at.realm;
    if (at.computer === false) c.computer = false;
    // A state on a screen behind the page's own lazy view (a Suspense the router does not count): its text says when
    // the screen is drawn, as a shot's waitForText (wait-text.ts), so the frame is never the view's fallback.
    if (own[c.name]?.waitForText) c.waitForText = own[c.name]!.waitForText;
  }
  for (const s of shots) {
    // A state-only shot whose world its state case took is that state case: not drawn twice.
    if (taken.has(s.name)) continue;
    const c = shotCase(s, pagePath);
    if (c) { cases.push(c); continue; }
    const why = shotSkip(s);
    if (why && skipped) skipped['shot-' + s.name] = why;
  }
  return cases;
}

/** Where a fixture state is seen when that is not the page's first screen in the world the fixtures boot. */
export interface StateOpen { /** Appended to the page path, as a shot's `path`: '/projects', '?sel=item-02'. */ path?: string; /** 'all' or a realm id of the fixture world. */ realm?: string; /** false: no current computer. */ computer?: false; /** Text the state's screen shows once drawn: waited for, as a shot's. */ waitForText?: string }
/** A page's `stateOpens` (fixtures.ts, optional): state name to where it is seen. */
export async function stateOpensOf(page: string): Promise<Record<string, StateOpen> | null> {
  const f = path.join(SRC, 'pages', page, 'fixtures.ts');
  if (!fs.existsSync(f)) return null;
  const m = (await import(f)) as { stateOpens?: unknown };
  return m.stateOpens && typeof m.stateOpens === 'object' ? (m.stateOpens as Record<string, StateOpen>) : null;
}
/** A shot that only names a world (a `realm` and/or `computer: false`; no path, no action). */
const worldOnly = (s: ShotLike): boolean => (!!s.realm || s.computer === false) && !s.path && shotSteps(s).length === 0;
/**
 * The world of each state's state-only shot (the first one that names the state): the state case opens there, as the
 * web shot does. A world-only shot of the default state, or a second one of a state, stays a shot case of its own.
 */
export function shotWorlds(shots: readonly ShotLike[], defaultState: string): Record<string, StateOpen & { shot: string }> {
  const out: Record<string, StateOpen & { shot: string }> = {};
  for (const s of shots) {
    if (!worldOnly(s) || langSkip(s) || !s.state || s.state === defaultState || out[s.state]) continue;
    out[s.state] = { ...(s.realm ? { realm: s.realm } : {}), ...(s.computer === false ? { computer: false as const } : {}), shot: s.name };
  }
  return out;
}
/** The render option that boots a case's world (render.ts `afterBoot`): nothing for the world the fixtures boot. */
export function worldBoot(c: Pick<Case, 'realm' | 'computer'>): { afterBoot?: () => Promise<void> } {
  if (!c.realm && c.computer !== false) return {};
  return { afterBoot: async () => {
    const b = (await import(path.join(SRC, 'term/app/boot.ts'))) as typeof BootMod;
    await b.rebootTermFixtures({ ...(c.realm ? { realm: c.realm } : {}), ...(c.computer === false ? { computer: false as const } : {}) });
  } };
}

/** A crash's allowance key: its case and its (redacted, digit-folded) message. */
export const crashKey = (caseName: string, message: string): string => `${caseName} — ${message}`;
/** Whether `key` is allowed by `allowed`: the same key, or a bare case name stored before the key rule. */
export function crashAllowed(allowed: readonly string[], key: string): boolean {
  return allowed.some((a) => a === key || (!a.includes(' — ') && key.startsWith(a + ' — ')));
}

/** The fields of a shot (src/app/shots.types.ts) the gate reads. */
/** A case whose first frame may show a scroll box off its top on purpose: it declares `scrolled`, a
 *  replayed action ran (a click or keys, and the wheel that brings their target into view), or it opens a deep link to
 *  one item (`sel=` in the query: the list scrolls to it). With none of these a page opens at the top (`scrolled-open`). */
export const opensScrolledOnPurpose = (c: { scrolled?: boolean; steps?: readonly unknown[]; path?: string }): boolean =>
  !!c.scrolled || !!c.steps?.length || /[?&]sel=/.test(c.path ?? '');
export interface ShotLike { name: string; state?: string; path?: string; act?: readonly unknown[]; click?: string; keys?: readonly string[]; realm?: string; computer?: false; scrolled?: boolean; waitForText?: string; noChange?: boolean; lang?: string }

/** Why a shot in another language is no case: the terminal Hub is in English only (kit/chooseLanguage.term.ts), so its
 *  frame would be the English shot again under the language's name. Null for an English shot. */
export function langSkip(s: Pick<ShotLike, 'lang'>): string | null {
  return s.lang && s.lang !== 'en' ? `lang ${JSON.stringify(s.lang)}: the terminal Hub is in English only, so this frame would be the English shot again` : null;
}

/**
 * A shot's golden case, or null when the terminal gate cannot draw what the shot names:
 *   - `act`, `click` or `keys`: a web action after load (Playwright selectors and key names). Replayed on the semantics
 *     tree (shot-replay.ts, `steps`) so the frame is the page AFTER the action; an action with no terminal mapping (css=,
 *     xpath=, hover, a Meta key) is no case (shotSkip says why). Never drawn without its action: that frame was the page
 *     BEFORE the action under the action's name (ai shot-impact stored the picker).
 *   - `realm`, `computer: false`: another world than the fixtures boot. The case carries it and the render boots it
 *     (`worldBoot`). A shot that names only a world and a state is that STATE's case (casesOf, `shotWorlds`).
 *   - no `path`, no action and no world: a state-only shot is a state case already (an acting shot opens the page's
 *     own path).
 * `waitForText` alone is drawn (the gate's settle waits for the page) and its frame must show that text (wait-text.ts).
 * On an acting shot it is judged on the frame BEFORE the replayed action, as the web runner does (shots.spec.ts waits
 * for the text, then acts): the text names the screen the action starts from. Judged after the action, it would
 * fail correct frames whose action leaves that screen (account: "Save name" is the button pressed).
 * The frame after the action must differ from the one before it (`shot-action-noop`), unless the shot says `noChange`.
 * A shot in another language (`lang`) is no case (langSkip says why).
 */
export function shotCase(s: ShotLike, pagePath: string): Case | null {
  if (langSkip(s)) return null;
  const wait = s.waitForText ? { waitForText: s.waitForText } : {};
  const world = { ...(s.realm ? { realm: s.realm } : {}), ...(s.computer === false ? { computer: false as const } : {}) };
  const steps = shotSteps(s);
  if (steps.length) {
    if (staticSkip(steps)) return null;
    return { name: 'shot-' + s.name, fx: s.state ?? null, path: pagePath + (s.path ?? ''), ...world, steps, ...(s.scrolled ? { scrolled: true } : {}), ...(s.noChange ? { noChange: true } : {}), ...wait };
  }
  if (!s.path && !worldOnly(s)) return null;
  return { name: 'shot-' + s.name, fx: s.state ?? null, path: pagePath + (s.path ?? ''), ...world, ...(s.scrolled ? { scrolled: true } : {}), ...wait };
}

/** Why a shot is no case: another language (langSkip), or an ACTING shot whose action the terminal cannot replay; else
 *  null. A shot with no action that is no case (a state-only shot) is no skip: its state is drawn as a state case. */
export function shotSkip(s: ShotLike): string | null {
  const lang = langSkip(s);
  if (lang) return lang;
  const steps = shotSteps(s);
  if (!steps.length) return null;
  return staticSkip(steps);
}

function readAllowance(page: string, dir = goldenDir(page)): Allowance | null {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(dir, 'allowance.json'), 'utf8')) as Partial<Allowance>;
    for (const k of LISTS) a[k] ??= [];
    a.untranslatable ??= 0;
    return a as Allowance;
  } catch { return null; }
}
function writeAllowance(page: string, a: Allowance, dir = goldenDir(page)): void {
  fs.mkdirSync(dir, { recursive: true });
  const out: Record<string, unknown> = { _doc: DOC };
  for (const k of LISTS) out[k] = [...a[k]].sort();
  if (a.waitTextDebt) out.waitTextDebt = [...a.waitTextDebt].sort((x, y) => (x.case + x.text).localeCompare(y.case + y.text));
  if (a.sameAsDefault) out.sameAsDefault = [...a.sameAsDefault].sort();
  out.untranslatable = a.untranslatable;
  fs.writeFileSync(path.join(dir, 'allowance.json'), JSON.stringify(out, null, 2) + '\n');
}

/** The first differing lines of two frames. */
export function frameDiff(want: string, got: string, max = 6): string {
  const a = want.split('\n');
  const b = got.split('\n');
  const out: string[] = [];
  for (let i = 0; i < Math.max(a.length, b.length) && out.length < max * 2; i++) {
    if (a[i] === b[i]) continue;
    out.push(`  line ${i + 1} want: ${JSON.stringify(a[i] ?? '')}`, `  line ${i + 1} got:  ${JSON.stringify(b[i] ?? '')}`);
  }
  return out.join('\n');
}

export { crashShown };

type Render = (opts: { page: string; fx: string | null; cols: number; rows: number; path?: string; strictGlobals?: boolean; settleMs?: number; /** Boots the case's world (worldBoot). */ afterBoot?: () => void | Promise<void> }) => Promise<PageSession>;

/**
 * Every frame is drawn with the strict DOM-global traps on, as the live mount runs: a trap is a hard `trap` problem
 * naming the case and the hub/src line, never accepted by an allowance.
 */
/** runPageGoldens on the fixture clock, held for the run only (clock.ts holdFixtureClock): a test file that runs a
 *  page's goldens leaves the real clock to the next file. */
export async function runPageGoldens(page: string, o: Omit<DrawOptions, 'part'>): Promise<PageResult> {
  return judgePage(page, [await drawPage(page, o)], { update: o.update, ...(o.dir ? { dir: o.dir } : {}) });
}

export interface DrawOptions { update: boolean; render: Render; strict?: boolean;
  /** Also write every normalised frame here (<dir>/<page>/<file>): identity checks. */ framesOut?: string;
  /** Golden directory (tests): default the page's own. */ dir?: string;
  /** Loading states (tests): default the page's fixtures.ts `loadingStates`. */ loading?: string[];
  /** The page's secret tools (tests: a canary); default secretToolsFor(page). */ secrets?: SecretTools;
  /** Reveal cases (tests): default REVEAL_CASES[page]. */ reveal?: readonly string[];
  /** The page as if it had only these cases (tests of the gate itself: two cases say as much as thirty); default casesOf(page). */ cases?: readonly Case[];
  /** Draw only this part of the page's cases (goldens-parts.ts); default all of them. */ part?: Part }

/** Draws a page's cases (all, or one part of them) on the fixture clock and says what each one showed. The verdict on
 *  the page is judgePage's, over every part. */
export async function drawPage(page: string, o: DrawOptions): Promise<PageDrawn> {
  const release = holdFixtureClock();
  try { return await drawPageHeld(page, o); } finally { release(); }
}
async function drawPageHeld(page: string, o: DrawOptions): Promise<PageDrawn> {
  const t0 = performance.now();
  // The fixture clock (held by drawPage) before anything loads a fixture module (the secrets read below does):
  // see secrets.ts pageNeedles.
  const dir = o.dir ?? goldenDir(page);
  const head: Problem[] = [];
  const skipped: Record<string, string> = {};
  const cases = o.cases ? o.cases.map((c) => ({ ...c })) : await casesOf(page, skipped);
  const all = cases.map((c) => ({ name: c.name, ...(c.state ? { state: true as const } : {}) }));
  // A `stateOpens` row must name a state other than the default (the default is the page's own first screen).
  for (const k of o.cases ? [] : Object.keys((await stateOpensOf(page)) ?? {})) {
    const c = cases.find((x) => x.state && x.name === k);
    if (!c || c === cases[0]) head.push({ file: rel(path.join(SRC, 'pages', page, 'fixtures.ts')), rule: 'state-opens-unknown', message: `"${page}" stateOpens names "${k}", which is ${c ? 'the default state' : 'no fixture state of the page'}`, fix: 'Name a state of `states` other than the default, or drop the row.' });
  }
  const semMod = (await import(path.join(SRC, 'term/prim/semantics.ts'))) as typeof SemanticsMod;
  if (o.loading) for (const c of cases) { if (o.loading.includes(c.name)) c.loading = true; else delete c.loading; }
  const domMod = (await import(path.join(SRC, 'term/jsx/dom.ts'))) as typeof DomMod;
  const lc = (await import(path.join(SRC, 'term/prim/layoutcheck.ts'))) as typeof LayoutcheckMod;
  const tc = (await import(path.join(SRC, 'term/prim/TableCheck.ts'))) as typeof TableCheckMod;
  const waitDebt = readAllowance(page, dir)?.waitTextDebt ?? [];
  // The page's fixture secrets (golden-guard.ts): a frame holding one is never stored, a stored one fails.
  let sec: SecretTools | null = null;
  try { sec = o.secrets ?? await secretToolsFor(page); } catch (e) {
    head.push({ file: rel(dir), rule: 'golden-secrets-unreadable', message: `the fixture secrets of "${page}" could not be read: ${keyOf(String((e as Error)?.message ?? e))}`, fix: 'Fix the page fixtures (scripts/term/secrets.ts pageNeedles reads them); no golden is judged without them.' });
  }
  const refusal = (f: string) => frameRefusal(f, crashShown, sec);
  const reveal = new Set(o.reveal ?? REVEAL_CASES[page] ?? []);
  // Redact BEFORE keyOf: its digit folding (and the 160-character cut) would turn a secret into a near-copy that no
  // longer matches the needle.
  const keyR = (m: string): string => keyOf(sec ? sec.redact(m, sec.needles) : m);
  // What is returned (a part's file, allowance.json, GOLDEN_RESULT) never carries a fixture secret: error texts,
  // placeholder names and crash messages pass the secrets gate's redaction first.
  const red = (t: string): string => (sec ? sec.redact(t, sec.needles) : t);
  const redProblem = (p: SeenProblem): SeenProblem => ({ ...p, message: red(p.message), fix: red(p.fix) });
  const record = (s: PageSession, sets: Record<ListKey, Set<string>>, untranslatable: Set<string>): void => {
    for (const r of s.placeholders.rendered) sets.placeholders.add(r.name);
    for (const r of s.placeholders.touched) sets.holes.add(r.name);
    for (const k of Object.keys(s.dom.refused)) sets.domRefused.add(k);
    for (const k of Object.keys(domMod.domLedger().unsupported)) sets.domUnsupported.add(k);
    for (const c of s.styles.untranslatable) untranslatable.add(c);
    // React's act() note is dropped by its exact text only; a TERM_GLOBAL read is judged as a trap (rule `trap`).
    for (const e of s.errors) if (!ACT_WARNING.test(e) && !/TERM_GLOBAL/.test(e)) sets.consoleErrors.add(keyR(e));
  };
  let noOriginAdded = false;
  const drawn: CaseSeen[] = [];
  const queue = casesOfPart(cases, o.part);
  for (const { at, c } of queue) {
    // Everything one case shows is collected for that case alone: no case's verdict here depends on another one.
    const problems: SeenProblem[] = [];
    const tableHits: TableHit[] = [];
    const waitHits: WaitHit[] = [];
    const waitJudged = new Set<string>();
    const layout: Record<string, number> = {};
    const timing = { boot: 0, mount: 0, settle: 0, settleFrames: 0 };
    const layoutSeen = new Set<string>();
    const sets = Object.fromEntries(LISTS.map((k) => [k, new Set<string>()])) as Record<ListKey, Set<string>>;
    const crashes = new Map<string, string>();
    const untranslatable = new Set<string>();
    const checked = new Set<string>();
    const seen = new Set<string>();
    const unstored: Record<string, string> = {};
    // The case's frames by size, as compared (same-as-default.ts): their hashes, which say "the same" as well.
    const stateFrames: Record<string, string> = {};
    let frames = 0;
    let changed = 0;
    for (const [cols, rows] of sizesOf(c)) {
      if (skipped[c.name]) break;
      const file = path.join(dir, `${fileSafe(c.name)}.${cols}x${rows}.txt`);
      if (!layoutOnly(cols, rows)) seen.add(path.basename(file));
      let s: PageSession;
      try {
        s = await o.render({ page, fx: c.fx, cols, rows, ...(c.path ? { path: c.path } : {}), ...worldBoot(c), ...(c.webOrigin === null ? { webOrigin: null } : {}), ...(c.loading ? { settleMs: LOADING_MS } : {}) });
      } catch (e) {
        crashes.set(c.name, `threw: ${keyR(String((e as Error)?.message ?? e))}`);
        continue;
      }
      // A shot's action (shot-replay.ts): replayed before the frame is judged; a target the terminal does not draw skips
      // the case (both sizes, with its reason), never a frame without the action.
      // What the page shows and is (drawn text + semantics tree), read before an acting shot's steps: its wait text is
      // judged on that frame, and the steps must change it (wait-text.ts).
      // A shot's wait text, at EVERY size, before the frame is taken and before an acting shot's steps (wait-text.ts):
      // the settle above ends when the page is idle, which it also is for a moment before a late read is asked for.
      const atWait = cols === WAIT_SIZE[0] && rows === WAIT_SIZE[1];
      const treeText = (): string => { const r = s.renderer as unknown as { root: unknown; stdin?: unknown }; return semMod.semText(semMod.semanticsOf({ root: r.root, stdin: r.stdin } as never)); };
      const waits = c.waitForText !== undefined && c.webOrigin !== null && !c.loading && s.settled;
      const waitMiss = waits && !(await awaitText(s, () => waitShown(s.frame, atWait ? null : treeText(), c.waitForText!)));
      const pageNow = (): string => { const r = s.renderer as unknown as { root: unknown; stdin?: unknown }; return `${s.frame}\n${semMod.semText(semMod.semanticsOf({ root: r.root, stdin: r.stdin } as never), { actions: true })}`; };
      const pageBefore = c.steps ? pageNow() : null;
      if (c.steps) {
        let why: string | null;
        try {
          why = await replay(s, c.steps, replayEnvOf(s, cols, rows, semMod as never));
        } catch (e) { why = `replay threw: ${String((e as Error)?.message ?? e)}`; }
        if (why) {
          // A trap or page failure during the replay is still a hard fail (it is often WHY the step found nothing): the
          // skip never hides it, and its reason says so.
          const traps = s.trapsAt;
          for (const t of traps) {
            const k = `trap|${t}`;
            if (layoutSeen.has(k)) continue;
            layoutSeen.add(k);
            problems.push({ once: k, file: rel(file), rule: 'trap', message: diag(`"${page}" case "${c.name}" at ${cols}x${rows} reads the DOM global ${t} during its replayed action: the live terminal Hub crashes there`, 600), fix: 'Route the read through hostEnv() (src/term/env) or a .term sibling of the reading module. No allowance accepts a trap.' });
          }
          for (const f of s.failures) if (!crashes.has(c.name)) crashes.set(c.name, keyR(`${f.message}${f.where ? ` (in ${f.where})` : ''}`));
          if (traps.length) why += ` (a DOM-global trap fired during the replay: ${traps[0]})`;
          // Redacted, never folded (keyOf folds digits and cuts at 160): the reason names the selector part the terminal lacks.
          skipped[c.name] = `${cols}x${rows}: ${(sec ? sec.redact(why, sec.needles) : why).split('\n')[0]!.slice(0, 500)}`;
          s.close();
          for (const [c2, r2] of sizesOf(c)) seen.delete(`${fileSafe(c.name)}.${c2}x${r2}.txt`);
          break;
        }
      }
      try {
        frames++;
        record(s, sets, untranslatable);
        // Strict-global traps (every case is drawn strict, as a live mount): a hard fail no allowance accepts. The live
        // terminal crashes on the same read, so a frame drawn past it would show a page that never appears.
        for (const t of s.trapsAt) {
          const k = `trap|${t}`;
          if (layoutSeen.has(k)) continue;
          layoutSeen.add(k);
          problems.push({ once: k, file: rel(file), rule: 'trap', message: diag(`"${page}" case "${c.name}" at ${cols}x${rows} reads the DOM global ${t}: the live terminal Hub crashes there`, 600), fix: 'Route the read through hostEnv() (src/term/env) or a .term sibling of the reading module. No allowance accepts a trap.' });
        }
        // A frame that shows the fixture origin draws a hand-off's link form: the same case also runs with no origin
        // (`<case>-no-origin`), once per page, so the path form a host without a web origin gets has its golden too.
        // A part draws it for the first such case of its own; judgePage keeps the page's first one.
        if (c.webOrigin !== null && !noOriginAdded && handoffShown(s.frame)) { noOriginAdded = true; queue.push({ at, c: { ...c, name: `${c.name}-no-origin`, webOrigin: null } }); }
        const shown = crashShown(s.frame);
        if (shown && !crashes.has(c.name)) crashes.set(c.name, keyR(shown));
        for (const f of s.failures) if (!crashes.has(c.name)) crashes.set(c.name, keyR(`${f.message}${f.where ? ` (in ${f.where})` : ''}`));
        // Layout gate (never allowed, never golden-updated away): no two boxes on the same cells, nothing laid out past
        // its box unless the owner declared it drops (`<Box drops>`), the app exactly the terminal with its top bar on row 0.
        const faults = lc.layoutFaults((s.renderer as unknown as { root: never }).root, { cols, rows });
        // Table gate: every kit table on the frame (a `-no-origin` case repeats a frame already judged).
        if (c.webOrigin !== null) for (const f of tc.tableFaults((s.renderer as unknown as { root: never }).root, { cols, rows })) tableHits.push({ cols, rows, kind: f.kind, case: c.name, path: f.path, detail: diag(f.detail, 300) });
        // A page opens at the top: no scroll box moved on the first frame (an auto focus never scrolls), unless the case
        // scrolls on purpose (an action ran, a deep link, `scrolled: true`).
        if (!opensScrolledOnPurpose(c)) for (const b of lc.scrolledBoxes((s.renderer as unknown as { root: never }).root)) faults.push({ kind: 'scrolled-open', path: b.path, detail: `opened scrolled to ${b.top} (declare \`scrolled: true\` on a shot that opens scrolled on purpose)` });
        const rows0 = s.frame.replace(/\n$/, '').split('\n');
        if (rows0.length !== rows || rows0.some((l) => [...l].length > cols)) faults.push({ kind: 'offscreen', path: 'frame', detail: `frame ${Math.max(...rows0.map((l) => [...l].length))}x${rows0.length} in a ${cols}x${rows} terminal` });
        // The top bar from the layout (layoutcheck topBarFault), never the frame text: a modal layer over row 0 (a
        // full-screen drawer) leaves the bar where it is.
        const barFault = c.path?.startsWith('/_') ? null : lc.topBarFault((s.renderer as unknown as { root: never }).root, { cols, rows });
        if (barFault) faults.push({ kind: 'offscreen', path: 'frame', detail: `row 0 is not the top bar: ${barFault} (row 0: "${diag(rows0[0] ?? '', 80)}")` });
        for (const f of faults) {
          layout[f.kind] = (layout[f.kind] ?? 0) + 1;
          const k = `${f.kind}|${f.path}`;
          if (layoutSeen.has(k)) continue;
          layoutSeen.add(k);
          problems.push({ once: k, file: rel(file), rule: `layout-${f.kind}`, message: diag(`"${page}" case "${c.name}" at ${cols}x${rows}: ${f.path}: ${f.detail}`, 600), fix: f.kind === 'overdraw' ? 'Two siblings share cells: give the row room to wrap (`wrap`), or let one side shrink with a truncating Text, or drop the one that does not fit (`<Box drops>`).' : f.kind === 'offscreen' ? 'The root must be exactly the terminal (src/term/prim mount): a fault of the mount in src/term/prim, not of the page.' : f.kind === 'explosion' ? 'A box laid out many screens tall or wide: a percentage of an indefinite size, or a loop of sizes. It is a fault of src/term/prim (layout or clipping), not of the page: report it with this path.' : f.kind === 'scrolled-open' ? 'Something scrolled the page on open: a focus the person did not ask for, or a scroll effect. A page opens at the top.' : f.kind === 'popup-clipped' ? 'An absolutely placed popup is cut by the boxes around it (every box clips): put it on the overlay Layer (prim/Overlay `Layer` + `useAnchor`).' : 'Content laid out past its box is lost: make room (wrap, scroll) or declare the box drops what does not fit (`<Box drops>`, a truncating Text).' });
        }
        if (c.loading && s.settled) problems.push({ file: rel(file), rule: 'loading-settled', message: `"${page}" case "${c.name}" is declared a loading state (fixtures.ts loadingStates) but settled at ${cols}x${rows}`, fix: 'Remove it from `loadingStates` in the page\'s fixtures.ts (it is an ordinary state), or make the fixture keep loading.' });
        if (!s.settled && !c.loading) problems.push({ file: rel(file), rule: 'unsettled', message: `unsettled: ${s.pendingText ?? 'unknown'} ("${page}" case "${c.name}" at ${cols}x${rows} did not settle before its deadline)`, fix: 'A query that never answers, a short timer re-armed for ever (a deliberate loading state: list it in `loadingStates` of the page\'s fixtures.ts), a loop of renders or a lazy view that never resolves: find it with `bun scripts/term/render.ts --page <id> --fx <state>`.' });
        // LAYOUT_SIZE: judged by the layout and table gates above, never stored or compared.
        if (layoutOnly(cols, rows)) continue;
        const got = normal(s.frame);
        if (c.state && c.webOrigin !== null) stateFrames[`${cols}x${rows}`] = createHash('sha256').update(got).digest('hex');
        // A shot's waitForText (wait-text.ts): waited for above at every size; a `-no-origin` repeat is not judged. One
        // hit per case. An acting shot's text was waited for on the page before its steps.
        if (waits && atWait) waitJudged.add(c.name);
        if (waitMiss && !waitHits.some((h) => h.case === c.name)) waitHits.push({ case: c.name, text: c.waitForText!, file: rel(file), size: `${cols}x${rows}` });
        // Once per case, at the same size: the steps of an acting shot changed the page.
        if (c.webOrigin !== null && atWait && actionNoop(c, pageBefore, pageNow()))
          problems.push({ file: rel(file), rule: 'shot-action-noop', message: `"${page}" shot "${c.name}" at ${cols}x${rows}: its replayed steps changed nothing (the same frame and the same tree as before them)`, fix: 'The frame is the page BEFORE the action under the action\'s name: make the terminal sibling act on the step (the control is disabled, or the press lands nowhere), or correct the shot. A shot that expects no change says `noChange: true`.' });
        if (s.timing) { timing.boot += s.timing.boot; timing.mount += s.timing.mount + s.timing.app; timing.settle += s.timing.settle; timing.settleFrames += s.timing.settleFrames; }
        // The text never came: the frame is some other screen under the shot's name, never stored or compared (a
        // listed debt row keeps its frame, as before).
        if (waitMiss && !debtListed(waitDebt, c.name, c.waitForText!)) { unstored[path.basename(file)] = 'wait-text'; continue; }
        // Never a golden (golden-guard.ts): an error screen or stopped frame is judged by the crash allowance, never
        // stored; a frame with a fixture secret fails. A stored golden that is one fails until refreshed.
        const refuse = refusal(got);
        // An identity copy is a frame on disk too: never one holding a secret (named in `unstored`, so the identity
        // checker tells a reveal's intended omission from a frame that is simply missing).
        if (refuse?.kind === 'secret') unstored[path.basename(file)] = reveal.has(c.name) ? 'reveal' : 'secret';
        if (o.framesOut && refuse?.kind !== 'secret') { const d = path.join(o.framesOut, page); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, path.basename(file)), got); }
        const want = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
        checked.add(path.basename(file));
        const stored = want !== null ? refusal(want) : null;
        // A reveal case (golden-guard REVEAL_CASES): the secret is the point of the frame; nothing of it is stored.
        if (reveal.has(c.name)) {
          if (want !== null) {
            if (o.update) fs.unlinkSync(file);
            else problems.push({ file: rel(file), rule: 'golden-reveal-stored', message: `"${page}" case "${c.name}" shows a secret on purpose and is never stored, but a golden exists at ${cols}x${rows}`, fix: `\`bun scripts/term/check.ts --page ${page} --update\` removes it.` });
          }
          if (refuse?.kind !== 'secret' && refuse?.kind !== 'crash') problems.push({ file: rel(file), rule: 'reveal-missing', message: `"${page}" case "${c.name}" is a reveal case (golden-guard REVEAL_CASES) but its frame at ${cols}x${rows} shows no fixture secret`, fix: 'The reveal no longer reveals: fix the shot or the page, or drop the case from REVEAL_CASES.' });
          if (refuse?.kind !== 'crash') continue;
        }
        if (refuse?.kind === 'secret') {
          problems.push({ file: rel(file), rule: 'golden-secret', message: `frame of "${page}" case "${c.name}" at ${cols}x${rows} ${refuse.why}: not stored`, fix: 'A secret is on screen: blank it in the page (SecretField / the reveal flow), never in the golden.' });
          continue;
        }
        if (refuse?.kind === 'crash') {
          if (want !== null && o.update && stored) fs.unlinkSync(file);
          else if (stored) problems.push({ file: rel(file), rule: `golden-${stored.kind}-stored`, message: `the stored golden of "${page}" case "${c.name}" at ${cols}x${rows} is not a page (${stored.why})`, fix: `\`bun scripts/term/check.ts --page ${page} --update\` removes it (a crash frame is never a golden; the crash is judged by the allowance).` });
          continue;
        }
        if (stored && !o.update) {
          changed++;
          problems.push({ file: rel(file), rule: `golden-${stored.kind}-stored`, message: `the stored golden of "${page}" case "${c.name}" at ${cols}x${rows} is not a page (${stored.why}); the page now draws`, fix: `\`bun scripts/term/check.ts --page ${page} --update\` and review the new frame.` });
          continue;
        }
        if (want === got) continue;
        if (o.update) {
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(file, got);
          if (want !== null) changed++;
          continue;
        }
        changed++;
        problems.push(want === null
          ? { file: rel(file), rule: 'golden-missing', message: `no golden for "${page}" case "${c.name}" at ${cols}x${rows}`, fix: `\`bun scripts/term/check.ts --page ${page} --update\`, then review the new file before committing it.` }
          : { file: rel(file), rule: 'golden', message: `frame of "${page}" case "${c.name}" at ${cols}x${rows} changed:\n${diag(frameDiff(want, got), 2000)}`, fix: `If intended: \`bun scripts/term/check.ts --page ${page} --update\` and review \`${rel(file)}\` in the diff; else fix what moved.` });
      } finally {
        s.close();
      }
    }
    // A case whose render threw never reached the comparison: its stored golden is still judged.
    for (const f of [...seen].filter((x) => !checked.has(x) && fs.existsSync(path.join(dir, x)))) {
      const r = refusal(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (r && o.update && r.kind === 'crash') fs.unlinkSync(path.join(dir, f));
      else if (r) problems.push({ file: rel(path.join(dir, f)), rule: `golden-${r.kind}-stored`, message: `the stored golden ${f} of "${page}" is not a page (${r.why})`, fix: `\`bun scripts/term/check.ts --page ${page} --update\` removes a crash frame; a secret must be fixed in the page.` });
    }
    const crash = crashes.get(c.name);
    drawn.push({ at, name: c.name, ...(c.state ? { state: true } : {}), ...(c.webOrigin === null ? { noOrigin: true } : {}), ...(crash === undefined ? {} : { crash: red(crash) }), frames, changed, problems: problems.map(redProblem),
      lists: Object.fromEntries(LISTS.map((k) => [k, [...new Set([...sets[k]].map(red))]])) as Record<ListKey, string[]>, untranslatable: [...untranslatable],
      tableHits: tableHits.map((h) => ({ ...h, path: red(h.path), detail: red(h.detail) })), waitHits: waitHits.map((h) => ({ ...h, text: red(h.text) })), waitJudged: waitJudged.has(c.name), layout, timing, files: [...seen], unstored, stateFrames });
  }
  // Every case above is drawn strict (render.ts default): the old separate strict pass is gone (`strict` is ignored;
  // the CLI refuses --no-strict).
  return { page, ...(o.part ? { part: o.part } : {}), all, head: head.map(redProblem), cases: drawn, skipped, closure: await closureOf(), ms: Math.round(performance.now() - t0) };
}

/** The verdict on a page from what its cases showed, drawn in one process or in parts: the same rules, over the same
 *  records in the page's own order. It draws nothing and loads no page. A case no part drew, or two did, is a problem:
 *  a part that is missing never reads as a green page. */
export async function judgePage(page: string, parts: readonly PageDrawn[], o: { update: boolean; dir?: string }): Promise<PageResult> {
  diag = ((await import(path.join(SRC, 'term/prim/safe.ts'))) as typeof SafeMod).safeDiagnostic;
  const dir = o.dir ?? goldenDir(page);
  const whole = joinParts(page, parts, rel(dir));
  const { all, drawn, skipped } = whole;
  // A page with a part missing is judged no further than what was drawn, and --update never drops a row or a file on it.
  const update = o.update && whole.complete;
  const problems: Problem[] = [...whole.problems];
  const layout: Record<string, number> = {};
  const timing = { boot: 0, mount: 0, settle: 0, settleFrames: 0 };
  const now: Allowance = { crashes: [], placeholders: [], holes: [], traps: [], domRefused: [], domUnsupported: [], consoleErrors: [], tableFaults: [], untranslatable: 0 };
  const sets = Object.fromEntries(LISTS.map((k) => [k, new Set<string>()])) as Record<ListKey, Set<string>>;
  const crashes = new Map<string, string>();
  const untranslatable = new Set<string>();
  const seen = new Set<string>();
  const unstored: Record<string, string> = {};
  const once = new Set<string>();
  for (const c of drawn) {
    // A fault of the shell or the layout shows in many cases: named once, at its first case.
    for (const { once: k, ...p } of c.problems) { if (k !== undefined) { if (once.has(k)) continue; once.add(k); } problems.push(p); }
    for (const k of LISTS) for (const x of c.lists[k]) sets[k].add(x);
    for (const x of c.untranslatable) untranslatable.add(x);
    for (const [k, n] of Object.entries(c.layout)) layout[k] = (layout[k] ?? 0) + n;
    for (const k of ['boot', 'mount', 'settle', 'settleFrames'] as const) timing[k] += c.timing[k];
    if (c.crash !== undefined) crashes.set(c.name, c.crash);
    for (const f of c.files) seen.add(f);
    Object.assign(unstored, c.unstored);
  }
  const frames = drawn.reduce((n, c) => n + c.frames, 0);
  const changed = drawn.reduce((n, c) => n + c.changed, 0);
  if (whole.complete && fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.txt') || seen.has(f)) continue;
      if (update) fs.unlinkSync(path.join(dir, f));
      else problems.push({ file: rel(path.join(dir, f)), rule: 'golden-stale', message: `golden of a case or size no longer drawn: ${f}`, fix: `\`bun scripts/term/check.ts --page ${page} --update\` removes it.` });
    }
  }
  // Listed debt that no longer happens is known to be stale only when every case was drawn.
  const complete = whole.complete && crashes.size === 0;
  const tableHits = drawn.flatMap((c) => c.tableHits);
  const waitJudged = new Set(drawn.filter((c) => c.waitJudged).map((c) => c.name));
  const table = tableProblems(page, rel(path.join(dir, 'allowance.json')), tableHits, readAllowance(page, dir)?.tableFaults ?? [], { complete, update });
  for (const x of table.seen) sets.tableFaults.add(x);
  for (const k of LISTS) now[k] = [...sets[k]];
  // A crash is allowed by case AND message (`<case> — <message>`): a new throw in an allowed case is a new crash.
  now.crashes = [...crashes].map(([k, v]) => crashKey(k, v));
  now.untranslatable = untranslatable.size;
  const was = readAllowance(page, dir);
  const allowFile = rel(path.join(dir, 'allowance.json'));
  const wait = waitTextProblems(page, allowFile, drawn.flatMap((c) => c.waitHits), waitJudged, was?.waitTextDebt ?? [], { complete, update });
  // A state case that draws the default screen (same-as-default.ts): judged on the two stored sizes every case has.
  const stdSizes = new Set(SIZES.map(([c, r]) => `${c}x${r}`));
  const std = (m: Record<string, string> | undefined): Map<string, string> => new Map(Object.entries(m ?? {}).filter(([k]) => stdSizes.has(k)));
  const defName = all[0]?.name; // none when no part came back: joinParts says so
  const sameNow = sameAsDefault(std(drawn.find((c) => c.name === defName)?.stateFrames), new Map(drawn.filter((c) => c.state && c.name !== defName && !c.noOrigin && Object.keys(c.stateFrames).length > 0).map((c) => [c.name, std(c.stateFrames)])));
  const same = sameAsDefaultProblems(page, allowFile, sameNow, new Set([...all, ...drawn].filter((c) => c.state).map((c) => c.name)), was?.sameAsDefault ?? [], { complete, update });
  // A first allowance is written by --update with what the page shows today, this list too.
  if (was || !update) problems.push(...same.problems);
  if (!was && sameNow.length) now.sameAsDefault = sameNow;
  // A page with no allowance file yet: its misses are new (the debt was seeded once).
  if (!was) problems.push(...wait.problems);
  if (!was) {
    if (update) writeAllowance(page, now, dir);
    else problems.push({ file: allowFile, rule: 'allowance-missing', message: `page "${page}" has no allowance file`, fix: `\`bun scripts/term/check.ts --page ${page} --update\` writes the first one; review it like code.` });
  } else {
    const fixOf: Record<ListKey, string> = {
      crashes: `The page throws while drawing (${diag([...crashes.entries()].map(([k, v]) => `${k}: ${v}`).slice(0, 2).join(' | '), 400)}). Fix the throw at its source (a .term sibling or a hostEnv seam).`,
      placeholders: 'Port the component (`bun scripts/term/new.ts <its file>`) or keep the page off it.',
      holes: 'A missing non-visual export was read or called (a black hole): port it; a hole is never acceptance.',
      traps: 'A DOM global is read while drawing: route it through hostEnv() or a .term sibling.',
      domRefused: 'Shared code asks an element ref for a member the terminal does not answer (src/term/jsx/element.ts): port the caller.',
      domUnsupported: 'Raw HTML carries an event the compat runtime does not honour (jsx/dom.ts SUPPORTED_EVENTS): port the component.',
      consoleErrors: 'Something logs an error while drawing: fix it (React key warnings, failed queries in a non-error state, caught throws).',
      tableFaults: '',
    };
    // Traps are judged per case above (rule `trap`), never through the allowance: a stored traps list is not honoured
    // and --update writes it empty.
    was.traps = [];
    // Table faults: judged per fault, with its case and screen row (table-gate.ts), stale rows included.
    problems.push(...table.problems);
    problems.push(...wait.problems);
    for (const k of LISTS) {
      if (k === 'tableFaults') continue;
      const grew = k === 'crashes' ? now.crashes.filter((x) => !crashAllowed(was.crashes, x)) : now[k].filter((x) => !was[k].includes(x));
      if (grew.length) problems.push({ file: allowFile, rule: `new-${k}`, message: diag(`page "${page}" now has ${k} not in its allowance: ${grew.join(', ')}`, 1200), fix: fixOf[k] });
    }
    if (now.untranslatable > was.untranslatable) problems.push({ file: allowFile, rule: 'untranslatable-grew', message: `page "${page}" uses ${now.untranslatable} untranslatable classes (allowed ${was.untranslatable}): ${[...untranslatable].slice(0, 6).join(', ')}`, fix: 'Simplify the CSS (see the css-translate report) or port the component.' });
    if (update) {
      const shrunk ={ untranslatable: Math.min(was.untranslatable, now.untranslatable) } as Allowance;
      for (const k of LISTS) shrunk[k] = was[k].filter((x) => now[k].includes(x));
      // Crashes: what is allowed now, keyed by case and message (an entry from before the key rule, a bare case name,
      // is re-keyed to the crash its case shows today: never a new case).
      shrunk.crashes = now.crashes.filter((x) => crashAllowed(was.crashes, x));
      if (was.waitTextDebt) shrunk.waitTextDebt = wait.kept;
      if (was.sameAsDefault) shrunk.sameAsDefault = same.kept;
      writeAllowance(page, shrunk, dir);
    }
  }
  return { page, states: all.filter((c) => c.state).map((c) => c.name), cases: [...all.map((c) => c.name), ...drawn.filter((c) => c.noOrigin).map((c) => c.name)], crashes: Object.fromEntries(crashes), frames, changed, problems, zeroPlaceholders: sets.placeholders.size === 0, placeholders: [...sets.placeholders].sort(), ms: parts.reduce((n, p) => n + p.ms, 0), layout, timing,
    closure: [...new Set(parts.flatMap((p) => p.closure))].sort(), tableSeen: table.seen, skipped, frameFiles: [...seen].sort(), unstored };
}

// ── Many pages ─────────────────────────────────────────────────────────────────────────────────────────────────────
// One process per page (a page that wedges or kills its process fails alone), up to `jobs` at once. Frames do not
// depend on `jobs` (goldens-identity.ts checks it). --affected runs only the pages whose last run, green or red, loaded
// a file that changed since (content hashes in .term-cache/goldens-runs.json; no version control needed; the files
// include the runner's own scripts/term modules the run loaded), every page never run, and every page when a global
// input changed (a global stylesheet, the lockfile). A page red at its last run and unchanged since is not re-run.

export const allPageIds = (): string[] => fs.readdirSync(path.join(SRC, 'pages')).filter((d) => fs.existsSync(path.join(SRC, 'pages', d, 'page.ts')) || fs.existsSync(path.join(SRC, 'pages', d, 'page.tsx'))).sort();
const STATE = path.join(HUB, '.term-cache', 'goldens-runs.json');
interface RunRecord { at: string; green: boolean; files: Record<string, string> }
interface RunState { global: string; globalFiles?: Record<string, string>; pages: Record<string, RunRecord> }
const hashFile = (f: string, root: string = HUB): string => { try { return Bun.hash(fs.readFileSync(path.join(root, f))).toString(36); } catch { return 'missing'; } };
function walkFiles(dir: string, keep: (f: string) => boolean, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.') || e.name === GOLDEN_DIR) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(f, keep, out); else if (keep(f)) out.push(path.relative(HUB, f));
  }
  return out;
}
/** The files a page's run loaded (relative to hub/): its src modules, the CSS modules they import, and the runner's
 *  own scripts/term modules (so a change to the translator re-runs exactly the pages that loaded it). */
async function closureOf(): Promise<string[]> {
  const l = await import('./loader');
  const rel = (f: string) => path.relative(HUB, path.isAbsolute(f) ? f : path.join(SRC, f));
  const scripts = path.join(HUB, 'scripts', 'term') + path.sep;
  const runner = [import.meta.path, ...Object.keys(require.cache)].filter((f) => f.startsWith(scripts)).map(rel);
  return [...new Set([...l.loadRecords().map((r) => rel(r.file)), ...l.stylesheetRecords().map(rel), ...runner])].sort();
}

/** A stylesheet every page depends on: a plain one (tokens.css, base.css: custom properties and element rules) or a
 *  CSS module with a :global rule (it styles what other modules draw). Any other CSS module affects only the pages
 *  whose modules import it (their closure). */
export function isGlobalStylesheet(abs: string): boolean {
  if (!/\.module\.(css|scss)$/.test(abs)) return true;
  try { return /:global\b|composes\s*:[^;]*\bfrom\b/.test(fs.readFileSync(abs, 'utf8')); } catch { return true; }
}

/** The JSON tables of scripts/term a page run reads: those named by a runner module the run loads (the static and
 *  literal-dynamic import closure of goldens.ts, within scripts/term). A gate's own data (graph/baseline.json, kit-classes,
 *  typecheck.allow, translator fixtures) is named by no such module, so changing it selects no page (check --changed
 *  widened to every page on any of them). Named in a string literal (a path it opens), not in a comment. */
export function pageRunJson(): string[] {
  const term = path.join(HUB, 'scripts/term');
  const mods = importClosure([path.join(term, 'goldens.ts')], (f) => f.startsWith(term + path.sep) && !/\.test\.tsx?$/.test(f));
  const text = [...mods].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  // Named inside a string literal (a path the module opens), never in a comment.
  return walkFiles(term, (f) => /\.json$/.test(f)).filter((f) => new RegExp(`['"\`][^'"\`\\n]*\\b${path.basename(f).replace(/\./g, '\\.')}['"\`]`).test(text));
}

/** Inputs every page depends on that its closure does not name: the global stylesheets, the JSON tables of
 *  scripts/term a page run reads (pageRunJson), the lockfile. */
export function globalInputFiles(): Record<string, string> {
  // walkFiles hands `keep` the absolute path.
  const files = [...pageRunJson(), ...walkFiles(SRC, (f) => /\.(css|scss)$/.test(f) && isGlobalStylesheet(f))].sort();
  for (const lock of LOCKFILES) if (fs.existsSync(path.join(HUB, lock))) files.push(lock);
  return Object.fromEntries(files.map((f) => [f, hashFile(f)]));
}
export const globalInputsHash = (): string => hashGlobalInputs(globalInputFiles());
const readState = (): RunState => {
  try {
    const st = JSON.parse(fs.readFileSync(STATE, 'utf8')) as RunState;
    return st && typeof st.global === 'string' && st.pages ? st : { global: '', pages: {} };
  } catch { return { global: '', pages: {} }; }
};

/** The files (hub-relative) the page's last golden run loaded, its closure; null when it never ran. */
export function pageClosure(page: string): string[] | null {
  const r = readState().pages[page];
  return r ? recordedClosure(r.files) : null;
}

/** A recorded run's closure (check --page): its files plus the siblings the resolver would load now in their place
 *  (siblingsAdded), so a newly preferred sibling is in scope. `root` is the hub folder (tests). */
export function recordedClosure(files: Readonly<Record<string, string>>, root: string = HUB): string[] {
  const loaded = Object.keys(files);
  return [...new Set([...loaded, ...siblingsAdded(loaded, root)])].sort();
}

/** What changed for a recorded run (goldens/check --affected): recorded files whose hash differs, then siblings the
 *  resolver would now load in their place (named "(added)"). Empty when the page need not re-run. */
export function runChanges(files: Readonly<Record<string, string>>, root: string = HUB): string[] {
  return [...Object.entries(files).filter(([f, h]) => hashFile(f, root) !== h).map(([f]) => f), ...siblingsAdded(Object.keys(files), root).map((f) => `${f} (added)`)];
}

/** Pages not selected by affectedPages whose last run was red (still red: nothing they loaded changed). */
export function unchangedRedPages(ids: readonly string[], selected: readonly string[]): string[] {
  const st = readState();
  const sel = new Set(selected);
  return ids.filter((id) => !sel.has(id) && st.pages[id] && !st.pages[id]!.green);
}

/**
 * The `.term` siblings the resolver would load now in place of a file a page's run loaded, but which that run did not
 * load: a sibling that appeared beside a loaded base file, a `.term.tsx` that appeared beside a loaded `.term.ts`
 * (the resolver prefers `.term.tsx`), or the `.term.ts` left when a loaded `.term.tsx` was deleted. The choice is the
 * resolver's own (resolve.ts existingSibling: its order, FILES only, so a directory named `X.term.tsx` hides nothing).
 * The page's closure changed although no recorded file may have. `files` are hub-relative; `root` is the hub folder
 * (tests).
 */
export function siblingsAdded(files: readonly string[], root: string = HUB): string[] {
  const have = new Set(files);
  const out = new Set<string>();
  for (const f of files) {
    if (!f.startsWith('src/') || f.endsWith('.d.ts') || !/\.(tsx?|mts)$/.test(f)) continue;
    const now = existingSibling(path.join(root, stemOf(f)));
    if (!now) continue;
    const s = path.relative(root, now).split(path.sep).join('/');
    if (!have.has(s)) out.add(s);
  }
  return [...out];
}

/** The pages to run and why each was selected (empty when nothing they loaded changed since their last run). */
export function affectedPages(ids: readonly string[]): { id: string; why: string }[] {
  const st = readState();
  const gf = globalInputFiles();
  if (st.global !== hashGlobalInputs(gf)) { const why = globalChangeWhy(st.globalFiles, gf); return ids.map((id) => ({ id, why })); }
  const out: { id: string; why: string }[] = [];
  for (const id of ids) {
    const rec = st.pages[id];
    if (!rec) { out.push({ id, why: 'never run (no record)' }); continue; }
    const changed = runChanges(rec.files);
    if (changed.length) out.push({ id, why: `changed: ${changed.slice(0, 4).join(', ')}${changed.length > 4 ? ` (+${changed.length - 4})` : ''}` });
  }
  return out;
}

export interface PagesRun { results: PageResult[]; died: Problem[]; ms: number; /** What single parts showed (`part`): not judged. */ drawn?: PageDrawn[] }

/** The line a page's golden child writes to stderr once its first frame is drawn (runGoldenPages' watchdog). */
export const FIRST_FRAME_MARK = 'GOLDEN_FIRST_FRAME';
/** How long a page child may run without drawing its first frame (boot is 1-4 s; the dev loader import alone takes 17-28 s on a loaded host): past it the child is stopped and
 *  reported as "no first frame" instead of waiting for the page's cap (pageCapMs; an import deadlock can draw no frame
 *  for the whole run). HUB_GOLDEN_FIRST_FRAME_MS overrides it (HUB_: passed to check.ts children). */
export const FIRST_FRAME_MS = Number(process.env.HUB_GOLDEN_FIRST_FRAME_MS ?? 120_000);

/** A page child's run cap: PAGE_CAP_MIN_MS, or PAGE_MS_PER_GOLDEN for each frame file the page stores, whichever is
 *  longer. A flat 30 min stopped computers (888 goldens: 38 min on a host at load 65-120, about 2.6 s a frame) while
 *  programs (145) ends in 4 min; 4 s a golden leaves room for a busier host and still stops a case that never
 *  settles. */
export const PAGE_CAP_MIN_MS = 1_800_000;
export const PAGE_MS_PER_GOLDEN = 4_000;
export const pageCapMs = (goldens: number): number => Math.max(PAGE_CAP_MIN_MS, goldens * PAGE_MS_PER_GOLDEN);
/** The frame files a page stores (`<case>.<cols>x<rows>.txt` in its golden folder; 0 for a page with none yet). */
export function storedGoldens(page: string): number {
  try { return fs.readdirSync(goldenDir(page)).filter((f) => /\.\d+x\d+\.txt$/.test(f)).length; } catch { return 0; }
}
/** A child's last lines for a message, without the first-frame mark (a run stopped after its first frame would
 *  otherwise end its message with the mark, read as "no first frame"). */
export const tailLines = (text: string): string =>
  text.trim().split('\n').filter((l) => l.trim() !== '' && l.trim() !== FIRST_FRAME_MARK).slice(-2).join(' | ');

/** Reads a child's stream to its end; calls onMark once when FIRST_FRAME_MARK appears (also split across chunks). */
export async function readWatching(stream: ReadableStream<Uint8Array>, onMark: () => void): Promise<string> {
  const dec = new TextDecoder();
  let text = '';
  let seen = false;
  for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) {
    text += dec.decode(chunk, { stream: true });
    if (!seen && text.includes(FIRST_FRAME_MARK)) { seen = true; onMark(); }
  }
  return text + dec.decode();
}
/** The command line of one page's child run. Every frame is drawn strict: there is no option to ask otherwise (the child
 *  refuses --no-strict, exit 2). */
export function pageRunCommand(id: string, o: { update?: boolean; framesOut?: string; part?: Part }): string[] {
  return ['nice', '-n', '10', 'bun', path.join(HUB, 'scripts/term/goldens.ts'), '--page', id, ...(o.part ? ['--part', `${o.part.k}/${o.part.n}`] : []), ...(o.update ? ['--update'] : []), ...(o.framesOut ? ['--frames-out', o.framesOut] : [])];
}
/** `parts`: every page is drawn in that many processes and judged from all of them (goldens-parts.ts); `part`: only that
 *  part of each page is drawn and returned in `drawn`, with no verdict (judgePage gives it, from every part). */
export async function runGoldenPages(ids: readonly string[], o: { jobs?: number; update?: boolean; framesOut?: string; quiet?: boolean; env?: Record<string, string>; parts?: number; part?: Part }): Promise<PagesRun> {
  const t0 = performance.now();
  const sd = ((await import(path.join(SRC, 'term/prim/safe.ts'))) as typeof SafeMod).safeDiagnostic;
  const n = o.part ? 1 : Math.max(1, o.parts ?? 1);
  const queue = ids.flatMap((id): { id: string; part?: Part }[] => o.part ? [{ id, part: o.part }] : n === 1 ? [{ id }] : Array.from({ length: n }, (_, i) => ({ id, part: { k: i + 1, n } })));
  const results: PageResult[] = [];
  const drawn: PageDrawn[] = [];
  const died: Problem[] = [];
  const env = { ...process.env, NODE_ENV: 'test', FORCE_COLOR: '0', ...(o.env ?? {}) };
  const worker = async (): Promise<void> => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      const { id, part } = next;
      const cmd = pageRunCommand(id, { ...o, part });
      // Its own process group (child-group.ts): a signal to the runner (check.ts, or this file's CLI) stops it too.
      const p = spawnGroup(cmd, { cwd: HUB, env });
      let killed = false;
      let noFirst = false;
      let drew = false;
      const goldens = storedGoldens(id);
      const capMs = pageCapMs(goldens);
      const timer = setTimeout(() => { killed = true; void stopGroup(p); }, capMs);
      const first = setTimeout(() => { noFirst = true; void stopGroup(p); }, FIRST_FRAME_MS);
      const [out, err] = await Promise.all([new Response(p.stdout).text(), readWatching(p.stderr, () => { drew = true; clearTimeout(first); })]);
      const code = await p.exited;
      clearTimeout(timer);
      clearTimeout(first);
      if (noFirst) {
        died.push({ file: `src/pages/${id}`, rule: 'no-first-frame', message: sd(`the golden run of "${id}" drew no first frame in ${Math.round(FIRST_FRAME_MS / 1000)} s and was stopped (a possible import deadlock: scripts/term/goldens-entry.term.test.ts): ${tailLines(`${out}\n${err}`)}`, 400), fix: `\`NODE_ENV=test bun scripts/term/goldens.ts --page ${id}\` and see where it stops before its first render.` });
        continue;
      }
      const line = out.split('\n').find((l) => l.startsWith('GOLDEN_RESULT '));
      if (!line) {
        died.push({ file: `src/pages/${id}`, rule: killed ? 'timeout' : 'crash', message: sd(`the golden run of "${id}" ${killed ? `was stopped after ${Math.round(capMs / 60_000)} min, its cap for ${goldens} stored frames (${drew ? 'after its first frame' : 'no frame drawn'}; a case that never settles, or a host too busy: run the page alone to see which)` : 'died'} (exit ${code}): ${tailLines(`${out}\n${err}`)}`, 400), fix: `\`NODE_ENV=test bun scripts/term/goldens.ts --page ${id}\` and fix what kills it.` });
        continue;
      }
      let r: PageResult;
      try {
        const got = JSON.parse(line.slice('GOLDEN_RESULT '.length)) as PageResult | PageDrawn;
        if (part) { drawn.push(got as PageDrawn); continue; }
        r = got as PageResult;
      } catch (e) {
        died.push({ file: `src/pages/${id}`, rule: 'crash', message: sd(`the golden run of "${id}" printed an unreadable result (exit ${code}, ${line.length} characters): ${String((e as Error).message)}`, 400), fix: `\`NODE_ENV=test bun scripts/term/goldens.ts --page ${id}\` and look at its last line.` });
        continue;
      }
      results.push(r);
      if (!o.quiet) process.stdout.write(`  ${summaryRow(r)}\n`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, o.jobs ?? 1) }, worker));
  // One part alone is no page: nothing is judged and nothing recorded.
  if (o.part) return { results, died, drawn, ms: Math.round(performance.now() - t0) };
  for (const id of n > 1 ? ids : []) {
    const parts = drawn.filter((d) => d.page === id);
    if (!parts.length) continue; // every part died: each is named in `died`
    const r = await judgePage(id, parts, { update: o.update ?? false });
    results.push(r);
    if (!o.quiet) process.stdout.write(`  ${summaryRow(r)}\n`);
  }
  results.sort((a, b) => a.page.localeCompare(b.page));
  // Record every page's run, green or red (its closure's hashes), for --affected; a page whose run died loses its
  // record (it runs next time). An identity run (--frames-out without --update) records nothing.
  if (!o.framesOut) {
    const st = readState();
    const gf = globalInputFiles();
    const g = hashGlobalInputs(gf);
    if (st.global !== g) { st.global = g; st.pages = {}; }
    st.globalFiles = gf;
    for (const r of results) {
      if (r.closure) st.pages[r.page] = { at: new Date(Date.now()).toISOString(), green: r.problems.length === 0 && Object.keys(r.crashes).length === 0, files: Object.fromEntries(r.closure.map((f) => [f, hashFile(f)])) };
      else delete st.pages[r.page];
    }
    for (const d of died) delete st.pages[d.file.replace('src/pages/', '')];
    fs.mkdirSync(path.dirname(STATE), { recursive: true });
    fs.writeFileSync(STATE, JSON.stringify(st, null, 1) + '\n');
  }
  return { results, died, ms: Math.round(performance.now() - t0) };
}

/** One line per page: frames, time, time per frame, the time split, layout faults (run-time regressions show here). */
export function summaryRow(r: PageResult): string {
  const t = r.timing;
  const lay = Object.entries(r.layout ?? {}).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
  return `${r.page.padEnd(14)} ${String(r.cases.length).padStart(4)} cases ${String(r.frames).padStart(4)} frames ${(r.ms / 1000).toFixed(0).padStart(5)} s ${String(Math.round(r.ms / Math.max(1, r.frames))).padStart(5)} ms/frame`
    + (t ? `  [settle ${(t.settle / 1000).toFixed(0)} s in ${t.settleFrames} renders; mount ${(t.mount / 1000).toFixed(1)} s; boot ${(t.boot / 1000).toFixed(1)} s]` : '')
    + `  problems ${r.problems.length}  layout: ${lay}${r.zeroPlaceholders ? '' : `  placeholders ${r.placeholders.length}`}`
    + (r.skipped && Object.keys(r.skipped).length ? `  skipped ${Object.keys(r.skipped).length}` : '')
    // Every skipped shot with its reason, one line each (no silent fallback: a shot not drawn says why).
    + Object.entries(r.skipped ?? {}).map(([k, why]) => `\n       skipped ${k}: ${why}`).join('');
}

// CLI
//   bun scripts/term/goldens.ts --page <id> [--update] [--frames-out <dir>]   (--no-strict is refused, exit 2)
//       one page in this process; last stdout line `GOLDEN_RESULT <json>`. With --part k/n: only that part, not judged
//   bun scripts/term/goldens.ts [--pages a,b | --affected] [--jobs N] [--parts N] [--update] [--frames-out <dir>] [--json f]
//       many pages, one process each (default jobs 1), or N processes each (--parts); prints the selection and a per-page summary
//   bun scripts/term/goldens.ts --pages <id> --part k/n --out <file>
//       one part of one page, watched as a page is; what its cases showed goes to <file>. Exit 0 = drawn, no verdict
//   bun scripts/term/goldens.ts --join <file>,<file>,... [--json f]
//       the verdict on one page from the files of all of its parts (`-`: from standard input, one part a line); draws nothing
if (import.meta.main) {
  installGroupReaper();
  const arg = (n: string): string | undefined => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : undefined; };
  const page = arg('page');
  const update = process.argv.includes('--update');
  if (process.argv.includes('--no-strict')) { process.stderr.write('--no-strict is refused: every frame is drawn with the strict DOM-global traps, as the live mount runs.\n'); process.exit(2); }
  const strict = true;
  const framesOut = arg('frames-out');
  // Fail closed: a part that can not be read never becomes a whole page, nor a page a part.
  const refuse = (why: string): never => { process.stderr.write(`goldens: ${why}\n`); process.exit(2); };
  const part = process.argv.includes('--part') ? parsePart(arg('part') ?? '') ?? refuse(`--part ${arg('part')} is no part (k/n, k from 1 to n)`) : undefined;
  const parts = process.argv.includes('--parts') ? Number(arg('parts')) : 1;
  if (!Number.isInteger(parts) || parts < 1 || parts > 99 || (part && parts > 1)) refuse('--parts takes a whole number from 1 to 99, and never goes with --part');
  if (process.argv.includes('--join')) {
    // `-`: the parts come on standard input, one a line (nothing is written into the tree then).
    const from = arg('join') ?? '';
    const texts = from === '-' ? fs.readFileSync(0, 'utf8').split('\n').filter(Boolean).map((text, i): [string, () => string] => [`on line ${i + 1}`, () => text]) : from.split(',').filter(Boolean).map((f): [string, () => string] => [f, () => fs.readFileSync(f, 'utf8')]);
    const read = texts.map(([name, text]) => {
      try { return JSON.parse(text()) as PageDrawn; } catch (e) { return refuse(`the part ${name} can not be read: ${String((e as Error).message)}`); }
    });
    const id = read[0]?.page ?? refuse('--join takes the files of all parts of one page');
    if (!allPageIds().includes(id) || update) refuse(update ? '--join never writes: draw the page with --parts and --update' : `no page ${id} in this tree`);
    const r = await judgePage(id, read, { update: false });
    const to = arg('json');
    if (to) fs.writeFileSync(to, JSON.stringify(r, null, 1));
    // As below: an immediate exit cuts a pipe after 128 KB, and with it the problems and the last line.
    await new Promise<void>((res) => { process.stdout.write(`${r.problems.map((p) => `${p.file}  [pages/${p.rule}]  ${p.message}\n    -> ${p.fix}\n`).join('')}${summaryRow(r)}\n`, () => res()); });
    process.exit(r.problems.length ? 1 : 0);
  }
  if (page) {
    const { freezeClock, seedRandom } = await import('./clock');
    freezeClock();
    seedRandom();
    const { renderPage } = await import('./render');
    let drew = false;
    const how: DrawOptions = { update, strict, render: async (o) => { const s = await renderPage(o); if (!drew) { drew = true; process.stderr.write(`${FIRST_FRAME_MARK}\n`); } return s; }, ...(framesOut ? { framesOut } : {}) };
    const r = part ? await drawPage(page, { ...how, part }) : await runPageGoldens(page, how);
    // Exit only once the line is out: a large write to a pipe is cut by an immediate exit.
    await new Promise<void>((res) => { process.stdout.write('\nGOLDEN_RESULT ' + JSON.stringify(r) + '\n', () => res()); });
    process.exit(0);
  }
  const all = allPageIds();
  let ids = arg('pages')?.split(',').filter((x) => all.includes(x)) ?? all;
  if (process.argv.includes('--affected')) {
    const sel = affectedPages(ids);
    process.stdout.write(`affected: ${sel.length} of ${ids.length} pages\n${sel.map((x) => `  ${x.id}: ${x.why}`).join('\n')}\n`);
    ids = sel.map((x) => x.id);
  }
  const jobs = Math.max(1, Number(arg('jobs') ?? 1) || 1);
  if (part) {
    const out = arg('out') ?? refuse('--part needs --out <file>');
    if (ids.length !== 1 || arg('pages') !== ids[0]) refuse('--part draws one page of this tree: --pages <id>');
    // Before the first frame: a file that can not be written there (netns.sh shows a run only its own tree) is said now, and
    // one that stays empty is no part.
    try { fs.writeFileSync(out, ''); } catch (e) { refuse(`--out ${out} can not be written: ${String((e as Error).message)}`); }
    const r = await runGoldenPages(ids, { part, update, ...(framesOut ? { framesOut } : {}) });
    const d = r.drawn?.[0];
    for (const p of r.died) process.stdout.write(`${p.file}  [pages/${p.rule}]  ${p.message}\n    -> ${p.fix}\n`);
    if (!d) process.exit(1);
    fs.writeFileSync(out, JSON.stringify(d));
    process.stdout.write(`part ${part.k}/${part.n} of ${d.page}: ${d.cases.length} of ${d.all.length} cases, ${d.cases.reduce((a, c) => a + c.frames, 0)} frames in ${(r.ms / 1000).toFixed(0)} s, ${d.cases.reduce((a, c) => a + c.problems.length, 0)} problems so far (no verdict: --join gives it)\n`);
    process.exit(0);
  }
  const r = await runGoldenPages(ids, { jobs, update, parts, ...(framesOut ? { framesOut } : {}) });
  const frames = r.results.reduce((a, x) => a + x.frames, 0);
  const problems = [...r.died, ...r.results.flatMap((x) => x.problems)];
  process.stdout.write(`\n${r.results.length} pages, ${frames} frames in ${(r.ms / 1000).toFixed(0)} s (jobs ${jobs}); ${problems.length} problems; zero placeholders: ${r.results.filter((x) => x.zeroPlaceholders).length}/${r.results.length}\n`);
  const j = arg('json');
  if (j) fs.writeFileSync(j, JSON.stringify(r, null, 1));
  process.exit(problems.length ? 1 : 0);
}
