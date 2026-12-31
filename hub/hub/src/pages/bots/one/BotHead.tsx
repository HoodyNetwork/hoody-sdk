// A Bot in the one head of every chat (kit/chat ChatHead). `useBotChat` is what that head reads of a Bot, for both forms. BotHead is the
// narrow form (a phone, a tile), the same on all of its places: the arrow leads back to the list; the title opens the card with its
// computer and what it is set to; what one can do with it stands behind the line's last sign. Its places are the line below (parts/place).
import { computerHandle, computerSel } from '@core';
import { ActionMenu, usePageLink, type MenuEntry } from '@kit';
import { ChatHead, type ChatHeadProps, type HeadChat } from '@kit/chat/ChatHead';
import { Figure } from '@kit/chat/Figure';
import { useContext, type ReactNode } from 'react';
import { useDoors } from '../../ai/crew/Shelf';
import { ChatPlaceContext } from '../../ai/parts/Pane.pure';
import { links as computerLinks } from '../../computers/links';
import type { BotStatus, Computer } from '../data';
import type { AboutRow } from '../parts/place/About';
import s from './one.module.css';

export interface BotChatFacts {
  name: string;
  status: BotStatus;
  /** Something of its runs now, whatever its own turn does. */
  works: boolean;
  /** What is wrong with it, in one sentence: only the person can put it right. */
  why: string | null;
  computer: Computer | undefined;
  realm: { id: string; name: string } | undefined;
}

/** A Bot as the head reads it. */
export function useBotChat({ name, status, works, why, computer, realm }: BotChatFacts): HeadChat {
  const page = usePageLink('computers');
  const stopped = computer?.state === 'stopped';
  return {
    kind: 'bot', key: name, title: name, who: { name, provider: 'hoody' }, model: { label: '', provider: 'hoody' }, can: {},
    // A paused computer reads "Paused" with "On atlas" right after it, not "Computer is off".
    state: why || status === 'waiting' ? 'needs' : computer?.shown === 'paused' ? 'paused' : stopped ? 'off' : status === 'paused' ? 'paused' : works || status === 'working' ? 'working' : 'idle',
    ...(why ? { stateWhy: why } : {}),
    place: {
      computer: computer?.name ?? '', ...(realm ? { realm: realm.name } : {}),
      ...(computer && page?.kind === 'hub' ? { computerHref: computerLinks.item(computerSel(computer)) } : {}),
      ...(computer?.state === 'running' ? { computerState: 'running' as const } : stopped ? { computerState: 'stopped' as const } : {}),
    },
  };
}

/** The wide form: one low row over the talk. */
export function BotLead({ bot, ...head }: { bot: BotChatFacts } & Pick<ChatHeadProps, 'about' | 'main' | 'menu' | 'onPanel' | 'panelOpen'>) {
  return <ChatHead size="l" chat={useBotChat(bot)} {...head} />;
}

export interface BotHeadProps {
  bot: BotChatFacts;
  /** To the list; absent: there is no list to go to. */
  onBack: (() => void) | undefined;
  /** How many others wait for the person. */
  waiting: number;
  /** What it is set to, each line leading to its setting. */
  rows: readonly AboutRow[];
  /** The one button for what is wrong with it (Fix, Stop). */
  main: ReactNode;
  /** What can be done with it. */
  menu: MenuEntry[];
}

export function BotHead({ bot, onBack, waiting, rows, main, menu }: BotHeadProps) {
  const chat = useBotChat(bot);
  const { computer, realm } = bot;
  // In the AI panel beside another page: Open in full and Close stand at the end.
  const inPanel = useContext(ChatPlaceContext);
  const on = computer?.state === 'running';
  const doors = useDoors(computer && realm && on ? { id: computer.id, name: computer.name, handle: computerHandle(computer), realm: realm.id, folder: '' } : null);
  return (
    <ChatHead
      size="s" chat={chat} onChats={onBack} waiting={waiting} doors={doors} main={main} menu={<ActionMenu items={menu} about={{ name: bot.name, mark: <Figure name={bot.name} /> }} />} {...(inPanel ? { end: inPanel.end } : {})}
      card={<dl className={s.set}>{rows.map((r) => <div key={r.id}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>}
    />
  );
}
