// The chat list names both its realm and the Bot that opened each chat.
import { chatListReads, coreSource, type ChatListIn, type ChatSessionPage } from '@core';
import { useState } from 'react';
import type { At } from './data';
import { topicsOf, type Found, type Topic } from './topics';

const chats = coreSource('ai', { reads: chatListReads });

/** Wait for the asking Bot. Once its answers are visible, a refresh must not move them under a finger. */
export function useTopics(at: At, bot: string | null, feeds: Found['feeds'], now: number, t: Found['t']): Topic[] {
  const talks = chats.useQuery<ChatSessionPage, ChatListIn>('chats.sessions', { target: at.target, realm: at.realm, page: 1 });
  const [shown, setShown] = useState<{ bot: string; topics: Topic[] } | null>(null);
  if (bot === null) return [];
  if (shown?.bot === bot) return shown.topics;
  if (talks.data === undefined && !talks.isError) return [];
  const here = (talks.data?.sessions ?? []).filter((c) => c.realm === at.realm);
  const topics = topicsOf({ chats: here, bot, feeds, now, t });
  setShown({ bot, topics });
  return topics;
}
