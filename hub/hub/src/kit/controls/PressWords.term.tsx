// PressWords in the terminal: the same words as a press, over as many lines as they need (a rule is a whole sentence; TextButton cuts at one).
import type * as Web from './PressWords';
import { Text } from '../../term/prim';
import { focusInk } from '../../term/prim/FocusInk';
import { textOf } from '../../term/prim/semantics';
import { safeShown } from './Link.pure';
import { SoftPress } from './termPress';

export type { PressWordsProps } from './PressWords';

/** Terminal PressWords — words that are a press. */
export const PressWords: typeof Web.PressWords = ({ label, onPress, children }) => (
  <SoftPress off={false} soft={false} shrink onPress={() => onPress()} sem={{ name: safeShown(label ?? textOf(children)) }}>
    {({ focused }) => <Text colour="blueText" underline {...focusInk(focused)}>{typeof children === 'string' ? safeShown(children) : children}</Text>}
  </SoftPress>
);
