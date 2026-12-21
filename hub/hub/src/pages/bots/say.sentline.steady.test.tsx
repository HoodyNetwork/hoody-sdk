// The sent line never blinks: a message sent while the line of the one before stands keeps that line up while it is on its way,
// so the chat box does not jump down and up by the line's height on every message sent while the Bot works.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { BotView, SayAnswer } from './data';
import { Say } from './parts/Say';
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
const el = (bot: BotView, viewAt: number) => <Say bot={bot} botKey={KEY} rows={[]} viewAt={viewAt} />;
const line = () => screen.queryByText(S['say.sent']);
const box = () => screen.getByRole('textbox', { name: S['say.label'] });

beforeEach(() => { say.answers = [m1, m2]; say.pending = null; });

async function send(text: string) {
  await userEvent.type(box(), text);
  await userEvent.click(screen.getByRole('button', { name: S['say.send'] }));
}

describe('the sent line is steady', () => {
  it('a second message sent while the first one\'s line stands keeps the line up while it is on its way: the same element throughout', async () => {
    render(el(view(), 1));
    await send('HI');
    await act(async () => { say.pending?.(); });
    const first = line();
    expect(first).not.toBeNull();
    await send('AND MORE');
    // On its way: the line of the message before still stands, unchanged.
    expect(line()).toBe(first);
    await act(async () => { say.pending?.(); });
    expect(line()).toBe(first);
  });
});
