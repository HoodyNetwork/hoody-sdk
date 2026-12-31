// One program frame: the iframe, its load state, and the window it may receive
// parent keys from.
//
// Contract, in plain words:
//   - Attributes are fixed: allow = clipboard-read, clipboard-write, fullscreen, microphone, autoplay; sandbox = the
//     stage's tokens + allow-pointer-lock; title names the program and computer. src is the tile's built address,
//     never with a token.
//   - clipboard-read only with `clipboardRead` (FRAME_ALLOW): a program of a computer in the signed-in account's own
//     project. Any other program frame (a computer in a project another account shares, or ownership not known) gets
//     FRAME_ALLOW_SHARED, the same list without clipboard-read: that account controls what the frame shows, which must
//     never read this device's clipboard. Absent means false. A frame's allow list counts only when it loads, so a
//     caller whose grant changes draws a new frame (its key).
//   - A foreign frame gets only fullscreen and autoplay (FRAME_ALLOW_FOREIGN: no clipboard read or write, no microphone) and is
//     never registered for parent keys: a web address the person typed, and a port or script of their computer.
//     Whatever listens on a port is a page, not a Hoody program: a page an agent started, or one
//     it fetched, may be hostile, and nothing on a port sends parent keys.
//   - onState reports 'loading' at mount, 'loaded' on the load event, and 'slow' when no load event came in 20 s.
//     A Board kept loaded (useKeepPage) stops this effect while hidden and runs it again when shown: a frame that
//     already loaded its src, before or while hidden, reports 'loaded' at once, never 'loading' or a false 'slow'.
//     What the frame last finished loading is noted on the frame itself, not by an effect: a load
//     listener notes its src, and a change of its src (even while hidden) forgets it until that src loads. So a new
//     src that loads behind another page counts too, and one still loading reads 'loading' on return.
//   - register(win, origin) hands the Board the frame's window and its address's origin, the only pair a
//     hoody-parent-key message is accepted from. It is withdrawn on unmount, and while a kept Board is hidden.
//   - Only the active tile's frame is in the tab order (tabIndex 0); the others are -1.
//   - A page frame (a web address, an HTTP port or a script: a document, not a Hoody program) gets the ground a browser
//     tab gives a page: light color-scheme over the system Canvas. A document that sets no colours (a JSON or text
//     answer the browser renders) has a transparent canvas and default black text, so over the dark program ground it
//     would be dark on dark. Program frames keep the program ground.
import { noteComputerOpened } from '@core';
import { ProgramDoor } from '@kit';
// reason: only the kit's look folder hands out the colors a framed program takes; Notes reads them from there too.
import { useFrameLook } from '@kit/look';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { useHubScheme } from './scheme';
import s from './board.module.css';

export const FRAME_ALLOW = 'clipboard-read; clipboard-write; fullscreen; microphone; autoplay';
export const FRAME_ALLOW_SHARED = 'clipboard-write; fullscreen; microphone; autoplay';
export const FRAME_ALLOW_FOREIGN = 'fullscreen; autoplay';
export const FRAME_SANDBOX = 'allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-pointer-lock';
export const SLOW_MS = 20_000;

export type FrameState = 'loading' | 'loaded' | 'slow';

export interface FrameProps {
  src: string;
  title: string;
  inTabOrder: boolean;
  onState: (s: FrameState) => void;
  register: (win: Window | null, origin: string) => void;
  /** A web address, port or script tile: the narrower allow list and no parent-key registration. */
  foreign?: boolean;
  /** A document rather than a Hoody program (web, port, script tile): the browser-tab ground. */
  page?: boolean;
  /** The frame's computer is in the signed-in account's own project: the program may read this device's clipboard
   *  (FRAME_ALLOW). Absent or false: FRAME_ALLOW_SHARED. A foreign frame never reads it, whatever this says. */
  clipboardRead?: boolean;
}

export interface FrameHandle {
  focus(): void;
  /** The element focus inside counts as inside the tile: the iframe, or a conversation tile's native body. */
  element(): HTMLElement | null;
}

const originOf = (u: string): string => {
  try { return new URL(u).origin; } catch { return ''; }
};

const hearsScheme = (u: string): boolean => {
  try { const q = new URL(u).searchParams; return q.has('embedderOrigin') && !q.has('colorScheme'); } catch { return false; }
};

/** The frame, once the browser can open its address (kit ProgramDoor). */
export const Frame = forwardRef<FrameHandle, FrameProps>(function Frame(p, ref) {
  return (
    <ProgramDoor href={p.src} onAsks={(asks) => p.onState(asks ? 'loaded' : 'loading')}>
      <FrameBody {...p} ref={ref} />
    </ProgramDoor>
  );
});

const FrameBody = forwardRef<FrameHandle, FrameProps>(function FrameBody({ src, title, inTabOrder, onState, register, foreign = false, page = false, clipboardRead = false }, ref) {
  const el = useRef<HTMLIFrameElement>(null);
  const cb = useRef({ onState, register });
  cb.current = { onState, register };
  useImperativeHandle(ref, () => ({ focus: () => el.current?.focus(), element: () => el.current }), []);
  // The src this frame node last finished loading (null: none, or its src changed since): watched on the node, so a
  // hide (effects stopped) misses nothing. Set up once per node.
  const seen = useRef<{ node: HTMLIFrameElement | null; loaded: string | null } | null>(null);

  useEffect(() => {
    const node = el.current;
    if (!seen.current || seen.current.node !== node) {
      const r: { node: HTMLIFrameElement | null; loaded: string | null } = { node, loaded: null };
      if (node) {
        node.addEventListener('load', () => { r.loaded = node.getAttribute('src'); });
        // Observed before its next load: setting src starts a new load, so what loaded before no longer counts.
        new MutationObserver(() => { r.loaded = null; }).observe(node, { attributes: true, attributeFilter: ['src'] });
      }
      seen.current = r;
    }
    const back = seen.current.loaded === src;
    if (!back) cb.current.onState('loading');
    const timer = back ? undefined : setTimeout(() => cb.current.onState('slow'), SLOW_MS);
    const origin = foreign ? '' : originOf(src);
    const win = () => (foreign ? null : node?.contentWindow ?? null);
    cb.current.register(win(), origin);
    if (back) cb.current.onState('loaded');
    const loaded = () => {
      clearTimeout(timer);
      // A navigation inside the frame keeps the same window; the origin stays the address's own.
      cb.current.register(win(), origin);
      cb.current.onState('loaded');
      if (!foreign) noteComputerOpened(src); // Home's Start here: a program of a computer is on screen
    };
    node?.addEventListener('load', loaded);
    return () => {
      clearTimeout(timer);
      node?.removeEventListener('load', loaded);
      cb.current.register(null, '');
    };
  }, [src, foreign]);

  // Files and SQLite take the Hub's light or dark by message (their address names this page as the one they may hear:
  // embedderOrigin), so a change never loads them again. A scheme the person set for the tile stands in the address and stays.
  const scheme = useHubScheme();
  const look = useFrameLook();
  useEffect(() => {
    const node = el.current;
    if (foreign || !node || !hearsScheme(src)) return;
    const tell = () => node.contentWindow?.postMessage({ type: 'hoody-theme-update', colorScheme: scheme, look }, originOf(src));
    if (seen.current?.loaded === src) tell();
    node.addEventListener('load', tell);
    return () => node.removeEventListener('load', tell);
  }, [src, foreign, scheme, look]);

  // Only the active tile's frame is a tab stop: tabIndex on the iframe is that rule, not a widget.
  // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
  return <iframe ref={el} className={page ? `${s.frame} ${s.framePage}` : s.frame} src={src} title={title} allow={foreign ? FRAME_ALLOW_FOREIGN : clipboardRead === true ? FRAME_ALLOW : FRAME_ALLOW_SHARED} sandbox={FRAME_SANDBOX} tabIndex={inTabOrder ? 0 : -1} referrerPolicy="origin" />;
});
