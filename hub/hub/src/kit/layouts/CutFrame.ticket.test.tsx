// CutFrame `ticket` (the Referrals page's ticket language): the outline carries two notches facing each
// other on the tear line the marked element names, mirrored in rtl; a wallet draws one ticket behind per slot (at
// most 3), the first `active` filled; the stub follows the content behind the tear line. A frame with no ticket keeps
// the plain card path.
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CutFrame, cutFramePath, pointsPath, ticketPoints, TICKET_NOTCH } from './CutFrame';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const rect = (x: number, y: number, w: number, h: number) => ({ x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON: () => ({}) }) as DOMRect;

/** A 600 x 200 frame whose stub (the marked seam element) is its last 200 px. */
function layout() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute('data-ticket')) return rect(0, 0, 600, 200);
    if (this.hasAttribute('data-ticket-seam')) return rect(400, 0, 200, 200);
    return rect(0, 0, 0, 0);
  });
}

describe('ticket geometry', () => {
  it('an inline tear line: notches at the seam, top and bottom, the corner cut at the end', () => {
    const { half: n, depth: d } = TICKET_NOTCH;
    const pts = ticketPoints(600, 200, 22, { axis: 'inline', at: 400 }, 0.5);
    expect(pts).toHaveLength(13);
    expect(pts.slice(1, 5)).toEqual([[400 - n, 0.5], [400 - n, 0.5 + d], [400 + n, 0.5 + d], [400 + n, 0.5]]);
    expect(pts[6]).toEqual([599.5, 199.5 - 22]);
    expect(pts[7]).toEqual([599.5 - 22, 199.5]);
  });

  it('a block tear line: notches on both sides at the seam', () => {
    const pts = ticketPoints(300, 260, 18, { axis: 'block', at: 160 }, 0);
    expect(pts).toHaveLength(13);
    expect(pts[2]).toEqual([300, 150]);
    expect(pts[3]).toEqual([289, 150]);
    expect(pts[11]).toEqual([11, 150]);
  });

  it('no room for the notches (or no seam): the plain cut outline', () => {
    expect(ticketPoints(600, 200, 22, null, 0.5)).toHaveLength(5);
    expect(ticketPoints(600, 200, 22, { axis: 'inline', at: 585 }, 0.5)).toHaveLength(5);
    expect(pointsPath(ticketPoints(420, 300, 16, null, 0.5), 420, false)).toBe('M0.5 0.5L419.5 0.5L419.5 283.5L403.5 299.5L0.5 299.5Z');
  });

  it('rtl mirrors the outline, so the cut corner sits at the inline end (the left)', () => {
    const d = pointsPath(ticketPoints(100, 50, 8, null, 0), 100, true);
    expect(d).toBe('M100 0L0 0L0 42L8 50L100 50Z');
  });
});

describe('CutFrame ticket', () => {
  it('draws the notched outline and perforation on the marked stub, the stub after the content, yours marked', () => {
    layout();
    render(
      <CutFrame cut={22} ticket={{ kind: 'wallet', owned: true }} footer={<button type="button">Copy link</button>} aria-label="Main code" role="group">
        <code>k7m2q9xa</code>
      </CutFrame>,
    );
    const f = screen.getByRole('group', { name: 'Main code' });
    expect(f.getAttribute('data-ticket')).toBe('wallet');
    expect(f.hasAttribute('data-owned')).toBe(true);
    const stub = f.querySelector('[data-ticket-seam]');
    expect(stub?.textContent).toBe('Copy link');
    // content first, then the stub
    expect(screen.getByText('k7m2q9xa').compareDocumentPosition(stub as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const path = f.querySelector('[data-cut-edge] path')?.getAttribute('d');
    expect(path).toBe(pointsPath(ticketPoints(600, 200, 22, { axis: 'inline', at: 400 }, 0.5), 600, false));
    expect(f.querySelector('[data-cut-edge] line')?.getAttribute('x1')).toBe('400.5');
  });

  it('a wallet stack: one ticket behind per slot, the nearest `active` filled, slots clamped to 3', () => {
    layout();
    const { container, rerender } = render(
      <CutFrame cut={22} ticket={{ kind: 'wallet', stack: { slots: 3, active: 2 } }} footer="Copy">
        x
      </CutFrame>,
    );
    const backs = () => [...container.querySelectorAll('[data-back]')].map((b) => `${b.getAttribute('data-back')}${b.hasAttribute('data-occupied') ? '*' : ''}`);
    expect(backs()).toEqual(['3', '2*', '1*']);
    expect(container.querySelector('[data-stack-slots]')?.getAttribute('data-stack-active')).toBe('2');
    rerender(
      <CutFrame cut={22} ticket={{ kind: 'wallet', stack: { slots: 7, active: 9 } }} footer="Copy">
        x
      </CutFrame>,
    );
    expect(backs()).toEqual(['3*', '2*', '1*']);
    rerender(
      <CutFrame cut={22} ticket={{ kind: 'wallet', stack: { slots: 1, active: 0 } }} footer="Copy">
        x
      </CutFrame>,
    );
    expect(backs()).toEqual(['1']);
    rerender(
      <CutFrame cut={22} ticket={{ kind: 'wallet', stack: { slots: 0, active: 0 } }} footer="Copy">
        x
      </CutFrame>,
    );
    expect(backs()).toEqual([]);
  });

  it('a blank ticket with no stack draws no tickets behind; a plain frame keeps the card path and renders a footer after its content', () => {
    layout();
    const { container } = render(
      <CutFrame ticket={{ kind: 'blank' }} footer="Create">
        field
      </CutFrame>,
    );
    expect(container.querySelector('[data-back]')).toBeNull();
    expect(container.querySelector('[data-ticket]')?.hasAttribute('data-owned')).toBe(false);
    vi.restoreAllMocks();
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 420);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => 300);
    const plain = render(
      <CutFrame aria-label="plain" role="group" footer="after">
        before
      </CutFrame>,
    );
    const g = plain.getByRole('group', { name: 'plain' });
    expect(g.hasAttribute('data-ticket')).toBe(false);
    expect(g.querySelector('[data-cut-edge] path')?.getAttribute('d')).toBe(cutFramePath(420, 300, 16));
    expect(g.textContent).toBe('beforeafter');
  });

  it('a seam that appears after mount is observed (a card that was loading), and a gone one is let go', () => {
    layout();
    const observed = new Set<Element>();
    class RO {
      observe(el: Element) {
        observed.add(el);
      }
      unobserve(el: Element) {
        observed.delete(el);
      }
      disconnect() {
        observed.clear();
      }
    }
    vi.stubGlobal('ResizeObserver', RO);
    const { container, rerender } = render(
      <CutFrame ticket={{ kind: 'quiet' }}>
        <p>loading</p>
      </CutFrame>,
    );
    expect([...observed].some((el) => el.hasAttribute('data-ticket-seam'))).toBe(false);
    rerender(
      <CutFrame ticket={{ kind: 'quiet' }}>
        <p data-ticket-seam="">5%</p>
      </CutFrame>,
    );
    const seam = container.querySelector('[data-ticket-seam]')!;
    expect(observed.has(seam)).toBe(true);
    rerender(
      <CutFrame ticket={{ kind: 'quiet' }}>
        <p>again</p>
      </CutFrame>,
    );
    expect(observed.has(seam)).toBe(false);
  });

  it('the corner follows the frame\'s --ticket-cut when its CSS sets one (18 px on a phone), else the cut prop', () => {
    layout();
    const { container } = render(
      <CutFrame cut={22} ticket={{ kind: 'wallet' }} footer="Copy" style={{ ['--ticket-cut' as string]: '18px' }}>
        x
      </CutFrame>,
    );
    const f = container.querySelector<HTMLElement>('[data-ticket]')!;
    expect(f.style.getPropertyValue('--cut')).toBe('18px');
    expect(f.querySelector('[data-cut-edge] path')?.getAttribute('d')).toBe(pointsPath(ticketPoints(600, 200, 18, { axis: 'inline', at: 400 }, 0.5), 600, false));
  });

  it('a ticket\'s outline takes its kind\'s line, never the panel line: the edge inherits the frame\'s colour', () => {
    const css = readFileSync(join(__dirname, 'CutFrame.module.css'), 'utf8');
    expect(css).toMatch(/\n\.edge\.ticketEdge \{\s*color: inherit;/);
    expect(css.indexOf('.edge.ticketEdge {')).toBeGreaterThan(css.indexOf('\n.edge {'));
    expect(css).toMatch(/\n\.blank,\n\.quiet,\n\.plate \{\s*color: var\(--hx-ticket-quiet-line\);/);
    expect(css).toMatch(/\n\.owned \{\s*color: var\(--hx-ticket-line\);/);
  });

  for (const active of [0, 1, 2, 3])
    it(`each ticket behind has its own mask, cut by the ticket just in front of it (${active} of 3)`, () => {
      layout();
      const { container } = render(
        <CutFrame cut={22} ticket={{ kind: 'wallet', stack: { slots: 3, active } }} footer="Copy">
          x
        </CutFrame>,
      );
      // jsdom has no layout: the step is the fallback, 8 px.
      const step = 8;
      expect(container.querySelectorAll('svg mask')).toHaveLength(3);
      expect(container.querySelectorAll('svg g[mask]')).toHaveLength(0);
      for (const k of [1, 2, 3]) {
        const back = container.querySelector(`[data-back="${k}"]`)!;
        expect(back.hasAttribute('data-occupied')).toBe(k <= active);
        const ref = back.getAttribute('mask');
        expect(ref).toMatch(new RegExp(`^url\\(#.+-${k}\\)$`));
        const m = container.querySelector(`mask[id="${ref!.slice(5, -1)}"]`)!;
        expect(m.getAttribute('data-mask-for')).toBe(String(k));
        // The cutout is the front outline moved to ticket k-1: the ticket in front (the front ticket itself for k = 1).
        expect(m.querySelector('path')!.getAttribute('d')).toBe(pointsPath(ticketPoints(600, 200, 22, null, 0), 600, false, (k - 1) * step, -(k - 1) * step));
      }
    });
});

