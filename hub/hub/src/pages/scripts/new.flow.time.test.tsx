// Vitest (New script flow, the AI way): the time a person wrote in the description arrives in "When it runs", or the step asks for it.
// It was dropped without a word before: "Every hour, check my website" went live as "Only when its address is called".
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const io = vi.hoisted(() => ({ answer: null as string | null, asked: [] as string[], sent: [] as string[] }));
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  const spy = (name: string) => async () => { io.sent.push(name); return { outcome: 'done', data: {} }; };
  return {
    ...real,
    useAskStore: () => 0,
    useOverview: fx.overviewOf([fx.comp(fx.ATLAS, 'atlas', 'a.00a1', 'n1')]),
    useScriptsTarget: () => fx.targetOf(fx.shown.id),
    useResolve: () => ({ mutateAsync: async () => ({ outcome: 'done', data: { matched: false } }) }),
    useBoundSends: () => ({ shown: true, validate: spy('validate'), write: spy('write'), instantiate: spy('instantiate') }),
    useReadTime: () => async (_model: string, text: string) => { io.asked.push(text); return io.answer; },
  };
});

import page from './page';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const TEXT = 'Every hour, check my website';
beforeEach(() => { clearDrafts(); mintDraft('aaaaaaaaaa'); io.answer = null; io.asked.length = 0; });

async function toWhere() {
  const user = userEvent.setup();
  const r = await renderPage(page, { state: 'many', path: '/scripts/new/aaaaaaaaaa' });
  await user.type(await screen.findByRole('textbox', { name: strings['flow.what.describe'] }, SLOW), TEXT);
  await user.click(screen.getByRole('button', { name: strings['flow.continue'] }));
  await screen.findByRole('textbox', { name: strings['new.address'] }, SLOW);
  return { user, r };
}
const tile = (label: string) => screen.getByRole('radio', { name: new RegExp(label) }) as HTMLInputElement;

describe('New script: the time in the description', () => {
  it('is set as the schedule, and the step says which words it comes from', async () => {
    io.answer = '{"repeat":"hours","every":1,"words":"Every hour"}';
    await toWhere();
    expect(await screen.findByText(strings['flow.where.timeRead'].replace('{{words}}', 'Every hour'), undefined, SLOW)).toBeTruthy();
    expect(tile(strings['flow.where.alsoSchedule']).checked).toBe(true);
    expect(io.asked).toEqual([TEXT]);
  });

  it('that could not be read chooses nothing for the person: Build it stays until they choose, and their choice stands', async () => {
    const { user, r } = await toWhere();
    await screen.findByText(strings['flow.where.timeUnread'], undefined, SLOW);
    expect(tile(strings['flow.where.onlyCalled']).checked).toBe(false);
    expect(tile(strings['flow.where.alsoSchedule']).checked).toBe(false);
    await user.click(screen.getByRole('button', { name: strings['flow.where.build'] }));
    expect(new URLSearchParams(r.router.state.location.searchStr).get('step')).toBe('where');
    await user.click(tile(strings['flow.where.onlyCalled']));
    await waitFor(() => expect(screen.queryByText(strings['flow.where.timeUnread'])).toBeNull());
    expect(tile(strings['flow.where.onlyCalled']).checked).toBe(true);
    expect(io.asked).toHaveLength(1);
  });

  it('a description without a time says nothing about one', async () => {
    io.answer = '{"repeat":"none"}';
    await toWhere();
    await waitFor(() => expect(tile(strings['flow.where.onlyCalled']).checked).toBe(true), SLOW);
    expect(screen.queryByText(strings['flow.where.timeUnread'])).toBeNull();
  });
});
