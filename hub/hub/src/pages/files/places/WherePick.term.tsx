// The terminal says where; it has no choice of it yet.
import { Band } from '@kit';
import { joinPath } from '../logic';
import type * as Web from './WherePick';
import { Where } from './Where';

export const WherePick: typeof Web.WherePick = ({ at }) => (
  <>
    <Where c={at.c} folder={at.folder} />
    {at.off ? <Band tone="warn" size="table" /* noDetails: said before anything is sent */>{at.off}</Band> : null}
  </>
);

export const ToPick: typeof Web.ToPick = ({ c, label, folder, name, off }) => (
  <>
    <Where c={c} folder={name ? joinPath(folder, name) : folder} label={label} />
    {off ? <Band tone="warn" size="table" /* noDetails: said before anything is sent */>{off}</Band> : null}
  </>
);
