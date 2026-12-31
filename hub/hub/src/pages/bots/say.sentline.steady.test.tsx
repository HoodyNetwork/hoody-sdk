// What the page says of a sent message never blinks: while a second message is on its way, what stands for the one before stays
// (Say onSent), so the conversation's line does not go and come back on every message sent while the Bot works.
import { CoreQueryProvider } from '@core';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { BotView, SayAnswer } from './data';
import { Say, type SentNow } from './parts/Say';
import S from './strings.en.json';

const say = vi.hoisted(() => ({ answers: [] as unknown[], pending: null as null | (() => void) }));
vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ mic: null, talk: null, band: null, captions: null, notes: [] }),
}));
vi.mock('./data', async (real) => ({
  ...(await real<typeof Data>()),
  useSay: () => ({
    // Each send answers when the test lets it (say.pending), with the next answer of the list.
    send: () => new Promise((res) => { say.pending = () => res({ outcome: 'done', data: say.answers.shift() }); }),
    held: false,
    check: async () => null,
    checking: false,
    stopTracking: vi.fn(),
    sending: false,
  }),
}));

const KEY = 'c1~r1~chief';
const view = (over: Partial<BotView> = {}) => ({ name: 'Chief', gate: null, turnRunning: true, turnId: 't1', queued: 0, ...over }) as unknown as BotView;
const m1: SayAnswer = { messageId: 'm1', state: 'posted', turnId: 't1' };
const m2: SayAnswer = { messageId: 'm2', state: 'posted', turnId: 't1' };
/** Everything the page was told, in order. */
let told: (SentNow | null)[] = [];
const onSent = (x: SentNow | null) => { told.push(x); };
const el = (bot: BotView, viewAt: number) => <CoreQueryProvider><Say bot={bot} botKey={KEY} rows={[]} viewAt={viewAt} onSent={onSent} /></CoreQueryProvider>;
const box = () => screen.getByRole('textbox', { name: S['say.label'] });

beforeEach(() => { say.answers = [m1, m2]; say.pending = null; told = []; });

async function send(text: string) {
  await userEvent.type(box(), text);
  await userEvent.click(screen.getByRole('button', { name: S['say.send'] }));
}

describe('what stands for a sent message is steady', () => {
  it('a second message sent while the first one stands: nothing goes in between', async () => {
    render(el(view(), 1));
    await send('HI');
    await act(async () => { say.pending?.(); });
    expect(told.at(-1)).toMatchObject({ state: 'posted', text: 'HI' });
    const from = told.length;
    await send('AND MORE');
    // On its way: the message before still stands.
    expect(told.slice(from)).toEqual([]);
    await act(async () => { say.pending?.(); });
    expect(told.slice(from)).not.toContain(null);
    expect(told.at(-1)).toMatchObject({ state: 'posted', text: 'AND MORE' });
  });
});
