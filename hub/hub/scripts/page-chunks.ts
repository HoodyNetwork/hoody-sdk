// Static imports only. A dynamic import belongs to the interaction that opens it.
interface Chunk {
  fileName: string;
  facadeModuleId: string | null;
  moduleIds?: readonly string[];
  imports: readonly string[];
  isEntry: boolean;
  viteMetadata?: { importedCss: Set<string> };
}

export function pageFiles(chunks: readonly Chunk[], views: Map<string, string>, widgets: readonly string[], assets: string) {
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  const byModule = new Map<string, string>();
  for (const c of chunks) {
    for (const id of c.moduleIds ?? []) byModule.set(id.split('?')[0]!, c.fileName);
  }
  // A separate facade is still the target of import().
  for (const c of chunks) {
    if (c.facadeModuleId) byModule.set(c.facadeModuleId.split('?')[0]!, c.fileName);
  }
  const initial = new Set<string>();
  function walk(name: string, into: Set<string>) {
    if (into.has(name) || initial.has(name)) return;
    into.add(name);
    for (const dep of byName.get(name)?.imports ?? []) walk(dep, into);
  }
  for (const c of chunks) if (c.isEntry) walk(c.fileName, initial);
  for (const name of initial) {
    for (const css of byName.get(name)?.viteMetadata?.importedCss ?? []) initial.add(css);
  }
  const widgetNames = widgets.map((file) => {
    const name = byModule.get(file);
    if (!name || !name.startsWith(assets)) throw new Error('Missing Home widget chunk for ' + file);
    return name;
  });
  const files: string[] = [];
  const index = new Map<string, number>();
  const at = (f: string) => {
    let n = index.get(f);
    if (n === undefined) {
      n = files.push(f.slice(assets.length)) - 1;
      index.set(f, n);
    }
    return n;
  };
  const pages: Record<string, number[]> = {};
  for (const [file, page] of views) {
    const view = byModule.get(file);
    if (!view) continue;
    const need = new Set<string>();
    walk(view, need);
    if (page === 'home') for (const name of widgetNames) walk(name, need);
    if ([...need].some((n) => !n.startsWith(assets))) continue;
    const list = new Set<number>();
    for (const name of need) {
      for (const css of byName.get(name)?.viteMetadata?.importedCss ?? []) {
        if (css.startsWith(assets) && !initial.has(css)) list.add(at(css));
      }
      list.add(at(name));
    }
    pages[page] = [...list];
  }
  return { files, pages };
}
