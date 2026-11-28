// Vitest: a security change core still holds shows its recovery in a fresh mount with an empty page lock table (a
// reload, another tab): the password row and drawer, the code drawer and the two-step section offer Check again at once,
// without another submission first finding the hold.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, signIn } from '@core/test/env';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CodeSheet } from './parts/CodeSheet';
import { PasswordSection } from './parts/PasswordSection';
import { PasswordSheet } from './parts/PasswordSheet';
import { TwoFactorSection } from './parts/TwoFactorSection';
import { locks } from './parts/locks';
import kitStates from '@kit/states/strings.en.json';
import strings from './strings.en.json';
import { useChangePassword, useNewCodes, useTurnOff, useTwoFactor } from './data';

const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const lost = () => {
  boot();
  signIn();
  queryClient.clear();
  locks.clear();
  onFetch((c) => (c.method === 'GET' ? { status: 500, body: {} } : { status: 502, body: {} }));
};
/** Leaves `use`'s change held by core with an unknown outcome, then empties the page's own lock table (a fresh load). */
async function heldByCoreOnly(use: () => { run: (v: never) => Promise<{ outcome: string }> }, vars: Record<string, string>) {
  lost();
  const out: { h?: { run: (v: never) => Promise<{ outcome: string }> } } = {};
  function P() {
    out.h = use();
    return null;
  }
  const v = render(<P />, { wrapper: CoreQueryProvider });
  await act(flush);
  await act(async () => {
    expect((await out.h!.run(vars as never)).outcome).toBe('pending');
    await flush();
  });
  v.unmount();
  locks.clear();
  expect(locks.snapshot().size).toBe(0);
}
const PW = { current: 'Old-password-1', password: 'new-password-12' };
const CODE = { password: 'pw', code: '123456' };

describe('a change only core holds shows its recovery in a fresh mount', () => {
  it('password: the row offers Check again in place of Change password', async () => {
    await heldByCoreOnly(useChangePassword as never, PW);
    render(<PasswordSection onOpen={() => undefined} />, { wrapper: CoreQueryProvider });
    await act(flush);
    expect(screen.getByRole('button', { name: strings['check.again'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['pw.change'] })).toBeNull();
  });

  it('password: the drawer opens locked, with Check again and no Save', async () => {
    await heldByCoreOnly(useChangePassword as never, PW);
    render(<PasswordSheet open onClose={() => undefined} onChanged={() => undefined} onUnsure={() => undefined} />, { wrapper: CoreQueryProvider });
    await act(flush);
    expect(await screen.findByRole('button', { name: strings['check.again'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['pw.save'] })).toBeNull();
  });

  it('new backup codes: the code drawer opens locked', async () => {
    await heldByCoreOnly(useNewCodes as never, CODE);
    function Sheet() {
      const h = useNewCodes();
      useTwoFactor();
      return <CodeSheet resizeKey="test-persisted-holds" open onClose={() => undefined} title="Codes" lead="lead" confirm="Make" op="codes" send={(password, code) => h.run({ password, code })} readBack={h.readBack} holds={h.heldNow} pending={h.pending} dismiss={h.dismissRows} onDone={() => undefined} />;
    }
    render(<Sheet />, { wrapper: CoreQueryProvider });
    await act(flush);
    expect(await screen.findByRole('button', { name: strings['check.again'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make' })).toBeNull();
  });

  it('new backup codes held from a reload: after Start over the next send waits for the repeat tick', async () => {
    await heldByCoreOnly(useNewCodes as never, CODE);
    const posts: string[] = [];
    onFetch((c) => {
      if (c.method === 'GET') return { status: 500, body: {} };
      posts.push(c.url);
      return { status: 502, body: {} };
    });
    function Sheet() {
      const h = useNewCodes();
      useTwoFactor();
      return <CodeSheet resizeKey="test-persisted-codes-tick" open onClose={() => undefined} title="Codes" lead="lead" confirm="Make" op="codes" repeatRisk backupOk send={(password, code) => h.run({ password, code })} readBack={h.readBack} holds={h.heldNow} pending={h.pending} dismiss={h.dismissRows} onDone={() => undefined} />;
    }
    render(<Sheet />, { wrapper: CoreQueryProvider });
    await act(flush);
    const press = async (name: string) => {
      await act(async () => {
        fireEvent.click(await screen.findByRole('button', { name }));
        await flush();
      });
    };
    await press(strings['check.again']);
    await press(strings['check.startOver']);
    await press(kitStates['outcome.pending.dismissConfirm']);
    expect(await screen.findByRole('button', { name: 'Make' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(strings['pw.current']), { target: { value: 'pw' } });
    fireEvent.change(screen.getByLabelText(strings['2fa.codeOrBackup']), { target: { value: '123456' } });
    await press('Make');
    expect(posts).toEqual([]);
    expect(screen.getByText(strings['codes.againNeeded'])).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: strings['codes.again'] }));
      await flush();
    });
    await press('Make');
    expect(posts.length).toBe(1);
  });

  it.each([
    ['new backup codes', useNewCodes, CODE],
    ['turn off', useTurnOff, CODE],
  ] as const)('two-step section: a held %s shows the pending banner with Check again', async (_name, use, vars) => {
    await heldByCoreOnly(use as never, vars);
    render(<TwoFactorSection onOpen={() => undefined} />, { wrapper: CoreQueryProvider });
    await act(flush);
    expect(await screen.findByRole('button', { name: strings['check.again'] })).toBeInTheDocument();
  });
});
