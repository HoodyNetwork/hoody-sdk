// Vitest: a segment's badge (a short second line, "2 months free") is the option's description, never its name, and
// rides into the Select fallback as the option's description. fit="content" keeps the track its content's width and
// measures it against its box: a track wider than the box draws the same choices as a Select.
//
// jsdom has no layout: the box is `room` wide; the track is SEG px per segment.
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

const SEG = 120;
let room = 0;
const observers: Array<{ cb: () => void; el?: Element }> = [];
const realRect = HTMLElement.prototype.getBoundingClientRect;

beforeEach(() => {
  observers.length = 0;
  room = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: () => void; el?: Element };
    constructor(cb: () => void) {
      this.o = { cb };
      observers.push(this.o);
    }
    observe(el: Element) {
      this.o.el = el;
    }
    unobserve() {}
    disconnect() {
      this.o.el = undefined;
    }
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('fit') && this.isConnected ? room : 0;
    },
  });
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const w = this.classList.contains('track') ? this.querySelectorAll('button').length * SEG : 0;
    return { x: 0, y: 0, top: 0, left: 0, right: w, bottom: 0, width: w, height: 0, toJSON: () => ({}) } as DOMRect;
  };
});

afterEach(() => {
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  HTMLElement.prototype.getBoundingClientRect = realRect;
});

function resize(w: number) {
  room = w;
  act(() => {
    for (const o of observers) if (o.el) o.cb();
  });
}

const ITEMS = [
  { id: '1', label: 'Monthly' },
  { id: '3', label: 'Quarterly', badge: 'Up to 5% off' },
  { id: '12', label: 'Yearly', badge: '2 months free' },
];

describe('SegmentedControl badge', () => {
  it('draws the badge under the label as the description, the name stays the label', () => {
    render(<SegmentedControl label="Billing term" items={ITEMS} value="12" />);
    const yearly = screen.getByRole('radio', { name: 'Yearly' });
    expect(yearly).toHaveAccessibleDescription('2 months free');
    expect(yearly.querySelector('.badge')?.textContent).toBe('2 months free');
    expect(yearly.hasAttribute('data-badge')).toBe(true);
    // An option without a badge keeps one line and no description.
    expect(screen.getByRole('radio', { name: 'Monthly' }).hasAttribute('data-badge')).toBe(false);
    expect(screen.getByRole('radiogroup', { name: 'Billing term' }).hasAttribute('data-badges')).toBe(true);
  });

  it('a track without badges carries no badge marker', () => {
    render(<SegmentedControl label="View" items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} value="a" />);
    expect(screen.getByRole('radiogroup', { name: 'View' }).hasAttribute('data-badges')).toBe(false);
  });
});

describe('SegmentedControl fit="content"', () => {
  it('keeps the segments while the track fits its box, and a Select (with the badges as descriptions) when it does not', () => {
    room = 1000;
    render(<SegmentedControl label="Billing term" items={ITEMS} value="12" fit="content" />);
    resize(1000);
    expect(screen.getByRole('radiogroup', { name: 'Billing term' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Billing term' }).className).toContain('content');
    resize(3 * SEG - 40);
    expect(screen.queryByRole('radiogroup', { name: 'Billing term' })).toBeNull();
    const select = screen.getByRole('button', { name: /Billing term/ });
    expect(select).toHaveTextContent('Yearly');
  });

  it('the default fit is unchanged: no measuring box, never a Select', () => {
    const { container } = render(<SegmentedControl label="Billing term" items={ITEMS} value="12" />);
    resize(10);
    expect(container.querySelector('.fit')).toBeNull();
    expect(screen.getByRole('radiogroup', { name: 'Billing term' })).toBeInTheDocument();
  });
});
