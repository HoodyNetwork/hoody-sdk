// A ticket's status, its category and the thread's status line in a terminal. Each status has its own mark, so the
// states read apart in mono and on 16 colours too: Waiting for you is the warn mark `!` (it asks something of you),
// Waiting for support the clock `◷` (it moves without you), Closed and Closed for good the quiet `·`. The category is
// plain muted words, never a status mark: a row reads one mark, the status's.
import type * as Web from './Status';
import { formatDate, useStrings } from '@kit';
import { Text } from '@term/prim';
import { categoryKey, statusWord, type StatusWord } from '../logic';
import strings from '../strings.en.json';

const LOOK: Record<StatusWord, { mark: string; colour: 'warn' | 'ink' | 'muted' }> = {
  waitingYou: { mark: '!', colour: 'warn' },
  waitingSupport: { mark: '◷', colour: 'ink' },
  closed: { mark: '·', colour: 'muted' },
  closedForGood: { mark: '·', colour: 'muted' },
};

export const TicketStatus: typeof Web.TicketStatus = ({ ticket }) => {
  const t = useStrings(strings);
  const w = statusWord(ticket);
  const look = LOOK[w];
  const words = `${look.mark} ${t(`status.${w}`)}`;
  // One line beside the ticket's title, as the kit's status pill: the title gives way, never the status.
  return (
    <Text colour={look.colour} shrink={0} maxLines={1}>
      {words}
    </Text>
  );
};

export const CategoryWord: typeof Web.CategoryWord = ({ category }) => {
  const t = useStrings(strings);
  return <Text colour="muted">{t(categoryKey(category))}</Text>;
};

export const TicketUnread: typeof Web.TicketUnread = ({ unread }) => (unread ? <Text colour="ink">•</Text> : null);

export const statusLineText: typeof Web.statusLineText = (t, ticket) => {
  const w = statusWord(ticket);
  return w === 'waitingYou'
    ? t('thread.waitingYou')
    : w === 'waitingSupport'
      ? t('thread.waitingSupport')
      : w === 'closed'
        ? t('thread.closed', { date: ticket.closedAt ? formatDate(ticket.closedAt) : '' })
        : t('thread.closedForGood');
};

export const StatusLine: typeof Web.StatusLine = ({ ticket }) => {
  const t = useStrings(strings);
  return <Text colour="muted">{statusLineText(t, ticket)}</Text>;
};
