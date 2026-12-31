// The cards of a message in a Bot's conversation: who wrote it (the Bot's name) and when (its time). They say what the open Bot's
// page has read already, so a card sends no request of its own. The Bot's state is the one of the page's head (StatePill); its
// work is left out once it cannot be reached (the page's own notice says why).
//   <MessageFacts …>             around the conversation: what the page knows about the Bot.
//   <BotNameCard name={…}>       around the name at a message.
//   <MessageTimeCard at={…} />   in place of the time at a message.
// Outside a MessageFacts (the Board's tile, the archive) the name is drawn as it is, with no card. The rows subscribe to nothing:
// an open card alone reads the facts, so a page that draws again (a reply being written) draws no row again for them.
// For a screen reader the name says nothing more: the Bot's state and its computer stand in the page's header, its work on the
// Tasks tab, its role in Settings. The time reads its full date (When `carded`).
import { type ReactNode, createContext, useContext, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { serverDisplay } from '@core';
import { ComputerMark, CountryFlag, HoverCard, HoverCardBody, When, scrubSecrets, useShellData, useStrings } from '@kit';
import { Face } from '@kit/chat/Face';
import { usePagesOf } from '@kit/pick';
import { formatMoment, placeLine } from '@kit/pure';
import type { BotView, Channel, Computer, Delegate } from '../data';
import { maskId } from '../logic';
import { jobShown } from '../ready/said';
import strings from '../strings.en.json';
import { StatePill } from './StatePill';

interface Known {
  bot: BotView;
  computer: Computer | undefined;
  /** The Bot's open tasks as last read, or undefined while they were never read. */
  tasks: readonly Delegate[] | undefined;
  /** The Bot and its tasks can be read now: what was at work before a connection was lost is not said to be at work. */
  reached: boolean;
  /** The Bot's chat apps with their chats, as last read: a group's name at a message written in it. */
  channels?: readonly Channel[] | undefined;
}

/** Holds what the page knows for the cards: one object for the page's life, so giving it down draws nothing again. */
class Facts {
  private readonly heard = new Set<() => void>();
  constructor(private now: Known) {}
  readonly get = (): Known => this.now;
  readonly set = (next: Known): void => {
    this.now = next;
    for (const tell of this.heard) tell();
  };
  readonly listen = (tell: () => void): (() => void) => {
    this.heard.add(tell);
    return () => { this.heard.delete(tell); };
  };
}

const Ctx = createContext<Facts | null>(null);
const FactsProvider = Ctx.Provider;

/** Gives the cards of the messages inside it what the page knows about the Bot. */
export function MessageFacts({ children, bot, computer, tasks, reached, channels }: Known & { children: ReactNode }) {
  const [facts] = useState(() => new Facts({ bot, computer, tasks, reached, channels }));
  useLayoutEffect(() => facts.set({ bot, computer, tasks, reached, channels }), [facts, bot, computer, tasks, reached, channels]);
  return <FactsProvider value={facts}>{children}</FactsProvider>;
}

const NEVER = (): (() => void) => () => {};
const NONE = (): undefined => undefined;
/** The Bot's chat apps, for the few messages that came from one (`wanted`): those rows are drawn again when that list is read anew,
 *  no other. */
export function useKnownChannels(wanted: boolean): readonly Channel[] | undefined {
  const facts = useContext(Ctx);
  const read = facts && wanted ? () => facts.get().channels : NONE;
  return useSyncExternalStore(facts && wanted ? facts.listen : NEVER, read, read);
}

/** Words a person or the Bot wrote, as a card shows them: no key, and no whole id. */
export const shownWords = (words: string): string => scrubSecrets(words).replace(/[a-f0-9]{24}/gi, maskId).trim();

/** The Bot's name (and picture) at a message, with its card. */
export function BotNameCard({ name, children }: { name: string; children: ReactNode }) {
  const facts = useContext(Ctx);
  if (!facts) return <>{children}</>;
  return <HoverCard card={() => <BotCard facts={facts} name={name} />}>{children}</HoverCard>;
}

function BotCard({ facts, name }: { facts: Facts; name: string }) {
  const t = useStrings(strings);
  const { bot, computer, tasks, reached } = useSyncExternalStore(facts.listen, facts.get, facts.get);
  const task = reached ? tasks?.find((d) => d.state === 'working' && shownWords(d.title) !== '') : undefined;
  const server = computer?.placement ? serverDisplay(computer.placement).label : undefined;
  const pages = usePagesOf();
  // The page's own reading may not say the colour; the menu's list does.
  const listed = useShellData().computers.find((c) => c.id === computer?.id);
  const color = computer?.color ?? listed?.color;
  return (
    <HoverCardBody
      title={name}
      sign={<Face kind="bot" name={name} size={32} />}
      status={<StatePill bot={bot} tasks={tasks} />}
      about={shownWords(jobShown(bot.role)) || undefined}
      now={task ? t('line.workingOn', { task: shownWords(task.title) }) : undefined}
      facts={[
        computer ? { sign: color ? <ComputerMark color={color} /> : 'computer', label: t('col.computer'), value: <CountryFlag code={computer.flag} place={placeLine({ city: computer.placement?.city ?? computer.city, country: computer.flag }, `${computer.name} · ${server ?? ''}`)}>{computer.name}</CountryFlag>, href: pages.computer(computer), note: server, noteHref: pages.server(computer.id, computer.placement?.id) } : null, // as the page's head names it; `server` is the name addresses use
      ]}
    />
  );
}

/** A message's time, with its card: the day, the date, the time to the second and this device's time zone. */
export function MessageTimeCard({ at }: { at: string }) {
  if (Number.isNaN(Date.parse(at))) return <When at={at} />;
  return <HoverCard card={() => <HoverCardBody sign="clock" title={formatMoment(at)} />}><When at={at} carded /></HoverCard>;
}
