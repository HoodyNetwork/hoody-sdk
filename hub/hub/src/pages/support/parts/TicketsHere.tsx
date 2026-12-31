// "Your tickets" on another page (the Guide): only the ones that wait for the person, the way to all, and New ticket.
// It reads nothing of its own: the pages are those of the menu's unread count (data.ts useCountPages). A session that has
// no tickets draws nothing.
import { useCore } from '@core';
import { Button, Link, LinkButton, RowNote, Skeleton, formatRelative, useStrings } from '@kit';
import { Area, Rows, ThingRow, type ThingState } from '../../../kit/look';
import { invalidateSupport, useCountPages } from '../data';
import { links } from '../links';
import { COUNT_PAGES, categoryKey, statusWord, type StatusWord } from '../logic';
import strings from '../strings.en.json';
import { CategoryMark } from './CategoryMark';

const SHOWN = 3;
export const TICKET_TONE: Readonly<Record<StatusWord, ThingState['tone']>> = { waitingYou: 'wait', waitingSupport: 'on', closed: 'off', closedForGood: 'off' };

export function TicketsHere() {
  const t = useStrings(strings);
  const core = useCore();
  const { account, pages, failed } = useCountPages();
  if (!account || !core.account || core.loggingOut) return null;
  const read = pages.filter((p) => p !== undefined);
  const tickets = read.flatMap((p) => p.tickets);
  const mine = tickets.filter((x) => x.status === 'waiting_user').sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
  const shown = mine.slice(0, SHOWN);
  const waiting = mine.length;
  // "None waits" only from a whole read: a page that failed or is still to come may hold one.
  const more = Boolean(pages[pages.length - 1]?.nextCursor);
  const whole = !failed && read.length === pages.length && !more;
  const reading = !failed && (read.length < pages.length || (more && pages.length < COUNT_PAGES));
  return (
    <Area
      sign="headset"
      title={t('here.title')}
      count={read.length > 0 && waiting > 0 ? t('here.waiting', { count: waiting }) : undefined}
      action={<Link href={links.list} variant="nav">{t('here.all')}</Link>}
      foot={<LinkButton size="sm" icon="plus" href={links.newTicket}>{t('action.new')}</LinkButton>}
    >
      {read.length === 0 ? (
        failed ? <RowNote>{t('list.partial')} <Button size="sm" variant="ghost" onPress={() => void invalidateSupport()}>{t('action.retry')}</Button></RowNote> : <Skeleton rows={3} />
      ) : shown.length === 0 && reading ? (
        <Skeleton rows={1} />
      ) : shown.length === 0 ? (
        <RowNote>{t(whole ? (tickets.length === 0 ? 'empty.body' : 'here.none') : 'list.partial')}</RowNote>
      ) : (
        <Rows label={t('here.title')}>
          {shown.map((x) => {
            const word = statusWord(x);
            return (
              <ThingRow
                key={x.id}
                mark={<CategoryMark category={x.category} label={t(categoryKey(x.category))} />}
                name={x.subject}
                href={links.ticket(x.id)}
                state={{ tone: TICKET_TONE[word], label: t(`status.${word}`) }}
                place={{ name: formatRelative(x.lastMessageAt) }}
              />
            );
          })}
        </Rows>
      )}
    </Area>
  );
}
