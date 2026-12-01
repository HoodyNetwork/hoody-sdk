// Vitest: WorldArt is a picture and nothing else: hidden from assistive technology, no text, nothing focusable, the
// dotted world and the Hoody mark drawn from the kit's own shapes, tokens only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HUB_MARK_PARTS } from '../hubMark.pure';
import { WorldArt } from './WorldArt';
import { WorldArt as TermWorldArt } from './WorldArt.term';
import { isLand, worldPath } from './worldDots';

const css = readFileSync(join(__dirname, 'WorldArt.module.css'), 'utf8');

describe('WorldArt', () => {
  it.each(['mark', 'computer', 'waiting'] as const)('%s is decorative: aria-hidden, no text, no focus stop, no inline style', (variant) => {
    const { container } = render(<WorldArt variant={variant} />);
    const art = container.querySelector('[data-world-art]') as HTMLElement;
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.textContent).toBe('');
    expect(art.querySelector('text, title, desc, a, button, [tabindex], style, [style]')).toBeNull();
    expect(art.querySelector('svg')?.getAttribute('focusable')).toBe('false');
  });

  it('draws the dotted world and the Hoody mark (the kit shapes, not copies)', () => {
    const { container } = render(<WorldArt />);
    const d = [...container.querySelectorAll('path')].map((p) => p.getAttribute('d'));
    expect(d).toContain(worldPath());
    for (const part of HUB_MARK_PARTS) expect(d).toContain(part);
  });

  // The shared 16-grid Hub mark, scaled so its square paints where the 24-grid icon's 22-unit
  // square did (1/24 of the box in on every edge): the same footprint on the map and on the card.
  it.each([
    ['mark', 528, 88, 40],
    ['computer', 488, 75, 14],
    ['waiting', 488, 75, 14],
  ] as const)('%s: the 16-grid mark, its square inset 1/24 of its box', (variant, x, y, side) => {
    const { container } = render(<WorldArt variant={variant} />);
    const plate = [...container.querySelectorAll('svg > g > rect')].find((r) => r.getAttribute('width') === '16')!;
    expect(plate).toBeDefined();
    expect([plate.getAttribute('x'), plate.getAttribute('y'), plate.getAttribute('height')]).toEqual(['0', '0', '16']);
    const inset = side / 24;
    expect(plate.parentElement!.getAttribute('transform')).toBe(`translate(${x + inset} ${y + inset}) scale(${(side - 2 * inset) / 16})`);
    expect([...plate.parentElement!.querySelectorAll('path')].map((p) => p.getAttribute('d'))).toEqual([...HUB_MARK_PARTS]);
  });

  it('CSS: token colours only, one picture drawn left to right', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
    expect(css).toMatch(/direction: ltr;/);
    expect(css).toMatch(/\.plate \{\s*fill: var\(--hx-acc\);/);
    expect(css).toMatch(/\.cut \{\s*fill: var\(--hx-acc-ink\);/);
    // The ring's slow loop stops for reduced motion and in performance mode.
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.ring \{\s*animation: none;/);
    expect(css).toMatch(/:root\[data-hx-perf\] \.ring \{\s*animation: none;/);
  });

  it('computer: a small card with no words carries the mark, its first tile lit', () => {
    const { container } = render(<WorldArt variant="computer" />);
    expect(container.querySelector('[data-world-art]')?.getAttribute('data-world-art')).toBe('computer');
    expect(container.querySelectorAll('rect').length).toBeGreaterThanOrEqual(6);
    expect(container.textContent).toBe('');
  });

  it('waiting: the computer card with rings, land dots that light in turn and a glow per tile; nothing that measures', () => {
    const { container } = render(<WorldArt variant="waiting" />);
    const art = container.querySelector('[data-world-art]') as HTMLElement;
    expect(art.getAttribute('data-world-art')).toBe('waiting');
    const cls = (el: Element) => el.getAttribute('class') ?? '';
    // Three rings from the pin, each its own place in the loop.
    const waves = [...art.querySelectorAll('circle')].filter((c) => /\bwave\b|_wave_/.test(cls(c)));
    expect(waves).toHaveLength(3);
    expect(new Set(waves.map(cls)).size).toBe(3);
    // The dots that light: every one sits on a land cell of the map, outside the card, each with its own turn.
    const dots = [...art.querySelectorAll('rect')].filter((r) => /\bseek\b|_seek_/.test(cls(r)));
    expect(dots).toHaveLength(18);
    expect(new Set(dots.map(cls)).size).toBe(18);
    const card = [...art.querySelectorAll('rect')].find((r) => /\bcard\b|_card_/.test(cls(r))) as SVGRectElement;
    const num = (el: Element, a: string) => Number(el.getAttribute(a));
    for (const d of dots) {
      const col = (num(d, 'x') - 1) / 8;
      const row = (num(d, 'y') - 1) / 8;
      expect(Number.isInteger(col) && Number.isInteger(row)).toBe(true);
      expect(isLand(col, row)).toBe(true);
      const inside = num(d, 'x') + 6 > num(card, 'x') && num(d, 'x') < num(card, 'x') + num(card, 'width') && num(d, 'y') + 6 > num(card, 'y') && num(d, 'y') < num(card, 'y') + num(card, 'height');
      expect(inside).toBe(false);
    }
    // A glow over each of the three tiles.
    expect([...art.querySelectorAll('rect')].filter((r) => /\bglow\b|_glow_/.test(cls(r)))).toHaveLength(3);
    // No measure of progress: no bar, no role, no number, no words.
    expect(art.querySelector('[role], progress, meter, text, line, [stroke-dasharray]')).toBeNull();
    expect(art.textContent).toBe('');
    // The still variants draw none of it.
    const still = render(<WorldArt variant="computer" />).container;
    expect([...still.querySelectorAll('circle, rect')].some((el) => /wave|seek|glow/.test(cls(el)))).toBe(false);
  });

  it('waiting CSS: slow seamless loops from the duration tokens, a finished still picture, stopped for reduced motion and performance mode', () => {
    const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (sel: string) => plain.match(new RegExp(`^${sel.replace(/\./g, '\\.')} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
    // Every loop is a multiple of the pulse token (seconds, not flicker) and runs forever.
    expect(rule('.wave')).toMatch(/animation: world-art-wave calc\(8 \* var\(--dur-pulse\)\) linear infinite;/);
    expect(rule('.seek')).toMatch(/animation: world-art-seek calc\(12 \* var\(--dur-pulse\)\) var\(--ease-in-out\) infinite;/);
    expect(rule('.glow')).toMatch(/animation: world-art-glow calc\(6 \* var\(--dur-pulse\)\) var\(--ease-in-out\) infinite;/);
    // Seamless: each loop ends where it began (the ring gone at both ends, the dot dark, the glow at its low).
    const frames = (name: string) => plain.slice(plain.indexOf(`@keyframes ${name}`), plain.indexOf('@', plain.indexOf(`@keyframes ${name}`) + 1));
    expect(frames('world-art-wave')).toMatch(/0% \{\s*opacity: 0;[^}]*\}[\s\S]*100% \{\s*opacity: 0;/);
    expect(frames('world-art-seek')).toMatch(/0% \{\s*opacity: 0;[\s\S]*100% \{\s*opacity: 0;/);
    expect(frames('world-art-glow')).toMatch(/0%,\s*100% \{\s*opacity: 0\.1;/);
    // The loops start mid-way (negative delays), so the first frame is already in motion.
    expect(rule('.wave1')).toMatch(/animation-delay: calc\(-8 \* var\(--dur-pulse\) \/ 3\);/);
    expect(rule('.seek')).toMatch(/animation-delay: calc\(\(var\(--seek-at\) \+ var\(--seek-turn\) - 12\) \* var\(--dur-pulse\)\);/);
    // Every glow is part-way through its 6-pulse turn; the first starts at its brightest (half-way), as in the still picture.
    for (const [sel, at] of [['.glow0', '3'], ['.glow1', '0.7'], ['.glow2', '4.6']] as const) {
      expect(rule(sel)).toMatch(new RegExp(`animation-delay: calc\\(-${at.replace('.', '\\.')} \\* var\\(--dur-pulse\\)\\);`));
    }
    // The still picture is whole: three rings at rest, the dots lit by distance, the first tile lit.
    for (const [sel, opacity] of [['.wave0', '0.7'], ['.wave1', '0.42'], ['.wave2', '0.2'], ['.seek0', '0.3'], ['.seek1', '0.5'], ['.seek2', '0.85'], ['.glow0', '1']] as const) {
      expect(rule(sel)).toMatch(new RegExp(`opacity: ${opacity.replace('.', '\\.')};`));
    }
    // Stopped, not slowed.
    const reduce = plain.slice(plain.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const sel of ['.ring', '.wave', '.seek', '.glow']) expect(reduce).toMatch(new RegExp(`\\${sel} \\{\\s*animation: none;`));
    expect(plain).toMatch(/:root\[data-hx-perf\] \.wave,\s*:root\[data-hx-perf\] \.seek,\s*:root\[data-hx-perf\] \.glow \{\s*animation: none;/);
    // No timer, no dashes, nothing drawn by script.
    expect(plain).not.toMatch(/stroke-dasharray|steps\(/);
  });

  it('waiting with children: the picture gets more room beside the words, and a taller band above them (CSS)', () => {
    const { container } = render(<WorldArt variant="waiting"><p>words</p></WorldArt>);
    const row = container.firstElementChild as HTMLElement;
    expect(row.className).toMatch(/rowWide/);
    expect(row.children[1]?.className).toMatch(/sideWide/);
    const plain = render(<WorldArt variant="computer"><p>words</p></WorldArt>).container.firstElementChild as HTMLElement;
    expect(plain.className).not.toMatch(/rowWide/);
    expect(plain.children[1]?.className).not.toMatch(/sideWide/);
    expect(css).toMatch(/\.rowWide \{\s*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 560px\);/);
    const narrow = css.slice(css.indexOf('@container content (width < 860px)'));
    expect(narrow).toMatch(/\.rowWide \{\s*grid-template-columns: minmax\(0, 1fr\);/);
  });

  it('with children: the content at the start, the picture after it; stacked above it where there is no room (CSS)', () => {
    const { container } = render(<WorldArt variant="computer"><p>words</p></WorldArt>);
    const row = container.firstElementChild as HTMLElement;
    expect(row.children).toHaveLength(2);
    expect(row.children[0]?.textContent).toBe('words');
    expect(row.children[1]?.getAttribute('aria-hidden')).toBe('true');
    expect(row.querySelector('[style]')).toBeNull();
    const narrow = css.slice(css.indexOf('@container content (width < 860px)'));
    expect(narrow).toMatch(/\.row \{\s*grid-template-columns: minmax\(0, 1fr\);/);
    expect(narrow).toMatch(/\.side \{\s*order: -1;/);
    expect(css).not.toMatch(/-(left|right)\b|row-reverse/);
  });

  it('align="start": content and picture at the top of the row (content that opens grows downward); centred by default', () => {
    const start = render(<WorldArt variant="computer" align="start"><p>words</p></WorldArt>).container.firstElementChild as HTMLElement;
    expect(start.className).toMatch(/rowStart/);
    const centred = render(<WorldArt variant="computer"><p>words</p></WorldArt>).container.firstElementChild as HTMLElement;
    expect(centred.className).not.toMatch(/rowStart/);
    expect(css).toMatch(/\.row \{[^}]*align-items: center;/);
    expect(css).toMatch(/\.rowStart \{\s*align-items: start;/);
  });

  it('place="above": the picture is a band above the content at every width, not only on a narrow page; beside by default', () => {
    const above = render(<WorldArt place="above"><p>words</p></WorldArt>).container.firstElementChild as HTMLElement;
    expect(above.className).toMatch(/rowAbove/);
    expect(above.children[0]?.textContent).toBe('words');
    const beside = render(<WorldArt><p>words</p></WorldArt>).container.firstElementChild as HTMLElement;
    expect(beside.className).not.toMatch(/rowAbove/);
    // Outside any container query: one column, the picture ordered first.
    const wide = css.slice(0, css.indexOf('@container content (width < 860px)'));
    expect(wide).toMatch(/\.rowAbove,\s*\.rowAbove\.rowWide \{\s*grid-template-columns: minmax\(0, 1fr\);/);
    expect(wide).toMatch(/\.rowAbove > \.side \{\s*order: -1;/);
  });

  it('the terminal draws only what the picture stands beside', () => {
    expect(render(<TermWorldArt />).container.innerHTML).toBe('');
    expect(render(<TermWorldArt variant="computer"><p>words</p></TermWorldArt>).container.innerHTML).toBe('<p>words</p>');
    expect(render(<TermWorldArt variant="waiting"><p>words</p></TermWorldArt>).container.innerHTML).toBe('<p>words</p>');
  });
});
