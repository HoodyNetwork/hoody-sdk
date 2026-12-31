// The search's window before its contents: the same frame with a real field, drawn and typed into within the press itself. The
// contents (CommandPalette.tsx: a file to load, a hundred rows to draw) follow, and the window takes over the text, the caret and
// the keys pressed meanwhile (typedAhead.ts). The frame says nothing to a screen reader but its field.
import { startTransition, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Kbd } from '@kit/controls/Kbd';
import { IconButton, cx } from '@kit/controls/Button';
import { joinedTabs } from '@kit/controls/joined';
import { useTabAir } from '@kit/controls/tabAir';
import { Icon } from '@kit/icons';
import { useStrings } from '@kit/strings';
import { findWanted, onFindWanted } from '../../findWarm';
import { holdTyping, type HeldTyping } from '../../typedAhead';
import shell from '../../strings.en.json';
import strings from '../strings.en.json';
import { readFieldPlace, type FieldPlace } from '../fieldPlace';
import { SCOPES } from './find.pure';
import f from './frame.module.css';

let raise: ((onClose: () => void) => void) | null = null;
let up: HeldTyping | null = null;
let word: ((composing: boolean) => void) | null = null;

/** Draws the frame with the caret in its field, now. `onClose`: the person closed it before the window stood. */
export const raiseFind = (onClose: () => void): void => raise?.(onClose);
/** The typing the frame holds while it stands. */
export const findHeld = (): HeldTyping | null => up;
/** Closes the frame, the text in it included. False: it did not stand. */
export function dropFind(): boolean {
  const had = up;
  had?.drop();
  return had !== null;
}

/** Draws the window: `ready` is false while a word is being composed in the frame's field, since moving the caret would break it. */
export function FindReady({ isOpen, children }: { isOpen: boolean; children: (ready: boolean) => ReactNode }) {
  const [composing, setComposing] = useState(false);
  useLayoutEffect(() => {
    const mine = (on: boolean) => (on ? setComposing(true) : startTransition(() => setComposing(false)));
    word = mine;
    return () => { if (word === mine) word = null; };
  }, []);
  const shown = isOpen && !composing;
  // The window's field takes the focus by itself. Where a browser did not give it, the frame would stay in front.
  useEffect(() => {
    if (!shown) return undefined;
    const id = requestAnimationFrame(() => { if (up) document.querySelector<HTMLElement>('[data-hub-find-window] input')?.focus(); });
    return () => cancelAnimationFrame(id);
  }, [shown]);
  return children(!composing);
}

/** As the keys are marked, in every language. */
const KEY = { up: '↑', down: '↓', tab: 'Tab', enter: 'Enter', esc: 'Esc' } as const;

/** The foot, for the frame and the window alike. */
export function FindGuide() {
  const t = useStrings(strings);
  return <div className={f.guide} aria-hidden="true">
    <span><Kbd>{KEY.up}</Kbd><Kbd>{KEY.down}</Kbd>{t('find.k.move')}</span>
    <span><Kbd>{KEY.tab}</Kbd>{t('find.k.scope')}</span>
    <span><Kbd>{KEY.enter}</Kbd>{t('find.k.open')}</span>
    <span><Kbd>{KEY.esc}</Kbd>{t('find.k.close')}</span>
  </div>;
}

export function FindFrame() {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const [close, setClose] = useState<{ on: () => void } | null>(null);
  // Where the field of the bar stands: the frame grows out of it, as the window does.
  const [place, setPlace] = useState<FieldPlace>();
  const field = useRef<HTMLDivElement>(null);
  const label = t('field.search');
  useLayoutEffect(() => {
    const mine = (onClose: () => void) => {
      if (up) return;
      // Read before anything is drawn: the page is laid out already, so it costs nothing in the press.
      const at = readFieldPlace();
      flushSync(() => { setPlace(at); setClose({ on: onClose }); });
      if (!field.current) return;
      up = holdTyping(label, { into: field.current, look: f.input, word: (on) => word?.(on), gone: () => { up = null; setClose(null); } });
    };
    raise = mine;
    return () => { if (raise === mine) raise = null; };
  }, [label]);
  useEffect(() => () => { up?.drop(); }, []);
  const end = () => { dropFind(); close?.on(); };
  useEffect(() => {
    if (!close) return undefined;
    const onKey = (e: KeyboardEvent) => {
      // Escape inside a word being composed ends that word, not the window.
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      dropFind();
      close.on();
    };
    const onSize = () => setPlace(readFieldPlace());
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onSize);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onSize);
    };
  }, [close]);
  // Made ready with the window, and out of sight rather than gone while it does not stand: an element that comes to or goes from the
  // body makes the browser style the whole page again, in the very moment the window is drawn.
  const ready = useSyncExternalStore(onFindWanted, findWanted);
  const [made, setMade] = useState(false);
  if (close && !made) setMade(true);
  const stands = !!close || made || ready;
  // As much room between the words as the window gives them, or they would move when it comes.
  const scopes = useRef<HTMLDivElement>(null);
  useTabAir(scopes, stands);
  if (!stands) return null;
  // React Aria's top layer: a window that is open below neither takes the focus back nor closes for a press here.
  return createPortal(
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- a press beside the window closes it; Escape and the button do so by key
    <div className={f.overlay} style={{ ...place, visibility: close ? undefined : 'hidden' }} data-hub-find-frame={close ? '' : undefined} data-react-aria-top-layer="" onPointerDown={(e) => {
      // A press inside keeps the caret in the field; one beside the window closes it.
      if (e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      if (e.target === e.currentTarget) end();
    }} onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); }}>
      <div className={f.window}><div className={f.find}>
        <div className={f.field}>
          <Icon name="search" />
          <div ref={field} className={f.slot} />
          <span className={f.close}><IconButton icon="x" label={h('palette.close')} onPress={end} /></span>
        </div>
        <div ref={scopes} className={cx(joinedTabs.row, f.scopes)} aria-hidden="true">{SCOPES.map((x) => <span key={x} className={cx(joinedTabs.tab, f.scope)} data-selected={x === 'all' ? '' : undefined}>{t(`find.scope.${x}`)}</span>)}</div>
        <div className={f.rest} />
        <FindGuide />
      </div></div>
    </div>,
    document.body,
  );
}
