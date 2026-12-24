// The four columns of a message list drawn by the kit DataTable in its list presentation: mark, title, second line,
// time. A page gives what each says; the look is MessageRows. Columns of the page's own (a table view's) go beside them.
import { createColumnHelper, type ColumnDef } from '@tanstack/react-table';
import type { ReactNode } from 'react';
import { MessageLead, MessageLine, MessageTitle, MessageWhen } from './MessageRows';

export interface MessageColumns<T> {
  /** Leave it out for a list without read states. */
  unread?: (row: T) => boolean;
  /** The words a screen reader hears for the dot. */
  unreadLabel?: string;
  /** The open row (its title reads in ink). */
  open?: (row: T) => boolean;
  mark?: (row: T) => ReactNode;
  title: (row: T) => string;
  /** Short words of the row: a status, a tag. After the title on the web; at the start of the second line in a
   *  terminal, whose title is one line that is cut where the room ends. */
  marks?: (row: T) => readonly ReactNode[];
  line: (row: T) => ReactNode;
  /** Where `line` is two elements, who it is from and then a text which may be cut (an email's preview): that text. The
   *  line takes its direction, so the "…" stands at the text's end. Undefined for a row without one: its line is who it
   *  is from alone, and beside a time in the row's middle (whenMiddle) that is never cut. */
  lineEndsIn?: (row: T) => string | undefined;
  /** The second line as plain text (the value a sort and a copied row read). */
  lineText?: (row: T) => string;
  /** The time at the end of the row; null where a narrow list says it in the second line instead. */
  when: (row: T) => ReactNode;
  /** The value the time sorts by. */
  whenValue: (row: T) => string | number;
  /** The columns' names, for the view menu and a screen reader. */
  labels: { mark: string; title: string; line: string; when: string };
  /** The columns' ids where an address or a saved view names them (`?sort=when`). */
  ids?: { mark?: string; title?: string; line?: string; when?: string };
  /** The narrow list beside an open message: every row has two lines. The title keeps to one, and `line` is a
   *  MessageLineFit. */
  beside?: boolean;
  /** The page also has a table view, with columns of its own: these are then parts of a list row only (and never named
   *  by a sort). */
  listOnly?: boolean;
  /** For a list whose rows carry word buttons: the time has a column of its own right before the row's menu, after the
   *  word button, and everything but the second line stands on the title's line. A narrow list keeps the time at the
   *  end of the title's line. */
  whenAtMenu?: boolean;
  /** For a list whose rows all have the same controls, or none: the time stands before them (in a rail, right before the
   *  menu), in the middle of the row as the menu and the mark do. (With a word button in some rows only, the times would
   *  not end at one edge: whenAtMenu.) A narrow list keeps it at the end of the title's line. */
  whenMiddle?: boolean;
}

/** The columns of a message list. */
export function messageColumns<T>(m: MessageColumns<T>): ColumnDef<T, unknown>[] {
  const col = createColumnHelper<T>();
  const unread = (r: T) => m.unread?.(r);
  const part = m.listOnly ? { table: false as const } : {};
  const columns = [
    col.display({
      id: m.ids?.mark ?? 'messageMark',
      header: m.labels.mark,
      enableSorting: false,
      // Two lines high (listWraps on a lead): the dot and the mark stand level with the middle of the row (with whenAtMenu,
      // on the title's line).
      meta: { ...part, list: 'lead', listWraps: true, label: m.labels.mark },
      cell: (c) => (
        <MessageLead unread={unread(c.row.original)} unreadLabel={m.unreadLabel}>
          {m.mark?.(c.row.original)}
        </MessageLead>
      ),
    }),
    col.accessor((r: T) => m.title(r), {
      id: m.ids?.title ?? 'messageTitle',
      header: m.labels.title,
      meta: { ...part, pinned: true, list: 'primary', listWraps: !m.beside },
      cell: (c) => (
        <MessageTitle unread={unread(c.row.original)} open={m.open?.(c.row.original)} marks={m.marks?.(c.row.original)} oneLine={m.beside}>
          {m.title(c.row.original)}
        </MessageTitle>
      ),
    }),
    col.accessor((r: T) => m.lineText?.(r) ?? '', {
      id: m.ids?.line ?? 'messageLine',
      header: m.labels.line,
      meta: { ...part, list: 'meta', listWraps: true },
      cell: (c) => <MessageLine marks={m.marks?.(c.row.original)} whole={m.beside} endsIn={m.beside || !m.lineEndsIn ? undefined : m.lineEndsIn(c.row.original) || null}>{m.line(c.row.original)}</MessageLine>,
    }),
    col.accessor((r: T) => m.whenValue(r), {
      id: m.ids?.when ?? 'when',
      header: m.labels.when,
      meta: { ...part, list: 'status', listAtMenu: m.whenAtMenu === true, listMiddle: m.whenMiddle === true && !m.beside },
      cell: (c) => <MessageWhen>{m.when(c.row.original)}</MessageWhen>,
    }),
  ];
  return columns as ColumnDef<T, unknown>[];
}
