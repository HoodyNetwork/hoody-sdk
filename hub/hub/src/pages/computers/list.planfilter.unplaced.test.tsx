// The computers list's Plan filter with a plan just bought that names no server yet. That plan's row among the servers
// has no name (its server is on its way), so no computer may be found through it: a computer whose own row names no
// server, on a server the page does not list, is neither Free nor Paid.
import { answers, containersRoute, reply, type FixtureRule } from '@core';
import { renderPage, screen } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { computers } from './fixtures';
import page from './page';
import all from './parts/inside/all/strings.en.json';
import type { Computer } from './types';

const T = { timeout: 30000 };
const base = computers.find((x) => x.status === 'running') ?? computers[0]!;
/** A computer whose row names no server, on a server neither the servers list nor a subscription holds. */
const lone: Computer = { ...base, id: 'eeeeeeeeeeeeeeeeeeeeee0a', name: 'lone-box', server_id: 'ffffffffffffffffffffff0a', server_name: undefined, subserver_name: null, server: { id: 'ffffffffffffffffffffff0a' } };
/** Another one like it: with a single computer the page opens that one, and there is no list to filter. */
const second: Computer = { ...lone, id: 'eeeeeeeeeeeeeeeeeeeeee0b', name: 'second-box' };
const listOf =(rows: Computer[]): FixtureRule =>
  reply(containersRoute, () => answers.ok({ data: { computers: rows, pagination: { page: 1, limit: 100, total: rows.length, totalPages: 1 } } }), { when: (r) => r.query.include_expired !== 'true' });

describe('the Plan filter while a plan just bought names no server yet', () => {
  it('the control: with no filter the computer is listed', async () => {
    await renderPage(page, { state: 'paidOnlyUnplaced', path: '/computers', rules: [listOf([lone, second])] });
    expect(await screen.findByText('second-box', undefined, T)).toBeInTheDocument();
    expect(screen.getByText('lone-box')).toBeInTheDocument();
  }, 60000);

  it('Paid does not show a computer whose server is not known', async () => {
    await renderPage(page, { state: 'paidOnlyUnplaced', path: '/computers?plan=paid', rules: [listOf([lone, second])] });
    // Neither is Paid as far as anyone knows, so the filter leaves none and says so.
    expect(await screen.findByText(all.none, undefined, T)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText('lone-box')).toBeNull();
  }, 60000);
});
