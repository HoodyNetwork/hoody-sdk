// The Ports table's per-port buttons are the same buttons across a render of the page: the page hands Detail new
// press and Logs handlers on every render of its own, and a keyboard user on a
// port's inline Restart keeps their place (the kit table renders every function cell through one stable host). The
// buttons still follow the live state: a held press turns those same buttons off. A press reaches the handler the page
// holds now, with the row it holds now, and acts on that one port only (range false: never the whole range).
import { describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, queryClient, type Target } from '@core';
import { render, screen, userEvent, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- a test harness (fixture core render, query provider), not page code
import { QueryClientProvider } from '@tanstack/react-query';
import type * as Nav from '@kit/nav';
import type { ReactElement } from 'react';
import type { Row as ProgramRow } from '../logic';
import { Detail, type DetailProps } from './Detail';
import type { Op } from './ops';
import strings from '../strings.en.json';

// The table's URL state needs a router this harness does not mount; the parts table reads none of it.
vi.mock('@kit/nav', async (orig) => ({ ...(await orig<typeof Nav>()), useSearchParam: () => [undefined, () => undefined], useGo: () => () => undefined }));

const can = { start: true, stop: true, restart: true, boot: false, portStart: false };
const partCan = { start: false, stop: true, restart: true };
const row: ProgramRow = {
  key: 'prog:2', id: '2', scope: 'yours', name: 'api', kit: null, state: 'running', exitCode: null, enabled: true, lazy: false, boot: true, policy: null,
  up: 60, port: null, range: { start: 8000, end: 8001 } as ProgramRow['range'], partsUp: 2, stop: null, ends: null, known: true, attention: false, bucket: 0, can,
  parts: [
    { port: 8000, state: 'running', up: 60, can: partCan },
    { port: 8001, state: 'running', up: 60, can: partCan },
  ],
};
const held: Op = { act: 'restart', target: {} as Target, port: null, status: 'working', press: {} as Op['press'] };

function props(over: Partial<DetailProps> = {}): DetailProps {
  return { row, op: undefined, confirm: null, onAct: vi.fn(), onConfirm: () => {}, onCancelConfirm: () => {}, onCheck: () => {}, onDismiss: async () => false, onLogs: vi.fn(), ...over };
}
const wrap = (p: DetailProps): ReactElement => (
  <QueryClientProvider client={queryClient}>
    <Detail {...p} />
  </QueryClientProvider>
);
const rowOfPort = (port: number) => within(screen.getByRole('list', { name: 'Ports of api' })).getAllByRole('listitem').find((r) => r.getAttribute('data-hub-item') === String(port)) as HTMLElement;
const portTrigger = (port = 8000) => within(rowOfPort(port)).getByRole('button', { name: 'More actions' });
/** A port row's ⋯ menu items, opened here. */
async function menuOf(port: number): Promise<HTMLElement> {
  await userEvent.click(portTrigger(port));
  return screen.findByRole('menu');
}

describe('the Ports list keeps its per-port controls across a render of the page', () => {
  it('new press and Logs handlers with the same row: the same port menu button, still focused, pressing reaches the new handler', async () => {
    bootFixtureCore();
    queryClient.clear();
    const first = props();
    const { rerender } = render(wrap(first));
    const before = portTrigger(8000);
    before.focus();
    expect(before).toHaveFocus();
    const next = props();
    rerender(wrap(next));
    expect(portTrigger(8000)).toBe(before);
    expect(portTrigger(8000)).toHaveFocus();
    await userEvent.click(within(await menuOf(8000)).getByRole('menuitem', { name: 'Restart port 8000 of api' }));
    expect(next.onAct).toHaveBeenCalledTimes(1);
    expect(next.onAct).toHaveBeenCalledWith(row, 'restart', { port: 8000, range: false });
    expect(first.onAct).not.toHaveBeenCalled();
  });

  it('a held press: the port menu actions turn off with the reason, and back on when it ends', async () => {
    bootFixtureCore();
    queryClient.clear();
    // The same handlers throughout: only the hold changes, so nothing else can carry it to the actions.
    const base = props();
    const { rerender } = render(wrap(base));
    const menuBefore = await menuOf(8000);
    expect(within(menuBefore).getByRole('menuitem', { name: 'Restart port 8000 of api' })).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    rerender(wrap({ ...base, op: held }));
    const menuHeld = await menuOf(8000);
    const restartItem = within(menuHeld).getByRole('menuitem', { name: 'Restart port 8000 of api' });
    expect(restartItem).toHaveAttribute('aria-disabled', 'true');
    expect(restartItem).toHaveAccessibleDescription(expect.stringContaining(strings['ports.held']));
    await userEvent.click(restartItem).catch(() => undefined);
    expect(base.onAct).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    rerender(wrap(base));
    const menuAfter = await menuOf(8000);
    const restartAfter = within(menuAfter).getByRole('menuitem', { name: 'Restart port 8000 of api' });
    expect(restartAfter).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(restartAfter);
    expect(base.onAct).toHaveBeenCalledWith(row, 'restart', { port: 8000, range: false });
  });

  it('a refetch that builds a new row and parts with only an uptime changed keeps the same menu button, and a press carries the new row', async () => {
    bootFixtureCore();
    queryClient.clear();
    const first = props();
    const { rerender } = render(wrap(first));
    const before = portTrigger(8000);
    const refetched: ProgramRow = { ...row, up: 120, parts: row.parts.map((p) => ({ ...p, up: 120, can: { ...p.can } })), can: { ...row.can } };
    expect(refetched.parts[0]).not.toBe(row.parts[0]);
    rerender(wrap({ ...first, row: refetched }));
    expect(portTrigger(8000)).toBe(before);
    await userEvent.click(within(await menuOf(8000)).getByRole('menuitem', { name: 'Restart port 8000 of api' }));
    expect(first.onAct).toHaveBeenCalledWith(refetched, 'restart', { port: 8000, range: false });
    // What a port can do is shown: a part that can only start now offers Start in its menu, and no Restart.
    rerender(wrap({ ...first, row: { ...refetched, parts: [{ ...refetched.parts[0]!, state: 'stopped', can: { start: true, stop: false, restart: false } }, refetched.parts[1]!] } }));
    const stoppedMenu = await menuOf(8000);
    expect(within(stoppedMenu).queryByRole('menuitem', { name: 'Restart port 8000 of api' })).toBeNull();
    expect(within(stoppedMenu).getByRole('menuitem', { name: 'Start port 8000 of api' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('Stop and Logs in a port row menu reach the current handlers with the current row, one port only', async () => {
    bootFixtureCore();
    queryClient.clear();
    const first = props();
    const { rerender } = render(wrap(first));
    const next = props();
    const refetched: ProgramRow = { ...row, parts: row.parts.map((p) => ({ ...p })) };
    rerender(wrap({ ...next, row: refetched }));
    await userEvent.click(within(await menuOf(8001)).getByRole('menuitem', { name: 'Logs of port 8001 of api' }));
    expect(next.onLogs).toHaveBeenCalledTimes(1);
    // The very row the page holds now (a deep-equal copy of the old one would pass toHaveBeenCalledWith).
    expect(vi.mocked(next.onLogs!).mock.calls[0]![0]).toBe(refetched);
    expect(vi.mocked(next.onLogs!).mock.calls[0]![1]).toBe(8001);
    expect(first.onLogs).not.toHaveBeenCalled();
    await userEvent.click(within(await menuOf(8000)).getByRole('menuitem', { name: 'Stop port 8000 of api' }));
    expect(next.onAct).toHaveBeenCalledWith(refetched, 'stop', { port: 8000, range: false });
    rerender(wrap({ ...next, row: refetched, onLogs: undefined }));
    expect(within(await menuOf(8001)).queryByRole('menuitem', { name: 'Logs of port 8001 of api' })).toBeNull();
  });
});
