// A name under its icon, on two lines at most: where it breaks and what is left out, so that its ending (".pdf") always stands there in
// one piece. `fits`: whether a text fits on one line.

/** What tells the kind at the end of a name, kept in one piece: ".pdf", ".tar.gz". */
const ENDING = /(?<=.)(?:\.tar)?\.[\p{L}\p{N}]{1,8}$/iu;
const AFTER = /[-_ .,()]/u;

let graphemes: Intl.Segmenter | undefined;
/** The signs one sees: a family or a flag is one, a letter keeps its accent. */
function signs(text: string): string[] {
  graphemes ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(graphemes.segment(text), (g) => g.segment);
}

/** The largest number from `low` to `high` that is still right; `low` where none is. What is right for a number is right below it. */
function most(low: number, high: number, right: (n: number) => boolean): number {
  let [a, b] = [low, high];
  while (a < b) {
    const mid = Math.ceil((a + b) / 2);
    if (right(mid)) a = mid;
    else b = mid - 1;
  }
  return a;
}

/** One text, or two: the first line and the rest, which begins with "…" where the middle is left out. */
export function tileLines(name: string, fits: (text: string) => boolean): readonly [string] | readonly [string, string] {
  if (fits(name)) return [name];
  const all = signs(name);
  const part = (from: number, to?: number) => all.slice(from, to).join('');
  const ending = signs(ENDING.exec(name)?.[0] ?? '').length;
  /** `keep`: how many signs at the end stay together. */
  const cut = (keep: number): readonly [string, string] => {
    const end = most(1, Math.max(1, all.length - keep), (n) => fits(part(0, n)));
    // Best after a hyphen, a dot or a space, as long as all the rest fits below; else wherever the line is full.
    for (let i = end; i > 0 && fits(part(i)); i -= 1) if (AFTER.test(all[i - 1]!)) return [part(0, i), part(i)];
    if (fits(part(end))) return [part(0, end), part(end)];
    // An ending wider than its line can't stay whole: the name is cut like one without.
    if (keep > 0 && !fits(`…${part(all.length - keep)}`)) return cut(0);
    const kept = most(keep, all.length - end - 1, (n) => fits(`…${part(all.length - n)}`));
    return [part(0, end), `…${part(all.length - kept)}`];
  };
  return cut(ending);
}
