// The disk layout of a whole machine on offer: "RAID 0" and its info tip, beside the storage it describes (the listing
// inspector's Storage group, the rent/reserve checkout's What you get). Nothing else shows by default: the tip says why
// RAID 0 (full space and speed; the SSD and NVMe sentence only when every drive is one), what RAID 1 does (half the
// space only for two drives of one group), and links to a new support ticket that asks for RAID 1, filled in with the
// machine it is about. The ticket's words travel in Support's in-memory slot (support/links.ts), never in the address;
// with no Support page in this load the tip has no link.
import { InfoTip, RowNote, Stack, usePageLink, useStrings } from '@kit';
import type { listingRules } from '@core';
import { links as support, putPrefill } from '../../../support/links';
import strings from '../strings.en.json';
import type { T } from './words';

/** The tip's words for a layout: the SSD and NVMe sentence only when every drive is one, the halved space only for a pair. */
export function raidTip(t: T, layout: listingRules.DiskLayout): string {
  const { solid: kinds, pair } = layout;
  return kinds ? t(pair ? 'raid.tip.solid.pair' : 'raid.tip.solid', { kinds }) : t(pair ? 'raid.tip.pair' : 'raid.tip');
}

/** The new ticket's words: the server's name in the subject and the first sentence, then the machine in words. */
export function raidTicket(t: T, server: string, machine: string): { category: 'servers'; subject: string; body: string } {
  return { category: 'servers', subject: t('raid.ticket.subject', { server }), body: t('raid.ticket.body', { server, machine }).trim() };
}

export interface RaidValueProps {
  layout: listingRules.DiskLayout;
  /** The server's name for the ticket ("Falkenstein L";the hardware when it has none). */
  server: string;
  /** The machine in words for the ticket ("AMD Ryzen 9 5950X · 2 × 512 GB NVMe · Falkenstein, Germany"). */
  machine: string;
}

/** "RAID 0" and its info tip, as a fact's value. */
export function RaidValue({ layout, server, machine }: RaidValueProps) {
  const t = useStrings(strings);
  const supportLink = usePageLink('support');
  const word = t('raid.zero');
  return (
    <Stack gap={1}>
      <div>
        {word}
        <InfoTip
          text={raidTip(t, layout)}
          subject={word}
          {...(supportLink ? { link: { href: support.newTicket, label: t('raid.ask'), onPress: () => putPrefill(raidTicket(t, server, machine)) } } : {})}
        />
      </div>
      <RowNote>{t('raid.striped')}</RowNote>
    </Stack>
  );
}
