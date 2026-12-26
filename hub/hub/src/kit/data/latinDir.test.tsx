// Vitest: on a right-to-left page a value written in Latin letters stands in a box that reads from the left: a table's
// cell, a small table, a name with its mark, a page's title, a value to copy, a setting as written, a typed line. Without
// it "_dmarc" was drawn "dmarc_", "2001:db8::10" as another address, and a narrow box cut the START of a name. Copy
// always gives the value itself. On a left-to-right page none of this is there.
import { createColumnHelper } from '@tanstack/react-table';
import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConvHeader } from '../agent/ConvHeader';
import { PathField } from '../forms/PathField';
import { SettingRow } from '../forms/SettingRow';
import { TextField } from '../forms/fields';
import { installLanguage } from '../lang';
import { PageHeader } from '../layouts/PageHeader';
import { unisolateShown } from '../strings';
import { DataTable } from './DataTable';
import { CopyField } from './Ids';
import { StaticTable } from './StaticTable';
import { CellLines, MarkCell } from './cells';
import { latinDir, valueDir } from './latinDir';

vi.mock('../nav', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useSearchParam: () => [undefined, () => undefined] }));

const arabic = () => installLanguage('ar', {}, ['ar']);
const show = (node: ReactNode) => render(<>{node}</>);
/** The direction the element holding exactly this text (an Arabic page's invisible marks left out) is drawn in: its own
 *  or the nearest one around it. */
const dirOf = (text: string): string | null => screen.getByText((_, n) => n !== null && [...n.childNodes].some((c) => c.nodeType === 3) && unisolateShown(n.textContent ?? '') === text).closest('[dir]:not(html)')?.getAttribute('dir') ?? null;
afterEach(() => installLanguage('en', null, []));

const RECORDS = ['_dmarc', '10 5 5060 sip.example.net', '2001:db8::10', 'v=spf1 include:example.net -all'];
const TXT = 'v=note مرحبا';

interface Row { id: string; path: string; words: string }
const col = createColumnHelper<Row>();
const columns = [col.accessor('path', { header: 'Path', meta: { mono: true } }), col.accessor('words', { header: 'Words' })];
const rows: Row[] = [{ id: 'a', path: '/api/v1/keys/{id}', words: 'الكل' }, { id: 'b', path: '/ملفات', words: 'front Bright Lynx' }];
const Table = () => <DataTable label="Rows" data={rows} columns={columns} getRowId={(r) => r.id} presentation="table" />;

describe('latinDir and valueDir', () => {
  it('Latin text reads from the left on a right-to-left page; a text with a letter of its script keeps the page’s', () => {
    arabic();
    for (const text of [...RECORDS, '.com', '/weather', 'Answers ok.']) expect(latinDir(text), text).toBe('ltr');
    for (const text of ['الكل', TXT, '12', '', undefined, 5]) expect(latinDir(text)).toBeUndefined();
    for (const value of [...RECORDS, '0 2 * * *', '192.0.2.10']) expect(valueDir(value), value).toBe('ltr');
    expect(valueDir(TXT)).toBe('auto');
  });
  it('says nothing on a left-to-right page', () => {
    expect(latinDir('_dmarc')).toBeUndefined();
    expect(valueDir('_dmarc')).toBeUndefined();
  });
});

describe('where a value stands on a right-to-left page', () => {
  it('a table’s cell: a path from its first slash on, words by the page', () => {
    arabic();
    show(<Table />);
    expect(dirOf('/api/v1/keys/{id}')).toBe('ltr');
    expect(dirOf('/ملفات')).toBe('ltr');
    expect(dirOf('front Bright Lynx')).toBe('ltr');
    expect(dirOf('الكل')).toBeNull();
  });
  it('a cell a column draws itself: a text alone, and a name over a second line', () => {
    arabic();
    const own = [
      col.accessor('path', { header: 'Path', cell: (c) => (c.row.id === 'a' ? '_dmarc' : 'الكل') }),
      col.accessor('words', { header: 'Words', cell: (c) => <CellLines>{c.row.id === 'a' ? '_acme' : 'متجر'}<b>{`note ${c.row.id}`}</b></CellLines> }),
    ];
    show(<DataTable label="Rows" data={rows} columns={own} getRowId={(r) => r.id} presentation="table" />);
    expect(dirOf('_dmarc')).toBe('ltr');
    expect(dirOf('_acme')).toBe('ltr');
    expect(dirOf('الكل')).toBeNull();
    expect(dirOf('متجر')).toBeNull();
    expect(dirOf('note a')).toBeNull();
  });
  it('a small table, a name with its mark, a title, a setting as written', () => {
    arabic();
    show(
      <>
        <StaticTable mono label="Records" columns={[{ id: 'n', label: 'Name' }, { id: 'v', label: 'Value' }]} rows={[{ id: '1', cells: ['_dmarc', TXT] }]} />
        <MarkCell>front Bright Lynx</MarkCell>
        <PageHeader title="GET /api/v1/keys/{id}" />
        <SettingRow label="مفعّل" code="@enabled"><span /></SettingRow>
        <ConvHeader size="l" title="Plan the backup job" meta={{ computer: 'borealis', realm: 'Acme', status: 'idle' }} detailsOpen={false} onDetails={() => {}} model={{ spec: 'GPT-5', catalogue: null }} onModel={() => {}} />
      </>,
    );
    expect(dirOf('Plan the backup job')).toBe('ltr');
    expect(dirOf('borealis')).toBe('ltr');
    expect(dirOf('Acme')).toBe('ltr');
    expect(document.querySelector('[class*="modelName"]')).toHaveAttribute('dir', 'ltr');
    const [name, value] = [screen.getByRole('rowheader'), screen.getByRole('cell')];
    expect(name.querySelector('bdi')).toHaveTextContent('_dmarc');
    expect(value.querySelector('bdi')).toHaveAttribute('dir', 'auto');
    expect(value).toHaveTextContent(TXT);
    expect(dirOf('front Bright Lynx')).toBe('ltr');
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('dir', 'ltr');
    expect(dirOf('@enabled')).toBe('ltr');
  });
  it('a value to copy: read from the left, copied as it is, a text in Arabic letters by its first letter', async () => {
    arabic();
    const user = userEvent.setup();
    const wrote = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    show([...RECORDS, TXT].map((v, i) => <CopyField key={v} label={`f${i}`} value={v} published copyName={`copy ${i}`} />));
    for (const v of RECORDS) expect(dirOf(v), v).toBe('ltr');
    expect(dirOf(TXT)).toBe('auto');
    for (const [i, v] of [...RECORDS, TXT].entries()) {
      await user.click(screen.getByRole('button', { name: `copy ${i}` }));
      expect(wrote).toHaveBeenLastCalledWith(v);
    }
  });
  it('a typed line and a typed path', () => {
    arabic();
    show(
      <>
        <TextField label="Record" value="_dmarc" onChange={() => {}} />
        <TextField label="Example" value="" placeholder="shop.example" onChange={() => {}} />
        <TextField label="Words" value="متجر" onChange={() => {}} />
        <PathField label="Folder" rootLabel={null} value="/home/user/candle-shop" onChange={() => {}} read={{ entries: [], dir: null, reading: false, failed: false, want: () => {} }} />
      </>,
    );
    expect(screen.getByRole('textbox', { name: 'Record' })).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('textbox', { name: 'Example' })).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('textbox', { name: 'Words' })).not.toHaveAttribute('dir');
    expect(screen.getByRole('combobox', { name: 'Folder' })).toHaveAttribute('dir', 'ltr');
  });
});

it('a left-to-right page draws a table, a name and a title as before, without an element or a direction of their own', () => {
  show(<><Table /><MarkCell>atlas</MarkCell><PageHeader title="atlas" /></>);
  const table = screen.getByRole('table');
  expect(within(table).getByText('/api/v1/keys/{id}').closest('bdi')).toBeNull();
  expect(screen.getByRole('heading', { level: 1 })).not.toHaveAttribute('dir');
});
