// Vitest: the Apps page in live mode (LIVE on, core's run-open machine scripted per test), pressed through its own
// buttons. launch-safety.test.tsx has the launcher's rules under it, launch/AppLauncher.only.test.tsx what happens in the tile
// of the Board an Open leads to. Here:
//   - Open leads to the Board, with the app's name, and sends nothing from this page;
//   - Options and the share question reach the request;
//   - another computer closes Options.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { OpenRequest, RunOpen } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';

const CID = 'b'.repeat(24);
const S = vi.hoisted(() => ({ reqs: [] as unknown[], computer: '', listeners: new Set<() => void>() }));

vi.mock('./data', async (orig) => ({ ...(await orig<typeof Data>()), LIVE: true }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const { useEffect, useState } = await import('react');
  const targets = new Map<string, unknown>();
  const targetOf = (id: string) => {
    if (!targets.has(id)) targets.set(id, { project: { id: 'a'.repeat(24) }, container: { id, server_name: 'n1' } });
    return targets.get(id);
  };
  const never = () => new Promise(() => {});
  const machine = { open: (req: unknown) => { S.reqs.push(req); return never(); }, status: never, close: never, watch: never } as unknown as RunOpen;
  return {
    ...real,
    useCurrentComputer: () => {
      const [, force] = useState(0);
      useEffect(() => {
        const l = () => force((n) => n + 1);
        S.listeners.add(l);
        return () => void S.listeners.delete(l);
      }, []);
      return targetOf(S.computer);
    },
    // As core's hook: null on the first render, the machine from an effect on.
    useRunOpen: () => {
      const [m, setM] = useState<RunOpen | null>(null);
      useEffect(() => setM(machine), []);
      return m;
    },
  };
});

const { default: page } = await import('./page');
const { interpolate } = await import('@kit');
const { default: strings } = await import('./strings.en.json');
const { default: shelf } = await import('./shelf/strings.en.json');
const { ops } = await import('./parts/ops');
const { links, pressCounts, pressedAppName, takePressedApp } = await import('../board/links');

const wait = { timeout: 12_000 };
const say = (text: string, name: string) => text.replaceAll('{{name}}', name);
const show = () => renderPage(page, { state: 'shelf', path: '/apps' });
const openButton = (name: string) => screen.findByRole('button', { name: say(shelf.openName, name) }, wait);
const settle = (ms = 100) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const toComputer = (id: string) => act(async () => { S.computer = id; for (const l of S.listeners) l(); });

beforeEach(() => {
  ops.reset();
  S.reqs.length = 0;
  S.computer = CID;
});

describe('the Apps page, live: Open', () => {
  // The clicks that go on after the first: board/parts/pressHold.test.ts.
  it('leads to the Board with the app and its name, and sends nothing itself', async () => {
    const r = await show();
    const button = await openButton('htop');
    await settle();
    const before = r.router.history.length;
    await userEvent.click(button);
    await waitFor(() => expect(r.router.state.location.href).toBe(links.app(CID, 'htop')), wait);
    expect(r.router.history.length).toBe(before + 1);
    // The Board opens it for this press, and names its tile before any list is read.
    expect(pressedAppName(CID, 'htop')).toBe('htop');
    expect(pressCounts(takePressedApp(CID, 'htop'))).toBe(true);
    await settle();
    expect(S.reqs).toHaveLength(0);
  }, 40_000);
});

describe('the Apps page, live: Options and another computer', () => {
  const options = async (name: string) => {
    await openButton(name);
    await settle();
    await userEvent.click(screen.getByRole('button', { name: say(shelf.menuName, name) }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${shelf['view.change']}`) }, wait));
    return screen.findByRole('dialog', { name: say(strings['opt.title'], name) }, wait);
  };

  it('what was typed in Options is still in the request after the question about sharing', async () => {
    await show();
    const dialog = await options('Shared folder');
    await userEvent.type(within(dialog).getByLabelText(strings['opt.args']), '--readonly');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['opt.open'] }));
    expect(S.reqs).toHaveLength(0);
    const warning = within(await screen.findByRole('alertdialog', undefined, wait));
    expect(warning.getByText(interpolate(strings['share.body'], { computer: 'atlas' }), { exact: false })).toBeInTheDocument();
    await userEvent.click(warning.getByRole('button', { name: strings['share.go'] }));
    await waitFor(() => expect(S.reqs).toHaveLength(1), wait);
    expect((S.reqs[0] as OpenRequest).args).toEqual(['--readonly']);
  }, 40_000);

  it('another computer closes Options, and nothing of it is sent there', async () => {
    await show();
    await options('GIMP');
    await toComputer('e'.repeat(24));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: say(strings['opt.title'], 'GIMP') })).toBeNull(), wait);
    expect(S.reqs).toHaveLength(0);
  }, 40_000);
});
