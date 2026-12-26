// Vitest: New note with a title the form accepts (at most 200 characters) that takes more than 200 UTF-16 units is created.
import { beforeEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

// eslint-disable-next-line no-restricted-globals -- each case starts with nothing held in browser storage
beforeEach(() => { cleanup(); localStorage.clear(); });

async function create(title: string): Promise<string | null> {
  const r = await renderPage(page, {});
  await screen.findByRole('table', { name: strings.table }, { timeout: 30_000 });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.new'] }, { timeout: 8000 }))[0]!);
  await userEvent.click(await screen.findByLabelText(strings['new.field']));
  await userEvent.paste(title);
  await userEvent.click(screen.getByRole('button', { name: strings['new.create'] }));
  await waitFor(() => expect(screen.queryByRole('dialog') === null || screen.queryByText(strings['new.notClaimed']) !== null).toBe(true), { timeout: 20_000 });
  return new URLSearchParams(r.router.state.location.searchStr).get('sel');
}

it.each([['letters', 'a'], ['emoji', '\u{1F600}']])('101 %s', async (_what, one) => {
  expect(await create(one.repeat(101))).not.toBeNull();
}, 60_000);
