// Vitest: New Bot came back with a kept form (a trip, or a sign-in that took the page away), the person wrote on, chose another
// computer and signed in there: the address follows, which drops the trip. What is typed stays; a new opening starts a fresh form.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore, capture, CoreQueryProvider, handoff, providers } from '@core';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { registerTargets, type Computer } from './data';
import { jobField, modelField, openMore, openMoreModels, pickModel } from './newbot.testkit';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

const comp = (id: string, name: string): Computer => ({ id, name, server: `srv-${id}`, flag: '', state: 'running', listState: 'ok', suspended: 0, hasMore: false });
const COMPUTERS = [comp('c1', 'atlas'), comp('c2', 'borealis')];
const HREF = '/bots?drawer=new&initial=c1';

const MODELS = [{ spec: 'openai/gpt-x', label: 'GPT X' }] as never;

/** `initial`: the computer the address names; without it the form stands on the current one, atlas. */
interface At { open: boolean; initial?: string }
let to: (o: At) => void = () => undefined;
function Host({ first }: { first: At }) {
  const [now, set] = useState(first);
  to = set;
  return <NewBotWindow open={now.open} onClose={() => undefined} computers={COMPUTERS} realms={[]} bots={[]} models={MODELS} offer={undefined} {...(now.initial ? { initialComputer: now.initial } : {})} currentComputer="c1" onOpenBot={() => undefined} />;
}
const move = (o: At) => act(async () => { to(o); await new Promise((ok) => setTimeout(ok, 20)); });
const box = () => waitFor(() => jobField(), { timeout: 8000 });
/** The name stands under "More". */
const nameField = async () => {
  await openMore();
  return screen.getByRole('textbox', { name: strings['newBot.name'] });
};

beforeEach(() => {
  bootFixtureCore({ realm: 'all' });
  registerTargets(COMPUTERS.map((c) => ({ id: c.id, project_id: 'p-1', server_name: c.server })));
});
afterEach(() => { cleanup(); handoff.removeHandoff('c1'); handoff.removeHandoff('c2'); });

/** As a sign-in keeps the form ("claude": a trip that never left), so it opens on the form itself; "endpoint": a trip to the AI page. */
const keep = (id: string, computer: string, name: string, instructions: string, href: string, dest: 'claude' | 'endpoint' = 'claude', more: object = {}, scope: object = {}) => {
  const ctx = capture();
  expect(handoff.writeHandoff({
    v: 1, id: handoff.newHandoffId(), at: Date.now(), scope: { account: String(ctx.account ?? ''), realm: ctx.realm, computer: id, gen: ctx.gen, boot: '', ...scope },
    origin: { page: 'bots', href, label: 'New Bot', focus: 'nb-model' }, target: { computer: id, name: computer }, dest,
    draft: { kind: 'newBot', name, instructions, link: false, computer: id, model: { spec: 'hoody-ai/hoody-free', consent: false }, ...more },
  })).toBe(true);
};
async function mount(first: At) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host first={first} /> }), history: createMemoryHistory({ initialEntries: [HREF] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}
/** The form as it came back for atlas, with more written into it since. */
async function cameBack() {
  keep('c1', 'atlas', 'Quiet Heron', 'Answer my customers', HREF);
  await mount({ open: true, initial: 'c1' });
  await waitFor(async () => expect(await box()).toHaveValue('Answer my customers'), { timeout: 8000 });
  fireEvent.change(await box(), { target: { value: 'Answer my customers in Japanese' } });
}

it('a link that names another computer starts a fresh form there', async () => {
  await cameBack();
  await move({ open: true, initial: 'c2' });
  expect(await box()).toHaveValue('');
  const d = await screen.findByRole('dialog', { name: strings['newBot.title'] });
  expect(within(d).getByRole('button', { name: new RegExp(strings['picker.computer.label']) })).toHaveTextContent('borealis');
  expect(await nameField()).not.toHaveValue('Quiet Heron');
}, 30_000);

/** Another computer is chosen in the form, and a sign-in there moves the address to it. */
const onBorealis = async () => {
  const d = await screen.findByRole('dialog', { name: strings['newBot.title'] });
  fireEvent.click(within(d).getByRole('button', { name: new RegExp(strings['picker.computer.label']) }));
  fireEvent.click(within(await screen.findByRole('dialog', { name: strings['picker.computer.label'] })).getByText('borealis'));
  await waitFor(() => expect(within(d).getByRole('button', { name: new RegExp(strings['picker.computer.label']) })).toHaveTextContent('borealis'));
  await move({ open: true, initial: 'c2' });
};

it('an older form kept for the other computer never replaces what is typed now', async () => {
  await cameBack();
  // Found by the address, which stays the same here while the page would name the other computer in it.
  keep('c2', 'borealis', 'Older', 'An older form, left ten minutes ago', HREF);
  await onBorealis();
  expect(handoff.handoffAtOrigin('c2', HREF)).toBeNull();
  expect(await box()).toHaveValue('Answer my customers in Japanese');
}, 30_000);

it('a form a sign-in kept comes back as it was left, its switch and its helpers\' model too', async () => {
  keep('c1', 'atlas', 'Quiet Heron', 'Answer my customers', HREF, 'claude', { yolo: false, model: { spec: 'openai/gpt-x', consent: false }, helpers: 'hoody-ai/hoody-free', follow: false });
  await mount({ open: true, initial: 'c1' });
  await waitFor(async () => expect(await box()).toHaveValue('Answer my customers'), { timeout: 8000 });
  // Said before Create is pressed, with "More" still closed.
  expect(screen.getByRole('button', { name: new RegExp(words['rights.asks']) })).toBeInTheDocument();
  expect(await nameField()).toHaveValue('Quiet Heron');
  expect(screen.getByRole('switch', { name: strings['newBot.auto'] })).not.toBeChecked();
  expect(screen.getByRole('checkbox')).not.toBeChecked();
}, 30_000);

it('helpers that had a model of their own only because of a combined one follow the next ordinary model', async () => {
  keep('c1', 'atlas', 'Quiet Heron', '', HREF, 'claude', { model: { spec: 'fusion/council', consent: false }, helpers: 'hoody-ai/hoody-free', follow: true });
  await mount({ open: true, initial: 'c1' });
  await box();
  await waitFor(async () => expect(await nameField()).toHaveValue('Quiet Heron'), { timeout: 8000 });
  await pickModel(/Hoody Free/);
  await openMore();
  expect(await screen.findByRole('checkbox', undefined, { timeout: 4000 })).toBeChecked();
}, 30_000);

it('an older trip that is not taken gives the list nothing either: "All models" changes no model', async () => {
  await mount({ open: true });
  fireEvent.change(await box(), { target: { value: 'typed now' } });
  const scope = providers.scopeOf({ ...capture(), target: { project: { id: 'p-1' }, container: { id: 'c1', server_name: 'srv-c1' } } } as never);
  keep('c1', 'atlas', 'Older', '', HREF, 'endpoint', { model: { spec: 'openai/gpt-x', consent: true } }, scope);
  await move({ open: true, initial: 'c1' });
  expect(modelField()).toHaveTextContent('Hoody Free');
  const list = await openMoreModels();
  // The list would take the trip's model with its first reads and close by itself.
  await act(async () => { await new Promise((ok) => setTimeout(ok, 1500)); });
  expect(list).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(await box()).toHaveValue('typed now');
  expect(modelField()).toHaveTextContent('Hoody Free');
}, 30_000);

it.each(['claude', 'endpoint'] as const)('nor what is switched now, when nothing is typed: "Allow everything" stays off (%s)', async (dest) => {
  await mount({ open: true });
  await box();
  await openMore();
  const allow =await screen.findByRole('switch', { name: strings['newBot.auto'] }, { timeout: 8000 });
  expect(allow).toBeChecked();
  fireEvent.click(allow);
  expect(allow).not.toBeChecked();
  // An older sign-in's form still waits under the address that the sign-in pressed now names.
  keep('c1', 'atlas', 'Older', '', HREF, dest);
  await move({ open: true, initial: 'c1' });
  expect(handoff.handoffAtOrigin('c1', HREF)).toBeNull();
  await openMore();
  expect(screen.getByRole('switch', { name: strings['newBot.auto'] })).not.toBeChecked();
  expect(await nameField()).not.toHaveValue('Older');
}, 30_000);

it('what was written stays when the address follows the computer chosen in the form', async () => {
  await cameBack();
  await onBorealis();
  expect(await box()).toHaveValue('Answer my customers in Japanese');
  expect(await nameField()).toHaveValue('Quiet Heron');
  // Closed and opened again: a fresh form.
  await move({ open: false, initial: 'c2' });
  await move({ open: true, initial: 'c2' });
  expect(await box()).toHaveValue('');
}, 30_000);
