/** A name for a place with room for about `holds` letters. It stays whole, for the place to cut at its end, except beside another name that
 *  begins the same: cut there, both would read alike ("warm-rose-wom…" twice), so it shows its beginning and its end. The whole name
 *  stays the accessible name and the title: that is the place's to do. */
export function alikeName(name: string, all: readonly string[], holds: number): string {
  const letters = [...name];
  if (letters.length <= holds) return name;
  const seen = letters.slice(0, holds - 1).join('');
  if (!all.some((x) => x !== name && x.startsWith(seen))) return name;
  const end = Math.ceil((holds - 1) / 2);
  return `${letters.slice(0, holds - 1 - end).join('')}…${letters.slice(-end).join('')}`;
}
