// A row change
// that may have gone through says Unsure on the program's card, and Check again stands once, in the card's ⋯ menu.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

// Every observer here reports this width for what it observes, like a real layout at that width.
const layout = vi.hoisted(() => ({ width: 390 }));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.cb([{ target: el, contentRect: { width: layout.width, height: 800 } }], this);
      }
      unobserve() {}
      disconnect() {}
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

describe.each([
  ['phone', 390],
  ['desktop', 1440],
] as const)('Programs list, %s: Check again once per row', (_, width) => {
  beforeEach(() => {
    layout.width = width;
  });

  it('a press that may have gone through: the row shows Unsure in State and offers Check again once in its ⋯ menu', async () => {
    await renderPage(page, { state: 'press-pending', path: '/programs' });
    await waitFor(() => rowNow('web'));
    const inline = within(rowNow('web')).queryByRole('button', { name: 'Restart web' });
    if (inline) {
      await userEvent.click(inline);
    } else {
      await userEvent.click(within(rowNow('web')).getByRole('button', { name: 'Row actions' }));
      await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Restart web' }));
    }
    await waitFor(() => expect(within(rowNow('web')).getByText(strings['op.pendingRow'])).toBeInTheDocument());
    expect(within(rowNow('web')).queryByRole('button', { name: /Check again/ })).toBeNull();
    await userEvent.click(within(rowNow('web')).getByRole('button', { name: 'Row actions' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem', { name: /Check again/ })).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
  });
});
