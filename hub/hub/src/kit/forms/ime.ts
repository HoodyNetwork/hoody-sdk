// A key that belongs to an input method (a Japanese, Chinese or Korean composition, a dead key): the Enter that picks a
// candidate is the composition's, never the field's. Browsers say so in two ways: `isComposing` on the native event, and
// Safari's keyCode 229, which it sends for the composition's last key with `isComposing` already false. Checking only
// `isComposing` lets Safari's candidate Enter submit or commit. No imports: the terminal and pure code can use it (the
// terminal's DOM-shaped key is never composing).

/** What these checks read of a key event: React's KeyboardEvent, React Aria's, a native one or the terminal's. */
export interface ComposingKey {
  key: string;
  keyCode?: number;
  isComposing?: boolean;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
}

/** The key is part of an input method's composition (isComposing, or Safari's keyCode 229). */
export function isComposing(e: ComposingKey): boolean {
  return e.isComposing === true || e.nativeEvent?.isComposing === true || e.keyCode === 229 || e.nativeEvent?.keyCode === 229;
}

/** An Enter that an input method uses (picks a candidate): never a submit, a commit or a new line of the field's own. */
export function isComposingEnter(e: ComposingKey): boolean {
  return e.key === 'Enter' && isComposing(e);
}

/** An Enter that is the person's own: Enter, not part of a composition. */
export function isOwnEnter(e: ComposingKey): boolean {
  return e.key === 'Enter' && !isComposing(e);
}
