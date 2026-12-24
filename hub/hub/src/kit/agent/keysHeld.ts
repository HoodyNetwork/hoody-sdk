// What code asks before it puts the keyboard in a field by itself, and tells after it did. Web: a text field has the keyboard.
// The terminal's twin (keysHeld.term.ts) knows more ways to hold it.
const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export interface KeysHeld {
  /** The person has the keyboard somewhere on purpose. A question for the moment of the move, not while drawing. */
  held(): boolean;
  /** The field got the keyboard from the Hub, not from the person: an Enter already on its way does not count there. */
  arrived(): void;
}

const web: KeysHeld = {
  held: () => document.activeElement?.matches(FIELD) ?? false,
  arrived: () => {},
};

export function useKeysHeld(): KeysHeld { return web; }
