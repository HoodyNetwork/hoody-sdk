// ReasonLine in the terminal. For the agreement it is the sentence alone: Tab reaches the box, and the drawer follows the
// focus. With `onPress` it is a press too: at 80x24 what it leads to (Add funds) can be out of view.
import type * as Web from './ReasonLine';
import { TextButton } from '../controls/Link';

export type { ReasonLineProps } from './ReasonLine';

/** Terminal ReasonLine: what the button waits for. */
export const ReasonLine: typeof Web.ReasonLine = ({ children, id, onPress }) =>
  onPress ? <TextButton onPress={onPress}>{children}</TextButton> : <span id={id}>{children}</span>;
