// A "Go on" that did not help. That a sign-in is ready says only that one is stored: a key the service refuses looks the same, and
// so does a model it no longer has. So once the same trouble is back after a Go on, the page says again what is missing instead
// of "connected again". It is kept outside the page, because the way to sign in leads away from it, and is gone with the
// account (data.ts dropDecks) and with a reload.
import type { Feed } from './types';

const tried = new Map<string, { code: string; at: number; set: string }>();

/** What the person can change about it here. */
const setOf = ({ settings: { models } }: Feed): string => JSON.stringify(models && [models.questions, models.work, models.repair]);

export function noteGoOn(feed: Feed): void {
  if (feed.problem) tried.set(feed.id, { code: feed.problem.code, at: feed.problem.at, set: setOf(feed) });
}
/** The person goes to mend it: afterwards Go on is worth a try again. */
export const noteMending = (feed: Feed): void => { tried.delete(feed.id); };
export const forgetTried = (): void => {
  tried.clear();
  signIns.clear();
  ran.clear();
};

/** What each Feed ran on when it was seen here last without a trouble. The agent does not say which model it stopped at, and one can
 *  have been changed since: only a Feed that was seen running on the same models before is known to have stopped at them. */
const ran = new Map<string, string>();
export const noteRan = (feed: Feed): void => { if (feed.problem === null) ran.set(feed.id, setOf(feed)); };
export const stoppedAtThese = (feed: Feed): boolean => feed.problem !== null && ran.get(feed.id) === setOf(feed);

/** The messages a Bot could not answer for want of a sign-in, once the person went to mend that: from then on "Send again" helps. */
const signIns = new Set<string>();
export const noteBotSignIn = (news: string): void => { signIns.add(news); };
export const wasBotSignIn = (news: string): boolean => signIns.has(news);

/** The same trouble began anew after a Go on, and nothing was changed since. */
export function wasInVain(feed: Feed): boolean {
  const before = tried.get(feed.id);
  return feed.problem !== null && before?.code === feed.problem.code && before.at !== feed.problem.at && before.set === setOf(feed);
}
