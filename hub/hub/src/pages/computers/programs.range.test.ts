// The Programs tab judges a program's state and actions with the shared program model, as the Programs page does
// (core/program-model.ts): a turned-off program offers no Start, Restart needs the daemon's advertised restart, a
// final non-zero exit reads Ended (needs attention), a failed program's fix is Start, and a port-range program starts
// per port only, so it offers no whole-program Start. The rows here go through the real parser (data.ts programsOf).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { programModel } from '@core';
import type * as Data from './data';
import kitStrings from '@kit/strings.en.json';
import { PROGRAM_ATTENTION } from './logic';
import page from './page';
import strings from './strings.en.json';
import type { Program } from './types';

const CID = 'a'.repeat(24);
const BOTH = ['restart', 'boot_switch'];
type Wire = Record<string, unknown>;
const web = (o: Wire): Wire => ({ id: 1, name: 'web', hoody_kit: false, states_known: true, boot: true, instances: [], ...o });
const shape = vi.hoisted(() => ({ web: null as Record<string, unknown> | null, features: ['restart', 'boot_switch'] }));

const parse = async (wire: Wire[], features: string[]): Promise<Program[]> => {
  const { computersTable } = await import('./data');
  const got = computersTable.reads?.programs?.select?.({ programs: wire, features }, { id: CID } as never) as Record<string, Program[]>;
  return got[CID] ?? [];
};

vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    usePrograms: (...a: Parameters<typeof real.usePrograms>) => {
      const q = real.usePrograms(...a);
      if (!shape.web || !q.data) return q;
      const sel = real.computersTable.reads?.programs?.select?.({ programs: [shape.web], features: shape.features }, { id: 'x' } as never) as Record<string, Program[]>;
      return { ...q, data: [...(sel.x ?? []), ...q.data.filter((p) => p.name !== 'web')] };
    },
  };
});

const webRow = async () => {
  await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=programs' });
  const table = await screen.findByRole('table', { name: strings['prog.title'] });
  return within(table).findByRole('row', { name: /^web/ });
};
const named = (k: 'prog.start' | 'prog.restart' | 'prog.stop') => new RegExp(`^${strings[k]}$`);
const menuOf = async (row: HTMLElement) => {
  await userEvent.click(within(row).getByRole('button', { name: new RegExp(kitStrings['table.rowActions']) }));
  await screen.findAllByRole('menuitem');
};

describe('computers: Programs tab rows and actions are the shared program model', () => {
  it('each record gives the actions the Programs page gives', async () => {
    const cases: [Wire, string[]][] = [
      [web({ status: 'running', instances: [{ port: 3000, status: 'running', uptime_s: 5 }] }), BOTH],
      [web({ status: 'running', instances: [{ port: 3000, status: 'running', uptime_s: 5 }] }), []],
      [web({ status: 'stopped', enabled: false }), BOTH],
      [web({ status: 'exited', last_result: { final: true, exit_code: 3, ended_at: 1 } }), BOTH],
      [web({ status: 'exited', last_result: { final: true, exit_code: 0, ended_at: 1 } }), BOTH],
      [web({ status: 'fatal' }), BOTH],
      [web({ status: 'fatal', port_range: { start: 8000, end: 8001 }, instances: [{ port: 8000, status: 'fatal' }] }), BOTH],
      [web({ status: 'stopped', states_known: false }), BOTH],
    ];
    for (const [wire, features] of cases) {
      const shared = programModel({ programs: [wire], features })?.rows[0];
      const [mine] = await parse([wire], features);
      expect(mine?.can).toEqual({ start: shared?.can.start, stop: shared?.can.stop, restart: shared?.can.restart });
    }
  });

  it('a disabled stopped program reads Turned off and offers no Start', async () => {
    const [p] = await parse([web({ status: 'stopped', enabled: false })], BOTH);
    expect(p).toMatchObject({ state: 'off', can: { start: false, stop: false, restart: false } });
    shape.web = web({ status: 'stopped', enabled: false });
    const row = await webRow();
    expect(row).toHaveTextContent(strings['prog.state.off']);
    expect(within(row).queryByRole('button', { name: named('prog.start') })).toBeNull();
    await menuOf(row);
    expect(screen.queryByRole('menuitem', { name: named('prog.start') })).toBeNull();
  });

  it('a running program on a daemon without restart offers Stop but no Restart', async () => {
    shape.web = web({ status: 'running', instances: [{ port: 3000, status: 'running', uptime_s: 5 }] });
    shape.features = ['boot_switch'];
    const row = await webRow();
    await menuOf(row);
    expect(screen.getByRole('menuitem', { name: named('prog.stop') })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: named('prog.restart') })).toBeNull();
  });

  it('a final non-zero exit reads Ended, not Stopped, and needs attention', async () => {
    const [p] = await parse([web({ status: 'exited', last_result: { final: true, exit_code: 3, ended_at: 1 } })], BOTH);
    expect(p?.state).toBe('ended');
    shape.web = web({ status: 'exited', last_result: { final: true, exit_code: 3, ended_at: 1 } });
    const row = await webRow();
    expect(row).toHaveTextContent(strings['prog.state.ended']);
    expect(row).not.toHaveTextContent(strings['prog.state.stopped']);
  });

  it('a program stopping reads Stopping, as on the Programs page, and needs no attention', async () => {
    const wire = web({ status: 'stopping', instances: [{ port: 3000, status: 'stopping' }] });
    expect(programModel({ programs: [wire], features: BOTH })?.rows[0]?.state).toBe('stopping');
    const [p] = await parse([wire], BOTH);
    expect(p?.state).toBe('stopping');
    expect(PROGRAM_ATTENTION.has(p?.state ?? '')).toBe(false);
    shape.web = wire;
    const row = await webRow();
    expect(row).toHaveTextContent(strings['prog.state.stopping']);
    expect(row).not.toHaveTextContent(strings['prog.state.restarting']);
  });

  it('a failed plain program offers Start as its one inline fix', async () => {
    shape.web = web({ status: 'fatal' });
    const row = await webRow();
    expect(within(row).getByRole('button', { name: named('prog.start') })).toBeTruthy();
    expect(within(row).queryByRole('button', { name: named('prog.restart') })).toBeNull();
  });

  it('a failed port-range program offers no whole-program Start or Restart, in the row or its menu', async () => {
    shape.web = web({ status: 'fatal', port_range: { start: 8000, end: 8001 }, instances: [{ port: 8000, status: 'fatal' }] });
    const row = await webRow();
    expect(within(row).queryByRole('button', { name: named('prog.restart') })).toBeNull();
    expect(within(row).queryByRole('button', { name: named('prog.start') })).toBeNull();
    await menuOf(row);
    expect(screen.queryByRole('menuitem', { name: named('prog.restart') })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: named('prog.start') })).toBeNull();
  });
});

afterEach(() => {
  shape.web = null;
  shape.features = [...BOTH];
});
