// Vitest: the one-tap Telegram pairing link. The link is the Bot's t.me chat with the issued code as its start parameter,
// built only from the code the holder has now; it is as secret as the code, so it stays masked until Show, its QR code
// is the kit's (drawn only after Show), and it leaves whenever the code leaves (Done, a cancel, expiry, a newer issue, a
// wipe). Discord, Slack, a missing or odd username and a press still waiting for its answer get no link at all.
// eslint-disable-next-line no-restricted-imports -- a router harness for the fields' route wipe, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { bump } from '@core/ctx';
import { boot } from '@core/test/env';
import { QrCode, qrMatrix } from '@kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pairLink } from './chatFlow';
import { beginIssue, clearCode, heldCode, offerCode, resetCodesForTests, type CodeKind } from './codes';
import type { Channel } from './data';
import { PairLink } from './parts/PairLink';
import strings from './strings.en.json';

const LABEL = strings['flow.pair.label'];

function channel(kind: Channel['kind'], username?: string): Channel {
  return {
    id: 'ch1',
    kind,
    label: 'App',
    enabled: true,
    state: 'needs_owner',
    needsOwner: true,
    people: 0,
    chats: 0,
    homeChat: null,
    reason: '',
    principals: [],
    chatRows: [],
    view: { settings: {}, effective: { pairing_ttl_minutes: { value: 20, source: 'default' } } },
    notes: [],
    ...(username !== undefined ? { identity: { name: 'Atlas', username, inviteUrl: '' } } : {}),
  };
}

const TG = channel('telegram', 'atlas_support_bot');

describe('pairLink', () => {
  it('is the Bot\'s t.me chat with the code, exactly as issued, as its start parameter', () => {
    expect(pairLink(TG, '7K3QX9MZ')).toBe('https://t.me/atlas_support_bot?start=7K3QX9MZ');
    // Nothing is changed on the way in: no case change, no encoding, nothing cut.
    expect(pairLink(TG, 'ab_C-1')).toBe('https://t.me/atlas_support_bot?start=ab_C-1');
  });

  it('exists only for Telegram', () => {
    expect(pairLink(channel('discord', 'atlas_support_bot'), '7K3QX9MZ')).toBeNull();
    expect(pairLink(channel('slack', 'atlas_support_bot'), '7K3QX9MZ')).toBeNull();
  });

  it('needs a username that botAddress accepts', () => {
    expect(pairLink(channel('telegram'), '7K3QX9MZ')).toBeNull();
    expect(pairLink(channel('telegram', ''), '7K3QX9MZ')).toBeNull();
    expect(pairLink(channel('telegram', 'ab'), '7K3QX9MZ')).toBeNull();
    expect(pairLink(channel('telegram', 'bad/name'), '7K3QX9MZ')).toBeNull();
    expect(pairLink(channel('telegram', 'x'.repeat(65)), '7K3QX9MZ')).toBeNull();
  });

  it('refuses a code Telegram would not carry, rather than re-encoding it', () => {
    for (const code of ['', 'A B', 'A+B', 'A&start=B', 'Ä1', 'x'.repeat(65)]) expect(pairLink(TG, code)).toBeNull();
  });
});

// The field's harness: PairLink under a router (the kit's secret fields wipe on route change).
async function show(ch: Channel, kind: CodeKind, uid = 'u1') {
  const Field = () => <PairLink uid={uid} channel={ch} kind={kind} />;
  const router = createRouter({ routeTree: createRootRoute({ component: Field }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

const issue = (code: string, kind: CodeKind, expiresAt = 0, uid = 'u1', id = 'ch1') => {
  const n = beginIssue(uid, id);
  expect(offerCode(uid, id, n, { code, expiresAt, kind })).toBe(true);
};
const field = () => screen.queryByRole('group', { name: LABEL });
const press = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};

describe('the pairing link field', () => {
  let written: string[] = [];
  beforeEach(() => {
    boot();
    written = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (text: string) => (written.push(text), Promise.resolve()) } });
  });
  afterEach(() => {
    resetCodesForTests();
    vi.restoreAllMocks();
  });

  it('is built from the held code and masked until Show: the page holds neither link nor code before', async () => {
    issue('7K3QX9MZ', 'owner');
    await show(TG, 'owner');
    expect(field()).not.toBeNull();
    expect(document.body.innerHTML).not.toContain('7K3QX9MZ');
    expect(document.body.innerHTML).not.toContain('t.me/');
    await press(within(field()!).getByRole('button', { name: 'Show' }));
    expect(field()!.textContent).toContain('https://t.me/atlas_support_bot?start=7K3QX9MZ');
  });

  it('copies the exact link without showing it, and says how to use it and for how long', async () => {
    issue('7K3QX9MZ', 'invite');
    await show(TG, 'invite');
    await press(within(field()!).getByRole('button', { name: strings['flow.pair.copy'] }));
    expect(written).toEqual(['https://t.me/atlas_support_bot?start=7K3QX9MZ']);
    expect(document.body.innerHTML).not.toContain('7K3QX9MZ');
    const text = document.body.textContent ?? '';
    // The sentences name Telegram with its mark (ChatNames): read them with the slot filled by the app's name.
    expect(text).toContain('Open this link on the phone that has');
    expect(text).toContain(', or scan the QR, then tap Start.');
    // The same time as the code (the app's pairing minutes), and the typed code as the way that always works.
    expect(text).toContain(strings['flow.owner.fact.codeValue'].replace('{{min}}', '20'));
    expect(text).toContain(strings['flow.pair.fact.fallback']);
    expect(text).toContain(strings['flow.pair.fact.fallbackValue']);
  });

  it('never puts the link in the address bar or the console', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
    issue('7K3QX9MZ', 'owner');
    const router = await show(TG, 'owner');
    await press(within(field()!).getByRole('button', { name: 'Show' }));
    await press(screen.getByRole('button', { name: 'QR code' }));
    await press(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show' }));
    expect(router.state.location.href).not.toContain('7K3QX9MZ');
    expect(window.location.href).not.toContain('7K3QX9MZ');
    for (const spy of logs) for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toContain('7K3QX9MZ');
  });

  it('has no link for Discord or Slack, or for a missing or invalid username', async () => {
    for (const ch of [channel('discord', 'atlas_support_bot'), channel('slack', 'atlas_support_bot'), channel('telegram'), channel('telegram', 'no')]) {
      issue('7K3QX9MZ', 'owner');
      const { unmount } = render(<PairLink uid="u1" channel={ch} kind="owner" />);
      expect(field()).toBeNull();
      expect(screen.queryByRole('button', { name: 'QR code' })).toBeNull();
      unmount();
    }
  });

  it('has no link without a code, or for the other kind of code', async () => {
    await show(TG, 'owner');
    expect(field()).toBeNull();
    act(() => issue('7K3QX9MZ', 'invite'));
    expect(field()).toBeNull();
  });

  it('has no link while a press waits for its answer ("may have changed"), then the new code\'s link', async () => {
    issue('OLDCODE1', 'owner');
    await show(TG, 'owner');
    expect(field()).not.toBeNull();
    let n = 0;
    act(() => {
      n = beginIssue('u1', 'ch1');
    });
    expect(field()).toBeNull();
    expect(screen.queryByRole('button', { name: 'QR code' })).toBeNull();
    // A newer issue replaces the link: the old code is gone from it for good.
    act(() => {
      offerCode('u1', 'ch1', n, { code: 'NEWCODE2', expiresAt: 0, kind: 'owner' });
    });
    await press(within(field()!).getByRole('button', { name: 'Show' }));
    expect(field()!.textContent).toContain('?start=NEWCODE2');
    expect(document.body.innerHTML).not.toContain('OLDCODE1');
  });

  it('leaves with the code: Done or a cancel (the holder cleared)', async () => {
    issue('7K3QX9MZ', 'owner');
    await show(TG, 'owner');
    await press(within(field()!).getByRole('button', { name: 'Show' }));
    act(() => clearCode('u1', 'ch1'));
    expect(field()).toBeNull();
    expect(document.body.innerHTML).not.toContain('7K3QX9MZ');
  });

  it('leaves with the code at its expiry', async () => {
    // The page is drawn before the code is issued and the clock is turned by hand: a slow first draw can't outlive the code.
    await show(TG, 'owner');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      act(() => issue('7K3QX9MZ', 'owner', Date.now() + 60_000));
      act(() => void vi.advanceTimersByTime(59_000));
      expect(field()).not.toBeNull();
      act(() => void vi.advanceTimersByTime(1_000));
      expect(field()).toBeNull();
      expect(heldCode('u1', 'ch1')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a wipe of the link (its context ended) drops the code from the holder too', async () => {
    issue('7K3QX9MZ', 'owner');
    await show(TG, 'owner');
    await act(async () => {
      bump('test-wipe');
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(heldCode('u1', 'ch1')).toBeNull();
    expect(document.body.innerHTML).not.toContain('7K3QX9MZ');
  });

  it('its QR code is the kit\'s, keyed and hidden until Show, and encodes exactly the link', async () => {
    const link = 'https://t.me/atlas_support_bot?start=7K3QX9MZ';
    issue('7K3QX9MZ', 'owner');
    await show(TG, 'owner');
    await press(screen.getByRole('button', { name: 'QR code' }));
    const panel = screen.getByRole('dialog');
    // Hidden: a blurred stand-in, and nothing of the link.
    expect(within(panel).getByRole('img', { name: 'Hidden QR code' })).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('7K3QX9MZ');
    await press(within(panel).getByRole('button', { name: 'Show' }));
    const drawn = within(panel).getByRole('img', { name: 'QR code for this address' }).querySelector(':scope > path')?.getAttribute('d');
    // The reference: the kit's own drawing of a code for exactly this link.
    const { container } = render(<QrCode matrix={qrMatrix(link)!} label="reference" secret={false} />);
    expect(drawn).toBeTruthy();
    expect(drawn).toBe(container.querySelector('svg > path')?.getAttribute('d'));
  });
});
