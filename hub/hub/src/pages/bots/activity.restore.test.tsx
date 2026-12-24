// Vitest: the router's scroll restoration never puts another Bot's place on the thread. It keys each scrolled element by
// its place in the page unless the element names itself (data-scroll-restoration-id), and on a new address carries the last
// address's places over: both Bots' thread boxes stand at the same place, so switched to another Bot and back the thread was
// put at the other Bot's place after it had opened at its end. Each mount of the tab names its box with an id of its own.
// In a browser: activity.scroll.spec.ts "back to a Bot already read".
import { renderPage, screen, waitFor } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const SUPPORT = 'c-atlas~a1b2c3d4e5f60718293a4b5c~support';
const idOf = async () => {
  const log = await screen.findByRole('list', { name: strings['activity.title'] });
  const box = log.closest('[data-activity]')?.querySelector('[data-scroll-restoration-id]');
  expect(box, 'the thread\'s box names itself').toBeTruthy();
  expect(box!.contains(log), 'the named box holds the log').toBe(true);
  return box!.getAttribute('data-scroll-restoration-id');
};

describe('the thread\'s box and the router\'s scroll restoration', () => {
  it('each opening of a Bot\'s thread names its box anew, so no place kept before it matches', async () => {
    const { router } = await renderPage(page, { state: 'markdown', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const first = await idOf();
    await router.navigate({ href: `/bots?sel=${encodeURIComponent(SUPPORT)}` });
    await screen.findByRole('heading', { name: /Support/ });
    const other = await idOf();
    await router.navigate({ href: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await screen.findByRole('heading', { name: /Chief/ });
    const back = await idOf();
    expect(new Set([first, other, back]).size, 'three openings, three names').toBe(3);
    // One opening keeps its name through its own renders (a same-Bot address change: the router's places for it stay its own).
    await router.navigate({ href: `/bots?sel=${encodeURIComponent(CHIEF)}&tasks=hide` });
    expect(await idOf(), 'the same mount, the same name').toBe(back);
  });

  it('on a phone the page\'s own scroll, put back at another place once the address rendered, is opened at its end again', async () => {
    // The page's scroll is the body here (the shell's #hub-main is not drawn), longer than its screen by 214.
    const body = document.body;
    const sizes = { scrollHeight: 1058, clientHeight: 844 };
    body.style.overflowY = 'auto';
    for (const [k, v] of Object.entries(sizes)) Object.defineProperty(body, k, { configurable: true, get: () => v });
    try {
      const { router } = await renderPage(page, { state: 'markdown', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
      await idOf();
      // As the router's restoration does, ahead of the tab's own listener: it subscribed first.
      let moves = 0;
      const tabs = [...router.subscribers];
      router.subscribers.clear();
      const off = router.subscribe('onRendered', () => { body.scrollTop = 40; moves++; });
      for (const s of tabs) router.subscribers.add(s);
      expect(body.scrollTop, 'opened at its end').toBe(214);
      await router.navigate({ href: `/bots?sel=${encodeURIComponent(CHIEF)}&tasks=hide` });
      await waitFor(() => expect(moves).toBeGreaterThan(0));
      expect(body.scrollTop).toBe(214);
      off();
    } finally {
      body.style.overflowY = '';
      for (const k of Object.keys(sizes)) Reflect.deleteProperty(body, k);
    }
  });

  it('the name carries this document\'s own mark: a reload\'s first thread never takes a name the last document kept', async () => {
    // The router keeps its places in sessionStorage across a reload; a bare count would start again at one, and reuse a kept name.
    await renderPage(page, { state: 'markdown', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    expect(await idOf()).toMatch(/^bot-thread-[a-z0-9]+-\d+$/);
  });
});
