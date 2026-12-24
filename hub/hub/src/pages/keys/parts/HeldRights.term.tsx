// A key's rights in the terminal: one right to a row, its name, a gap, then Read or Write in one column. The web's list is
// a subgrid (keys.module.css .heldList), which the terminal has no layout for: the kind joined its name there.
import { RowNote, useStrings } from '@kit';
import { Box, Text, widestCells } from '@term/prim';
import { rightKind } from '../logic';
import strings from '../strings.en.json';
import type * as Web from './HeldRights';
import { rightName } from './words';

export const HeldRights: typeof Web.HeldRights = ({ paths }) => {
  const t = useStrings(strings);
  const names = paths.map((p) => rightName(t, p));
  // The kinds start in one column, just after the widest name; a pane narrower than that wraps the names, not the kinds.
  const widest = widestCells(names);
  return (
    <Box dir="column" shrink={0} sem={{ role: 'list' }}>
      {paths.map((p, i) => (
        <Box key={p} dir="row" gap={2} shrink={0} sem={{ role: 'listitem' }}>
          <Box dir="column" width={widest} shrink={1} minWidth={0}><Text>{names[i]}</Text></Box>
          <Box dir="column" shrink={0}><RowNote>{rightKind(p) === 'read' ? t('insp.markRead') : t('insp.markWrite')}</RowNote></Box>
        </Box>
      ))}
    </Box>
  );
};
