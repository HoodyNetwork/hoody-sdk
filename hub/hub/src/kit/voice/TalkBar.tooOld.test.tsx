// The voice stopped because the computer's agent is too old: the restart that brings a newer one stands behind the words, in the
// live bar and after the end, for the computer the Bot is on.
import { render, screen, userEvent, within } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { TalkBar, type TalkBarProps } from './TalkBar';
import strings from './Voice.strings.en.json';

// The top bar shows atlas; the Bot is on granite.
const granite = fixtureWorld.computer('granite');
const target: Target = { project: { id: granite.project_id }, container: { id: granite.id, server_name: granite.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name, running: true })) };
const base: TalkBarProps = {
  phase: 'live', mode: 'ptt', mic: 'ptt-idle', handsFree: true, level: 0.4, canStopAnswer: false, canStopSpeaking: false, stopping: false,
  inputs: [], outputs: [], canChooseOutput: false,
  onPttDown: vi.fn(), onPttUp: vi.fn(), onMode: vi.fn(), onMute: vi.fn(), onUnmute: vi.fn(), onStopAnswer: vi.fn(), onStopSpeaking: vi.fn(), onEnd: vi.fn(),
  onInput: vi.fn(), onOutput: vi.fn(), onRetry: vi.fn(), onTryAnyway: vi.fn(), onTakeOver: vi.fn(), onOpenSettings: vi.fn(), onEnableSound: vi.fn(),
};
let sent: string[];
const show = (over: Partial<TalkBarProps>) => render(<ShellDataProvider value={shell}><TalkBar {...base} {...over} /></ShellDataProvider>);
const restarts = () => screen.queryAllByRole('button', { name: /^Restart/ }).map((b) => b.textContent);

beforeEach(() => {
  sent = [];
  bootFixtureCore({ rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ status: 'success', data: {} }); })] });
});
afterEach(() => resetRestarts());

it.each([['live', {}], ['ended', { ended: 'closed' }]] as const)('%s: "Restart granite" once behind the words, and it asks first', async (phase, more) => {
  show({ phase, ...more, overflow: 'old', restart: { target } });
  expect(screen.getByText((text) => text.startsWith(strings['overflow.old']))).toBeVisible();
  expect(restarts()).toEqual(['Restart granite']);
  await userEvent.click(screen.getByRole('button', { name: 'Restart granite' }));
  await userEvent.click(within(await screen.findByRole('alertdialog', { name: 'Restart granite?' })).getByRole('button', { name: 'Not now' }));
  expect(sent).toEqual([]);
});

it('playback that fell behind for another reason offers no restart', () => {
  show({ overflow: 'lead', restart: { target } });
  expect(screen.getByText(strings['overflow.lead'])).toBeVisible();
  expect(restarts()).toEqual([]);
});
