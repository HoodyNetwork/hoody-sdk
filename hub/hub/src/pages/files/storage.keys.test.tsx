// Vitest: the Storage tab draws the computer's storage and its shared folders as two parts of one list, each starting
// again for another computer. Each part has its own key: React warns about two children with the same key, and may then
// drop or repeat one of them on an update.
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import sharesStrings from './shares/strings.en.json';
import transfersStrings from './transfers/transfers.strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 120_000);

afterEach(() => vi.restoreAllMocks());

it('the Storage tab draws its parts without a duplicate key warning', async () => {
  const errors: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { errors.push(args.map(String).join(' ')); });
  await renderPage(page, { path: '/files?files=old&a=atlas.00a1&tab=storage' });
  expect(await screen.findByRole('tab', { name: transfersStrings['tab.storage'], selected: true }, { timeout: 20_000 })).toBeInTheDocument();
  // Both parts are drawn: the storage list's Add action and the shared folders section.
  await screen.findByRole('heading', { name: sharesStrings.title }, { timeout: 20_000 });
  expect(errors.filter((e) => /two children with the same key/i.test(e))).toEqual([]);
}, 60_000);
