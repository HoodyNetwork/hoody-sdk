// The light under the mouse on a page's picture (BandLight.tsx, bandLight.ts, bandLight.pure.ts): the right band for a
// point, only on the bare background, only with a mouse and a look that has a lit picture, everything removed after use,
// and text on the page still reads over a lit mark.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import postcss from 'postcss';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIGHLIGHTS, LOOK_NAMES, tokenMap } from '../app/conformance/lookTokens';
import { colour, over, ratio, type RGBA } from '../kit/theme/colour';
import { BandLight } from './BandLight';
import { MOST_LAYERS } from './bandLight';
import { bandAt } from './bandLight.pure';

const SRC = join(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(SRC, p), 'utf8');
const MODES = ['light', 'dark'] as const;

describe('the band under a point', () => {
  it('the word band runs through the corner of the middle tile, 64 to each side', () => {
    expect(bandAt(300, 0, 984)).toEqual({ id: 0, kind: 'word', from: 236, to: 364 });
    expect(bandAt(237, 0, 984).id).toBe(0);
    expect(bandAt(363, 0, 984).id).toBe(0);
  });

  it('then the wide band with the marks, then the next word band', () => {
    expect(bandAt(364, 0, 984)).toEqual({ id: 1, kind: 'marks', from: 364, to: 620 });
    expect(bandAt(619, 0, 984).id).toBe(1);
    expect(bandAt(620, 0, 984)).toEqual({ id: 2, kind: 'word', from: 620, to: 748 });
  });

  it('left of the middle tile and further down the page', () => {
    expect(bandAt(0, 0, 984)).toEqual({ id: -1, kind: 'marks', from: -20, to: 236 });
    expect(bandAt(300, 384, 984)).toEqual({ id: 2, kind: 'word', from: 620, to: 748 });
    expect(bandAt(100, 584, 984)).toEqual(bandAt(300, 384, 984));
  });

  it('on an area narrower than one tile', () => {
    expect(bandAt(10, 0, 364)).toEqual({ id: 0, kind: 'word', from: -74, to: 54 });
  });
});

describe('the light', () => {
  let queries: Record<string, boolean>;
  let area: HTMLElement;
  let frames: Array<() => void>;
  const root = document.documentElement;
  const HOVER = '(hover: hover) and (pointer: fine)';
  const PLAIN = '(forced-colors: active), (prefers-reduced-data: reduce)';

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    queries = { [HOVER]: true };
    frames = [];
    vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: queries[media] ?? false, addEventListener: () => {}, removeEventListener: () => {} }));
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
    vi.stubGlobal('cancelAnimationFrame', (n: number) => void (frames[n - 1] = () => {}));
    root.style.setProperty('--page-light', 'url("lit.svg")');
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    root.style.removeProperty('--page-light');
    root.removeAttribute('data-hx-perf');
  });

  const show = () => {
    const view = render(
      <main>
        <div id="page">
          <h1 id="title">Good morning</h1>
          <section id="card" style={{ backgroundColor: 'rgb(255, 255, 255)' }}>
            <p id="words">Card</p>
          </section>
          <section id="frame" style={{ borderTop: '1px solid', borderBottom: '1px solid' }} />
          <button id="button" type="button" />
          <a id="link" href="#x">Link</a>
          <input id="field" />
        </div>
        <BandLight />
      </main>,
    );
    area = view.container.querySelector('main')!;
    Object.defineProperty(area, 'clientWidth', { value: 984 });
    Object.defineProperty(area, 'clientHeight', { value: 700 });
    return view;
  };
  const frame = () => {
    const run = frames;
    frames = [];
    for (const f of run) f();
  };
  const move = (on: string, x: number, y = 0, pointerType = 'mouse') => {
    const e = new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(e, 'pointerType', { value: pointerType });
    (on === 'area' ? area : document.getElementById(on)!).dispatchEvent(e);
  };
  const box = () => area.querySelector<HTMLElement>('[aria-hidden="true"]');
  const layers = () => Array.from(box()?.children ?? []) as HTMLElement[];
  const lit = () => layers().filter((l) => l.classList.length === 2).map((l) => [l.style.getPropertyValue('--from'), l.style.getPropertyValue('--to')]);

  it('lights the band under the mouse, once per frame, also over the page title', () => {
    show();
    move('area', 300);
    move('area', 400);
    expect(frames).toHaveLength(1);
    frame();
    expect(lit()).toEqual([['364', '620']]);
    move('title', 300);
    frame();
    expect(lit()).toEqual([['236', '364']]);
    expect(box()!.textContent).toBe('');
  });

  it('counts what is scrolled', () => {
    show();
    area.scrollTop = 384;
    move('area', 300);
    frame();
    expect(lit()).toEqual([['620', '748']]);
  });

  it('a page that scrolls inside itself: a card that comes under the resting mouse puts the light out', () => {
    show();
    move('area', 300);
    frame();
    expect(lit()).toHaveLength(1);
    const old = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => document.getElementById('card') });
    // A scroll event does not bubble.
    document.getElementById('page')!.dispatchEvent(new Event('scroll'));
    frame();
    expect(lit()).toEqual([]);
    if (old) Object.defineProperty(document, 'elementFromPoint', old);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  });

  it.each(['card', 'words', 'frame', 'button', 'link', 'field'])('is out over a surface or a control: %s', (id) => {
    show();
    move('area', 300);
    frame();
    move(id, 300);
    frame();
    expect(lit()).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(layers()).toEqual([]);
  });

  it('goes out when the mouse leaves; a quick sweep keeps few layers, all gone after the fade', () => {
    show();
    for (let x = 0; x < 984; x += 60) {
      move('area', x, x / 2);
      frame();
      expect(layers().length).toBeLessThanOrEqual(MOST_LAYERS);
    }
    area.dispatchEvent(new MouseEvent('pointerleave'));
    frame();
    expect(lit()).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(layers()).toEqual([]);
  });

  it('not for a finger or a pen', () => {
    show();
    move('area', 300, 0, 'touch');
    frame();
    expect(layers()).toEqual([]);
  });

  it('leaving the page ends everything', () => {
    const view = show();
    move('area', 300);
    frame();
    move('area', 400);
    view.unmount();
    expect(() => frame()).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is not there without a mouse, in forced colours or saved data, or in Performance mode', () => {
    queries = {};
    show();
    expect(box()).toBeNull();
    cleanup();
    queries = { [HOVER]: true, [PLAIN]: true };
    show();
    expect(box()).toBeNull();
    cleanup();
    queries = { [HOVER]: true };
    root.setAttribute('data-hx-perf', 'on');
    show();
    expect(box()).toBeNull();
  });

  it('a look without a lit picture follows no pointer; one that gets it does', async () => {
    root.style.setProperty('--page-light', 'none');
    show();
    move('area', 300);
    expect(frames).toEqual([]);
    root.style.setProperty('--page-light', 'url("lit.svg")');
    await act(async () => {
      root.setAttribute('data-hx-look', 'studio');
      await Promise.resolve();
    });
    move('area', 300);
    frame();
    expect(lit()).toEqual([['236', '364']]);
    root.removeAttribute('data-hx-look');
  });
});

describe('the lit picture', () => {
  const FILES = { light: 'day-lit.svg', dark: 'night-lit.svg' } as const;
  const TOKENS = { light: '--lining-day-lit', dark: '--lining-night-lit' } as const;
  const TEXT_ON_PAGE = ['--hx-ink', '--hx-heading', '--hx-dim', '--hx-muted', '--hx-faint', '--hx-link', '--hx-blue-text', '--hx-ok', '--hx-warn-text', '--hx-danger-text'];
  const rgb = (hex: string, a = 1): RGBA => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), a];

  it('only Studio has one, in the size and place of its picture; Performance mode has none', () => {
    for (const look of LOOK_NAMES)
      for (const mode of MODES) expect(tokenMap(look, mode).get('--page-light'), `${look} ${mode}`).toBe(look === 'studio' ? `var(${TOKENS[mode]}) 50% 0 / 384px 384px repeat` : 'none');
    for (const [file, selector] of [['kit/tokens.css', ':root[data-hx-perf="on"]'], ['kit/looks.after.css', ':root[data-hx-look][data-hx-perf="on"]']] as const) {
      const set: string[] = [];
      postcss.parse(read(file)).walkRules(selector, (r) => r.walkDecls('--page-light', (d) => void set.push(d.value)));
      expect(set, file).toEqual(['none']);
    }
  });

  it.each(MODES)('%s: every text colour keeps 4.5:1 on its ground, on a mark and on a mark\'s edge, under every highlight', (mode) => {
    const svg = read(`kit/assets/lining/${FILES[mode]}`);
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toMatch(/https?:|<image|<text|<style|<script|data:/);
    const [, ground, mark, fill, line, edge] = /height="384" fill="(#\w{6})"\/><g fill="(#\w{6})" fill-opacity="([\d.]+)"><g stroke="(#\w{6})" stroke-opacity="([\d.]+)">/.exec(svg)!;
    const plain = rgb(ground!);
    const onMark = over(rgb(mark!, Number(fill)), plain);
    const onEdge = over(rgb(line!, Number(edge)), onMark);
    const low: string[] = [];
    for (const hl of ['', ...HIGHLIGHTS]) {
      const map = tokenMap('studio', mode, hl);
      for (const behind of [plain, onMark, onEdge])
        for (const text of TEXT_ON_PAGE) {
          const r = ratio(over(colour(map, text), behind), behind);
          if (r < 4.5) low.push(`${hl} ${text} on ${behind.slice(0, 3).map(Math.round).join(' ')}: ${r.toFixed(2)}:1`);
        }
    }
    expect(low).toEqual([]);
  });
});
