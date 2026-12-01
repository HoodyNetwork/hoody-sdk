// Vitest: the Security checklist's Start setup again while the setup's last step is held. The setup drawer is locked
// then (it shows its own Check again), so the checklist offers nothing to press and still says setup is not finished.
// The real hook is used; only its `pending` is set by the test.
import { renderPage, screen, within } from '@app/testing';
import { bootFixtureCore } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { resetMailAsks } from './data';
import { locks } from './parts/locks';
import page from './page';
import strings from './strings.en.json';

const S = strings;
const SLOW = { timeout: 8000 };
const held = vi.hoisted(() => ({ verify: false }));

vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    useVerifySetup: () => {
      const real = data.useVerifySetup();
      return held.verify ? { ...real, pending: true } : real;
    },
  };
});

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
  resetMailAsks();
});

describe('account: the checklist while setup is not finished', () => {
  it('offers Start setup again when no step of the setup is held', async () => {
    held.verify = false;
    await renderPage(page, { state: 'twofa-unfinished' });
    const list = await screen.findByRole('list', { name: S['sum.railTitle'] }, SLOW);
    expect(within(list).getByText(S['sum.twofaUnfinished'])).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: S['2fa.restart'] })).toBeInTheDocument();
  });

  it('offers no Start setup again while the last step is held, and still says setup is not finished', async () => {
    held.verify = true;
    await renderPage(page, { state: 'twofa-unfinished' });
    const list = await screen.findByRole('list', { name: S['sum.railTitle'] }, SLOW);
    expect(within(list).getByText(S['sum.twofaUnfinished'])).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: S['2fa.restart'] })).toBeNull();
  });
});
