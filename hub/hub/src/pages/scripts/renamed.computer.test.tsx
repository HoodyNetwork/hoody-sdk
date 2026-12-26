// A script's address holds its computer's name. When the computer gets another name, the open script stays open with what was
// typed (code or settings, with no question about it), an address kept from before opens it too, and the address takes the new
// name. An address two scripts could be meant by opens neither.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { useSyncExternalStore } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ID = 'c0a7150000000000000000a1';
const world = vi.hoisted(() => ({ name: 'atlas', ver: 0, subs: new Set<() => void>() }));
vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  const { toItems } = await import('./logic');
  const { computerHandle } = await import('@core');
  return {
    ...real,
    useOverview: () => {
      useSyncExternalStore((l: () => void) => { world.subs.add(l); return () => { world.subs.delete(l); }; }, () => world.ver);
      const c = { ...fx.comp(ID, world.name, computerHandle({ name: world.name, id: ID }), 'n1'), rows: [{ path: 'default/1/probe.ts' }] };
      return { data: { computers: [c] }, items: toItems([c] as never), isPending: false, isError: false, error: null, exec: 1, refetch: async () => null };
    },
    useScriptsTarget: () => fx.targetOf(ID),
    useFile: () => ({ data: { revision: 'r1', content: 'export default () => 1;', magicComments: {} }, isPending: false, isError: false, refetch: async () => ({ isError: true }) }),
    useCommentsRead: () => ({ data: { revision: 'r1', comments: {}, warnings: [] }, isPending: false, isError: false, error: null, refetch: async () => ({ isError: true }) }),
  };
});
import { itemAfterRename } from './logic';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const OPEN = `/scripts?sel=${encodeURIComponent('atlas.00a1~probe.ts')}`;
beforeEach(() => { world.name = 'atlas'; });

describe('a script whose computer was renamed', () => {
  it('stays open with the typed code, and the address takes the new name', async () => {
    const { router } = await renderPage(page, { path: `${OPEN}&tab=code` });
    await userEvent.type(await screen.findByRole('textbox', { name: strings['code.label'] }, SLOW), '// my edit');
    await act(async () => { world.name = 'atlas-work'; world.ver++; for (const l of [...world.subs]) l(); });
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: 'atlas-work.00a1~probe.ts', tab: 'code' }));
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
    expect((screen.getByRole('textbox', { name: strings['code.label'] }) as HTMLTextAreaElement).value).toContain('// my edit');
  });

  it('asks nothing over unsaved settings: they stay, the address takes the new name, and a way out still asks', async () => {
    const { router } = await renderPage(page, { path: `${OPEN}&tab=settings` });
    const limit = () => screen.findByRole('textbox', { name: strings['magic.f.timeout'] }, SLOW);
    await userEvent.type(await limit(), '45s');
    const typed = ((await limit()) as HTMLInputElement).value;
    expect(typed).toContain('45s');
    await act(async () => { world.name = 'atlas-work'; world.ver++; for (const l of [...world.subs]) l(); });
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: 'atlas-work.00a1~probe.ts', tab: 'settings' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await limit()).toHaveValue(typed);
    await act(async () => { void router.navigate({ href: '/scripts' } as never); await new Promise((r) => setTimeout(r, 20)); });
    expect(await screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW)).toBeInTheDocument();
    expect(router.state.location.search).toMatchObject({ sel: 'atlas-work.00a1~probe.ts' });
  });

  it('opens from an address kept from before the rename', async () => {
    world.name = 'atlas-work';
    await renderPage(page, { path: OPEN });
    expect(await screen.findByRole('heading', { name: 'Probe' }, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
  });

  it('goes by the end of the computer\'s id and the path, never by one of them, and never when two could be meant', () => {
    const items = [{ id: 'my.box.00a1~a.ts' }, { id: 'my.box.00a1~b/a.ts' }, { id: 'other.00b2~a.ts' }];
    expect(itemAfterRename(items, 'atlas.00a1~a.ts')).toBe(items[0]);
    expect(itemAfterRename(items, 'atlas.00a1~b/a.ts')).toBe(items[1]);
    expect(itemAfterRename(items, 'atlas.00c3~a.ts')).toBeUndefined();
    expect(itemAfterRename(items, 'atlas.00a1~c.ts')).toBeUndefined();
    expect(itemAfterRename([...items, { id: 'twin.00a1~a.ts' }], 'atlas.00a1~a.ts')).toBeUndefined();
    expect(itemAfterRename(items, undefined)).toBeUndefined();
    expect(itemAfterRename(items, 'a.ts')).toBeUndefined();
  });
});
