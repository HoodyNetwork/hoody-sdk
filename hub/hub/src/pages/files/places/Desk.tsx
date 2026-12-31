// The Files page's desk: what is open on one surface and, beside a single folder, a second one with what that folder can do or a
// real look into the file that is open (Preview.tsx and FolderPanel.tsx draw into it). Two folders are two equal surfaces.
import { PaneSeparator, usePaneWidth, useElementWidth, useStrings, type PaneRange } from '@kit';
import { holds } from '@kit/tells';
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import s from './desk.module.css';
import strings from './desk.strings.en.json';

/** The folder can't be shown and nothing is drawn beside it. */
const holdsNothing = holds('data-nothing-beside', (desk) => desk.querySelector(`.${s.slot}:empty`) !== null && desk.querySelector('[data-empty-place], [data-unread]') !== null, ['data-unread', 'data-empty-place']);

const PANEL = 304;
/** What the folder keeps beside a file. */
const FOLDER_MIN = 380;
const LOOK: PaneRange = { min: 340, def: 460, max: 860 };

/** `open`: the page draws surfaces of its own, as tall as what is in them: no ground under it. */
export function Desk({ open = false, page, two, sided, looking, wide, label, onSlot, children }: { open?: boolean; page: boolean; two: boolean; sided: boolean; looking: boolean; wide: boolean; label: string; onSlot: (el: HTMLElement | null) => void; children: ReactNode }) {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => holdsNothing(box.current), []);
  const width = useElementWidth(box, true);
  const [look, setLook] = usePaneWidth('files', 'look', LOOK);
  const range = { ...LOOK, max: width ? Math.max(LOOK.min, Math.min(LOOK.max, width - FOLDER_MIN)) : LOOK.max };
  const side = looking ? Math.min(look, range.max) : PANEL;
  return (
    <div ref={box} className={s.desk} data-files-desk={two ? 'two' : sided ? (looking && wide ? 'wide' : 'side') : 'one'} style={{ '--side': `${side}px` } as CSSProperties}>
      <div className={two ? s.pair : s.area} data-open={open || undefined}>
        <div className={s.scroll} data-page={page ? '' : undefined}>{children}</div>
      </div>
      {sided ? (
        <>
          <div className={s.grip}>{looking && !wide ? <PaneSeparator value={side} range={range} onChange={setLook} dir={-1} label={t('look.resize')} /> : null}</div>
          <aside className={s.area} aria-label={looking ? label : t('panel')}>
            <div ref={onSlot} className={s.slot} data-detail-scroll="" />
          </aside>
        </>
      ) : null}
    </div>
  );
}
