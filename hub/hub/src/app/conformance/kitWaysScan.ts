// The kit-ways scan behind app/conformance.kitways.test.ts: code that does by hand what a kit or core helper already does,
// a pattern found on nearly every page. Each rule names the shared way that replaces the site (KITWAYS_FIX). Read from the
// syntax tree, so a comment, a string or a type never matches and a call spread over several lines reads as one call.
// Test-only: nothing in the app imports this module.
//   view.inlineSearch    a useDataView `search` made in render (a function or a field list in the call, or a local made in render)
//   view.inlineFilters   a useDataView `filters` list made in render
//   view.inlineGroup     a useDataView `group` made in render
//   view.inlineColumns   a useDataView `columns` list written in the call
//   view.renderColumns   a column list made in a component body (outside useMemo) and handed to useDataView or a table
//   poll.interval        a raw setInterval
//   locale.intl          a `new Intl.*` that leaves the language to the browser, or one made when its module loads (outside byLocale)
//   locale.compare       a localeCompare that leaves the language to the browser
//   locale.toLocale      a toLocaleString / toLocaleDateString / toLocaleTimeString that leaves the language to the browser
//   locale.navigator     a read of navigator.language or navigator.languages
//   fork.signOutAction   a page's own SignOutAction
//   fork.protectedPath   a copy of core protectedPath
//   fork.computerState   a page's own folding of computer status words
//   look.number          a page stylesheet that sets a counter's type (--t-stat, --t-readout)
//   look.headSign        an icon put before a page's title (the head's `leading` place is for a drawn object)
//   look.agentHint       "Use with your agent" anywhere but among a head's actions
// Plain buttons, raw headings and a title's type in page CSS are checked by the anatomy scan.
import ts from 'typescript';
import type { Table } from './ratchet';

export const KITWAYS_RULES = [
  'view.inlineSearch',
  'view.inlineFilters',
  'view.inlineGroup',
  'view.inlineColumns',
  'view.renderColumns',
  'poll.interval',
  'locale.intl',
  'locale.compare',
  'locale.toLocale',
  'locale.navigator',
  'fork.signOutAction',
  'fork.protectedPath',
  'fork.computerState',
  'look.number',
  'look.headSign',
  'look.agentHint',
] as const;
export type KitWaysRule = (typeof KITWAYS_RULES)[number];
export interface KitWaysHit { rule: KitWaysRule; file: string; line: number; what: string }

const MEMO = 'a module constant, or useMemo / useCallback with the deps it reads';
/** What fixes a hit of each rule: the shared way to use instead. */
export const KITWAYS_FIX: Record<KitWaysRule, string> = {
  'view.inlineSearch': `a new \`search\` each render runs search, sort and facets again and hands DataTable new rows: make it ${MEMO}`,
  'view.inlineFilters': `make \`filters\` ${MEMO}, so the filter pipeline runs only when they change`,
  'view.inlineGroup': `make \`group\` ${MEMO}`,
  'view.inlineColumns': `make \`columns\` ${MEMO}: DataTable measures and plans the columns again on each new list`,
  'view.renderColumns': `make the column list ${MEMO}: DataTable measures and plans the columns again on each new list`,
  'poll.interval': 'a clock uses the kit useNow; a read that repeats uses a query\'s refetchInterval (it waits while the window is unfocused) instead of a raw interval; a heartbeat that must run while the tab is hidden keeps its row',
  'locale.intl': "pass hubLocale() (or a fixed locale where the format is fixed); a formatter kept at module level goes through byLocale((locale) => new Intl…) (AGENTS.md \"Never ask the browser for the locale\")",
  'locale.compare': 'names sort with the kit compareNatural; a machine key compares with < and >; otherwise pass hubLocale()',
  'locale.toLocale': 'use a kit formatter (formatDate, formatTime, formatNumber) or pass hubLocale()',
  'locale.navigator': 'the language is hubLocale() (kit/lang.ts decides it); never read the browser\'s',
  'fork.signOutAction': 'NoAccessState takes `signOut` (kit/states/Recipes.tsx and its terminal sibling): drop the page copy',
  'fork.protectedPath': 'call core protectedPath (core/files-path.ts)',
  'fork.computerState': 'use core computerState / computerDisplayState (core/computer.ts)',
  'look.number': 'counters are the kit StatStrip, or CountTiles when a press filters the list; one figure is a Stat',
  'look.headSign': 'every page head is alike: title, one line, actions; the menu already shows the page\'s sign, so drop the icon (a drawn object or the thing\'s own mark may stand in `leading`)',
  'look.agentHint': 'put <AgentHint> into the header\'s `actions`; a sentence that belongs to it is its `note`',
};

/** Files the rules read: app source only (no tests, specs, scenarios, fixtures, shots, gallery, e2e helpers, goldens,
 *  or the test infrastructure under core/test, term/test and term/scenario), and the pages' stylesheets. */
export function kitWaysScope(rel: string): boolean {
  if (/^pages\/.+\.module\.css$/.test(rel)) return true;
  if (!/\.tsx?$/.test(rel) || rel.endsWith('.d.ts')) return false;
  if (/\.(?:test|spec|scenario)\.tsx?$/.test(rel)) return false;
  if (/(?:^|\/)(?:fixtures?|gallery|e2e[^/]*|term-golden)\//.test(rel)) return false;
  if (/^(?:core\/test|term\/test|term\/scenario)\//.test(rel)) return false;
  const base = rel.slice(rel.lastIndexOf('/') + 1);
  return !/^(?:fixtures?|shots|e2e|testing)(?:\.[\w-]+)*\.tsx?$/.test(base) && !/[Ff]ixtures?\.tsx?$/.test(base);
}

/** Each helper's own home never counts against its rule. */
const HOMES: Partial<Record<KitWaysRule, RegExp>> = {
  'poll.interval': /^kit\/useNow\.ts$/,
  'locale.intl': /^kit\/lang\.ts$/,
  'locale.compare': /^kit\/lang\.ts$/,
  'locale.toLocale': /^kit\/lang\.ts$/,
  'locale.navigator': /^kit\/lang\.ts$/,
  'fork.signOutAction': /^kit\/states\/Recipes(?:\.term)?\.tsx$/,
  'fork.protectedPath': /^core\/files-path\.ts$/,
  'fork.computerState': /^core\/computer\.ts$/,
  'look.headSign': /^kit\//,
  'look.agentHint': /^kit\//,
};

/** Hooks that run a function they are given only once per change of their deps (useMemo) or once at mount (a lazy
 *  initial state), never on every render: the hook and the position of that function among its arguments. useCallback
 *  and useRef keep the function itself, whose body runs whenever it is called (each render, for a render function). */
const MEMO_RUNS = new Map([['useMemo', 0], ['useState', 0], ['useReducer', 2]]);
/** Array methods that answer a new array. */
const ARRAY_MAKERS = new Set(['map', 'filter', 'flatMap', 'concat', 'slice', 'toSorted', 'toReversed', 'toSpliced']);
const TO_LOCALE = new Set(['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']);

type Made = 'array' | 'object' | 'function';

const calleeName = (e: ts.Expression): string | undefined =>
  ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : undefined;

function unwrap(e: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) || ts.isTypeAssertionExpression(e)) e = e.expression;
  return e;
}

/** The function `node` sits in, or undefined at module level. */
function enclosingFunction(node: ts.Node): ts.SignatureDeclaration | undefined {
  for (let p = node.parent; p; p = p.parent) if (ts.isFunctionLike(p)) return p;
  return undefined;
}

/** The argument position a function takes in a call (parentheses or a cast around it included), with the call. */
function asArgument(fn: ts.Node): { call: ts.CallExpression; index: number } | undefined {
  let arg: ts.Node = fn;
  while (arg.parent && (ts.isParenthesizedExpression(arg.parent) || ts.isAsExpression(arg.parent) || ts.isSatisfiesExpression(arg.parent) || ts.isTypeAssertionExpression(arg.parent))) arg = arg.parent;
  const call = arg.parent;
  if (!call || !ts.isCallExpression(call)) return undefined;
  const index = call.arguments.findIndex((a) => a === arg);
  return index < 0 ? undefined : { call, index };
}

/** Whether `fn` is the function a memo hook runs (useMemo(() => …), a lazy initial state). */
function isMemoCallback(fn: ts.Node): boolean {
  const at = asArgument(fn);
  return !!at && MEMO_RUNS.get(calleeName(at.call.expression) ?? '') === at.index;
}

/** Whether the value at `e` (a function made inside `memo`, or a name for it) leaves `memo` in its result: returned,
 *  or held in what it returns (an object, an array, a JSX element). A function only called or passed to a call inside
 *  the memo runs while the memo runs. */
function escapesMemo(e: ts.Node, memo: ts.SignatureDeclaration, depth = 0): boolean {
  if (depth > 4) return false;
  let at: ts.Node = e;
  // Follow the value outwards through what only carries it.
  for (let p = at.parent; p; at = p, p = p.parent) {
    if (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p) || ts.isTypeAssertionExpression(p) || ts.isNonNullExpression(p)) continue;
    if (ts.isConditionalExpression(p) && p.condition !== at) continue;
    if (ts.isBinaryExpression(p) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(p.operatorToken.kind)) continue;
    if (ts.isArrayLiteralExpression(p) || ts.isObjectLiteralExpression(p) || ts.isSpreadElement(p) || ts.isSpreadAssignment(p)) continue;
    if ((ts.isPropertyAssignment(p) && p.initializer === at) || ts.isShorthandPropertyAssignment(p)) continue;
    if (ts.isJsxExpression(p) || ts.isJsxAttribute(p) || ts.isJsxAttributes(p) || ts.isJsxSpreadAttribute(p) || ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p) || ts.isJsxElement(p) || ts.isJsxFragment(p)) continue;
    break;
  }
  const p = at.parent;
  if (!p) return false;
  if (p === memo && ts.isArrowFunction(memo) && memo.body === at) return true;
  if (ts.isReturnStatement(p)) return enclosingFunction(p) === memo;
  // A name for it: it escapes when one of its uses does (a call of it or passing it to a call does not).
  const name = ts.isVariableDeclaration(p) && p.initializer === at && ts.isIdentifier(p.name) ? p.name.text : ts.isFunctionDeclaration(e) ? e.name?.text : undefined;
  if (!name) return false;
  let out = false;
  const look = (n: ts.Node): void => {
    if (out) return;
    if (ts.isIdentifier(n) && n.text === name && n.parent !== p && n.parent !== e) {
      const call = n.parent;
      const called = ts.isCallExpression(call) && call.expression === n;
      if (!called && !asArgument(n) && escapesMemo(n, memo, depth + 1)) out = true;
    }
    ts.forEachChild(n, look);
  };
  const body = (memo as ts.SignatureDeclaration & { body?: ts.Node }).body;
  if (body) look(body);
  return out;
}

/** Whether a value made at `node` is a new one on each render. Module level is made once. Inside a memo hook's
 *  function it is made when the memo runs, also inside a function made there that is only called or passed to a call
 *  (a `.map` callback, a local helper); but a function the memo hands out in its result (`useMemo(() => () => …)`)
 *  runs when it is called, so what it makes is new on each call: counted like render. */
function madeEachRender(node: ts.Node): boolean {
  const between: ts.SignatureDeclaration[] = [];
  for (let p = node.parent; p; p = p.parent) {
    if (!ts.isFunctionLike(p)) continue;
    if (isMemoCallback(p)) return between.some((f) => escapesMemo(f, p));
    between.push(p);
  }
  return between.length > 0;
}

function bindsName(name: ts.BindingName, text: string): boolean {
  if (ts.isIdentifier(name)) return name.text === text;
  return name.elements.some((e) => !ts.isOmittedExpression(e) && bindsName(e.name, text));
}

/** The `const`/`let` declaration or the function declaration an identifier names, found by walking out through the
 *  blocks around it; undefined for a parameter, an import or anything else. */
function declarationOf(id: ts.Identifier): ts.VariableDeclaration | ts.FunctionDeclaration | undefined {
  for (let p: ts.Node | undefined = id.parent; p; p = p.parent) {
    const statements = ts.isBlock(p) || ts.isSourceFile(p) || ts.isModuleBlock(p) || ts.isCaseClause(p) || ts.isDefaultClause(p) ? p.statements : undefined;
    for (const s of statements ?? []) {
      if (ts.isFunctionDeclaration(s) && s.name?.text === id.text) return s;
      if (!ts.isVariableStatement(s)) continue;
      for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === id.text) return d;
    }
    if (ts.isFunctionLike(p) && p.parameters.some((param) => bindsName(param.name, id.text))) return undefined;
  }
  return undefined;
}

/** What kind of new value `e` makes on each render (an array, object or function literal, a new array from an array
 *  method, or a local made in render that holds one), with the node that makes it; null when it is not new each time. */
function madeValue(e: ts.Expression | undefined, depth = 0): { kind: Made; at: ts.Node; viaLocal: boolean } | null {
  if (!e || depth > 4) return null;
  const v = unwrap(e);
  if (ts.isArrayLiteralExpression(v)) return { kind: 'array', at: v, viaLocal: false };
  if (ts.isObjectLiteralExpression(v)) return { kind: 'object', at: v, viaLocal: false };
  if (ts.isArrowFunction(v) || ts.isFunctionExpression(v)) return { kind: 'function', at: v, viaLocal: false };
  if (ts.isConditionalExpression(v)) return madeValue(v.whenTrue, depth + 1) ?? madeValue(v.whenFalse, depth + 1);
  if (ts.isBinaryExpression(v)) {
    const op = v.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return madeValue(v.right, depth + 1);
    if (op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.BarBarToken) return madeValue(v.left, depth + 1) ?? madeValue(v.right, depth + 1);
    return null;
  }
  if (ts.isCallExpression(v) && ts.isPropertyAccessExpression(v.expression) && ARRAY_MAKERS.has(v.expression.name.text)) return { kind: 'array', at: v, viaLocal: false };
  // `base.search`: the property of a local object made in render (`customSearch ?? base.search`).
  if (ts.isPropertyAccessExpression(v) && ts.isIdentifier(v.expression)) {
    const d = declarationOf(v.expression);
    if (!d || !ts.isVariableDeclaration(d) || !d.initializer || !madeEachRender(d)) return null;
    for (const o of spreadObjects(d.initializer, depth + 1)) {
      for (const p of o.properties) {
        if (!p.name || !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) || p.name.text !== v.name.text) continue;
        if (ts.isMethodDeclaration(p)) return { kind: 'function', at: p, viaLocal: true };
        // `at` stays where the value is made, so one value reached as `base.columns` and through `...base` is one site.
        const inner = madeValue(ts.isPropertyAssignment(p) ? p.initializer : ts.isShorthandPropertyAssignment(p) ? p.name : undefined, depth + 1);
        if (inner) return { ...inner, viaLocal: true };
      }
    }
    return null;
  }
  if (ts.isIdentifier(v)) {
    const d = declarationOf(v);
    if (!d || !madeEachRender(d)) return null;
    // A function declared in a component body is a new function on each render.
    if (ts.isFunctionDeclaration(d)) return { kind: 'function', at: d, viaLocal: true };
    if (!d.initializer) return null;
    const inner = madeValue(d.initializer, depth + 1);
    return inner && { ...inner, at: d, viaLocal: true };
  }
  return null;
}

/** The object literals a spread in the options can hand over: `...{ group }`, `...(on ? { group } : {})`,
 *  `...(on && { group })`, or a local made in render that holds one. */
function spreadObjects(e: ts.Expression, depth = 0): ts.ObjectLiteralExpression[] {
  if (depth > 4) return [];
  const v = unwrap(e);
  if (ts.isObjectLiteralExpression(v)) return [v];
  if (ts.isConditionalExpression(v)) return [...spreadObjects(v.whenTrue, depth + 1), ...spreadObjects(v.whenFalse, depth + 1)];
  if (ts.isBinaryExpression(v) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(v.operatorToken.kind)) {
    return [...(v.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? [] : spreadObjects(v.left, depth + 1)), ...spreadObjects(v.right, depth + 1)];
  }
  if (ts.isIdentifier(v)) {
    const d = declarationOf(v);
    return d && ts.isVariableDeclaration(d) && d.initializer && madeEachRender(d) ? spreadObjects(d.initializer, depth + 1) : [];
  }
  return [];
}

/** Intl's formatters: called with `new` or without, both make one in the locale given (the browser's when none). */
const INTL_MAKERS = new Set(['Collator', 'DateTimeFormat', 'DisplayNames', 'DurationFormat', 'ListFormat', 'Locale', 'NumberFormat', 'PluralRules', 'RelativeTimeFormat', 'Segmenter']);

/** `Intl.X(...).resolvedOptions().timeZone`: the zone, which no locale changes. */
function readsTimeZoneOnly(node: ts.Node): boolean {
  const ro = node.parent;
  if (!ro || !ts.isPropertyAccessExpression(ro) || ro.name.text !== 'resolvedOptions') return false;
  const call = ro.parent;
  const tz = call?.parent;
  return !!call && ts.isCallExpression(call) && !!tz && ts.isPropertyAccessExpression(tz) && tz.name.text === 'timeZone';
}

/** Whether a locale argument leaves the language to the browser: none, `undefined`, `[]`, or navigator's. */
function browserLocale(arg: ts.Expression | undefined): boolean {
  if (!arg) return true;
  const v = unwrap(arg);
  if (ts.isIdentifier(v) && v.text === 'undefined') return true;
  if (ts.isVoidExpression(v)) return true;
  if (ts.isArrayLiteralExpression(v)) return v.elements.length === 0 || v.elements.every((x) => isNavigatorLanguage(unwrap(x)));
  return isNavigatorLanguage(v);
}

/** navigator.language / navigator.languages (also through window, globalThis or self, optional chaining included). */
function isNavigatorLanguage(e: ts.Node): boolean {
  if (!ts.isPropertyAccessExpression(e) || (e.name.text !== 'language' && e.name.text !== 'languages')) return false;
  const o = unwrap(e.expression);
  return (ts.isIdentifier(o) && o.text === 'navigator') || (ts.isPropertyAccessExpression(o) && o.name.text === 'navigator');
}

/** Whether `node` sits in the maker handed to byLocale(…). */
function insideByLocale(node: ts.Node): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isFunctionLike(p) && p.parent && ts.isCallExpression(p.parent) && calleeName(p.parent.expression) === 'byLocale' && p.parent.arguments.some((a) => a === p)) return true;
  }
  return false;
}

/** The name of a function declared here (`function X`, or `const X =` a function, also wrapped as memo(…) or
 *  forwardRef(…)); a plain value of the same name is not one. */
function declaredFunction(n: ts.Node): string | undefined {
  if (ts.isFunctionDeclaration(n)) return n.name?.text;
  if (!ts.isVariableDeclaration(n) || !ts.isIdentifier(n.name) || !n.initializer) return undefined;
  let v = unwrap(n.initializer);
  if (ts.isCallExpression(v) && v.arguments[0] && ['memo', 'forwardRef'].includes(calleeName(v.expression) ?? '')) v = unwrap(v.arguments[0]);
  return ts.isArrowFunction(v) || ts.isFunctionExpression(v) ? n.name.text : undefined;
}

/** A regular expression that folds computer lifecycle words into one state (core/computer.ts owns that table): it names
 *  `provisioning`, a computer's own word, beside `starting`. A deployment's or a job's statuses never name both. */
const LIFECYCLE_REGEX = (text: string) => /\bstarting\b/.test(text) && /\bprovisioning\b/.test(text);

/** DataTable, which measures and plans its columns again on each new list (StaticTable and the like do not). */
const isTableTag = (tag: ts.JsxTagNameExpression) => tag.getText() === 'DataTable';

const MAY_HIT = /useDataView|DataTable|setInterval|Intl\.|localeCompare|toLocale|navigator|SignOutAction|protectedPath|computerState|computerDisplayState|starting|leading|<AgentHint/;

/** The look rule's hits in a page stylesheet: a counter's type, which only the kit's own parts set. A comment is
 *  blanked, line breaks kept, so a line number stays true. */
function lookScanCss(rel: string, text: string): KitWaysHit[] {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return [...css.matchAll(/var\(--t-(?:stat|readout)\)/g)].map((m) => ({ rule: 'look.number', file: rel, line: css.slice(0, m.index).split('\n').length, what: `a page's own ${m[0]}` }));
}

/** Whether a JSX element stands inside another part (a band, a card, a host element) rather than among a head's
 *  actions: the walk outwards ends at `actions` (a header's option or the kit PageHeader's prop) or at the name or
 *  function that hands the element on; a fragment only groups. */
function insideAnotherPart(node: ts.Node): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p) && ts.isIdentifier(p.name) && p.name.text === 'actions') {
      const owner = p.parent.parent;
      return (ts.isJsxOpeningElement(owner) || ts.isJsxSelfClosingElement(owner)) && owner.tagName.getText() !== 'PageHeader';
    }
    if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p)) return true;
    if (ts.isPropertyAssignment(p) || ts.isVariableDeclaration(p) || ts.isFunctionLike(p)) return false;
  }
  return false;
}

/** Every hit of every rule in one file (`rel`: its path under src/, forward slashes). */
export function kitWaysScanFile(rel: string, text: string): KitWaysHit[] {
  if (rel.endsWith('.css')) return kitWaysScope(rel) ? lookScanCss(rel, text) : [];
  // Every rule needs one of these words in the text: a file without any is not parsed.
  if (!kitWaysScope(rel) || !MAY_HIT.test(text)) return [];
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const hits: KitWaysHit[] = [];
  const columnSites = new Set<ts.Node>();
  const add = (rule: KitWaysRule, at: ts.Node, what: string) => {
    if (HOMES[rule]?.test(rel)) return;
    hits.push({ rule, file: rel, line: sf.getLineAndCharacterOfPosition(at.getStart(sf)).line + 1, what });
  };
  const columnList = (value: ts.Expression, inCall: boolean) => {
    const made = madeValue(value);
    // One list made in render counts once, however many ways it reaches the hook or a table (one rule per site).
    if (made?.kind !== 'array' || columnSites.has(made.at)) return;
    if (inCall && !made.viaLocal) {
      columnSites.add(made.at);
      add('view.inlineColumns', made.at, 'columns written in the useDataView call');
    }
    // A list written at the table: new each render only where that code runs on each render (not in a useMemo callback).
    else if (!made.viaLocal && !madeEachRender(made.at)) return;
    else {
      columnSites.add(made.at);
      add('view.renderColumns', made.at, 'a column list made in render');
    }
  };
  const keyOf = (p: ts.ObjectLiteralElementLike): string | undefined =>
    p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : undefined;
  // `overridden`: options a later property of an outer literal sets again, so this one never reaches the hook
  // ({ ...base, search: SEARCH } reads SEARCH, never base's search).
  const viewOptions = (options: ts.ObjectLiteralExpression, overridden: ReadonlySet<string> = new Set()) => {
    options.properties.forEach((p, i) => {
      if (ts.isSpreadAssignment(p)) {
        const later = new Set(overridden);
        for (const q of options.properties.slice(i + 1)) {
          const k = ts.isSpreadAssignment(q) ? undefined : keyOf(q);
          if (k) later.add(k);
        }
        for (const o of spreadObjects(p.expression)) viewOptions(o, later);
        return;
      }
      const key = keyOf(p);
      if (key && overridden.has(key)) return;
      const value = ts.isPropertyAssignment(p) ? p.initializer : ts.isShorthandPropertyAssignment(p) ? p.name : undefined;
      if (ts.isMethodDeclaration(p) && key === 'search') add('view.inlineSearch', p, 'a search method written in the call');
      if (!key || !value) return;
      if (key === 'columns') {
        columnList(value, true);
        return;
      }
      const made = madeValue(value);
      if (!made) return;
      const where = made.viaLocal ? 'made in render' : 'written in the call';
      if (key === 'search' && (made.kind === 'array' || made.kind === 'function')) add('view.inlineSearch', p, `search ${where}`);
      else if (key === 'filters' && made.kind === 'array') add('view.inlineFilters', p, `filters ${where}`);
      else if (key === 'group' && made.kind === 'object') add('view.inlineGroup', p, `group ${where}`);
    });
  };

  // `Intl.X(…)` or `new Intl.X(…)`: the browser's language (no locale, undefined, [] or navigator's) is a hit anywhere,
  // byLocale's maker included; a formatter made when the module loads is a hit unless byLocale makes it.
  const intlMaker = (node: ts.Node, e: ts.PropertyAccessExpression, args: ts.NodeArray<ts.Expression> | undefined) => {
    if (!ts.isIdentifier(e.expression) || e.expression.text !== 'Intl' || !INTL_MAKERS.has(e.name.text) || readsTimeZoneOnly(node)) return;
    const made = ts.isNewExpression(node) ? `new Intl.${e.name.text}` : `Intl.${e.name.text}()`;
    if (browserLocale(args?.[0])) add('locale.intl', node, `${made} with the browser language`);
    else if (!enclosingFunction(node) && !insideByLocale(node)) add('locale.intl', node, `${made} made when the module loads`);
  };

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression);
      if (name === 'useDataView' && node.arguments[0]) {
        const arg = unwrap(node.arguments[0]);
        if (ts.isObjectLiteralExpression(arg)) viewOptions(arg);
        else for (const o of spreadObjects(arg)) viewOptions(o);
      }
      // Intl.NumberFormat() without `new` makes one too.
      if (ts.isPropertyAccessExpression(node.expression)) intlMaker(node, node.expression, node.arguments);
      // Any receiver: window.setInterval, a host's own window object, globalThis.
      if (name === 'setInterval') add('poll.interval', node, 'setInterval');
      if (ts.isPropertyAccessExpression(node.expression)) {
        if (name === 'localeCompare' && (node.arguments.length < 2 || browserLocale(node.arguments[1]))) add('locale.compare', node.expression.name, 'localeCompare with the browser language');
        if (name && TO_LOCALE.has(name) && browserLocale(node.arguments[0])) add('locale.toLocale', node.expression.name, `${name} with the browser language`);
      }
    } else if (ts.isNewExpression(node)) {
      if (ts.isPropertyAccessExpression(node.expression)) intlMaker(node, node.expression, node.arguments);
    } else if (ts.isPropertyAccessExpression(node) && isNavigatorLanguage(node)) {
      add('locale.navigator', node, `navigator.${node.name.text}`);
    } else if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.name.text === 'columns') {
      const el = node.parent.parent;
      const value = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
      if ((ts.isJsxOpeningElement(el) || ts.isJsxSelfClosingElement(el)) && isTableTag(el.tagName) && value) columnList(value, false);
    } else if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.name.text === 'leading') {
      const el = node.parent.parent;
      const value = node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression ? unwrap(node.initializer.expression) : undefined;
      if (el.tagName.getText(sf) === 'PageHeader' && value && ts.isJsxSelfClosingElement(value) && value.tagName.getText(sf) === 'Icon') add('look.headSign', node, 'an icon before the title');
    } else if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(sf) === 'AgentHint') {
      // With isOpen the page opens the drawer itself. AgentHint draws no button or line of its own anywhere.
      const byPage = node.attributes.properties.some((p) => ts.isJsxAttribute(p) && ts.isIdentifier(p.name) && p.name.text === 'isOpen');
      if (!byPage && insideAnotherPart(node)) add('look.agentHint', node, 'AgentHint inside another part');
    } else if (ts.isPropertyAssignment(node) && keyOf(node) === 'leading' && ts.isJsxSelfClosingElement(unwrap(node.initializer)) && (unwrap(node.initializer) as ts.JsxSelfClosingElement).tagName.getText(sf) === 'Icon') {
      add('look.headSign', node, 'an icon before the title');
    } else if (ts.isRegularExpressionLiteral(node) && LIFECYCLE_REGEX(node.text)) {
      add('fork.computerState', node, 'a lifecycle-word regex');
    } else {
      const name = declaredFunction(node);
      if (name === 'SignOutAction') add('fork.signOutAction', node, 'SignOutAction');
      else if (name === 'protectedPath') add('fork.protectedPath', node, 'protectedPath');
      else if (name === 'computerState' || name === 'computerDisplayState') add('fork.computerState', node, name);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule, 'en'));
}

/** Every hit in a set of files (`path under src/` -> text). */
export const kitWaysScan = (files: Readonly<Record<string, string>>): KitWaysHit[] =>
  Object.entries(files).flatMap(([rel, text]) => kitWaysScanFile(rel, text));

/** Hits counted per rule and file, the allow table's shape. */
export function kitWaysCounts(hits: readonly KitWaysHit[]): Table {
  const out: Table = {};
  for (const h of hits) {
    const row = (out[h.rule] ??= {});
    row[h.file] = (row[h.file] ?? 0) + 1;
  }
  return out;
}
