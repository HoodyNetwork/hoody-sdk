// Vitest: the Screen tab of one VM (fixtures.screen.ts). The frame is drawn only for an address the Hub built itself,
// under core's display-frame rules; a screen that cannot be shown says why and draws no frame; a key press is one
// request, a refusal says so, and a press whose answer is not known is held and never sent again.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { DISPLAY_FRAME_SANDBOX, displayFrameAllow, heldChanges } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VM_LOCK } from './changes';
import { INPUT_LOCK } from './create';
import './fixtures'; // first: the state files below are loaded by it (an import cycle the other way round)
import { keysLog } from './fixtures.screen';
import page from './page';
import { DISPLAY_MAX, displayOk, screenAddress } from './parts/Screen';
import strings from './strings.en.json';

const mocked = vi.hoisted(() => ({ framed: false, owner: 'other' as 'mine' | 'other' | 'unread' | 'stale' | 'throws' | 'hangs', ownerReads: 0 }));
vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  isFramed: () => mocked.framed,
  // Whose computer this is, by the platform: the test decides.
  agentComputerOwner: async () => {
    mocked.ownerReads += 1;
    if (mocked.owner === 'throws') throw new Error('no answer');
    if (mocked.owner === 'hangs') return new Promise<never>(() => undefined);
    return mocked.owner;
  },
}));

const WAIT = { timeout: 10000 };
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key]);
const TAB = '/vms/web-1?tab=screen';
const frame = () => document.querySelector('iframe');
const keyButton = (k: 'ctrlAltDel' | 'enter') => screen.findByRole('button', { name: strings[`screen.keys.${k}`] }, WAIT);
const soft = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || (b as HTMLButtonElement).disabled;

beforeEach(() => {
  mocked.framed = false;
  mocked.owner = 'other';
  mocked.ownerReads = 0;
  keysLog.length = 0;
});

describe('the Screen tab: the frame', () => {
  it('shows a running VM\'s screen in a frame the Hub built, under the display-frame rules', async () => {
    await renderPage(page, { state: 'screen-keys-ok', path: TAB });
    await keyButton('ctrlAltDel');
    await waitFor(() => expect(frame()).not.toBeNull(), WAIT);
    const f = frame()!;
    const src = f.getAttribute('src') ?? '';
    expect(src).toMatch(/^https:\/\//);
    expect(src).toContain('7001');
    expect(src).not.toMatch(/token|key=|auth/i);
    expect(f.getAttribute('sandbox')).toBe(DISPLAY_FRAME_SANDBOX);
    expect(f.getAttribute('allow')).toBe(displayFrameAllow([src], { clipboardRead: false }));
    expect(f.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(f.getAttribute('title')).toBe(say('screen.frame', { vm: 'web-1' }));
    expect(screen.getByRole('button', { name: strings['screen.leave'] })).toBeInTheDocument();
  });

  it('clipboard-read only when the platform says the computer is this account\'s own; another account\'s, unread or a failed read: none', async () => {
    for (const owner of ['mine', 'other', 'unread', 'stale', 'throws'] as const) {
      mocked.owner = owner;
      mocked.ownerReads = 0;
      const r = await renderPage(page, { state: 'screen-keys-ok', path: TAB });
      await waitFor(() => expect(frame()).not.toBeNull(), WAIT);
      await waitFor(() => expect(mocked.ownerReads).toBeGreaterThan(0), WAIT);
      const src = frame()!.getAttribute('src') ?? '';
      if (owner === 'mine') {
        await waitFor(() => expect(frame()!.getAttribute('allow')).toBe(displayFrameAllow([src], { clipboardRead: true })), WAIT);
        expect(frame()!.getAttribute('allow')).toContain('clipboard-read');
      } else {
        // Give a late answer its chance to (wrongly) widen the grant.
        await new Promise((res) => setTimeout(res, 50));
        expect(frame()!.getAttribute('allow'), owner).toBe(displayFrameAllow([src], { clipboardRead: false }));
        expect(frame()!.getAttribute('allow'), owner).not.toContain('clipboard-read');
        expect(frame()!.getAttribute('allow'), owner).toContain('clipboard-write');
      }
      r.unmount();
    }
  });

  it('an owner\'s screen loads once: the frame waits for the owner\'s answer and is never drawn again for the grant', async () => {
    mocked.owner = 'mine';
    const made: HTMLIFrameElement[] = [];
    const watch = new MutationObserver(() => { const f = frame(); if (f && !made.includes(f)) made.push(f); });
    watch.observe(document.body, { childList: true, subtree: true });
    try {
      await renderPage(page, { state: 'screen-keys-ok', path: TAB });
      await waitFor(() => expect(frame()).not.toBeNull(), WAIT);
      await new Promise((res) => setTimeout(res, 300));
    } finally {
      watch.disconnect();
    }
    expect(made).toHaveLength(1);
    expect(made[0]!.getAttribute('allow')).toContain('clipboard-read');
    expect(frame()).toBe(made[0]);
  });

  it('an owner read that does not answer still lets the screen load, without the clipboard grant', async () => {
    mocked.owner = 'hangs';
    await renderPage(page, { state: 'screen-keys-ok', path: TAB });
    await waitFor(() => expect(frame()).not.toBeNull(), WAIT);
    expect(frame()!.getAttribute('allow')).not.toContain('clipboard-read');
  });

  it('a VM without a screen says so: no frame, no keys', async () => {
    await renderPage(page, { state: 'screen-headless', path: TAB });
    expect(await screen.findByText(strings['screen.none.headless'], undefined, WAIT)).toBeInTheDocument();
    expect(frame()).toBeNull();
    expect(screen.queryByRole('button', { name: strings['screen.keys.ctrlAltDel'] })).toBeNull();
  });

  it('a stopped VM says its screen shows while it runs: no frame, keys hidden', async () => {
    await renderPage(page, { state: 'screen-keys-ok', path: '/vms/win11?tab=screen' });
    expect(await screen.findByText(strings['screen.none.notRunning'], undefined, WAIT)).toBeInTheDocument();
    expect(frame()).toBeNull();
    expect(screen.queryByRole('button', { name: strings['screen.keys.ctrlAltDel'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['screen.keys.enter'] })).toBeNull();
    expect(keysLog).toEqual([]);
  });

  it('a paused VM still shows its screen; keys are off with the reason and not sent', async () => {
    await renderPage(page, { state: 'screen-paused', path: TAB });
    const b = await keyButton('enter');
    await waitFor(() => expect(frame()).not.toBeNull(), WAIT);
    expect(soft(b)).toBe(true);
    expect(b).toHaveAccessibleDescription(expect.stringContaining(strings['screen.keys.notRunning']));
    const cad = await keyButton('ctrlAltDel');
    expect(soft(cad)).toBe(true);
    expect(cad).toHaveAccessibleDescription(expect.stringContaining(strings['screen.keys.notRunning']));
    await userEvent.click(b);
    await new Promise((r) => setTimeout(r, 200));
    expect(keysLog).toEqual([]);
  });

  it('inside another page: no frame, the reason, and no key is sent', async () => {
    mocked.framed = true;
    await renderPage(page, { state: 'screen-keys-ok', path: TAB });
    expect(await screen.findByText(strings['screen.none.framed'], undefined, WAIT)).toBeInTheDocument();
    expect(frame()).toBeNull();
    const b = await keyButton('ctrlAltDel');
    expect(soft(b)).toBe(true);
    expect(b).toHaveAccessibleDescription(expect.stringContaining(strings['screen.keys.framed']));
    await userEvent.click(b);
    await new Promise((r) => setTimeout(r, 200));
    expect(keysLog).toEqual([]);
  });
});

describe('the screen address', () => {
  it('is built only for a display number a VM can have (1 to 9999)', () => {
    expect(DISPLAY_MAX).toBe(9999);
    expect([1, 7001, 9999].map(displayOk)).toEqual([true, true, true]);
    expect([0, -1, 7.5, 10000, 65535, null].map(displayOk)).toEqual([false, false, false, false, false, false]);
    expect(screenAddress({ target: null }, 7001)).toBe('');
  });
});

describe('the Screen tab: keys', () => {
  it('one press is one request with the keys', async () => {
    await renderPage(page, { state: 'screen-keys-ok', path: TAB });
    await userEvent.click(await keyButton('ctrlAltDel'));
    await waitFor(() => expect(keysLog).toEqual([{ keys: ['ctrl', 'alt', 'delete'] }]), WAIT);
    await userEvent.click(await keyButton('enter'));
    await waitFor(() => expect(keysLog).toEqual([{ keys: ['ctrl', 'alt', 'delete'] }, { keys: ['ret'] }]), WAIT);
    expect(heldChanges(INPUT_LOCK)).toEqual([]);
  });

  it('while the list gives the name to another VM, no key is sent: it could reach that VM', async () => {
    await renderPage(page, { state: 'screen-renamed', path: TAB });
    await waitFor(() => expect(frame()).not.toBeNull(), WAIT);
    await new Promise((r) => setTimeout(r, 500)); // the list read that names the other VM
    await userEvent.click(await keyButton('ctrlAltDel'));
    expect(await screen.findByText(strings['screen.keys.unsure'], undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(await keyButton('enter'));
    await new Promise((r) => setTimeout(r, 300));
    expect(keysLog).toEqual([]);
  });

  it('the list, while it gives the name to another VM than the VM\'s own read: the row shows none of that VM\'s settings, and the table says a VM could not be read', async () => {
    await renderPage(page, { state: 'screen-renamed', path: '/vms' });
    const table = await screen.findByRole('table', { name: say('list.label', { name: 'atlas' }) }, WAIT);
    const row = (await within(table).findByText('web-1', undefined, WAIT)).closest('tr') as HTMLElement;
    // The reason, not only blank cells.
    expect(await screen.findByText(say('list.unread_one', { count: 1 }), undefined, WAIT)).toBeInTheDocument();
    expect(row.textContent).not.toContain('GB');
    // Another row's own read is about its VM: its settings show.
    await waitFor(() => expect(table.textContent).toContain('GB'), WAIT);
  });

  it('a refusal says the keys were not sent, and nothing is held', async () => {
    await renderPage(page, { state: 'screen-keys-refused', path: TAB });
    await userEvent.click(await keyButton('enter'));
    expect(await screen.findByText(strings['screen.keys.failed'], { exact: false }, WAIT)).toBeInTheDocument();
    expect(keysLog).toHaveLength(1);
    expect(heldChanges(INPUT_LOCK)).toEqual([]);
  });

  it('a press whose answer is not known is held under the VM\'s input lock and never sent again', async () => {
    await renderPage(page, { state: 'screen-keys-lost', path: TAB });
    await userEvent.click(await keyButton('ctrlAltDel'));
    expect(await screen.findByText(say('screen.keys.heldText', { keys: strings['screen.keys.ctrlAltDel'], vm: 'web-1' }), { exact: false }, WAIT)).toBeInTheDocument();
    const held = heldChanges(INPUT_LOCK);
    expect(held).toHaveLength(1);
    expect(held[0]!.identity).toMatchObject({ vmId: '0195c0de00000001', what: 'keys', chord: 'ctrlAltDel' });
    // The VM's change lock (Stop, Power off) holds nothing.
    expect(heldChanges(VM_LOCK)).toEqual([]);
    const again = await keyButton('ctrlAltDel');
    expect(soft(again)).toBe(true);
    await userEvent.click(again);
    await userEvent.click(await keyButton('enter'));
    await new Promise((r) => setTimeout(r, 300));
    expect(keysLog).toHaveLength(1);
  });
});
