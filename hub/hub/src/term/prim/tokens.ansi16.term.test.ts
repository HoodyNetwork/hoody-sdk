// The 16-colour tier names slots (prim/tokens.ts ANSI16_*): measured on reference palettes, every word reaches 4.5:1
// on the terminal's ground or is the terminal's own text colour, every line 3:1, every fill's words 4.5:1.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | With a palette answer, each role takes the first slot that reads on that palette | 'pick <theme> <palette>' |
// | 2 | A dim role never reads stronger than ink (Solarized's 7 and 8) | 'dim never outshines ink' |
// | 3 | Without an answer, the static table is the first candidate that reads on every stock palette | 'static <theme>' |
// | 4 | Grounds are the terminal's own; words that name no colour are the terminal's own text colour | 'grounds and plain words' |
import { afterEach, expect, test } from 'bun:test';
import { ANSI16_FILLS, ANSI16_STATIC, ANSI16_WORDS, XTERM16, contrast, pickAnsi16, setColourTier, setTermPalette, setThemeMode, ansi16Slot, type Ansi16Table, type Slot, type TermPalette, type ThemeMode } from './tokens';

afterEach(() => { setColourTier('truecolor'); setThemeMode('dark'); setTermPalette(null); });

const P = (fg: string, bg: string, slots: readonly string[]): TermPalette => ({ fg, bg, slots });
const VGA = ['#000000', '#800000', '#008000', '#808000', '#000080', '#800080', '#008080', '#c0c0c0', '#808080', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff'];
const CAMPBELL = ['#0c0c0c', '#c50f1f', '#13a10e', '#c19c00', '#0037da', '#881798', '#3a96dd', '#cccccc', '#767676', '#e74856', '#16c60c', '#f9f1a5', '#3b78ff', '#b4009e', '#61d6d6', '#f2f2f2'];
const APPLE = ['#000000', '#990000', '#00a600', '#999900', '#0000b2', '#b200b2', '#00a6b2', '#bfbfbf', '#666666', '#e50000', '#00d900', '#e5e500', '#0000ff', '#e500e5', '#00e5e5', '#e5e5e5'];
const TANGO = ['#2e3436', '#cc0000', '#4e9a06', '#c4a000', '#3465a4', '#75507b', '#06989a', '#d3d7cf', '#555753', '#ef2929', '#8ae234', '#fce94f', '#729fcf', '#ad7fa8', '#34e2e2', '#eeeeec'];
const SOLAR = ['#073642', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#eee8d5', '#002b36', '#cb4b16', '#586e75', '#657b83', '#839496', '#6c71c4', '#93a1a1', '#fdf6e3'];
const DRACULA = ['#21222c', '#ff5555', '#50fa7b', '#f1fa8c', '#bd93f9', '#ff79c6', '#8be9fd', '#f8f8f2', '#6272a4', '#ff6e6e', '#69ff94', '#ffffa5', '#d6acff', '#ff92df', '#a4ffff', '#ffffff'];
const GRUV = ['#282828', '#cc241d', '#98971a', '#d79921', '#458588', '#b16286', '#689d6a', '#a89984', '#928374', '#fb4934', '#b8bb26', '#fabd2f', '#83a598', '#d3869b', '#8ec07c', '#ebdbb2'];
const VSDARK = ['#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5', '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#e5e5e5'];
const VSLIGHT = ['#000000', '#cd3131', '#00bc00', '#949800', '#0451a5', '#bc05bc', '#0598bc', '#555555', '#666666', '#cd3131', '#14ce14', '#b5ba00', '#0451a5', '#bc05bc', '#0598bc', '#a5a5a5'];
const ONELIGHT = ['#383a42', '#e45649', '#50a14f', '#c18301', '#0184bc', '#a626a4', '#0997b3', '#fafafa', '#4f525d', '#df6c75', '#98c379', '#e4c07a', '#61afef', '#c577dd', '#56b5c1', '#ffffff'];
/** Stock palettes (a terminal that does not answer runs one of these) and themed ones (their terminals answer). */
const PALETTES: Record<ThemeMode, Record<string, { p: TermPalette; stock: boolean }>> = {
  dark: {
    xterm: { p: P('#e5e5e5', '#000000', XTERM16), stock: true },
    vga: { p: P('#c0c0c0', '#000000', VGA), stock: true },
    campbell: { p: P('#cccccc', '#0c0c0c', CAMPBELL), stock: true },
    // macOS Terminal names 256 colours (TERM xterm-256color) and so draws the 256 tier: it is held to the pick, not to
    // the no-answer table (its bright red is 4.4:1 on its black, which would take the red from every failed state).
    'macos pro': { p: P('#f2f2f2', '#000000', APPLE), stock: false },
    'tango dark': { p: P('#d3d7cf', '#2e3436', TANGO), stock: false },
    'vscode dark': { p: P('#cccccc', '#1e1e1e', VSDARK), stock: false },
    'solarized dark': { p: P('#839496', '#002b36', SOLAR), stock: false },
    dracula: { p: P('#f8f8f2', '#282a36', DRACULA), stock: false },
    'gruvbox dark': { p: P('#ebdbb2', '#282828', GRUV), stock: false },
  },
  light: {
    xterm: { p: P('#000000', '#ffffff', XTERM16), stock: true },
    vga: { p: P('#000000', '#ffffff', VGA), stock: true },
    'macos basic': { p: P('#000000', '#ffffff', APPLE), stock: false },
    'tango light': { p: P('#2e3436', '#ffffff', TANGO), stock: false },
    'vscode light': { p: P('#333333', '#ffffff', VSLIGHT), stock: false },
    'solarized light': { p: P('#657b83', '#fdf6e3', SOLAR), stock: false },
    'one half light': { p: P('#383a42', '#fafafa', ONELIGHT), stock: false },
  },
};
const hexOf = (p: TermPalette, s: Slot): string => (s === 'fg' ? p.fg : s === 'bg' ? p.bg : p.slots[s]!);
const WORDS = Object.keys(ANSI16_WORDS.dark) as (keyof typeof ANSI16_WORDS.dark)[];
const floor = (r: string): number => (r === 'line' || r === 'lineStrong' ? 3 : 4.5);
/** What does not read in `t` on palette `p` (a role that fell back to 'fg' is the terminal's own pair: accepted). */
function unread(theme: ThemeMode, t: Ansi16Table, p: TermPalette): string[] {
  const out: string[] = [];
  for (const r of WORDS) {
    const s = t[r];
    if (s !== 'fg' && contrast(hexOf(p, s), p.bg) < floor(r)) out.push(`${r}=${s} ${contrast(hexOf(p, s), p.bg).toFixed(2)}`);
  }
  for (const [[fill, words]] of ANSI16_FILLS[theme]) {
    const r = contrast(hexOf(p, t[words]), hexOf(p, t[`fill:${fill}`]));
    if (r < 4.5) out.push(`${words} on ${fill} = ${r.toFixed(2)}`);
  }
  return out;
}

for (const theme of ['dark', 'light'] as const) {
  for (const [name, { p }] of Object.entries(PALETTES[theme])) {
    test(`pick ${theme} ${name}`, () => {
      // Words and lines all read; a fill whose every candidate misses is named here (none on these palettes).
      expect(unread(theme, pickAnsi16(theme, p), p)).toEqual([]);
    });
  }
  test(`static ${theme}`, () => {
    for (const [name, { p, stock }] of Object.entries(PALETTES[theme])) if (stock) expect([name, unread(theme, ANSI16_STATIC[theme], p)]).toEqual([name, []]);
    // The table is the first candidate that reads on every stock palette (so it is derived, not chosen by hand).
    const stock = Object.values(PALETTES[theme]).filter((x) => x.stock).map((x) => x.p);
    for (const r of WORDS) {
      const ink = (p: TermPalette): number => contrast(p.fg, p.bg);
      const reads = (s: Slot): boolean => stock.every((p) => s === 'fg' || (contrast(hexOf(p, s), p.bg) >= floor(r) && !((r === 'muted' || r === 'faint') && contrast(hexOf(p, s), p.bg) > ink(p) * 1.05)));
      const cands = ANSI16_WORDS[theme][r];
      expect([r, ANSI16_STATIC[theme][r]]).toEqual([r, cands.find(reads) ?? cands[cands.length - 1]!]);
    }
  });
}

test('dim never outshines ink', () => {
  const sol = PALETTES.dark['solarized dark']!.p;
  const t = pickAnsi16('dark', sol);
  // Slot 8 is Solarized's ground and slot 7 its brightest grey: muted falls back to the terminal's own text colour.
  expect(t.muted).toBe('fg');
  expect(t.line).toBe(7);
});

test('grounds and plain words', () => {
  for (const theme of ['dark', 'light'] as const) {
    for (const g of ['side', 'card', 'raised', 'selected', 'hover', 'bg'] as const) expect(ANSI16_STATIC[theme][`fill:${g}`]).toBe('bg');
    expect(ANSI16_STATIC[theme].ink).toBe('fg');
  }
  setColourTier('ansi16');
  setThemeMode('light');
  expect(ansi16Slot('ink')).toBe('fg');
  setTermPalette(PALETTES.light['vscode light']!.p);
  // VS Code light's slot 7 is #555555 under #333333 words: no plate is ever a palette grey.
  expect(ansi16Slot('selected', 'fill')).toBe('bg');
  expect(ansi16Slot('focus', 'fill')).toBe(0);
});

test('a partial answer: an entry the terminal did not give is never chosen', () => {
  const sol = PALETTES.dark['solarized dark']!.p;
  const xterm = PALETTES.dark.xterm!.p;
  // The whole palette known: xterm's grey is muted, bright red is danger.
  expect([pickAnsi16('dark', xterm).muted, pickAnsi16('dark', xterm).danger]).toEqual([8, 9]);
  // Slots 8 and 9 unanswered: the next candidates that are known and read.
  const holes = { ...xterm, slots: xterm.slots.map((x, i) => (i === 8 || i === 9 ? null : x)) };
  const t = pickAnsi16('dark', holes);
  expect([t.muted, t.line, t.danger]).toEqual([7, 7, 'fg']);
  // No text colour answered: the dim rule has nothing to compare with; the terminal's own pair still closes each list.
  const noFg = pickAnsi16('dark', { ...sol, fg: null });
  expect(noFg.ink).toBe('fg');
  expect(noFg.line).toBe(7);
  // Only the ground known: every word is the terminal's own text colour, every fill keeps the no-answer pair.
  const bare = pickAnsi16('dark', { slots: Array<null>(16).fill(null), fg: null, bg: '#002b36' });
  expect([bare.muted, bare.line, bare.lineStrong, bare.danger]).toEqual(['fg', 'fg', 'fg', 'fg']);
  expect([bare['fill:acc'], bare.accInk, bare['fill:danger'], bare.dangerInk]).toEqual([ANSI16_STATIC.dark['fill:acc'], ANSI16_STATIC.dark.accInk, ANSI16_STATIC.dark['fill:danger'], ANSI16_STATIC.dark.dangerInk]);
});

test('no line is drawn in the ground\'s own colour on any recorded palette', () => {
  for (const theme of ['dark', 'light'] as const) for (const [name, { p }] of Object.entries(PALETTES[theme])) {
    const t = pickAnsi16(theme, p);
    for (const role of ['line', 'lineStrong'] as const) {
      const s = t[role];
      const hex = s === 'fg' ? p.fg : s === 'bg' ? p.bg : p.slots[s]!;
      expect([name, role, contrast(hex, p.bg) >= 3]).toEqual([name, role, true]);
    }
  }
});

