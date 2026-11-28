// scripts/text-scan.ts scanRenderedLayout (the hub:shots `warn:` layout lines) under happy-dom: a blue nav link in a
// table cell is the documented rule (HUB-GUIDE.md: table cells that open a page are blue), never a warning. The link is
// given a visible box and its colour is checked to resolve to the link colour, so the setup is one the removed check
// ("link-blue table cell") did reach: visible (4 px or more, on screen) and drawn in --hx-link, not the body's ink.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scanRenderedLayout } from '../../scripts/text-scan';

afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; document.head.innerHTML = ''; });

describe('scanRenderedLayout', () => {
  it('says nothing about a visible blue nav link in a table cell', () => {
    const style = document.createElement('style');
    style.textContent = ':root { --hx-link: rgb(0, 80, 220); } body { color: rgb(20, 20, 20); } a.nav { color: rgb(0, 80, 220); opacity: 1; visibility: visible; display: inline; }';
    document.head.appendChild(style);
    document.body.innerHTML = '<main id="hub-main"><table><tbody><tr><td><a class="nav" href="/computers/1">atlas</a></td></tr></tbody></table></main>';
    const link = document.querySelector('a.nav')!;
    const box = { x: 40, y: 40, left: 40, top: 40, width: 120, height: 20, right: 160, bottom: 60, toJSON: () => ({}) } as DOMRect;
    const real = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return this === link ? box : real.call(this); });
    // The removed check's own conditions hold: the probe colour (var(--hx-link, …)) is the link's, and not the ink.
    const probe = document.createElement('span');
    probe.style.color = 'var(--hx-link, var(--hx-blue-text))';
    document.body.appendChild(probe);
    const linkColour = getComputedStyle(probe).color;
    probe.remove();
    expect(linkColour).not.toBe(getComputedStyle(document.body).color);
    expect(getComputedStyle(link).color).toBe(linkColour);
    expect(link.getBoundingClientRect().width).toBeGreaterThanOrEqual(4);
    expect(Number(getComputedStyle(link).opacity)).toBeGreaterThan(0.05);
    expect(scanRenderedLayout().filter((l) => /table cell|link-blue/.test(l))).toEqual([]);
  });
});
