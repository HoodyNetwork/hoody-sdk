// Preferences of the sample Hub on an address without encryption: kept as plain text there, and nowhere else.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore } from '@core';
import { accountPref, resetPrefs } from './prefs';
import { installTransport } from './transport';
import { readSamplePref, sampleKeeps, writeSamplePref } from './samplePrefs';

const secure = (value: boolean | undefined) => vi.stubGlobal('isSecureContext', value);
beforeEach(() => { localStorage.clear(); bootFixtureCore({}); });
afterEach(() => { vi.unstubAllGlobals(); resetPrefs(); localStorage.clear(); });

describe('preferences of the sample Hub', () => {
  it('are kept as plain text only with sample data on an insecure address', () => {
    secure(false);
    expect(sampleKeeps()).toBe(true);
    secure(true);
    expect(sampleKeeps()).toBe(false);
    secure(false);
    installTransport(null);
    expect(sampleKeeps()).toBe(false);
  });

  it('a kept value comes back; a text that is none reads as nothing', () => {
    expect(writeSamplePref('slot', { a: 1 })).toBe(true);
    expect(readSamplePref('slot')).toEqual({ value: { a: 1 } });
    localStorage.setItem('hub_sample_pref\nslot', '{');
    expect(readSamplePref('slot')).toBeUndefined();
  });

  it('a write the encrypted store refuses counts as stored there, and a new page reads it again', async () => {
    secure(false);
    const parse = (raw: unknown) => (typeof raw === 'string' ? raw : 'none');
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(7) });
    let pref = accountPref('hub_guide_v1', parse, { keepAtSignOut: true });
    await vi.waitFor(() => expect(pref.set('mine')).toBe(true));
    resetPrefs();
    pref = accountPref('hub_guide_v1', parse, { keepAtSignOut: true });
    expect(pref.get()).toBe('mine');
    expect(pref.pageCopy()).toBe(false);
  });
});
