// Vitest: the apps of an empty Board. A placed app becomes a tile with the app's name; one that has to open first and
// "All apps" open Add a tile on the apps; a computer that is off shows no app and says why.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Placement } from '../../apps/links';
import type { BoardComputer } from '../computers';
import { parseTile } from '../model/persist';
import strings from '../strings.en.json';
import { AppsLine, tileOfPlace } from './AppsLine';

interface LineProps { computer: string; onPlaced: (p: Placement, name: string) => void; onOpen: (app: string, name: string) => void; onAll: () => void }
vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: async () => ({
  BoardAppsLine: (p: LineProps) => (
    <>
      <button type="button" onClick={() => p.onPlaced({ kind: 'display', session: 8005 }, 'Firefox')}>runs</button>
      <button type="button" onClick={() => p.onOpen('vscodium', 'VSCodium')}>opens</button>
      <button type="button" onClick={p.onAll}>all</button>
    </>
  ),
}) }));

const pc = (status = 'running') => ({ id: 'c0a7150000000000000000a1', name: 'atlas', project_id: 'p1', server_name: 'n12', status }) as BoardComputer;
const on = { project: 'p1', computer: 'c0a7150000000000000000a1' };
afterEach(cleanup);

describe('the apps of an empty Board', () => {
  it('a running app stands as a tile with its own name, the others open Add a tile', async () => {
    const user = userEvent.setup(), open = vi.fn(), pick = vi.fn();
    render(<AppsLine computer={pc()} open={open} pick={pick} />);
    await user.click(await screen.findByRole('button', { name: 'runs' }));
    expect(pick).toHaveBeenCalledWith(expect.objectContaining({ ...on, program: 'display', session: 8005, name: 'Firefox' }));
    await user.click(screen.getByRole('button', { name: 'opens' }));
    expect(open).toHaveBeenLastCalledWith({ step: 'program', computer: on.computer, tab: 'apps', app: 'vscodium' });
    await user.click(screen.getByRole('button', { name: 'all' }));
    expect(open).toHaveBeenLastCalledWith({ step: 'program', computer: on.computer, tab: 'apps' });
  });

  it('on a Board an app that has to open first goes to its own tile, never to Add a tile', async () => {
    const open = vi.fn(), openApp = vi.fn();
    render(<AppsLine computer={pc()} open={open} openApp={openApp} pick={() => {}} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'opens' }));
    expect(openApp).toHaveBeenCalledWith('vscodium', 'VSCodium');
    expect(open).not.toHaveBeenCalled();
  });

  it('a computer that is off offers no app and says that they open once it runs', () => {
    render(<AppsLine computer={pc('stopped')} open={() => {}} pick={() => {}} />);
    expect(screen.getByRole('group', { name: strings['start.apps'].replace('{{computer}}', 'atlas') })).toHaveTextContent(strings['start.appsOff'].replace('{{computer}}', 'atlas'));
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('tileOfPlace', () => {
  it('is written as it is read back, field by field (another order reads as a change from another tab)', () => {
    for (const p of [{ kind: 'display', session: 8005 }, { kind: 'terminal', session: 8006 }, { kind: 'port', port: 18888, path: '/lab' }] as const) {
      const tile = tileOfPlace(pc(), p, 'App');
      expect(JSON.stringify(parseTile(tile))).toBe(JSON.stringify(tile));
    }
  });
  it('a web app is a port tile with its path; a name no tile can have is left out', () => {
    expect(tileOfPlace(pc(), { kind: 'port', port: 18888, path: '/lab' }, 'JupyterLab')).toEqual({ ...on, name: 'JupyterLab', protocol: 'http', port: 18888, path: '/lab' });
    expect(tileOfPlace(pc(), { kind: 'port', port: 18888, path: '/' }, 'x'.repeat(200))).not.toHaveProperty('name');
  });
});
