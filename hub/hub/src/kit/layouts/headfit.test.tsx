// Vitest: detail and page headers fit their OWN width, not the page region. The head's box and the boxes of what it holds
// are measured (ResizeObserver): where the actions would leave a detail's name less than 200 px, or a page's title and
// actions do not fit side by side, the title takes its own line and the actions the line below; they go back when the box
// grows. A detail's facts leave the name's line where they do not fit. A detail header tells the tab strip under it how far
// down to stick (its height while it sticks, 0 once it scrolls away), so a header that wraps never leaves a gap or an overlap.
// DetailBody and DetailFooter are the kit's body inset and notice-above-actions footer.
//
// jsdom has no layout, so the widths are given here: the head's box is `room`, the other boxes have one width each.
import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DetailBody, DetailFooter, DetailHeader } from './ListDetailPage';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const ACTIONS = 300;
const END = 40;
let room = 0;
let titleW = 0;
let factsRoom = 0;
let headH = 64;
let headPos = 'sticky';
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
  if (el.matches('header')) return room;
  if (el.matches('.detailActions, .actions')) return ACTIONS;
  if (el.matches('.detailEnd')) return END;
  if (el.matches('.detailRoom')) return factsRoom;
  if (el.matches('.detailMeta')) return 150;
  if (el.matches('.titles')) return titleW;
  if (el.matches('[data-head-gap]')) return 8;
  return 0;
}

let realStyle: typeof window.getComputedStyle;
beforeEach(() => {
  observers.clear();
  room = 0;
  titleW = 0;
  factsRoom = 400;
  headH = 64;
  headPos = 'sticky';
  vi.stubGlobal('ResizeObserver', SizedObserver);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('detailHeader') ? headH : 0;
  });
  realStyle = window.getComputedStyle;
  window.getComputedStyle = ((el: Element) => {
    const cs = realStyle(el);
    if (!el.classList.contains('detailHeader')) return cs;
    return new Proxy(cs, { get: (t, k) => (k === 'position' ? headPos : Reflect.get(t, k)) });
  }) as typeof window.getComputedStyle;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.getComputedStyle = realStyle;
});

/** Gives the head another width and tells every observer. */
async function resize(w: number) {
  room = w;
  await measure();
}

const actions = <button type="button">Run</button>;

describe('DetailHeader fits its own pane', () => {
  const header = () => document.querySelector('.detailHeader') as HTMLElement;

  it('keeps one line while the name has its room, stacks when squeezed below 200 px, and goes back when the pane grows', async () => {
    render(<DetailHeader title="nightly-backup" actions={actions} />);
    await resize(900);
    expect(header()).not.toHaveClass('detailStacked');
    await resize(499); // 199 px for the name
    expect(header()).toHaveClass('detailStacked');
    await resize(500);
    expect(header()).not.toHaveClass('detailStacked');
  });

  it('counts the end buttons too, and a header without page buttons never stacks', async () => {
    const menu = [{ id: 'rename', label: 'Rename', onAction: () => undefined }];
    const { rerender } = render(<DetailHeader title="nightly-backup" actions={actions} menu={menu} />);
    await resize(539);
    expect(header()).toHaveClass('detailStacked');
    await resize(540);
    expect(header()).not.toHaveClass('detailStacked');
    rerender(<DetailHeader title="nightly-backup" menu={menu} />);
    await resize(220);
    expect(header()).not.toHaveClass('detailStacked');
  });

  it('facts that do not fit beside the name stand under the header, and go back', async () => {
    render(<DetailHeader title="web" meta={<a href="/servers">Host of atlas</a>} />);
    await resize(900);
    expect(header()).toContainElement(screen.getByRole('link'));
    factsRoom = 149;
    await measure();
    expect(header()).not.toContainElement(screen.getByRole('link'));
    expect(screen.getByRole('link').closest('.detailFacts')).toBe(header().nextElementSibling);
    factsRoom = 150;
    await measure();
    expect(header()).toContainElement(screen.getByRole('link'));
  });

  it('tells the tab strip its height while it sticks, follows it, and says 0 once it scrolls away', async () => {
    const { unmount } = render(
      <div data-testid="host">
        <DetailHeader title="web" actions={actions} />
      </div>,
    );
    const host = screen.getByTestId('host');
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('64px');
    headH = 112;
    await resize(900);
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('112px');
    headPos = 'static';
    headH = 140;
    await resize(600);
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('0px');
    unmount();
    expect(host.style.getPropertyValue('--detail-head-live')).toBe('');
  });

  it('a stuck tab strip uses the measured height before its host guess', () => {
    const css = readFileSync(join(__dirname, '../controls/Tabs.module.css'), 'utf8');
    expect(css).toMatch(/\.sticky\s*\{[^}]*inset-block-start:\s*var\(--detail-head-live,\s*var\(--tabs-sticky-top,\s*0\)\)/);
  });
});

describe('PageHeader fits its own width', () => {
  const row = () => document.querySelector('[data-head-row]') as HTMLElement;

  it('stands the actions under the title when the two do not fit side by side, and goes back', async () => {
    titleW = 300;
    render(<PageHeader title="Computers" actions={actions} />);
    await resize(608); // the title, one gap, the actions
    expect(row()).not.toHaveAttribute('data-crowded');
    await resize(607);
    expect(row()).toHaveAttribute('data-crowded');
    await resize(608);
    expect(row()).not.toHaveAttribute('data-crowded');
  });
});

describe('DetailBody and DetailFooter', () => {
  it('the body starts at the pane inset, the same as the header', () => {
    render(<DetailBody>facts</DetailBody>);
    expect(screen.getByText('facts')).toHaveClass('detailBody');
    const css = readFileSync(join(__dirname, 'ListDetailPage.module.css'), 'utf8');
    expect(css).toMatch(/\.detailBody\s*\{[^}]*padding:[^;]*var\(--pane-inset,\s*var\(--sp-5\)\)/);
  });

  it('the notice is a full-width line above the actions, and a narrow footer gives each action its own line', () => {
    render(
      <DetailFooter notice="You're $4.10 short">
        <button type="button">Add funds</button>
        <button type="button">Rent this server</button>
      </DetailFooter>,
    );
    const notice = screen.getByText("You're $4.10 short");
    const add = screen.getByRole('button', { name: 'Add funds' });
    expect(notice).toHaveClass('footerNotice');
    expect(notice.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(add.parentElement).toHaveClass('footerActions');
    const css = readFileSync(join(__dirname, 'ListDetailPage.module.css'), 'utf8');
    expect(css).toMatch(/\.footerNotice\s*\{[^}]*flex:\s*1 1 100%/);
    // Narrow: the buttons grow and share the row while they fit, wrapping to a row each when they do not.
    // 392: the room left in a 432 px pane, whose footer pays the pane's own inset on both sides.
    expect(css).toMatch(/@container detailfoot \(width < 392px\)\s*\{\s*\.footerActions > \*\s*\{[^}]*flex:\s*1 1 auto/);
    expect(css).toMatch(/\.footerActions\s*\{[^}]*flex-wrap:\s*wrap/);
  });
});
