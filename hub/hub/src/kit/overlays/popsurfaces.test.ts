// Vitest: the kit overlay surfaces read the overlay tokens. Read as text (a CSS module import gives
// class names, not rules). Each bar and band that can hold a ring-focused control sets --ring-gap to its own fill; a disabled
// row keeps the shared ink and dims its choice once with --ctl-off-opacity (the kit's one disabled recipe), never a reason
// line under it; rows use the row metrics; group labels share one shape. The computed side (Playwright, both themes) is
// popsurfaces.spec.ts.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const KIT = path.join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(path.join(KIT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** A selector list as one comparable string: whitespace collapsed, and an attribute value's optional quotes dropped
 *  (`[aria-disabled="true"]` and `[aria-disabled=true]` are the same selector). */
export const normSel = (sel: string) =>
  sel
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/=(["'])([-\w]*)\1\]/g, '=$2]');

/** The declarations of the top-level rule whose selector list is exactly `sel`. */
function rule(file: string, sel: string): Map<string, string> | null {
  for (const m of read(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (normSel(m[1] ?? '') !== normSel(sel)) continue;
    const out = new Map<string, string>();
    for (const d of (m[2] ?? '').split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
    }
    return out;
  }
  return null;
}

const BANDS: Array<[file: string, sel: string, fill: '--bar-bg' | '--pop-band' | '--window-head' | '--window-band', control: boolean]> = [
  ['overlays/Dialog.module.css', '.buttons', '--bar-bg', true],
  ['overlays/Popover.module.css', '.sheetHead', '--window-head', true],
  ['overlays/Popover.module.css', '.sheetFoot', '--bar-bg', true],
  ['overlays/Popover.module.css', '.flush > .title', '--window-band', false],
  ['forms/more.module.css', '.search', '--pop-band', true],
  ['forms/more.module.css', '.more', '--pop-band', false],
  ['pickers/PickerPanel.module.css', '.searchRow', '--pop-band', true],
  ['pickers/PickerPanel.module.css', '.create', '--pop-band', true],
];

describe('bars and bands', () => {
  for (const [file, sel, fill, control] of BANDS) {
    it(`${file} ${sel} is painted var(${fill})${control ? ', with that ring gap and the canonical ring' : ''}`, () => {
      const r = rule(file, sel);
      expect(r, `${file} ${sel}`).not.toBeNull();
      expect(r?.get('background')).toBe(`var(${fill})`);
      if (control) {
        expect(r?.get('--ring-gap')).toBe(`var(${fill})`);
        expect(r?.get('--focus-ring')).toBe('0 0 0 2px var(--ring-gap), 0 0 0 4px var(--hx-focus)');
      }
    });
  }
  it('the dialog draws the one popover frame', () => {
    expect(rule('overlays/Dialog.module.css', '.modal')?.get('border')).toBe('var(--bw) solid var(--pop-line)');
  });
  it('the dialog\'s head and foot, painted to its edge, take its corners: no square corner sticks out of a round frame', () => {
    expect(rule('overlays/Dialog.module.css', '.modal')?.get('border-radius')).toBe('var(--window-radius)');
    for (const [sel, side] of [['.head', 'start'], ['.buttons', 'end']] as const)
      for (const end of ['start', 'end']) expect(rule('overlays/Dialog.module.css', sel)?.get(`border-${side}-${end}-radius`), `${sel} ${end}`).toBe('var(--window-radius)');
  });
  it('every rule on a bar or band edge and every separator is --pop-sep; a scrolled dialog head shows the stronger line', () => {
    expect(rule('overlays/Menu.module.css', '.sep')?.get('background')).toBe('var(--pop-sep)');
    expect(rule('data/DataTable.module.css', '.menuSep')?.get('background')).toBe('var(--pop-sep)');
    expect(rule('overlays/Dialog.module.css', '.buttons')?.get('border-block-start')).toBe('var(--bw) solid var(--pop-sep)');
    expect(rule('overlays/Dialog.module.css', '.head')?.get('border-block-end')).toBe('var(--bw) solid var(--pop-sep)');
    // Content scrolling under the head is marked by the stronger line (Dialog.scroll.test.tsx pins the same rule).
    expect(rule('overlays/Dialog.module.css', '.head[data-scrolled]')?.get('border-block-end-color')).toBe('var(--hx-line-strong)');
    expect(rule('forms/more.module.css', '.search')?.get('border-bottom')).toBe('var(--bw) solid var(--pop-sep)');
  });
});

describe('rows', () => {
  it('menu, select and table-menu rows take the row metrics', () => {
    expect(rule('overlays/Menu.module.css', '.item')?.get('min-height')).toBe('var(--pop-row-h)');
    expect(rule('overlays/Menu.module.css', '.item')?.get('padding')).toBe('0 var(--pop-row-x)');
    expect(rule('forms/more.module.css', '.option')?.get('min-height')).toBe('var(--pop-row-h)');
    expect(rule('data/DataTable.module.css', '.menuItem')?.get('min-height')).toBe('var(--pop-row-h)');
  });
  it('rows sit the row gap apart, never after a rule or a head (the 4 px around a separator stays even)', () => {
    expect(rule('overlays/Menu.module.css', '.item + .item')?.get('margin-block-start')).toBe('var(--pop-row-gap)');
    expect(rule('forms/more.module.css', '.option + .option')?.get('margin-block-start')).toBe('var(--pop-row-gap)');
    expect(rule('data/DataTable.module.css', '.menuItem + .menuItem')?.get('margin-block-start')).toBe('var(--pop-row-gap)');
    // A flex gap on the section would also open below the separator rendered first in it.
    expect(rule('overlays/Menu.module.css', '.section')?.get('gap')).toBeUndefined();
    expect(rule('forms/more.module.css', '.listbox')?.get('gap')).toBeUndefined();
  });
  it('unavailable wins over checked: an off picker row dims its box, dot and label once, whatever their state', () => {
    const pp = 'pickers/PickerPanel.module.css';
    expect(rule(pp, '.row[data-off] :is(.box, .dot, .label)')?.get('opacity')).toBe('var(--ctl-off-opacity)');
    // The row itself is not dimmed: a reason drawn in it stays at reading contrast.
    expect(rule(pp, '.row[data-off]')?.get('opacity')).toBeUndefined();
    expect(rule(pp, '.row[data-off]')?.get('cursor')).toBe('not-allowed');
    // Written after the checked rules, so the dim reaches a checked box as well.
    const css = normSel(read(pp));
    const at = (sel: string) => css.indexOf(normSel(sel));
    expect(at('.row[data-checked] {')).toBeGreaterThan(-1);
    expect(at('.row[data-off] :is(.box, .dot, .label)')).toBeGreaterThan(at('.row[data-checked] {'));
  });
  it('a disabled overlay row (menu item, option, picker row) keeps the shared ink and dims once with --ctl-off-opacity', () => {
    // Never a raw opacity number, never a second disabled recipe.
    const files = ['overlays/Menu.module.css', 'forms/more.module.css', 'pickers/PickerPanel.module.css', 'data/DataTable.module.css'];
    for (const f of files)
      for (const m of read(f).matchAll(/([^{}]+)\{([^{}]*)\}/g))
        if (/\.(item|option|row|menuItem)(\[|:is\(\[)[^\]]*(disabled|unavailable|data-off(?![\w-]))/.test(m[1] ?? '')) {
          const o = /opacity:\s*([^;]+)/.exec(m[2] ?? '');
          if (o) expect(o[1]?.trim(), `${f} ${(m[1] ?? '').trim()}`).toBe('var(--ctl-off-opacity)');
        }
    const menu = 'overlays/Menu.module.css';
    expect(rule(menu, '.item[data-disabled], .item[data-unavailable], .item[data-disabled] .lead, .item[data-unavailable] .lead, .item[data-unavailable] .currentMark, .item[data-unavailable] .box')?.get('color')).toBe('var(--hx-ink)');
    expect(rule(menu, '.item:is([data-disabled], [data-unavailable]) :is(.lead, .label, .currentMark)')?.get('opacity')).toBe('var(--ctl-off-opacity)');
    // The menu item itself is not dimmed: its reason line stays readable.
    expect(rule(menu, '.item[data-disabled], .item[data-unavailable], .item[data-disabled] .lead, .item[data-unavailable] .lead, .item[data-unavailable] .currentMark, .item[data-unavailable] .box')?.get('opacity')).toBeUndefined();
    expect(rule('forms/more.module.css', '.option[data-disabled], .option[data-disabled] .optionCheck')?.get('color')).toBe('var(--hx-ink)');
    expect(rule('forms/more.module.css', '.option[data-disabled]')?.get('opacity')).toBe('var(--ctl-off-opacity)');
    expect(rule('data/DataTable.module.css', '.menuItem[data-disabled], .menuItem[data-disabled] .menuCheck')?.get('color')).toBe('var(--hx-ink)');
    expect(rule('data/DataTable.module.css', '.menuItem[data-disabled]')?.get('opacity')).toBe('var(--ctl-off-opacity)');
  });
  it('a reason line under an item stays readable (--hx-muted, not faint)', () => {
    expect(rule('overlays/Menu.module.css', '.reason')?.get('color')).toBe('var(--hx-muted)');
  });
  it('state colours are scoped to the row\'s own icon, never every svg inside it', () => {
    const menu = read('overlays/Menu.module.css');
    expect(menu).not.toMatch(/\.item\[data-focused\] svg/);
    expect(menu).not.toMatch(/\.danger\[data-focused\] svg/);
  });
});

/** --pop-off is a text role for inactive items only. No selector heuristic
 *  (one passed `.item:not([data-disabled])` and `.item[data-disabled] + .item`). Instead, the exact selector lists, per
 *  file, that may name var(--pop-off); a new use is added here on purpose and reviewed. --pop-off is declared only in
 *  tokens.css. */
export const POP_OFF_ALLOWED: Readonly<Record<string, readonly string[]>> = {
  'kit/overlays/Menu.module.css': ['.item[data-unavailable] .thumb'],
  // The file chooser's list is a picker: a row that cannot be chosen reads as the picker's off row does.
  'kit/pickers/FileChooser.module.css': ['.row[data-disabled] .rowName, .row[data-disabled] .rowIcon, .row[data-disabled] .rowCell'],
};
/** The only declarations of --pop-off (light, dark), each once, in tokens.css; the rest of tokens.css is checked like any
 *  other source. The theme kit names it as data, each exactly once: the token's class (classes.ts) and the two
 *  declarations as the generator read them from tokens.css (tokens.gen.json); any other mention there is a use. */
export const POP_OFF_DEFS: Readonly<Record<string, readonly string[]>> = {
  'kit/tokens.css': ['--pop-off: var(--hx-muted-fill);', '--pop-off: var(--hx-frame);'],
  'kit/theme/classes.ts': ["'--pop-off', "],
  'kit/theme/tokens.gen.json': ['"--pop-off": "var(--hx-muted-fill)"', '"--pop-off": "var(--hx-frame)"'],
};
/** Files that name --pop-off as data, not as a use: the tests about it. */
const POP_OFF_SOURCES = new Set(['kit/overlays/popsurfaces.test.ts', 'kit/overlays/popsurfaces.spec.ts', 'kit/overlays/poptokens.test.ts', 'kit/overlays/menugroup.spec.ts', 'kit/data/DataTable.states.css.test.ts']);
const uncomment = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');

/** A source with its approved declarations taken out, each exactly once; null when one is missing or repeated. */
export function withoutDefs(text: string, defs: readonly string[] = []): string | null {
  let out = uncomment(text);
  for (const d of defs) {
    const parts = out.split(d);
    if (parts.length !== 2) return null;
    out = parts.join('');
  }
  return out;
}

/** Every place in one source file that names --pop-off outside the allowed rules: the rule's selector list, or the bare
 *  text for a file that is not CSS. */
export function popOffOutsideAllowed(css: string, allowed: readonly string[] = []): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const bad: string[] = [];
  let inRules = 0;
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const n = (m[2] ?? '').match(/--pop-off/g)?.length ?? 0;
    if (!n) continue;
    const sel = normSel(m[1] ?? '');
    if (allowed.some((a) => normSel(a) === sel) && !/--pop-off\s*:/.test(m[2] ?? '')) inRules += n;
    else bad.push(sel);
  }
  const total = text.match(/--pop-off/g)?.length ?? 0;
  if (total > inRules + bad.length) bad.push(`${total - inRules} use(s) outside a CSS rule`);
  return bad;
}

const SRC = path.join(KIT, '..');
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sources(p);
    return /\.(css|[cm]?[jt]sx?|json|html?)$/.test(e.name) ? [p] : []; // every source kind
  });
}

describe('--pop-off only in the allowed rules', () => {
  it('judge: an enabled, negated or sibling selector naming --pop-off fails; only an exact allowed list passes', () => {
    const allowed = ['.item[data-disabled]', ':is(.a, .b)[data-disabled]'];
    expect(popOffOutsideAllowed('.item { color: var(--pop-off); }', allowed)).toEqual(['.item']);
    expect(popOffOutsideAllowed('.item:not([data-disabled]) { color: var(--pop-off); }', allowed)).toEqual(['.item:not([data-disabled])']);
    expect(popOffOutsideAllowed('.item[data-disabled] + .item { color: var(--pop-off); }', allowed)).toEqual(['.item[data-disabled] + .item']);
    expect(popOffOutsideAllowed('.item[data-disabled], .b:hover { color: var(--pop-off); }', allowed)).toEqual(['.item[data-disabled], .b:hover']);
    expect(popOffOutsideAllowed('.item[data-disabled] { color: var(--pop-off); }\n:is(.a, .b)[data-disabled] { color: var(--pop-off); }', allowed)).toEqual([]);
    expect(popOffOutsideAllowed('.item[data-disabled] { --pop-off: red; }', allowed)).toEqual(['.item[data-disabled]']);
    expect(popOffOutsideAllowed("const s = { color: 'var(--pop-off)' };")).toEqual(['const s =']);
    expect(popOffOutsideAllowed("el.style.color = 'var(--pop-off)';")).toEqual(['1 use(s) outside a CSS rule']);
    expect(popOffOutsideAllowed('/* --pop-off in a comment */ .a { color: red; }')).toEqual([]);
    // Quoting an attribute value changes nothing; a different value is still another selector.
    expect(popOffOutsideAllowed('.row[aria-disabled=true] { color: var(--pop-off); }', ['.row[aria-disabled="true"]'])).toEqual([]);
    expect(popOffOutsideAllowed('.row[aria-disabled=false] { color: var(--pop-off); }', ['.row[aria-disabled="true"]'])).toEqual(['.row[aria-disabled=false]']);
  });
  it('judge: only the approved declarations come out of tokens.css; a rule there is checked; comments never count', () => {
    const defs = POP_OFF_DEFS['kit/tokens.css'] ?? [];
    const tokens = `:root { ${defs[0]} }\n.dark { ${defs[1]} }`;
    expect(popOffOutsideAllowed(withoutDefs(tokens, defs) ?? '')).toEqual([]);
    const withRule = `${tokens}\n.item:not([data-disabled]) { color: var(--pop-off); }`;
    expect(popOffOutsideAllowed(withoutDefs(withRule, defs) ?? '')).toEqual(['.item:not([data-disabled])']);
    expect(withoutDefs(`${tokens}\n:root { ${defs[0]} }`, defs)).toBeNull();
    expect(withoutDefs(':root { --pop-off: red; }', defs)).toBeNull();
    expect(withoutDefs('/* --pop-off is reserved */ .review { color: var(--hx-ink); }')?.includes('--pop-off')).toBe(false);
  });
  it('every Hub source: --pop-off appears only in the allowed rules, and every allowed rule still names it', () => {
    const seen: Record<string, string[]> = {};
    for (const p of sources(SRC)) {
      const f = path.relative(SRC, p).split(path.sep).join('/');
      if (POP_OFF_SOURCES.has(f)) continue;
      const raw = readFileSync(p, 'utf8');
      if (!raw.includes('--pop-off')) continue; // cheap skip; the comment-stripped check below decides
      const text = withoutDefs(raw, POP_OFF_DEFS[f]);
      expect(text, `${f}: each approved --pop-off declaration exactly once`).not.toBeNull();
      if (!text?.includes('--pop-off')) continue;
      expect(popOffOutsideAllowed(text, POP_OFF_ALLOWED[f]), f).toEqual([]);
      seen[f] = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter((m) => (m[2] ?? '').includes('var(--pop-off)'))
        .map((m) => normSel(m[1] ?? ''));
    }
    expect(seen).toEqual(Object.fromEntries(Object.entries(POP_OFF_ALLOWED).map(([f, sels]) => [f, sels.map(normSel)])));
  });
});

describe('group labels: one look, from overlays/groupHead.module.css', () => {
  const LOOK = /(?:^|[;\s])(?:color|font|font-size|font-weight|letter-spacing|text-transform|background)\s*:/;
  /** [the part, its stylesheet, its own class (where the heading stands), how many headings it draws]. */
  const HEADS: Array<[tsx: string, css: string, cls: string, n: number]> = [
    ['kit/overlays/Menu.tsx', 'kit/overlays/Menu.module.css', 'head', 1],
    ['kit/data/DataTable.tsx', 'kit/data/DataTable.module.css', 'menuHead', 4],
    ['kit/forms/Select.tsx', 'kit/forms/more.module.css', 'sectionHead', 1],
    ['kit/pick/Pick.tsx', 'kit/pick/Pick.module.css', 'groupHead', 1],
    ['kit/pickers/PickerPanel.tsx', 'kit/pickers/PickerPanel.module.css', 'groupTitle', 1],
    ['kit/person/GroupMenu.tsx', 'kit/person/GroupMenu.module.css', 'heading', 1],
  ];
  /** Drawn by the terminal from the same source: their own class still says the terminal's quiet look. */
  const WITH_TERMINAL: Array<[tsx: string, cls: string, n: number]> = [
    ['kit/mention/MentionMenu.tsx', 'header', 1],
    ['kit/agent/SlashMenu.tsx', 'header', 1],
    ['shell/bar/find/FindWindow.tsx', 'head', 1],
    ['shell/Switchers.tsx', 'menuHead', 4],
    ['pages/board/parts/Picker.tsx', 'groupTitle', 1],
  ];
  const src = (f: string) => readFileSync(path.join(SRC, f), 'utf8');
  it('strong words in the title\'s ink, no ground; the number beside them is quieter', () => {
    const css = read('overlays/groupHead.module.css').replace(/\s+/g, ' ');
    expect(css).toContain('{ background: none; color: var(--hx-title); font: var(--fw-bold) var(--fs-sm)/var(--lh-box-small) var(--font-text); }');
    expect(css).toContain('.head.head .count { color: var(--hx-muted-text); font-weight: var(--fw-regular); }');
  });
  it('every heading takes that look: none is drawn with its own class alone', () => {
    for (const [f, cls, n] of [...HEADS.map(([f, , cls, n]) => [f, cls, n] as const), ...WITH_TERMINAL]) {
      const text = src(f);
      // `stays`: the heading that keeps its place at the top while its rows scroll (the lists of a message box).
      expect(text.replaceAll('groupLook.head, groupLook.stays,', 'groupLook.head,').split(`cx(groupLook.head, s.${cls})`).length - 1, f).toBe(n);
      expect(text, f).not.toContain(`className={s.${cls}}`);
    }
  });
  it('nobody else borrows one of these classes without the look (the path bar borrows the picker\'s)', () => {
    const bare: string[] = [];
    let borrowed = 0;
    for (const p of sources(SRC).filter((x) => x.endsWith('.tsx') && !/\.(test|spec|term)\.tsx$/.test(x))) {
      const text = readFileSync(p, 'utf8');
      for (const [own, css, cls] of HEADS)
        for (const m of text.matchAll(/import (\w+) from '([^']+\.module\.css)'/g)) {
          const from = m[2] ?? '';
          const file = from.startsWith('.') ? path.resolve(path.dirname(p), from) : path.join(SRC, from.replace(/^@kit\//, 'kit/'));
          if (file !== path.join(SRC, css)) continue;
          if (text.includes(`className={${m[1]}.${cls}}`)) bare.push(`${path.relative(SRC, p)} ${m[1]}.${cls}`);
          if (p !== path.join(SRC, own) && text.includes(`cx(groupLook.head, ${m[1]}.${cls})`)) borrowed++;
        }
    }
    expect(bare).toEqual([]);
    expect(borrowed, 'the scan still finds the path bar').toBeGreaterThan(0);
  });
  it('a part says only where its heading stands, never how it looks', () => {
    for (const [, f, cls] of HEADS)
      for (const m of src(f).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const sel = (m[1] ?? '').replace(/\s+/g, ' ').trim();
        if (new RegExp(`\\.${cls}(?![\\w-])(?!\\))`).test(sel)) expect(m[2] ?? '', `${f} ${sel}`).not.toMatch(LOOK);
      }
  });
});
