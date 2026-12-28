// Vitest: a plan's sign-in names "the window below" only where a window is drawn. The terminal Hub draws none, and neither does a page
// that gives no `screen`: a password the computer asks for is typed on the computer itself then, with "Try again" for afterwards.
import { render, screen, userEvent } from '@app/testing';
import type * as Core from '@core';
import { bootFixtureCore, fixtureWorld, type Target } from '@core';
import { beforeEach, expect, it, vi } from 'vitest';
import { PlanSignIn } from './PlanSignIn';
import strings from './PlanSignIn.strings.en.json';

const j = vi.hoisted(() => ({ starts: 0, view: {} as Record<string, unknown> }));
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  const job = { watch: () => () => undefined, subscribe: () => () => undefined, view: () => j.view, start: () => { j.starts++; }, reset: () => undefined, drawn: () => undefined, send: async () => 'taken', check: async () => false };
  return { ...real, plan: { ...real.plan, planJob: () => job } };
});
const atlas = fixtureWorld.current;
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const Window = () => <p>the window</p>;
const show = (windowed: boolean) => render(<PlanSignIn member="claude" target={target} realm="global" computer="atlas" {...(windowed ? { screen: Window } : {})} />);
const words = (key: keyof typeof strings) => strings[key].replaceAll('{{computer}}', 'atlas').replaceAll('{{name}}', strings['name.claude']);
beforeEach(() => {
  j.starts = 0;
  j.view = { at: 'problem', why: 'installPassword', doing: null, url: null, term: 7, code: 'open', note: null, doneAt: null };
  bootFixtureCore({});
});

it('the computer asks for its password, with the window: typed there, no button', () => {
  show(true);
  expect(screen.getByText('the window')).toBeInTheDocument();
  expect(screen.getByText(words('why.installPassword'))).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: strings.again })).toBeNull();
});

it('without a window: by hand on the computer, then Try again', async () => {
  show(false);
  expect(screen.queryByText(words('why.installPassword'))).toBeNull();
  expect(screen.getByText(words('why.byHand'))).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: strings.again }));
  expect(j.starts).toBe(1);
});

it.each([[true, 'why.unsure'], [false, 'why.unsureHere']] as const)('nobody can tell whether it worked (window %s): said as that, with a new link one press away', async (windowed, key) => {
  j.view = { at: 'problem', why: 'unsure', doing: null, url: 'https://claude.ai/oauth/authorize?x=1', term: 7, code: 'checking', note: null, doneAt: 1 };
  show(windowed);
  expect(screen.getByText(words(key))).toBeInTheDocument();
  expect(screen.queryByText(strings['done.claude'])).toBeNull();
  // The window stands open, and the used address does not stand beside it.
  expect(screen.queryByText('the window')?.closest('[inert]') ?? null).toBeNull();
  expect(screen.queryAllByText('the window')).toHaveLength(windowed ? 1 : 0);
  expect(screen.queryByText(strings.address)).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: strings.newLink }));
  expect(j.starts).toBe(1);
});

it.each([[true, 'note.typed'], [false, 'code.checking']] as const)('a code whose Enter was refused (window %s): %s', (windowed, key) => {
  j.view = { at: 'link', why: null, doing: null, url: 'https://claude.ai/oauth/authorize?x=1', term: 7, code: 'checking', note: 'typed', doneAt: null };
  show(windowed);
  expect(screen.getByText(words(key))).toBeInTheDocument();
  expect(screen.queryAllByText(/window below/)).toHaveLength(windowed ? 1 : 0);
});
