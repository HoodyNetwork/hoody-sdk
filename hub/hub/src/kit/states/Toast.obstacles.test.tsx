// The toast column lifts above the controls that sit at the foot of the page on a phone: a dialog's (as before), the
// page's floating action button ([data-hub-fab]), the Bot composer ([data-say-dock]) and every other message box
// ([data-message-box]), so a toast never covers them.
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster, closeToast, showToast } from './Toast';

const BOXES = new Map<Element, DOMRect>();
const rect = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
let key = '';
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    // The region sits 28 px above the foot, raised by the lift the toasts set (as the CSS does).
    if (this.matches('[data-hub-toasts]')) {
      const lift = parseFloat((this as HTMLElement).style.getPropertyValue('--toast-lift')) || 0;
      return rect(16, 680 - lift, window.innerWidth - 16, 740 - lift);
    }
    return BOXES.get(this) ?? rect(0, 0, 0, 0);
  });
});
afterEach(() => {
  act(() => closeToast(key));
  BOXES.clear();
  vi.restoreAllMocks();
});
const frame = async () => {
  await act(async () => {
    await new Promise((r) => requestAnimationFrame(() => r(undefined)));
  });
};
async function liftWith(obstacle: React.ReactNode) {
  const view = render(
    <>
      {obstacle}
      <Toaster />
    </>,
  );
  for (const b of view.container.querySelectorAll('[data-obstacle]')) BOXES.set(b, rect(window.innerWidth - 80, 690, window.innerWidth - 24, 740));
  act(() => {
    key = showToast({ tone: 'ok', title: 'Saved' });
  });
  const region = document.querySelector<HTMLElement>('[data-hub-toasts]')!;
  region.style.insetInlineEnd = '16px';
  window.dispatchEvent(new Event('resize'));
  await frame();
  await frame();
  return parseFloat(region.style.getPropertyValue('--toast-lift')) || 0;
}

describe('Toast lifts above controls at the foot of the page', () => {
  it('a dialog button (unchanged)', async () => {
    expect(await liftWith(<div role="dialog"><button type="button" data-obstacle="">OK</button></div>)).toBeGreaterThan(0);
  });
  it('the floating action button', async () => {
    expect(await liftWith(<div data-hub-fab=""><button type="button" data-obstacle="">New</button></div>)).toBeGreaterThan(0);
  });
  it('the Bot composer', async () => {
    expect(await liftWith(<div data-say-dock=""><textarea aria-label="Say" data-obstacle="" /></div>)).toBeGreaterThan(0);
  });
  it('any other message box', async () => {
    expect(await liftWith(<div data-message-box=""><textarea aria-label="Message" data-obstacle="" /></div>)).toBeGreaterThan(0);
  });
});

describe('On a phone no toast covers a row of an open sheet or the menu', () => {
  const wide = window.innerWidth;
  afterEach(() => { Object.defineProperty(window, 'innerWidth', { value: wide, configurable: true }); });
  const toast = (title: string) => [...document.querySelectorAll<HTMLElement>('[data-hub-toasts] [role="alertdialog"]')].find((el) => el.textContent?.includes(title));
  const settle = async () => { window.dispatchEvent(new Event('resize')); await frame(); await frame(); };
  const sheets = { sheet: <div data-testid="box"><div role="dialog" aria-label="Notifications" /></div>, menu: <div data-hub-shell="" data-hub-overlay=""><nav data-testid="box" data-hub-sidebar="" /></div> };

  it.each(['sheet', 'menu'] as const)('%s: what stood before waits and is back; an answer that comes meanwhile gets room under it', async (kind) => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const keys: string[] = [];
    const page = (open: boolean) => <>{open && sheets[kind]}<Toaster /></>;
    const view = render(page(false));
    act(() => { keys.push(showToast({ tone: 'error', title: 'Stood before' })); });
    await settle();
    expect(toast('Stood before')?.hasAttribute('data-waits')).toBe(false);
    view.rerender(page(true));
    const box = view.getByTestId('box');
    BOXES.set(box, rect(0, 16, 390, window.innerHeight));
    await settle();
    expect(toast('Stood before')?.hasAttribute('data-waits')).toBe(true);
    act(() => { keys.push(showToast({ tone: 'error', title: 'Came meanwhile' }), showToast({ tone: 'info', title: 'Restart it', needsYou: true, action: { label: 'Restart', onAction: () => undefined } })); });
    await settle();
    expect(['Stood before', 'Came meanwhile', 'Restart it'].map((x) => toast(x)?.hasAttribute('data-waits'))).toEqual([true, false, true]);
    expect(box.style.paddingBlockEnd).toBe('76px');
    view.rerender(page(false));
    await settle();
    expect(document.querySelector('[data-waits]')).toBeNull();
    act(() => keys.forEach((k) => closeToast(k)));
  });

  it('one whose time runs stays in sight at the foot, with its Undo, also where it stood before', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const view = render(<Toaster />);
    act(() => { key = showToast({ tone: 'ok', title: 'Closed', action: { label: 'Undo', onAction: () => undefined } }); });
    await settle();
    view.rerender(<>{sheets.sheet}<Toaster /></>);
    BOXES.set(view.getByTestId('box'), rect(0, 16, 390, window.innerHeight));
    await settle();
    expect(toast('Closed')?.hasAttribute('data-waits')).toBe(false);
    expect(view.getByTestId('box').style.paddingBlockEnd).toBe('76px');
    act(() => closeToast(key));
  });

  it('what a second sheet answers as it closes shows over the first one', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const page = (second: boolean) => <>{sheets.sheet}{second && <div data-testid="second"><div role="alertdialog" aria-label="Delete it?" /></div>}<Toaster /></>;
    const view = render(page(false));
    BOXES.set(view.getByTestId('box'), rect(0, 16, 390, window.innerHeight));
    const keys: string[] = [];
    act(() => { keys.push(showToast({ tone: 'error', title: 'Of the first' })); });
    await settle();
    view.rerender(page(true));
    BOXES.set(view.getByTestId('second'), rect(0, 300, 390, window.innerHeight));
    await settle();
    expect(toast('Of the first')?.hasAttribute('data-waits')).toBe(true);
    act(() => { keys.push(showToast({ tone: 'error', title: 'Of the second' })); });
    await settle();
    view.rerender(page(false));
    await settle();
    expect(['Of the first', 'Of the second'].map((x) => toast(x)?.hasAttribute('data-waits'))).toEqual([false, false]);
    act(() => keys.forEach((k) => closeToast(k)));
  });

  it('the first answer, shown over a second sheet, stays in sight when that one closes over the first', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const page = (second: boolean) => <>{sheets.sheet}{second && <div data-testid="second"><div role="alertdialog" aria-label="Delete it?" /></div>}<Toaster /></>;
    const view = render(page(true));
    BOXES.set(view.getByTestId('box'), rect(0, 16, 390, window.innerHeight));
    BOXES.set(view.getByTestId('second'), rect(0, 300, 390, window.innerHeight));
    act(() => { key = showToast({ tone: 'error', title: 'Not deleted' }); });
    await settle();
    expect(toast('Not deleted')?.hasAttribute('data-waits')).toBe(false);
    view.rerender(page(false));
    await settle();
    expect(toast('Not deleted')?.hasAttribute('data-waits')).toBe(false);
    expect(view.getByTestId('box').style.paddingBlockEnd).toBe('76px');
    act(() => closeToast(key));
  });

  it('opened from a sheet that is open already, the first toast shows', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const view = render(<>{sheets.sheet}<Toaster /></>);
    BOXES.set(view.getByTestId('box'), rect(0, 16, 390, window.innerHeight));
    act(() => { key = showToast({ tone: 'error', title: 'No answer' }); });
    await settle();
    expect(toast('No answer')?.hasAttribute('data-waits')).toBe(false);
    act(() => closeToast(key));
    await settle();
    expect(view.getByTestId('box').style.paddingBlockEnd).toBe('');
  });
});
