// One note, shown inside the Hub: the Notes program's own page for it in a frame (the Hub reads no note body). The frame is
// the same sandbox the Board gives a program tile. It says when it is slow to answer and always offers the new-tab link.
// It may read this device's clipboard only on a computer of the signed-in account's own project (`own`, NoteDetail):
// another account's project, or ownership not known, gets the same list without clipboard-read. While `own` is still
// being read (null) no frame is drawn, only the loading skeleton; a change of `own` is a new frame (an allow list counts
// only when the frame loads).
import { Link, ProgramDoor, Row, RowNote, Skeleton, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import strings from '../strings.en.json';
import s from './parts.module.css';

const ALLOW = 'clipboard-read; clipboard-write; fullscreen; autoplay';
const ALLOW_SHARED = 'clipboard-write; fullscreen; autoplay';
/** The frame's allow list: clipboard-read only on the account's own computer (`own` exactly true). */
const noteFrameAllow = (own: boolean | null | undefined): string => (own === true ? ALLOW : ALLOW_SHARED);
const SANDBOX = 'allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads';
const SLOW_MS = 20_000;

/** `own`: the note's computer is in the signed-in account's own project (true), is not or is not known (false, the
 *  default), or is still being read (null: no frame yet).
 *  `focus`: move the keyboard into the frame once, when it has loaded (a note made just now is there to be typed in),
 *  unless the person did anything meanwhile: a press or a key anywhere, from the moment the frame appears, ends it
 *  (they are somewhere else by choice; focus the closed dialog gives back on its own is not their move). The Hub
 *  cannot reach inside the frame: where the caret lands is the Notes program's own choice. No browser global is read:
 *  the page is reached through the box's own element, so where there is none (the terminal) nothing listens or moves. */
export function NoteFrame({ src, title, tabUrl, focus = false, own = false }: { src: string; title: string; tabUrl: string; focus?: boolean; own?: boolean | null }) {
  const t = useStrings(strings);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  /** The computer asks for a login the Hub does not have: Sign in stands in the frame's place (kit ProgramDoor). */
  const [asks, setAsks] = useState(false);
  const wantFocus = useRef(focus);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const page = box.current?.ownerDocument;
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
  }, []);
  const takeFocus = (frame: HTMLIFrameElement) => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    frame.focus();
  };
  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    if (asks) return;
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(id);
  }, [src, asks]);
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
        <ProgramDoor href={src} onAsks={setAsks}>
          <iframe key={`${src}#${own ? 'own' : 'other'}`} className={s.frame} src={src} title={t('note.frame', { title })} allow={noteFrameAllow(own)} sandbox={SANDBOX} referrerPolicy="origin" onLoad={(e) => { setLoaded(true); takeFocus(e.currentTarget); }} />
        </ProgramDoor>
      )}
    </div>
  );
}
