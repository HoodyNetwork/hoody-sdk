// ChatDrop: a file dropped anywhere on a conversation goes to its message box. While a file from outside is over the conversation, a
// calm layer on it says in one line what a drop does, how many files the browser tells of, and what fits; a box that takes
// none says why instead. The pointer goes through the layer, so nothing flickers under it. Which place it is: rooms.ts.
import { useCallback, useId, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../controls/Button';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import { addRoom, areaOf, onRooms, overOf, type Over } from './rooms';
import strings from './ChatDrop.strings.en.json';
import s from './ChatDrop.module.css';

export interface ChatDropProps {
  /** The message box: its place is found around it. */
  box: RefObject<HTMLElement | null>;
  /** The way in of the box's own add button. Absent: the box takes no files, and the layer says so. */
  onFiles?: (files: readonly File[]) => void;
  /** Why no file can be added now. The drop still reaches `onFiles`, whose host says it with what lifts it. */
  why?: string;
  /** The usual limits hold here (4 images, 3 text files): the layer names them. */
  hasUsualLimits: boolean;
}

export function ChatDrop({ box, onFiles, why, hasUsualLimits }: ChatDropProps) {
  const id = useId();
  const now = useRef(onFiles);
  // With the paint that shows a conversation: a drop never finds the box of the one before.
  useLayoutEffect(() => { now.current = onFiles; });
  useLayoutEffect(() => addRoom(id, {
    box: () => box.current,
    takes: () => now.current !== undefined,
    drop: (files) => { now.current?.(files); },
  }), [id, box]);
  const over = useSyncExternalStore(onRooms, useCallback(() => overOf(id), [id]));
  return over ? createPortal(<Layer box={box} over={over} isOff={!onFiles} why={why} hasUsualLimits={hasUsualLimits} />, document.body) : null;
}

/** For the eye only: nobody drags with a screen reader, and the files are read out where they then stand, in the message. */
function Layer({ box, over, isOff, why, hasUsualLimits }: { box: RefObject<HTMLElement | null>; over: Over; isOff: boolean; why?: string; hasUsualLimits: boolean }) {
  const t = useStrings(strings);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const put = () => {
      if (!ref.current || !box.current) return;
      const a = areaOf(box.current);
      Object.assign(ref.current.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
      ref.current.toggleAttribute('data-in-page', box.current.closest('main') !== null && !box.current.closest('[role="dialog"]'));
    };
    put();
    window.addEventListener('resize', put);
    return () => { window.removeEventListener('resize', put); };
  }, [box]);
  const no = isOff ? t('none') : why;
  return (
    <div ref={ref} className={s.layer} aria-hidden="true" data-chat-drop={no ? 'off' : 'on'}>
      <div className={cx(s.field, no !== undefined && s.off)}>
        <Icon name={no === undefined ? 'paperclip' : 'warn'} size="lg" />
        <span className={s.what}>{no ?? t('add')}</span>
        {no === undefined && over.count !== null && <span className={s.count}>{t(over.images ? 'images' : 'files', { count: over.count })}</span>}
        {no === undefined && hasUsualLimits && <span className={s.fits}>{t('fits')}</span>}
      </div>
    </div>
  );
}
