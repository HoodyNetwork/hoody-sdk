// The computer picked for a ready-made Bot is deleted while the form is open: the field is empty and Create waits, so the Bot is never
// made on a computer the person did not pick. The next pick goes on.
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, userEvent, waitFor } from '@app/testing';
import type * as Data from '../data';
import { CREATE, button, computerField, isOff, loadWindow, openForm, pickComputer, pressCreate, website } from './add.testkit';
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

beforeAll(async () => { await loadWindow(); }, 60_000);
beforeEach(() => { forgetLeft(); w.gone = ''; sent.length = 0; });

it('the form never moves to another computer by itself: Create waits for a pick, and makes the Bot there', async () => {
  const r = await openForm();
  await userEvent.type(await website(), 'shop.example');
  await pickComputer('cinder');
  w.gone = 'c-cinder';
  await act(async () => { await r.queryClient.invalidateQueries(); });
  await waitFor(async () => expect(await computerField()).not.toHaveTextContent('cinder'));
  expect(await computerField()).not.toHaveTextContent('atlas');
  await waitFor(async () => expect(isOff(await button(CREATE))).toBe(true));
  await pickComputer('atlas');
  await pressCreate();
  await waitFor(() => expect(sent.map((s) => s.computerId)).toEqual(['c-atlas']));
}, 60_000);
