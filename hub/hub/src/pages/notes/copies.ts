// What of a note can be copied beside its links, the same in every menu it has: the three ids its commands take.
import type { CopyThing } from '@kit';

/** `notebookId`: undefined while the notebook the note is in now is not known. */
export const noteCopies = (noteId: string, notebookId: string | undefined, computerId: string): CopyThing[] => [
  { kind: 'noteId', value: noteId, field: 'nodeId' },
  { kind: 'notebookId', value: notebookId, field: 'notebookId' },
  { kind: 'computerId', value: computerId, field: 'computer_id' },
];
