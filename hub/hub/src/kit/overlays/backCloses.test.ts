// Back with a menu open: the menu closes and the page stays; with nothing open, or a window that has its own address, Back goes back.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHubHashHistory } from '../../app/pageRouter';

const native = History.prototype.replaceState;
let history: ReturnType<typeof createHubHashHistory>;
let pressed: string[] = [];
/** What the browser's own history holds, and where it stands in it: jsdom's is too slow and tells its steps out of turn. */
let places: string[] = [];
let stand = 0;
const step = (by: number) => {
  if (by === 0 || !places[stand + by]) return;
  stand += by;
  const state = { __TSR_index: stand, key: `k${stand}`, __TSR_key: `k${stand}` };
  native.call(window.history, state, '', `#${places[stand]}`);
  window.dispatchEvent(new PopStateEvent('popstate', { state }));
};
/** Lays something over the page, beside its root; Esc in it is written down with the page it was pressed on, and takes it away, as
 *  React Aria does. */
const over = (html: string, onEsc = () => {}) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  box.addEventListener('keydown', (e) => { pressed.push(`${e.key} ${box.firstElementChild!.id} on ${places[stand]}`); box.remove(); onEsc(); });
  document.body.append(box);
};
const settled = () => new Promise((done) => setTimeout(done, 10));
const back = async () => { step(-1); await settled(); };

beforeEach(() => {
  pressed = [];
  places = ['/home'];
  stand = 0;
  document.body.innerHTML = '<div id="root"><ul role="listbox" id="in-the-page"></ul></div>';
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  vi.spyOn(window.history, 'go').mockImplementation((by = 0) => { setTimeout(() => step(by)); });
  native.call(window.history, null, '', '#/home');
  history = createHubHashHistory();
});
afterEach(() => { history.destroy(); vi.restoreAllMocks(); native.call(window.history, null, '', '/'); });
const at = (href: string) => { history.push(href, {} as never); history.flush(); places = [...places.slice(0, stand + 1), href]; stand += 1; };

it('a menu or a picker closes once the browser stands on the page again', async () => {
  at('/vault');
  over('<div role="dialog" data-trigger="MenuTrigger" id="menu"><div role="menu"></div></div>');
  await back();
  expect(pressed).toEqual(['Escape menu on /vault']);
  expect(history.location.href).toBe('/vault');
  await back();
  expect(history.location.href).toBe('/home');
});

it('nothing open: Back goes back, a list that stands in the page is no menu', async () => {
  at('/vault');
  await back();
  expect(pressed).toEqual([]);
  expect(history.location.href).toBe('/home');
});

it('a toast is nothing to close, and does not hide the menu before it', async () => {
  at('/vault');
  over('<div data-hub-toasts=""><div role="alertdialog" id="toast"></div></div>');
  await back();
  expect(pressed).toEqual([]);
  expect(history.location.href).toBe('/home');
  at('/vault');
  over('<div role="menu" id="menu"></div>');
  document.body.append(document.querySelector('[data-hub-toasts]')!.parentElement!);
  await back();
  expect(pressed).toEqual(['Escape menu on /vault']);
});

it.each(['/vault?edit=new', '/account?end=s1', '/domains?add=1', '/computers?bulk=stop'])('a window with an address is left to its entry: %s', async (href) => {
  at(href);
  over('<section role="dialog" id="window"></section>');
  await back();
  expect(pressed).toEqual([]);
  expect(history.location.href).toBe('/home');
});

it("a Bot's or a computer's address only says where one is: a window over it closes", async () => {
  at('/bots?sel=c0a7~chief');
  over('<section role="dialog" id="questions"></section>');
  await back();
  expect(pressed).toEqual(['Escape questions on /bots?sel=c0a7~chief']);
  expect(history.location.href).toContain('/bots');
});

it('a menu in a window with an address goes first', async () => {
  at('/vault?edit=new');
  over('<section role="dialog" id="window"></section>');
  over('<div role="dialog" data-trigger="MenuTrigger" id="menu"></div>');
  await back();
  expect(pressed).toEqual(['Escape menu on /vault?edit=new']);
  expect(history.location.href).toBe('/vault?edit=new');
});

it('an explanation open in a window with an address goes first, the window stays', async () => {
  at('/vault?edit=new');
  over('<section role="dialog" id="window"></section>');
  over('<div data-tp-window="" id="tip"><div role="dialog"></div></div>');
  await back();
  expect(pressed).toEqual(['Escape tip on /vault?edit=new']);
  expect(history.location.href).toBe('/vault?edit=new');
});

it('Back twice on a page that asks before it is left: the question is answered with stay, and nothing goes too far', async () => {
  at('/notes');
  at('/ai');
  at('/later');
  step(-1);
  await settled();
  expect(history.location.href).toBe('/ai');
  let answer: (stay: boolean) => void = () => {};
  const free = history.block({ blockerFn: () => new Promise<boolean>((done) => { answer = done; over('<section role="alertdialog" id="leave"></section>', () => done(true)); }) } as never);
  await back();
  expect(history.location.href).toBe('/ai');
  await back();
  await settled();
  expect(pressed).toEqual(['Escape leave on /notes']);
  expect([places[stand], history.location.href]).toEqual(['/ai', '/ai']);
  free();
  answer(true);
  await back();
  expect(history.location.href).toBe('/notes');
});
