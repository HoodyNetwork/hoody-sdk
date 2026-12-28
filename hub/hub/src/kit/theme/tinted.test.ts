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
import { familyOf, madeProblems, TEXT, TINTED_GROUNDS, tintedInks, tintedTextProblems } from './rules';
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

/** The Hub's stylesheets a page can load: every .css under src but the token sheet and the shipped looks. */
function stylesheets(dir = SRC): Sheet[] {
  const out: Sheet[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && p !== join(SRC, 'kit', 'themes')) out.push(...stylesheets(p));
    } else if (e.name.endsWith('.css') && p !== join(SRC, 'kit', 'tokens.css')) out.push({ file: relative(SRC, p).split(sep).join('/'), css: readFileSync(p, 'utf8') });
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
const FAQ_BAR = 'the accent bar at the start edge (--hx-faq-bar-w wide); the question reads on --hx-faq-hover';
const FAQ_BAR_OPEN = "an open question's bar at the start edge (--faq-bar, the accent under the mouse); question and answer read on --hx-faq-open-bg";
const GAPS = 'gap lines: every cell paints --hx-card over it';
const EDGE = "the plate's edge, drawn in the border box: the label reads on the plate";
const ACC = ['--hx-acc'];
const SOFT = ['--hx-acc-soft'];
const RAIL = ['--hx-card-rail'];

const TAG_OK = ['--hx-tag-ok-bg'];
const BANDS = ['--hx-acc-soft', '--hx-notice-ok'];
const FOCUS = 'the focus line: no text on it';

/** Every block of the Hub's stylesheets that paints a tinted ground. */
const CENSUS: Readonly<Record<string, Row>> = {
  'app/DevToolbar.module.css | .btn[aria-pressed="true"]': { on: ACC },
  "kit/agent/ConvHeader.module.css | .dot[data-state='running']": { none: DOT },
  // Allow once while a press does not count yet: the waiting plate of Button's .primary.
  'kit/agent/Conversation.module.css | .approvalActions > button:first-child[data-standing]': { on: [], bare: { '--hx-btn-off-line': EDGE } },
  'kit/agent/Conversation.module.css | .flash': { on: SOFT },
  'kit/agent/SessionView.module.css | .work[data-phase=waiting] .workMark': { none: ICON },
  'kit/base.css | ::selection': { on: SOFT },
  'kit/controls/Button.module.css | .button': {
    on: ['--hx-acc', '--hx-acc-hover', '--hx-acc-press'],
    bare: { '--hx-btn-primary-line': EDGE, '--hx-btn-off-line': EDGE, '--hx-line': EDGE, '--hx-line-strong': EDGE },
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
  'kit/data/Marks.module.css | .tone_ok': { none: ICON },
  'kit/data/Marks.module.css | .needsMark': { none: DOT },
  'kit/data/Track.module.css | .state_unknown .node': { none: DOT },
  'kit/data/Track.module.css | .across .state_done .node': { none: ICON },
  'kit/forms/Outcome.module.css | .block': { not: NOTICE },
  'kit/layouts/CutFrame.module.css | .owned > .inner::before': { none: BAR },
  'kit/layouts/Faq.module.css | .title': { on: ['--hx-faq-bar-bg'] },
  'kit/layouts/Faq.module.css | .item :is(h2, h3, h4, h5, h6) > button[data-hovered]': { none: FAQ_BAR },
  'kit/layouts/Faq.module.css | .item :is(h2, h3, h4, h5, h6) > button[data-hovered]:dir(rtl)': { none: FAQ_BAR },
  'kit/layouts/Faq.module.css | .item[data-expanded]': { none: FAQ_BAR_OPEN },
  'kit/layouts/Faq.module.css | .item[data-expanded]:dir(rtl)': { none: FAQ_BAR_OPEN },
  'kit/layouts/Faq.module.css | .faq:not(.quiet) .item[data-expanded]:has(:is(h2, h3, h4, h5, h6) > button[data-hovered])': { none: FAQ_BAR_OPEN },
  'kit/layouts/HeaderReadout.module.css | .bar': { none: BAR },
  'kit/layouts/Layouts.module.css | .navStrip .settingsNav': { none: BAR },
  'kit/layouts/Layouts.module.css | .stripCurrent .stripNum': { on: ACC },
  'kit/layouts/Layouts.module.css | .flowSegment': { none: BAR },
  'kit/layouts/Layouts.module.css | .flowSegmentNow': { none: BAR },
  'kit/layouts/Layouts.module.css | @container content (width < 840px) .settingsNav': { none: BAR },
  'kit/layouts/PaneSeparator.module.css | .handle:hover::after': { none: LINE },
  'kit/layouts/PaneSeparator.module.css | .handle:focus-visible::after': { none: FOCUS },
  'kit/layouts/PaneStrip.module.css | .needs': { on: ACC },
  'kit/agent/LiveMark.module.css | .px::before': { none: DOT },
  'kit/layouts/RailPane.module.css | .navMark': { none: DOT },
  'kit/layouts/RailPane.module.css | .subStrip': { none: BAR },
  'kit/layouts/SectionMenu.module.css | .item.current::after': { none: BAR },
  'kit/layouts/Splitter.module.css | .splitter::after': { none: LINE },
  'kit/overlays/Dialog.module.css | .centered [data-dialog-primary][data-disabled]': { on: [], bare: { '--hx-line': EDGE } },
  'kit/overlays/Drawer.module.css | .resizer:focus-visible::after': { none: FOCUS },
  'kit/overlays/Menu.module.css | .sep': { none: LINE },
  'kit/pickers/FileChooser.module.css | .row[data-current]::before, .row[data-chosen]::before': { none: BAR },
  'kit/pickers/ModelChooser.module.css | .option[data-selected]::before': { none: BAR },
  'kit/states/Band.module.css | .accent': { on: SOFT },
  'kit/states/Band.module.css | .ok': { on: ['--hx-notice-ok'] },
  'kit/states/Band.module.css | .band': { on: BANDS },
  'kit/states/Band.module.css | .notice': { on: BANDS },
  'kit/states/Band.module.css | .over': { on: BANDS },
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
  'pages/billing/concept/Showroom.module.css | .tiles': { none: GAPS },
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
  "pages/feed/parts/Run.module.css | .line[data-feed-line='working'] .dot": { none: DOT },
  "pages/feed/parts/Run.module.css | .line[data-feed-line='new'] .dot": { none: DOT },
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
  'pages/schedules/parts/New.module.css | .road li:not(:last-child)::before': { none: LINE },
  'pages/schedules/parts/New.module.css | .dot': { none: DOT },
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
  "shell/TopBar.module.css | .parts [data-hub-topbar-part='billing:free'] button": { on: [], bare: { '--hx-line-strong': EDGE } },
  'shell/notices.module.css | .annGoodNews': { none: BAR },
  'standalone/FirstRun.module.css | .barLink[aria-current="page"]': { on: ACC },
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
      const judged = TINTED_GROUNDS[g];
      if (!judged) {
        bad.push(`${p.key}: ${g} is not in TINTED_GROUNDS`);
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

  it('every TINTED_GROUNDS entry is a ground some block carries text on, and one the seeds move', () => {
    const used = new Set(Object.values(CENSUS).flatMap((r) => ('on' in r ? r.on : [])));
    for (const g of Object.keys(TINTED_GROUNDS)) {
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
      return madeProblems(t, mode, tokenMap(DEFAULT, mode), side)
        .filter((p) => familyOf(p) === 'tinted')
        .map((p) => `${mode}: ${p}`);
    });

  it('the grounds the seeds move include the card rail, the soft accent, the FAQ bar, the hairline and the ok wash', () => {
    const tinted = tintedTokens();
    for (const g of ['--hx-card-rail', '--hx-acc-soft', '--hx-faq-bar-bg', '--hx-acc', '--nav-rent-bg', '--dt-mark-wash-acc', '--hx-line', '--hx-ok-t']) expect(tinted.has(g), g).toBe(true);
  });

  it('a black line in light and a white one in dark, with a grey accent, is refused for its keys and its FAQ title', () => {
    const p = tintedOf({ ...HOODY_SEEDS, colours: { light: { ...c.light, muted: '#545151', line: '#000000', accent: '#999999' }, dark: { ...c.dark, muted: '#c4bebe', line: '#ffffff' } } });
    expect(p.some((x) => x.startsWith('light: tinted: --hx-muted on --hx-card-rail over')), p.join('\n')).toBe(true);
    expect(p.some((x) => x.startsWith('dark: tinted: --hx-muted on --hx-card-rail over')), p.join('\n')).toBe(true);
    expect(p.some((x) => x.startsWith('dark: tinted: --hx-ink on --hx-faq-bar-bg')), p.join('\n')).toBe(true);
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
        expect(tintedTextProblems(h, h, side), `${mode} ${hl}`).toEqual([]);
        expect(madeProblems(h, mode, h, side).filter((p) => familyOf(p) === 'tinted'), `${mode} ${hl}`).toEqual([]);
      }
  });

  it("Hoody's seeds through derive meet every floor too", () => expect(tintedOf(HOODY_SEEDS)).toEqual([]));

  it('every text ground reads every text token, and a plate its own inks', () => {
    expect(tintedInks(TINTED_GROUNDS['--hx-card-rail']!)).toEqual([...TEXT]);
    expect(tintedInks(TINTED_GROUNDS['--hx-line']!)).toEqual([...TEXT, '--hx-tag-neutral-ink']);
    expect(tintedInks(TINTED_GROUNDS['--hx-acc-soft']!)).toEqual([...TEXT, '--hx-notice-text']);
    expect(tintedInks(TINTED_GROUNDS['--hx-faq-bar-bg']!)).toEqual(['--hx-ink']);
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
