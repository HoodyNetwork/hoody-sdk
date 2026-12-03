// The Chats table's home chat as a list field in the terminal: a list row draws the chat's name cell on one line, so the
// Home chat mark under the name (ChatChats HomeMark) is not seen there. This field puts it on line 2 instead ("Home chat
// (automatic) · Kind Direct message"); a table row (no list) still draws the mark under the name, so the field is list-only.
import { createColumnHelper } from '@kit';
import type { ChatRow } from '../data';
import type * as Web from './HomeField';

const colC = createColumnHelper<ChatRow>();

export const homeListFields: typeof Web.homeListFields = (home, words) => [
  colC.display({
    id: 'home',
    header: words.label,
    enableSorting: false,
    meta: { table: false, list: 'meta' },
    cell: (x) => {
      const h = home(x.row.original);
      return h === null ? '' : h === 'auto' ? words.auto : words.set;
    },
  }) as never,
];
