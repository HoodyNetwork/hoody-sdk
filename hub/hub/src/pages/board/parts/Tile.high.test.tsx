// A tile of a program number that no longer opens (above 9999, from an older app launch): a card, never a frame. It says
// why, offers another session first, and says what becomes of the program still running there.
import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Catalog } from '../embed/catalog';
import catalog from '../embed/catalog.ui.json';
import { computerOf } from '../computers';
import strings from '../strings.en.json';
import type { FrameHandle } from './Frame';
import { Tile, type TileProps } from './Tile';
import { infoFor, type InfoCtx, type RealmCtx } from './tileInfo';

const S = strings as Record<string, string>;
const t = (k: string, v: Record<string, unknown> = {}) => (S[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(v[x]));
const R1 = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const comps = [computerOf({ id: 'c1', name: 'atlas', status: 'running', project_id: 'p1', server_name: 'n12', realm_ids: [R1], color: '#3B82F6' })!];
const ctx: InfoCtx = { computers: comps, failed: false, cat: catalog as unknown as Catalog, domain: 'cloud.example', origin: 'https://hub.example', scheme: 'light', t };
const one: RealmCtx = { selected: R1, rows: null };

function props(program: 'terminal' | 'display', over: Partial<TileProps> = {}): TileProps {
  const i = infoFor('s-c1', { project: 'p1', computer: 'c1', program, session: 15001 }, ctx, one);
  return {
    info: i, domId: 'tile-' + i.slot, active: true, maximised: false, hidden: false, narrow: false, inside: false, reloadKey: 0, frameState: 'loading',
    frameRef: createRef<FrameHandle>(), keys: true, menu: [], menuOpen: false, onMenuOpen: () => undefined, onActivate: () => undefined,
    onReload: () => undefined, onFrameState: () => undefined, onRegister: () => undefined, onBack: () => undefined, onRetry: () => undefined,
    cardActions: <button type="button">Close tile</button>, onOpenComputers: null, heldFrom: null, onOpenBilling: null, power: null,
    onOptions: () => undefined, onSession: () => undefined, onMax: () => undefined, ...over,
  };
}

describe('a tile whose number no longer opens', () => {
  it.each(['terminal', 'display'] as const)('%s-15001: no frame, the reason, what to do and what becomes of the old one', (program) => {
    const onSession = vi.fn();
    const { container } = render(<Tile {...props(program, { onSession })} />);
    expect(container.querySelector('iframe')).toBeNull();
    // A display is called a desktop everywhere on the Board.
    expect(screen.getByText(`${program === 'display' ? 'desktop' : program}-15001 can't open any more`)).toBeInTheDocument();
    expect(screen.getByText('Numbers above 9999 no longer open. Choose another session. Anything still running in this one ends when atlas restarts.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change session' }));
    expect(onSession).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Close tile' })).toBeInTheDocument();
  });
  it('where no session can be chosen (the program on its own page), the page\'s own buttons stand alone', () => {
    render(<Tile {...props('terminal', { onSession: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Change session' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Close tile' })).toBeInTheDocument();
  });
});
