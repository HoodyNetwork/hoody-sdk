// Vitest: the Hub's drawings as data and as SVG: hidden from assistive technology, no words, whole pixels inside their own
// grid, yellow only as a sign, the Bot never turned round, tokens only, still without motion, and small together.
// The ready-made Bots besides: one size, one movement at most and only when seen, told apart at one pixel to a square.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { EmptyState } from '../states/States';
import { artComputerDown } from './art/computerDown';
import { artComputerNone } from './art/computerNone';
import { artComputerOff } from './art/computerOff';
import { artComputerPaused } from './art/computerPaused';
import { artComputerReady } from './art/computerReady';
import { artComputerStarting } from './art/computerStarting';
import { artHelpers } from './art/helpers';
import { artKey } from './art/key';
import { Drawing, drawingPath } from './Drawing';
import { Drawing as TermDrawing } from './Drawing.term';
import { ShellArt, type ShellPictureKind } from './ShellArt';
import s from './Drawing.module.css';
import { BOT, SMALL_BOT, WORKER, machine, type Art, type Move, type Once, type Tone } from './shapes';

const HERE = __dirname;
const files = readdirSync(join(HERE, 'art')).filter((f) => f.endsWith('.ts')).sort();
const modules = import.meta.glob<Record<string, Art>>('./art/*.ts', { eager: true });
const arts = Object.entries(modules).flatMap(([file, m]) => Object.entries(m).map(([name, art]) => ({ name, file: file.slice('./art/'.length), art })));
const css = readFileSync(join(HERE, 'Drawing.module.css'), 'utf8');
/** Drawn on the grid; every other one names an illustration (kit/illus). */
const painted = arts.filter((a) => !a.art.illus);
/** The ready-made Bots in their working clothes. */
const ready = arts.filter((a) => a.art.parts.some((p) => 'of' in p && p.of === WORKER));

interface Flat {
  tone: Tone;
  d: string;
  x: number;
  y: number;
  once?: Once;
  move?: Move;
}
type Parts = Art['parts'];
/** The parts as the component draws them: a computer opened into its own. */
const open = (parts: Parts) => parts.map((p) => ('computer' in p ? machine(p) : p));
const flat = (parts: Parts, x = 0, y = 0, own?: Tone): Flat[] =>
  open(parts).flatMap((p) => {
    if ('of' in p) return flat(p.of, x + p.at[0], y + p.at[1], p.own);
    const tone = p.tone === 'own' ? own : p.tone;
    if (tone === undefined) throw new Error(`a shape with a light of its own stands at ${x} ${y}, and its place names none`);
    return [{ tone, d: p.d, x, y, ...(p.once && { once: p.once }), ...(p.move && { move: p.move }) }];
  });

/** Every pixel a shape covers, as "x y". Boxes are read as boxes; a path is walked row by row (even-odd over its columns). */
function pixels({ d, x, y }: Flat): string[] {
  const out: string[] = [];
  if (!d.startsWith('M')) {
    const n = d.split(' ').map(Number);
    for (let i = 0; i < n.length; i += 4) for (let py = 0; py < n[i + 3]!; py++) for (let px = 0; px < n[i + 2]!; px++) out.push(`${x + n[i]! + px} ${y + n[i + 1]! + py}`);
    return out;
  }
  const rings = d.split('M').slice(1).map((sub) => {
    const points: [number, number][] = [];
    let cx = 0;
    let cy = 0;
    for (const [, op, args] of `M${sub}`.matchAll(/([MHV])([\d ]+)/g)) {
      const v = args!.trim().split(' ').map(Number);
      if (op === 'M') [cx, cy] = [v[0]!, v[1]!];
      else if (op === 'H') cx = v[0]!;
      else cy = v[0]!;
      points.push([cx, cy]);
    }
    return points;
  });
  for (let py = 0; py < 60; py++) for (let px = 0; px < 120; px++) {
    const inside = rings.some((r) => r.reduce((hit, a, i) => {
      const b = r[(i + 1) % r.length]!;
      return a[0] === b[0] && a[0] > px && Math.min(a[1], b[1]) <= py && py < Math.max(a[1], b[1]) ? !hit : hit;
    }, false));
    if (inside) out.push(`${x + px} ${y + py}`);
  }
  return out;
}

describe('the drawings', () => {
  it('one module holds one drawing, named after its file, and the barrel has them all', () => {
    expect(arts.map((a) => a.file)).toEqual(files);
    for (const a of arts) expect(a.name).toBe(`art${a.file[0]!.toUpperCase()}${a.file.slice(1, -'.ts'.length)}`);
    const barrel = readFileSync(join(HERE, '../index.ts'), 'utf8');
    for (const a of arts) expect(barrel).toContain(`export { ${a.name} } from './drawings/art/${a.file.slice(0, -'.ts'.length)}';`);
  });

  it.each(painted)('$name: whole pixels, inside its grid', ({ art }) => {
    const [w, h] = art.size;
    for (const f of flat(art.parts)) {
      if (!f.d.startsWith('M')) {
        const n = f.d.split(' ').map(Number);
        expect(n.length % 4, f.d).toBe(0);
        expect(n.every((v) => Number.isInteger(v) && v >= 0), f.d).toBe(true);
      }
      for (const p of pixels(f)) {
        const [px, py] = p.split(' ').map(Number) as [number, number];
        expect(px < w && py < h, `${f.tone} ${p} of ${w} x ${h}`).toBe(true);
      }
    }
  });

  it('yellow is 1.1:1 on a white card: a sign in a drawing, never most of it', () => {
    for (const a of painted) {
      const top = new Map<string, Tone>();
      for (const f of flat(a.art.parts)) for (const p of pixels(f)) top.set(p, f.tone);
      const lit = [...top].filter(([, tone]) => tone === 'lit').length;
      expect(lit / top.size, a.name).toBeLessThan(0.3);
    }
  });

  it.each(ready)('$name: yellow stands on the screen colour only (its soles aside)', ({ art }) => {
    const soles = new Set(art.parts.flatMap((p) => ('of' in p && p.of === WORKER ? pixels({ tone: 'lit', d: WORKER[1]!.d, x: p.at[0], y: p.at[1] }) : [])));
    const under = new Map<string, Tone>();
    for (const f of flat(art.parts)) for (const p of pixels(f)) {
      if (f.tone === 'lit' && !soles.has(p)) expect(['screen', 'lit'], `${p} is on ${under.get(p) ?? 'the card'}`).toContain(under.get(p));
      under.set(p, f.tone);
    }
  });

  it('a drawing that turns round never holds the Bot: its letter has no mirror image', () => {
    const holdsBot = (parts: Parts): boolean => open(parts).some((p) => 'of' in p && (p.of === BOT || p.of === SMALL_BOT || p.of === WORKER || holdsBot(p.of)));
    expect(arts.some((a) => holdsBot(a.art.parts))).toBe(true);
    for (const a of arts) if (a.art.mirror) expect(holdsBot(a.art.parts), a.name).toBe(false);
  });

  it('a prompt or a clock in a drawing that turns round keeps its own look', () => {
    // The prompt is the one form of `lit` that begins with its two steps; a mirrored one would read "<_".
    const PROMPT = /(\d+) (\d+) 2 2 (\d+) (\d+) 2 2 \1 (\d+) 2 2/;
    const turned = (parts: Parts): boolean => open(parts).some((p) => ('of' in p ? !p.keep && turned(p.of) : p.tone === 'lit' && PROMPT.test(p.d)));
    for (const a of arts) if (a.art.mirror) expect(turned(a.art.parts), a.name).toBe(false);
  });

  it('orange, teal and blue never carry a drawing: a few pixels of it', () => {
    // The ready-made Bots aside: they wear the colour of their mark.
    for (const a of painted.filter((x) => !ready.includes(x))) {
      const under = new Map<string, Tone>();
      for (const f of flat(a.art.parts)) for (const p of pixels(f)) under.set(p, f.tone);
      const own = [...under].filter(([, tone]) => tone === 'orange' || tone === 'teal' || tone === 'blue').length;
      expect(own / under.size, a.name).toBeLessThan(0.3);
    }
  });

  it('each stays within 2 KB of source, and all of them with their component and their styles under 96 KB', () => {
    // A picture that needs more is a scene in its page's folder (app/conformance.scenes.test.ts).
    const size = (f: string) => readFileSync(join(HERE, f)).length;
    expect(files.filter((f) => size(`art/${f}`) > 2 * 1024)).toEqual([]);
    expect([...files.map((f) => `art/${f}`), 'shapes.ts', 'Drawing.tsx', 'ShellPicture.tsx', 'ShellArt.tsx', 'Drawing.module.css'].reduce((sum, f) => sum + size(f), 0)).toBeLessThan(96 * 1024);
  });
});

describe('the ready-made Bots', () => {
  /** What is seen in the end: the tone of every pixel, "x y" to its name. */
  const seen = (art: Art) => new Map(flat(art.parts).flatMap((f) => pixels(f).map((p) => [p, f.tone] as const)));
  const xy = (p: string) => p.split(' ').map(Number) as [number, number];

  it('there are twelve, all of one size, all at the same place, so they stand on one ground and at 48, 96 or 144 px', () => {
    expect(ready).toHaveLength(12);
    for (const { name, art } of ready) {
      expect({ name, size: art.size, bright: art.bright }).toEqual({ name, size: [48, 48], bright: true });
      expect(art.parts.filter((p) => 'of' in p && p.of === WORKER).map((p) => 'of' in p && p.at), name).toEqual([[0, 9]]);
    }
  });

  it.each(ready)('$name: no sheet of paper touches the card, which is as white', ({ art }) => {
    const all = seen(art);
    for (const [p, tone] of all) {
      const [x, y] = xy(p);
      if (tone === 'paper') for (const beside of [`${x - 1} ${y}`, `${x + 1} ${y}`, `${x} ${y - 1}`, `${x} ${y + 1}`]) expect(all.has(beside), `${p} at ${beside}`).toBe(true);
    }
  });

  it.each(ready)('$name: does one thing, once, and stays inside its grid with it', ({ art }) => {
    const parts = flat(art.parts);
    const things = new Set(parts.flatMap((f) => (f.once ? [f.once.replace(/\d$/, '')] : [])));
    expect([...things]).toHaveLength(1);
    expect(flat(art.parts).some((f) => f.move)).toBe(false);
    for (const f of parts) for (const [x, y] of f.once ? pixels(f).map(xy) : []) {
      if (f.once === 'lift') expect(y).toBeGreaterThanOrEqual(3);
      if (f.once === 'look') expect(x >= 2 && x < 46).toBe(true);
    }
  });

  it('any two differ in more than a sixth of the pixels of the smaller one, so they are told apart at 48 px', () => {
    const maps = ready.map((a) => ({ name: a.name, map: seen(a.art) }));
    for (const [i, a] of maps.entries()) for (const b of maps.slice(i + 1)) {
      const differ = [...new Set([...a.map.keys(), ...b.map.keys()])].filter((p) => a.map.get(p) !== b.map.get(p)).length;
      expect(differ, `${a.name} and ${b.name}`).toBeGreaterThan(Math.min(a.map.size, b.map.size) / 6);
    }
  });
});

describe('Drawing', () => {
  const drawn = painted;

  it('a computer has a drawing of its own for each of its states, all in one frame, so nothing moves when the state changes', () => {
    const states = [artComputerReady, artComputerStarting, artComputerPaused, artComputerDown, artComputerOff];
    expect(states.map((a) => a.illus)).toEqual(['computer', 'computerstarting', 'computerpaused', 'computerdown', 'computeroff']);
    const sizes = states.map((art) => { const img = render(<Drawing art={art} />).container.querySelector('img')!; return `${img.getAttribute('width')}x${img.getAttribute('height')}`; });
    expect(new Set(sizes).size).toBe(1);
  });

  it('all others but the Bots are illustrations: decorative, 48, 96 or 144 px high at most', () => {
    const others = drawn.filter((a) => !ready.includes(a)).map((a) => a.name);
    expect(others).toEqual(['artBotPeek', 'artHelpers', 'artHoody']);
    for (const { name, art } of arts.filter((a) => a.art.illus)) for (const grain of [1, 2, 3] as const) {
      expect(art.parts, name).toEqual([]);
      const { container, unmount } = render(<Drawing art={art} grain={grain} className="own" />);
      expect(container.querySelector('svg'), name).toBeNull();
      const img = container.querySelector('img')!;
      expect(img.getAttribute('src'), name).toContain(`illus/${art.illus}`);
      expect([img.getAttribute('alt'), img.getAttribute('aria-hidden'), img.classList.contains('own')], name).toEqual(['', 'true', true]);
      expect(Number(img.getAttribute('height')), name).toBeLessThanOrEqual(48 * grain);
      expect(Number(img.getAttribute('width')), name).toBeLessThanOrEqual(60 * grain);
      unmount();
    }
  });

  it.each(drawn)('$name: decorative, no word, nothing to focus, no inline style', ({ art }) => {
    const { container } = render(<Drawing art={art} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
    expect(svg.textContent).toBe('');
    expect(svg.querySelector('text, title, desc, a, image, [tabindex], style, [style], [fill]')).toBeNull();
    expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(art.size.map((n) => String(n * 2)));
    expect(svg.hasAttribute('data-drawing-mirror')).toBe(art.mirror === true);
    expect(svg.hasAttribute('data-drawing-bright')).toBe(art.bright === true);
  });

  it('a pixel is 1, 2 or 3 px on the page, and 2 where the page says nothing', () => {
    const width = (grain?: 1 | 2 | 3) => render(<Drawing art={ready[0]!.art} grain={grain} />).container.querySelector('svg')!.getAttribute('width');
    expect([width(), width(1), width(2), width(3)]).toEqual(['96', '48', '96', '144']);
  });

  it('a large one is two to one again in a narrow page part, and only a large one', () => {
    const large = (grain?: 1 | 2 | 3) => render(<Drawing art={ready[0]!.art} grain={grain} />).container.querySelector('svg')!.hasAttribute('data-drawing-large');
    expect([large(), large(1), large(2), large(3)]).toEqual([false, false, false, true]);
    expect(css).toContain('@container content (width < 600px) {\n  .drawing[data-drawing-large] {\n    inline-size: 96px;');
    // 96 px is two to one for each drawing that may be large.
    for (const { art } of ready) expect(art.size).toEqual([48, 48]);
  });

  it('a larger grain makes the same picture larger, on whole pixels', () => {
    const { container } = render(<Drawing art={artHelpers} grain={3} />);
    const svg = container.querySelector('svg')!;
    expect([svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('viewBox')]).toEqual(['480', '132', '0 0 160 44']);
  });

  it.each(drawn)('$name: a place too narrow for it takes the next smaller whole number, never one in between', ({ art }) => {
    // The rule reads how many pixels the drawing is wide; a browser measures it in pages/home/welcome-panel.spec.ts.
    const svg = render(<Drawing art={art} />).container.querySelector('svg')!;
    expect(svg.style.getPropertyValue('--drawing-w')).toBe(String(art.size[0]));
    expect(css).toContain('  max-width: max(var(--drawing-w) * 1px, round(down, 100%, var(--drawing-w) * 1px));\n  height: auto;');
  });

  it('boxes become one path; a path stays as it is', () => {
    expect(drawingPath('1 2 3 4 5 6 7 8')).toBe('M1 2h3v4h-3zM5 6h7v8h-7z');
    expect(drawingPath('M0 0H4V4H0Z')).toBe('M0 0H4V4H0Z');
  });

  it('an empty state shows the illustration its page names, else the one of its icon, with no words of its own; compact draws neither', () => {
    boot();
    const picture = <Drawing art={artComputerNone} />;
    const { container, rerender } = render(<EmptyState icon="computer" picture={picture} title="No computers yet" />);
    const pictures = () => container.querySelectorAll('[data-empty-picture]');
    expect(container.querySelector('[data-drawing]')).toBeNull();
    expect(pictures()).toHaveLength(1);
    expect(screen.queryByRole('img')).toBeNull();
    const withDrawing = pictures()[0]!.getAttribute('src');
    rerender(<EmptyState icon="computer" picture={<Drawing art={artKey} />} title="No keys" />);
    expect(pictures()[0]!.getAttribute('data-illus')).toBe('key');
    // A computer that is off is never shown as one that runs.
    rerender(<EmptyState icon="computer" picture={<Drawing art={artComputerOff} />} title="atlas is stopped" />);
    expect(pictures()).toHaveLength(1);
    expect(pictures()[0]!.getAttribute('data-illus')).toBe('computeroff');
    for (const [icon, shown] of [['stop', 'computeroff'], ['pause', 'computerpaused']] as const) {
      rerender(<EmptyState icon={icon} title="atlas does not run" />);
      expect(pictures()[0]!.getAttribute('data-illus'), icon).toBe(shown);
    }
    rerender(<EmptyState icon="computer" title="atlas is stopped" />);
    expect(pictures()).toHaveLength(1);
    expect(pictures()[0]!.getAttribute('src')).toBe(withDrawing);
    rerender(<EmptyState icon="computer" picture={picture} size="compact" title="atlas is stopped" />);
    expect(container.querySelector('[data-drawing]')).toBeNull();
    expect(pictures()).toHaveLength(0);
  });

  it('ShellPicture keeps each drawing\'s own size free while its file loads', () => {
    const place = readFileSync(join(HERE, 'ShellPicture.tsx'), 'utf8');
    const kinds = [...place.matchAll(/^ {2}(\w+): \[(\d+), (\d+)\],$/gm)];
    expect(kinds.length).toBeGreaterThanOrEqual(3);
    for (const [, kind, width, height] of kinds) {
      const { container } = render(<ShellArt kind={kind as ShellPictureKind} />);
      const drawn = container.querySelector('svg, img')!;
      expect([drawn.getAttribute('width'), drawn.getAttribute('height')], kind).toEqual([width, height]);
    }
  });

  it('the terminal draws nothing', () => {
    const { container } = render(<TermDrawing art={artComputerOff} />);
    expect(container.innerHTML).toBe('');
  });

  it('CSS: token colours only, still under reduced motion and in performance mode, system colours in forced colours', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
    const moves = [...css.matchAll(/^\.(\w+)(?:,\n\.\w+)* \{[^}]*animation:/gm)].map((m) => m[1]!);
    expect(moves).toEqual(['blink', 'shut', 'wave', 'turn1', 'lift', 'look', 'rise', 'tick1']);
    const all = ['.blink', '.shut', '.wave', '.turn1', '.turn2', '.turn3', '.lift', '.look', '.rise', '.tick1', '.tick2', '.tick3', '.tick4'];
    // What a ready-made Bot does, it does once.
    for (const once of ['lift', 'look', 'rise', 'tick1']) expect(new RegExp(`^\\.${once}(?:,\\n\\.\\w+)* \\{\\n  animation: [^;]* 1;`, 'm').test(css), once).toBe(true);
    expect(css).toContain(`@media (prefers-reduced-motion: reduce) {\n  ${all.join(',\n  ')} {\n    animation: none;`);
    expect(css).toContain(`:root[data-hx-perf] .drawing :is(${all.join(', ')}) {\n  animation: none;`);
    expect(css).toMatch(/@media \(forced-colors: active\)/);
    // The case follows the theme through its tokens. The one rule that names a theme gives a ready-made Bot two lighter values and no fill,
    // so it cannot win over the system's colours.
    expect(css.match(/^.*data-hx-theme[^}]*\}/gm)).toEqual([':root[data-hx-theme=dark] .drawing[data-drawing-bright] {\n  --drawing-case: var(--hx-verdict-hatch);\n  --drawing-top: var(--hx-field-line);\n}']);
  });

  it('each helper has the light its place names', () => {
    const { container } = render(<Drawing art={artHelpers} />);
    // The last part of a small Bot is its light, here the last path of its group.
    const lights = [...container.querySelectorAll('svg > g')].filter((g) => g.children.length === 4 && g.querySelector('path[d^="M3 0h16"]')).map((g) => g.lastElementChild!.getAttribute('class'));
    expect(lights).toEqual([s.orange, s.teal, s.blue]);
  });
});

describe('what a ready-made Bot does once', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** A browser that sees nothing until the test says so. */
  function watched() {
    const eyes: { see: (isIntersecting: boolean) => void; disconnect: ReturnType<typeof vi.fn> }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      disconnect = vi.fn();
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        eyes.push({ see: (isIntersecting) => act(() => tell([{ isIntersecting }])), disconnect: this.disconnect });
      }
      observe() {}
    });
    return eyes;
  }
  const { art } = ready.find((a) => a.name === 'artSiteGuard')!;

  it('waits until it is seen, begins, and looks no more', () => {
    const eyes = watched();
    const { container } = render(<Drawing art={art} play />);
    expect(eyes).toHaveLength(1);
    eyes[0]!.see(false);
    expect(container.querySelectorAll(`.${s.lift}`)).toHaveLength(0);
    eyes[0]!.see(true);
    expect(container.querySelectorAll(`.${s.lift}`)).toHaveLength(3);
    expect(eyes[0]!.disconnect).toHaveBeenCalled();
    expect(eyes).toHaveLength(1);
  });

  it('stands still where the page does not ask for it, and where the browser cannot tell', () => {
    const eyes = watched();
    expect(render(<Drawing art={art} />).container.querySelectorAll(`.${s.lift}`)).toHaveLength(0);
    expect(eyes).toHaveLength(0);
    vi.stubGlobal('IntersectionObserver', undefined);
    expect(render(<Drawing art={art} play />).container.querySelectorAll(`.${s.lift}`)).toHaveLength(0);
  });
});
