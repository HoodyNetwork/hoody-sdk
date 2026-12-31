// The looks' token maps for the colour tests (test-only: read by tests, never by the app). A look (shell/looks.ts) is kit/tokens.css with its
// kit/themes/<name>.css loaded after it; the browser applies to <html> every rule whose selector matches, in cascade
// order (specificity, then source order). tokenMap() does the same for one look, theme and highlight, so a colour test
// written over the default's light and dark maps runs unchanged for every look:
//   - tokens.css first, then the look's stylesheet: a look rule beats a tokens.css rule of the same specificity
//     (`:root[data-hx-look="x"]` beats `:root[data-hx-theme="dark"]` and `:root[data-hx-hl="mint"]`, which is why
//     a look sets in dark every colour it sets in light: app/conformance.looks.test.ts);
//   - only rules whose subject is <html> itself (`:root` plus attribute tests, `:is()` of them) count; a rule inside an
//     at-rule (a media query: the coarse pointer, reduced motion, a phone window) or on another element does not;
//   - performance mode is off (it only empties shadows, durations and the picture behind the page), the base look sets no attribute.
// The rules a look's stylesheet must keep: app/conformance.looks.test.ts.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type AtRule, type ChildNode, type Declaration, type Node, type Rule } from 'postcss';
import { lookMarks } from '../../shell/looks';

const KIT = join(import.meta.dirname, '..', '..', 'kit');
const THEMES = join(KIT, 'themes');

/** A stylesheet without its comments. */
export const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** kit/tokens.css and the dark palettes after it (kit/night.css), as the app loads them, comments stripped. */
export const TOKENS_CSS = stripComments(['tokens.css', 'night.css'].map((f) => readFileSync(join(KIT, f), 'utf8')).join('\n'));

/** Each look's stylesheet (kit/themes/<name>.css), comments stripped, by look name, in name order. */
export const THEME_FILES: ReadonlyMap<string, string> = new Map(
  (existsSync(THEMES) ? readdirSync(THEMES) : [])
    .filter((f) => f.endsWith('.css'))
    .sort()
    .map((f) => [f.slice(0, -'.css'.length), stripComments(readFileSync(join(THEMES, f), 'utf8'))] as const),
);

/** The base look (shell/looks.ts BASE_LOOK): kit/tokens.css alone, no attribute, no stylesheet. It is what "the default"
 *  means in the colour tests, whichever look a new visitor gets (shell/looks.ts DEFAULT_LOOK). */
export const DEFAULT = 'hoody';
/** The looks the colour tests run: the base look first, then one per stylesheet in kit/themes/. */
export const LOOK_NAMES: readonly string[] = [DEFAULT, ...THEME_FILES.keys()];

/** The stylesheet a skin stands on (shell/looks.ts SKINS), as it is loaded before the skin's own; '' for every other look. */
function under(look: string): string {
  const marks = lookMarks(look);
  if (marks.skin === null || marks.look === null) return '';
  const css = THEME_FILES.get(marks.look);
  if (css === undefined) throw new Error(`no stylesheet kit/themes/${marks.look}.css`);
  return css;
}

/** The highlights (accent sets) tokens.css defines, in its order. */
export const HIGHLIGHTS: readonly string[] = [...new Set([...TOKENS_CSS.matchAll(/data-hx-hl="([\w-]+)"/g)].map((m) => m[1]!))];

export type Mode = 'light' | 'dark';

/** One top-level rule: its selector (normalized) and its declarations, in source order. */
export interface TokenRule {
  selector: string;
  decls: [string, string][];
}

/** A selector as the cascade readers compare it: whitespace collapsed, every attribute test written `[name="value"]`
 *  (single quotes, no quotes and spaces inside the brackets mean the same to the browser). */
export const normSelector = (sel: string) =>
  sel
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\[\s*([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([\w-]+))\s*\]/g, (_m, name: string, a?: string, b?: string, c?: string) => `[${name}="${a ?? b ?? c ?? ''}"]`)
    .replace(/\s*,\s*/g, ', ');

/** A declaration's value as written, `!important` included (PostCSS keeps the flag apart). */
const valueOf = (d: Declaration) => (d.important ? `${d.value.trim()} !important` : d.value.trim());
/** A declaration's property as written: PostCSS moves a hack prefix (`_--dur-1`, `*--x`) into raws.before and reports
 *  the bare name, so the prefix is put back (a browser reads `_--dur-1` as another property, not `--dur-1`). */
export const propOf = (d: Declaration) => `${String(d.raws.before ?? '').replace(/\s+/g, '')}${d.prop}`;

/** The top-level style rules of a stylesheet, in source order, with their own declarations. An at-rule (`@media`,
 *  `@supports`, ...) and everything inside it, and a rule nested in a rule, are left out (app/conformance.looks.test.ts
 *  refuses both in a look); a declaration that is not a custom property is kept, so a caller can refuse it. */
export function topRules(css: string): TokenRule[] {
  const out: TokenRule[] = [];
  postcss.parse(css).each((n) => {
    if (n.type !== 'rule') return;
    const decls: [string, string][] = [];
    n.each((d) => {
      if (d.type === 'decl') decls.push([propOf(d), valueOf(d)]);
    });
    out.push({ selector: normSelector(n.selector), decls });
  });
  return out;
}

/** A conditional block of a token sheet: the at-rules and rules around it (outermost first), its selector and its
 *  declarations (`prop: value`, `!important` kept). */
export interface CondBlock {
  chain: string[];
  selector: string;
  decls: string[];
}
const chainOf = (n: ChildNode): string[] => {
  const out: string[] = [];
  for (let p: Node | undefined = n.parent; p && p.type !== 'root' && p.type !== 'document'; p = p.parent) {
    if (p.type === 'atrule') out.unshift(`@${(p as AtRule).name} ${(p as AtRule).params.replace(/\s+/g, ' ').trim()}`);
    else if (p.type === 'rule') out.unshift(normSelector((p as Rule).selector));
  }
  return out;
};
/** The rules of a sheet that set tokens under a condition: a `:root…` rule inside an at-rule (or nested anywhere), and
 *  the performance-mode rule, with their whole ancestor chain. */
export function conditionalBlocks(css: string): CondBlock[] {
  const out: CondBlock[] = [];
  postcss.parse(css).walkRules((r) => {
    const selector = normSelector(r.selector);
    const chain = chainOf(r);
    if ((chain.length > 0 && selector.startsWith(':root')) || selector.includes('data-hx-perf')) {
      const decls: string[] = [];
      r.each((d) => {
        if (d.type === 'decl') decls.push(`${propOf(d)}: ${valueOf(d).replace(/\s+/g, ' ')}`);
      });
      out.push({ chain, selector, decls });
    }
  });
  return out;
}
/** tokens.css's conditional blocks. */
export const TOKEN_CONDITIONS = conditionalBlocks(TOKENS_CSS);
/** The conditions (at-rules) under which tokens.css sets tokens, each once, in order: what tokenMapUnder takes. */
export const CONDITIONS: readonly string[] = [...new Set(TOKEN_CONDITIONS.filter((b) => b.chain.length > 0).map((b) => b.chain[0]!))];
/** The tokens tokens.css sets under a condition. */
export const CONDITIONAL: ReadonlySet<string> = new Set(TOKEN_CONDITIONS.flatMap((b) => b.decls.map((d) => d.slice(0, d.indexOf(':')).trim())));
/** The selector a condition's copy takes in kit/looks.after.css: html carrying a look (and, for the plain `:root` of a
 *  media block, the theme attribute fouc.js and prefs.ts always set, so the copy outranks a look's dark rule too). */
export const copySelector = (sel: string) => (sel === ':root' ? ':root[data-hx-look][data-hx-theme]' : sel.replace(/^:root\[/, ':root[data-hx-look]['));

/** Every node of a sheet as a plain tree (comments left out): what two sheets must share to hold the same rules. */
function shape(nodes: ChildNode[]): unknown[] {
  return nodes.flatMap((n): unknown[] => {
    if (n.type === 'comment') return [];
    if (n.type === 'decl') return [`${propOf(n)}: ${valueOf(n).replace(/\s+/g, ' ')}`];
    if (n.type === 'atrule') return [{ at: `@${n.name} ${n.params.replace(/\s+/g, ' ').trim()}`, nodes: shape(n.nodes ?? []) }];
    return [{ rule: normSelector((n as Rule).selector), nodes: shape((n as Rule).nodes) }];
  });
}
/** kit/looks.after.css as it must be: each conditional block of tokens.css, in order, in its own at-rules, on the copy
 *  selector. */
export function conditionCopies(tokensCss: string = TOKENS_CSS): string {
  return conditionalBlocks(tokensCss)
    .map((b) => b.chain.reduceRight((inner, outer) => `${outer} { ${inner} }`, `${copySelector(b.selector)} { ${b.decls.join('; ')}; }`))
    .join('\n');
}
/** The node tree of a sheet (test diagnostics). */
export const sheetShape = (css: string) => shape(postcss.parse(css).nodes);
/** Whether a sheet holds exactly the conditional blocks of tokens.css again over the looks, and nothing else (no extra
 *  rule, no wrapper, no nesting, no !important): the only form in which kit/looks.after.css may set those tokens. */
export function conditionCopiesHold(afterCss: string, tokensCss: string = TOKENS_CSS): boolean {
  return JSON.stringify(sheetShape(afterCss)) === JSON.stringify(sheetShape(conditionCopies(tokensCss)));
}

/** Splits at top-level commas (brackets and parentheses respected). */
function splitList(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export interface State {
  look: string;
  mode: Mode;
  hl: string;
}

/** Whether one attribute test holds on <html> in a state. Only the theme, the highlight, the look and a skin are ever set. */
function attrHolds(name: string, value: string, s: State): boolean {
  if (name === 'data-hx-theme') return value === s.mode;
  if (name === 'data-hx-hl') return value === s.hl;
  if (name === 'data-hx-look') return value === lookMarks(s.look).look;
  if (name === 'data-hx-skin') return value === lookMarks(s.look).skin;
  return false;
}

/**
 * The specificity (classes and attributes; `:root` counts one) with which a selector list applies to <html> in a state,
 * or -1. A branch applies only when it is `:root` followed by attribute tests, `:is()` lists of them and `:not()` of one
 * (kit/night.css: every look but Studio), every one holding; anything else (another element, a descendant, `:lang()`) does
 * not count.
 */
export function rootSpecificity(selector: string, s: State): number {
  let best = -1;
  for (const branch of splitList(selector)) {
    if (!branch.startsWith(':root')) continue;
    let rest = branch.slice(':root'.length);
    let spec = 1;
    let ok = true;
    while (ok && rest.length > 0) {
      const attr = /^\[([\w-]+)="([^"]*)"\]/.exec(rest);
      if (attr) {
        ok = attrHolds(attr[1]!, attr[2]!, s);
        spec += 1;
        rest = rest.slice(attr[0].length);
        continue;
      }
      const is = /^:is\(((?:\[[\w-]+="[^"]*"\]\s*,?\s*)+)\)/.exec(rest);
      if (is) {
        ok = [...is[1]!.matchAll(/\[([\w-]+)="([^"]*)"\]/g)].some((m) => attrHolds(m[1]!, m[2]!, s));
        spec += 1;
        rest = rest.slice(is[0].length);
        continue;
      }
      const not = /^:not\(\[(data-hx-(?:theme|hl|look|skin))="([^"]*)"\]\)/.exec(rest);
      if (not) {
        ok = !attrHolds(not[1]!, not[2]!, s);
        spec += 1;
        rest = rest.slice(not[0].length);
        continue;
      }
      ok = false;
    }
    if (ok) best = Math.max(best, spec);
  }
  return best;
}

/**
 * The tokens in force on <html> for a look, theme and highlight: every applying top-level rule of tokens.css and of the
 * look's stylesheet, by specificity, then source order (tokens.css before the look, Studio before a skin). `extraCss` stands in for the
 * look's stylesheet (a test fixture), `tokensCss` for tokens.css (a judge given its own files).
 */
export function tokenMap(look: string, mode: Mode, hl = '', extraCss?: string, tokensCss: string = TOKENS_CSS): Map<string, string> {
  const s: State = { look, mode, hl };
  const sheet = extraCss ?? (look === DEFAULT ? '' : THEME_FILES.get(look));
  if (sheet === undefined) throw new Error(`no stylesheet kit/themes/${look}.css`);
  const rules = [...topRules(tokensCss), ...topRules(under(look)), ...topRules(sheet)]
    .map((r, order) => ({ r, order, spec: rootSpecificity(r.selector, s) }))
    .filter((x) => x.spec >= 0)
    .sort((a, b) => a.spec - b.spec || a.order - b.order);
  const map = new Map<string, string>();
  for (const { r } of rules) for (const [k, v] of r.decls) if (k.startsWith('--')) map.set(k, v);
  return map;
}

/**
 * The tokens in force under one of tokens.css's conditions (`condition`: an at-rule as CondBlock.chain[0] writes it, a
 * coarse pointer, a phone-width window, ...) as the browser applies it: every `:root…` block tokens.css writes under it,
 * where it writes it; the look's stylesheet after tokens.css; then kit/looks.after.css, which sets the same declarations
 * again on html carrying a look (copySelector) after every look. So a look rule outranks the condition only by
 * specificity, and only for the tokens the condition sets: a look and highlight rule (`:root[data-hx-look][data-hx-hl]`)
 * ties a copy and loses to it by order; one that also names the theme wins. `extraCss` stands in for the look's sheet; a
 * block the look's sheet writes under the same condition applies where the sheet writes it.
 */
export function tokenMapUnder(look: string, mode: Mode, hl: string, condition: string, extraCss?: string, tokensCss: string = TOKENS_CSS): Map<string, string> {
  const s: State = { look, mode, hl };
  const sheet = extraCss ?? (look === DEFAULT ? '' : THEME_FILES.get(look));
  if (sheet === undefined) throw new Error(`no stylesheet kit/themes/${look}.css`);
  const asRule = (b: CondBlock): TokenRule => ({ selector: b.selector, decls: b.decls.map((d): [string, string] => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]) });
  /** A sheet's top-level rules, with each `:root…` block it writes under the condition where it writes it. */
  const inOrder = (css: string) => {
    const rules: TokenRule[] = [];
    const blocks: TokenRule[] = [];
    postcss.parse(css).each((n) => {
      if (n.type === 'rule') rules.push(...topRules(n.toString()));
      else if (n.type === 'atrule' && `@${n.name} ${n.params.replace(/\s+/g, ' ').trim()}` === condition) {
        const mine = conditionalBlocks(n.toString()).filter((b) => b.selector.startsWith(':root')).map(asRule);
        rules.push(...mine);
        blocks.push(...mine);
      }
    });
    return { rules, blocks };
  };
  const { rules: base, blocks } = inOrder(tokensCss);
  if (blocks.length === 0) throw new Error(`tokens.css sets no token under ${condition}`);
  // A copy adds a bare [data-hx-look] test (and, for a plain :root, a bare [data-hx-theme], always set): it applies only
  // with a look set, one attribute test (two for a plain :root) more specific than its block.
  const copies = blocks.map((b) => {
    const own = rootSpecificity(b.selector, s);
    return { r: { selector: copySelector(b.selector), decls: b.decls }, spec: look === DEFAULT || own < 0 ? -1 : own + (b.selector === ':root' ? 2 : 1) };
  });
  const ranked = [...[...base, ...inOrder(under(look)).rules, ...inOrder(sheet).rules].map((r) => ({ r, spec: rootSpecificity(r.selector, s) })), ...copies];
  const rules = ranked
    .map((x, order) => ({ ...x, order }))
    .filter((x) => x.spec >= 0)
    .sort((a, b) => a.spec - b.spec || a.order - b.order);
  const map = new Map<string, string>();
  for (const { r } of rules) for (const [k, v] of r.decls) if (k.startsWith('--')) map.set(k, v);
  return map;
}

/** A label for a test name: the default look adds nothing (its test names stay as they were), another look its name. */
export const lookLabel = (look: string, label: string) => (look === DEFAULT ? label : `${look} ${label}`);
