// FirstRun.tsx "Sign out first" over the REAL shared.js storage (core/test/env.ts loadShared): what the card ends is
// read when it is drawn (core/lifecycle.ts strayOutgoing) and purged through lifecycle's signOutStray. A browser that
// holds only a refresh token (what a failed purge leaves) is signed out with one press, never a reload that draws the
// same card again; a newer session stored before the press is kept (no reload, the card says so); a stray
// credential no session owns whose removal the browser refuses keeps the card with its retry band.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installShared } from '@core/session';
import { loadShared, OTHER, sessionToken, signIn, UID } from '@core/test/env';
import type { Start } from './boot';
import { FirstRun } from './FirstRun';

const START: Exclude<Start, { kind: 'app' }> = { kind: 'first-run', step: 'blocked', why: 'signed_in', choice: { origin: 'https://api.cloud.test', asked: 'default' } };
const SID = 'sid0000000000001';
const refreshOf = (uid: string, sid: string) => sessionToken(uid, { sid, exp: Math.floor(Date.now() / 1000) + 86400 });
const reload = vi.fn();
const band = () => screen.queryByText(/^This browser kept the sign-in\./);
const press = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Sign out here$/ })); }); };
const draw = () => {
  render(<FirstRun start={START} />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sign out first');
};

/** Storage whose removal of `key` throws (a browser that refuses it); every other call goes to the real storage. The
 *  returned function puts the real storage back. */
function refuseRemoving(key: string): () => void {
  const real = globalThis.localStorage;
  const refusing: Storage = {
    get length() { return real.length; },
    key: (i) => real.key(i),
    getItem: (k) => real.getItem(k),
    setItem: (k, v) => { real.setItem(k, v); },
    removeItem: (k) => { if (k === key) throw new Error('refused'); real.removeItem(k); },
    clear: () => { real.clear(); },
  };
  const targets = [globalThis, window] as const;
  const before = targets.map((t) => Object.getOwnPropertyDescriptor(t, 'localStorage'));
  for (const t of targets) Object.defineProperty(t, 'localStorage', { configurable: true, value: refusing });
  return () => { targets.forEach((t, i) => { const d = before[i]; if (d) Object.defineProperty(t, 'localStorage', d); }); };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  reload.mockReset();
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } });
  installShared(loadShared());
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('"Sign out here" over the real shared.js storage', () => {
  it('only a refresh token stored (no access token): one press removes it, then the page reloads', async () => {
    localStorage.setItem('refresh_token', refreshOf(UID, SID));
    localStorage.setItem('hub_boot_token:' + UID, 'boot');
    draw();
    await press();
    expect(localStorage.getItem('refresh_token')).toBeNull();
    expect(localStorage.getItem('hub_boot_token:' + UID)).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(band()).toBeNull();
  });

  it('an empty access token beside a refresh token: one press removes both, then the page reloads', async () => {
    localStorage.setItem('access_token', '');
    localStorage.setItem('refresh_token', refreshOf(UID, SID));
    draw();
    await press();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(band()).toBeNull();
  });

  it('an empty access token beside a refresh token, its removal refused: the band, no reload', async () => {
    localStorage.setItem('access_token', '');
    localStorage.setItem('refresh_token', refreshOf(UID, SID));
    draw();
    const restore = refuseRemoving('access_token');
    try { await press(); } finally { restore(); }
    expect(localStorage.getItem('access_token')).toBe('');
    expect(reload).not.toHaveBeenCalled();
    expect(band()).toBeInTheDocument();
  });

  for (const [what, store] of [
    ['another account signed in', () => signIn(OTHER, 'sid0000000000002')],
    ['the same account signed in again (a new sid)', () => signIn(UID, 'sid0000000000003')],
  ] as const) {
    it(`only a refresh token at the draw, then ${what} before the press: kept, no reload, the card says so`, async () => {
      localStorage.setItem('refresh_token', refreshOf(UID, SID));
      draw();
      store();
      const access = localStorage.getItem('access_token');
      const refresh = localStorage.getItem('refresh_token');
      await press();
      expect(localStorage.getItem('access_token')).toBe(access);
      expect(localStorage.getItem('refresh_token')).toBe(refresh);
      expect(reload).not.toHaveBeenCalled();
      expect(band()).toBeInTheDocument();
    });
  }

  it('a full session at the draw replaced by another account before the press: kept, no reload', async () => {
    signIn(UID, SID);
    draw();
    signIn(OTHER, 'sid0000000000002');
    const access = localStorage.getItem('access_token');
    await press();
    expect(localStorage.getItem('access_token')).toBe(access);
    expect(reload).not.toHaveBeenCalled();
    expect(band()).toBeInTheDocument();
  });

  it('a stray credential no session owns whose removal fails: the retry band, no reload; the retry then removes it', async () => {
    localStorage.setItem('refresh_token', 'not-a-session-token');
    const refuse = refuseRemoving('refresh_token');
    draw();
    await press();
    expect(localStorage.getItem('refresh_token')).toBe('not-a-session-token');
    expect(reload).not.toHaveBeenCalled();
    expect(band()).toBeInTheDocument();
    refuse();
    await press();
    expect(localStorage.getItem('refresh_token')).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
