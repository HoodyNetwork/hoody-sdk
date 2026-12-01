// The terminal's copy of stateFocus.ts: yes. With no list on the page nothing has the focus, while the key line still
// says Enter opens; the state's action takes it, in the first pane only.
import type * as Web from './stateFocus';

export const STATE_ACTION_FOCUSED: typeof Web.STATE_ACTION_FOCUSED = true;
