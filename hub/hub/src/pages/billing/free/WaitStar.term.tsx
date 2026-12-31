// The same line in the terminal, one row high: the web keeps the height of its button for it, which left empty rows here.
import { lazyPanel } from '@kit';
import { loadStar } from '../../home/links';
import type * as Web from './WaitStar';
import { useWaitStar } from './part';

const StarWait = lazyPanel(loadStar, 'StarWait', { failed: 'nothing', ahead: false, fallback: null });

export const WaitStar: typeof Web.WaitStar = () => (useWaitStar() === 'star' ? <StarWait /> : null);
