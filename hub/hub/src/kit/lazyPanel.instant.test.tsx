// Vitest: a lazyPanel is there as soon as its code is. React's own lazy component shows itself 300 ms after its placeholder at
// the earliest, however fast the file comes: a press on "Add" looked like nothing for a third of a second. The tests draw
// without act(), because act() leaves that wait out.
// drawn: the wait lies in React itself, between a drawn placeholder and the drawn panel, so only drawing both shows it
import { act, StrictMode, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { lazyPanel } from './lazyPanel';
import { SAID_AFTER_MS, STAYS_MS } from './lazyPanel.waits';

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const was = env.IS_REACT_ACT_ENVIRONMENT;
let root: Root;
let box: HTMLElement;
beforeEach(() => {
  env.IS_REACT_ACT_ENVIRONMENT = false;
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(async () => {
  env.IS_REACT_ACT_ENVIRONMENT = true;
  await act(async () => root.unmount());
  box.remove();
  env.IS_REACT_ACT_ENVIRONMENT = was;
});

const after = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** How long until `words` stand there, at most a second. */
async function until(words: string): Promise<number> {
  const from = performance.now();
  while (!box.textContent?.includes(words) && performance.now() - from < 1000) await after(5);
  return performance.now() - from;
}
/** Well under React's 300 ms, with room for a busy computer. */
const SOON = 200;

test('its code comes at once: the panel does too', async () => {
  const Panel = lazyPanel(async () => ({ Panel: () => <p>the panel</p> }), 'Panel', { fallback: <p>one moment</p> });
  root.render(<Panel />);
  expect(await until('the panel')).toBeLessThan(SOON);
  expect(box.textContent).toBe('the panel');
});

test('loaded ahead, it is drawn with the press itself, without a moment of nothing', async () => {
  const seen: string[] = [];
  const Panel = lazyPanel(async () => ({ Panel: () => <p>the panel</p> }), 'Panel', { fallback: <p>one moment</p> });
  await Panel.preload();
  const watch = new MutationObserver(() => seen.push(box.textContent ?? ''));
  watch.observe(box, { childList: true, subtree: true });
  root.render(<Panel />);
  await until('the panel');
  await after(20);
  watch.disconnect();
  expect([...new Set(seen)]).toEqual(['the panel']);
});

test('it is mounted once and keeps its state, also when it is drawn anew while its code comes', async () => {
  const mounted = vi.fn();
  function Counter({ note }: { note: string }) {
    const [n] = useState(() => Math.random());
    useEffect(() => { mounted(n); }, [n]);
    return <p>{note}</p>;
  }
  const Panel = lazyPanel(async () => { await after(30); return { Counter }; }, 'Counter');
  root.render(<Panel note="first" />);
  await after(10);
  root.render(<Panel note="second" />);
  await until('second');
  root.render(<Panel note="third" />);
  await until('third');
  await after(400);
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(box.textContent).toBe('third');
});

const said = () => document.querySelector('[data-panel-waits]')?.textContent ?? null;

test('over a slow line a panel that can be closed says that it is loading, without taking the focus, until it is there', async () => {
  const Panel = lazyPanel(async () => { await after(SAID_AFTER_MS + 250); return { Panel: (_: { onClose: () => void }) => <p>the panel</p> }; }, 'Panel');
  root.render(<><button type="button">open</button><Panel onClose={() => {}} /></>);
  await after(30);
  box.querySelector('button')?.focus();
  expect(said()).toBe('');
  await after(SAID_AFTER_MS + 60);
  expect(said()).toContain('Loading…');
  expect(document.activeElement).toBe(box.querySelector('button'));
  await until('the panel');
  await after(STAYS_MS + 60);
  expect(said()).toBeNull();
});

test('words that were just shown stay a moment beside the panel, which does not wait for them', async () => {
  const Panel = lazyPanel(async () => { await after(SAID_AFTER_MS + 60); return { Panel: (_: { onClose: () => void }) => <p>the panel</p> }; }, 'Panel');
  let shown = 0, there = 0, gone = 0;
  const from = performance.now();
  const watch = new MutationObserver(() => {
    const now = performance.now() - from;
    if (said() && !shown) shown = now;
    if (box.textContent?.includes('the panel') && !there) there = now;
    if (shown && said() === null && !gone) gone = now;
  });
  watch.observe(document.body, { childList: true, subtree: true });
  root.render(<Panel onClose={() => {}} />);
  await after(SAID_AFTER_MS + STAYS_MS + 400);
  watch.disconnect();
  expect(shown).toBeGreaterThan(0);
  expect(there).toBeGreaterThan(shown);
  expect(there).toBeLessThan(gone);
  expect(gone - shown).toBeGreaterThanOrEqual(STAYS_MS - 20);
});

test('code that comes quickly is never announced; a closed panel and a part of the page say nothing either', async () => {
  const words: (string | null)[] = [];
  const watch = new MutationObserver(() => words.push(said()));
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  const Quick = lazyPanel(async () => { await after(20); return { Panel: (_: { onClose: () => void }) => <p>the panel</p> }; }, 'Panel');
  root.render(<Quick onClose={() => {}} />);
  await until('the panel');
  const never = () => new Promise<{ Panel: (p: { open?: boolean; onClose?: () => void }) => null }>(() => {});
  const [Closed, Tab] = [lazyPanel(never, 'Panel'), lazyPanel(never, 'Panel')];
  root.render(<><Closed open={false} onClose={() => {}} /><Tab /></>);
  await after(SAID_AFTER_MS + 60);
  watch.disconnect();
  expect(words.filter(Boolean)).toEqual([]);
  expect(said()).toBeNull();
});

test('taken away before its code comes, it stays away; in strict mode it comes too', async () => {
  const Panel = lazyPanel(async () => { await after(30); return { Panel: () => <p>the panel</p> }; }, 'Panel');
  root.render(<StrictMode><Panel /></StrictMode>);
  await after(5);
  root.render(<p>the page</p>);
  await after(80);
  expect(box.textContent).toBe('the page');
  root.render(<StrictMode><Panel /></StrictMode>);
  expect(await until('the panel')).toBeLessThan(SOON);
});
