// What a person is writing at a line of a file, kept by the panel for as long as it stands: per chat and file, with the line itself. The
// agent goes on working meanwhile: it folds a change, puts another tab in front or changes the very line, and none of that takes the words.
import { createContext } from 'react';
import type { CodeLine } from './CodeLines';

export interface Remark {
  /** The line as it was when it was pressed: what the remark is about, also when the file has changed since. */
  readonly line: CodeLine;
  /** Where it stood among the lines drawn. */
  readonly i: number;
  readonly words: string;
  /** The field was folded by a press on its line; the words wait for the next one. */
  readonly folded?: true;
}
export interface Remarks {
  readonly chat: string;
  readonly kept: Map<string, Remark>;
  /** A line was opened to write at: what is in front stays there. */
  readonly onOpen: () => void;
}
export const RemarksContext = createContext<Remarks | null>(null);
/** `computer`: the one the file is on, where that is not the chat's own. */
export const remarkKey = (chat: string, path: string, computer = ''): string => `${chat}\n${computer}\n${path}`;

/** Where the line stands now; -1: it is not there any more, or it moved and several lines read the same, so nobody can say which it is. */
export function placeNow(r: Remark, lines: readonly CodeLine[]): number {
  const same = (l: CodeLine | undefined) => l !== undefined && l.text === r.line.text && l.t === r.line.t;
  if (same(lines[r.i])) return r.i;
  const at = lines.findIndex(same);
  return at === lines.findLastIndex(same) ? at : -1;
}
