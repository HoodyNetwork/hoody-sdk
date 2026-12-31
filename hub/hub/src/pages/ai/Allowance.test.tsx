// Models & keys → Hoody AI allowance: each server's lanes in core's words (a lane without a reading or an unreadable
// server is never a 0), the account's empty and failed reads, and the separate AI credit balance.
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Allowance } from './data';
import { AllowanceSection, LiveStatusSetting } from './Allowance';
import strings from './Allowance.strings.en.json';
import aiStrings from './strings.en.json';
import { mount } from './agents/routed';

const R = vi.hoisted(() => ({ q: null as unknown as { data?: Allowance; error: unknown; isPending: boolean; refetch: () => Promise<unknown> } }));
vi.mock('./data', async (original) => ({ ...await original<Record<string, unknown>>(), useAllowance: () => R.q, useCredit: () => ({ data: { aiLive: true, aiRemaining: 8.5 }, isPending: false }) }));

const refetch = vi.fn(() => Promise.resolve());
const read = (o: Partial<typeof R.q>) => { R.q = { data: undefined, error: null, isPending: false, refetch, ...o }; };
const lane = (l: string, pct: number | null, off = false) => ({ lane: l as 'chat', off, pct, resets: null });
const ALLOW: Allowance = {
  servers: [
    { id: 'a', name: 'atlas', ok: true, lanes: [lane('chat', 30), lane('decisions', 100), lane('speech', null, true), lane('transcription', null)] },
    { id: 'b', name: 'spare', ok: false, lanes: [] },
  ],
  truncated: true,
};
const row = (name: string) => screen.getAllByRole('row').find((r) => within(r).queryByText(name)) as HTMLElement;

beforeEach(() => refetch.mockClear());
afterEach(cleanup);

describe('the allowance of each server', () => {
  it('uses the saved name for readable and unavailable servers, never their technical host', async () => {
    const { allowanceOf } = await import('./data');
    const host = 'paid-aabbccddeeff001122334455';
    const data = allowanceOf({ data: { servers: [
      { status: 'ok', server: { id: 'one', name: host, display_name: 'Bright Lynx' }, lanes: {} },
      { status: 'error', server: { id: 'two', name: host, display_name: 'Calm Falcon' } },
    ] } });
    read({ data });
    await mount(<AllowanceSection />, '/ai/models');
    expect(row('Bright Lynx')).toBeTruthy();
    expect(row('Calm Falcon')).toBeTruthy();
    expect(screen.queryByRole('row', { name: /paid-[a-f0-9]+/i })).toBeNull();
    expect(screen.queryByText(host)).toBeNull();
  });

  it('says each lane in words, never a 0 for what was not read', async () => {
    read({ data: ALLOW });
    await mount(<AllowanceSection />, '/ai/models');
    const atlas = row('atlas');
    expect(within(atlas).getByText(/30%/)).toBeTruthy();
    expect(within(atlas).getByRole('meter', { name: `${strings['aiu.lane.decisions']}: ${strings['aiu.full']}` })).toBeTruthy();
    expect(within(atlas).getByText(strings['aiu.off'])).toBeTruthy();
    // A lane with no reading, and one the answer left out (web search), say so.
    expect(within(atlas).getAllByText(strings['aiu.unknown'])).toHaveLength(2);
    // An unreadable server says so once, under its name, with Try again; its lanes stay empty (never a 0 or repeated "No reading").
    const spare = row('spare');
    expect(within(spare).getAllByText(strings['aiu.unavailable'])).toHaveLength(1);
    // Short enough for one line of the narrow Server column (a long sentence took four rows there).
    expect([...strings['aiu.unavailable']].length).toBeLessThanOrEqual(18);
    expect(within(spare).queryByText(strings['aiu.unknown'])).toBeNull();
    expect(within(spare).queryByRole('meter')).toBeNull();
    expect(within(spare).queryByText(/0%/)).toBeNull();
    expect(screen.getByText(strings.truncated)).toBeTruthy();
    expect(screen.getByText(aiStrings['sec.allowanceDescServer'])).toBeTruthy();
    await userEvent.click(within(spare).getByRole('button', { name: strings['aiu.retry'] }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('no server: the empty state says where the allowance comes from', async () => {
    read({ data: { servers: [], truncated: false } });
    const { router } = await mount(<AllowanceSection />, '/ai/models');
    expect(screen.getByText(strings['empty.reading'])).toBeTruthy();
    // Said once: the sentence above the list is for an account that has a server.
    expect(screen.getByText(strings['empty.owned'])).toBeTruthy();
    expect(screen.queryByText(aiStrings['sec.allowanceDescServer'])).toBeNull();
    // The way to a server sits beside the words, and only there: it opens the plans.
    await userEvent.click(screen.getByRole('button', { name: strings['empty.plans'] }));
    expect(router.state.location.href).toBe('/plans#plans');
  });

  it('a refused read says why in core\'s words and Try again reads again', async () => {
    read({ error: { kind: 'forbidden' } });
    await mount(<AllowanceSection />, '/ai/models');
    expect(screen.getByText(strings['aiu.noAccess'])).toBeTruthy();
    // The ways to the wallet and the plans do not go with it.
    expect(screen.getByRole('button', { name: strings.wallet })).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['empty.plans'] })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetch).toHaveBeenCalled();
  });
});

describe('Live status', () => {
  it('is on by default, says what is sent and what never is, and keeps the person\'s choice in this browser', async () => {
    // On the page it stands under Advanced.
    await mount(<LiveStatusSetting />, '/ai/models');
    const box = () => screen.getByRole<HTMLInputElement>('switch', { name: strings['live.title'] });
    expect(box().checked).toBe(true);
    const group = screen.getByRole('group', { name: strings['live.title'] });
    expect(within(group).getByText(/task's title, its tool names, the kinds of files, counts and times, and never your messages/)).toBeTruthy();
    await userEvent.click(box());
    expect(box().checked).toBe(false);
    // Kept over a new visit, both ways.
    cleanup();
    await mount(<LiveStatusSetting />, '/ai/models');
    expect(box().checked).toBe(false);
    await userEvent.click(box());
    cleanup();
    await mount(<LiveStatusSetting />, '/ai/models');
    expect(box().checked).toBe(true);
  });
});

describe('Add AI credit', () => {
  it('distinguishes AI credit from the wallet and links to server plans instead of offering a buy button', async () => {
    read({ data: ALLOW });
    // On the page the credit is a figure of Spending; the short form (an account without a server) keeps it as one line, no part with a title.
    await mount(<AllowanceSection compact />, '/ai/models');
    expect(screen.queryByRole('heading', { name: strings['credit.title'] })).toBeNull();
    const credit = screen.getByRole('group', { name: strings['credit.title'] });
    expect(within(credit).getByText('$8.50 credit left')).toBeTruthy();
    expect(within(credit).getByText(strings['credit.separate'], { exact: false })).toBeTruthy();
    expect(within(credit).queryByRole('button', { name: new RegExp(strings['credit.button'], 'i') })).toBeNull();
    cleanup();
    const { router } = await mount(<AllowanceSection />, '/ai/models');
    expect(screen.queryByRole('button', { name: new RegExp(strings['credit.button'], 'i') })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['empty.plans'] }));
    expect(router.state.location.href).toBe('/plans#plans');
    expect(refetch).not.toHaveBeenCalled();
  });
});
