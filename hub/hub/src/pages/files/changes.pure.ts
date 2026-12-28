// The outcome Files shows for a change (split out of changes.tsx so the terminal build shares it; changes.tsx re-exports
// shownOutcome).
import { toOutcome, type OutcomeLike } from '@kit';

/** The outcome to show; a send refused because changes are off, or because an earlier change on this computer is
 *  out or may have gone through (core's lock: BUSY, READ_BACK_FIRST, HELD_BY_OTHER; an earlier build's hold:
 *  HELD_OVERLAP), says so in the page's words, and so does one refused here because of what is there now (data.ts sameAsChosen,
 *  writeCode). `t`: the page's strings. */
const WORDS = {
  CHANGES_OFF: 'changes.off', HELD_OVERLAP: 'changes.overlap', READ_BACK_FIRST: 'changes.overlap', HELD_BY_OTHER: 'changes.overlap', BUSY: 'changes.overlap',
  CHANGED_SINCE: 'changes.since', RECHECK_UNREAD: 'changes.unread', FOLDER_READ_ONLY: 'changes.folderReadOnly', SIDE_READ_ONLY: 'changes.sideReadOnly', NOT_RUNNING: 'changes.notRunning',
} as const;
export type ChangeWord = (typeof WORDS)[keyof typeof WORDS];
export const shownOutcome = (kind: OutcomeLike['kind'], code: string | undefined, t: (k: ChangeWord) => string): OutcomeLike | undefined => {
  const word = code !== undefined && Object.hasOwn(WORDS, code) ? WORDS[code as keyof typeof WORDS] : undefined;
  return toOutcome(code ? { kind, code, ...(word ? { message: t(word) } : {}) } : kind) ?? undefined;
};
