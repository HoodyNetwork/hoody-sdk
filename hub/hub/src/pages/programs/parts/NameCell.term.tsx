// The list's name cell in the terminal: the kit's MarkCell, so a marked and an unmarked
// row start their names in one column (a fixed 2-cell gutter), the name is cut at its end with one "…", and the tag
// gives way first, whole.
import { Icon, MarkCell } from '@kit';
import type { NameCellProps } from './NameCell';
import type * as Web from './NameCell';

export const nameCell: typeof Web.nameCell = ({ attention, attentionLabel, name, after }: NameCellProps) => (
  <MarkCell mark={attention ? <Icon name="warn" size="sm" label={attentionLabel} /> : undefined} after={after}>
    {name}
  </MarkCell>
);
