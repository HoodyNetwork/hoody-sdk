// Vitest: the warned Start over of a change core keeps under its own lock (the password change, new backup codes)
// frees the hold that was SHOWN when its warning armed, by its token, never a newer attempt that replaced it meanwhile
// (another tab freed the old one and sent again), not whatever the live scope holds at the press.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, signIn } from '@core/test/env';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { CodeSheet } from './parts/CodeSheet';
import { PasswordSheet } from './parts/PasswordSheet';
import { locks } from './parts/locks';
import kitStates from '@kit/states/strings.en.json';
import strings from './strings.en.json';
import { useChangePassword, useNewCodes, useTwoFactor } from './data';

const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const lost = () => {
  boot();
  signIn();
  queryClient.clear();
  locks.clear();
  // Every read fails and every change loses its answer: nothing can prove anything.
  onFetch((c) => (c.method === 'GET' ? { status: 500, body: {} } : { status: 502, body: {} }));
};
const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name }));
    await flush();
  });
};

type Hook = { run: (v: never) => Promise<{ outcome: string }>; heldNow: () => readonly { identity: unknown; hold: string }[]; dismissRows: (rows: readonly { identity: unknown; hold: string }[]) => Promise<boolean> };

const cases: Array<{ name: string; op: 'password' | 'codes'; use: () => Hook; vars: Record<string, string>; Sheet: () => ReactElement }> = [
  {
    name: 'the password drawer',
    op: 'password',
    use: useChangePassword as unknown as () => Hook,
    vars: { current: 'Old-password-1', password: 'new-password-12' },
    Sheet: () => <PasswordSheet open onClose={() => undefined} onChanged={() => undefined} onUnsure={() => undefined} />,
  },
  {
    name: 'the new backup codes drawer',
    op: 'codes',
    use: useNewCodes as unknown as () => Hook,
    vars: { password: 'pw', code: '123456' },
    Sheet: function Codes() {
      const h = useNewCodes();
      useTwoFactor();
      return <CodeSheet resizeKey="test-startover-shown" open onClose={() => undefined} title="Codes" lead="lead" confirm="Go" op="codes" send={(password, code) => h.run({ password, code })} readBack={h.readBack} holds={h.heldNow} dismiss={h.dismissRows} onDone={() => undefined} />;
    },
  },
];

describe.each(cases)('$name: Start over frees the hold shown, never its replacement', ({ op, use, vars, Sheet }) => {
  const hookMount = () => {
    const out: { h?: Hook } = {};
    function P() {
      out.h = use();
      return null;
    }
    return { out, view: render(<P />, { wrapper: CoreQueryProvider }) };
  };
  const armed = async () => {
    lost();
    // An earlier attempt, left with an unknown outcome.
    const first = hookMount();
    await act(flush);
    await act(async () => {
      expect((await first.out.h!.run(vars as never)).outcome).toBe('pending');
      await flush();
    });
    first.view.unmount();
    locks.sent(op);
    locks.settle(op, true);
    render(<Sheet />, { wrapper: CoreQueryProvider });
    const other = hookMount();
    await act(flush);
    expect(other.out.h!.heldNow()).toHaveLength(1);
    await click(strings['check.again']);
    expect(await screen.findByRole('button', { name: strings['check.startOver'] })).toBeInTheDocument();
    return other;
  };

  it('a newer attempt that replaced the shown hold stays held, and the drawer says nothing was dismissed', async () => {
    const other = await armed();
    // Another tab stops tracking the old attempt and tries again: a new hold of the same change.
    await act(async () => {
      expect(await other.out.h!.dismissRows(other.out.h!.heldNow())).toBe(true);
      await flush();
    });
    await act(async () => {
      expect((await other.out.h!.run(vars as never)).outcome).toBe('pending');
      await flush();
    });
    const replacement = other.out.h!.heldNow();
    expect(replacement).toHaveLength(1);
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(other.out.h!.heldNow()).toEqual(replacement);
    expect(screen.getByText(strings['check.nothing'])).toBeInTheDocument();
  });

  it('the shown hold itself is freed and the page lock settles', async () => {
    const other = await armed();
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(other.out.h!.heldNow()).toHaveLength(0);
    expect(locks.snapshot().get(op)).toBeUndefined();
    expect(screen.queryByText(strings['check.nothing'])).toBeNull();
  });
});
