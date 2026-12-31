// Vitest: Save as HTML with the key, beside a new key's codes (parts/KeyShare.tsx). While a new key is on screen with the
// Bot's address, one warn line says the saved file holds the key, and Save as HTML saves the chat page's own file with the
// key after # (parts/launcher.pure.ts): the file the chat page saves with "Include my key" ticked. It is there only while
// the key is shown, only for a key of the chat page's shape, with an address, on a host that saves files; the file is made
// at the press and nothing of the key is kept: no storage, no cache, no address the Hub goes to, the object URL revoked.
/* eslint-disable no-restricted-globals -- the test reads the browser's storage to prove no key was kept there */
import { hostEnv } from '@core';
import { render, renderPage, screen, userEvent, waitFor, within, type RenderedPage } from '@app/testing';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import page from './page';
import { KeyShare } from './parts/KeyShare';
import { buildLauncher } from './parts/launcher.pure';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

const KEY = `hbk_${'Ab3'.repeat(14)}x`;
const ORIGIN = 'https://shop-bot.example.net';
/** The fixtures' new key (fixtures.ts minted): of the chat page's shape, and not a real key. */
const MINTED = 'hbk_EXAMPLEnotArealKey0000000000000000000000000';
const saveButton = () => screen.queryByRole('button', { name: strings['keyShare.saveName'] });
const warnLine = () => screen.queryByText(strings['keyShare.saveWarn']);

/** Every file the page saves (what each object URL held) and every link it clicked to save one. */
function downloads() {
  const files: Array<{ blob: Blob; url: string }> = [];
  const clicks: Array<{ href: string; download: string }> = [];
  let n = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b: Blob | MediaSource) => {
    const url = `blob:hub-test/${++n}`;
    files.push({ blob: b as Blob, url });
    return url;
  });
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicks.push({ href: this.getAttribute('href') ?? '', download: this.download });
  });
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  const setItem = vi.spyOn(Storage.prototype, 'setItem');
  return { files, clicks, revoke, open, setItem };
}

/** Where a key could be kept past its moment: both storages, the Hub's query and change caches, the router's address. */
function whereKept(needle: string, at?: RenderedPage): string[] {
  const out: string[] = [];
  for (const [name, store] of [['localStorage', localStorage], ['sessionStorage', sessionStorage]] as const) {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)!;
      if (k.includes(needle) || (store.getItem(k) ?? '').includes(needle)) out.push(`${name}:${k}`);
    }
  }
  if (at) {
    const seen = new WeakSet<object>();
    const json = (v: unknown) => JSON.stringify(v, (_k, x: unknown) => (typeof x === 'object' && x !== null ? (seen.has(x) ? undefined : (seen.add(x), x)) : x)) ?? '';
    if (json(at.queryClient.getQueryCache().getAll().map((q) => [q.queryKey, q.state.data])).includes(needle)) out.push('query cache');
    if (json(at.queryClient.getMutationCache().getAll().map((m) => [m.options.mutationKey, m.state.variables, m.state.data])).includes(needle)) out.push('mutation cache');
    if (at.router.state.location.href.includes(needle)) out.push('router address');
  }
  return out;
}

describe('beside a new key\'s codes: Save as HTML, with the key', () => {
  it('one warn line says the file holds the key, and the action draws its words in its name', () => {
    render(<KeyShare secret={KEY} url={ORIGIN} />);
    expect(warnLine()).toBeInTheDocument();
    expect(strings['keyShare.saveWarn']).toMatch(/holds this key/);
    expect(strings['keyShare.saveWarn']).toMatch(/anyone who has the file can use this Bot/);
    const save = saveButton()!;
    expect(save).toBeInTheDocument();
    // Label in name: the drawn words start the accessible name.
    expect(save.textContent).toBe(strings['keyShare.save']);
    expect(save).toHaveAccessibleName(expect.stringMatching(new RegExp(`^${save.textContent}`)));
  });

  it('saves <label>.html: the chat page\'s own file with this key after #, through a download, never a navigation', async () => {
    render(<KeyShare secret={KEY} url={`${ORIGIN}/`} />);
    const d = downloads();
    await userEvent.click(saveButton()!);
    expect(d.files).toHaveLength(1);
    expect(d.clicks).toEqual([{ href: d.files[0]!.url, download: 'shop-bot.html' }]);
    const text = await d.files[0]!.blob.text();
    expect(text).toBe(buildLauncher(ORIGIN, 'shop-bot', KEY, null));
    expect(text).toContain(`url=${ORIGIN}/#key=${KEY}">`);
    expect(d.files[0]!.blob.type).toBe('text/html');
    // Controls: not the file without the key, and no theme in it.
    expect(text).not.toBe(buildLauncher(ORIGIN, 'shop-bot', null, null));
    expect(text).not.toContain('theme=');
    expect(d.open).not.toHaveBeenCalled();
    expect(document.querySelector('a[download]')).toBeNull();
    await waitFor(() => expect(d.revoke).toHaveBeenCalledWith(d.files[0]!.url), { timeout: 3000 });
  });

  it('keeps nothing of the key: no storage write carries it, and no storage holds it after the save', async () => {
    // Control: the search finds the key where it is put.
    sessionStorage.setItem('probe', `x${KEY}x`);
    expect(whereKept(KEY)).toEqual(['sessionStorage:probe']);
    sessionStorage.clear();
    render(<KeyShare secret={KEY} url={ORIGIN} />);
    const d = downloads();
    await userEvent.click(saveButton()!);
    expect(d.files).toHaveLength(1);
    expect(d.setItem.mock.calls.filter((c) => c.some((v) => String(v).includes(KEY)))).toEqual([]);
    expect(whereKept(KEY)).toEqual([]);
  });

  it('no address: neither the line nor the action (the key is copied instead)', () => {
    render(<KeyShare secret={KEY} />);
    expect(screen.getByText(strings['keyShare.qrNoUrl'])).toBeInTheDocument();
    expect(saveButton()).toBeNull();
    expect(warnLine()).toBeNull();
  });

  it.each([
    ['a key the chat page would not take', 'hbk_live_0123456789abcdefghijklmnopqrstuv', ORIGIN],
    ['a key one character short', KEY.slice(0, -1), ORIGIN],
    ['an address the chat page is not at (not https)', KEY, 'http://shop-bot.example.net'],
  ])('%s: neither the line nor the action; the codes stay', (_what, secret, url) => {
    render(<KeyShare secret={secret} url={url} />);
    expect(saveButton()).toBeNull();
    expect(warnLine()).toBeNull();
    expect(screen.getByText(strings['keyShare.qrWarn'])).toBeInTheDocument();
  });

  it('a host that cannot save files (a terminal): neither the line nor the action; Show stays', () => {
    vi.spyOn(hostEnv(), 'browserPage', 'get').mockReturnValue(false);
    render(<KeyShare secret={KEY} url={ORIGIN} />);
    expect(saveButton()).toBeNull();
    expect(warnLine()).toBeNull();
    expect(screen.getByRole('button', { name: strings['keyShare.qrShow'] })).toBeInTheDocument();
  });

  it('goes with the key: a later render without it has none', () => {
    const { rerender } = render(<KeyShare secret={KEY} url={ORIGIN} />);
    expect(saveButton()).not.toBeNull();
    rerender(<div />);
    expect(saveButton()).toBeNull();
    expect(document.body.textContent).not.toContain(KEY);
  });
});

describe('on the page: Make key, then Save as HTML while the key is shown', () => {
  const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

  it('is offered with the new key, saves the file with it, keeps nothing, and goes when the key goes', async () => {
    const at = await renderPage(page, { state: 'idle', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link&drawer=key` });
    const form = await screen.findByRole('dialog', { name: strings['keyForm.newTitle'] });
    // Control: no key on screen yet, so no Save as HTML.
    expect(saveButton()).toBeNull();
    await userEvent.click(within(form).getByRole('button', { name: strings['keyForm.create'] }));
    const shown = await screen.findByRole('dialog', { name: /Copy the key/ });
    const save = await within(shown).findByRole('button', { name: strings['keyShare.saveName'] });
    expect(within(shown).getByText(strings['keyShare.saveWarn'])).toBeInTheDocument();

    // What already holds the new key before any save (the mint's own answer, in memory in the mutation cache; no storage):
    // the save must add nothing to it.
    const before = whereKept(MINTED, at);
    expect(before.filter((w) => w.includes('Storage') || w === 'router address')).toEqual([]);
    const d = downloads();
    await userEvent.click(save);
    expect(d.clicks.map((c) => c.download)).toEqual(['chief-my-app-bot.html']);
    const text = await d.files[0]!.blob.text();
    expect(text).toBe(buildLauncher('https://chief-my-app-bot.hoody.bot', 'chief-my-app-bot', MINTED, null));
    expect(text).toContain(`#key=${MINTED}`);
    await waitFor(() => expect(d.revoke).toHaveBeenCalledWith(d.files[0]!.url), { timeout: 3000 });
    expect(d.open).not.toHaveBeenCalled();
    expect(d.setItem.mock.calls.filter((c) => c.some((v) => String(v).includes(MINTED)))).toEqual([]);
    expect(whereKept(MINTED, at)).toEqual(before);

    await userEvent.click(within(shown).getByRole('button', { name: strings['secret.done'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(saveButton()).toBeNull();
    expect(document.body.textContent).not.toContain('EXAMPLEnotArealKey');
    // Nothing new holds the key after it went: no storage, no address; at most the mint's own answer, in memory.
    expect(whereKept(MINTED, at).filter((w) => !before.includes(w))).toEqual([]);
  });
});
