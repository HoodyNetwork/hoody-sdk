// LabelAction in the terminal: the kit's text button; on a label's line it stands after the label.
import type * as Web from './LabelAction';
import { Box } from '../../term/prim';
import { TextButton } from '../controls/Link';
import { useFieldLock } from './lock';

/** Terminal LabelAction — the quiet action of a field. */
export const LabelAction: typeof Web.LabelAction = ({ onPress, isDisabled, children }) => {
  const locked = useFieldLock(isDisabled);
  return <TextButton onPress={() => onPress()} isDisabled={!!locked}>{children}</TextButton>;
};

/** Terminal LabelLine — the label, and its action beside it. */
export const LabelLine: typeof Web.LabelLine = ({ action, children }) => (action ? <Box dir="row" gap={2}>{children}{action}</Box> : <>{children}</>);
