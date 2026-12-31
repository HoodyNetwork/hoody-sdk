// The drawing on top of the message box, where the window has room for it (pieces.tsx useBand): a Bot asks, another one has the answer.
// One file, light and dark in the same drawing, its little motion only where motion is wanted. Decoration: it says nothing the page does not.
import drawing from './band.svg?url&no-inline';
import s from './now.module.css';

export const Band = () => (
  <div className={s.band} aria-hidden="true" data-band="">
    <img src={drawing} width={1440} height={176} alt="" decoding="async" draggable={false} />
  </div>
);
