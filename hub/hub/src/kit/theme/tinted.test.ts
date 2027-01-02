// @vitest-environment node
// Text on the grounds a made theme's tint seeds move (rules.ts TINTED_GROUNDS, tintedTextProblems, run by madeProblems
// only). The census: every rule in the Hub's stylesheets that paints a background with a token a tint seed moves
// (directly, or through a custom property that a background reads anywhere), or that sets such a custom property, is
// named below with what it carries; every text pair it names is judged by tintedTextProblems; a rule that is added,
// renamed or changed to paint a tinted ground fails until it is named. Which tokens the seeds move is measured, not
// listed: derive() on Hoody's seeds against the same seeds with one tint seed changed, every token of Hoody's map
// resolved in both. The tint seeds are line, accent, ok and link: the other seeds are the grounds and plates every
// text token is already judged on (rules.ts GROUNDS, OPAQUE, the press and hover washes) or the inks themselves.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import postcss, { type AtRule, type Container, type Declaration, type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';
import { DEFAULT, HIGHLIGHTS, tokenMap } from '../../app/conformance/lookTokens';
import { colour } from './colour';
import { HOODY_SEEDS, derive, type Mode } from './derive';
import { familyOf, madeProblems, TEXT, TINTED_GROUNDS, tintedInks, tintedTextProblems, type TintedGround } from './rules';
import type { Role, ThemeSeeds } from './schema';
import GEN from './tokens.gen.json';

const SRC = join(import.meta.dirname, '..', '..');
const MODES: readonly Mode[] = ['light', 'dark'];
/** The custom properties a value reads; `var(` is case-blind, as the browser reads it (`VAR(--hx-acc)`). */
const refs = (v: string) => [...v.matchAll(/var\(\s*(--[\w-]+)/gi)].map((m) => m[1]!);
const norm = (v: string) => v.replace(/\s+/g, ' ').trim();

/** The seeds whose colour tints a ground (a wash, a plate, a hairline) rather than being a ground or an ink. */
const TINT_ROLES: readonly Role[] = ['line', 'accent', 'ok', 'link'];

/** A made theme's map: Hoody's tokens of a mode with derive's values laid over them. */
const madeMap = (s: ThemeSeeds, mode: Mode) => new Map([...tokenMap(DEFAULT, mode), ...derive(s, mode)]);
const withRole = (mode: Mode, role: Role, v: string): ThemeSeeds => ({
  ...HOODY_SEEDS,
  colours: { ...HOODY_SEEDS.colours, [mode]: { ...HOODY_SEEDS.colours[mode], [role]: v } },
});
/** Every token of Hoody's map whose resolved colour moves with a tint seed, in either mode. */
function tintedTokens(): Set<string> {
  const out = new Set<string>();
  for (const mode of MODES) {
    const base = madeMap(HOODY_SEEDS, mode);
    for (const role of TINT_ROLES)
      for (const v of ['#000000', '#ffffff', '#808080', '#ff0000', '#00ffff', '#999999']) {
        const m = madeMap(withRole(mode, role, v), mode);
        for (const n of base.keys()) {
          /** Whether the token's colour moved; a token that is not a plain colour (a length, a shadow) is no ground. */
          const moved = (): boolean => {
            const a = colour(base, n);
            const b = colour(m, n);
            return a.some((x, i) => Math.abs(x - b[i]!) > 1e-6);
          };
          try {
            if (moved()) out.add(n);
          } catch {
            // not a plain colour: taken below if its value names a tinted token
          }
        }
      }
  }
  // A token the reader cannot take as one colour (a gradient, a ring) is tinted when its value names a tinted token.
  const hoody = MODES.map((m) => tokenMap(DEFAULT, m));
  for (let grew = true; grew; ) {
    grew = false;
    for (const map of hoody)
      for (const [n, v] of map)
        if (!out.has(n) && refs(v).some((r) => out.has(r))) {
          out.add(n);
          grew = true;
        }
  }
  return out;
}

type Sheet = { readonly file: string; readonly css: string };

/** The Hub's stylesheets a page can load: every .css under src but the token sheets (tokens.css, night.css) and the shipped looks. */
function stylesheets(dir = SRC): Sheet[] {
  const out: Sheet[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && p !== join(SRC, 'kit', 'themes')) out.push(...stylesheets(p));
    } else if (e.name.endsWith('.css') && p !== join(SRC, 'kit', 'tokens.css') && p !== join(SRC, 'kit', 'night.css')) out.push({ file: relative(SRC, p).split(sep).join('/'), css: readFileSync(p, 'utf8') });
  }
  return out.sort((x, y) => (x.file < y.file ? -1 : 1));
}

/** One block that paints a tinted ground or sets a custom property a background reads that reaches one: its key (file,
 *  then every enclosing at-rule and selector, outermost first), the tinted tokens it paints, the Hoody tokens its text
 *  colour reaches (its own `color`, and any custom property it sets that a `color` reads), and what it paints, as
 *  written (whitespace collapsed). */
interface Painted {
  key: string;
  grounds: Set<string>;
  inks: Set<string>;
  paints: string[];
}

const BACKGROUND = /^background(?:-color|-image)?$/;
/** A declaration's property as the browser reads it: custom properties keep their case, every other is case-blind. */
const propOf = (d: Declaration) => (d.prop.startsWith('--') ? d.prop : d.prop.toLowerCase());
/** A block's place: every enclosing at-rule and selector, outermost first. */
function placeOf(block: Container): string {
  const parts: string[] = [];
  for (let p: Container | undefined = block; p && p.type !== 'root'; p = p.parent as Container | undefined) {
    if (p.type === 'atrule') parts.unshift(norm(`@${(p as AtRule).name} ${(p as AtRule).params}`));
    else if (p.type === 'rule') parts.unshift(norm((p as Rule).selector));
  }
  return parts.join(' ');
}

/** Every block of `sheets` that paints a tinted ground, following custom properties: a property that any stylesheet
 *  sets to a value reaching a token reaches it everywhere, and a block that sets a property a background reads counts
 *  as painting what it reaches. Declarations are read wherever they stand, in a rule or in an at-rule nested in one. */
function paintedRules(sheets: readonly Sheet[], tinted: ReadonlySet<string>, hoody: ReadonlyMap<string, string>): Painted[] {
  const roots = sheets.map((s) => ({ file: s.file, root: postcss.parse(s.css) }));
  const local = new Map<string, Set<string>>();
  const bgRead = new Set<string>();
  const colourRead = new Set<string>();
  for (const { root } of roots)
    root.walkDecls((d) => {
      const prop = propOf(d);
      if (prop.startsWith('--')) {
        if (!local.has(prop)) local.set(prop, new Set());
        for (const r of refs(d.value)) local.get(prop)!.add(r);
      }
      if (BACKGROUND.test(prop)) for (const r of refs(d.value)) bgRead.add(r);
      if (prop === 'color') for (const r of refs(d.value)) colourRead.add(r);
    });
  // A property read by a property a background (or a text colour) reads is read by it too.
  for (const read of [bgRead, colourRead])
    for (let grew = true; grew; ) {
      grew = false;
      for (const p of [...read])
        for (const r of local.get(p) ?? [])
          if (!read.has(r)) {
            read.add(r);
            grew = true;
          }
    }
  /** The Hoody tokens a name reaches through the stylesheets' own custom properties. */
  const reach = (name: string, seen = new Set<string>()): Set<string> => {
    const out = new Set<string>();
    if (seen.has(name)) return out;
    seen.add(name);
    if (hoody.has(name)) out.add(name);
    for (const r of local.get(name) ?? []) for (const t of reach(r, seen)) out.add(t);
    return out;
  };
  const reachAll = (v: string) => refs(v).flatMap((x) => [...reach(x)]);
  const out: Painted[] = [];
  for (const { file, root } of roots) {
    const blocks = new Map<Container, Declaration[]>();
    root.walkDecls((d) => {
      const b = d.parent as Container;
      if (!blocks.has(b)) blocks.set(b, []);
      blocks.get(b)!.push(d);
    });
    for (const [block, decls] of blocks) {
      const grounds = new Set<string>();
      const inks = new Set<string>();
      const paints: string[] = [];
      for (const d of decls) {
        const prop = propOf(d);
        const custom = prop.startsWith('--');
        if (BACKGROUND.test(prop) || (custom && bgRead.has(prop))) {
          paints.push(norm(d.value));
          for (const t of reachAll(d.value)) if (tinted.has(t)) grounds.add(t);
        }
        if (prop === 'color' || (custom && colourRead.has(prop))) for (const t of reachAll(d.value)) inks.add(t);
      }
      if (grounds.size) out.push({ key: `${file} | ${placeOf(block)}`, grounds, inks, paints });
    }
  }
  return out;
}

/** What a painting block carries: `on`, the TINTED_GROUNDS grounds text is read on, and `bare`, each other tinted
 *  token it paints with why no text is read on it; `none`, no text on any of it (why); or `not`, the tinted value never
 *  reaches it (why: the custom property that could carry one is set here to an untinted value, and the tinted value
 *  belongs to another module's class, which CSS modules keep off this element). */
type Row = { readonly on: readonly string[]; readonly bare?: Readonly<Record<string, string>> } | { readonly none: string } | { readonly not: string };
const LINE = 'a hairline, rule or separator: no text on it';
const DOT = 'a dot, pip, swatch or small square: no text on it';
const BAR = 'a bar, edge, stripe or progress segment: no text on it';
const ICON = 'an icon square or mark (a mark pair, not text): no text on it';
const NOTICE = "--nt-fill is set here to the notice fills only (calm, warn, danger); the soft accent is Band's own .accent";
const PLATE = "--plate is set here to its own plate; the accent plates are Button's .primary";
const EDGES = 'the edge around a pane or a drawn screen: no text on it';
const FRAME = "the menu's own names for its frame and rules, painted beside its rows: the rows read on --pop-bg and --pop-hover";
const SAID = "the names a person's own messages are drawn with, set here and painted by the message (its ground is judged as --me-bg)";
const COUNT = "the neutral plate of a count, --hx-fill (rules.ts GROUNDS); no count stands in a person's own message, where that name is --me-bg";
const OFF = 'a field that is off: its words are quiet on purpose, and it stands in no message, where --hx-fill is --me-bg';
const WAITING = 'the paler plate of an answer whose press does not count yet: it is off until then';
const TABS = 'the line around the open tab; the tabs read on the ground of their row';
const OWN = "a computer's own colour, gray where it has none: its sign is dark or white by which of them reads on it";
const DIAGRAM = "a diagram's own name --ground (Diagram.module.css: the page's ground, a shade deeper); the tints are of other sheets that use the same name";
const TONE = "a seventh of a group's state colour over the card, handed over in --tone, which no judge can read";
const FOUND = 'a found word marked in the yellow, by day three quarters of it and at night a quarter (light-dark(), which no judge can read)';
const GLASS = 'the glass and the frame of a computer drawn small: what it shows is its own screen';
const LIT = "the lit head of an area: a quiet share of the yellow or the green, by day and at night (light-dark(), which no judge can read); the same share of the yellow by day is judged for Home's own area (now.module.css .now)";
const LIT_COUNT = 'a lit count in one of two pairs set here together: the yellow with its dark ink, the green with --hx-on-ink; each pair is judged as its ground (--hx-acc, --hx-ok)';
const LAMP_COUNT = "a number on a lamp: .count sets the lamp and its ink in colours of its own, read in theme.tokens-contrast.test.ts; the names of the plain lamp's green do not reach it";
const STEP = 'the line colour under the pointer, on a small arrow of a picker';
const RUNLINE = "the run list's own line colour under the pointer (10% of the ink there, set in run.module.css), not the theme's token of that name";
const PICKNAMES = "the picker's own names for its colours, painted by its parts, which are named below where they carry a tint";
const PICKED = "a chosen tile: 6% of the picker's own blue over its card";
const SKIN = 'the names of a look (its windows and buttons), painted by the parts that read them';
const CORNER = "the cut corner of a band in the band's own fill, over the page: no text reaches it";
const FRAMEROW = 'the frame of a card, 1 px around its preview: no text on it';
const GLASSNONE = "the light on a drawn computer's glass: no text on it";
const FACE = "an answer's edge and face, set as names here and painted by its ::before: a share of the accent under the pointer, of the blue once it is picked";
const FACE2 = 'the face of an answer, by its state (the names above)';
const ADDED = 'the tint of an added line, a tenth of the ok colour set on .sheet and judged there';
const MENUNAMES = "the menu's own names, painted by its rows: the row one is on is judged as --here-bg";
const MENU_LINK = 'in a side panel --here is a share of the link colour: judged where it is set (pages/ai/parts/PanelChat.module.css)';
const WAITS = 'the first picture while the page loads: plain plates, no text';
const GAPS = 'gap lines: every cell paints --hx-card over it';
const COUNT_BTN = "a plate in --hx-fill (rules.ts GROUNDS); in a person's own message that name is --me-bg, judged for every text";
const EDGE = "the plate's edge, drawn in the border box: the label reads on the plate";
const ACC = ['--hx-acc'];
const SOFT = ['--hx-acc-soft'];
const RAIL = ['--hx-card-rail'];
const ME = ['--me-bg'];
const ASK = ['--ask-bg'];
const HERE = ['--here-bg'];
const RUNS = ['--run-ground'];
const OK = ['--hx-ok'];
const BLUE = ['--hx-blue'];
const BLUETEXT = ['--hx-blue-text'];
const BLUEBAR = ['--hx-selected-bar'];

const TAG_OK = ['--hx-tag-ok-bg'];
const BANDS = ['--hx-acc-soft', '--hx-notice-ok', '--ask-bg'];
/** The band of a restart takes the fill of a lit area (states/UpdateBand.module.css); the names of the green come along with it. */
const LIT_BAND = { '--hx-acc': LIT, '--hx-ok-t': LIT, '--hx-ok': LIT };
const FOCUS = 'the focus line: no text on it';
const SIDE_ADD = 'a thin share of it under an added line: kit/chat/side/side.tint.test.ts judges every code colour on that mix';

/** The grounds painted in the blue that carry text, beside TINTED_GROUNDS: they stand here because code may not name the blue
 *  (hub/no-raw-color). Read as those are: for Hoody's own map and seeds and for the planted themes below. */
const BLUE_GROUNDS: Readonly<Record<string, TintedGround>> = {
  '--hx-blue': { under: [], text: false, inks: ['--hx-card', '--hx-bg'] },
  '--hx-blue-text': { under: [], text: false, inks: ['--hx-card'] },
  'color-mix(in srgb, var(--hx-blue) 8%, var(--hx-card))': { under: [], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue) 9%, var(--hx-card))': { under: [], text: true, inks: ['--hx-link'] },
  'color-mix(in srgb, var(--hx-blue) 6%, var(--hx-card))': { under: [], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue-text) 7%, var(--hx-card))': { under: [], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue) 7%, transparent)': { under: ['--hx-bg', '--hx-card', '--hx-raised'], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue) 9%, transparent)': { under: ['--hx-bg', '--hx-card', '--hx-raised'], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue) 11%, transparent)': { under: ['--hx-bg', '--hx-card', '--hx-raised'], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue) 12%, transparent)': { under: ['--hx-bg', '--hx-card', '--hx-raised'], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue) 18%, transparent)': { under: ['--hx-bg', '--hx-card', '--hx-raised'], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-blue-text) 7%, transparent)': { under: ['--hx-bg', '--hx-card', '--hx-raised'], text: true, inks: [] },
};
const ALL_GROUNDS: Readonly<Record<string, TintedGround>> = { ...TINTED_GROUNDS, ...BLUE_GROUNDS };

/** Every block of the Hub's stylesheets that paints a tinted ground. */
const CENSUS: Readonly<Record<string, Row>> = {
  'app/DevToolbar.module.css | .btn[aria-pressed="true"]': { on: ACC },
  "kit/agent/ConvHeader.module.css | .dot[data-state='running']": { none: DOT },
  // Allow once while a press does not count yet: the waiting plate of Button's .primary.
  'kit/agent/Conversation.module.css | .approvalActions > button:first-child[data-standing]': { on: [], bare: { '--hx-btn-off-line': EDGE } },
  'kit/agent/Conversation.module.css | .flash': { on: SOFT },
  'kit/agent/SessionView.module.css | .work[data-phase=waiting] .workMark': { none: ICON },
  'kit/base.css | ::selection': { on: SOFT },
  // The side panel's changed lines: a thin share of the ok colour, set on the panel and painted by an added line.
  'kit/chat/side/side.module.css | .bench': { on: [], bare: { '--hx-ok': SIDE_ADD } },
  'kit/chat/side/side.module.css | .news': { none: DOT },
  "kit/chat/side/side.module.css | .codeLine[data-t='+']": { on: [], bare: { '--hx-ok': SIDE_ADD } },
  'kit/controls/Button.module.css | .button': {
    on: ['--hx-acc', '--hx-acc-hover', '--hx-acc-press'],
    bare: { '--hx-btn-primary-line': EDGE, '--hx-btn-off-line': EDGE, '--hx-line': EDGE, '--hx-topbar-line': EDGE, '--hx-line-strong': EDGE, '--hx-blue': EDGE, '--me-bg': COUNT_BTN },
  },
  'kit/controls/Button.module.css | .primary': { on: ACC, bare: { '--hx-btn-primary-line': EDGE } },
  'kit/controls/Button.module.css | .primary[data-hovered]': { on: ['--hx-acc-hover'], bare: { '--hx-btn-primary-line': EDGE } },
  'kit/controls/Button.module.css | .primary[data-pressed]': { on: ['--hx-acc-press'], bare: { '--hx-btn-primary-line': EDGE } },
  "kit/controls/Button.module.css | .primary:is([data-disabled], [aria-disabled='true']):not([data-pending])": { on: [], bare: { '--hx-btn-off-line': EDGE } },
  'kit/controls/Button.module.css | .button.bubble': { not: PLATE },
  'kit/controls/CountBadge.module.css | .accent': { on: ACC },
  'kit/controls/PressFeedback.module.css | .holdHead::after': { none: BAR },
  'kit/controls/SegmentedControl.module.css | .pricing .badge': { on: TAG_OK },
  "kit/controls/Tabs.module.css | .badge[data-tone='attention']": { on: ACC },
  // The line under a table's header, drawn on over the bar's room beside its fill.
  'kit/data/DataTable.module.css | .framed:is([data-table-cut]:not(.rail), [data-list-own], :global([data-list-home]) *) > .scroll:not(:has(> .ledger))': { none: LINE },
  'kit/data/DataTable.module.css | .framed[data-table-cut]:not(.rail):has(> .scroll > .cards)': {
    on: [],
    bare: { '--cards-frame-line': 'The table edge takes its stroke from currentColor. Group text reads on --cards-group-fill (theme.tokens-contrast.test.ts).' },
  },
  'kit/data/DataTable.module.css | .wrap > .scroll': { none: LINE },
  'kit/data/DataTable.module.css | .scroll:has(> .ledger)': { none: LINE },
  'kit/data/DataTable.module.css | @media (forced-colors: none) .wrap[data-fill]:not(.rail) > .scroll:has(> .table > .thead:not(.srOnlyHead)), .wrap:not(.rail) > .capped:has(> .table > .thead:not(.srOnlyHead))': { none: LINE },
  'kit/data/DataTable.module.css | .chipWrap': { not: PLATE },
  'kit/data/DataTable.module.css | .menuSep': { none: LINE },
  "kit/data/DataTable.module.css | .tr[data-mark='acc']": { on: ['--dt-mark-wash-acc'] },
  'kit/data/DataTable.module.css | .tr[data-mark]:not(.selected, .active) > td': { on: ['--dt-mark-wash-acc'] },
  'kit/data/DataTable.module.css | .table:not(.list) .thead th:not(.thCheck) + th:not(.thActions), .table:not(.list) .tr > td:not(.tdCheck) + td:not(.tdActions)': { none: LINE },
  'kit/data/DataTable.module.css | @container cards-rail (width >= 940px) .cardsRail .cardCell::before': { on: RAIL },
  'kit/data/DataTable.module.css | .rail .groupCount[data-attention]': { on: ACC },
  'kit/data/Display.module.css | .tag': { on: [...SOFT, ...TAG_OK] },
  'kit/data/Display.module.css | .dot': { none: DOT },
  'kit/data/Display.module.css | .dotLive::after': { none: DOT },
  'kit/data/Display.module.css | .ok, .tag_ok': { on: TAG_OK, bare: { '--hx-tag-ok-dot': DOT } },
  'kit/data/Display.module.css | .accent, .tag_accent': { on: SOFT, bare: { '--hx-acc': DOT } },
  'kit/data/Display.module.css | .tag_mark': { on: SOFT },
  'kit/data/Display.module.css | .ssDot_ok': { none: DOT },
  'kit/data/Display.module.css | .ssDot_accent': { none: DOT },
  'kit/data/Display.module.css | .balancePip': { none: DOT },
  'kit/data/Display.module.css | .cd_ok': { none: DOT },
  'kit/data/Display.module.css | .cd_accent': { none: DOT },
  'kit/data/Ids.module.css | .lineIns': { on: [], bare: { '--hx-ok': 'a thin share of it under an added line of code: kit/data/codeTint.test.ts judges every code colour on that mix' } },
  'kit/data/Marks.module.css | .tone_ok': { none: ICON },
  'kit/data/Marks.module.css | .needsMark': { none: DOT },
  'kit/data/Track.module.css | .state_unknown .node': { none: DOT },
  'kit/data/Track.module.css | .state_done .node': { none: ICON },
  'kit/data/Track.module.css | .across .state_done .node': { none: ICON },
  'kit/forms/Outcome.module.css | .block': { not: NOTICE },
  'kit/layouts/CutFrame.module.css | .owned > .inner::before': { none: BAR },
  'kit/layouts/HeaderReadout.module.css | .bar': { none: BAR },
  'kit/layouts/Layouts.module.css | .navStrip .settingsNav': { none: BAR },
  'kit/layouts/Layouts.module.css | .stripDone .stripNum': { none: ICON },
  'kit/layouts/Layouts.module.css | .stepDone .stepNum': { none: ICON },
  "kit/pickers/ProviderHead.module.css | [data-step='past'] > .n": { none: ICON },
  'kit/steps/StepGuide.module.css | .tick': { none: ICON },
  "pages/bots/parts/link.module.css | .stop[data-step='done'] > .stopMark": { none: ICON },
  "pages/bots/parts/link.module.css | .step[data-step='done'] > .stepMark": { none: ICON },
  'kit/layouts/Layouts.module.css | .flowSegment': { none: BAR },
  'kit/layouts/Layouts.module.css | .flowSegmentNow': { none: BAR },
  'kit/layouts/Layouts.module.css | @container content (width < 840px) .settingsNav': { none: BAR },
  'kit/layouts/PaneSeparator.module.css | .handle:hover::after': { none: LINE },
  'kit/layouts/PaneSeparator.module.css | .handle:focus-visible::after': { none: FOCUS },
  'kit/layouts/PaneStrip.module.css | .needs': { on: ACC },
  'kit/agent/LiveMark.module.css | .px::before': { none: DOT },
  'kit/layouts/RailPane.module.css | .navItem[aria-current]::before': { none: BAR },
  'kit/layouts/RailPane.module.css | .navMark': { none: DOT },
  'kit/layouts/RailPane.module.css | .subStrip': { none: BAR },
  'kit/layouts/SectionMenu.module.css | .item.current::after': { none: BAR },
  'kit/layouts/Splitter.module.css | .splitter::after': { none: LINE },
  'kit/overlays/Dialog.module.css | .centered [data-dialog-primary][data-disabled]': { on: ['--me-bg'], bare: { '--hx-line': EDGE } },
  'kit/overlays/Drawer.module.css | .resizer:focus-visible::after': { none: FOCUS },
  'kit/overlays/Menu.module.css | .sep': { none: LINE },
  'kit/pickers/FileChooser.module.css | .row[data-current]::before, .row[data-chosen]::before': { none: BAR },
  'kit/pickers/ModelChooser.module.css | .option[data-selected]::before': { none: BAR },
  'kit/states/Band.module.css | .accent': { on: SOFT, bare: { '--hx-acc-edge': EDGE } },
  'kit/states/Band.module.css | .ok': { on: ['--hx-notice-ok'], bare: { '--hx-notice-ok-line': EDGE } },
  'kit/states/Band.module.css | .band': { on: BANDS, bare: LIT_BAND },
  'kit/states/Band.module.css | .notice': { on: BANDS, bare: LIT_BAND },
  'kit/states/Band.module.css | .over': { on: BANDS, bare: LIT_BAND },
  'kit/states/UpdateBand.module.css | .update.update': { on: [], bare: { ...LIT_BAND, '--hx-acc-edge': EDGE } },
  'kit/states/ComputerWait.module.css | .body': { not: "--screen-light is set here for the drawn screen, its lamp and the point of the running step; the box's own ground is the card's or none" },
  'kit/states/ComputerWait.module.css | [aria-current] > .point::before': { none: DOT },
  'kit/states/FeaturePlate.module.css | .dot.ok': { none: DOT },
  'kit/states/PanelSummary.module.css | .mark': { none: ICON },
  'kit/states/States.module.css | .outcome': { not: NOTICE },
  'kit/states/Verdict.module.css | .seg_optional, .seg_unknown': { none: BAR },
  'kit/states/Verdict.module.css | .tone_state .seg': { none: BAR },
  'kit/states/Verdict.module.css | .tone_state .seg_done': { none: BAR },
  'kit/tiles/Tile.module.css | .tile': { not: "--chart-lead is set here for the curve and the bars inside (Chart's .one, the Sparkline); the tile paints no ground" },
  'kit/tiles/Tile.module.css | .tile[data-example]': { not: "--chart-next is set here for the second curve and the bars inside (Chart's .two); the tile paints no ground" },
  'kit/tiles/Tile.module.css | .today': { on: ACC },
  'kit/widgets/Chart.module.css | .one': { none: BAR },
  'kit/widgets/Chart.module.css | .two': { none: BAR },
  'kit/widgets/Chart.module.css | .keyLine': { none: BAR },
  'kit/widgets/Chart.module.css | .keyLine.three': { none: BAR },
  'kit/widgets/Chart.module.css | .keyBar': { none: DOT },
  'kit/widgets/PlanCard.module.css | .offer': { on: TAG_OK },
  'kit/widgets/StarButton.module.css | .root > a:is([data-hovered], [data-focus-visible], [data-pressed])': { on: ACC, bare: { '--hx-btn-primary-line': EDGE } },
  'kit/widgets/StarButton.module.css | .root > a[data-pressed]': { on: ['--hx-acc-press'] },
  'kit/widgets/Widgets.module.css | .d_ok': { none: DOT },
  'kit/widgets/Widgets.module.css | .d_accent': { none: DOT },
  'pages/ai/agents/Source.module.css | .add': { on: ['--hx-ok-t'] },
  'pages/ai/auto/workflows/Source.module.css | .add': { on: ['--hx-ok-t'] },
  "pages/ai/new/NewChat.module.css | button.sug[aria-pressed='true']::before": { none: BAR },
  'pages/ai/parts/Pane.module.css | .markRunning': { none: DOT },
  'pages/billing/servers/parts/Detail.module.css | .hardware': { none: GAPS },
  'pages/board/parts/board.module.css | .stripRule': { none: LINE },
  'pages/board/parts/board.module.css | .stripe': { none: BAR },
  'pages/board/parts/board.module.css | .dotLoaded': { none: DOT },
  "pages/board/parts/board.module.css | .tileMark:is([data-glyph='computer'], [data-glyph='terminal'], [data-glyph='browser'], [data-glyph='kit-code'])": { none: ICON },
  "pages/bots/parts/pane.module.css | .working, .activityLine[data-state='working']": { on: TAG_OK },
  'pages/bots/parts/pane.module.css | .freshKey': { on: SOFT },
  'pages/computers/parts/Desktop.module.css | .foot': { on: RAIL },
  'pages/computers/parts/Network.module.css | .flow': { on: RAIL },
  'pages/computers/parts/Network.module.css | .boxMain > .dot, .dot': { none: DOT },
  'pages/computers/parts/parts.module.css | .realmDot': { none: DOT },
  'pages/feed/feed.module.css | .live': { none: DOT },
  'pages/feed/parts/First.module.css | @keyframes first-write 0%': { on: ACC },
  'pages/feed/parts/First.module.css | @keyframes first-write 30%': { on: ACC },
  'pages/feed/parts/First.module.css | @keyframes first-write 60%': { on: ACC },
  'pages/guide/parts/guide.module.css | @container guide (width < 760px) .index': { none: BAR },
  'pages/home/parts/home.module.css | .composer': { on: ['--hx-line'] },
  'pages/home/parts/home.module.css | .tileIcon': { none: ICON },
  'pages/home/parts/home.module.css | .tile:hover, .tile:focus-visible': { none: ICON },
  'pages/home/stage/stage.module.css | .lamp::before': { none: DOT },
  "pages/home/stage/stage.module.css | .lamp[data-lamp='on']": { none: DOT },
  'pages/home/stage/stage.module.css | .pull:not(:hover, :active)::after': { none: LINE },
  'pages/logs/parts/Logs.module.css | @keyframes fresh from': { on: SOFT },
  'pages/logs/parts/Logs.module.css | .out .mark::selection': { on: ['color-mix(in srgb, var(--hx-acc-ink) 30%, var(--hx-acc))'] },
  'pages/logs/parts/Logs.module.css | .mark': { on: ACC },
  'shell/AskDock.module.css | .handle:hover, .handle:focus-visible': { none: LINE },
  'shell/AskDock.module.css | .handle:focus-visible': { none: FOCUS },
  'shell/AskDock.module.css | .realmDot': { none: DOT },
  'shell/AskDock.module.css | .liveOn': { none: DOT },
  'shell/BottomNav.module.css | .current::before': { none: BAR },
  'shell/CommandPalette.module.css | .item[data-focused]::before': { none: BAR },
  'shell/Sidebar.module.css | .sidebar:not(.rail) .group + .group::before': { none: LINE },
  'shell/Sidebar.module.css | .groupLabel::after': { none: LINE },
  'shell/Sidebar.module.css | .live': { none: DOT },
  "shell/Sidebar.module.css | .current::before, .upgrade[aria-current='page']::before": { none: BAR },
  "shell/Sidebar.module.css | .upgrade, .upgrade[aria-current='page']": { on: ['--nav-rent-bg'] },
  "shell/Sidebar.module.css | .upgrade:not([aria-current='page']):is([data-hovered], [data-pressed])": { on: ['--nav-rent-bg-hover'] },
  'shell/Switchers.module.css | .realmDot': { none: DOT },
  'shell/Switchers.module.css | .item[data-selected]::before, .sheetCurrent::before': { none: BAR },
  'shell/Switchers.module.css | .separator': { none: LINE },
  'shell/TopBar.module.css | .context::after, .end::before': { none: LINE },
  "shell/TopBar.module.css | .parts [data-hub-topbar-part='billing:free'] button": { on: [], bare: { '--hx-topbar-line': EDGE } },
  'shell/notices.module.css | .annGoodNews': { none: BAR },
  'standalone/FirstRun.module.css | .barLink[aria-current="page"]': { on: ACC },
  // In the order of the files.
  'ask/Ask.module.css | .userWrap:not([data-incoming]) .user:has(> :only-child, > [data-sent-page]:last-child)': { on: ME },
  'kit/agent/Conversation.module.css | .table th': { on: ME },
  'kit/agent/Conversation.module.css | .proseSent': { on: ME },
  'kit/agent/Conversation.module.css | .recovery': { on: ME },
  'kit/agent/Conversation.module.css | .result::before, .card[data-ask-gate]::before': { none: LINE },
  'kit/agent/Conversation.module.css | .card[data-ask-gate]::after': { on: ASK },
  'kit/agent/Conversation.module.css | .card[data-ask-gate]': { none: LINE },
  'kit/agent/Conversation.module.css | .card[data-ask-gate]:focus-visible': { none: FOCUS },
  'kit/agent/Conversation.module.css | .card[data-ask-gate] .approvalActions > button:first-child:is([data-standing], [data-disabled], [aria-disabled=true]):not([data-pending])': { on: [], bare: { '--hx-acc': WAITING } },
  'kit/agent/Conversation.module.css | .deck > .composerNote.noteAttached[data-strip]': { on: ['color-mix(in srgb, var(--hx-blue) 8%, var(--hx-card))'] },
  'kit/agent/GateDock.module.css | .dock': { on: ASK },
  'kit/agent/GateDock.module.css | :global([data-at-box]:has(+ [data-composer-lane] textarea:focus)) .dock, .dock:has(+ * textarea:focus)': { none: FOCUS },
  'kit/agent/GateDock.module.css | .dock [data-gate-row]': { on: ASK },
  'kit/agent/NeedsBar.module.css | .bar': { on: ASK },
  'kit/agent/SessionView.module.css | .root': { on: [], bare: { '--me-bg': SAID, '--me-line': SAID } },
  'kit/agent/SessionView.module.css | .userWrap:not([data-incoming]) .user:has(> :only-child, > [data-sent-page]:last-child)': { on: ME },
  'kit/agent/SessionView.module.css | .root[data-at-box] .work': { on: [], bare: { '--me-bg': SAID } },
  'kit/agent/SessionView.module.css | :global(:root[data-hx-skin]) .root[data-at-box] .work:not([data-over])': { on: [], bare: { '--me-bg': SAID } },
  'kit/agent/SessionView.module.css | .userState:has(.userStateMark)': { on: ME },
  'kit/agent/SessionView.module.css | .work[data-phase=lost] .workMark': { on: ME },
  'kit/agent/SlashMenu.module.css | .menu': { on: [], bare: { '--menu-line': FRAME } },
  "kit/agent/SlashMenu.module.css | :root[data-hx-theme='dark'] .menu": { on: [], bare: { '--night-pop-line': FRAME } },
  'kit/agent/SlashMenu.module.css | .item[data-focused]::before': { none: BAR },
  'kit/agent/boxEdge.module.css | .edge:focus-visible::after': { none: FOCUS },
  "kit/agent/slim/slim.module.css | .dot[data-state='running']": { none: DOT },
  'kit/chat/Face.module.css | :global(:root[data-hx-skin]) .face:has(.mark):not([data-bare]) .body': { on: ME },
  'kit/chat/Lamp.module.css | .lamp, .count': { none: DOT },
  'kit/chat/Lamp.module.css | .count': { on: [], bare: { '--run-mint': LAMP_COUNT, '--hx-tag-ok-dot': LAMP_COUNT } },
  'kit/chat/before/before.module.css | .row[data-on]': { on: ME },
  'kit/chat/bubbles.module.css | .chat [data-reading] > :is([data-mine], [data-waiting-message])': { on: [], bare: { '--me-bg': SAID, '--me-line': SAID } },
  'kit/chat/bubbles.module.css | .chat [data-mine] > [dir=auto]': { on: ME },
  'kit/chat/run/run.module.css | .all': { on: [], bare: { '--run-line': RUNLINE } },
  'kit/chat/side/side.module.css | .benchHead::before': { on: [], bare: { '--me-bg': TABS, '--hx-acc': TABS, '--hx-ok-t': TABS, '--hx-ok': TABS, '--pop-line': TABS, '--menu-line': TABS, '--night-pop-line': TABS, '--hx-line': TABS } },
  'kit/chat/stateNote.module.css | .start:hover': { on: ME },
  'kit/controls/BareButton.module.css | .bare:hover:not(:disabled)': { on: [], bare: { '--run-line': RUNLINE, '--menu-sep': STEP, '--night-pop-sep': STEP } },
  'kit/controls/CountBadge.module.css | .badge': { on: [], bare: { '--me-bg': COUNT } },
  'kit/controls/joined.module.css | .row': { none: LINE },
  "kit/controls/joined.module.css | .tab.tab:is([data-selected], [aria-selected='true'], [aria-current], [aria-pressed='true'])::after": { none: LINE },
  "kit/controls/joined.module.css | .tab.tab:first-child:is([data-selected], [aria-selected='true'], [aria-current], [aria-pressed='true']):not(li + li > *)::after": { none: LINE },
  "kit/controls/joined.module.css | .tab.tab:first-child:is([data-selected], [aria-selected='true'], [aria-current], [aria-pressed='true']):not(li + li > *):dir(rtl)::after": { none: LINE },
  'kit/data/ComputerSign.module.css | .sign': { on: [], bare: { '--hx-line-strong': OWN } },
  'kit/data/ComputerSign.module.css | .sign[data-off]': { on: [], bare: { '--hx-line-strong': OWN } },
  'kit/data/DataTable.module.css | .menuItem[data-focused]::before': { none: BAR },
  "kit/data/DataTable.module.css | .table [data-file-tile]:not([data-file-tile='art'])": { on: ME },
  'kit/data/DataTable.module.css | :root[data-hx-look="studio"] .wrap > .scroll': { none: LINE },
  'kit/data/DataTable.module.css | :root[data-hx-look="studio"] .table:not(.cards, .icons) > tbody > .tr:is(.selected, .active) > td:first-child::before': { none: BAR },
  'kit/data/DataTable.module.css | :root[data-hx-look="studio"] .refreshBar': { none: LINE },
  'kit/data/DataTable.module.css | :root[data-hx-look="studio"] .refreshBar::after': { none: BAR },
  'kit/data/DataTable.module.css | :root[data-hx-look="studio"] .table:not(.cards, .icons) > tbody > .tr [role="meter"][data-tone="neutral"]': { none: LINE },
  'kit/data/DataTable.module.css | :root[data-hx-look="studio"] .table:not(.cards, .icons) > tbody > .tr [role="meter"][data-tone="neutral"] > span': { none: BAR },
  'kit/data/Display.module.css | .monogram': { on: ME },
  'kit/data/Display.module.css | :root[data-hx-look=studio] .pill:not([data-unsigned], :has(> .dot, > svg))::before, :root[data-hx-look=studio] .pill.accent:has(> svg)::before, :root[data-hx-look=studio] [data-row-state] .pill:has(> svg)::before': { none: DOT },
  'kit/data/FilterFace.module.css | .tone[data-tone="ok"]': { none: DOT },
  'kit/data/FilterWindow.module.css | :is(.kind, .row):is([data-hovered], [data-focus-visible])::before': { none: BAR },
  'kit/data/FilterWindow.module.css | .row[data-selected]': { on: ['color-mix(in srgb, var(--hx-blue) 9%, transparent)'] },
  'kit/data/FilterWindow.module.css | .box[data-on]:not([data-many])': { none: ICON },
  'kit/data/FilterWindow.module.css | .box[data-many][data-on]': { none: ICON },
  'kit/data/Ids.module.css | .chip': { on: ME },
  'kit/data/Ids.module.css | .fieldBox': { on: ME },
  'kit/data/Ids.module.css | .code': { on: ME },
  'kit/data/Ids.module.css | .steps': { on: ME },
  'kit/data/Marks.module.css | .iconMark': { on: ME },
  'kit/data/Marks.module.css | @media (forced-colors: none) :root[data-hx-look=studio] .unreadDot': { none: BAR },
  'kit/data/Picture.module.css | .picture': { on: ME },
  'kit/data/PictureTiles.module.css | .face': { on: ME },
  'kit/data/StateRow.module.css | .picture': { on: ME },
  'kit/data/cells.module.css | :root[data-hx-look=studio] .progress > [role=meter]': { none: LINE },
  'kit/data/cells.module.css | :root[data-hx-look=studio] .progress > [role=meter] > span': { none: BAR },
  'kit/diagram/Diagram.module.css | .view': { on: [], bare: { '--hx-line-strong': DIAGRAM, '--me-bg': DIAGRAM, '--hx-acc': DIAGRAM, '--hx-ok-t': DIAGRAM, '--hx-ok': DIAGRAM } },
  'kit/diagram/Diagram.module.css | .frame': { on: [], bare: { '--me-bg': DIAGRAM, '--hx-acc': DIAGRAM, '--hx-ok-t': DIAGRAM, '--hx-ok': DIAGRAM } },
  'kit/diagram/Diagram.module.css | .chip': { on: [], bare: { '--me-bg': DIAGRAM, '--hx-acc': DIAGRAM, '--hx-ok-t': DIAGRAM, '--hx-ok': DIAGRAM } },
  'kit/diagram/Diagram.module.css | .empty': { on: [], bare: { '--me-bg': DIAGRAM, '--hx-acc': DIAGRAM, '--hx-ok-t': DIAGRAM, '--hx-ok': DIAGRAM } },
  "kit/diagram/DiagramBox.module.css | .box[data-group='works']": { none: BAR },
  'kit/diagram/DiagramBox.module.css | .head': { on: [], bare: { '--hx-ok': TONE } },
  'kit/diagram/DiagramBox.module.css | .state::before': { none: DOT },
  'kit/diagram/DiagramBox.module.css | .wants': { on: ME },
  'kit/diagram/DiagramBox.module.css | .steps i': { none: LINE },
  "kit/diagram/DiagramBox.module.css | .steps [data-on='past']": { none: DOT },
  'kit/forms/AddressListField.module.css | .chip': { on: ME },
  'kit/forms/ChoiceCards.module.css | .choices:not([data-joined]) .choice[data-selected]': { on: ['color-mix(in srgb, var(--hx-blue) 6%, var(--hx-card))'] },
  'kit/forms/ChoiceCards.module.css | @media (forced-colors: none) .head > input:checked': { none: BAR },
  'kit/forms/OtpField.module.css | [data-disabled] .cell': { on: [], bare: { '--me-bg': OFF } },
  'kit/forms/Secret.module.css | .box.codeBox': { on: ME },
  'kit/forms/fieldBox.module.css | .box[data-disabled]': { on: [], bare: { '--me-bg': OFF } },
  'kit/forms/fieldBox.module.css | .box:is(input, textarea)[readonly], .box[data-readonly]': { on: ME },
  'kit/forms/fields.module.css | .field[data-disabled] .slotBox': { on: ME },
  'kit/forms/fields.module.css | .checkbox[data-selected] .box, .checkbox[data-indeterminate] .box': { none: ICON },
  'kit/forms/more.module.css | .option[data-focused]::after': { none: BAR },
  'kit/forms/more.module.css | .radioCard[data-selected], .panelCards .radioCard[data-selected]': { on: ['color-mix(in srgb, var(--hx-blue) 6%, var(--hx-card))'] },
  'kit/forms/more.module.css | .radioCard[data-selected] .radioDot': { none: BAR },
  'kit/layouts/Answer.module.css | .answer mark': { on: [], bare: { '--hx-acc': FOUND } },
  'kit/layouts/AreaFind.module.css | .hit': { on: SOFT },
  'kit/layouts/AreaGroup.module.css | :is(.group, .rest) .leads[aria-current]': { on: HERE },
  'kit/layouts/AreaGroup.module.css | .rows::before': { none: LINE },
  'kit/layouts/AreaGroup.module.css | :is(.group, .rest) .row[aria-current]': { on: HERE },
  'kit/layouts/AreaGroup.module.css | :is(.group, .rest) .row[aria-current]::before': { none: BAR },
  'kit/layouts/Branch.module.css | .branch > li::before, .branch > li::after': { none: LINE },
  'kit/layouts/Layouts.module.css | .progress': { on: ME },
  'kit/layouts/PanelSections.module.css | .layout .rail .menu > button[aria-current]': { on: ['color-mix(in srgb, var(--here-ink) 12%, transparent)'] },
  "kit/layouts/PanelSections.module.css | :global(:root[data-hx-theme='dark']) .rail .menu > button[aria-current]": { on: ['color-mix(in srgb, var(--here-ink) 10%, var(--here-bg))'] },
  'kit/live/live.module.css | .live': { on: [], bare: { '--hx-line-strong': GLASS, '--ask-focus': GLASS } },
  'kit/look/Columns.module.css | .bar': { none: BAR },
  'kit/look/Columns.module.css | .bar[data-none]': { none: LINE },
  'kit/look/Lit.module.css | .tone': { on: [], bare: { '--hx-acc': LIT, '--hx-acc-edge': EDGE } },
  "kit/look/Lit.module.css | .tone[data-lit='runs']": { on: [], bare: { '--hx-ok-t': LIT, '--hx-ok': LIT } },
  'kit/look/Lit.module.css | .head': { on: [], bare: { '--hx-acc': LIT, '--hx-ok-t': LIT, '--hx-ok': LIT } },
  'kit/look/Lit.module.css | .count': { on: [], bare: { '--hx-acc': LIT_COUNT, '--hx-ok': LIT_COUNT } },
  'kit/look/look.module.css | .areaHead::after': { none: LINE },
  'kit/look/look.module.css | .area[data-lit]::before': { none: BAR },
  'kit/look/look.module.css | .area[data-lit] > .areaHead': { on: [], bare: { '--hx-acc': LIT, '--hx-ok-t': LIT, '--hx-ok': LIT } },
  'kit/look/look.module.css | .row[data-selected]': { on: ['color-mix(in srgb, var(--hx-blue) 9%, transparent)'] },
  'kit/look/look.module.css | .state[data-tone="on"] .dot': { none: DOT },
  'kit/look/look.module.css | .tile[data-selected]': { on: ['color-mix(in srgb, var(--hx-blue) 7%, transparent)'] },
  'kit/look/signLine.module.css | .bar::before': { none: BAR },
  'kit/look/signLine.module.css | .bar[data-picked]': { on: ['color-mix(in srgb, var(--hx-blue) 12%, transparent)'] },
  'kit/look/signLine.module.css | .bar[data-picked]:hover': { on: ['color-mix(in srgb, var(--hx-blue) 18%, transparent)'] },
  'kit/mention/mention.module.css | .menu': { on: [], bare: { '--menu-line': FRAME } },
  'kit/mention/mention.module.css | :root[data-hx-theme="dark"] .menu': { on: [], bare: { '--night-pop-line': FRAME } },
  'kit/mention/mention.module.css | :root[data-hx-skin] .menu': { on: [], bare: { '--menu-line': FRAME } },
  'kit/mention/mention.module.css | .line[data-focused]::before': { none: BAR },
  'kit/overlays/BoxList.module.css | .frame': { none: LINE },
  "kit/overlays/HoverCard.module.css | .dot[data-tone='on']": { none: DOT },
  'kit/overlays/InfoTipLabel.module.css | .card[data-placement]': { on: [], bare: { '--hx-line': EDGE } },
  'kit/overlays/Menu.module.css | .popover, .tray, .bubble': { on: [], bare: { '--menu-line': FRAME, '--menu-sep': FRAME } },
  "kit/overlays/Menu.module.css | :root[data-hx-theme='dark'] :is(.popover, .tray, .bubble)": { on: [], bare: { '--night-pop-line': FRAME, '--night-pop-sep': FRAME } },
  'kit/overlays/Menu.module.css | .frame': { none: LINE },
  'kit/overlays/Menu.module.css | .current': { on: ['color-mix(in srgb, var(--hx-focus) 8%, var(--pop-bg))'] },
  'kit/overlays/Menu.module.css | .item[data-focused]::before': { none: BAR },
  'kit/overlays/cutCorner.module.css | .cut.cut': { none: LINE },
  "kit/overlays/rowMark.module.css | .menu [role^='menuitem'][data-focused]:not([data-selected])::before, .ofMenu[data-focused]:not([data-selected])::before, .ofList:is([data-hovered], [data-focus-visible])::before": { none: BAR },
  'kit/path/PlaceLine.module.css | .box': { on: ME },
  'kit/person/GroupMenu.module.css | .item[data-focused]::before': { none: BAR },
  'kit/person/PersonButton.module.css | .face': { on: BLUEBAR },
  'kit/pick/FolderPick.module.css | .open': { on: [], bare: { '--menu-sep': STEP, '--night-pop-sep': STEP } },
  'kit/pick/FolderPick.module.css | .sign:hover': { on: [], bare: { '--menu-sep': STEP, '--night-pop-sep': STEP } },
  'kit/pick/OneLine.module.css | .dot[data-tone="ok"]': { none: DOT },
  'kit/pick/Pick.module.css | .pick': { on: [], bare: { '--menu-sep': PICKNAMES, '--menu-line': PICKNAMES, '--hx-blue': PICKNAMES, '--hx-ok': PICKNAMES } },
  'kit/pick/Pick.module.css | :root[data-hx-theme="dark"] .pick': { on: [], bare: { '--night-pop-sep': PICKNAMES, '--night-pop-line': PICKNAMES, '--night-blue': PICKNAMES } },
  'kit/pick/Pick.module.css | .dot[data-tone="ok"]': { none: DOT },
  'kit/pick/Pick.module.css | .frame': { none: LINE },
  'kit/pick/Pick.module.css | .row[data-hot]:not([aria-disabled="true"])::before': { none: BAR },
  'kit/pick/Pick.module.css | .tick[data-on]': { none: ICON },
  'kit/pick/Pick.module.css | .turn:hover': { on: [], bare: { '--menu-sep': STEP, '--night-pop-sep': STEP } },
  'kit/pick/Pick.module.css | .meter': { none: BAR },
  'kit/pick/Pick.module.css | .meter > i': { none: BAR },
  'kit/pick/Pick.module.css | .tile[data-selected]': { on: [], bare: { '--hx-blue': PICKED, '--night-blue': PICKED } },
  'kit/pick/Pick.module.css | .tileCheck': { none: ICON },
  'kit/pickers/FileChooser.module.css | .row:is([data-hovered], [data-focused]):not([data-current], [data-chosen])::before': { none: BAR },
  'kit/pickers/ProviderHead.module.css | .steps > li + li::before': { none: LINE },
  "pages/files/pc/guide.module.css | .step[data-state='done'] .mark": { none: ICON },
  'kit/pro/pro.css | :root:is(:not([data-hx-look="studio"]), [data-hx-skin]) :is(:is([data-own-title="cards"], [data-ai-place="settings"]) section[data-card-cut]:not([data-card-cut] *, [data-list-home]), [data-own-title="first"] > :first-child > section:first-of-type) > header::after': { none: LINE },
  'kit/pro/pro.css | :root:is(:not([data-hx-look="studio"]), [data-hx-skin]) [data-card-title]::after': { none: LINE },
  'kit/shortform/shortform.module.css | .way[data-on]': { on: ['color-mix(in srgb, var(--hx-blue-text) 7%, var(--hx-card))'] },
  'kit/shortform/shortform.module.css | .way[data-on] > .ring': { none: ICON },
  'kit/shortform/shortform.module.css | :root[data-hx-theme="dark"] .way[data-on] > .ring': { none: ICON },
  'kit/skins.css | :root[data-hx-look][data-hx-theme][data-hx-skin="tonal"]': { on: [], bare: { '--hx-blue': SKIN } },
  'kit/skins.css | :root[data-hx-skin="tonal"] :is([data-area], [data-board])[data-row][aria-current] > span:first-child': { none: ICON },
  'kit/skins.css | :root[data-hx-skin="objects"] [data-runs]': { none: DOT },
  'kit/start/start.module.css | .card[data-selected]': { on: ['color-mix(in srgb, var(--hx-selected-bar) 6%, var(--hx-raised))'] },
  'kit/start/start.module.css | .card[data-selected] .tick': { none: ICON },
  'kit/states/Band.module.css | .band, .notice': { on: [], bare: { '--hx-notice-line': EDGE } },
  'kit/states/Band.module.css | @media (forced-colors: none) .band:not(.flush, .table, [data-window-frame] *, [data-drawer-body] *) &::before, &::after': { none: LINE },
  'kit/states/Band.module.css | @media (forced-colors: none) .band:not(.flush, .table, [data-window-frame] *, [data-drawer-body] *) &::after': { on: [], bare: { '--hx-acc-soft': CORNER, '--hx-notice-ok': CORNER, '--ask-bg': CORNER, '--hx-acc': CORNER, '--hx-ok-t': CORNER, '--hx-ok': CORNER } },
  'kit/states/OffScreen.module.css | .off': { none: EDGES },
  'kit/steps/TryCard.module.css | .card .answers .choice[data-hovered], .card .answers .choice[data-pressed]': { on: ME },
  "kit/steps/TryCard.module.css | .card .answers .choice[aria-pressed='true']": { on: ME },
  "kit/thing/Thing.module.css | .dot[data-tone='on']": { none: DOT },
  'kit/widgets/AgentHintPrompts.module.css | .card[data-selected]': { on: ['color-mix(in srgb, var(--hx-blue) 6%, var(--hx-card))'] },
  'kit/widgets/AgentHintPrompts.module.css | .tick': { none: ICON },
  'kit/widgets/PlanCard.module.css | .actionNote': { on: ME },
  'kit/widgets/Widgets.module.css | .track': { on: ME },
  'pages/account/parts/Profile.module.css | .face': { on: BLUE },
  'pages/ai/auto/cards.module.css | .step:not(:last-child)::before': { none: LINE },
  "pages/ai/auto/cards.module.css | .step[data-now='asks'] .node": { on: ACC },
  'pages/ai/auto/cards.module.css | .rounds > i': { none: LINE },
  'pages/ai/auto/cards.module.css | .loop[data-on] .rounds > i[data-next]': { none: DOT },
  'pages/ai/auto/cards.module.css | .run::after': { none: LINE },
  "pages/ai/auto/cards.module.css | .run[data-state='running']::before": { none: DOT },
  "pages/ai/auto/cards.module.css | .run[data-state='needs']::before": { none: BAR },
  'pages/ai/chatlook/chatlook.module.css | .chat': { on: [], bare: { '--me-bg': SAID, '--me-line': SAID } },
  "pages/ai/chatlook/chatlook.module.css | .chat [data-k='user'] > [data-copy-host]:not([data-incoming]) > div > div:first-child": { on: [], bare: { '--me-bg': SAID } },
  'pages/ai/chatlook/chatlook.module.css | .chat [data-reading] > [data-mine]': { on: [], bare: { '--me-bg': SAID, '--me-line': SAID } },
  'pages/ai/crew/crew.module.css | .logo': { on: ME },
  'pages/ai/crew/crew.module.css | .askGo': { on: ACC },
  'pages/ai/folders/repo/repo.module.css | .sheet': { on: ['color-mix(in srgb, var(--hx-ok) 10%, transparent)'] },
  "pages/ai/folders/repo/repo.module.css | .sign[data-kind='A']": { on: [], bare: { '--hx-ok': ADDED } },
  'pages/ai/knowledge/memory/Memory.module.css | .keptCard:hover::before': { none: LINE },
  'pages/ai/knowledge/shelves/shelves.module.css | .shelf:hover::before': { none: LINE },
  'pages/ai/knowledge/shelves/shelves.module.css | .shelf[aria-current]::before': { none: BAR },
  'pages/ai/knowledge/shelves/shelves.module.css | .drawing': { on: ME },
  'pages/ai/menu/ChatsMenu.module.css | .calls': { on: ACC },
  'pages/ai/menu/ChatsMenu.module.css | .item .current, .item:hover .current': { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'pages/ai/menu/ChatsMenu.module.css | .below.current, .below.current[data-hovered]': { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'pages/ai/menu/Team.module.css | .team .tile[aria-current]': { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'pages/ai/models/more.module.css | .mark': { on: ME },
  'pages/ai/models/now.module.css | .mark': { on: ME },
  'pages/ai/new/start/start.module.css | .kind[aria-selected="true"]': { on: ['color-mix(in srgb, var(--hx-blue-text) 7%, var(--hx-card))'] },
  'pages/ai/new/start/start.module.css | .kindWords em': { on: ACC },
  'pages/ai/parts/Pane.module.css | .leadRuns': { none: DOT },
  'pages/ai/parts/PanelChat.module.css | .face': { on: ['color-mix(in srgb, var(--hx-link) 14%, transparent)'] },
  'pages/ai/settings/Things.module.css | .mark': { on: ME },
  'pages/api/desk.module.css | .socket:has(input:checked)': { on: ['color-mix(in srgb, var(--hx-blue-text) 7%, transparent)'] },
  'pages/apps/launch/run/run.module.css | .way[data-selected]': { on: ['color-mix(in srgb, var(--hx-selected-bar) 6%, var(--hx-raised))'] },
  'pages/apps/launch/run/run.module.css | .way[data-selected] .tick': { none: ICON },
  "pages/apps/launch/run/run.module.css | .tile[aria-pressed='true']": { on: ['color-mix(in srgb, var(--hx-selected-bar) 6%, var(--hx-raised))'] },
  'pages/apps/shelf/shelf.module.css | .tile::after, .first::after': { on: RUNS },
  'pages/apps/shelf/shelf.module.css | :is(.tile, .first)[data-runs]': { on: RUNS },
  'pages/apps/shelf/shelf.module.css | :is(.tile, .first)[data-runs]::before': { none: BAR },
  'pages/apps/shelf/shelf.module.css | .tile:hover::before, .first:hover::before': { none: BAR },
  'pages/apps/shelf/shelf.module.css | .tile:hover::after, .first:hover::after': { on: RUNS },
  'pages/apps/shelf/shelf.module.css | .dots': { none: ICON },
  'pages/billing/free/art.module.css | .art::before': { none: LINE },
  'pages/billing/free/free.module.css | .free::before': { none: BAR },
  'pages/billing/getserver/getserver.module.css | .room': { on: ME },
  'pages/billing/getserver/getserver.module.css | .detail': { on: ME },
  'pages/billing/lineup/lineup.module.css | .blocks i': { none: BAR },
  'pages/billing/lineup/rent.module.css | .bar i': { none: LINE },
  'pages/billing/lineup/rent.module.css | .bar i[data-on]': { none: BAR },
  'pages/billing/movements/Movements.module.css | .bars > i': { none: BAR },
  'pages/billing/movements/Movements.module.css | .in::before, .out::before': { none: BAR },
  'pages/billing/order/order.module.css | .steps li[data-state="done"] .mark': { none: ICON },
  "pages/billing/parts/Funds.module.css | .amount.amount [aria-pressed='true']": { on: ['color-mix(in srgb, var(--hx-blue) 6%, var(--hx-card))'] },
  'pages/billing/parts/Machines.module.css | .mark': { on: ACC },
  'pages/billing/parts/Machines.module.css | .used > bdi[data-level="full"]::before, .lane > bdi[data-level="full"]::before': { on: ACC },
  'pages/billing/parts/have/facts.module.css | .bar': { none: LINE },
  'pages/billing/parts/have/facts.module.css | .bar > i': { none: BAR },
  'pages/billing/usage/usage.module.css | .mark': { on: ACC },
  'pages/billing/usage/usage.module.css | .blocks > i': { none: LINE },
  'pages/billing/usage/usage.module.css | .blocks > i[data-on]': { none: BAR },
  'pages/board/parts/board.module.css | .emptyBody': { on: ME },
  'pages/board/parts/board.module.css | .tileMark': { on: ME },
  'pages/board/parts/board.module.css | .railPart[aria-current]': { on: ['color-mix(in srgb, var(--here-ink) 12%, transparent)'] },
  "pages/board/parts/board.module.css | :global(:root[data-hx-theme='dark']) .railPart[aria-current]": { on: ['color-mix(in srgb, var(--here-ink) 10%, var(--here-bg))'] },
  'pages/board/parts/drawn.module.css | .chat p[data-mine]': { on: ['color-mix(in srgb, var(--hx-link) 14%, var(--hx-card))'] },
  'pages/board/parts/drawn.module.css | .write li[data-on]': { on: ['color-mix(in srgb, var(--hx-link) 8%, transparent)'] },
  'pages/board/parts/ready.module.css | .startCard': { none: FRAMEROW },
  'pages/board/parts/ready.module.css | [data-hovered] > * > .startCard, [data-hovered] > .startCard': { none: FRAMEROW },
  'pages/board/parts/ready.module.css | [data-focus-visible] > * > .startCard, [data-focus-visible] > .startCard': { none: FRAMEROW },
  'pages/board/parts/ready.module.css | .talk > b': { on: ['color-mix(in srgb, var(--hx-link) 14%, var(--hx-card))'] },
  'pages/board/parts/ready.module.css | .did > em': { none: DOT },
  'pages/bots/one/one.module.css | .desk.desk.desk [data-ask-gate] button[data-allows][data-standing]:first-child': { on: ACC, bare: { '--hx-btn-primary-line': EDGE } },
  'pages/bots/parts/pane.module.css | .bubbleUser .message:has(a, button, table, pre, blockquote, ul, ol)': { on: ME },
  'pages/bots/parts/place/desk.module.css | .waits': { on: ACC },
  'pages/bots/parts/place/desk.module.css | .desk.desk.desk [data-ask-gate] button[data-allows][data-standing]:first-child, .desk.desk.desk [data-gate-reads] [data-ask-gate] button[data-allows]:first-child': { on: ACC, bare: { '--hx-btn-primary-line': EDGE } },
  'pages/bots/start/start.module.css | .queue li[data-selected], .queue li[data-selected]:hover': { on: ['color-mix(in srgb, var(--hx-blue) 9%, var(--hx-card))'] },
  'pages/bots/start/start.module.css | .answer:has([data-ask-gate])': { on: ASK },
  'pages/bots/start/start.module.css | .answer[data-here]:has([data-ask-gate])': { on: ASK },
  "pages/bots/start/start.module.css | .answer [data-ask-gate] button[aria-keyshortcuts='Y']:is([data-disabled], [aria-disabled='true'], [data-standing]):not([data-pending])": { on: [], bare: { '--hx-acc': WAITING, '--hx-line-strong': WAITING } },
  'pages/bots/tile.module.css | .tileWaiting > *': { on: ASK },
  'pages/browsers/sample.module.css | .button': { on: OK },
  'pages/browsers/wall.module.css | .bar[data-picked]': { on: ['color-mix(in srgb, var(--hx-blue) 8%, var(--hx-card))'] },
  'pages/browsers/wall.module.css | .tile[data-doing="waits"] .card::before': { none: LINE },
  'pages/browsers/wall.module.css | .tile[data-ticked] .card::before': { none: BAR },
  'pages/browsers/wall.module.css | .rest': { none: LINE },
  'pages/computers/parts/Desktop.module.css | .screen': { on: ME },
  'pages/computers/parts/inside/all/all.module.css | .waiting i': { none: LINE },
  "pages/computers/parts/inside/desktop/desktop.module.css | .screen[data-desktop='asks']": { on: ME },
  'pages/computers/parts/inside/storage/storage.module.css | .point::before': { none: LINE },
  'pages/computers/parts/inside/storage/storage.module.css | .now .mark::after': { none: BAR },
  'pages/computers/parts/wall/wall.module.css | .card:hover::before': { none: LINE },
  'pages/computers/parts/wall/wall.module.css | .glass': { none: GLASSNONE },
  "pages/computers/parts/wall/wall.module.css | .monitor[data-light='wait'] .glass": { none: GLASSNONE },
  'pages/dashboards/List.module.css | .bar': { none: BAR },
  'pages/dashboards/List.module.css | .lines > i': { none: LINE },
  'pages/dashboards/List.module.css | .lamp': { none: DOT },
  'pages/dashboards/List.module.css | .meter': { none: BAR },
  'pages/domains/parts/PointLine.module.css | .stop:not(:last-child) .mark::after': { none: LINE },
  'pages/domains/parts/Way.module.css | .stop:has(+ [data-open]) .sign::after, .stop[data-open] .sign::after': { none: LINE },
  'pages/feed/feed.module.css | .card .answers .choice[data-hovered], .card .answers .choice[data-pressed]': { on: ME },
  "pages/feed/feed.module.css | .card .answers .choice[aria-pressed='true'], .card .answers .plate[data-picked]": { on: ME },
  'pages/feed/feed.module.css | .message': { on: ME },
  'pages/feed/parts/Bots.module.css | .mark[data-yellow]': { on: ACC },
  'pages/feed/parts/Bots.module.css | .cause > b': { on: ME },
  "pages/feed/parts/Desk.module.css | .desk.desk [data-feed-answers]:not([data-versions]) > * > :is([data-variant='bubble'], [data-feed-plate])": { on: [], bare: { '--hx-blue-text': EDGE } },
  "pages/feed/parts/Desk.module.css | .desk.desk [data-feed-answers]:not([data-versions]) > * > :is([data-variant='bubble'], [data-feed-plate])::before": { on: [], bare: { '--hx-acc': FACE2, '--hx-blue': FACE2 } },
  "pages/feed/parts/Desk.module.css | .desk.desk [data-feed-answers]:not([data-versions]) > * > [data-variant='bubble'][data-hovered]": { on: [], bare: { '--hx-acc': FACE } },
  'pages/feed/parts/Desk.module.css | .desk.desk [data-feed-answers]:not([data-versions]) > * > [data-feed-plate][data-picked]': { on: [], bare: { '--hx-blue-text': FACE, '--hx-blue': FACE } },
  'pages/feed/parts/Desk.module.css | .desk.desk [data-answer-go]': { on: ACC },
  "pages/feed/parts/Desk.module.css | .desk.desk [data-feed-answers]:not([data-versions]) > * > :is([data-variant='bubble'], [data-feed-plate])[data-focus-visible]": { none: FOCUS },
  "pages/feed/parts/Run.module.css | .line[data-sign='works'] .dot": { none: DOT },
  'pages/feed/parts/Run.module.css | .plate[data-picked]': { on: ME },
  'pages/files/flow/flow.module.css | .trail': { none: BAR },
  'pages/files/flow/flow.module.css | .dots': { none: BAR },
  "pages/files/places/desk.module.css | .desk[data-files-desk='two'] :global(#files-pane-a):has([data-pane-active])::before, .desk[data-files-desk='two'] :global(#files-pane-b):has([data-pane-active])::before": { none: BAR },
  'pages/guide/parts/start.module.css | .step[data-done] > .number': { none: ICON },
  'pages/home/now/computersRow.module.css | .piece[data-light="soon"] .dot': { none: DOT },
  'pages/home/now/now.module.css | .now, .waits': { on: ['color-mix(in srgb, var(--hx-acc) 26%, var(--hx-card))'], bare: { '--hx-acc-edge': EDGE } },
  'pages/home/now/now.module.css | .sect:has(> .head)': { on: ME, bare: { '--hx-panel-line': EDGE, '--me-line': EDGE } },
  'pages/home/now/now.module.css | .sect[data-lit]:has(> .head)': { on: [], bare: { '--hx-acc-edge': LIT, '--hx-acc': LIT, '--hx-ok': LIT, '--hx-ok-t': LIT } },
  'pages/home/now/now.module.css | .sect > .head': { on: [], bare: { '--me-bg': LIT, '--hx-acc': LIT, '--hx-ok-t': LIT, '--hx-ok': LIT } },
  'pages/home/now/now.module.css | .sect[data-lit] .count': { on: ACC },
  'pages/home/now/now.module.css | .tile': { none: ICON },
  'pages/home/now/now.module.css | .now.now.now.now.now .waits [data-link-row] > a > svg:first-child': { none: ICON },
  'pages/home/now/now.module.css | .waits [data-link-row] a [data-feed-go]': { on: ME },
  'pages/home/parts/steps.module.css | .step[aria-current]': { on: ME },
  'pages/home/parts/steps.module.css | .stepNo': { on: ME },
  'pages/home/parts/steps.module.css | .step[aria-current] .stepNo': { on: BLUETEXT },
  "pages/home/parts/steps.module.css | .step[data-state='done'] .stepNo": { none: ICON },
  'pages/keys/parts/keys.module.css | .maskedCode, .prompt': { on: ME },
  'pages/logs/parts/Logs.module.css | .heads::after': { none: LINE },
  'pages/logs/parts/Logs.module.css | .row::after': { none: LINE },
  'pages/logs/parts/Logs.module.css | .divider': { on: ME },
  'pages/logs/parts/Logs.module.css | .out': { on: ME },
  'pages/logs/parts/Nearby.module.css | .row[data-own]': { on: ['color-mix(in srgb, var(--hx-blue) 11%, transparent)'] },
  'pages/logs/parts/TimeLine.module.css | .turn': { none: BAR },
  'pages/logs/parts/TimeLine.module.css | .kind[data-shown]::before': { on: ['color-mix(in srgb, var(--hx-blue) 9%, transparent)'] },
  'pages/logs/parts/TimeLine.module.css | .ticks': { none: LINE },
  'pages/logs/parts/TimeLine.module.css | .pin': { none: BAR },
  'pages/mail/parts/Inbox.module.css | .rows > li[data-ticked], .rows > li[data-open]': { on: ['color-mix(in srgb, var(--hx-blue) 9%, var(--hx-card))'] },
  'pages/mail/parts/MailDesk.module.css | .main::before, .main::after': { none: EDGES },
  'pages/mail/parts/MailDesk.module.css | .held': { on: ['color-mix(in srgb, var(--hx-blue) 9%, var(--hx-card))'] },
  'pages/mail/parts/MailDesk.module.css | .page:not(#hub-main) section[data-card-cut]::before, .page:not(#hub-main) section[data-card-cut]::after': { none: EDGES },
  'pages/mail/parts/MailList.module.css | .held': { on: ['color-mix(in srgb, var(--hx-blue) 9%, var(--hx-card))'] },
  'pages/mail/parts/MailList.module.css | .dot > span': { none: BAR },
  'pages/mail/parts/MailList.module.css | td:has(.line[data-open])': { on: ['color-mix(in srgb, var(--hx-blue) 9%, var(--hx-card))'] },
  'pages/notes/parts/desk.module.css | .room .page.open section:has(+ [data-pane-edge])::before, .room .surface::before': { none: EDGES },
  'pages/notes/parts/desk.module.css | .person': { on: BLUE },
  'pages/notes/parts/desk.module.css | .room .page:not(.open, :has(.blank))::before, .room .page:not(.open, :has(.blank))::after': { none: EDGES },
  'pages/notifications/parts/Desk.module.css | .joined > div > :last-child > [role="separator"]': { none: LINE },
  'pages/notifications/parts/Desk.module.css | .number': { on: ACC },
  'pages/notifications/parts/NeedsFirst.module.css | .row[aria-current]::before': { none: BAR },
  'pages/notifications/parts/Reach.module.css | .none': { none: LINE },
  'pages/onboarding/arrival.module.css | .path li[data-state="done"] .number': { none: ICON },
  'pages/onboarding/arrival.module.css | .stageHere[data-done] > .stageTile': { none: ICON },
  'pages/programs/run/run.module.css | .screen': { on: ['--hx-line'] },
  'pages/referrals/parts/look.module.css | .stop[data-here]::before': { none: BAR },
  'pages/referrals/parts/look.module.css | .stop:not(:last-child)::after': { none: LINE },
  'pages/schedules/parts/ahead/Brief.module.css | .ten i': { none: LINE },
  "pages/schedules/parts/ahead/Brief.module.css | .ten i[data-run='ok']": { none: DOT },
  'pages/scripts/new/Flow.module.css | .card:disabled': { on: ME },
  'shell/AreaFrame.module.css | .frame > .strip': { none: BAR },
  'shell/AreasMenu.module.css | .menu': { on: [], bare: { '--here-bg': MENUNAMES } },
  'shell/AreasMenu.module.css | .menu .board.on': { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'shell/AreasMenu.module.css | .menu .area.here': { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'shell/AreasMenu.module.css | .menu.menu .title.current': { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'shell/AreasMenu.module.css | .menu .footLink.current':{ on: HERE, bare: { '--hx-link': MENU_LINK } },
  'shell/AreasMenu.module.css | .tree > section > ul > li::before, .tree > section > ul > li::after': { none: LINE },
  'shell/AreasMenu.module.css | .menu .current .go, .menu .all.current, .menu .part.current': { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'shell/AreasMenu.module.css | .wait i': { none: LINE },
  'shell/AreasMenu.module.css | .bar': { on: [], bare: { '--here-bg': MENUNAMES } },
  'shell/AreasWork.module.css | .main.yellow': { on: ACC },
  "shell/AreasWork.module.css | .main[aria-current='page']": { on: HERE, bare: { '--hx-link': MENU_LINK } },
  "shell/AreasWork.module.css | .shows a[aria-current='page']": { on: HERE, bare: { '--hx-link': MENU_LINK } },
  'shell/BottomNav.module.css | :root[data-hx-skin="tonal"] .full .current .icon::before': { none: ICON },
  'shell/BottomNav.module.css | .dot.dotCount': { none: DOT },
  "shell/Switchers.module.css | .stateDot[data-state='running']": { none: DOT },
  'shell/bar/bar.module.css | .field': { on: [], bare: { '--hx-line-strong': EDGE, '--hx-line': EDGE } },
  'shell/bar/connect.module.css | .hoody': { none: ICON },
  'shell/bar/find/frame.module.css | .scopes': { on: [], bare: { '--pop-line': EDGE, '--menu-line': EDGE, '--night-pop-line': EDGE, '--hx-line': EDGE } },
  'shell/firstLook.css | [data-first-look]': { none: WAITS },
  'shell/firstLook.css | [data-first-look] > i:nth-child(5)': { none: WAITS },
  'shell/firstLook.css | [data-first-look] > i:nth-child(6)': { none: WAITS },
};

/** Everything wrong between the census and `sheets`, in words. */
function censusProblems(sheets: readonly Sheet[], tinted: ReadonlySet<string>, hoody: ReadonlyMap<string, string>): string[] {
  const painted = paintedRules(sheets, tinted, hoody);
  const bad: string[] = [];
  const keys = painted.map((p) => p.key);
  for (const k of keys) if (!(k in CENSUS)) bad.push(`not named: ${k}`);
  for (const k of Object.keys(CENSUS)) if (!keys.includes(k)) bad.push(`no such block: ${k}`);
  if (new Set(keys).size !== keys.length) bad.push('a key names two blocks');
  for (const p of painted) {
    const row = CENSUS[p.key];
    if (!row) continue;
    // A block that sets its own text colour carries text, unless it is an icon mark.
    if ('none' in row && p.inks.size && row.none !== ICON) bad.push(`${p.key}: sets text colour ${[...p.inks].join(', ')} but is named as carrying none`);
    if (!('on' in row)) continue;
    const covered = new Set<string>(Object.keys(row.bare ?? {}));
    for (const b of covered) if (!p.grounds.has(b)) bad.push(`${p.key}: bare ${b}, which it does not paint`);
    for (const g of row.on) {
      if (g.startsWith('--')) {
        if (!p.grounds.has(g)) bad.push(`${p.key}: names ${g}, which it does not paint`);
        covered.add(g);
      } else {
        // A mixed ground is judged as written, so the block must paint exactly that text.
        if (!p.paints.some((v) => v.includes(norm(g)))) bad.push(`${p.key}: names ${g}, which it does not paint as written`);
        for (const t of refs(g)) covered.add(t);
      }
      const judged = ALL_GROUNDS[g];
      if (!judged) {
        bad.push(`${p.key}: ${g} is in neither TINTED_GROUNDS nor BLUE_GROUNDS`);
        continue;
      }
      for (const ink of p.inks) if (!tintedInks(judged).includes(ink)) bad.push(`${p.key}: its text colour ${ink} is not judged on ${g}`);
    }
    for (const t of p.grounds) if (!covered.has(t)) bad.push(`${p.key}: paints ${t}, which its row neither names nor calls bare`);
  }
  return bad;
}

describe('the tinted-ground census', () => {
  const tinted = tintedTokens();
  const hoody = tokenMap(DEFAULT, 'light');
  const sheets = stylesheets();

  it('names every block that paints a ground a tint seed moves, and no other; every tinted token it paints is named', () => {
    expect(censusProblems(sheets, tinted, hoody)).toEqual([]);
  });

  it('every TINTED_GROUNDS and BLUE_GROUNDS entry is a ground some block carries text on, and one the seeds move', () => {
    const used = new Set(Object.values(CENSUS).flatMap((r) => ('on' in r ? r.on : [])));
    for (const g of Object.keys(ALL_GROUNDS)) {
      expect(used.has(g), `${g} is judged but no census row names it`).toBe(true);
      expect((g.startsWith('--') ? [g] : refs(g)).some((t) => tinted.has(t)), `${g} is not moved by a tint seed`).toBe(true);
    }
  });

  it('the census finds a new rule, a ground painted through a custom property, and the text colour it sets', () => {
    const planted = [
      { file: 'x/A.module.css', css: '.a { background: var(--hx-card-rail); color: var(--hx-muted); }\n.b { --wash: var(--hx-acc-soft); }' },
      { file: 'x/B.module.css', css: '.c { background: linear-gradient(var(--wash), var(--wash)); }\n@media (width < 600px) { .d { background-color: var(--hx-line); } }\n.e { background: var(--hx-card); }' },
    ];
    const found = paintedRules(planted, tinted, hoody);
    expect(found.map((p) => p.key)).toEqual(['x/A.module.css | .a', 'x/A.module.css | .b', 'x/B.module.css | .c', 'x/B.module.css | @media (width < 600px) .d']);
    expect([...found[0]!.inks]).toEqual(['--hx-muted']);
    expect([...found[2]!.grounds]).toEqual(['--hx-acc-soft']);
  });

  /** The real stylesheets with one changed. */
  const planting = (file: string, change: (css: string) => string) => {
    const at = sheets.findIndex((s) => s.file === file);
    expect(at, file).toBeGreaterThanOrEqual(0);
    const changed = change(sheets[at]!.css);
    expect(changed, `${file}: the plant changed nothing`).not.toBe(sheets[at]!.css);
    return sheets.map((s, i) => (i === at ? { file, css: changed } : s));
  };
  it.each([
    ['a property written in capitals', 'pages/logs/parts/Logs.module.css', (c: string) => `${c}\n.x { BACKGROUND: var(--hx-acc); color: var(--hx-ink); }\n`, 'not named: pages/logs/parts/Logs.module.css | .x'],
    ['a reference written in capitals', 'pages/logs/parts/Logs.module.css', (c: string) => `${c}\n.z { background: VAR(--hx-acc); color: var(--hx-ink); }\n`, 'not named: pages/logs/parts/Logs.module.css | .z'],
    ['a declaration in an at-rule nested in a rule', 'pages/logs/parts/Logs.module.css', (c: string) => `${c}\n.y { @media (width < 1px) { background: var(--hx-acc-soft); } }\n`, 'not named: pages/logs/parts/Logs.module.css | .y @media (width < 1px)'],
    ['a mixed ground changed', 'pages/logs/parts/Logs.module.css', (c: string) => c.replace('var(--hx-acc-ink) 30%, var(--hx-acc)', 'var(--hx-acc-ink) 100%, var(--hx-acc)'), 'which it does not paint as written'],
    ['a text colour set beside a custom property that reaches a tinted ground', 'kit/controls/Button.module.css', (c: string) => c.replace(/(\.primary \{[^}]*?color: )var\(--hx-acc-ink\)/, '$1var(--hx-muted)'), 'its text colour --hx-muted is not judged on --hx-acc'],
  ])('a plant the census must catch: %s', (_, file, change, expected) => {
    const problems = censusProblems(planting(file, change), tinted, hoody);
    expect(problems.some((p) => p.includes(expected)), problems.join('\n')).toBe(true);
  });
});

describe('text on tinted grounds', () => {
  const c = HOODY_SEEDS.colours;
  /** The tinted failures of a seed set, both modes, the charcoal sidebar with light. */
  const tintedOf = (s: ThemeSeeds) =>
    MODES.flatMap((mode) => {
      const t = madeMap(s, mode);
      const side = mode === 'light' ? new Map([...t, ...Object.entries(GEN.charcoal as Record<string, string>)]) : undefined;
      const hoody = tokenMap(DEFAULT, mode);
      return [...madeProblems(t, mode, hoody, side).filter((p) => familyOf(p) === 'tinted'), ...tintedTextProblems(t, hoody, side, BLUE_GROUNDS)]
        .map((p) => `${mode}: ${p}`);
    });

  it("the grounds the seeds move include the card rail, the soft accent, the hairline, the ok wash, a person's own message and the row one is on", () => {
    const tinted = tintedTokens();
    for (const g of ['--hx-card-rail', '--hx-acc-soft', '--me-bg', '--here-bg', '--hx-acc', '--nav-rent-bg', '--dt-mark-wash-acc', '--hx-line', '--hx-ok-t']) expect(tinted.has(g), g).toBe(true);
  });

  it('a black line in light and a white one in dark, with a grey accent, is refused for its keys', () => {
    const p = tintedOf({ ...HOODY_SEEDS, colours: { light: { ...c.light, muted: '#545151', line: '#000000', accent: '#999999' }, dark: { ...c.dark, muted: '#c4bebe', line: '#ffffff' } } });
    expect(p.some((x) => x.startsWith('light: tinted: --hx-muted on --hx-card-rail over')), p.join('\n')).toBe(true);
    expect(p.some((x) => x.startsWith('dark: tinted: --hx-muted on --hx-card-rail over')), p.join('\n')).toBe(true);
  });

  it('strong dark hairlines on one dark ground are refused for the text over the dots of the Ask card', () => {
    const p = tintedOf({ ...HOODY_SEEDS, colours: { light: { ...c.light, muted: '#545151' }, dark: { ...c.dark, ground: '#181818', card: '#181818', raised: '#181818', fill: '#181818', line: '#646464' } } });
    expect(p.some((x) => x.startsWith('dark: tinted: --hx-muted on --hx-line over --hx-card')), p.join('\n')).toBe(true);
    expect(p.some((x) => x.startsWith('dark: tinted: --hx-tag-neutral-ink on --hx-line over --hx-card')), p.join('\n')).toBe(true);
    // The card rail over a card is judged on its own: a raised layer's lower reading does not excuse it.
    expect(p.some((x) => x.startsWith('dark: tinted: --hx-code-purple on --hx-card-rail over --hx-card')), p.join('\n')).toBe(true);
  });

  it('a white ok on a dark ground is refused for the muted mark on the ok wash', () => {
    const p = tintedOf({ ...HOODY_SEEDS, colours: { light: { ...c.light, muted: '#545151' }, dark: { ...c.dark, ground: '#2d2a2a', raised: '#2d2a2a', ok: '#ffffff' } } });
    expect(p.some((x) => x.startsWith('dark: tinted: --hx-muted on --hx-ok-t over')), p.join('\n')).toBe(true);
  });

  it("Hoody's own map, in every mode and highlight and with the charcoal sidebar, meets every floor", () => {
    const charcoal = Object.entries(GEN.charcoal as Record<string, string>);
    for (const mode of MODES)
      for (const hl of ['', ...HIGHLIGHTS]) {
        const h = tokenMap(DEFAULT, mode, hl);
        const side = mode === 'light' ? new Map([...h, ...charcoal]) : undefined;
        expect(tintedTextProblems(h, h, side, ALL_GROUNDS), `${mode} ${hl}`).toEqual([]);
        expect(madeProblems(h, mode, h, side).filter((p) => familyOf(p) === 'tinted'), `${mode} ${hl}`).toEqual([]);
      }
  });

  it("Hoody's seeds through derive meet every floor too", () => expect(tintedOf(HOODY_SEEDS)).toEqual([]));

  it('every text ground reads every text token, and a plate its own inks', () => {
    expect(tintedInks(TINTED_GROUNDS['--hx-card-rail']!)).toEqual([...TEXT]);
    expect(tintedInks(TINTED_GROUNDS['--hx-line']!)).toEqual([...TEXT, '--hx-tag-neutral-ink']);
    expect(tintedInks(TINTED_GROUNDS['--hx-acc-soft']!)).toEqual([...TEXT, '--hx-notice-text']);
    expect(tintedInks(TINTED_GROUNDS['--here-bg']!)).toEqual(['--here-ink', '--hx-link']);
  });

  it('a pair is held to 4.5:1, or to Hoody over the same backdrop where Hoody reads lower, and the charcoal sidebar is judged too', () => {
    const h = tokenMap(DEFAULT, 'light');
    const faint = new Map([...h, ['--hx-card-rail', 'rgb(16 16 16 / 40%)']]);
    expect(tintedTextProblems(faint, h).some((p) => p.startsWith('tinted: --hx-ink on --hx-card-rail'))).toBe(false);
    expect(tintedTextProblems(faint, h).some((p) => p.startsWith('tinted: --hx-muted on --hx-card-rail over --hx-card:'))).toBe(true);
    // Each backdrop has its own floor: Hoody's raised layer made darker lowers only the raised floor.
    const lowRaised = new Map([...h, ['--hx-raised', '#9a9a9a']]);
    const onCard = new Map([...lowRaised, ['--hx-card-rail', 'rgb(16 16 16 / 30%)']]);
    expect(tintedTextProblems(onCard, lowRaised).some((p) => p.startsWith('tinted: --hx-muted on --hx-card-rail over --hx-card:'))).toBe(true);
    const side = new Map([...h, ['--nav-rent-bg', h.get('--nav-rent-ink')!]]);
    expect(tintedTextProblems(h, h, side)).toEqual([expect.stringMatching(/^tinted: --nav-rent-ink on --nav-rent-bg \(charcoal sidebar\): 1\.00:1 under /)]);
  });
});
