import type { OutputBundle } from 'rolldown';

// Use the original chunks. Vite visits static imports before adding the owner's
// styles, and a stylesheet already linked never moves on a later import().
/** The pages' stylesheets in the order they are joined: file name in the bundle, text. */
export function pageStyles(bundle: OutputBundle, pages: Record<string, number[]>, files: string[]): Map<string, string> {
  const sheets = new Map<string, string>();
  const entries = new Set<string>();
  for (const out of Object.values(bundle)) {
    if (out.type === 'chunk') out.dynamicImports.forEach(f => entries.add(f));
    else if (out.fileName.endsWith('.css') && !out.fileName.startsWith('assets/boot-')) {
      // Keep the same directory so relative url()s still resolve.
      if (!/^assets\/[^/]+$/.test(out.fileName)) throw Error('Unexpected CSS directory: ' + out.fileName);
      const text = typeof out.source === 'string' ? out.source : new TextDecoder().decode(out.source);
      sheets.set(out.fileName, text.replace(/\/\*\$vite\$:\d+\*\/$/, '').trimEnd());
    }
  }
  // Where the visits leave the order open, the source files in a file decide. Its own name does not: that carries a hash, so
  // one changed word (or the same Hub built for another domain) would give another order, and with it another look.
  const source = (id: string) => {
    const file = id.split('?')[0]!, library = file.lastIndexOf('/node_modules/');
    return library >= 0 ? file.slice(library + 1) : file.replace(/^.*\/(?=src\/)/, '');
  };
  const owners = new Map<string, string[]>();
  for (const out of Object.values(bundle)) {
    if (out.type !== 'chunk') continue;
    const own = Object.keys(out.modules).map(source).sort().join(' ') || source(out.facadeModuleId ?? out.name);
    owners.set(out.fileName, [own]);
    for (const f of out.viteMetadata?.importedCss ?? []) owners.set(f, [...(owners.get(f) ?? []), own]);
  }
  const keys = new Map([...owners].map(([f, list]) => [f, list.sort().join(' ')]));
  const key = (f: string): string => {
    const k = keys.get(f);
    if (k === undefined) throw Error('No source file known for ' + f);
    return k;
  };
  const bySource = (a: string, b: string): number => {
    const x = key(a), y = key(b);
    return x < y ? -1 : x > y ? 1 : 0;
  };
  function open(roots: string[]) {
    const seen = new Set<string>();
    const css = new Set<string>();
    const later = new Set<string>();
    function visit(file: string) {
      const c = bundle[file];
      if (seen.has(file) || c?.type !== 'chunk' || /^assets\/(boot|engine|rolldown-runtime)-/.test(file)) return;
      seen.add(file);
      c.dynamicImports.forEach(f => later.add(f));
      c.imports.forEach(visit);
      c.viteMetadata?.importedCss.forEach(f => { if (sheets.has(f)) css.add(f); });
    }
    roots.forEach(visit);
    return { css: [...css], later };
  }

  // Keep the order of each entry, including shell-only imports. When an
  // interaction opens from a page, only its still unseen sheets are appended.
  const parts = new Map([...entries].sort(bySource).map(f => [f, open([f])]));
  const page = (p: string) => open((pages[p] ?? []).map(i => 'assets/' + files[i]!));
  const home = page('home').css;
  // Count both visiting orders. A pair that changes direction between
  // visits cancels out. This breaks ties between otherwise independent
  // sheets and favours the order seen most often for conflicting edges.
  type Edge = { a: string; b: string; count: number; required: boolean };
  const edges = new Map<string, Edge>();
  function record(list: string[], required = true) {
    const order = [...new Set(list)];
    for (const [i, b] of order.entries()) for (const a of order.slice(0, i)) {
      const key = a + ' ' + b;
      const edge = edges.get(key) ?? { a, b, count: 0, required };
      edge.count++;
      edges.set(key, edge);
    }
  }
  record(home);
  for (const part of parts.values()) {
    record(part.css);
    for (const child of part.later) record([...part.css, ...parts.get(child)!.css]);
  }
  const visits = Object.keys(pages).sort().map(page).map(page => {
    record(page.css);
    const later = new Set<string>();
    for (const name of page.later) {
      const part = parts.get(name)!;
      record([...page.css, ...part.css]);
      part.css.forEach(f => later.add(f));
      part.later.forEach(f => page.later.add(f));
    }
    return { css: page.css, later };
  });
  for (const a of visits) for (const b of visits) {
    if (a !== b) record([...a.css, ...b.css, ...a.later, ...b.later], false);
  }

  // A transitive closure detects indirect cycles as well as opposite edges.
  const before = new Map([...sheets.keys()].map(f => [f, new Set<string>()]));
  // The conflicting sheets use separate CSS modules. Refuse a repeated
  // local class or shared global data selector for manual review. Different
  // classes composed by a component still need a source-level check.
  const scopes = new Map([...sheets].map(([f, text]) => [f, new Set(text.match(/\.h[\w-]{6}(?![\w-])|(?<=^|\})\[data-[^{}]+(?=\{)/g))]));
  const rank = ({ a, b, count, required }: Edge) => {
    if (home.includes(a) && home.indexOf(b) > home.indexOf(a)) return Infinity;
    const opposite = edges.get(b + ' ' + a);
    if (required && !opposite?.required) return Number.MAX_SAFE_INTEGER;
    return count - (opposite?.count ?? 0);
  };
  for (const { a, b } of [...edges.values()].sort((x, y) => rank(y) - rank(x))) {
    if (before.get(b)!.has(a)) continue;
    if (before.get(a)!.has(b)) {
      for (const scope of scopes.get(a)!) if (scopes.get(b)!.has(scope))
        throw Error(`Conflicting stylesheet order: ${a} and ${b} both style ${scope}`);
      continue;
    }
    for (const [f, prior] of before) if (f === b || prior.has(b)) {
      prior.add(a);
      before.get(a)!.forEach(x => prior.add(x));
    }
  }
  const priority = [...new Set([...home, ...[...sheets.keys()].sort(bySource)])];
  const result = new Map<string, string>();
  while (before.size) {
    const next = priority.find(f => before.get(f)?.size === 0);
    if (!next) throw Error('Cycle in stylesheet order');
    result.set(next, sheets.get(next)!);
    before.delete(next);
    for (const prior of before.values()) prior.delete(next);
  }
  return result;
}

const isStyle = (id: string): boolean => /\.css(?:$|\?)/.test(id);

/** The style files of the served Hub, one by one, in the order the browser reads them: the start's, then the pages'. */
export function servedStyleOrder(bundle: OutputBundle, sheets: Iterable<string>, name: (id: string) => string): string[] {
  const start: string[] = [];
  const by = new Map<string, string[]>();
  for (const out of Object.values(bundle)) {
    if (out.type !== 'chunk') continue;
    const own = Object.keys(out.modules).filter(isStyle).map(name);
    for (const sheet of out.viteMetadata?.importedCss ?? []) {
      if (sheet.startsWith('assets/boot-')) start.push(...own);
      else by.set(sheet, [...(by.get(sheet) ?? []), ...own]);
    }
  }
  return [...new Set([...start, ...[...sheets].flatMap(sheet => by.get(sheet) ?? [])])];
}

/** The modules of the one-file Hub with their styles in the served Hub's order. Two rules of the same weight that meet on
 *  one element are decided by their order, so another order is another look. Styles only the one file has (its sign-in card)
 *  come last. `unknown`: styles of the Hub itself that the order does not name. */
export function inServedOrder(ids: readonly string[], order: readonly string[], name: (id: string) => string): { ids: string[]; unknown: string[] } {
  const place = new Map(order.map((file, i) => [file, i]));
  const at = (id: string) => place.get(name(id)) ?? order.length;
  const styles = ids.filter(isStyle);
  const unknown = styles.map(name).filter(file => !place.has(file) && !file.startsWith('src/standalone/'));
  // Array.sort keeps the order of equals, so the one file's own styles stay as they were among themselves.
  return { ids: [...ids.filter(id => !isStyle(id)), ...styles.sort((a, b) => at(a) - at(b))], unknown };
}
