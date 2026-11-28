// BrandMark: the Hoody Hub logo as one kit treatment (the sidebar, the lock screen, an auth card): the brand's
// horizontal art in one decorative SVG filled with currentColor, and the name as one line of visually hidden text, so a
// reader gets "Hoody Hub".
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BrandMark } from '@kit';
import { BRAND_MARK_PATH, BRAND_WIDTH, HOODY_32_MARK_PATH } from './BrandMark';

const brandIn = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-brand-mark]');
const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(readFileSync(join(import.meta.dirname, 'BrandMark.module.css'), 'utf8'));
const tokens = strip(readFileSync(join(import.meta.dirname, '..', 'tokens.css'), 'utf8'));
const rule = (sel: string) => new RegExp(`(?:^|\\})\\s*${sel.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('BrandMark', () => {
  it('draws the whole logo as one hidden SVG and names it "Hoody Hub" in text', () => {
    const { container } = render(<BrandMark />);
    const b = brandIn(container);
    expect(b?.getAttribute('data-brand-mark')).toBe('sm');
    expect(b?.textContent).toBe('Hoody Hub');
    const svgs = b!.querySelectorAll('svg');
    expect(svgs).toHaveLength(1);
    expect(svgs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(svgs[0]).toHaveAttribute('viewBox', `0 0 ${BRAND_WIDTH.hub} 64`);
    // The square with the h cut out, then H o o d y and H u b.
    const paths = svgs[0]!.querySelectorAll('path');
    expect(paths[0]).toHaveAttribute('d', BRAND_MARK_PATH);
    expect(paths).toHaveLength(9);
    for (const p of paths) expect(p).toHaveAttribute('fill-rule', 'evenodd');
    // The Hoody Hub lockup: the words 8 px after the 24 px square (21 1/3 of the 64 units, the art's 20 plus 1 1/3).
    expect(svgs[0]!.querySelector('g')).toHaveAttribute('transform', 'translate(1.33333333 0) translate(84 34) scale(1.2) translate(-84 -34)');
    expect(BRAND_WIDTH.hub).toBeCloseTo(331.21 + 4 / 3, 5);
    // No colour in the drawing: the CSS fills it with the text colour.
    expect(container.querySelector('[fill]')).toBeNull();
    expect(container.querySelector('[style]')).toBeNull();
  });

  it('hub off: the mark and "Hoody", the drawing cut after the y', () => {
    const { container } = render(<BrandMark hub={false} />);
    const b = brandIn(container);
    expect(b?.textContent).toBe('Hoody');
    expect(b!.querySelector('svg')).toHaveAttribute('viewBox', `0 0 ${BRAND_WIDTH.hoody} 64`);
    expect(b!.querySelectorAll('path')).toHaveLength(6);
    // The Hoody-only logo keeps the art's own spacing (the sign-in card's and the lock screen's).
    expect(b!.querySelector('g')).toHaveAttribute('transform', 'translate(84 34) scale(1.2) translate(-84 -34)');
  });

  it('words off: the mark alone, no text', () => {
    const { container } = render(<BrandMark words={false} />);
    const b = brandIn(container);
    expect(b?.textContent).toBe('');
    expect(b?.querySelectorAll('svg')).toHaveLength(1);
    expect(b!.querySelector('svg')).toHaveAttribute('viewBox', '0 0 64 64');
    expect(b!.querySelectorAll('path')).toHaveLength(1);
  });

  it.each([
    [{}, 'hub'],
    [{ hub: false }, 'hoody'],
    [{ words: false }, 'mark'],
    [{ size: 'lg' as const }, 'hub'],
    [{ size: 'lg' as const, words: false }, 'mark'],
  ])('data-brand-art names the drawing: %o is %s, on the 64-unit art', (props, art) => {
    const b = brandIn(render(<BrandMark {...props} />).container);
    expect(b).toHaveAttribute('data-brand-art', art);
    expect(b!.querySelector('svg')!.getAttribute('viewBox')).toMatch(/ 64$/);
  });

  it('lg without "Hub" is the stock Hoody 32 lockup: 112 x 32, the uppercase H cut out (evenodd), "Hoody" in text', () => {
    const b = brandIn(render(<BrandMark size="lg" hub={false} />).container);
    expect(b).toHaveAttribute('data-brand-mark', 'lg');
    expect(b).toHaveAttribute('data-brand-art', 'hoody-32');
    const svgs = b!.querySelectorAll('svg');
    expect(svgs).toHaveLength(1);
    expect(svgs[0]).toHaveAttribute('viewBox', '0 0 112 32');
    expect(svgs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(svgs[0]).toHaveAttribute('focusable', 'false');
    const paths = [...svgs[0]!.querySelectorAll('path')];
    expect(paths).toHaveLength(6);
    expect(paths[0]).toHaveAttribute('d', HOODY_32_MARK_PATH);
    expect(paths.every((p) => p.getAttribute('fill') === null && p.getAttribute('fill-rule') === 'evenodd')).toBe(true);
    expect(b!.textContent).toBe('Hoody');
  });

  it('the stock H is the media-kit file\'s five rects (the fourth turned 90 degrees about (23, 17))', () => {
    const rects = [...HOODY_32_MARK_PATH.matchAll(/M(\d+) (\d+)h(-?\d+)v(\d+)/g)].map((m) => {
      const [x, y, w, h] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
      return w < 0 ? [x + w, y, -w, h] : [x, y, w, h];
    });
    // The file: (5,5,4,12) (5,21,4,6) (23,5,4,12) rotate(90 23 17) of (23,17,4,14) = (9,17,14,4), (23,21,4,6); the square first.
    expect(rects).toEqual([[0, 0, 32, 32], [5, 5, 4, 12], [5, 21, 4, 6], [23, 5, 4, 12], [9, 17, 14, 4], [23, 21, 4, 6]]);
  });

  it('lg says so on the element, and a caller class is kept', () => {
    const { container } = render(<BrandMark size="lg" className="mine" />);
    const b = brandIn(container);
    expect(b?.getAttribute('data-brand-mark')).toBe('lg');
    expect(b).toHaveClass('mine');
  });

  it('the heights come from tokens (24 px sm, 32 px lg), the width from the drawing, the fill from the text colour', () => {
    expect(/(?:^|\n)\s*--brand-h:\s*24px;/.test(tokens)).toBe(true);
    expect(/(?:^|\n)\s*--icon-xl:\s*32px;/.test(tokens)).toBe(true);
    expect(rule('.art')).toMatch(/inline-size:\s*auto;[\s\S]*block-size:\s*var\(--brand-h\);[\s\S]*fill:\s*currentcolor;/);
    expect(rule('.lg .art')).toMatch(/block-size:\s*var\(--icon-xl\);/);
  });
});
