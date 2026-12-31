// The "@" of one message box: which token the caret is in, what the list shows for it, the keys, and what a pick writes. The box keeps the
// text, its field and the sending; the host says what there is (MentionHost). One hook for the browser box and the terminal one.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStrings } from '../strings';
import { mentionList, type MentionEntry, type MentionList, type MentionWorld } from './mention.list';
import { mentionDistinct, mentionErased, mentionMayFollow, mentionPicked, mentionRemoved, mentionsIn, mentionTokenAt, mentionWritten, type Mention, type Mentioned } from './mention.pure';
import strings from './strings.en.json';

/** What a message box needs from its page for "@". */
export interface MentionHost extends MentionWorld {
  /** What the list is open at, null when it is closed: the host reads what that needs, and nothing before. Keeps one identity. */
  want: (query: string | null) => void;
  /** The mentions picked for this draft, by their text. The host keeps them as long as the draft. */
  known: ReadonlyMap<string, Mention>;
  /** Picked for this draft, and not in the realm the chat is to have now: the agent gets their words only. Absent: none, or not known yet. */
  lost?: ReadonlyMap<string, Mention>;
  /** The same, while it could not be checked: the computers are not read, or not all of them. Never together with `lost`. */
  unchecked?: ReadonlyMap<string, Mention>;
  onPicked: (text: string, mention: Mention) => void;
}

/** The box's line about picks that stand in the draft and fall out with the realm chosen now; null for none. */
export function useMentionLost(host: MentionHost | null | undefined, draft: string): { key: string; text: string; warn: true; status: true } | null {
  const t = useStrings(strings);
  const sure = !host?.unchecked?.size;
  const from = sure ? host?.lost : host.unchecked;
  const out = from?.size ? mentionsIn(draft, from) : [];
  if (out.length === 0) return null;
  const text = out.length === 1 ? t(sure ? 'lost' : 'unchecked', { what: out[0]!.text }) : t(sure ? 'lost.more' : 'unchecked.more', { n: out.length });
  return { key: 'mention-lost', text, warn: true, status: true };
}

export interface MentionBox {
  shown: boolean;
  id: string;
  list: MentionList;
  active: number;
  /** The mentions that stand in the draft. */
  chips: readonly Mentioned[];
  /** `byKey`: the person went there with a key (Enter may then press the row's way out). */
  setActive: (index: number, byKey?: boolean) => void;
  pick: (index: number) => void;
  back: () => void;
  remove: (m: Mentioned) => void;
  /** The field's caret after a change or a move. */
  onCaret: (text: string, at: number) => void;
  /** true: the key was the list's (or took a whole mention away), and the box does nothing more with it. */
  onKey: (key: MentionKey) => boolean;
  /** Writes an "@" at the caret and opens the list: the add menu's row. */
  start: () => void;
  /** The field was left: the list closes until its "@" is typed again. */
  close: () => void;
}
export interface MentionKey {
  key: string;
  shift: boolean;
  /** Alt, Ctrl or Meta is held. */
  mod: boolean;
  /** The field has a selection, not only a caret. */
  selection: boolean;
}

const EMPTY: MentionList = { trail: [], entries: [], note: null, busy: false, back: null };
const NONE: ReadonlyMap<string, Mention> = new Map();
const NO_CHIPS: readonly Mentioned[] = [];
const FIRST = { index: 0, key: null, chosen: false, moved: false };
const SEARCH_WAIT_MS = 1500;

export function useMentionBox({ host, draft, setDraft, blocked, field }: {
  host: MentionHost | null | undefined;
  draft: string;
  setDraft: (next: string) => void;
  /** Another list of the box is open. */
  blocked: boolean;
  /** Focus and caret of the field; `caret`: where it stands now, null when the field is not there. */
  field: { focus: () => void; caretTo: (at: number) => void; caret: () => number | null };
}): MentionBox {
  const t = useStrings(strings);
  const id = useId();
  const [caret, setCaret] = useState(0);
  const [shut, setShut] = useState<number | null>(null);
  /** Where the "@" stands that the person is writing on. */
  const [going, setGoing] = useState<number | null>(null);
  /** The marked row, by its key: rows that arrive later never put another thing under the mark. `chosen`: the arrows went to it.
   *  `moved`: the person put the mark there. After a bare "@" nothing is meant yet, so an unmoved mark is on the first row. */
  const [marked, setMarked] = useState<{ index: number; key: string | null; chosen: boolean; moved: boolean }>(FIRST);
  /** The person left the box: text that comes into it from outside opens no list there. */
  const [left, setLeft] = useState(false);
  const pending = useRef<number | null>(null);
  const known = host?.known ?? NONE;
  const token = host && !blocked ? mentionTokenAt(draft, Math.min(caret, draft.length), known.keys()) : null;
  // Right behind a finished mention the list is open only while the person is still on the way with it (typing, a folder opened): a caret
  // that comes back there opens nothing, so Enter sends and Backspace takes the mention whole.
  const shown = token !== null && !left && token.start !== shut && (!token.finished || token.start === going);
  const query = shown ? token.query : null;
  const want = host?.want;
  useEffect(() => { want?.(query); }, [want, query]);
  useEffect(() => () => { want?.(null); }, [want]);
  const list = useMemo(() => (host && query !== null ? mentionList(query, host, t) : EMPTY), [host, query, t]);
  const { entries } = list;
  // A search with nothing found yet: Enter waits for it this long after the last letter, then the message goes as it is written.
  const searching = list.busy && entries.length === 0 && list.trail.length === 0 ? query : null;
  const [waitedFor, setWaitedFor] = useState<string | null>(null);
  useEffect(() => {
    setWaitedFor(null);
    if (searching === null) return undefined;
    const timer = setTimeout(() => setWaitedFor(searching), SEARCH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [searching]);
  const waited = searching !== null && waitedFor === searching;
  // One thing can stand under two headings: the row itself first, then any with its key.
  const found = marked.key === null || (query === '' && !marked.moved) ? -1 : entries[marked.index]?.key === marked.key ? marked.index : entries.findIndex((e) => e.key === marked.key);
  const at = Math.max(found, 0);
  const chosen = found >= 0 && marked.chosen;
  const atKey = entries[at]?.key ?? null;
  useLayoutEffect(() => { setMarked((was) => (was.index === at && was.key === atKey && was.chosen === chosen ? was : { index: at, key: atKey, chosen, moved: was.moved })); }, [at, atKey, chosen]);
  const mark = (index: number, byKey = false) => setMarked({ index, key: entries[index]?.key ?? null, chosen: byKey, moved: true });
  const chips = useMemo(() => (known.size === 0 ? NO_CHIPS : mentionsIn(draft, known)), [draft, known]);

  // The caret goes where a pick put it, in the commit that writes the pick.
  const { focus, caretTo, caret: caretNow } = field;
  useLayoutEffect(() => {
    const to = pending.current;
    if (to === null) return;
    pending.current = null;
    caretTo(to);
  });
  const write = useCallback((next: { draft: string; caret: number }) => {
    pending.current = next.caret;
    setCaret(next.caret);
    setMarked(FIRST);
    setDraft(next.draft);
    focus();
  }, [setDraft, focus]);

  const take = (e: MentionEntry | undefined) => {
    if (!e || !token || !host || e.off || e.body === undefined) return;
    const open = e.opens === true;
    let body = e.body;
    if (!open && e.mention) {
      // Another thing may stand in the draft under the same words: this one gets words of its own.
      const others = mentionsIn(`${draft.slice(0, token.start)} ${draft.slice(token.end)}`, host.known);
      body = mentionDistinct(body, e.mention, new Map(others.map((m) => [m.text, m])));
      host.onPicked(mentionWritten(body).text, e.mention);
    }
    setShut(open ? null : token.start);
    setGoing(open ? token.start : null);
    write(mentionPicked(draft, token, body, open));
  };
  const back = () => {
    if (!token || list.back === null) return;
    setGoing(token.start);
    write(mentionPicked(draft, token, list.back, true));
  };

  const onKey = (k: MentionKey): boolean => {
    if (k.key === 'Backspace' && !k.mod && !k.selection) {
      // One step back while nothing is typed after the last "/" or ":"; a finished mention goes whole.
      if (shown && token?.atEnd && list.back !== null && /[/:]$/u.test(token.query)) { back(); return true; }
      const less = shown ? null : mentionErased(draft, caret, new Set(known.keys()));
      if (less) { write(less); return true; }
      return false;
    }
    if (!shown || !token) return false;
    if (k.key === 'Escape') { setShut(token.start); return true; }
    if (k.shift || k.mod) return false;
    const n = list.entries.length;
    // While the rows are on their way Enter waits for them: it never sends a half-typed "@". A search does not wait for a silent computer.
    if (n === 0) return k.key === 'Enter' && list.busy && !waited;
    if (k.key === 'ArrowDown') { mark((at + 1) % n, true); return true; }
    if (k.key === 'ArrowUp') { mark((at + n - 1) % n, true); return true; }
    // A row that can't be used takes the key too. Its way out is pressed only on a row the arrows went to: it may start a computer.
    if (k.key === 'Enter' || k.key === 'Tab') {
      const e = list.entries[at];
      if (e?.off) { if (k.key === 'Enter' && chosen && e.off.way && !e.off.way.busy) e.off.way.onPress(); } else take(e);
      return true;
    }
    return false;
  };

  return {
    // Another level has other row ids: a screen reader says its first row, too.
    shown, id: `${id}-${list.trail.length}`, list, active: at, chips, setActive: mark, back, onKey,
    pick: (i) => take(list.entries[i]),
    remove: (m) => write(mentionRemoved(draft, Math.min(caret, draft.length), m.text, known.keys())),
    onCaret: (text, to) => {
      // The selection event of the key that picked reads the field before the pick is drawn: the pick's caret stands.
      if (pending.current !== null) return;
      setCaret(to);
      setLeft(false);
      const k = mentionTokenAt(text, to, known.keys());
      if (k?.query !== token?.query) setMarked(FIRST);
      if (shut !== null && k?.start !== shut) setShut(null);
      if (!k) setGoing(null);
      // Only a change of the text is on the way somewhere: a caret that passes through a finished mention is not.
      else if (!k.finished) { if (text !== draft) setGoing(k.start); }
      else if (k.start !== going) setGoing(null);
    },
    close: () => { setLeft(true); if (token) setShut(token.start); },
    start: () => {
      const to = Math.min(caretNow() ?? draft.length, draft.length);
      const gap = mentionMayFollow(draft[to - 1]) ? '' : ' ';
      const after = draft.slice(to);
      setShut(null);
      setLeft(false);
      write({ draft: `${draft.slice(0, to)}${gap}@${after === '' || /^\s/u.test(after) ? '' : ' '}${after}`, caret: to + gap.length + 1 });
    },
  };
}
