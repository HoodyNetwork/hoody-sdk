// The Chat apps table's Kind cell in the terminal: the app's name alone. The terminal draws no mark for these logos (each
// is the app's own brand mark), so the web's space after the logo stood alone before the name and pushed it off its column's
// start; the name now starts under its header.
import type { Translate } from '@kit';
import type { ChannelKind } from '../data';
import type strings from '../strings.en.json';
import type * as Web from './KindCell';

export const kindCell: typeof Web.kindCell = (kind: ChannelKind, t: Translate<typeof strings>) => <>{t(`chan.kind.${kind}`)}</>;
