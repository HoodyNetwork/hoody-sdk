// A whole machine's "Storage in total" value and its info tip (the rent/reserve checkout's What you get): part of the
// total is set aside (10% for swap, never under 8 GiB or over 256 GiB, and about 50 GB for the system), and support changes the sizes on request. The tip's
// link opens a new support ticket filled in with the machine, as the RAID tip does (Raid.tsx); with no Support page in
// this load the tip has no link.
import { InfoTip, RowNote, Stack, usePageLink, useStrings } from '@kit';
import { links as support, putPrefill } from '../../../support/links';
import strings from '../strings.en.json';
import type { T } from './words';

/** The new ticket's words: the server's name in the subject and the first sentence, then the machine in words. */
export function storageTicket(t: T, server: string, machine: string): { category: 'servers'; subject: string; body: string } {
  return { category: 'servers', subject: t('storage.ticket.subject', { server }), body: t('storage.ticket.body', { server, machine }).trim() };
}

export interface StorageTotalProps {
  /** The total as the facts say it ("1,000 GB"). */
  value: string;
  /** The server's name for the ticket (the hardware when it has none). */
  server: string;
  /** The machine in words for the ticket. */
  machine: string;
}

/** The total and its info tip, as a fact's value. */
export function StorageTotal({ value, server, machine }: StorageTotalProps) {
  const t = useStrings(strings);
  const supportLink = usePageLink('support');
  return (
    <Stack gap={1}>
      <div>
        {value}
        <InfoTip
          text={t('storage.tip')}
          subject={value}
          {...(supportLink ? { link: { href: support.newTicket, label: t('storage.ask'), onPress: () => putPrefill(storageTicket(t, server, machine)) } } : {})}
        />
      </div>
      <RowNote>{t('storage.reserved')}</RowNote>
    </Stack>
  );
}
