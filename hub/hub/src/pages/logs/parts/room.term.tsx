// The page's room in the terminal.
// - From 30 rows one blank row sets the list apart from the controls and bands above it (under that the problem strip
//   starts folded and every row goes to the list: view.tsx, the kit's useShortScreen).
// - A state in the list area (nothing happened, nothing matches, a read that failed) is the kit's own state block at
//   its own measure, as on every other page: never the small form squeezed into a narrow centred column.
import { useShortScreen } from '@kit';
import { Box } from '@term/prim';
import type * as Web from './room';

export const ListGap: typeof Web.ListGap = () => (useShortScreen() ? null : <Box height={1} shrink={0} />);

export const EMPTY_SIZE: typeof Web.EMPTY_SIZE = undefined;

export const STATE_CLASS: typeof Web.STATE_CLASS = undefined;
