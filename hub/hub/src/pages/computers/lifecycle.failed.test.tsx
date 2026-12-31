// A refused start, stop or restart: the "didn't change" banner carries the refusal (kit error=), so it says why in
// the kit's words and offers Details with the status and "Copy details for support" (a refusal
// always says why). The realm's list answering 2xx without its containers is a read error with Try again, never an
// empty list (core's pageAt).
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { answers, containersRoute, queryClient, reply } from '@core';
import { interpolate } from '@kit';
import kitStrings from '@kit/states/strings.en.json';
import { computersTable } from './data';
import { computers } from './fixtures';
import page from './page';
import all from './parts/inside/all/strings.en.json';
import strings from './strings.en.json';

describe('computers: a refused lifecycle press shows its details', () => {
  it('Start refused 409 COMPUTER_BUSY: the banner says why and Details shows the status', async () => {
    await renderPage(page, { state: 'failedOps', path: '/computers?sel=cedar.00c3' });
    await userEvent.click((await screen.findAllByRole('button', { name: strings['menu.start'] }, { timeout: 30000 }))[0]!);
    const title = await screen.findByText(interpolate(strings['op.failedTitle'], { name: 'cedar' }), {}, { timeout: 4000 });
    const banner = title.closest('[role="alert"], [role="status"], section, div')!.parentElement!;
    expect(banner).toHaveTextContent(kitStrings['err.conflict']);
    // In a banner, Details is a disclosure under it (kit ErrorDetails), not a dialog.
    await userEvent.click(within(banner).getByRole('button', { name: kitStrings['err.details'] }));
    // COMPUTER_BUSY is no published or declared code, so core's errorInfo (errors.ts codeOf) shows none for it:
    // Details carries Status 409, never the raw server code.
    expect(await within(banner).findByText('409')).toBeInTheDocument();
    expect(banner).not.toHaveTextContent('COMPUTER_BUSY');
    expect(within(banner).getByRole('button', { name: kitStrings['err.copy'] })).toBeInTheDocument();
  });
});

/** An empty list until `fail()`, then an answer without computers. Several parts read the list on arrival, so the
 *  failure is switched on, never counted. */
function emptyThenFails() {
  let fails = false;
  const rule = reply(containersRoute, () => answers.ok(fails ? { data: {} } : { data: { computers: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 1 } } }), { when: (r) => r.query.include_expired !== 'true' });
  return { rule, fail: () => { fails = true; } };
}

describe('computers: the list read is parsed at the boundary', () => {
  const select = computersTable.reads!.computers!.select!;
  it('a body without data.computers, or not an array, throws; an empty list is a list', () => {
    expect(() => select({ data: {} } as never, undefined as never)).toThrow();
    expect(() => select({ data: { computers: 'x' } } as never, undefined as never)).toThrow();
    expect(() => select({} as never, undefined as never)).toThrow();
    expect(select({ data: { computers: [] } } as never, undefined as never)).toEqual([]);
  });
  it('a 2xx list without containers shows the read-failed state with Try again, not an empty list', async () => {
    await renderPage(page, { state: 'listMalformed' });
    expect(await screen.findByRole('button', { name: kitStrings['state.retry'] }, { timeout: 30000 })).toBeInTheDocument();
    // The table keeps its frame for the error state; it lists no computer and no "no computers yet" state.
    expect(screen.queryByText('cedar')).toBeNull();
    expect(screen.queryByText(strings['empty.title'])).toBeNull();
  });
  it('an empty list, then a refetch without computers: the read error with Try again, not the zero state', async () => {
    const list = emptyThenFails();
    await renderPage(page, { path: '/computers', rules: [list.rule] });
    expect(await screen.findByText(strings['zero.empty.title'], {}, { timeout: 30000 })).toBeInTheDocument();
    list.fail();
    await act(() => queryClient.invalidateQueries());
    expect(await screen.findByRole('button', { name: kitStrings['state.retry'] }, { timeout: 30000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['zero.empty.title'])).toBeNull();
  }, 70000);
  it.each(['Cards', 'List'])('%s: computers read once, then a read that failed: they stay, and one line says that they may be old', async (form) => {
    // Several parts read the list on arrival, so the failure is switched on, never counted.
    let fails = false;
    const once = reply(containersRoute, () => answers.ok(!fails
      ? { data: { computers, pagination: { page: 1, limit: 100, total: computers.length, totalPages: 1 } } } : { data: {} }), { when: (r) => r.query.include_expired !== 'true' });
    await renderPage(page, { path: '/computers', rules: [once] });
    await userEvent.click(await screen.findByRole('radio', { name: form }, { timeout: 30000 }));
    expect((await screen.findAllByText('atlas', {}, { timeout: 30000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(new RegExp(`^${all.stale}`))).toBeNull();
    fails = true;
    await act(() => queryClient.invalidateQueries());
    expect(await screen.findByText(new RegExp(`^${all.stale}`), {}, { timeout: 30000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['desktop.tryAgain'] })).toBeInTheDocument();
    expect(screen.getAllByText('atlas').length).toBeGreaterThan(0);
  }, 70000);
  it('the same failed refetch with a computer open: no "gone" detail from the kept empty list, and Get a computer stays', async () => {
    const list = emptyThenFails();
    await renderPage(page, { path: '/computers?sel=nope', rules: [list.rule] });
    expect(await screen.findByText(strings['zero.empty.title'], {}, { timeout: 30000 })).toBeInTheDocument();
    list.fail();
    await act(() => queryClient.invalidateQueries());
    expect(await screen.findByRole('button', { name: kitStrings['state.retry'] }, { timeout: 30000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
    expect(screen.getAllByRole('button', { name: strings['action.get'] }).length).toBeGreaterThan(0);
  });
});
