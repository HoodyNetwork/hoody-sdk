// Vitest: DataTable gives the edge cells' extra padding (and the row's lead) to the
// 'fit' columns drawn at the ends, after hidden and dropped columns are gone; the checkbox and actions cells keep their
// edge; and the extra the planner adds is what DataTable.module.css draws: 4 px at the --sp-4 default, the section's
// inset less 12 px in a flush section (read off --dt-first-inset / --dt-actions-end).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { EDGE_PAD, fitWidth } from './DataTableLayout';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  code: string;
  name: string;
  note: string;
  last: string;
}
const data: Row[] = Array.from({ length: 4 }, (_, i) => ({ id: `r${i}`, code: `Code number ${i}`, name: `A fairly long name ${i}`, note: `note ${i}`, last: `${i} min ago` }));
const col = createColumnHelper<Row>();
const NAME = fitWidth(data.map((r) => r.name));
const LAST = fitWidth(data.map((r) => r.last));
const columns = (hideCode: boolean) => [
  col.accessor('code', { header: 'Code', meta: { size: 'fit', defaultHidden: hideCode } }),
  col.accessor('name', { header: 'Name', meta: { size: 'fit', list: 'primary' } }),
  col.accessor('note', { header: 'Note', meta: { size: 'fill' } }),
  col.accessor('last', { header: 'Last', meta: { size: 'fit' } }),
];

type Cb = (entries: { target: Element; contentRect: { width: number } }[]) => void;
const observers: { cb: Cb; el?: Element }[] = [];
beforeEach(() => {
  observers.length = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: Cb; el?: Element };
    constructor(cb: Cb) {
      this.o = { cb };
      observers.push(this.o);
    }
    observe(el: Element) {
      this.o.el = el;
    }
    unobserve() {}
    disconnect() {
      this.o.el = undefined;
    }
  };
});
afterEach(() => cleanup());

function width(w: number) {
  act(() => {
    for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]);
  });
}
/** A data column's planned px width, by its header: the colgroup has one col per header cell, the checkbox's and the
 *  actions' included, in the same order. */
function widthOf(head: string): number {
  const heads = [...document.querySelectorAll('thead tr:last-child th')].map((th) => th.textContent?.trim() ?? '');
  const colEls = [...document.querySelectorAll('colgroup col')];
  expect(colEls.length, 'one col per header cell').toBe(heads.length);
  const at = heads.findIndex((h) => h.startsWith(head));
  expect(at, `a ${head} column`).toBeGreaterThanOrEqual(0);
  return Number.parseFloat((colEls[at] as HTMLElement).style.width);
}

describe('DataTable: the edge cells\' padding goes to the fit columns drawn at the ends', () => {
  it('the cells the planner budgets for: the first cell --dt-first-inset (--sp-4) at the start, the last --actions-pad-end (--dt-actions-end, --sp-4; never less than --sp-1) at the end', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'DataTable.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (sel: RegExp) => {
      const m = sel.exec(css);
      expect(m, `${sel} in DataTable.module.css`).not.toBeNull();
      return m![1]!;
    };
    expect(rule(/\.tr > td:first-child \{([^}]*)\}/)).toMatch(/padding-inline-start:\s*var\(--dt-first-inset, var\(--sp-4\)\)/); // 16 px, or the section head's inset in a flush table
    expect(rule(/\.tr > td:last-child \{([^}]*)\}/)).toMatch(/padding-inline-end:\s*var\(--actions-pad-end\)/);
    expect(rule(/\.table \{([^}]*)\}/)).toMatch(/--actions-pad-end:\s*max\(var\(--sp-1\), var\(--dt-actions-end, var\(--sp-4\)\)\)/);
  });

  // The planner reads --dt-first-inset / --dt-actions-end off the table's computed style (edgePadOf). These tests feed
  // it the values the kit really sets: what `.flush` (Layouts.module.css) resolves to through --pad-card (tokens.css),
  // and prove it follows the variable: a different inset moves the budget with it.
  const kitCss = (file: string) => readFileSync(path.join(import.meta.dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  /** The declarations of `.flush` with --pad-card replaced by the first (desktop) value tokens.css gives it. */
  function flushDecls(): Record<string, string> {
    const tokens = kitCss('../tokens.css');
    expect(tokens).toMatch(/--pad-card:\s*var\(--pad-surface\);/);
    expect(tokens).toMatch(/--pad-surface:\s*var\(--sp-4\);/);
    const padCard = /--sp-4:\s*(\d+)px;/.exec(tokens)?.[1];
    expect(padCard, '--pad-card in tokens.css').toBeDefined();
    const body = /(?:^|\})\s*\.flush\s*\{([^}]*)\}/.exec(kitCss('../layouts/Layouts.module.css'))?.[1];
    expect(body, '.flush in Layouts.module.css').toBeDefined();
    const out: Record<string, string> = {};
    for (const m of body!.matchAll(/(--dt-[a-z-]+)\s*:\s*var\(--pad-card\)\s*;/g)) out[m[1]!] = `${padCard}px`;
    return out;
  }
  function host(decls: Record<string, string>): string {
    const name = `hostInset${Object.keys(document.head.querySelectorAll('style')).length}`;
    const st = document.createElement('style');
    st.textContent = `.${name} { ${Object.entries(decls).map(([k, v]) => `${k}: ${v};`).join(' ')} }`;
    document.head.appendChild(st);
    return name;
  }

  it('in a flush section (what .flush sets) the first and last fit columns budget the section\'s inset', () => {
    const decls = flushDecls();
    const first = Number.parseFloat(decls['--dt-first-inset'] ?? '');
    const end = Number.parseFloat(decls['--dt-actions-end'] ?? '');
    expect(first, '.flush sets --dt-first-inset').toBe(16);
    expect(end, '.flush sets --dt-actions-end').toBe(16);
    render(<div data-flush=""><DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} className={host(decls)} /></div>);
    width(1400);
    // The fit measure allows 12 px a side; the cell pads the inset.
    expect(widthOf('Name'), 'Name, drawn first').toBe(NAME + first - 12);
    expect(widthOf('Last'), 'Last, drawn last').toBe(LAST + end - 12);
  });

  it('the budget follows the variable: another inset moves it, and unset is the 16 px default', () => {
    render(<div data-flush=""><DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} className={host({ '--dt-first-inset': '26px', '--dt-actions-end': '14px' })} /></div>);
    width(1400);
    expect(widthOf('Name')).toBe(NAME + 14);
    expect(widthOf('Last')).toBe(LAST + 2);
    cleanup();
    render(<DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} />);
    width(1400);
    expect(widthOf('Name')).toBe(NAME + EDGE_PAD);
  });

  it('every edge the rows and their headings draw reads the same two variables: group rows and headings, notes, stacked toolbar, list cells, footer, skeleton rows', () => {
    const css = kitCss('DataTable.module.css');
    const decl = (sel: string): string => {
      const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`).exec(css);
      expect(m, `${sel} in DataTable.module.css`).not.toBeNull();
      return m![1]!;
    };
    for (const sel of ['.groupRow > td', '.groupRow.groupRowStacked > td']) {
      expect(decl(sel), sel).toMatch(/padding:[^;]*var\(--actions-pad-end\)[^;]*var\(--dt-first-inset, var\(--sp-4\)\)/);
    }
    expect(decl('.groupNoteRow > td')).toMatch(/var\(--dt-first-inset, var\(--sp-4\)\)[^;]*var\(--actions-pad-end\)/);
    expect(decl('.tr > .td.groupIndent:first-child,\n.tr > .listCell.groupIndent')).toMatch(/var\(--dt-first-inset, var\(--sp-4\)\) \+ var\(--group-indent\)/);
    expect(decl('.groupRow.groupRowChild > td')).toMatch(/var\(--dt-first-inset, var\(--sp-4\)\)/);
    expect(decl('.tr > .td.groupIndent.groupIndent2:first-child,\n.tr > .listCell.groupIndent.groupIndent2')).toMatch(/var\(--dt-first-inset, var\(--sp-4\)\) \+ 2 \* var\(--group-indent\)/);
    expect(decl('.toolbar.toolbarStacked')).toMatch(/var\(--dt-toolbar-inset, var\(--sp-4\)\) var\(--dt-toolbar-end, var\(--sp-4\)\)/);
    expect(decl('.listCell')).toMatch(/var\(--dt-first-inset, var\(--sp-4\)\)/);
    const skeleton = /\.sk_table \.skRow \{([^}]*)\}/.exec(kitCss('../states/States.module.css'))?.[1];
    expect(skeleton, '.sk_table .skRow').toMatch(/padding-inline:\s*var\(--dt-first-inset, var\(--sp-4\)\) var\(--dt-actions-end, var\(--sp-4\)\)/);
  });

  it('with the first column hidden, the next fit column is drawn first and takes the start pad; the last takes the end pad', () => {
    render(<DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} />);
    width(1400);
    expect(widthOf('Name'), 'Name, drawn first: its words and the first cell\'s 4 px').toBe(NAME + EDGE_PAD);
    expect(widthOf('Last'), 'Last, drawn last: its words and the last cell\'s 4 px').toBe(LAST + EDGE_PAD);
  });

  it('with the first column shown, it takes the start pad and the next column none', () => {
    render(<DataTable label="Things" data={data} columns={columns(false)} getRowId={(r) => r.id} />);
    width(1400);
    expect(widthOf('Code')).toBe(fitWidth(data.map((r) => r.code)) + EDGE_PAD);
    expect(widthOf('Name')).toBe(NAME);
  });

  it('a stacked table whose first column is hidden: the row\'s lead (the group indent, 24 px past the first cell\'s 16) goes to the column drawn first', () => {
    render(
      <DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} groupBy={() => 'g'} groups={[{ id: 'g', label: 'Group' }]} groupHeader="stacked" />,
    );
    width(1400);
    // .groupIndent pads the cell 40 px at the start: the first cell's 16 (12 + EDGE_PAD) and --group-indent (24) more.
    expect(widthOf('Name'), 'Name: its words, the first cell\'s 4 px and the group indent').toBe(NAME + EDGE_PAD + 24);
  });

  it('an inline grouped table: the same 24 px indent goes to the column drawn first', () => {
    render(<DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} groupBy={() => 'g'} groups={[{ id: 'g', label: 'Group' }]} />);
    width(1400);
    expect(widthOf('Name'), 'Name: its words, the first cell\'s 4 px and the group indent').toBe(NAME + EDGE_PAD + 24);
  });

  it('a stacked table with a checkbox: the indent is 24 px past the cell\'s 12, and no start pad', () => {
    render(
      <DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} selectable groupBy={() => 'g'} groups={[{ id: 'g', label: 'Group' }]} groupHeader="stacked" />,
    );
    width(1400);
    expect(widthOf('Name'), 'Name: its words and the group indent').toBe(NAME + 24);
  });

  it('an expandable table: the row chevron (20 px and the 4 px gap) goes to the column drawn first', () => {
    render(<DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} renderExpanded={(r) => r.note} />);
    width(1400);
    expect(widthOf('Name'), 'Name: its words, the first cell\'s 4 px and the chevron').toBe(NAME + EDGE_PAD + 24);
  });

  it('the actions cell keeps the end: the last data column takes no end pad', () => {
    render(<DataTable label="Things" data={data} columns={columns(true)} getRowId={(r) => r.id} actions={() => [{ id: 'open', label: 'Open', onAction: () => undefined }]} />);
    width(1400);
    expect(widthOf('Last')).toBe(LAST);
    expect(widthOf('Name')).toBe(NAME + EDGE_PAD);
  });
});
