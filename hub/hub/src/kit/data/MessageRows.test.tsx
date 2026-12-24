// Vitest: the one row of every message list (Email, Notifications, Support, Logs) and its "Mark all read": a dot and a
// bold title while unread, the dot's empty place once read, no place at all in a list without read states, and the row
// the person opened back on its place.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
import { keepOpened } from './keepOpened';
import { MarkAllRead, MessageLine, MessageLineFit, MessageRowBody } from './MessageRows';
import strings from './MessageRows.strings.en.json';
import { messageColumns } from './messageColumns';

// The table reads its page number from the address; there is no router here.
vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));

afterEach(cleanup);

interface Row {
  id: string;
  title: string;
  read: boolean;
}
const ROWS: Row[] = [
  { id: 'a', title: 'Server rental expiring', read: false },
  { id: 'b', title: 'Payment received', read: true },
];
const labels = { mark: 'Kind', title: 'Title', line: 'Message', when: 'When' };
const base = { labels, title: (r: Row) => r.title, line: (r: Row) => `About ${r.id}`, when: () => '2 h', whenValue: () => 1 };

describe('a message row', () => {
  it('unread: the dot with its word and a bold title; read: the empty place and a quiet title; the open one reads in ink', () => {
    const { rerender } = render(<DataTable<Row> label="Messages" data={ROWS} getRowId={(r) => r.id} presentation="list" columns={messageColumns<Row>({ ...base, unread: (r) => !r.read, marks: () => [<em key="m">Warning</em>] })} />);
    const [first, second] = Array.from(document.querySelectorAll<HTMLElement>('tr[data-row-id]')) as [HTMLElement, HTMLElement];
    expect(within(first).getByText('Unread')).toBeInTheDocument();
    expect(first.querySelector('[data-message-title]')).toHaveAttribute('data-message-title', 'unread');
    expect(within(second).queryByText('Unread')).toBeNull();
    expect(second.querySelector('[data-message-lead="dot"]')).not.toBeNull();
    expect(second.querySelector('[data-message-title]')).toHaveAttribute('data-message-title', 'read');
    // The marks follow the title and are said once; the second line is its words alone.
    expect(within(first).getAllByText('Warning')).toHaveLength(1);
    expect(within(first).getByText('About a')).toBeInTheDocument();
    const quiet = second.querySelector('[data-message-title]')?.className;
    rerender(<DataTable<Row> label="Messages" data={ROWS} getRowId={(r) => r.id} presentation="list" columns={messageColumns<Row>({ ...base, unread: (r) => !r.read, open: (r) => r.id === 'b' })} />);
    expect(document.querySelectorAll('[data-message-title]')[1]?.className).not.toBe(quiet);
  });

  it('whenAtMenu: the time stands in its own column right before the menu, after the row’s word button, and alone at the edge without a menu; whenMiddle: in the row’s middle before the menu; without either, in a narrow list and beside an open message it stays on line 1', () => {
    const word = { id: 'open', label: 'Open', inline: true, onAction: () => undefined };
    const more = { id: 'del', label: 'Delete', onAction: () => undefined };
    const list = (width?: number, acts = true, place: 'whenAtMenu' | 'whenMiddle' | 'line 1' = 'whenAtMenu', pane = false, beside = false) => {
      const seen: Array<(w: number) => void> = [];
      const real = globalThis.ResizeObserver;
      globalThis.ResizeObserver = class {
        constructor(cb: ResizeObserverCallback) { seen.push((w) => cb([{ contentRect: { width: w } } as ResizeObserverEntry], this as never)); }
        observe() {}
        unobserve() {}
        disconnect() {}
      } as never;
      try {
        render(<DataTable<Row> label="Messages" data={ROWS} getRowId={(r) => r.id} presentation="list" menuRoom railLayout={pane ? { standalone: true } : undefined} columns={messageColumns<Row>({ ...base, unread: (r) => !r.read, beside, [place]: true })} actions={acts ? (r) => (r.id === 'a' ? [word, more] : [more]) : undefined} />);
      } finally { globalThis.ResizeObserver = real; }
      if (width !== undefined) act(() => { for (const f of seen) f(width); });
      return Array.from(document.querySelectorAll<HTMLElement>('tr[data-row-id]'));
    };
    for (const row of list()) {
      const at = row.querySelector<HTMLElement>('[data-list-at-menu]')!;
      expect(at).toHaveTextContent('2 h');
      expect(at.nextElementSibling).toHaveAttribute('data-row-menu');
      expect(within(row).getAllByText('2 h')).toHaveLength(1);
    }
    expect(screen.getByRole('button', { name: 'Open' }).closest('[data-row-actions]')!.nextElementSibling).toHaveAttribute('data-list-at-menu');
    cleanup();
    for (const row of list(undefined, false)) expect(row.querySelector('[data-list-at-menu]:only-child')).toHaveTextContent('2 h');
    cleanup();
    for (const row of list(390)) {
      expect(row.querySelector('[data-list-at-menu]')).toBeNull();
      expect(row.querySelector('[data-list-one-line]')).not.toBeNull();
      expect(within(row).getAllByText('2 h')).toHaveLength(1);
    }
    cleanup();
    // whenMiddle: a column of its own too, first of the row's end and in the row's middle, as the mark is.
    for (const row of list(undefined, true, 'whenMiddle')) {
      expect(row.querySelector('[data-list-at-menu], [data-list-one-line]')).toBeNull();
      const middle = row.querySelector<HTMLElement>('[data-list-middle]')!;
      expect(middle).toHaveTextContent('2 h');
      expect(middle.previousElementSibling).toBeNull();
      expect(middle.nextElementSibling).toHaveAttribute('data-row-actions');
      expect(within(row).getAllByText('2 h')).toHaveLength(1);
    }
    cleanup();
    for (const row of list(undefined, false, 'whenMiddle')) expect(row.querySelector('[data-list-middle]:only-child')).toHaveTextContent('2 h');
    cleanup();
    for (const row of list(390, true, 'whenMiddle')) {
      expect(row.querySelector('[data-list-middle], [data-list-one-line]')).toBeNull();
      expect(within(row).getAllByText('2 h')).toHaveLength(1);
    }
    cleanup();
    // The list of a page with a pane, alone on a tablet: the middle too, between the words and the menu.
    for (const row of list(670, true, 'whenMiddle', true)) {
      const middle = row.querySelector<HTMLElement>('[data-list-middle]')!;
      expect(middle).toHaveTextContent('2 h');
      expect(middle.nextElementSibling?.querySelector('[data-row-menu]')).not.toBeNull();
      expect(within(row).getAllByText('2 h')).toHaveLength(1);
    }
    cleanup();
    for (const row of list(390, true, 'whenMiddle', true)) {
      expect(row.querySelector('[data-list-middle]')).toBeNull();
      expect(within(row).getAllByText('2 h')).toHaveLength(1);
    }
    // The same list without a menu (Support): the time alone at the row's end. Beside an open message: never in the middle.
    cleanup();
    for (const row of list(670, false, 'whenMiddle', true)) expect(row.querySelector('[data-list-middle]:last-child')).toHaveTextContent('2 h');
    cleanup();
    for (const row of list(670, true, 'whenMiddle', true, true)) {
      expect(row.querySelector('[data-list-middle]')).toBeNull();
      expect(within(row).getAllByText('2 h')).toHaveLength(1);
    }
    // Neither: at the end of the title's line at every width, in a pane's list too.
    for (const pane of [false, true]) {
      cleanup();
      for (const row of list(undefined, true, 'line 1', pane)) {
        expect(row.querySelector('[data-list-middle], [data-list-at-menu], [data-list-one-line]')).toBeNull();
        expect(within(row).getAllByText('2 h')).toHaveLength(1);
      }
    }
  });

  it('beside an open message: the title may be cut at its own end, and so may the sender’s name, never the address', () => {
    const line = () => <MessageLineFit gives="Acme client" keeps="<billing@acme.test>" rest="Hello" />;
    render(<DataTable<Row> label="Messages" data={ROWS} getRowId={(r) => r.id} presentation="list" columns={messageColumns<Row>({ ...base, beside: true, line })} />);
    const title = screen.getByText('Payment received');
    expect(title).toHaveAttribute('data-message-title');
    expect(title).toHaveAttribute('dir', 'auto');
    expect(title.closest('[data-meta-wraps]')).toBeNull();
    const css = readFileSync(join(__dirname, 'MessageRows.module.css'), 'utf8');
    expect(css).toMatch(/\.gives,\s*\.restWords \{[^}]*text-overflow: ellipsis/);
    expect(css).toMatch(/line-rest \(width < 64px\) \{\s*\.restWords \{\s*display: none;/);
    // The rest counts nothing for the line's own width, so the table gives such a line all of the row's.
    expect(title.closest('tr')!.querySelector('[data-meta-wraps] [data-message-fit]')).not.toBeNull();
    expect(readFileSync(join(__dirname, 'DataTable.module.css'), 'utf8')).toMatch(/\[data-meta-wraps\]:has\(> \.listValue \[data-message-fit\]\) \{\s*flex-grow: 1;/);
    expect(css).toMatch(/\.gives \{\s*flex: 0 1000000 auto;/);
    expect(css).toMatch(/\.keeps \{\s*flex: 0 1 auto;\s*min-inline-size: 0;\s*\}/);
    const row = title.closest('tr')!;
    expect(row.textContent).toContain('Acme client <billing@acme.test> Hello');
    expect(within(row).getByText('Acme client')).toHaveAttribute('dir', 'auto');
  });

  it('beside an open message a time ends the line, whole or not drawn, and stays in the words a screen reader hears', () => {
    const { container } = render(<MessageLineFit keeps="Waiting for support" ends="2 months ago" />);
    expect(container.textContent).toBe('Waiting for support 2 months ago');
    const css = readFileSync(join(__dirname, 'MessageRows.module.css'), 'utf8');
    expect(css).toMatch(/\.ends \{[^}]*flex-wrap: wrap;[^}]*block-size: 1lh;[^}]*overflow: hidden;/);
    expect(css).toMatch(/\.endsWords \{\s*flex: none;\s*white-space: nowrap;/);
  });

  it('a second line in the other direction than the page’s stands at the page’s start edge', () => {
    const line = (words: string) => {
      cleanup();
      render(<MessageRowBody title="t" line={words} />);
      const el = screen.getByText(words);
      return { dir: el.getAttribute('dir'), against: el.className.includes('against') };
    };
    expect(line('12: atlas stopped')).toEqual({ dir: 'ltr', against: false });
    expect(line('12: توقف الجهاز atlas')).toEqual({ dir: 'rtl', against: true });
    expect(line('12:30')).toEqual({ dir: null, against: false });
    // Parts that end in a cut text (an email's sender, then its preview): the line goes by the preview, not by the name.
    const parts = (preview?: string) => {
      cleanup();
      const { container } = render(<MessageLine endsIn={preview}><bdi>سارة</bdi>: <bdi>{preview}</bdi></MessageLine>);
      return container.firstElementChild!.getAttribute('dir');
    };
    expect([parts('Here is the update'), parts('هذا هو التحديث'), parts()]).toEqual(['ltr', 'rtl', null]);
    // Each row of such a list says whether its line ends in a text to cut or is the sender alone (whenmiddle.spec.ts sees
    // that no sender is cut); beside an open message, and in a list that names no such text, no row says it.
    const ends = (more: object) => {
      cleanup();
      render(<DataTable<Row> label="Messages" data={ROWS} getRowId={(r) => r.id} presentation="list" columns={messageColumns<Row>({ ...base, ...more })} />);
      return Array.from(document.querySelectorAll('[data-line-ends-in]'), (el) => el.getAttribute('data-line-ends-in'));
    };
    const lineEndsIn = (r: Row) => (r.id === ROWS[0]!.id ? 'Hello' : undefined);
    expect(ends({ lineEndsIn })).toEqual(ROWS.map((_, i) => (i === 0 ? 'text' : 'nothing')));
    expect([ends({ lineEndsIn, beside: true }), ends({})]).toEqual([[], []]);
    // No `:dir()` here: the build turns it into a language rule.
    expect(readFileSync(join(__dirname, 'MessageRows.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).not.toContain(':dir(');
  });

  it('a list without read states (Logs) draws no dot and keeps no place for one', () => {
    render(
      <MessageRowBody title="GET /health" line="files, 12 ms" when="now">
        <span>icon</span>
      </MessageRowBody>,
    );
    expect(document.querySelector('[data-message-lead]')).toHaveAttribute('data-message-lead', 'plain');
    expect(document.querySelector('[data-message-title]')).toHaveAttribute('data-message-title', 'plain');
    expect(screen.queryByText('Unread')).toBeNull();
  });

  it('a second line in parts gets a dot between each two, and the time keeps its exact words', () => {
    const { rerender } = render(<MessageRowBody title="GET /health" lineParts={[<b key="a">files</b>, '12 ms']} when="now" whenTitle="21:14:03" />);
    expect(document.body.textContent).toContain('files · 12 ms');
    expect(screen.getByText('now')).toHaveAttribute('title', '21:14:03');
    rerender(<MessageRowBody title="GET /health" lineParts={[]} />);
    expect(document.body.textContent).toBe('GET /health');
  });
});

describe('Mark all read', () => {
  it('says how many, in the person’s number format, and is not there when nothing is unread', async () => {
    const press = vi.fn();
    const { rerender } = render(<MarkAllRead count={1234} onPress={press} />);
    const button = screen.getByRole('button', { name: strings['messages.markAll'].replace('{{n}}', '1,234') });
    // A small framed button, as a row's own, never underlined words among the bar's buttons.
    expect(button.className).toMatch(/\bsecondary\b/);
    expect(button.className).toMatch(/\bsm\b/);
    await userEvent.click(button);
    expect(press).toHaveBeenCalledTimes(1);
    rerender(<MarkAllRead count={3} label="Mark the whole Inbox read" onPress={press} />);
    expect(screen.getByRole('button', { name: 'Mark the whole Inbox read (3)' })).toBeInTheDocument();
    rerender(<MarkAllRead count={0} onPress={press} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('keepOpened', () => {
  const row = (id: string, read = false) => ({ id, read });
  const id = (r: { id: string }) => r.id;
  const asRead = (r: { id: string; read: boolean }) => ({ ...r, read: true });

  it('puts an opened row that left the list back after the row it stood under, as read', () => {
    const prev = [row('a'), row('b'), row('c'), row('d')];
    const next = [row('a'), row('d')];
    expect(keepOpened(prev, next, new Set(['b']), id, asRead)).toEqual([row('a'), row('b', true), row('d')]);
    // Two in a row keep their order, and the first of the list goes back to the top.
    expect(keepOpened(prev, [row('d')], new Set(['a', 'b']), id, asRead)).toEqual([row('a', true), row('b', true), row('d')]);
    // New mail above it stays above it.
    expect(keepOpened(prev, [row('new'), row('a'), row('c')], new Set(['b']), id, asRead).map(id)).toEqual(['new', 'a', 'b', 'c']);
  });

  it('gives the same list back when nothing opened is missing', () => {
    const next = [row('a')];
    expect(keepOpened([row('a'), row('b')], next, new Set(), id, asRead)).toBe(next);
    expect(keepOpened([row('a'), row('b')], next, new Set(['a']), id, asRead)).toBe(next);
  });
});
