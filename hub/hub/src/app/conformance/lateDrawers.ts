// Drawers and dialogs whose code comes with the first press, but not through the kit's lazyPanel. React's own `lazy` shows such a
// part 300 ms after its placeholder at the earliest, however fast the file comes, and says nothing while a slow line brings it;
// lazyPanel does neither. This reads the sources: it follows every `lazy(…)` of React to the component it brings and looks at what
// that component draws outermost. Rule: app/conformance.latedrawers.test.ts.
//
// What it cannot see: a component handed to `lazy` in a variable that is put together elsewhere, and one from outside hub/src.
import { posix } from 'node:path';
import ts from 'typescript';

export interface LateDrawer {
  /** `<hub/src file>:<line>` of the call. */
  readonly at: string;
  /** What it brings: `<hub/src file> <export>`. */
  readonly brings: string;
  /** The frame that is drawn outermost there: `Drawer`, `Dialog`, … */
  readonly frame: string;
}

/** Frames that lie over the page: the kit's, and React Aria's that a part draws by itself. */
const FRAMES = /^(?:Drawer|Dialog|ConfirmDialog|TypedConfirmDialog|Sheet|ModalOverlay|Modal)$/;
const ALIASES: Readonly<Record<string, string>> = { '@kit': 'kit/index', '@shell': 'shell', '@core': 'core/index' };

type Fn = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;
const isFn = (n: ts.Node): n is Fn => ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n);

function open(e: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression(e) ? open(e.expression) : e;
}

/** `files`: the sources by their path under hub/src, tests left out. */
export function lateDrawers(files: ReadonlyMap<string, string>): LateDrawer[] {
  const trees = new Map<string, ts.SourceFile>();
  const tree = (f: string): ts.SourceFile => {
    const known = trees.get(f);
    if (known) return known;
    const made = ts.createSourceFile(f, files.get(f) ?? '', ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    trees.set(f, made);
    return made;
  };
  const fileAt = (from: string, spec: string): string | undefined => {
    const alias = Object.keys(ALIASES).find((a) => spec === a || spec.startsWith(`${a}/`));
    const base = alias === undefined ? posix.join(posix.dirname(from), spec) : spec === alias ? (ALIASES[alias] ?? '') : posix.join(alias.slice(1), spec.slice(alias.length));
    return alias === undefined && !spec.startsWith('.') ? undefined : [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((f) => files.has(f));
  };

  /** What the name stands for in this file, through imports and re-exports. */
  function find(file: string, name: string, depth = 0): { file: string; node: ts.Node } | undefined {
    if (depth > 8) return undefined;
    for (const st of tree(file).statements) {
      if (ts.isFunctionDeclaration(st) && (st.name?.text === name || (name === 'default' && st.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)))) return { file, node: st };
      if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) return { file, node: open(d.initializer) };
      if (ts.isExportAssignment(st) && name === 'default') {
        const e = open(st.expression);
        return ts.isIdentifier(e) ? find(file, e.text, depth + 1) : { file, node: e };
      }
      const from = (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? fileAt(file, st.moduleSpecifier.text) : undefined;
      if (from === undefined) {
        if (ts.isExportDeclaration(st) && !st.moduleSpecifier && st.exportClause && ts.isNamedExports(st.exportClause)) for (const el of st.exportClause.elements) if (el.name.text === name && el.propertyName) return find(file, el.propertyName.text, depth + 1);
        continue;
      }
      if (ts.isImportDeclaration(st)) {
        if (st.importClause?.name?.text === name) return find(from, 'default', depth + 1);
        const named = st.importClause?.namedBindings;
        if (named && ts.isNamedImports(named)) for (const el of named.elements) if (el.name.text === name) return find(from, (el.propertyName ?? el.name).text, depth + 1);
      } else if (ts.isExportDeclaration(st)) {
        if (!st.exportClause) {
          const hit = find(from, name, depth + 1);
          if (hit) return hit;
        } else if (ts.isNamedExports(st.exportClause)) for (const el of st.exportClause.elements) if (el.name.text === name) return find(from, (el.propertyName ?? el.name).text, depth + 1);
      }
    }
    return undefined;
  }

  /** The frame a component draws outermost, in any of its answers; undefined when it draws in the page. */
  function frameOf(file: string, node: ts.Node, depth = 0): string | undefined {
    if (depth > 6) return undefined;
    if (ts.isCallExpression(node)) {
      const inner = node.arguments.map(open).find((a) => isFn(a) || ts.isIdentifier(a));
      return inner ? (ts.isIdentifier(inner) ? named(file, inner.text, depth) : frameOf(file, inner, depth + 1)) : undefined;
    }
    if (ts.isIdentifier(node)) return named(file, node.text, depth);
    if (!isFn(node) || !node.body) return undefined;
    if (!ts.isBlock(node.body)) return drawn(file, node.body, depth);
    let hit: string | undefined;
    const visit = (n: ts.Node): void => {
      if (hit !== undefined || isFn(n)) return;
      if (ts.isReturnStatement(n) && n.expression) hit = drawn(file, n.expression, depth);
      else ts.forEachChild(n, visit);
    };
    visit(node.body);
    return hit;
  }
  function named(file: string, name: string, depth: number): string | undefined {
    if (FRAMES.test(name)) return name;
    const at = find(file, name);
    return at ? frameOf(at.file, at.node, depth + 1) : undefined;
  }
  function drawn(file: string, expression: ts.Expression, depth: number): string | undefined {
    const e = open(expression);
    if (ts.isConditionalExpression(e)) return drawn(file, e.whenTrue, depth) ?? drawn(file, e.whenFalse, depth);
    if (ts.isBinaryExpression(e)) return drawn(file, e.right, depth) ?? (e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? undefined : drawn(file, e.left, depth));
    if (ts.isCallExpression(e) && /(?:^|\.)createPortal$/.test(e.expression.getText())) return e.arguments[0] ? drawn(file, e.arguments[0], depth) : undefined;
    const tag = ts.isJsxElement(e) ? e.openingElement.tagName : ts.isJsxSelfClosingElement(e) ? e.tagName : undefined;
    const children = ts.isJsxElement(e) || ts.isJsxFragment(e) ? e.children.filter((c) => !ts.isJsxText(c) || c.text.trim() !== '') : [];
    if (tag && ts.isIdentifier(tag)) {
      const own = named(file, tag.text, depth);
      if (own) return own;
    }
    // A provider or a fragment draws nothing itself. A plain element of the page is where the search ends; beside one, a frame
    // belongs to a part that stands in the page. So with several parts each has to be a frame, and one of them always there: where
    // each waits for a condition, the part came with the page and asks later (HomeTiles).
    const through = ts.isJsxFragment(e) || (tag !== undefined && /(?:Provider|Context|Boundary|Suspense|Scope)$/.test(tag.getText()));
    if (!through || (children.length > 1 && children.every((c) => ts.isJsxExpression(c)))) return undefined;
    const parts = children.map((c) => (ts.isJsxText(c) ? undefined : ts.isJsxExpression(c) ? c.expression && drawn(file, c.expression, depth) : drawn(file, c, depth)));
    return parts.includes(undefined) ? undefined : parts[0];
  }

  /** The import a loader leads to, written in it or behind a `load…` function, and the name taken from it. */
  function brought(file: string, loader: ts.Node, wanted: { name: string }, depth = 0): { file: string } | undefined {
    let hit: { file: string } | undefined;
    const visit = (n: ts.Node): void => {
      if (ts.isPropertyAssignment(n) && n.name.getText() === 'default' && ts.isPropertyAccessExpression(open(n.initializer))) wanted.name = (open(n.initializer) as ts.PropertyAccessExpression).name.text;
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
        const f = fileAt(file, n.arguments[0].text);
        if (f) hit ??= { file: f };
      } else if (ts.isIdentifier(n) && depth < 4 && !ts.isPropertyAccessExpression(n.parent) && !ts.isPropertyAssignment(n.parent)) {
        const at = find(file, n.text);
        if (at && isFn(at.node) && at.node !== loader && !hit) {
          const inner = { name: 'default' };
          hit = brought(at.file, at.node, inner, depth + 1);
          // The load function may take it by its name already; a name taken in the call itself counts more.
          if (hit && wanted.name === 'default') wanted.name = inner.name;
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(loader);
    return hit;
  }

  const out: LateDrawer[] = [];
  for (const [f, text] of files) {
    if (!/\blazy\b/.test(text)) continue;
    const sf = tree(f);
    const names = new Set<string>();
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.moduleSpecifier.text !== 'react') continue;
      const c = st.importClause;
      if (c?.name) names.add(`${c.name.text}.lazy`);
      if (c?.namedBindings && ts.isNamespaceImport(c.namedBindings)) names.add(`${c.namedBindings.name.text}.lazy`);
      if (c?.namedBindings && ts.isNamedImports(c.namedBindings)) for (const el of c.namedBindings.elements) if ((el.propertyName ?? el.name).text === 'lazy') names.add(el.name.text);
    }
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && names.has(n.expression.getText()) && n.arguments[0]) {
        const wanted = { name: 'default' };
        const from = brought(f, n.arguments[0], wanted);
        const part = from && find(from.file, wanted.name);
        const frame = part && frameOf(part.file, part.node);
        if (from && frame) out.push({ at: `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, brings: `${from.file} ${wanted.name}`, frame });
      }
      ts.forEachChild(n, visit);
    };
    if (names.size > 0) visit(sf);
  }
  return out;
}
