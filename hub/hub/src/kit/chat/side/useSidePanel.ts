// The panel's state, for any chat: the tab in front, its width, whether it fills the page, and whether it follows the one who works.
// Whether it is open is the page's own (its address or its state). The tab is kept for this browser tab, one for Bots and one for
// agents; the width on this device.
//
// Following: when a file is changed or a public address is named, that tab comes to the front of an open panel. A folded panel stays
// folded, a tab the person chose while it works stays until the next run, and the talk itself never moves.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hostEnv } from '@core';
import type { BesideNote, BesideWhat, SideThing } from '../../agent/linkHost';
import { usePaneWidth, type PaneRange } from '../../layouts/PaneSeparator';
import { lifeOf, VIEWS, type Life, type SideChat, type SideView } from './read.pure';

const KEY = 'hub.v3.chat.side';
interface Kept { view: SideView; follow: boolean }
const isView = (v: unknown): v is SideView => VIEWS.some((x) => x === v);
function kept(kind: SideChat['kind']): Kept {
  const first: SideView = kind === 'bot' ? 'about' : 'changes';
  try {
    const x = JSON.parse(hostEnv().session?.getItem(`${KEY}.${kind}`) ?? '{}') as Partial<Kept>;
    return { view: isView(x.view) ? x.view : first, follow: x.follow !== false };
  } catch { return { view: first, follow: true }; }
}

export const SIDE_MIN = 360;
/** The talk keeps at least this much beside the panel. */
export const TALK_MIN = 440;
/** Below this there is no room for both: the panel stands in the talk's place. */
export const SIDE_FILLS_BELOW = 840;

export interface SidePanelInput {
  chat: SideChat;
  /** The width of the box both stand in, in px; undefined while it is not measured. */
  room: number | undefined;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** A tab the address asks for, once. */
  asked?: string | undefined;
}

export interface Side {
  readonly open: boolean;
  readonly view: SideView;
  readonly follow: boolean;
  /** Tabs in which something new stands that the person has not seen. */
  readonly fresh: ReadonlySet<SideView>;
  /** It has the talk's place: too narrow for both, or the person asked for it. */
  readonly fills: boolean;
  readonly narrow: boolean;
  readonly full: boolean;
  readonly width: number;
  readonly range: PaneRange;
  readonly file: string;
  /** The line of `file` it was opened at (a path named with one), until another file is opened. */
  readonly line?: number | undefined;
  readonly url: string;
  /** The note opened from the talk, in the Preview's place until an address is opened. */
  readonly note?: BesideNote | undefined;
  readonly pick: (v: SideView) => void;
  readonly close: () => void;
  readonly setFollow: (on: boolean) => void;
  readonly setFull: (on: boolean) => void;
  readonly setWidth: (w: number) => void;
  readonly setFile: (path: string, line?: number) => void;
  readonly setUrl: (url: string) => void;
  /** Opens a path of its computer, an address or a note, named in the talk. */
  readonly show: (what: BesideWhat) => void;
  /** The file without a path that stands in Files, until a folder or another file is opened there. */
  readonly thing?: SideThing | undefined;
}

export function useSidePanel({ chat, room, open, onOpen, asked }: SidePanelInput): Side {
  const [x, setX] = useState<Kept>(() => { const k = kept(chat.kind); return isView(asked) ? { ...k, view: asked } : k; });
  const kind = chat.kind;
  const put = useCallback((y: Partial<Kept>) => setX((was) => {
    const next = { ...was, ...y };
    try { hostEnv().session?.setItem(`${KEY}.${kind}`, JSON.stringify(next)); } catch { /* not remembered */ }
    return next;
  }), [kind]);
  const [full, setFull] = useState(false);
  // What was opened belongs to its chat: another chat starts in its own folder, with its own address.
  const [at, setAt] = useState<{ chat: string; file: string; line?: number | undefined; url: string; note?: BesideNote | undefined; thing?: SideThing | undefined }>({ chat: chat.key, file: '', url: '' });
  const here: typeof at = at.chat === chat.key ? at : { chat: chat.key, file: '', url: '' };
  const setThing = useCallback((thing: SideThing) => setAt((a) => ({ ...(a.chat === chat.key ? a : { chat: chat.key, file: '', url: '' }), thing })), [chat.key]);
  const setNote = useCallback((note: BesideNote) => setAt((a) => ({ ...(a.chat === chat.key ? a : { file: '', url: '' }), chat: chat.key, note })), [chat.key]);
  const setFile = useCallback((file: string, line?: number) => setAt((a) => ({ chat: chat.key, url: a.chat === chat.key ? a.url : '', file, line, note: a.chat === chat.key ? a.note : undefined })), [chat.key]);
  const setUrl = useCallback((url: string) => setAt((a) => ({ chat: chat.key, file: a.chat === chat.key ? a.file : '', line: a.chat === chat.key ? a.line : undefined, thing: a.chat === chat.key ? a.thing : undefined, url })), [chat.key]);

  const all = room ?? 1200;
  const range = useMemo<PaneRange>(() => ({ min: SIDE_MIN, max: Math.max(SIDE_MIN, all - TALK_MIN), def: Math.max(SIDE_MIN, Math.min(all - TALK_MIN, 760, Math.round(all * 0.46))) }), [all]);
  // 0: never set by the person, so it follows the room.
  const [w, setWidth] = usePaneWidth('chat', kind === 'bot' ? 'side-bot' : 'side', { min: 0, max: 2400, def: 0 });
  const width = Math.min(range.max, Math.max(range.min, w || range.def));
  const narrow = room !== undefined && room < SIDE_FILLS_BELOW;

  const [fresh, setFresh] = useState<ReadonlySet<SideView>>(new Set());
  const seen = useRef<{ chat: string; life: Life } | null>(null);
  // A tab the person chose stays until the next run.
  const held = useRef(false);
  const now = useRef({ open, x, put });
  now.current = { open, x, put };
  const life = useMemo(() => lifeOf(chat), [chat]);
  const sig = VIEWS.map((v) => life[v]).join('.');
  const { key, working } = chat;
  useEffect(() => { if (working) held.current = false; }, [working]);
  useEffect(() => {
    const was = seen.current;
    seen.current = { chat: key, life };
    if (!was || was.chat !== key) { setFresh(new Set()); return; }
    // A chat still being read fills up at once: only what grows while it works is news.
    if (!working) return;
    const grew = VIEWS.filter((v) => life[v] > was.life[v]);
    if (!grew.length) return;
    const n = now.current;
    const to = grew.includes('preview') ? 'preview' : grew.includes('changes') ? 'changes' : null;
    if (to && n.open && n.x.follow && !held.current) { n.put({ view: to }); setFresh((f) => new Set([...f, ...grew].filter((v) => v !== to))); return; }
    setFresh((f) => new Set([...f, ...grew].filter((v) => !(n.open && v === n.x.view))));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sig` names what `life` holds
  }, [key, sig, working]);

  const pick = useCallback((view: SideView) => {
    held.current = true;
    put({ view });
    if (!now.current.open) onOpen(true);
    setFresh((f) => (f.has(view) ? new Set([...f].filter((y) => y !== view)) : f));
  }, [put, onOpen]);
  const close = useCallback(() => { setFull(false); onOpen(false); }, [onOpen]);
  const setFollow = useCallback((follow: boolean) => put({ follow }), [put]);
  const show = useCallback<Side['show']>((what) => {
    if ('note' in what) { setNote(what.note); pick('preview'); return; }
    if ('url' in what) { setUrl(what.url); pick('preview'); return; }
    if ('thing' in what) { setThing(what.thing); pick('files'); return; }
    setFile(what.folder ? `${what.path.replace(/\/+$/u, '')}/` : what.path, what.folder ? undefined : what.line);
    pick('files');
  }, [setFile, setUrl, setNote, setThing, pick]);
  return { open, ...x, fresh, fills: open && (narrow || full), narrow, full: full && !narrow, width, range, file: here.file, line: here.line, thing: here.thing, url: here.url, note: here.note, pick, close, setFollow, setFull, setWidth, setFile, setUrl, show };
}
