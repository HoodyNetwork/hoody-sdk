// The computer picked for a ready-made Bot is deleted while the form is open: the field is empty and Add waits, so the Bot is never made
// on a computer the person did not pick. The next pick goes on.
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from '../data';
import page from '../page';
import type * as Create from './create';
import type { AddInput } from './create';
import { forgetLeft } from './left';

const w = vi.hoisted(() => ({ gone: '' }));
const sent: AddInput[] = [];
vi.mock('../data', async (original) => {
  const real = await original<typeof Data>();
  return { ...real, useComputers: () => { const q = real.useComputers(); return w.gone === '' ? q : { ...q, data: q.data?.filter((c) => c.id !== w.gone) }; } };
});
vi.mock('./create', async (original) => ({
  ...(await original<typeof Create>()),
  createBotFromTemplate: (input: AddInput) => { sent.push(input); return Promise.resolve({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [] }); },
}));

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready'), import('./AddDrawer')]);
}, 60_000);
beforeEach(() => { forgetLeft(); w.gone = ''; sent.length = 0; });

const drawer = async () => within(await screen.findByRole('dialog'));
const field = async () => (await drawer()).getByRole('button', { name: /Computer/ });
const pick = async (name: string) => {
  await userEvent.click(await field());
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'Computer' })).getByText(name));
  await waitFor(async () => expect(await field()).toHaveTextContent(name));
};
const addButton = async () => (await drawer()).findByRole('button', { name: 'Add' });
const isOff = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || (b as HTMLButtonElement).disabled;

it('the form never moves to another computer by itself: Add waits for a pick, and makes the Bot there', async () => {
  const r = await renderPage(page, { path: '/bots/ready/hoody/site-guard?drawer=add' });
  await userEvent.type(await (await drawer()).findByRole('textbox', { name: /^Which website should I watch\?/ }), 'shop.example');
  await pick('cinder');
  w.gone = 'c-cinder';
  await act(async () => { await r.queryClient.invalidateQueries(); });
  await waitFor(async () => expect(await field()).not.toHaveTextContent('cinder'));
  expect(await field()).not.toHaveTextContent('atlas');
  await waitFor(async () => expect(isOff(await addButton())).toBe(true));
  await pick('atlas');
  await waitFor(async () => expect(isOff(await addButton())).toBe(false));
  await userEvent.click(await addButton());
  await waitFor(() => expect(sent.map((s) => s.computerId)).toEqual(['c-atlas']));
}, 60_000);
