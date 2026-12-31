// The way on where the panel can't ask because of the realm picked at the top: the realm that works for this computer and its agent,
// one press away. The words not sent yet go along to that realm's own draft.
import { capture, onBump } from '@core';
import { switchRevision } from '@core/realm';
import { useShellData } from '@kit';
import { draftFresh, draftGet, draftSet, dropUntouchedPrefill, markDraftFresh, notePrefill, wordsUnderPrefill } from './drafts';
import { mentionsKept } from '@kit/mention/mention.kept';
import { slotKey } from './registry';
import type { AskEngine } from './engine';
import * as L from './logic';

/** What the engine stops at because of the realm picked, and another one may work. */
const KEYS: ReadonlySet<string> = new Set(['ask.realmNeeded', 'ask.pinned']);

/** The realm to switch to; 'all' where only All realms holds the computer, or its realm has no row to pick; null: none works. */
export function realmThatWorks(facts: AskEngine['realmFacts'], picked: string, listed: readonly string[]): string | null {
  const { computer, allowed, pinned } = facts;
  if (computer === null) return null;
  const rule = { pinned, restricted: allowed !== null, loginRealms: allowed, computerRealms: computer };
  const named = computer.find((r) => r !== picked && listed.includes(r) && 'realm' in L.realmFor({ ...rule, selected: r }));
  if (named !== undefined) return named;
  return picked !== 'all' && !('error' in L.realmFor({ ...rule, selected: 'all', picked: null, own: true })) ? 'all' : null;
}

/** The words on their way: the slots they leave and go to, what they were at the press, and the switch that was started for them
 *  (core switchRevision: it stays while that one is the last started, so also after it failed). */
let going: { from: string; to: string; words: string; turn: number } | null = null;
const realmOf = (k: string): string => k.slice(k.lastIndexOf('|') + 1);
// Another realm opened instead, also where no conversation shows it (the panel is closed, no computer there), or the account went.
onBump((reason) => {
  if (going && ((reason !== 'switch' && reason !== 'fallback') || ![realmOf(going.from), realmOf(going.to)].includes(capture().realm))) going = null;
});
/** `under` with `text` on the next line; `text` alone where nothing stands. */
const below = (under: string, text: string): string => (under.trim() ? `${under.replace(/\s+$/, '')}\n${text}` : text);

/** The switch, or null: nothing to switch to, or this session can't. */
export function useRealmWay(eng: AskEngine, blocked: string): { all: boolean; busy: boolean; press: () => void } | null {
  const { realms, setRealm, switchingTo } = useShellData();
  if (!setRealm || !KEYS.has(blocked)) return null;
  const to = realmThatWorks(eng.realmFacts, eng.slot.realm, realms.map((r) => r.id));
  if (to === null) return null;
  return {
    all: to === 'all', busy: switchingTo === to,
    press: () => {
      const from = slotKey(eng.slot);
      setRealm(to);
      going = { from, to: slotKey({ ...eng.slot, realm: to }), words: draftGet(from) ?? '', turn: switchRevision() };
    },
  };
}

/** The conversation of slot `k` shows, `canAsk`: it takes a message. Words that were on their way here arrive, after what stands here.
 *  True: some did. They stay where they are once the place they leave takes a message after all, once another realm was opened instead,
 *  and after a failed switch when they are no longer the words of the press. */
export function wordsArrive(k: string, canAsk: boolean): boolean {
  const way = going;
  if (way === null) return false;
  if (way.to !== k) {
    if (k === way.from ? canAsk : ![realmOf(way.from), realmOf(way.to)].includes(realmOf(k))) going = null;
    return false;
  }
  going = null;
  const { from } = way;
  const words = draftGet(from) ?? '';
  if (!words.trim() || (way.turn !== switchRevision() && words !== way.words)) return false;
  // A page's text that waits here untouched gives way, as it does to every later text: it must not become the person's.
  dropUntouchedPrefill(k);
  // The person's own words and a page's text under them travel as two: only the page's go again when the panel closes.
  const under = wordsUnderPrefill(from), typed = under?.typed.trim() ? under.typed.replace(/\s+$/, '') : '';
  const pages = under !== null && (typed === '' || words.startsWith(`${typed}\n`));
  const theirs = pages ? typed : words, page = pages ? words.slice(typed === '' ? 0 : typed.length + 1) : '';
  const isNew = draftFresh(from), owed = draftFresh(k), standing = draftGet(k) ?? '';
  const taken = (text: string, beside: string): string => mentionsKept.takenBack(k, mentionsKept.leaving(from, text), text, beside);
  const person = theirs === '' ? standing : below(standing, taken(theirs, standing));
  const whole = page === '' ? person : below(person, taken(page, person));
  draftSet(k, whole);
  // Written with no chat open: alone in the box they start a new one, and do not go into the chat that stands there.
  const alone = theirs !== '' && !standing.trim();
  if (isNew || alone) markDraftFresh(k, true);
  if (pages) notePrefill(k, person, whole, owed || alone || (under.owedBefore && theirs !== ''), null);
  draftSet(from, '');
  return true;
}
