// Why no file can be added to a message to a Bot right now, and how much one message takes. "+" never goes away: it opens and says this
// reason once, with the one thing that cures it (useAdd.tsx). Pure: no React, no kit.
import { FILE_COUNT, allowedFile, kindCap, knowsPdf, MESSAGE_FILE_MAX, type FilePolicy, type LeadFiles } from '../files.logic';

/** Whether the computer's agent takes files for its Bots: true; false: it has no Bot files (too old); 'away': it has them and can't take
 *  any now; null: not known yet; 'failed': two reads in a row gave no answer, and it is still asked. */
export type FileCap = boolean | null | 'away' | 'failed';

/** The reason that is said is the one whose cure comes first: an agent too old takes none whatever the settings say, and a switch that is
 *  off is known from the Bot itself, also while the agent was not read. 'full' is the only one under which the box still takes a drop:
 *  it says which file is one too many. */
export type AddOff = 'old' | 'owner' | 'unread' | 'away' | 'checking' | 'lead' | 'held' | 'full';
export function addOffOf({ cap, policy, lead, held, count }: {
  cap: FileCap; policy: FilePolicy | undefined; lead: LeadFiles | null;
  /** The last message is on its way, or nobody knows whether it arrived. */
  held: boolean;
  /** The files in the box. */
  count: number;
}): AddOff | null {
  if (cap === false) return 'old';
  if (policy?.accept_owner === false) return 'owner';
  if (cap === 'failed') return 'unread';
  if (cap === 'away') return 'away';
  if (cap === null) return 'checking';
  if (!policy) return 'away';
  if (lead === 'off') return 'lead';
  if (held) return 'held';
  return count >= messageRoom(policy) ? 'full' : null;
}

/** The Bot's rules that can refuse a file, as one value: a file they refused is worth another try only under other ones. */
export const rulesOf = (policy: FilePolicy | undefined): string =>
  policy ? JSON.stringify([policy.accept_owner, policy.any_type_owner, policy.allowed_kinds, knowsPdf(policy),policy.max_file_bytes, policy.max_files_per_message]) : '';

/** How many files one message takes. */
export const messageRoom = (policy: FilePolicy): number => Math.min(FILE_COUNT, policy.max_files_per_message);

/** The most bytes of a file by that name that can be read for a message, before its content says what it is: a picture is made smaller
 *  where it can be, so its own limit is not asked here (`picture`: the most one read gives). */
export function readCap(name: string, policy: FilePolicy, picture: number): number {
  if (/\.(?:png|jpe?g|gif|webp|bmp|avif|hei[cf]|svg)$/iu.test(name)) return picture;
  // Only by its name: any other file would be told the PDF's limit. Also with PDF off: the refusal then names its switch.
  if (/\.pdf$/iu.test(name) && knowsPdf(policy)) return Math.min(kindCap('pdf', policy), MESSAGE_FILE_MAX);
  return kindCap(policy.any_type_owner ? 'other' : 'text', policy);
}

/** The line in the "+" windows: PDFs are said to go above the size it names only where the Bot takes them and its own limit lets them. */
export const noteOf = (policy: FilePolicy | undefined): 'add.note' | 'add.notePdf' =>
  policy && allowedFile('pdf', policy) && readCap('x.pdf', policy, 0) > readCap('', policy, 0) ? 'add.notePdf' : 'add.note';
