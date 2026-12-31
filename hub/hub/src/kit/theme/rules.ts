// The readability rules every look keeps, as data and pure judges over one token map (kit/theme/colour.ts). The look
// tests (kit/theme.tokens-contrast.test.ts, kit/theme/rules.test.ts) run them for Hoody and each kit/themes/<name>.css;
// a theme made from seeds is judged by the same functions, so no look, shipped or made, gets a rule of its own.
// Every judge returns its failures in words, "<family>: <pair>: <measure>", so a known shortfall of a shipped look is
// named pair by pair (SHORTFALLS) without excusing anything else. No code runs at load: data and functions only.
import { colour, colourOf, deltaE, hueGap, lum, oklch, over, ratio, resolve, type RGBA, type TokenMap } from './colour';

export type Mode = 'light' | 'dark';

/** One failure in words. */
const fail = (family: string, pair: string, measure: string) => `${family}: ${pair}: ${measure}`;
/** A failure's family (the words before the first colon). */
export const familyOf = (problem: string): string => problem.slice(0, problem.indexOf(':'));
/** A failure without its measure: what SHORTFALLS names. */
export const pairOf = (problem: string): string => problem.slice(0, problem.lastIndexOf(': '));
const r2 = (n: number) => `${n.toFixed(2)}:1`;
/** The tolerance a measured floor is read with: the last digits of the colour arithmetic differ between JavaScript
 *  engines, far below anything a person sees (a floor stays exact to nine places). */
export const EPS = 1e-9;

// ── Grounds and pairs as painted ──────────────────────────────────────────────────────────────────────────────────

/** `fg` read on `bg` as painted: `bg` laid over each of `under` where it is see-through (the worst counts), then `fg`
 *  laid over that, so a see-through label shows its ground through it. `under` names the grounds `bg` can sit on. */
export function pairRatio(theme: TokenMap, fg: string, bg: string, under: readonly string[] = ['--hx-card']): number {
  const b = colour(theme, bg);
  const grounds = b[3] < 1 ? under.map((u) => over(b, colour(theme, u))) : [b];
  const f = colour(theme, fg);
  return Math.min(...grounds.map((g) => ratio(over(f, g), g)));
}

/** Every token that is painted as a ground or a plate (text, a mark or a wash is laid over it). Each is opaque in every
 *  shipped look, so the judges read it as it is; a see-through one would let the page show through every pair on it. */
export const OPAQUE = [
  '--hx-bg', '--hx-card', '--hx-sec-bg', '--hx-raised', '--hx-fill', '--hx-input-bg', '--hx-tour-plate', '--hx-tour-stage', '--hx-ticket-face', '--hx-ticket-stub',
  '--card-body', '--hx-faq-well', '--hx-faq-open-bg', '--hx-paper', '--hx-sidebar', '--bottom-nav-bg', '--pop-bg', '--hx-verdict-bg', '--hx-feature-bg', '--hx-plate-bg',
  '--hx-btn-plate', '--hx-btn-plate-hover', '--hx-btn-plate-press', '--hx-btn-danger-hover', '--hx-btn-off-plate', '--hx-acc', '--hx-acc-hover', '--hx-acc-press', '--hx-acc-soft',
  '--hx-danger-fill', '--hx-danger-solid', '--hx-danger-deep', '--hx-warn-fill', '--hx-tog-track', '--hx-tog-thumb', '--hx-ink',
] as const;
/** A ground or plate that is see-through (family `opaque`); the top bar's own ground too, once a look sets one. */
export function opaqueProblems(theme: TokenMap): string[] {
  const names: readonly string[] = theme.has('--hx-topbar-bg') ? [...OPAQUE, '--hx-topbar-bg'] : OPAQUE;
  return names.flatMap((g) => {
    const a = colour(theme, g)[3];
    return a < 1 ? [fail('opaque', g, `alpha ${a.toFixed(2)}`)] : [];
  });
}

// ── Text ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Tokens used as text: each reads at 4.5:1 on every ground in GROUNDS. A link, a text button's dark action colour
 *  (kit/controls/Link.module.css `.ink`) and its pressed colours (the destructive one too) are text too. */
export const TEXT = ['--hx-ink', '--hx-code-blue', '--hx-code-purple', '--hx-muted', '--hx-muted-text', '--hx-faint', '--hx-danger', '--hx-danger-text', '--hx-warn', '--hx-warn-text', '--hx-ok', '--hx-heading', '--hx-code-pink', '--hx-code-word', '--hx-code-key', '--hx-code-str', '--hx-code-num', '--hx-code-fn', '--hx-do-text', '--hx-do-pressed', '--hx-do-danger-pressed', '--hx-link'] as const;
/** Grounds text sits on. The onboarding card (--hx-tour-plate) and its learning stage (--hx-tour-stage) carry body text
 *  too, as do the referral ticket's face and stub. */
export const GROUNDS = ['--hx-bg', '--hx-card', '--hx-sec-bg', '--hx-raised', '--hx-fill', '--hx-input-bg', '--hx-tour-plate', '--hx-tour-stage', '--hx-ticket-face', '--hx-ticket-stub'] as const;

/** Every TEXT token on every GROUND below 4.5:1 (family `text`). */
export function textOnGrounds(theme: TokenMap): string[] {
  const bad: string[] = [];
  for (const t of TEXT)
    for (const g of GROUNDS) {
      const ground = colour(theme, g);
      const r = ratio(over(colour(theme, t), ground), ground);
      if (r < 4.5) bad.push(fail('text', `${t} on ${g}`, r2(r)));
    }
  return bad;
}

/** On a highlighted light row (selected or hovered, over the card): the muted mark at 3:1 and the muted text at 4.5:1
 *  (family `muted`). */
export function mutedMarks(lt: TokenMap): string[] {
  const card = colour(lt, '--hx-card');
  return ['--hx-selected', '--hx-hover'].flatMap((row) => {
    const bg = over(colour(lt, row), card);
    const f = ratio(colour(lt, '--hx-muted-fill'), bg);
    const t = ratio(colour(lt, '--hx-muted'), bg);
    return [...(f < 3 ? [fail('muted', `--hx-muted-fill on ${row}`, r2(f))] : []), ...(t < 4.5 ? [fail('muted', `--hx-muted on ${row}`, r2(t))] : [])];
  });
}

/** The same pairs in either mode, each laid over the row where it is see-through, as the row paints it (family
 *  `muted`). It runs beside mutedMarks, never instead of it: laying a see-through colour over its row can raise its
 *  contrast, so each reading fails on its own. */
export function mutedMarksLaid(theme: TokenMap): string[] {
  const card = colour(theme, '--hx-card');
  return ['--hx-selected', '--hx-hover'].flatMap((row) => {
    const bg = over(colour(theme, row), card);
    const f = ratio(over(colour(theme, '--hx-muted-fill'), bg), bg);
    const t = ratio(over(colour(theme, '--hx-muted'), bg), bg);
    return [...(f < 3 ? [fail('muted', `--hx-muted-fill on ${row}`, r2(f))] : []), ...(t < 4.5 ? [fail('muted', `--hx-muted on ${row}`, r2(t))] : [])];
  });
}

/** The toggle group's pairs: an option's text on the grey track, a hovered or pressed option's ink on the track, the
 *  current option's ink on the thumb. */
export const TOGGLE_PAIRS = [['--hx-tog-text', '--hx-tog-track'], ['--hx-tog-ink', '--hx-tog-track'], ['--hx-tog-ink', '--hx-tog-thumb']] as const;
/** Each toggle pair below 4.5:1 (family `toggle`). */
export function togglePairs(theme: TokenMap): string[] {
  return TOGGLE_PAIRS.flatMap(([t, g]) => {
    const r = pairRatio(theme, t, g);
    return r < 4.5 ? [fail('toggle', `${t} on ${g}`, r2(r))] : [];
  });
}

// ── Bands, notices, tints and frames ──────────────────────────────────────────────────────────────────────────────

/** A status text on its own tint, the tint laid over the page or the card. */
export const TINT_PAIRS = [['--hx-danger-text', '--hx-danger-t'], ['--hx-warn-text', '--hx-warn-t'], ['--hx-ok', '--hx-ok-t']] as const;
/** The grounds a tint, a band or a frame is laid over. */
export const PAGE_GROUNDS = ['--hx-bg', '--hx-card'] as const;
/** A band's fills: its words (--hx-notice-text) read on each, laid over the card (Band `over`). */
export const NOTICE_FILLS = ['--hx-notice-calm', '--hx-acc-soft', '--hx-notice-warn', '--hx-notice-danger', '--hx-notice-ok'] as const;
/** The grounds a line field's one edge stands on (a blank ticket has no fill). */
export const LINE_FIELD_GROUNDS = ['--hx-bg', '--hx-card', '--card-body', '--hx-raised'] as const;

/**
 * Bands and the marks on them, below their floor (family `band`): each status text on its tint over the page and the
 * card (4.5:1); the band's words on each fill over the card (4.5:1); the ok band's link (4.5:1), icon and start bar
 * (3:1) on its fill over the page and the card; the kit frame on the page and the card, and the calm band's bar on its
 * fill (3:1); a line field's edge on its grounds (3:1); the text on the accent and on the danger fill (4.5:1); a
 * button's label and icon on the soft accent (4.5:1).
 */
export function bandProblems(theme: TokenMap): string[] {
  const bad: string[] = [];
  const need = (floor: number, pair: string, r: number) => {
    if (r < floor) bad.push(fail('band', pair, r2(r)));
  };
  const card = colour(theme, '--hx-card');
  for (const [t, tint] of TINT_PAIRS)
    for (const g of PAGE_GROUNDS) {
      const ground = over(colour(theme, tint), colour(theme, g));
      need(4.5, `${t} on ${tint} over ${g}`, ratio(over(colour(theme, t), ground), ground));
    }
  for (const fill of NOTICE_FILLS) {
    const ground = over(colour(theme, fill), card);
    need(4.5, `--hx-notice-text on ${fill} over --hx-card`, ratio(over(colour(theme, '--hx-notice-text'), ground), ground));
  }
  for (const g of PAGE_GROUNDS) {
    const ok = over(colour(theme, '--hx-notice-ok'), colour(theme, g));
    const lay = (fg: string, at: RGBA) => ratio(over(colour(theme, fg), at), at);
    need(4.5, `--hx-link on --hx-notice-ok over ${g}`, lay('--hx-link', ok));
    need(3, `--hx-ok on --hx-notice-ok over ${g}`, lay('--hx-ok', ok));
    need(3, `--hx-notice-ok-bar on --hx-notice-ok over ${g}`, lay('--hx-notice-ok-bar', ok));
    need(3, `--hx-frame on ${g}`, lay('--hx-frame', colour(theme, g)));
    const calm = over(colour(theme, '--hx-notice-calm'), colour(theme, g));
    need(3, `--hx-notice-calm-bar on --hx-notice-calm over ${g}`, lay('--hx-notice-calm-bar', calm));
  }
  for (const g of LINE_FIELD_GROUNDS) {
    const ground = colour(theme, g);
    need(3, `--ctl-line-field on ${g}`, ratio(over(colour(theme, '--ctl-line-field'), ground), ground));
  }
  need(4.5, '--hx-acc-text-on on --hx-acc', pairRatio(theme, '--hx-acc-text-on', '--hx-acc'));
  need(4.5, '--hx-on-danger on --hx-danger-fill', pairRatio(theme, '--hx-on-danger', '--hx-danger-fill'));
  for (const t of BTN_INKS) need(4.5, `${t} on --hx-acc-soft`, pairRatio(theme, t, '--hx-acc-soft'));
  return bad;
}

// ── Button plates ─────────────────────────────────────────────────────────────────────────────────────────────────

/** A grey button's three steps. */
export const BTN_PLATES = ['--hx-btn-plate', '--hx-btn-plate-hover', '--hx-btn-plate-press'] as const;
/** A button's label and icon. */
export const BTN_INKS = ['--hx-btn-text', '--hx-btn-icon'] as const;
/** The primary (accent) button's three steps. */
export const ACC_PLATES = ['--hx-acc', '--hx-acc-hover', '--hx-acc-press'] as const;
/** The plates a danger label sits on. */
export const DANGER_PLATES = ['--hx-btn-plate', '--hx-btn-danger-hover'] as const;
/** A frameless icon button shows a plate only under the pointer: its ink there is the page ink. */
export const FRAMELESS_PLATES = ['--hx-btn-plate', '--hx-btn-plate-hover'] as const;
/** What stands on a plate only in an action slot, step by step. A text button there is drawn as a small plate
 *  (kit/controls/Link.module.css `.textButton:where([data-act-slot] > *)`): its dark or red words at rest and hovered, its
 *  pressed colours on the pressed step (the red at rest is DANGER_PLATES'). An icon button of a setting row's actions
 *  (kit/controls/Button.module.css `[data-sg-actions]`) keeps its plate: the page ink on the pressed step (rest and hover
 *  are FRAMELESS_PLATES'). */
export const SLOT_PAIRS = [
  ['--hx-do-text', '--hx-btn-plate'], ['--hx-do-text', '--hx-btn-plate-hover'], ['--hx-do-pressed', '--hx-btn-plate-press'],
  ['--hx-danger', '--hx-btn-plate-hover'], ['--hx-do-danger-pressed', '--hx-btn-plate-press'], ['--hx-ink', '--hx-btn-plate-press'],
] as const;
/** The grounds a button frame marks its plate off (3:1, WCAG 1.4.11). */
export const FRAME_GROUNDS = ['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill'] as const;
/** The button frames, at rest and under the pointer. */
export const BTN_LINES = ['--hx-btn-line', '--hx-btn-line-hover'] as const;
/** Steps of a plate that must look different from the step before. */
export const PLATE_STEPS = [['--hx-btn-plate', '--hx-btn-plate-hover'], ['--hx-btn-plate-hover', '--hx-btn-plate-press'], ['--hx-acc', '--hx-acc-hover'], ['--hx-acc-hover', '--hx-acc-press'], ['--hx-btn-plate', '--hx-btn-danger-hover']] as const;

/** Button labels on their plates (4.5:1), frames on their grounds (3:1) and plate steps that look the same, in words
 *  (family `plate`). */
export function plateProblems(theme: TokenMap): string[] {
  const bad: string[] = [];
  const need = (floor: number, pair: string, r: number) => {
    if (r < floor) bad.push(fail('plate', pair, r2(r)));
  };
  for (const ink of BTN_INKS) for (const p of BTN_PLATES) need(4.5, `${ink} on ${p}`, pairRatio(theme, ink, p));
  for (const p of ACC_PLATES) need(4.5, `--hx-acc-ink on ${p}`, pairRatio(theme, '--hx-acc-ink', p));
  for (const p of DANGER_PLATES) need(4.5, `--hx-danger on ${p}`, pairRatio(theme, '--hx-danger', p));
  for (const p of FRAMELESS_PLATES) need(4.5, `--hx-ink on ${p}`, pairRatio(theme, '--hx-ink', p));
  for (const [ink, p] of SLOT_PAIRS) need(4.5, `${ink} on ${p}`, pairRatio(theme, ink, p));
  for (const line of BTN_LINES) for (const g of FRAME_GROUNDS) need(3, `${line} on ${g}`, pairRatio(theme, line, g));
  for (const [a, b] of PLATE_STEPS) {
    const [x, y] = [colour(theme, a), colour(theme, b)];
    if (x.every((v, i) => Math.round(v * (i === 3 ? 255 : 1)) === Math.round(y[i]! * (i === 3 ? 255 : 1)))) bad.push(fail('plate', `${a} and ${b} are one colour`, 'same'));
  }
  return bad;
}

// ── Status hues ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Warning reads as orange beside danger's red: each warning shade at least 10 degrees of hue further from red than its
 *  danger shade, and each text shade within 12 degrees of its fill (family `status`). */
export function statusProblems(theme: TokenMap): string[] {
  const bad: string[] = [];
  const h = (t: string) => oklch(colour(theme, t))[2];
  for (const [w, d] of [['--hx-warn-fill', '--hx-danger-fill'], ['--hx-warn-text', '--hx-danger-text']] as const) {
    const gap = h(w) - h(d);
    if (gap < 10) bad.push(fail('status', `${w} hue past ${d}`, `${gap.toFixed(0)}°`));
  }
  for (const [f, t] of [['--hx-danger-fill', '--hx-danger-text'], ['--hx-warn-fill', '--hx-warn-text']] as const) {
    const gap = Math.abs(h(f) - h(t));
    if (gap > 12) bad.push(fail('status', `${t} hue off ${f}`, `${gap.toFixed(0)}°`));
  }
  return bad;
}

// ── Marks (WCAG 1.4.11, 3:1) ───────────────────────────────────────────────────────────────────────────────────────

/** The grounds a control's focus ring sits on. */
export const RING_GROUNDS = ['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill'] as const;
/** The AI list's grounds: the page, the card, a raised layer, and a hovered or selected row laid over the card. */
export const ROW_GROUNDS = ['--hx-bg', '--hx-card', '--hx-raised', '--hx-hover', '--hx-selected'] as const;
/** The rail's grounds under its Chats mark (kit/layouts/RailPane.module.css): the rail, a hovered item, the current one. */
export const RAIL_GROUNDS = ['--hx-card', '--hx-hover', '--hx-selected'] as const;

/** The selected segment's frame (kit/controls/SegmentedControl.module.css, the thumb's edge). */
export const SEGMENT_EDGE = '--hx-tog-on-line';

/** One layer of a box-shadow, lengths in px. */
export interface ShadowLayer {
  inset: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  colour: RGBA;
}
/** A box-shadow token's layers (`none`: none), or null when a layer cannot be read: each layer an optional `inset`, two
 *  to four lengths (x, y, blur, spread; a zero in any spelling, px or rem) and one colour before or after them. A layer
 *  with no colour (currentColor) or a colour the reader does not know is unreadable too. */
export function shadowLayers(theme: TokenMap, name: string): ShadowLayer[] | null {
  let v: string;
  try {
    v = resolve(theme, `var(${name})`).trim();
  } catch {
    return null;
  }
  if (v === 'none') return [];
  /** The parts between each `at` outside parentheses. Runs of space are one gap; an empty part between commas is kept
   *  (the browser refuses a list with an empty layer). */
  const split = (s: string, at: string) => {
    const out: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of s) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (depth === 0 && (at === ' ' ? /\s/.test(ch) : ch === at)) {
        if (cur.trim() || at !== ' ') out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    if (cur.trim() || at !== ' ') out.push(cur.trim());
    return out;
  };
  const layers: ShadowLayer[] = [];
  for (const layer of split(v, ',')) {
    if (!layer) return null;
    let inset = false;
    const lengths: number[] = [];
    let paint: RGBA | null = null;
    // The lengths stand together: a length after the run has ended (a word or the colour between them) is unreadable.
    let ended = false;
    for (const tok of split(layer, ' ')) {
      const len = /^([+-]?\d*\.?\d+)(px|rem)?$/.exec(tok);
      if (len) {
        if (ended || !(len[2] || Number(len[1]) === 0)) return null;
        lengths.push(len[2] === 'rem' ? Number(len[1]) * 16 : Number(len[1]));
        continue;
      }
      if (lengths.length) ended = true;
      if (tok === 'inset' && !inset) inset = true;
      else if (paint === null) {
        try {
          paint = colourOf(theme, tok, name);
        } catch {
          return null;
        }
      } else return null;
    }
    if (lengths.length < 2 || lengths.length > 4 || paint === null) return null;
    const [x, y, blur = 0, spread = 0] = lengths as [number, number, number?, number?];
    if (blur < 0) return null;
    layers.push({ inset, x, y, blur, spread, colour: paint });
  }
  return layers.length ? layers : null;
}

/** Where a box's crisp outer shadow lines fall, and what each such spot shows: the box (W by H, from 0,0) is cut by
 *  every layer's edges into cells, and each cell outside the box that one or more layers cover is the track with those
 *  layers laid on it in paint order (the first layer on top), so lines that overlap are seen together. A crisp layer is
 *  an outer one with no blur and a visible colour; a blurred or inset one is not a line. */
export function crispShadowSpots(layers: readonly ShadowLayer[], ground: RGBA): RGBA[] {
  const crisp = layers.filter((l) => !l.inset && l.blur === 0 && l.colour[3] > 0);
  if (!crisp.length) return [];
  const [W, H] = [200, 40];
  const cuts = (lo: (l: ShadowLayer) => number, hi: (l: ShadowLayer) => number, size: number) => {
    const at = [...new Set([0, size, ...crisp.flatMap((l) => [lo(l), hi(l)])])].sort((a, b) => a - b);
    return at.slice(1).map((v, k) => (v + at[k]!) / 2);
  };
  const xs = cuts((l) => l.x - l.spread, (l) => W + l.x + l.spread, W);
  const ys = cuts((l) => l.y - l.spread, (l) => H + l.y + l.spread, H);
  const spots: RGBA[] = [];
  for (const px of xs)
    for (const py of ys) {
      if (px > 0 && px < W && py > 0 && py < H) continue;
      const on = crisp.filter((l) => px > l.x - l.spread && px < W + l.x + l.spread && py > l.y - l.spread && py < H + l.y + l.spread);
      if (on.length) spots.push(on.reduceRight((under, l) => over(l.colour, under), ground));
    }
  return spots;
}

/** Marks that carry a state without words, each on each of its grounds, below 3:1 (families ring, running, needs, rail,
 *  segment, and nav-ring: navRingProblems, with `side` the charcoal sidebar's map where it differs). The Needs you
 *  square, and the rail's Chats mark that draws the same edge and fill, are judged by the inset edge where the look
 *  draws one (--hx-mark-needs-edge), else by the fill. The selected segment's edge divides the thumb from the track: it
 *  is judged on its track, on the thumb it frames, on the card and the page the control sits on, and on each crisp line
 *  the thumb's shadow draws (--sh-tog: an outer layer with no blur that is offset or spread, its colour laid on the
 *  track; shadowLayers). A shadow that cannot be read is a failure of its own (`segment: --sh-tog`). The edge as
 *  painted is judged as well (segmentPaintProblems), beside these, never instead of them. */
export function markProblems(theme: TokenMap, side?: TokenMap): string[] {
  const bad: string[] = [];
  const card = colour(theme, '--hx-card');
  const ground = (g: string) => (g === '--hx-hover' || g === '--hx-selected' ? over(colour(theme, g), card) : colour(theme, g));
  const check = (family: string, name: string, c: RGBA, g: string, at: RGBA) => {
    const r = ratio(over(c, at), at);
    if (r < 3) bad.push(fail(family, `${name} on ${g}`, r2(r)));
  };
  for (const g of RING_GROUNDS) check('ring', '--hx-focus', colour(theme, '--hx-focus'), g, ground(g));
  const edge = colour(theme, '--hx-mark-needs-edge');
  const [needsName, needs] = edge[3] > 0 ? ['--hx-mark-needs-edge', edge] : ['--hx-acc', colour(theme, '--hx-acc')];
  for (const g of ROW_GROUNDS) {
    check('running', '--hx-ok', colour(theme, '--hx-ok'), g, ground(g));
    check('needs', needsName, needs, g, ground(g));
  }
  for (const g of RAIL_GROUNDS) check('rail', needsName, needs, g, ground(g));
  const seg = SEGMENT_EDGE;
  const track = over(colour(theme, '--hx-tog-track'), card);
  check('segment', seg, colour(theme, seg), '--hx-tog-track', track);
  check('segment', seg, colour(theme, seg), '--hx-tog-thumb', over(colour(theme, '--hx-tog-thumb'), track));
  check('segment', seg, colour(theme, seg), '--hx-card', card);
  check('segment', seg, colour(theme, seg), '--hx-bg', colour(theme, '--hx-bg'));
  if (theme.has('--sh-tog')) {
    const layers = shadowLayers(theme, '--sh-tog');
    if (!layers) bad.push(fail('segment', '--sh-tog', 'not a shadow the judge can read'));
    else
      for (const l of layers)
        if (!l.inset && l.blur === 0 && (l.x !== 0 || l.y !== 0 || l.spread > 0) && l.colour[3] > 0) check('segment', seg, colour(theme, seg), '--sh-tog', over(l.colour, track));
  }
  return [...beside(bad, segmentPaintProblems(theme)), ...navRingProblems({ page: theme, side })];
}

/** Every failure of a first reading, then each failure of a second reading that the first did not already report word
 *  for word: the second reading only ever adds. */
export function beside(first: readonly string[], second: readonly string[]): string[] {
  return [...first, ...second.filter((p) => !first.includes(p))];
}

/** The selected segment's edge as painted (family `segment`, 3:1): the thumb's background fills its border box, so the
 *  edge is painted over the thumb, and that painted edge meets the track, the thumb, the card and the page, and the
 *  crisp lines the thumb's shadow draws outside it (--sh-tog: outer layers with no blur, laid on the track, lines that
 *  overlap seen together; crispShadowSpots), the faintest spot judged. markProblems runs it beside its own checks, so a
 *  pair may be named by both. */
export function segmentPaintProblems(theme: TokenMap): string[] {
  const bad: string[] = [];
  const check = (name: string, c: RGBA, g: string, at: RGBA) => {
    const r = ratio(over(c, at), at);
    if (r < 3) bad.push(fail('segment', `${name} on ${g}`, r2(r)));
  };
  const seg = SEGMENT_EDGE;
  const card = colour(theme, '--hx-card');
  const track = over(colour(theme, '--hx-tog-track'), card);
  const thumb = over(colour(theme, '--hx-tog-thumb'), track);
  const painted = over(colour(theme, seg), thumb);
  check(seg, painted, '--hx-tog-track', track);
  check(seg, painted, '--hx-tog-thumb', thumb);
  check(seg, painted, '--hx-card', card);
  check(seg, painted, '--hx-bg', colour(theme, '--hx-bg'));
  const layers = theme.has('--sh-tog') ? shadowLayers(theme, '--sh-tog') : null;
  if (layers) {
    const worst = crispShadowSpots(layers, track).sort((a, b) => ratio(painted, a) - ratio(painted, b))[0];
    if (worst) check(seg, painted, '--sh-tog', worst);
  }
  return bad;
}

// ── Navigation (sidebar, its computer group, the phone bottom bar) ──────────────────────────────────────────────────

/** The grounds a navigation row or tab sits on. The computer group paints --nav-machine-ground where the sidebar's
 *  palette names one (the charcoal sidebar), else the card and the sidebar mixed half and half (shell/Sidebar.module.css
 *  `.machine`, --nav-ground). */
export const NAV_GROUND_NAMES = ['sidebar', 'computer', 'bottom'] as const;
export type NavGround = (typeof NAV_GROUND_NAMES)[number];
/** A navigation ground's colour in one map, as painted: laid over the page where it is see-through. */
export function navGround(t: TokenMap, g: NavGround): RGBA {
  const page = colour(t, '--hx-bg');
  if (g === 'sidebar') return over(colour(t, '--hx-sidebar'), page);
  if (g === 'computer')
    return over(t.has('--nav-machine-ground') ? colour(t, '--nav-machine-ground') : colourOf(t, 'color-mix(in srgb, var(--hx-card) 50%, var(--hx-sidebar))', '--nav-ground'), page);
  return over(colour(t, '--bottom-nav-bg'), page);
}

/** The token a navigation ground paints where it is a single token (the computer group's is a mix, or its own). */
export const NAV_GROUND_PAINT: Readonly<Record<NavGround, string>> = { sidebar: '--hx-sidebar', computer: '--nav-machine-ground', bottom: '--bottom-nav-bg' };

/** The maps a navigation judge reads: the page's, and the sidebar's (the page's with the optional charcoal sidebar's
 *  values over it, which apply inside the sidebar only: its rows and its computer group, never the bottom bar). */
export interface NavMaps {
  page: TokenMap;
  side?: TokenMap;
}
const mapFor = (m: NavMaps, g: NavGround) => (g === 'bottom' ? m.page : (m.side ?? m.page));

/** The colour of a ring declared as `inset 0 0 0 <w> <colour>` or as a list of rings: its last colour. */
export function ringColour(theme: TokenMap, name = '--focus-ring-inset'): RGBA {
  const v = resolve(theme, `var(${name})`);
  const last = /(var\(--[\w-]+\)|#[0-9a-f]{3,8}|rgb\([^)]*\)|transparent)\s*$/i.exec(v)?.[1];
  if (!last) throw new Error(`${name}: no colour at the end of ${v}`);
  return colourOf(theme, last, name);
}

/** The colour of a ring list's first ring (the gap a two-ring focus ring draws between the control and its ring). */
export function ringGapColour(theme: TokenMap, name = '--focus-ring'): RGBA {
  const v = resolve(theme, `var(${name})`);
  const first = /^[^,]*?(var\(--[\w-]+\)|#[0-9a-f]{3,8}|rgb\([^)]*\)|transparent)\s*(?:,|$)/i.exec(v)?.[1];
  if (!first) throw new Error(`${name}: no colour in its first ring: ${v}`);
  return colourOf(theme, first, name);
}

/**
 * The navigation's readable pairs below their floor (family `nav`), on each ground:
 * - a row's or tab's text at rest (--nav-text, --nav-muted), 4.5:1;
 * - in the sidebar and its computer group, the ink a row, a group switch and an icon take (--nav-ink) at rest and on a
 *   hovered or pressed row (--nav-hover laid over the ground), 4.5:1, and a row's waiting note (--nav-muted,
 *   Sidebar.module.css `.attention`) on that hovered row, 4.5:1; on the bottom bar, a pressed tab's text (--nav-muted
 *   on --nav-hover), 4.5:1;
 * - a plain count's digits at rest (--nav-ink on --nav-count-bg laid over the ground), 4.5:1;
 * - an unread or needs-you count's digits at rest (--hx-on-ink on --hx-ink: Sidebar.module.css `[data-activity]`,
 *   BottomNav.module.css `.count > *`), 4.5:1;
 * - the current row's label (--nav-pick-ink on the plate), 4.5:1, and its count's digits (--nav-pick on a --nav-pick-ink
 *   plate), 4.5:1;
 * - every knockout border against the dot or badge it cuts out (3:1): the current row's dot (a --nav-pick border round
 *   a --nav-pick-ink dot, laid over that dot's own colour where see-through); the rail's resting dots (the ground round
 *   --nav-ink for unread and needs-you, round --hx-muted-fill for a plain count; the collapsed rail draws its computer
 *   group on the sidebar's own ground, so those dots sit on the sidebar only); the bottom bar's count outline and the AI
 *   dot (the bar round --hx-ink and --nav-ink), and More's dot (the bar round --hx-muted-fill);
 * - the computer group's running dot (shell/Sidebar.module.css `.live`: --nav-live where the sidebar's palette names
 *   one, else --hx-ok; outlined in the group's ground, so read against it), 3:1.
 */
export function navProblems(m: NavMaps): string[] {
  const bad: string[] = [];
  const need = (floor: number, pair: string, r: number) => {
    if (r < floor) bad.push(fail('nav', pair, r2(r)));
  };
  for (const g of NAV_GROUND_NAMES) {
    const t = mapFor(m, g);
    const at = navGround(t, g);
    for (const x of ['--nav-text', '--nav-muted']) need(4.5, `${x} on ${g}`, ratio(over(colour(t, x), at), at));
    const hover = over(colour(t, '--nav-hover'), at);
    if (g === 'bottom') need(4.5, '--nav-muted on --nav-hover over bottom', ratio(over(colour(t, '--nav-muted'), hover), hover));
    else {
      need(4.5, `--nav-ink on ${g}`, ratio(over(colour(t, '--nav-ink'), at), at));
      need(4.5, `--nav-ink on --nav-hover over ${g}`, ratio(over(colour(t, '--nav-ink'), hover), hover));
      // a row's waiting note (Sidebar.module.css .attention, --nav-muted) stays on a hovered or pressed row
      need(4.5, `--nav-muted on --nav-hover over ${g}`, ratio(over(colour(t, '--nav-muted'), hover), hover));
    }
    const countBg = over(colour(t, '--nav-count-bg'), at);
    need(4.5, `--nav-ink on --nav-count-bg over ${g}`, ratio(over(colour(t, '--nav-ink'), countBg), countBg));
    const badge = over(colour(t, '--hx-ink'), at);
    need(4.5, `--hx-on-ink on --hx-ink over ${g}`, ratio(over(colour(t, '--hx-on-ink'), badge), badge));
    const plate = over(colour(t, '--nav-pick'), at);
    need(4.5, `--nav-pick-ink on --nav-pick over ${g}`, ratio(over(colour(t, '--nav-pick-ink'), plate), plate));
    const pickCount = over(colour(t, '--nav-pick-ink'), plate);
    need(4.5, `current count --nav-pick on --nav-pick-ink over ${g}`, ratio(over(colour(t, '--nav-pick'), pickCount), pickCount));
    // The border cuts the dot out of the icon under it (drawn in --nav-pick-ink on the current row): a see-through
    // border shows that icon, so it is laid over the icon, not the plate.
    need(3, `current dot border --nav-pick against --nav-pick-ink over ${g}`, ratio(over(colour(t, '--nav-pick'), pickCount), pickCount));
    if (g === 'bottom') {
      need(3, 'count outline --bottom-nav-bg against --hx-ink', ratio(at, badge));
      need(3, 'AI dot border --bottom-nav-bg against --nav-ink', ratio(at, over(colour(t, '--nav-ink'), at)));
      need(3, 'More dot border --bottom-nav-bg against --hx-muted-fill', ratio(at, over(colour(t, '--hx-muted-fill'), at)));
    } else if (g === 'sidebar') {
      need(3, `rail dot border ${g} against --nav-ink`, ratio(at, over(colour(t, '--nav-ink'), at)));
      need(3, `rail dot border ${g} against --hx-muted-fill`, ratio(at, over(colour(t, '--hx-muted-fill'), at)));
    }
    if (g === 'computer') need(3, 'running dot on computer', ratio(over(colour(t, t.has('--nav-live') ? '--nav-live' : '--hx-ok'), at), at));
  }
  return bad;
}

/** The navigation's focus ring (--focus-ring-inset as the navigation restates it, and --nav-focus) on each ground, on a
 *  hovered row and on the current row's plate, below 3:1 (family `nav-ring`). */
export function navRingProblems(m: NavMaps): string[] {
  const bad: string[] = [];
  for (const g of NAV_GROUND_NAMES) {
    const t = mapFor(m, g);
    const at = navGround(t, g);
    const rings: Array<[string, RGBA]> = [['ring', ringColour(t)], ...(t.has('--nav-focus') ? [['--nav-focus', colour(t, '--nav-focus')] as [string, RGBA]] : [])];
    const grounds: Array<[string, RGBA]> = [[g, at], [`--nav-hover over ${g}`, over(colour(t, '--nav-hover'), at)], [`--nav-pick over ${g}`, over(colour(t, '--nav-pick'), at)]];
    for (const [rn, ring] of rings)
      for (const [name, ground] of grounds) {
        const r = ratio(over(ring, ground), ground);
        if (r < 3) bad.push(fail('nav-ring', `${rn} on ${name}`, r2(r)));
      }
  }
  return bad;
}

/**
 * How strongly colour marks the current row on one ground: the largest of the plate against its ground, the start bar
 * (--nav-pick-bar) against the plate, and the hairline (--nav-pick-line) against the plate. Bold weight (weightProblems),
 * the bar's shape and aria-current carry the state too.
 */
export function selectionCue(m: NavMaps, g: NavGround): number {
  const t = mapFor(m, g);
  const at = navGround(t, g);
  const plate = over(colour(t, '--nav-pick'), at);
  return Math.max(ratio(plate, at), ratio(over(colour(t, '--nav-pick-bar'), plate), plate), ratio(over(colour(t, '--nav-pick-line'), plate), plate));
}

/**
 * The faintest selection cue the shipped looks draw, per mode and ground, under every highlight and with the charcoal
 * sidebar (rules.test.ts recomputes it and fails unless it is exactly that minimum). Every look, shipped or made, must
 * reach it; it is never lowered to admit a look.
 */
export const SEL_FLOOR: Readonly<Record<Mode, Readonly<Record<NavGround, number>>>> = {
  // Light: Hoody's own current row (a white plate, a faint hairline and the yuzu bar).
  light: { sidebar: 1.3512666728008416, computer: 1.3512666728008416, bottom: 1.3512666728008416 },
  // Dark: Hoody's smoke plate under its faintest highlight bar.
  dark: { sidebar: 4.6859345902119145, computer: 4.6859345902119145, bottom: 4.6859345902119145 },
};

/** The current row's colour cue below the floor on any ground (family `selection`). */
export function selectionProblems(m: NavMaps, mode: Mode): string[] {
  return NAV_GROUND_NAMES.flatMap((g) => {
    const s = selectionCue(m, g);
    return s < SEL_FLOOR[mode][g] - EPS ? [fail('selection', `current row on ${g}`, `${s.toFixed(4)}:1 under ${SEL_FLOOR[mode][g].toFixed(4)}:1`)] : [];
  });
}

/** A font weight token as a number, or null. */
export function weight(theme: TokenMap, name: string): number | null {
  const v = Number(resolve(theme, `var(${name})`));
  return Number.isFinite(v) ? v : null;
}
/** How much heavier the current row's label is than a resting row's: 150, or the shipped looks' least step where that
 *  is smaller (rules.test.ts pins it). */
export const BOLD_STEP = 110;
/** The step a theme made from seeds keeps: the full 150 (madeProblems). */
export const MADE_BOLD_STEP = 150;
/** The current row's bold (--fw-bold) at least `step` over a resting row's weight (--fw-medium), family `weight`. */
export function weightProblems(theme: TokenMap, step: number = BOLD_STEP): string[] {
  const [b, rest] = [weight(theme, '--fw-bold'), weight(theme, '--fw-medium')];
  if (b === null || rest === null) return [fail('weight', '--fw-bold over --fw-medium', 'not a number')];
  return b - rest < step ? [fail('weight', '--fw-bold over --fw-medium', `${b - rest} under ${step}`)] : [];
}

// ── The top bar ────────────────────────────────────────────────────────────────────────────────────────────────────

/** The top bar's ground token: --hx-topbar-bg once a look sets it, else the card the bar paints today
 *  (shell/TopBar.module.css `.bar`). */
export const barGround = (theme: TokenMap): string => (theme.has('--hx-topbar-bg') ? '--hx-topbar-bg' : '--hx-card');
/** The bar's ground as painted: its token laid over the page under it. */
export const barColour = (theme: TokenMap): RGBA => over(colour(theme, barGround(theme)), colour(theme, '--hx-bg'));

/** The faintest bar line Hoody itself draws (light, against the page under the bar): the floor every bar line keeps, in
 *  both modes, on the bar and on the page (rules.test.ts pins it to the exact measure). */
export const BAR_LINE_FLOOR = 1.3915893445682193;

/** The plates the top bar's dark ghost buttons (the AI slot and the Guide's Skills / SDK trigger: shell/TopBar.module.css
 *  `--ghost-text: var(--hx-do-text)`) show their label on, each laid over the bar: hovered and pressed as a ghost
 *  (kit/controls/Button.module.css `.ghost`), hovered and pressed as the frameless icon button they become on a narrow
 *  window, and toggled on (`.button.pressed`: Ask while its dock is open). On a wide window the AI slot sits on its own
 *  plate (shell/TopBar.module.css `.assistant`, --hx-btn-plate), so each is judged laid over that plate over the bar
 *  too. */
export const BAR_GHOST_PLATES = ['--hx-hover', '--hx-press', '--hx-btn-plate', '--hx-btn-plate-hover', '--hx-btn-plate-press'] as const;

/**
 * The top bar's pairs below their floor (family `bar`, and `bar-line` for the hairline):
 * - the ink and the muted text on the bar, 4.5:1;
 * - the dark ghost buttons' label (--hx-do-text) on the bar and on each of BAR_GHOST_PLATES over it and over the AI
 *   slot's plate over it, 4.5:1;
 * - a count badge's knockout ring (the bar) against the badge (--hx-ink), 3:1;
 * - the rendered focus ring (--focus-ring: a gap ring, then the focus colour): the focus colour against its gap and
 *   against the bar, 3:1;
 * - the bar's bottom line (--hx-panel-line) against the bar and the page under it, BAR_LINE_FLOOR.
 */
export function barProblems(theme: TokenMap): string[] {
  const bad: string[] = [];
  const g = barGround(theme);
  const at = barColour(theme);
  const need = (family: string, floor: number, pair: string, r: number) => {
    if (r < floor - (family === 'bar-line' ? EPS : 0)) bad.push(fail(family, pair, family === 'bar-line' ? `${r.toFixed(4)}:1` : r2(r)));
  };
  for (const t of ['--hx-ink', '--hx-muted', '--hx-do-text']) need('bar', 4.5, `${t} on ${g}`, ratio(over(colour(theme, t), at), at));
  const slot = over(colour(theme, '--hx-btn-plate'), at);
  for (const p of BAR_GHOST_PLATES)
    for (const [where, under] of [[g, at], [`--hx-btn-plate over ${g}`, slot]] as const) {
      const plate = over(colour(theme, p), under);
      need('bar', 4.5, `--hx-do-text on ${p} over ${where}`, ratio(over(colour(theme, '--hx-do-text'), plate), plate));
    }
  need('bar', 3, `knockout ring ${g} against --hx-ink`, ratio(at, over(colour(theme, '--hx-ink'), at)));
  const gap = over(ringGapColour(theme), at);
  const ring = ringColour(theme, '--focus-ring');
  need('bar', 3, 'focus ring against its gap', ratio(over(ring, gap), gap));
  need('bar', 3, `focus ring against ${g}`, ratio(over(ring, at), at));
  for (const [name, under] of [[g, at], ['--hx-bg', colour(theme, '--hx-bg')]] as const)
    need('bar-line', BAR_LINE_FLOOR, `--hx-panel-line on ${name}`, ratio(over(colour(theme, '--hx-panel-line'), under), under));
  return bad;
}

// ── Distinctness: states and roles stay apart, at least as far as Hoody keeps them ──────────────────────────────────

/** Steps a person sees as a change of state, each against the state before it, both laid over the card. */
export const STEP_PAIRS = [
  ['--hx-hover', '--hx-card'],
  ['--hx-selected', '--hx-card'],
  ['--hx-press', '--hx-card'],
  ['--hx-btn-plate-hover', '--hx-btn-plate'],
  ['--hx-btn-plate-press', '--hx-btn-plate-hover'],
  ['--hx-acc-hover', '--hx-acc'],
  ['--hx-acc-press', '--hx-acc-hover'],
] as const;
/** The share of Hoody's own separation a look keeps (of a step's contrast above 1:1, of a hue gap, of a ratio). */
export const DISTINCT_SHARE = 0.8;
/** Below this OKLCH chroma a colour has no hue to confuse with another. */
export const GREY_CHROMA = 0.04;
/** The least hue gap between danger and the link or the focus ring (a link never reads as an error). */
export const LINK_DANGER_HUE = 40;
/** The least OKLab distance between the accent and the danger fill any shipped look draws (Hoody's coral highlight):
 *  the accent never becomes danger's colour (rules.test.ts pins it). */
export const ACC_DANGER_FLOOR = 0.10326706362451495;
/** The disabled recipe (--ctl-off-opacity): the opacities the shipped looks draw it at. */
export const OFF_OPACITY = { least: 0.5, most: 0.5 } as const;

/**
 * Pairs that must stay apart, judged against Hoody's map `hoody` in the same mode and highlight:
 * - each state step (STEP_PAIRS) keeps DISTINCT_SHARE of Hoody's contrast above 1:1 (family `distinct-step`);
 * - danger keeps DISTINCT_SHARE of Hoody's hue gap from ok and of its contrast with the ink; the link and the focus ring
 *   stay LINK_DANGER_HUE degrees from danger; the accent stays ACC_DANGER_FLOOR from danger (family `distinct-role`);
 * - a disabled control is drawn at an opacity between OFF_OPACITY.least and .most (family `disabled`).
 * A grey colour (chroma under GREY_CHROMA) has no hue gap to keep. Danger against the accent is judged by distance, not
 * hue: Hoody's own coral highlight draws its accent 10 degrees of hue from danger, apart in lightness.
 */
export function distinctProblems(theme: TokenMap, hoody: TokenMap): string[] {
  const bad: string[] = [];
  const step = (t: TokenMap, a: string, b: string) => {
    const card = colour(t, '--hx-card');
    const under = over(colour(t, b), card);
    return ratio(over(colour(t, a), card), under) - 1;
  };
  for (const [a, b] of STEP_PAIRS) {
    const mine = step(theme, a, b);
    const need = DISTINCT_SHARE * step(hoody, a, b);
    if (mine < need) bad.push(fail('distinct-step', `${a} against ${b}`, `${(1 + mine).toFixed(3)}:1 under ${(1 + need).toFixed(3)}:1`));
  }
  const gap = (t: TokenMap, a: string, b: string): number | null => {
    const [, ca, ha] = oklch(colour(t, a));
    const [, cb, hb] = oklch(colour(t, b));
    return ca < GREY_CHROMA || cb < GREY_CHROMA ? null : hueGap(ha, hb);
  };
  const okGap = gap(theme, '--hx-danger-fill', '--hx-ok');
  const okRef = gap(hoody, '--hx-danger-fill', '--hx-ok') ?? LINK_DANGER_HUE / DISTINCT_SHARE;
  if (okGap !== null && okGap < DISTINCT_SHARE * okRef) bad.push(fail('distinct-role', '--hx-danger-fill hue against --hx-ok', `${okGap.toFixed(0)}° under ${(DISTINCT_SHARE * okRef).toFixed(0)}°`));
  const ink = (t: TokenMap) => ratio(colour(t, '--hx-danger-fill'), colour(t, '--hx-ink'));
  if (ink(theme) < DISTINCT_SHARE * ink(hoody)) bad.push(fail('distinct-role', '--hx-danger-fill against --hx-ink', `${r2(ink(theme))} under ${r2(DISTINCT_SHARE * ink(hoody))}`));
  for (const t of ['--hx-link', '--hx-focus']) {
    const mine = gap(theme, '--hx-danger-fill', t);
    if (mine !== null && mine < LINK_DANGER_HUE) bad.push(fail('distinct-role', `${t} hue against --hx-danger-fill`, `${mine.toFixed(0)}° under ${LINK_DANGER_HUE}°`));
  }
  const accDanger = deltaE(colour(theme, '--hx-acc'), colour(theme, '--hx-danger-fill'));
  if (accDanger < ACC_DANGER_FLOOR - EPS) bad.push(fail('distinct-role', '--hx-acc against --hx-danger-fill', `${accDanger.toFixed(4)} under ${ACC_DANGER_FLOOR.toFixed(4)}`));
  const off = Number(resolve(theme, 'var(--ctl-off-opacity)'));
  if (!(off >= OFF_OPACITY.least && off <= OFF_OPACITY.most)) bad.push(fail('disabled', '--ctl-off-opacity', `${off} outside ${OFF_OPACITY.least}..${OFF_OPACITY.most}`));
  return bad;
}

// ── Fixed marks against the grounds a theme sets ────────────────────────────────────────────────────────────────────

/** Colours that never follow a theme: the realm colours and the brand yellow. (The language flags are artwork on their
 *  own frame; their white field already meets a white card in Hoody, so it has no floor to keep.) */
export const FIXED_MARKS = ['--hx-r-red', '--hx-r-orange', '--hx-r-yellow', '--hx-r-green', '--hx-r-teal', '--hx-r-blue', '--hx-r-purple', '--hx-r-pink', '--hx-brand-yellow'] as const;
/** The grounds a fixed mark sits on: the page, the card, the sidebar and the top bar. */
export const MARK_GROUNDS = ['--hx-bg', '--hx-card', '--hx-sidebar', 'bar'] as const;
/** Each fixed mark's least contrast and least OKLab distance against those grounds over the shipped looks, both modes and
 *  every highlight (rules.test.ts pins each to the exact measure). */
export const FIXED_FLOOR: Readonly<Record<(typeof FIXED_MARKS)[number], { ratio: number; distance: number }>> = {
  '--hx-r-red': { ratio: 3.0215256414954164, distance: 0.3738706924695758 },
  '--hx-r-orange': { ratio: 2.063573250260471, distance: 0.26906389974801503 },
  '--hx-r-yellow': { ratio: 1.4184746390408602, distance: 0.19427312961755708 },
  '--hx-r-green': { ratio: 1.0376746519312008, distance: 0.21197159155288164 },
  '--hx-r-teal': { ratio: 1.0097994747272934, distance: 0.15870786424724867 },
  '--hx-r-blue': { ratio: 2.5050685994689417, distance: 0.31481759224669686 },
  '--hx-r-purple': { ratio: 2.8773327510885776, distance: 0.4046601711340704 },
  '--hx-r-pink': { ratio: 2.9950259619831807, distance: 0.37049314786458437 },
  '--hx-brand-yellow': { ratio: 1.0044516694636016, distance: 0.19668525422866112 },
};
/** A fixed mark's contrast and distance against one of MARK_GROUNDS. */
export function fixedMarkMeasure(theme: TokenMap, mark: string, g: (typeof MARK_GROUNDS)[number]): { ratio: number; distance: number } {
  const at = g === 'bar' ? barColour(theme) : colour(theme, g);
  const c = over(colour(theme, mark), at);
  return { ratio: ratio(c, at), distance: deltaE(c, at) };
}
/** Each fixed mark under its floor on a ground (family `fixed`). `grounds`: the grounds to judge (the charcoal sidebar's
 *  map is judged on the sidebar alone), `where` names that map in each failure. */
export function fixedMarkProblems(theme: TokenMap, grounds: readonly (typeof MARK_GROUNDS)[number][] = MARK_GROUNDS, where = ''): string[] {
  const bad: string[] = [];
  for (const mark of FIXED_MARKS)
    for (const g of grounds) {
      const m = fixedMarkMeasure(theme, mark, g);
      const f = FIXED_FLOOR[mark];
      if (m.ratio < f.ratio - EPS) bad.push(fail('fixed', `${mark} contrast on ${g}${where}`, `${m.ratio.toFixed(4)}:1 under ${f.ratio.toFixed(4)}:1`));
      if (m.distance < f.distance - EPS) bad.push(fail('fixed', `${mark} distance on ${g}${where}`, `${m.distance.toFixed(4)} under ${f.distance.toFixed(4)}`));
    }
  return bad;
}

// ── Plates, washes and icons: pairs on a named ground ─────────────────────────────────────────────────────────────

/** One pair: `fg` on `bg` at `floor` (WCAG: 4.5:1 for text, 3:1 for a graphic). */
export interface Pair {
  readonly fg: string;
  readonly bg: string;
  readonly floor: number;
}
/** The grounds a plate is laid on: the page, the card, a raised layer, a filled well. */
export const PLATE_GROUNDS = ['--hx-bg', '--hx-card', '--hx-raised', '--hx-fill'] as const;
/** The Verdict state plate's text tints. */
export const VERDICT_TEXT = ['--hx-verdict-ink', '--hx-verdict-muted', '--hx-verdict-next', '--hx-verdict-warn', '--hx-verdict-danger', '--hx-verdict-good'] as const;
/** The feature plate's text tints. */
export const FEATURE_TEXT = ['--hx-feature-ink', '--hx-feature-muted', '--hx-feature-next', '--hx-feature-accent', '--hx-feature-warn', '--hx-feature-danger', '--hx-feature-good'] as const;
/** The light feature plate's edges, each on the plate and on every ground it sits on. */
export const FEATURE_EDGES = ['--hx-feature-edge', '--hx-feature-frame', '--hx-feature-tile-edge'] as const;
/** A Track node's number on its node, by the rule that paints it (kit/data/Track.module.css; the dark tokens test binds
 *  each to its rule): at rest, now, warn and danger 4.5:1; the done node's tick, a graphic, 3:1. */
export const TRACK_PAIRS: Readonly<Record<string, Pair>> = {
  '.node': { fg: '--hx-muted', bg: '--hx-plate-bg', floor: 4.5 },
  '.state_now .node': { fg: '--hx-on-ink', bg: '--hx-ink', floor: 4.5 },
  '.tone_warn .node': { fg: '--hx-on-warn', bg: '--hx-warn-fill', floor: 4.5 },
  '.tone_danger .node': { fg: '--hx-plate-bg', bg: '--hx-danger', floor: 4.5 },
  '.state_done .node': { fg: '--hx-acc-ink', bg: '--hx-acc', floor: 3 },
};
/** A popover row's text, on the popover and on its focused row (--pop-hover laid over --pop-bg). */
export const POP_TEXT = ['--hx-ink', '--hx-muted', '--hx-faint'] as const;
/** The inks the popover family judges: its text, and a destructive menu item's label (kit/overlays/Menu.module.css
 *  `.danger`), which keeps --hx-danger on the focused row too. */
export const POP_INKS = ['--hx-ink', '--hx-muted', '--hx-faint', '--hx-danger'] as const;
/** The plates a destructive button's label (--hx-danger-on) sits on: at rest, then hovered or pressed. */
export const DANGER_SOLID_PLATES = ['--hx-danger-solid', '--hx-danger-deep'] as const;
/** The see-through washes a hovered, pressed or selected control lays over its ground: a ghost button, a row, a tab, a
 *  selected table row, a popover's focused row. */
export const PRESS_WASHES = ['--hx-press', '--hx-hover', '--hx-selected', '--pop-hover'] as const;
/** The inks such a control keeps under its wash: a ghost button's label and icon, a row's ink, its muted and faint
 *  text (a row's meta, a menu item's description), a destructive item's label, a link in a selected row and a text
 *  button there, at rest and pressed, the destructive one too (kit/controls/Link.module.css). */
export const PRESS_INKS = ['--hx-btn-text', '--hx-btn-icon', '--hx-ink', '--hx-muted', '--hx-faint', '--hx-danger', '--hx-link', '--hx-do-pressed', '--hx-do-text', '--hx-do-danger-pressed'] as const;
/** The grounds a washed control sits on. */
export const PRESS_GROUNDS = ['--hx-bg', '--hx-card', '--hx-raised'] as const;
/** The grounds each wash is laid over: the page's washes on PRESS_GROUNDS, and the pressed menu item
 *  (kit/overlays/Menu.module.css `.item[data-pressed]`) and the focused one (`--pop-hover`) on the popover. */
export const PRESS_WASH_GROUNDS: Readonly<Record<(typeof PRESS_WASHES)[number], readonly string[]>> = {
  '--hx-press': ['--hx-bg', '--hx-card', '--hx-raised', '--pop-bg'],
  '--hx-hover': PRESS_GROUNDS,
  '--hx-selected': PRESS_GROUNDS,
  '--pop-hover': ['--pop-bg'],
};
/** A band's icon on its fill (kit/states/Band.module.css), 3:1: the calm and accent bands' muted icon, each status band's
 *  own colour. */
export const NOTICE_ICONS = [['--hx-muted', '--hx-notice-calm'], ['--hx-muted', '--hx-acc-soft'], ['--hx-warn', '--hx-notice-warn'], ['--hx-danger', '--hx-notice-danger'], ['--hx-ok', '--hx-notice-ok']] as const;

/**
 * The pairs drawn on a plate, a wash or a band, below their floor, each ground laid over the grounds it sits on where
 * it is see-through and each ink over its ground:
 * - the Verdict plate's tints on the plate (`verdict`, 4.5:1), and in dark the plate the deepest surface, its edge drawn
 *   over the plate at 4:1 beside each ground it sits on;
 * - the feature plate's tints (`feature`, 4.5:1), and in light its edges on the plate and each ground (3:1);
 * - each Track node's number on its node (`track`);
 * - each of POP_INKS on the popover and on its focused row (`popover`, 4.5:1);
 * - a destructive button's label on its plates (`danger-solid`, 4.5:1);
 * - each of PRESS_INKS under each of PRESS_WASHES on each ground it is laid over (`press`, 4.5:1; POP_INKS on the
 *   popover's focused row are the popover family's);
 * - a band's icon on its fill over the page and the card (`notice-icon`, 3:1).
 */
export function surfaceProblems(theme: TokenMap, mode: Mode): string[] {
  const bad: string[] = [];
  const need = (family: string, floor: number, pair: string, r: number) => {
    if (r < floor) bad.push(fail(family, pair, r2(r)));
  };
  for (const t of VERDICT_TEXT) need('verdict', 4.5, `${t} on --hx-verdict-bg`, pairRatio(theme, t, '--hx-verdict-bg', PLATE_GROUNDS));
  if (mode === 'dark') {
    const plate = colour(theme, '--hx-verdict-bg');
    for (const g of PLATE_GROUNDS) {
      const ground = colour(theme, g);
      const laid = over(plate, ground);
      if (!(lum(laid) < lum(ground))) bad.push(fail('verdict', `--hx-verdict-bg deeper than ${g}`, 'not deeper'));
      need('verdict', 4, `--hx-verdict-edge over --hx-verdict-bg beside ${g}`, ratio(over(colour(theme, '--hx-verdict-edge'), laid), ground));
    }
  }
  for (const t of FEATURE_TEXT) need('feature', 4.5, `${t} on --hx-feature-bg`, pairRatio(theme, t, '--hx-feature-bg', PLATE_GROUNDS));
  if (mode === 'light') {
    for (const e of FEATURE_EDGES) for (const g of ['--hx-feature-bg', ...PLATE_GROUNDS]) need('feature', 3, `${e} on ${g}`, pairRatio(theme, e, g, PLATE_GROUNDS));
    need('feature', 3, '--hx-feature-control-line on --hx-feature-bg', pairRatio(theme, '--hx-feature-control-line', '--hx-feature-bg', PLATE_GROUNDS));
  }
  for (const [rule, p] of Object.entries(TRACK_PAIRS)) need('track', p.floor, `${rule} ${p.fg} on ${p.bg}`, pairRatio(theme, p.fg, p.bg, PLATE_GROUNDS));
  for (const t of POP_INKS) {
    need('popover', 4.5, `${t} on --pop-bg`, pairRatio(theme, t, '--pop-bg'));
    need('popover', 4.5, `${t} on --pop-hover over --pop-bg`, pairRatio(theme, t, '--pop-hover', ['--pop-bg']));
  }
  for (const p of DANGER_SOLID_PLATES) need('danger-solid', 4.5, `--hx-danger-on on ${p}`, pairRatio(theme, '--hx-danger-on', p, FRAME_GROUNDS));
  const popText: readonly string[] = POP_INKS;
  for (const ink of PRESS_INKS)
    for (const w of PRESS_WASHES)
      for (const g of PRESS_WASH_GROUNDS[w]) if (!(w === '--pop-hover' && popText.includes(ink))) need('press', 4.5, `${ink} on ${w} over ${g}`, pairRatio(theme, ink, w, [g]));
  for (const [icon, fill] of NOTICE_ICONS) for (const g of PAGE_GROUNDS) need('notice-icon', 3, `${icon} on ${fill} over ${g}`, pairRatio(theme, icon, fill, [g]));
  return bad;
}

// ── Hairlines, warm grounds and the disabled primary ───────────────────────────────────────────────────────────────

/** The hairlines that separate rows and cells, each on the page and the card. */
export const LINES = ['--hx-line', '--hx-line-2'] as const;
/** Each hairline's faintest contrast on the page or the card as Hoody draws it, per mode, under every highlight
 *  (rules.test.ts pins each to the exact measure): no look draws a fainter one. A shipped look fainter than Hoody is
 *  named in SHORTFALLS; the floor is never lowered to it. */
export const LINE_FLOOR: Readonly<Record<Mode, Readonly<Record<(typeof LINES)[number], number>>>> = {
  light: { '--hx-line': 1.2585805937711236, '--hx-line-2': 1.1308353962042297 },
  dark: { '--hx-line': 1.3219587328180988, '--hx-line-2': 1.174132321331193 },
};
/** Each hairline under its floor (family `line`). */
export function lineProblems(theme: TokenMap, mode: Mode): string[] {
  const bad: string[] = [];
  for (const l of LINES)
    for (const g of PAGE_GROUNDS) {
      const r = pairRatio(theme, l, g);
      if (r < LINE_FLOOR[mode][l] - EPS) bad.push(fail('line', `${l} on ${g}`, `${r.toFixed(4)}:1 under ${LINE_FLOOR[mode][l].toFixed(4)}:1`));
    }
  return bad;
}

/** The grounds a danger or warning band is laid on: the page, the card, the sidebar, a raised layer. */
export const WARM_GROUNDS = ['--hx-bg', '--hx-card', '--hx-sidebar', '--hx-raised'] as const;
/** How near (degrees of OKLCH hue) a ground's hue must come to danger's or warning's to be held to WARM_CHROMA. */
export const WARM_HUE = 40;
/** The most chroma a ground keeps within WARM_HUE of danger's or warning's hue: the most any shipped look draws there
 *  (rules.test.ts pins it), so a danger or warning band never melts into the page. */
export const WARM_CHROMA = 0.014779484976417883;
/** The least OKLab distance between the accent and the warning fill a shipped look draws outside SHORTFALLS (Paper's
 *  light terracotta; rules.test.ts pins it): the accent never becomes warning's colour. A look nearer than this is
 *  named, never let in by lowering it. */
export const ACC_WARN_FLOOR = 0.07880614229633948;
/** How far a colour leans into a status colour: its OKLCH chroma, times how near its hue comes to the status fill's
 *  (1 at the same hue, falling evenly to 0 at WARM_HUE degrees apart). A grey leans nowhere. */
export function leanInto(c: RGBA, status: RGBA): number {
  const [, chroma, h] = oklch(c);
  return chroma * Math.max(0, 1 - hueGap(h, oklch(status)[2]) / WARM_HUE);
}
/** The most the accent leans into the warning fill and into the danger fill in any shipped look (rules.test.ts pins
 *  each): Hoody's own yellow in dark, Hoody's coral highlight. An accent of warning's or danger's own hue keeps less
 *  chroma than that, so it never reads as a status. */
export const ACC_LEAN: Readonly<Record<'--hx-warn-fill' | '--hx-danger-fill', number>> = {
  '--hx-warn-fill': 0.1017083353836568,
  '--hx-danger-fill': 0.1146800953190733,
};

/**
 * Grounds and the accent kept apart from danger and warning (family `warm`): a ground (WARM_GROUNDS) whose hue is within
 * WARM_HUE of the danger or the warning fill's holds at most WARM_CHROMA; the accent stays ACC_WARN_FLOOR from the
 * warning fill, and leans into each status fill no more than ACC_LEAN.
 */
export function warmProblems(theme: TokenMap): string[] {
  const bad: string[] = [];
  const hd = oklch(colour(theme, '--hx-danger-fill'))[2];
  const hw = oklch(colour(theme, '--hx-warn-fill'))[2];
  for (const g of WARM_GROUNDS) {
    const [, c, h] = oklch(over(colour(theme, g), colour(theme, '--hx-bg')));
    if (c > WARM_CHROMA + EPS && (hueGap(h, hd) <= WARM_HUE || hueGap(h, hw) <= WARM_HUE)) bad.push(fail('warm', `${g} chroma near danger or warning`, `${c.toFixed(4)} over ${WARM_CHROMA.toFixed(4)}`));
  }
  const d = deltaE(colour(theme, '--hx-acc'), colour(theme, '--hx-warn-fill'));
  if (d < ACC_WARN_FLOOR - EPS) bad.push(fail('warm', '--hx-acc against --hx-warn-fill', `${d.toFixed(4)} under ${ACC_WARN_FLOOR.toFixed(4)}`));
  for (const [s, cap] of Object.entries(ACC_LEAN)) {
    const lean = leanInto(colour(theme, '--hx-acc'), colour(theme, s));
    if (lean > cap + EPS) bad.push(fail('warm', `--hx-acc leans into ${s}`, `${lean.toFixed(4)} over ${cap.toFixed(4)}`));
  }
  return bad;
}

/** The disabled primary button's recipe (--hx-btn-off-opacity): the opacities the shipped looks draw it at. */
export const BTN_OFF_OPACITY = { least: 0.5, most: 0.5 } as const;
/** The least OKLab distance between the disabled primary's plate (laid over the card) and the live accent any shipped
 *  look draws (rules.test.ts pins it): a disabled primary never looks enabled. */
export const BTN_OFF_FLOOR = 0.06550769945522632;
/** The disabled primary's plate as painted: the whole button is drawn at --hx-btn-off-opacity
 *  (kit/controls/Button.module.css `.primary` disabled), so the plate laid over its ground is laid over it again at
 *  that opacity. The ground: the card, or the page a page header's actions sit on (kit/layouts/PageHeader.module.css). */
export function disabledPlate(theme: TokenMap, ground: OffGround = '--hx-card'): RGBA {
  const under = colour(theme, ground);
  const [r, g, b] = over(colour(theme, '--hx-btn-off-plate'), under);
  return over([r, g, b, Number(resolve(theme, 'var(--hx-btn-off-opacity)'))], under);
}
/** The grounds a disabled primary is painted on: the card, the page, a Widget's body, a dialog or popover layer, and a
 *  dialog's or drawer's footer bar. */
export const OFF_GROUNDS = ['--hx-card', '--hx-bg', '--card-body', '--hx-raised', '--bar-bg'] as const;
/** The grounds held to the card's floor (BTN_OFF_PAINTED_FLOOR): no shipped look draws the painted plate nearer the
 *  accent on any of them than on the card (rules.test.ts measures it). */
export const OFF_CARD_FLOOR_GROUNDS = ['--card-body', '--hx-raised', '--bar-bg'] as const;
export type OffGround = (typeof OFF_GROUNDS)[number];
/** The least OKLab distance between that painted plate and the live accent any shipped look draws (rules.test.ts pins
 *  it; Hoody's chalk highlight, whose white accent sits by a white card). */
export const BTN_OFF_PAINTED_FLOOR = 0.032615832898744944;
/** The same on the page, each ground held to its own shipped least (rules.test.ts pins it): neither floor is lowered
 *  to the other's. */
export const BTN_OFF_PAINTED_PAGE_FLOOR = 0.0547886878741134;
/** A disabled primary drawn outside the shipped opacities, or in the enabled accent's colour: its plate before the
 *  opacity, and as painted on each of OFF_GROUNDS (family `disabled`). */
export function disabledPrimaryProblems(theme: TokenMap): string[] {
  const bad: string[] = [];
  const op = Number(resolve(theme, 'var(--hx-btn-off-opacity)'));
  if (!(op >= BTN_OFF_OPACITY.least && op <= BTN_OFF_OPACITY.most)) bad.push(fail('disabled', '--hx-btn-off-opacity', `${op} outside ${BTN_OFF_OPACITY.least}..${BTN_OFF_OPACITY.most}`));
  const d = deltaE(over(colour(theme, '--hx-btn-off-plate'), colour(theme, '--hx-card')), colour(theme, '--hx-acc'));
  if (d < BTN_OFF_FLOOR - EPS) bad.push(fail('disabled', '--hx-btn-off-plate against --hx-acc', `${d.toFixed(4)} under ${BTN_OFF_FLOOR.toFixed(4)}`));
  if (Number.isFinite(op)) {
    const p = deltaE(disabledPlate(theme), colour(theme, '--hx-acc'));
    if (p < BTN_OFF_PAINTED_FLOOR - EPS) bad.push(fail('disabled', '--hx-btn-off-plate as painted against --hx-acc', `${p.toFixed(4)} under ${BTN_OFF_PAINTED_FLOOR.toFixed(4)}`));
    const q = deltaE(disabledPlate(theme, '--hx-bg'), colour(theme, '--hx-acc'));
    if (q < BTN_OFF_PAINTED_PAGE_FLOOR - EPS) bad.push(fail('disabled', '--hx-btn-off-plate as painted on --hx-bg against --hx-acc', `${q.toFixed(4)} under ${BTN_OFF_PAINTED_PAGE_FLOOR.toFixed(4)}`));
    for (const g of OFF_CARD_FLOOR_GROUNDS) {
      const o = deltaE(disabledPlate(theme, g), colour(theme, '--hx-acc'));
      if (o < BTN_OFF_PAINTED_FLOOR - EPS) bad.push(fail('disabled', `--hx-btn-off-plate as painted on ${g} against --hx-acc`, `${o.toFixed(4)} under ${BTN_OFF_PAINTED_FLOOR.toFixed(4)}`));
    }
  }
  return bad;
}

// ── The logo's colour pairs ────────────────────────────────────────────────────────────────────────────────────────

/** A place that draws the Hoody or Hub mark: the mark's token, the ground right around it, and the
 *  see-through washes that ground takes ('bare': the ground alone). kit/brandPairs.test.ts binds each to the rules that
 *  paint it and keeps this list equal to the places it finds. */
export interface BrandPair {
  readonly mark: string;
  readonly ground: string;
  readonly washes?: readonly string[];
}
/** Every place the Hub draws the mark in theme colours (the QR code's mark is its own fixed ink on white: no theme
 *  reaches it). */
export const BRAND_PAIRS: Readonly<Record<string, BrandPair>> = {
  sidebarLockup: { mark: '--nav-ink', ground: '--hx-sidebar' },
  lockLogo: { mark: '--hx-ink', ground: '--hx-bg' },
  signinLogo: { mark: '--hx-ink', ground: '--hx-bg' },
  maintenanceLogo: { mark: '--hx-ink', ground: '--hx-bg' },
  gridLit: { mark: '--hx-mark-lit', ground: '--hx-bg' },
  gridMark: { mark: '--hx-ink', ground: '--hx-bg' },
  connectHead: { mark: '--hx-acc-ink', ground: '--hx-acc' },
  mapPin: { mark: '--hx-acc-ink', ground: '--hx-acc' },
  workBar: { mark: '--hx-muted', ground: '--hx-card' },
  currentRow: { mark: '--nav-pick-ink', ground: '--nav-pick' },
  modelRow: { mark: '--hx-ink', ground: '--hx-card' },
  modelRowChosen: { mark: '--hx-ink', ground: '--hx-raised' },
  computerInclusion: { mark: '--hx-feature-ink', ground: '--hx-feature-bg' },
  disconnect: { mark: '--hx-danger', ground: '--hx-raised' },
  managedEntry: { mark: '--hx-verdict-good', ground: '--hx-verdict-bg' },
  install: { mark: '--hx-ink', ground: '--hx-card' },
  agentsRailNow: { mark: '--hx-ink', ground: '--hx-card', washes: ['--hx-selected'] },
  agentsRail: { mark: '--hx-rail-tile-text', ground: '--hx-card' },
  agentsEmpty: { mark: '--hx-acc', ground: '--hx-verdict-bg' },
  agentChip: { mark: '--hx-btn-text', ground: '--hx-btn-plate' },
  areasLogo: { mark: '--hx-ink', ground: '--hx-sidebar' },
  doorLogo: { mark: '--hx-ink', ground: '--hx-bg' },
  feedAsker: { mark: '--hx-ink', ground: '--hx-card' },
  feedDraft: { mark: '--hx-ink', ground: '--hx-bg' },
};

/** Yellow: a light colour whose blue is well below its red and green (the brand's #ef2 and every press of it). */
const isYellow = ([r, g, b]: RGBA) => r >= 200 && g >= 200 && b <= 140;
/** White or near-white: every channel at 225 or more (white, the light theme's greys at #e8e8e8 and up). */
const isWhite = ([r, g, b]: RGBA) => Math.min(r, g, b) >= 225;
/** Why a mark on a ground breaks the logo's colour pairs, or null: never a yellow mark on white nor a white mark on
 *  yellow; 3:1 or more (a graphic, WCAG 1.4.11); dark on a light ground, light on a dark one. The mark is laid over the
 *  ground where it is see-through. */
export function brandFault(markColour: RGBA, groundColour: RGBA): string | null {
  const ground = over(groundColour, [255, 255, 255, 1]);
  const mark = over(markColour, ground);
  if (isYellow(mark) && isWhite(ground)) return `a yellow mark ${hex(mark)} on a white ground ${hex(ground)}`;
  if (isWhite(mark) && isYellow(ground)) return `a white mark ${hex(mark)} on a yellow ground ${hex(ground)}`;
  const r = ratio(mark, ground);
  if (r < 3) return `${hex(mark)} on ${hex(ground)} is ${r.toFixed(2)}:1, under 3:1`;
  const light = lum(ground) > 0.18;
  if (light && lum(mark) >= lum(ground)) return `${hex(mark)} is not darker than its light ground ${hex(ground)}`;
  if (!light && lum(mark) <= lum(ground)) return `${hex(mark)} is not lighter than its dark ground ${hex(ground)}`;
  return null;
}
const hex = (c: RGBA) => `#${c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
/** Every place whose mark breaks the logo's colour pairs on its ground, bare or under each of its washes (family
 *  `brand`); then each place as painted (brandLaidProblems, `side` the charcoal sidebar's map), beside this reading,
 *  never instead of it, so a pair may be named by both. */
export function brandProblems(theme: TokenMap, side?: TokenMap): string[] {
  const bad: string[] = [];
  for (const [name, p] of Object.entries(BRAND_PAIRS)) {
    const bare = colour(theme, p.ground);
    const mark = colour(theme, p.mark);
    for (const state of p.washes ?? ['bare']) {
      const ground = state === 'bare' ? bare : over(colour(theme, state), over(bare, colour(theme, '--hx-bg')));
      const why = brandFault(mark, ground);
      if (why) bad.push(fail('brand', `${name}${state === 'bare' ? '' : ` under ${state}`}`, why));
    }
  }
  return beside(bad, brandLaidProblems(theme, side));
}

/** The navigation grounds a place in the navigation is laid on (every other place sits on the page). */
export const BRAND_NAV: Readonly<Record<string, readonly NavGround[]>> = { sidebarLockup: ['sidebar'], currentRow: ['sidebar', 'computer'] };
/** A ground a place is also painted on, beyond its BRAND_PAIRS ground: the app installation mark sits in a kit Widget,
 *  whose body (--card-body) is the ground right around it. */
export const BRAND_ALSO_ON: Readonly<Record<string, readonly string[]>> = { install: ['--card-body'] };

/** Every place whose mark breaks the logo's colour pairs as painted (family `brand`): its ground (and each ground
 *  BRAND_ALSO_ON adds, named `on <ground>`) laid over what it sits on, the page or each navigation ground BRAND_NAV
 *  names (navGround), then the washes laid over that, in either mode. `side`: the charcoal sidebar's map; the places in
 *  the sidebar and its computer group are judged in it too, named `(charcoal sidebar)`. */
export function brandLaidProblems(theme: TokenMap, side?: TokenMap): string[] {
  const bad: string[] = [];
  const judge = (t: TokenMap, name: string, p: BrandPair, under: RGBA, where: string) => {
    const bare = over(colour(t, p.ground), under);
    const mark = colour(t, p.mark);
    for (const state of p.washes ?? ['bare']) {
      const ground = state === 'bare' ? bare : over(colour(t, state), bare);
      const why = brandFault(mark, ground);
      if (why) bad.push(fail('brand', `${name}${state === 'bare' ? '' : ` under ${state}`}${where}`, why));
    }
  };
  // A place whose ground is the navigation ground's own paint (the lockup on the sidebar) is laid on the page once,
  // not on that ground laid on the page again.
  const onNav = (t: TokenMap, p: BrandPair, g: NavGround) => (NAV_GROUND_PAINT[g] === p.ground ? colour(t, '--hx-bg') : navGround(t, g));
  for (const [name, p] of Object.entries(BRAND_PAIRS)) {
    const on = BRAND_NAV[name];
    if (!on) judge(theme, name, p, colour(theme, '--hx-bg'), '');
    else for (const g of on) judge(theme, name, p, onNav(theme, p, g), on.length > 1 ? ` on ${g}` : '');
    if (side && on) for (const g of on.filter((x) => x !== 'bottom')) judge(side, name, p, onNav(side, p, g), `${on.length > 1 ? ` on ${g}` : ''} (charcoal sidebar)`);
    for (const g of BRAND_ALSO_ON[name] ?? []) judge(theme, name, { ...p, ground: g }, colour(theme, '--hx-bg'), ` on ${g}`);
  }
  return bad;
}

// ── Sizes ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Control and target sizes, by name: a name with an `-h` or `hit` part, the touch floor and gap, the toggle box. A look
 *  may raise them, never lower them (app/conformance.looks.test.ts reads the same names). */
export const SIZE_NAME = /(?:^--|-)(?:h|hit)(?:-|$)|^--touch-(?:min|gap)$|^--toggle-box$/;

/** Where a var() reference stood: its text stays its own tokens, never joined to what is written beside it. A value
 *  that holds this character itself is refused (the browser reads it as a stray character). */
const CUT = '\u0001';
const SPACE = /^[ \n\t\r\f]$/;
/** A var() reference, only where `var(` starts a function: never after a name character, so the `var(` inside
 *  `24pxvar(` or `-var(` (a dimension, another function name) is left as written and the value is refused. */
const VAR_REF = /(?<![\w\-\\\u{80}-\u{10FFFF}])var\(\s*(--[\w-]+)\s*\)/gu;

/** A length in px from a value as the browser reads it: px, rem (16px), a unitless 0 standing alone, var() (each
 *  reference replaced by its token's text first, as the browser does, its tokens kept apart from their neighbours, so
 *  a reference followed by px is a number and a word, not a length), and inside calc(), min(), max() and clamp() the operators
 *  + - * / (+ and - with white space on both sides; a sum of lengths or of plain numbers, a length times or over a
 *  plain number). min(), max() and clamp() take all lengths or all plain numbers. clamp(a, v, b) is
 *  max(a, min(v, b)). null for anything else: a percentage, a viewport unit, a keyword, a plain number other than 0, an
 *  operator outside a math function, a sum of a length and a plain number. */
export function lengthPx(theme: TokenMap, value: string): number | null {
  let src = value.trim();
  if (src.includes(CUT)) return null;
  for (let n = 0; /var\(/.test(src); n++) {
    if (n > 20) return null;
    let unknown = false;
    src = src.replace(VAR_REF, (_m, name: string) => {
      const v = theme.get(name);
      if (v === undefined || v.includes(CUT)) unknown = true;
      return `${CUT}${v ?? ''}${CUT}`;
    });
    if (unknown || /var\(/.test(src.replace(VAR_REF, ''))) return null;
  }
  src = src.trim();
  /** A value and whether it is a length (else a plain number). */
  type Q = { n: number; len: boolean } | null;
  let i = 0;
  let math = 0;
  const ws = () => {
    while (src[i] === CUT || SPACE.test(src[i] ?? '')) i++;
  };
  /** Whether the run of white space and cuts from `j` on (step 1) or back (step -1) holds white space. */
  const spaced = (j: number, step: 1 | -1) => {
    let seen = false;
    for (; src[j] === CUT || SPACE.test(src[j] ?? ''); j += step) if (src[j] !== CUT) seen = true;
    return seen;
  };
  const expr = (): Q => {
    let v = term();
    ws();
    while (v && math > 0 && (src[i] === '+' || src[i] === '-')) {
      if (!spaced(i - 1, -1) || !spaced(i + 1, 1)) return null;
      const op = src[i++];
      const w = term();
      if (!w || v.len !== w.len) return null;
      v = { n: op === '+' ? v.n + w.n : v.n - w.n, len: v.len };
      ws();
    }
    return v;
  };
  const term = (): Q => {
    let v = factor();
    ws();
    while (v && math > 0 && (src[i] === '*' || src[i] === '/')) {
      const op = src[i++];
      const w = factor();
      if (!w) return null;
      if (op === '*') {
        if (v.len && w.len) return null;
        v = { n: v.n * w.n, len: v.len || w.len };
      } else {
        if (w.len || w.n === 0) return null;
        v = { n: v.n / w.n, len: v.len };
      }
      ws();
    }
    return v;
  };
  const args = (): Q[] => {
    const out: Q[] = [];
    for (;;) {
      out.push(expr());
      ws();
      if (src[i] === ',') { i++; continue; }
      if (src[i] === ')') { i++; return out; }
      return [null];
    }
  };
  const factor = (): Q => {
    ws();
    const fn = /^(calc|min|max|clamp)\(/.exec(src.slice(i));
    if (fn) {
      i += fn[0].length;
      math++;
      const a = args();
      math--;
      if (a.some((x) => x === null)) return null;
      const q = a as Array<{ n: number; len: boolean }>;
      if (fn[1] === 'calc') return q.length === 1 ? q[0]! : null;
      const len = q[0]!.len;
      if (!q.every((x) => x.len === len)) return null;
      const n = q.map((x) => x.n);
      if (fn[1] === 'min') return { n: Math.min(...n), len };
      if (fn[1] === 'max') return { n: Math.max(...n), len };
      return n.length === 3 ? { n: Math.max(n[0]!, Math.min(n[1]!, n[2]!)), len } : null;
    }
    if (src[i] === '(' && math > 0) {
      i++;
      const v = expr();
      ws();
      if (src[i] !== ')') return null;
      i++;
      return v;
    }
    const num = /^([+-]?\d*\.?\d+)(px|rem)?(?![\w%])/.exec(src.slice(i));
    if (!num) return null;
    i += num[0].length;
    const n = Number(num[1]);
    return num[2] ? { n: num[2] === 'rem' ? n * 16 : n, len: true } : { n, len: false };
  };
  const v = expr();
  ws();
  if (!v || i !== src.length) return null;
  return v.len ? v.n : v.n === 0 && /^[+-]?\d*\.?\d+$/.test(src.split(CUT).join('').trim()) ? 0 : null;
}

/** A token's length in px, or null when it has none or cannot be measured. */
export const px = (theme: TokenMap, name: string): number | null => (theme.has(name) ? lengthPx(theme, `var(${name})`) : null);

/** A token map with declarations (`--name: value`) set over it: a condition (a coarse pointer, compact density, a
 *  narrow screen) as the browser applies it after the look. */
export function withDecls(theme: TokenMap, decls: readonly string[]): Map<string, string> {
  const out = new Map(theme);
  for (const d of decls) {
    const at = d.indexOf(':');
    if (at > 0) out.set(d.slice(0, at).trim(), d.slice(at + 1).trim());
  }
  return out;
}

/** Every size token (SIZE_NAME) of Hoody's map smaller in `theme`, or no longer measurable where Hoody's is (family
 *  `size`). A size Hoody writes in a form that cannot be measured must be written the same. `condition`: the condition
 *  both maps were built under (a coarse pointer, a narrow window), named in each failure. */
export function sizeProblems(theme: TokenMap, hoody: TokenMap, condition = ''): string[] {
  const bad: string[] = [];
  const where = condition ? ` under ${condition}` : '';
  for (const name of [...hoody.keys()].filter((k) => SIZE_NAME.test(k)).sort()) {
    const h = px(hoody, name);
    const v = px(theme, name);
    if (h === null) {
      if (theme.get(name) !== hoody.get(name)) bad.push(fail('size', `${name}${where}`, `not measurable and not Hoody's own ${hoody.get(name)}`));
    } else if (v === null) bad.push(fail('size', `${name}${where}`, `not measurable (Hoody ${h}px)`));
    else if (v < h) bad.push(fail('size', `${name}${where}`, `${v}px under Hoody's ${h}px`));
  }
  return bad;
}

// ── Text on grounds a made theme's line or accent seed tints ────────────────────────────────────────────────────────

/** A ground that a made theme's line or accent seed tints and that text is read on: where it is laid where see-through
 *  (the worst counts), whether every TEXT token is read on it (`text`: other content sits on it) besides its own
 *  `inks`, and whether it is also judged on the sidebar's own map (`side`: it is drawn in the sidebar). */
export interface TintedGround {
  readonly under: readonly string[];
  readonly text: boolean;
  readonly inks: readonly string[];
  readonly side?: true;
}

/** Where a see-through tinted wash is laid: the page, a card, a raised layer. */
const WASH_GROUNDS = ['--hx-bg', '--hx-card', '--hx-raised'] as const;

/**
 * Every ground a made theme's line or accent seed tints that carries text, by token (or by the color-mix() a
 * stylesheet paints): kit/theme/tinted.test.ts holds this table to the Hub's stylesheets, so every rule that paints a
 * tinted ground is named there with what it carries, and every pair it names is judged here. A shipped look draws its
 * line and accent by hand and is judged on its own pairs, so only madeProblems runs this.
 */
export const TINTED_GROUNDS: Readonly<Record<string, TintedGround>> = {
  // The card rail: a computer's desktop foot (the leave button and the keys), the network route, the cards' rail.
  '--hx-card-rail': { under: WASH_GROUNDS, text: true, inks: [] },
  // The hairline as a dot field: Home's Ask card draws its dots under its words and its fleet pill (a see-through pill
  // in the neutral tone); the plate that could cover them is none in Hoody.
  '--hx-line': { under: ['--hx-card'], text: true, inks: ['--hx-tag-neutral-ink'] },
  // The ok wash: an added line of a source comparison (its + mark and its text).
  '--hx-ok-t': { under: WASH_GROUNDS, text: true, inks: [] },
  // The ok tag plate: a plan's offer, a price badge, a working bot's line, an ok tag.
  '--hx-tag-ok-bg': { under: WASH_GROUNDS, text: false, inks: ['--hx-tag-ok-ink'] },
  // The ok band.
  '--hx-notice-ok': { under: WASH_GROUNDS, text: true, inks: ['--hx-notice-text'] },
  // The soft accent: a flashed message, a fresh key, a fresh log line, the selection, an accent tag, the accent band.
  '--hx-acc-soft': { under: WASH_GROUNDS, text: true, inks: ['--hx-notice-text'] },
  // A table row marked with the accent.
  '--dt-mark-wash-acc': { under: ['--hx-card', '--hx-raised'], text: true, inks: [] },
  // The sidebar's rent row, at rest and hovered.
  '--nav-rent-bg': { under: ['--hx-sidebar'], text: false, inks: ['--nav-rent-ink'], side: true },
  '--nav-rent-bg-hover': { under: ['--hx-sidebar'], text: false, inks: ['--nav-rent-ink'], side: true },
  // The accent plates: a primary button at rest, hovered and pressed, a count, a step number, a lit tile, a log mark.
  '--hx-acc': { under: [], text: false, inks: ['--hx-acc-ink', '--hx-acc-text-on'] },
  '--hx-acc-hover': { under: [], text: false, inks: ['--hx-acc-ink'] },
  '--hx-acc-press': { under: [], text: false, inks: ['--hx-acc-ink'] },
  // A person's own message, what waits for an answer, the menu row one is on, and the tile of an app that runs.
  '--me-bg': { under: [], text: true, inks: ['--night-muted'] },
  '--ask-bg': { under: [], text: true, inks: ['--hx-notice-text'] },
  '--here-bg': { under: [], text: false, inks: ['--here-ink', '--hx-link'] },
  '--run-ground': { under: ['--hx-card'], text: true, inks: ['--run-word'] },
  // Small plates with a sign or a letter in the ground's own colour.
  '--hx-selected-bar': { under: [], text: false, inks: ['--hx-card', '--hx-bg'] },
  '--hx-ok': { under: [], text: false, inks: ['--hx-card', '--hx-on-ink'] },
  // The tint of a chosen entry of a list, and of an added line, each as its stylesheet writes it. The blue's own
  // grounds stand in tinted.test.ts (BLUE_GROUNDS) and are judged there: code may not name the blue (hub/no-raw-color).
  'color-mix(in srgb, var(--here-ink) 12%, transparent)': { under: WASH_GROUNDS, text: false, inks: ['--here-ink'] },
  'color-mix(in srgb, var(--here-ink) 10%, var(--here-bg))': { under: [], text: false, inks: ['--here-ink'] },
  'color-mix(in srgb, var(--hx-acc) 26%, var(--hx-card))': { under: [], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-focus) 8%, var(--pop-bg))': { under: [], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-selected-bar) 6%, var(--hx-raised))': { under: [], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-ok) 10%, transparent)': { under: WASH_GROUNDS, text: true, inks: ['--hx-ok', '--hx-danger-text'] },
  'color-mix(in srgb, var(--hx-link) 14%, var(--hx-card))': { under: [], text: true, inks: [] },
  'color-mix(in srgb, var(--hx-link) 8%, transparent)': { under: WASH_GROUNDS, text: true, inks: [] },
  'color-mix(in srgb, var(--hx-link) 14%, transparent)': { under: WASH_GROUNDS, text: true, inks: ['--hx-link', '--here-ink'] },
  // A log mark's selected text.
  'color-mix(in srgb, var(--hx-acc-ink) 30%, var(--hx-acc))': { under: [], text: false, inks: ['--hx-acc-ink'] },
};

/** The inks read on a tinted ground. */
export const tintedInks = (g: TintedGround): readonly string[] => [...new Set([...(g.text ? TEXT : []), ...g.inks])];

/** A tinted ground's colour (a token, or a color-mix() of tokens as a stylesheet writes it). */
const tintedColour = (theme: TokenMap, ground: string): RGBA => (ground.startsWith('--') ? colour(theme, ground) : colourOf(theme, ground, ground));

/** `fg` on a tinted ground laid over one backdrop where it is see-through (an opaque ground is read as it is). */
function tintedRatio(theme: TokenMap, fg: string, ground: string, backdrop: string): number {
  const b = tintedColour(theme, ground);
  const g = b[3] < 1 ? over(b, colour(theme, backdrop)) : b;
  return ratio(over(colour(theme, fg), g), g);
}

/** Each ink on each TINTED_GROUNDS ground below 4.5:1, or below Hoody's own measure of the same pair over the same
 *  backdrop where Hoody's is lower (family `tinted`). A see-through ground is judged over each of its `under` grounds
 *  apart, each against Hoody's own reading over that ground (one backdrop never excuses another); a ground opaque in
 *  both maps is judged once. A ground drawn in the sidebar is also judged on the sidebar's own map (`side`, the charcoal
 *  sidebar), held to the same floors. Hoody's own map meets every floor (each is at most Hoody's measure). */
export function tintedTextProblems(theme: TokenMap, hoody: TokenMap, side?: TokenMap, grounds: Readonly<Record<string, TintedGround>> = TINTED_GROUNDS): string[] {
  const bad: string[] = [];
  for (const [ground, g] of Object.entries(grounds)) {
    const maps: [TokenMap, string][] = [[theme, ''], ...(side && g.side ? [[side, ' (charcoal sidebar)'] as [TokenMap, string]] : [])];
    for (const ink of tintedInks(g))
      for (const [map, where] of maps) {
        const opaque = tintedColour(map, ground)[3] >= 1 && tintedColour(hoody, ground)[3] >= 1;
        const backdrops = opaque ? [''] : g.under.length ? g.under : ['--hx-card'];
        for (const u of backdrops) {
          const at = u || '--hx-card';
          const least = Math.min(4.5, tintedRatio(hoody, ink, ground, at));
          const r = tintedRatio(map, ink, ground, at);
          if (r < least - EPS) bad.push(fail('tinted', `${ink} on ${ground}${u ? ` over ${u}` : ''}${where}`, `${r2(r)} under ${r2(least)}`));
        }
      }
  }
  return bad;
}

// ── Stacked washes ────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The see-through washes the Hub draws one inside another, by token, each with the grounds it is laid over: a hovered,
 * pressed or focused control inside a selected or hovered one (a suggestion inside the selected New Chat choice, a
 * ghost button in a selected table row, a menu's focused row holding a hovered button), a washed control on the card
 * rail, an ok line, a marked table row, a lit tile, the FAQ's bar and the dots of Home's Ask card. kit/theme/
 * stacked.test.ts holds the outer and inner lists to the stacks its census finds in the Hub's stylesheets and JSX: every
 * wash it finds outside another is in STACK_OUTER (or, the sidebar's hover, named there as navProblems'), every one it
 * finds inside another in STACK_INNER, and no entry is left that it does not find. The grounds are picked by hand, each
 * set pinned with its reason in stacked.test.ts (the census reads classes, not the ground under each element): the
 * page's washes on the page, a card and a raised layer; the selected wash also on the FAQ's well and an open
 * question and a settings card's body. Those three are kept on purpose though the landing mark (kit/layouts/here.css)
 * does not lay the wash on them: it replaces the element's own fill (its --here-base, Faq.module.css and
 * Layouts.module.css) with the wash for the pulse, so at its peak the wash sits on what is under the element (the page,
 * a card or a raised layer, read above), and between the two it is a blend of the fill and the wash; judging the wash
 * over the fill as well is the conservative reading.
 * The sidebar's hover is no outer wash here: a sidebar row holds an icon, a label and a count, no washed control, and
 * its ink on the hover is navProblems' (4.5:1, on the sidebar's own map).
 */
export const STACK_GROUNDS: Readonly<Record<string, readonly string[]>> = {
  '--hx-hover': PRESS_GROUNDS,
  // written out, as kit modules do nothing at load (kitpure.conformance); stacked.test.ts pins them to
  // PRESS_WASH_GROUNDS['--hx-press'] and PRESS_GROUNDS
  '--hx-press': ['--hx-bg', '--hx-card', '--hx-raised', '--pop-bg'],
  '--hx-selected': ['--hx-bg', '--hx-card', '--hx-raised', '--hx-faq-well', '--hx-faq-open-bg', '--card-body'],
  '--pop-hover': ['--pop-bg'],
  '--hx-card-rail': WASH_GROUNDS,
  '--hx-ok-t': WASH_GROUNDS,
  '--hx-line': ['--hx-card'],
  '--hx-faq-bar-bg': ['--hx-faq-well'],
  '--hx-faq-hover': ['--hx-faq-well'],
  '--dt-mark-wash-acc': ['--hx-card', '--hx-raised'],
  '--dt-mark-wash-ink': ['--hx-card', '--hx-raised'],
  '--hx-tile-fill': WASH_GROUNDS,
};
/** The washes found outside another wash (the stack's outer layer; it is laid on its STACK_GROUNDS). */
export const STACK_OUTER = [
  '--hx-hover', '--hx-press', '--hx-selected', '--pop-hover', '--hx-card-rail', '--hx-ok-t', '--hx-line', '--hx-faq-bar-bg', '--hx-faq-hover', '--dt-mark-wash-acc', '--dt-mark-wash-ink', '--hx-tile-fill',
] as const;
/** The washes found inside another wash (the stack's inner layer). */
export const STACK_INNER = [
  '--hx-hover', '--hx-press', '--hx-selected', '--pop-hover', '--hx-card-rail', '--hx-ok-t', '--hx-line', '--hx-faq-bar-bg', '--hx-faq-hover', '--dt-mark-wash-acc', '--dt-mark-wash-ink', '--hx-tile-fill',
] as const;
/** The inks read under a stack: a washed control's (PRESS_INKS) and every text token (TEXT), each once, written out
 *  (kit modules do nothing at load; stacked.test.ts pins it to the two lists). */
export const STACK_INKS: readonly string[] = [
  '--hx-btn-text', '--hx-btn-icon', '--hx-ink', '--hx-muted', '--hx-faint', '--hx-danger', '--hx-link', '--hx-do-pressed', '--hx-do-text', '--hx-do-danger-pressed',
  '--hx-code-blue', '--hx-code-purple', '--hx-muted-text', '--hx-danger-text', '--hx-warn', '--hx-warn-text', '--hx-ok', '--hx-heading', '--hx-code-pink',
  '--hx-code-word', '--hx-code-key', '--hx-code-str', '--hx-code-num', '--hx-code-fn',
];

/** The stacks a judge reads: outer and inner washes, inks, and the grounds each outer wash is laid over. */
export interface Stacks {
  readonly outer: readonly string[];
  readonly inner: readonly string[];
  readonly inks: readonly string[];
  readonly grounds: Readonly<Record<string, readonly string[]>>;
}
/** Every stack the Hub draws (made themes). */
export const MADE_STACKS: Stacks = { outer: STACK_OUTER, inner: STACK_INNER, inks: STACK_INKS, grounds: STACK_GROUNDS };
/** The stacks every look is judged on: a hovered, pressed, focused or selected control inside another (PRESS_WASHES
 *  both ways), with the inks a washed control keeps (PRESS_INKS), over the outer wash's PRESS_WASH_GROUNDS. The tinted
 *  layers (the card rail, a marked row, the dots of the Ask card, a lit tile, the ok line, the FAQ's bar) a shipped
 *  look draws by hand, as it draws its tinted grounds (TINTED_GROUNDS): only made themes are judged on them. */
export const LOOK_STACKS: Stacks = { outer: PRESS_WASHES, inner: PRESS_WASHES, inks: PRESS_INKS, grounds: PRESS_WASH_GROUNDS };

/** `fg` on `inner` laid over `outer` laid over the token `ground`, or null where the map lacks a token of it, the four
 *  named or one they refer to (the FAQ's hover is `var(--hx-hover)`, its light bar `var(--hx-table-head-bg)`): a missing token is the judge's
 *  `a token is missing`, never a throw. A value that is there but no colour still throws. */
export function stackRatio(theme: TokenMap, fg: string, inner: string, outer: string, ground: string): number | null {
  if (![fg, inner, outer, ground].every((n) => theme.has(n))) return null;
  try {
    const g = over(colour(theme, inner), over(colour(theme, outer), colour(theme, ground)));
    return ratio(over(colour(theme, fg), g), g);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('unknown token ')) return null;
    throw e;
  }
}

/** Each of STACK_INKS on each of STACK_INNER laid over each of STACK_OUTER over each of its STACK_GROUNDS, below 4.5:1
 *  or below Hoody's own reading of the same ink on the same stack over the same ground where Hoody's is lower (family
 *  `stacked`). Each backdrop is judged apart against Hoody's reading over it (one never excuses another); `hoody` is
 *  Hoody's own shipped map in the same mode and highlight, as for distinctProblems and sizeProblems. A stack the theme
 *  lacks a token of, where Hoody's map reads it, fails (`a token is missing`): no map skips a stack by leaving a token
 *  out. A stack of three washes or more is judged two layers at a time. */
export function stackedProblems(theme: TokenMap, hoody: TokenMap, stacks: Stacks = MADE_STACKS): string[] {
  const bad: string[] = [];
  for (const outer of stacks.outer)
    for (const inner of stacks.inner)
      for (const g of stacks.grounds[outer]!)
        for (const ink of stacks.inks) {
          const r = stackRatio(theme, ink, inner, outer, g);
          const h = stackRatio(hoody, ink, inner, outer, g);
          const pair = `${ink} on ${inner} over ${outer} over ${g}`;
          // a map lacking a token Hoody's has cannot skip the stack: a theme is judged whole
          if (r === null) {
            if (h !== null) bad.push(fail('stacked', pair, 'a token is missing'));
            continue;
          }
          const least = Math.min(4.5, h ?? 4.5);
          if (r < least - EPS) bad.push(fail('stacked', pair, `${r2(r)} under ${r2(least)}`));
        }
  return bad;
}

// ── All of it ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Every problem of one look's map against Hoody's in the same mode and highlight. `side`: the sidebar's map where it
 *  differs from the page's (the charcoal sidebar). Sizes under a condition are judged on maps built under it
 *  (sizeProblems with its `condition`). */
export function lookProblems(theme: TokenMap, mode: Mode, hoody: TokenMap, side?: TokenMap): string[] {
  const nav: NavMaps = { page: theme, side };
  return [
    ...opaqueProblems(theme), ...textOnGrounds(theme), ...beside(mode === 'light' ? mutedMarks(theme) : [], mutedMarksLaid(theme)), ...togglePairs(theme), ...bandProblems(theme), ...plateProblems(theme),
    ...statusProblems(theme), ...markProblems(theme, side), ...navProblems(nav), ...selectionProblems(nav, mode),
    ...weightProblems(theme), ...barProblems(theme), ...distinctProblems(theme, hoody), ...fixedMarkProblems(theme), ...sizeProblems(theme, hoody),
    ...surfaceProblems(theme, mode), ...lineProblems(theme, mode), ...warmProblems(theme), ...disabledPrimaryProblems(theme), ...brandProblems(theme, side),
    ...(side ? [...opaqueProblems(side).filter((p) => pairOf(p) === 'opaque: --hx-sidebar'), ...fixedMarkProblems(side, ['--hx-sidebar'], ' (charcoal sidebar)')] : []),
    ...stackedProblems(theme, hoody, LOOK_STACKS),
  ];
}

/** Every problem of a theme made from seeds: every rule a shipped look keeps, with the current row's full bold step
 *  (MADE_BOLD_STEP in place of BOLD_STEP), and the text on every ground its line or accent seed tints
 *  (tintedTextProblems), and the text under every two washes the Hub draws one inside another (stackedProblems over
 *  MADE_STACKS, which holds LOOK_STACKS: lookProblems' own stacked rows give way to it). Sizes under each condition are
 *  judged as for lookProblems. */
export function madeProblems(theme: TokenMap, mode: Mode, hoody: TokenMap, side?: TokenMap): string[] {
  return [
    ...lookProblems(theme, mode, hoody, side).filter((p) => familyOf(p) !== 'weight' && familyOf(p) !== 'stacked'), ...weightProblems(theme, MADE_BOLD_STEP), ...tintedTextProblems(theme, hoody, side),
    ...stackedProblems(theme, hoody),
  ];
}

// ── Named shortfalls of shipped looks ──────────────────────────────────────────────────────────────────────────────

/**
 * The shipped looks' known shortfalls, by `<look>/<mode>` (plus `/charcoal` for the charcoal sidebar) and by pair
 * (pairOf: the failure without its measure). Each was measured and reported; a theme batch does not change a shipped
 * look. The test fails when a named pair passes in every highlight (the name must leave) or an unnamed pair fails. A
 * `/charcoal` entry names what the charcoal sidebar adds to its look's own entry. Keys name shipped looks only: a made
 * theme has no entry, so every floor binds it in full.
 */
const NAMED = {
  // Hoody's own faint text under its press wash: 4.45:1 on the page (light); 4.17:1 on a raised layer and the popover,
  // 4.28:1 under a selected row on a raised layer (dark).
  'hoody/light': ['press: --hx-faint on --hx-press over --hx-bg'],
  'hoody/dark': ['press: --hx-faint on --hx-press over --hx-raised', 'press: --hx-faint on --hx-press over --pop-bg', 'press: --hx-faint on --hx-selected over --hx-raised'],
  'aurora/light': ['bar-line: --hx-panel-line on --hx-bg'],
  // The second hairline 1.17:1 on the page, under Hoody's dark 1.174:1.
  'console/dark': ['distinct-step: --hx-hover against --hx-card', 'line: --hx-line-2 on --hx-bg'],
  'paper/light': ['bar-line: --hx-panel-line on --hx-bg', 'distinct-step: --hx-hover against --hx-card', 'distinct-role: --hx-danger-fill against --hx-ink'],
  // Paper's dark terracotta accent sits 0.052 from the warning fill, under ACC_WARN_FLOOR.
  'paper/dark': ['warm: --hx-acc against --hx-warn-fill'],
  // hoody.com's hairlines in place of outlines. The bar line 1.28:1. A button's frame 1.43:1: its words (4.5:1), its white
  // plate and the depth under it say button, and a field, which has no words of its own, keeps 3:1. The picked segment's edge
  // 1.28:1: its words are ink beside muted ones, 3:1 between the two. The plate of a summary card is an ordinary card.
  // kit/themes/studio.test.ts holds what stands in for each line.
  'studio/light': [
    'bar-line: --hx-panel-line on --hx-topbar-bg', 'bar-line: --hx-panel-line on --hx-bg',
    'plate: --hx-btn-line on --hx-bg', 'plate: --hx-btn-line on --hx-card', 'plate: --hx-btn-line on --hx-raised', 'plate: --hx-btn-line on --hx-fill',
    'plate: --hx-btn-line-hover on --hx-bg', 'plate: --hx-btn-line-hover on --hx-card', 'plate: --hx-btn-line-hover on --hx-raised', 'plate: --hx-btn-line-hover on --hx-fill',
    'segment: --hx-tog-on-line on --hx-tog-track', 'segment: --hx-tog-on-line on --hx-tog-thumb', 'segment: --hx-tog-on-line on --hx-card', 'segment: --hx-tog-on-line on --hx-bg',
    'feature: --hx-feature-edge on --hx-feature-bg', 'feature: --hx-feature-edge on --hx-bg', 'feature: --hx-feature-edge on --hx-card',
    'feature: --hx-feature-edge on --hx-raised', 'feature: --hx-feature-edge on --hx-fill',
    'feature: --hx-feature-frame on --hx-feature-bg', 'feature: --hx-feature-frame on --hx-bg', 'feature: --hx-feature-frame on --hx-card',
    'feature: --hx-feature-frame on --hx-raised', 'feature: --hx-feature-frame on --hx-fill',
    'feature: --hx-feature-tile-edge on --hx-feature-bg', 'feature: --hx-feature-tile-edge on --hx-bg', 'feature: --hx-feature-tile-edge on --hx-card',
    'feature: --hx-feature-tile-edge on --hx-raised', 'feature: --hx-feature-tile-edge on --hx-fill',
  ],
  // As by day: the button's frame 1.57:1 on a plate lighter than every ground, the picked segment's edge 1.42:1.
  'studio/dark': [
    'plate: --hx-btn-line on --hx-bg', 'plate: --hx-btn-line on --hx-card', 'plate: --hx-btn-line on --hx-raised', 'plate: --hx-btn-line on --hx-fill',
    'segment: --hx-tog-on-line on --hx-tog-track', 'segment: --hx-tog-on-line on --hx-tog-thumb', 'segment: --hx-tog-on-line on --hx-card', 'segment: --hx-tog-on-line on --hx-bg',
  ],
  // The white current-row plate under the light blue ring: 2.08:1.
  'swiss/dark': [
    'nav-ring: ring on --nav-pick over sidebar', 'nav-ring: --nav-focus on --nav-pick over sidebar', 'nav-ring: ring on --nav-pick over computer',
    'nav-ring: --nav-focus on --nav-pick over computer', 'nav-ring: ring on --nav-pick over bottom', 'nav-ring: --nav-focus on --nav-pick over bottom',
  ],
} satisfies Readonly<Record<string, readonly string[]>>;
/** A skin (shell/looks.ts SKINS) keeps Studio's hairlines, so it falls short where Studio does and nowhere else. */
export const SHORTFALLS: Readonly<Record<string, readonly string[]>> = {
  ...NAMED,
  'objects/light': NAMED['studio/light'], 'objects/dark': NAMED['studio/dark'],
  'precise/light': NAMED['studio/light'], 'precise/dark': NAMED['studio/dark'],
  'ink/light': NAMED['studio/light'], 'ink/dark': NAMED['studio/dark'],
  'tonal/light': NAMED['studio/light'], 'tonal/dark': NAMED['studio/dark'],
};

/** How far a named hairline or washed-ink shortfall reaches: the look's own shipped measure, the least over its
 *  highlights (rules.test.ts pins each). The name excuses that pair down to this and no further, so a look that draws
 *  it fainter still than it ships is caught. */
export const SHORTFALL_LEAST: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  'hoody/light': { 'press: --hx-faint on --hx-press over --hx-bg': 4.4452125957603315 },
  'hoody/dark': {
    'press: --hx-faint on --hx-press over --hx-raised': 4.17375530773536,
    'press: --hx-faint on --hx-press over --pop-bg': 4.17375530773536,
    'press: --hx-faint on --hx-selected over --hx-raised': 4.2805127863785275,
  },
  'console/dark': { 'line: --hx-line-2 on --hx-bg': 1.1703632926553005 },
};
/** Whether SHORTFALLS excuses `problem` for the look at `key` (`<look>/<mode>`, with `charcoal` for its charcoal
 *  entry too) in the map `theme`: the pair is named, and a hairline or a washed ink (REACHED) still reaches its
 *  SHORTFALL_LEAST; one named with no reach is never excused. */
export function excused(key: string, theme: TokenMap, problem: string, charcoal = false): boolean {
  const pair = pairOf(problem);
  if (familyOf(problem) === 'stacked') {
    const least = STACKED_LEAST[key]?.[STACKED_INK.exec(pair)?.[1] ?? ''];
    const r = reachOf(theme, pair);
    return least !== undefined && r !== null && r >= least - EPS;
  }
  if (!(SHORTFALLS[key] ?? []).includes(pair) && !(charcoal && (SHORTFALLS[`${key}/charcoal`] ?? []).includes(pair))) return false;
  const least = SHORTFALL_LEAST[key]?.[pair];
  if (least === undefined) return !REACHED.test(pair);
  const r = reachOf(theme, pair);
  return r !== null && r >= least - EPS;
}
/** The families whose named pairs always carry a reach (SHORTFALL_LEAST): a hairline, and an ink under a wash. */
export const REACHED = /^(?:line|press): /;
/** A named hairline's or washed ink's measure in `theme`, as its judge takes it (lineProblems, surfaceProblems), or
 *  null for a pair of another kind. */
export function reachOf(theme: TokenMap, pair: string): number | null {
  const line = /^line: (--[\w-]+) on (--[\w-]+)$/.exec(pair);
  if (line) return pairRatio(theme, line[1]!, line[2]!);
  const press = /^press: (--[\w-]+) on (--[\w-]+) over (--[\w-]+)$/.exec(pair);
  if (press) return pairRatio(theme, press[1]!, press[2]!, [press[3]!]);
  const stacked = /^stacked: (--[\w-]+) on (--[\w-]+) over (--[\w-]+) over (--[\w-]+)$/.exec(pair);
  if (stacked) return stackRatio(theme, stacked[1]!, stacked[2]!, stacked[3]!, stacked[4]!);
  return null;
}

/** The ink of a stacked pair. */
const STACKED_INK = /^stacked: (--[\w-]+) on /;

/**
 * The shipped looks' known stacked shortfalls (LOOK_STACKS), by `<look>/<mode>` and by ink: the least that ink reads
 * under any two stacked washes over any ground in any highlight, where it reads under the floor (4.5:1, or Hoody's own
 * reading where lower). A named ink is excused on every stack down to that reach and no further, so a look that draws
 * it fainter still is caught, and an ink not named is held in full. rules.test.ts pins each value to the look's own
 * measure and fails on an entry no stack needs. A theme batch does not change a shipped look. Hoody has none (the
 * floor is at most its own reading). Empty: every shipped look meets every stack in full (Fresh light, Paper dark,
 * Studio light and dark, Swiss light and dark carry the washes and inks that do so in their own stylesheets); a look
 * that falls short fixes its colours rather than naming an ink here.
 */
export const STACKED_LEAST: Readonly<Record<string, Readonly<Record<string, number>>>> = {};
