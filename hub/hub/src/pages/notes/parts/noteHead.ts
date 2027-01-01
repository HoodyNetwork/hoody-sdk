// The Hub's side of "one head for a note". With `head=outside` in its address
// the Notes program asks its frame's page who is there (hello). The Hub answers (host), and Notes then leaves its own head line out
// and says what it can open (head): Comments, Versions, Share and so on. An older Notes says nothing and keeps its own line.
// Host also says how the Hub looks (light or dark, and six colours with a corner size), again on every change while the note stays
// open; an older Notes passes over what it does not know.
// Only ids, door names, a count and the look cross the edge, only between this page and the frame's own window and origin.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useFrameLook } from '@kit/look';
import { useHubScheme } from './scheme';

const DOORS = ['back', 'comments', 'versions', 'share', 'export', 'settings'] as const;
export type NoteDoor = (typeof DOORS)[number];
export interface NoteHead {
  nodeId: string | null;
  kind: string | null;
  doors: readonly NoteDoor[];
  comments: number | null;
  canShow: boolean;
  /** Said before Notes had got the last note it was told to show: nobody followed a link to this one. */
  overtaken?: true;
}

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A head message as the page reads it; anything else is null. */
export function readHead(data: unknown): NoteHead | null {
  if (!obj(data) || data.type !== 'hoody.notes.head' || data.v !== 1) return null;
  const given: readonly unknown[] = Array.isArray(data.doors) ? data.doors : [];
  return {
    nodeId: typeof data.nodeId === 'string' ? data.nodeId : null,
    kind: typeof data.kind === 'string' ? data.kind : null,
    doors: DOORS.filter((d) => given.includes(d)),
    comments: typeof data.comments === 'number' && Number.isInteger(data.comments) && data.comments >= 0 ? data.comments : null,
    canShow: Array.isArray(data.can) && data.can.includes('show'),
  };
}

/** The embedded address that asks for no head line of its own. */
export const headOutside = (embed: string): string => `${embed}${embed.includes('?') ? '&' : '?'}head=outside`;

export const originOf = (address: string): string | null => {
  try {
    return new URL(address).origin;
  } catch {
    return null;
  }
};

export interface NoteHeadLink {
  head: NoteHead | null;
  open: (door: NoteDoor) => void;
  /** Opens another note in the same frame; false when this Notes cannot (an older one, or it has not answered yet).
   *  Notes keeps its cursor out of a note that is shown so. `cursor`: it puts it into the text; for the note that stands there
   *  already it does only that. */
  show: (nodeId: string, cursor?: boolean) => boolean;
  /** The frame loads another page: what the one before said is over. */
  reset: () => void;
}

const ANSWER_MS = 4_000;

/** `sameOrigin`: a sample page written into the frame (fixtures only) has this page's own origin.
 *  `onSilent`: something was to open and Notes did not answer, or cannot open it any more. */
export function useNoteHead(frame: RefObject<HTMLIFrameElement | null>, src: string, sameOrigin = false, onSilent?: () => void): NoteHeadLink {
  const scheme = useHubScheme();
  const look = useFrameLook();
  const [head, setHead] = useState<NoteHead | null>(null);
  const now = useRef(head);
  const set = useCallback((h: NoteHead | null) => { now.current = h; setHead(h); }, []);
  const origin = useCallback(
    () => (sameOrigin ? frame.current?.ownerDocument.defaultView?.location.origin ?? null : originOf(src)),
    [frame, src, sameOrigin],
  );
  const post = useCallback((message: Record<string, unknown>): boolean => {
    const to = origin();
    const win = frame.current?.contentWindow;
    if (!to || !win) return false;
    win.postMessage({ v: 1, ...message }, to);
    return true;
  }, [frame, origin]);
  const host = useRef({ type: 'hoody.notes.host', colorScheme: scheme, look });
  host.current = { type: 'hoody.notes.host', colorScheme: scheme, look };
  const greeted = useRef(false);
  // The notes Notes was told to show and has not named yet, in their order: it names each one at once, before it draws it.
  const unnamed = useRef<string[]>([]);
  const named = useRef<string | null>(null);
  const silent = useRef(onSilent);
  silent.current = onSilent;
  const waits = useRef<{ door: NoteDoor; end: ReturnType<typeof setTimeout> } | null>(null);
  const stopWaiting = useCallback(() => { if (waits.current) clearTimeout(waits.current.end); waits.current = null; }, []);
  // The page's own window, taken once from the box around the frame: the frame itself may be drawn later (ProgramDoor).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const page = window;
    const hear = (e: MessageEvent<unknown>) => {
      if (!frame.current || e.source !== frame.current.contentWindow || e.origin !== origin()) return;
      if (obj(e.data) && e.data.type === 'hoody.notes.hello') {
        greeted.current = true;
        unnamed.current = [];
        post(host.current);
        return;
      }
      const h = readHead(e.data);
      if (!h) return;
      // One named out of turn: those before it got no answer and are over. Not the note named last, which goes on saying its own.
      const at = h.nodeId === null ? -1 : unnamed.current.indexOf(h.nodeId);
      const answers = at === 0 || (at > 0 && h.nodeId !== named.current);
      if (answers) unnamed.current.splice(0, at + 1);
      if (answers || !unnamed.current.length) named.current = h.nodeId;
      set(unnamed.current.length ? { ...h, overtaken: true } : h);
      const door = waits.current?.door;
      if (door === undefined) return;
      stopWaiting();
      if (h.doors.includes(door)) post({ type: 'hoody.notes.open', nodeId: h.nodeId, door });
      else silent.current?.();
    };
    page.addEventListener('message', hear);
    return () => { page.removeEventListener('message', hear); stopWaiting(); };
  }, [frame, origin, post, set, stopWaiting]);
  useEffect(() => {
    if (greeted.current) post(host.current);
  }, [scheme, look, post]);
  const open = useCallback((door: NoteDoor) => {
    // What it opens stands inside the frame: the keyboard goes there with it.
    frame.current?.focus();
    const at = now.current;
    // Notes never says whether it opened something. Asked to show the note it shows already, it always answers with its head; only then
    // is the door asked for, and no answer is told to the person. Showing a note ends its way back, so with one the door goes out alone.
    if (at?.canShow && at.nodeId !== null && door !== 'back' && !at.doors.includes('back')) {
      stopWaiting();
      waits.current = { door, end: setTimeout(() => { waits.current = null; silent.current?.(); }, ANSWER_MS) };
      if (post({ type: 'hoody.notes.show', nodeId: at.nodeId })) return;
      stopWaiting();
      silent.current?.();
      return;
    }
    if (!post({ type: 'hoody.notes.open', nodeId: at?.nodeId ?? null, door })) silent.current?.();
  }, [frame, post, stopWaiting]);
  const show = useCallback((nodeId: string, cursor = false) => {
    if (now.current?.canShow !== true || !post({ type: 'hoody.notes.show', nodeId, ...(cursor ? { focus: true } : {}) })) return false;
    // With the cursor it is the note that stands there: nothing new is waited for.
    if (!cursor) unnamed.current.push(nodeId);
    return true;
  }, [post]);
  const reset = useCallback(() => { greeted.current = false; unnamed.current = []; stopWaiting(); set(null); }, [set, stopWaiting]);
  return { head, open, show, reset };
}
