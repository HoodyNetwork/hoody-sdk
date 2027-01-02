// @vitest-environment node
// Stacked washes (rules.ts STACK_OUTER, STACK_INNER, STACK_GROUNDS, stackedProblems, run by madeProblems for made
// themes). A hovered, pressed or selected control inside another washed one (a hovered suggestion inside a selected
// choice, a hovered ghost button inside a selected table row) lays two see-through washes over one ground, so its text
// reads on both. The census proves which stacks the Hub draws: it reads the stylesheets for the classes that paint a
// see-through layer, then the JSX of every source file for the elements that carry those classes and what they
// contain, across components (a component's own layers, the content a caller passes into each of its props) and
// through helpers and variables. It over-reads on purpose (a washed element that renders a value it cannot trace is
// taken to hold anything the caller passes; a react-aria portal starts on its own ground). Every wash it finds outside
// another must be in STACK_OUTER and every one inside another in STACK_INNER, or in READ_HERE below, which reads it in
// this file, in every look. A deeper stack (three washes) is judged two layers at a time: each two of its layers are
// in STACK_OUTER x STACK_INNER. Not covered here: the text's contrast over all three layers at once.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import postcss, { type AtRule, type Container, type Declaration, type Rule } from 'postcss';
import selectorParser from 'postcss-selector-parser';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { DEFAULT, HIGHLIGHTS, LOOK_NAMES, tokenMap, type Mode } from '../../app/conformance/lookTokens';
import { frameCss, FULL_FRAME, type FrameValues } from '../geometry/frame';
import { colour, colourOf, over, ratio, type RGBA } from './colour';
import { colourText } from './css-colour-text';
import { HOODY_SEEDS, derive } from './derive';
import { familyOf, madeProblems, navGround, OPAQUE,pairOf, PRESS_GROUNDS, PRESS_INKS, PRESS_WASH_GROUNDS, STACK_GROUNDS, STACK_INKS, STACK_INNER, STACK_OUTER, stackedProblems, stackRatio, TEXT } from './rules';
import type { ThemeSeeds } from './schema';
import GEN from './tokens.gen.json';

const SRC = join(import.meta.dirname, '..', '..');
const HUB = join(SRC, '..');
const MODES: readonly Mode[] = ['light', 'dark'];
const relOf = (p: string) => relative(SRC, p).split(sep).join('/');
/** The custom properties a value reads; `var(` is case-blind, as the browser reads it. */
const refs = (v: string) => [...v.matchAll(/var\(\s*(--[\w-]+)/gi)].map((m) => m[1]!);
/** A CSS value's top-level comma-separated items (a background's layers), commas inside parentheses kept. */
const topLevelItems = (v: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let at = 0;
  for (let i = 0; i < v.length; i++) {
    const ch = v[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      out.push(v.slice(at, i));
      at = i + 1;
    }
  }
  out.push(v.slice(at));
  return out.map((x) => x.trim()).filter((x) => x !== '');
};
/** One background layer's image functions (a gradient, `url(…)`, `image(…)`, each with all it holds) and the rest of
 *  it: in the shorthand's final layer the rest holds the colour laid under the image. */
const splitImages = (v: string): { images: string; rest: string } => {
  const images: string[] = [];
  let rest = '';
  let i = 0;
  const fn = /[\w-]*(?:gradient|url|image)\(/gi;
  for (let m = fn.exec(v); m; m = fn.exec(v)) {
    rest += v.slice(i, m.index);
    let depth = 0;
    let j = m.index + m[0].length - 1;
    for (; j < v.length; j++) {
      if (v[j] === '(') depth++;
      else if (v[j] === ')' && --depth === 0) break;
    }
    images.push(v.slice(m.index, j + 1));
    i = j + 1;
    fn.lastIndex = i;
  }
  rest += v.slice(i);
  return { images: images.join(' '), rest };
};
/** A resolved colour as CSS text. */
const textOf = (c: RGBA) => colourText([c[0], c[1], c[2]], c[3]);

// ── The layers: tokens drawn see-through as a background ──────────────────────────────────────────────────────────

/** Every token that is see-through (alpha above 0, below 1) in some shipped look, mode or highlight. */
export function seeThroughTokens(): Set<string> {
  const out = new Set<string>();
  for (const look of LOOK_NAMES)
    for (const mode of MODES)
      for (const hl of ['', ...HIGHLIGHTS]) {
        const m = tokenMap(look, mode, hl);
        for (const n of m.keys()) {
          try {
            const a = colour(m, n)[3];
            if (a > 0 && a < 1) out.add(n);
          } catch {
            // not a plain colour (a length, a shadow, a gradient)
          }
        }
      }
  return out;
}

export type Sheet = { readonly file: string; readonly css: string };

/** The Hub's stylesheets: every .css under src but the token sheet and the shipped looks. */
export function stylesheets(dir = SRC): Sheet[] {
  const out: Sheet[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && p !== join(SRC, 'kit', 'themes')) out.push(...stylesheets(p));
    } else if (e.name.endsWith('.css') && p !== join(SRC, 'kit', 'tokens.css')) out.push({ file: relOf(p), css: readFileSync(p, 'utf8') });
  }
  return out.sort((x, y) => (x.file < y.file ? -1 : 1));
}

const BACKGROUND = /^background(?:-color|-image)?$/;
const ANIMATION = /^animation(?:-name)?$/;
const propOf = (d: Declaration) => (d.prop.startsWith('--') ? d.prop : d.prop.toLowerCase());

/** What the stylesheets paint as layers: by module class (`<file> .<class>`), by attribute (`[<attr>]`, a global
 *  rule keyed on an attribute alone), and every block whose painted element the census cannot name. */
export interface LayerClasses {
  readonly byKey: ReadonlyMap<string, ReadonlySet<string>>;
  readonly attrs: ReadonlySet<string>;
  readonly unnamed: readonly string[];
  /** Every layer token painted anywhere, named element or not. */
  readonly painted: ReadonlySet<string>;
  /** The custom properties a background reads (directly or through another custom property). */
  readonly bgVars: ReadonlySet<string>;
  /** Each block that paints two or more layers on its one element (`<file> | <selector>: <tokens>`). */
  readonly multi: readonly string[];
}

/** The selectors a block is matched by, nesting resolved (`&`, or a descendant of each parent selector). */
function selectorsOf(block: Container): string[] {
  const rules: Rule[] = [];
  for (let p: Container | undefined = block; p && p.type !== 'root'; p = p.parent as Container | undefined) if (p.type === 'rule') rules.unshift(p as Rule);
  let sels = [''];
  for (const r of rules) {
    const own = selectorParser().astSync(r.selector).nodes.map((n) => n.toString().trim());
    sels = sels.flatMap((parent) => own.map((o) => (parent === '' ? o : o.includes('&') ? o.split('&').join(`:is(${parent})`) : `${parent} ${o}`)));
  }
  return sels.filter((s) => s !== '');
}

type SelNode = selectorParser.Node;
/** The classes of one compound: its own, and the subject classes of each alternative of `:is()` / `:where()`.
 *  `:not()` and `:has()` name other elements or exclusions, so their classes are not the compound's. */
function compoundClasses(nodes: readonly SelNode[]): string[] {
  const out: string[] = [];
  for (const n of nodes) {
    if (n.type === 'class') out.push(n.value);
    else if (n.type === 'pseudo' && /^:(?:is|where|matches|any|-webkit-any)$/i.test(n.value)) for (const alt of n.nodes) out.push(...subjectOf(alt as selectorParser.Selector).classes);
  }
  return out;
}
/** The element a selector paints, named by classes: the subject compound's, or where it has none (`.row > td`), the
 *  nearest compound to its left that has some (the painted element lies inside that one). With no class anywhere, the
 *  subject's attributes (`[data-hub-here]`). */
function subjectOf(sel: selectorParser.Selector): { classes: string[]; attrs: string[] } {
  const compounds: SelNode[][] = [[]];
  for (const n of sel.nodes) {
    if (n.type === 'combinator') compounds.push([]);
    else compounds[compounds.length - 1]!.push(n);
  }
  for (let i = compounds.length - 1; i >= 0; i--) {
    const c = compoundClasses(compounds[i]!);
    if (c.length) return { classes: c, attrs: [] };
  }
  const last = compounds[compounds.length - 1]!;
  return { classes: [], attrs: last.filter((n) => n.type === 'attribute').map((n) => (n as selectorParser.Attribute).attribute) };
}

/** Every class and attribute of the Hub's stylesheets whose rules paint a layer as a background: directly, through
 *  a custom property a background reads (set by the rule, or read by it and set anywhere), or through @keyframes the
 *  rule animates with. The painted element is the selector's subject (subjectOf). */
export function layerClasses(sheets: readonly Sheet[], layers: ReadonlySet<string>, hoody: ReadonlyMap<string, string>): LayerClasses {
  const roots = sheets.map((s) => ({ file: s.file, root: postcss.parse(s.css) }));
  const local = new Map<string, Set<string>>();
  const bgRead = new Set<string>();
  const frames = new Map<string, Set<string>>();
  for (const { root } of roots)
    root.walkDecls((d) => {
      const prop = propOf(d);
      if (prop.startsWith('--')) {
        if (!local.has(prop)) local.set(prop, new Set());
        for (const r of refs(d.value)) local.get(prop)!.add(r);
      }
      if (BACKGROUND.test(prop)) for (const r of refs(d.value)) bgRead.add(r);
    });
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of [...bgRead])
      for (const r of local.get(p) ?? [])
        if (!bgRead.has(r)) {
          bgRead.add(r);
          grew = true;
        }
  }
  const reach = (name: string, seen = new Set<string>()): Set<string> => {
    const out = new Set<string>();
    if (seen.has(name)) return out;
    seen.add(name);
    if (hoody.has(name)) out.add(name);
    for (const r of local.get(name) ?? []) for (const t of reach(r, seen)) out.add(t);
    return out;
  };
  const painted = (v: string) => new Set(refs(v).flatMap((x) => [...reach(x)]).filter((t) => layers.has(t)));
  const inFrames = (c: Container) => {
    for (let p: Container | undefined = c; p && p.type !== 'root'; p = p.parent as Container | undefined) if (p.type === 'atrule' && /keyframes$/i.test((p as AtRule).name)) return p as AtRule;
    return null;
  };
  for (const { root } of roots)
    root.walkDecls((d) => {
      const kf = inFrames(d.parent as Container);
      if (kf && BACKGROUND.test(propOf(d))) {
        const set = frames.get(kf.params.trim()) ?? new Set<string>();
        for (const t of painted(d.value)) set.add(t);
        frames.set(kf.params.trim(), set);
      }
    });
  const byKey = new Map<string, Set<string>>();
  const attrs = new Set<string>();
  const unnamed: string[] = [];
  const multi: string[] = [];
  const all = new Set<string>();
  for (const { file, root } of roots) {
    const blocks = new Map<Container, Declaration[]>();
    root.walkDecls((d) => {
      const b = d.parent as Container;
      if (inFrames(b)) return;
      if (!blocks.has(b)) blocks.set(b, []);
      blocks.get(b)!.push(d);
    });
    for (const [block, decls] of blocks) {
      const paints = new Set<string>();
      // the layers laid at once on the element: two or more in one value (background layers, a gradient), or a colour
      // and an image beside it; a custom property set to one is a choice the background takes, not a layer
      // each layer's tokens, once per layer: the same token laid twice is listed twice
      const layered: string[] = [];
      let twice = false;
      // the colour and the image layer the block leaves on the element, in declaration order (the shorthand sets both:
      // its value is the colour, and it clears an image set before it)
      let under: Set<string> | null = null;
      let image: Set<string> | null = null;
      for (const d of decls) {
        const prop = propOf(d);
        if (BACKGROUND.test(prop) || (prop.startsWith('--') && bgRead.has(prop))) {
          const ts_ = painted(d.value);
          for (const t of ts_) paints.add(t);
          // two or more of the value's own layers (its top-level comma-separated items) each reaching a layer token, the
          // same token twice included; one item is one layer, whatever it reads (a solid gradient of one wash, two
          // stops of a choice of states)
          const each = topLevelItems(d.value).map((x) => painted(x)).filter((s) => s.size > 0);
          if (each.length > 1) {
            twice = true;
            for (const s of each) layered.push(...s);
          }
          if (prop === 'background-color') under = ts_.size ? ts_ : null;
          else if (prop === 'background-image') image = ts_.size ? ts_ : null;
          else if (prop === 'background') {
            // the colour is the final layer's, outside its image (`linear-gradient(…) var(--x)`: an image over a
            // colour, two layers on one element); every other part of the value is image
            const items = topLevelItems(d.value);
            const last = splitImages(items[items.length - 1] ?? '');
            const col = painted(last.rest);
            const img = painted([...items.slice(0, -1), last.images].join(', '));
            under = col.size ? col : null;
            image = img.size ? img : null;
          }
        }
        if (ANIMATION.test(prop)) for (const [name, kt] of frames) if (new RegExp(`(?:^|[\\s,])${name}(?:$|[\\s,])`).test(d.value)) for (const t of kt) paints.add(t);
      }
      if (!paints.size) continue;
      for (const t of paints) all.add(t);
      if (image && under) {
        twice = true;
        // (a value of two layers already lists both)
        if (!layered.length) layered.push(...image, ...under);
      }
      if (twice) multi.push(`${file} | ${selectorsOf(block).join(', ')}: ${layered.sort().join(' ')}`);
      for (const sel of selectorsOf(block))
        for (const one of selectorParser().astSync(sel).nodes) {
          const { classes, attrs: at } = subjectOf(one);
          const keys = classes.length ? classes.map((c) => `${file} .${c}`) : at.map((a) => `[${a}]`);
          if (!keys.length || (classes.length && !file.endsWith('.module.css'))) unnamed.push(`${file} | ${one.toString().trim()}`);
          for (const k of keys) {
            if (!classes.length) attrs.add(k);
            const set = byKey.get(k) ?? new Set<string>();
            for (const t of paints) set.add(t);
            byKey.set(k, set);
          }
        }
    }
  }
  return { byKey, attrs, unnamed, painted: all, bgVars: new Set([...bgRead].filter((v) => v.startsWith('--'))), multi };
}

// ── The elements: which carry a layer class, and what they hold ───────────────────────────────────────────────────

const OPTIONS = ts.parseJsonConfigFileContent(ts.readConfigFile(join(HUB, 'tsconfig.json'), (p) => ts.sys.readFile(p)).config, ts.sys, HUB).options;
/** The overlays that render their content in a portal, on their own opaque ground (react-aria-components). */
const PORTALS = new Set(['Popover', 'Modal', 'ModalOverlay', 'Tooltip']);
const ALIASES: readonly [string, string][] = [['@kit/', 'kit/'], ['@core/', 'core/'], ['@app/', 'app/'], ['@shell/', 'shell/']];
/** Globals a component reads that are never content a caller hands in. */
const GLOBALS = new Set([
  'window', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'performance', 'console', 'globalThis', 'crypto',
  'Math', 'JSON', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Date', 'Intl', 'Promise', 'Symbol', 'Map', 'Set', 'WeakMap', 'WeakSet', 'URL', 'URLSearchParams', 'Error', 'RegExp', 'BigInt',
  'Infinity', 'NaN', 'undefined', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'queueMicrotask', 'structuredClone',
  'encodeURIComponent', 'decodeURIComponent', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'fetch',
]);

/** A module specifier to a source file under src, or null for a package. Asked once per folder and specifier: the census
 *  asks for every identifier it reads, and the files on disk do not change under it. */
function resolveSpec(spec: string, from: string): string | null {
  const k = `${dirname(from)}\n${spec}`;
  let to = RESOLVED.get(k);
  if (to === undefined) RESOLVED.set(k, (to = resolveOnDisk(spec, from)));
  return to;
}
const RESOLVED = new Map<string, string | null>();
function resolveOnDisk(spec: string, from: string): string | null {
  if (spec.endsWith('.css')) {
    if (spec.startsWith('.')) return resolve(dirname(from), spec);
    for (const [a, to] of ALIASES) if (spec.startsWith(a)) return join(SRC, to, spec.slice(a.length));
    return null;
  }
  const r = ts.resolveModuleName(spec, from, OPTIONS, ts.sys).resolvedModule;
  if (!r || r.isExternalLibraryImport || !r.resolvedFileName.startsWith(SRC)) return null;
  return r.resolvedFileName;
}

/** What a function's parameters or a block's or file's own statements declare, by name, the first of each name: read
 *  once per scope, not once per identifier. `plain`: a parameter, a function or a variable under its own name;
 *  `parts`: a variable declared by a pattern that holds the name. */
interface Scope {
  readonly plain: ReadonlyMap<string, ts.Node>;
  readonly parts: ReadonlyMap<string, ts.VariableDeclaration>;
}
const SCOPES = new WeakMap<ts.Node, Scope>();
function scopeOf(n: ts.Node): Scope {
  const have = SCOPES.get(n);
  if (have) return have;
  const own = new Map<string, ts.Node>();
  const parts = new Map<string, ts.VariableDeclaration>();
  const first = <T,>(m: Map<string, T>, name: string, d: T) => void (m.has(name) || m.set(name, d));
  const inPattern = (p: ts.BindingPattern, d: ts.VariableDeclaration): void => {
    for (const e of p.elements) {
      if (ts.isOmittedExpression(e)) continue;
      if (ts.isIdentifier(e.name)) first(parts, e.name.text, d);
      else inPattern(e.name, d);
    }
  };
  if (ts.isFunctionLike(n)) for (const q of n.parameters) if (ts.isIdentifier(q.name)) first(own, q.name.text, q);
  if (ts.isBlock(n) || ts.isSourceFile(n) || ts.isModuleBlock(n))
    for (const s of n.statements) {
      if (ts.isFunctionDeclaration(s) && s.name) first(own, s.name.text, s);
      if (ts.isVariableStatement(s))
        for (const d of s.declarationList.declarations) {
          if (ts.isIdentifier(d.name)) first(own, d.name.text, d);
          else inPattern(d.name, d);
        }
    }
  const s = { plain: own, parts };
  SCOPES.set(n, s);
  return s;
}

type Bind = string; // `<file>#<name>`
interface FileInfo {
  readonly path: string;
  readonly sf: ts.SourceFile;
  readonly css: Map<string, string>;
  readonly imports: Map<string, { spec: string; name: string }>;
  readonly locals: Map<string, ts.Node[]>;
  readonly exports: Map<string, string>;
  readonly reexports: Map<string, { spec: string; name: string }>;
  readonly stars: string[];
  /** `import * as K from '<spec>'`: K -> spec. */
  readonly namespaces: Map<string, string>;
  /** `import type * as P from '<spec>'` (a module's type, for a module loaded later): P -> spec. */
  readonly typeNamespaces: Map<string, string>;
}

const isBindingDecl = (n: ts.Node): n is ts.VariableDeclaration | ts.FunctionDeclaration | ts.ClassDeclaration =>
  (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) || ((ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.name !== undefined);
const declName = (n: ts.Node): string => {
  if ((ts.isVariableDeclaration(n) || ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.name && ts.isIdentifier(n.name)) return n.name.text;
  return 'default';
};
const isJsx = (n: ts.Node): n is ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n);
/** A binding named like a component (its own params are its props; its classes are its elements'). */
const isComponentBind = (b: Bind) => /^[A-Z]/.test(b.slice(b.lastIndexOf('#') + 1));
/** A binding named like a component and not like a constant (`Frame`, `W`; not `SAVED_FLASH_MS`, `SDK`). */
const isPascalBind = (b: Bind) => {
  const name = b.slice(b.lastIndexOf('#') + 1);
  return /^[A-Z]/.test(name) && !/^[A-Z][A-Z0-9_]+$/.test(name);
};
/** Whether a binding lives where JSX may (a .tsx, .jsx or .js file). */
const isTsx = (b: Bind) => /\.(?:tsx|jsx|js)$/.test(b.slice(0, b.lastIndexOf('#')));

/** Layer keys code sets, by the elements they land on: a ref of a binding (`<bind>|<ref>`), a JSX attribute's name,
 *  an `id={f(…)}`'s function name; and the code whose element the census could not trace. */
interface Imperative {
  readonly refs: Map<string, Set<string>>;
  readonly attrs: Map<string, Set<string>>;
  readonly ids: Map<string, Set<string>>;
  /** Keys a callback ref sets on its element, by the callback. */
  readonly refFns: Map<ts.Node, Set<string>>;
  readonly untraced: Set<string>;
}
type ElementSource =
  | { readonly kind: 'ref'; readonly name: string }
  | { readonly kind: 'attr'; readonly name: string }
  | { readonly kind: 'id'; readonly name: string }
  | { readonly kind: 'ids'; readonly names: readonly string[] }
  | { readonly kind: 'many'; readonly attrs: readonly string[]; readonly ids: readonly string[] }
  | { readonly kind: 'param'; readonly fn: ts.SignatureDeclaration; readonly index: number }
  | { readonly kind: 'unknown' };
type Tag ={ readonly kind: 'intrinsic' } | { readonly kind: 'component'; readonly bind: Bind } | { readonly kind: 'portal' } | { readonly kind: 'opaque' } | { readonly kind: 'unread'; readonly label: string } | { readonly kind: 'prop'; readonly prop: string };
/** One element of the JSX the census reads: its layer keys, its tag, and what it holds, each piece with the prop it is
 *  handed in as (`children`, an attribute's name, `*` for a spread). */
interface El {
  readonly kind: 'el';
  readonly keys: Set<string>;
  readonly tag: Tag;
  readonly kids: Kid[];
}
interface Kid {
  readonly item: Item;
  readonly prop: string;
}
/** `ref`: a binding's JSX rendered here (`args`: for a call, the props each argument reads); `slot`: a value the
 *  census cannot trace, named by the prop of the enclosing component it reads (`*`: any). */
type Item =
  | El
  /** `jsx`: for a call, the JSX elements each argument holds, drawn where the binding draws that argument (#arg<n>). */
  | { readonly kind: 'ref'; readonly bind: Bind; readonly args: readonly (readonly string[])[] | null; readonly jsx?: readonly (readonly Item[])[] }
  | { readonly kind: 'slot'; readonly prop: string };
/** Chains are layered elements outermost first (each its sorted keys), joined by SEP, relative to the binding or item;
 *  `slots`: where each prop's content is drawn; `rooted`: chains and slots under a portal, absolute. */
interface Summary {
  readonly chains: Set<string>;
  readonly slots: Map<string, Set<string>>;
  readonly rooted: Set<string>;
  readonly rootedSlots: Map<string, Set<string>>;
  /** What is drawn inside a component handed in as a prop (`<Frame>…</Frame>`, Frame a prop): by that prop, relative
   *  to where the handed component draws its children. */
  readonly wraps: Map<string, Summary[]>;
}
const SEP = ' >> ';
/** A component's attributes that are never rendered as content: event handlers, classes, style, key and ref. */
const NOT_CONTENT = /^(?:on[A-Z]\w*|className|\w+ClassName|style|key|ref)$/;
/** `<p> >> <c>`. The same few thousand pairs are joined millions of times, so each pair is joined once. */
const JOINED = new Map<string, Map<string, string>>();
const join2 = (p: string, c: string): string => {
  if (p === '') return c;
  if (c === '') return p;
  let of = JOINED.get(p);
  if (!of) JOINED.set(p, (of = new Map()));
  let chain = of.get(c);
  if (chain === undefined) of.set(c, (chain = `${p}${SEP}${c}`));
  return chain;
};
/** How many layers a chain has, counted once for each chain. */
const DEPTHS = new Map<string, number>();
const depthOf = (chain: string): number => {
  let n = DEPTHS.get(chain);
  if (n === undefined) DEPTHS.set(chain, (n = chain.split(SEP).length));
  return n;
};
/** An expression without its parentheses, casts and non-null marks. */
const plain = (e: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression(e) ? plain(e.expression) : e);
const ARG = /^#arg(\d+)$/;
/** The kid of an element whose tag is a prop that stands for the tag itself (what is handed in that prop). */
const TAG_KID = '#tag';

/** The census of every source file under src, TypeScript and JavaScript (tests, specs and the terminal app left out):
 *  the stacks of layered elements it finds (`found`), the tags it cannot read (`untraced`) and the layers they sit
 *  under (`unreadUnder`), the layer keys code sets and the sets it cannot trace (imperativeKeys), the strings that name
 *  a layer (tokenStrings), the inline styles it cannot read (inlineStyles) and the portals (portalCalls). Two layers
 *  painted by one block are the stylesheet side's (LayerClasses.multi). */
export class StackCensus {
  readonly files = new Map<string, FileInfo>();
  /** The bindings drawn inside themselves (a reply's blocks, an error's causes): read once, their own level's stacks. */
  readonly recursive = new Set<string>();
  /** Content handed in under maxDepth layers already: not followed further (the judge reads two layers at a time). */
  readonly deep = new Set<string>();
  /** What `deep` holds already, by prop: its sentence is built once. */
  private readonly deepUnder = new Map<string, Set<string>>();
  /** JSX tags that name no binding, package or namespace member the census can read (`<file>:<line> <tag>`). */
  readonly untraced = new Set<string>();
  /** The layers an untraced tag sits under (`<layers> >> ?<file>:<line> <tag>`): what it draws may stack on them. */
  readonly unreadUnder = new Set<string>();
  /** Layer keys set from code (imperativeKeys). */
  private imperative: Imperative | null = null;
  /** Every stack found (two or more layered elements, outermost first). */
  readonly found = new Set<string>();
  /** Where each stack is laid: every binding whose JSX lays it. */
  readonly where = new Map<string, Set<string>>();
  private readonly stack: string[] = [];
  private readonly summaries = new Map<Bind, Summary>();
  private readonly itemSummaries = new WeakMap<Item, Summary>();
  /** What handedBy has read. */
  private readonly handed = new Map<ts.Node, readonly { readonly node: ts.Node; readonly fi: FileInfo; readonly jsx: boolean }[]>();
  private readonly loose = new Map<Bind, Set<string>>();
  private readonly busy = new Set<Bind>();
  private readonly looseBusy = new Set<Bind>();
  private readonly roots = new Map<Bind, Item[]>();
  /** What `named` and `cssOf` found for a name of a file. Emptied when a file's text is handed in (info), since a name
   *  can lead to that file. */
  private readonly names = new Map<FileInfo, Map<string, Bind | null>>();
  private readonly noCss = new Map<FileInfo, Set<string>>();

  constructor(
    readonly layers: LayerClasses,
    readonly sources: readonly string[] = StackCensus.sourceFiles(),
    private readonly maxDepth = 3,
  ) {
    for (const f of sources) this.info(f);
  }

  static sourceFiles(dir = SRC): string[] {
    const out: string[] = [];
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'node_modules' && p !== join(SRC, 'term')) out.push(...StackCensus.sourceFiles(p));
      } else if (/\.[jt]sx?$/.test(e.name) && !/\.(?:test|spec|d)\.[jt]sx?$/.test(e.name) && !/\.term\.[jt]sx?$/.test(e.name)) out.push(p);
    }
    return out.sort();
  }

  info(path: string, text?: string): FileInfo {
    const have = this.files.get(path);
    if (have && text === undefined) return have;
    if (text !== undefined) {
      this.names.clear();
      this.noCss.clear();
    }
    const body = text ?? (existsSync(path) ? readFileSync(path, 'utf8') : '');
    const kind = path.endsWith('.tsx') ? ts.ScriptKind.TSX : path.endsWith('.jsx') ? ts.ScriptKind.JSX : path.endsWith('.js') ? ts.ScriptKind.JS : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(path, body, ts.ScriptTarget.Latest, true, kind);
    const fi: FileInfo = { path, sf, css: new Map(), imports: new Map(), locals: new Map(), exports: new Map(), reexports: new Map(), stars: [], namespaces: new Map(), typeNamespaces: new Map() };
    this.files.set(path, fi);
    const visit = (n: ts.Node) => {
      if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
        const spec = n.moduleSpecifier.text;
        const c = n.importClause;
        if (c?.isTypeOnly && c.namedBindings && ts.isNamespaceImport(c.namedBindings)) fi.typeNamespaces.set(c.namedBindings.name.text, spec);
        if (c && !c.isTypeOnly) {
          if (c.name) {
            if (spec.endsWith('.module.css')) {
              const r = resolveSpec(spec, path);
              if (r) fi.css.set(c.name.text, relOf(r));
            } else fi.imports.set(c.name.text, { spec, name: 'default' });
          }
          const nb = c.namedBindings;
          if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) if (!e.isTypeOnly) fi.imports.set(e.name.text, { spec, name: (e.propertyName ?? e.name).text });
          if (nb && ts.isNamespaceImport(nb)) fi.namespaces.set(nb.name.text, spec);
        }
      } else if (ts.isExportDeclaration(n) && !n.isTypeOnly) {
        const spec = n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier) ? n.moduleSpecifier.text : null;
        if (n.exportClause && ts.isNamedExports(n.exportClause)) {
          for (const e of n.exportClause.elements) {
            const from = (e.propertyName ?? e.name).text;
            if (spec) fi.reexports.set(e.name.text, { spec, name: from });
            else fi.exports.set(e.name.text, from);
          }
        } else if (spec && !n.exportClause) fi.stars.push(spec);
      } else if (ts.isExportAssignment(n) && ts.isIdentifier(n.expression)) fi.exports.set('default', n.expression.text);
      // `export default () => …` (or any other value): a binding of its own, `default`
      else if (ts.isExportAssignment(n) && !n.isExportEquals) {
        fi.locals.set('default', [...(fi.locals.get('default') ?? []), n]);
        fi.exports.set('default', 'default');
      }
      if (isBindingDecl(n) || (ts.isFunctionDeclaration(n) && !n.name)) {
        const name = declName(n);
        fi.locals.set(name, [...(fi.locals.get(name) ?? []), n]);
        const mods = ts.canHaveModifiers(n) ? (ts.getModifiers(n) ?? []) : [];
        const stmt = ts.isVariableDeclaration(n) ? n.parent.parent : null;
        const exported = mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) || (stmt !== null && ts.isVariableStatement(stmt) && (ts.getModifiers(stmt) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
        if (exported) fi.exports.set(mods.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword) ? 'default' : name, name);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    return fi;
  }

  /** The binding an exported name of a file is, following re-exports. */
  exported(path: string, name: string, seen = new Set<string>()): Bind | null {
    const k = `${path}#${name}`;
    if (seen.has(k)) return null;
    seen.add(k);
    const fi = this.info(path);
    const local = fi.exports.get(name);
    if (local !== undefined) return fi.locals.has(local) ? `${path}#${local}` : this.named(fi, local, seen);
    const re = fi.reexports.get(name);
    if (re) {
      const to = resolveSpec(re.spec, path);
      return to ? this.exported(to, re.name, seen) : null;
    }
    for (const s of fi.stars) {
      const to = resolveSpec(s, path);
      const b = to ? this.exported(to, name, seen) : null;
      if (b) return b;
    }
    return null;
  }

  /** What a name in a file is: a binding of the file, an imported binding, or null (a parameter, a global, a package). */
  named(fi: FileInfo, name: string, seen?: Set<string>): Bind | null {
    if (fi.locals.has(name)) return `${fi.path}#${name}`;
    const im = fi.imports.get(name);
    if (!im) return null;
    // kept only when asked from the start: inside a chain of re-exports the answer depends on what the chain has seen
    let kept = seen ? undefined : this.names.get(fi);
    const have = kept?.get(name);
    if (have !== undefined) return have;
    const to = resolveSpec(im.spec, fi.path);
    const b = to ? this.exported(to, im.name, seen ?? new Set()) : null;
    if (!seen) {
      if (!kept) this.names.set(fi, (kept = new Map()));
      kept.set(name, b);
    }
    return b;
  }

  private packageOf(fi: FileInfo, name: string): { spec: string; name: string } | null {
    const im = fi.imports.get(name);
    return im && !resolveSpec(im.spec, fi.path) ? im : null;
  }

  private nodesOf(b: Bind): { fi: FileInfo; nodes: ts.Node[] } {
    const at = b.lastIndexOf('#');
    const fi = this.info(b.slice(0, at));
    return { fi, nodes: fi.locals.get(b.slice(at + 1)) ?? [] };
  }

  /** The css module a name of a file is: imported from it, or from a file that re-exports it (`export { default as
   *  scrollStyles } from './scroll.module.css'`, or a module it imports and exports under a name); cached in fi.css. */
  cssOf(fi: FileInfo, name: string): string | undefined {
    const have = fi.css.get(name);
    if (have !== undefined) return have;
    const im = fi.imports.get(name);
    if (!im || this.noCss.get(fi)?.has(name)) return undefined;
    const to = resolveSpec(im.spec, fi.path);
    const hit = to ? this.cssExport(to, im.name, new Set()) : undefined;
    if (hit !== undefined) fi.css.set(name, hit);
    else {
      const none = this.noCss.get(fi) ?? new Set<string>();
      none.add(name);
      this.noCss.set(fi, none);
    }
    return hit;
  }
  private cssExport(path: string, name: string, seen: Set<string>): string | undefined {
    const k = `${path}#${name}`;
    if (seen.has(k) || !/\.[jt]sx?$/.test(path)) return undefined;
    seen.add(k);
    const fi = this.info(path);
    const local = fi.exports.get(name);
    if (local !== undefined) return fi.css.get(local) ?? (fi.imports.has(local) ? this.cssOf(fi, local) : undefined);
    const re = fi.reexports.get(name);
    if (re) {
      if (re.spec.endsWith('.module.css') && re.name === 'default') {
        const r = resolveSpec(re.spec, path);
        return r ? relOf(r) : undefined;
      }
      const to = resolveSpec(re.spec, path);
      return to ? this.cssExport(to, re.name, seen) : undefined;
    }
    for (const s of fi.stars) {
      const to = resolveSpec(s, path);
      const hit = to ? this.cssExport(to, name, seen) : undefined;
      if (hit !== undefined) return hit;
    }
    return undefined;
  }

  /** The layer keys a css-module reference names (`s.row`; `s[x]` names every layer class of the module). */
  private cssKeys(fi: FileInfo, n: ts.Node): string[] | null {
    const pick = (obj: ts.Expression, cls: string | null): string[] | null => {
      if (!ts.isIdentifier(obj)) return null;
      const css = this.cssOf(fi, obj.text);
      if (css === undefined) return null;
      if (cls !== null) return this.layers.byKey.has(`${css} .${cls}`) ? [`${css} .${cls}`] : [];
      return [...this.layers.byKey.keys()].filter((k) => k.startsWith(`${css} .`));
    };
    if (ts.isPropertyAccessExpression(n)) return pick(n.expression, n.name.text);
    if (ts.isElementAccessExpression(n)) return pick(n.expression, ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : null);
    if (ts.isIdentifier(n) && this.cssOf(fi, n.text) !== undefined && !ts.isPropertyAccessExpression(n.parent) && !ts.isElementAccessExpression(n.parent) && StackCensus.isRef(n))
      return [...this.layers.byKey.keys()].filter((k) => k.startsWith(`${fi.css.get(n.text)} .`)); // the whole module object handed on
    return null;
  }

  /** Whether an identifier is a reference (not a property name, a declaration's name or a JSX attribute name). */
  private static isRef(id: ts.Identifier): boolean {
    const p = id.parent;
    if ((ts.isPropertyAccessExpression(p) && p.name === id) || (ts.isQualifiedName(p) && p.right === id)) return false;
    if ((ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p) || ts.isPropertySignature(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p)) && p.name === id) return false;
    if ((ts.isVariableDeclaration(p) || ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isParameter(p) || ts.isBindingElement(p) || ts.isClassDeclaration(p)) && p.name === id) return false;
    if (ts.isBindingElement(p) && p.propertyName === id) return false;
    if (ts.isJsxAttribute(p) || ts.isImportSpecifier(p) || ts.isExportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p)) return false;
    if (ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p) || ts.isJsxClosingElement(p)) return false;
    if (ts.isTypeReferenceNode(p) || ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p)) return false;
    return true;
  }

  /** The binding a function is the value of: a function declaration, a variable's initializer (directly or wrapped
   *  in a call: memo, forwardRef, useCallback). */
  private static ownerOf(f: ts.Node): ts.Node | null {
    if (ts.isFunctionDeclaration(f)) return f;
    let p = f.parent;
    while (p && (ts.isCallExpression(p) || ts.isParenthesizedExpression(p) || ts.isAsExpression(p))) p = p.parent;
    return p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name) ? p : null;
  }

  /** The prop of the enclosing component a value leaf reads: a component's own param (`props.title`, `{ title }`:
   *  `title`; the whole props or a rest: `*`), a helper's param (`#arg<n>`), a callback's param (the prop the array or
   *  object it walks comes from), a variable destructured from one of those; null for a global. Anything else: `*`. */
  private leafProp(id: ts.Identifier, depth = 0): string | null {
    if (depth > 8) return '*';
    if (GLOBALS.has(id.text)) return null;
    for (let p: ts.Node | undefined = id.parent; p; p = p.parent) {
      if (ts.isFunctionLike(p)) {
        const params = (p as ts.SignatureDeclaration).parameters;
        for (let i = 0; i < params.length; i++) {
          const prm = params[i]!;
          const el = StackCensus.declares(prm.name, id.text);
          if (!el) continue;
          const owner = StackCensus.ownerOf(p);
          const ownerName = owner ? declName(owner) : null;
          if (ownerName !== null && /^[A-Z]/.test(ownerName)) {
            if (el === true) return ts.isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent.name.text : '*';
            if (!el.dotDotDotToken) return (el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName : (el.name as ts.Identifier)).text;
            // a rest of the props: every prop but the ones named beside it (`*!children,title`)
            const named = ts.isObjectBindingPattern(prm.name) ? prm.name.elements.filter((e) => !e.dotDotDotToken).map((e) => ((e.propertyName && ts.isIdentifier(e.propertyName) ? e.propertyName : e.name) as ts.Identifier).text) : [];
            return named.length ? `*!${named.join(',')}` : '*';
          }
          if (ownerName !== null) return `#arg${i}`;
          // a callback: the prop the walked value comes from (items.map((x) => ...))
          const call = p.parent;
          if (call && ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression)) {
            let root: ts.Expression = call.expression.expression;
            while (ts.isPropertyAccessExpression(root) || ts.isElementAccessExpression(root) || ts.isCallExpression(root) || ts.isNonNullExpression(root) || ts.isParenthesizedExpression(root))
              root = ts.isCallExpression(root) ? root.expression : (root as ts.PropertyAccessExpression).expression;
            if (ts.isIdentifier(root)) return this.leafProp(root, depth + 1) ?? '*';
          }
          return '*';
        }
      }
      if (ts.isBlock(p) || ts.isSourceFile(p)) {
        const d = scopeOf(p).parts.get(id.text);
        if (d) {
          // destructured: what its initializer reads (`const { title } = props` reads the prop title)
          const init = d.initializer;
          if (!init) return '*';
          if (ts.isIdentifier(init)) {
            const el = StackCensus.declares(d.name, id.text);
            const base = this.leafProp(init, depth + 1);
            if (base === '*' && el && el !== true && !el.dotDotDotToken && ts.isObjectBindingPattern(d.name)) return (el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName : (el.name as ts.Identifier)).text;
            return base ?? '*';
          }
          const props = new Set<string>();
          this.leaves(init, (x) => props.add(x));
          if (!props.size) return null;
          return props.size === 1 ? [...props][0]! : '*';
        }
      }
    }
    return '*';
  }

  /** Whether a binding name (an identifier or a pattern) declares `name`: true for the identifier itself, else the
   *  pattern element that does. */
  private static declares(n: ts.BindingName, name: string): true | ts.BindingElement | null {
    if (ts.isIdentifier(n)) return n.text === name ? true : null;
    for (const e of n.elements) {
      if (ts.isOmittedExpression(e)) continue;
      if (ts.isIdentifier(e.name)) {
        if (e.name.text === name) return e;
      } else {
        const inner = StackCensus.declares(e.name, name);
        if (inner) return inner === true ? e : inner;
      }
    }
    return null;
  }

  /** The props an expression's untraced leaves read (identifiers that are no binding, no package, no global). */
  private leaves(e: ts.Node, on: (prop: string) => void): void {
    if (isJsx(e) || ts.isTypeNode(e)) return;
    if (ts.isIdentifier(e) && StackCensus.isRef(e)) {
      const fi = this.files.get(e.getSourceFile().fileName)!;
      if (fi && (this.named(fi, e.text) || fi.css.has(e.text) || this.packageOf(fi, e.text))) return;
      const p = this.leafProp(e);
      if (p !== null) on(p);
      return;
    }
    ts.forEachChild(e, (c) => this.leaves(c, on));
  }

  /** A namespace member (`K.Button` of `import * as K`): the binding it names, `pkg` for a package's, or null where
   *  `n` is no namespace member. */
  private nsMember(fi: FileInfo, n: ts.Node): Bind | 'pkg' | null {
    if (!ts.isPropertyAccessExpression(n) || !ts.isIdentifier(n.expression)) return null;
    const spec = fi.namespaces.get(n.expression.text);
    if (spec === undefined) return null;
    const to = resolveSpec(spec, fi.path);
    return to ? (this.exported(to, n.name.text) ?? 'pkg') : 'pkg';
  }
  private argsOf(n: ts.Node): readonly (readonly string[])[] | null {
    const call = n.parent;
    return ts.isCallExpression(call) && call.expression === n ? call.arguments.map((a) => { const s = new Set<string>(); this.leaves(a, (x) => s.add(x)); return [...s]; }) : null;
  }

  /** Walks an expression's references, skipping nested JSX elements (they are elements of their own). */
  private scan(n: ts.Node, fi: FileInfo, on: { css: (keys: string[]) => void; bind: (b: Bind, args: readonly (readonly string[])[] | null) => void; leaf: (prop: string) => void }): void {
    if (isJsx(n) || ts.isTypeNode(n)) return;
    const keys = this.cssKeys(fi, n);
    if (keys) {
      on.css(keys);
      return;
    }
    const ns = this.nsMember(fi, n);
    if (ns !== null) {
      if (ns !== 'pkg') on.bind(ns, this.argsOf(n));
      return;
    }
    if (ts.isIdentifier(n) && StackCensus.isRef(n)) {
      const b = this.named(fi, n.text);
      if (b) {
        const call = n.parent;
        const args = ts.isCallExpression(call) && call.expression === n ? call.arguments.map((a) => { const s = new Set<string>(); this.leaves(a, (x) => s.add(x)); return [...s]; }) : null;
        on.bind(b, args);
      } else if (!fi.css.has(n.text) && !this.packageOf(fi, n.text)) {
        const p = this.leafProp(n);
        if (p !== null) on.leaf(p);
      }
      return;
    }
    ts.forEachChild(n, (c) => this.scan(c, fi, on));
  }

  /** Walks only the positions of an expression whose value can be what it yields (a branch of `?:`, an operand of
   *  `||` / `??`, the right of `&&`, an array element, a property value, a called helper, a callback's returns, the
   *  object a property is read from): what a value reads to decide (a condition, a comparison, a count) draws
   *  nothing. JSX elements are skipped (they are elements of their own). */
  private valueScan(n: ts.Node, fi: FileInfo, on: { bind: (b: Bind, args: readonly (readonly string[])[] | null, at: ts.Node) => void; leaf: (prop: string) => void }): void {
    if (isJsx(n) || ts.isTypeNode(n)) return;
    const go = (c: ts.Node | undefined) => c && this.valueScan(c, fi, on);
    const ns = this.nsMember(fi, n);
    if (ns !== null) {
      if (ns !== 'pkg') on.bind(ns, this.argsOf(n), n);
      return;
    }
    if (ts.isIdentifier(n)) {
      if (!StackCensus.isRef(n) || fi.css.has(n.text) || this.packageOf(fi, n.text)) return;
      const b = this.named(fi, n.text);
      const call = n.parent;
      const args = ts.isCallExpression(call) && call.expression === n ? call.arguments.map((a) => { const s = new Set<string>(); this.leaves(a, (x) => s.add(x)); return [...s]; }) : null;
      if (b) on.bind(b, args, n);
      else {
        const p = this.leafProp(n);
        if (p !== null) on.leaf(p);
      }
      return;
    }
    if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) || ts.isSatisfiesExpression(n) || ts.isTypeAssertionExpression(n) || ts.isAwaitExpression(n) || ts.isSpreadElement(n) || ts.isSpreadAssignment(n) || ts.isJsxExpression(n))
      return go((n as { expression?: ts.Node }).expression);
    if (ts.isConditionalExpression(n)) {
      go(n.whenTrue);
      go(n.whenFalse);
      return;
    }
    if (ts.isBinaryExpression(n)) {
      const k = n.operatorToken.kind;
      if (k === ts.SyntaxKind.BarBarToken || k === ts.SyntaxKind.QuestionQuestionToken) {
        go(n.left);
        go(n.right);
      } else if (k === ts.SyntaxKind.AmpersandAmpersandToken || k === ts.SyntaxKind.CommaToken || k === ts.SyntaxKind.EqualsToken) go(n.right);
      return;
    }
    if (ts.isArrayLiteralExpression(n)) return n.elements.forEach(go);
    if (ts.isObjectLiteralExpression(n)) {
      for (const p of n.properties) {
        if (ts.isPropertyAssignment(p)) go(p.initializer);
        else if (ts.isShorthandPropertyAssignment(p)) go(p.name);
        else if (ts.isSpreadAssignment(p)) go(p.expression);
        else if (ts.isMethodDeclaration(p)) returnsOf(p).forEach(go);
      }
      return;
    }
    if (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) {
      if (this.cssKeys(fi, n)) return;
      // `props.title` names its prop; `parts.head` reads what `parts` holds
      if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && !this.named(fi, n.expression.text)) {
        const p = this.leafProp(n.expression);
        if (p !== null) on.leaf(p);
        return;
      }
      return go(n.expression);
    }
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      go(n.expression);
      for (const a of n.arguments ?? []) {
        if (ts.isIdentifier(a) || ts.isPropertyAccessExpression(a) || ts.isElementAccessExpression(a)) go(a);
        else if (ts.isArrowFunction(a) || ts.isFunctionExpression(a)) returnsOf(a).forEach(go);
      }
      return;
    }
    if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return returnsOf(n).forEach(go);
  }

  /** The keys a binding carries that land on no element of its own (a class held in a variable, returned by a
   *  helper, set by a hook): every css reference of it outside JSX attributes, and those of the helpers and
   *  variables it reads there. */
  looseOf(b: Bind): Set<string> {
    const have = this.loose.get(b);
    if (have) return have;
    const out = new Set<string>();
    if (this.looseBusy.has(b)) return out;
    this.looseBusy.add(b);
    const { fi, nodes } = this.nodesOf(b);
    const walk = (n: ts.Node) => {
      if (ts.isJsxAttributes(n)) return;
      if (isBindingDecl(n) && !nodes.includes(n)) return; // a nested binding is its own
      const keys = this.cssKeys(fi, n);
      if (keys) {
        for (const k of keys) out.add(k);
        return;
      }
      const ns = this.nsMember(fi, n);
      if (ns !== null) {
        if (ns !== 'pkg' && !isComponentBind(ns)) for (const k of this.looseOf(ns)) out.add(k);
        return;
      }
      if (ts.isIdentifier(n) && StackCensus.isRef(n)) {
        const r = this.named(fi, n.text);
        if (r && r !== b && !isComponentBind(r)) for (const k of this.looseOf(r)) out.add(k);
      }
      ts.forEachChild(n, walk);
    };
    for (const n of nodes) walk(n);
    this.looseBusy.delete(b);
    this.loose.set(b, out);
    return out;
  }

  /** The top-level binding a node is in, or null. */
  private topOf(fi: FileInfo, n: ts.Node): Bind | null {
    let top: ts.Node | null = null;
    for (let p: ts.Node | undefined = n; p; p = p.parent) if (isBindingDecl(p) || (ts.isFunctionDeclaration(p) && !p.name) || ts.isExportAssignment(p)) top = p;
    return top ? `${fi.path}#${declName(top)}` : null;
  }

  /** Where code sets a layer key on an element (setAttribute / toggleAttribute of a layer attribute, `dataset.x =`,
   *  classList add / toggle / replace or `className =` of a layer class), traced back to the elements it can be: a
   *  ref's (`r.current`: the element of the same binding with `ref={r}`), a query's (`querySelector('[name…')`: every
   *  element with a `name` attribute), an id's (`getElementById(f(…))`: every element with `id={f(…)}`), or a
   *  parameter's (then every call of that function, through any chain). An element it cannot trace is in
   *  `imperativeUntraced`. */
  imperativeKeys(): Imperative {
    if (this.imperative) return this.imperative;
    const out: Imperative = { refs: new Map(), attrs: new Map(), ids: new Map(), refFns: new Map(), untraced: new Set() };
    const refFns = new Set<ts.Node>();
    const put = <K,>(m: Map<K, Set<string>>, k: K, ks: Iterable<string>) => {
      const s = m.get(k) ?? new Set<string>();
      for (const x of ks) s.add(x);
      m.set(k, s);
    };
    const params = new Map<ts.Node, Map<number, Set<string>>>();
    const queue: [ts.Node, number][] = [];
    const idGroups: (readonly string[])[] = [];
    const where = (fi: FileInfo, n: ts.Node) => `${relOf(fi.path)}:${fi.sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const land = (fi: FileInfo, e: ts.Node, at: ts.Node, ks: ReadonlySet<string>) => {
      if (ks.size === 0) return;
      const src = this.elementOf(fi, e, at);
      if (src.kind === 'ref') put(out.refs, `${this.topOf(fi, at)}|${src.name}`, ks);
      else if (src.kind === 'attr') put(out.attrs, src.name, ks);
      else if (src.kind === 'id') {
        put(out.ids, src.name, ks);
        idGroups.push([src.name]);
      } else if (src.kind === 'ids') {
        for (const x of src.names) put(out.ids, x, ks);
        // a guess wide enough (every string the name's declaration holds): one of them must be an element's
        idGroups.push(src.names);
      } else if (src.kind === 'many') {
        for (const x of src.attrs) put(out.attrs, x, ks);
        for (const x of src.ids) {
          put(out.ids, x, ks);
          idGroups.push([x]);
        }
      }
      else if (src.kind === 'param') {
        const m = params.get(src.fn) ?? new Map<number, Set<string>>();
        const s = m.get(src.index) ?? new Set<string>();
        const n = s.size;
        for (const k of ks) s.add(k);
        m.set(src.index, s);
        params.set(src.fn, m);
        if (s.size > n) queue.push([src.fn, src.index]);
      } else out.untraced.add(`${where(fi, at)} ${e.getText(fi.sf)}`);
    };
    const attrKeys = (name: string) => new Set(this.layers.attrs.has(`[${name}]`) ? [`[${name}]`] : []);
    const classKeys = (fi: FileInfo, e: ts.Node) => {
      const s = new Set<string>();
      this.scan(e, fi, { css: (ks) => ks.forEach((k) => s.add(k)), bind: (b) => this.looseOf(b).forEach((k) => s.add(k)), leaf: () => {} });
      return s;
    };
    const calls: { fi: FileInfo; call: ts.CallExpression; fn: ts.Node }[] = [];
    const named: { fi: FileInfo; on: ts.Expression; at: ts.Node; fn: ts.Node; index: number; text: string }[] = [];
    // a class its function is handed (mark(el, s.on)): what each caller hands it
    const namedCls: { fi: FileInfo; on: ts.Expression; at: ts.Node; fn: ts.Node; index: number; text: string }[] = [];
    // a name for a class held under another (`const k = c`, `c!`, `c as string`): the expression it holds, so a
    // parameter copied into a local is still that parameter
    const classSrc = (a: ts.Expression, at: ts.Node, depth = 0): ts.Expression => {
      const x = plain(a);
      if (depth > 10 || !ts.isIdentifier(x)) return x;
      const d = this.declIn(x.text, at);
      return d && ts.isVariableDeclaration(d) && ts.isIdentifier(d.name) && d.initializer && ts.isIdentifier(plain(d.initializer)) ? classSrc(d.initializer, d, depth + 1) : x;
    };
    const classLand = (fi: FileInfo, on: ts.Expression, at: ts.Node, args: readonly ts.Expression[]) => {
      const direct = new Set<string>();
      for (const a0 of args) {
        const a = classSrc(a0, at);
        const d = ts.isIdentifier(a) ? this.declIn(a.text, a) : null;
        if (d && ts.isParameter(d) && ts.isFunctionLike(d.parent)) namedCls.push({ fi, on, at, fn: d.parent, index: d.parent.parameters.indexOf(d), text: a.getText(fi.sf) });
        else for (const k of classKeys(fi, a)) direct.add(k);
      }
      land(fi, on, at, direct);
    };
    for (const fi of [...this.files.values()]) {
      const walk = (n: ts.Node) => {
        if (ts.isCallExpression(n)) {
          const fn = this.calleeOf(fi, n.expression, n);
          if (fn) calls.push({ fi, call: n, fn });
        }
        if (ts.isJsxAttribute(n) && n.name.getText(fi.sf) === 'ref' && n.initializer && ts.isJsxExpression(n.initializer)) {
          const f = this.refFnOf(fi, n.initializer.expression, n);
          if (f) refFns.add(f);
        }
        if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
          const m = n.expression.name.text;
          const a0 = n.arguments[0];
          const on = n.expression.expression;
          if ((m === 'setAttribute' || m === 'toggleAttribute') && a0) {
            const imported = ts.isIdentifier(a0) && !this.declIn(a0.text, n) ? this.named(fi, a0.text) : null;
            const d = ts.isIdentifier(a0) ? (this.declIn(a0.text, n) ?? (imported ? this.nodesOf(imported).nodes[0] : null)) : null;
            const name = ts.isStringLiteralLike(a0) ? a0 : d && ts.isVariableDeclaration(d) && d.initializer && ts.isStringLiteralLike(d.initializer) ? d.initializer : null;
            // setAttribute('class', …) sets the element's classes: traced as a class
            if (name && name.text.toLowerCase() === 'class') {
              if (m === 'setAttribute' && n.arguments[1]) classLand(fi, on, n, [n.arguments[1]]);
            } else if (name) land(fi, on, n, attrKeys(name.text));
            // a name its function is handed (restoreAttr(node, 'aria-disabled', …)): what each caller hands it
            else if (d && ts.isParameter(d) && ts.isFunctionLike(d.parent)) named.push({ fi, on, at: n, fn: d.parent, index: d.parent.parameters.indexOf(d), text: a0.getText(fi.sf) });
            else out.untraced.add(`${where(fi, n)} ${m}(${a0.getText(fi.sf)})`);
          }
          // toggle's second argument is its force flag, not a class
          if ((m === 'add' || m === 'toggle' || m === 'replace') && ts.isPropertyAccessExpression(on) && on.name.text === 'classList')
            classLand(fi, on.expression, n, m === 'toggle' ? n.arguments.slice(0, 1) : n.arguments);
        }
        const dataAttr = (key: string) => `data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left)) {
          const l = n.left;
          if (l.name.text === 'className') classLand(fi, l.expression, n, [n.right]);
          if (ts.isPropertyAccessExpression(l.expression) && l.expression.name.text === 'dataset') land(fi, l.expression.expression, n, attrKeys(dataAttr(l.name.text)));
        }
        // el.dataset['pOn'] = …: a written key is read as `.pOn`; one the census cannot read is untraced
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isElementAccessExpression(n.left) && ts.isPropertyAccessExpression(n.left.expression) && n.left.expression.name.text === 'dataset') {
          const k = n.left.argumentExpression;
          if (ts.isStringLiteralLike(k)) land(fi, n.left.expression.expression, n, attrKeys(dataAttr(k.text)));
          else out.untraced.add(`${where(fi, n)} dataset[${k.getText(fi.sf)}]`);
        }
        ts.forEachChild(n, walk);
      };
      walk(fi.sf);
    }
    // the calls of each function, in the order found (every call is known here)
    const byFn = new Map<ts.Node, typeof calls>();
    for (const c of calls) {
      const cs = byFn.get(c.fn);
      if (cs) cs.push(c);
      else byFn.set(c.fn, [c]);
    }
    const callsOf = (fn: ts.Node): typeof calls => byFn.get(fn) ?? [];
    for (const x of named) {
      const args = callsOf(x.fn).map((c) => c.call.arguments[x.index]);
      if (args.length && args.every((a) => a && ts.isStringLiteralLike(a))) land(x.fi, x.on, x.at, new Set(args.flatMap((a) => [...attrKeys((a as ts.StringLiteralLike).text)])));
      else out.untraced.add(`${where(x.fi, x.at)} setAttribute(${x.text})`);
    }
    // what a caller hands a class parameter, followed through every caller that hands on a parameter of its own
    // (mark(el, c) called as put(el, c) called as put(el, s.on)); `lost`: a chain no call reaches
    const classFrom = (fi: FileInfo, a0: ts.Expression, at: ts.Node, seen: Set<ts.Node>): { keys: Set<string>; lost: boolean } => {
      const a = classSrc(a0, at);
      const d = ts.isIdentifier(a) ? this.declIn(a.text, a) : null;
      if (!(d && ts.isParameter(d) && ts.isFunctionLike(d.parent))) return { keys: classKeys(fi, a), lost: false };
      const fn = d.parent;
      const index = fn.parameters.indexOf(d);
      const keys = new Set<string>();
      if (seen.has(fn)) return { keys, lost: false };
      seen.add(fn);
      const cs = callsOf(fn);
      let lost = cs.length === 0;
      for (const c of cs) {
        const arg = c.call.arguments[index];
        if (!arg) {
          lost = true;
          continue;
        }
        const r = classFrom(c.fi, arg, c.call, seen);
        for (const k of r.keys) keys.add(k);
        lost ||= r.lost;
      }
      return { keys, lost };
    };
    for (const x of namedCls) {
      const args = callsOf(x.fn).map((c) => ({ c, a: c.call.arguments[x.index] }));
      let lost = !args.length || args.some(({ a }) => !a);
      const keys = new Set<string>();
      for (const { c, a } of args) {
        if (!a) continue;
        const r = classFrom(c.fi, a, c.call, new Set([x.fn]));
        for (const k of r.keys) keys.add(k);
        lost ||= r.lost;
      }
      if (lost) out.untraced.add(`${where(x.fi, x.at)} class ${x.text}`);
      land(x.fi, x.on, x.at, keys);
    }
    while (queue.length) {
      const [fn, index] = queue.shift()!;
      const ks = params.get(fn)!.get(index)!;
      for (const c of callsOf(fn)) if (c.call.arguments[index]) land(c.fi, c.call.arguments[index], c.call, ks);
    }
    // an element handed to a function no call reaches: a callback ref (ref={(el) => …}) is that JSX element; any other
    // (a callback handed on, a function never called) is untraced
    for (const [fn, byIndex] of params) {
      // a callback ref's element gets its keys whether or not code also calls the function
      if (refFns.has(fn) && byIndex.has(0)) put(out.refFns, fn, byIndex.get(0)!);
      if (byFn.has(fn)) continue;
      for (const [index] of byIndex) {
        if (refFns.has(fn) && index === 0) continue;
        else {
          const sf = fn.getSourceFile();
          out.untraced.add(`${relOf(sf.fileName)}:${sf.getLineAndCharacterOfPosition(fn.getStart()).line + 1} parameter ${index} of a function no call reaches`);
        }
      }
    }
    // a target no element claims (a ref no `ref={…}` holds, an id no `id={…}` names, an attribute no element carries):
    // the keys set there would land nowhere, so it is untraced
    const claimedRefs = new Set<string>();
    const claimedAttrs = new Set<string>();
    const ownIds: (string | null)[] = [];
    for (const fi of [...this.files.values()]) {
      const walk = (n: ts.Node) => {
        if (ts.isJsxAttribute(n)) {
          const name = n.name.getText(fi.sf);
          claimedAttrs.add(name);
          const e = n.initializer && ts.isJsxExpression(n.initializer) ? n.initializer.expression : undefined;
          if (name === 'ref' && e) {
            const top = this.topOf(fi, n);
            if (ts.isIdentifier(e)) claimedRefs.add(`${top}|${e.text}`);
            const f = this.refFnOf(fi, e, n);
            if (f) for (const x of StackCensus.refsSetBy(f)) claimedRefs.add(`${top}|${x}`);
          }
          if (name === 'id') ownIds.push(this.idOf(e ?? n.initializer ?? n, n));
        }
        ts.forEachChild(n, walk);
      };
      walk(fi.sf);
    }
    for (const k of out.refs.keys()) if (!claimedRefs.has(k)) out.untraced.add(`ref ${relOf(k)} on no element`);
    for (const k of out.attrs.keys()) if (!claimedAttrs.has(k)) out.untraced.add(`[${k}] on no element`);
    for (const g of idGroups) if (!g.some((k) => ownIds.some((own) => StackCensus.idHit(own, k)))) out.untraced.add(`id ${g.join(' | ')} on no element`);
    this.imperative = out;
    return out;
  }

  /** The refs a callback ref stores its element in (`(el) => { r.current = el; }`): each `r`. */
  private static refsSetBy(fn: ts.Node): string[] {
    if (!ts.isFunctionLike(fn) || !('body' in fn) || !fn.body) return [];
    const p0 = fn.parameters[0];
    if (!p0 || !ts.isIdentifier(p0.name)) return [];
    const el = p0.name.text;
    const out: string[] = [];
    const walk = (n: ts.Node) => {
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left) && n.left.name.text === 'current' && ts.isIdentifier(n.left.expression)) {
        const r = plain(n.right);
        if (ts.isIdentifier(r) && r.text === el) out.push(n.left.expression.text);
      }
      ts.forEachChild(n, walk);
    };
    walk(fn.body);
    return out;
  }
  /** An element id an expression names (idKey), a name for a string followed to it (`const k = 'usage'`: `t:usage`). */
  private idOf(e: ts.Node, at: ts.Node): string | null {
    const x = ts.isJsxExpression(e) && e.expression ? plain(e.expression) : ts.isExpression(e) ? plain(e) : e;
    if (ts.isIdentifier(x)) {
      const d = this.declIn(x.text, at);
      if (d && ts.isVariableDeclaration(d) && d.initializer && ts.isStringLiteralLike(plain(d.initializer))) return `t:${(plain(d.initializer) as ts.StringLiteralLike).text}`;
    }
    return StackCensus.idKey(x);
  }
  /** Whether an element's own id (`own`) is one code finds it by (`id`): the same, or a template's head it starts with. */
  private static idHit(own: string | null, id: string): boolean {
    return own === id || (id.startsWith('p:') && own !== null && /^[pt]:/.test(own) && own.slice(2).startsWith(id.slice(2)));
  }
  /** The function a JSX `ref={…}` hands its element to (a callback ref: inline, or a function it names), or null. */
  private refFnOf(fi: FileInfo, e: ts.Expression | undefined, at: ts.Node): ts.Node | null {
    if (!e) return null;
    if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) return e;
    return ts.isIdentifier(e) ? this.calleeOf(fi, e, at) : null;
  }

  /** The declaration `name` refers to at `at`: a parameter or a declaration of an enclosing block or function. */
  private declIn(name: string, at: ts.Node): ts.Node | null {
    for (let p: ts.Node | undefined = at.parent; p; p = p.parent) {
      if (!(ts.isFunctionLike(p) || ts.isBlock(p) || ts.isSourceFile(p) || ts.isModuleBlock(p))) continue;
      const d = scopeOf(p).plain.get(name);
      if (d) return d;
    }
    return null;
  }
  private static fnOf(d: ts.Node | undefined): ts.Node | null {
    if (!d) return null;
    if (ts.isFunctionDeclaration(d)) return d;
    if (ts.isVariableDeclaration(d) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) return d.initializer;
    return null;
  }
  /** The function a call calls, where the census can read it (a local or imported binding, a namespace member). */
  private calleeOf(fi: FileInfo, e: ts.Expression, at: ts.Node): ts.Node | null {
    if (ts.isIdentifier(e)) {
      const local = this.declIn(e.text, at);
      if (local) return StackCensus.fnOf(local);
      const b = this.named(fi, e.text);
      return b ? StackCensus.fnOf(this.nodesOf(b).nodes[0]) : null;
    }
    const ns = this.nsMember(fi, e);
    return ns && ns !== 'pkg' ? StackCensus.fnOf(this.nodesOf(ns).nodes[0]) : null;
  }
  /** An element id an expression names: `f:<name>` for `f(…)`, `p:<head>` for a template, `t:<text>` for a string. */
  private static idKey(e: ts.Node): string | null {
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression)) return `f:${e.expression.text}`;
    if (ts.isTemplateExpression(e) && e.head.text) return `p:${e.head.text}`;
    if (ts.isStringLiteralLike(e)) return `t:${e.text}`;
    return null;
  }
  /** The element an expression is, as far as the census can trace it. */
  private elementOf(fi: FileInfo, e: ts.Node, at: ts.Node, seen = new Set<ts.Node>()): ElementSource {
    if (seen.has(e)) return { kind: 'unknown' };
    seen.add(e);
    while (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAsExpression(e) || ts.isTypeAssertionExpression(e)) e = e.expression;
    if (ts.isPropertyAccessExpression(e) && e.name.text === 'current' && ts.isIdentifier(e.expression)) return { kind: 'ref', name: e.expression.text };
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
      const m = e.expression.name.text;
      const a0 = e.arguments[0];
      const text = a0 && (ts.isStringLiteralLike(a0) ? a0.text : ts.isTemplateExpression(a0) ? a0.head.text : null);
      // a list of selectors (`[a], [b]`, `[a], #x`): every alternative is one the element can be
      if ((m === 'querySelector' || m === 'closest') && a0 && ts.isStringLiteralLike(a0) && a0.text.includes(',')) {
        const alts = a0.text.split(',').map((x) => x.trim());
        const attrs: string[] = [];
        const ids: string[] = [];
        for (const x of alts) {
          const at_ = /^\[([\w-]+)/.exec(x);
          if (at_) attrs.push(at_[1]!);
          else if (/^#[\w-]+$/.test(x)) ids.push(`t:${x.slice(1)}`);
          else return { kind: 'unknown' };
        }
        return { kind: 'many', attrs, ids };
      }
      const attr = text ? /^\[([\w-]+)/.exec(text) : null;
      if ((m === 'querySelector' || m === 'closest') && attr) return { kind: 'attr', name: attr[1]! };
      if ((m === 'querySelector' || m === 'closest') && a0 && ts.isStringLiteralLike(a0) && /^#[\w-]+$/.test(a0.text)) return { kind: 'id', name: `t:${a0.text.slice(1)}` };
      // `#${x}`: every string x's declaration holds (a guess wide enough: its conditions' strings too)
      if ((m === 'querySelector' || m === 'closest') && a0 && ts.isTemplateExpression(a0) && a0.head.text === '#' && a0.templateSpans.length === 1 && a0.templateSpans[0]!.literal.text === '' && ts.isIdentifier(a0.templateSpans[0]!.expression)) {
        const d = this.declIn(a0.templateSpans[0]!.expression.text, e);
        const texts = new Set<string>();
        const collect = (x: ts.Node) => {
          if (ts.isStringLiteralLike(x)) texts.add(x.text);
          ts.forEachChild(x, collect);
        };
        if (d && ts.isVariableDeclaration(d) && d.initializer) collect(d.initializer);
        if (texts.size) return { kind: 'ids', names: [...texts].map((t) => `t:${t}`) };
      }
      if (m === 'getElementById' && a0) {
        const id = this.idOf(a0, e);
        if (id) return { kind: 'id', name: id };
      }
      return { kind: 'unknown' };
    }
    // a call of a function that returns one element (sectionEl): that element
    if (ts.isCallExpression(e)) {
      const fn = this.calleeOf(fi, e.expression, at);
      const rs = fn ? returnsOf(fn as ts.FunctionLikeDeclaration) : [];
      if (rs.length === 1) {
        const r = this.elementOf(fi, rs[0]!, rs[0]!, seen);
        if (r.kind !== 'param' && r.kind !== 'ref') return r;
      }
      return { kind: 'unknown' };
    }
    if (ts.isIdentifier(e)) {
      const d = this.declIn(e.text, at);
      if (d && ts.isParameter(d) && ts.isFunctionLike(d.parent)) return { kind: 'param', fn: d.parent, index: d.parent.parameters.indexOf(d) };
      if (d && ts.isVariableDeclaration(d) && d.initializer) return this.elementOf(fi, d.initializer, d, seen);
    }
    return { kind: 'unknown' };
  }

  /** Every text in code (a string or a template's text) that names one of `tokens`: `<file>:<line> <token>`. */
  tokenStrings(tokens: readonly string[]): string[] {
    const out: string[] = [];
    const set = new Set(tokens);
    for (const fi of this.files.values()) {
      const walk = (n: ts.Node) => {
        if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n))
          for (const m of n.text.matchAll(/--[\w-]+/g)) if (set.has(m[0])) out.push(`${relOf(fi.path)}:${fi.sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${m[0]}`);
        ts.forEachChild(n, walk);
      };
      walk(fi.sf);
    }
    return out.sort();
  }

  /** Where an imported name comes from in a package, following the Hub's own re-exports (`portal` of
   *  pages/ai/parts/portal.ts is react-dom's createPortal), or null for one of the Hub's own bindings. */
  private origin(fi: FileInfo, name: string, seen = new Set<string>()): { spec: string; name: string } | null {
    const im = fi.imports.get(name);
    if (!im) return null;
    const to = resolveSpec(im.spec, fi.path);
    if (!to) return im;
    const k = `${to}#${im.name}`;
    if (seen.has(k)) return null;
    seen.add(k);
    const re = this.info(to).reexports.get(im.name);
    if (!re) return null;
    return resolveSpec(re.spec, to) ? null : re;
  }

  /** Every react-dom createPortal call: `<file> <target>`. Its content is read where it is written (an over-read of
   *  the layers there); what the target sits on is the census test's PORTAL_TARGETS. */
  portalCalls(): string[] {
    const out: string[] = [];
    for (const fi of this.files.values()) {
      const walk = (n: ts.Node) => {
        if (ts.isCallExpression(n)) {
          const e = n.expression;
          // createPortal named, through a namespace (`import * as ReactDOM`) or the default export (`import ReactDOM`)
          const dom = (x: ts.Identifier) => fi.namespaces.get(x.text) === 'react-dom' || (fi.imports.get(x.text)?.spec === 'react-dom' && fi.imports.get(x.text)?.name === 'default');
          const o = ts.isIdentifier(e) ? this.origin(fi, e.text) : ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && dom(e.expression) ? { spec: 'react-dom', name: e.name.text } : null;
          if (o && o.spec === 'react-dom' && o.name === 'createPortal') out.push(`${relOf(fi.path)} ${n.arguments[1]?.getText(fi.sf) ?? '?'}`);
        }
        ts.forEachChild(n, walk);
      };
      walk(fi.sf);
    }
    return out.sort();
  }

  /** Every inline style whose background, or a custom property a stylesheet's background reads (`bgVars`), the
   *  census cannot read as naming none of `washes`: `<file>:<line> <what>`. A style read from a parameter (a prop
   *  handed on) is the caller's, read where the caller writes it. */
  inlineStyles(washes: readonly string[], bgVars: ReadonlySet<string>): string[] {
    const out: string[] = [];
    const wash = new Set(washes);
    const textNames = (t: string) => [...t.matchAll(/--[\w-]+/g)].map((m) => m[0]);
    for (const fi of this.files.values()) {
      const at = (n: ts.Node) => `${relOf(fi.path)}:${fi.sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      // a value names no wash: a literal or a template whose names (and each name a template's text ends in, a prefix)
      // match none
      const clean = (v: ts.Expression): boolean => {
        while (ts.isParenthesizedExpression(v) || ts.isAsExpression(v)) v = v.expression;
        if (ts.isNumericLiteral(v) || v.kind === ts.SyntaxKind.UndefinedKeyword || (ts.isIdentifier(v) && v.text === 'undefined')) return true;
        if (ts.isStringLiteralLike(v)) return textNames(v.text).every((x) => !wash.has(x));
        if (ts.isTemplateExpression(v)) {
          const parts = [v.head.text, ...v.templateSpans.map((s) => s.literal.text)];
          // a value put in must itself name no wash (`var(${tone})`, `${bg}`), but a number with its unit (`${pct}%`),
          // a picture's address (`url(${src})`) or the end of a name whose start no wash has (`var(--hx-r-${c})`: the
          // tail check below)
          const named = v.templateSpans.every((s, i) => clean(s.expression) || (!/var\(\s*$/i.test(parts[i]!) && (/url\(\s*['"]?$/i.test(parts[i]!) || /--[\w-]+$/.test(parts[i]!) || /^(?:%|px|r?em|deg|turn|ms|s|v[hw]|fr|ch|ex)\b|^%/.test(parts[i + 1]!))));
          return named && parts.every((p) => {
            const tail = /(--[\w-]*)$/.exec(p);
            return textNames(p).every((x) => !wash.has(x)) && (!tail || ![...wash].some((w) => w.startsWith(tail[1]!)));
          });
        }
        if (ts.isConditionalExpression(v)) return clean(v.whenTrue) && clean(v.whenFalse);
        return false;
      };
      const keyOf = (p: ts.ObjectLiteralElementLike): string | null => {
        const name = p.name;
        if (!name) return null;
        if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return name.text;
        if (ts.isComputedPropertyName(name)) {
          let e = name.expression;
          while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) e = e.expression;
          return ts.isStringLiteralLike(e) ? e.text : '?';
        }
        return null;
      };
      const judged = (k: string) => k === '?' || /^background/i.test(k) || (k.startsWith('--') && bgVars.has(k));
      const style = (e: ts.Expression, site: ts.Node, seen: Set<ts.Node>): void => {
        while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression(e)) e = e.expression;
        if (seen.has(e)) return;
        seen.add(e);
        if (e.kind === ts.SyntaxKind.UndefinedKeyword || e.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(e) && e.text === 'undefined')) return;
        if (ts.isConditionalExpression(e)) return [e.whenTrue, e.whenFalse].forEach((x) => style(x, site, seen));
        // `a && b` yields b (or a falsy a); `a || b` and `a ?? b` yield either operand
        if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return style(e.right, site, seen);
        if (ts.isBinaryExpression(e) && (e.operatorToken.kind === ts.SyntaxKind.BarBarToken || e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) return [e.left, e.right].forEach((x) => style(x, site, seen));
        if (ts.isObjectLiteralExpression(e)) {
          for (const p of e.properties) {
            if (ts.isSpreadAssignment(p)) style(p.expression, site, seen);
            else if (ts.isPropertyAssignment(p)) {
              const k = keyOf(p);
              if (k !== null && judged(k) && !clean(p.initializer)) out.push(`${at(site)} ${k}: ${p.initializer.getText()}`);
            } else if (ts.isShorthandPropertyAssignment(p) && judged(p.name.text)) out.push(`${at(site)} ${p.name.text}`);
          }
          return;
        }
        if (ts.isIdentifier(e)) {
          const d = this.declIn(e.text, e);
          if (d && ts.isParameter(d)) return;
          if (d && ts.isVariableDeclaration(d) && d.initializer) return style(d.initializer, site, seen);
          // a prop handed on (`{ style }` of a component's props): the caller's
          const p = this.leafProp(e);
          if (p !== null && !ARG.test(p)) return;
        }
        // a prop handed on (p.style, props.style): the caller's
        if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression)) {
          const d = this.declIn(e.expression.text, e);
          if (d && ts.isParameter(d) && e.name.text === 'style') return;
        }
        // a member of what a function returns (pressClasses(state).headStyle): that member of each returned object
        if (ts.isPropertyAccessExpression(e) && ts.isCallExpression(plain(e.expression))) {
          const call = plain(e.expression) as ts.CallExpression;
          const fn = this.calleeOf(fi, call.expression, call);
          const rs = fn && ts.isFunctionLike(fn) ? returnsOf(fn as ts.FunctionLikeDeclaration).map((r) => plain(r as ts.Expression)) : [];
          if (rs.length && rs.every((r) => ts.isObjectLiteralExpression(r))) {
            for (const r of rs as ts.ObjectLiteralExpression[])
              for (const q of r.properties) if (ts.isPropertyAssignment(q) && keyOf(q) === e.name.text) style(q.initializer, site, seen);
            return;
          }
        }
        if (ts.isCallExpression(e)) {
          const fn = this.calleeOf(fi, e.expression, e);
          // what a function returns (one with no body it can read, a declared one, returns nothing it can judge)
          const rs = fn && ts.isFunctionLike(fn) ? returnsOf(fn as ts.FunctionLikeDeclaration) : [];
          if (rs.length) {
            for (const r of rs) style(r as ts.Expression, site, seen);
            return;
          }
        }
        out.push(`${at(site)} style ${e.getText()}`);
      };
      const walk = (n: ts.Node) => {
        if (ts.isJsxAttribute(n) && n.name.getText(fi.sf) === 'style' && n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression) style(n.initializer.expression, n, new Set());
        // a style handed in a spread (`{...{ style: … }}`, `{...attrs}` with attrs an object that holds one)
        if (ts.isJsxSpreadAttribute(n)) {
          // through a name, either branch of a choice, the right of `&&`, either side of `||` / `??`, and an object
          // spread inside the object
          const seen = new Set<ts.Node>();
          const spread = (x: ts.Expression): void => {
            let o: ts.Expression = plain(x);
            if (seen.has(o)) return;
            seen.add(o);
            if (ts.isIdentifier(o)) {
              const d = this.declIn(o.text, n);
              if (d && ts.isVariableDeclaration(d) && d.initializer) o = plain(d.initializer);
            }
            if (ts.isConditionalExpression(o)) return [o.whenTrue, o.whenFalse].forEach(spread);
            if (ts.isBinaryExpression(o) && o.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return spread(o.right);
            if (ts.isBinaryExpression(o) && (o.operatorToken.kind === ts.SyntaxKind.BarBarToken || o.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) return [o.left, o.right].forEach(spread);
            if (ts.isObjectLiteralExpression(o))
              for (const p of o.properties) {
                if (ts.isSpreadAssignment(p)) spread(p.expression);
                else if (ts.isPropertyAssignment(p) && keyOf(p) === 'style') style(p.initializer, n, new Set());
                else if (ts.isShorthandPropertyAssignment(p) && p.name.text === 'style') style(p.name, n, new Set());
              }
          };
          spread(n.expression);
        }
        // a style property set from code (el.style.background = …, el.style.setProperty('--x', …))
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left) && ts.isPropertyAccessExpression(n.left.expression) && n.left.expression.name.text === 'style' && judged(n.left.name.text) && !clean(n.right)) out.push(`${at(n)} style.${n.left.name.text}`);
        if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'setProperty' && ts.isPropertyAccessExpression(n.expression.expression) && n.expression.expression.name.text === 'style') {
          const [k, v] = n.arguments;
          const key = k && ts.isStringLiteralLike(k) ? k.text : '?';
          if (judged(key) && !(v && clean(v))) out.push(`${at(n)} setProperty(${k?.getText(fi.sf) ?? ''})`);
        }
        ts.forEachChild(n, walk);
      };
      walk(fi.sf);
    }
    return out.sort();
  }

  private tagOf(fi: FileInfo, tag: ts.JsxTagNameExpression, seen = new Set<string>()): Tag {
    if (ts.isIdentifier(tag)) {
      if (/^[a-z]/.test(tag.text)) return { kind: 'intrinsic' };
      const pkg = this.packageOf(fi, tag.text);
      if (pkg) return pkg.spec === 'react-aria-components' && PORTALS.has(pkg.name) ? { kind: 'portal' } : { kind: 'opaque' };
      // another name for a tag (`const W = Frame`, Frame a prop or a component): the tag it names
      const local = this.declIn(tag.text, tag);
      const init = local && ts.isVariableDeclaration(local) && ts.isIdentifier(local.name) && local.initializer ? plain(local.initializer) : null;
      if (init && ts.isIdentifier(init) && init.text !== tag.text && !seen.has(tag.text)) return this.tagOf(fi, init, new Set([...seen, tag.text]));
      // a member of the props (`const F = props.Frame`): the tag that member is
      if (init && ts.isPropertyAccessExpression(init) && ts.isIdentifier(init.expression) && !seen.has(tag.text)) return this.tagOf(fi, init as ts.JsxTagNamePropertyAccess, new Set([...seen, tag.text]));
      const b = this.named(fi, tag.text);
      // a context used as a tag (`<Size value={20}>`) is its provider: it draws no element of its own
      if (b && this.isContext(b)) return { kind: 'opaque' };
      // a component loaded lazily: the one it loads (unread where the census cannot follow the load); held in a name of
      // the function that draws it (`const Panel = lazyPanel()`) too, where it is a const (a `let` may hold another later)
      const held = init ? this.lazyValue(fi, init) : b ? this.lazyOf(b) : undefined;
      const lz = held && init && local && !(ts.getCombinedNodeFlags(local) & ts.NodeFlags.Const) ? null : held;
      if (lz !== undefined) return lz ? { kind: 'component', bind: lz } : this.unread(fi, tag);
      // an element tag held as a string (`const H = \`h${level}\``, `const Tag = inline ? 'span' : 'p'`): an element
      if (b && this.stringTag(b)) return { kind: 'intrinsic' };
      if (b) return this.readable(b) ? { kind: 'component', bind: b } : this.unread(fi, tag);
      // an element tag a caller picks (`as: Tag = 'div'`): an element
      if (StackCensus.stringDefault(tag)) return { kind: 'intrinsic' };
      // a component handed in as a prop (`Line`, `item.Component`): what a caller hands in that prop is drawn here
      const p = this.leafProp(tag);
      if (p !== null && !ARG.test(p)) return { kind: 'prop', prop: p };
      return this.unread(fi, tag);
    }
    // a member of a module held in a variable (a lazily loaded `mod.AskPanel`): the export of that name of the one
    // module the file imports as a namespace (often `import type * as`) that has it
    if (ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.expression) && !fi.namespaces.has(tag.expression.text)) {
      const hits = [...new Set([...fi.namespaces.values(), ...fi.typeNamespaces.values()])].map((spec) => resolveSpec(spec, fi.path)).flatMap((to) => (to ? [this.exported(to, tag.name.text)] : [])).filter((x): x is Bind => x !== null);
      if (hits.length === 1) return { kind: 'component', bind: hits[0]! };
    }
    const ns = this.nsMember(fi, tag);
    if (ns !== null && ns !== 'pkg') return { kind: 'component', bind: ns };
    if (ns === 'pkg' && ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.expression)) {
      return fi.namespaces.get(tag.expression.text) === 'react-aria-components' && PORTALS.has(tag.name.text) ? { kind: 'portal' } : { kind: 'opaque' };
    }
    // a context's provider draws no element of its own: what it holds is drawn where it is
    if (ts.isPropertyAccessExpression(tag) && tag.name.text === 'Provider') return { kind: 'opaque' };
    // a component's prop read off its props (`props.Frame`): what a caller hands in that prop is drawn here
    if (ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.expression)) {
      const d = this.declIn(tag.expression.text, tag);
      const p = d && ts.isParameter(d) ? this.leafProp(tag.expression) : null;
      if (p !== null && p !== '*' && !ARG.test(p)) return { kind: 'prop', prop: p };
    }
    return this.unread(fi, tag);
  }
  /** Whether a binding is a context React's createContext made. */
  private isContext(b: Bind): boolean {
    const { fi, nodes } = this.nodesOf(b);
    return nodes.length > 0 && nodes.every((n) => {
      const v = ts.isVariableDeclaration(n) && n.initializer ? plain(n.initializer) : null;
      return !!v && ts.isCallExpression(v) && ts.isIdentifier(v.expression) && v.expression.text === 'createContext' && this.packageOf(fi, 'createContext')?.spec === 'react';
    });
  }
  /** Whether a tag's binding holds an element's name: a string, a template, or a choice of those. */
  private stringTag(b: Bind): boolean {
    const str = (e: ts.Expression): boolean => {
      const v = plain(e);
      return ts.isStringLiteralLike(v) || ts.isTemplateExpression(v) || (ts.isConditionalExpression(v) && str(v.whenTrue) && str(v.whenFalse));
    };
    const nodes = this.nodesOf(b).nodes;
    return nodes.length > 0 && nodes.every((n) => ts.isVariableDeclaration(n) && n.initializer !== undefined && str(n.initializer));
  }
  /** Whether the census can read what a component binding draws: a function with a body, a class, or a value it can
   *  follow (a function, JSX, a name, a member, an object, or a call handed a function, JSX or a name: memo(X),
   *  forwardRef(fn), lazy(() => …)). A value from a call it cannot follow (`const W = getWidget()`) or a declared
   *  function with no body is not. */
  readable(b: Bind, seen = new Set<Bind>()): boolean {
    const { fi } = this.nodesOf(b);
    if (seen.has(b)) return true;
    seen.add(b);
    // a lazy load: readable as what it loads, where the census can follow it
    const lz = this.lazyOf(b);
    if (lz !== undefined) return lz !== null && this.readable(lz, seen);
    const value = (e: ts.Expression): boolean => {
      const v = plain(e);
      // another name for a binding (`const Alias = W`): readable as that binding is
      if (ts.isIdentifier(v)) {
        const xb = this.named(fi, v.text);
        return xb === null || this.readable(xb, seen);
      }
      if (ts.isArrowFunction(v) || ts.isFunctionExpression(v) || isJsx(v) || ts.isPropertyAccessExpression(v) || ts.isElementAccessExpression(v) || ts.isObjectLiteralExpression(v) || ts.isClassExpression(v)) return true;
      if (ts.isConditionalExpression(v)) return value(v.whenTrue) && value(v.whenFalse);
      // a call handed a function, JSX or a component (memo(X), forwardRef(fn), lazy(() => …)); a lower-case name
      // handed in (getWidget(key)) is no component, so the call's value is unread
      if (ts.isCallExpression(v))
        return v.arguments.some((a) => {
          const x = plain(a);
          if (ts.isArrowFunction(x) || ts.isFunctionExpression(x) || isJsx(x)) return true;
          if (!ts.isIdentifier(x)) return false;
          const xb = this.named(fi, x.text);
          return xb !== null && isPascalBind(xb);
        });
      return false;
    };
    return this.nodesOf(b).nodes.some((n) => {
      if (ts.isFunctionDeclaration(n)) return n.body !== undefined;
      if (ts.isVariableDeclaration(n)) return n.initializer !== undefined && value(n.initializer);
      return true;
    });
  }

  /** A component loaded lazily (`lazy(() => import('./x'))`, `lazy(() => import('./x').then((m) => ({ default: m.X })))`):
   *  the binding it loads; null where it is a lazy load the census cannot follow; undefined where it is no lazy load. */
  lazyOf(b: Bind): Bind | null | undefined {
    const { fi, nodes } = this.nodesOf(b);
    const n = nodes[0];
    return n && ts.isVariableDeclaration(n) && n.initializer ? this.lazyValue(fi, n.initializer) : undefined;
  }
  /** What `madeOnce()` hands back, for a function that keeps the one value it makes in a variable of its file
   *  (`let panel = null; function lazyPanel() { panel ??= lazy(…); return panel; }`): the value made. Null where the
   *  call is no such function: it takes arguments, or the variable starts with a value or is set anywhere else. */
  private madeOnce(fi: FileInfo, call: ts.CallExpression): { fi: FileInfo; e: ts.Expression } | null {
    const fn = call.arguments.length === 0 ? this.calleeOf(fi, call.expression, call) : null;
    const rs = fn && ts.isFunctionLike(fn) ? returnsOf(fn as ts.FunctionLikeDeclaration) : [];
    const ret = rs.length === 1 && ts.isExpression(rs[0]!) ? plain(rs[0]) : null;
    if (!fn || !ret || !ts.isIdentifier(ret)) return null;
    const at = this.info(fn.getSourceFile().fileName);
    const d = this.declIn(ret.text, ret);
    if (!d || !ts.isVariableDeclaration(d) || !ts.isVariableStatement(d.parent.parent) || !ts.isSourceFile(d.parent.parent.parent)) return null;
    if (d.initializer && plain(d.initializer).kind !== ts.SyntaxKind.NullKeyword) return null;
    const sets: ts.BinaryExpression[] = [];
    // written as part of a pattern (`[kept] = …`, `({ kept } = …)`) or by a loop (`for (kept of …)`)
    let inPattern = false;
    const names = (n: ts.Node): boolean => (ts.isIdentifier(n) && n.text === ret.text) || ts.forEachChild(n, (c) => names(c) || undefined) === true;
    const walk = (n: ts.Node) => {
      if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
        const left = plain(n.left);
        if (ts.isIdentifier(left) && left.text === ret.text) sets.push(n);
        else if ((ts.isArrayLiteralExpression(left) || ts.isObjectLiteralExpression(left)) && names(left)) inPattern = true;
      }
      if ((ts.isForOfStatement(n) || ts.isForInStatement(n)) && !ts.isVariableDeclarationList(n.initializer) && names(n.initializer)) inPattern = true;
      ts.forEachChild(n, walk);
    };
    walk(at.sf);
    return !inPattern && sets.length === 1 && sets[0]!.operatorToken.kind === ts.SyntaxKind.QuestionQuestionEqualsToken ? { fi: at, e: plain(sets[0]!.right) } : null;
  }
  /** lazyOf for a value written in `from`: a lazy load, or a call that hands back one made once. */
  private lazyValue(from: FileInfo, init: ts.Expression): Bind | null | undefined {
    let written = plain(init);
    // `load && lazyPanel(load, 'X')`, for a page that may be left out: the panel, where there is one
    while (ts.isBinaryExpression(written) && written.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) written = plain(written.right);
    if (!ts.isCallExpression(written)) return undefined;
    const { fi, e: v } = this.madeOnce(from, written) ?? { fi: from, e: written };
    if (!ts.isCallExpression(v)) return undefined;
    const callee = v.expression;
    const isLazy = (ts.isIdentifier(callee) && callee.text === 'lazy' && this.packageOf(fi, 'lazy')?.spec === 'react') || (ts.isPropertyAccessExpression(callee) && callee.name.text === 'lazy' && ts.isIdentifier(callee.expression) && (fi.namespaces.get(callee.expression.text) === 'react' || this.packageOf(fi, callee.expression.text)?.spec === 'react'));
    // the kit's lazyPanel(() => import('./x'), 'X'): the export X
    const panel = ts.isIdentifier(callee) && (this.named(fi, callee.text) ?? '').endsWith(`${sep}kit${sep}lazyPanel.tsx#lazyPanel`);
    if (!isLazy && !panel) return undefined;
    let fn = v.arguments[0] ? plain(v.arguments[0]) : undefined;
    let at = fi;
    // a loader held in a name, here or in another file (`lazyPanel(loadBrief, 'Brief')`): the function it holds
    if (fn && ts.isIdentifier(fn)) {
      const lb = this.named(fi, fn.text);
      const { fi: lfi, nodes } = lb ? this.nodesOf(lb) : { fi, nodes: [] };
      const d = nodes.length === 1 ? nodes[0]! : undefined;
      fn = d && ts.isVariableDeclaration(d) && d.initializer ? plain(d.initializer) : undefined;
      at = lfi;
      // `Object.values(import.meta.glob('../x.tsx'))[0]`, one file named in full: that file, or nothing where it is left out
      const file = fn ? StackCensus.globOne(fn) : null;
      if (file !== null) {
        const k = v.arguments[1] ? plain(v.arguments[1]) : undefined;
        const to = resolve(dirname(lfi.path), file);
        return panel && k && ts.isStringLiteralLike(k) && existsSync(to) ? this.exported(to, k.text) : null;
      }
    }
    if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) return null;
    let body: ts.Node | undefined = fn.body;
    if (ts.isBlock(body)) {
      const rs = returnsOf(fn);
      body = rs.length === 1 ? rs[0] : undefined;
    }
    if (!body || !ts.isExpression(body)) return null;
    let e = plain(body);
    let name = 'default';
    if (panel) {
      const k = v.arguments[1] ? plain(v.arguments[1]) : undefined;
      if (!k || !ts.isStringLiteralLike(k)) return null;
      name = k.text;
    }
    // .catch(() => ({ default: Y })): what stands in when the code cannot be loaded. It is a component of its own file,
    // read from its own root; the one that is loaded is read here
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === 'catch') e = plain(e.expression.expression);
    // ({ default: (await import('./x')).X }): the export X
    if (ts.isObjectLiteralExpression(e)) {
      const def = e.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === 'default');
      const val = def && ts.isPropertyAssignment(def) ? plain(def.initializer) : undefined;
      const from = val && ts.isPropertyAccessExpression(val) ? plain(val.expression) : undefined;
      if (!val || !ts.isPropertyAccessExpression(val) || !from || !ts.isAwaitExpression(from)) return null;
      name = val.name.text;
      e = plain(from.expression);
    }
    // .then((m) => ({ default: m.X })): the export X
    if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === 'then') {
      const cb = e.arguments[0] ? plain(e.arguments[0]) : undefined;
      const obj = cb && ts.isArrowFunction(cb) && ts.isExpression(cb.body) ? plain(cb.body) : undefined;
      const def = obj && ts.isObjectLiteralExpression(obj) ? obj.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === 'default') : undefined;
      const val = def && ts.isPropertyAssignment(def) ? plain(def.initializer) : undefined;
      if (!val || !ts.isPropertyAccessExpression(val)) return null;
      name = val.name.text;
      e = plain(e.expression.expression);
    }
    // a loader function (`loadLauncher()` = `() => import('./launch')`): the import it returns
    for (let i = 0; i < 5 && ts.isCallExpression(e) && e.expression.kind !== ts.SyntaxKind.ImportKeyword; i++) {
      const f = this.calleeOf(at, e.expression, e);
      const rs = f && ts.isFunctionLike(f) ? returnsOf(f as ts.FunctionLikeDeclaration) : [];
      if (rs.length !== 1 || !ts.isExpression(rs[0]!)) return null;
      at = this.info(f!.getSourceFile().fileName);
      e = plain(rs[0]);
    }
    if (!ts.isCallExpression(e) || e.expression.kind !== ts.SyntaxKind.ImportKeyword) return null;
    const spec = e.arguments[0];
    const to = spec && ts.isStringLiteralLike(spec) ? resolveSpec(spec.text, at.path) : null;
    return to ? this.exported(to, name) : null;
  }

  /** The one file `Object.values(import.meta.glob('<file>'))[0]` names, or null where it is no such value or a pattern. */
  private static globOne(e: ts.Expression): string | null {
    if (!ts.isElementAccessExpression(e)) return null;
    const all = plain(e.expression);
    const glob = ts.isCallExpression(all) && all.expression.getText() === 'Object.values' && all.arguments[0] ? plain(all.arguments[0]) : undefined;
    const file = glob && ts.isCallExpression(glob) && glob.expression.getText() === 'import.meta.glob' ? glob.arguments[0] : undefined;
    return file && ts.isStringLiteralLike(file) && !file.text.includes('*') ? file.text : null;
  }

  /** Whether a name is a destructured parameter whose default is a string (`as: Tag = 'div'`). */
  private static stringDefault(id: ts.Identifier): boolean {
    for (let p: ts.Node | undefined = id.parent; p; p = p.parent) {
      if (!ts.isFunctionLike(p)) continue;
      for (const prm of p.parameters) {
        const el = StackCensus.declares(prm.name, id.text);
        if (el && el !== true) return el.initializer !== undefined && ts.isStringLiteralLike(el.initializer);
      }
    }
    return false;
  }
  /** A tag the census reads no binding for (a component handed in as a prop or held in a variable): recorded, and
   *  laid as a leaf `?<file>:<line> <tag>`, so a wash it sits under shows (stacks() keeps those apart, in `unread`). */
  /** For a binding called at `at` (`wrap(<span …/>)`), the JSX elements each argument holds (not those nested in other
   *  JSX); undefined where it is no call or holds none. */
  private jsxArgs(fi: FileInfo, at: ts.Node): Item[][] | undefined {
    const call = at.parent;
    if (!ts.isCallExpression(call) || call.expression !== at) return undefined;
    let any = false;
    const out = call.arguments.map((a) => {
      const found: Item[] = [];
      const seen = new Set<ts.Node>();
      const read = new Set<ts.Node>();
      const find = (c: ts.Node, cfi: FileInfo) => {
        if (read.has(c)) return;
        read.add(c);
        for (const s of this.handedBy(c, cfi)) {
          if (!s.jsx) find(s.node, s.fi);
          else if (!seen.has(s.node)) {
            seen.add(s.node);
            found.push(this.element(s.fi, s.node as ts.JsxElement));
          }
        }
      };
      find(a, fi);
      if (found.length) any = true;
      return found;
    });
    return any ? out : undefined;
  }
  /** What an expression holds, in the order it is written: its own JSX (`jsx`), and the expressions it takes JSX from: a
   *  name's value (`const node = <span/>; wrap(node)`), what a call returns (`wrap(render())`). Read once per expression. */
  private handedBy(e: ts.Node, fi: FileInfo): readonly { readonly node: ts.Node; readonly fi: FileInfo; readonly jsx: boolean }[] {
    const known = this.handed.get(e);
    if (known) return known;
    const out: { node: ts.Node; fi: FileInfo; jsx: boolean }[] = [];
    this.handed.set(e, out);
    const walk = (c: ts.Node): void => {
      if (isJsx(c)) return void out.push({ node: c, fi, jsx: true });
      if (ts.isIdentifier(c) && StackCensus.isRef(c)) {
        const d = this.declIn(c.text, c);
        if (d && ts.isVariableDeclaration(d) && d.initializer) out.push({ node: d.initializer, fi, jsx: false });
      }
      if (ts.isCallExpression(c)) {
        const fn = this.calleeOf(fi, c.expression, c);
        if (fn && ts.isFunctionLike(fn)) {
          const ffi = this.info(fn.getSourceFile().fileName);
          for (const r of returnsOf(fn as ts.FunctionLikeDeclaration)) out.push({ node: r, fi: ffi, jsx: false });
        }
      }
      ts.forEachChild(c, walk);
    };
    walk(e);
    return out;
  }
  private unread(fi: FileInfo, tag: ts.Node): Tag {
    const label = `${relOf(fi.path)}:${fi.sf.getLineAndCharacterOfPosition(tag.getStart()).line + 1} <${tag.getText(fi.sf)}>`;
    this.untraced.add(label);
    return { kind: 'unread', label };
  }

  /** The element tree of one JSX node, with its own keys and what it holds. */
  private element(fi: FileInfo, n: ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment): El {
    const keys = new Set<string>();
    const kids: Kid[] = [];
    /** `intoKeys`: an attribute (its classes land on this element); `content`: what it holds is drawn here, handed
     *  in as `prop`. */
    const addExpr = (e: ts.Node, intoKeys: boolean, content: boolean, prop: string) => {
      this.scan(e, fi, {
        // a class named in content (a class string built there) lands through the attribute that reads it (looseOf)
        css: (k) => {
          if (intoKeys) for (const x of k) keys.add(x);
        },
        bind: (b) => {
          if (intoKeys && !isComponentBind(b)) for (const k of this.looseOf(b)) keys.add(k);
        },
        leaf: () => {},
      });
      if (content)
        this.valueScan(e, fi, {
          bind: (b, args, at) => {
            // a component whose value the census cannot read (`const W = getWidget()`, handed in as `Frame={W}` or
            // drawn): an unread leaf, so a wash it sits under shows
            if (isTsx(b) && isPascalBind(b) && !this.readable(b)) kids.push({ item: { kind: 'el', keys: new Set(), tag: this.unread(fi, at), kids: [] }, prop });
            // JSX lives in .tsx files: a binding of a .ts file draws none (what it is handed is read as a leaf)
            else if (isTsx(b)) kids.push({ item: { kind: 'ref', bind: this.lazyOf(b) ?? b, args, jsx: this.jsxArgs(fi, at) }, prop });
            else if (args) for (const a of args) for (const x of a) kids.push({ item: { kind: 'slot', prop: x }, prop });
          },
          leaf: (x) => kids.push({ item: { kind: 'slot', prop: x }, prop }),
        });
      const jsx: (ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment)[] = [];
      const find = (c: ts.Node) => {
        if (isJsx(c)) jsx.push(c);
        else ts.forEachChild(c, find);
      };
      if (isJsx(e)) jsx.push(e);
      else ts.forEachChild(e, find);
      // JSX in an attribute that is not drawn here (an event handler's dialog or toast) is drawn elsewhere: read on a
      // ground of its own, like a portal's content, so its own stacks still count
      for (const j of jsx) kids.push({ item: content ? this.element(fi, j) : { kind: 'el', keys: new Set(), tag: { kind: 'portal' }, kids: [{ item: this.element(fi, j), prop: 'children' }] }, prop });
    };
    let tag: Tag = { kind: 'intrinsic' };
    if (!ts.isJsxFragment(n)) {
      const open = ts.isJsxElement(n) ? n.openingElement : n;
      tag = this.tagOf(fi, open.tagName);
      for (const a of open.attributes.properties) {
        if (ts.isJsxAttribute(a)) {
          const name = a.name.getText(fi.sf);
          if (this.layers.attrs.has(`[${name}]`)) keys.add(`[${name}]`);
          // what an attribute hands in is drawn: any prop of our own component but handlers, classes and style; of a
          // package component (react-aria) or an element only `children` and a render prop (JSX or a function)
          const drawn = tag.kind === 'component' ? !NOT_CONTENT.test(name) : name === 'children' || (tag.kind !== 'intrinsic' && !NOT_CONTENT.test(name) && a.initializer !== undefined && holdsJsxOrFunction(a.initializer));
          if (a.initializer) addExpr(a.initializer, true, drawn, name);
        } else if (tag.kind === 'component') addExpr(a.expression, true, true, '*');
        else {
          // a spread on an element or a package component: of what it spreads, only `children` is drawn
          addExpr(a.expression, true, false, '*');
          this.valueScan(a.expression, fi, {
            bind: (b) => {
              // a spread object that holds JSX of its own may hand it in as children; a props object handed on (soft
              // disabled props, aria props) draws nothing
              if (isTsx(b) && this.rootsOf(b).some((r) => r.kind === 'el')) kids.push({ item: { kind: 'ref', bind: b, args: null }, prop: 'children' });
            },
            leaf: (q) => {
              const p = q === '*' ? 'children' : q.startsWith('*!') ? (q.slice(2).split(',').includes('children') ? null : 'children') : q;
              if (p !== null) kids.push({ item: { kind: 'slot', prop: p }, prop: 'children' });
            },
          });
        }
      }
      if (tag.kind === 'component') for (const k of this.looseOf(tag.bind)) keys.add(k);
      // the layer keys code sets on this element (imperativeKeys): through its ref, an attribute a query finds it by,
      // or its id
      const im = this.imperativeKeys();
      for (const a of open.attributes.properties) {
        if (!ts.isJsxAttribute(a)) continue;
        const name = a.name.getText(fi.sf);
        const e = a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined;
        const from = name === 'ref' && e && ts.isIdentifier(e) ? im.refs.get(`${this.topOf(fi, n)}|${e.text}`) : undefined;
        const fnRef = name === 'ref' ? this.refFnOf(fi, e, n) : null;
        const fromFn = fnRef ? im.refFns.get(fnRef) : undefined;
        // a callback ref that stores its element in a ref (`r.current = el`): what code sets through that ref
        const stored = fnRef ? StackCensus.refsSetBy(fnRef).flatMap((x) => [...(im.refs.get(`${this.topOf(fi, n)}|${x}`) ?? [])]) : [];
        for (const k of [...(from ?? []), ...(fromFn ?? []), ...stored, ...(im.attrs.get(name) ?? [])]) keys.add(k);
        if (name === 'id') {
          const own = this.idOf(e ?? a.initializer ?? a, n);
          for (const [id, ks] of im.ids) if (StackCensus.idHit(own, id)) for (const k of ks) keys.add(k);
        }
      }
    }
    if (!ts.isJsxSelfClosingElement(n)) for (const c of n.children) if (!ts.isJsxText(c)) addExpr(c, false, true, 'children');
    // the tag itself: what a caller hands in that prop is drawn here (its content is drawn inside that: Summary.wraps)
    if (tag.kind === 'prop') kids.push({ item: { kind: 'slot', prop: tag.prop }, prop: TAG_KID });
    return { kind: 'el', keys, tag, kids };
  }

  /** What a binding draws: each JSX root whose nearest owner is this binding, and what its value or returned
   *  expressions read besides (bindings it draws, and leaves: what a caller hands in). */
  private rootsOf(b: Bind): Item[] {
    const have = this.roots.get(b);
    if (have) return have;
    const { fi, nodes } = this.nodesOf(b);
    const out: Item[] = [];
    const owned = (n: ts.Node): boolean => {
      for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
        if (isJsx(p) || ts.isJsxAttribute(p)) return false;
        if (isBindingDecl(p) || (ts.isFunctionDeclaration(p) && !p.name) || ts.isExportAssignment(p)) return nodes.includes(p);
      }
      return false;
    };
    const walk = (n: ts.Node) => {
      if (isJsx(n) && owned(n)) {
        out.push(this.element(fi, n));
        return;
      }
      ts.forEachChild(n, walk);
    };
    for (const n of nodes) walk(n);
    const valueExprs: ts.Node[] = [];
    for (const n of nodes) {
      if (ts.isVariableDeclaration(n) && n.initializer) {
        const i = n.initializer;
        if (ts.isArrowFunction(i) || ts.isFunctionExpression(i)) valueExprs.push(...returnsOf(i));
        else if (ts.isCallExpression(i) && i.arguments.some((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a))) {
          for (const a of i.arguments) if (ts.isArrowFunction(a) || ts.isFunctionExpression(a)) valueExprs.push(...returnsOf(a));
        } else valueExprs.push(i);
      } else if (ts.isFunctionDeclaration(n)) valueExprs.push(...returnsOf(n));
      else if (ts.isExportAssignment(n)) {
        const v = plain(n.expression);
        if (ts.isArrowFunction(v) || ts.isFunctionExpression(v)) valueExprs.push(...returnsOf(v));
        else if (ts.isCallExpression(v) && v.arguments.some((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a))) {
          for (const a of v.arguments) if (ts.isArrowFunction(a) || ts.isFunctionExpression(a)) valueExprs.push(...returnsOf(a));
        } else valueExprs.push(v);
      }
    }
    for (const e of valueExprs)
      this.valueScan(e, fi, {
        bind: (x, args, at) => {
          if (x !== b && isTsx(x)) out.push({ kind: 'ref', bind: x, args, jsx: this.jsxArgs(fi, at) });
          else if (args) for (const a of args) for (const p of a) out.push({ kind: 'slot', prop: p });
        },
        leaf: (p) => out.push({ kind: 'slot', prop: p }),
      });
    this.roots.set(b, out);
    return out;
  }

  // ── Laying summaries ────────────────────────────────────────────────────────────────────────────────────────────

  private static empty(): Summary {
    return { chains: new Set(), slots: new Map(), rooted: new Set(), rootedSlots: new Map(), wraps: new Map() };
  }
  private static wrap(into: Summary, prop: string, w: Summary): void {
    const ws = into.wraps.get(prop) ?? [];
    if (!ws.includes(w)) ws.push(w);
    into.wraps.set(prop, ws);
  }

  /** Adds a chain to a summary set: two or more layers is a stack; a summary keeps chains shorter than maxDepth (what
   *  a caller can still lay layers over). */
  private keepChain(set: Set<string>, chain: string): void {
    if (chain === '') return;
    const n = depthOf(chain);
    if (n >= 2) {
      this.found.add(chain);
      const w = this.where.get(chain) ?? new Set<string>();
      w.add(this.stack[this.stack.length - 1] ?? '?');
      this.where.set(chain, w);
    }
    if (n < this.maxDepth) set.add(chain);
  }
  private keepSlot(map: Map<string, Set<string>>, prop: string, chain: string): void {
    if (chain !== '' && depthOf(chain) >= this.maxDepth) {
      let under = this.deepUnder.get(prop);
      if (!under) this.deepUnder.set(prop, (under = new Set()));
      if (under.has(chain)) return;
      under.add(chain);
      this.deep.add(`slot ${prop} under ${chain}`);
      return;
    }
    const set = map.get(prop) ?? new Set<string>();
    set.add(chain);
    map.set(prop, set);
  }

  /** Lays `s` under `prefix` into `into` (`rooted`: into its portal part), renaming its slots (`rename`). */
  private lay(into: Summary, prefix: string, s: Summary, rooted: boolean, rename: (prop: string) => readonly string[] = (p) => [p]): void {
    for (const c of s.chains) this.keepChain(rooted ? into.rooted : into.chains, join2(prefix, c));
    for (const [p, cs] of s.slots) for (const q of rename(p)) for (const c of cs) this.keepSlot(rooted ? into.rootedSlots : into.slots, q, join2(prefix, c));
    for (const c of s.rooted) this.keepChain(into.rooted, c);
    for (const [p, cs] of s.rootedSlots) for (const q of rename(p)) for (const c of cs) this.keepSlot(into.rootedSlots, q, c);
    for (const [p, ws] of s.wraps) for (const q of rename(p)) for (const w of ws) StackCensus.wrap(into, q, w);
  }

  /** A binding's stacks and slots, relative to where it is drawn. */
  summary(b: Bind): Summary {
    const have = this.summaries.get(b);
    if (have) return have;
    if (this.busy.has(b)) {
      this.recursive.add(b);
      return StackCensus.empty();
    }
    this.busy.add(b);
    this.stack.push(b);
    const s = StackCensus.empty();
    for (const it of this.rootsOf(b)) this.lay(s, '', this.itemSummary(it), false);
    this.stack.pop();
    this.busy.delete(b);
    this.summaries.set(b, s);
    return s;
  }

  /** Where each prop's content goes in a component: its slots for that prop and for `*` (a spread of every prop);
   *  content handed as `*` goes into every slot; a component with no slot at all draws what it is handed at its root. */
  private static placesOf(slots: Map<string, Set<string>>, prop: string, none: boolean): Set<string> {
    if (none) return new Set(['']);
    if (prop === '*' || prop.startsWith('*!')) return new Set([...slots.values()].flatMap((s) => [...s]));
    const out = new Set<string>(slots.get(prop) ?? []);
    for (const [p, cs] of slots) if (p === '*' || (p.startsWith('*!') && !p.slice(2).split(',').includes(prop))) for (const c of cs) out.add(c);
    return out;
  }

  private itemSummary(it: Item): Summary {
    const have = this.itemSummaries.get(it);
    if (have) return have;
    const s = StackCensus.empty();
    if (it.kind === 'slot') s.slots.set(it.prop, new Set(['']));
    else if (it.kind === 'ref') {
      const args = it.args;
      this.lay(s, '', this.summary(it.bind), false, (p) => {
        const m = ARG.exec(p);
        if (!m) return [p];
        return args ? (args[Number(m[1])] ?? []) : ['*'];
      });
      // the JSX a call hands an argument is drawn where the binding draws that argument
      if (it.jsx) {
        const sb = this.summary(it.bind);
        for (const [slots, rooted] of [[sb.slots, false], [sb.rootedSlots, true]] as const)
          for (const [p, cs] of slots) {
            const m = ARG.exec(p);
            for (const item of m ? (it.jsx[Number(m[1])] ?? []) : []) {
              const is = this.itemSummary(item);
              for (const c of cs) this.lay(s, c, is, rooted);
            }
          }
      }
    } else {
      const id = [...it.keys].sort().join(' + ');
      if (id) this.keepChain(s.chains, id);
      if (it.tag.kind === 'component') {
        const c = this.summary(it.tag.bind);
        this.lay(s, id, { chains: c.chains, slots: new Map(), rooted: c.rooted, rootedSlots: new Map(), wraps: new Map() }, false);
        const none = c.slots.size === 0 && c.rootedSlots.size === 0;
        for (const k of it.kids) {
          const ks = this.itemSummary(k.item);
          for (const pl of StackCensus.placesOf(c.slots, k.prop, none)) this.lay(s, join2(id, pl), ks, false);
          for (const pl of StackCensus.placesOf(c.rootedSlots, k.prop, false)) this.lay(s, pl, ks, true);
        }
        // what the component draws inside a component handed in a prop (`Frame={Box}`, `<Frame>{children}</Frame>`):
        // with this caller's content in its slots, laid where the handed component draws its children; handed on from
        // a prop of the caller's own, it is the caller's to place
        for (const [p, ws] of c.wraps) {
          const handed = it.kids.filter((k) => k.prop === p || k.prop === '*' || (k.prop.startsWith('*!') && !k.prop.slice(2).split(',').includes(p)));
          for (const w of ws) {
            const filled = StackCensus.empty();
            for (const ch of w.chains) this.keepChain(filled.chains, ch);
            for (const k of it.kids) if (k.prop !== p) for (const pl of StackCensus.placesOf(w.slots, k.prop, false)) this.lay(filled, pl, this.itemSummary(k.item), false);
            for (const h of handed) {
              if (h.item.kind === 'slot') StackCensus.wrap(s, h.item.prop, filled);
              else {
                const hs = this.itemSummary(h.item);
                for (const pl of StackCensus.placesOf(c.slots, p, none)) for (const q of StackCensus.placesOf(hs.slots, 'children', hs.slots.size === 0)) this.lay(s, join2(join2(id, pl), q), filled, false);
              }
            }
          }
        }
      } else {
        const kids = StackCensus.empty();
        if (it.tag.kind === 'unread') this.keepChain(kids.chains, `?${it.tag.label}`);
        for (const k of it.kids) this.lay(kids, '', this.itemSummary(k.item), false);
        // a component handed in as a prop drawn around content: that content is also drawn inside what is handed
        if (it.tag.kind === 'prop') {
          const inner = StackCensus.empty();
          for (const k of it.kids) if (k.prop !== TAG_KID) this.lay(inner, '', this.itemSummary(k.item), false);
          StackCensus.wrap(kids, it.tag.prop, inner);
        }
        if (it.tag.kind === 'portal') {
          // the content is drawn in a portal, on its own ground: none of the layers it is used under is under it
          const all = StackCensus.empty();
          for (const c of [...kids.chains, ...kids.rooted]) all.rooted.add(c);
          for (const m of [kids.slots, kids.rootedSlots]) for (const [p, cs] of m) for (const c of cs) this.keepSlot(all.rootedSlots, p, c);
          this.lay(s, '', all, false);
          if (id) this.lay(s, id, kids, false);
        } else this.lay(s, id, kids, false);
      }
    }
    this.itemSummaries.set(it, s);
    return s;
  }

  /** Every stack of two or more layered elements the Hub can draw, outermost first. */
  stacks(): Set<string> {
    this.imperativeKeys();
    for (const fi of [...this.files.values()]) {
      if (!/\.(?:tsx|jsx|js)$/.test(fi.path)) continue;
      for (const name of fi.locals.keys()) this.summary(`${fi.path}#${name}`);
    }
    for (const c of [...this.found])
      if (c.includes(`${SEP}?`)) {
        this.found.delete(c);
        this.unreadUnder.add(c);
      }
    return this.found;
  }
}

/** Whether an expression holds JSX or a function (a render prop). */
function holdsJsxOrFunction(n: ts.Node): boolean {
  if (isJsx(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return true;
  return ts.forEachChild(n, (c) => (holdsJsxOrFunction(c) ? true : undefined)) ?? false;
}

/** What returnsOf has read: the census asks for the same function thousands of times, and a parsed file never changes. */
const returned = new WeakMap<ts.Node, readonly ts.Node[]>();
/** The returned expressions of a function (its body, for an arrow with an expression body). */
function returnsOf(f: ts.FunctionLikeDeclaration): readonly ts.Node[] {
  if (!f.body) return [];
  if (!ts.isBlock(f.body)) return [f.body];
  const known = returned.get(f);
  if (known) return known;
  const out: ts.Node[] = [];
  returned.set(f, out);
  const walk = (n: ts.Node) => {
    if (ts.isFunctionLike(n) && n !== f) return;
    if (ts.isReturnStatement(n) && n.expression) out.push(n.expression);
    ts.forEachChild(n, walk);
  };
  walk(f.body);
  return out;
}

// ── Which layers carry content ────────────────────────────────────────────────────────────────────────────────────

/** The see-through layers content is read on: a hovered, pressed or selected control's wash, a row's mark, a tint
 *  with text on it. A stack is two of these, one inside the other. */
export const WASH_TOKENS: readonly string[] = [
  '--hx-topbar-pick-hover', '--hx-hover', '--hx-press', '--hx-selected', '--pop-hover', '--nav-hover', '--hx-app-hover', '--hx-tile-fill',
  '--dt-mark-wash-acc', '--dt-mark-wash-ink', '--hx-ok-t', '--hx-card-rail', '--run-ground', '--window-list-bg',
];
/** The washes that are another wash by a second name: wherever they are see-through they are exactly that wash (pinned in
 *  the test for every look), and elsewhere they are opaque. The census lays them as the wash they are. */
export const STANDS_FOR: Readonly<Record<string, string>> = {
  '--menu-hover': '--pop-hover',
  '--night-pop-hover': '--pop-hover',
  '--list-pick': '--hx-selected',
};
const LINE = 'a hairline, rule, separator or hatch stroke: drawn beside or under the edge, no content on it';
/** The see-through layers no content is read on, and why. */
export const EDGE_TOKENS: Readonly<Record<string, string>> = {
  '--auth-meter-track': 'the empty segments of the password meter, with the level and detail in a separate row',
  '--hx-feature-seg': 'a divider or an unfinished progress segment, with the words beside it',
  '--hx-btn-line-hover': LINE,
  '--hx-btn-off-line': LINE,
  '--hx-btn-primary-line': LINE,
  '--hx-notice-line': LINE,
  '--hx-notice-warn-line': LINE,
  '--hx-notice-danger-line': LINE,
  '--menu-sep': LINE,
  '--night-pop-sep': LINE,
  '--pop-line': 'the frame of a menu, a list or a small window: a rim one line wide, what it holds stands on its own ground inside it',
  '--hx-ledger-head-line': LINE,
  '--hx-line-strong': LINE,
  '--hx-panel-line': LINE,
  '--hx-rule': LINE,
  '--hx-tog-on-line': 'the selected segment frame, also the CountTiles button frame (see MULTI_LAYER)',
  '--hx-topbar-btn-line-hover': LINE,
  '--hx-topbar-split-short': LINE,
  '--col-line': LINE,
  '--hx-line': LINE,
  '--hx-line-2': LINE,
  '--hx-plate-rule': LINE,
  '--hx-topbar-zone-line': LINE,
  '--nav-rule': LINE,
  '--pop-sep': LINE,
  '--skeleton-hi': 'the loading shimmer of a skeleton bar: the bar holds no content',
  '--hx-scrim': 'the dimmed page behind a dialog, drawer or sheet: what it holds is an opaque card or sheet, read on its own ground',
  '--hx-scroll-thumb': 'a scroll bar thumb: no content on it',
  '--hx-scroll-thumb-hover': 'a scroll bar thumb: no content on it',
};
/** A class that paints an edge token as a ground content is read on (the token is then a wash there). */
export const EDGE_AS_WASH: Readonly<Record<string, string>> = {
  'pages/home/parts/home.module.css .composer': "Home's Ask card draws the hairline as a dot field under its words and its fleet pill (rules.ts TINTED_GROUNDS --hx-line)",
};

/** The layer classes that carry content: those painting a wash token, or an edge token named in EDGE_AS_WASH. Each
 *  keeps only its wash tokens (an edge it paints beside them is no ground). */
export function washClasses(lc: LayerClasses): LayerClasses {
  const byKey = new Map<string, ReadonlySet<string>>();
  for (const [k, tokens] of lc.byKey) {
    const w = [...tokens].map((t) => STANDS_FOR[t] ?? t).filter((t) => WASH_TOKENS.includes(t) || (k in EDGE_AS_WASH && t in EDGE_TOKENS));
    if (w.length) byKey.set(k, new Set(w));
  }
  return { byKey, attrs: new Set([...lc.attrs].filter((a) => byKey.has(a))), unnamed: lc.unnamed, painted: lc.painted, bgVars: lc.bgVars, multi: lc.multi };
}

/** The wash tokens of each element of a stack, outermost first. */
const layersOf = (lc: LayerClasses, chain: string): string[][] => chain.split(SEP).map((el) => [...new Set(el.split(' + ').flatMap((k) => [...(lc.byKey.get(k) ?? [])]))]);
/** Every two layers of the stacks, as `<outer> > <inner>` tokens (a deeper stack gives each two of its layers). */
function tokenPairs(lc: LayerClasses, stacks: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const c of stacks) {
    const ls = layersOf(lc, c);
    for (let a = 0; a < ls.length; a++) for (let b = a + 1; b < ls.length; b++) for (const x of ls[a]!) for (const y of ls[b]!) out.add(`${x} > ${y}`);
  }
  return out;
}

const HOODY_LIGHT = tokenMap('hoody', 'light');
const LAYERS = seeThroughTokens();
const SHEETS = stylesheets();
let hub: { lc: LayerClasses; census: StackCensus; stacks: Set<string> } | null = null;
/** The census of the Hub as it is (read once: about a minute). */
function hubCensus() {
  if (!hub) {
    const lc = washClasses(layerClasses(SHEETS, LAYERS, HOODY_LIGHT));
    const census = new StackCensus(lc);
    hub = { lc, census, stacks: census.stacks() };
  }
  return hub;
}

const PLANT_DIR = join(SRC, 'zz-planted');
/** The census of planted files (a stylesheet and its components, under src/zz-planted, never written) beside the Hub's
 *  own stylesheets, and the stacks it finds that hold a planted class. */
function plantedCensus(css: string, tsx: string): StackCensus {
  const sheet = { file: 'zz-planted/P.module.css', css };
  const lc = washClasses(layerClasses([...SHEETS, sheet], LAYERS, HOODY_LIGHT));
  const census = new StackCensus(lc, []);
  census.info(join(PLANT_DIR, 'P.tsx'), tsx);
  census.stacks();
  return census;
}
function plantedStacks(css: string, tsx: string): string[] {
  return [...plantedCensus(css, tsx).found].filter((c) => c.includes('zz-planted/')).sort();
}
const P = (cls: string) => `zz-planted/P.module.css .${cls}`;
const BUTTON_KEYS = ['bubble', 'button', 'ghost', 'iconOnly', 'pressed'].map((c) => `kit/controls/Button.module.css .${c}`).join(' + ');
const PLANT_IMPORTS = "import type { ReactNode } from 'react';\nimport { Button } from '../kit/controls/Button';\nimport s from './P.module.css';\n";

describe('the stacked-wash judge', () => {
  const madeMap = (s: ThemeSeeds, mode: Mode) => new Map([...tokenMap(DEFAULT, mode), ...derive(s, mode)]);
  const charcoalOf = (t: Map<string, string>) => new Map([...t, ...Object.entries(GEN.charcoal as Record<string, string>)]);
  const c = HOODY_SEEDS.colours;
  /** A made theme's problems in a mode, with the charcoal sidebar's map in light. */
  const madeOf = (t: Map<string, string>, mode: Mode, hl = '') => madeProblems(t, mode, tokenMap(DEFAULT, mode, hl), mode === 'light' ? charcoalOf(t) : undefined);

  it("refuses a theme for the muted description of a hovered or pressed suggestion in the selected choice", () => {
    const seeds = { ...HOODY_SEEDS, colours: { light: { ...c.light, muted: '#545151' }, dark: { ...c.dark, ground: '#2d2a2a', raised: '#2d2a2a', muted: '#b2b2b2', ok: '#aaaaaa' } } };
    const got = MODES.flatMap((mode) => madeOf(madeMap(seeds, mode), mode).map((p) => `${mode}: ${p}`));
    // every judge of a plain ground passes it: only the stacks refuse it, and the tints of one colour over the same raised ground
    // (TINTED_GROUNDS: a person's own message, what is chosen)
    expect(got.filter((p) => !p.includes(': stacked: ') && !p.includes(': tinted: '))).toEqual([]);
    expect(got).toContain('dark: stacked: --hx-muted on --hx-hover over --hx-selected over --hx-bg: 4.46:1 under 4.50:1');
    expect(got).toContain('dark: stacked: --hx-muted on --hx-press over --hx-selected over --hx-bg: 3.94:1 under 4.50:1');
    // Hoody reads the same stacks at 5.22:1 and 4.60:1
    expect(stackRatio(tokenMap(DEFAULT, 'dark'), '--hx-muted', '--hx-hover', '--hx-selected', '--hx-bg')!.toFixed(2)).toBe('5.22');
    expect(stackRatio(tokenMap(DEFAULT, 'dark'), '--hx-muted', '--hx-press', '--hx-selected', '--hx-bg')!.toFixed(2)).toBe('4.60');
  });

  it("leaves the sidebar's hover to navProblems: no stack is read over a navigation ground, and the sidebar's ink on its hover is judged on the sidebar's own map", () => {
    // the sidebar's hover is no outer wash of rules.ts: the controls that stand on a hovered row of the menu are read
    // in this file, on the sidebar's own ground (READ_HERE, menuRowUnder)
    expect(STACK_OUTER).not.toContain('--nav-hover');
    expect(Object.keys(STACK_GROUNDS)).not.toContain('--nav-hover');
    // a sidebar theme (light muted #545151) whose stack, page text on a hovered row inside a hovered
    // charcoal sidebar item, is one Hoody never draws (Hoody's own map reads it at 1.70:1); every judge passes it
    const seeds = { ...HOODY_SEEDS, colours: { light: { ...c.light, muted: '#545151' }, dark: { ...c.dark, muted: '#c5bfbf' } } };
    expect(MODES.flatMap((mode) => madeOf(madeMap(seeds, mode), mode))).toEqual([]);
    // the sidebar's own ink on its hover is read at 4.5:1 on the charcoal map (navProblems), the computer group's too
    const light = madeMap(HOODY_SEEDS, 'light');
    const side = new Map([...charcoalOf(light), ['--nav-ink', '#5a5b55']]);
    const nav = madeProblems(light, 'light', tokenMap(DEFAULT, 'light'), side).filter((p) => familyOf(p) === 'nav').map(pairOf);
    expect(nav).toContain('nav: --nav-ink on --nav-hover over sidebar');
    expect(nav).toContain('nav: --nav-ink on --nav-hover over computer');
    // a row's waiting note (Sidebar.module.css .attention, --nav-muted) is read on the hovered row too: a grey that
    // passes at rest falls short there
    const grey = new Map([...light, ['--nav-muted', '#606060']]);
    const muted = madeProblems(grey, 'light', tokenMap(DEFAULT, 'light')).filter((p) => familyOf(p) === 'nav').map(pairOf);
    expect(muted).not.toContain('nav: --nav-muted on sidebar');
    expect(muted).toContain('nav: --nav-muted on --nav-hover over sidebar');
    // and on the computer group's hovered row, on its own: a computer group ground of #d2d2d2 fails there only
    const group = new Map([...light, ['--nav-machine-ground', '#d2d2d2']]);
    const onGroup = madeProblems(group, 'light', tokenMap(DEFAULT, 'light')).filter((p) => familyOf(p) === 'nav' && p.includes('--nav-muted')).map(pairOf);
    expect(onGroup).toEqual(['nav: --nav-muted on --nav-hover over computer']);
  });

  it('a made theme is read on every stack: the tinted layers a shipped look is not judged on, and every text ink', () => {
    // the inks: each washed control's and every text token
    for (const i of [...PRESS_INKS, ...TEXT]) expect(STACK_INKS, i).toContain(i);
    // written out in rules.ts (a kit module does nothing at load): exactly the two lists, each ink once
    expect(STACK_INKS).toEqual([...new Set([...PRESS_INKS, ...TEXT])]);
    expect([...STACK_GROUNDS['--hx-press']!]).toEqual([...PRESS_WASH_GROUNDS['--hx-press']]);
    expect(STACK_GROUNDS['--hx-selected']!.slice(0, PRESS_GROUNDS.length)).toEqual([...PRESS_GROUNDS]);
    expect(STACK_GROUNDS['--hx-hover']).toBe(PRESS_GROUNDS);
    expect(TEXT).toContain('--hx-heading');
    expect(PRESS_INKS).not.toContain('--hx-heading');
    // a heading that falls short only under two washes, and a strong card rail: both refused through madeProblems
    const dark = madeMap(HOODY_SEEDS, 'dark');
    const hoody = tokenMap(DEFAULT, 'dark');
    const heading = madeProblems(new Map([...dark, ['--hx-heading', '#8a8a8a']]), 'dark', hoody).filter((p) => familyOf(p) === 'stacked').map(pairOf);
    expect(heading.some((p) => p.startsWith('stacked: --hx-heading on '))).toBe(true);
    const rail = madeProblems(new Map([...dark, ['--hx-card-rail', 'rgb(255 255 255 / 60%)']]), 'dark', hoody).filter((p) => familyOf(p) === 'stacked').map(pairOf);
    expect(rail.some((p) => p.includes(' over --hx-card-rail over '))).toBe(true);
    // a made-only inner wash: the FAQ's title bar inside the landing mark, over the FAQ's own well
    const well = madeProblems(new Map([...dark, ['--hx-faq-well', '#9a9a9a']]), 'dark', hoody).map(pairOf);
    expect(well).toContain('stacked: --hx-muted on --hx-faq-bar-bg over --hx-selected over --hx-faq-well');
  });

  it('every ground a stack is laid on is opaque (OPAQUE): a see-through one would let the page show through', () => {
    for (const g of new Set(Object.values(STACK_GROUNDS).flat())) expect(OPAQUE as readonly string[], g).toContain(g);
    const light = madeMap(HOODY_SEEDS, 'light');
    expect(madeProblems(new Map([...light, ['--hx-faq-well', '#ffffff00']]), 'light', tokenMap(DEFAULT, 'light')).map(pairOf)).toContain('opaque: --hx-faq-well');
  });

  it('reads an rgb() channel past its range as the browser paints it (clamped), and refuses a number it cannot read', () => {
    const t = new Map([['--a', 'rgb(1000 1000 1000)'], ['--b', 'rgb(0 300 20 / 150%)'], ['--c', 'rgb(1.2.3 0 0)']]);
    expect(colour(t, '--a')).toEqual([255, 255, 255, 1]);
    expect(colour(t, '--b')).toEqual([0, 255, 20, 1]);
    expect(() => colour(t, '--c')).toThrow('not a plain colour');
    // a color-mix percentage it cannot read, or outside 0..100%, makes the value invalid
    const mix = new Map([['--d', 'color-mix(in srgb, #ffffff 1.2.3%, #000000)'], ['--e', 'color-mix(in srgb, #ffffff 400%, #000000)'], ['--f', 'color-mix(in srgb, #ffffff 100%, #000000)']]);
    expect(() => colour(mix, '--d')).toThrow('not a plain colour');
    expect(() => colour(mix, '--e')).toThrow('not a plain colour');
    expect(colour(mix, '--f')).toEqual([255, 255, 255, 1]);
    // `100.` and `255.` are no CSS numbers (Number() reads them): the value is invalid
    const dots = new Map([['--g', 'color-mix(in srgb, #ffffff 100.%, #000000)'], ['--h', 'rgb(255. 0 0)'], ['--i', 'rgb(0 0 0 / .5)']]);
    expect(() => colour(dots, '--g')).toThrow('not a plain colour');
    expect(() => colour(dots, '--h')).toThrow('not a plain colour');
    expect(colour(dots, '--i')).toEqual([0, 0, 0, 0.5]);
    // an out-of-range lit tile read on Hoody's map reads no more than 21:1
    const tile = new Map([...madeMap(HOODY_SEEDS, 'dark'), ['--hx-tile-fill', 'rgb(1000 1000 1000)']]);
    expect(stackRatio(tile, '--hx-ink', '--hx-hover', '--hx-tile-fill', '--hx-card')!).toBeLessThanOrEqual(21);
  });

  /** Each outer wash's grounds, picked by hand (the census reads classes, not the ground under each element), and why. */
  const GROUND_SETS: Readonly<Record<string, readonly [readonly string[], string]>> = {
    '--hx-hover': [['--hx-bg', '--hx-card', '--hx-raised'], 'a hovered control or row: on the page, a card, a raised layer (PRESS_GROUNDS)'],
    '--hx-press': [['--hx-bg', '--hx-card', '--hx-raised', '--pop-bg'], 'a pressed control, and a pressed menu item on the popover (Menu.module.css .item[data-pressed])'],
    '--hx-selected': [
      ['--hx-bg', '--hx-card', '--hx-raised', '--hx-faq-well', '--hx-faq-open-bg', '--card-body'],
      "a selected row or choice on the page, a card, a raised layer; the landing mark (here.css) over the FAQ's well and an open question (Faq.module.css --here-base) and a settings card's body (Layouts.module.css --here-base)",
    ],
    '--pop-hover': [['--pop-bg'], "a popover's focused row: on the popover"],
    '--hx-card-rail': [['--hx-bg', '--hx-card', '--hx-raised'], "a card's rail: where the card is"],
    '--hx-ok-t': [['--hx-bg', '--hx-card', '--hx-raised'], 'an ok line: where its row is'],
    '--hx-line': [['--hx-card'], "Home's Ask card's dot field: on its card"],
    '--hx-faq-bar-bg': [['--hx-faq-well'], "the FAQ's title bar: in its well"],
    '--hx-faq-hover': [['--hx-faq-well'], "a hovered FAQ question: in the FAQ's well"],
    '--dt-mark-wash-acc': [['--hx-card', '--hx-raised'], "a marked table row: in the table's card, or a raised one"],
    '--dt-mark-wash-ink': [['--hx-card', '--hx-raised'], "a marked table row: in the table's card, or a raised one"],
    '--hx-tile-fill': [['--hx-bg', '--hx-card', '--hx-raised'], 'a lit tile: on the page, a card, a raised layer'],
  };

  it('lays each outer wash on every ground it is drawn over, each set pinned here with its reason', () => {
    expect(Object.fromEntries(Object.entries(STACK_GROUNDS).map(([k, v]) => [k, [...v]]))).toEqual(Object.fromEntries(Object.entries(GROUND_SETS).map(([k, [v]]) => [k, [...v]])));
    // each ground of each outer wash is read on its own: a theme that differs from Hoody over that one ground only (every
    // other ground held at Hoody's own resolved colour, so a ground that follows another does not move with it) fails
    // over that ground and no other (in the mode where Hoody's wash is see-through: light's --hx-ok-t is opaque)
    const grounds = [...new Set(Object.values(STACK_GROUNDS).flat())];
    for (const [outer, gs] of Object.entries(STACK_GROUNDS))
      for (const g of gs) {
        const mode: Mode = colour(tokenMap(DEFAULT, 'light'), outer)[3] < 1 ? 'light' : 'dark';
        const hoody = tokenMap(DEFAULT, mode);
        const held = new Map([...hoody, ...grounds.map((x) => [x, textOf(colour(hoody, x))] as [string, string])]);
        const one = new Map([...held, [g, '#9a9a9a']]);
        const failing = new Set(stackedProblems(one, hoody).map((p) => / over (\S+):/.exec(p.slice(p.lastIndexOf(' over ')))![1]!));
        expect([...failing], `${outer} over ${g}`).toEqual([g]);
        expect(stackedProblems(one, hoody).some((p) => p.includes(` over ${outer} over ${g}:`)), `${outer} over ${g}`).toBe(true);
      }
    // the landing mark over the FAQ's own well: dark's well is its own colour (#282525), not the card's
    const dark = tokenMap(DEFAULT, 'dark');
    expect(textOf(colour(dark, '--hx-faq-well'))).not.toBe(textOf(colour(dark, '--hx-card')));
    const well = new Map([...dark, ['--hx-faq-well', '#9a9a9a']]);
    expect(stackedProblems(well, dark).map(pairOf)).toContain('stacked: --hx-muted on --hx-faq-bar-bg over --hx-selected over --hx-faq-well');
  });

  it("holds each backdrop to Hoody's own reading over it, and never to 4.5 where Hoody reads lower", () => {
    const hoody = new Map([['--hx-bg', '#ffffff'], ['--hx-raised', '#f0f0f0'], ['--hx-hover', 'rgb(0 0 0 / 10%)'], ['--hx-selected', 'rgb(0 0 0 / 10%)'], ['--hx-muted', '#777777']]);
    expect(stackedProblems(hoody, hoody)).toEqual([]);
    // a slightly darker page: every stack over it reads under Hoody's over the page, yet above Hoody's over the raised
    // layer (a floor taken from the worst backdrop would excuse it)
    const theme = new Map([...hoody, ['--hx-bg', '#fafafa']]);
    const onBg = stackRatio(theme, '--hx-muted', '--hx-hover', '--hx-hover', '--hx-bg')!;
    const hoodyBg = stackRatio(hoody, '--hx-muted', '--hx-hover', '--hx-hover', '--hx-bg')!;
    const hoodyRaised = stackRatio(hoody, '--hx-muted', '--hx-hover', '--hx-hover', '--hx-raised')!;
    expect(onBg).toBeLessThan(hoodyBg);
    expect(onBg).toBeGreaterThan(hoodyRaised);
    expect(hoodyBg).toBeLessThan(4.5);
    const got = stackedProblems(theme, hoody);
    const pairs = ['--hx-hover', '--hx-selected'].flatMap((o) => ['--hx-hover', '--hx-selected'].map((i) => `stacked: --hx-muted on ${i} over ${o} over --hx-bg`));
    expect(got.map(pairOf).sort()).toEqual(pairs.sort());
    expect(got.every((p) => p.endsWith(`under ${hoodyBg.toFixed(2)}:1`)), got.join('\n')).toBe(true);
  });

  it("Hoody's seeds through derive meet every floor, and Hoody's own map reads every stack (its passing is by construction)", () => {
    // the measured part: derive() rebuilds Hoody's map from Hoody's seeds, and that map is held to Hoody's readings
    for (const mode of MODES) {
      const t = madeMap(HOODY_SEEDS, mode);
      expect(stackedProblems(t, tokenMap(DEFAULT, mode)), mode).toEqual([]);
    }
    // by construction (each floor is at most Hoody's own reading, so Hoody's map always passes itself): what this part
    // proves is only that every stack of every outer, inner, ink and ground reads on Hoody's map in every mode and
    // highlight (no null skips one), so no floor falls back to a flat 4.5 for want of a token
    for (const mode of MODES)
      for (const hl of ['', ...HIGHLIGHTS]) {
        const h = tokenMap(DEFAULT, mode, hl);
        for (const outer of STACK_OUTER)
          for (const inner of STACK_INNER)
            for (const g of STACK_GROUNDS[outer]!) expect(stackRatio(h, '--hx-ink', inner, outer, g), `${mode} ${hl} ${inner} over ${outer} over ${g}`).not.toBeNull();
        expect(madeOf(h, mode, hl).filter((p) => familyOf(p) === 'stacked'), `${mode} ${hl}`).toEqual([]);
      }
  });

  it('a map that leaves out a token of a stack fails that stack rather than skipping it', () => {
    const t = madeMap(HOODY_SEEDS, 'dark');
    const holed = new Map([...t].filter(([k]) => k !== '--hx-tile-fill'));
    const got = stackedProblems(holed, tokenMap(DEFAULT, 'dark'));
    expect(got).toContain('stacked: --hx-muted on --hx-hover over --hx-tile-fill over --hx-card: a token is missing');
    expect(got.every((p) => p.endsWith(': a token is missing') && p.includes('--hx-tile-fill'))).toBe(true);
    // a token one of the four refers to (the FAQ's bar is var(--hx-table-head-bg) in the light looks): missing, not a throw
    const aliased = new Map([...madeMap(HOODY_SEEDS, 'light')].filter(([k]) => k !== '--hx-table-head-bg'));
    aliased.set('--hx-faq-bar-bg', 'var(--hx-table-head-bg)');
    const gone = stackedProblems(aliased, tokenMap(DEFAULT, 'light'));
    expect(gone).toContain('stacked: --hx-muted on --hx-faq-bar-bg over --hx-selected over --hx-faq-well: a token is missing');
    expect(gone.every((p) => p.endsWith(': a token is missing') && p.includes('--hx-faq-bar-bg'))).toBe(true);
    // the FAQ's hover is var(--hx-hover): leaving out --hx-hover fails its stacks too, by name
    const noHover = new Map([...madeMap(HOODY_SEEDS, 'dark')].filter(([k]) => k !== '--hx-hover'));
    const hov = stackedProblems(noHover, tokenMap(DEFAULT, 'dark'));
    expect(hov).toContain('stacked: --hx-muted on --hx-faq-hover over --hx-selected over --hx-faq-well: a token is missing');
    expect(hov.every((p) => p.endsWith(': a token is missing'))).toBe(true);
    // a value that is there but no colour still throws
    aliased.set('--hx-table-head-bg', 'rgb(255. 0 0)');
    expect(() => stackedProblems(aliased, tokenMap(DEFAULT, 'light'))).toThrow('not a plain colour');
  });
});

describe('the stacked-wash census', () => {
  it('every see-through layer the stylesheets paint as a ground is a wash content is read on, or an edge named with why', () => {
    const all = layerClasses(SHEETS, LAYERS, HOODY_LIGHT);
    const painted = all.painted;
    const unnamed = [...painted].filter((t) => !WASH_TOKENS.includes(t) && !(t in EDGE_TOKENS) && !(t in STANDS_FOR)).sort();
    expect(unnamed, 'a see-through ground no table names').toEqual([]);
    const unused = [...WASH_TOKENS, ...Object.keys(EDGE_TOKENS), ...Object.keys(STANDS_FOR)].filter((t) => !painted.has(t)).sort();
    expect(unused, 'a named layer no stylesheet paints').toEqual([]);
    for (const k of Object.keys(EDGE_AS_WASH)) expect(all.byKey.has(k), k).toBe(true);
    // the blocks it cannot name an element for: the scroll bar's thumb (an edge), and those named here
    expect(all.unnamed.filter((u) => !/::-webkit-scrollbar-thumb/.test(u) && !UNNAMED_BLOCKS.some(([re]) => re.test(u)))).toEqual([]);
    for (const [re, why] of UNNAMED_BLOCKS) expect(all.unnamed.some((u) => re.test(u)), why).toBe(true);
  });

  it('a wash by a second name is, wherever it is see-through, exactly the wash it stands for', () => {
    for (const [name, t] of everyMap()) for (const [second, first] of Object.entries(STANDS_FOR)) {
      if (colour(t, second)[3] < 1) expect(textOf(colour(t, second)), `${name}: ${second}`).toBe(textOf(colour(t, first)));
    }
    // planted: a second name that paints a menu's focused row is laid as --pop-hover
    const css = '.row:hover { background: var(--menu-hover); }\n';
    expect([...washClasses(layerClasses([{ file: 'zz-planted/P.module.css', css }], LAYERS, HOODY_LIGHT)).byKey.get(P('row'))!]).toEqual(['--pop-hover']);
  });

  it("finds the stack of a ghost button's hover and press inside a selected table row", () => {
    const { lc, stacks } = hubCensus();
    const chain = [...stacks].find((c) => c.split(SEP).length === 2 && c.startsWith('kit/data/DataTable.module.css ') && c.includes('kit/data/DataTable.module.css .selected') && c.endsWith(`${SEP}${BUTTON_KEYS}`));
    expect(chain).toBeDefined();
    const [row, button] = layersOf(lc, chain!);
    expect(row).toContain('--hx-selected');
    expect(button).toEqual(expect.arrayContaining(['--hx-hover', '--hx-press']));
  }, 600000);

  it('the washes rules.ts does not judge read as well inside and outside another as those it does, in every look', () => {
    expect(readHereUnder()).toEqual([]);
    // the charcoal sidebar, whose dark ground the menu's words are not made for, is set by nothing (everyMap)
    expect(StackCensus.sourceFiles().filter((f) => /data-hx-sidebar|hxSidebar/.test(readFileSync(f, 'utf8'))).map(relOf)).toEqual([]);
    // planted: a hover twice as strong is found, in the menu and on the page
    const strong = readHereUnder((t) => new Map([...t, ['--nav-hover', 'rgb(128 128 128 / 70%)']]));
    expect(strong.some((p) => p.includes(' over --nav-hover over the sidebar'))).toBe(true);
    expect(strong.some((p) => p.includes(' on --nav-hover over --hx-selected over '))).toBe(true);
    expect(readHereUnder((t) => new Map([...t, ['--run-ground', 'rgb(128 128 128 / 90%)']])).some((p) => p.includes(' over --run-ground over '))).toBe(true);
    expect(readHereUnder((t) => new Map([...t, ['--window-list-bg', 'rgb(128 128 128 / 90%)']])).some((p) => p.includes(' over --window-list-bg over '))).toBe(true);
  });

  it('every wash found outside another is in STACK_OUTER and every one inside another in STACK_INNER, and no entry is unused', () => {
    const { lc, stacks } = hubCensus();
    const pairs = [...tokenPairs(lc, stacks)];
    const outer = new Set(pairs.map((p) => p.split(' > ')[0]!));
    const inner = new Set(pairs.map((p) => p.split(' > ')[1]!));
    // every wash found is judged by rules.ts, or read here (READ_HERE); one rules.ts still judges though no stylesheet
    // paints it any more is named with why (STILL_JUDGED), and leaves that table when it is painted again
    const judged = (list: readonly string[]) => [...list.filter((t) => !(t in STILL_JUDGED)), ...Object.keys(READ_HERE)];
    expect([...outer].sort()).toEqual(judged(STACK_OUTER).sort());
    expect([...inner].filter((t) => !(t in READ_HERE)).sort()).toEqual(STACK_INNER.filter((t) => !(t in STILL_JUDGED)).sort());
    for (const t of Object.keys(STILL_JUDGED)) expect(layerClasses(SHEETS, LAYERS, HOODY_LIGHT).painted.has(t), t).toBe(false);
    for (const o of STACK_OUTER) expect(STACK_GROUNDS[o]?.length, o).toBeGreaterThan(0);
    expect(Object.keys(STACK_GROUNDS).sort()).toEqual([...STACK_OUTER].sort());
  }, 600000);

  it("a page's tag in the menu has no remove button", () => {
    // the menu's one Tag, with nothing handed to it: no onRemove, so no button in the row
    expect(readFileSync(join(SRC, 'shell/Sidebar.tsx'), 'utf8').match(/<Tag\b[^>]*>/g)).toEqual(['<Tag>']);
  });

  it("the word of a page's tag in the menu reads at 4.5:1 on its row at rest, hovered, pressed, current and focused, in every look", () => {
    const css = readFileSync(join(SRC, 'shell/Sidebar.module.css'), 'utf8');
    const root = postcss.parse(css);
    // one rule colours it, and the focus ring changes neither the row's ink nor its ground
    const colouring: string[] = [];
    root.walkDecls(/^(?:color|background.*|opacity|filter)$/, (d) => {
      const r = d.parent as Container;
      if (r.type === 'rule' && (r as Rule).selector.includes('itemTag')) colouring.push((r as Rule).selector);
    });
    expect([...new Set(colouring)]).toEqual([MENU_TAG]);
    expect(saidOf(root, '.item[data-focus-visible]', 'box-shadow')).not.toBeNull();
    for (const prop of ['color', 'background']) expect(saidOf(root, '.item[data-focus-visible]', prop), prop).toBeNull();
    expect(menuTagReadings(css).length).toBeGreaterThan(LOOK_NAMES.length * MODES.length * MENU_ROW.length);
    expect(menuTagUnder(css)).toEqual([]);
    // a word too pale, and a ground too near its ink, are found
    const planted = (from: string, to: string) => {
      const at = css.indexOf(from, css.indexOf(`${MENU_TAG} {`));
      return css.slice(0, at) + to + css.slice(at + from.length);
    };
    const pale = menuTagUnder(planted('color: inherit', 'color: var(--nav-rule)'));
    for (const state of MENU_ROW.map(([s]) => s)) expect(pale.some((p) => p.startsWith(`hoody light, sidebar, ${state}: `)), state).toBe(true);
    expect(menuTagUnder(planted('background: transparent', 'background: var(--nav-text)'))).not.toEqual([]);
  });

  it('a planted wash on a :has() subject over a hovered child is found', () => {
    const css = ".box:has(button[aria-pressed='true']) { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n";
    const tsx = `${PLANT_IMPORTS}export function P() { return <div className={s.box}><button className={s.item} aria-pressed="true">x</button></div>; }\n`;
    expect(plantedStacks(css, tsx)).toEqual([`${P('box')}${SEP}${P('item')}`]);
  });

  it('a planted kit button inside a selected box, and inside the card rail, is found', () => {
    const css = '.box { background: var(--hx-selected); }\n.rail { background: var(--hx-card-rail); }\n';
    const tsx = `${PLANT_IMPORTS}export function P() { return <><div className={s.box}><Button variant="ghost">x</Button></div><div className={s.rail}><Button variant="ghost">y</Button></div></>; }\n`;
    expect(plantedStacks(css, tsx)).toEqual([`${P('box')}${SEP}${BUTTON_KEYS}`, `${P('rail')}${SEP}${BUTTON_KEYS}`]);
  });

  it('a component loaded lazily is the one it loads; a lazy load it cannot follow is unread', () => {
    const css = '.box { background: var(--hx-selected); }\n';
    const lazyTsx = `${PLANT_IMPORTS}import { lazy } from 'react';\ndeclare const where: string;\nconst B = lazy(() => import('../kit/controls/Button').then((m) => ({ default: m.Button })));\nconst C = lazy(() => import(where));\nexport function P() { return <><div className={s.box}><B variant="ghost">x</B></div><div className={s.box}><C /></div></>; }\n`;
    const c = plantedCensus(css, lazyTsx);
    expect([...c.found].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}${BUTTON_KEYS}`]);
    expect([...c.unreadUnder].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:8 <C>`]);
    // the Hub's own shape (pages/ai/tab.tsx: lazy(() => import('./agents/AgentsView').then(…))) is followed
    const hub = plantedCensus('', '');
    const tab = hub.info(join(SRC, 'pages/ai/tab.tsx'));
    expect(hub.lazyOf(`${tab.path}#AgentsView`)).toBe(`${join(SRC, 'pages/ai/agents/AgentsView.tsx')}#AgentsView`);
    expect(hub.lazyOf(`${tab.path}#SkillsView`)).not.toBeNull();
    // the kit's lazyPanel(() => import(…), 'Name'): that export (pages/vms/view.tsx VmScreen)
    const panelTsx = `${PLANT_IMPORTS}import { lazyPanel } from '../kit/lazyPanel';\nconst L = lazyPanel(() => import('../kit/controls/Button'), 'Button');\nexport function P() { return <div className={s.box}><L variant="ghost">x</L></div>; }\n`;
    expect(plantedStacks(css, panelTsx)).toEqual([`${P('box')}${SEP}${BUTTON_KEYS}`]);
    const vms = hub.info(join(SRC, 'pages/vms/view.tsx'));
    expect(hub.lazyOf(`${vms.path}#VmScreen`)).toBe(`${join(SRC, 'pages/vms/parts/VmScreen.tsx')}#VmScreen`);
  });

  it('a lazy component made once and kept in a variable of its file is the one it loads; one set twice, or a class made that way, is unread', () => {
    const css = '.box { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n';
    const head = `${PLANT_IMPORTS}import { Component, lazy, type ComponentType } from 'react';\nlet kept: ComponentType<{ variant: string; children: ReactNode }> | null = null;\n`;
    const load = "lazy(() => import('../kit/controls/Button').then((m) => ({ default: m.Button })))";
    const draw = 'export function P() { const W = get(); return <div className={s.box}><W variant="ghost">x</W></div>; }\n';
    const once = plantedCensus(css, `${head}function get() { kept ??= ${load}; return kept; }\n${draw}`);
    expect([...once.found].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}${BUTTON_KEYS}`]);
    expect([...once.unreadUnder].filter((x) => x.includes('zz-planted/'))).toEqual([]);
    // set anywhere else too: what it holds is not known
    const twice = plantedCensus(css, `${head}export function put(c: typeof kept) { kept = c; }\nfunction get() { kept ??= ${load}; return kept; }\n${draw}`);
    expect([...twice.unreadUnder].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:8 <W>`]);
    // set through a pattern or by a loop: the same
    for (const write of ['[kept] = [c];', '({ kept } = { kept: c });', 'for (kept of [c]) break;']) {
      const pattern = plantedCensus(css, `${head}export function put(c: typeof kept) { ${write} }\nfunction get() { kept ??= ${load}; return kept; }\n${draw}`);
      expect([...pattern.unreadUnder].filter((x) => x.includes('zz-planted/')), write).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:8 <W>`]);
    }
    // held in a local that is no const: another may be put there before it is drawn
    const moved = plantedCensus(css, `${head}function get() { kept ??= ${load}; return kept; }\nexport function P({ other }: { other?: NonNullable<typeof kept> }) { let W = get(); if (other) W = other; return <div className={s.box}><W variant="ghost">x</W></div>; }\n`);
    expect([...moved.unreadUnder].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:7 <W>`]);
    // a class made that way (Composed.tsx's boundary) is unread, but what it is handed is read under the wash
    const cls = plantedCensus(css, `${head}function get() { kept ??= class extends Component<{ variant: string; children: ReactNode }> { override render() { return this.props.children; } }; return kept; }\nexport function P() { const W = get(); return <div className={s.box}><W variant=""><span className={s.item}>x</span></W></div>; }\n`);
    expect([...cls.unreadUnder].filter((x) => x.includes('zz-planted/')).length).toBeGreaterThan(0);
    expect([...cls.found].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}${P('item')}`]);
  }, 600000);

  it('a planted washed container, its children handed in by a caller, and a stack of three, are found', () => {
    const css = '.wrap { background: var(--hx-selected); }\n.box { background: var(--hx-hover); }\n.item:hover { background: var(--hx-hover); }\n';
    const tsx = `${PLANT_IMPORTS}function Wrap({ children }: { children: ReactNode }) { return <div className={s.wrap}>{children}</div>; }\nexport function P() { return <><Wrap><span className={s.item}>x</span></Wrap><div className={s.box}><Wrap><span className={s.item}>y</span></Wrap></div></>; }\n`;
    expect(plantedStacks(css, tsx)).toEqual([`${P('box')}${SEP}${P('wrap')}`, `${P('box')}${SEP}${P('wrap')}${SEP}${P('item')}`, `${P('wrap')}${SEP}${P('item')}`]);
  });

  it('content in a portal starts on its own ground, and a prop the container does not draw is not under it', () => {
    const css = '.wrap { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n';
    const tsx = `${PLANT_IMPORTS}import { Popover } from 'react-aria-components';\nfunction Wrap({ title, children }: { title: ReactNode; children: ReactNode }) { return <><h2>{title}</h2><div className={s.wrap}>{children}</div></>; }\nexport function P() { return <><div className={s.wrap}><Popover><span className={s.item}>x</span></Popover></div><Wrap title={<span className={s.item}>t</span>}>c</Wrap></>; }\n`;
    expect(plantedStacks(css, tsx)).toEqual([]);
  });

  it('a planted kit button reached through a namespace import, and a layer attribute set from code, are found', () => {
    const css = '.box { background: var(--hx-selected); }\n[data-p-on] { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n';
    const tsx = `${PLANT_IMPORTS}import * as K from '../kit/controls/Button';\nimport { useEffect, useRef } from 'react';\nfunction mark(el: HTMLElement) { el.setAttribute('data-p-on', ''); }\nfunction later(el: HTMLElement) { mark(el); }\nexport function P() { const r = useRef<HTMLDivElement>(null); useEffect(() => later(r.current!)); return <><div className={s.box}><K.Button variant="ghost">x</K.Button></div><div ref={r}><span className={s.item}>y</span></div></>; }\n`;
    expect(plantedStacks(css, tsx)).toEqual([`[data-p-on]${SEP}${P('item')}`, `${P('box')}${SEP}${BUTTON_KEYS}`]);
  });

  it("finds a settings section's landing mark (markHere sets data-hub-here from code) over the controls in it, and traces every such set", () => {
    const { lc, stacks, census } = hubCensus();
    const im = census.imperativeKeys();
    // the mark has one caller (scrollSettingsSection), which hands it what its own callers found: a settings section
    // ([data-section]), a part of one, landed on by its own place ([data-hub-section="sub"]), the page's body, and
    // Billing's parts by their ids. The FAQ is a window of its own now (Faq.tsx): no mark lands on it
    expect(StackCensus.sourceFiles().filter((f) => /\bmarkHere\(/.test(readFileSync(f, 'utf8'))).map(relOf)).toEqual(['kit/layouts/Layouts.tsx', 'kit/layouts/hereMark.ts']);
    expect([...im.refs.keys()].map((k) => k.replace(`${SRC}/`, ''))).toEqual([]);
    expect([...im.ids.keys()].sort()).toEqual(['t:subscriptions', 't:usage', 't:wallet']);
    expect([...im.attrs.keys()].sort()).toEqual(['data-hub-section', 'data-page-body', 'data-section']);
    // a settings section found by that query carries the mark on its own element, over a button and a check box in it
    for (const inner of [BUTTON_KEYS, 'kit/forms/fields.module.css .checkbox']) {
      const viaQuery = `[data-hub-here]${SEP}${inner}`;
      expect(stacks.has(viaQuery), viaQuery).toBe(true);
    }
    expect([...census.where.get(`[data-hub-here]${SEP}${BUTTON_KEYS}`)!].map(relOf)).toContain('kit/layouts/Layouts.tsx#SettingsPage');
    expect([...im.untraced].filter((u) => !IMPERATIVE_UNTRACED.some(([re]) => re.test(u))).sort()).toEqual([]);
    for (const [re, why] of IMPERATIVE_UNTRACED) expect([...im.untraced].some((u) => re.test(u)), why).toBe(true);
    // the marks set through a name (IMPERATIVE_UNTRACED): their callers are these, and none names a layer
    // (a caller takes them from their own file or, by name, from the kit: kit/index.ts only passes one on and names no mark)
    const takesMarks = (text: string) => /\bfrom '[^']*\/(?:tells|openMarks)'/.test(text) || /^import\b[^;'{]*\{[^}]*\b(?:holds|tells|lacks|openMarks)\b[^}]*\}\s*from '(?:@kit|[^']*\/kit|\.\.?(?:\/\.\.)*)(?:\/index)?'/m.test(text);
    expect(StackCensus.sourceFiles().filter((f) => takesMarks(readFileSync(f, 'utf8'))).map(relOf).filter((f) => f !== 'kit/index.ts')).toEqual(MARK_CALLERS);
    for (const f of MARK_CALLERS) for (const a of lc.attrs) expect(readFileSync(join(SRC, f), 'utf8'), `${f} ${a}`).not.toContain(`'${a.slice(1, -1)}'`);
    expect(readFileSync(join(SRC, 'shell/bar/give.ts'), 'utf8')).toContain("const STEP = ['give', 'giveAi', 'names'] as const;");
    // a landing (smooth false) never marks
    expect(readFileSync(join(SRC, 'kit/layouts/Layouts.tsx'), 'utf8')).toMatch(/if \(smooth\) \{\n\s+if \([^\n]+\) markHere\(el\);/);
    expect(readFileSync(join(SRC, 'pages/account/parts/AccountTabs.tsx'), 'utf8')).toContain('const land = () => scrollSettingsSection(target, false);');
    // the AI page's reason (IMPERATIVE_UNTRACED) holds for the function as it is: a card, else a part of one (`inner` is
    // for focus and marks nothing). Changed? Read the reason again before you change it here.
    const sf = ts.createSourceFile('sectionEl.ts', readFileSync(join(SRC, 'pages/ai/parts/sectionEl.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
    const body = sf.statements.find(ts.isFunctionDeclaration)!.body!;
    expect(ts.createPrinter({ removeComments: true }).printNode(ts.EmitHint.Unspecified, body, sf).replace(/\s+/g, ' ')).toBe([
      '{ const name = CSS.escape(id);',
      'const el = document.querySelector<HTMLElement>(`[data-section="${name}"]`) ?? document.querySelector<HTMLElement>(`[data-section] [data-place="${name}"]`);',
      "return inner ? el?.querySelector<HTMLElement>(inner) ?? el?.closest('[data-section]')?.querySelector<HTMLElement>(inner) ?? null : el; }",
    ].join(' '));
  }, 600000);

  it('no tag the census cannot read (a component handed in or held in a variable) sits under a wash, but those named here', () => {
    const { census } = hubCensus();
    // those it cannot read draw components the census reads on their own, from their root
    expect(census.untraced.size).toBeGreaterThan(0);
    // the one named: the web's dock head is null
    expect(readFileSync(join(SRC, 'ask/dockHead.tsx'), 'utf8')).toContain('export const termHead: DockHeadParts | null = null;');
    expect([...census.unreadUnder].filter((u) => !UNTRACED_TAGS.some(([re]) => re.test(u))).sort()).toEqual([]);
    // the page template's boundary draws what it is handed and nothing of its own
    expect(readFileSync(join(SRC, 'kit/layouts/composed/Composed.tsx'), 'utf8')).toContain('return this.state.failed ? this.props.fallback() : this.props.children;');
    for (const [re, why] of UNTRACED_TAGS) if (!KEPT_TAGS.test(re.source)) expect([...census.unreadUnder].some((u) => re.test(u)), why).toBe(true);
    // What is read from its own root (OWN_ROOT) cannot draw the shell's top bar or the dev toolbar: every other wash is
    // read under each outer one, by rules.ts or here.
    const { lc } = hubCensus();
    const outside = WASH_TOKENS.filter((w) => !(STACK_INNER as readonly string[]).includes(w) && !(w in READ_HERE)).sort();
    expect(outside).toEqual(['--hx-app-hover', '--hx-topbar-pick-hover']);
    const pick = '--hx-topbar-pick-hover';
    expect([...lc.byKey].filter(([, ts_]) => ts_.has(pick)).map(([k]) => k).sort()).toEqual([
      'shell/Switchers.module.css .trigger', 'shell/TopBar.module.css .fullAI',
    ]);
    const painters = [...lc.byKey].filter(([, ts_]) => outside.some((w) => w !== pick && ts_.has(w))).map(([k]) => k.slice(0, k.indexOf(' ')));
    expect([...new Set(painters)].filter((f) => !/^app\/DevToolbar\.module\.css$/.test(f))).toEqual([]);
    // a planted one under a wash is caught; a component handed in as a prop is read where it is handed in
    const css = '.box { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n';
    const tsx = `${PLANT_IMPORTS}import type { ComponentType } from 'react';\ndeclare const held: { Inner: ComponentType };\nfunction Item() { return <span className={s.item}>i</span>; }\nfunction Wrap({ Inner }: { Inner: ComponentType }) { return <div className={s.box}><Inner /></div>; }\nexport function P() { return <><div className={s.box}><held.Inner /></div><Wrap Inner={Item} /></>; }\n`;
    const c = plantedCensus(css, tsx);
    expect([...c.unreadUnder]).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:8 <held.Inner>`]);
    expect([...c.found].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}${P('item')}`]);
    // SoftRow, named above, hides nothing: a wash in it is found under the wash around it, and so is one its own class paints
    expect(readFileSync(join(SRC, 'kit/controls/SoftRow.tsx'), 'utf8')).toContain("type Tag = 'span' | 'div' | 'nav' | 'dl';");
    const row = (jsx: string) => plantedStacks(css, `${PLANT_IMPORTS}import { SoftRow } from '../kit/controls/SoftRow';\nexport function P() { return <div className={s.box}>${jsx}</div>; }\n`);
    expect(row('<SoftRow as="div"><span className={s.item}>i</span></SoftRow>')).toEqual([`${P('box')}${SEP}${P('item')}`]);
    expect(row('<SoftRow className={s.item}>i</SoftRow>')).toEqual([`${P('box')}${SEP}${P('item')}`]);
  }, 600000);

  it('only token tables and the CutFrame specimen name a layer in a string', () => {
    const { census } = hubCensus();
    const named = (u: string) => Object.keys(WASH_IN_CODE).some((f) => u.startsWith(`${f}:`));
    // The gallery prints the default edge and the edge of a state as monospace facts. Pin the two strings to those rows.
    const gallery = 'kit/gallery/drafty.tsx';
    const rows = readFileSync(join(SRC, gallery), 'utf8').split('\n').map((s) => s.trim());
    const facts = [['hook.default', '--hx-panel-line'], ['hook.state', '--hx-verdict-edge']].map(([label, token]) => {
      const line = rows.indexOf(`{ label: t('${label}'), value: 'var(${token})', mono: true },`);
      expect(line, label).toBeGreaterThanOrEqual(0);
      return `${gallery}:${line + 1} ${token}`;
    });
    // (the edge of a state is drawn as a border only, so no table above names it: it is asked for here)
    expect(census.tokenStrings([...WASH_TOKENS, ...Object.keys(EDGE_TOKENS), ...Object.keys(STANDS_FOR), '--hx-verdict-edge']).filter((u) => !named(u)).sort()).toEqual(facts.sort());
    // a planted inline style is caught, in a .tsx and in a .js file; the census reads the Hub's JavaScript too
    const c = plantedCensus('', `export function P() { return <div style={{ background: 'var(--nav-hover)' }}>x</div>; }\n`);
    expect(c.tokenStrings([...WASH_TOKENS])).toEqual(['zz-planted/P.tsx:1 --nav-hover']);
    c.info(join(PLANT_DIR, 'Q.js'), "export const q = { background: 'var(--hx-selected)' };\n");
    expect(c.tokenStrings([...WASH_TOKENS])).toEqual(['zz-planted/P.tsx:1 --nav-hover', 'zz-planted/Q.js:1 --hx-selected']);
    expect(StackCensus.sourceFiles().map(relOf)).toContain('core/run-open/run-open-core.js');
  }, 600000);

  it('a layer set from a callback ref, through dataset[…], or as a class handed to a helper is found; one it cannot trace is reported', () => {
    const css = '[data-p-on] { background: var(--hx-selected); }\n.box { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n';
    const imports = `${PLANT_IMPORTS}import { useEffect, useRef } from 'react';\n`;
    const on = [`[data-p-on]${SEP}${P('item')}`];
    expect(plantedStacks(css, `${imports}export function P() { return <div ref={(el) => { el?.setAttribute('data-p-on', ''); }}><span className={s.item}>a</span></div>; }\n`)).toEqual(on);
    expect(plantedStacks(css, `${imports}export function P() { return <div ref={(el) => { if (el) el.dataset['pOn'] = ''; }}><span className={s.item}>a</span></div>; }\n`)).toEqual(on);
    expect(plantedStacks(css, `${imports}const mark = (el: HTMLElement | null) => el?.toggleAttribute('data-p-on', true);\nexport function P() { return <div ref={mark}><span className={s.item}>a</span></div>; }\n`)).toEqual(on);
    expect(plantedStacks(css, `${imports}function put(el: HTMLElement, c: string) { el.classList.add(c); }\nexport function P() { const r = useRef<HTMLDivElement>(null); useEffect(() => put(r.current!, s.box)); return <div ref={r}><span className={s.item}>a</span></div>; }\n`)).toEqual([`${P('box')}${SEP}${P('item')}`]);
    // an element handed to a function no call reaches, a class handed to one, and a dataset key it cannot read
    const lost = plantedCensus(css, `${imports}function a(el: HTMLElement) { el.setAttribute('data-p-on', ''); }\nfunction b(el: HTMLElement, c: string) { el.classList.add(c); }\nexport const keep = [a, b];\nexport function P(k: string) { const r = useRef<HTMLDivElement>(null); useEffect(() => { r.current!.dataset[k] = ''; }); return <div ref={r} />; }\n`);
    expect([...lost.imperativeKeys().untraced].filter((u) => u.startsWith('zz-planted/')).sort()).toEqual(['zz-planted/P.tsx:5 parameter 0 of a function no call reaches', 'zz-planted/P.tsx:6 class c', 'zz-planted/P.tsx:8 dataset[k]']);
  });

  it('content drawn inside a component handed in as a prop is under that component, and a component held from a call is unread', () => {
    const css = '.box { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n';
    const tsx = `${PLANT_IMPORTS}import type { ComponentType } from 'react';\ndeclare function getWidget(): ComponentType;\nconst W = getWidget();\nfunction Box({ children }: { children: ReactNode }) { return <div className={s.box}>{children}</div>; }\nfunction Wrap({ Frame, children }: { Frame: ComponentType<{ children: ReactNode }>; children: ReactNode }) { return <Frame>{children}</Frame>; }\nfunction On({ Frame, children }: { Frame: ComponentType<{ children: ReactNode }>; children: ReactNode }) { return <Wrap Frame={Frame}>{children}</Wrap>; }\nexport function P() { return <><Wrap Frame={Box}><span className={s.item}>x</span></Wrap><On Frame={Box}><i className={s.item}>y</i></On><div className={s.box}><W /></div></>; }\n`;
    const c = plantedCensus(css, tsx);
    expect([...c.found].filter((x) => x.includes('zz-planted/')).sort()).toEqual([`${P('box')}${SEP}${P('item')}`]);
    // both Wrap and On lay it: drop the item from On's content and the stack is still found through Wrap alone
    expect([...c.unreadUnder].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:10 <W>`]);
    const onOnly = plantedCensus(css, tsx.replace('<Wrap Frame={Box}><span className={s.item}>x</span></Wrap>', ''));
    expect([...onOnly.found].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}${P('item')}`]);
  });

  it('a class handed on through two helpers, a callback ref also called, an aliased or unread component in a prop, JSX handed to a helper, an anonymous default export', () => {
    const css = '[data-p-on] { background: var(--hx-selected); }\n.box { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n.row:hover { background: var(--hx-hover); }\n';
    const imports = `${PLANT_IMPORTS}import type { ComponentType } from 'react';\nimport { useEffect, useRef } from 'react';\n`;
    const boxItem = [`${P('box')}${SEP}${P('item')}`];
    const on = [`[data-p-on]${SEP}${P('item')}`];
    // a class handed on through two helpers
    expect(plantedStacks(css, `${imports}function put(el: HTMLElement, c: string) { el.classList.add(c); }\nfunction via(el: HTMLElement, c: string) { put(el, c); }\nexport function P() { const r = useRef<HTMLDivElement>(null); useEffect(() => via(r.current!, s.box)); return <div ref={r}><span className={s.item}>a</span></div>; }\n`)).toEqual(boxItem);
    // a callback ref the code also calls on another element
    expect(plantedStacks(css, `${imports}const mark = (el: HTMLElement | null) => el?.setAttribute('data-p-on', '');\nexport function P() { useEffect(() => { mark(document.body); }); return <div ref={mark}><span className={s.item}>a</span></div>; }\n`)).toEqual(on);
    // a callback ref that hands its element to a helper
    expect(plantedStacks(css, `${imports}function mark(el: HTMLElement | null) { el?.setAttribute('data-p-on', ''); }\nexport function P() { return <div ref={(el) => mark(el)}><span className={s.item}>a</span></div>; }\n`)).toEqual(on);
    // a query for a list of selectors: each alternative
    expect(plantedStacks(css, `${imports}export function P() { useEffect(() => { document.querySelector('[data-p-x], #p-id')?.setAttribute('data-p-on', ''); }); return <><div data-p-x=""><span className={s.item}>a</span></div><div id="p-id"><span className={s.row}>b</span></div></>; }\n`)).toEqual([...on, `[data-p-on]${SEP}${P('row')}`]);
    // a component handed in a prop under another name (const F = Frame), and ones held from calls it cannot follow
    const comp = plantedCensus(css, `${imports}declare function getWidget(k?: string): ComponentType<{ children: ReactNode }>;\nconst W = getWidget();\nfunction Box({ children }: { children: ReactNode }) { return <div className={s.box}>{children}</div>; }\nfunction Wrap({ Frame, children }: { Frame: ComponentType<{ children: ReactNode }>; children: ReactNode }) { return <div className={s.box}><Frame>{children}</Frame></div>; }\nfunction Alias({ Frame, children }: { Frame: ComponentType<{ children: ReactNode }>; children: ReactNode }) { const F = Frame; return <F>{children}</F>; }\nexport function P({ k }: { k: string }) { const V = getWidget(k); return <><Wrap Frame={W}>x</Wrap><Wrap Frame={V}>y</Wrap><Alias Frame={Box}><span className={s.item}>z</span></Alias></>; }\n`);
    expect([...comp.found].filter((x) => x.includes('zz-planted/'))).toEqual(boxItem);
    expect([...comp.unreadUnder].filter((x) => x.includes('zz-planted/')).sort()).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:11 <V>`, `${P('box')}${SEP}?zz-planted/P.tsx:11 <W>`]);
    // JSX handed to a helper is drawn where the helper draws it
    expect(plantedStacks(css, `${imports}function wrap(x: ReactNode) { return <div className={s.box}>{x}</div>; }\nexport function P() { return <section>{wrap(<span className={s.item}>a</span>)}</section>; }\n`)).toEqual(boxItem);
    // an anonymous default export is read
    expect(plantedStacks(css, `${imports}export default () => <div className={s.box}><span className={s.item}>a</span></div>;\n`)).toEqual(boxItem);
    // every binding that lays a stack is kept
    const two = plantedCensus(css, `${imports}export function A() { return <div className={s.box}><span className={s.item}>a</span></div>; }\nexport function B() { return <div className={s.box}><span className={s.item}>b</span></div>; }\n`);
    expect([...two.where.get(boxItem[0]!)!].map(relOf).sort()).toEqual(['zz-planted/P.tsx#A', 'zz-planted/P.tsx#B']);
  });

  it('a wash named through var(${…}), a style from either side of ?? or ||, a spread style, a style from a declared function, a default-import portal', () => {
    const { lc } = hubCensus();
    const washes = [...WASH_TOKENS, ...Object.keys(EDGE_TOKENS)];
    const c = plantedCensus('', `import ReactDOM from 'react-dom';\ndeclare function pick(): object;\nconst custom = pick();\nexport function P({ tone, el }: { tone: string; el: HTMLElement }) { return <><div style={{ background: \`var(\${tone})\` }} /><div style={custom ?? {}} /><div {...{ style: { background: tone } }} />{ReactDOM.createPortal(<b />, el)}</>; }\n`);
    expect(c.inlineStyles(washes, lc.bgVars).filter((u) => u.startsWith('zz-planted/'))).toEqual(['zz-planted/P.tsx:4 background: `var(${tone})`', 'zz-planted/P.tsx:4 background: tone', 'zz-planted/P.tsx:4 style pick()']);
    expect(c.portalCalls().filter((u) => u.startsWith('zz-planted/'))).toEqual(['zz-planted/P.tsx el']);
  }, 600000);

  it('JSX handed to a helper in a name or a call, a prop component under another name, an alias of an unread one, a class through a local or `!` or setAttribute, a ref stored by a callback, a named id, targets on no element, re-exported modules', () => {
    const css = '[data-p-on] { background: var(--hx-selected); }\n.box { background: var(--hx-selected); }\n.item:hover { background: var(--hx-hover); }\n';
    const imports = `${PLANT_IMPORTS}import type { ComponentType } from 'react';\nimport { useEffect, useRef } from 'react';\n`;
    const boxItem = [`${P('box')}${SEP}${P('item')}`];
    const on = [`[data-p-on]${SEP}${P('item')}`];
    const wrap = 'function wrap(x: ReactNode) { return <div className={s.box}>{x}</div>; }\n';
    // JSX held in a name, and returned by a call, handed to a helper
    expect(plantedStacks(css, `${imports}${wrap}export function P() { const node = <span className={s.item}>a</span>; return <section>{wrap(node)}</section>; }\n`)).toEqual(boxItem);
    expect(plantedStacks(css, `${imports}${wrap}function render() { return <span className={s.item}>a</span>; }\nexport function P() { return <section>{wrap(render())}</section>; }\n`)).toEqual(boxItem);
    // a component's prop under another name (const F = props.Frame): what is drawn inside it is under it
    expect(plantedStacks(css, `${imports}function Box({ children }: { children: ReactNode }) { return <div className={s.box}>{children}</div>; }\nfunction Alias(props: { Frame: ComponentType<{ children: ReactNode }>; children: ReactNode }) { const F = props.Frame; return <F>{props.children}</F>; }\nexport function P() { return <Alias Frame={Box}><span className={s.item}>z</span></Alias>; }\n`)).toEqual(boxItem);
    // another name for a component held from a call it cannot follow is unread too
    const alias = plantedCensus(css, `${imports}declare function getWidget(): ComponentType<{ children: ReactNode }>;\nconst W = getWidget();\nconst A = W;\nfunction Wrap({ Frame, children }: { Frame: ComponentType<{ children: ReactNode }>; children: ReactNode }) { return <div className={s.box}><Frame>{children}</Frame></div>; }\nexport function P() { return <Wrap Frame={A}>x</Wrap>; }\n`);
    expect([...alias.unreadUnder].filter((x) => x.includes('zz-planted/'))).toEqual([`${P('box')}${SEP}?zz-planted/P.tsx:10 <A>`]);
    // a class parameter copied to a local, one with `!`, and a class set with setAttribute('class', …)
    const use = (body: string) => `export function P() { const r = useRef<HTMLDivElement>(null); useEffect(() => { ${body} }); return <div ref={r}><span className={s.item}>a</span></div>; }\n`;
    expect(plantedStacks(css, `${imports}function put(el: HTMLElement, c: string) { const k = c; el.classList.add(k); }\n${use('put(r.current!, s.box);')}`)).toEqual(boxItem);
    expect(plantedStacks(css, `${imports}function put(el: HTMLElement, c?: string) { el.classList.add(c!); }\n${use('put(r.current!, s.box);')}`)).toEqual(boxItem);
    expect(plantedStacks(css, `${imports}${use("r.current!.setAttribute('class', s.box);")}`)).toEqual(boxItem);
    // a callback ref that stores its element in a ref the code then marks
    expect(plantedStacks(css, `${imports}export function P() { const r = useRef<HTMLDivElement | null>(null); useEffect(() => { r.current?.setAttribute('data-p-on', ''); }); return <div ref={(el) => { r.current = el; }}><span className={s.item}>a</span></div>; }\n`)).toEqual(on);
    // an element whose id is a name for a string
    expect(plantedStacks(css, `${imports}const ID = 'p-id';\nexport function P() { useEffect(() => { document.getElementById('p-id')?.setAttribute('data-p-on', ''); }); return <div id={ID}><span className={s.item}>a</span></div>; }\n`)).toEqual(on);
    // a ref, an id and an attribute no element carries: untraced
    const none = plantedCensus(css, `${imports}export function P() { const r = useRef<HTMLDivElement>(null); useEffect(() => { r.current?.setAttribute('data-p-on', ''); document.getElementById('p-none')?.setAttribute('data-p-on', ''); document.querySelector('[data-p-nowhere]')?.setAttribute('data-p-on', ''); }); return <div />; }\n`);
    expect([...none.imperativeKeys().untraced].filter((u) => u.includes('zz-planted/') || u.includes('p-none') || u.includes('data-p-nowhere')).sort()).toEqual(['[data-p-nowhere] on no element', 'id t:p-none on no element', 'ref zz-planted/P.tsx#P|r on no element']);
    // a css module re-exported by an index (pages/board/scroll: `export { default as scrollStyles } from …`)
    const c = plantedCensus('', '');
    expect(c.cssOf(c.info(join(SRC, 'pages/board/parts/BoardView.tsx')), 'scrollStyles')).toBe('pages/board/scroll/scroll.module.css');
  }, 600000);

  it('a style in a spread behind a choice or inside another spread, and a background that is all one substitution', () => {
    const { lc } = hubCensus();
    const washes = [...WASH_TOKENS, ...Object.keys(EDGE_TOKENS)];
    const c = plantedCensus('', `export function P({ tone, on, pct }: { tone: string; on: boolean; pct: number }) { return <><div {...(on ? { style: { background: tone } } : {})} /><div {...{ ...{ style: { backgroundColor: tone } } }} /><div style={{ background: \`\${tone}\` }} /><div style={{ background: \`linear-gradient(red \${pct}%, blue)\` }} /></>; }\n`);
    expect(c.inlineStyles(washes, lc.bgVars).filter((u) => u.startsWith('zz-planted/'))).toEqual(['zz-planted/P.tsx:1 background: `${tone}`', 'zz-planted/P.tsx:1 background: tone', 'zz-planted/P.tsx:1 backgroundColor: tone']);
  }, 600000);

  it('no inline style the census cannot read as naming no wash, and no portal target, but those named here', () => {
    const { census, lc } = hubCensus();
    const washes = [...WASH_TOKENS, ...Object.keys(EDGE_TOKENS)];
    // read once: each reading walks every source file of the Hub
    const unread = census.inlineStyles(washes, lc.bgVars);
    expect(unread.filter((u) => !INLINE_STYLES.some(([re]) => re.test(u)))).toEqual([]);
    for (const [re, why] of INLINE_STYLES) expect(unread.some((u) => re.test(u)), why).toBe(true);
    // the shell frame's reason: every property frameCss writes, with every token off FULL's, is a length in px, and the
    // shell hands setProperty nothing else
    const moved = Object.fromEntries(Object.entries(FULL_FRAME).map(([k, v]) => [k, v + 1])) as unknown as FrameValues;
    const lengths = Object.entries(frameCss(moved, 1440));
    expect(lengths.length).toBeGreaterThan(0);
    expect(lengths.filter(([k, v]) => !/^\d+(?:\.\d+)?px$/.test(v) || washes.includes(k))).toEqual([]);
    expect(readFileSync(join(SRC, 'shell/frame.ts'), 'utf8')).toContain('return f === FULL_FRAME ? {} : frameCss(f, viewportWidth);');
    expect(readFileSync(join(SRC, 'shell/controller.ts'), 'utf8')).toContain('const props = rootFrameProps(frame, viewportWidth);\n  const key = JSON.stringify(props);');
    // the search frame's reason: the place it is handed is read here alone, and is three lengths in px
    expect(readFileSync(join(SRC, 'shell/bar/fieldPlace.ts'), 'utf8')).toContain("return r && { '--bar-x': `${r.left}px`, '--bar-y': `${r.top}px`, '--bar-w': `${r.width}px` };");
    const frame = readFileSync(join(SRC, 'shell/bar/find/FindFrame.tsx'), 'utf8');
    expect(frame).toContain('const at = readFieldPlace();');
    expect([...frame.matchAll(/setPlace\((.*?)\);/g)].map((m) => m[1])).toEqual(['at', 'readFieldPlace()']);
    // one entry for a target a file uses twice (NoteList.tsx place)
    expect([...new Set(census.portalCalls())].sort()).toEqual(Object.keys(PORTAL_TARGETS).sort());
    // the elements the portals land in paint no wash themselves
    for (const k of ['shell/AppShell.module.css .switchLine', 'pages/ai/agents/agents.module.css .footer', 'pages/board/parts/board.module.css .portalNode', 'pages/bots/parts/pane.module.css .feedMenu', 'pages/files/places/places.module.css .headSlot', 'kit/theme/designer/Panel.module.css .bar']) {
      const [file, cls] = k.split(' ') as [string, string];
      expect(readFileSync(join(SRC, file), 'utf8'), k).toContain(`\n${cls} {`);
      expect(lc.byKey.has(k), k).toBe(false);
    }
    // planted: a background from a variable, a custom property a background reads, a style from code, a portal
    const css = '.box { background: var(--p-ground); }\n';
    const c = plantedCensus(css, `import { createPortal } from 'react-dom';\nimport { portal } from '../pages/ai/parts/portal';\nexport function P({ tone, el }: { tone: string; el: HTMLElement }) { el.style.setProperty('--p-ground', tone); return <><div style={{ background: tone }} /><div style={{ ['--p-ground' as string]: tone }} /><div style={{ '--p-other': tone } as object} />{createPortal(<b />, el)}{portal(<i />, document.body)}</>; }\n`);
    const lcp = layerClasses([...SHEETS, { file: 'zz-planted/P.module.css', css }], LAYERS, HOODY_LIGHT);
    expect(c.inlineStyles(washes, lcp.bgVars).filter((u) => u.startsWith('zz-planted/'))).toEqual(['zz-planted/P.tsx:3 --p-ground: tone', 'zz-planted/P.tsx:3 background: tone', 'zz-planted/P.tsx:3 setProperty(\'--p-ground\')']);
    expect(c.portalCalls().filter((u) => u.startsWith('zz-planted/'))).toEqual(['zz-planted/P.tsx document.body', 'zz-planted/P.tsx el']);
  }, 600000);

  it('no block paints two washes on one element, but those named here', () => {
    const all = layerClasses(SHEETS, LAYERS, HOODY_LIGHT);
    const washes = new Set(WASH_TOKENS);
    const two = all.multi.filter((m) => m.slice(m.lastIndexOf(': ') + 2).split(' ').filter((t) => washes.has(t)).length > 1);
    expect(two.filter((m) => !(m in MULTI_LAYER))).toEqual([]);
    for (const m of Object.keys(MULTI_LAYER)) expect(two, m).toContain(m);
    // planted: a background with two washes as layers
    const planted = layerClasses([{ file: 'zz-planted/P.module.css', css: '.box { background: linear-gradient(var(--hx-hover), var(--hx-hover)), var(--hx-selected); }\n' }], LAYERS, HOODY_LIGHT);
    expect(planted.multi).toEqual(['zz-planted/P.module.css | .box: --hx-hover --hx-selected']);
    // planted: the same wash laid twice, and a shorthand colour under a wash image set after it (a shorthand after an
    // image clears it); one solid gradient of one wash is one layer
    const sheets = [
      { file: 'zz-planted/Q.module.css', css: '.a { background: linear-gradient(var(--hx-hover), var(--hx-hover)), var(--hx-hover); }\n.one { background-image: linear-gradient(var(--hx-hover), var(--hx-hover)); }\n' },
      { file: 'zz-planted/R.module.css', css: '.b { background: var(--hx-selected); background-image: linear-gradient(var(--hx-hover), var(--hx-hover)); }\n' },
      { file: 'zz-planted/S.module.css', css: '.c { background-image: linear-gradient(var(--hx-hover), transparent); background: var(--hx-selected); }\n' },
    ];
    const more = layerClasses(sheets, LAYERS, HOODY_LIGHT).multi;
    expect(more).toContain('zz-planted/Q.module.css | .a: --hx-hover --hx-hover');
    expect(more.some((m) => m.startsWith('zz-planted/Q.module.css | .one'))).toBe(false);
    expect(more.some((m) => m.startsWith('zz-planted/R.module.css | .b: ') && m.includes('--hx-selected'))).toBe(true);
    expect(more.some((m) => m.startsWith('zz-planted/S.module.css'))).toBe(false);
    // the shorthand's final layer holding an image and the colour under it, in one item
    const last = layerClasses([{ file: 'zz-planted/T.module.css', css: '.d { background: linear-gradient(var(--hx-hover),var(--hx-hover)) var(--hx-selected); }\n.e { background: url(x.png) var(--hx-selected); }\n' }], LAYERS, HOODY_LIGHT).multi;
    expect(last).toEqual(['zz-planted/T.module.css | .d: --hx-hover --hx-selected']);
  }, 600000);

  it("the dock head's tags are the four of termHead, held as H in AskPanel", () => {
    const text = readFileSync(join(SRC, 'ask/AskPanel.tsx'), 'utf8');
    expect(text.match(/\bconst H = termHead;/g)).toHaveLength(1);
    expect([...new Set([...text.matchAll(/<H\.(\w+)/g)].map((m) => m[1]))].sort()).toEqual([...TERM_HEAD_TAGS].sort());
    const named = (tag: string) => UNTRACED_TAGS.some(([re]) => re.test(`?ask/AskPanel.tsx:1 <${tag}>`));
    expect(named('H.Widget')).toBe(false);
    expect(named('H.HeadRow')).toBe(true);
  });
});

/** Every map a person's page can have: each look, mode and highlight, and Hoody's seeds made into a theme. The charcoal
 *  sidebar is left out: its palette is in tokens.css, but nothing sets data-hx-sidebar (pinned in the test). */
function everyMap(): [string, ReadonlyMap<string, string>][] {
  const maps: [string, ReadonlyMap<string, string>][] = [];
  for (const mode of MODES) {
    for (const look of LOOK_NAMES) for (const hl of ['', ...HIGHLIGHTS]) maps.push([`${look}${hl && ` ${hl}`} ${mode}`, tokenMap(look, mode, hl)]);
    maps.push([`made ${mode}`, new Map([...tokenMap(DEFAULT, mode), ...derive(HOODY_SEEDS, mode)])]);
  }
  return maps;
}
/** The washes rules.ts does not judge in a stack: read here instead (readHereUnder), in every look. `grounds`: what each is
 *  laid on. `as`: the washes it must read as well as wherever it reads under 4.5:1, or null for the ground alone (none: it
 *  is read by a function of its own). `inside`: it is also laid inside every wash of STACK_OUTER. */
const READ_HERE: Readonly<Record<string, { readonly grounds: readonly string[]; readonly as: readonly (string | null)[]; readonly inside: boolean; readonly why: string }>> = {
  '--nav-hover': {
    grounds: PRESS_GROUNDS,
    as: ['--hx-hover', '--hx-press'],
    inside: true,
    why: "the menu's hover, which some rows of a page take too (var(--nav-hover, var(--hx-hover))): there it must read as a page's own hover or press does. In the menu it is read on the menu's own grounds (menuRowUnder)",
  },
  '--run-ground': {
    grounds: [],
    as: [],
    inside: false,
    why: "the quiet ground of an app that runs, painted over the tile's own opaque card (shelf.module.css .tile::after), so what the tile stands in never shows through: read with what the tile holds (runningAppUnder)",
  },
  '--window-list-bg': {
    grounds: [...PRESS_GROUNDS, '--pop-bg'],
    as: ['--hx-table-head-bg', null],
    inside: false,
    why: "the ground of a window's list of sections (PanelSections.module.css .rail), on the window's own ground: at night the table head's colour at 50 percent, so between that and the window",
  },
};
/** The washes rules.ts still judges in every stack though no stylesheet paints them now. Judging more than is drawn only
 *  makes a made theme's check stricter; they leave rules.ts with their tokens. */
const STILL_JUDGED: Readonly<Record<string, string>> = {
  '--hx-faq-bar-bg': "the bar over the FAQ's title: the FAQ is a window of its own now (Faq.tsx), with no such bar",
  '--hx-faq-hover': "a hovered question of the FAQ: a row of that window now, without a wash of its own",
};
/** The controls of a menu row that stand on it while it is hovered draw a sign only (the pin, the three dots, the arrow:
 *  AreasRow.tsx, beside the row's link, never in it), so they are held to a sign's 3:1; the row's words to 4.5:1. */
const ROW_WORDS = ['--hx-ink', '--hx-muted', '--hx-link', '--hx-warn-text', '--hx-danger-text'] as const;
function menuRowUnder(name: string, t: ReadonlyMap<string, string>): string[] {
  const bad: string[] = [];
  const read = (floor: number, ink: string, washes: readonly string[], g: 'sidebar' | 'computer') => {
    const at = washes.reduce<RGBA>((a, w) => over(colour(t, w), a), navGround(t, g));
    const r = ratio(over(colour(t, ink), at), at);
    if (r < floor) bad.push(`${name}: ${ink} on ${[...washes].reverse().map((w) => `${w} over `).join('')}the ${g}: ${r.toFixed(2)}:1`);
  };
  for (const g of ['sidebar', 'computer'] as const)
    for (const ink of ROW_WORDS) {
      read(4.5, ink, [], g);
      read(4.5, ink, ['--nav-hover'], g);
      for (const w of ['--nav-hover', '--hx-hover', '--hx-press', '--hx-selected']) read(ink === '--hx-ink' ? 4.5 : 3, ink, ['--nav-hover', w], g);
    }
  return bad;
}
/** What an app's tile holds while it runs (TileFrame.tsx): its name and the word of its state, 4.5:1 at rest and hovered; and
 *  the three dots of its menu, a ghost button with a sign only, 3:1. Its other buttons have a plate of their own. */
function runningAppUnder(name: string, t: ReadonlyMap<string, string>): string[] {
  const bad: string[] = [];
  const read = (floor: number, ink: string, washes: readonly string[]) => {
    const at = ['--run-ground', ...washes].reduce<RGBA>((a, w) => over(colour(t, w), a), colour(t, '--hx-card'));
    const r = ratio(over(colour(t, ink), at), at);
    if (r < floor) bad.push(`${name}: ${ink} on ${[...washes].reverse().map((w) => `${w} over `).join('')}--run-ground over --hx-card: ${r.toFixed(2)}:1`);
  };
  for (const ink of ['--hx-title', '--run-word']) for (const washes of [[], ['--hx-hover']]) read(4.5, ink, washes);
  for (const ink of ['--hx-btn-icon', '--hx-muted', '--hx-ink']) for (const w of ['--hx-hover', '--hx-press', '--hx-selected']) read(3, ink, ['--hx-hover', w]);
  return bad;
}
/** Every reading of a READ_HERE wash that falls short, as `<look>: <ink> on <inner> over <outer> over <ground>: …`. */
function readHereUnder(change: (t: ReadonlyMap<string, string>) => ReadonlyMap<string, string> = (t) => t): string[] {
  const bad: string[] = [];
  for (const [name, own] of everyMap()) {
    const t = change(own);
    bad.push(...menuRowUnder(name, t), ...runningAppUnder(name, t));
    const read = (ink: string, layers: readonly (string | null)[], g: string) => {
      const at = layers.reduce<RGBA>((a, l) => (l === null ? a : over(colour(t, l), a)), colour(t, g));
      return ratio(over(colour(t, ink), at), at);
    };
    for (const [token, { grounds, as, inside }] of Object.entries(READ_HERE)) {
      if (as.length === 0) continue;
      const judge = (ink: string, stack: (x: string | null) => readonly (string | null)[], g: string) => {
        const r = read(ink, stack(token), g);
        if (r >= 4.5) return;
        const like = Math.min(...as.map((x) => read(ink, stack(x), g)));
        if (r < like - 0.005) bad.push(`${name}: ${ink} on ${[...stack(token)].reverse().join(' over ')} over ${g}: ${r.toFixed(2)}:1 under ${Math.min(like, 4.5).toFixed(2)}:1`);
      };
      if (inside) for (const outer of STACK_OUTER) for (const g of STACK_GROUNDS[outer]!) for (const ink of PRESS_INKS) judge(ink, (x) => [outer, x], g);
      for (const g of grounds) for (const inner of [...STACK_INNER, ...Object.keys(READ_HERE)]) for (const ink of PRESS_INKS) judge(ink, (x) => [x, inner], g);
    }
  }
  return bad;
}
/** The blocks whose element the census cannot name, and why no text is read on two washes there. */
const UNNAMED_BLOCKS: readonly (readonly [RegExp, string])[] = [
  [/^kit\/night\.css \| :root:not\(\[data-hx-look="studio"\]\)$/, 'the names of the dark colours for a look that has none of its own (--night-…: var(…)): it hands on names and paints nothing'],
  [/^kit\/pro\/pro\.css \| .*> header::after$/, "the shade behind a card's title (--pro-title), a layer of its own under the title's words, as at an element the census can name ([data-card-title])"],
  [/^kit\/skins\.css \| :root\[data-hx-skin="tonal"\] .*\[data-hovered\] > span:first-child$/, "Tonal's round plate behind the sign of a hovered area of the menu: it holds a picture, no text"],
];

/** What the last top-level rule naming `selector` says of `prop`, or null. */
const saidOf = (root: Container, selector: string, prop: string): string | null => {
  const out: string[] = [];
  root.each((n) => {
    if (n.type === 'rule' && n.selectors.includes(selector)) n.walkDecls(prop, (d) => void out.push(d.value));
  });
  return out.at(-1) ?? null;
};
/** The rule that gives a page's tag in the menu its colours (shell/Sidebar.module.css). */
const MENU_TAG = '.item .itemTag > *';
/** A menu row's states: the rule its ink is said in, and the rule its ground is painted in. The focus ring changes
 *  neither (pinned in the test), so a focused row reads as the row it is. */
const MENU_ROW: readonly (readonly [string, string, string])[] = [
  ['at rest', '.item', '.item'],
  ['hovered', '.item[data-hovered]', '.item:not(.current, .upgrade)[data-hovered]::after'],
  ['pressed', '.item[data-pressed]', '.item:not(.current, .upgrade)[data-pressed]::after'],
  ['current', '.current', '.current'],
];
/** Every reading of the word of a page's tag in the menu, from the stylesheet as given: each look, mode and highlight,
 *  the charcoal sidebar in light, and Hoody's seeds made into a theme, on the sidebar and on its computer group. */
function menuTagReadings(css: string): { where: string; ratio: number }[] {
  const root = postcss.parse(css);
  const said = (selector: string, prop: string) => {
    const v = saidOf(root, selector, prop);
    if (v === null) throw new Error(`shell/Sidebar.module.css ${selector}: no ${prop}`);
    return v;
  };
  const maps: [string, ReadonlyMap<string, string>][] = [];
  const add = (name: string, mode: Mode, t: ReadonlyMap<string, string>) => {
    maps.push([`${name} ${mode}`, t]);
    if (mode === 'light') maps.push([`${name} light, charcoal sidebar`, new Map([...t, ...Object.entries(GEN.charcoal as Record<string, string>)])]);
  };
  for (const mode of MODES) {
    for (const look of LOOK_NAMES) for (const hl of ['', ...HIGHLIGHTS]) add(hl ? `${look} ${hl}` : look, mode, tokenMap(look, mode, hl));
    add('made', mode, new Map([...tokenMap(DEFAULT, mode), ...derive(HOODY_SEEDS, mode)]));
  }
  const own = said(MENU_TAG, 'color');
  return maps.flatMap(([name, t]) =>
    (['sidebar', 'computer'] as const).flatMap((g) =>
      MENU_ROW.map(([state, ink, ground]) => {
        const row = over(colourOf(t, said(ground, 'background'), ground), navGround(t, g));
        const at = over(colourOf(t, said(MENU_TAG, 'background'), MENU_TAG), row);
        return { where: `${name}, ${g}, ${state}`, ratio: ratio(over(colourOf(t, own === 'inherit' ? said(ink, 'color') : own, MENU_TAG), at), at) };
      }),
    ),
  );
}
/** The readings under 4.5:1. */
const menuTagUnder = (css: string): string[] => menuTagReadings(css).filter((r) => r.ratio < 4.5).map((r) => `${r.where}: ${r.ratio.toFixed(2)}:1`);
/** The dock head's parts AskPanel draws (H = termHead). */
const TERM_HEAD_TAGS = ['HeadRow', 'HeadText', 'CountWrap', 'HeadEnd'] as const;
/** Why a component that comes at run time hides no stack: the census reads it from its own root, with every stack inside it; and
 *  whatever wash it lays on what it stands in is read under every outer wash (STACK_INNER by rules.ts, READ_HERE here; the
 *  two washes left out belong to the top bar and the dev toolbar: pinned in the test). */
const OWN_ROOT = 'read from its own root; every wash it can draw is read under each outer wash (pinned in the test)';
/** The entries of UNTRACED_TAGS that may be found under no wash at this moment. */
const KEPT_TAGS = /AskPanel|Composed|view\\\.Component|w\\\.Component|Faq/;
/** The JSX tags the census reads no binding for, and why that hides no wash. */
const UNTRACED_TAGS: readonly (readonly [RegExp, string])[] = [
  [/\?kit\/layouts\/Answer\.tsx:\d+ <b\.kind>$/, "an answer's list: 'ul' or 'ol' (answerBlocks), an element"],
  [/\?pages\/support\/parts\/Answers\.tsx:\d+ <b\.kind>$/, "an answer's list: 'ul' or 'ol' (answerBlocks), an element"],
  [/\?pages\/domains\/addresses\/Fields\.tsx:\d+ <(?:Https|Line)>$/, "a 'div' on the web or for a pair, else a Fragment: an element or nothing, what it holds is read there"],
  [/\?kit\/controls\/SoftRow\.tsx:\d+ <Row>$/, "a row that may run over sideways: a span, div, nav or dl its caller picks (Tag in SoftRow.tsx), no ground of its own; what it holds is read under what it stands in (planted in the test)"],
  [/\?kit\/chat\/AtBox\.tsx:\d+ <Large>$/, `the message box with every tool, once its code is there (kit/chat MessageBoxPart): ${OWN_ROOT}`],
  [/\?pages\/bots\/parts\/AppHandle\.tsx:\d+ <Handle>$/, `the link to an app's name, plain or with Copy (AppHandle, AppHandleCopy, both of this file): ${OWN_ROOT}`],
  [/\?pages\/programs\/runwin\/docker\/DockerParts\.tsx:\d+ <parts\.RunTiles>$/, `the tiles to pick from, handed in by the page (launch/run/parts.tsx RunTiles): ${OWN_ROOT}`],
  [/\?pages\/bots\/parts\/BotPane\.tsx:\d+ <early\.Layer>$/, `the head of a talk that is opening (shell/arriving/TalkWait.tsx), a portal on the page's body: ${OWN_ROOT}`],
  [/\?pages\/ai\/parts\/Conversation\.tsx:\d+ <head\.Layer>$/, `the same head on the way into a chat (TalkWait.tsx), a portal on the page's body: ${OWN_ROOT}`],
  [/\?pages\/billing\/frame\.tsx:\d+ <offer\.(?:ServersPage|PlansSection)>$/, `the plans, handed to Billing's frame by the page (lineup/ServersPage.tsx, the terminal's PlansSection): ${OWN_ROOT}`],
  [/\?shell\/AreasPlaces\.tsx:\d+ <(?:Rows|BrowserRows)>$/, `the rows a page hands to the menu's area, drawn as the menu's own Row, Part and Quiet (AreasRow.tsx), each ${OWN_ROOT}`],
  [/\?shell\/AreasWeb\.tsx:\d+ <(?:Read|Addresses)>$/, `the menu's web addresses, from the page's own list, loaded when the area opens: ${OWN_ROOT}`],
  [/\?shell\/ChatsMenuSlot\.tsx:\d+ <Loaded>$/, `the AI page's list of chats in the menu (pages/ai/menu.tsx), loaded when the area opens: ${OWN_ROOT}`],
  [/\?shell\/bar\/(?:glance|money)\.tsx:\d+ <Read>$/, "a page's own read for the top bar: it draws what it is handed (children) and no element of its own"],
  [/\?shell\/bar\/find\/(?:Things|Addresses)\.tsx:\d+ <Read(?:Holders)?>$/, "a page's own finder for the search: it hands on what it found and draws nothing (null)"],
  [new RegExp(`\\?ask/AskPanel\\.tsx:\\d+ <H\\.(?:${TERM_HEAD_TAGS.join('|')})>$`), "the terminal's dock head (H = termHead): null on the web (ask/dockHead.tsx), drawn only by dockHead.term.tsx, which the census leaves out"],
  [/\?kit\/layouts\/Faq\.tsx:\d+ <b\.kind>$/, "a FAQ answer's list (const List = b.kind): 'ul' or 'ol' (Faq.tsx AnswerBlock), an element"],
  [/\?kit\/layouts\/composed\/Composed\.tsx:\d+ <ComposedBoundary>$/, "a page template's error boundary (a class made on first use): it draws its children or its fallback, both handed to it as JSX and read there, and no element of its own (its render pinned in the test)"],
  [
    /\?pages\/board\/parts\/Tile\.tsx:\d+ <view\.Component>$/,
    "the Bots page's tile view (const View = view.Component, contributed at run time: pages/bots/tile.tsx), read from its own root; every wash it can draw is in STACK_INNER, so the judge reads it under each outer wash (the washes STACK_INNER leaves out belong to the shell's navigation, top bar and dev toolbar: pinned in the test)",
  ],
  [
    /\?pages\/home\/parts\/contributions\.tsx:\d+ <w\.Component>$/,
    "Home's quiet rows (QuietRows), a page's widget contributed at run time: only those named in ROWS beside it, the Feed's (pages/feed/widget.tsx), a line of text and a TextButton on a row that paints no ground (feed.module.css .homeRow)",
  ],
];
/** Every react-dom portal, by file and target, and what the target sits on. */
const PORTAL_TARGETS: Readonly<Record<string, string>> = {
  'kit/data/drag.tsx document.body': "a drag's drop hint, on the page's body: its own plate",
  'kit/drop/ChatDrop.tsx document.body': "what a drop of files does in a chat, on the page's body: its own plate (ChatDrop.module.css .layer, 97% of the card)",
  'kit/layouts/PageHeader.tsx document.body': "the phone's floating action button, on the page's body",
  'kit/layouts/anatomy/ReasonButton.tsx document.body': "a disabled button's reason tip, on the page's body: its own plate",
  'kit/lazyPanel.waits.tsx document.body': "the Loading line of a panel whose code comes late, on the page's body: its own plate (lazyPanel.waits.module.css .waits, on the opaque --pop-bg)",
  'kit/theme/designer/PreviewBar.tsx host': "the designer's Keep / Discard bar, into its own box on the page's body (panel .bar, on the opaque --hx-raised)",
  'kit/overlays/HoverCard.tsx document.body': "a hover card, on the page's body: its own plate (HoverCard.module.css .pop, on --pop-bg)",
  'pages/board/broadcast/Broadcast.tsx overlay ?? document.body': "the broadcast's away bar: an open sheet's or dialog's root (useOverlayRoot), else the body; its own bar",
  'pages/board/parts/BoardView.tsx castNode': "the broadcast, into its own span (board.module.css .portalNode) that the board's header end slot holds (castSlot)",
  'pages/feed/parts/Run.tsx menuAt': "the Feed's own menu beside a Bot's chat, into the span that holds its place in the side panel's head (pages/bots pane.module.css .feedMenu)",
  'pages/files/view.tsx headSlot': "the buttons of the only folder shown, into the span beside its name in the page's header (places.module.css .headSlot)",
  'pages/files/view.tsx headMain': "the button that adds files, into the place for the main action in the page's header: on the page",
  'pages/files/Preview.tsx side.slot': "a file's preview, into the panel beside the folder (PlacesPage's Desk): on the panel's own ground",
  'pages/files/places/FolderPanel.tsx side.slot': "what can be done with the folder, into the same panel beside it",
  'pages/files/menu.tsx document.body': "the windows a folder's menu opens, on the page's body: each its own window",
  'kit/layouts/AreaList.tsx host': "an area's list, into a box of its own (made in the file) in the menu's place for it: beside the menu's rows, not in one",
  'kit/layouts/Faq.tsx slot': "the page's \"?\", into the page's header: on the page",
  'kit/layouts/ListDetailPage.tsx slot': "the way back to the list, into the detail's header",
  'kit/layouts/headSlot.tsx host': "a page's tabs or tools, into a box of its own that stands in the page's header ([data-head-slot]) or where the page draws it",
  'kit/overlays/Menu.tsx document.body': "a menu's help bubble, on the page's body: its own plate",
  'pages/mail/parts/SectionStrip.tsx host': "the choice of a mail section, into a box of its own that the page's list puts at its head",
  'pages/notes/parts/NoteList.tsx place': "the list of notes and its button, into the menu's empty places for them: beside the menu's rows, not in one",
  'pages/onboarding/door/Door.tsx root': "the sign-in pages, on the page's body: a page of its own",
  'pages/scripts/parts/Into.tsx place': "a test's answer, into its place beside the test (Bench's answerAt)",
  'shell/AreasNew.tsx menu.slots.row': "an area's row of kinds, into the row under the menu's title (keptPanels.tsx)",
  'shell/AreasNew.tsx menu.slots.tools': "an area's search and what can be made there, beside the menu's title (keptPanels.tsx)",
  'shell/arriving/TalkWait.tsx document.body': "the head of a talk that is still opening, on the page's body: it fills the screen with its own ground",
  'shell/bar/find/FindFrame.tsx document.body': "the search window's frame before its contents, on the page's body: its own window (frame.module.css .window, on the opaque --hx-raised)",
  'shell/AppShell.tsx hintRow': "a bot's hint, into the shell's switch line (AppShell.module.css .switchLine)",
  'pages/ai/agents/Tools.tsx footerEl': "an agent's tools bar, into the agents page's footer (agents.module.css .footer)",
  'pages/ai/settings/rules/Features.tsx slot': 'an unknown outcome banner, into a bare div after the feature rows (data-features-pending): no wash on it',
};
const COMPUTER_COLOUR = "a computer's own colour (computerColor: a hex or nothing) on a mark, stripe or 4 px accent band: no text on it";
/** The inline styles the census cannot read as naming no wash, and why none paints one. */
const INLINE_STYLES: readonly (readonly [RegExp, string])[] = [
  [/^kit\/barRoom\.ts:\d+ setProperty\(name\)$/, "the room a scroll bar takes from its box (--bar-room, --bar-own: each a number of px, measured): a length, not a colour"],
  [/^kit\/layouts\/pinned\.ts:\d+ setProperty\(key\)$/, "the heights of the parts that stay in sight and their inset (--pin-bar, --pin-tools, --pin-inset: each a number of px, measured): lengths, not a colour"],
  [/^kit\/controls\/Tabs\.tsx:\d+ --computer: band$/, COMPUTER_COLOUR],
  [/^kit\/layouts\/ListDetailPage\.tsx:\d+ --computer: band$/, COMPUTER_COLOUR],
  [/^kit\/data\/Computer(?:Mark|Sign)\.tsx:\d+ --computer: c$/, COMPUTER_COLOUR],
  [/^pages\/board\/parts\/Tile\.tsx:\d+ --board-computer: c$/, COMPUTER_COLOUR],
  [/^kit\/pickers\/ComputerPicker\.tsx:\d+ backgroundColor: c$/, "a project's colour square (ColourSquare: a hex through computerColor, or a kit realm variable `var(--hx-r-…)`): no text on it"],
  [/^pages\/computers\/parts\/RealmDot\.tsx:\d+ style STYLES\.get\(c\)$/, 'a realm dot: `--realm: var(--hx-r-<colour>)`, one cached style per realm colour (styleOf): no text on it'],
  [/^kit\/forms\/ColorPicker\.tsx:\d+ backgroundColor: c$/, "a preset colour's swatch dot (a hex): no text on it"],
  [/^kit\/forms\/Select\.tsx:\d+ backgroundColor: c$/, "an option's colour swatches (a theme's colours): no text on them"],
  [/^pages\/board\/options\/Preview\.tsx:\d+ backgroundColor: /, "the terminal options' preview: the terminal theme's own colours (its background and cursor), as the terminal draws them, not a Hub wash"],
  [/^kit\/overlays\/usePanelViewport\.ts:\d+ setProperty\(heightVar\)$/, "a panel's height in px (the visual viewport's): a length, not a colour"],
  [/^app\/e2e-room\.ts:\d+ setProperty\(name\)$/, 'a browser test asks a box for the width of its content: sizes, put back at once, not a colour'],
  [/^kit\/states\/Toast\.tsx:\d+ setProperty\(name\)$/, "the toast tray's lengths (px, through setVar): not a colour"],
  [/^pages\/bots\/parts\/ActivityTab\.tsx:\d+ style panel\.style$/, "the width of the panel beside a Bot's conversation (usePanelWidth: `--panel-w`, a number of px): a length, not a colour"],
  [/^pages\/feed\/parts\/Sheet\.tsx:\d+ --(?:table|sheet-cut): look\.\w+$/, 'the table a sheet of paper lies on, and the shade where its frame cuts it: two fixed colours (paper.json), the same in every theme, with no text of the Hub on them'],
  [/^kit\/data\/FilterFace\.tsx:\d+ background: computerColor\(/, COMPUTER_COLOUR],
  [/^kit\/live\/LiveView\.tsx:\d+ --own: color$/, "a computer's own colour, mixed at 16 percent into the opaque card (live.module.css --own-ground): the ground of a live picture, no see-through layer"],
  [/^pages\/computers\/parts\/wall\/Screen\.tsx:\d+ --own: colour$/, "a computer's own colour (computerColor: a hex), mixed into the drawn monitor (wall.module.css --lit): a picture, no text on it"],
  [/^kit\/look\/TuneSliders\.tsx:\d+ --along: colours$/, "the colours along a slider's track (tune.ts, hex values): no text on it"],
  [/^kit\/pick\/ColorPick\.tsx:\d+ backgroundColor: (?:drawn|c)$/, "a colour's own square in the list of colours (a hex): no text on it"],
  [/^kit\/pick\/things\.tsx:\d+ backgroundColor: c \?\? 'var\(--pk-hover\)'$/, "a project's 20 px colour square (a hex or a kit realm colour), or the list's hover grey where it has none: no text on it"],
  [/^pages\/computers\/parts\/CreateDrawer\.tsx:\d+ --dye: normalizeHexColor\(form\.color\) \?\? 'transparent'$/, "a new computer's colour (a hex or nothing) in its 22 px square: no text on it"],
  [/^pages\/computers\/parts\/inside\/settings\/Self\.tsx:\d+ --dye: hex$/, "a computer's colour (a hex) in its 22 px square: no text on it"],
  [/^pages\/computers\/parts\/inside\/all\/Group\.tsx:\d+ style at\.style$/, "where the free place stands in its grid (PlaceAt.style: gridRow and gridColumn, made in the same file): not a colour"],
  [/^pages\/feed\/parts\/OneCard\.tsx:\d+ backgroundColor: colour$/, "the colour an answer stands for, in a small square before its words: no text on it"],
  [/^pages\/files\/places\/FolderTree\.tsx:\d+ --level: (?:r|row)\.level - 1$/, "how deep a folder lies in the tree (a number for its indent): not a colour"],
  [/^shell\/bandLight\.ts:\d+ setProperty\('--(?:from|to)'\)$/, "where the light on the page's ground starts and ends (numbers of px in its mask): not a colour"],
  [/^shell\/bar\/find\/FindFrame\.tsx:\d+ style place$/, "where the bar's search field stands (readFieldPlace: `--bar-x`, `--bar-y`, `--bar-w`, each a number of px, pinned in the test): not a colour"],
  [/^shell\/controller\.ts:\d+ setProperty\(k\)$/, "the shell frame's lengths (rootFrameProps, from the kit's frameCss): each a number of px, pinned in the test"],
];
/** The blocks that paint two washes on one element, and why no text reads on both, or where it is measured on both. */
const MULTI_LAYER: Readonly<Record<string, string>> = {
  'kit/controls/Button.module.css | .button: --hx-btn-line-hover --hx-btn-off-line --hx-btn-primary-line --hx-hover --hx-line --hx-line-strong --hx-press --hx-selected --hx-tog-on-line --hx-topbar-btn-line-hover':
    "Hover, press and selection compete for one --plate stop. Ghost washes use a transparent --plate-line, and framed ghosts set opaque plate steps with their lines. CountTiles can retain its toggle line during a press on the selected counter, still with just one wash (--hx-selected).",
  'pages/apps/shelf/shelf.module.css | .tile:hover::after, .first:hover::after: --hx-hover --run-ground':
    "a hovered app that runs: text does read on both, and is measured on both (runningAppUnder: its name and its state at 4.5:1 in every look).",
};
/** The files that hand openMarks (kit/openMarks.ts) and holds, tells or lacks (kit/tells.ts) the names of their marks. */
const MARK_CALLERS = ['kit/data/DataTable.tsx', 'kit/layouts/ListDetailPage.tsx', 'kit/layouts/RailPane.tsx', 'pages/ai/place/Place.tsx', 'pages/board/parts/EmptySlot.tsx', 'pages/files/places/Columns.tsx', 'pages/files/places/Desk.tsx', 'pages/mail/parts/Compose.tsx', 'pages/mail/parts/MailList.tsx', 'shell/AreasMenu.tsx'];
/** The attribute sets from code whose name or element the census cannot trace, and why none is a layer key. */
const IMPERATIVE_UNTRACED: readonly (readonly [RegExp, string])[] = [
  [/^kit\/data\/clipTitle\.ts:\d+ setAttribute\(tipAttribute\(\)\)$/, "a cut text's whole wording, in the attribute the tip reads: no layer is painted from it"],
  [/^kit\/openMarks\.ts:\d+ toggleAttribute\(mark\)$/, "that something in a row is open: the marks its two callers hand in (DataTable.tsx OPEN_IN_ROW, AreasMenu.tsx ROW_MARKS: pinned in the test), none a layer of its own"],
  [/^kit\/tells\.ts:\d+ setAttribute\(mark\)$/, "what a box holds, in a mark its caller names (MARK_CALLERS: pinned in the test), none a layer of its own"],
  [/^shell\/bar\/give\.ts:\d+ dataset\[name\]$/, "which parts of the top bar give up room (STEP: give, giveAi, names; pinned in the test): widths, no layer"],
  [/^shell\/prefs\.ts:\d+ setAttribute\(name\)$/, 'the look on <html> (data-hx-look, data-hx-skin): it picks the token map, it is no layer'],
  [/^pages\/account\/parts\/AccountTabs\.tsx:\d+ target$/, "a settings card or a part of one, found by its [data-section] or [data-place]: brought into view by scrollSettingsSection(target, false), and a landing (smooth false) never marks (Layouts.tsx, pinned in the test)"],
  [/^pages\/guide\/parts\/useScrollSpy\.ts:\d+ el$/, "a part of the guide by its id (`guide-<id>`, PartSection.tsx), marked where the page cannot scroll to it: the landing mark's own wash (--hx-selected) on the page, which the judge reads every washed control on (STACK_GROUNDS)"],
  [/^pages\/ai\/view\.tsx:\d+ sectionEl\((?:sectionParam|id|jump\.id)\)$/, "a settings card ([data-section]) or a part of one ([data-place], drawn by the SettingsPage's `more` as [data-hub-section=\"sub\"]): the two elements the SettingsPage's own landing marks, and its queries are traced (kit/layouts/Layouts.tsx)"],
];
/** The files that may name a wash in a string, and why: none paints with it under content. */
const WASH_IN_CODE: Readonly<Record<string, string>> = {
  'kit/theme/tune.ts': "a person's own colours, worked out from seven sliders: the names it writes values for (tune.test.ts judges a grid of all positions by rules.ts), nothing painted",
  'kit/look/frameLook.ts': "a program's window in the Hub's colours: --hx-line read from the page and laid on the card, handed over as a hex in the window's address, nothing painted",
  'kit/look/Scene.tsx': "the line a drawn Bot and its things stand on (one square high, an SVG of its own): a line, no content on it",
  'kit/gallery/mention.tsx': "the gallery's frame round a sample of the @ list: a border, no content on it",
  'kit/tokenLayers.ts': 'the token layer table (tokens.css names by layer, tokenLayers.test.ts): names, nothing painted',
  'kit/theme/rules.ts': "the readability judges' pair tables: names read from a map, nothing painted",
  'kit/theme/classes.ts': "derive()'s token classes (DERIVED / FOLLOWS): the names it writes values for, nothing painted",
  'kit/theme/recipes.ts': "derive()'s recipes: how each token's value is made, nothing painted",
  'kit/theme/b0.ts': 'the role-to-token table a look is read back as seeds by: names read from a map, nothing painted',
  'kit/theme/tokens.gen.json': "the fitted numbers and Hoody's own values per token (scripts/theme-gen.ts): data, nothing painted",
};
