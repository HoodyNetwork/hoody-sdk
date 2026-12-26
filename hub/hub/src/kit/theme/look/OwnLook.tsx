// The box in which one page draws a document's own look (its colours, corners, lines, spacing and type): a dashboard
// beside Home. The box fills its place and paints the look's ground. While it shows, the Hub around it (menu, bars, what
// opens over the page) takes the look's colours and keeps the person's Style in all else (css.ts frameCss).
// `look` is the document's `look` as read (kit/theme/v3/read.ts); with "account" the box draws nothing. The
// sheet loads on first use, and the content waits for it, so a page never shows in the wrong colours first; if it
// cannot load, the content shows in the Hub's look. The build flag folds this to a plain box (as designer/Entry.tsx).
import { useLayoutEffect, useState, type ReactNode } from 'react';
import type { Json } from '../v3/walk';
import type * as SheetModule from './sheet';
import s from './OwnLook.module.css';

type Sheet = typeof SheetModule;
let sheet: Sheet | null = null;
let boxes = 0;

export function OwnLook({ look, children }: { look: Json | undefined; children?: ReactNode }) {
  return __HUB_DESIGNER__ && look && typeof look === 'object' ? <Drawn look={look}>{children}</Drawn> : <div className={s.box}>{children}</div>;
}

function Drawn({ look, children }: { look: Json; children?: ReactNode }) {
  const [id] = useState(() => String(++boxes));
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    let gone = false;
    let drop: (() => void) | null = null;
    const draw = (m: Sheet) => {
      drop = m.drawPageLook(look, id);
      setReady(true);
    };
    if (sheet) draw(sheet);
    else
      import('./sheet').then(
        (m) => {
          sheet = m;
          if (!gone) draw(m);
        },
        () => {
          if (!gone) setReady(true);
        },
      );
    return () => {
      gone = true;
      drop?.();
    };
  }, [look, id]);
  return (
    <div className={s.box} data-hx-own-look={id} aria-busy={!ready || undefined}>
      {ready ? children : null}
    </div>
  );
}
