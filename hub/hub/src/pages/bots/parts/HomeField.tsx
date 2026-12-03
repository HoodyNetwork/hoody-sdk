// The Chats table's home chat as a list field (line 2 of a list row). On the web the home chat is marked under the chat's
// name, in its pinned cell (ChatChats HomeMark: a list row there draws every line of that cell), so this adds no field. The
// terminal sibling (HomeField.term.tsx) adds one: a terminal list row draws the name cell on one line, which leaves the
// mark out.
import type { ColumnDef } from '@kit';
import type { ChatRow } from '../data';

/** The list-only fields that say which chat is the home chat: none on the web. `home` gives a row's mark (ChatChats homeOfRow). */
export function homeListFields(_home: (c: ChatRow) => 'set' | 'auto' | null, _words: { set: string; auto: string; label: string }): ColumnDef<ChatRow, unknown>[] {
  return [];
}
