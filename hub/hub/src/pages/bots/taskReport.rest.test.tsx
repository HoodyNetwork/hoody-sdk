// Vitest: a short report comes to rest. Its Copy stands beside its words and makes them narrower. Where that alone makes
// them longer than the fold, the report once went round without end: too long beside Copy, so folded with Copy under it;
// short at the whole width, so Copy beside it again. A small layout stands in for the browser's: words wrap by the width
// they get, and sizes are told once per frame. A report that keeps a shape it would not be drawn in anew is as wrong as one
// that goes round, so after every change of size it is compared with one drawn there for the first time.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, render, screen } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TaskReport } from './parts/TaskReport';
import { FOLD_LINES, looksLong } from './parts/taskReport.pure';
import words from './parts/TaskReport.strings.en.json';

/** `own`: what the report itself gets wider by without Copy beside its words (a place that is as wide as what it holds).
 *  `line`, `letter`: the words' type. `copy`: Copy's width and height. */
const START = { width: 600, own: 0, line: 20, letter: 7, copy: 80 };
const box = { ...START };
const isWords = (el: Element) => el.parentElement?.hasAttribute('data-report-words') === true;
const isReport = (el: Element) => el.hasAttribute('data-task-report');
const isFoot = (el: Element) => el.parentElement?.hasAttribute('data-task-report') === true && !el.hasAttribute('data-report-words');

const widthOf = (el: HTMLElement): number => {
  if (!isReport(el) && !isWords(el) && !isFoot(el)) return 0;
  const beside = el.closest('[data-task-report]')!.hasAttribute('data-beside');
  const width = box.width + (beside ? 0 : box.own);
  return isReport(el) ? width : isFoot(el) ? (beside ? box.copy : width) : width - (beside ? box.copy : 0);
};
/** The words' height, Copy's, and the report's: as tall as both where Copy stands under them, or as tall as it is held. */
const heightOf = (el: HTMLElement): number => {
  if (isWords(el)) return Math.ceil(((el.textContent ?? '').length * box.letter) / widthOf(el)) * box.line;
  if (isFoot(el)) return el.closest('[data-beside]') ? box.line : box.copy;
  if (!isReport(el)) return 0;
  if (el.style.blockSize) return Number.parseFloat(el.style.blockSize);
  const said = heightOf(el.querySelector<HTMLElement>('[data-report-words] > div')!);
  return (el.querySelector('[data-folded]') ? Math.min(said, FOLD_LINES * box.line) : said) + (el.hasAttribute('data-beside') ? 0 : box.copy);
};

type Tell = () => void;
const watchers = new Set<{ tell: Tell; seen: Map<HTMLElement, string> }>();
const realObserver = globalThis.ResizeObserver;
const realRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect');
const realStyle = window.getComputedStyle;
const realFonts = Object.getOwnPropertyDescriptor(document, 'fonts');
/** Every height of the report that a layout of the page was made with. */
const around = new Set<number>();

beforeEach(() => {
  Object.assign(box, START);
  around.clear();
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value(this: HTMLElement) {
      // Reading a size lays the page out: what stands around the report sees the height it has at that moment.
      const report = this.closest<HTMLElement>('[data-task-report]');
      if (report) around.add(heightOf(report));
      return new DOMRect(0, 0, widthOf(this), heightOf(this));
    },
  });
  Object.defineProperty(document, 'fonts', { configurable: true, value: new EventTarget() });
  window.getComputedStyle = ((el: Element, pseudo?: string | null) => {
    const style = realStyle.call(window, el, pseudo);
    return isWords(el) ? new Proxy(style, { get: (at, key) => (key === 'lineHeight' ? `${box.line}px` : Reflect.get(at, key, at) as unknown) }) : style;
  }) as typeof window.getComputedStyle;
  globalThis.ResizeObserver = class {
    private rec: { tell: Tell; seen: Map<HTMLElement, string> };
    constructor(tell: Tell) { this.rec = { tell, seen: new Map() }; watchers.add(this.rec); }
    observe(el: HTMLElement) { this.rec.seen.set(el, ''); }
    unobserve(el: HTMLElement) { this.rec.seen.delete(el); }
    disconnect() { watchers.delete(this.rec); }
  } as unknown as typeof ResizeObserver;
});
afterEach(() => {
  cleanup();
  watchers.clear();
  globalThis.ResizeObserver = realObserver;
  window.getComputedStyle = realStyle;
  if (realFonts) Object.defineProperty(document, 'fonts', realFonts);
  else delete (document as unknown as Record<string, unknown>).fonts;
  if (realRect) Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', realRect);
  else delete (HTMLElement.prototype as unknown as Record<string, unknown>).getBoundingClientRect;
});

const frame = (): void => act(() => {
  for (const w of [...watchers]) {
    let changed = false;
    for (const [el, was] of w.seen) {
      const now = `${widthOf(el)}x${heightOf(el)}`;
      if (now !== was) { w.seen.set(el, now); changed = true; }
    }
    if (changed) w.tell();
  }
});
const card = () => document.querySelector<HTMLElement>('[data-task-report]')!;
const shape = () => `${card().hasAttribute('data-beside') ? 'beside' : 'under'} ${card().querySelector('[data-folded]') ? 'folded' : 'whole'}`;
/** Every shape the report shows over three seconds, one after the other. */
const shapes = (): string[] => {
  const seen = [shape()];
  for (let i = 0; i < 180; i++) {
    frame();
    if (shape() !== seen.at(-1)) seen.push(shape());
  }
  return seen;
};
const report = (letters: number, href: string | null = null) => <TaskReport report={{ body: 'word '.repeat(letters / 5).trim(), state: 'done', cut: false } as never} id="r1" title={null} href={href} />;
const draw = (letters: number) => render(report(letters));
/** The shape of the same report drawn here for the first time. */
const anew = (letters: number, href: string | null = null): string => {
  cleanup();
  watchers.clear();
  render(report(letters, href));
  shapes();
  return shape();
};

describe('a short report at rest', () => {
  it('six lines at the whole width, seven beside Copy: Copy goes under the words, and nothing changes for three seconds', () => {
    // 505 letters: 3,535 px, so 6 lines of 600 px and 7 of 520 px.
    draw(505);
    expect(looksLong(card().textContent ?? ''), 'the guess before anything is laid out').toBe(true);
    const seen = shapes();
    expect(seen.length, seen.join(', ')).toBeLessThanOrEqual(2);
    expect(shape()).toBe('under whole');
    expect(screen.queryByRole('button', { name: words['report.showAll'] })).toBeNull();
  });

  it('at every width from 300 to 900 px it rests, and is folded only when the whole width gives it more lines than the fold', () => {
    draw(505);
    for (let width = 300; width <= 900; width += 7) {
      box.width = width;
      shapes();
      expect(shapes(), `${width} px`).toHaveLength(1);
      const lines = Math.ceil((card().querySelector('[data-report-words] > div')!.textContent!.length * box.letter) / width);
      expect(shape().endsWith('folded'), `${width} px, ${lines} lines`).toBe(lines > FOLD_LINES + 1);
    }
  });

  it('rests also where the report itself is wider without Copy beside its words', () => {
    box.own = 12;
    draw(505);
    expect(shapes().length).toBeLessThanOrEqual(2);
    expect(shape()).toBe('under whole');
  });

  it('a wider report has Copy beside its words again', () => {
    draw(505);
    shapes();
    expect(shape()).toBe('under whole');
    box.width = 800;
    shapes();
    expect(shape()).toBe('beside whole');
  });
});

describe('after a real change a short report has the shape it would be drawn in anew', () => {
  const LETTERS = 505;
  /** One report through all the changes, then compared at each with one drawn there. */
  const through = (steps: Partial<typeof START>[], change: () => void = () => {}) => {
    const kept: string[] = [];
    draw(LETTERS);
    shapes();
    for (const step of steps) {
      Object.assign(box, step);
      act(change);
      shapes();
      expect(shapes(), `${JSON.stringify(step)}, at rest`).toHaveLength(1);
      kept.push(shape());
    }
    Object.assign(box, START);
    for (const [i, step] of steps.entries()) {
      Object.assign(box, step);
      expect(kept[i], `step ${i}: ${JSON.stringify(step)}`).toBe(anew(LETTERS));
    }
    return kept;
  };

  it('at widths of a scrollbar apart, there and back, and large steps', () => {
    const seen = through([600, 593, 600, 593, 600, 700, 693, 700, 693, 696, 590, 583, 590, 583, 586, 900, 300, 600].map((width) => ({ width })));
    expect(new Set(seen), 'all three shapes were there').toEqual(new Set(['under whole', 'beside whole', 'under folded']));
  });

  it('at a new size of its type and of Copy, in the same width', () => {
    const seen = through([{ letter: 5.5 }, { letter: 7 }, { letter: 8 }, { letter: 5.5, line: 16 }, { letter: 7, line: 20 }, { copy: 8 }, { copy: 80 }]);
    expect(new Set(seen).size).toBeGreaterThan(1);
  });

  it('when a font arrives that takes as many lines at the whole width, and one less beside Copy', () => {
    // 504 letters: 6 lines of 600 px and 7 of 520 px at 7 px a letter; 6 and 6 at 6.1 px.
    const seen = through([{ letter: 6.1 }], () => document.fonts.dispatchEvent(new Event('loadingdone')));
    expect(seen).toEqual(['beside whole']);
  });

  it('when the way to its task comes and goes', () => {
    const { rerender } = draw(LETTERS);
    shapes();
    expect(shape()).toBe('under whole');
    rerender(report(LETTERS, '/x'));
    shapes();
    Object.assign(box, { width: 800 });
    shapes();
    expect(shape(), 'the way to the task stands under the words').toBe('under whole');
    rerender(report(LETTERS));
    shapes();
    expect(shape()).toBe('beside whole');
  });

  it('and nothing around it sees it try a shape: its height is never less than what it is drawn with', () => {
    draw(LETTERS);
    shapes();
    const drawn = heightOf(card());
    around.clear();
    // Bigger and smaller again by less than a line: it measures, and stays as it is.
    for (const width of [604, 600, 604, 600]) {
      box.width = width;
      shapes();
    }
    expect(shape()).toBe('under whole');
    expect([...around].filter((h) => h < drawn)).toEqual([]);
    expect(card().getAttribute('style') ?? '').toBe('');
  });
});

// Folded, a report is lower: in a box that scrolls it can take away the very scrollbar that made it narrow enough to be
// folded. So the box that scrolls keeps the scrollbar's room at all times.
describe('every box a report scrolls in keeps the room of its scrollbar', () => {
  const css = (file: string) => readFileSync(path.join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = (file: string, selector: string) => [...css(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => (m[1] ?? '').split(',').some((one) => one.trim() === selector)).map((m) => m[2] ?? '');
  for (const [place, file, selector] of [
    ['the Bot pane\'s thread', 'parts/pane.module.css', '.thread'],
    ['the Board\'s Bot tile', 'tile.module.css', '.tileLog'],
  ] as const) {
    it(place, () => {
      const scrolling = rules(file, selector).filter((body) => /overflow(?:-y)?:\s*(?:hidden )?auto/.test(body));
      expect(scrolling, `${selector} scrolls`).toHaveLength(1);
      expect(scrolling[0]).toMatch(/scrollbar-gutter:\s*stable/);
    });
  }

  it('the drawer of a task\'s view, whose body is the kit\'s and scrolls where the facts are tall', () => {
    expect(rules('parts/tasks.module.css', '[data-drawer-body]:has(> .view)').join('')).toMatch(/scrollbar-gutter:\s*stable/);
  });
});
