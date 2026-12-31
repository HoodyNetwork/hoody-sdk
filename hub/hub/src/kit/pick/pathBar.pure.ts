// The rules of the path field (PathBar.tsx), with nothing drawn: a typed path worked out, a path cut into its pieces, and how many of
// them fold away.

const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`);

/** What was typed as a path: from here when it does not start with "/", "." and ".." walked. null: not a path. */
export function typedPath(words: string, here: string): string | null {
  const said = words.trim();
  if (!said) return null;
  const out: string[] = [];
  for (const part of (said.startsWith('/') ? said : `${here}/${said}`).split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return `/${out.join('/')}`;
}

export interface PathPiece { readonly name: string; readonly path: string }
/** The pieces of a path, from "/" on. */
export function piecesOf(path: string): PathPiece[] {
  const all = [{ name: '/', path: '/' }];
  for (const name of path.split('/').filter(Boolean)) all.push({ name, path: join(all.at(-1)!.path, name) });
  return all;
}

/** How many pieces from the front ("/" first) fold into "…" so that the rest has room: none while everything fits, and never the open
 *  folder or the one above it. Where not even those have room they are cut, and nothing folds that is no wider than the "…" itself. */
export function foldOf(widths: readonly number[], room: number, dots: number): number {
  const most = Math.max(0, widths.length - 2);
  const all = widths.reduce((sum, w) => sum + w, 0);
  if (all <= room) return 0;
  let left = all;
  for (let n = 1; n <= most; n++) {
    left -= widths[n - 1]!;
    if (left + dots <= room) return n;
  }
  return left + dots < all ? most : 0;
}
