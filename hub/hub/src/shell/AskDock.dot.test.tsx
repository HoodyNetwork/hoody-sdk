// The dot beside the computer's name in the dock's header follows the state the menu names, not the computer's own
// report: a computer of an expired server may still say that it runs.
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@kit/ask', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useAskDock: () => ({ setWidth: () => {}, close: () => {} }),
}));
const box = vi.hoisted(() => ({ state: undefined as string | undefined }));
vi.mock('./context', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useShellData: () => ({ realms: [{ id: 'r1', name: 'Lab' }], realmId: 'r1', computers: [{ id: 'c1', name: 'atlas', running: true, state: box.state }], computerId: 'c1' }),
}));

const { AskDock } = await import('./AskDock');

afterEach(() => cleanup());

it.each([['expired', false], ['running', true], [undefined, true]])('%s: lit %s', (state, lit) => {
  box.state = state;
  const { container } = render(<AskDock width={400} />);
  const dot = container.querySelector('[class*="live"]');
  expect(dot).not.toBeNull();
  expect(/liveOn/.test(dot!.className)).toBe(lit);
});
