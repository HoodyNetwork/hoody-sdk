// What needs the person, as the first group of the list: the notices that need them, the newest first, then the Bots and the chats that
// wait for an answer, each with its name and what it asks, then the computers and payments no notice tells of. Each row has its one button
// in sight (its place: TopRows.tsx); a notice also has its three dots, as it has in the list. The buttons look alike: the one yellow
// thing of the list is the number in the group's head. Three rows at most until its last line is pressed. The head with the one number
// is the table's own group head (Inbox.tsx).
import { useEffect, type ReactNode } from 'react';
import { ActionMenu, LinkButton, ThingHover, When, formatAge, useBotThing, useStrings, type RowActionEntry } from '@kit';
import { Face } from '@kit/chat/Face';
import type { Notice } from '../data';
import { links } from '../links';
import { noticeLead, plainMessage } from '../logic';
import strings from '../strings.en.json';
import { isolated, rowLine, rowSign } from './noticeBits';
import { FIRST, TopRow, TopRows, useMore } from './TopRows';
import { useNeedsBeside, type Beside } from './useNeedsBeside';
import { useAsks } from './useWaitingNames';
import { shortWhen } from './when';

/** What there is to do about a Bot or a chat, by why it waits. */
const DO = { answer: 'an.answer', tasks: 'needs.open', limit: 'needs.write', people: 'needs.open' } as const;

export interface NeedsLead {
  label: string;
  href: string;
  own: boolean;
}

export function NeedsFirst({ rows, beside, leadOf, signOf, saysOf, labelsOf, menuOf, itemHref = links.item, hereId, isNarrow = false, isTight = false, onShown }: {
  /** The notices that need the person, newest first. */
  rows: readonly Notice[];
  /** The computers and payments no notice of the page tells of; left out, those none of `rows` does. */
  beside?: readonly Beside[];
  leadOf: (n: Notice) => NeedsLead | null;
  /** A notice's sign, its second line and its labels, as its row in the list has them. */
  signOf?: (n: Notice) => ReactNode;
  saysOf?: (n: Notice) => ReactNode;
  labelsOf?: (n: Notice) => ReactNode;
  /** A notice's three dots. `hasButton`: where it leads is a button of the row already. */
  menuOf?: (n: Notice, hasButton: boolean) => readonly RowActionEntry[];
  /** The address of an opened notice; the page gives one that keeps the filters of its list. */
  itemHref?: (id: string) => string;
  /** The notice the reading pane shows. */
  hereId?: string | undefined;
  /** Little room: times and buttons say themselves short. */
  isNarrow?: boolean;
  /** No room for title, button, time and dots side by side: the rows' form for that (TopRow). */
  isTight?: boolean;
  /** The ids of the notices in sight here, each time they change; none once this is gone. Keep it stable. */
  onShown?: (ids: readonly string[]) => void;
}) {
  const t = useStrings(strings);
  const { all, more } = useMore();
  const asks = useAsks();
  const botThing = useBotThing();
  const alone = useNeedsBeside(rows).rows;
  const others = beside ?? alone;
  const count = rows.length + others.length + asks.length;
  const room = all ? count : FIRST;
  const first = rows.slice(0, room);
  // The one that is open stands here whatever its place.
  const here = rows.find((n) => n.id === hereId);
  const shown = !here || first.includes(here) ? first : [...first.slice(0, -1), here];
  const asksShown = asks.slice(0, room - shown.length);
  const othersShown = others.slice(0, room - shown.length - asksShown.length);
  const ids = shown.map((n) => n.id).join(' ');
  useEffect(() => {
    onShown?.(ids ? ids.split(' ') : []);
    return () => onShown?.([]);
  }, [ids, onShown]);
  if (!count) return null;
  return (
    <TopRows label={t('period.needs')} more={more(count, shown.length + asksShown.length + othersShown.length)}>
      {shown.map((n) => {
        const lead = leadOf(n);
        const menu = menuOf?.(n, lead !== null) ?? [];
        const title = n.title || t('untitled');
        return (
          <TopRow
            key={n.id}
            id={n.id}
            sign={signOf?.(n)}
            unread={!n.read}
            name={title}
            href={itemHref(n.id)}
            says={saysOf ? saysOf(n) : rowLine({ what: noticeLead(plainMessage(n)), where: '', when: null })}
            act={lead && <LinkButton size="sm" shrink href={lead.href} variant="secondary" literal={lead.own}>{lead.label}</LinkButton>}
            actWords={lead?.label ?? ''}
            labels={labelsOf?.(n)}
            when={n.at && <When at={n.at} text={isNarrow ? formatAge(n.at) : shortWhen(n.at)} />}
            // The dots of a table row: no plate and the same size.
            menu={menu.length > 0 && <ActionMenu items={menu} about={{ name: title }} size="sm" plain />}
            isHere={n.id === hereId}
            isTight={isTight}
            titleWraps
          />
        );
      })}
      {asksShown.map((a) => (
        <TopRow
          key={a.href}
          id={a.href}
          sign={a.kind === 'bot' ? <Face kind="bot" size={32} name={a.name} state="needs" /> : rowSign('chat')}
          name={a.asks ? t('needs.nameAsks', { name: a.name }) : a.name}
          href={a.href}
          hover={(title) => <ThingHover thing={botThing(a.bot) ?? { kind: a.kind === 'bot' ? 'bot' : 'agent', name: '' }}>{title}</ThingHover>}
          says={rowLine({ what: a.asks || t(`needs.${a.why}`), where: a.elsewhere && isolated(a.elsewhere), when: null })}
          act={<LinkButton size="sm" href={a.href} variant="secondary" aria-label={`${t(DO[a.why])}: ${a.name}`}>{t(DO[a.why])}</LinkButton>}
          actWords={t(DO[a.why])}
          isTight={isTight}
          titleWraps
        />
      ))}
      {othersShown.map((o) => (
        <TopRow
          key={o.key}
          id={o.key}
          sign={rowSign(o.sign)}
          name={o.name}
          href={o.href}
          // The Hub's own sentence, in the page's direction: one that begins with a server's name is no sentence of that name's language.
          says={o.line}
          act={<LinkButton literal size="sm" shrink href={o.href} variant="secondary" {...(isNarrow ? { 'aria-label': o.go } : {})}>{isNarrow ? t('needs.open') : o.go}</LinkButton>}
          actWords={isNarrow ? t('needs.open') : o.go}
          isTight={isTight}
          titleWraps
        />
      ))}
    </TopRows>
  );
}
