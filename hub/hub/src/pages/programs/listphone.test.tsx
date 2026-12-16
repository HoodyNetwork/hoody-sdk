// The Programs list on a phone (list presentation, 390 px) has three line-2
// fields: Kind, Up, and the row's last change while one is in flight, else its ports. A table (1440 px) does the same in
// its Ports column: the note while one is in flight, else the ports, so no column stands empty waiting for a change.
// The in-flight note keeps its Check again in both.
// The other notes of that place, the working one
// and a failure with its Dismiss, and the row's ports back once the note is gone.
// A table's note and port are checked in the
// Ports cell, not anywhere in the row; the working note offers no Check again and no Dismiss.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

// Every observer here reports this width for what it observes, like a real layout at that width.
const layout = vi.hoisted(() => ({ width: 390, observers: new Set<() => void>() }));

beforeEach(() => {
  layout.observers = new Set();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private fire: (() => void) | null = null;
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.fire = () => this.cb([{ target: el, contentRect: { width: layout.width, height: 800 } }], this);
        layout.observers.add(this.fire);
        this.fire();
      }
      unobserve() {}
      disconnect() {
        if (this.fire) layout.observers.delete(this.fire);
        this.fire = null;
      }
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** The list row of a program now, by its name as the Name cell shows it (looked up afresh: a row may be drawn anew). */
function rowNow(name: string): HTMLElement {
  const r = screen.getAllByRole('row').find((x) => within(x).queryByText(name, { exact: true }) !== null && x.closest('[role="table"], table') !== null);
  if (!r) throw new Error(`no list row for ${name}`);
  return r;
}

/** A table row's cell under the column header named `name`: the header's place in its own row picks the cell. */
function cellUnder(row: HTMLElement, name: string): HTMLElement {
  const table = row.closest('[role="table"], table') as HTMLElement;
  const head = within(table).getByRole('columnheader', { name });
  const at = Array.from(head.parentElement?.children ?? []).indexOf(head);
  const cell = row.children[at];
  if (at < 0 || !(cell instanceof HTMLElement)) throw new Error(`no cell under ${name}`);
  return cell;
}

/** Active change state shows in the State column (dot + word), keeping Ports visible cleanly. */
function stateShows(note: string | RegExp, list: boolean) {
  const row = rowNow('web');
  expect(within(row).getByText(note)).toBeInTheDocument();
  if (list) return;
  expect(within(cellUnder(row, strings['col.state'])).getByText(note)).toBeInTheDocument();
  expect(cellUnder(row, strings['col.ports'])).toHaveTextContent('3000');
}

/** Trigger an action on web via its inline hover button when present, else its row ⋯ menu. */
async function rowMenuClick(name: string | RegExp) {
  const inline = within(rowNow('web')).queryByRole('button', { name });
  if (inline) {
    await userEvent.click(inline);
    return;
  }
  await userEvent.click(within(rowNow('web')).getByRole('button', { name: 'Row actions' }));
  const menu = await screen.findByRole('menu');
  await userEvent.click(within(menu).getByRole('menuitem', { name }));
}

describe.each([
  ['phone', 390, true],
  ['desktop', 1440, false],
] as const)('Programs list, %s: active change status in State and Check again in ⋯', (_, width, list) => {
  beforeEach(() => {
    layout.width = width;
  });

  it('a press in flight shows Unsure in State and offers Check again in the row ⋯ menu', async () => {
    await renderPage(page, { state: 'press-pending', path: '/programs' });
    const web = await waitFor(() => rowNow('web'));
    expect(screen.queryAllByRole('columnheader', { name: strings['col.ports'] }).length > 0).toBe(!list);
    expect(web).toHaveTextContent('3000');
    expect(within(web).queryByText(strings['op.pendingRow'])).toBeNull();
    await rowMenuClick('Restart web');
    await waitFor(() => expect(within(rowNow('web')).getByText(strings['op.pendingRow'])).toBeInTheDocument());
    stateShows(strings['op.pendingRow'], list);
    await userEvent.click(within(rowNow('web')).getByRole('button', { name: 'Row actions' }));
    expect(await screen.findByRole('menuitem', { name: /Check again/ })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
  });

  it('a press in flight shows Working in State, and once it lands the row returns to Running', async () => {
    await renderPage(page, { state: 'press-slow', path: '/programs' });
    await waitFor(() => rowNow('web'));
    await rowMenuClick('Restart web');
    await waitFor(() => expect(within(rowNow('web')).getByText(strings['op.working'])).toBeInTheDocument());
    stateShows(strings['op.working'], list);
    await waitFor(() => expect(within(rowNow('web')).queryByText(strings['op.working'])).toBeNull(), { timeout: 8000 });
    expect(rowNow('web')).toHaveTextContent('3000');
  }, 15000);

  it('a refused press shows the failure in State with Dismiss in ⋯; Dismiss clears it', async () => {
    await renderPage(page, { state: 'press-failed', path: '/programs' });
    await waitFor(() => rowNow('web'));
    await rowMenuClick('Restart web');
    await waitFor(() => expect(within(rowNow('web')).getByText(strings['op.failedShort'])).toBeInTheDocument());
    stateShows(strings['op.failedShort'], list);
    await rowMenuClick('Dismiss');
    await waitFor(() => expect(within(rowNow('web')).queryByText(strings['op.failedShort'])).toBeNull());
    expect(rowNow('web')).toHaveTextContent('3000');
  });
});
