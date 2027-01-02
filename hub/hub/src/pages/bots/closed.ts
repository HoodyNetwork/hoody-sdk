// Why a Bot answers nobody but its owner in private (the agent's `closed_to_visitors`): it is in a Feed, or it was in one. A group
// its owner approved is closed with it, until the owner says yes for that group (ChatRow.feedAnswer).

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

/** Set against others by an agent that knows no yes for a group: how a group there really stands cannot be said. */
export const shutWithoutAsking = (raw: unknown): boolean => isObj(raw) && raw.group_answers !== true;

export interface ClosedByFeed {
  /** `in`: it is in a Feed now. `history`: it was, and its conversation may still hold something from it. */
  why: 'in' | 'history';
  /** The Feeds it is about; empty when the agent could not read them. */
  feeds: readonly { id: string; name: string }[];
}

/** undefined: nothing stands against others, or the agent does not say. The agent's own sentence is English and never shown; a code
 *  this page does not know says nothing. So does an agent without `group_answers`: it knows no yes for a group and refuses a request
 *  that names one (feed_answer), so there is nothing to ask the owner and nothing to count until its computer is restarted. */
export function closedOf(raw: unknown): ClosedByFeed | undefined {
  if (!isObj(raw) || raw.group_answers !== true) return undefined;
  const why = raw.code === 'bot_in_feed' ? 'in' : raw.code === 'bot_feed_history' ? 'history' : null;
  if (why === null) return undefined;
  const feeds = Array.isArray(raw.feeds) ? raw.feeds.filter(isObj) : [];
  return { why, feeds: feeds.flatMap((f) => (typeof f.id === 'string' && f.id !== '' ? [{ id: f.id, name: typeof f.name === 'string' ? f.name : '' }] : [])) };
}
