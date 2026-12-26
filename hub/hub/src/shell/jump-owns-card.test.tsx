// Vitest: the letter after `g` belongs to the jump, also on the approval card's own buttons. `g n` goes to Notifications and
// never denies, `g y` goes nowhere and allows nothing. The letter alone is the card's: after the jump took its letter, and once
// the jump's time is over.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { GateCard, type GateView } from '@kit/agent/GateCard';
import strings from '@kit/agent/Conversation.strings.en.json';
import { act, cleanup, fireEvent, render, screen, userEvent } from '@app/testing';
import { useGlobalKeys } from './keys';
import { JUMP_MS } from './keys.pure';

const noop = () => {};
const go = vi.fn();
const decide = vi.fn();
const shortcuts = vi.fn();
const TARGETS = [{ id: 'notifications', path: '/notifications' }] as unknown as PageManifest[];
const GATE: GateView = { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'make' } };

/** The card on a page, under the shell's own keys: they listen on the window, after the card. */
function Page() {
  useGlobalKeys(TARGETS, { palette: noop, shortcuts, toggleSidebar: noop, toggleAsk: noop, go });
  return <GateCard gate={GATE} pending={false} unknown={false} typing={false} onDecide={decide} onAnswer={noop} onCheck={noop} />;
}
/** The keyboard on one of the card's two buttons. */
function on(name: 'agent.allowOnce' | 'agent.deny') {
  render(<Page />);
  const button = screen.getByRole('button', { name: new RegExp(`^${strings[name]}`) });
  act(() => button.focus());
  expect(button).toHaveFocus();
}
const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });

beforeEach(() => { go.mockClear(); decide.mockClear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it.each(['agent.deny', 'agent.allowOnce'] as const)('g n on %s goes to Notifications and denies nothing; n alone denies again', (name) => {
  on(name);
  press('g');
  press('n');
  expect(go.mock.calls).toEqual([['/notifications']]);
  expect(decide).not.toHaveBeenCalled();
  press('n');
  expect(decide.mock.calls.map((c) => c[0])).toEqual(['deny']);
  expect(go).toHaveBeenCalledTimes(1);
});

it('g y allows nothing and goes nowhere; y alone allows again', () => {
  on('agent.allowOnce');
  press('g');
  press('y');
  expect(decide).not.toHaveBeenCalled();
  expect(go).not.toHaveBeenCalled();
  press('y');
  expect(decide.mock.calls.map((c) => c[0])).toEqual(['once']);
});

/** The keys as a keyboard sends them: Shift and Caps Lock are presses of their own before the letter. */
const CAPITAL = { Shift: ['Shift', 'N'], 'Caps Lock': ['CapsLock', 'N'], 'g again': ['g', 'n'], 'g held down': ['g', 'g', 'g', 'n'] } as const;
it.each(Object.entries(CAPITAL))('g, then n with %s: still the jump, and nothing is denied', (_how, keys) => {
  on('agent.deny');
  press('g');
  for (const k of keys) press(k);
  expect(go.mock.calls).toEqual([['/notifications']]);
  expect(decide).not.toHaveBeenCalled();
});

it('g, then Shift and Y: allows nothing', () => {
  on('agent.allowOnce');
  for (const k of ['g', 'Shift', 'Y']) press(k);
  expect(decide).not.toHaveBeenCalled();
  expect(go).not.toHaveBeenCalled();
});

/** Shift stays down over the letters: each of their presses then says so itself. */
const held = (...keys: string[]) => { for (const key of keys) fireEvent.keyDown(document.activeElement ?? document.body, { key, shiftKey: true }); };
it.each([['N', ['Shift', 'N']], ['a second G and N', ['Shift', 'G', 'N']], ['g still held, then N', ['Shift', 'G', 'G', 'N']]] as const)('g, then Shift held down over %s: still the jump, and nothing is denied', (_how, keys) => {
  on('agent.deny');
  press('g');
  held(...keys);
  expect(go.mock.calls).toEqual([['/notifications']]);
  expect(decide).not.toHaveBeenCalled();
});

it('Shift held down over both letters is the same jump', () => {
  on('agent.deny');
  held('Shift', 'G', 'N');
  expect(go.mock.calls).toEqual([['/notifications']]);
  expect(decide).not.toHaveBeenCalled();
});

it.each(['ArrowDown', 'AltGraph', 'Tab'])('g, %s, n: that key is not the letter, so n is still the jump\'s', (between) => {
  on('agent.deny');
  press('g');
  press(between);
  press('n');
  expect(go.mock.calls).toEqual([['/notifications']]);
  expect(decide).not.toHaveBeenCalled();
});

it('a stray g takes nothing from Tab: the keyboard leaves Allow once, so Enter does not allow', async () => {
  on('agent.allowOnce');
  const from = document.activeElement;
  press('g');
  await userEvent.tab();
  expect(document.activeElement).not.toBe(from);
  await userEvent.keyboard('{Enter}');
  expect(decide.mock.calls.map((c) => c[0])).not.toContain('once');
});

it('nor from Shift and Tab', async () => {
  on('agent.deny');
  const from = document.activeElement;
  press('g');
  await userEvent.tab({ shift: true });
  expect(document.activeElement).not.toBe(from);
});

it('g, then ?: the key list opens', () => {
  on('agent.deny');
  press('g');
  held('?');
  expect(shortcuts).toHaveBeenCalledTimes(1);
  expect(go).not.toHaveBeenCalled();
  expect(decide).not.toHaveBeenCalled();
});

it('Esc ends the jump: the n after it is the card\'s', () => {
  on('agent.deny');
  for (const k of ['g', 'Escape', 'n']) press(k);
  expect(decide.mock.calls.map((c) => c[0])).toEqual(['deny']);
  expect(go).not.toHaveBeenCalled();
});

it("once the jump's time is over, n is the card's", () => {
  on('agent.deny');
  press('g');
  const late = Date.now() + JUMP_MS + 1;
  vi.spyOn(Date, 'now').mockImplementation(() => late);
  press('n');
  expect(decide.mock.calls.map((c) => c[0])).toEqual(['deny']);
  expect(go).not.toHaveBeenCalled();
});
