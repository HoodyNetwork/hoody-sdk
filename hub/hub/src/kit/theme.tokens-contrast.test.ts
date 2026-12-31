// The theme's colour and size tokens, read from tokens.css. Fills, tints, dots and borders use the design's exact
// colours; every token used as text reaches 4.5:1 on the background, the card and the secondary fill, in light and in
// dark; a button's label, icon and danger ink reach it on every step of their plate; the danger tint carries readable text;
// warning reads as orange and danger as red; dark mode is derived. Sizes map through the control and button tokens.
// The readability rules run for every look (shell/looks.ts: the default, then each kit/themes/<name>.css over tokens.css,
// read by app/conformance/lookTokens.ts); the design's exact values (the given colours, the olive primary frame, the
// danger tint's shade) are the default look's and are pinned for it alone. A look's test names carry its name.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT, HIGHLIGHTS, LOOK_NAMES, THEME_FILES, lookLabel, tokenMap } from '../app/conformance/lookTokens';
import { lookMarks, SKIN_BASE } from '../shell/looks';
import { colour, hex, hue, lum, over, ratio, resolve } from './theme/colour';
import {
  ACC_PLATES,
  barColour,
  BTN_INKS,
  BTN_LINES,
  BTN_PLATES,
  DANGER_PLATES,
  FRAME_GROUNDS,
  FRAMELESS_PLATES,
  GROUNDS,
  LINE_FIELD_GROUNDS,
  markProblems,
  mutedMarks,
  NOTICE_FILLS,
  PAGE_GROUNDS,
  pairOf,
  PLATE_STEPS,
  RAIL_GROUNDS,
  SHORTFALLS,
  TEXT,
  textOnGrounds,
  TINT_PAIRS,
  togglePairs,
} from './theme/rules';

const css = readFileSync(join(import.meta.dirname, 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function block(selector: string): Map<string, string> {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no block ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  const out = new Map<string, string>();
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1]!, m[2]!.trim());
  return out;
}

const light = block(':root');
const dark = new Map([...light, ...block(':root[data-hx-theme="dark"]')]);
/** Each look's light and dark token maps (the default's are `light` and `dark` above, value for value). */
const LOOKS = LOOK_NAMES.map((look) => ({ look, modes: [['light', tokenMap(look, 'light')], ['dark', tokenMap(look, 'dark')]] as const }));
/**
 * Every look, theme and highlight ('' is the default yellow, which sets no attribute): the tokens in force and a label.
 * A highlight may move any token (tokens.css's highlight rules, a look's own), so every pair below is judged under each.
 * The default look under no highlight keeps its test names.
 */
const STATES = LOOKS.flatMap(({ look, modes }) =>
  modes.flatMap(([mode, theme]) =>
    ['', ...HIGHLIGHTS].map((hl) => ({ look, mode, hl, theme: hl ? tokenMap(look, mode, hl) : theme, label: `${lookLabel(look, mode)}${hl ? `, highlight ${hl}` : ''}` })),
  ),
);

// The colour arithmetic (kit/theme/colour.ts) and the lists and judges (kit/theme/rules.ts) are shared with the theme
// rules' own tests and with a theme made from seeds: one copy, read here.

describe('the design values, as given (light)', () => {
  const given: Array<[string, string]> = [
    ['--hx-bg', '#f1f0f0'],
    ['--hx-card', '#ffffff'],
    ['--hx-sec-bg', '#eae9e8'],
    ['--hx-muted-fill', '#848181'],
    ['--hx-acc-text-on', '#101010'],
    ['--hx-ink', '#101010'],
    ['--hx-input-bg', '#ffffff'],
    ['--hx-line-strong', '#c2bfbf'],
    ['--hx-panel-line', '#cfcdcd'],
    ['--hx-ok-t', '#dff9ed'],
    ['--hx-ok', '#0e5a3a'],
    ['--hx-r-red', '#ff242b'],
    ['--hx-r-orange', '#ff7b24'],
    ['--hx-r-yellow', '#ffb41e'],
    ['--hx-r-green', '#61ff81'],
    ['--hx-r-teal', '#26ffea'],
    ['--hx-r-blue', '#3092ff'],
    ['--hx-blue-shade', '#0035e6'],
    ['--hx-r-purple', '#9e2dff'],
    ['--hx-line', '#1010101c'],
    ['--hx-line-2', '#1010100f'],
    // Danger takes the redder of the two given status values.
    ['--hx-danger-fill', '#fc533a'],
  ];
  for (const [name, value] of given) it(`${name} is ${value}`, () => expect(hex(colour(light, name))).toBe(value));
});

// TextField appearance="line" (a field written on a blank ticket): its one edge is the field line, and a blank ticket
// has no fill, so the line stands on the ground under the ticket: 3:1 (WCAG 1.4.11) on each of them, the line laid
// over the ground first (the dark line is a translucent white).
for (const { theme, label } of STATES)
  it(`the line field's edge reads at 3:1 on the background, the card, a card's body and a raised layer (${label})`, () => {
    for (const g of LINE_FIELD_GROUNDS) {
      const ground = colour(theme, g);
      expect(ratio(over(colour(theme, '--ctl-line-field'), ground), ground), `--ctl-line-field on ${g}`).toBeGreaterThanOrEqual(3);
    }
  });

// Two lines that mark a thing off its ground (WCAG 1.4.11, 3:1): the kit frame (a choice card's, a pick card's edge, a
// track's ring) on the page and the card it sits on, and the calm notice's start bar on that notice's fill, laid over
// the page and the card.
for (const { theme, label } of STATES)
  it(`the frame and the calm notice's bar read at 3:1 on their grounds (${label})`, () => {
    for (const g of PAGE_GROUNDS) {
      expect(ratio(colour(theme, '--hx-frame'), colour(theme, g)), `--hx-frame on ${g}`).toBeGreaterThanOrEqual(3);
      const fill = over(colour(theme, '--hx-notice-calm'), colour(theme, g));
      expect(ratio(colour(theme, '--hx-notice-calm-bar'), fill), `--hx-notice-calm-bar on --hx-notice-calm over ${g}`).toBeGreaterThanOrEqual(3);
    }
  });

// Dark surfaces step up in brightness from the page: the FAQ well sits above the page and no higher than the card (it
// never reads as a hole), and the neutral tag plate sits above the raised layer, so a tag stands off a card and a popover.
for (const { look, hl, theme: dk } of STATES.filter((s) => s.mode === 'dark')) {
  it(`${lookLabel(look, 'the dark FAQ well and neutral tag plate keep their step against the page, the card and the raised layer')}${hl ? ` (highlight ${hl})` : ''}`, () => {
    const L = (name: string) => lum(colour(dk, name));
    expect(L('--hx-faq-well')).toBeGreaterThan(L('--hx-bg'));
    expect(L('--hx-faq-well')).toBeLessThanOrEqual(L('--hx-card'));
    expect(L('--hx-tag-neutral-bg')).toBeGreaterThan(L('--hx-raised'));
    const edge = colour(dk, '--hx-tag-neutral-edge');
    // Studio and the skins on it (shell/looks.ts SKINS) draw a neutral tag as a plate without an edge.
    if (lookMarks(look).look !== SKIN_BASE || edge[3] !== 0) expect(lum(edge)).toBeGreaterThan(L('--hx-tag-neutral-bg'));
    expect(ratio(colour(dk, '--hx-tag-neutral-bg'), colour(dk, '--hx-card'))).toBeGreaterThanOrEqual(1.2);
  });
}

// The pairs below run under every highlight (STATES); these hold the judges to what a highlight rule alone can break
// (each passed the first form, which judged the default highlight only).
describe('a highlight rule alone that loses a pair is caught', () => {
  const css = (hl: string) => `:root[data-hx-look="x"] { --hx-ink: #111111; } :root[data-hx-look="x"][data-hx-theme="dark"] { --hx-ink: #eeeeee; } :root[data-hx-look="x"][data-hx-hl="mint"] { ${hl} }`;
  it('a text colour on a ground', () => {
    const c = css('--hx-code-purple: var(--hx-fill);');
    expect(textOnGrounds(tokenMap('x', 'light', '', c))).toEqual([]);
    expect(textOnGrounds(tokenMap('x', 'light', 'mint', c)).join('\n')).toContain('--hx-code-purple on --hx-fill');
  });
  it('a toggle option on its track', () => {
    const c = css('--hx-tog-text: var(--hx-tog-track);');
    expect(togglePairs(tokenMap('x', 'light', '', c))).toEqual([]);
    expect(togglePairs(tokenMap('x', 'light', 'mint', c)).join('\n')).toContain('--hx-tog-text on --hx-tog-track');
  });
  it('reads a highlight colour-mix as the browser mixes it (the first reader could not: 30 default cases failed)', () => {
    const m = new Map([['--a', '#000000'], ['--b', '#ffffff'], ['--m', 'color-mix(in srgb, var(--a) 25%, var(--b))'], ['--t', 'color-mix(in srgb, var(--a) 40%, transparent)']]);
    expect(colour(m, '--m').map(Math.round)).toEqual([191, 191, 191, 1]);
    const t = colour(m, '--t');
    expect([t[0], t[3]]).toEqual([0, 0.4]);
  });
  it('every highlight tokens.css defines is a state judged', () => {
    expect(new Set(STATES.filter((s) => s.look === DEFAULT && s.mode === 'light').map((s) => s.hl))).toEqual(new Set(['', ...HIGHLIGHTS]));
    expect(HIGHLIGHTS.length).toBeGreaterThanOrEqual(5);
  });
});

for (const { look, mode, hl, theme, label } of STATES) {
  describe(`text tokens read at 4.5:1 (${label})`, () => {
    for (const t of TEXT)
      for (const g of GROUNDS)
        it(`${t} on ${g}`, () => {
          const ground = colour(theme, g);
          expect(ratio(over(colour(theme, t), ground), ground)).toBeGreaterThanOrEqual(4.5);
        });
    for (const fill of ['--list-group-fill', '--cards-group-fill'])
      it(`group text on ${fill}`, () => {
        const ground = colour(theme, fill);
        expect(ground[3]).toBe(1);
        for (const t of TEXT) expect(ratio(over(colour(theme, t), ground), ground), t).toBeGreaterThanOrEqual(4.5);
      });
    it('the picker names and AI arrow read on their own plates at rest and under the pointer', () => {
      const bar = barColour(theme);
      for (const p of ['--hx-topbar-pick-bg', '--hx-topbar-btn-plate']) {
        const plate = over(colour(theme, p), bar);
        if (p === '--hx-topbar-btn-plate') {
          for (const ground of [plate, over(colour(theme, '--hx-btn-plate-hover'), plate)])
            expect(ratio(over(colour(theme, '--hx-do-text'), ground), ground), p).toBeGreaterThanOrEqual(4.5);
        }
        for (const ground of [plate, over(colour(theme, '--hx-topbar-pick-hover'), plate)])
          expect(ratio(over(colour(theme, '--hx-ink'), ground), ground), p).toBeGreaterThanOrEqual(4.5);
      }
    });
    for (const [t, tint] of TINT_PAIRS)
      for (const g of PAGE_GROUNDS)
        it(`${t} on its own tint over ${g}`, () => {
          const ground = over(colour(theme, tint), colour(theme, g));
          expect(ratio(colour(theme, t), ground)).toBeGreaterThanOrEqual(4.5);
        });
    // A band laid over a frame or a tile (Band `over`) paints the card under its fill: its words on each tone's fill
    // over the card. The warn and danger fills are see-through, so this is the pair a person reads.
    for (const fill of NOTICE_FILLS)
      it(`--hx-notice-text on ${fill} over --hx-card`, () => {
        const ground = over(colour(theme, fill), colour(theme, '--hx-card'));
        expect(ratio(over(colour(theme, '--hx-notice-text'), ground), ground)).toBeGreaterThanOrEqual(4.5);
      });
    // The ok band (an announcement's good news): its link reads at 4.5:1, its icon and its start bar at 3:1 (non-text),
    // on its fill over the page and over the card.
    for (const g of PAGE_GROUNDS)
      it(`the ok band's link, icon and bar on --hx-notice-ok over ${g}`, () => {
        const ground = over(colour(theme, '--hx-notice-ok'), colour(theme, g));
        expect(ratio(colour(theme, '--hx-link'), ground)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(colour(theme, '--hx-ok'), ground)).toBeGreaterThanOrEqual(3);
        expect(ratio(colour(theme, '--hx-notice-ok-bar'), ground)).toBeGreaterThanOrEqual(3);
      });
    it('the primary text on the accent fill', () => {
      expect(ratio(colour(theme, '--hx-acc-text-on'), colour(theme, '--hx-acc'))).toBeGreaterThanOrEqual(4.5);
    });
    // A plate tinted with the soft accent (the top bar's Free badge): a button's label and icon on it, under every
    // highlight. Dark gives each highlight its own soft value; light takes the highlight's light one.
    // (Written once per look and theme, under the default highlight's state: it names each highlight itself.)
    if (hl === '')
      for (const h of ['', ...HIGHLIGHTS])
      it(`a button's label and icon on --hx-acc-soft (${h || 'default'})`, () => {
        // The tokens in force under the highlight, in cascade order (a look's own rules after tokens.css).
        const tinted = h ? tokenMap(look, mode, h) : theme;
        for (const t of BTN_INKS) expect(ratio(colour(tinted, t), colour(tinted, '--hx-acc-soft'))).toBeGreaterThanOrEqual(4.5);
      });
    // A toggle group's option text on the grey track, and the current option's on the thumb; a
    // hovered or pressed option turns ink on the track.
    it('a toggle option reads at 4.5:1 on the track, the current one on the thumb', () => {
      expect(togglePairs(theme)).toEqual([]);
      const seg = readFileSync(join(import.meta.dirname, 'controls/SegmentedControl.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(/(?:^|\n)\.count\s*\{[^}]*color:\s*inherit/.test(seg), 'the count follows its option\'s label in every state').toBe(true);
    });
    it('the text on the danger fill', () => {
      expect(ratio(colour(theme, '--hx-on-danger'), colour(theme, '--hx-danger-fill'))).toBeGreaterThanOrEqual(4.5);
    });
  });

  // A kit button is a plate: the grey one at rest, hovered and pressed, the accent one (primary) in its three steps, and
  // the danger look on the grey plate with one darker step for hover and pressed.
  describe(`button plates (${label})`, () => {
    for (const ink of BTN_INKS)
      for (const plate of BTN_PLATES)
        it(`${ink} on ${plate}`, () => {
          expect(ratio(colour(theme, ink), colour(theme, plate))).toBeGreaterThanOrEqual(4.5);
        });
    for (const plate of ACC_PLATES)
      it(`--hx-acc-ink on ${plate}`, () => {
        expect(ratio(colour(theme, '--hx-acc-ink'), colour(theme, plate))).toBeGreaterThanOrEqual(4.5);
      });
    for (const plate of DANGER_PLATES)
      it(`--hx-danger on ${plate}`, () => {
        expect(ratio(colour(theme, '--hx-danger'), colour(theme, plate))).toBeGreaterThanOrEqual(4.5);
      });
    // A frameless icon button shows the plate's fill only under the pointer: its ink there is the page ink.
    for (const plate of FRAMELESS_PLATES)
      it(`--hx-ink on ${plate} (a frameless icon button, hovered and pressed)`, () => {
        expect(ratio(colour(theme, '--hx-ink'), colour(theme, plate))).toBeGreaterThanOrEqual(4.5);
      });
    it('each step is a visible step: hover differs from rest, pressed from hover', () => {
      for (const [a, b] of PLATE_STEPS)
        expect(hex(colour(theme, a)), `${a} / ${b}`).not.toBe(hex(colour(theme, b)));
    });
    it('the frame marks the plate off its ground: 3:1 on the background, the card, a raised layer (a dialog, a popover) and the fill, at rest and under the pointer', () => {
      // Studio and its skins draw a hairline there, named pair by pair in SHORTFALLS (themes/studio.test.ts holds what
      // says "button" in its place); a pair that is not named keeps the 3:1.
      const named = SHORTFALLS[`${look}/${mode}`] ?? [];
      for (const line of BTN_LINES)
        for (const g of FRAME_GROUNDS) if (!named.includes(`plate: ${line} on ${g}`)) expect(ratio(colour(theme, line), colour(theme, g)), `${line} on ${g}`).toBeGreaterThanOrEqual(3);
    });
    // The default look's design value under the default highlight; another look draws its own primary frame.
    if (look === DEFAULT && hl === '')
      it('the primary frame follows the olive edge in light and the accent in dark', () => {
        expect(hex(colour(theme, '--hx-btn-primary-line'))).toBe(mode === 'light' ? '#7c860f' : hex(colour(theme, '--hx-acc')));
      });
  });

  describe(`status roles (${label})`, () => {
    it('the danger surface keeps the intended tint and readable text on either canvas', () => {
      const tint = colour(theme, '--hx-danger-t');
      // The tint's exact shade is the default look's design value; every look keeps its text readable on it.
      if (look === DEFAULT && hl === '') expect(hex(tint)).toBe(mode === 'light' ? '#ffeae5' : '#411e18');
      expect(ratio(colour(theme, '--hx-danger-text'), tint)).toBeGreaterThanOrEqual(4.5);
    });
    it('warning is more orange than danger (hue at least 10 degrees further from red)', () => {
      expect(hue(colour(theme, '--hx-warn-fill')) - hue(colour(theme, '--hx-danger-fill'))).toBeGreaterThanOrEqual(10);
      expect(hue(colour(theme, '--hx-warn-text')) - hue(colour(theme, '--hx-danger-text'))).toBeGreaterThanOrEqual(10);
    });
    it('each text shade keeps the hue of its fill (within 12 degrees)', () => {
      for (const [f, t] of [['--hx-danger-fill', '--hx-danger-text'], ['--hx-warn-fill', '--hx-warn-text']] as const)
        expect(Math.abs(hue(colour(theme, f)) - hue(colour(theme, t))), `${f}/${t}`).toBeLessThanOrEqual(12);
    });
  });
}

// Marks that carry a state without words (WCAG 1.4.11, 3:1), for every look: the focus ring on each ground a control
// sits on; the AI list's Running dot and Needs you square on the list's grounds (the page, the card, a raised layer,
// and a hovered or selected row laid over the card), the square judged by its inset edge where the look draws one
// (--hx-mark-needs-edge), else by its fill (the rail's Chats mark draws the same edge and fill on the same grounds); and
// the selected segment's border (--hx-tog-on-line) on its track, its thumb, the card, the page and the thumb's shadow
// line (kit/theme/rules.ts markProblems). No look is excused, the default included, except on a pair rules.ts SHORTFALLS
// names for that look; kit/theme/rules.test.ts holds every named pair to a real shortfall, so a fixed one leaves the list.

// The tokens judged above are the ones the control draws: the thumb (its ::before) and the selected option itself (the
// folder tab, and the frame where the thumb is not painted apart) take their frame from --hx-tog-on-line, and no rule
// of the control draws a selected frame in another colour.
const SEG = readFileSync(join(import.meta.dirname, 'controls', 'SegmentedControl.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The declarations of every rule in the control's sheet whose selector list is exactly `sel` (whitespace collapsed). */
const segRules = (sel: string) =>
  [...SEG.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.replace(/\s+/g, ' ').trim() === sel).map((m) => m[2]!);
describe('the selected segment draws its frame in --hx-tog-on-line', () => {
  it('the thumb and the selected option', () => {
    const thumb = segRules('.track:not(.folder, .underline) .segment[data-selected]::before');
    expect(thumb).toHaveLength(1);
    expect(thumb[0]).toMatch(/border:\s*var\(--bw\) solid var\(--hx-tog-on-line\);/);
    const selected = segRules('.segment[data-selected]');
    expect(selected).toHaveLength(1);
    expect(selected[0]).toMatch(/border-color:\s*var\(--hx-tog-on-line\);/);
  });
  it('no selected rule frames it in another token', () => {
    for (const m of SEG.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      // Rules on the selected option itself (or its ::before), not on a part inside it (a count chip, a badge).
      const onOption = m[1]!.split(',').some((s) => /\[data-selected\]/.test(s.trim().split(/\s+/).pop() ?? ''));
      if (!onOption) continue;
      for (const d of m[2]!.matchAll(/(border(?:-color)?|border-[\w-]+-color)\s*:\s*([^;]+);/g))
        if (/var\(--hx-/.test(d[2]!)) expect(d[2], `${m[1]!.trim()} ${d[1]}`).toMatch(/var\(--hx-tog-on-line\)/);
    }
  });
});

for (const { look, mode, theme, label } of STATES)
  it(`the focus ring, the AI list's state marks and the selected segment's border read at 3:1 (${label})`, () => {
    const named = SHORTFALLS[`${look}/${mode}`] ?? [];
    expect(markProblems(theme).filter((b) => !named.includes(pairOf(b)))).toEqual([]);
  });

// The charcoal sidebar's computer group (shell/Sidebar.module.css .machine) stands on --nav-machine-ground where the
// sidebar's palette names one, else halfway from the sidebar to the card: the ground kit/theme/rules.ts navGround judges
// its words, dots and focus ring on (rules.test.ts, every look and highlight, charcoal included).
const SIDEBAR = readFileSync(join(import.meta.dirname, '..', 'shell', 'Sidebar.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
it("the computer group draws the plate the navigation judge reads (--nav-machine-ground, else half the card)", () => {
  const machine = /\n\.machine\s*\{([^}]*)\}/.exec(SIDEBAR)?.[1] ?? '';
  expect(machine).toMatch(/--nav-ground:\s*var\(--nav-machine-ground, color-mix\(in srgb, var\(--hx-card\) 50%, var\(--hx-sidebar\)\)\);/);
  expect(machine).toMatch(/background:\s*var\(--nav-ground\);/);
  // Its running dot: --nav-live, else the page's green, outlined in that ground (rules.ts navProblems reads the same).
  const live = /\n\.live\s*\{([^}]*)\}/.exec(SIDEBAR)?.[1] ?? '';
  expect(live).toMatch(/background:\s*var\(--nav-live, var\(--hx-ok\)\);/);
  expect(live).toMatch(/outline:\s*var\(--bw-2\) solid var\(--nav-ground\);/);
});

// The Needs you square and the Running dot differ by shape, not colour alone: the square reads --r-mark-square and the dot
// --r-live (Pane.module.css), and in every look --r-live is round (half the 8 px mark or more) while --r-mark-square is
// not; neither follows --r-0 or --r-round, which a look may square or round as a whole.
const PANE = readFileSync(join(import.meta.dirname, '..', 'pages', 'ai', 'parts', 'Pane.module.css'), 'utf8');
const paneRule = (sel: string) => new RegExp(`\\${sel}\\s*\\{([^}]*)\\}`).exec(PANE)?.[1] ?? '';
/** Whether a radius token draws the 8 px mark as a dot. */
const roundMark = (theme: Map<string, string>, name: string) => {
  const v = resolve(theme, `var(${name})`);
  const pct = /^(\d+(?:\.\d+)?)%$/.exec(v);
  const px = /^(\d+(?:\.\d+)?)px$/.exec(v);
  return pct ? Number(pct[1]) >= 50 : px ? Number(px[1]) >= 4 : false;
};
/** Why the two marks look alike in one token map, or null. */
function markShapeProblem(theme: Map<string, string>): string | null {
  if (!roundMark(theme, '--r-live')) return `--r-live is ${resolve(theme, 'var(--r-live)')}: the Running mark is no dot`;
  if (roundMark(theme, '--r-mark-square')) return `--r-mark-square is ${resolve(theme, 'var(--r-mark-square)')}: the Needs you mark is no square`;
  return null;
}
describe('the AI list\'s Needs you and Running marks differ by shape in every look', () => {
  it('the square reads --r-mark-square and the dot --r-live', () => {
    expect(paneRule('.markNeeds')).toMatch(/border-radius:\s*var\(--r-mark-square\)/);
    // One shadow draws the square: the edge on top, then an inset of half the 8 px mark filling it with the accent.
    expect(paneRule('.markNeeds')).toMatch(/box-shadow:\s*inset 0 0 0 var\(--bw\) var\(--hx-mark-needs-edge\),\s*inset 0 0 0 4px var\(--hx-acc\);/);
    // The fill's 4 px is half the marks' shared 8 px box.
    expect(PANE).toMatch(/\.markNeeds,\s*\.markRunning,\s*\.markNone\s*\{[^}]*inline-size:\s*8px;\s*block-size:\s*8px;/);
    expect(paneRule('.markNeeds')).not.toMatch(/background/);
    expect(paneRule('.markRunning')).toMatch(/border-radius:\s*var\(--r-live\)/);
  });
  it("the rail's Chats mark is the same accent fill with the same edge, on the grounds the check judges", () => {
    const RAIL = readFileSync(join(import.meta.dirname, 'layouts', 'RailPane.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const railRule = (sel: string) => new RegExp(`\\n${sel.replace(/[.[\]:]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(RAIL)?.[1] ?? '';
    expect(railRule('.navMark')).toMatch(/background:\s*var\(--hx-acc\);/);
    expect(railRule('.navMark')).toMatch(/box-shadow:\s*inset 0 0 0 var\(--bw\) var\(--hx-mark-needs-edge\);/);
    // RAIL_GROUNDS (kit/theme/rules.ts): the rail, a hovered item, the current item.
    expect([railRule('.rail'), railRule('.navItem:hover'), railRule('.navItem[aria-current]')].map((r) => /background:\s*var\((--[\w-]+)\);/.exec(r)?.[1])).toEqual([...RAIL_GROUNDS]);
  });
  for (const { theme, label } of STATES) it(label, () => expect(markShapeProblem(theme)).toBeNull());
});

// The judges held to what they exist for: each case below is a look that loses one mark.
describe('a look that loses a mark is caught', () => {
  const css = (decls: string) => `:root[data-hx-look="x"] { ${decls} } :root[data-hx-look="x"][data-hx-theme="dark"] { --hx-ink: #eeeeee; }`;
  const judged = (decls: string) => markProblems(tokenMap('x', 'light', '', css(decls))).join('\n');
  it('a focus ring at 1:1 on the card', () => expect(judged('--hx-focus: var(--hx-card);')).toContain('ring: --hx-focus on --hx-card: 1.00:1'));
  it('a running dot lost on a selected row', () => expect(judged('--hx-ok: #ececec;')).toContain('running: --hx-ok on --hx-selected'));
  it('a pale Needs you square with no edge, passed once it is edged in ink', () => {
    expect(judged('--hx-acc: #86ff85; --hx-card: #fffef7; --hx-mark-needs-edge: transparent;')).toContain('needs: --hx-acc on --hx-card');
    expect(judged('--hx-acc: #86ff85; --hx-card: #fffef7; --hx-mark-needs-edge: #101010;')).not.toContain('needs:');
  });
  it('a selected segment border at 2.45:1 on its track (Console as first given)', () =>
    expect(judged('--hx-tog-on-line: #93978b; --hx-tog-track: #ebe9df; --hx-card: #fffef7;')).toContain('segment: --hx-tog-on-line on --hx-tog-track: 2.45:1'));
  it('a selected segment border lost on its thumb, the card or the page, though it reads on the track', () => {
    const dark = '--hx-card: #2d2a2a; --hx-bg: #2d2a2a; --hx-tog-track: #000; --hx-tog-thumb: #403c3c; --sh-tog: 0 0 #0000;';
    const faint = judged(`${dark} --hx-tog-on-line: #5f5858;`);
    expect(faint).not.toContain('on --hx-tog-track');
    expect(faint).toContain('segment: --hx-tog-on-line on --hx-tog-thumb');
    expect(faint).toContain('segment: --hx-tog-on-line on --hx-card');
    expect(faint).toContain('segment: --hx-tog-on-line on --hx-bg');
    expect(judged(`${dark} --hx-tog-on-line: #918d8d;`)).not.toContain('segment:');
  });
  it("a selected segment border lost on the thumb's own shadow line", () => {
    const light = '--hx-card: #fff; --hx-bg: #fff; --hx-tog-track: #e8e6e6; --hx-tog-thumb: #fff;';
    expect(judged(`${light} --hx-tog-on-line: #848181; --sh-tog: 0 1px 0 rgb(16 16 16 / 12%);`)).toContain('segment: --hx-tog-on-line on --sh-tog: 2.42:1');
    expect(judged(`${light} --hx-tog-on-line: #848181; --sh-tog: 0 0 #0000;`)).not.toContain('segment:');
  });
  // The default as live drew it before each batch, measured from the landed files' backups with these judges: before
  // the first, the Needs you square had no edge and the control framed the selected segment in --hx-line-strong (the
  // token did not exist yet); before the second, the light frame was --hx-muted-fill, lost on the thumb's shadow line
  // (dark kept the same frame). Each fails exactly as live did, and the default as it is passes.
  const DEFAULT_WAS = [
    {
      when: 'before the first fix', mode: 'light', decls: '--hx-mark-needs-edge: transparent; --hx-tog-on-line: var(--hx-line-strong);',
      bad: [
        'needs: --hx-acc on --hx-bg: 1.03:1', 'needs: --hx-acc on --hx-card: 1.11:1', 'needs: --hx-acc on --hx-raised: 1.11:1',
        'needs: --hx-acc on --hx-hover: 1.00:1', 'needs: --hx-acc on --hx-selected: 1.05:1',
        'rail: --hx-acc on --hx-card: 1.11:1', 'rail: --hx-acc on --hx-hover: 1.00:1', 'rail: --hx-acc on --hx-selected: 1.05:1',
        'segment: --hx-tog-on-line on --hx-tog-track: 1.47:1', 'segment: --hx-tog-on-line on --hx-tog-thumb: 1.83:1',
        'segment: --hx-tog-on-line on --hx-card: 1.83:1', 'segment: --hx-tog-on-line on --hx-bg: 1.61:1', 'segment: --hx-tog-on-line on --sh-tog: 1.15:1',
      ],
    },
    { when: 'before the second fix', mode: 'light', decls: '--hx-tog-on-line: var(--hx-muted-fill);', bad: ['segment: --hx-tog-on-line on --sh-tog: 2.42:1'] },
    {
      when: 'before the first fix', mode: 'dark', decls: '--hx-tog-on-line: var(--hx-line-strong);',
      bad: [
        'segment: --hx-tog-on-line on --hx-tog-track: 2.30:1', 'segment: --hx-tog-on-line on --hx-tog-thumb: 1.57:1', 'segment: --hx-tog-on-line on --hx-card: 2.05:1',
        'segment: --hx-tog-on-line on --hx-bg: 2.30:1', 'segment: --hx-tog-on-line on --sh-tog: 2.62:1',
      ],
    },
  ] as const;
  for (const w of DEFAULT_WAS)
    it(`${lookLabel(DEFAULT, w.mode)} ${w.when}: it fails as live did, as it is it passes`, () => {
      const sel = w.mode === 'dark' ? ':root[data-hx-look="x"][data-hx-theme="dark"]' : ':root[data-hx-look="x"]';
      expect(markProblems(tokenMap('x', w.mode, '', `${sel} { ${w.decls} }`))).toEqual(w.bad);
      expect(markProblems(tokenMap(DEFAULT, w.mode))).toEqual([]);
    });
  // Each other look as it was before its marks were fixed fails, and as it is passes: the fixes are what make it pass.
  const HAIRLINE = '--hx-tog-on-line: var(--hx-line-strong);';
  const SEGMENT = { decls: HAIRLINE, families: ['segment'] };
  const WAS: Record<string, Partial<Record<'light' | 'dark', { decls: string; families: string[] }>>> = {
    aurora: { dark: SEGMENT },
    console: { dark: SEGMENT },
    paper: { dark: SEGMENT },
    studio: { dark: SEGMENT },
  };
  for (const [look, byMode] of Object.entries(WAS))
    for (const mode of ['light', 'dark'] as const) {
      const was = byMode[mode];
      if (!was) continue;
      const decls = was.decls;
      it(`${lookLabel(look, mode)}: as it was it fails (${was.families.join(', ')}), as it is it passes`, () => {
        const sel = `:root[data-hx-look="${look}"]`;
        const asWas = `${THEME_FILES.get(look) ?? ''} ${mode === 'dark' ? `${sel}[data-hx-theme="dark"]` : sel} { ${decls} }`;
        const bad = markProblems(tokenMap(look, mode, '', asWas));
        for (const f of was.families) expect(bad.some((b) => b.startsWith(`${f}:`)), f).toBe(true);
        const named = SHORTFALLS[`${look}/${mode}`] ?? [];
        expect(markProblems(tokenMap(look, mode)).filter((b) => !named.includes(pairOf(b)))).toEqual([]);
      });
    }
  it('a look that squares the Running dot, or rounds the Needs you square', () => {
    expect(markShapeProblem(tokenMap('x', 'light', '', css('--r-live: 0px;')))).toContain('the Running mark is no dot');
    expect(markShapeProblem(tokenMap('x', 'light', '', css('--r-mark-square: 50%;')))).toContain('the Needs you mark is no square');
    // Squaring --r-round alone (as Console does) leaves the dot round; rounding --r-0 alone (as Paper does, 12 px)
    // leaves the square square.
    expect(markShapeProblem(tokenMap('x', 'light', '', css('--r-round: 0px;')))).toBeNull();
    expect(markShapeProblem(tokenMap('x', 'light', '', css('--r-0: 12px;')))).toBeNull();
  });
});

describe('sizes', () => {
  const px = (v: string | undefined) => Number(/^(\d+)px$/.exec(v ?? '')?.[1]);
  it('buttons share the 40 px control and 32 px compact control heights', () => {
    expect([px(light.get('--ctl-h')), px(light.get('--ctl-h-compact'))]).toEqual([40, 32]);
    expect([light.get('--btn-h'), light.get('--btn-h-sm')]).toEqual(['var(--ctl-h)', 'var(--ctl-h-compact)']);
    expect(light.has('--ctl-h-lg')).toBe(false);
    expect(light.has('--btn-h-lg')).toBe(false);
  });
  // Density never changes a control height; compact makes rows dense and nothing else.
  it('compact density makes rows dense and sets no control height', () => {
    const rule = /\[data-density="compact"\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    const props = [...rule.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
    expect(props).toEqual(['--row-h']);
    expect(/--row-h:\s*var\(--row-h-dense\)/.test(rule)).toBe(true);
  });
  it('a coarse pointer still raises controls to 44 px; a button is floored by its own rule, not by a token', () => {
    const coarse = /@media \(pointer: coarse\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(/--ctl-h:\s*44px/.test(coarse)).toBe(true);
    expect(/--btn-/.test(coarse)).toBe(false);
  });
});

it('a transparent sign-in code has a white ground in both themes', () => {
  const qr = readFileSync(join(import.meta.dirname, 'qr/Qr.module.css'), 'utf8');
  expect(qr).toMatch(/\.secretBoxLg\s*\{[^}]*background:\s*var\(--hx-paper\)/);
  for (const theme of [light, dark]) expect(hex(colour(theme, '--hx-paper'))).toBe('#ffffff');
});

// StatusPill and Tag read one tone map, and each tone's dot is the design's fill (warn and bad are the warning and
// danger fills).
describe('status pills and tags read the one tone map', () => {
  const pill = readFileSync(join(import.meta.dirname, 'data/Display.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  /** The declarations of every rule whose selector list names `sel`. */
  const decls = (sel: string) =>
    [...pill.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1]!.split(',').map((x) => x.trim()).includes(sel)).map((m) => m[2]!).join(';');
  it.each([
    ['.ok', 'ok'], ['.tag_ok', 'ok'], ['.warn', 'warn'], ['.tag_warn', 'warn'], ['.danger', 'bad'],
    ['.neutral', 'neutral'], ['.info', 'neutral'], ['.tag_neutral', 'neutral'],
  ])('%s takes the %s fill, edge, text and dot', (sel, role) => {
    for (const part of ['bg', 'edge', 'ink', 'dot']) expect(decls(sel)).toMatch(new RegExp(`--tone-${part}:\\s*var\\(--hx-tag-${role}-${part}\\)`));
  });
  it('the pill, the tag and the dot paint only from the tone map', () => {
    expect(decls('.pill')).toMatch(/background:\s*transparent/);
    expect(decls('.tag')).toMatch(/background:\s*var\(--tone-bg\)/);
    expect(decls('.tag')).toMatch(/padding-inline:\s*var\(--sp-1\)/);
    expect(decls('.tag')).toMatch(/border:\s*var\(--bw\) solid var\(--tone-edge\)/);
    expect(decls('.tag.tagRemovable')).not.toMatch(/background|border/);
    expect(decls('.tag.tagRemovable')).toMatch(/padding-inline-start:\s*var\(--hx-tag-pad\)/);
    expect(decls('.pill')).toMatch(/color:\s*var\(--tone-ink\)/);
    expect(decls('.dot')).toMatch(/background:\s*var\(--tone-dot\)/);
  });
  it('warning and danger dots retain distinct hues', () => {
    expect(light.get('--hx-tag-warn-dot')).toBe('#c47b00');
    expect(hue(colour(light, '--hx-tag-warn-dot')) - hue(colour(light, '--hx-tag-bad-dot'))).toBeGreaterThanOrEqual(10);
    expect(light.get('--hx-tag-bad-dot')).toBe(light.get('--hx-danger-fill'));
  });
});

// The signs of a state without a plate of their own (off, soon, unsure: tokens.css --sign-*) are drawn straight on what
// lies under them: the sign's own colour at 3:1 (WCAG 1.4.11) on the page, a card, a raised layer, a tint, a hovered
// or selected row over the card and over the page, and in the left menu on its ground and on the row that is open,
// pointed at or pressed, in every look.
const SIGNS = ['--sign-off', '--sign-soon', '--sign-unsure'] as const;
/** Each sign under 3:1 in one token map. */
function faintSigns(theme: Map<string, string>): string[] {
  const row = (wash: string, under: string) => [`${wash} over ${under}`, over(colour(theme, wash), colour(theme, under))] as const;
  const grounds = [
    ...FRAME_GROUNDS.map((g) => [g, colour(theme, g)] as const),
    ...['--hx-hover', '--hx-selected'].flatMap((wash) => PAGE_GROUNDS.map((g) => row(wash, g))),
    ['--hx-sidebar', colour(theme, '--hx-sidebar')] as const,
    ...['--here-bg', '--nav-hover', '--menu-hover', '--hx-press'].map((wash) => row(wash, '--hx-sidebar')),
  ];
  return SIGNS.flatMap((sign) => {
    const ink = /fill='%23([0-9a-f]{6})'/.exec(theme.get(sign) ?? '')?.[1];
    if (!ink) return [`${sign}: no colour read`];
    const c = colour(new Map([['--ink', `#${ink}`]]), '--ink');
    return grounds.flatMap(([name, g]) => (ratio(c, g) < 3 ? [`${sign} on ${name}: ${ratio(c, g).toFixed(2)}:1`] : []));
  });
}
describe('the signs of a state read at 3:1 on every ground', () => {
  for (const { theme, label } of STATES) it(label, () => expect(faintSigns(theme)).toEqual([]));
  it('a sign as faint as it was, and one that names no colour, are caught', () => {
    const was = tokenMap('studio', 'light').get('--sign-off')!.replace(/%23[0-9a-f]{6}/, '%239a9a93');
    expect(faintSigns(new Map([...tokenMap('studio', 'light'), ['--sign-off', was]])).join('\n')).toContain('--sign-off on --hx-card: 2.83:1');
    // Strong enough on the page, too faint on the open row of the left menu (#312b2c in Objects, a step above its panels).
    const menu = tokenMap('objects', 'dark').get('--sign-off')!.replace(/%23[0-9a-f]{6}/, '%236f6f77');
    expect(faintSigns(new Map([...tokenMap('objects', 'dark'), ['--sign-off', menu]])).join('\n')).toContain('--sign-off on --here-bg over --hx-sidebar: 2.79:1');
    expect(faintSigns(new Map([...tokenMap('studio', 'light'), ['--sign-off', 'none']]))).toEqual(['--sign-off: no colour read']);
  });
});

describe('page dots take the signs of a state, a swatch the muted fill, not the text shade', () => {
  const read = (p: string) => readFileSync(join(import.meta.dirname, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (css: string, sel: string) => new RegExp(`(?:^|\\})\\s*${sel.replace(/[.[\]():]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  const board = read('../pages/board/parts/board.module.css');
  const home = read('../pages/home/parts/home.module.css');
  // A Board tile's dot is the Hub's sign for its state (the signs above are judged on every ground a tile's head has).
  it.each([['.dot', 'soon'], ['.dotLoaded', 'works'], ['.dotSlow', 'unsure'], ['.dotStopped', 'off']])('a Board tile\'s %s is the sign %s', (sel, sign) => {
    expect(rule(board, sel)).toMatch(new RegExp(`background:\\s*var\\(--sign-${sign}\\)`));
  });
  it('a Board tile\'s state wins over the dot at rest', () => {
    for (const sel of ['.dotLoaded', '.dotSlow', '.dotStopped']) expect(board.indexOf(`\n${sel} {`), sel).toBeGreaterThan(board.indexOf('\n.dot {'));
  });
  it('an untinted Home realm swatch', () => expect(rule(home, '.swatch')).toMatch(/background:\s*var\(--rc, var\(--swatch-plain, var\(--hx-muted-fill\)\)\)/));
});

// A Home realm swatch takes its colour from the kit's global `.rc-<colour>` class (--rc), which wins over the plain
// shade in the swatch rule above. That only holds while every palette colour has its class and the row applies it.
describe('a realm colour reaches the Home swatch', () => {
  const src = (p: string) => readFileSync(join(import.meta.dirname, p), 'utf8');
  const palette = [...(/PALETTE\s*=\s*\[([^\]]*)\]/.exec(src('../core/realm.ts'))?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((m) => m[1]!);
  const tintRule = (sheet: string, tint: string) => new RegExp(`(?:^|\\})\\s*\\.rc-${tint}\\s*\\{([^}]*)\\}`, 'm').exec(sheet)?.[1] ?? '';
  const missing = (sheet: string) => palette.filter((tint) => !new RegExp(`--rc:\\s*var\\(--hx-r-${tint}\\)`).test(tintRule(sheet, tint)));
  it('the palette is read', () => expect(palette).toEqual(expect.arrayContaining(['red', 'blue'])));
  it('every palette colour has its .rc-<colour> class setting --rc to its realm token', () => expect(missing(css)).toEqual([]));
  it('the check sees a class that is gone', () => expect(missing(css.replace(/(^|\})\s*\.rc-red\s*\{[^}]*\}/m, '$1'))).toEqual(['red']));
  it('every realm token is defined (dark inherits it unless it sets its own)', () => {
    for (const tint of palette) expect(light.has(`--hx-r-${tint}`), tint).toBe(true);
  });
  it('the Home realm row puts the class on its swatch', () => {
    // The row hands its tint to RealmSwatch, which puts the class on the span.
    expect(src('../pages/home/parts/RealmsCard.tsx')).toMatch(/<RealmSwatch tint=\{r\.tint\} \/>/);
    expect(src('../pages/home/parts/RealmSwatch.tsx')).toMatch(/className=\{cx\(s\.swatch,\s*tint && `rc-\$\{tint\}`\)\}/);
  });
});

describe('on a highlighted row the grey dots and swatch take the muted text shade', () => {
  const read = (p: string) => readFileSync(join(import.meta.dirname, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (css: string, sel: string) => new RegExp(`(?:^|\\})\\s*${sel.replace(/[.[\]():>=",]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  const board = read('../pages/board/parts/board.module.css');
  const home = read('../pages/home/parts/home.module.css');
  // The row hands the swatch its plain shade through --swatch-plain; a realm colour (--rc) still wins in the swatch rule.
  const homeRows = ['.realmRow:hover:not([aria-current])', '.realmRow[aria-current]'];
  // Light rows (the dark rows' marks are judged by the dark pairs above), for every look under every highlight.
  for (const { look, hl, theme: lt } of STATES.filter((s) => s.mode === 'light'))
    it(`${lookLabel(look, 'muted marks reach 3:1 on highlighted light rows and the text shade is stronger')}${hl ? ` (highlight ${hl})` : ''}`, () => {
      expect(mutedMarks(lt)).toEqual([]);
    });
  it('a highlight rule alone that sinks the muted mark into the row is caught (the first form judged the default highlight only)', () => {
    const css = ':root[data-hx-look="x"] { --hx-ink: #111111; } :root[data-hx-look="x"][data-hx-theme="dark"] { --hx-ink: #eeeeee; } :root[data-hx-look="x"][data-hx-hl="mint"] { --hx-muted-fill: var(--hx-card); }';
    expect(mutedMarks(tokenMap('x', 'light', '', css))).toEqual([]);
    expect(mutedMarks(tokenMap('x', 'light', 'mint', css)).join('\n')).toContain('--hx-muted-fill on --hx-selected');
  });
  it('no rule of the selected header or the current chip gives a Board dot another colour: the sign is judged there', () => {
    expect([...board.matchAll(/([^{}]+)\{[^}]*\}/g)].map((m) => m[1]!.trim()).filter((sel) => /(?:\.active|aria-current)[^,]*\.dot/.test(sel))).toEqual([]);
    expect(rule(board, '.active > .head')).toMatch(/background:\s*var\(--hx-selected\)/);
  });
  it('an untinted Home realm swatch on a hovered or current row', () => {
    for (const row of homeRows) expect(rule(home, row)).toMatch(/--swatch-plain:\s*var\(--hx-muted\)/);
  });
});

describe('a number on a state lamp (kit/chat/Lamp.module.css .count)', () => {
  const css = readFileSync(join(import.meta.dirname, 'chat', 'Lamp.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const NUMBER = ['.count', "[data-state='needs']", "[data-state='failed']"] as const;
  /** The value the last rule with one of these exact selectors gives a name, for one mode. */
  const valueOf = (name: string, selectors: readonly string[], mode: 'light' | 'dark') => {
    let v = '';
    for (const sel of selectors)
      for (const [, list, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
        if (list!.split(',').some((x) => x.trim() === sel)) v = new RegExp(`(?:^|[;\\s])${name}:\\s*([^;]+);`).exec(body!)?.[1] ?? v;
    const two = /^light-dark\((#[0-9a-f]+), (#[0-9a-f]+)\)$/.exec(v);
    const hexed = two ? two[mode === 'light' ? 1 : 2]! : v;
    return hexed.length === 4 ? `#${[...hexed.slice(1)].map((c) => c + c).join('')}` : hexed;
  };
  for (const mode of ['light', 'dark'] as const)
    for (const state of NUMBER)
      it(`${mode}: ${state === '.count' ? 'works' : state} reads at 4.5:1`, () => {
        const from = state === '.count' ? ['.count'] : ['.count', `.count${state}`];
        const [ground, ink] = [valueOf('--lamp', from, mode), valueOf('--lamp-sign', from, mode)];
        expect([ground, ink].every((x) => /^#[0-9a-f]{6}$/.test(x)), `${ink} on ${ground}`).toBe(true);
        const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
        expect(ratio(rgb(ink), rgb(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      });
});
