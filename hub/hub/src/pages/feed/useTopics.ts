// The reads behind the first question of a new Feed (topics.ts picks from them): the chats of the realm shown, as the AI page lists
// them, the addresses of this computer in that realm, and its Bots. All three name their realm themselves. A listing of the home
// folder does not, so it is not read here: a folder of another realm could stand in it.
import { aliasList, chatListReads, coreSource, type ChatListIn, type ChatSessionPage } from '@core';
import type { FeedBots } from './bots';
import type { At } from './data';
import { topicsOf, type Topic } from './topics';

const chats = coreSource('ai', { reads: chatListReads });

/** null: still being read. A read that fails adds nothing, and the rest stands: the question can be answered without it. */
export function useTopics(at: At, bots: FeedBots | undefined): Topic[] | null {
  const talks = chats.useQuery<ChatSessionPage, ChatListIn>('chats.sessions', { target: at.target, realm: at.realm, page: 1 });
  const addresses = aliasList.use(at.target.container.id);
  if (talks.isPending || addresses.isPending || !(bots?.read || bots?.failed)) return null;
  // The rows name their realm: one of another is never shown, whatever an older agent sent.
  const here = (talks.data?.sessions ?? []).filter((c) => c.realm === at.realm);
  return topicsOf({ chats: here, addresses: addresses.data ?? [], bots: bots.list });
}
