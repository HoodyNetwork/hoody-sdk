// Vitest: a program tile's frame may read this device's clipboard only when core says the tile's project (the one its
// address is built on) is the signed-in account's own (useOwnProject true). Not own (false): the program allow list
// without clipboard-read. While that is still read (null) no frame is drawn; the answer draws the frame it allows. A port
// tile never reads the clipboard, whoever owns the project.
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import type * as Core from '@core';
import { noteRuleRows, resetComputerLogin } from '@core/computer-login';
import { setProxyDomain } from '@core/hosts';
import type { Catalog } from '../embed/catalog';
import catalog from '../embed/catalog.ui.json';
import { computerOf } from '../computers';
import type { Tile as TileValue } from '../model/boards';
import strings from '../strings.en.json';
import { FRAME_ALLOW, FRAME_ALLOW_FOREIGN, FRAME_ALLOW_SHARED, type FrameHandle } from './Frame';
import type { TileProps } from './Tile';
import type { InfoCtx, RealmCtx } from './tileInfo';

const P1 = 'c'.repeat(24);

const m = vi.hoisted(() => ({ own: false as boolean | null, asked: [] as string[] }));
// Whose project it is comes from core (core/project-owner.test.ts covers the read): the test decides.
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  useOwnProject: (pid: string) => { m.asked.push(pid); return pid ? m.own : false; },
}));

const { Tile } = await import('./Tile');
const { infoFor } = await import('./tileInfo');

const S = strings as Record<string, string>;
const t = (k: string, v: Record<string, unknown> = {}) => (S[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(v[x]));
const comp = computerOf({ id: 'd'.repeat(24), name: 'atlas', status: 'running', project_id: P1, server_name: 'n12', realm_ids: [], color: '#3B82F6' })!;
const ctx: InfoCtx = { computers: [comp], failed: false, cat: catalog as unknown as Catalog, domain: 'cloud.example', origin: 'https://hub.example', scheme: 'light', t };
const realm: RealmCtx = { selected: 'all', rows: [] };
const TERMINAL: TileValue = { project: P1, computer: comp.id, program: 'terminal', session: 1 };
const DISPLAY: TileValue = { project: P1, computer: comp.id, program: 'display', session: 1601 };
const PORT: TileValue = { project: P1, computer: comp.id, protocol: 'http', port: 3000 };

function show(tile: TileValue) {
  const p: TileProps = {
    info: infoFor('s1', tile, ctx, realm), domId: 'tile-s1', active: true, maximised: false, hidden: false, narrow: false, inside: false, reloadKey: 0, frameState: 'loading',
    frameRef: createRef<FrameHandle>(), keys: true, menu: [], menuOpen: false, onMenuOpen: () => undefined, onActivate: () => undefined,
    onReload: () => undefined, onFrameState: () => undefined, onRegister: () => undefined, onBack: () => undefined, onRetry: () => undefined,
    cardActions: null, onOpenComputers: null, heldFrom: null, onOpenBilling: null, power: null,
  };
  const v = render(<Tile {...p} />);
  return { again: () => v.rerender(<Tile {...p} />) };
}
const frame = () => document.querySelector('iframe');

beforeEach(() => {
  setProxyDomain('cloud.example');
  // A computer without access rules: its frames are drawn at once (kit/states/ProgramDoor.test.tsx has the others).
  noteRuleRows([{ id: comp.id, project_id: P1, has_proxy_permissions: false }]);
  m.own = false;
  m.asked = [];
});
afterEach(() => {
  cleanup();
  resetComputerLogin();
  setProxyDomain(null);
});

describe('a program tile\'s clipboard grant', () => {
  it('the account\'s own project: the full program allow list, clipboard-read included', () => {
    m.own = true;
    show(TERMINAL);
    expect(frame()?.getAttribute('allow')).toBe(FRAME_ALLOW);
    expect(m.asked).toContain(P1);
  });

  it('not own (another account\'s project, a failed read, no account): everything but clipboard-read', () => {
    m.own = false;
    show(TERMINAL);
    const allow = frame()?.getAttribute('allow');
    expect(allow).toBe(FRAME_ALLOW_SHARED);
    expect(allow).not.toContain('clipboard-read');
    expect(allow).toContain('clipboard-write');
  });

  it('a desktop\'s display put on the Board, on another account\'s project: no clipboard-read', () => {
    m.own = false;
    show(DISPLAY);
    expect(frame()?.getAttribute('allow')).toBe(FRAME_ALLOW_SHARED);
    expect(m.asked).toContain(P1);
  });

  it('no frame while ownership is read; then a new frame with the grant its answer allows', () => {
    m.own = null;
    const v = show(TERMINAL);
    expect(frame()).toBeNull();
    m.own = true;
    v.again();
    expect(frame()?.getAttribute('allow')).toBe(FRAME_ALLOW);
    m.own = false;
    v.again();
    expect(frame()?.getAttribute('allow')).toBe(FRAME_ALLOW_SHARED);
  });

  it('a port tile on the account\'s own project still gets only the narrow list, and asks about no project', () => {
    m.own = true;
    show(PORT);
    expect(frame()?.getAttribute('allow')).toBe(FRAME_ALLOW_FOREIGN);
    expect(m.asked.filter(Boolean)).toEqual([]);
  });
});
