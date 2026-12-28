// Vitest: how long a step takes is said as it is. An update names its usual time and, a minute on, that it takes longer than usual;
// the wait for the link after it counts from its own start.
import { act, render, screen } from '@app/testing';
import type * as Core from '@core';
import { bootFixtureCore, fixtureWorld, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PlanSignIn } from './PlanSignIn';
import strings from './PlanSignIn.strings.en.json';

const j = vi.hoisted(() => ({ view: {} as Record<string, unknown> }));
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  const job = { watch: () => () => undefined, subscribe: () => () => undefined, view: () => j.view, start: () => undefined, reset: () => undefined, drawn: () => undefined, send: async () => 'taken', check: async () => undefined };
  return { ...real, plan: { ...real.plan, planJob: () => job } };
});
const atlas = fixtureWorld.current;
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const part = (old = false) => <PlanSignIn member="claude" target={target} realm="global" computer="atlas" {...(old ? { signedIn: 'old' as const } : {})} />;
const words = (key: keyof typeof strings) => strings[key].replaceAll('{{computer}}', 'atlas').replaceAll('{{name}}', strings['name.claude']);
const works = (doing: string) => ({ at: 'working', why: null, doing, url: null, term: 7, code: null, note: null, doneAt: null });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  bootFixtureCore({});
  vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); });

it('while Claude Code is too old or being updated nothing says that it runs with Claude, nor on whose terms; a sign-in says both', () => {
  const said = () => [screen.queryByText(words('runs.claude')) !== null, screen.queryByRole('link', { name: strings.terms }) !== null];
  j.view = { ...works('check'), at: 'idle', doing: null };
  const { rerender } = render(part());
  expect(said()).toEqual([true, true]);
  // "Update it" stands there.
  rerender(part(true));
  expect(screen.getByRole('button', { name: strings.update })).toBeInTheDocument();
  expect(said()).toEqual([false, false]);
  // Pressed at the model's own row, which does not know that it is too old: from the update up to its end.
  for (const doing of ['update', 'finish']) {
    j.view = works(doing);
    rerender(part());
    expect(said(), doing).toEqual([false, false]);
  }
  j.view = works('link');
  rerender(part());
  expect(said()).toEqual([true, true]);
  // Switched on only, with no update before it.
  j.view = works('finish');
  rerender(part());
  expect(said()).toEqual([true, true]);
});

it('an update says its usual time, and after a minute that it takes longer; the link after it starts its own wait', async () => {
  j.view = works('update');
  const { rerender } = render(part());
  await pass(59_000);
  expect(screen.getByText(words('work.update'))).toBeInTheDocument();
  await pass(1_500);
  expect(screen.getByText(words('work.updateSlow'))).toBeInTheDocument();
  expect(screen.queryByText(words('work.update'))).toBeNull();
  j.view = works('link');
  rerender(part());
  expect(screen.getByText(words('work.link'))).toBeInTheDocument();
  await pass(9_000);
  expect(screen.getByText(words('work.link'))).toBeInTheDocument();
  await pass(1_500);
  expect(screen.getByText(words('work.slow'))).toBeInTheDocument();
});
