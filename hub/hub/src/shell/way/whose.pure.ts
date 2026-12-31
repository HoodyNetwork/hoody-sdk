// Which computer the opened thing is on, as its address says it. Pages write it in different ways; this is the one place that reads them all.

/** One listed computer, as an address can name it. */
export interface Named { id: string; /** "atlas.00a1" */ handle: string; /** "atlas.0000000000a1" */ sel: string }

/** Pages whose `sel` begins with the thing's computer: "<computer>~<rest>". */
const FIRST = new Set(['notes', 'bots', 'scripts']);

/** The computer of what an address opens, or undefined when it opens nothing, says no computer, or names one not listed. A
 *  computer's own page and an opened browser ("<computer>:<number>") belong to that computer; a list and the wall to none. */
export function whose(path: string, search: Readonly<Record<string, string | undefined>>, computers: readonly Named[]): string | undefined {
  const [page = '', ...rest] = path.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const by = (text: string | undefined) => {
    if (!text) return undefined;
    const hits = computers.filter((c) => c.id === text || c.sel === text || c.handle === text);
    return hits.length === 1 ? hits[0]!.id : undefined;
  };
  if (page === 'board' && rest[0] === 'open') return by(rest[1]);
  // Files: its first pane; an id there is exact, a name only when one computer has it.
  if (page === 'files') return by(search.acid) ?? by(search.cid) ?? by(search.a) ?? by(search.computer);
  if (page === 'ai' && rest[0] === 'c') {
    const end = search.idend;
    const hits = end ? computers.filter((c) => c.id.endsWith(end)) : [];
    return hits.length === 1 ? hits[0]!.id : by(search.computer);
  }
  if (page === 'computers') return by(search.sel);
  if (page === 'browsers') { const sel = search.sel ?? '', cut = sel.lastIndexOf(':'); return cut > 0 ? by(sel.slice(0, cut)) : undefined; }
  return FIRST.has(page) && search.sel?.includes('~') ? by(search.sel.split('~')[0]) : undefined;
}
