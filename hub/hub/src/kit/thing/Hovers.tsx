// The cards of a Bot, a realm and a mailbox around the words a page draws itself, as ComputerHover and ServerHover do for theirs: the
// caller keeps its link and its look and says only which one is meant. What the Hub has not listed has no card.
//   `within`: the words are a part of a link or a button (HoverCard.tsx).
import type { ReactNode } from 'react';
import { ThingHover } from './Thing';
import { useBotThing } from './botThing';
import { useMailboxThing, type MailboxFacts } from './mailboxThing';
import { useRealmThing } from './realmThing';

export interface NamedHoverProps {
  within?: boolean;
  children: ReactNode;
}

/** `bot`: its key. */
export function BotHover({ bot, within, children }: NamedHoverProps & { bot: string | undefined }) {
  const thing = useBotThing()(bot);
  return <ThingHover thing={thing ?? { kind: 'bot', name: '' }} within={!!within}>{children}</ThingHover>;
}

/** `realm`: its full id. */
export function RealmHover({ realm, within, children }: NamedHoverProps & { realm: string | undefined }) {
  const thing = useRealmThing()(realm);
  return <ThingHover thing={thing ?? { kind: 'realm', name: '' }} within={!!within}>{children}</ThingHover>;
}

export function MailboxHover({ box, within, children }: NamedHoverProps & { box: MailboxFacts }) {
  return <ThingHover thing={useMailboxThing()(box)} within={!!within}>{children}</ThingHover>;
}
