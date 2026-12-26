// A ready-made Bot whose proposed model the person's own Claude has: until it is known whether the computer's agent can run a Bot on
// it, the form does not say that the computer "cannot use" the model, and Add never makes the Bot on another one.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { handoff, plan } from '@core';
import type * as Data from '../data';
import page from '../page';
import strings from '../strings.en.json';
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

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready'), import('./AddDrawer')]);
}, 60_000);
beforeEach(() => {
  forgetLeft();
  w.cap = undefined;
  w.asked = 0;
  sent.length = 0;
  // The chooser draws only the rows its box has room for: give every box a size, as ../model.picker.test.tsx does.
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => { vi.restoreAllMocks(); });

const drawer = async () => within(await screen.findByRole('dialog'));
/** The form where the person is signed in to Claude on the computer, with its question answered. */
const open = async () => {
  const r = await renderPage(page, { path: '/bots/ready/hoody/site-guard?drawer=add', state: 'claudeSignedIn' });
  await userEvent.type(await (await drawer()).findByRole('textbox', { name: /^Which website should I watch\?/ }), 'shop.example');
  return r;
};
const add = async () => (await drawer()).findByRole('button', { name: 'Add' });
const isOff = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || (b as HTMLButtonElement).disabled;

it('while that is being read Add waits and says so; then the Bot is made on the proposed model', async () => {
  const r = await open();
  expect(await screen.findByText('Reading which models atlas can use. One moment.')).toBeInTheDocument();
  // All else is read by then: only the agent's answer is still missing.
  await act(async () => { await new Promise((done) => setTimeout(done, 1500)); });
  expect(screen.getByText('Reading which models atlas can use. One moment.')).toBeInTheDocument();
  expect(isOff(await add())).toBe(true);
  expect(screen.queryByText(/cannot use the proposed/)).toBeNull();
  w.cap = true;
  await act(async () => { await r.queryClient.invalidateQueries(); });
  expect(await screen.findByText('The model proposed for this Bot.')).toBeInTheDocument();
  await waitFor(async () => expect(isOff(await add())).toBe(false));
  await userEvent.click(await add());
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(plan.planModelOf(sent[0]!.model)?.member).toBe('claude');
}, 60_000);

it('when it could not be read the form says that, and offers to check again', async () => {
  w.cap = null;
  await open();
  expect(await screen.findByText(strings['runs.capFailed'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
  expect(screen.queryByText(/cannot use the proposed/)).toBeNull();
  await userEvent.click(await (await drawer()).findByRole('button', { name: strings['runs.capRetry'] }));
  expect(w.asked).toBe(1);
}, 60_000);

it('another model chosen before a reload: Add does not wait for what the proposed one needs', async () => {
  const r = await open();
  await userEvent.click(await (await drawer()).findByRole('button', { name: 'Change model' }));
  await userEvent.click((await (await drawer()).findAllByRole('option', { name: /^Hoody Free/ }))[0]!);
  await screen.findByText('The model you chose.');
  // eslint-disable-next-line no-restricted-globals -- the test reads what the tab keeps over a reload
  const kept = () => sessionStorage.getItem(handoff.HANDOFF_KEY) ?? '';
  await waitFor(() => expect(kept()).toContain('"model":"hoody-ai/'));
  const tab = kept();
  r.unmount();
  forgetLeft();
  const next = await renderPage(page, { path: '/bots/ready/hoody/site-guard', state: 'claudeSignedIn' });
  // eslint-disable-next-line no-restricted-globals -- what a reload leaves in the tab
  sessionStorage.setItem(handoff.HANDOFF_KEY, tab);
  await act(() => next.router.navigate({ href: '/bots/ready/hoody/site-guard?drawer=add' }));
  expect(await screen.findByText('The model you chose.')).toBeInTheDocument();
  await waitFor(async () => expect(isOff(await add())).toBe(false));
  expect(screen.queryByText('Reading which models atlas can use. One moment.')).toBeNull();
}, 60_000);

it('control: an agent that cannot run a Bot on it is said as that', async () => {
  w.cap = false;
  await open();
  expect(await screen.findByText(/^atlas cannot use the proposed Claude Haiku 5\.5 now/)).toBeInTheDocument();
}, 60_000);
