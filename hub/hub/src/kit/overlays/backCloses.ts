// backCloses: Back closes the menu or picker that stands open, and the page stays. On a phone Back is how one closes things; without
// this it changed the page and the menu stayed open over the next one. A window with a word of its own in the address (?edit=, ?end=)
// goes with its entry, so Back is left to it; a menu open in such a window goes first.
// It hears the browser's step before the router does (app/pageRouter.tsx puts it up first), takes it away, steps forward again, and only
// then closes: what a window writes into the history as it closes is written at its own place. Not with the router's own `block`: with
// that every step of the Hub waits a turn. The menu is closed the way the Esc key closes it: one that has a question of its own
// ("Discard changes?") still asks it.

const OVER = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';
/** Not over the page: the page's own lists, what is on its way out, and a toast, which Esc does not close. */
const ASIDE = '#root, [data-exiting], [data-hub-toasts]';
/** What hangs on a button (React Aria writes data-trigger there) or comes up as a menu, a picker or an explanation (InfoTip): never a window with an address. */
const HANGS = '[data-trigger], [data-window-frame="popup"], [data-window-frame="sheet"], [data-tp-window], [role="menu"], [role="listbox"]';
/** Words of an address that only say where one is. Any other may be a window's own, and then Back is its way out. */
const PLACE: readonly string[] = ['view', 'tab', 'section', 'computer', 'realm', 'idend', 'a', 'ap', 'acid', 'page'];
/** On these pages `sel` is the computer or the Bot one looks at; on others it may open a window. */
const SELECTS = /^\/(bots|computers)$/;

/** Can a window over the page at this address have come without a word in it? */
const onlyPlace = (address: string) => {
  const [path = '', query = ''] = address.split('#')[0]!.split('?');
  return [...new URLSearchParams(query).keys()].every((word) => PLACE.includes(word) || (word === 'sel' && SELECTS.test(path)));
};

/** The topmost thing over the page (it stands beside the page's root, not in it), if Back at `address` is not its way out. */
function topOver(address: string): HTMLElement | null {
  const top = [...document.querySelectorAll<HTMLElement>(OVER)].filter((x) => !x.closest(ASIDE) && x.getClientRects().length > 0).at(-1);
  return top && (top.closest(HANGS) || onlyPlace(address)) ? top : null;
}

/** `now`: where the router stands: the entry's place in the history, its own key, its address. Returns what takes it down. */
export function installBackCloses(now: () => { index: number; key: string | undefined; address: string }): () => void {
  /** The step forward that is on its way: the place it ends at, and what closes there. */
  let returning: { to: number; top: HTMLElement } | null = null;
  /** The last step the router was given, and the entry it stood on then. While a page asks before it is left, the router still stands
   *  on it though the browser is one entry back; if the answer is to stay, the router makes that step forward itself. */
  let given: { to: number; key: string | undefined } | null = null;
  const onStep = (e: PopStateEvent) => {
    const to = (e.state as { __TSR_index?: unknown } | null)?.__TSR_index;
    const { index, key, address } = now();
    const back = returning;
    returning = null;
    if (back && to === back.to) {
      e.stopImmediatePropagation();
      if (!back.top.isConnected) return;
      const inside = back.top.contains(document.activeElement) ? document.activeElement! : back.top;
      inside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return;
    }
    if (typeof to !== 'number') return;
    const stood = key && given?.key === key ? given.to : index;
    const top = to < stood ? topOver(address) : null;
    if (!top) {
      given = { to, key };
      return;
    }
    e.stopImmediatePropagation();
    returning = { to: stood, top };
    window.history.go(stood - to);
  };
  window.addEventListener('popstate', onStep, true);
  return () => window.removeEventListener('popstate', onStep, true);
}
