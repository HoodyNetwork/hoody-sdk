// Vitest: the Agents mount hands AgentsView the route's choice and moves the route itself; a delete
// leaves the gone agent's route for the index, replacing it so Back skips it. AgentsView is a stub that keeps its
// props (its own behaviour is AgentsView.test.tsx's).
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { agent, answers, reply } from '@core';
import { act, renderPage, screen, waitFor } from '@app/testing';
import type { AgentsViewProps } from './agents/AgentsView';
import type * as PaneModule from './parts/Pane';
import { links } from './links';
import page from './page';

const seen = vi.hoisted(() => ({ props: [] as AgentsViewProps[] }));
vi.mock('./agents/AgentsView', () => ({
  AgentsView: (p: AgentsViewProps) => {
    seen.props.push(p);
    return <p>agents stub {p.selected ?? 'none'}</p>;
  },
}));

// The pause store as the AI screens get it (useAiPause), counted: who follows it (subscribe) and who keeps it reading (hold).
const pause = vi.hoisted(() => ({ subscribes: 0, holds: 0, wrapped: new WeakMap<object, object>() }));
vi.mock('./parts/Pane', async (orig) => {
  const real = await orig<typeof PaneModule>();
  return {
    ...real,
    useAiPause: () => {
      const store = real.useAiPause();
      if (!store) return store;
      let w = pause.wrapped.get(store) as typeof store | undefined;
      if (!w) {
        w = { ...store, subscribe: (fn: () => void) => { pause.subscribes++; return store.subscribe(fn); }, hold: () => { pause.holds++; return store.hold(); } };
        pause.wrapped.set(store, w);
      }
      return w;
    },
  };
});

const SLOW = { timeout: 5000 };
const last = () => seen.props[seen.props.length - 1]!;

// The page's own chunk (its load(), import('./tab')) loads once per file before the first visit: renderPage does not
// wait for it, and its cold transform on a busy machine outlives SLOW, which is about the page, not the import.
beforeAll(async () => {
  await import('./tab');
}, 120_000);

describe('the Agents mount', () => {
  it('gives AgentsView the route choice; a pick pushes /ai/agents/<name>', async () => {
    const r = await renderPage(page, { path: links.agents });
    await screen.findByText('agents stub none', undefined, SLOW);
    act(() => last().onSelect!('a b/c'));
    // One segment under /ai/agents (the '/' in the name stays escaped), and the stub gets the name back whole.
    await waitFor(() => expect(r.router.state.location.pathname.split('/')).toHaveLength(4), SLOW);
    expect(decodeURIComponent(r.router.state.location.pathname.split('/')[3]!)).toBe('a b/c');
    await screen.findByText('agents stub a b/c', undefined, SLOW);
  });

  it('a delete goes to the index and replaces the gone entry (Back skips it)', async () => {
    const r = await renderPage(page, { path: links.agents });
    await screen.findByText('agents stub none', undefined, SLOW);
    act(() => last().onSelect!('reviewer'));
    await screen.findByText('agents stub reviewer', undefined, SLOW);
    const depth = r.router.history.length;
    act(() => last().onDeleted!());
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/ai/agents'), SLOW);
    expect(r.router.history.length).toBe(depth);
    act(() => r.router.history.back());
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/ai/agents'), SLOW);
    expect(screen.getByText('agents stub none')).toBeInTheDocument();
  });
});

describe('the Agents mount and the computer\'s pause', () => {
  // The pane foot's pause store is the one Agents reads: while it says paused, Reset and Delete are off (Source.tsx).
  it('passes paused once the pause read says so, and not before', async () => {
    seen.props.length = 0;
    await renderPage(page, { path: links.agents, rules: [reply(agent.pauseRoutes.get, () => answers.ok({ paused: true, since_ms: 1000, gen: 2 }))] });
    await screen.findByText('agents stub none', undefined, SLOW);
    await waitFor(() => expect(last().paused).toBe(true), SLOW);
  });

  it('a running computer passes paused false', async () => {
    seen.props.length = 0;
    await renderPage(page, { path: links.agents, rules: [reply(agent.pauseRoutes.get, () => answers.ok({ paused: false, since_ms: 0, gen: 1 }))] });
    await screen.findByText('agents stub none', undefined, SLOW);
    await waitFor(() => expect(last().paused).toBe(false), SLOW);
  });
});

describe('the pause store outside Agents', () => {
  // Only the Agents branch holds and follows the pause (kit useHoldPause / usePauseView): another screen of the tab
  // neither keeps it reading nor re-renders on its changes.
  it('TODOs neither hold nor subscribe to it; Agents does both', async () => {
    pause.subscribes = 0;
    pause.holds = 0;
    await renderPage(page, { path: links.todos, rules: [reply(agent.pauseRoutes.get, () => answers.ok({ paused: false, since_ms: 0, gen: 1 }))] });
    await waitFor(() => expect(document.body.textContent).not.toBe(''), SLOW);
    await new Promise((r) => setTimeout(r, 200));
    expect(pause.subscribes).toBe(0);
    expect(pause.holds).toBe(0);
    await renderPage(page, { path: links.agents, rules: [reply(agent.pauseRoutes.get, () => answers.ok({ paused: true, since_ms: 1000, gen: 2 }))] });
    await screen.findByText('agents stub none', undefined, SLOW);
    await waitFor(() => expect(last().paused).toBe(true), SLOW);
    expect(pause.holds).toBeGreaterThan(0);
    expect(pause.subscribes).toBeGreaterThan(0);
  });
});
