// Ask drafts: typed text, keyed account|project|computer. Kept in memory, and over a reload in this tab alone (core/words.ts). They go when the
// account goes (sign-out, another account, a suspension), whether or not the dock is open; a computer switch or a
// fallback to another computer keeps them.
//
// A page's prefill keeps its provenance: the text the page put in, and the person's draft before it, are
// held with the draft (in memory, as the draft is, so they survive a computer or realm switch as the draft does).
// While the draft is exactly what the prefill made, the prefilled part is the page's: dropUntouchedPrefill puts the
// person's earlier draft back, byte for byte (on panel close, a later start, a later prefill). Any other change to the
// draft (a keystroke, paste or cut anywhere, a send) makes the whole draft the person's: it is never removed then,
// also when the edit left the same text (a letter typed over itself: the composer's input event calls claimDraft). A
// draft with no provenance is the person's. The new conversation only the prefill owed follows it to a replacement
// engine of the slot (oweFreshForDraft), so taking the prefill out releases it there too.
import { capture, hostEnv, onBump, words } from '@core';
import { mentionsKept } from '@kit/mention/mention.kept';
import { askOwnWords } from '@kit/ask.pure';

const drafts = new Map<string, string>();
// Drafts a page's prefill wrote: they go to a NEW conversation, also from the next engine of the slot
// (a realm switch and back makes one, which picks up the stored conversation again). Gone once the draft is
// emptied (sent, or cleared by the person).
const fresh = new Set<string>();
interface Prefill {
  /** The person's draft before the prefill, exactly. */
  readonly typed: string;
  /** The draft the prefill made: while the draft is this, the prefilled part is untouched. */
  readonly whole: string;
  /** Whether the slot already owed a new conversation before this prefill (an earlier, edited prefill). */
  readonly owedBefore: boolean;
  /** Takes back the new conversation this prefill asked the engine for (null: the engine owed one already). */
  readonly release: (() => void) | null;
  /** The chat `typed` was written beside (`beside`): the page's text asks for a new one, the person's words did not. */
  readonly chat?: string | undefined;
}
const prefills = new Map<string, Prefill>();
const listeners = new Set<() => void>();
const changed = (): void => { for (const l of [...listeners]) l(); };

// ── Over a reload of the tab ───────────────────────────────────────────────
/** The drafts looked up since the page opened: once each, for from then on the one in memory counts. */
const looked = new Set<string>();
const ownerOf = (k: string): string => k.slice(0, k.indexOf('|'));
const placeOf = (k: string): string => 'side:' + k.slice(k.indexOf('|') + 1);
/** What a slot's engine tells of the chat that stands there. */
interface SlotEngine {
  wantFresh(): void;
  owesFresh?(): boolean;
  releaseFresh?(): void;
  getSnapshot?(): { readonly phase: string };
  readonly record?: { readonly k1: string } | null;
  openConversation?(k1: string): boolean;
}
const engines = new Map<string, SlotEngine>();
/** The chat each draft was written beside, by its create key; '': none, it starts a new one. After a reload another one can stand
 *  there: New chat leaves nothing behind, and another tab moves the stored one. */
const beside = new Map<string, string>();
/** The same, as it was when a page's text came (draftFresh). */
const typedBeside = new Map<string, string | undefined>();
/** Drafts a reload brought back, whose chat is not opened yet. */
const cameBack = new Set<string>();
function noteChat(k: string): void {
  const eng = engines.get(k);
  // Still finding out which chat stands there, blocked or ended: what was known counts.
  if (!eng?.getSnapshot || cameBack.has(k) || eng.getSnapshot().phase !== 'ready') return;
  beside.set(k, eng.owesFresh?.() ? '' : eng.record?.k1 ?? '');
}
/** Messages the agent turned away that wait beside other words in the box, as they were sent: after a reload nothing else has them, so
 *  they stand behind those words. */
const waiting = new Map<string, readonly string[]>();
/** Says which messages wait beside `k`'s draft now. */
export function keepWaiting(k: string, sent: readonly string[]): void {
  const was = waiting.get(k) ?? [];
  if (was.length === sent.length && was.every((x, i) => x === sent[i])) return;
  if (sent.length) waiting.set(k, sent); else waiting.delete(k);
  keep(k);
}
/** What the person wrote in `k`: a page's untouched prefill is not theirs, the draft before it is. */
function keep(k: string): void {
  const who = ownerOf(k);
  if (!who || capture().account !== who) return;
  const p = prefills.get(k);
  const now = drafts.get(k) ?? '';
  const pages = p?.whole === now ? p : null;
  noteChat(k);
  const chat = pages ? pages.chat : beside.get(k);
  // Where they go comes back with them: without it they would go into whatever chat stands there by then.
  words.keepWords(who, placeOf(k), mentionsKept.leavingWith(k, pages ? pages.typed : now, waiting.get(k) ?? [], words.WORDS_MAX), {
    fresh: chat === '' || (pages ? pages.owedBefore : fresh.has(k)), to: chat ? { id: chat, name: '' } : null,
  });
}
mentionsKept.subscribe(() => { for (const [k, v] of drafts) if (v.includes('@')) keep(k); });
// The chat can change after the last letter (New chat, one of Recent): what counts is how it stood when the page went.
const keepAll = (): void => { for (const [k, v] of drafts) if (v.trim()) keep(k); };
/** Heard from the first panel on; the same listener again adds nothing. A terminal has no page that goes. */
function hearLeaving(): void {
  if (hostEnv().browserPage) window.addEventListener('pagehide', keepAll);
}
/** The draft a reload brought back goes where it was written for: its own chat, or a new one where that cannot be opened. */
function backBeside(k: string, eng: SlotEngine): void {
  if (!cameBack.delete(k) || !(drafts.get(k) ?? '').trim()) return;
  const chat = beside.get(k);
  if (fresh.has(k)) return;
  // The draft itself owes the new chat, not this engine alone: the next engine of the slot is told too (oweFreshForDraft).
  if (!chat || (eng.record?.k1 !== chat && !eng.openConversation?.(chat))) { fresh.add(k); keep(k); }
}
function look(k: string): void {
  const who = ownerOf(k);
  if (looked.has(k) || !who || capture().account !== who) return;
  looked.add(k);
  const back = drafts.has(k) ? null : words.wordsKept(who, placeOf(k));
  if (!back?.words) return;
  const own = askOwnWords(back.words);
  drafts.set(k, own);
  cameBack.add(k);
  if (back.fresh) fresh.add(k);
  if (back.fresh || back.to) beside.set(k, back.fresh ? '' : back.to!.id);
  // This is read while the panel is drawn: what the words mention is told to its listeners right after.
  queueMicrotask(() => { mentionsKept.signIn(who); mentionsKept.takenBack(k, back.words, own, ''); });
}

/** Calls `fn` after any draft changes. The dock's composer reads its draft through this, so a keystroke redraws the composer and
 *  never the conversation above it. */
export function subscribeDrafts(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
/** Reads a draft by its conversation key. */
export function draftGet(k: string): string | undefined { look(k); return drafts.get(k); }
/** The draft of slot `k` as it is NOW with taken-back `text` after it (on a new line; alone when the draft is blank). Read at the moment
 *  the text arrives: an answer that comes after a wait keeps what was typed meanwhile. Computes only; the caller writes. */
export function draftWithTaken(k: string, text: string): string {
  const cur = draftGet(k) ?? '';
  return cur.trim() ? `${cur}\n${text}` : text;
}
/** Updates the draft for a conversation key. */
export function draftSet(k: string, v: string): void {
  looked.add(k);
  drafts.set(k, v);
  if (!v.trim()) fresh.delete(k);
  if (prefills.get(k)?.whole !== v) prefills.delete(k);
  keep(k);
  changed();
}
/** A page's prefill made slot `k`'s draft `whole` over the person's `typed` one (see the header). Call after the
 *  draftSet that wrote `whole`. */
export function notePrefill(k: string, typed: string, whole: string, owedBefore: boolean, release: (() => void) | null): void {
  if (drafts.get(k) !== whole) return;
  prefills.set(k, { typed, whole, owedBefore, release, chat: typedBeside.get(k) });
  keep(k);
}
/** The person edited slot `k`'s draft (the composer's input event, whatever text it left): it is theirs now. */
export function claimDraft(k: string): void { if (prefills.delete(k)) keep(k); }
/** Whether slot `k`'s draft is still exactly what a prefill made. */
export function prefillUntouched(k: string): boolean { const p = prefills.get(k); return !!p && drafts.get(k) === p.whole; }
/** The person's own words before slot `k`'s untouched prefill, and whether they owed a new conversation; null: it holds no page's text
 *  nobody touched, so all of the draft is the person's. */
export function wordsUnderPrefill(k: string): { readonly typed: string; readonly owedBefore: boolean } | null {
  const p = prefills.get(k);
  return p && drafts.get(k) === p.whole ? p : null;
}
/** An untouched prefill of slot `k` is taken out: the draft is the person's earlier one again, byte for byte, and
 *  the new conversation only this prefill owed is released. Returns that draft, or null (nothing removed: no
 *  prefill, or the person changed the draft, which is then theirs). */
export function dropUntouchedPrefill(k: string): string | null {
  const p = prefills.get(k);
  if (!p) return null;
  prefills.delete(k);
  if (drafts.get(k) !== p.whole) return null;
  drafts.set(k, p.typed);
  if (!p.owedBefore || !p.typed.trim()) {
    fresh.delete(k);
    if (!p.owedBefore) p.release?.();
  }
  changed();
  return p.typed;
}
/** Every slot's untouched prefill taken out (the panel closed). */
export function dropUntouchedPrefills(): void { for (const k of [...prefills.keys()]) dropUntouchedPrefill(k); }
/** Checks whether this draft carries a fresh marker. A page's text asks it before anything else, while the chat of the words before it
 *  still stands: that one is noted for them (notePrefill). */
export function draftFresh(k: string): boolean {
  look(k);
  noteChat(k);
  typedBeside.set(k, beside.get(k));
  return fresh.has(k);
}
// Bumped each time a prefill marks a slot, so a start taken earlier never clears a later prefill's mark.
const markGen = new Map<string, number>();
/** Sets or clears the fresh marker for one draft. */
export function markDraftFresh(k: string, on: boolean): void {
  look(k);
  if (on) { fresh.add(k); markGen.set(k, (markGen.get(k) ?? 0) + 1); } else fresh.delete(k);
  keep(k);
}
const owedTo = new WeakMap<object, Set<string>>();
/** A new engine of slot `k`: a prefilled draft still owes it a new conversation. Once per engine and slot (the
 *  panel remounts on the same engine each time the dock opens; that engine already knows, and may since have made
 *  a newer conversation, e.g. Home's quick ask, which must not be reset). */
export function oweFreshForDraft(k: string, eng: SlotEngine): void {
  engines.set(k, eng);
  hearLeaving();
  let seen = owedTo.get(eng);
  if (!seen) { seen = new Set(); owedTo.set(eng, seen); }
  if (seen.has(k)) return;
  seen.add(k);
  look(k);
  backBeside(k, eng);
  if (!fresh.has(k) || !(drafts.get(k) ?? '').trim()) return;
  const owned = eng.owesFresh?.() ?? true;
  eng.wantFresh();
  // An untouched prefill that alone owed this: taking it out also releases this engine, unless the engine already
  // owed a new conversation of its own (kept). The earlier engine's release stays (harmless once it ended).
  const p = prefills.get(k);
  if (!p || p.owedBefore || drafts.get(k) !== p.whole || owned || !eng.releaseFresh) return;
  const before = p.release;
  prefills.set(k, { ...p, release: () => { before?.(); eng.releaseFresh?.(); } });
}
/** Keeps only `account`'s drafts; none when it is null (signing out). */
export function purgeDrafts(account: string | null): void {
  for (const k of [...drafts.keys()]) if (!account || !k.startsWith(account + '|')) drafts.delete(k);
  for (const k of [...fresh]) if (!account || !k.startsWith(account + '|')) fresh.delete(k);
  for (const k of [...prefills.keys()]) if (!account || !k.startsWith(account + '|')) prefills.delete(k);
  for (const k of [...waiting.keys()]) if (!account || !k.startsWith(account + '|')) waiting.delete(k);
  changed();
}
/** Tests only: what a reload of the tab leaves. */
export function reloadForTests(): void { waiting.clear(); drafts.clear(); fresh.clear(); prefills.clear(); looked.clear(); engines.clear(); beside.clear(); typedBeside.clear(); cameBack.clear(); }
/** How many drafts are held (tests). */
export function draftCount(): number { return drafts.size; }

onBump((reason) => { if (reason !== 'switch' && reason !== 'fallback') { looked.clear(); engines.clear(); beside.clear(); typedBeside.clear(); cameBack.clear(); waiting.clear(); drafts.clear(); fresh.clear(); prefills.clear(); changed(); } });

/** The outcome callback the panel gives a start taken on slot `k`. Once the start made its new conversation (sent, or
 *  maybe sent and shown), a prefilled draft kept for `k` belongs to it, as shown. Not sent: nothing new was made, so
 *  the draft still owes its own new conversation (also to the next engine, after a realm switch). */
export function startTellFor<O extends string>(k: string, told: (o: O) => void): (o: O) => void {
  // Only the draft as it was when the start was taken, and once: a prefill marked later (while the start was still
  // being watched, then an outcome or a realm switch) keeps owing its own new conversation.
  const gen = markGen.get(k) ?? 0;
  let done = false;
  return (o) => {
    if (o !== 'notSent' && !done && (markGen.get(k) ?? 0) === gen) markDraftFresh(k, false);
    if (o !== 'notSent') done = true;
    told(o);
  };
}
