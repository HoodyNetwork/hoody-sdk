// A group header with a `tip` (names people gave: the server a computer runs on, its city) shows it on keyboard focus and
// under a resting pointer, one name a line, and keeps its own name for a screen reader. While the tip is empty nothing
// shows; when the answer comes, the header is the same element and keeps the focus. The header still folds its rows. On a
// phone, where nothing hovers, the names stand as a line under the header (`touchLine`).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createColumnHelper } from '@tanstack/react-table';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellComputer } from '../../shell/context';
import { useServerTips } from '../controls/serverTip';
import { DataTable, type TableGroup } from './DataTable';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));

interface Row { id: string; name: string; computer: string }
const ATLAS = 'a1b2c3d4e5f60718293a4b5c';
const EMBER = 'b1b2c3d4e5f60718293a4b5d';
const ROWS: Row[] = [{ id: 'a', name: 'alpha', computer: ATLAS }, { id: 'b', name: 'bravo', computer: EMBER }];
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];
const atlas: ShellComputer = { id: ATLAS, name: 'atlas', lifecycle: 'running', server: { name: 'مختبر دنفر', city: 'Denver' } };

function Grouped() {
  const tips = useServerTips();
  const groups: TableGroup[] = [{ id: ATLAS, label: 'atlas', ...tips(ATLAS) }, { id: EMBER, label: 'ember', ...tips(EMBER) }];
  return <DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} groupBy={(r) => r.computer} groups={groups} presentation="table" />;
}
const tree = (computers: readonly ShellComputer[], ui: ReactNode = <Grouped />) => (
  <ShellDataProvider value={{ realms: [], realmId: 'all', computers }}>{ui}</ShellDataProvider>
);
const header = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const lines = (tip: HTMLElement) => [...tip.querySelectorAll('bdi')].map((b) => b.textContent);
/** Tab until the header has the focus: React Aria shows a tip at once for what the keyboard reaches. */
const tabTo = async (name: string) => {
  for (let i = 0; i < 12 && document.activeElement !== header(name); i++) await userEvent.tab();
  expect(header(name)).toHaveFocus();
};

/** useMedia's answers: a touch screen (coarse, no hover) or a mouse. */
const touch = (on: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({
  matches: on && (q.includes('coarse') || q.includes('hover: none')), media: q, onchange: null, dispatchEvent: () => false,
  addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined,
}));
const line = (name: string) => header(name).parentElement!.querySelector<HTMLElement>('[data-group-touch-line]');

describe('DataTable group header: the line a phone shows in the tip\'s place', () => {
  afterEach(() => vi.unstubAllGlobals());
  const named: ShellComputer = { ...atlas, server: { name: 'مختبر دنفر', saved: true, host: 'crisp-wren-dee-us', city: 'Denver' } };

  it('names the server and its exact name, each in its own direction, beside the button and not in its name; no line for an unknown server', () => {
    touch(true);
    render(tree([named]));
    expect(line('atlas')).toHaveTextContent('مختبر دنفر · crisp-wren-dee-us');
    expect([...line('atlas')!.querySelectorAll('bdi')].map((b) => b.textContent)).toEqual(['مختبر دنفر', 'crisp-wren-dee-us']);
    expect(header('atlas')).toHaveAccessibleName(/^atlas\s*1$/);
    expect(line('ember')).toBeNull();
  });

  it('is the exact name alone while no name is saved, and none for a computer that is gone', () => {
    touch(true);
    render(tree([{ ...named, server: { name: 'Paid · Denver · 6 vCPU · 16 GB', host: 'crisp-wren-dee-us' } }, { ...named, id: EMBER, name: 'ember', lifecycle: 'gone' }]));
    expect(line('atlas')).toHaveTextContent(/^crisp-wren-dee-us$/);
    expect(line('ember')).toBeNull();
  });

  it('control: with a mouse there is no line, the tip has the names', async () => {
    touch(false);
    render(tree([named]));
    expect(line('atlas')).toBeNull();
    await tabTo('atlas');
    expect(lines(await screen.findByRole('tooltip'))).toEqual(['مختبر دنفر', 'crisp-wren-dee-us', 'Denver']);
  });

  it('is drawn on a narrow header only, on its own row above the group\'s text', () => {
    const css = readFileSync(join(__dirname, 'DataTable.module.css'), 'utf8');
    expect(css).toMatch(/\n\.groupTouchLine \{\s*display: none;/);
    const narrow = css.slice(css.indexOf('@container group-head (width < 600px)'));
    expect(narrow).toMatch(/> \.groupTouchLine \{\s*display: block;\s*grid-area: 2 \/ 1 \/ 3 \/ -1;/);
    expect(narrow).toMatch(/> \.groupTouchLine ~ \.groupText \{\s*grid-area: 3 \/ 1 \/ 4 \/ -1;/);
  });
});

describe('DataTable group header: tip', () => {
  it('keyboard focus shows the server, then its city, as the description; the header is still named by the computer and its count', async () => {
    render(tree([atlas]));
    expect(header('atlas')).not.toHaveAttribute('aria-describedby');
    await tabTo('atlas');
    const tip = await screen.findByRole('tooltip');
    expect(lines(tip)).toEqual(['مختبر دنفر', 'Denver']);
    expect(header('atlas')).toHaveAttribute('aria-describedby', tip.id);
    expect(header('atlas')).toHaveAccessibleName(/^atlas\s*1$/);
  });

  it('a resting pointer shows it, and a press still folds the rows', async () => {
    render(tree([atlas]));
    await userEvent.click(document.body);
    await userEvent.hover(header('atlas'));
    expect(lines(await screen.findByRole('tooltip', {}, { timeout: 3000 }))).toEqual(['مختبر دنفر', 'Denver']);
    expect(screen.getByText('alpha')).toBeInTheDocument();
    await userEvent.click(header('atlas'));
    expect(header('atlas')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('alpha')).toBeNull();
  });

  it('a computer whose server is not known shows none; a later answer finds the same element, still focused', async () => {
    const { rerender } = render(tree([]));
    await tabTo('atlas');
    const before = header('atlas');
    expect(screen.queryByRole('tooltip')).toBeNull();
    rerender(tree([atlas]));
    expect(header('atlas')).toBe(before);
    expect(before).toHaveFocus();
    await tabTo('ember');
    expect(screen.queryByRole('tooltip')).toBeNull();
    await userEvent.tab({ shift: true });
    for (let i = 0; i < 6 && document.activeElement !== before; i++) await userEvent.tab({ shift: true });
    await waitFor(() => expect(before).toHaveFocus());
    expect(lines(await screen.findByRole('tooltip'))).toEqual(['مختبر دنفر', 'Denver']);
  });

  it('control: a group without a tip is the plain header', async () => {
    render(tree([atlas], <DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} groupBy={(r) => r.computer} groups={[{ id: ATLAS, label: 'atlas' }, { id: EMBER, label: 'ember' }]} presentation="table" />));
    await tabTo('atlas');
    expect(screen.queryByRole('tooltip')).toBeNull();
    await userEvent.keyboard('{Enter}');
    expect(header('atlas')).toHaveAttribute('aria-expanded', 'false');
  });
});
