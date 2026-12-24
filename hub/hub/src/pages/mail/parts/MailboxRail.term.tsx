// The inboxes in the terminal, one line each on the rail's own grid (kit RailNav): the bar of the open one, the mark, the
// address, and the unread count at the rail's end. The address gives way with one "…"; the mark and the count never do.
// Each line is one link, and its name says the address and the count, as on the web.
import { SectionMenuItem, formatNumber, useStrings } from '@kit';
import { Box, Text, cellWidth, padCells, useBoxSize } from '@term/prim';
import strings from '../strings.en.json';
import { MailIdentity } from './MailIdentity';
import type * as Web from './MailboxRail';

export type { MailboxRailProps } from './MailboxRail';

/** The item's own cells: its bar before the words and one blank after them. */
const ITEM = 2;

/** The cells of a mailbox's mark: the letter in capitals, as Monogram draws it. It can be a wide one, or two ("ß" is "SS"). */
const markCells = (name: string): number => cellWidth((Array.from(name.trim())[0] ?? '?').toUpperCase());

export const MailboxRail: typeof Web.MailboxRail = ({ mailboxes, open }) => {
  const t = useStrings(strings);
  const [size, onSize] = useBoxSize();
  return (
    <Box dir="column" shrink={0} pad={{ top: 1 }} onSize={onSize} sem={{ role: 'group', name: t('rail.inboxes') }}>
      <Text colour="muted">{` ${t('rail.inboxes')}`}</Text>
      {mailboxes.map((m) => {
        if (!m.address) return null;
        const count = m.unread.inbox > 0 ? ` ${formatNumber(m.unread.inbox)}` : '';
        // Before the first layout the whole address stands: the count keeps its gap and nothing is lost.
        const room = size === null ? cellWidth(m.address) : Math.max(1, size.width - ITEM - markCells(m.displayName || m.address) - 1 - cellWidth(count));
        return (
          <SectionMenuItem key={m.id} href={`/mail?mb=${encodeURIComponent(m.id)}`} current={open === m.id} aria-current={open === m.id ? 'page' : undefined}
            aria-label={m.unread.inbox ? t('navCount.label', { name: m.address, count: m.unread.inbox }) : m.address}>
            <MailIdentity small address={m.address} name={m.displayName} />{` ${padCells(m.address, room)}`}<Text bold>{count}</Text>
          </SectionMenuItem>
        );
      })}
    </Box>
  );
};
