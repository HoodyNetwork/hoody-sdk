// The terminal's CopyId: the masked id with its name; focused, Enter or `c` copies the whole id (IdChip's own keys).
import copyStrings from '../overlays/copyEntry.strings.en.json';
import { useStrings } from '../strings';
import type * as Web from './CopyId';
import { IdChip } from './Ids';

export type { CopyIdProps } from './CopyId';

export const CopyId: typeof Web.CopyId = ({ id, kind }) => {
  const t = useStrings(copyStrings);
  return <IdChip id={id} label={t(kind)} />;
};
