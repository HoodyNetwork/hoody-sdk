// A new ready-made value is drawn at a quiet moment (readyTheme.ts): an open menu, a pointer held down or typing in the
// nav holds it; closing, letting go or a route change draws it; a value whose rev is below the account's seen one by
// then is dropped; an account ending draws nothing at once; a page-only choice outranks the account's value.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forgetReadyThemes, projectReadyTheme } from '@core/hubReadyTheme';
import { wipe } from '@core/realm';
import { isQuiet, recordReadyThemes, routeChanged, setPageOnlyReadyTheme, useDrawnReadyTheme } from './readyTheme';

const me = (ready: string, rev: number) => ({ data: { hub_ready_theme: ready, hub_ready_theme_rev: rev } });
let rev = 1000;
const offs: Array<() => void> = [];
beforeEach(() => {
  offs.push(recordReadyThemes());
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  document.body.replaceChildren();
  forgetReadyThemes();
});
// Lets the page's change observer and the checks it queues run.
const flush = () => act(async () => {});
function drawn() {
  return renderHook(() => useDrawnReadyTheme());
}
function add(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

describe('quiet apply', () => {
  it('draws at once on a quiet page', () => {
    const h = drawn();
    act(() => void projectReadyTheme('a1', me('simple', ++rev)));
    expect(h.result.current).toBe('simple');
  });
  it('an open menu holds it; closing the menu draws it', async () => {
    const h = drawn();
    act(() => void projectReadyTheme('a2', me('full', ++rev)));
    const menu = add('<div role="menu"></div>');
    expect(isQuiet()).toBe(false);
    act(() => void projectReadyTheme('a2', me('simple', ++rev)));
    expect(h.result.current).toBe('full');
    add('<p>a page change while it is open</p>');
    await flush();
    expect(h.result.current).toBe('full');
    menu.remove();
    await flush();
    expect(h.result.current).toBe('simple');
  });
  it('a menu kept mounted but hidden is no open menu', async () => {
    const h = drawn();
    act(() => void projectReadyTheme('a9', me('full', ++rev)));
    const menu = add('<div role="menu"></div>');
    act(() => void projectReadyTheme('a9', me('simple', ++rev)));
    expect(h.result.current).toBe('full');
    menu.setAttribute('hidden', '');
    await flush();
    expect(h.result.current).toBe('simple');
  });
  it.each([
    ['an error message that stays on screen', '<div role="region"><div role="alertdialog"></div></div>'],
    ['a form drawn inside the page (an inline email reply)', '<section data-hub-overlay="mail-compose" data-drawer-inline=""></section>'],
  ])('%s does not hold it', (_what, html) => {
    const h = drawn();
    act(() => void projectReadyTheme('a10', me('full', ++rev)));
    add(html);
    expect(isQuiet()).toBe(true);
    act(() => void projectReadyTheme('a10', me('simple', ++rev)));
    expect(h.result.current).toBe('simple');
  });
  it.each([
    ['a confirmation (an alertdialog that is no toast)', '<div role="alertdialog"></div>'],
    ['a list open inside such a form', '<section data-hub-overlay="mail-compose" data-drawer-inline=""><div role="listbox"></div></section>'],
  ])('%s holds it', (_what, html) => {
    add(html);
    expect(isQuiet()).toBe(false);
  });
  it('a pointer held down holds it until it is let go', async () => {
    const h = drawn();
    act(() => void projectReadyTheme('a3', me('full', ++rev)));
    document.dispatchEvent(new Event('pointerdown'));
    act(() => void projectReadyTheme('a3', me('simple', ++rev)));
    expect(h.result.current).toBe('full');
    document.dispatchEvent(new Event('pointerup'));
    await flush();
    expect(h.result.current).toBe('simple');
  });
  it('typing in the nav holds it; typing in the page does not', async () => {
    const h = drawn();
    act(() => void projectReadyTheme('a4', me('full', ++rev)));
    const nav = add('<nav data-hub-sidebar=""><input aria-label="filter" /></nav><main><input aria-label="name" /></main>');
    nav.querySelector<HTMLInputElement>('nav input')!.focus();
    act(() => void projectReadyTheme('a4', me('simple', ++rev)));
    expect(h.result.current).toBe('full');
    act(() => nav.querySelector<HTMLInputElement>('main input')!.focus());
    await flush();
    expect(h.result.current).toBe('simple');
  });
  it('a route change draws it whatever is open', () => {
    const h = drawn();
    act(() => void projectReadyTheme('a5', me('full', ++rev)));
    add('<div role="dialog"></div>');
    act(() => void projectReadyTheme('a5', me('simple', ++rev)));
    expect(h.result.current).toBe('full');
    act(() => routeChanged());
    expect(h.result.current).toBe('simple');
  });
  it('a value of the same theme (a newer rev only) needs no quiet', () => {
    const h = drawn();
    act(() => void projectReadyTheme('a6', me('simple', ++rev)));
    add('<div role="menu"></div>');
    act(() => void projectReadyTheme('a6', me('simple', ++rev)));
    expect(h.result.current).toBe('simple');
  });
  it('an account ending draws nothing at once, even with a menu open; a realm switch keeps the value', () => {
    const h = drawn();
    act(() => void projectReadyTheme('a7', me('simple', ++rev)));
    add('<div role="menu"></div>');
    act(() => wipe('switch'));
    expect(h.result.current).toBe('simple');
    act(() => wipe('logout'));
    expect(h.result.current).toBeNull();
  });
  it('a page-only choice outranks the account\'s value; dropping it shows the account\'s again', () => {
    const h = drawn();
    act(() => void projectReadyTheme('a8', me('full', ++rev)));
    act(() => setPageOnlyReadyTheme('simple'));
    expect(h.result.current).toBe('simple');
    act(() => setPageOnlyReadyTheme(null));
    expect(h.result.current).toBe('full');
  });
});
