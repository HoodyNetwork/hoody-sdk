// Vitest: notifications as discovery. The hint belongs to the person waiting for a Bot. The hint's own
// rules are shell/notify/NotifyHint.test.tsx's: here it is a marker that records its kind.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen } from '@app/testing';
import { useState } from 'react';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';
import K from '@kit/agent/Conversation.strings.en.json';

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, NotifyHint: ({ kind }: { kind: string }) => <i data-testid="notify-hint" data-kind={kind} /> };
});

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
type Turn = 'idle' | 'working' | 'waiting';
let turn: (state: Turn) => void;
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  const gate = { id: 'ask-1', generation: 1, type: 'question', summary: 'Which folder?', tool: null, advanced: null, session: 'sess-chief' };
  return {
    ...data,
    useBotView(key: string) {
      const view = data.useBotView(key);
      const [state, setState] = useState<Turn>();
      if (key !== CHIEF) return view;
      turn = setState;
      if (!state || !view.bot) return view;
      return { ...view, bot: { ...view.bot, turnRunning: state !== 'idle',
        turnId: state === 'idle' ? null : 'turn-1', gate: state === 'waiting' ? gate : null } };
    },
  };
});

const open = (state: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
const hints = () => screen.queryAllByTestId('notify-hint').map((e) => e.getAttribute('data-kind'));

describe('notification hints', () => {
  it('an approval leaves the room to the card', async () => {
    await open('waitingApprove');
    expect(await screen.findByRole('region', { name: K['agent.needsApproval'] })).toBeInTheDocument();
    expect(hints()).toEqual([]);
  });

  it('keeps one hint between turns', async () => {
    await open('workingNoTasks');
    const hint = await screen.findByTestId('notify-hint');
    act(() => turn('idle'));
    expect(hint).toBeInTheDocument();
    act(() => turn('working'));
    expect(screen.getByTestId('notify-hint')).toBe(hint);
  });

  it('waits for the reader to come back to the newest message', async () => {
    await open('quietNoTasks');
    await screen.findByRole('list', { name: strings['activity.title'] });
    const chat = document.querySelector<HTMLElement>('[data-activity]')!;
    chat.style.overflowY = 'auto';
    // A window of 500 px over 900 px of messages: at its end at 400.
    Object.defineProperty(chat, 'scrollHeight', { configurable: true, get: () => 900 });
    Object.defineProperty(chat, 'clientHeight', { configurable: true, get: () => 500 });
    const rect = (top: number, height: number) => new DOMRect(0, top, 800, height);
    chat.getBoundingClientRect = () => rect(0, 500);
    chat.querySelector('[data-say-dock]')!.getBoundingClientRect = () => rect(400, 100);
    chat.querySelector('[data-line-slot]')!.getBoundingClientRect = () => rect(760 - chat.scrollTop, 40);
    const scroll = (top: number) => act(() => {
      chat.dispatchEvent(new WheelEvent('wheel', { deltaY: top - chat.scrollTop, bubbles: true }));
      chat.scrollTop = top;
      chat.dispatchEvent(new Event('scroll'));
    });
    // From its end, where a chat opens: only a scroll upwards leaves it.
    act(() => { chat.scrollTop = 400; chat.dispatchEvent(new Event('scroll')); });
    vi.useFakeTimers();
    try {
      scroll(100);
      act(() => turn('working'));
      act(() => { vi.advanceTimersByTime(60_000); });
      expect(hints()).toEqual([]);
      scroll(400);
      act(() => { vi.advanceTimersByTime(60_000); });
      expect(hints()).toEqual(['bot']);
    } finally { vi.useRealTimers(); }
  });

  it('does not move the page with the message that was just sent: a short turn brings no hint', async () => {
    await open('quietNoTasks');
    await screen.findByRole('list', { name: strings['activity.title'] });
    vi.useFakeTimers();
    try {
      act(() => turn('working'));
      act(() => { vi.advanceTimersByTime(3000); });
      expect(hints()).toEqual([]);
      act(() => turn('idle'));
      act(() => { vi.advanceTimersByTime(60_000); });
      expect(hints()).toEqual([]);
    } finally { vi.useRealTimers(); }
  });

  it('leaves the room to a question for the rest of this Bot’s visit', async () => {
    const { router } = await open('workingOtherModel');
    await screen.findByTestId('notify-hint');
    expect(hints()).toEqual(['bot']);
    act(() => turn('waiting'));
    expect(document.querySelector('[data-gate-waits]')).toHaveTextContent('Which folder?');
    expect(hints()).toEqual([]);
    act(() => turn('working'));
    expect(document.querySelector('[data-gate-waits]')).toBeNull();
    expect(hints()).toEqual([]);
    await router.navigate({ href: `/bots?sel=${CHIEF.replace('chief', 'support')}` });
    await screen.findByRole('heading', { name: /Support/ });
    await screen.findByTestId('notify-hint');
    expect(hints()).toEqual(['bot']);
  });

  it('an idle Bot shows no hint', async () => {
    await open('quietNoTasks');
    await screen.findByRole('tab', { name: strings['tab.activity'] });
    expect(hints()).toEqual([]);
  });
});
