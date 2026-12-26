// What somebody is writing in "In my words", per card: it is still there after a look at a Bot's page or another tab of the
// right frame, and back. In this tab's memory only, and gone with the account (data.ts dropDecks). What is written in Settings
// needs no such place: it is saved when one leaves its field.
const typed = new Map<string, string>();

export const typedFor = (card: string): string | null => typed.get(card) ?? null;
/** null: closed or sent, nothing is kept. */
export function keepTyped(card: string, text: string | null): void {
  if (text === null) typed.delete(card);
  else typed.set(card, text);
}
export function forgetTyped(): void {
  typed.clear();
  opening.clear();
}

/** What a view opens at: a question of the Map with the words for it, or one thing that was made. */
export interface OpensAt { place?: string | undefined; text?: string | undefined; made?: string | undefined }
/** Beside a Bot on a phone a view opens on the Feed's own page (beside.tsx): what it was asked to open at waits here, by its Feed,
 *  until that page stands. The address says only which view. */
const opening = new Map<string, OpensAt>();
export const opensAt = (feed: string): OpensAt | undefined => opening.get(feed);
export function keepOpening(feed: string, at: OpensAt | null): void {
  if (at === null) opening.delete(feed);
  else opening.set(feed, at);
}

/** What is written on the Map lies here too, by its question behind one name per Feed. This gives the question begun last. */
export const typedLast = (name: string): string | undefined => [...typed.keys()].findLast((k) => k.startsWith(name))?.slice(name.length);
