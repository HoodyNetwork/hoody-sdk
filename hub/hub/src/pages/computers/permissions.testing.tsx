// Test helpers of the place Access: the computers page rendered on one computer's Access. A test file hands in the app's
// testing tools (only test files may import them): `permissionsTesting({ renderPage, screen, userEvent, waitFor })`.
import type { computers } from './fixtures';
import { links } from './links';
import { handleOf } from './logic';
import { findOpenedPlace, openedPlace } from './opened.testing';
import page from './page';
import strings from './parts/AccessDrawer.strings.en.json';

export const SLOW = { timeout: 8000 };
// A file's first render pays the page's cold start (over 8 s under load).
const COLD = { timeout: 30000 };

/** The sentence Access opens with: who can open this computer's programs now. `ip`: the address, or the short list of them. */
export const nowSays = (who: 'anyone' | 'private' | 'myIp' | 'ips', c: { name: string }, ip = ''): string =>
  strings[`acc.short.${who}`].replace('{{name}}', c.name).replace('{{ip}}', ip).replace('{{ips}}', ip);

interface Shown { router: { history: { push: (path: string) => void } } }
interface Tools<R> {
  renderPage: (p: typeof page, o: { path: string; state?: string }) => Promise<R>;
  waitFor: (check: () => void, o?: { timeout: number }) => Promise<unknown>;
}

export function permissionsTesting<R extends Shown>({ renderPage, waitFor }: Tools<R> & Record<string, unknown>) {
  /** Access shows who can open what, and the choices behind its button. Most tests are about the choices, so the button is
   *  pressed whenever it shows, as a person who came for them does; `table` leaves it alone. */
  let table = false;
  // What else decides stands under a closed line: opened once, each time it is there anew.
  const opened = new WeakSet<Element>();
  const press = new MutationObserver(() => {
    if (table) return;
    const more = [...document.querySelectorAll<HTMLButtonElement>('button[aria-expanded="false"]')].find((b) => / more things? affects? this/.test(b.textContent ?? '') && !opened.has(b));
    if (more) { opened.add(more); more.click(); }
    const go = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === strings['acc.pick'] && !b.disabled);
    go?.click();
  });
  press.observe(document.documentElement, { childList: true, subtree: true });
  /** What openPermissions rendered last, and whose Access it is. */
  let last: { shown: R; c: (typeof computers)[number] } | null = null;
  /** The open place once it is the one with this name. */
  const named = async (name: string, wait: { timeout: number }) => {
    await waitFor(() => { if (openedPlace().getAttribute('aria-label') !== name) throw new Error(`the open place is not ${name}`); }, wait);
    return openedPlace();
  };
  return {
    /** Access as a person finds it, with nothing pressed for them, for a page the test renders by itself. */
    asItStands() { table = true; },
    /** The page on `c`'s Access (a fixture state by name), and the place's content once it shows. */
    async openPermissions(c: (typeof computers)[number], state?: string, o: { table?: boolean } = {}) {
      table = o.table === true;
      const r = await renderPage(page, { path: links.permissions(handleOf(c)), ...(state ? { state } : {}) });
      last = { shown: r, c };
      const panel = await findOpenedPlace(COLD);
      return Object.assign(panel, { rendered: r });
    },
    /** Leave Access for Overview and come back, as the left menu does: its parts unmount and mount again (a new
     *  opening). Only after openPermissions. `away`: what happens while Overview is open. */
    async leaveAndReturn(strings: { 'tab.overview': string; 'place.access': string }, away?: () => void) {
      if (!last) throw new Error('leaveAndReturn: open it with openPermissions first');
      const { shown, c } = last;
      shown.router.history.push(`/computers?sel=${encodeURIComponent(handleOf(c))}&tab=overview`);
      await named(strings['tab.overview'], SLOW);
      away?.();
      shown.router.history.push(links.permissions(handleOf(c)));
      return named(strings['place.access'], SLOW);
    },
    /** The place's content as it is now, also while an overlay over the page hides it from assistive technology. */
    tabPanel: (): HTMLElement => openedPlace({ hidden: true }),
    /** A way in landed on a computer's Access: it is the open place and shows the access part. */
    async landedOnPermissions(strings: { 'place.access': string }, title: string, timeout = 8000) {
      const panel = await named(strings['place.access'], { timeout });
      await waitFor(() => { if (!panel.textContent?.includes(title)) throw new Error('the access part is not shown'); }, { timeout });
      return panel;
    },
  };
}
