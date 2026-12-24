// Two tables drawn at one place (Email > Forwarding: rules, then addresses): density, columns and folded groups all
// follow `storageKey`, at once and again after a reload, and opening or switching writes nothing.
import { createColumnHelper } from '@tanstack/react-table';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

type Row = { id: string; name: string; mode: string; sent: string; kind: string };
const col = createColumnHelper<Row>();
const COLUMNS = {
  rules: [col.accessor('name', { header: 'Name', meta: { pinned: true } }), col.accessor('mode', { header: 'How', meta: { priority: 2 } })],
  dests: [col.accessor('name', { header: 'Name', meta: { pinned: true } }), col.accessor('sent', { header: 'Sent', meta: { priority: 2 } })],
};
const ROWS: Row[] = [{ id: 'a', name: 'alpha', mode: 'copy', sent: 'today', kind: 'g1' }, { id: 'b', name: 'beta', mode: 'move', sent: 'never', kind: 'g2' }];
const GROUPS = [{ id: 'g1', label: 'First' }, { id: 'g2', label: 'Second' }];
const KEY = (k: string) => `hub.v3.table.${k}`;

const Place = ({ at }: { at: 'rules' | 'dests' }) => (
  <DataTable label="Things" data={ROWS} columns={COLUMNS[at]} getRowId={(r) => r.id} storageKey={at} presentation="table" groupBy={(r) => r.kind} groups={GROUPS} />
);
const density = () => document.querySelector('[data-density]')?.getAttribute('data-density');
const has = (text: string) => screen.queryByText(text) !== null;
/** What the person sees of the three remembered things. */
const seen = (at: 'rules' | 'dests') => ({ density: density(), column: has(at === 'rules' ? 'How' : 'Sent'), first: has('alpha'), second: has('beta') });
const stored = () => JSON.stringify([localStorage.getItem(KEY('rules')), localStorage.getItem(KEY('dests'))]);

async function pick(name: string, role: 'menuitem' | 'menuitemcheckbox' = 'menuitem') {
  await userEvent.click(screen.getByRole('button', { name: 'View options' }));
  await userEvent.click(within(await screen.findByRole('menu', { name: 'View options' })).getByRole(role, { name }));
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const RULES = { density: 'compact', column: false, first: false, second: true };
const DESTS = { density: 'normal', column: true, first: true, second: false };
function seed() {
  localStorage.setItem(KEY('rules'), JSON.stringify({ density: 'compact', hidden: ['mode'], collapsed: ['g1'] }));
  localStorage.setItem(KEY('dests'), JSON.stringify({ density: 'normal', collapsed: ['g2'] }));
}

describe('two tables at one place', () => {
  it('each draws its own density, columns and groups, there and back, and switching writes nothing', () => {
    seed();
    const before = stored();
    const view = render(<Place at="rules" />);
    expect(seen('rules')).toEqual(RULES);
    view.rerender(<Place at="dests" />);
    expect(seen('dests')).toEqual(DESTS);
    view.rerender(<Place at="rules" />);
    expect(seen('rules')).toEqual(RULES);
    expect(stored()).toBe(before);
  });

  it('a choice made on one stays on that one, now and after a reload', async () => {
    seed();
    const rules = localStorage.getItem(KEY('rules'));
    const view = render(<Place at="dests" />);
    await pick('Compact');
    await pick('Sent', 'menuitemcheckbox');
    await userEvent.keyboard('{Escape}');
    expect(seen('dests')).toEqual({ ...DESTS, density: 'compact', column: false });
    localStorage.setItem(KEY('rules'), JSON.stringify({ density: 'normal', collapsed: ['g1'] }));
    view.rerender(<Place at="rules" />);
    expect(seen('rules')).toEqual({ ...RULES, density: 'normal', column: true });
    view.rerender(<Place at="dests" />);
    expect(seen('dests')).toEqual({ ...DESTS, density: 'compact', column: false });
    cleanup();
    render(<Place at="dests" />);
    expect(seen('dests')).toEqual({ ...DESTS, density: 'compact', column: false });
    expect(rules).not.toBeNull();
  });
});
