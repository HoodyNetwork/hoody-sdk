// Typing in the dock's composer redraws the composer, never the conversation above it: the draft lives in the draft store
// (drafts.ts) and the composer alone reads it. The conversation's no-dependency restore effect runs once per draw of the
// conversation, so its count across keystrokes says whether the conversation was drawn again.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, chooseComputer, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { draftGet, draftSet } from './drafts';
import { allEngines, resetRegistryForTests, slotKey } from './registry';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

describe('typing in the dock', () => {
  it('keeps every keystroke in the draft and the box, and draws the conversation no more', async () => {
    bootFixtureCore({});
    act(() => { chooseComputer(atlas); });
    const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
    await act(async () => {
      render(<ShellDataProvider value={shell}><main id="hub-main"><RouterProvider router={router} /></main></ShellDataProvider>);
      await router.load();
    });
    const eng = allEngines().find((e) => e.slot.computer === atlas.id)!;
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
