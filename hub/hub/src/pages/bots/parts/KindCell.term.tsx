// The Chat apps table's App cell in the terminal: the connection's name alone. The terminal draws no mark for these logos
// (each is the app's own brand mark), so the web's space after the logo stood alone before the name and pushed it off its
// column's start; the name now starts under its header, and the Kind column names the app.
import type { Channel } from '../data';
import type * as Web from './KindCell';

export const kindCell: typeof Web.kindCell = (c: Pick<Channel, 'kind' | 'label'>) => <>{c.label}</>;
