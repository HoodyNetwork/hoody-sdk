// keysHeld in the terminal. The person holds the keyboard when the page does not have the keys (they are in the Agent pane, a dialog,
// the command search), when a text field has them, or when they moved the focus themselves last: Tab, F6 or a click.
import { useFocusControl } from '@term/kit';
import { useMemo } from 'react';
import { GATE_SEND } from './gateSend';
import type * as Web from './keysHeld';

export const useKeysHeld: typeof Web.useKeysHeld = () => {
  const focus = useFocusControl();
  return useMemo(() => ({
    held: () => !focus.active() || focus.fieldInUse() || focus.lastMove() !== 0 || focus.clicked(),
    arrived: () => focus.arrived(GATE_SEND.heldKeyMs),
  }), [focus]);
};
