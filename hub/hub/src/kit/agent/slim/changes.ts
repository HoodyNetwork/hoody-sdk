// changes: what a chat changed, summed from the edits its source lists. Lines are counted from an edit's own old and new text; a file
// that was written whole (the source gives its size, not its lines) counts as a file and adds no line.
import { diffRows } from '../code';
import type { ConvSnapshot, EditView } from '../source';

export interface Changes { files: number; added: number; removed: number }

// A snapshot is built anew many times a second while a reply streams: an edit is counted once.
const counted = new Map<string, { of: NonNullable<EditView['diff']>; added: number; removed: number }>();
const KEEP = 400;

function linesOf(e: EditView): { added: number; removed: number } {
  if (!e.diff) return { added: 0, removed: 0 };
  const key = `${e.id} ${e.path}`;
  const had = counted.get(key);
  if (had && had.of.old === e.diff.old && had.of.new === e.diff.new) return had;
  const { added, removed } = diffRows(e.diff.old, e.diff.new);
  if (counted.size >= KEEP) counted.clear();
  counted.set(key, { of: e.diff, added, removed });
  return { added, removed };
}

export function changesOf(snap: ConvSnapshot): Changes {
  const edits = snap.edits ?? [];
  let added = 0;
  let removed = 0;
  for (const e of edits) {
    const n = linesOf(e);
    added += n.added;
    removed += n.removed;
  }
  return { files: new Set(edits.map((e) => e.path)).size + (snap.editsMore ?? 0), added, removed };
}
