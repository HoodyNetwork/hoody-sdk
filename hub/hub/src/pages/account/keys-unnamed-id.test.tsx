// Vitest: an unnamed computer in the SSH key list shows its masked id, never the full 24-hex id: in its cell and in the
// row action's accessible name. The data keeps the name absent (null), and the link that opens it names it by its end alone.
import { bootFixtureCore, computerByHandle } from '@core';
import { renderPage, screen, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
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

// Account keeps this list only in a load without the Keys page (AccountTabs).
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, usePageLink: (id: string) => (id === 'keys' ? null : kit.usePageLink(id)) };
});

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
});

describe('SSH keys: an unnamed computer', () => {
  it('the data keeps the name absent, and the link opens that one computer without holding the full id', () => {
    const list = [{ id: ID }, { id: `65f2${ID.slice(4, 12)}9${ID.slice(13)}`, name: 'atlas' }];
    const r = computerKeysOf({ data: { computers: list, pagination: { totalPages: 1 } } });
    // Core computerSel: the last 12 characters of the id decide. Both ids end in the same four.
    expect(r.rows[0]).toMatchObject({ id: ID, name: null, handle: `65f1c0ff.${ID.slice(-12)}` });
    expect(r.rows[1]).toMatchObject({ name: 'atlas', handle: `atlas.${list[1]!.id.slice(-12)}` });
    expect(r.rows.map((row) => computerByHandle(list.map((c) => ({ name: '', ...c })), row.handle)?.id)).toEqual(list.map((c) => c.id));
  });

  it('the cell and the row action name it by its masked id, never the full one', async () => {
    await renderPage(page, { path: '/account?section=ssh' });
    const table = await screen.findByRole('table', { name: strings['k.title'] }, { timeout: 8000 });
    expect(await within(table).findByText('65f1…abcd')).toBeInTheDocument();
    expect(table.textContent).not.toContain(ID);
    const row = within(table).getByText('65f1…abcd', { selector: 'bdi' }).closest('tr') as HTMLElement;
    expect(row).toHaveAccessibleDescription(strings['k.add'].replace('{{name}}', '65f1…abcd'));
    expect(document.body.textContent).not.toContain(ID);
  });
});
