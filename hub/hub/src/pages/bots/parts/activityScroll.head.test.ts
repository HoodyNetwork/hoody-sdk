// Vitest: when the log's head (the task filter, the Archive) shows over a long thread, and which row holds the reader's place
// when the task filter is pressed there. In a browser: activity.head.spec.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { headOver, moveHead, readingAt, visibleOf } from './activityScroll';
import { headShown } from './activityScroll.pure';

const far = { top: 500, room: 40, end: false };

describe('headShown', () => {
  it('stands in its place at the start of the thread, whatever moved', () => {
    for (const moved of ['up', 'down', 'own', null] as const) {
      expect(headShown(null, { top: 0, room: 40, end: false }, moved)).toBe('in');
      expect(headShown('out', { top: 40, room: 40, end: true }, moved)).toBe('in');
    }
  });

  it('comes as the reader moves up and goes as they move down', () => {
    expect(headShown('off', far, 'up')).toBe('in');
    expect(headShown('in', far, 'down')).toBe('out');
    expect(headShown('out', far, 'up')).toBe('in');
  });

  it('a change of size leaves it as it is', () => {
    expect(headShown('in', far, null)).toBe('in');
    expect(headShown('out', far, null)).toBe('out');
    expect(headShown('off', far, null)).toBe('off');
    expect(headShown(null, far, null)).toBe('off');
  });

  it('is away at the end, and a thread that opens at its end has no fade', () => {
    expect(headShown('in', { ...far, end: true }, null)).toBe('out');
    expect(headShown('in', { ...far, end: true }, 'own')).toBe('off');
    expect(headShown(null, { ...far, end: true }, 'own')).toBe('off');
  });
});

/** A thread of rows, each `tall` px, under a head of 40 px, in a box that shows 300 px. */
function thread(rows: readonly number[], { reading = true, tall = 100 } = {}) {
  const sc = document.createElement('div');
  sc.style.overflowY = 'auto';
  sc.innerHTML = `<div${reading ? ' data-reading=""' : ''}><div data-log-head=""></div><ol>${rows.map((n) => `<li data-seq="${n}"></li>`).join('')}</ol></div>`;
  document.body.append(sc);
  const col = sc.firstElementChild as HTMLElement;
  const head = col.firstElementChild as HTMLElement;
  Object.defineProperty(head, 'offsetHeight', { value: 40 });
  Object.defineProperty(sc, 'clientHeight', { value: 300 });
  Object.defineProperty(sc, 'scrollHeight', { value: 40 + rows.length * tall });
  const box = (top: number, height: number) => () => new DOMRect(0, top, 600, height);
  sc.getBoundingClientRect = box(0, 300);
  col.querySelectorAll('li').forEach((li, i) => {
    li.getBoundingClientRect = () => new DOMRect(0, 40 + i * tall - sc.scrollTop, 600, tall);
  });
  return { sc, col };
}

afterEach(() => document.body.replaceChildren());

describe('the head on the page', () => {
  it('marks the column, and stands over the thread only while it shows', () => {
    const { sc, col } = thread([1, 2, 3, 4, 5, 6, 7, 8]);
    sc.scrollTop = 400;
    moveHead(col, sc, 'own');
    expect(col.dataset.logTop).toBe('off');
    expect(headOver(col)).toBe(0);
    sc.scrollTop = 350;
    moveHead(col, sc, 'up');
    expect(col.dataset.logTop).toBe('in');
    expect(headOver(col)).toBe(40);
    sc.scrollTop = 380;
    moveHead(col, sc, 'down');
    expect(col.dataset.logTop).toBe('out');
  });

  it('where the page keeps it there for good (--stays), it always stands over the thread', () => {
    const { sc, col } = thread([1, 2, 3, 4, 5, 6, 7, 8]);
    col.querySelector<HTMLElement>('[data-log-head]')!.style.setProperty('--stays', '1');
    sc.scrollTop = 400;
    moveHead(col, sc, 'own');
    expect(col.dataset.logTop).toBe('off');
    // What is seen of the thread starts below it, so a waiting card opens there and not under it.
    expect(visibleOf(col)?.top).toBe(40);
    expect(headOver(col), 'not counted twice').toBe(0);
    // Row 4 ends where the head does: row 5 is the first one read.
    expect(readingAt(col, [1, 2, 3, 4, 5])).toEqual({ seq: 5, top: 40 });
  });

  it('a log in a Board tile has no such head', () => {
    const { sc, col } = thread([1, 2, 3, 4, 5, 6, 7, 8], { reading: false });
    sc.scrollTop = 350;
    moveHead(col, sc, 'up');
    expect(col.dataset.logTop).toBeUndefined();
    expect(headOver(col)).toBe(0);
  });
});

describe('what is written after the thread is laid out', () => {
  const css = readFileSync(path.join(__dirname, 'pane.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ on: m[1]!.trim(), says: m[2]! }));

  it('the tab\'s height is not handed down to every message: a child that needs it asks by name', () => {
    expect(rules.find((r) => r.on === '@property --chat-h')?.says).toMatch(/inherits:\s*false/);
    const users = rules.filter((r) => r.says.includes('var(--chat-h'));
    expect(users.length).toBeGreaterThan(1);
    for (const { on, says } of users) if (!/^\.activity(\[[^\]]+\])?$/.test(on)) expect(says, on).toMatch(/--chat-h:\s*inherit/);
  });
});

describe('readingAt', () => {
  it('is the first row seen below the head, among the rows that stay', () => {
    const { sc, col } = thread([1, 2, 3, 4, 5, 6, 7, 8]);
    // Row 3 ends at 340 - 310 = 30, under the head; row 4 is the first the reader sees.
    sc.scrollTop = 310;
    moveHead(col, sc, 'up');
    expect(readingAt(col, [1, 2, 3, 4, 5, 6, 7, 8])).toEqual({ seq: 4, top: 30 });
    expect(readingAt(col, [1, 2, 3, 6, 7])).toEqual({ seq: 6, top: 230 });
    // Without the head over it, row 3 still shows.
    moveHead(col, sc, 'down');
    expect(readingAt(col, [1, 2, 3, 4])).toEqual({ seq: 3, top: -70 });
  });

  it('is nothing at the start of the thread, which stays its start', () => {
    const { sc, col } = thread([1, 2, 3, 4, 5, 6, 7, 8]);
    sc.scrollTop = 20;
    expect(readingAt(col, [1, 2, 3])).toBeNull();
  });
});
