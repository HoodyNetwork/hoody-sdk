// The files of answers that went and can still come back, by an Undo or because the Bot did not get them (AnswerBox.tsx). The box of such an
// answer may be off the screen by then, so not the box but whoever knows the answers says when they are let go of.
const kept = new Map<string, () => void>();
/** The answers whose files stand in their box again, or were named there: each once. */
const back = new Set<string>();

export const keepSent = (place: string, letGo: () => void): void => { kept.set(place, letGo); };
export const forgetSent = (place: string): void => { kept.delete(place); };

/** Whether the files of what went from here are to stand in the box again. `answer`: the answer they went with, where that is known. */
export function comesBack(place: string, answer: string | undefined): boolean {
  const isNew = answer !== undefined && !back.has(answer);
  if (isNew) back.add(answer);
  return kept.delete(place) || isNew;
}

/** Lets go of the files of every answer that can't come back any more. `isDone`: whether that is so for the answer to this question. */
export function settleSent(isDone: (place: string) => boolean): void {
  for (const [place, letGo] of [...kept]) {
    if (!isDone(place)) continue;
    kept.delete(place);
    letGo();
  }
}
