// Typing in the dock's composer redraws the composer, never the conversation above it: the draft lives in the draft store
// (drafts.ts) and the composer alone reads it. The conversation's no-dependency restore effect runs once per draw of the
// conversation, so its count across keystrokes says whether the conversation was drawn again.
// Words typed while the dock says "This chat is gone or not reachable." stay in the box too, when the chat comes back by itself (the
// agent was only starting) and when the person starts a new conversation instead, and are never sent by themselves.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { draftGet, draftSet } from './drafts';
import type { AskEngine, Snapshot } from './engine';
import { allEngines, resetRegistryForTests, slotKey } from './registry';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); vi.restoreAllMocks(); });

/** The real dock on atlas, and its engine. */
async function mount(): Promise<AskEngine> {
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
    await router.load();
  });
  return allEngines().find((e) => e.slot.computer === atlas.id)!;
}

describe('typing in the dock', () => {
  it('keeps every keystroke in the draft and the box, and draws the conversation no more', async () => {
    const eng = await mount();
    expect(eng).toBeTruthy();
    let draws = 0;
    (eng as any).restorable = () => { draws++; return []; };
    const box = screen.getByRole('textbox') as HTMLTextAreaElement;
    await act(async () => { await Promise.resolve(); });
    const before = draws;
    let typed = '';
    for (const ch of 'check the disk') {
      typed += ch;
      await act(async () => { fireEvent.change(box, { target: { value: typed } }); });
    }
    expect(box.value).toBe('check the disk');
    expect(draftGet(slotKey(eng.slot))).toBe('check the disk');
    expect(draws - before).toBe(0);
    // A write to the store from elsewhere (a taken-back message, a prefill) reaches the box.
    await act(async () => { draftSet(slotKey(eng.slot), 'restart nginx'); });
    expect(box.value).toBe('restart nginx');
  });
});

describe('typing while the chat is gone or not reachable', () => {
  const WORDS = 'Please add a price list';
  const box = () => screen.getByRole<HTMLTextAreaElement>('textbox');
  const say = (eng: AskEngine, band: Snapshot['band']) => {
    act(() => { (eng as unknown as { set: (p: Snapshot['phase'], o: Partial<Snapshot>) => void }).set('ready', { band, blocked: null }); });
  };
  async function gone() {
    const eng = await mount(), sent = vi.spyOn(eng, 'send');
    say(eng, { k: 'unreachable', chat: true });
    expect(screen.getByText(strings['ask.goneOrUnreachable'])).toBeInTheDocument();
    fireEvent.change(box(), { target: { value: WORDS } });
    expect(box().value).toBe(WORDS);
    return { eng, sent };
  }

  it('the chat comes back by itself: the line goes, the words stay and are not sent', async () => {
    const { eng, sent } = await gone();
    say(eng, null);
    expect(screen.queryByText(strings['ask.goneOrUnreachable'])).toBeNull();
    expect(box().value).toBe(WORDS);
    expect(sent).not.toHaveBeenCalled();
  });

  it.each([
    ['was not sent', 'notSent', 'ask.newConfirmUnsent'],
    ['may not have arrived', 'unknown', 'ask.newConfirmUnsure'],
  ] as const)('a message of that chat that %s: New conversation asks before its words go', async (_, state, question) => {
    const eng = await mount();
    const made = vi.spyOn(eng, 'newConversation');
    const at = (eng as any).conv;
    act(() => { (eng as any).conv = { ...at, sid: 'gone-1', users: { u1: { id: 'u1', text: WORDS, at: 1, key: 'k1', state, turnId: null, commandId: null, reason: '', afterTurn: null } }, loose: ['u1'] }; });
    say(eng, { k: 'unreachable', chat: true });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['ask.new'] })); await Promise.resolve(); });
    expect(screen.getByText(strings[question])).toBeInTheDocument();
    expect(made).not.toHaveBeenCalled();
  });

  it('New conversation: the line goes with the old chat, the words stay and are not sent', async () => {
    const { eng, sent } = await gone();
    const made = vi.spyOn(eng, 'newConversation');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['ask.new'] })); await Promise.resolve(); });
    const yes = screen.queryByRole('button', { name: strings['ask.newYes'] });
    if (yes) await act(async () => { fireEvent.click(yes); await Promise.resolve(); });
    expect(made).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(strings['ask.goneOrUnreachable'])).toBeNull();
    expect(box().value).toBe(WORDS);
    expect(sent).not.toHaveBeenCalled();
  });
});
