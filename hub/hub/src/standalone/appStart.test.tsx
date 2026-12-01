// appStart.ts + OldFile.tsx: a Hub opened from a saved session reads the Hoody's floor once, before the Hub loads.
// Below the floor: the Verdict alone, the Hub never loaded, the session kept, nothing purged or sent. No floor, no
// answer: the Hub loads as before. A newer file the same answer names is offered before the Hub loads; anything else
// offers nothing and never stops the Hub.
import { cleanup, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HubConfigRead } from '@core/origin';
import { startApp } from './appStart';
import { HUB_FILE_BUILD, VERSION_META } from './build';
import { mountOldFile } from './OldFile';

const API = { origin: 'https://api.cloud.test', realmApiDomain: '', proxyDomain: '' };
const ok = (fileMin: number | null, fileVersion?: unknown): HubConfigRead => ({ ok: true, realmApiDomain: '', proxyDomain: '', fileMin, ...(fileVersion === undefined ? {} : { fileVersion: fileVersion as string | null }) });

describe('startApp', () => {
  const run = (read: () => Promise<HubConfigRead>, own: string | null = '1.0.3') => {
    const order: string[] = [];
    const showOld = vi.fn(() => { order.push('old'); });
    const loadHub = vi.fn(() => { order.push('hub'); return Promise.resolve(); });
    const offer = vi.fn(() => { order.push('offer'); });
    const done = startApp(API, { read: vi.fn(() => { order.push('read'); return read(); }), loadHub, showOld, offer, ownVersion: () => own });
    return { order, showOld, loadHub, offer, done };
  };

  it('loads nothing of the Hub until the floor answers: no session use, no signed-in request before it', async () => {
    let answer!: (v: HubConfigRead) => void;
    const { order, loadHub, done } = run(() => new Promise((res) => { answer = res; }));
    await act(async () => { await Promise.resolve(); });
    expect(order).toEqual(['read']);
    expect(loadHub).not.toHaveBeenCalled();
    answer(ok(HUB_FILE_BUILD));
    expect(await done).toBe('hub');
    expect(order).toEqual(['read', 'hub']);
  });

  it('above this build: the old-file screen once, and the Hub is never loaded', async () => {
    const { order, showOld, loadHub, done } = run(() => Promise.resolve(ok(HUB_FILE_BUILD + 1)));
    expect(await done).toBe('old');
    expect(showOld).toHaveBeenCalledTimes(1);
    expect(showOld).toHaveBeenCalledWith(HUB_FILE_BUILD + 1);
    expect(loadHub).not.toHaveBeenCalled();
    expect(order).toEqual(['read', 'old']);
  });

  it.each([
    ['this build accepted', () => Promise.resolve(ok(HUB_FILE_BUILD))],
    ['no floor named', () => Promise.resolve(ok(null))],
    ['no answer (network, timeout)', () => Promise.resolve({ ok: false, why: 'network' } as HubConfigRead)],
    ['the read threw', () => Promise.reject(new Error('x'))],
  ])('%s: the Hub loads as before', async (_n, read) => {
    const { showOld, loadHub, done } = run(read);
    expect(await done).toBe('hub');
    expect(loadHub).toHaveBeenCalledTimes(1);
    expect(showOld).not.toHaveBeenCalled();
  });

  it('a newer file named in the same answer: offered once, with the download on the same Hoody, before the Hub loads', async () => {
    const { order, offer, loadHub, done } = run(() => Promise.resolve(ok(HUB_FILE_BUILD, '1.0.4')));
    expect(await done).toBe('hub');
    expect(offer).toHaveBeenCalledTimes(1);
    expect(offer).toHaveBeenCalledWith({ version: '1.0.4', url: 'https://api.cloud.test/auth/hoody-hub.html' });
    expect(loadHub).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['read', 'offer', 'hub']);
  });

  it.each([
    ['a higher minor', '1.1.0'],
    ['a higher major', '2.0.0'],
    ['a higher part compared as a number', '1.0.10'],
  ])('%s is newer: offered', async (_n, offered) => {
    const { offer, done } = run(() => Promise.resolve(ok(null, offered)), '1.0.9');
    expect(await done).toBe('hub');
    expect(offer).toHaveBeenCalledWith({ version: offered, url: 'https://api.cloud.test/auth/hoody-hub.html' });
  });

  it.each([
    ['the same version', '1.0.3', '1.0.3'],
    ['an older one (the Hoody went back)', '1.0.2', '1.0.3'],
    ['older by a part compared as a number', '1.0.9', '1.0.10'],
    ['none (the Hoody has no file)', null, '1.0.3'],
    ['none named (an older Hoody)', undefined, '1.0.3'],
    ['a newer offer, but this file names no version of its own', '9.9.9', null],
  ])('%s: nothing is offered, and the Hub loads as before', async (_n, offered, own) => {
    const { offer, loadHub, done } = run(() => Promise.resolve(ok(HUB_FILE_BUILD, offered)), own);
    expect(await done).toBe('hub');
    expect(offer).not.toHaveBeenCalled();
    expect(loadHub).toHaveBeenCalledTimes(1);
  });

  it('below the floor: the old-file screen only, never an offer', async () => {
    const { offer, showOld, done } = run(() => Promise.resolve(ok(HUB_FILE_BUILD + 1, '9.9.9')));
    expect(await done).toBe('old');
    expect(showOld).toHaveBeenCalledTimes(1);
    expect(offer).not.toHaveBeenCalled();
  });

  it('no answer or a failed read: no offer, the Hub loads', async () => {
    for (const read of [() => Promise.resolve({ ok: false, why: 'network' } as HubConfigRead), () => Promise.reject(new Error('x'))]) {
      const { offer, loadHub, done } = run(read);
      expect(await done).toBe('hub');
      expect(offer).not.toHaveBeenCalled();
      expect(loadHub).toHaveBeenCalledTimes(1);
    }
  });

  it('this file\'s own version is read from its page by default (the meta its build writes)', async () => {
    const meta = document.createElement('meta');
    meta.name = VERSION_META;
    meta.content = '1.0.3';
    document.head.append(meta);
    try {
      const offer = vi.fn();
      await startApp(API, { read: () => Promise.resolve(ok(null, '1.0.4')), loadHub: () => Promise.resolve(), showOld: () => {}, offer });
      expect(offer).toHaveBeenCalledWith({ version: '1.0.4', url: 'https://api.cloud.test/auth/hoody-hub.html' });
      offer.mockClear();
      await startApp(API, { read: () => Promise.resolve(ok(null, '1.0.3')), loadHub: () => Promise.resolve(), showOld: () => {}, offer });
      expect(offer).not.toHaveBeenCalled();
    } finally {
      meta.remove();
    }
  });

  it('reads only the chosen Hoody', async () => {
    const read = vi.fn(() => Promise.resolve(ok(null)));
    await startApp(API, { read, loadHub: () => Promise.resolve(), showOld: () => {}, offer: () => {} });
    expect(read).toHaveBeenCalledWith('https://api.cloud.test');
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('mountOldFile', () => {
  afterEach(() => { cleanup(); document.body.innerHTML = ''; localStorage.clear(); });

  it('hides the Hub (inert), shows the out-of-date card with the download on the session\'s Hoody, keeps the session and sends nothing', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    root.textContent = 'hub';
    document.body.append(root);
    localStorage.setItem('access_token', 'kept');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await act(async () => { mountOldFile(HUB_FILE_BUILD + 4, 'https://api.cloud.test'); });
    expect(root.hidden).toBe(true);
    expect(root.inert).toBe(true);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('This Hub is out of date');
    expect(document.body.textContent).toContain(`Build ${HUB_FILE_BUILD + 4} or later`);
    expect(screen.getByRole('link', { name: /^Download the current Hub$/ })).toHaveAttribute('href', 'https://api.cloud.test/auth/hoody-hub.html');
    expect(screen.getByText(/still signed in/)).toBeInTheDocument();
    expect(localStorage.getItem('access_token')).toBe('kept');
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('this file\'s facts name its version beside its build when its page names one', async () => {
    const meta = document.createElement('meta');
    meta.name = VERSION_META;
    meta.content = '1.0.3';
    document.head.append(meta);
    try {
      await act(async () => { mountOldFile(HUB_FILE_BUILD + 1, 'https://api.cloud.test'); });
      expect(document.body.textContent).toContain(`This file1.0.3 (Build ${HUB_FILE_BUILD})`);
    } finally {
      meta.remove();
    }
  });

  it('a page that names no version: the build alone, as before', async () => {
    await act(async () => { mountOldFile(HUB_FILE_BUILD + 1, 'https://api.cloud.test'); });
    expect(document.body.textContent).toContain(`This fileBuild ${HUB_FILE_BUILD}`);
  });
});
