// StaticTable: a real table named by its label; column headers scope col, the first cell of each row a row header
// (scope row); mono cells on request with the headers in the text face; cells break after separators, an overlong run
// anywhere; tokens only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { StaticTable } from './StaticTable';

const css = readFileSync(join(__dirname, 'StaticTable.module.css'), 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(`${sel} {`);
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
};

beforeEach(() => {
  boot();
});

const table = (mono?: boolean) => (
  <StaticTable
    label="Where each agent keeps its skills"
    mono={mono}
    columns={[
      { id: 'agent', label: 'Agent' },
      { id: 'project', label: 'In the project' },
      { id: 'global', label: 'For every project' },
    ]}
    rows={[
      { id: 'a', cells: ['claude-code', '.claude/skills/', '~/.claude/skills/'] },
      { id: 'b', cells: ['codex', '.agents/skills/', '~/.codex/skills/'] },
    ]}
  />
);

describe('StaticTable', () => {
  it('is a table named by its label, with column headers and a row-header column', () => {
    render(table());
    const t = screen.getByRole('table', { name: 'Where each agent keeps its skills' });
    const cols = within(t).getAllByRole('columnheader');
    expect(cols.map((c) => c.textContent)).toEqual(['Agent', 'In the project', 'For every project']);
    for (const c of cols) expect(c).toHaveAttribute('scope', 'col');
    const rowHeads = within(t).getAllByRole('rowheader');
    expect(rowHeads.map((c) => c.textContent)).toEqual(['claude-code', 'codex']);
    for (const c of rowHeads) expect(c).toHaveAttribute('scope', 'row');
    expect(within(t).getAllByRole('cell').map((c) => c.textContent)).toEqual(['.claude/skills/', '~/.claude/skills/', '.agents/skills/', '~/.codex/skills/']);
  });

  it('mono sets the mono face on body cells only', () => {
    const { container, rerender } = render(table());
    const t = container.querySelector('table')!;
    const plain = t.className;
    rerender(table(true));
    expect(t.className).not.toBe(plain);
    expect(rule('.mono tbody th,\n.mono tbody td')).toMatch(/font: var\(--t-mono\);/);
    expect(css).not.toMatch(/\.mono thead/);
  });

  // "anywhere" on every cell made a column's least
  // width one character, so at 390 px a path split inside a word (".agents/sk" / "ills/") while another column kept its
  // paths whole. Cells now break at spaces and after separators; only an overlong run breaks anywhere.
  it('a path breaks after its separators, never inside a word; an overlong run alone may break anywhere', () => {
    const { container } = render(
      <StaticTable
        label="Paths"
        columns={[
          { id: 'a', label: 'Agent' },
          { id: 'p', label: 'Path' },
        ]}
        rows={[
          { id: 'x', cells: ['claude-code', '.agents/skills/'] },
          { id: 'y', cells: ['codex', 'sha256:0f3c9a7e5b2d4c6e8a1f0b9d7c5e3a2f and more'] },
          { id: 'z', cells: [<b key="b">own/node</b>, 'C:\\Users\\me'] },
        ]}
      />,
    );
    const cells = within(container.querySelector('table')!).getAllByRole('cell');
    // Text unchanged, a soft break after each "/" and none inside a word.
    expect(cells[0]!.textContent).toBe('.agents/skills/');
    expect(cells[0]!.innerHTML).toBe('.agents/<wbr>skills/<wbr>');
    // A run past the bound sits in its own break-anywhere span; the short words around it do not.
    const long = cells[1]!.querySelectorAll('span');
    expect(long).toHaveLength(1);
    expect(long[0]!.textContent).toBe('0f3c9a7e5b2d4c6e8a1f0b9d7c5e3a2f');
    expect(long[0]!.className).toMatch(/longRun/);
    expect(cells[1]!.textContent).toBe('sha256:0f3c9a7e5b2d4c6e8a1f0b9d7c5e3a2f and more');
    expect(cells[2]!.innerHTML).toBe('C:<wbr>\\<wbr>Users\\<wbr>me');
    // A non-text cell is left as given.
    expect(within(container.querySelector('table')!).getAllByRole('rowheader')[2]!.innerHTML).toBe('<b>own/node</b>');
  });

  it('a row without values says so in one cell over all the others', () => {
    const { container } = render(
      <StaticTable label="Sites" wideFirst stack columns={[{ id: 'n', label: 'Name' }, { id: 'a', label: 'State' }, { id: 'd', label: 'Disk' }]} rows={[{ id: 'x', cells: ['Shop', 'Running', '40%'] }, { id: 'y', cells: ['Blog'], rest: 'cedar is off' }]} />,
    );
    const [full, short] = [...container.querySelectorAll('tbody tr')];
    expect(full!.querySelectorAll('td')).toHaveLength(2);
    const cells = [...short!.querySelectorAll('td')];
    expect(cells.map((c) => [c.textContent, c.colSpan, c.getAttribute('aria-colspan')])).toEqual([['cedar is off', 2, '2']]);
  });

  // A stacked cell is a grid of its column's name and its value: a value in pieces took several places of that grid.
  it('a stacked cell holds its value in one element, a cell of any other table as before', () => {
    const values = ['10:30', 'sha256:0f3c9a7e5b2d4c6e8a1f0b9d7c5e3a2f and more'];
    const drawn = (stack?: boolean) => {
      const { container, unmount } = render(
        <StaticTable label="Runs" stack={stack} columns={[{ id: 'n', label: 'Run' }, { id: 'a', label: 'At' }, { id: 's', label: 'Sum' }]} rows={[{ id: 'x', cells: ['Backup', ...values] }]} />,
      );
      const cells = [...container.querySelectorAll('td')].map((c) => ({ text: c.textContent, html: c.innerHTML, children: c.childNodes.length, first: c.firstElementChild, name: c.getAttribute('data-label') }));
      unmount();
      return cells;
    };
    const plain = drawn();
    expect(plain.map((c) => c.text)).toEqual(values);
    expect(plain[0]!.html).toBe('10:<wbr>30');
    expect(plain.map((c) => c.name)).toEqual([null, null]);
    const stacked = drawn(true);
    expect(stacked.map((c) => c.children)).toEqual([1, 1]);
    expect(stacked.map((c) => c.first?.tagName)).toEqual(['SPAN', 'SPAN']);
    expect(stacked.map((c) => c.first?.innerHTML)).toEqual(plain.map((c) => c.html));
    expect(stacked.map((c) => c.name)).toEqual(['At', 'Sum']);
  });

  it('the columns share a wide place by their parts, and evenly where one has none', () => {
    const drawn = (parts: (number | undefined)[]) => {
      const { container, unmount } = render(<StaticTable label="Today" wideFirst columns={parts.map((part, i) => ({ id: String(i), label: `C${i}`, part }))} rows={[{ id: 'x', cells: ['11:00', 'Chess club', 'Café'] }]} />);
      const { style } = container.querySelector('table')!;
      unmount();
      return style.getPropertyValue('--parts');
    };
    expect(drawn([4, 14, 7])).toBe('minmax(min-content, 4fr) minmax(min-content, 14fr) minmax(min-content, 7fr)');
    expect(drawn([4, undefined, 7])).toBe('');
  });

  it('today’s row is told to a screen reader', () => {
    const { container } = render(<StaticTable label="Week" columns={[{ id: 'd', label: 'Day' }, { id: 'w', label: 'Who' }]} rows={[{ id: 'a', cells: ['Thu', 'Ada'] }, { id: 'b', cells: ['Fri', 'Ben'], now: true }]} />);
    expect([...container.querySelectorAll('tbody tr')].map((r) => r.getAttribute('aria-current'))).toEqual([null, 'date']);
  });

  it('CSS: cells break by word (columns share the width by content), fill the width, take tokens only', () => {
    expect(rule('.table')).toMatch(/inline-size: 100%;/);
    expect(rule('.table th,\n.table td')).toMatch(/overflow-wrap: break-word;/);
    expect(rule('.table th,\n.table td')).not.toMatch(/anywhere/);
    expect(rule('.longRun')).toMatch(/overflow-wrap: anywhere;/);
    expect(rule('.table thead th')).toMatch(/font: var\(--t-label\);/);
    // No raw lengths or colours: every value is a token, 0 or 100%, or one of these layout words, each by its whole name.
    const LAYOUT = [
      'auto', 'end', 'tabular-nums', 'grid', 'subgrid', 'block', 'contents', 'none', '1 / -1', '2 / -1', 'attr(data-label)', 'static-table / inline-size', 'var(--table-letters, var(--t-small))',
      'var(--parts, minmax(min-content, 1fr) repeat(var(--others), auto))', 'var(--parts, minmax(min-content, 1.4fr) repeat(var(--others), minmax(min-content, 1fr)))', 'minmax(0, auto) minmax(min-content, 1fr)',
    ];
    const values = [...css.matchAll(/:\s*([^;{}]+);/g)].map((m) => m[1]!.trim());
    for (const v of values.filter((x) => !LAYOUT.includes(x))) expect(v).toMatch(/^(var\(--[a-z0-9-]+\)( var\(--[a-z0-9-]+\))*|0( var\(--[a-z0-9-]+\))?|100%|collapse|anywhere|break-word|start|top|inherit|var\(--bw\) solid var\(--hx-line\))$/);
  });
});
