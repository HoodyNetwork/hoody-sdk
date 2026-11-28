// Vitest: the dashboard's own state (a checklist hidden here, latched milestones) is the shown account's. It is keyed by
// the account's id, so another account shown with the same display name and realm starts from its own state.
// The shown account is played by a stand-in for core's useCore(): the rest of core keeps the fixture account.
import { useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import type * as Prefs from './parts/useWidgetPrefs';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

const who = vi.hoisted(() => ({ id: null as string | null, subs: new Set<() => void>() }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  const sub = (l: () => void) => {
    who.subs.add(l);
    return () => void who.subs.delete(l);
  };
  return {
    ...core,
    useCore: () => {
      const real = core.useCore();
      const id = useSyncExternalStore(sub, () => who.id);
      return id ? { ...real, account: id } : real;
    },
  };
});
// Hide is kept on this mount only: nothing is stored, so the second account's stored preference says "not hidden".
vi.mock('./parts/useWidgetPrefs', async (orig) => {
  const real = await orig<typeof Prefs>();
  return { ...real, useWidgetPrefs: () => ({ ...real.useWidgetPrefs(), setFlag: () => undefined }) };
});
afterEach(() => {
  who.id = null;
  document.body.innerHTML = '';
});

const steps = () => screen.queryByRole('list', { name: strings['steps.title'] });

describe('the dashboard is the shown account\'s', () => {
  it('a checklist hidden by one account shows again for another with the same name and realm', async () => {
    await renderPage(page, { state: 'newAccount' });
    await waitFor(() => expect(steps()).not.toBeNull(), { timeout: 30_000 });
    const card = steps()!.closest('section, article, [role="region"], [data-widget]') as HTMLElement;
    const more = within(card).getAllByRole('button').find((b) => b.getAttribute('aria-haspopup'));
    expect(more).toBeTruthy();
    await userEvent.click(more!);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['steps.hide'] }));
    await waitFor(() => expect(steps()).toBeNull());
    act(() => {
      who.id = '64f0c0ffee0000000000beef';
      for (const l of who.subs) l();
    });
    await waitFor(() => expect(steps()).not.toBeNull());
  }, 45_000);
});
