// Choosing rules that let in only some addresses says, before anything is saved, that reminders and watches of the computer's
// Bots stop: where the computer has any and its programs are too old to reach them from inside. Every language says it.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { knownVersion } from '@core';
import { timersInside } from './data';
import { accessSends, computers, resetAccess } from './fixtures';
import page from './page';
import { permissionsTesting } from './permissions.testing';
import strings from './parts/AccessDrawer.strings.en.json';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });
const COLD = { timeout: 30000 };
const ATLAS = computers.find((c) => c.name === 'atlas')!;
const choose = async (d: HTMLElement, k: 'acc.anyone' | 'acc.myIp' | 'acc.ips' | 'acc.people' | 'acc.private') => {
  const radio = await within(d).findByRole('radio', { name: new RegExp(strings[k]) }, COLD);
  await userEvent.click(radio);
  await waitFor(() => expect(radio).toBeChecked());
};

describe('Access: reminders and watches behind rules for some addresses', () => {
  beforeEach(() => resetAccess());

  it('every choice that closes warns before a save, the open one does not', async () => {
    const d = await openPermissions(ATLAS, 'accessTimers');
    for (const k of ['acc.myIp', 'acc.private', 'acc.ips', 'acc.people'] as const) {
      await choose(d, 'acc.anyone');
      await waitFor(() => expect(d).not.toHaveTextContent(strings['acc.timers']), COLD);
      await choose(d, k);
      await waitFor(() => expect(d, k).toHaveTextContent(strings['acc.timers']), COLD);
    }
    expect(accessSends).toEqual([]);
  }, 60000);

  it('programs that reach their timers from inside: no such line', async () => {
    const d = await openPermissions(ATLAS, 'accessTimersInside');
    await waitFor(() => expect(knownVersion(ATLAS.id)?.programs?.running).toBe('20261229-075138'), COLD);
    await choose(d, 'acc.myIp');
    await waitFor(() => expect(d).not.toHaveTextContent(strings['acc.timers']), COLD);
  }, 60000);

  it('the version before the first new one, and an unknown one, count as old', () => {
    expect(['20261229-075137', '20261228-174616', undefined].map(timersInside)).toEqual([false, false, false]);
    expect(['20261229-075138', '20261230-000000'].map(timersInside)).toEqual([true, true]);
  });

  it('every language has the sentence', () => {
    const all = Object.values(import.meta.glob<{ default: Record<string, string> }>('./parts/AccessDrawer.strings.*.json', { eager: true }));
    expect(all).toHaveLength(12);
    expect(new Set(all.map((m) => m.default['acc.timers'])).size).toBe(12);
  });
});
