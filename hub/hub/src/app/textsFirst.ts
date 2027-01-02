// Safari before 27, and every browser on an iPhone: while a module still waits (app/lang-later.ts, for the pages' texts), a second
// import that reaches it does not wait (WebKit bug 242740). That page would read English for the whole load, or a file that has
// not run yet. So there the start waits until lang-later.ts has run, before any page is asked for (app/main.tsx).
import wait from 'virtual:hub-languages/wait';

/** How long the start waits at most: the file of lang-later.ts itself may never arrive, and then the Hub must open all the same. */
export const TEXTS_WAIT_MS = 8000;

/** Settles once the pages' texts are there or will not come; nothing to wait for (undefined) in the other browsers, and where a
 *  translation is one part (the one-file Hub, the dev server). Never rejects. */
export function textsFirst(): Promise<void> | undefined {
  // Every WebKit says Apple here and nobody else does; its version is not told on an iPhone's other browsers.
  const load = wait;
  if (!load || !navigator.vendor.startsWith('Apple')) return undefined;
  return new Promise((done) => {
    const timer = setTimeout(done, TEXTS_WAIT_MS);
    const end = () => { clearTimeout(timer); done(); };
    load().then(end, end);
  });
}
