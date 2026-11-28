// Details → Usage follows the open chat: a turn that finishes after the tab mounted reads the usage again, so its
// totals never stay at the earlier read until Update is pressed. Details shows one tab at a time: a turn that finished
// while Usage was closed reads it again when Usage opens, also a turn with no usable response counts.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UsageTab, type UsageTurn } from './Usage';
import type { UsageStore, UsageView } from './useUsage';

const V: UsageView = { phase: 'ready', error: null, rows: [], requests: [], totals: null, more: false, heldPast: false, stale: false, reading: false };
const resp = { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 };

describe('UsageTab follows finished turns', () => {
  it('asks the store for a read when a turn adds a response, not on mount or an unchanged render', () => {
    const calls: string[] = [];
    const store: UsageStore = { view: () => V, subscribe: () => () => {}, load: async () => { calls.push('load'); }, refresh: async () => { calls.push('refresh'); }, turnDone: async () => { calls.push('turnDone'); }, reset: () => {} };
    const one: UsageTurn[] = [{ key: 't1', label: 'Turn 1', responses: [resp] }];
    const h = render(<UsageTab store={store} turns={one} />);
    expect(calls).toEqual(['load']);
    h.rerender(<UsageTab store={store} turns={[...one]} />);
    expect(calls).toEqual(['load']);
    h.rerender(<UsageTab store={store} turns={[...one, { key: 't2', label: 'Turn 2', responses: [resp] }]} />);
    expect(calls).toEqual(['load', 'turnDone']);
  });

  const fakeStore = (calls: string[]): UsageStore => ({ view: () => V, subscribe: () => () => {}, load: async () => { calls.push('load'); }, refresh: async () => { calls.push('refresh'); }, turnDone: async () => { calls.push('turnDone'); }, reset: () => {} });

  it('a turn that finished while the tab was closed reads again when it opens', () => {
    const calls: string[] = [];
    const store = fakeStore(calls);
    const one: UsageTurn[] = [{ key: 't1', label: 'Turn 1', responses: [resp] }];
    render(<UsageTab store={store} turns={one} />).unmount();
    expect(calls).toEqual(['load']);
    render(<UsageTab store={store} turns={[...one, { key: 't2', label: 'Turn 2', responses: [resp] }]} />);
    expect(calls).toEqual(['load', 'load', 'turnDone']);
  });

  it('a finished turn with no usable response counts reads again too, open or closed', () => {
    const calls: string[] = [];
    const store = fakeStore(calls);
    const one: UsageTurn[] = [{ key: 't1', label: 'Turn 1', responses: [resp] }];
    const h = render(<UsageTab store={store} turns={one} />);
    const two = [...one, { key: 't2', label: 'Turn 2', responses: [] }];
    h.rerender(<UsageTab store={store} turns={two} />);
    expect(calls).toEqual(['load', 'turnDone']);
    h.unmount();
    render(<UsageTab store={store} turns={[...two, { key: 't3', label: 'Turn 3', responses: [] }]} />);
    expect(calls).toEqual(['load', 'turnDone', 'load', 'turnDone']);
  });

  it('reopened with no turn finished meanwhile, it does not read again', () => {
    const calls: string[] = [];
    const store = fakeStore(calls);
    const one: UsageTurn[] = [{ key: 't1', label: 'Turn 1', responses: [resp] }];
    render(<UsageTab store={store} turns={one} />).unmount();
    render(<UsageTab store={store} turns={[...one]} />);
    expect(calls).toEqual(['load', 'load']);
  });
});
