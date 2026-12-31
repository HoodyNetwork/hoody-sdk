// pageContext: whether what the page shows goes with the panel's next message. On by default; one press leaves it out for this page.
// It goes once per chat and page: a second message about the same page says nothing twice.
// The one thing open on a page (kit/askAbout) goes with a chat's first message about it, and the chat keeps it: another note opened
// beside it never takes its place, a new chat takes that one. What a chat is about is read from its own messages, so it is still known
// after a reload and on another device. What is selected in the chat's own thing goes with each message sent while it is selected.
// A message that waits for its turn keeps what it was to go with (`hold`), and is not sent once that is no more (kit/askAboutEnded).
// One taken back to the message box comes with what it was sent with, or with nothing (`holdPage`), whatever is open by then.
import { useEffect, useSyncExternalStore } from 'react';
import { capture, words } from '@core';
import { useStrings } from '@kit';
import { agentStartText, parseAskMessage, splitAskMessages } from '@kit/ask';
import { aboutIn, aboutPart, carriesAbout, type KeptAbout } from '@kit/askAbout.pure';
import { aboutHoldsId, aboutTime, useAboutTime } from '@kit/askAboutEnded';
import type { UserMsg } from './conv';
import type { PageSees } from './pageSees';
import strings from './strings.en.json';

const off = new Set<string>();
const sent = new Set<string>();
/** What the chats drawn by the AI page's own part are about, as they said it (`keep`). */
const kept = new Map<string, KeptAbout>();
/** What the queued message of such a chat goes with: the line over its box names that, not what is open now. */
const queuedWith = new Map<string, PageSees>();
let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version += 1; for (const l of listeners) l(); };
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const nameOf = (sees: PageSees): string => (sees.about ? `about|${sees.about.id}` : sees.context);

/** Nothing goes along, and the line over the message box says nothing. */
export const NO_PAGE: PageSees = { sign: 'sign', line: '', context: '', asks: [] };

/** What a sent text went with, read from the text itself; null when it went with nothing, or when several joined messages went with
 *  different pages. A text whose own words are the context comes back whole and needs none beside it. */
function pageOf(sent: string): PageSees | null {
  const pages = new Map<string, PageSees>();
  for (const one of splitAskMessages(sent)) {
    const m = parseAskMessage(one);
    if (m.title !== null || m.context === null || m.contextLabel === null || !m.text.trim()) continue;
    const about = aboutIn([one]);
    pages.set(m.context, {
      sign: about ? 'chat' : 'sign', line: m.contextLabel, context: m.context, asks: [],
      ...(about ? { about } : {}), ...(aboutPart(m.context) ? { part: true as const } : {}),
    });
  }
  return pages.size === 1 ? [...pages.values()][0]! : null;
}

/** By draft: what the message taken back into it goes with. In memory only: over a reload of the tab such a draft comes back with nothing
 *  (its row says no more than that), for what ended meanwhile is not known then. */
const held = new Map<string, { sees: PageSees; taken: number }>();
const looked = new Set<string>();
const rowOf = (k: string): [who: string, place: string] => [k.slice(0, k.indexOf('|')), 'page:' + k.slice(k.indexOf('|') + 1)];
const mine = (who: string): boolean => !!who && capture().account === who;
function look(k: string): void {
  const [who, place] = rowOf(k);
  if (looked.has(k) || !mine(who)) return;
  looked.add(k);
  if (!held.has(k) && words.wordsKept(who, place)) held.set(k, { sees: NO_PAGE, taken: 0 });
}
/** A sent text came back into the empty draft `k`: it keeps what it went with. One that was taken back since goes with nothing, unless
 *  the person has the same thing open again (`open`). */
export function holdPage(k: string, text: string, open?: PageSees): void {
  const page = pageOf(text);
  const id = page?.about?.id;
  const holds = page !== null && (id === undefined || aboutHoldsId(id, 0) || open?.about?.id === id);
  held.set(k, { sees: holds ? page : NO_PAGE, taken: aboutTime() });
  // The chat was not told of that page after all; another chat is told of it once more at worst.
  if (page && !page.about) for (const key of [...sent]) if (key.endsWith(`|${page.context}`)) sent.delete(key);
  const [who, place] = rowOf(k);
  if (mine(who)) words.keepWords(who, place, 'back');
  changed();
}
/** The draft went, was emptied, or took another request: the next one goes with what is open. */
export function releasePage(k: string): void {
  const [who, place] = rowOf(k);
  // A box drawn empty while its account is not known says nothing about the draft.
  if (!mine(who)) return;
  looked.add(k);
  words.dropWords(who, place);
  if (held.delete(k)) changed();
}
/** Whether the draft `k` has something of its own to go with: not nothing, and not a thing that ended meanwhile. */
export function holdsPage(k: string): boolean {
  const sees = held.get(k)?.sees;
  return !!sees?.context && (!sees.about || aboutHoldsId(sees.about.id, held.get(k)!.taken));
}
/** Tests only: a reload of the tab, the memory gone while its storage stays. */
export function reloadForTests(): void { held.clear(); looked.clear(); changed(); }
/** What the draft `k` goes with instead of what is open, or undefined. A thing that ended meanwhile no longer goes. */
export function useHeldPage(k: string): PageSees | undefined {
  useSyncExternalStore(subscribe, () => version, () => version);
  useAboutTime();
  look(k);
  const h = held.get(k);
  return h && (!h.sees.about || aboutHoldsId(h.sees.about.id, h.taken) ? h.sees : NO_PAGE);
}

/** What the chat standing in the panel now is about: "Ask AI" on the same thing leaves that chat where it is. */
let standing: string | null = null;
export const standsOn = (): string | null => standing;

/** What the panel's own chat is about: a message still on its way, or one that never left, says nothing yet. */
export const aboutOf = (users: Readonly<Record<string, UserMsg>>): KeptAbout | null =>
  aboutIn(Object.values(users).flatMap((u) => (u.state === 'sent' || u.state === 'unknown' || u.state === 'queued' ? [u.text] : [])));

export interface PageContext {
  sees: PageSees;
  /** Whether the line over the message box offers what the page shows: nothing to say once it went with an earlier message. */
  shown: boolean;
  on: boolean;
  /** The thing this chat is about, or null. */
  about: KeptAbout | null;
  /** Another thing is open beside a chat that keeps its own. */
  next: KeptAbout | null;
  toggle: () => void;
  /** The message as it is sent: with the page's context, or as it is (a command, a page left out, no room for it). */
  wrap: (text: string) => string;
  /** Why this message cannot go with the page it is to go with: there is no room for both. Null when it can, or goes without one. */
  noRoom: (text: string) => string | null;
  /** The message went: the same page is not sent to the same chat again. */
  went: () => void;
  /** What a message queued now goes with later, whatever is open then. Its `wrap` answers null once that is no more. `show`: the line
   *  over the box names it until the answered function is called. */
  hold: () => { wrap: (text: string) => string | null; noRoom: PageContext['noRoom']; went: () => void; show: () => () => void };
  /** Why such a message was not sent. */
  ended: string;
  /** The AI page's part says what its chat is about, from the messages it has read. */
  keep: (about: KeptAbout | null) => void;
}

/** `about`: what the chat is about, where the caller reads its messages itself (the panel's new chat). */
export function usePageContext(chat: string, open: PageSees, about?: KeptAbout | null): PageContext {
  const t = useStrings(strings);
  useSyncExternalStore(subscribe, () => version, () => version);
  const sees = queuedWith.get(chat) ?? open;
  const own = about !== undefined ? about : kept.get(chat) ?? null;
  const key = `${chat}|${nameOf(sees)}`;
  const on = !off.has(nameOf(sees));
  // A chat about one thing takes no other, and of its own only what is selected; a page without one is told to it as before.
  const shown = !!sees.context && (sees.about && own ? sees.part === true && sees.about.id === own.id : !sent.has(key));
  const ownId = own?.id ?? null;
  useEffect(() => { standing = ownId; return () => { standing = null; }; }, [ownId, chat]);
  // Read at the send: a held message may have been left out since.
  const goes = (text: string): boolean => !off.has(nameOf(sees)) && shown && !!text.trim() && !/^\s*\//.test(text);
  /** Null without room to name what goes along. */
  const both = (text: string): string | null => {
    const whole = agentStartText(text, sees.context, { contextLabel: sees.line });
    return whole !== null && sees.about && !carriesAbout(whole, sees.about.id) ? null : whole;
  };
  const wrap = (text: string): string => (goes(text) ? both(text) ?? text : text);
  const noRoom = (text: string): string | null => (goes(text) && both(text) === null ? t('ask.pageTooLong') : null);
  // What the chat is about shows in its messages; only a page is remembered as sent.
  // Left out since a message was queued with it, it did not go.
  const went = () => { if (!off.has(nameOf(sees)) && shown && !sees.about) { sent.add(key); changed(); } };
  return {
    sees,
    shown,
    on,
    about: own,
    next: own && sees.about && sees.about.id !== own.id ? sees.about : null,
    toggle: () => { if (on) off.add(nameOf(sees)); else off.delete(nameOf(sees)); changed(); },
    wrap,
    noRoom,
    went,
    ended: t('ask.queuedNext.pageEnded'),
    hold: () => {
      const id = sees.about && shown ? sees.about.id : null, taken = aboutTime();
      return { wrap: (text) => (id !== null && !off.has(nameOf(sees)) && !aboutHoldsId(id, taken) ? null : wrap(text)), noRoom, went, show: () => {
        queuedWith.set(chat, sees);
        changed();
        return () => { if (queuedWith.get(chat) === sees) { queuedWith.delete(chat); changed(); } };
      } };
    },
    keep: (now) => {
      if (!now || kept.get(chat)?.id === now.id) return;
      kept.set(chat, now);
      changed();
    },
  };
}

/** Whether the person left out what the page shows. */
export function useLeftOut(sees: PageSees): boolean {
  useSyncExternalStore(subscribe, () => version, () => version);
  return off.has(nameOf(sees));
}
