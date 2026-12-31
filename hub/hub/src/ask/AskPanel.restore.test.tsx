// Handed-off messages come back to the dock's composer as its draft (AskPanel's restore effect). Two rows restored in one pass
// both keep their text: each is added to what the one before left, never to the render's stale draft.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { allEngines, resetRegistryForTests } from './registry';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

describe('restoring several handed-off messages at once', () => {
  it('keeps every text in the draft, in order', async () => {
    bootFixtureCore({});
    act(() => { chooseComputer(atlas); });
    const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
    await act(async () => {
      render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
      await router.load();
    });
    const eng = allEngines().find((e) => e.slot.computer === atlas.id)!;
    expect(eng).toBeTruthy();
    const back: Record<string, string> = { u1: 'Fix the checkout tests', u2: 'and the cart total' };
    let once = true;
    (eng as any).restorable = () => { if (!once) return []; once = false; return ['u1', 'u2']; };
    (eng as any).takeBack = (uid: string) => back[uid] ?? null;
    await act(async () => { (eng as any).publish(); await Promise.resolve(); });
    const box = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(box.value).toBe('Fix the checkout tests\nand the cart total');
  });
});
