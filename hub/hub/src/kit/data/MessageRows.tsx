// The rows of every message list (Email, Notifications, Support, Logs): one look and one set of rules. A dot and bold
// words mean unread; a read row is quiet; the second line says who or what; the time stands at the end. A row the person
// opens stays where it is (keepOpened.ts). "Mark all read" stands at the top of the list with its number (MarkAllRead).
// Logs has no read state: its rows pass no `unread`, so they draw no dot and keep no place for one.
// A DataTable list takes messageColumns() (messageColumns.tsx); a list that draws its own rows takes MessageRowBody.
import { Fragment, isValidElement, type ReactNode } from 'react';
import { Button, cx } from '../controls/Button';
import { Icon } from '../icons';
import { hubDir } from '../lang';
import { UnreadMark } from './Marks';
import { useMarkAllName } from './markAllName';
import s from './MessageRows.module.css';

export interface MessageLeadProps {
  /** Unread: the dot. Read: its empty place, so every row keeps one start line. Undefined: a list without read states. */
  unread?: boolean;
  /** The words a screen reader hears for the dot; "Unread" by default. */
  unreadLabel?: string;
  /** The row's mark: a kit Icon, a monogram, a picture. */
  children?: ReactNode;
}

/** The start of a message row: the unread dot, then the row's mark. */
export function MessageLead({ unread, unreadLabel, children }: MessageLeadProps) {
  return (
    <span className={s.lead} data-message-lead={unread === undefined ? 'plain' : 'dot'}>
      {unread !== undefined && <UnreadMark unread={unread} label={unreadLabel} />}
      <span className={s.mark}>{children}</span>
    </span>
  );
}

export interface MessageTitleProps {
  /** Unread: bold ink. Read: quiet. Undefined (no read states): plain ink. */
  unread?: boolean;
  /** The row is the open one: its title reads in ink on the selected ground. */
  open?: boolean;
  /** Short words after the title: a status, a tag. (A terminal draws them at the start of the second line.) */
  marks?: readonly ReactNode[];
  /** One line, cut with "…" where the room ends (the narrow list beside an open message, whose header says it whole). */
  oneLine?: boolean;
  children: ReactNode;
}

/** A message row's first line: bold while unread, quiet once read. */
export function MessageTitle({ unread, open, marks, oneLine, children }: MessageTitleProps) {
  return (
    <span className={cx(s.titleLine, oneLine && s.oneLine)}>
      <span className={cx(s.title, unread && s.unread, unread === false && !open && s.read)} data-message-title={unread ? 'unread' : unread === false ? 'read' : 'plain'} dir={oneLine ? 'auto' : undefined}>
        {/* As the second line: plain words keep their own direction, parts bring theirs. A cut line has it on itself, so
            its "…" stands at the words' end. */}
        {typeof children === 'string' && !oneLine ? <bdi>{children}</bdi> : children}
      </span>
      {/* The marks follow the last word; the gap is a space, so a mark that starts a line of its own stands at its start.
          An icon (an email's paper clip) never stands alone on a line: it goes to the next one with the last word. */}
      {marks?.map((m, i) => (!oneLine && isValidElement(m) && m.type === Icon ? (
        <span key={i} className={s.stays} data-message-mark="stays">{'\u00a0'}{m}</span>
      ) : (
        <Fragment key={i}>
          <span className={s.gap}> </span>
          {m}
        </Fragment>
      )))}
    </span>
  );
}

export interface MessageLineProps {
  /** The row's marks: drawn here only where the title has no room for them (a terminal). */
  marks?: readonly ReactNode[];
  /** Facts, not the start of a text (a path, an address, a duration): all of them are drawn, however many lines. */
  whole?: boolean;
  /** Parts that end in a text which may be cut (an email's preview): that text. The line takes its direction. Null where
   *  this row has no such text: the line is then who it is from alone. */
  endsIn?: string | null;
  children: ReactNode;
}

/** The direction of plain words, by their first letter as `dir="auto"` finds it; undefined for words without one. */
function directionOf(words: string): 'ltr' | 'rtl' | undefined {
  const letter = /\p{L}/u.exec(words)?.[0];
  if (letter === undefined) return undefined;
  return /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.test(letter) ? 'rtl' : 'ltr';
}

/** A message row's second line, quiet: at most two lines of words, the whole of them in the opened message. */
export function MessageLine({ whole, endsIn, children }: MessageLineProps) {
  // No words, no line: the title then stands in the middle of its row.
  if (children === '') return null;
  // Plain words keep their own direction, on the line itself, so the "…" of a cut line stands at their end; parts (a
  // path, an address) bring theirs and stand in the page's, unless they end in a text that may be cut.
  const words = endsIn ?? (typeof children === 'string' ? children : undefined);
  const dir = words === undefined ? undefined : directionOf(words);
  return (
    <span className={cx(s.line, whole && s.whole, dir !== undefined && dir !== hubDir() && s.against)} dir={dir} data-line-ends-in={endsIn === undefined ? undefined : endsIn === null ? 'nothing' : 'text'}>
      {children}
    </span>
  );
}

export interface MessageLineFitProps {
  /** Said first and cut first: a sender's name. */
  gives?: string;
  /** Never cut: a sender's address (a name alone can pretend), a ticket's status. It takes more lines before it loses a letter. */
  keeps: ReactNode;
  /** Shown in the room that is left, if any: how the message starts. */
  rest?: string;
  /** At the end of the line, whole or not drawn at all: a time ("2 m…" could be minutes or months). A screen reader always hears it. */
  ends?: string;
}

/** A second line for the narrow list beside an open message (messageColumns `beside`). */
export function MessageLineFit({ gives, keeps, rest, ends }: MessageLineFitProps) {
  return (
    // What may be cut has its own direction on itself, so the cut takes its end, never its start.
    <span className={s.fit} data-message-fit="">
      {gives && <><span className={s.gives} dir="auto">{gives}</span>{' '}</>}
      <span className={s.keeps}>{keeps}</span>
      {rest && <>{' '}<span className={s.rest}><span className={s.restWords} dir="auto">{rest}</span></span></>}
      {ends && <>{' '}<span className={s.ends}><span className={s.endsWords}>{ends}</span></span></>}
    </span>
  );
}

/** A message row's time: small and quiet at the end of the row, in every message list. */
export function MessageWhen({ title, children }: { title?: string; children?: ReactNode }) {
  if (children === undefined || children === null || children === '') return null;
  return (
    <span className={s.when} title={title}>
      {children}
    </span>
  );
}

export interface MessageRowBodyProps extends MessageLeadProps {
  title: ReactNode;
  open?: boolean;
  marks?: readonly ReactNode[];
  line?: ReactNode;
  /** The second line in parts (a path, a source, a duration): the row puts the dots between them. Used without `line`. */
  lineParts?: readonly ReactNode[];
  /** The time, at the end of the row. */
  when?: ReactNode;
  /** The exact time, shown while the pointer rests on `when`. */
  whenTitle?: string;
}

/** The parts of a second line with a dot between each two; undefined for none. */
function joined(parts: readonly ReactNode[] | undefined): ReactNode {
  if (!parts || parts.length === 0) return undefined;
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <span aria-hidden="true"> · </span>}
      {part}
    </Fragment>
  ));
}

/** A whole message row for a list that draws its own rows (Logs): the same parts on the same places. The list draws the
 *  pressable row around it. */
export function MessageRowBody({ unread, unreadLabel, children, title, open, marks, line, lineParts, when, whenTitle }: MessageRowBodyProps) {
  const second = line ?? joined(lineParts);
  return (
    <span className={s.row}>
      <MessageLead unread={unread} unreadLabel={unreadLabel}>
        {children}
      </MessageLead>
      <span className={s.words}>
        <MessageTitle unread={unread} open={open} marks={marks}>
          {title}
        </MessageTitle>
        {second !== undefined && second !== null && <MessageLine whole={line === undefined}>{second}</MessageLine>}
      </span>
      <MessageWhen title={whenTitle}>{when}</MessageWhen>
    </span>
  );
}

/** What a DataTable's rowMark says for a message row: the web row carries its dot in the lead, so nothing more. The
 *  terminal draws the dot in the table's own mark column. */
export function messageRowMark(_unread: boolean): 'ink' | false {
  return false;
}

export interface MarkAllReadProps {
  /** How many are unread, as the press will find them. None: the button is not drawn. */
  count: number;
  /** Other words for a press that reaches further than the rows in sight (a search or a filter hides some): "Mark the
   *  whole Inbox read". The number still follows. */
  label?: string;
  busy?: boolean;
  isDisabled?: boolean;
  disabledReason?: string;
  onPress: () => void;
}

/** The same as a DataTable takes it (`markAll`): the press is given the rows the list draws. */
export type MarkAllOf<T> = Omit<MarkAllReadProps, 'onPress'> & { onPress: (drawn: readonly T[]) => void };

/** "Mark all read (25)": the one button of every list that has unread messages, at the top: small and framed, as a row's own
 *  button, so it reads as a button beside the bar's frameless ones. DataTable draws it (`markAll`). */
export function MarkAllRead({ count, label, busy, isDisabled, disabledReason, onPress }: MarkAllReadProps) {
  const name = useMarkAllName(count, label);
  if (count <= 0) return null;
  return (
    <Button literal size="sm" variant="secondary" chip={false} busy={busy} isDisabled={isDisabled} disabledReason={disabledReason} onPress={onPress}>
      {name}
    </Button>
  );
}
