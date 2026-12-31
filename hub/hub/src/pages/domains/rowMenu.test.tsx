// The three dots of an address in the left menu: what its row on the page offers, for that address; to open it is the row itself.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { ActionMenu } from '@kit';
import { resetFixtureServer } from './fixtures';
import { useMenuRows } from './menuRows';
import page from './page';
import strings from './strings.en.json';

afterEach(() => { cleanup(); resetFixtureServer(); });
const LONG = { timeout: 20_000 };

function Rows() {
  return <nav aria-label="rows">{(useMenuRows() ?? []).map((r) => <ActionMenu key={r.key} label={r.name} items={r.menu} />)}</nav>;
}
const only = { ...page, load: async () => ({ default: Rows }) } as typeof page;

it('the addresses have their dots, none of them repeats the row, and an own domain leads to its DNS', async () => {
  const { router, queryClient } = await renderPage(only, { path: '/domains' });
  // By place, not by name: two addresses can have the same one.
  const dots = () => [...document.querySelectorAll<HTMLElement>('nav[aria-label="rows"] button')];
  // The list comes in pages and stands once the last one is read.
  await waitFor(() => expect([dots().length > 1, queryClient.isFetching()]).toEqual([true, 0]), LONG);
  const open = async (i: number) => {
    await userEvent.click(dots()[i]!);
    return screen.findByRole('menu', undefined, LONG);
  };
  const own: { i: number; name: string }[] = [];
  for (let i = 0; i < Math.min(dots().length, 8); i++) {
    const name = dots()[i]!.getAttribute('aria-label')!;
    const menu = await open(i);
    const items = within(menu).getAllByRole('menuitem').map((x) => x.textContent);
    expect(items.length, name).toBeGreaterThan(0);
    // To visit the address reads the same as to open its row: with both there it would stand twice.
    expect(items.filter((x) => x === strings['row.open'].replace('{{name}}', name)).length, name).toBeLessThan(2);
    if (within(menu).queryByRole('menuitem', { name: strings['home.dns'] })) own.push({ i, name });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull(), LONG);
  }
  const last = own.at(-1)!;
  await userEvent.click(within(await open(last.i)).getByRole('menuitem', { name: strings['home.dns'] }));
  await waitFor(() => expect(router.state.location.href).toBe(`/domains/${last.name}?tab=dns`), LONG);
}, 60_000);
