// A chat opened from the panel's list: while a message waits, the line over the box names what goes with it, not what is open now.
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ActiveSource } from '@kit';
import { resetQueuedForTests, setQueued } from '@kit/agent/queuedSend';
import { aboutContext } from '@kit/askAbout.pure';
import { usePageSource } from '../pages/ai/parts/pageSource';
import { usePageContext } from './pageContext';
import type { PageSees } from './pageSees';
import strings from './strings.en.json';

const note = (id: string, title: string): PageSees => ({ sign: 'book', line: title, context: aboutContext(id, [`The note ${title}`]), asks: [], about: { id, title } });
const pricing = note('n~h1', 'Pricing'), roadmap = note('n~h2', 'Roadmap');

function box(target: string, first: PageSees) {
  const send = vi.fn((_d: { text: string }) => Promise.resolve({ k: 'done' }));
  const source = { subscribe: () => () => undefined, snapshot: () => ({ blocks: [] }), send } as unknown as ActiveSource;
  const r = renderHook(({ sees }) => {
    const page = usePageContext(`chat|${target}`, sees);
    return { page, source: usePageSource(source, page, target) };
  }, { initialProps: { sees: first } });
  const go = () => act(async () => { await r.result.current.source.send({ text: 'Make it shorter' } as never); });
  return { ...r, send, go, line: () => r.result.current.page.sees.line, text: () => send.mock.calls.at(-1)![0].text };
}
afterEach(() => { act(() => resetQueuedForTests()); });

it('names the note that goes with the queued message, and the open one again after it', async () => {
  const b = box('held-a', pricing);
  act(() => setQueued('held-a', 'on'));
  b.rerender({ sees: roadmap });
  expect(b.line()).toBe('Pricing');
  await b.go();
  expect(b.text()).toContain('n~h1');
  expect(b.text()).not.toContain('n~h2');
  act(() => setQueued('held-a', null));
  expect(b.line()).toBe('Roadmap');
});

it('leaves out the note it names', async () => {
  const b = box('held-b', pricing);
  act(() => setQueued('held-b', 'on'));
  b.rerender({ sees: roadmap });
  act(() => b.result.current.page.toggle());
  await b.go();
  expect(b.text()).toBe('Make it shorter');
  act(() => b.result.current.page.toggle());
});

it('a message too long for its note is refused with the reason, and goes once it is shorter', async () => {
  const b = box('long', note('n~h3', 'Long'));
  const say = (text: string) => act(async () => { outcome = await b.result.current.source.send({ text } as never); });
  let outcome: unknown;
  await say('x'.repeat(3990));
  expect(b.send).not.toHaveBeenCalled();
  expect(outcome).toEqual({ k: 'refused', code: 'page_too_long', why: strings['ask.pageTooLong'] });
  await say('Short');
  expect(b.text()).toContain('n~h3');
});

it('a box that goes away while a message waits leaves nothing named', () => {
  const b = box('held-c', pricing);
  act(() => setQueued('held-c', 'on'));
  b.unmount();
  const line = renderHook(() => usePageContext('chat|held-c', roadmap));
  expect(line.result.current.sees.line).toBe('Roadmap');
});
