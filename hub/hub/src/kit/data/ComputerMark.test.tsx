// ComputerMark: the square mark that says WHICH computer (round = its state).
// The mark normalises its own colour: a raw value given straight to the prop never reaches a style.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ComputerMark } from '@kit';
import { PRESET_COLORS } from '../forms/ColorPicker.pure';
import s from './ComputerMark.module.css';
import { ComputerSign, ComputerSignSizeContext, inkOn } from './ComputerSign';

const markIn = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-computer-color]');

describe('ComputerMark', () => {
  it('draws the computer colour as `--computer` and `data-computer-color`, hidden from assistive tech', () => {
    const { container } = render(<ComputerMark color="#3B82F6" />);
    const m = markIn(container);
    expect(m?.getAttribute('data-computer-color')).toBe('#3B82F6');
    expect(m?.style.getPropertyValue('--computer')).toBe('#3B82F6');
    expect(m).toHaveAttribute('aria-hidden', 'true');
    expect(m?.textContent).toBe('');
  });

  it('normalises what it is given: lower case, no #, and the 3-digit form all draw #RRGGBB', () => {
    for (const [given, drawn] of [['#3b82f6', '#3B82F6'], ['3b82f6', '#3B82F6'], ['#abc', '#AABBCC']] as const) {
      const { container, unmount } = render(<ComputerMark color={given} />);
      expect(markIn(container)?.style.getPropertyValue('--computer')).toBe(drawn);
      expect(markIn(container)?.getAttribute('data-computer-color')).toBe(drawn);
      unmount();
    }
  });

  it('a hostile or missing colour, given straight to the prop, draws nothing at all (no style carries it)', () => {
    for (const color of ['red;x:url()', 'url(x)', '#fff;background:url()', 'red', '#12345', '', undefined, null]) {
      const { container, unmount } = render(<ComputerMark color={color} />);
      expect(container.innerHTML).toBe('');
      unmount();
    }
  });

  it('is a computer’s sign at the size of the text: 16 px, 20 px in a title line', () => {
    const sm = markIn(render(<ComputerMark color="#112233" />).container);
    const md = markIn(render(<ComputerMark color="#112233" size="md" />).container);
    expect(sm).toHaveAttribute('data-computer-sign', '16');
    expect(md).toHaveAttribute('data-computer-sign', '20');
    expect(sm?.querySelector('svg')).not.toBeNull();
  });

  it('plain, for a project or a realm, is the bare colour: no computer in it, in two sizes', () => {
    const sm = markIn(render(<ComputerMark color="#112233" plain />).container);
    const md = markIn(render(<ComputerMark color="#112233" plain size="md" />).container);
    expect(sm?.querySelector('svg')).toBeNull();
    expect(sm).toHaveClass(s.mark as string);
    expect(sm).not.toHaveClass(s.md as string);
    expect(md).toHaveClass(s.mark as string, s.md as string);
  });

  it('the md mark normalises its colour too: a short or lower-case value draws #RRGGBB on both outputs', () => {
    for (const [given, drawn] of [['#abc', '#AABBCC'], ['3b82f6', '#3B82F6']] as const) {
      const { container, unmount } = render(<ComputerMark color={given} size="md" />);
      const md = markIn(container);
      expect(md?.getAttribute('data-computer-color')).toBe(drawn);
      expect(md?.style.getPropertyValue('--computer')).toBe(drawn);
      unmount();
    }
  });
});

const light = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const INK = { light: '#FFFFFF', dark: '#141413' } as const;

// The one sign of a computer, which the mark, the rows, the pickers and the menu all draw.
describe('ComputerSign', () => {
  it('its drawing keeps 3:1 on every colour: the ones offered, every grey, and a grid over all colours', () => {
    const two = (n: number) => n.toString(16).padStart(2, '0');
    const greys = Array.from({ length: 256 }, (_, i) => `#${two(i)}${two(i)}${two(i)}`);
    const steps = [0, 51, 102, 153, 204, 255];
    const grid = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${two(r)}${two(g)}${two(b)}`)));
    for (const hex of [...PRESET_COLORS, ...greys, ...grid]) expect(contrast(hex, INK[inkOn(hex)]), hex).toBeGreaterThanOrEqual(3);
  });

  it('draws the same whole computer in every size, as wide as high', () => {
    const drawn = ([16, 20, 24, 36] as const).map((size) => {
      const svg = render(<ComputerSign color="#3B82F6" size={size} />).container.querySelector('svg')!;
      const [, , wide, high] = svg.getAttribute('viewBox')!.split(' ');
      expect(wide).toBe(high);
      expect(svg).toHaveAttribute('width', String(size));
      expect(svg).toHaveAttribute('height', String(size));
      return svg.innerHTML;
    });
    expect(new Set(drawn).size).toBe(1);
    // Two drawings: the screen as a line, the keyboard filled in three parts.
    const [screen, keys, ...more] = render(<ComputerSign color="#3B82F6" />).container.querySelectorAll('path');
    expect(more).toEqual([]);
    expect(screen).not.toHaveAttribute('fill');
    expect(keys).toHaveAttribute('fill', 'currentColor');
    expect(keys!.getAttribute('d')!.match(/M/g)).toHaveLength(3);
  });

  it('takes the size of the place it stands in, and says when its computer does not run', () => {
    const { container } = render(<ComputerSignSizeContext value={16}><ComputerSign color="#3B82F6" size={24} off /></ComputerSignSizeContext>);
    expect(container.firstElementChild).toHaveAttribute('data-computer-sign', '16');
    expect(container.firstElementChild).toHaveAttribute('data-off', 'true');
  });
});

// The stylesheet's own rules (jsdom computes no CSS; the browser spec ComputerMark.spec.ts measures them drawn).
describe('ComputerMark stylesheet', () => {
  const read = async (rel: string) => (await import('node:fs')).readFileSync(new URL(rel, import.meta.url), 'utf8');

  it('draws a rounded square with the ring token, and only the mark leaf is exempt from forced colours', async () => {
    const css = await read('./ComputerMark.module.css');
    const mark = /\.mark\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(mark).toMatch(/border-radius:\s*var\(--r-swatch\)/);
    expect(mark).toMatch(/background:\s*var\(--computer\)/);
    expect(mark).toMatch(/box-shadow:\s*inset 0 0 0 var\(--bw\) var\(--hx-swatch-ring\)/);
    const forced = /@media \(forced-colors: active\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(forced).toMatch(/\.mark\s*\{[^}]*forced-color-adjust:\s*none/);
    expect(forced).toMatch(/\.mark\s*\{[^}]*box-shadow:\s*inset 0 0 0 var\(--bw\) canvastext/);
    // forced-color-adjust inherits: it is on the leaf mark and nowhere else in the file.
    expect(css.match(/forced-color-adjust/g)).toHaveLength(1);
  });

  it('the ring token exists in both themes, and the swatch radius is 3 px', async () => {
    const tokens = await read('../tokens.css');
    const dark = tokens.slice(tokens.indexOf(':root[data-hx-theme="dark"] {'));
    const light = tokens.slice(0, tokens.indexOf(':root[data-hx-theme="dark"] {'));
    expect(light).toMatch(/--hx-swatch-ring:\s*rgb\(0 0 0 \/ 22%\);/);
    expect(dark.slice(0, dark.indexOf('\n}'))).toMatch(/--hx-swatch-ring:\s*rgb\(255 255 255 \/ 28%\);/);
    expect(light).toMatch(/--r-swatch:\s*2px;/);
  });
});
