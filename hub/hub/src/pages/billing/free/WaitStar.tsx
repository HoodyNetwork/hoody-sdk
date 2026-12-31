// While somebody waits for the free server: one line that asks for a star on the SDK's public repository (pages/home/parts/StarWait.tsx).
// Only on the list, and only for who pays for no server. Not while all free servers are in use: the card says there that they are on no
// waiting list. In the other states there is something to do or to read first. Its place is kept while its code, or whether they pay, is on its way, so that nothing under it moves.
import { lazyPanel } from '@kit';
import { loadStar } from '../../home/links';
import { useWaitStar } from './part';
import s from './free.module.css';

const place = <span aria-hidden="true" />;
const StarWait = lazyPanel(loadStar, 'StarWait', { failed: 'nothing', ahead: false, fallback: place });

export function WaitStar() {
  const shown = useWaitStar();
  if (!shown) return null;
  return <div className={s.star}>{shown === 'place' ? place : <StarWait />}</div>;
}
