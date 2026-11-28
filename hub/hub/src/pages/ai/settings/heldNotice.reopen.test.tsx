// A held change's "Stop tracking" warning belongs to the hold it was opened for. When that hold goes (it settled, or it
// was stopped elsewhere) the warning goes with it: a later hold of the same section never opens a warning nobody asked
// for, whose confirm would free the gone hold and leave the new one held. MCP servers, Hooks and Memory admin.
import { act, render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { HeldNotice as McpNotice } from './connections/Mcp';
import { HeldNotice as HooksNotice } from './rules/Hooks';
import { Notice as AdminNotice } from '../knowledge/memory/Admin';
import kitStrings from '@kit/states/strings.en.json';

const H1 = { id: 'h1', hold: 'h1', identity: { scope: 'user', op: 'toggle', project: 'p1' } };
const H2 = { id: 'h2', hold: 'h2', identity: { scope: 'user', op: 'toggle', project: 'p1' } };
const t = ((k: string) => k) as never;

type Held = typeof H1 | null;
const cases: Array<[string, (held: Held, stop: (h: unknown) => void) => ReactElement, string]> = [
  ['MCP servers', (held, stop) => <McpNotice write={{ held, check: () => Promise.resolve(), stopWaiting: stop } as never} t={t} />, 'held.stopTitle'],
  ['Hooks', (held, stop) => <HooksNotice change={{ held, check: () => Promise.resolve(), stopWaiting: stop } as never} t={t} />, 'stop.title'],
  ['Memory admin', (held, stop) => <AdminNotice change={{ held, notice: { names: {} }, check: () => Promise.resolve(), stopWaiting: stop } as never} t={t} heldText={(n: string) => `held ${n}`} nameOfHeld={() => 'p1'} />, 'stop.title'],
];

describe('the Stop tracking warning goes with its hold', () => {
  for (const [name, el, title] of cases) {
    it(`${name}: warning open on hold 1, hold 1 goes, hold 2 comes: no warning opens, and nothing is stopped`, async () => {
      boot();
      const stop = vi.fn();
      const u = userEvent.setup();
      const view = render(el(H1, stop));
      await u.click(screen.getByRole('button', { name: (kitStrings as Record<string, string>)['err.stopTracking'] }));
      expect(screen.getByRole('alertdialog', { name: title })).toBeInTheDocument();
      act(() => { view.rerender(el(null, stop)); });
      act(() => { view.rerender(el(H2, stop)); });
      expect(screen.queryByRole('alertdialog', { name: title }), 'a warning nobody asked for').toBeNull();
      expect(stop).not.toHaveBeenCalled();
    });

    it(`${name}: warning open on hold 1, hold 2 takes its place in one step: the warning closes, and nothing is stopped`, async () => {
      boot();
      const stop = vi.fn();
      const u = userEvent.setup();
      const view = render(el(H1, stop));
      await u.click(screen.getByRole('button', { name: (kitStrings as Record<string, string>)['err.stopTracking'] }));
      expect(screen.getByRole('alertdialog', { name: title })).toBeInTheDocument();
      // The same hold drawn again keeps the warning.
      act(() => { view.rerender(el({ ...H1 }, stop)); });
      expect(screen.getByRole('alertdialog', { name: title })).toBeInTheDocument();
      act(() => { view.rerender(el(H2, stop)); });
      expect(screen.queryByRole('alertdialog', { name: title }), 'a warning opened for the hold before').toBeNull();
      expect(stop).not.toHaveBeenCalled();
    });
  }
});
