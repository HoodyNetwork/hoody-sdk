// Vitest: the page's questions in a list pane never shrink a fill table to a few rows, and an
// in-text FaqLink is told from its sentence by more than its colour (axe link-in-text-block).
//   - a fill table carries data-fill (a table that sizes to its rows does not);
//   - the questions stand behind the "?" of the list's head, never among the rows, so the table has the whole pane and
//     scrolls itself;
//   - the FaqLink trigger is underlined at rest; the peek's own action link is a standalone link and keeps the nav look.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DataTable } from '../data/DataTable';
import { ListDetailPage } from './ListDetailPage';

interface Row {
  id: string;
  name: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];
const ROWS: Row[] = Array.from({ length: 3 }, (_, i) => ({ id: `r${i}`, name: `row ${i}` }));

async function mount(fill: boolean | undefined) {
  const page = () => <DataTable label="Rows" columns={COLUMNS} data={ROWS} getRowId={(r) => r.id} presentation="table" {...(fill === undefined ? {} : { fill })} />;
  const router = createRouter({ routeTree: createRootRoute({ component: page }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const flat = (src: string, sel: RegExp) => (sel.exec(src)?.[1] ?? '').replace(/\s+/g, ' ').trim();

describe('list pane questions', () => {
  afterEach(cleanup);

  it('a fill table (the default) is marked data-fill; a table that sizes to its rows is not', async () => {
    await mount(undefined);
    expect(document.querySelector('[data-table-frame]')?.hasAttribute('data-fill')).toBe(true);
    cleanup();
    await mount(false);
    expect(document.querySelector('[data-table-frame]')?.hasAttribute('data-fill')).toBe(false);
  });

  it('the questions stand in the head of the list, and a fill table has the pane for itself', async () => {
    const page = () => (
      <ListDetailPage header={{ title: 'Things' }} faq={{ items: [{ id: 'what', q: 'What is it?', a: 'A thing.' }] }} detail={null}
        list={<DataTable label="Rows" columns={COLUMNS} data={ROWS} getRowId={(r) => r.id} presentation="table" />} />
    );
    const router = createRouter({ routeTree: createRootRoute({ component: page }), history: createMemoryHistory({ initialEntries: ['/'] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const body = document.querySelector('.listBody')!;
    expect(document.querySelectorAll('[data-faq-folded="what"]')).toHaveLength(1);
    expect(document.querySelector('[data-head-row] [data-faq-folded="what"]')).not.toBeNull();
    expect(body.querySelector('[data-faq-folded]')).toBeNull();
    expect([...body.children].filter((el) => !(el as HTMLElement).hidden)).toHaveLength(1);
    expect(body.querySelector('[data-table-frame]')).toHaveAttribute('data-fill');
    // The pane itself scrolls whatever does not scroll by itself.
    const css = readFileSync(join(import.meta.dirname, 'ListDetailPage.module.css'), 'utf8');
    expect(flat(css, /\n\.listBody\s*\{([^}]*)\}/)).toContain('overflow: auto;');
  });

  it('the in-text FaqLink is underlined at rest; the peek action link is not given that rule', () => {
    const css = readFileSync(join(import.meta.dirname, 'Faq.module.css'), 'utf8');
    expect(flat(css, /\n\.inText > a\s*\{([^}]*)\}/)).toContain('text-decoration: underline;');
    const tsx = readFileSync(join(import.meta.dirname, 'Faq.tsx'), 'utf8');
    expect(tsx.match(/s\.inText/g)).toHaveLength(1);
  });
});
