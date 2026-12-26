// Vitest (Scripts): the open script stays open while its computer's list can't be read (one failed read, or the computer went off). A
// new key that is shown once and a setting not saved yet are still there afterwards; only a list that was read closes a script.
import { act, renderPage, screen, userEvent } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';

type Mode = 'ok' | 'readFails' | 'off' | 'gone';
const world = vi.hoisted(() => ({ mode: 'ok' as Mode, subs: new Set<() => void>() }));
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const { useMemo, useSyncExternalStore } = await import('react');
  const { toItems } = await import('./logic');
  type Over = { data?: { computers: Record<string, unknown>[] }; items?: unknown[] };
  const useReal = real.useOverview as (n?: number) => Over;
  return {
    ...real,
    // The overview as data.ts builds it for a failed read of the list and for a computer that is off.
    useOverview: (n?: number) => {
      const o = useReal(n);
      const mode = useSyncExternalStore((f) => { world.subs.add(f); return () => { world.subs.delete(f); }; }, () => world.mode);
      const changed = useMemo(() => {
        if (mode === 'ok' || !o.data) return null;
        const none = { rows: [], summary: {}, instances: {}, aliases: [], deleted: null };
        const as = mode === 'gone' ? { rows: [] } : mode === 'off' ? { ...none, caps: null, state: 'off', err: null } : { ...none, caps: null, err: 'unreachable', readError: { kind: 'server', status: 502 } };
        const computers = o.data.computers.map((c) => ({ ...c, ...as }));
        return { data: { computers }, items: toItems(computers as never) };
      }, [o.data, mode]);
      return changed ? { ...o, ...changed } : o;
    },
  };
});

import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };
const OPEN = { path: '/scripts?sel=atlas.00a1~weather.ts&tab=settings' };
const limit = () => screen.findByRole<HTMLInputElement>('textbox', { name: strings['magic.f.timeout'] }, SLOW);
const set = (m: Mode) => act(async () => { world.mode = m; world.subs.forEach((f) => f()); await new Promise((res) => setTimeout(res, 50)); });
const unread = () => screen.queryByText(strings['detail.unread'].replace('{{computer}}', 'atlas'));

describe('the open script', () => {
  for (const bad of ['readFails', 'off'] as const) {
    it(`keeps an unsaved setting through ${bad === 'off' ? 'its computer going off and on' : 'one failed read of the list'}, and says why the list is missing`, async () => {
      world.mode = 'ok';
      await renderPage(page, OPEN);
      await userEvent.type(await limit(), '45s');
      const typed = (await limit()).value;
      expect(typed).toContain('45s');
      expect(unread()).toBeNull();
      await set(bad);
      expect(await limit()).toHaveValue(typed);
      expect(unread()).toBeTruthy();
      await set('ok');
      expect(await limit()).toHaveValue(typed);
      expect(unread()).toBeNull();
    });
  }

  it('keeps a new key on the screen when the read of the list after its save fails', async () => {
    world.mode = 'ok';
    const user = userEvent.setup();
    await renderPage(page, OPEN);
    await limit();
    const menu = strings['magic.secretMenu'].replace('{{name}}', strings['magic.f.token']);
    const more = screen.queryByRole('button', { name: new RegExp(strings['magic.more']) });
    if (!screen.queryByRole('button', { name: menu }) && more) await user.click(more);
    await user.click(await screen.findByRole('button', { name: menu }, SLOW));
    await user.click(await screen.findByRole('menuitem', { name: strings['key.replace'] }, SLOW));
    await user.click(await screen.findByRole('button', { name: strings['magic.saveAct'] }, SLOW));
    await user.click(await screen.findByRole('button', { name: strings['magic.save_one'].replace('{{count}}', '1') }, SLOW));
    expect(await screen.findByText(strings['key.shownTitle'], undefined, SLOW)).toBeInTheDocument();
    await set('readFails');
    expect(screen.getByText(strings['key.shownTitle'])).toBeInTheDocument();
    await set('ok');
    expect(screen.getByText(strings['key.shownTitle'])).toBeInTheDocument();
  });

  it('closes when a list that was read no longer has it', async () => {
    world.mode = 'ok';
    await renderPage(page, OPEN);
    await limit();
    await set('gone');
    expect(await screen.findByText(strings['detail.gone'], undefined, SLOW)).toBeTruthy();
    expect(unread()).toBeNull();
  });

  it('a page opened while the computer is off shows only that it is off', async () => {
    world.mode = 'off';
    await renderPage(page, OPEN);
    await act(async () => { await new Promise((res) => setTimeout(res, 200)); });
    expect(unread()).toBeNull();
    expect(screen.queryByRole('textbox', { name: strings['magic.f.timeout'] })).toBeNull();
  });
});
