// The logo colour pairs: the Hoody logo and the Hoody Hub mark are never a yellow mark on a white
// (or near-white) ground, nor a white mark on a yellow ground. The allowed pairs: dark ink on yellow, yellow on dark
// ink, dark ink on light grey or white, light on dark grey or ink. Checked in light and dark, under every highlight.
//
// Three parts, so the rule holds for the places that exist and for the next one:
//   1. INVENTORY: every source file that draws a Hoody or Hub mark (BrandMark, the shared mark geometry, the busy mark,
//      the map pin, the sign-in grid, the Hoody mark icon) is listed here with the places it draws.
//      A new file that draws one fails until it is classified with its pair.
//   2. BINDING: each place names the CSS (or SVG) that paints its mark and its ground; the test reads those rules, so a
//      place whose colour moves to another token fails here, not on a screen.
//   3. PAIRS: each place's mark and ground tokens, resolved from tokens.css in light and dark under the six highlights
//      (Yellow, Mint, Sky, Coral, Lilac, Chalk), pass the rule: neither forbidden pair, 3:1 or more (a graphic's floor,
//      WCAG 1.4.11), dark on a light ground and light on a dark one. The predicate itself is pinned by negative
//      controls (it fails yellow on white and white on yellow). A ground that takes a see-through wash (a table row
//      that is unread, under the pointer or selected) is checked as the eye gets it: the wash laid over the ground.
// Terminal: the terminal Hub draws no logo art (BrandMark.term, icons.glyphs `logo: none`); its cell mark is ink on the
// accent or the accent on ink by its colour tier (term/prim/tokens.ts), outside this file.
// Every look (shell/looks.ts: each kit/themes/<name>.css over tokens.css, app/conformance/lookTokens.ts) is held to the
// same pairs; a look's test names carry its name.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT, LOOK_NAMES, lookLabel, tokenMap } from '../app/conformance/lookTokens';
import { lum, ratio, type RGBA } from './theme/colour';
import { BRAND_PAIRS, brandFault, brandProblems } from './theme/rules';

const SRC = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(SRC, path), 'utf8');
const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '');

// ── Tokens, per theme and highlight ─────────────────────────────────────────────────────────────────────────────────
const tokensCss = strip(read('kit/tokens.css'));

function block(selector: string, optional = false): Map<string, string> {
  const at = tokensCss.indexOf(`${selector} {`);
  const out = new Map<string, string>();
  if (at < 0) {
    if (optional) return out;
    throw new Error(`tokens.css has no block ${selector}`);
  }
  const body = tokensCss.slice(tokensCss.indexOf('{', at) + 1, tokensCss.indexOf('}', at));
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1]!, m[2]!.trim());
  return out;
}

const HIGHLIGHTS = ['', 'mint', 'sky', 'coral', 'lilac', 'chalk'] as const;
const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];
type Highlight = (typeof HIGHLIGHTS)[number];

/** The tokens in force under one theme and highlight, in the cascade order tokens.css writes them (a look: its own
 *  rules after them, by specificity). */
function themeMap(theme: Theme, hl: Highlight, look = DEFAULT): Map<string, string> {
  if (look !== DEFAULT) return tokenMap(look, theme, hl);
  const map = new Map(block(':root'));
  const add = (m: Map<string, string>) => m.forEach((v, k) => map.set(k, v));
  if (theme === 'dark') add(block(':root[data-hx-theme="dark"]'));
  if (hl) {
    add(block(`:root[data-hx-hl="${hl}"]`));
    add(block(':root:is([data-hx-hl="mint"], [data-hx-hl="sky"], [data-hx-hl="coral"], [data-hx-hl="lilac"], [data-hx-hl="chalk"])'));
    if (theme === 'dark') add(block(`:root[data-hx-theme="dark"][data-hx-hl="${hl}"]`, true));
  }
  return map;
}

type RGB = [number, number, number];

function hexRgb(v: string): RGB | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** A token's opaque colour: a hex, a var() chain, or a color-mix in srgb of two of those (the highlight's press). */
function colour(map: Map<string, string>, value: string, depth = 0): RGB {
  if (depth > 20) throw new Error(`token loop at ${value}`);
  const v = value.trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  if (ref) {
    const next = map.get(ref[1]!);
    if (next === undefined) throw new Error(`unknown token ${ref[1]}`);
    return colour(map, next, depth + 1);
  }
  const mix = /^color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*(.+?)\)$/.exec(v);
  if (mix) {
    const a = colour(map, mix[1]!, depth + 1);
    const b = colour(map, mix[3]!, depth + 1);
    const p = Number(mix[2]) / 100;
    return [0, 1, 2].map((i) => a[i]! * p + b[i]! * (1 - p)) as RGB;
  }
  const rgb = hexRgb(v);
  if (!rgb) throw new Error(`not an opaque colour: ${value} (${v})`);
  return rgb;
}

/** A see-through wash token (`rgb(r g b / a%)`, through any var() chain): its colour and how much of it covers. */
function wash(map: Map<string, string>, value: string, depth = 0): { rgb: RGB; alpha: number } {
  if (depth > 20) throw new Error(`token loop at ${value}`);
  const v = value.trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  if (ref) {
    const next = map.get(ref[1]!);
    if (next === undefined) throw new Error(`unknown token ${ref[1]}`);
    return wash(map, next, depth + 1);
  }
  const mix = /^color-mix\(in srgb, (var\(--[\w-]+\)) ([\d.]+)%, transparent\)$/.exec(v);
  if (mix) {
    const alpha = Number(mix[2]) / 100;
    if (!(alpha > 0 && alpha <= 0.6)) throw new Error('Invalid wash opacity');
    return { rgb: colour(map, mix[1]!), alpha };
  }
  const m = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)%\)$/.exec(v);
  if (!m) throw new Error(`not a see-through wash: ${value} (${v})`);
  const alpha = Number(m[4]) / 100;
  // A wash is a tint: an opaque (or nearly opaque) one would be a ground of its own, and belongs in `ground`.
  if (!(alpha > 0 && alpha <= 0.6)) throw new Error(`not a see-through wash: ${value} covers ${m[4]}%`);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], alpha };
}

/** A wash laid over an opaque ground: what is painted behind the mark. */
const under = (ground: RGB, w: { rgb: RGB; alpha: number }): RGB => [0, 1, 2].map((i) => w.rgb[i]! * w.alpha + ground[i]! * (1 - w.alpha)) as RGB;

const hex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

// ── The rule ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Yellow: a light colour whose blue is well below its red and green (the brand's #ef2 and every press of it). */
const isYellow = ([r, g, b]: RGB) => r >= 200 && g >= 200 && b <= 140;
/** White or near-white: every channel at 225 or more (white, the light theme's greys at #e8e8e8 and up). */
const isWhite = ([r, g, b]: RGB) => Math.min(r, g, b) >= 225;

/** Why a mark on a ground breaks the logo colour pairs, or null when the pair is allowed. */
function pairFault(mark: RGB, ground: RGB): string | null {
  if (isYellow(mark) && isWhite(ground)) return `a yellow mark ${hex(mark)} on a white ground ${hex(ground)}`;
  if (isWhite(mark) && isYellow(ground)) return `a white mark ${hex(mark)} on a yellow ground ${hex(ground)}`;
  const r = ratio(mark, ground);
  if (r < 3) return `${hex(mark)} on ${hex(ground)} is ${r.toFixed(2)}:1, under 3:1`;
  const light = lum(ground) > 0.18;
  if (light && lum(mark) >= lum(ground)) return `${hex(mark)} is not darker than its light ground ${hex(ground)}`;
  if (!light && lum(mark) <= lum(ground)) return `${hex(mark)} is not lighter than its dark ground ${hex(ground)}`;
  return null;
}

describe('the logo colour pair predicate', () => {
  it('fails the two forbidden pairs, with the brand yellow and with white', () => {
    const yellow = hexRgb('#eeff22')!;
    const white = hexRgb('#ffffff')!;
    expect(pairFault(yellow, white)).toMatch(/yellow mark/);
    expect(pairFault(yellow, hexRgb('#f0f0f0')!)).toMatch(/yellow mark/);
    expect(pairFault(white, yellow)).toMatch(/white mark/);
    expect(pairFault(hexRgb('#f2f2f2')!, hexRgb('#d3e300')!)).toMatch(/white mark/);
  });

  it('allows the four pairs the rule names', () => {
    const ink = hexRgb('#101010')!;
    expect(pairFault(ink, hexRgb('#eeff22')!)).toBeNull(); // dark ink on yellow
    expect(pairFault(hexRgb('#eeff22')!, ink)).toBeNull(); // yellow on dark ink
    expect(pairFault(hexRgb('#272727')!, hexRgb('#f0f0f0')!)).toBeNull(); // dark ink on light grey
    expect(pairFault(hexRgb('#ededed')!, hexRgb('#18181a')!)).toBeNull(); // light on dark grey
  });

  it('fails a mark that does not stand out, whatever its hue (a light mark on a light ground)', () => {
    expect(pairFault(hexRgb('#3dffb0')!, hexRgb('#f0f0f0')!)).not.toBeNull();
    expect(pairFault(hexRgb('#444444')!, hexRgb('#202023')!)).not.toBeNull();
  });
});

describe('a ground under a see-through wash', () => {
  const map = new Map([
    ['--w', 'rgb(255 255 255 / 55%)'],
    ['--alias', 'var(--w)'],
    ['--solid', '#ffffff'],
    ['--heavy', 'rgb(255 255 255 / 100%)'],
  ]);

  it('is the wash laid over the ground, through a var() chain', () => {
    expect(hex(under(hexRgb('#edeaea')!, wash(map, 'var(--alias)')))).toBe('#f7f6f6');
  });

  it('turns a pair that passes on the bare ground into a fault when the washed ground is too close to the mark', () => {
    const mark = hexRgb('#9a9a9a')!;
    expect(pairFault(mark, hexRgb('#404040')!)).toBeNull();
    expect(pairFault(mark, under(hexRgb('#404040')!, wash(map, 'var(--w)')))).not.toBeNull();
  });

  it('refuses a token that is no wash (an opaque colour, a full cover, an unknown name)', () => {
    expect(() => wash(map, 'var(--solid)')).toThrow(/not a see-through wash/);
    expect(() => wash(map, 'var(--heavy)')).toThrow(/not a see-through wash/);
    expect(() => wash(map, 'var(--none)')).toThrow(/unknown token/);
  });
});

// ── The places ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** A CSS rule's declared value must be exactly this (a binding of the place to its paint). */
interface CssBinding { file: string; selector: string; prop: string; value: string }
/** Or a literal the source must hold (an SVG attribute, a constant). */
interface TextBinding { file: string; text: string }

interface Place {
  name: string;
  /** The mark's token (or a literal colour for the QR, whose ink is its own). */
  mark: string;
  /** The ground's token, as painted right around the mark. */
  ground: string;
  /** The states of a ground that takes a see-through wash: each is a wash token laid over `ground`, or 'bare' for the
   *  ground alone. The pair must pass in every one. Omitted: the ground is always bare. */
  washes?: readonly string[];
  binds: (CssBinding | TextBinding)[];
}

const css = (file: string, selector: string, prop: string, value: string): CssBinding => ({ file, selector, prop, value });
const text = (file: string, t: string): TextBinding => ({ file, text: t });

// A notifications feed row (a DataTable list row in the framed table). Its kind icon is drawn by kindMark in the tone
// the row hands it. Read and unread rows share the card, hover and selection grounds. Also check both optional
// rowMark washes so applying one cannot hide the mark.
const FEED_ROW: (CssBinding | TextBinding)[] = [
  text('pages/notifications/parts/Inbox.tsx', "news: 'logo',"),
  text('pages/notifications/parts/Inbox.tsx', 'const quiet = !isUnread(n);'),
  text('pages/notifications/parts/Inbox.tsx', "return kindMark(KIND_ICON[kind], showsLevel(n) ? (quiet ? QUIET_TONE[levelTone(n)] : levelTone(n)) : quiet ? 'muted' : 'ink', t(`kind.${kind}`));"),
  text('pages/notifications/parts/noticeBits.tsx', '<Icon name={icon} tone={tone} size="sm" label={label} />'),
  css('kit/icons.module.css', '.filled', 'fill', 'currentcolor'),
  css('kit/data/DataTable.module.css', '.framed', 'background', 'var(--hx-card)'),
  css('kit/data/DataTable.module.css', '.tr:hover > td', 'background', 'var(--hx-hover)'),
  css('kit/data/DataTable.module.css', '.selected > td,\n.active > td', 'background', 'var(--hx-selected)'),
];
const FEED_UNREAD: (CssBinding | TextBinding)[] = [
  text('pages/notifications/parts/Inbox.tsx', 'rowMark={(n) => messageRowMark(isUnread(n))}'),
  text('kit/data/MessageRows.tsx', '{unread !== undefined && <UnreadMark unread={unread} label={unreadLabel} />}'),
  css('kit/data/DataTable.module.css', ".tr[data-mark='acc']", '--mark-wash', 'var(--dt-mark-wash-acc)'),
  css('kit/data/DataTable.module.css', ".tr[data-mark='ink']", '--mark-wash', 'var(--dt-mark-wash-ink)'),
  css('kit/data/DataTable.module.css', '.tr[data-mark]:hover', '--mark-wash', 'var(--hx-hover)'),
  css('kit/data/DataTable.module.css', '.tr[data-mark]:not(.selected, .active) > td', 'background-color', 'var(--mark-wash)'),
];
/** The level colours reach the mark only through these two maps (an error or a warning, loud unread and quiet read). */
const FEED_LEVEL: (CssBinding | TextBinding)[] = [
  text('pages/notifications/parts/Inbox.tsx', "const levelTone = (n: Pick<Notice, 'severity'>): 'danger' | 'warn' => (n.severity === 'ERROR' ? 'danger' : 'warn');"),
  text('pages/notifications/parts/Inbox.tsx', "const QUIET_TONE = { danger: 'dangerQuiet', warn: 'warnQuiet' } as const;"),
];
const UNREAD_ROW = ['bare', '--dt-mark-wash-ink', '--dt-mark-wash-acc', '--hx-hover', '--hx-selected'] as const;
const READ_ROW = ['bare', '--hx-hover', '--hx-selected'] as const;

const PLACES: Record<string, Place> = {
  sidebarLockup: {
    name: 'the sidebar\'s Hoody Hub lockup (open, rail and the phone\'s More drawer)',
    mark: '--nav-ink',
    ground: '--hx-sidebar',
    binds: [
      css('kit/data/BrandMark.module.css', '.brand', 'color', 'var(--hx-ink)'),
      css('kit/data/BrandMark.module.css', '.art', 'fill', 'currentcolor'),
      css('shell/Sidebar.module.css', '.brand .logo', 'color', 'var(--nav-ink)'),
      css('shell/Sidebar.module.css', '.sidebar', 'background', 'var(--hx-sidebar)'),
    ],
  },
  lockLogo: {
    name: 'the lock screen\'s Hoody logo',
    mark: '--hx-ink',
    ground: '--hx-bg',
    binds: [css('kit/data/BrandMark.module.css', '.brand', 'color', 'var(--hx-ink)'), css('shell/LockScreen.module.css', '.screen', 'background', 'var(--hx-bg)')],
  },
  signinLogo: {
    name: 'the one-file Hub\'s sign-in logo above the card',
    mark: '--hx-ink',
    ground: '--hx-bg',
    binds: [css('kit/data/BrandMark.module.css', '.brand', 'color', 'var(--hx-ink)'), css('standalone/FirstRun.module.css', '.screen', 'background', 'var(--hx-bg)')],
  },
  maintenanceLogo: {
    name: 'the maintenance screen\'s Hoody Hub logo',
    mark: '--hx-ink',
    ground: '--hx-bg',
    binds: [css('kit/data/BrandMark.module.css', '.brand', 'color', 'var(--hx-ink)'), css('shell/notices.module.css', '.screen', 'background', 'var(--hx-bg)')],
  },
  gridLit: {
    name: 'the sign-in grid\'s H lit under the pointer (one-file sign-in, maintenance screen)',
    mark: '--hx-mark-lit',
    ground: '--hx-bg',
    binds: [css('standalone/HGrid.module.css', '.lit', 'fill', 'var(--hx-mark-lit)'), css('standalone/FirstRun.module.css', '.screen', 'background', 'var(--hx-bg)'), css('shell/notices.module.css', '.screen', 'background', 'var(--hx-bg)')],
  },
  gridMark: {
    name: 'the sign-in grid\'s resting H (3% ink: a texture, so only its direction is the rule\'s: ink, never a highlight)',
    mark: '--hx-ink',
    ground: '--hx-bg',
    binds: [css('standalone/HGrid.module.css', '.mark', 'fill', 'var(--hx-ink)'), css('standalone/FirstRun.module.css', '.screen', 'background', 'var(--hx-bg)'), css('shell/notices.module.css', '.screen', 'background', 'var(--hx-bg)')],
  },
  mapPin: {
    name: 'the dotted map\'s pin and card mark (Home setup, the banner over news in the notice inspector): the h in ink on the accent square',
    mark: '--hx-acc-ink',
    ground: '--hx-acc',
    binds: [css('kit/widgets/WorldArt.module.css', '.plate', 'fill', 'var(--hx-acc)'), css('kit/widgets/WorldArt.module.css', '.cut', 'fill', 'var(--hx-acc-ink)')],
  },
  workBar: {
    name: 'the busy Hub mark in the AI chat and Ask work bar, and in a conversation\'s activity line (on its dock\'s card)',
    mark: '--hx-muted',
    ground: '--hx-card',
    binds: [
      css('kit/states/HoodyLoader.module.css', '.mark', 'fill', 'currentcolor'),
      css('kit/agent/SessionView.module.css', '.work', 'color', 'var(--hx-muted)'),
      css('kit/agent/SessionView.module.css', '.work', 'background', 'var(--hx-card)'),
      css('kit/agent/ActivityLine.module.css', '.mark', 'color', 'var(--hx-muted)'),
    ],
  },
  currentRow: {
    name: 'the current navigation mark at rest, on hover and while pressed',
    mark: '--nav-pick-ink',
    ground: '--nav-pick',
    binds: [
      css('shell/Sidebar.module.css', '.current,\n.current[data-hovered],\n.current[data-pressed]', 'background', 'var(--nav-pick)'),
      css('shell/Sidebar.module.css', '.current,\n.current[data-hovered],\n.current[data-pressed]', 'color', 'var(--nav-pick-ink)'),
    ],
  },
  agentSummary: {
    name: 'the selected Hoody model on a model summary',
    mark: '--hx-verdict-bg',
    ground: '--hx-acc',
    binds: [
      text('kit/pickers/ModelBrowser.tsx', "icon={source?.id.startsWith('hoody-ai') ? 'logo' : 'ai'}"),
      css('kit/states/PanelSummary.module.css', '.mark', 'color', 'var(--hx-verdict-bg)'),
      css('kit/states/PanelSummary.module.css', '.mark', 'background', 'var(--hx-acc)'),
    ],
  },
  modelRow: {
    name: 'Hoody Free in a form\'s list of models (one joined list of choices)',
    mark: '--hx-ink',
    ground: '--hx-card',
    binds: [
      text('kit/pickers/planRows.ts', "icon: 'logo', mark: 'free'"),
      css('kit/forms/ChoiceCards.module.css', '.choices[data-joined]', 'background', 'var(--hx-card)'),
      css('kit/forms/ChoiceCards.module.css', '.choices[data-joined] .mark', 'color', 'var(--hx-ink)'),
    ],
  },
  modelRowChosen: {
    name: 'the same row while it is the chosen one',
    mark: '--hx-ink',
    ground: '--hx-raised',
    binds: [
      css('kit/forms/ChoiceCards.module.css', '.choices[data-joined] .choice[data-selected]', 'background', 'var(--hx-raised)'),
      css('kit/forms/ChoiceCards.module.css', '.choices[data-joined] .mark', 'color', 'var(--hx-ink)'),
    ],
  },
  computerInclusion: {
    name: 'the included agent on the new computer summary',
    mark: '--hx-feature-ink',
    ground: '--hx-feature-bg',
    binds: [css('kit/states/FeaturePlate.module.css', '.chips li', 'color', 'var(--hx-feature-ink)'), css('kit/states/Verdict.module.css', '.tone_state', 'background', 'var(--hx-feature-bg)')],
  },
  disconnect: {
    name: 'the affected agent in the confirmation dialog',
    mark: '--hx-danger',
    ground: '--hx-raised',
    binds: [text('kit/overlays/Dialog.tsx', '<Icon name={consequenceIcons[i]} tone="danger" />'), css('kit/icons.module.css', '.toneDanger', 'color', 'var(--hx-danger)'), css('kit/overlays/Dialog.module.css', '.modal', 'background', 'var(--hx-raised)')],
  },
  supportAuthor: {
    name: 'the Hub mark beside the author of a Support reply',
    mark: '--hx-ink',
    ground: '--hx-card',
    binds: [
      text('pages/support/parts/Message.tsx', "name={m.from === 'support' ? 'logo' : 'account'}"),
      css('kit/base.css', 'body', 'color', 'var(--hx-ink)'),
      css('pages/support/parts/parts.module.css', '.staff', 'background', 'var(--hx-card)'),
    ],
  },
  managedEntry: {
    name: 'the Hub logo on a managed entry',
    mark: '--hx-verdict-good',
    ground: '--hx-verdict-bg',
    binds: [
      text('pages/vault/parts/EntryMark.tsx', '<IconMark icon="logo" tone="verdict" />'),
      css('kit/data/Marks.module.css', '.tone_verdict', 'color', 'var(--hx-verdict-good)'),
      css('kit/data/Marks.module.css', '.tone_verdict', 'background', 'var(--hx-verdict-bg)'),
    ],
  },
  install: {
    name: 'the app installation mark',
    mark: '--hx-ink',
    ground: '--hx-card',
    binds: [text('shell/install/InstallApp.tsx', '<BrandMark words={false} size="lg" />'), css('kit/data/BrandMark.module.css', '.brand', 'color', 'var(--hx-ink)')],
  },
  agentsRailNow: {
    name: 'the Hoody mark (Agents) on the AI rail\'s current tile',
    mark: '--hx-ink',
    ground: '--hx-card',
    washes: ['--hx-selected'],
    binds: [
      css('kit/layouts/RailPane.module.css', '.rail', 'background', 'var(--hx-card)'),
      css('kit/layouts/RailPane.module.css', '.navItem[aria-current]', 'color', 'var(--hx-ink)'),
      css('kit/layouts/RailPane.module.css', '.navItem[aria-current]', 'background', 'var(--hx-selected)'),
    ],
  },
  agentsRail: {
    name: 'the Hoody mark (Agents) on the AI rail\'s other tiles',
    mark: '--hx-rail-tile-text',
    ground: '--hx-card',
    binds: [css('kit/layouts/RailPane.module.css', '.navItem', 'color', 'var(--hx-rail-tile-text)'), css('kit/layouts/RailPane.module.css', '.rail', 'background', 'var(--hx-card)')],
  },
  agentsList: {
    name: 'the Hoody mark beside an agent in the Agents list (the text ink on the framed table\'s card)',
    mark: '--hx-ink',
    ground: '--hx-card',
    binds: [text('pages/ai/agents/List.tsx', '<Icon name="hoody-ai-agent" size="sm" />'), css('kit/data/DataTable.module.css', '.framed', 'background', 'var(--hx-card)')],
  },
  agentsEmpty: {
    name: 'the Hoody mark on an empty state\'s icon tile (Agents, a gone agent)',
    mark: '--hx-acc',
    ground: '--hx-verdict-bg',
    binds: [css('kit/states/States.module.css', '.emptyIcon', 'color', 'var(--hx-acc)'), css('kit/states/States.module.css', '.emptyIcon', 'background', 'var(--hx-verdict-bg)')],
  },
  agentChip: {
    name: 'the Hoody mark on New chat\'s agent chip (a ghost button)',
    mark: '--hx-btn-text',
    ground: '--hx-btn-plate',
    // A ghost button with a label keeps the plate (only an icon-only ghost clears it).
    binds: [css('kit/controls/Button.module.css', '.ghost', 'color', 'var(--ghost-text, var(--hx-btn-text))'), css('kit/controls/Button.module.css', '.button', '--plate', 'var(--hx-btn-plate)')],
  },
  // The notifications feed. News from Hoody takes the Hub mark as its kind icon (KIND_ICON news: 'logo'), so every
  // colour a feed row gives its kind icon is a colour the mark is drawn in: ink or a level's colour on an unread row,
  // their quiet steps on a read one. A row's ground is the framed table's card under the row's wash.
  feedUnread: {
    name: 'the Hub mark on an unread news row of the notifications feed (ink on the row at rest, under the pointer, selected)',
    mark: '--hx-ink',
    ground: '--hx-card',
    washes: UNREAD_ROW,
    binds: [...FEED_ROW, ...FEED_UNREAD, css('kit/icons.module.css', '.toneInk', 'color', 'var(--hx-ink)')],
  },
  feedUnreadDanger: {
    name: 'the Hub mark on an unread news row marked an error',
    mark: '--hx-danger',
    ground: '--hx-card',
    washes: UNREAD_ROW,
    binds: [...FEED_ROW, ...FEED_UNREAD, ...FEED_LEVEL, css('kit/icons.module.css', '.toneDanger', 'color', 'var(--hx-danger)')],
  },
  feedUnreadWarn: {
    name: 'the Hub mark on an unread news row marked a warning',
    mark: '--hx-warn',
    ground: '--hx-card',
    washes: UNREAD_ROW,
    binds: [...FEED_ROW, ...FEED_UNREAD, ...FEED_LEVEL, css('kit/icons.module.css', '.toneWarn', 'color', 'var(--hx-warn)')],
  },
  feedRead: {
    name: 'the Hub mark on a read news row of the notifications feed (muted on the row at rest, under the pointer, selected)',
    mark: '--hx-muted',
    ground: '--hx-card',
    washes: READ_ROW,
    binds: [...FEED_ROW, css('kit/icons.module.css', '.toneMuted', 'color', 'var(--hx-muted)')],
  },
  feedReadDanger: {
    name: 'the Hub mark on a read news row marked an error (the quiet red)',
    mark: '--hx-danger-quiet',
    ground: '--hx-card',
    washes: READ_ROW,
    binds: [...FEED_ROW, ...FEED_LEVEL, css('kit/icons.module.css', '.toneDangerQuiet', 'color', 'var(--hx-danger-quiet)')],
  },
  feedReadWarn: {
    name: 'the Hub mark on a read news row marked a warning (the quiet warn colour)',
    mark: '--hx-warn-quiet',
    ground: '--hx-card',
    washes: READ_ROW,
    binds: [...FEED_ROW, ...FEED_LEVEL, css('kit/icons.module.css', '.toneWarnQuiet', 'color', 'var(--hx-warn-quiet)')],
  },
  noticeHead: {
    name: 'the Hub mark before a news notice\'s title in the inspector (muted on the pane\'s card)',
    mark: '--hx-muted',
    ground: '--hx-card',
    binds: [
      text('pages/notifications/parts/Inbox.tsx', "leading={<Icon name={KIND_ICON[currentEvent?.kind ?? 'other']} tone=\"muted\" />}"),
      css('kit/icons.module.css', '.toneMuted', 'color', 'var(--hx-muted)'),
      css('kit/layouts/ListDetailPage.module.css', '.detailHeader', 'background', 'var(--hx-card)'),
    ],
  },
  noticeHeadOnePane: {
    name: 'the same mark where the notice takes the whole page (one pane: the header paints the page ground)',
    mark: '--hx-muted',
    ground: '--hx-bg',
    binds: [
      text('pages/notifications/parts/Inbox.tsx', "leading={<Icon name={KIND_ICON[currentEvent?.kind ?? 'other']} tone=\"muted\" />}"),
      css('kit/icons.module.css', '.toneMuted', 'color', 'var(--hx-muted)'),
      css('kit/layouts/ListDetailPage.module.css', '.detailHeader', 'background', 'var(--hx-bg)'),
    ],
  },
  newsCard: {
    name: 'the Hub mark on the "From Hoody" card above the feed (the page\'s text ink on the raised card)',
    mark: '--hx-ink',
    ground: '--hx-raised',
    binds: [
      text('pages/notifications/parts/Inbox.tsx', "id: 'news',\n            icon: 'logo' as const,"),
      // The card's icon takes no tone and the card sets no colour: the mark is the text ink it inherits.
      text('kit/data/ActionCards.tsx', '{c.icon && <Icon name={c.icon} />}'),
      css('kit/base.css', 'body', 'color', 'var(--hx-ink)'),
      css('kit/data/ActionCards.module.css', '.card', 'background', 'var(--hx-raised)'),
    ],
  },
  agentPick: {
    name: 'the Hub mark on the Hoody Agent card of "Use with your agent" (the card\'s ground on an ink square)',
    mark: '--hx-card',
    ground: '--hx-ink',
    binds: [
      text('kit/widgets/AgentHintPrompts.tsx', '<span className={s.hoody} aria-hidden="true"><Icon name="logo" /></span>'),
      css('kit/widgets/AgentHintPrompts.module.css', '.hoody', 'color', 'var(--hx-card)'),
      css('kit/widgets/AgentHintPrompts.module.css', '.hoody', 'background', 'var(--hx-ink)'),
    ],
  },
  feedAsker: {
    name: 'the Hub mark where Hoody itself asks about a new Feed, no Bot yet (ink on the card: the draft\'s sheet, the question, Start)',
    mark: '--hx-ink',
    ground: '--hx-card',
    binds: [
      text('pages/feed/parts/FirstDraft.tsx', '<span className={s.hoody}><Icon name="logo" /></span>'),
      css('pages/feed/parts/First.module.css', '.hoody', 'color', 'var(--hx-ink)'),
      css('pages/feed/parts/First.module.css', '.sheet', 'background', 'var(--hx-card)'),
      css('pages/feed/feed.module.css', '.card', 'background', 'var(--hx-card)'),
      css('pages/feed/feed.module.css', '.left', 'background', 'var(--hx-card)'),
    ],
  },
  sideGridLit: {
    name: 'the grid\'s H lit under the pointer beside the New schedule window',
    mark: '--hx-mark-lit',
    ground: '--hx-sidebar',
    binds: [text('pages/schedules/parts/New.tsx', '<div className={s.ground}><HGrid avoid={words} /></div>'), css('standalone/HGrid.module.css', '.lit', 'fill', 'var(--hx-mark-lit)'), css('pages/schedules/parts/New.module.css', '.ground', 'background', 'var(--hx-sidebar)')],
  },
  sideGridMark: {
    name: 'the grid\'s resting H beside the New schedule window (3% ink: a texture, as on the sign-in grid)',
    mark: '--hx-ink',
    ground: '--hx-sidebar',
    binds: [css('standalone/HGrid.module.css', '.mark', 'fill', 'var(--hx-ink)'), css('pages/schedules/parts/New.module.css', '.ground', 'background', 'var(--hx-sidebar)')],
  },
  firstRun: {
    name: 'the Hoody H that marks the first run in the New schedule window: dark on the Hoody yellow, whatever the highlight',
    mark: '--hx-acc-ink',
    ground: '--hx-brand-yellow',
    binds: [
      text('pages/schedules/parts/New.tsx', '<span className={s.dot} aria-hidden="true">{step.lit && <Mark />}</span>'),
      css('pages/schedules/parts/New.module.css', '.dot svg', 'fill', 'var(--hx-acc-ink)'),
      css('pages/schedules/parts/New.module.css', '.road li[data-lit] .dot', 'background', 'var(--hx-brand-yellow)'),
    ],
  },
  qr: {
    name: 'the Hub mark in a QR code (the code\'s own ink on its own white, in both themes)',
    mark: '#111111',
    ground: '#ffffff',
    binds: [text('kit/qr/Qr.tsx', "const QR_LIGHT = '#ffffff';"), text('kit/qr/Qr.tsx', "const QR_DARK = '#111111';"), text('kit/qr/Qr.tsx', 'd={LOGO_PATH} fill={QR_DARK}')],
  },
};

/** Places checked here in every look, theme and highlight, and not by the shared judge, which also judges the themes people make. */
const LOOKS_ONLY = ['sideGridLit', 'sideGridMark', 'firstRun'] as const satisfies readonly (keyof typeof PLACES)[];

/** Every source file that draws a Hoody or Hub mark, and the places it draws. */
const INVENTORY: Record<string, (keyof typeof PLACES)[]> = {
  'kit/data/BrandMark.tsx': ['sidebarLockup', 'lockLogo', 'signinLogo', 'maintenanceLogo'],
  'shell/Sidebar.tsx': ['sidebarLockup', 'currentRow'],
  'shell/LockScreen.tsx': ['lockLogo'],
  'standalone/Card.tsx': ['signinLogo', 'gridLit', 'gridMark'],
  'standalone/HGrid.tsx': ['gridLit', 'gridMark'],
  'shell/notices.tsx': ['maintenanceLogo', 'gridLit', 'gridMark'],
  'kit/icons.tsx': ['agentsRail', 'agentsRailNow', 'agentsList', 'agentsEmpty', 'agentChip'],
  'kit/states/HoodyLoader.tsx': ['workBar'],
  'kit/agent/SessionView.tsx': ['workBar'],
  'kit/agent/ActivityLine.tsx': ['workBar'],
  'kit/pickers/ModelBrowser.tsx': ['agentSummary'],
  'kit/pickers/planRows.ts': ['modelRow', 'modelRowChosen'],
  'pages/ai/parts/Connect.tsx': ['disconnect'],
  'pages/computers/parts/create/Summary.tsx': ['computerInclusion'],
  'pages/support/parts/Message.tsx': ['supportAuthor'],
  'pages/vault/parts/EntryMark.tsx': ['managedEntry'],
  'shell/install/InstallApp.tsx': ['install'],
  'kit/widgets/AgentHintPrompts.tsx': ['agentPick'],
  'kit/tiles/Missing.tsx': ['agentChip'],
  'kit/widgets/WorldArt.tsx': ['mapPin'],
  'pages/home/parts/SetupPanel.tsx': ['mapPin'],
  'pages/notifications/parts/Inbox.tsx': ['feedUnread', 'feedUnreadDanger', 'feedUnreadWarn', 'feedRead', 'feedReadDanger', 'feedReadWarn', 'noticeHead', 'noticeHeadOnePane', 'newsCard'],
  // kindMark paints the feed row's icon in the tone it is handed; noticeBody draws the map banner over news.
  'pages/notifications/parts/noticeBits.tsx': ['feedUnread', 'feedUnreadDanger', 'feedUnreadWarn', 'feedRead', 'feedReadDanger', 'feedReadWarn', 'mapPin'],
  'kit/qr/Qr.tsx': ['qr'],
  'kit/qr/qr.ts': ['qr'],
  'pages/ai/parts/Pane.pure.ts': ['agentsRail', 'agentsRailNow'],
  'pages/ai/agents/List.tsx': ['agentsList', 'agentsEmpty'],
  'pages/ai/agents/Tools.tsx': ['agentsEmpty'],
  'pages/ai/new/NewChat.tsx': ['agentChip'],
  // Begin.tsx and Start.tsx of the Feed show the same mark through its Asker.
  'pages/feed/parts/FirstDraft.tsx': ['feedAsker'],
  'pages/schedules/parts/New.tsx': ['sideGridLit', 'sideGridMark', 'firstRun'],
};

/** What makes a file a mark draw site: it renders the logo, the busy mark, the map pin, the grid, uses the
 *  shared geometry, or names the Hoody mark icon or the Hub mark icon. */
const DRAWS = [
  /<BrandMark\b/,
  /\bMARK_BARS\b/,
  /<HoodyLoader\b/,
  /<WorldArt\b/,
  /<HGrid\b/,
  /from '\.\/HGrid\.module\.css'/,
  /\bBRAND_MARK_PATH\b/,
  /\bHOODY_32_MARK_PATH\b/,
  /\bHOODY_(?:MARK|PARTS)\b/,
  /\bLOGO_PATH\b/,
  /from '(?:\.\.?\/)+(?:kit\/)?hubMark\.pure'|from '@kit\/hubMark\.pure'/,
  /['"]hoody-ai-agent['"]/,
  /(?:name|icon)=["']logo["']|(?:name|icon): ['"]logo['"]/,
  /(?:name|icon)=\{[^}]*\?\s*['"]logo['"]/,
  // the included agent on the new computer summary: the agent's own mark, on the yellow plate
  /icon: 'agent', label: t\('create\.inc\.agent'\)/,
];

function sources(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        // The terminal Hub draws no logo art; the kit gallery is the dev-only specimen page; tests are not drawing.
        if (!['term', 'gallery', 'test', 'e2e-live'].includes(e.name)) walk(p);
      } else if (/\.tsx?$/.test(e.name) && !/\.(test|spec|term|scenario|stories)\.tsx?$|\.d\.ts$|\.e2e\.ts$|\.term\.tsx?$/.test(e.name)) {
        const file = relative(SRC, p).split(sep).join('/');
        // The terminal's glyph table names every icon and draws none of the marks (`logo: none`, ...).
        if (file !== 'kit/icons.glyphs.ts') out.push(file);
      }
    }
  };
  walk(SRC);
  return out.sort();
}

describe('logo colour pairs: every Hoody and Hub mark the Hub draws', () => {
  it('every file that draws a mark is in the inventory, and every inventory file still draws one', () => {
    const drawing = sources().filter((f) => DRAWS.some((re) => re.test(read(f))));
    expect(drawing).toEqual(Object.keys(INVENTORY).sort());
  });

  it('the draw patterns catch a file that imports and renders the QR logo path, and not the Bot logo path', () => {
    const drawsIt = (src: string) => DRAWS.some((re) => re.test(src));
    expect(drawsIt("<Icon name={staff ? 'logo' : 'account'} />")).toBe(true);
    expect(drawsIt("import { LOGO_PATH } from '@kit/qr/Qr';\nconst a = <path d={LOGO_PATH} />;")).toBe(true);
    expect(drawsIt("import { BOT_LOGO_PATH } from './bot';\nconst a = <path d={BOT_LOGO_PATH} />;")).toBe(false);
  });

  it('every place is drawn by some file, and every file names known places', () => {
    const used = new Set(Object.values(INVENTORY).flat());
    expect([...used].sort()).toEqual(Object.keys(PLACES).sort());
  });

  it('the shared judge (kit/theme/rules.ts BRAND_PAIRS) holds every place drawn in theme colours with its mark, ground and washes', () => {
    for (const k of LOOKS_ONLY) expect(Object.keys(BRAND_PAIRS), `${k} is held by the shared judge: take it off LOOKS_ONLY`).not.toContain(k);
    const themed = Object.entries(PLACES).filter(([k, p]) => !LOOKS_ONLY.some((x) => x === k) && !(p.mark.startsWith('#') && p.ground.startsWith('#')));
    expect(themed.length).toBe(Object.keys(PLACES).length - 1 - LOOKS_ONLY.length);
    const mine = Object.fromEntries(themed.map(([k, p]) => [k, { mark: p.mark, ground: p.ground, ...(p.washes ? { washes: [...p.washes] } : {}) }]));
    const theirs = Object.fromEntries(Object.entries(BRAND_PAIRS).map(([k, p]) => [k, { mark: p.mark, ground: p.ground, ...(p.washes ? { washes: [...p.washes] } : {}) }]));
    expect(theirs).toEqual(mine);
  });

  it('the shared judge\'s rule answers as this one on the controls, and finds no place under its floor in any look', () => {
    const rgba = (v: string): RGBA => [...hexRgb(v)!, 1];
    for (const [m, g] of [['#eeff22', '#ffffff'], ['#eeff22', '#f0f0f0'], ['#ffffff', '#eeff22'], ['#f2f2f2', '#d3e300'], ['#101010', '#eeff22'], ['#eeff22', '#101010'], ['#272727', '#f0f0f0'], ['#ededed', '#18181a'], ['#3dffb0', '#f0f0f0'], ['#444444', '#202023']] as const)
      expect(brandFault(rgba(m), rgba(g)) === null, `${m} on ${g}`).toBe(pairFault(hexRgb(m)!, hexRgb(g)!) === null);
    for (const look of LOOK_NAMES) for (const theme of THEMES) for (const hl of HIGHLIGHTS) expect(brandProblems(themeMap(theme, hl, look)), `${look} ${theme} ${hl}`).toEqual([]);
    expect(brandProblems(new Map([...themeMap('light', ''), ['--hx-mark-lit', '#eeff22']])).join('\n')).toContain('brand: gridLit: a yellow mark');
  });

  describe.each(Object.entries(PLACES))('%s', (_key, place) => {
    it('is painted by the rules it names (mark and ground)', () => {
      for (const b of place.binds) {
        if ('text' in b) {
          expect(read(b.file), `${b.file} holds ${b.text}`).toContain(b.text);
          continue;
        }
        const source = strip(read(b.file));
        const esc = b.selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const rules = [...source.matchAll(new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[1]!);
        expect(rules.length, `${b.file}: a rule ${b.selector}`).toBeGreaterThan(0);
        const values = rules.flatMap((body) => [...body.matchAll(new RegExp(`(?:^|;|\\n)\\s*${b.prop}\\s*:\\s*([^;]+);`, 'g'))].map((m) => m[1]!.trim()));
        expect(values, `${b.file} ${b.selector} { ${b.prop} }`).toContain(b.value);
      }
    });

    for (const look of LOOK_NAMES)
    for (const theme of THEMES)
      for (const hl of HIGHLIGHTS)
        for (const state of place.washes ?? ['bare'])
          it(`passes in ${lookLabel(look, theme)}, highlight ${hl || 'yellow'}${state === 'bare' ? '' : `, under ${state}`}`, () => {
            const map = themeMap(theme, hl, look);
            const mark = colour(map, place.mark.startsWith('#') ? place.mark : `var(${place.mark})`);
            const bare = colour(map, place.ground.startsWith('#') ? place.ground : `var(${place.ground})`);
            const ground = state === 'bare' ? bare : under(bare, wash(map, `var(${state})`));
            expect(pairFault(mark, ground), place.name).toBeNull();
          });
  });

  // The pair the rule forbids is what the light ground would get from the highlight itself: this is why the lit grid H
  // takes --hx-mark-lit, never --hx-acc (a regression control: the predicate does catch it).
  it.each(['', 'chalk'] as const)('control: --hx-acc on the light page ground fails (highlight %s)', (hl) => {
    const map = themeMap('light', hl);
    expect(pairFault(colour(map, 'var(--hx-acc)'), colour(map, 'var(--hx-bg)'))).not.toBeNull();
  });
});
