// One chosen file as a Bot's message box takes it, whatever it was chosen with: a file of this device, one read from a computer, a note or a
// web page. Nothing is read here: the box reads each file once, one after the other, after its size was asked (files.read.ts prepareFile).
import { fileAtOf, type FileAt } from '../../attach/links';

export interface BoxItem {
  /** The conversation it was chosen in (conversation.ts): it goes into no other. */
  conversation: string;
  name: string;
  file: File;
  /** The computer it was read from, asked again before it is sent (reach.ts). Never in the message. Absent for a file of this device, a
   *  note, a page. */
  at?: FileAt;
}

/** The files of the items, as they are read (useFiles.tsx). */
export const filesOf = (items: readonly BoxItem[]): File[] => items.map((x) => x.file);

export function forBox(file: File, conversation: string): BoxItem {
  const at = fileAtOf(file);
  return { conversation, name: file.name, file, ...(at ? { at } : {}) };
}
