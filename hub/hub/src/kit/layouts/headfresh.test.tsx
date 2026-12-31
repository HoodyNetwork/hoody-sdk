// Vitest: a header's fit follows what it holds, not only its width. When an action goes
// away (a Bot's Stop once its turn ends) the header is measured again, without waiting for a resize of its own. The
// tab strip's offset follows a change of position made by a class or by the page's width alone, and a header leaving gives
// the parent back what it had, never removing a value another header wrote.
//
// jsdom has no layout: the head's box is `room`; every button in it needs ACT px.
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DetailHeader } from './ListDetailPage';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const ACT = 100;
const headH = 64;
let room = 0;
let titleW = 0;
let mainW = 0;
type Cb = (entries: unknown[]) => void;
const observers = new Set<{ cb: Cb; els: Set<Element> }>();
class SizedObserver {
  private o: { cb: Cb; els: Set<Element> };
  constructor(cb: Cb) {
    this.o = { cb, els: new Set() };
    observers.add(this.o);
  }
  observe(el: Element) { this.o.els.add(el); }
  unobserve(el: Element) { this.o.els.delete(el); }
  disconnect() { observers.delete(this.o); }
}
/** What the browser does after a change: it tells every observer the boxes as they are now. */
async function measure() {
  await act(async () => undefined); // the head sees its contents change
  act(() => {
    for (const o of [...observers]) {
      const entries = [...o.els].map((target) => {
        const width = widthOf(target);
        const height = target.matches('.detailHeader') ? headH : 0;
        return { target, contentRect: { width, height }, contentBoxSize: [{ inlineSize: width, blockSize: height }], borderBoxSize: [{ inlineSize: width, blockSize: height }] };
      });
      if (entries.length) o.cb(entries);
    }
  });
}

function widthOf(el: Element): number {
  if (el.id === 'hub-main') return mainW;
  if (el.matches('header')) return room;
  if (el.matches('.detailActions, .actions')) return el.querySelectorAll('button').length * ACT;
  if (el.matches('.titles')) return titleW;
  if (el.matches('[data-head-gap]')) return 8;
  return 0;
}

let realStyle: typeof window.getComputedStyle;
beforeEach(() => {
  observers.clear();
  mainW = 0;
  vi.stubGlobal('ResizeObserver', SizedObserver);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('detailHeader') ? headH : 0;
  });
  realStyle = window.getComputedStyle;
  window.getComputedStyle = ((el: Element) => {
    const cs = realStyle(el);
    if (!el.classList.contains('detailHeader')) return cs;
    const flat = el.classList.contains('flat') || (mainW > 0 && mainW < 600);
    return new Proxy(cs, { get: (t, k) => (k === 'position' ? (flat ? 'static' : 'sticky') : Reflect.get(t, k)) });
  }) as typeof window.getComputedStyle;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.getComputedStyle = realStyle;
});

function buttons(n: number) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <button key={i} type="button">
          {`Action ${i}`}
        </button>
      ))}
    </>
  );
}

describe('a header measures again when what it holds changes', () => {
  it('DetailHeader: stacked with three actions, back on one line once two go away, at the same width', async () => {
    room = 480;
    const { rerender } = render(<DetailHeader title="nightly-backup" actions={buttons(3)} />);
    await measure();
    const head = () => document.querySelector('.detailHeader') as HTMLElement;
    expect(head()).toHaveClass('detailStacked'); // 480 - 300 = 180 < 200
    rerender(<DetailHeader title="nightly-backup" actions={buttons(1)} />);
    await measure();
    expect(head()).not.toHaveClass('detailStacked');
  });

  const row = () => document.querySelector('[data-head-row]') as HTMLElement;

  it('PageHeader: the same when its actions shrink', async () => {
    room = 560;
    titleW = 300;
    const { rerender } = render(<PageHeader title="Computers" actions={buttons(3)} />);
    await measure();
    expect(row()).toHaveAttribute('data-crowded'); // 300 and three times 8 + 100
    rerender(<PageHeader title="Computers" actions={buttons(2)} />);
    await measure();
    expect(row()).not.toHaveAttribute('data-crowded');
  });

  it('a header that gains an action takes the second line too', async () => {
    room = 560;
    titleW = 300;
    const { rerender } = render(<PageHeader title="Computers" actions={buttons(2)} />);
    await measure();
    expect(row()).not.toHaveAttribute('data-crowded');
    rerender(<PageHeader title="Computers" actions={buttons(3)} />);
    await measure();
    expect(row()).toHaveAttribute('data-crowded');
  });
});

describe('the tab strip offset', () => {
  it('follows a change of position made by a class alone (nothing resized, no observer fired)', () => {
    room = 900;
    titleW = 100;
    const { rerender } = render(
      <div data-testid="host">
        <DetailHeader title="x" />
      </div>,
    );
    const host = document.querySelector('[data-testid="host"]') as HTMLElement;
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('64px');
    rerender(
      <div data-testid="host">
        <DetailHeader title="x" className="flat" />
      </div>,
    );
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('0px');
    rerender(
      <div data-testid="host">
        <DetailHeader title="x" />
      </div>,
    );
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('64px');
  });

  it('is published where nothing can be observed too', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    render(
      <div data-testid="host">
        <DetailHeader title="x" />
      </div>,
    );
    const host = document.querySelector('[data-testid="host"]') as HTMLElement;
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('64px');
  });

  it('follows the page to phone width and back: there the header scrolls away, at the same height', async () => {
    mainW = 900;
    render(
      <div id="hub-main">
        <div data-testid="host">
          <DetailHeader title="x" />
        </div>
      </div>,
    );
    await measure();
    const host = document.querySelector('[data-testid="host"]') as HTMLElement;
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('64px');
    mainW = 500;
    await measure();
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('0px');
    mainW = 900;
    await measure();
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('64px');
  });

  it('a header leaving gives back what the parent had, and leaves a value another header wrote', () => {
    room = 900;
    titleW = 100;
    const host = document.createElement('div');
    host.style.setProperty('--detail-head-live', '12px');
    document.body.appendChild(host);
    const first = render(<DetailHeader title="x" />, { container: host });
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('64px');
    first.unmount();
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('12px');
    host.remove();
    const host2 = document.createElement('div');
    document.body.appendChild(host2);
    const second = render(<DetailHeader title="y" />, { container: host2 });
    host2.style.setProperty('--detail-head-live', '99px'); // another writer
    second.unmount();
    expect(host2.style.getPropertyValue('--detail-head-live')).toBe('99px');
    host2.remove();
  });
});
