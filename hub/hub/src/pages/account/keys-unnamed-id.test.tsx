// Vitest: an unnamed computer in the SSH key list shows its masked id, never the full 24-hex id: in its cell and in the
// row action's accessible name. The data keeps the name absent (null) and the handle that opens it keeps the id itself.
import { bootFixtureCore } from '@core';
import { renderPage, screen, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { computerKeysOf } from './data';
import { locks } from './parts/locks';
import page from './page';
import strings from './strings.en.json';

const ID = '65f1c0ffee0123456789abcd';

vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  const keys = data.computerKeysOf({ data: { computers: [{ id: '65f1c0ffee0123456789abcd' }], pagination: { totalPages: 1 } } });
  return { ...data, useComputerKeys: () => ({ data: keys, isPending: false, isError: false, error: null, refetch: async () => undefined }) };
});

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
});

describe('SSH keys: an unnamed computer', () => {
  it('the data keeps the name absent and opens by the full id', () => {
    const r = computerKeysOf({ data: { computers: [{ id: ID }, { id: ID.replace('65f1', '65f2'), name: 'atlas' }], pagination: { totalPages: 1 } } });
    expect(r.rows[0]).toMatchObject({ id: ID, name: null, handle: `${ID}.abcd` });
    expect(r.rows[1]).toMatchObject({ name: 'atlas', handle: 'atlas.abcd' });
  });

  it('the cell and the row action name it by its masked id, never the full one', async () => {
    await renderPage(page);
    const table = await screen.findByRole('table', { name: strings['k.title'] }, { timeout: 8000 });
    expect(await within(table).findByText('65f1…abcd')).toBeInTheDocument();
    expect(table.textContent).not.toContain(ID);
    const row = within(table).getByText('65f1…abcd', { selector: 'bdi' }).closest('tr') as HTMLElement;
    expect(row).toHaveAccessibleDescription(strings['k.add'].replace('{{name}}', '65f1…abcd'));
    expect(document.body.textContent).not.toContain(ID);
  });
});
