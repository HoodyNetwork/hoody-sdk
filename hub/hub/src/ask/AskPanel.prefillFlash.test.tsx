// A page's prefill fills the dock's composer and flashes the box for a moment (AskPanel's prefill effect). The flash ends on
// its own: taking the draft out of the dock store re-runs the prefill effect, so the flash's timer lives in an effect of its
// own, keyed on the flash alone, and nothing else clears it.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { useAskDock, type AskDock } from '@kit/ask';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { resetRegistryForTests } from './registry';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

let dock: AskDock | null = null;
function Panel() {
  dock = useAskDock();
  return <AskPanel />;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('the prefill flash', () => {
  it('shows when a page fills the composer and is gone a second later', async () => {
    bootFixtureCore({});
    act(() => { chooseComputer(atlas); });
    const router = createRouter({ routeTree: createRootRoute({ component: Panel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
    const { container } = await act(async () => {
      const r = render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
      await router.load();
      return r;
    });
    expect(container.querySelector('.flash')).toBeNull();
    await act(async () => { dock!.open({ text: 'Why is the build red?' }); await wait(20); });
    const box = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(box.value).toBe('Why is the build red?');
    expect(container.querySelector('.flash')).not.toBeNull();
    // It is read from its beginning, not from its last line.
    expect(box.selectionStart).toBe(0);
    await act(async () => { await wait(1000); });
    expect(container.querySelector('.flash')).toBeNull();
    // The text stays: only the flash ends.
    expect(box.value).toBe('Why is the build red?');
  });
});
