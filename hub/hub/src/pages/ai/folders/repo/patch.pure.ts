// One file's part of a unified diff (logic.ts diffOf) as numbered lines, piece by piece, and the two reads (not staged, staged)
// as one list of files. Pure: nothing is read or sent here.
import type { FileDiff } from '../logic';

export interface PatchLine { readonly n: number | null; readonly text: string; readonly t?: '=' | '-' | '+' }
export interface PatchPiece {
  /** The first line of the new file this piece shows (the old file's for a deleted one); null when the header names none. */
  readonly from: number | null;
  /** What git writes behind the second @@: the function or section the piece stands in. */
  readonly within: string;
  readonly lines: readonly PatchLine[];
}

/** The pieces of a file's diff. A header without pieces (a binary file, a rename without a change) gives none. A combined diff (a merge
 *  conflict) has one column of signs for each side. */
export function piecesOf(text: string): readonly PatchPiece[] {
  const out: { from: number | null; within: string; lines: PatchLine[] }[] = [];
  let columns = 1, o = 0, n = 0;
  for (const line of text.split('\n')) {
    const head = /^(@{2,})((?: [-+]\d+(?:,\d+)?)+) \1 ?(.*)$/.exec(line);
    if (head) {
      columns = head[1]!.length - 1;
      const at = (sign: string) => Number(new RegExp(`\\${sign}(\\d+)`).exec(head[2]!)?.[1] ?? 0);
      o = at('-'); n = at('+');
      out.push({ from: n || o || null, within: head[3] ?? '', lines: [] });
      continue;
    }
    const piece = out[out.length - 1];
    // "\ No newline at end of file" is git's remark, no line of the file.
    if (!piece || line.startsWith('\\')) continue;
    const signs = line.slice(0, columns), body = line.slice(columns);
    if (signs.includes('-')) { piece.lines.push({ n: columns === 1 ? o : null, text: body, t: '-' }); o += 1; }
    else if (signs.includes('+')) { piece.lines.push({ n, text: body, t: '+' }); n += 1; }
    else { piece.lines.push({ n, text: body, t: '=' }); o += 1; n += 1; }
  }
  return out;
}

/** One changed file, whatever part of its change is staged already. */
export interface ChangedFile {
  readonly path: string;
  readonly from: string | null;
  readonly kind: FileDiff['kind'];
  readonly added: number;
  readonly removed: number;
  readonly binary: boolean;
  /** Its part that is staged, and the part that is not: at least one of the two. */
  readonly staged: FileDiff | null;
  readonly open: FileDiff | null;
}

/** What happened to a file whose change stands in both reads, seen from the last commit. */
function kindOf(staged: FileDiff, open: FileDiff): FileDiff['kind'] {
  if (open.kind === 'U' || open.kind === 'D') return open.kind;
  return staged.kind === 'A' || staged.kind === 'R' ? staged.kind : open.kind;
}

/** Both reads as one list, a file once, conflicts first, then by path. A later rename of a staged file joins it by its old name. */
export function filesOf(open: readonly FileDiff[], staged: readonly FileDiff[]): readonly ChangedFile[] {
  const rest = new Map(open.map((f) => [f.from ?? f.path, f]));
  const files: ChangedFile[] = staged.map((s) => {
    const o = rest.get(s.path) ?? null;
    if (o) rest.delete(s.path);
    return {
      path: o?.path ?? s.path, from: s.from ?? o?.from ?? null, kind: o ? kindOf(s, o) : s.kind,
      added: s.added + (o?.added ?? 0), removed: s.removed + (o?.removed ?? 0), binary: s.binary || (o?.binary ?? false), staged: s, open: o,
    };
  });
  for (const o of rest.values()) files.push({ path: o.path, from: o.from, kind: o.kind, added: o.added, removed: o.removed, binary: o.binary, staged: null, open: o });
  return files.sort((a, b) => Number(b.kind === 'U') - Number(a.kind === 'U') || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** A path as its name and the folder it stands in ('' at the top). */
export function nameAndPlace(path: string): { name: string; place: string } {
  const cut = path.lastIndexOf('/');
  return { name: path.slice(cut + 1), place: cut < 0 ? '' : path.slice(0, cut) };
}
