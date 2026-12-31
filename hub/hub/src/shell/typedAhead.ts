// What is typed between Ctrl/⌘K and the search field. The search's window is loaded and drawn after the press, and until its
// field stands every key would go to the page and be lost. Meanwhile a real text field has the focus, in sight in the search's
// frame (bar/find/FindFrame.tsx) or out of sight: letters, Backspace, a paste and an input method (Japanese, Chinese) work in it as
// in any field. The moment the search's own field takes the focus, the search gets the text, and the keys for its list.
let take: ((text: string, keys: readonly string[]) => void) | null = null;
let left = '';
let leftKeys: readonly string[] = [];
// The search's file did not come: what was typed waits for the next open.
let kept = '';
let gone: (() => void) | null = null;

export interface HeldTyping {
  /** Settled once no word is being composed: moving the focus in the middle of one would break it. */
  settled: () => Promise<void>;
  /** Closed before the search was there: the text is dropped and the focus goes back. */
  drop: () => void;
  /** The search did not load: the focus goes back, and the next open starts with the text. */
  keep: () => void;
  /** Ends it and hands over the text; the caller puts the focus where it belongs. */
  release: () => string;
  /** What stands in the field now. */
  text: () => string;
}

/** What has been typed goes to the search. */
function giveSearch(text: string, keys: readonly string[]): void {
  if (text === '' && keys.length === 0) return;
  if (take) take(text, keys);
  else {
    left += text;
    leftKeys = keys;
  }
}

export interface HoldOptions {
  /** The element the field stands in. */
  into?: HTMLElement;
  /** Hears the text, and the keys for a list pressed after it, when the focus leaves the field. */
  leave?: (text: string, keys: readonly string[]) => void;
  /** The class of a field that is seen. Without it the field is out of sight. */
  look?: string;
  /** Told once, when the field is no longer seen or typed into. It may stay in `into`, out of sight, until the search closes. */
  gone?: () => void;
  /** A word is being composed in it, or no longer. */
  word?: (composing: boolean) => void;
}

/** Gives the focus to a field that keeps what is typed. */
export function holdTyping(label: string, { into = document.body, leave = giveSearch, look, gone: told, word }: HoldOptions = {}): HeldTyping {
  gone?.();
  left = '';
  leftKeys = [];
  const from = document.activeElement;
  const field = document.createElement('input');
  // For the search it is a search field to a screen reader too, with the name of the one that follows.
  field.type = leave === giveSearch ? 'search' : 'text';
  field.autocomplete = 'off';
  field.tabIndex = -1;
  field.setAttribute('aria-label', label);
  field.setAttribute('data-hub-typed-ahead', '');
  // Kept drawn, one pixel large (a hidden element takes no focus); its text is 16 px, or a phone zooms into it.
  const hide = () => void Object.assign(field.style, { position: 'fixed', insetBlockStart: '0', insetInlineStart: '0', inlineSize: 'var(--sp-px)', blockSize: 'var(--sp-px)', padding: '0', border: '0', opacity: '0', fontSize: 'var(--sp-4)', pointerEvents: 'none', visibility: 'visible' });
  if (look) {
    field.className = look;
    field.placeholder = label;
  } else hide();
  let tell = told;
  const ended = () => {
    tell?.();
    tell = undefined;
  };
  // Enter and the arrows are for the search's list, which is not there yet. A letter after them makes another list.
  let keys: string[] = [];
  let dropped = false;
  let composing = false;
  let waiting: (() => void)[] = [];
  const settle = () => {
    if (composing) word?.(false);
    composing = false;
    waiting.forEach((go) => go());
    waiting = [];
  };
  const back = () => {
    remove();
    if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
  };
  const remove = () => {
    if (composing) word?.(false);
    composing = false;
    field.remove();
    if (gone === remove) gone = null;
    ended();
  };
  gone = remove;
  field.addEventListener('compositionstart', () => { composing = true; word?.(true); });
  field.addEventListener('compositionend', settle);
  field.addEventListener('keydown', (e) => {
    // Tab would leave for the page.
    if (e.isComposing || !['Enter', 'Tab', 'ArrowDown', 'ArrowUp'].includes(e.key) || e.shiftKey && e.key !== 'Tab') return;
    e.preventDefault();
    if (e.key !== 'Tab' && !e.repeat) keys.push(e.key);
  });
  field.addEventListener('input', () => { keys = []; });
  field.addEventListener('focusout', () => {
    if (dropped) return;
    // It only waits to pass the focus on: a screen reader must not find a second field beside the real one.
    field.setAttribute('aria-hidden', 'true');
    settle();
    const text = field.value;
    field.value = '';
    // It stays where it is: moving it would make the browser style the whole page again while the search is drawn.
    if (look) {
      hide();
      field.className = '';
    }
    leave(text, keys);
    ended();
    // The search gives the focus back, when it closes, to what had it before it opened: this field. It passes it on.
    field.addEventListener('focus', back, { once: true });
  }, { once: true });
  if (leave === giveSearch) {
    field.value = kept;
    kept = '';
  }
  into.append(field);
  field.focus({ preventScroll: true });
  field.setSelectionRange(field.value.length, field.value.length);
  return {
    settled: () => (composing ? new Promise((go) => waiting.push(go)) : Promise.resolve()),
    drop: () => {
      const had = document.activeElement === field;
      dropped = true;
      if (had) back();
      else remove();
      left = '';
      leftKeys = [];
    },
    keep: () => {
      const text = field.value;
      dropped = true;
      back();
      kept = text;
    },
    text: () => field.value,
    release: () => {
      const text = field.value;
      field.value = '';
      remove();
      return text;
    },
  };
}

/** Another account or realm is shown: nothing typed before it comes back. */
export function forgetTyped(): void {
  kept = '';
}

/** Puts held text into the text field that has the focus now, at the caret, as if it were typed there. False: there is none. */
export function typeHere(text: string): boolean {
  const at = document.activeElement;
  if (!(at instanceof HTMLTextAreaElement || at instanceof HTMLInputElement) || at.readOnly || at.disabled) return false;
  // execCommand keeps the browser's undo history; setRangeText is the fallback (as in kit/forms/CodeEditor.tsx).
  if (!document.execCommand?.('insertText', false, text)) {
    at.setRangeText(text, at.selectionStart ?? at.value.length, at.selectionEnd ?? at.value.length, 'end');
    at.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  }
  return true;
}

/** The search takes what was typed before its field had the focus; it stands before anything typed since. */
export function takeTyped(taker: (text: string, keys: readonly string[]) => void): () => void {
  take = taker;
  if (left !== '' || leftKeys.length > 0) {
    taker(left, leftKeys);
    left = '';
    leftKeys = [];
  }
  return () => {
    if (take === taker) take = null;
  };
}
