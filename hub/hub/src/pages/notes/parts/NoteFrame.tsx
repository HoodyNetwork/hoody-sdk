// One note, shown inside the Hub: the Notes program's own page for it in a frame (the Hub reads no note body). The frame is
// the same sandbox the Board gives a program tile. It says when it is slow to answer and always offers the new-tab link.
// It may read this device's clipboard only on a computer of the signed-in account's own project (`own`, NoteDetail):
// another account's project, or ownership not known, gets the same list without clipboard-read. While `own` is still
// being read (null) no frame is drawn, only the loading skeleton; a change of `own` is a new frame (an allow list counts
// only when the frame loads).
import { Link, ProgramDoor, Row, RowNote, Skeleton, showToast, useStrings } from '@kit';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fixtureModeActive } from '@core';
import { fixturePageOf } from '../fixtureApiSeam';
import strings from '../strings.en.json';
import { readFrameLook, withFrameLook } from '@kit/look';
import { readHubScheme, useHubScheme } from './scheme';
import { originOf, useNoteHead, type NoteDoor, type NoteHead } from './noteHead';
import s from './parts.module.css';

const ALLOW = 'clipboard-read; clipboard-write; fullscreen; autoplay';
const ALLOW_SHARED = 'clipboard-write; fullscreen; autoplay';
/** The frame's allow list: clipboard-read only on the account's own computer (`own` exactly true). */
const noteFrameAllow = (own: boolean | null | undefined): string => (own === true ? ALLOW : ALLOW_SHARED);
const SANDBOX = 'allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads';
const SLOW_MS = 20_000;
/** A Notes that shares its head says so while it starts. One that has loaded and said nothing for this long is an older one, and stays
 *  known as such until the page is loaded again, so its next note stands right at once. */
const SILENT_MS = 3_000;
const older = new Set<string>();

/** `own`: the note's computer is in the signed-in account's own project (true), is not or is not known (false, the
 *  default), or is still being read (null: no frame yet).
 *  `focus`: move the keyboard into the frame once, when it has loaded or, in a frame that stands already, when Notes says
 *  that it shows this note (a note made just now is there to be typed in),
 *  unless the person did anything meanwhile: a press or a key anywhere, from the moment the frame appears, ends it
 *  (they are somewhere else by choice; focus the closed dialog gives back on its own is not their move). The Hub
 *  cannot reach inside the frame: where the caret lands is the Notes program's own choice. No browser global is read:
 *  the page is reached through the box's own element, so where there is none (the terminal) nothing listens or moves. */
export interface NoteFrameProps {
  src: string;
  title: string;
  tabUrl: string;
  focus?: boolean;
  own?: boolean | null;
  /** The note's id: another one of the same Notes is shown in the frame that stands, where that Notes can (noteHead.ts). */
  nodeId?: string;
  /** What Notes says it can open for the note in the frame, and the way to open it; null while it has said nothing. */
  onHead?: (head: NoteHead | null, open: (door: NoteDoor) => void) => void;
  /** Nothing of Notes stands here: a login is asked for in its place, or it is slow and has not loaded yet. */
  onBare?: (bare: boolean) => void;
  /** The note has loaded and its Notes has not said that it shares its head: an older one, with a bar of its own. */
  onSilent?: (silent: boolean) => void;
  /** The person followed a link inside the frame to another note. */
  onMoved?: (nodeId: string) => void;
}

export function NoteFrame({ src: wanted, title, tabUrl, focus = false, own = false, nodeId, onHead, onBare, onSilent, onMoved }: NoteFrameProps) {
  const t = useStrings(strings);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  /** The computer asks for a login the Hub does not have: Sign in stands in the frame's place (kit ProgramDoor). */
  const [asks, setAsks] = useState(false);
  const wantFocus = useRef(focus);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState(wanted);
  // The look the frame opens with stands in its address. The address then stays: another one would load the note again.
  const dressed = () => withFrameLook(wanted, readFrameLook(), readHubScheme());
  const [address, setAddress] = useState(dressed);
  const sample = __HUB_FIXTURES__ && fixtureModeActive() ? fixturePageOf() : null;
  const dark = useHubScheme() === 'dark';
  useEffect(() => { if (sample && loaded && frame.current) sample.dress(frame.current, dark); }, [sample, loaded, dark, title]);
  const { head, open, show, reset } = useNoteHead(frame, src, sample !== null, () => showToast({ title: t('note.silent'), body: t('note.silentWhat'), tone: 'error' }));
  // Another note: shown in the warm frame when its Notes can do that, else the frame loads the note's own address.
  const asked = useRef<string | null>(null);
  const shown = useRef(head);
  shown.current = head;
  // `src` is the note the frame was opened with, not the one it shows: only `placed`, the last one the page chose, says that nothing changed.
  const placed = useRef(nodeId);
  const [load, setLoad] = useState(0);
  useEffect(() => {
    if (wanted === src && placed.current === nodeId) return;
    placed.current = nodeId;
    if (nodeId && (asked.current ?? shown.current?.nodeId) === nodeId) return;
    if (nodeId && originOf(wanted) === originOf(src) && show(nodeId)) { asked.current = nodeId; return; }
    asked.current = null;
    reset();
    setSrc(wanted);
    setLoad((n) => n + 1);
    setAddress(dressed());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- acts on a new wanted note only
  }, [wanted, nodeId]);
  const told = useRef({ onHead, onMoved });
  told.current = { onHead, onMoved };
  useEffect(() => { told.current.onHead?.(head, open); }, [head, open]);
  useEffect(() => {
    const at = head?.nodeId;
    if (!at || head.kind === null || head.overtaken) return;
    if (asked.current !== null) {
      if (at !== asked.current) return;
      asked.current = null;
      if (frame.current && takeFocus(frame.current)) show(at, true);
      return;
    }
    if (nodeId && at !== nodeId && head.kind === 'page') told.current.onMoved?.(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new head only; the page's own choice goes the other way
  }, [head]);
  // A note made while another one stands here comes into the same frame: it is armed anew, once for each note.
  const armed = useRef<string | null | undefined>(null);
  useEffect(() => {
    const page = box.current?.ownerDocument;
    if (!focus) wantFocus.current = false;
    else if (armed.current !== nodeId) { armed.current = nodeId; wantFocus.current = true; }
    // No page to watch the person on: nothing moves the focus on its own.
    if (!page) wantFocus.current = false;
    if (!wantFocus.current || !page) return;
    const off = () => { wantFocus.current = false; };
    page.addEventListener('pointerdown', off, true);
    page.addEventListener('keydown', off, true);
    return () => {
      page.removeEventListener('pointerdown', off, true);
      page.removeEventListener('keydown', off, true);
    };
  }, [focus, nodeId]);
  const takeFocus = (frame: HTMLIFrameElement): boolean => {
    if (!wantFocus.current) return false;
    wantFocus.current = false;
    frame.focus();
    return true;
  };
  // Firefox: when Notes takes the focus by itself while a title of the Hub has it, the title hears no blur and the frame is only half in:
  // it has no cursor, and the first press into the text sets none. Then, and only then, the frame is focused anew from here; a frame that
  // took the focus whole keeps its cursor. And a title lets go of the focus as the mouse comes over the frame (a button, a menu entry or
  // a field keeps it).
  useEffect(() => {
    const page = box.current?.ownerDocument;
    if (!page) return;
    let held: Element | null = page.activeElement instanceof HTMLHeadingElement ? page.activeElement : null;
    const onFocus = (e: FocusEvent) => {
      if (e.target instanceof HTMLHeadingElement) { held = e.target; return; }
      const at = frame.current;
      if (!held || e.target !== page || !at || page.activeElement !== at) return;
      held = null;
      at.blur();
      at.focus();
    };
    const onBlur = (e: FocusEvent) => { if (e.target === held) held = null; };
    page.addEventListener('focus', onFocus, true);
    page.addEventListener('blur', onBlur, true);
    return () => {
      page.removeEventListener('focus', onFocus, true);
      page.removeEventListener('blur', onBlur, true);
    };
  }, []);
  const letGo = () => {
    const on = frame.current?.ownerDocument.activeElement;
    if (on instanceof HTMLHeadingElement) on.blur();
  };
  // Before the browser can go on: a frame that answers at once must not have its answer taken back afterwards.
  useLayoutEffect(() => {
    setLoaded(false);
    setSlow(false);
    if (asks) return;
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(id);
  }, [src, load, asks]);
  const bare = asks || (slow && !loaded);
  useEffect(() => { onBare?.(bare); }, [bare, onBare]);
  const answered = head !== null;
  useEffect(() => {
    const place = originOf(src) ?? src;
    if (answered) older.delete(place);
    onSilent?.(older.has(place));
    if (!loaded || answered) return;
    const id = setTimeout(() => { older.add(place); onSilent?.(true); }, SILENT_MS);
    return () => clearTimeout(id);
  }, [loaded, answered, src, onSilent]);
  return (
    <div ref={box} className={s.frameBox}>
      {!loaded && !asks && (
        <div className={s.frameWait}>
          <Skeleton rows={3} />
          {slow && (
            <Row gap={1} wrap align="center">
              <RowNote>{t('note.slow')}</RowNote>
              <Link href={tabUrl} variant="inline" iconEnd="external">
                {t('action.openNoteTab')}
              </Link>
            </Row>
          )}
        </div>
      )}
      {own === null ? null : (
        <ProgramDoor href={src} tabHref={tabUrl} onAsks={setAsks}>
          <iframe ref={frame} key={`${src}#${own ? 'own' : 'other'}#${load}`} className={s.frame} {...(sample === null ? { src: address } : { srcDoc: sample.page(title) })} title={t('note.frame', { title })} allow={noteFrameAllow(own)} sandbox={SANDBOX} referrerPolicy="origin" onPointerEnter={letGo} onLoad={(e) => { setLoaded(true); sample?.dress(e.currentTarget, dark); takeFocus(e.currentTarget); }} />
        </ProgramDoor>
      )}
    </div>
  );
}
