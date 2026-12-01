// Vitest: the two-step section's banner over a setup step whose answer never came names that step. The first step
// only starts the setup; the last one turns two-step sign-in on, so the two never share a title. The real hooks are
// used; only their `pending` is set by the test.
import { renderPage, screen } from '@app/testing';
import { bootFixtureCore } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { resetMailAsks } from './data';
import { locks } from './parts/locks';
import page from './page';
import strings from './strings.en.json';

const S = strings;
const SLOW = { timeout: 8000 };
const held = vi.hoisted(() => ({ start: false, verify: false }));

vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    useStartSetup: () => {
      const real = data.useStartSetup();
      return held.start ? { ...real, pending: true } : real;
    },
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

describe('account: the banner over a held two-step setup step', () => {
  it('the first step held: the setup may have started', async () => {
    held.start = true;
    held.verify = false;
    await renderPage(page, { state: 'twofa-unfinished' });
    expect(await screen.findByText(S['2fa.held.start'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(S['2fa.held.setup'])).toBeNull();
  });

  it('the last step held: two-step sign-in may have been turned on', async () => {
    held.start = false;
    held.verify = true;
    await renderPage(page, { state: 'twofa-unfinished' });
    expect(await screen.findByText(S['2fa.held.setup'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(S['2fa.held.start'])).toBeNull();
  });
});
