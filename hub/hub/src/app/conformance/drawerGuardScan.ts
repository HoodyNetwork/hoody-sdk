// Drawers with something to lose (`dirty`) that a search value of the address opens. An address of the same page without
// that value (the command palette's own page, "Email" over a half-written email) takes such a drawer away without a
// change of path, so its leave question comes only when the drawer names the value in `guardParams` (kit/overlays/Drawer).
// This reads the sources: for every drawer and dialog of a page with `dirty`, what its nearest opening condition depends on. It
// follows constants, props, custom hooks, lazy panels and other files back to useDrawerParam, useSearchParam and
// useSearch. Rules and lists: app/conformance.drawerguards.test.ts.
//
// One opened by the page's own state is lost the same way when it stands inside a part that a search value shows: a tab, the
// list's open item. `under` names those values, also the ones the kit reads itself (KIT_HOLDS).
//
// What it cannot see: a part shown when a value is NOT there (the first tab of a page that picks its tabs itself), or by a
// value put together step by step (`search.set(…)`); a form a hook gives back (`create.form`) counts as standing where the
// hook is called; a `dirty` handed over inside a spread variable.
import { posix } from 'node:path';
import ts from 'typescript';

export interface DirtyDrawer {
  /** `<hub/src file> overlay:<overlayId>`, the key of every list. */
  readonly key: string;
  readonly at: string;
  /** Its tag: `Drawer`, `Dialog`, `ConfirmDialog`, or a page's own frame around one. */
  readonly kind: string;
  /** What opens it: a search value, the page's own state, or nothing this could read. */
  readonly opener: 'address' | 'state' | 'unread';
  /** The search values its opening condition depends on. */
  readonly params: readonly string[];
  /** Those of them that useDrawerParam keeps: made to hold a drawer open, so each one has to be named. */
  readonly kept: readonly string[];
  /** For one the state opens: search values further out that take the whole part away with the drawer in it. */
  readonly under: readonly string[];
  /** Those of them by which the kit itself draws the part (the open row, a tab): sure to take it, so each is to be named. */
  readonly held: readonly string[];
  /** What `guardParams` names (null: not readable), and whether it is named without any condition. */
  readonly guard: { readonly names: readonly string[] | null; readonly always: boolean } | null;
  /** It takes `busy`: while a write runs, a value it always names holds the person on the page. */
  readonly busy: boolean;
}

/** Parts of the kit that read the address themselves: what `prop` hands over is drawn while the value named by `param` (or the
 *  `usual` one) says so. With `unless` the page keeps that choice itself, and its own condition is read. */
const KIT_HOLDS: Readonly<Record<string, { readonly prop: string; readonly param: string; readonly usual?: string; readonly unless?: string }>> = {
  ListDetailPage: { prop: 'detail', param: 'selectionParam', usual: 'sel', unless: 'selected' },
  DetailPage: { prop: 'tabs', param: 'tabParam', usual: 'tab' },
  Tabs: { prop: 'items', param: 'param' },
};

/** Marks in a set of dependencies: `d:x` a value of useDrawerParam, `s:x` one read another way, `k:x` one the kit reads for
 *  what it draws, STATE a useState. */
const STATE = '~';
type Deps = ReadonlySet<string>;
const NONE: Deps = new Set();
const join = (all: readonly Deps[]): Deps => {
  const some = all.filter((d) => d.size > 0);
  return some.length === 0 ? NONE : some.length === 1 ? some[0]! : new Set(some.flatMap((d) => [...d]));
};
const paramsOf = (d: Deps): string[] => [...new Set([...d].filter((x) => x !== STATE).map((x) => x.slice(2)))].sort();

type Fn = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;
const isFn = (n: ts.Node): n is Fn => ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n);
type Path = readonly string[];
type Bound = { readonly from: 'value'; readonly init: ts.Expression; readonly path: Path } | { readonly from: 'param'; readonly fn: Fn; readonly index: number; readonly path: Path };
/** What a condition needs to hold: a search value (`on`), a state of the page, neither, or it never does. `straight`:
 *  those of `on` it asks for themselves (`owner === 'address'`), not through something looked up with them. */
interface Said {
  readonly by: 'address' | 'state' | 'free' | 'never';
  readonly on: Deps;
  readonly straight: Deps;
}

const unwrap = (e: ts.Expression): ts.Expression => {
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression(e)) e = e.expression;
  return e;
};
const isHook = (name: string): boolean => /^use[A-Z]/.test(name);
const literal = (e: ts.Expression | undefined): string | undefined => {
  const x = e && unwrap(e);
  return x && ts.isStringLiteralLike(x) ? x.text : undefined;
};
const nameOf = (n: ts.PropertyName | ts.BindingName | undefined): string | undefined =>
  n && (ts.isIdentifier(n) || ts.isStringLiteralLike(n) || ts.isNumericLiteral(n)) ? n.text : undefined;

/** The names a binding makes, each with the way into the value it is taken from. */
function names(b: ts.BindingName, path: Path, put: (name: string, path: Path) => void): void {
  if (ts.isIdentifier(b)) return put(b.text, path);
  b.elements.forEach((el, i) => {
    if (ts.isOmittedExpression(el)) return;
    // `...rest` of an object: each name in it is the object's own.
    if (el.dotDotDotToken) return ts.isObjectBindingPattern(b) ? names(el.name, path, put) : undefined;
    names(el.name, [...path, ts.isArrayBindingPattern(b) ? String(i) : (nameOf(el.propertyName) ?? nameOf(el.name) ?? '?')], put);
  });
}

/** The function a value is, through memo(…), forwardRef(…) and casts. */
function functionIn(e: ts.Expression | undefined): Fn | undefined {
  const x = e && unwrap(e);
  if (!x) return undefined;
  if (ts.isArrowFunction(x) || ts.isFunctionExpression(x)) return x;
  if (ts.isCallExpression(x) && ts.isIdentifier(x.expression) && /^(memo|forwardRef)$/.test(x.expression.text)) return functionIn(x.arguments[0]);
  return undefined;
}

/** What a function gives back, its own returns only. */
function returnsOf(fn: Fn): ts.Expression[] {
  if (!fn.body) return [];
  if (!ts.isBlock(fn.body)) return [fn.body];
  const out: ts.Expression[] = [];
  const visit = (n: ts.Node): void => {
    if (isFn(n)) return;
    if (ts.isReturnStatement(n) && n.expression) out.push(n.expression);
    ts.forEachChild(n, visit);
  };
  visit(fn.body);
  return out;
}

const attrOf = (el: ts.JsxOpeningLikeElement, name: string): ts.JsxAttribute | undefined =>
  el.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && ts.isIdentifier(p.name) && p.name.text === name);
/** An attribute's value; `true` for a bare one. */
const valueOf = (a: ts.JsxAttribute | undefined): ts.Expression | true | undefined =>
  !a ? undefined : !a.initializer ? true : ts.isJsxExpression(a.initializer) ? a.initializer.expression : ts.isStringLiteral(a.initializer) ? a.initializer : undefined;

/** The ends of a spread `c ? { … } : d ? { … } : {}` or `c && { … }`; null where one is not an object written out. */
function spreadEnds(e: ts.Expression): (ts.ObjectLiteralExpression | null)[] {
  const x = unwrap(e);
  if (ts.isObjectLiteralExpression(x)) return [x];
  if (ts.isConditionalExpression(x)) return [...spreadEnds(x.whenTrue), ...spreadEnds(x.whenFalse)];
  if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return [...spreadEnds(x.right), ts.factory.createObjectLiteralExpression()];
  return [null];
}
const propOf = (o: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined => {
  for (const p of o.properties) {
    if (ts.isPropertyAssignment(p) && nameOf(p.name) === name) return p.initializer;
    if (ts.isShorthandPropertyAssignment(p) && p.name.text === name) return p.name;
  }
  return undefined;
};

/** Every Drawer and Dialog with `dirty` in the pages of `files` (hub/src path to text), and what opens it. */
export function dirtyDrawers(files: ReadonlyMap<string, string>): DirtyDrawer[] {
  const trees = new Map<string, ts.SourceFile>();
  for (const [f, text] of files) trees.set(f, ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
  const fileOf = (n: ts.Node): string => n.getSourceFile().fileName;

  // ── Names ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const top = new Map<string, Map<string, { fn?: Fn; value?: ts.Expression }>>();
  const imported = new Map<string, Map<string, { file: string; name: string }>>();
  const passedOn = new Map<string, { file: string; name: string | null; as: string | null }[]>();
  const fileAt = (from: string, spec: string): string | undefined => {
    if (!spec.startsWith('.')) return undefined;
    const base = posix.join(posix.dirname(from), spec);
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((f) => trees.has(f));
  };
  for (const [f, sf] of trees) {
    const own = new Map<string, { fn?: Fn; value?: ts.Expression }>();
    const got = new Map<string, { file: string; name: string }>();
    const on: { file: string; name: string | null; as: string | null }[] = [];
    for (const st of sf.statements) {
      if (ts.isFunctionDeclaration(st)) {
        if (st.name) own.set(st.name.text, { fn: st });
        if (st.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) own.set('default', { fn: st });
      } else if (ts.isVariableStatement(st)) {
        for (const d of st.declarationList.declarations) {
          if (!ts.isIdentifier(d.name) || !d.initializer) continue;
          const fn = functionIn(d.initializer);
          own.set(d.name.text, fn ? { fn } : { value: d.initializer });
        }
      } else if (ts.isExportAssignment(st)) own.set('default', { value: st.expression });
      else if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
        const file = fileAt(f, st.moduleSpecifier.text);
        const c = st.importClause;
        if (!file || !c) continue;
        if (c.name) got.set(c.name.text, { file, name: 'default' });
        if (c.namedBindings && ts.isNamedImports(c.namedBindings)) for (const el of c.namedBindings.elements) got.set(el.name.text, { file, name: (el.propertyName ?? el.name).text });
      } else if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
        const file = fileAt(f, st.moduleSpecifier.text);
        if (!file) continue;
        if (!st.exportClause) on.push({ file, name: null, as: null });
        else if (ts.isNamedExports(st.exportClause)) for (const el of st.exportClause.elements) on.push({ file, name: (el.propertyName ?? el.name).text, as: el.name.text });
      }
    }
    top.set(f, own);
    imported.set(f, got);
    passedOn.set(f, on);
  }

  /** The function or value a name of this file stands for, through imports, re-exports, lazy panels and plain renames. */
  function find(file: string, name: string, depth = 0): { fn?: Fn; value?: ts.Expression } | undefined {
    if (depth > 8) return undefined;
    const own = top.get(file)?.get(name);
    if (own?.fn) return own;
    if (own?.value) {
      const v = unwrap(own.value);
      if (ts.isIdentifier(v) && v.text !== name) return find(file, v.text, depth + 1) ?? own;
      if (ts.isCallExpression(v) && ts.isIdentifier(v.expression)) {
        const arg = v.arguments[0] && unwrap(v.arguments[0]);
        if (v.expression.text === 'memo' && arg && ts.isIdentifier(arg)) return find(file, arg.text, depth + 1) ?? own;
        if (v.expression.text === 'lazyPanel' || v.expression.text === 'lazy') return lazily(file, v, depth) ?? own;
      }
      return own;
    }
    const from = imported.get(file)?.get(name);
    if (from) return find(from.file, from.name, depth + 1);
    for (const p of passedOn.get(file) ?? []) {
      if (p.name === null ? name === 'default' : p.as !== name) continue;
      const hit = find(p.file, p.name ?? name, depth + 1);
      if (hit) return hit;
    }
    return undefined;
  }
  /** lazyPanel(load, 'Name') and lazy(() => load().then((m) => ({ default: m.Name }))), the load written there or named. */
  function lazily(file: string, call: ts.CallExpression, depth: number): { fn?: Fn; value?: ts.Expression } | undefined {
    let wanted = literal(call.arguments[1]) ?? 'default';
    let target: string | undefined;
    const visit = (at: string, n: ts.Node, level: number): void => {
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) target ??= fileAt(at, literal(n.arguments[0]) ?? '');
      if (ts.isPropertyAssignment(n) && nameOf(n.name) === 'default' && ts.isPropertyAccessExpression(n.initializer)) wanted = n.initializer.name.text;
      if (ts.isIdentifier(n) && level < 3 && /^load[A-Z]/.test(n.text)) {
        const from = imported.get(at)?.get(n.text);
        const where = from ? from.file : at;
        const f = find(where, from ? from.name : n.text, depth + 1)?.fn;
        if (f?.body) visit(fileOf(f), f.body, level + 1);
      }
      ts.forEachChild(n, (c) => visit(at, c, level));
    };
    if (call.arguments[0]) visit(file, call.arguments[0], 0);
    return target ? find(target, wanted, depth + 1) : undefined;
  }

  // ── Where each function is drawn or called ─────────────────────────────────────────────────────────────────────
  const sites = new Map<Fn, (ts.JsxOpeningLikeElement | ts.CallExpression)[]>();
  const boxes: ts.JsxOpeningLikeElement[] = [];
  const has = (el: ts.JsxOpeningLikeElement, prop: string): boolean =>
    el.attributes.properties.some((p) => (ts.isJsxAttribute(p) ? ts.isIdentifier(p.name) && p.name.text === prop : spreadEnds(p.expression).some((o) => o !== null && propOf(o, prop) !== undefined)));
  /** A part handed over in an object (`<parts.Hooks/>`): the one function of that name in the same page. */
  const byName = (file: string, name: string): Fn | undefined => {
    const page = /^pages\/[^/]+\//.exec(file)?.[0];
    if (!page) return undefined;
    const hits = [...top].flatMap(([f, own]) => (f.startsWith(page) && own.get(name)?.fn ? [own.get(name)!.fn!] : []));
    return hits.length === 1 ? hits[0] : undefined;
  };
  for (const [f, sf] of trees) {
    const visit = (n: ts.Node): void => {
      let fn: Fn | undefined;
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const tag = n.tagName;
        if (ts.isIdentifier(tag)) {
          fn = find(f, tag.text)?.fn;
          // A page's own frame (`RailDrawer`) takes `dirty` and hands the rest to its Drawer: it is read where it is used.
          // `dirty={false}` says itself that there is nothing to lose.
          const said = valueOf(attrOf(n, 'dirty'));
          const nothing = said !== undefined && said !== true && said.kind === ts.SyntaxKind.FalseKeyword;
          if (tag.text !== 'FormFooter' && f.startsWith('pages/') && has(n, 'dirty') && !nothing) boxes.push(n);
        } else if (ts.isPropertyAccessExpression(tag)) fn = byName(f, tag.name.text);
        if (fn) sites.set(fn, [...(sites.get(fn) ?? []), n]);
      } else if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
        fn = find(f, n.expression.text)?.fn;
        if (fn) sites.set(fn, [...(sites.get(fn) ?? []), n]);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }

  // ── What a value depends on ────────────────────────────────────────────────────────────────────────────────────
  const scopes = new Map<Fn, Map<string, Bound>>();
  function scopeOf(fn: Fn): Map<string, Bound> {
    const known = scopes.get(fn);
    if (known) return known;
    const own = new Map<string, Bound>();
    scopes.set(fn, own);
    fn.parameters.forEach((p, index) => names(p.name, [], (name, path) => own.set(name, { from: 'param', fn, index, path })));
    const visit = (n: ts.Node): void => {
      if (isFn(n)) return;
      if (ts.isVariableDeclaration(n) && n.initializer) names(n.name, [], (name, path) => own.set(name, { from: 'value', init: n.initializer!, path }));
      ts.forEachChild(n, visit);
    };
    if (fn.body) visit(fn.body);
    return own;
  }
  const lookup = (id: ts.Identifier): Bound | undefined => {
    for (let n: ts.Node | undefined = id.parent; n; n = n.parent) {
      const hit = isFn(n) ? scopeOf(n).get(id.text) : undefined;
      if (hit) return hit;
    }
    const hit = find(fileOf(id), id.text);
    return hit?.value ? { from: 'value', init: hit.value, path: [] } : undefined;
  };

  const done = new Map<ts.Node, Map<string, Deps>>();
  /** What `e` (or the part of it that `path` leads to) depends on. */
  function deps(e: ts.Expression | undefined, path: Path = []): Deps {
    if (!e || path.length > 6) return NONE;
    const x = unwrap(e);
    const at = path.join('.');
    const seen = done.get(x) ?? new Map<string, Deps>();
    done.set(x, seen);
    const known = seen.get(at);
    if (known) return known;
    seen.set(at, NONE); // a value that leads back to itself adds nothing
    const out = read(x, path);
    seen.set(at, out);
    return out;
  }
  function read(x: ts.Expression, path: Path): Deps {
    if (ts.isIdentifier(x)) {
      const b = lookup(x);
      return !b ? NONE : b.from === 'value' ? deps(b.init, [...b.path, ...path]) : handed(b.fn, b.index, [...b.path, ...path]);
    }
    if (ts.isPropertyAccessExpression(x)) return deps(x.expression, [x.name.text, ...path]);
    if (ts.isElementAccessExpression(x)) {
      const key = literal(x.argumentExpression);
      return key === undefined ? join([deps(x.expression), deps(x.argumentExpression)]) : deps(x.expression, [key, ...path]);
    }
    if (ts.isObjectLiteralExpression(x)) {
      if (path.length === 0) return join(x.properties.map((p) => (ts.isPropertyAssignment(p) ? deps(p.initializer) : ts.isShorthandPropertyAssignment(p) ? deps(p.name) : ts.isSpreadAssignment(p) ? deps(p.expression) : NONE)));
      const own = propOf(x, path[0]!);
      return own ? deps(own, path.slice(1)) : join(x.properties.flatMap((p) => (ts.isSpreadAssignment(p) ? [deps(p.expression, path)] : [])));
    }
    if (ts.isArrayLiteralExpression(x) && path.length > 0) return deps(x.elements[Number(path[0])], path.slice(1));
    if (ts.isConditionalExpression(x)) return join([deps(x.condition), deps(x.whenTrue, path), deps(x.whenFalse, path)]);
    if (ts.isCallExpression(x)) return called(x, path);
    if (isFn(x) || ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x) || ts.isJsxFragment(x)) return NONE;
    const parts: Deps[] = [];
    ts.forEachChild(x, (c) => { if (ts.isExpression(c)) parts.push(deps(c)); });
    return join(parts);
  }
  function called(x: ts.CallExpression, path: Path): Deps {
    const callee = unwrap(x.expression);
    const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
    if (name === 'useDrawerParam' || name === 'useSearchParam') {
      return path.length === 0 || path[0] === '0' ? new Set([`${name === 'useDrawerParam' ? 'd' : 's'}:${wordOf(x.arguments[0])}`]) : NONE;
    }
    if (name === 'useWindow') return path.length === 0 || path[0] === '0' ? new Set(['s:win']) : NONE; // the kit's window in the address, ?win=
    if (name === 'useSelection') return path.length === 0 || path[0] === '0' ? new Set(['s:sel']) : NONE; // the kit's selected row, kept in ?sel=
    if (name === 'useSearch') return path.length === 0 ? NONE : new Set([`s:${path[0]}`]);
    if (name === 'useState' || name === 'useReducer') {
      if (path.length > 0 && path[0] !== '0') return NONE;
      const after = followed(x);
      return after.size > 0 ? after : new Set([STATE]);
    }
    if (name === 'useMemo') return join((functionIn(x.arguments[0]) ? returnsOf(functionIn(x.arguments[0])!) : []).map((r) => deps(r, path)));
    // A hook gives what its own returns depend on, never its arguments: a read asked with a search value is not opened by it.
    if (isHook(name)) {
      const fn = ts.isIdentifier(callee) ? find(fileOf(x), name)?.fn : undefined;
      return fn ? join(returnsOf(fn).map((r) => deps(r, path))) : NONE;
    }
    // Any other call depends on what it is given: `rows.find((r) => r.id === editing)`, `isKind(newParam)`.
    const inside = (a: ts.Expression): Deps => {
      const fn = functionIn(a);
      return fn ? join(returnsOf(fn).map((r) => deps(r))) : deps(a);
    };
    return join([ts.isPropertyAccessExpression(callee) ? deps(callee.expression) : NONE, ...x.arguments.map(inside)]);
  }
  /** A word written out or kept in a constant; `?` when it is made at run time. */
  function wordOf(e: ts.Expression | undefined): string {
    const said = literal(e);
    if (said !== undefined || !e) return said ?? '?';
    const x = unwrap(e);
    const b = ts.isIdentifier(x) ? lookup(x) : undefined;
    return (b?.from === 'value' && b.path.length === 0 && literal(b.init)) || '?';
  }
  /** The search values a state follows: an effect that empties it (`setPin(null)`) under a condition on them. It closes
   *  its drawer when the value goes, as if the value itself opened it (the DNS records' forms). */
  function followed(state: ts.CallExpression): Deps {
    const d = state.parent;
    const fn = enclosing(state);
    const setter = ts.isVariableDeclaration(d) && ts.isArrayBindingPattern(d.name) && d.name.elements[1] && ts.isBindingElement(d.name.elements[1]) ? nameOf(d.name.elements[1].name) : undefined;
    if (!setter || !fn?.body) return NONE;
    const out: Deps[] = [];
    // Only a search value the condition itself names: `eligible`, worked out from the computer shown, is another matter.
    const named = (n: ts.Node): void => {
      const b = ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) ? lookup(n) : undefined;
      if (b?.from === 'value' && ts.isCallExpression(b.init) && /^use(Drawer|Search)Param$/.test(b.init.expression.getText())) out.push(deps(b.init, b.path));
      ts.forEachChild(n, named);
    };
    const inEffect = (n: ts.Node, effect: Fn): void => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === setter && n.arguments[0] && empty(n.arguments[0])) {
        for (let c: ts.Node = n; c !== effect && c.parent; c = c.parent) {
          const p = c.parent;
          if (ts.isIfStatement(p) && p.expression !== c) named(p.expression);
          if (ts.isBlock(p)) for (const st of p.statements) { if (st === c) break; if (ts.isIfStatement(st) && leaves(st.thenStatement)) named(st.expression); }
        }
      }
      ts.forEachChild(n, (c) => inEffect(c, effect));
    };
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && /^use(Layout)?Effect$/.test(n.expression.text)) {
        const effect = functionIn(n.arguments[0]);
        if (effect) inEffect(effect, effect);
      }
      ts.forEachChild(n, visit);
    };
    visit(fn.body);
    return join(out);
  }
  /** What a parameter is given: a component's prop at the places that draw it, a function's argument at its calls. */
  function handed(fn: Fn, index: number, path: Path): Deps {
    return join((sites.get(fn) ?? []).map((site) => {
      if (ts.isCallExpression(site)) return deps(site.arguments[index], path);
      if (index !== 0 || path.length === 0) return NONE;
      const v = valueOf(attrOf(site, path[0]!));
      if (v !== undefined) return v === true ? NONE : deps(v, path.slice(1));
      return join(site.attributes.properties.flatMap((p) => (ts.isJsxSpreadAttribute(p) ? [deps(p.expression, path)] : [])));
    }));
  }

  // ── What a condition says ──────────────────────────────────────────────────────────────────────────────────────
  // Read as logic, not as a pile of names: `open && fits(sel)` is opened by the page's state (`open`), `!made && adding`
  // by `adding`, `open || asked` by both, `owner === 'address' && pin` by the address, which takes it away again.
  const free: Said = { by: 'free', on: NONE, straight: NONE };
  /** Needs neither, as far as this can read it: the page's data, a ref. */
  const dark: Said = { by: 'free', on: NONE, straight: NONE };
  const never: Said = { by: 'never', on: NONE, straight: NONE };
  /** Both have to hold. */
  const both = (all: readonly Said[]): Said => {
    if (all.some((s) => s.by === 'never')) return never;
    const on = join(all.map((s) => s.on));
    const straight = join(all.map((s) => s.straight));
    if (all.some((s) => s.by === 'state')) return straight.size > 0 ? { by: 'address', on: straight, straight } : { by: 'state', on, straight: NONE };
    return on.size > 0 ? { by: 'address', on, straight } : all.every((s) => s === free) ? free : dark;
  };
  /** Several places, or ways out of a function: an address at one of them can open it. */
  const anywhere = (all: readonly Said[]): Said => {
    const can = all.filter((s) => s.by !== 'never');
    const by = can.filter((s) => s.by === 'address');
    if (by.length > 0) return { by: 'address', on: join(by.map((s) => s.on)), straight: join(by.map((s) => s.straight)) };
    return can.find((s) => s.by === 'state') ?? can[0] ?? never;
  };
  /** One of them is enough: where one needs nothing at all, no address holds it open. */
  const either = (all: readonly Said[]): Said => (all.includes(free) ? free : anywhere(all));
  const empty = (e: ts.Expression): boolean => {
    const x = unwrap(e);
    return x.kind === ts.SyntaxKind.NullKeyword || x.kind === ts.SyntaxKind.FalseKeyword || (ts.isIdentifier(x) && x.text === 'undefined') || literal(x) === '';
  };
  const judged = new Map<ts.Node, Map<string, Said>>();
  /** What has to be so for `e` (or the part of it that `path` leads to) to be there (`holds`), or not to be. */
  function judge(e: ts.Expression, holds: boolean, path: Path = []): Said {
    const x = unwrap(e);
    if (path.length > 6) return dark;
    const at = `${holds}.${path.join('.')}`;
    const seen = judged.get(x) ?? new Map<string, Said>();
    judged.set(x, seen);
    const known = seen.get(at);
    if (known) return known;
    seen.set(at, dark); // a value that leads back to itself says nothing
    const out = weigh(x, holds, path);
    seen.set(at, out);
    return out;
  }
  const there = (holds: boolean): Said => (holds ? free : never);
  function weigh(x: ts.Expression, holds: boolean, path: Path): Said {
    if (empty(x)) return there(!holds);
    if (x.kind === ts.SyntaxKind.TrueKeyword) return there(holds);
    if (ts.isPrefixUnaryExpression(x) && x.operator === ts.SyntaxKind.ExclamationToken) return judge(x.operand, !holds);
    if (ts.isBinaryExpression(x)) {
      const op = x.operatorToken.getText();
      if (op === '&&' && path.length > 0) return both([judge(x.left, true), judge(x.right, holds, path)]);
      if (op === '&&' || op === '||' || op === '??') return ((op === '&&') === holds ? both : either)([judge(x.left, holds, path), judge(x.right, holds, path)]);
      if (/^[!=]==?$/.test(op)) {
        const same = op.startsWith('=') === holds;
        if (empty(x.right)) return judge(x.left, !same);
        // Equal to a word: it has to be there. Not equal to one: it holds nothing open.
        const word = literal(x.right);
        if (word !== undefined) return same ? is(x.left, word) : free;
        return leaf(x, same, []);
      }
    }
    if (ts.isConditionalExpression(x)) return either([both([judge(x.condition, true), judge(x.whenTrue, holds, path)]), both([judge(x.condition, false), judge(x.whenFalse, holds, path)])]);
    if (ts.isPropertyAccessExpression(x)) return judge(x.expression, holds, [x.name.text, ...path]);
    if (ts.isObjectLiteralExpression(x)) {
      if (path.length === 0) return there(holds);
      const own = propOf(x, path[0]!);
      if (own) return judge(own, holds, path.slice(1));
      return x.properties.some((p) => ts.isSpreadAssignment(p)) ? leaf(x, holds, path) : there(!holds);
    }
    if (ts.isIdentifier(x)) {
      const b = lookup(x);
      if (b?.from === 'value') return judge(b.init, holds, [...b.path, ...path]);
      if (b?.from === 'param') return given(b.fn, b.index, holds, [...b.path, ...path]);
    }
    if (ts.isCallExpression(x) && ts.isIdentifier(x.expression)) {
      const name = x.expression.text;
      if (/^(Boolean|String|Number)$/.test(name) && x.arguments[0]) return judge(x.arguments[0], holds);
      const fn = name === 'useMemo' ? functionIn(x.arguments[0]) : isHook(name) ? find(fileOf(x), name)?.fn : undefined;
      if (fn && returnsOf(fn).length > 0) return anywhere(returnsOf(fn).map((r) => judge(r, holds, path)));
    }
    return leaf(x, holds, path);
  }
  /** What has to be so for `e` to be this word: `tab === 'list'` with `const tab = asked === 'made' ? 'made' : 'list'` holds
   *  with no search value at all, so the address does not hold open what stands under it. */
  function is(e: ts.Expression, word: string, path: Path = []): Said {
    const x = unwrap(e);
    if (path.length === 0) {
      const said = literal(x);
      if (said !== undefined) return there(said === word);
      if (ts.isConditionalExpression(x)) return either([both([judge(x.condition, true), is(x.whenTrue, word)]), both([judge(x.condition, false), is(x.whenFalse, word)])]);
      if (ts.isBinaryExpression(x) && /^(\?\?|\|\|)$/.test(x.operatorToken.getText())) return either([is(x.left, word), both([judge(x.left, false), is(x.right, word)])]);
      const b = ts.isIdentifier(x) ? lookup(x) : undefined;
      if (b?.from === 'value' && b.path.length === 0 && !ts.isCallExpression(unwrap(b.init))) return is(b.init, word);
    }
    return judge(x, true, path);
  }
  /** A parameter, judged at each place that gives it: one place is enough to open what it opens. */
  function given(fn: Fn, index: number, holds: boolean, path: Path): Said {
    return anywhere((sites.get(fn) ?? []).map((site): Said => {
      if (ts.isCallExpression(site)) return site.arguments[index] ? judge(site.arguments[index], holds, path) : there(!holds);
      if (index !== 0 || path.length === 0) return dark;
      const v = valueOf(attrOf(site, path[0]!));
      if (v !== undefined) return v === true ? there(holds) : judge(v, holds, path.slice(1));
      const rest = site.attributes.properties.filter(ts.isJsxSpreadAttribute);
      return rest.length > 0 ? anywhere(rest.map((p) => judge(p.expression, holds, path))) : there(!holds);
    }));
  }
  /** A value read as it is. Only one that has to be there opens anything: `!made` and `sel !== id` hold nothing open. */
  function leaf(x: ts.Expression, holds: boolean, path: Path): Said {
    const d = deps(x, path);
    if (!holds) return free;
    if (d.size === 0) return dark;
    const params: Deps = new Set([...d].filter((v) => v !== STATE));
    if (d.has(STATE)) {
      // Looked up by a function that is handed the search value itself (`openTaskOf(msg, tasks)`): the address asks for it.
      const asked = ts.isCallExpression(x) && ts.isIdentifier(x.expression) && !isHook(x.expression.text) ? join(x.arguments.map((a) => (functionIn(a) ? NONE : judge(a, true).straight))) : NONE;
      if (asked.size > 0) return { by: 'address', on: asked, straight: NONE };
      // The page's own state compared with a search value is still that state (`shown.key === keyOf(sel)`).
      return { by: 'state', on: params, straight: NONE };
    }
    const itself = ts.isCallExpression(x) && ts.isIdentifier(x.expression) && isHook(x.expression.text);
    return { by: 'address', on: params, straight: itself ? params : NONE };
  }

  // ── What opens an element ──────────────────────────────────────────────────────────────────────────────────────
  const leaves = (s: ts.Statement): boolean => ts.isReturnStatement(s) || (ts.isBlock(s) && s.statements.some(leaves));
  /** What the ifs that return before statement `n` of a block leave to be so. */
  const past = (block: ts.Block, n: ts.Node): Said[] => {
    const out: Said[] = [];
    for (const st of block.statements) {
      if (st === n) break;
      if (ts.isIfStatement(st) && leaves(st.thenStatement)) out.push(judge(st.expression, false));
    }
    return out;
  };
  /** The search value by which the kit itself draws what this attribute hands over: the open row's `detail`, a tab. */
  function heldBy(a: ts.JsxAttribute): Deps {
    const el = a.parent.parent;
    const part = ts.isIdentifier(el.tagName) && Object.hasOwn(KIT_HOLDS, el.tagName.text) ? KIT_HOLDS[el.tagName.text] : undefined;
    if (!part || !ts.isIdentifier(a.name) || a.name.text !== part.prop || (part.unless && attrOf(el, part.unless))) return NONE;
    const said = valueOf(attrOf(el, part.param));
    if (said === undefined || said === true) return part.usual ? new Set([`k:${part.usual}`]) : NONE;
    // `selectionParam={made ? 'rsel' : 'sel'}`: one of them, there is no telling which.
    const x = unwrap(said);
    return ts.isConditionalExpression(x) ? new Set([x.whenTrue, x.whenFalse].map((e) => `s:${wordOf(e)}`)) : new Set([`k:${wordOf(x)}`]);
  }
  /** What stands between `from` and the function of the module that draws it; `place`: the kit's parts it stands in. */
  function condsOf(from: ts.Node): { conds: Said[]; owner: Fn | undefined; place: Deps } {
    let owner: Fn | undefined;
    const place: Deps[] = [];
    const climb = (start: ts.Node, follow: boolean): Said[] => {
      const conds: Said[] = [];
      for (let n = start, p = start.parent as ts.Node | undefined; p; n = p, p = p.parent) {
        if (ts.isJsxAttribute(p)) place.push(heldBy(p));
        if (ts.isBinaryExpression(p) && p.right === n && /^(&&|\|\||\?\?)$/.test(p.operatorToken.getText())) conds.push(judge(p.left, p.operatorToken.getText() === '&&'));
        else if (ts.isConditionalExpression(p) && p.condition !== n) conds.push(judge(p.condition, p.whenTrue === n));
        else if (ts.isIfStatement(p) && p.expression !== n) conds.push(judge(p.expression, p.thenStatement === n));
        else if (ts.isCaseClause(p)) conds.push(judge(p.parent.parent.expression, true));
        else if (ts.isBlock(p)) conds.push(...past(p, n));
        // Kept in a constant first, or put into a list (`tabs.push({ … })`): it stands where that is used, at one place or another.
        const into = ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression !== n && p.expression.name.text === 'push' ? p.expression.expression : ts.isVariableDeclaration(p) ? p.name : undefined;
        if (follow && into && ts.isIdentifier(into)) {
          const name = into.text;
          const inside = enclosing(p);
          const used: Said[] = [];
          const visit = (u: ts.Node): void => {
            if (ts.isIdentifier(u) && u.text === name && u.parent !== p && !ts.isPropertyAccessExpression(u.parent)) used.push(both(climb(u, false)));
            ts.forEachChild(u, visit);
          };
          if (inside?.body) visit(inside.body);
          if (used.length > 0) conds.push(either(used));
        }
        if (isFn(p) && enclosing(p) === undefined) {
          owner = p;
          return conds;
        }
      }
      return conds;
    };
    const conds = climb(from, true);
    return { conds, owner, place: join(place) };
  }
  function enclosing(n: ts.Node): Fn | undefined {
    for (let p = n.parent as ts.Node | undefined; p; p = p.parent) if (isFn(p)) return p;
    return undefined;
  }
  type Opened = Pick<DirtyDrawer, 'opener'> & { readonly on: Deps; readonly under: Deps };
  /** The nearest condition that opens it: its own, else the one at each place that draws the part it stands in. */
  function opened(el: ts.JsxOpeningLikeElement | ts.CallExpression, way: ReadonlySet<ts.Node>): Opened {
    const node = ts.isJsxOpeningElement(el) ? el.parent : el;
    const { conds, owner, place } = condsOf(node);
    const open = ts.isCallExpression(el) ? undefined : (valueOf(attrOf(el, 'isOpen')) ?? valueOf(attrOf(el, 'open')));
    const own = open === undefined || open === true ? free : judge(open, true);
    const here = both([own, ...conds]);
    const above = owner && !way.has(owner) ? (sites.get(owner) ?? []).map((s) => opened(s, new Set([...way, owner]))) : [];
    const kits = join([place, ...above.map((o) => new Set([...o.under].filter((v) => v.startsWith('k:'))))]);
    // Those it asks for themselves, where there are any, and those made to keep a drawer open: `app` opens a chat app's
    // drawer, not the Bot whose list holds it.
    if (here.by === 'address') return { opener: 'address', on: here.straight.size > 0 ? new Set([...here.on].filter((v) => here.straight.has(v) || v.startsWith('d:'))) : here.on, under: kits };
    const by = above.filter((o) => o.opener === 'address');
    // A part that is nothing but its drawer: its state only picks the step (the codes after the form), its own place opens it.
    let up: ts.Node = node.parent;
    while (ts.isParenthesizedExpression(up)) up = up.parent;
    const step = here.by === 'state' && own.by !== 'state' && ts.isReturnStatement(up);
    if (by.length > 0 && (here.by !== 'state' || step)) return { opener: 'address', on: join(by.map((o) => o.on)), under: kits };
    const under = join([here.on, place, ...above.flatMap((o) => [o.on, o.under])]);
    return { opener: here.by === 'state' || above.some((o) => o.opener === 'state') ? 'state' : 'unread', on: NONE, under };
  }

  // ── What the drawer guards ─────────────────────────────────────────────────────────────────────────────────────
  /** The strings of a list, through constants, a ternary and `LISTS[kind]` (every list of it); null: not readable. */
  function listed(e: ts.Expression): string[] | null {
    const x = unwrap(e);
    const all = (parts: readonly (string[] | null)[]): string[] | null => (parts.some((p) => p === null) ? null : parts.flatMap((p) => p!));
    if (ts.isArrayLiteralExpression(x)) return all(x.elements.map((i) => { const s = literal(i); return s === undefined ? null : [s]; }));
    if (ts.isConditionalExpression(x)) return all([listed(x.whenTrue), listed(x.whenFalse)]);
    if (ts.isIdentifier(x)) {
      if (x.text === 'undefined') return [];
      const b = lookup(x);
      return b?.from === 'value' && b.path.length === 0 ? listed(b.init) : null;
    }
    if (ts.isElementAccessExpression(x)) return listed(x.expression);
    if (ts.isObjectLiteralExpression(x)) return all(x.properties.map((p) => (ts.isPropertyAssignment(p) ? listed(p.initializer) : null)));
    return null;
  }
  /** Can it come out naming nothing: one end of its choice, also behind a constant, is `undefined` or `[]`. */
  function canBeEmpty(e: ts.Expression): boolean {
    const x = unwrap(e);
    if (ts.isConditionalExpression(x)) return canBeEmpty(x.whenTrue) || canBeEmpty(x.whenFalse);
    const b = ts.isIdentifier(x) && x.text !== 'undefined' ? lookup(x) : undefined;
    if (b?.from === 'value' && b.path.length === 0) return canBeEmpty(b.init);
    return listed(x)?.length === 0;
  }
  function guardOf(el: ts.JsxOpeningLikeElement): DirtyDrawer['guard'] {
    const said = valueOf(attrOf(el, 'guardParams'));
    if (said !== undefined) return { names: said === true ? null : listed(said), always: said === true || !canBeEmpty(said) };
    for (const p of el.attributes.properties) {
      if (!ts.isJsxSpreadAttribute(p)) continue;
      const ends = spreadEnds(p.expression).map((o) => o && propOf(o, 'guardParams'));
      const said = ends.filter((v): v is ts.Expression => !!v);
      const named = said.map(listed);
      if (named.length > 0) return { names: named.some((v) => v === null) ? null : [...new Set(named.flatMap((v) => v!))], always: said.length === ends.length && !said.some(canBeEmpty) };
    }
    return null;
  }

  return boxes.map((el): DirtyDrawer => {
    const sf = el.getSourceFile();
    const o = opened(el, new Set());
    const around = o.opener === 'address' ? NONE : o.under;
    const id = valueOf(attrOf(el, 'overlayId'));
    return {
      key: `${sf.fileName} overlay:${(id !== true && literal(id)) || '?'}`,
      at: `${sf.fileName}:${sf.getLineAndCharacterOfPosition(el.getStart()).line + 1}`,
      kind: el.tagName.getText(),
      opener: o.opener,
      params: paramsOf(o.on),
      kept: [...o.on].filter((d) => d.startsWith('d:')).map((d) => d.slice(2)).sort(),
      under: paramsOf(around),
      held: paramsOf(new Set([...around].filter((d) => d.startsWith('k:')))),
      guard: guardOf(el),
      busy: has(el, 'busy'),
    };
  }).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** The search values this drawer still has to name: each one useDrawerParam keeps, else at least one of the others. One that
 *  the page's state opens inside a part the address shows: each one the kit holds (`held`), else at least one around it. */
export function unguarded(d: DirtyDrawer): readonly string[] {
  if (d.opener === 'unread') return [];
  const named = d.guard?.names ?? [];
  const [each, any] = d.opener === 'address' ? [d.kept, d.params] : [d.held, d.under];
  if (each.length > 0) return each.filter((p) => !named.includes(p));
  return any.some((p) => named.includes(p)) ? [] : any;
}
