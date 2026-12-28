// One chosen file, with a number of its own from the press on. A line above the box is about choices, never about names: two files of one
// name are two choices, and only what became of a choice itself takes its line away. Chosen again later, it is the same file only when it
// is the same place on the same computer, or on this device a file of the same name, size and time. Pure.
import { fileAtOf, fromOf } from '../../attach/links';

export interface Pick {
  n: number;
  /** The press it was chosen with: two files of one press are never the same one. */
  press: number;
  /** As it is shown. */
  name: string;
  /** Which file it is; absent where only its name is known (a message of before the page was loaded again). */
  place?: string;
  /** To take it once more without choosing it again: the file itself, or, for one that was too large to be read, the way to read it. */
  file?: File;
  read?: (maxBytes: number) => Promise<File | null>;
  /** Its bytes, where they are known. */
  size?: number | null;
}

let numbers = 0;
let presses = 0;
export const newPress = (): number => ++presses;
const picks = new WeakMap<File, Pick>();

/** A place on a computer, as `place` names it. */
export const placeOn = (computer: string, path: string): string => `${computer}:${path}`;
function placeOf(file: File): string {
  const at = fileAtOf(file);
  if (at) return placeOn(at.computer.id, at.path);
  const from = fromOf(file);
  return from === undefined ? `|${file.name}|${file.size}|${file.lastModified}` : `|${from}`;
}

/** A chosen file's number: the one it got at its press, also when it is taken once more. */
export function pickOf(file: File, name: string, press: number): Pick {
  const had = picks.get(file);
  const pick = had ?? { n: ++numbers, press, name, place: placeOf(file), file };
  if (!had) picks.set(file, pick);
  return pick;
}
/** A file that never came as one: its name, and its place where that is known. */
export const pickNamed = (name: string, press: number, place?: string): Pick => ({ n: ++numbers, press, name, ...(place === undefined ? {} : { place }) });

/** Whether what became of `now` settles the line of `line`. */
export const settles = (line: Pick, now: Pick): boolean =>
  line.n === now.n || (line.press !== now.press && (line.place === undefined ? line.name === now.name : line.place === now.place));
