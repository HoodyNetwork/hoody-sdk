// The "New ..." line of a list in the terminal: "+ New computer" as a text button, its note on the line under it. The same
// contract as the web's AddRow.tsx: it closes the list, then opens the form.
import type * as Web from './AddRow';
import { Box, Text } from '../../term/prim';
import { TextButton } from '../controls/Link';
import { afterFrames } from '../overlays/shared';

export type { PickerAdd } from './AddRow';

export const AddRow: typeof Web.AddRow = ({ add, close, isDisabled }) => (
  <Box dir="column" shrink={0}>
    <TextButton icon="plus" isDisabled={isDisabled} onPress={() => { close(); afterFrames(add.onPress); }}>{add.label}</TextButton>
    {add.note ? <Text colour="muted">{`  ${add.note}`}</Text> : null}
  </Box>
);
