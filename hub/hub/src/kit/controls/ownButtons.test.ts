// @vitest-environment node
// kit.ownButtons: the kit's button look lives in Button.module.css alone, so a restyle of it is one edit. Kit CSS outside
// kit/controls may not give a class it puts on a button (a React Aria Button, a native <button>, or a kit Button,
// IconButton, LinkButton, ToggleButton or CopyButton, in a .tsx of the same folder) a background on hover or press
// ([data-hovered], [data-pressed], :hover, :active): a kit part that must retint a kit button sets its --plate
// properties instead, since a background of its own would erase the plate and its cut. The ghost buttons inside kit
// parts (the Toast action and close, CopyButton, the calendar's month arrows, the SearchField clear) are kit buttons;
// what is left is ALLOW, each with why, and ALLOW only shrinks: a row the scan no longer finds fails until it is deleted.
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const KIT = join(import.meta.dirname, '..');
const BUTTON_NAMES = ['AriaButton', 'button', 'Button', 'IconButton', 'LinkButton', 'ToggleButton', 'CopyButton'];
/** Hover or press: React Aria's state attributes (bare or with a value, any quoting) and the CSS pseudo-classes. */
const STATE = /\[\s*data-(?:hovered|pressed)\s*(?:=\s*(?:"[^"]*"|'[^']*'|[\w-]+)\s*)?\]|:hover\b|:active\b/;
const BACKGROUND = /(?:^|[;{\s])background(?:-color|-image)?\s*:/;

const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The tag names that draw a button in `tsx`: the kit's and React Aria's names, plus any local name one is imported as
 *  (`import { Button as RawButton }`), so renaming an import does not hide a button from the scan. */
function buttonTags(tsx: string): string {
  const names = new Set(BUTTON_NAMES);
  for (const m of tsx.matchAll(/import\s*(?:type\s+)?\{([^}]*)\}\s*from/g))
    for (const part of (m[1] ?? '').split(',')) {
      const as = /^\s*(?:type\s+)?(\w+)\s+as\s+(\w+)\s*$/.exec(part);
      if (as && names.has(as[1] ?? '')) names.add(as[2] ?? '');
    }
  return [...names].filter(Boolean).join('|');
}

/** The attribute text of every opening tag named in `names` (braces balanced, so `=>` and `{a > b}` stay inside). */
function openingTags(tsx: string, names: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<(?:${names})\\b`, 'g');
  for (let m = re.exec(tsx); m; m = re.exec(tsx)) {
    let depth = 0;
    let i = re.lastIndex;
    for (; i < tsx.length; i++) {
      const c = tsx[i];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    out.push(tsx.slice(re.lastIndex, i));
  }
  return out;
}

/** Every innermost `selector { body }` of a stylesheet (an @media block's rules included, the at-rule itself not). */
function flatRules(css: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  let text = css;
  for (let prev = ''; prev !== text; ) {
    prev = text;
    text = text.replace(/([^{}]*)\{([^{}]*)\}/g, (_all, sel: string, body: string) => {
      out.push([sel.trim(), body]);
      return '';
    });
  }
  return out;
}

/** A button whose class is picked at run time from the module: every class of it may be on the button. */
const ANY = '*';
/** Every class a stylesheet names. */
const cssClasses = (css: string) => new Set([...noComments(css).matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1] ?? ''));

/** The classes of `cssName` (imported as a module) that `tsx` puts on a button (ANY when it picks one at run time). */
function buttonClasses(tsx: string, cssName: string): Set<string> {
  // Default or namespace import, either quote.
  const vars = [...tsx.matchAll(new RegExp(`import\\s+(?:\\*\\s+as\\s+)?(\\w+)\\s+from\\s+(['"])\\./${escapeRe(cssName)}\\2`, 'g'))].map((m) => m[1]);
  const out = new Set<string>();
  for (const attrs of openingTags(tsx, buttonTags(tsx)))
    for (const v of vars) {
      for (const m of attrs.matchAll(new RegExp(`\\b${v}\\.(\\w+)|\\b${v}\\[['"](\\w+)['"]\\]`, 'g'))) out.add(m[1] ?? m[2] ?? '');
      // A class picked at run time (`s[variant]`) can be any class of the module: the scan takes them all (ANY).
      if (new RegExp(`\\b${v}\\[(?!\\s*['"]\\w+['"]\\s*\\])`).test(attrs)) out.add(ANY);
    }
  return out;
}

/** The selectors of a selector list: split at its top-level commas, so `:is(.a, .b)[data-hovered]` stays one selector. */
function selectorsOf(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      out.push(list.slice(from, i));
      from = i + 1;
    }
  }
  out.push(list.slice(from));
  return out;
}

/** For each class of `classes`, how many selectors of `css` give it a background on hover or press (0 = none). */
function ownButtonCounts(css: string, classes: Iterable<string>): Map<string, number> {
  const rules = flatRules(noComments(css));
  const out = new Map<string, number>();
  for (const cls of classes) {
    const own = new RegExp(`\\.${escapeRe(cls)}(?![\\w-])`);
    let n = 0;
    for (const [sel, body] of rules) if (BACKGROUND.test(body)) n += selectorsOf(sel).filter((one) => own.test(one) && STATE.test(one)).length;
    if (n > 0) out.set(cls, n);
  }
  return out;
}

/** The classes of `classes` that `css` gives a background on hover or press: the scan's findings for one file. */
function ownButtonHits(css: string, classes: Iterable<string>): string[] {
  return [...ownButtonCounts(css, classes).keys()].sort();
}

/** The scan over the kit: `file|.class` for every hit, with how many hover/press fill selectors it has. */
function scanKit(): Map<string, number> {
  const files = (readdirSync(KIT, { recursive: true }) as string[]).map((f) => f.split('\\').join('/'));
  const out = new Map<string, number>();
  for (const f of files.filter((x) => x.endsWith('.module.css') && !x.startsWith('controls/'))) {
    const dir = dirname(f);
    const classes = new Set<string>();
    for (const x of files.filter((y) => dirname(y) === dir && y.endsWith('.tsx') && !/\.(test|spec)\.tsx$/.test(y)))
      for (const c of buttonClasses(readFileSync(join(KIT, x), 'utf8'), basename(f))) classes.add(c);
    const css = readFileSync(join(KIT, f), 'utf8');
    for (const [c, n] of ownButtonCounts(css, classes.has(ANY) ? cssClasses(css) : classes)) out.set(`kit/${f}|.${c}`, n);
  }
  return out;
}

/** The kit parts that keep their own hover or press fill on a button: how many fill selectors each has, and why.
 *  Only shrinks: a new fill selector on an allowed class is a new hit, not covered by its row. */
const ALLOW: Record<string, readonly [number, string]> = {
  'kit/agent/slim/slim.module.css|.delta': [1, "the lines added and removed, in the chat's head: a figure in two colors that opens the changes, not words on a button"],
  'kit/agent/slim/slim.module.css|.row': [1, "a row of the chat's card (sign, name, value) that opens its place: a list row with the list's hover fill"],
  'kit/agent/slim/slim.module.css|.tile': [1, "a tile of the chat's card, its sign over its name: a tile with a fill of its own shape, not a ghost action"],
  'kit/agent/slim/slim.module.css|.title': [1, "the chat's title, which opens the card under it: a heading with a fill, cut at its end where it is long"],
  'kit/chat/outline.module.css|.entry': [1, "a line of the chat's outline that jumps to its message: a list row"],
  'kit/chat/run/run.module.css|.row': [2, "a command's line in the run list (sign, command, time, chevron on the list's columns) that opens its output: a list row"],
  'kit/chat/side/side.module.css|.fileHead': [1, "a changed file's head across its card, which folds its lines: a heading row"],
  'kit/chat/stateNote.module.css|.start': [1, "a whole sentence to start a chat with, one under the other: rows of a list"],
  'kit/data/FilterFace.module.css|.pick': [2, "a filter that is set, as a chip which goes when pressed: the chip's own plate, with its sign and its cross"],
  'kit/data/FilterWindow.module.css|.kind': [2, "a kind of filter in the filter window, which opens its choices beside it: a menu row with the menu's hover fill and bar"],
  'kit/data/ServiceTiles.module.css|.tile': [1, "a service as a tile, its picture over its name: a tile, not a ghost action"],
  'kit/data/UnreadComputers.module.css|.row': [1, "a computer that can't be read, a row among the rows of its list, with the list's hover fill"],
  'kit/layouts/AreaFind.module.css|.askGo': [1, "the line that hands the typed words to Ask, a row over the found rows and drawn as they are"],
  'kit/layouts/AreaFind.module.css|.row': [1, "a found page in the left menu: a menu row, with the fill of the row that is open"],
  'kit/layouts/AreaGroup.module.css|.fold': [1, "an area's head in the left menu, a row across the menu that folds the rows under it"],
  'kit/layouts/AreaGroup.module.css|.restHead': [1, "the head of the menu's last part, a row across the menu that folds the rows under it"],
  'kit/layouts/AreaGroup.module.css|.row': [1, "a row of the left menu that opens its page, with the fill and bar of the row that is open"],
  'kit/look/LookRow.module.css|.look': [1, "a look to choose, drawn as its own small picture over its name: a choice in a row of choices"],
  'kit/person/PersonButton.module.css|.trigger': [1, "the person at the foot of the menu (picture, name, account) as one row that opens their menu"],
  'kit/pick/FolderPick.module.css|.place': [1, "a place in the folder picker's side list: a list row that opens a folder and says where one stands"],
  'kit/pick/Pick.module.css|.day': [1, "a day of the picker's month: a cell of the month's grid with the fill of the chosen day"],
  'kit/pick/Pick.module.css|.field': [1, "the closed picker as a form field: the field's frame and ground, with the value and its sign in it"],
  'kit/pick/Pick.module.css|.maker': [1, "a maker of models beside the picker's list: a row of its side list, with the fill of the one that is on"],
  'kit/pick/Pick.module.css|.row': [1, "a choice of the picker: a list row with the fill of the chosen one and the bar of the one under the keys"],
  'kit/pickers/ProviderFinder.module.css|.pick': [1, "a known provider as a tile with its sign and name: a tile, not a ghost action"],
  'kit/pickers/ProviderFinder.module.css|.row': [1, "a provider in the finder's list: a list row with its sign, name and what it needs"],
  'kit/shortform/shortform.module.css|.stand': [1, "one of the ready times of a short form, a row of its list with a tip of its own"],
  'kit/start/start.module.css|.foldLine': [1, "the line across a start page that opens the part under it: a heading row"],
  'kit/steps/TryCard.module.css|.choice': [2, "an answer to choose in the try card, a bubble that stays filled when chosen: a choice, not a ghost action"],
  'kit/thing/ComputerSide.module.css|.way': [1, "a way into a computer beside its picture: a list row with its sign and name"],
  'kit/thing/Thing.module.css|.act': [1, "an action in the card over a name: a row of that card, as a menu's rows are"],
  'kit/thing/Thing.module.css|.place': [1, "a place in the card over a name: a row of that card, as a menu's rows are"],
  'kit/data/DataTable.module.css|.chipX': [2, "a set filter chip's clear part: one segment of the chip's single plate (name | value | clear), a step darker on hover and press and cut like the plate; a kit IconButton would draw a second plate inside the chip"],
  'kit/data/DataTable.module.css|.expander': [1, "a row's expand toggle inside the table grid: the row's own control, sized by the row (a control-size debt row)"],
  'kit/forms/CodeEditor.module.css|.problem': [1, "a problem line in the editor's problem list: a list row that jumps to the line, not a ghost button"],
  'kit/layouts/Layouts.module.css|.stepBtn': [1, 'a wizard step button in the layouts step rail: a list row with its own fill'],
  'kit/layouts/PaneStrip.module.css|.row': [1, "a row of the folded list, drawn as its picture: a list row that opens its item and carries the selected fill and bar when it is the one shown, not a ghost action. The kit's ListItemButton does not fit: it always draws its name, its box for a mark is 16 px, and it has no state for the open row"],
  'kit/pickers/AddRow.module.css|.row': [2, 'the "New ..." line at the end of a picker\'s list: a row like the ones above it, with their hover and press fill, not a ghost action'],
  'kit/pickers/PickerPanel.module.css|.foldToggle': [1, "a picker group's fold toggle, drawn as a heading row across the panel: a row fill, not a ghost action"],
};

/** Hand-made ghost buttons that stand in the kit today and are owed a kit Button or IconButton: how many fill selectors each
 *  has, and what it is. This list never grows: a new one is built with the kit's button. */
const OWED: Record<string, readonly [number, string]> = {
  'kit/chat/run/run.module.css|.act': [1, "Copy, Run again and Show under a command: two are kit buttons that get a ground of their own, one is made by hand"],
  'kit/chat/run/run.module.css|.all': [1, "Show all under a long command or output"],
  'kit/chat/side/more/more.module.css|.close': [1, "the cross that closes a tab of the side panel"],
  'kit/layouts/AreaGroup.module.css|.add': [1, "the plus and the dots in an area's head in the left menu"],
  'kit/layouts/AreaGroup.module.css|.arrow': [1, "the arrow that folds an area of the left menu"],
  'kit/layouts/AreaGroup.module.css|.rowDots': [1, "the dots of a row of the left menu, and the plus of a part's head"],
  'kit/mention/mention.module.css|.back': [1, "the arrow back in the @ list"],
  'kit/pick/FolderPick.module.css|.make': [1, "New folder in the folder picker"],
  'kit/pick/FolderPick.module.css|.open': [1, "the arrow that opens a folder in the folder picker"],
  'kit/pick/PathBar.module.css|.tool': [1, "the arrow up and the pin beside a path"],
  'kit/pick/Pick.module.css|.add': [1, "New at the foot of a picker"],
  'kit/pick/Pick.module.css|.iconButton': [1, "the pickers' crosses and the month's two arrows"],
  'kit/pick/Pick.module.css|.quiet': [1, "Clear, All, Today and Again at the foot of a picker"],
  'kit/shortform/shortform.module.css|.more': [1, "More and the rights at the foot of a short form"],
  'kit/thing/Thing.module.css|.dots': [2, "the dots beside a name, which open its menu"],
  'kit/thing/Thing.module.css|.menu': [1, "the dots in the card over a name"],
  'kit/widgets/AgentHint.module.css|.termCopy': [1, "Copy on a command line: the kit's CopyButton with a ground of its own"],
};
const ROWS = { ...ALLOW, ...OWED };

describe('kit.ownButtons: the ghost look is the kit Button\'s alone', () => {
  it('no kit part outside controls/ gives a button of its own a hover or press background, except ALLOW and OWED', () => {
    const hits = scanKit();
    const over = [...hits].filter(([k, n]) => n > (ROWS[k]?.[0] ?? 0)).map(([k, n]) => `${k}: ${n} fill selector(s), row allows ${ROWS[k]?.[0] ?? 0}`);
    expect(over, `a hand-made ghost button: use the kit Button / IconButton (variant ghost): ${over.join('; ')}`).toEqual([]);
  });

  it('ALLOW and OWED only shrink: every row is still found, stands in one of them, and says why', () => {
    const hits = scanKit();
    const stale = Object.entries(ROWS).filter(([k, [n]]) => (hits.get(k) ?? 0) < n).map(([k, [n]]) => `${k}: row allows ${n}, found ${hits.get(k) ?? 0}`);
    expect(stale, `fixed (or fewer): lower or delete its row: ${stale.join('; ')}`).toEqual([]);
    expect(Object.keys(OWED).filter((k) => k in ALLOW)).toEqual([]);
    for (const [k, [, why]] of Object.entries(ALLOW)) expect(why.length, k).toBeGreaterThanOrEqual(30);
  });

  it('the six ghost buttons inside kit parts are kit buttons and stay so', () => {
    const read = (f: string) => readFileSync(join(KIT, f), 'utf8');
    // The toast's action: ghost, or secondary under an unknown outcome, where Check again is the one thing to do.
    expect(read('states/Toast.tsx')).toMatch(/<Button \{\.\.\.\(tone === 'unknown' \? \(\{ variant: 'secondary', chip: false \} as const\) : \(\{ variant: 'ghost' \} as const\)\)\} size="sm" className=\{s\.action\} onPress=\{run\} busy=\{busy\}>/);
    expect(read('states/Toast.tsx')).toMatch(/<IconButton slot="close" icon="x" size="sm"/);
    expect(read('forms/DatePickButton.tsx')).toMatch(/<IconButton slot="previous" icon="chevron-left" size="sm"/);
    expect(read('forms/DatePickButton.tsx')).toMatch(/<IconButton slot="next" icon="chevron-right" size="sm"/);
    expect(read('forms/fields.tsx')).toMatch(/<IconButton icon="x" size="xs" label=\{t\('search\.clear'\)\}/);
    const ids = read('data/Ids.tsx');
    expect(ids).toMatch(/<IconButton icon=\{icon\} size=\{size\} label=\{label\}/);
    // CopyButton's labelled form: ghost, or secondary when the caller asks for `variant="secondary"`.
    expect(ids).toMatch(/<Button \{\.\.\.\(variant === 'secondary' \? \{ variant: 'secondary' as const, chip: false \} : \{ variant: 'ghost' as const \}\)\} size=\{size\} icon=\{icon\}/);
    for (const f of ['states/Toast.tsx', 'data/Ids.tsx', 'forms/DatePickButton.tsx', 'forms/fields.tsx']) expect(read(f), f).not.toMatch(/\bAriaButton\b/);
  });
});

describe('kit.ownButtons: the scan', () => {
  const tsx = [
    "import s from './x.module.css';",
    "const a = <AriaButton className={cx(s.ghost, on && s.on)} onPress={() => go(a > b)}>x</AriaButton>;",
    "const b = <button className={s['raw']} />;",
    "const c = <IconButton icon=\"x\" label=\"X\" className={s.kitOwn} />;",
    "const d = <div className={s.box}><span className={s.text} /></div>;",
  ].join('\n');

  it('reads the classes put on a button, through cx, brackets and arrow functions, never other elements', () => {
    expect([...buttonClasses(tsx, 'x.module.css')].sort()).toEqual(['ghost', 'kitOwn', 'on', 'raw']);
    expect([...buttonClasses(tsx, 'y.module.css')]).toEqual([]);
  });

  it('a renamed import, a double-quoted or namespace CSS import does not hide a button', () => {
    const renamed = [
      'import { Button as RawButton, Tooltip } from "react-aria-components";',
      'import * as s from "./x.module.css";',
      'const a = <RawButton className={s.ghost} />;',
      'const b = <Tooltip className={s.tip} />;',
    ].join('\n');
    expect([...buttonClasses(renamed, 'x.module.css')]).toEqual(['ghost']);
  });

  it('a class picked at run time on a button counts as every class of the module', () => {
    const dynamic = "import s from './x.module.css';\nconst a = <AriaButton className={cx(s.base, s[variant])} />;";
    expect([...buttonClasses(dynamic, 'x.module.css')].sort()).toEqual([ANY, 'base'].sort());
    expect([...buttonClasses("import s from './x.module.css';\nconst a = <button className={s['raw']} />;", 'x.module.css')], 'a literal key is that class').toEqual(['raw']);
    expect([...cssClasses('.compact:hover { background: red; } .a .b-c { color: red; } /* .gone {} */')].sort()).toEqual(['a', 'b-c', 'compact']);
  });

  it('finds a hover or press background, in a selector list or a media block, and nothing else', () => {
    const css = `
      .ghost[data-hovered] { background: var(--hx-hover); }
      @media (pointer: coarse) { .on:active { background-color: red; } }
      .raw:hover, .other { color: red; }
      .kitOwn[data-pressed] { color: var(--hx-ink); }
      .box:hover { background: red; }
      /* .raw[data-pressed] { background: red; } */
    `;
    expect(ownButtonHits(css, ['ghost', 'on', 'raw', 'kitOwn'])).toEqual(['ghost', 'on']);
    expect(ownButtonHits('.ghostly[data-hovered] { background: red; }', ['ghost']), 'a class name is matched whole').toEqual([]);
    expect(ownButtonHits('.row:hover .ghost { background: red; }', ['ghost']), 'a hover anywhere in the selector counts').toEqual(['ghost']);
    expect(ownButtonHits('.ghost { background: red; }', ['ghost']), 'a fill at rest is not a hover look').toEqual([]);
    for (const sel of ['.ghost[data-hovered="true"]', ".ghost[data-pressed='true']", '.ghost[data-hovered=true]', '.ghost[ data-pressed ]'])
      expect(ownButtonHits(`${sel} { background: red; }`, ['ghost']), sel).toEqual(['ghost']);
    expect(ownButtonHits('.ghost[data-focus-visible] { background: red; }', ['ghost']), 'focus is not hover or press').toEqual([]);
    expect(ownButtonHits(':is(.ghost, .other)[data-hovered] { background: red; }', ['ghost', 'other']), 'a state after :is() is on every class in it').toEqual(['ghost', 'other']);
    expect(ownButtonHits('.ghost, .other[data-hovered] { background: red; }', ['ghost', 'other']), 'a state in one selector of a list is that selector\'s alone').toEqual(['other']);
    expect(ownButtonCounts('.ghost:hover { background: red; } .ghost[data-pressed], .x:hover { background: blue; }', ['ghost']).get('ghost'), 'each fill selector counts').toBe(2);
  });
});
