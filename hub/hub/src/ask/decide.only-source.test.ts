// decide.only-source.test.ts: a decision reaches AskEngine.decide / AskEngine.answer only
// through the active source: active.ts decideLike, called by activate.ts guarded(['decide'] / ['answer']), which checks the
// capability table's prerequisites (journal, recovery, attachment hold, approver lease for a Strict chat). A surface that called
// the engine straight (the dock column did) would decide with none of them. The engine itself carries no copy of that check
// (one policy table, capability.ts).
//
// Both scans run on the TypeScript checker over a program built from hub/tsconfig.json (every non-test file, root files included),
// so a spelling cannot hide a reference:
// 1. References: every use of the two engine members' symbols (property access, literal element access, destructuring, a method
//    taken out or handed to call/apply/bind, a mapped type of AskEngine) outside the class itself must be in ALLOWED, exactly.
// 2. Imports: outside src/ask no non-test file imports a module that RESOLVES (ts.resolveModuleName under the tsconfig paths, so
//    relative and alias spellings are the same thing) into src/ask, except the doors named in DOORS and JSON data; no door hands out
//    the engine.
// Known gap, by design: an engine handed on as plain `any` or `unknown` is lost to the checker, so a call on that `any` is not seen
// (cast back to the engine's type it is). Neither scan covers it; the second one only keeps other folders from importing the engine.
// src/ask/accept is the acceptance harness (test-only helpers) and is not scanned. Fixtures below hold every form the check must catch.
import { join, relative, sep } from 'node:path';
import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const HUB = join(SRC, '..');
const MEMBERS = ['decide', 'answer'];

/** file (relative to src) -> the reference texts allowed there, sorted. */
const ALLOWED: Record<string, string[]> = {
  // The one path to the engine: decideLike's `go` callback, for decide and for answer.
  'ask/active.ts': ['e.answer', 'e.decide'],
};

/** The modules of src/ask that the rest of the Hub may import, each by its full path and with what it is for. None of them may hand out
 *  the engine: a test below asks every one. */
const DOORS: Record<string, string> = {
  'index.ts': 'the panel and the hooks of the shell',
  'index.tsx': 'the same, should it hold JSX one day',
  'io.ts': 'the routes, data and logic for pages, without React',
  'panel/ModelBox.tsx': 'the one box that chooses a chat\'s model, in every message box; a component, so not in io.ts',
  'panelView.ts': 'which view the side panel shows, for the page that draws its chat',
  'dockState.ts': 'the "needs you" state for the menu and the terminal, without loading the panel',
  'logic.ts': 'the check of a stored record, for the terminal\'s own store, without what else io.ts loads',
  'journal/index.ts': 'the names of a stored record, for the terminal\'s own store',
};
const doorsOf = (root: string): string[] => Object.keys(DOORS).map((f) => join(root, 'ask', ...f.split('/')));

/** The files in which the type questions must meet a value of the engine's type: one that is missing was not asked. Take a file out
 *  only when it no longer holds an engine. */
const MET = ['AskPanel.tsx', 'Column.tsx', 'Composer.tsx', 'DockSession.tsx', 'active.ts', 'engine.ts', 'forkBand.tsx', 'registry.ts', 'source.ts', 'turnMenu.tsx'].map((f) => 'ask/' + f);
/** The least number of files the type questions are asked in. */
const ASKED_FLOOR = 30;

const isTestFile = (f: string) => /\.(test|spec)\.[cm]?[tj]sx?$/.test(f);

/** AskEngine (the class in <root>/ask/engine.ts) and the symbols of its own decide/answer. */
function targets(p: ts.Program, root: string): { cls: ts.Symbol; members: ts.Symbol[] } {
  const sf = p.getSourceFile(join(root, 'ask', 'engine.ts'));
  if (!sf) throw new Error('ask/engine.ts is not in the program');
  const tc = p.getTypeChecker(), members: ts.Symbol[] = [];
  let cls: ts.Symbol | undefined;
  ts.forEachChild(sf, (n) => {
    if (!ts.isClassDeclaration(n) || n.name?.text !== 'AskEngine') return;
    cls = tc.getSymbolAtLocation(n.name);
    for (const m of n.members) if (m.name && ts.isIdentifier(m.name) && MEMBERS.includes(m.name.text)) { const s = tc.getSymbolAtLocation(m.name); if (s) members.push(s); }
  });
  if (!cls || members.length !== MEMBERS.length) throw new Error(`AskEngine members not found: ${members.map((s) => s.name).join(',')}`);
  return { cls, members };
}

/** Every way the scanned files reach the engine members, by file: a reference to their symbols (the referencing expression's text),
 *  `computed:<expr>` for an element access with a non-literal key on an AskEngine value, and `escape:<expr>` for an AskEngine value
 *  handed to another type that has a decide or answer (an interface, a structural parameter, a type parameter's constraint), whose
 *  member symbols are not the engine's. The last two are asked only in the files `mayHold` names. `stand` gets every file in which a
 *  value of the engine's type was met. */
function engineRefs(p: ts.Program, root: string, mayHold: Set<string>, scanned: (f: string) => boolean, stand?: Set<string>): Record<string, string[]> {
  const tc = p.getTypeChecker(), { cls, members: want } = targets(p, root);
  const isTarget = (s: ts.Symbol | undefined): boolean => !!s && (want.includes(s) || tc.getRootSymbols(s).some((r) => want.includes(r)));
  const isEngine = (t: ts.Type): boolean => t.getSymbol() === cls || (t.isUnionOrIntersection() && t.types.some(isEngine));
  const loose = ts.TypeFlags.Any | ts.TypeFlags.Unknown;
  /** A type other than the engine (any/unknown aside) through which decide or answer can be called: a union member, null and
   *  undefined aside, or a type parameter's constraint counts. */
  const otherDecider = (t: ts.Type): boolean => {
    const u = tc.getNonNullableType(t);
    return (u.isUnion() ? u.types : [u]).some((m) => {
      const c = m.isTypeParameter() ? tc.getBaseConstraintOfType(m) ?? m : m;
      return !(c.flags & loose) && !isEngine(c) && MEMBERS.some((k) => tc.getApparentType(c).getProperty(k) !== undefined);
    });
  };
  /** The types `n` is handed to: its contextual type and, for an argument, the declared (uninstantiated) parameter type, whose type
   *  parameter the call itself instantiates to the engine. A destructuring initializer is not handed on (its pattern's members are
   *  references, seen above). */
  const receivers = (n: ts.Expression): ts.Type[] => {
    const q = n.parent;
    if ((ts.isVariableDeclaration(q) || ts.isParameter(q)) && !q.type && !ts.isIdentifier(q.name)) return [];
    const out: ts.Type[] = [];
    const ct = tc.getContextualType(n);
    if (ct) out.push(ct);
    if ((ts.isCallExpression(q) || ts.isNewExpression(q)) && q.arguments) {
      const prms = tc.getResolvedSignature(q)?.getDeclaration()?.parameters;
      const prm = prms?.length ? prms[Math.min(q.arguments.indexOf(n), prms.length - 1)] : undefined;
      if (prm) out.push(tc.getTypeAtLocation(prm));
    }
    return out;
  };
  /** An expression in a slot that gives it a contextual type (an argument, an initializer, a returned or assigned value, an element or
   *  property of a literal, a JSX attribute): the only places a value can be handed to another type. Checking only these keeps the
   *  scan inside its timeout. */
  const handed = (n: ts.Node): n is ts.Expression => {
    if (!ts.isExpression(n)) return false;
    const q = n.parent;
    return ((ts.isCallExpression(q) || ts.isNewExpression(q)) && !!q.arguments?.includes(n))
      || ((ts.isVariableDeclaration(q) || ts.isParameter(q) || ts.isPropertyDeclaration(q) || ts.isPropertyAssignment(q)) && q.initializer === n)
      || (ts.isShorthandPropertyAssignment(q) && q.name === n)
      || (ts.isArrowFunction(q) && q.body === n)
      || (ts.isBinaryExpression(q) && q.right === n && q.operatorToken.kind === ts.SyntaxKind.EqualsToken)
      || (ts.isConditionalExpression(q) && q.condition !== n)
      || ts.isReturnStatement(q) || ts.isArrayLiteralExpression(q) || ts.isJsxExpression(q) || ts.isSpreadElement(q)
      || ts.isSpreadAssignment(q) || ts.isParenthesizedExpression(q) || ts.isAsExpression(q) || ts.isSatisfiesExpression(q)
      || ts.isYieldExpression(q) || ts.isExportAssignment(q);
  };
  const out: Record<string, string[]> = {};
  for (const sf of p.getSourceFiles()) {
    if (sf.isDeclarationFile || !scanned(sf.fileName)) continue;
    const file = relative(root, sf.fileName).split(sep).join('/');
    // The two questions below ask the checker for the type of nearly every value: only where one can be an AskEngine (holders).
    const holds = mayHold.has(sf.fileName);
    const visit = (n: ts.Node) => {
      const named = (ts.isIdentifier(n) || ts.isStringLiteralLike(n)) && MEMBERS.includes(n.text);
      if (named) {
        const parent = n.parent;
        // The members' own declarations are not references.
        const own = (ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)) && parent.name === n;
        let s: ts.Symbol | undefined;
        if (ts.isBindingElement(parent) && (parent.propertyName ?? parent.name) === n) {
          // `const { decide } = eng` / `({ decide: d }) => …`: the property of the pattern's source type.
          s = tc.getTypeAtLocation(parent.parent).getProperty(n.text);
        } else s = tc.getSymbolAtLocation(n);
        if (!own && isTarget(s)) {
          const host = ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent) || ts.isBindingElement(parent) ? parent : n;
          (out[file] ??= []).push(host.getText(sf).replace(/\s+/g, ''));
        }
      }
      if (holds && ts.isElementAccessExpression(n) && !ts.isStringLiteralLike(n.argumentExpression) && isEngine(tc.getTypeAtLocation(n.expression))) {
        (out[file] ??= []).push('computed:' + n.getText(sf).replace(/\s+/g, ''));
      }
      if (holds && handed(n) && isEngine(tc.getTypeAtLocation(n))) {
        stand?.add(file);
        if (receivers(n).some(otherDecider)) (out[file] ??= []).push('escape:' + n.getText(sf).replace(/\s+/g, ''));
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    out[file]?.sort();
  }
  return out;
}

/** Both scans ask for a file's imports and where they lead: each file is walked once and each name resolved once. */
const specifiersOf = new WeakMap<ts.SourceFile, string[]>();
const resolverOf = new WeakMap<ts.Program, (s: string, from: string) => string | undefined>();
function resolver(p: ts.Program, root: string, host: ts.ModuleResolutionHost): (s: string, from: string) => string | undefined {
  const had = resolverOf.get(p);
  if (had) return had;
  const opts = p.getCompilerOptions(), cache = ts.createModuleResolutionCache(root, (f) => f, opts), known = new Map<string, string | undefined>();
  const resolve = (s: string, from: string): string | undefined => {
    const k = from + '\0' + s;
    if (!known.has(k)) known.set(k, ts.resolveModuleName(s, from, opts, host, cache).resolvedModule?.resolvedFileName);
    return known.get(k);
  };
  resolverOf.set(p, resolve);
  return resolve;
}

const COMPUTED = '<computed>';
/** Every module specifier of one file: import/export declarations (type-only too), import(), import types and require(). An
 *  import() or require() whose specifier is not a literal cannot be resolved, so it is returned as `<computed>` and refused. */
function specifiers(sf: ts.SourceFile): string[] {
  const had = specifiersOf.get(sf);
  if (had) return had;
  const out: string[] = [];
  specifiersOf.set(sf, out);
  const visit = (n: ts.Node) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) out.push(n.moduleSpecifier.text);
    else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference) && ts.isStringLiteralLike(n.moduleReference.expression)) out.push(n.moduleReference.expression.text);
    else if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === 'require'))) {
      const a = n.arguments[0];
      out.push(a && ts.isStringLiteralLike(a) ? a.text : COMPUTED);
    }
    else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) out.push(n.argument.literal.text);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Not TypeScript's to resolve, and never an engine: styles, a picture (its address), a file taken as text, address or worker, the build's
 *  own modules, Node's. A picture that counted as "cannot be followed" would let every page that shows a drawing count, and all who import it. */
const FOREIGN = /\.(css|webp|svg|png|jpe?g|gif|avif)$|\?[a-z&-]+$|^(virtual|node):/;

/** The imports in the comments of a JavaScript file, where its types stand: `import('…')` and `@import … from '…'`. */
const commentImports = (sf: ts.SourceFile): string[] => /\.[cm]?jsx?$/.test(sf.fileName)
  ? [...sf.text.matchAll(/\bimport\s*\(\s*['"`]([^'"`]+)|@import\b[^'"`]*['"`]([^'"`]+)/g)].map((m) => (m[1] ?? m[2])!) : [];

/** How many types `gives` looks at before it says yes without an answer (index.ts and io.ts need far fewer). */
const GIVES_MOST = 20_000;

/** The compiler's record of what the type parameters of a generic type were filled in with (its TypeMapper, by `kind`: 0 one, 1 a list,
 *  2 a list worked out when asked, 3 a function, 4 and 5 two of them). */
interface Mapper { kind: number; target?: ts.Type; targets?: (ts.Type | (() => ts.Type))[]; mapper1?: Mapper; mapper2?: Mapper }
type Filled = ts.Type & { mapper?: Mapper };

/** Whether anything a module exports leads to the class: through a property (private ones too, and what a setter takes), a parameter
 *  (`this` too), a result, a type argument, a constraint, a branch of a conditional type, what a generic alias was filled in with. A type of a library is not opened, only its type arguments are: it knows the Hub's
 *  types by them alone. When it cannot tell, the answer is yes. */
function gives(p: ts.Program, sf: ts.SourceFile, cls: ts.Symbol): boolean {
  const tc = p.getTypeChecker(), mod = tc.getSymbolAtLocation(sf);
  if (!mod) return true;
  const seen = new Set<ts.Type>(), todo: ts.Type[] = [], mods = new Set<ts.Symbol>();
  const add = (t: ts.Type | undefined) => { if (t && !seen.has(t)) { seen.add(t); todo.push(t); } };
  const exportsOf = (m: ts.Symbol): void => {
    if (mods.has(m)) return;
    mods.add(m);
    for (const e of tc.getExportsOfModule(m)) {
      const s = e.flags & ts.SymbolFlags.Alias ? tc.getAliasedSymbol(e) : e;
      if (s.flags & ts.SymbolFlags.Module) exportsOf(s);
      if (s.flags & ts.SymbolFlags.Value) add(tc.getTypeOfSymbol(s));
      if (s.flags & ts.SymbolFlags.Type) add(tc.getDeclaredTypeOfSymbol(s));
    }
  };
  exportsOf(mod);
  /** What a generic mapped or conditional type was filled in with (`Record<K, AskEngine>` keeps the engine there and nowhere else).
   *  The compiler's own record of it, not in its public types; false when it is written in a way not known here. */
  const filled = (m: Mapper | undefined): boolean => {
    if (!m) return true;
    if (m.kind === 0) { add(m.target); return !!m.target; }
    if (m.kind === 1) { m.targets?.forEach((x) => add(x as ts.Type)); return !!m.targets; }
    if (m.kind === 2) { m.targets?.forEach((x) => add((x as () => ts.Type)())); return !!m.targets; }
    return (m.kind === 4 || m.kind === 5) && !!m.mapper1 && !!m.mapper2 && filled(m.mapper1) && filled(m.mapper2);
  };
  const library = (s: ts.Symbol | undefined) => !!s?.declarations?.length && s.declarations.every((d) => d.getSourceFile().fileName.includes('/node_modules/'));
  for (let t = todo.pop(); t; t = todo.pop()) {
    const sym = t.getSymbol();
    if (sym === cls || seen.size > GIVES_MOST) return true;
    t.aliasTypeArguments?.forEach(add);
    if (t.isUnionOrIntersection()) { t.types.forEach(add); continue; }
    if (t.flags & ts.TypeFlags.TypeParameter) { add(t.getConstraint()); add(t.getDefault()); continue; }
    if (t.flags & ts.TypeFlags.Conditional) {
      const c = t as ts.ConditionalType;
      if (!filled((t as Filled).mapper)) return true;
      add(c.checkType); add(c.extendsType);
      add(tc.getTypeFromTypeNode(c.root.node.trueType)); add(tc.getTypeFromTypeNode(c.root.node.falseType));
      continue;
    }
    if (t.flags & ts.TypeFlags.IndexedAccess) { add((t as ts.IndexedAccessType).objectType); add((t as ts.IndexedAccessType).indexType); continue; }
    if (t.flags & ts.TypeFlags.Index) { add((t as ts.IndexType).type); continue; }
    if (t.flags & ts.TypeFlags.Substitution) { add((t as ts.SubstitutionType).baseType); add((t as ts.SubstitutionType).constraint); continue; }
    if (!(t.flags & ts.TypeFlags.Object)) continue; // a primitive, a literal, any or unknown
    const kind = (t as ts.ObjectType).objectFlags;
    if (kind & ts.ObjectFlags.Reference) tc.getTypeArguments(t as ts.TypeReference).forEach(add);
    if (kind & (ts.ObjectFlags.ClassOrInterface | ts.ObjectFlags.Reference) && library(sym)) continue;
    if (kind & ts.ObjectFlags.Mapped) {
      if (!filled((t as Filled).mapper)) return true;
      const d = sym?.declarations?.find(ts.isMappedTypeNode);
      if (d?.type) add(tc.getTypeFromTypeNode(d.type));
      if (d?.typeParameter.constraint) add(tc.getTypeFromTypeNode(d.typeParameter.constraint));
    }
    for (const m of tc.getPropertiesOfType(t)) {
      // A member of the class itself, taken over by a mapped type (Pick).
      if (tc.getRootSymbols(m).some((r) => cls.members?.get(r.escapedName) === r)) return true;
      add(tc.getTypeOfSymbol(m));
      // A setter may take a wider type than its getter gives: getTypeOfSymbol answers with the getter's.
      for (const d of m.declarations ?? []) if (ts.isSetAccessor(d) && d.parameters[0]) add(tc.getTypeAtLocation(d.parameters[0]));
    }
    for (const i of tc.getIndexInfosOfType(t)) { add(i.keyType); add(i.type); }
    for (const sig of [...tc.getSignaturesOfType(t, ts.SignatureKind.Call), ...tc.getSignaturesOfType(t, ts.SignatureKind.Construct)]) {
      sig.typeParameters?.forEach(add);
      for (const prm of sig.parameters) add(tc.getTypeOfSymbol(prm));
      if (sig.thisParameter) add(tc.getTypeOfSymbol(sig.thisParameter)); // `(this: AskEngine) => void`: not among the parameters
      add(tc.getReturnTypeOfSignature(sig));
      add(tc.getTypePredicateOfSignature(sig)?.type);
    }
  }
  return false;
}

/** The files in which a value can have the type AskEngine: ask/engine.ts and every file that imports it, directly or through others
 *  (static, type-only, import(), import types, in JavaScript also in comments). In doubt a file counts: an import that is computed or
 *  does not resolve. An import of ask/index.ts or ask/io.ts, the two doors of the folder, counts only while the door `gives` the engine.
 *  A file that is only HANDED an engine (a parameter, a prop, a context) and imports none of these cannot have it as AskEngine, only
 *  as a type of its own, and that is seen where the engine is handed over, in a file that counts.
 *  The one other way in is an ambient declaration (`declare global`, `declare module`, a file that is no module): `ambient` names the
 *  files among these that have one. */
function holders(p: ts.Program, root: string, host: ts.ModuleResolutionHost): { files: Set<string>; ambient: string[] } {
  const resolve = resolver(p, root, host);
  const importers = new Map<string, string[]>(), files = new Set([join(root, 'ask', 'engine.ts')]);
  const own = p.getSourceFiles().filter((sf) => !sf.fileName.includes('/node_modules/'));
  for (const sf of own) {
    for (const s of new Set([...specifiers(sf), ...commentImports(sf)])) {
      const r = s === COMPUTED ? undefined : resolve(s, sf.fileName);
      if (!r) { if (!FOREIGN.test(s)) files.add(sf.fileName); continue; }
      const by = importers.get(r);
      if (by) by.push(sf.fileName); else importers.set(r, [sf.fileName]);
    }
  }
  const { cls } = targets(p, root), doors = new Set(doorsOf(root));
  // A Set gives the files added while it is walked too.
  for (const f of files) {
    const sf = doors.has(f) ? p.getSourceFile(f) : undefined;
    if (sf && !gives(p, sf, cls)) continue;
    for (const i of importers.get(f) ?? []) files.add(i);
  }
  const global = (sf: ts.SourceFile) => !ts.isExternalModule(sf) || sf.statements.some((s) => ts.isModuleDeclaration(s) || ts.isNamespaceExportDeclaration(s));
  const ambient = own.filter((sf) => files.has(sf.fileName) && global(sf)).map((sf) => relative(root, sf.fileName).split(sep).join('/')).sort();
  return { files, ambient };
}

/** Imports from outside <root>/ask that resolve into it, other than its index, io.ts and JSON: `file: specifier -> target`. */
function askImports(p: ts.Program, root: string, host: ts.ModuleResolutionHost, scanned: (f: string) => boolean): string[] {
  const ask = join(root, 'ask') + sep, resolve = resolver(p, root, host), open = new Set(doorsOf(root));
  const bad: string[] = [];
  for (const sf of p.getSourceFiles()) {
    if (sf.isDeclarationFile || !scanned(sf.fileName) || sf.fileName.startsWith(ask)) continue;
    for (const s of specifiers(sf)) {
      if (s === COMPUTED) { bad.push(`${relative(root, sf.fileName).split(sep).join('/')}: a computed import()/require() specifier`); continue; }
      const r = resolve(s, sf.fileName);
      if (!r || !r.startsWith(ask) || open.has(r) || r.endsWith('.json')) continue;
      bad.push(`${relative(root, sf.fileName).split(sep).join('/')}: ${s} -> ${relative(root, r).split(sep).join('/')}`);
    }
  }
  return bad.sort();
}

describe('a decision reaches the engine only through the active source', () => {
  let real: ts.Program, held: ReturnType<typeof holders>;
  const scanned = (f: string) => f.startsWith(SRC + sep) && !isTestFile(f) && !f.startsWith(join(SRC, 'ask', 'accept') + sep);
  beforeAll(() => {
    const cfg = ts.getParsedCommandLineOfConfigFile(join(HUB, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')); } });
    if (!cfg) throw new Error('hub/tsconfig.json');
    real = ts.createProgram({ rootNames: cfg.fileNames.filter((f) => !isTestFile(f)), options: { ...cfg.options, noEmit: true } });
    held = holders(real, SRC, ts.sys);
  }, 240_000);

  it('the engine\'s decide/answer are referenced only where ALLOWED says', () => {
    const files = real.getSourceFiles().filter((sf) => !sf.isDeclarationFile && !sf.fileName.endsWith('.json') && scanned(sf.fileName)).map((sf) => sf.fileName);
    const asked = files.filter((f) => held.files.has(f)).length, stand = new Set<string>();
    const refs = engineRefs(real, SRC, held.files, scanned, stand);
    process.stdout.write(`[only-source] types asked in ${asked} of ${files.length} files (an engine met in ${stand.size}), ${files.length - asked} left out: the engine's type cannot come into them\n`);
    expect(refs).toEqual(ALLOWED);
    // Fewer means that files were lost on the way (names that do not match, a walk that stops early), not that the Hub got better. An
    // import that does not resolve is no loss: its file counts.
    expect(MET.filter((f) => !stand.has(f))).toEqual([]);
    expect(asked).toBeGreaterThanOrEqual(ASKED_FLOOR);
  }, 120_000);

  it('no ambient declaration carries the engine into files that do not import it', () => {
    // A file here can hold the engine and declares something for every file: move that declaration to a file without the engine.
    expect(held.ambient).toEqual([]);
  });

  it('outside src/ask nothing imports an src/ask module but its doors or JSON', () => {
    expect(askImports(real, SRC, ts.sys, scanned)).toEqual([]);
  }, 120_000);

  it('no door hands out the engine', () => {
    const { cls } = targets(real, SRC);
    const there = doorsOf(SRC).map((f) => real.getSourceFile(f)).filter((sf) => sf !== undefined);
    // Every door but index.tsx is a file of today: one that is gone is taken off the list.
    expect(there.map((sf) => relative(join(SRC, 'ask'), sf.fileName).split(sep).join('/')).sort()).toEqual(Object.keys(DOORS).filter((f) => f !== 'index.tsx').sort());
    expect(there.filter((sf) => gives(real, sf, cls)).map((sf) => relative(SRC, sf.fileName).split(sep).join('/'))).toEqual([]);
  }, 120_000);
});

// ---- fixtures: an in-memory tree with the same layout and the hub's paths, so every known form stays covered ----
const V = '/virtual/hub';
const VSRC = V + '/src';
const ENGINE = 'export class AskEngine { decide(c: string): void { void c; } answer(v: string): void { void v; } other(): void {} }\n';
/** TypeScript's own library files, read once for all fixtures: every program below has the same options. */
const libraryFiles = new Map<string, ts.SourceFile | undefined>();
const libraryFile = (name: string, read: () => ts.SourceFile | undefined): ts.SourceFile | undefined => {
  if (!libraryFiles.has(name)) libraryFiles.set(name, read());
  return libraryFiles.get(name);
};
function fixture(files: Record<string, string>) {
  const all: Record<string, string> = { [VSRC + '/ask/engine.ts']: ENGINE, [VSRC + '/ask/index.ts']: 'export const AskPanel = 1;\n', [VSRC + '/ask/io.ts']: 'export const io = 1;\n', [VSRC + '/ask/strings.en.json']: '{}', [VSRC + '/kit/index.ts']: 'export const k = 1;\n' };
  for (const [k, v] of Object.entries(files)) all[VSRC + '/' + k] = v;
  const opts: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX,
    strict: true, noEmit: true, resolveJsonModule: true, allowImportingTsExtensions: true, allowJs: true, types: [], lib: ['lib.es2022.d.ts'], baseUrl: V,
    paths: { '@kit': ['./src/kit/index.ts'], '@kit/*': ['./src/kit/*'], '@core/*': ['./src/core/*'], '@ask/io': ['./src/ask/io.ts'] },
  };
  const host = ts.createCompilerHost(opts);
  const readFile = host.readFile.bind(host), fileExists = host.fileExists.bind(host), getSourceFile = host.getSourceFile.bind(host);
  const dirs = new Set(Object.keys(all).flatMap((f) => f.split('/').slice(1, -1).map((_, i, a) => '/' + a.slice(0, i + 1).join('/'))));
  host.fileExists = (n) => n in all || fileExists(n);
  host.readFile = (n) => (n in all ? all[n] : readFile(n));
  host.directoryExists = (d) => dirs.has(d.replace(/\/$/, '')) || ts.sys.directoryExists(d); // `from '..'` asks with a slash at the end
  host.getSourceFile = (n, lang, onError, create) => (n in all ? ts.createSourceFile(n, all[n]!, lang, true, n.endsWith('.js') ? ts.ScriptKind.JS : n.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS) : libraryFile(n, () => getSourceFile(n, lang, onError, create)));
  const p = ts.createProgram({ rootNames: Object.keys(all).filter((f) => !f.endsWith('.json')), options: opts, host });
  const scanned = (f: string) => f.startsWith(VSRC + '/') && !isTestFile(f);
  return { refs: () => engineRefs(p, VSRC, holders(p, VSRC, host).files, scanned), ambient: () => holders(p, VSRC, host).ambient, held: () => [...holders(p, VSRC, host).files].sort(), imports: () => askImports(p, VSRC, host, scanned) };
}
const use = (body: string) => fixture({ 'shell/Use.tsx': `import type { AskEngine } from '../ask/engine';\nexport function use(eng: AskEngine) {\n${body}\n}\n` }).refs();

describe('the reference scan sees every form (fixtures)', () => {
  it.each([
    ['a plain call', 'eng.decide(\'once\');', 'eng.decide'],
    ['an optional call', 'eng?.answer?.(\'x\');', 'eng?.answer'],
    ['literal element access', 'eng[\'decide\'](\'once\');', 'eng[\'decide\']'],
    ['a template-literal key', 'eng[`answer`](\'x\');', 'eng[`answer`]'],
    ['destructuring', 'const { decide } = eng; void decide;', 'decide'],
    ['destructuring with a rename', 'const { answer: a } = eng; void a;', 'answer:a'],
    ['a method taken out', 'const d = eng.decide; void d;', 'eng.decide'],
    ['call', 'eng.decide.call(eng, \'once\');', 'eng.decide'],
    ['apply', 'eng.answer.apply(eng, [\'x\']);', 'eng.answer'],
    ['bind', 'void eng.decide.bind(eng);', 'eng.decide'],
    ['a parameter pattern', 'const f = ({ decide }: AskEngine) => decide; void f;', 'decide'],
  ])('%s is a reference', (_n, body, text) => {
    expect(use(body)).toEqual({ 'shell/Use.tsx': [text] });
  });

  it.each([
    ['a computed key', 'const k = \'decide\' as const; eng[k](\'once\');', 'computed:eng[k]'],
    ['a computed key of any string', 'const k: string = \'answer\'; void (eng as unknown as Record<string, unknown>)[k];', null],
    ['a structural parameter', 'const f = (x: { decide(c: string): void }) => x.decide(\'once\'); f(eng);', 'escape:eng'],
    ['a type parameter\'s constraint', 'function g<T extends { answer(v: string): void }>(x: T) { x.answer(\'y\'); }\ng(eng);', 'escape:eng'],
    ['an annotated variable', 'const d: { decide(c: string): void } = eng; void d;', 'escape:eng'],
    ['an annotated return', 'const h = (): { answer(v: string): void } => eng; void h;', 'escape:eng'],
    ['an object property', 'const holder: { e: { decide(c: string): void } } = { e: eng }; void holder;', 'escape:eng'],
    ['a shorthand property', 'const holder: { eng: { decide(c: string): void } } = { eng }; void holder;', 'escape:eng'],
    ['an array element', 'const list: { answer(v: string): void }[] = [eng]; void list;', 'escape:eng'],
    ['an assignment', 'let d: { decide(c: string): void } | null = null; d = eng; void d;', 'escape:eng'],
  ])('%s reaches the engine', (_n, body, text) => {
    expect(use(body)).toEqual(text ? { 'shell/Use.tsx': [text] } : {});
  });

  // Files that never name ask/engine: the engine comes to them through another file.
  it('an engine that comes through other files is still seen', () => {
    expect(fixture({
      'shell/hold.ts': 'import { AskEngine } from \'../ask/engine\';\nexport const held = new AskEngine();\n',
      'shell/pass.ts': 'export * from \'./hold\';\n',
      'shell/Far.tsx': 'import { held } from \'./pass\';\nconst f = (x: { decide(c: string): void }) => x; f(held);\nconst k = \'answer\' as const; held[k](\'y\');\n',
      'shell/Lazy.ts': 'const f = (x: { answer(v: string): void }) => x;\nvoid import(\'./pass\').then((m) => f(m.held));\n',
      'shell/Typed.ts': 'const f = (x: { answer(v: string): void }) => x;\nexport const g = (e: typeof import(\'./pass\').held) => f(e);\n',
    }).refs()).toEqual({ 'shell/Far.tsx': ['computed:held[k]', 'escape:held'], 'shell/Lazy.ts': ['escape:m.held'], 'shell/Typed.ts': ['escape:e'] });
  });

  it('a call through an index file and a renamed import is a reference, in a new folder too', () => {
    expect(fixture({
      'fresh/make.ts': 'import { AskEngine } from \'../ask/engine\';\nexport const make = (): AskEngine => new AskEngine();\n',
      'fresh/index.ts': 'export { AskEngine as Core } from \'../ask/engine\';\nexport { make as build } from \'./make\';\n',
      'fresh/deep/Call.ts': 'import { build as b } from \'..\';\nb().decide(\'once\');\n',
      'fresh/deep/Typed.ts': 'import type { Core as C } from \'..\';\nexport const f = (c: C) => c.answer(\'y\');\n',
      'fresh/deep/Lazy.ts': 'void import(\'..\').then((m) => m.build().decide(\'once\'));\n',
    }).refs()).toEqual({ 'fresh/deep/Call.ts': ['b().decide'], 'fresh/deep/Typed.ts': ['c.answer'], 'fresh/deep/Lazy.ts': ['m.build().decide'] });
  });

  // The receiving file imports nothing of the engine, so it has it only as a type of its own: seen where the engine is handed over.
  it('an engine handed to a file that imports nothing of it (a parameter, a prop, a context, a callback) is seen at the hand-over', () => {
    const got = fixture({
      'react.ts': 'export interface Ctx<T> { Provider: (p: { value: T; children?: unknown }) => null }\nexport const createContext = <T,>(v: T): Ctx<T> => { void v; return { Provider: () => null }; };\nexport const useContext = <T,>(c: Ctx<T>): T => c as unknown as T;\n',
      'far/recv.tsx': 'import { createContext } from \'../react\';\ntype D = { decide(c: string): void };\nexport const takes = (x: D) => x.decide(\'once\');\nexport const Slot = (p: { eng: D }) => { p.eng.decide(\'once\'); return null; };\nexport const Eng = createContext<D | null>(null);\nexport const later = (f: () => D) => f().decide(\'once\');\n',
      'far/read.ts': 'import { useContext } from \'../react\';\nimport { Eng } from \'./recv\';\nuseContext(Eng)?.decide(\'once\');\n',
      'shell/Hand.tsx': 'import { AskEngine } from \'../ask/engine\';\nimport { Eng, Slot, later, takes } from \'../far/recv\';\nconst e = new AskEngine();\ntakes(e); later(() => e);\nexport const a = <Slot eng={e} />;\nexport const b = <Eng.Provider value={e} />;\n',
    });
    expect(got.refs()).toEqual({ 'shell/Hand.tsx': ['escape:e', 'escape:e', 'escape:e', 'escape:e'] });
    // The far files are among those not asked: what they do with their own type is not a question about the engine.
    expect(got.held().filter((f) => f.startsWith(VSRC + '/far/'))).toEqual([]);
  });

  it.each([
    ['a value', 'export const held = new AskEngine();'],
    ['a promise of a list', 'export const get = async () => ({ list: [new AskEngine()] });'],
    ['a callback\'s parameter', 'export const on = (f: (e: AskEngine) => void) => f(new AskEngine());'],
    ['an optional member of an interface', 'export interface P { a: { e?: AskEngine | null } }'],
    ['a branch of a conditional type', 'export type Get<T> = T extends string ? { e: AskEngine } : never;'],
    ['a type parameter\'s constraint', 'export const same = <T extends AskEngine>(x: T): T => x;'],
    ['a private member', 'export class Box { private e = new AskEngine(); n = 1; use(): void { this.e.other(); } }'],
    ['a mapped type', 'export type M = Pick<AskEngine, \'decide\'>;'],
    ['a map type of its own', 'export type M2<K extends string> = { [k in K]: AskEngine };'],
    ['a library\'s type argument', 'export const all = new Map<string, WeakRef<AskEngine>>();'],
    ['a namespace', 'export * as more from \'./more\';'],
    ['a type in a namespace', 'export * as more2 from \'./more2\';'],
  ])('a door of the ask folder that gives the engine by %s lets its importers count', (_n, code) => {
    expect(fixture({
      'ask/more.ts': 'import { AskEngine } from \'./engine\';\nexport const one = new AskEngine();\n',
      'ask/more2.ts': 'import type { AskEngine } from \'./engine\';\nexport type One = { e: AskEngine };\n',
      'ask/index.ts': `import { AskEngine } from './engine';\nvoid AskEngine;\n${code}\n`,
      'shell/Far.ts': 'import * as ask from \'../ask\';\nexport const a = ask;\n',
      'shell/Farther.ts': 'export * from \'./Far\';\n',
    }).held()).toEqual(expect.arrayContaining([VSRC + '/shell/Far.ts', VSRC + '/shell/Farther.ts']));
  });

  // The same question from outside: the reference in a file that has the engine only through such a door.
  it.each([
    ['a callback\'s own `this`', 'const e = new AskEngine();\nexport const on = (cb: (this: AskEngine) => void): void => { cb.call(e); };',
      'import { on } from \'../ask\';\nconst k = \'decide\' as const;\non(function () { this[k](\'once\'); });\n', ['computed:this[k]']],
    ['a method\'s own `this`', 'export interface Run { run(this: AskEngine): void }',
      'import type { Run } from \'../ask\';\nconst k = \'decide\' as const;\nexport const r: Run = { run() { this[k](\'once\'); } };\n', ['computed:this[k]']],
    ['a mapped alias filled in by another', 'export type ByName<K extends string> = Record<K, AskEngine>;',
      'import type { ByName } from \'../ask\';\nconst f = (x: { decide(c: string): unknown }) => x.decide(\'once\');\nexport const run = (m: ByName<\'a\'>) => f(m.a);\n', ['escape:m.a']],
    ['a conditional alias filled in by another', 'type If<T, E> = T extends string ? { e: E } : never;\nexport type G<T> = If<T, AskEngine>;',
      'import type { G } from \'../ask\';\nconst f = (x: { decide(c: string): unknown }) => x.decide(\'once\');\nexport const run = (g: G<\'a\'>) => f(g.e);\n', ['escape:g.e']],
    ['a setter wider than its getter', 'export const hooks = { get on(): null { return null; }, set on(f: ((e: AskEngine) => void) | null) { void f; } };',
      'import { hooks } from \'../ask\';\nconst k = \'answer\' as const;\nhooks.on = (e) => { e[k](\'y\'); };\n', ['computed:e[k]']],
  ])('an engine that comes out of a door by %s is seen in the file that uses it', (_n, door, far, want) => {
    expect(fixture({ 'ask/index.ts': `import { AskEngine } from './engine';\n${door}\n`, 'shell/Far.ts': far }).refs()).toEqual({ 'shell/Far.ts': want });
  });

  it('a door that only uses the engine inside does not', () => {
    expect(fixture({
      'ask/index.ts': 'import { AskEngine } from \'./engine\';\nconst e = new AskEngine();\nexport const n = (d: Date): number => { e.other(); return d.getTime(); };\nexport const list = new Map<string, Promise<number[]>>();\n',
      'shell/Far.ts': 'import { n } from \'../ask\';\nexport const a = n;\n',
    }).held()).toEqual([VSRC + '/ask/engine.ts', VSRC + '/ask/index.ts']);
  });

  it('a file counts when an import of it cannot be followed, and the ones that import it', () => {
    expect(fixture({
      'shell/Lost.ts': 'import { x } from \'@nowhere/x\';\nexport const l = x;\n',
      'shell/Any.ts': 'export const m = (n: string) => import(`./${n}`);\n',
      'shell/Style.ts': 'import \'./a.css\';\nimport t from \'./t.txt?raw\';\nimport p from \'./p.webp\';\nimport q from \'./q.svg?url&no-inline\';\nexport const s = [t, p, q];\n',
      'shell/Uses.ts': 'import { l } from \'./Lost\';\nexport const u = l;\n',
    }).held()).toEqual([VSRC + '/ask/engine.ts', VSRC + '/shell/Any.ts', VSRC + '/shell/Lost.ts', VSRC + '/shell/Uses.ts']);
  });

  it('a JavaScript file whose comment types a value as the engine is seen; one without such a comment is not asked', () => {
    const got = fixture({
      'shell/doc.js': '/** @param {import(\'../ask/engine\').AskEngine} e */\nexport const f = (e) => { const k = /** @type {const} */ (\'decide\'); return e[k]; };\n',
      'shell/bare.js': 'export const g = (e) => e;\n',
    });
    expect(got.refs()).toEqual({ 'shell/doc.js': ['computed:e[k]'] });
    expect(got.held()).toEqual([VSRC + '/ask/engine.ts', VSRC + '/shell/doc.js']);
  });

  it('an ambient declaration in a file that can hold the engine is named', () => {
    expect(fixture({
      'shell/amb.ts': 'import type { AskEngine } from \'../ask/engine\';\ndeclare global { interface Window { eng?: AskEngine } }\nexport {};\n',
      'shell/script.ts': 'declare var eng: import(\'../ask/engine\').AskEngine;\n',
      'kit/amb.ts': 'declare global { interface Window { other?: string } }\nexport {};\n',
    }).ambient()).toEqual(['shell/amb.ts', 'shell/script.ts']);
  });

  it('handing the engine to its own type, any or unknown is not an escape', () => {
    expect(use('const a: AskEngine = eng; const b: unknown = eng; const c: any = eng; const f = (x: AskEngine) => x; f(eng); void [a, b, c];')).toEqual({});
  });

  it('a mapped type of the engine is still the engine (Pick)', () => {
    expect(fixture({ 'kit/p.ts': 'import type { AskEngine } from \'../ask/engine\';\nexport const f = (x: Pick<AskEngine, \'decide\'>) => x.decide(\'once\');\n' }).refs()).toEqual({ 'kit/p.ts': ['x.decide'] });
  });

  it('comments, strings, other members and other objects\' decide/answer are not references', () => {
    expect(use('// eng.decide(\'once\')\nconst s = \'eng.answer(v)\'; void s;\neng.other();\nconst o = { decide: () => 1, answer: 2 }; o.decide(); void o.answer;\nconst io = { answer: (x: string) => x }; io.answer(\'y\');')).toEqual({});
  });
});

describe('the import scan resolves every spelling (fixtures)', () => {
  it('relative, alias and root-file imports of an engine module are refused', () => {
    expect(fixture({
      'shell/A.tsx': 'import { AskEngine } from \'../ask/engine\';\nexport const a = AskEngine;\n',
      'shell/B.tsx': 'import \'@kit/../ask/engine\';\n',
      'shell/C.ts': 'export type E = import(\'../ask/engine\').AskEngine;\n',
      'shell/D.ts': 'export * from \'../ask/engine.ts\';\n',
      'shell/E.ts': 'export const m = () => import(\'../ask/engine\');\n',
      'shell/G.ts': 'export const n = (x: string) => import(`../ask/${x}.ts`);\n',
      'root.ts': 'import \'./ask/engine\';\n',
    }).imports()).toEqual([
      'root.ts: ./ask/engine -> ask/engine.ts',
      'shell/A.tsx: ../ask/engine -> ask/engine.ts',
      'shell/B.tsx: @kit/../ask/engine -> ask/engine.ts',
      'shell/C.ts: ../ask/engine -> ask/engine.ts',
      'shell/D.ts: ../ask/engine.ts -> ask/engine.ts',
      'shell/E.ts: ../ask/engine -> ask/engine.ts',
      'shell/G.ts: a computed import()/require() specifier',
    ]);
  });

  it('a named door is allowed by its full path; a file beside it, or of the same name elsewhere, is not', () => {
    expect(fixture({
      'ask/panelView.ts': 'export const v = 1;\n',
      'ask/panel/ModelBox.tsx': 'export const b = 1;\n',
      'ask/panel/Other.tsx': 'export const o = 1;\n',
      'ask/panel/logic.ts': 'export const l = 1;\n',
      'ask/journal/index.ts': 'export const j = 1;\n',
      'ask/journal/held.ts': 'export const h = 1;\n',
      'shell/Doors.ts': 'import \'../ask/panelView\';\nimport \'../ask/panel/ModelBox\';\nimport \'../ask/journal\';\n',
      'shell/Past.ts': 'import \'../ask/panel/Other\';\nimport \'../ask/panel/logic\';\nimport \'../ask/journal/held\';\n',
    }).imports()).toEqual([
      'shell/Past.ts: ../ask/journal/held -> ask/journal/held.ts',
      'shell/Past.ts: ../ask/panel/Other -> ask/panel/Other.tsx',
      'shell/Past.ts: ../ask/panel/logic -> ask/panel/logic.ts',
    ]);
  });

  it('the index, io.ts (any spelling) and JSON are allowed', () => {
    expect(fixture({
      'shell/F.tsx': 'import { AskPanel } from \'../ask\';\nimport { AskPanel as P2 } from \'../ask/index.ts\';\nimport { io } from \'@ask/io\';\nimport { io as io2 } from \'../ask/io.ts\';\nimport { io as io3 } from \'../ask/io\';\nimport s from \'../ask/strings.en.json\';\nexport const f = [AskPanel, P2, io, io2, io3, s];\n',
    }).imports()).toEqual([]);
  });
});
