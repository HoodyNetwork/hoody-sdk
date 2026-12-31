// A ready-made Bot whose proposed model the person's own Claude has: until it is known whether the computer's agent can run a Bot on
// it, the form does not say that the model is not available, and Create never makes the Bot on another one. Where another model than the
// proposed one is chosen, one line says so, also with Claude connected.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { handoff, plan } from '@core';
import type * as Data from '../data';
import { pickModel } from '../newbot.testkit';
import page from '../page';
import words from '../parts/newbot2/strings.en.json';
import strings from '../strings.en.json';
import { CREATE, button, formOf, isOff, loadWindow, openChooser, openForm, pressCreate, roomForRows, showsModel, website } from './add.testkit';
import type * as Create from './create';
import type { AddInput } from './create';
import { forgetLeft } from './left';

/** What the read of the agent says: undefined while it is on its way, null once it failed. */
const w = vi.hoisted(() => ({ cap: undefined as boolean | null | undefined, asked: 0 }));
const sent: AddInput[] = [];
vi.mock('../data', async (original) => ({
  ...(await original<typeof Data>()),
  useLeadCap: () => ({ cap: w.cap, retry: () => { w.asked++; } }),
}));
vi.mock('./create', async (original) => ({
  ...(await original<typeof Create>()),
  createBotFromTemplate: (input: AddInput) => { sent.push(input); return Promise.resolve({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [] }); },
}));

beforeAll(async () => { await loadWindow(); }, 60_000);
beforeEach(() => {
  forgetLeft();
  roomForRows();
  w.cap = undefined;
  w.asked = 0;
  sent.length = 0;
});
afterEach(() => { vi.restoreAllMocks(); });

const READING = 'Reading which models atlas can use. One moment.';
/** The line about another model than the proposed one. */
const INSTEAD = /^Proposed: Claude Haiku 5\.5, not available on atlas\. .+ is chosen\.$/;
/** The form where the person is signed in to Claude on the computer, with its question answered. */
const open = async () => {
  const r = await openForm('claudeSignedIn');
  await userEvent.type(await website(), 'shop.example');
  return r;
};

it('while that is being read Create waits and says so; then the Bot is made on the proposed model', async () => {
  const r = await open();
  expect(await screen.findByText(READING)).toBeInTheDocument();
  // All else is read by then: only the agent's answer is still missing.
  await act(async () => { await new Promise((done) => setTimeout(done, 1500)); });
  expect(screen.getByText(READING)).toBeInTheDocument();
  expect(isOff(await button(CREATE))).toBe(true);
  expect(screen.queryByText(/^Proposed:/)).toBeNull();
  w.cap = true;
  await act(async () => { await r.queryClient.invalidateQueries(); });
  await showsModel(/Haiku 5\.5/);
  expect(screen.queryByText(/^Proposed:/), 'the proposed one is chosen: nothing to say').toBeNull();
  await pressCreate();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(plan.planModelOf(sent[0]!.model)?.member).toBe('claude');
}, 60_000);

it('when it could not be read the form says that, and offers to check again', async () => {
  w.cap = null;
  await open();
  expect(await screen.findByText(strings['runs.capFailed'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
  expect(screen.queryByText(/^Proposed:/)).toBeNull();
  await userEvent.click(await button(strings['runs.capRetry']));
  expect(w.asked).toBe(1);
}, 60_000);

it('another model chosen before a reload: Create does not wait for what the proposed one needs', async () => {
  const r = await open();
  await pickModel(/^Hoody Free/);
  await showsModel(/Hoody Free/);
  // eslint-disable-next-line no-restricted-globals -- the test reads what the tab keeps over a reload
  const kept = () => sessionStorage.getItem(handoff.HANDOFF_KEY) ?? '';
  await waitFor(() => expect(kept()).toContain('"model":"hoody-ai/'));
  const tab = kept();
  r.unmount();
  forgetLeft();
  const next = await renderPage(page, { path: '/bots', state: 'claudeSignedIn' });
  // eslint-disable-next-line no-restricted-globals -- what a reload leaves in the tab
  sessionStorage.setItem(handoff.HANDOFF_KEY, tab);
  await act(() => next.router.navigate({ href: formOf() }));
  await showsModel(/Hoody Free/);
  await waitFor(async () => expect(isOff(await button(CREATE))).toBe(false));
  expect(screen.queryByText(READING)).toBeNull();
}, 60_000);

it('Claude is connected, and the agent cannot run a Bot on it: one line names the proposed model and the chosen one', async () => {
  w.cap = false;
  await open();
  expect(await screen.findByText(INSTEAD)).toHaveTextContent('Proposed: Claude Haiku 5.5, not available on atlas. Hoody Free is chosen.');
  expect(screen.queryByRole('button', { name: words['model.connect'] })).toBeNull();
  // Once the person has chosen a model themselves there is nothing left to tell.
  await userEvent.click(await (await openChooser()).findByRole('option', { name: /Hoody Fast/ }));
  await waitFor(() => expect(screen.queryByText(INSTEAD)).toBeNull());
}, 60_000);

it('Claude is not connected: the line says that, with the way to connect it', async () => {
  w.cap = true;
  await openForm('claudePlan');
  await website();
  expect(await screen.findByText(words['model.freeInstead'].replace('{{free}}', 'Hoody Free').replace('{{computer}}', 'atlas'))).toBeInTheDocument();
  expect(await button(words['model.connect'])).toBeInTheDocument();
  expect(screen.queryByText(INSTEAD)).toBeNull();
}, 60_000);
