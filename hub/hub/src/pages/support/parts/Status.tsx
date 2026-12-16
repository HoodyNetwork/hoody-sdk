// A ticket's status pill and the thread's status line: Waiting for you (warn: the one
// status that asks something of the person; the accent stays for the primary button), Waiting for support (neutral),
// Closed (neutral), Closed for good (neutral). Every status draws a dot + word so rows stay visually aligned.
// The terminal draws all states in its sibling (Status.term.tsx), where colour alone cannot tell the states apart.
import { RowNote, StatusLine as KitStatusLine, StatusPill, UnreadMark, formatDate, useStrings, type Tone, type Translate } from '@kit';
import { categoryKey, statusWord, type StatusWord, type Ticket } from '../logic';
import strings from '../strings.en.json';

const TONE: Record<StatusWord, Tone> = { waitingYou: 'warn', waitingSupport: 'neutral', closed: 'neutral', closedForGood: 'neutral' };

/** A ticket's status pill in the list and thread header. */
export function TicketStatus({ ticket, columnLabels }: { ticket: Ticket; columnLabels?: readonly string[] }) {
  const t = useStrings(strings);
  const w = statusWord(ticket);
  return (
    <StatusPill wrap tone={TONE[w]} dot {...(columnLabels ? { columnLabels } : {})}>
      {t(`status.${w}`)}
    </StatusPill>
  );
}

/** A ticket's category, in the list and under the thread's title. */
export function CategoryWord({ category }: { category: string }) {
  const t = useStrings(strings);
  return <RowNote>{t(categoryKey(category))}</RowNote>;
}

/** A ticket's unread dot (or its empty gutter slot on a read row). */
export function TicketUnread({ unread }: { unread: boolean }) {
  const t = useStrings(strings);
  return <UnreadMark unread={unread} label={t('unread')} />;
}

/** Resolve the thread's "what happens next" sentence for a ticket. */
export function statusLineText(t: Translate<typeof strings>, ticket: Ticket): string {
  const w = statusWord(ticket);
  return w === 'waitingYou'
    ? t('thread.waitingYou')
    : w === 'waitingSupport'
      ? t('thread.waitingSupport')
      : w === 'closed'
        ? t('thread.closed', { date: ticket.closedAt ? formatDate(ticket.closedAt) : '' })
        : t('thread.closedForGood');
}

/** The line under the thread: what happens next, as the kit's muted status line. The message cap and closed for good
 *  are the thread's own states. */
export function StatusLine({ ticket }: { ticket: Ticket }) {
  const t = useStrings(strings);
  return <KitStatusLine>{statusLineText(t, ticket)}</KitStatusLine>;
}
