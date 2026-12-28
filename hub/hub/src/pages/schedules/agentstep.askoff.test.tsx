// Vitest: with Ask off, Bots is the only way to the agent from New schedule. The window's one button says so ("Open Bots"),
// opens the selected computer's Bots, and nothing is sent to the Agent panel. ASK_ENABLED is on, so askOn is
// turned off here through the page's own import of it (add.test.tsx keeps the same check for a build whose switch is off).
import type * as Kit from '@kit';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import { useAskDock } from '@kit';
import page from './page';
import strings from './strings.en.json';
import { newWindow } from './testNew';

vi.mock('@kit', async (orig) => {
  const real = await orig<typeof Kit>();
  return { ...real, askOn: () => false };
});

// Two different computers, so a link that names the wrong one (or always the first) fails.
const twoComputers = fixtureWorld.computers.slice(0, 2);

describe('schedules: the agent way with Ask off', () => {
  it('has two different computers to choose from', () => {
    expect(twoComputers).toHaveLength(2);
    expect(twoComputers[0]!.id).not.toBe(twoComputers[1]!.id);
  });

  it.each(twoComputers.map((c) => [c.name, c] as const))('opens the Bots of the selected computer (%s), never the agent step', async (_n, c) => {
    const { router } = await renderPage(page, { path: '/schedules?edit=new' });
    await act(async () => { chooseComputer(c); });
    const d = await newWindow();
    expect(within(d).queryByRole('button', { name: strings['ed.create'] })).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: strings['action.bots'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots'));
    expect((router.state.location.search as Record<string, unknown>).computer).toBe(c.id);
    expect(screen.queryByRole('dialog', { name: strings['new.title'] })).toBeNull();
    const dock = renderHook(() => useAskDock()).result.current;
    expect(dock.isOpen).toBe(false);
    expect(dock.draft).toBeUndefined();
  });
});
