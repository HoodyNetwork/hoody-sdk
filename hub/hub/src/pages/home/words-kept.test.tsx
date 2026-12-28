// Vitest: an address typed under "Add a web widget" in Customize and not added is not lost without a question, not by Done
// and not by an address of Home without Customize; with nothing typed Done closes at once.
import { expect, it, vi } from 'vitest';
import { answer, asks, asksNothing, formGone, formOf, keepsWords, LONG, typed } from '@app/testing.kept';
import { renderPage, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import widgets from './widgets/strings.en.json';
import './testWaits';

vi.setConfig({ testTimeout: 60000 });
const TITLE = strings['customize.title'];
const address = typed(widgets['add.url'], 'https://example.org/');

keepsWords(page, [
  { what: 'a web widget not added yet', at: '/home?customize=1', without: '/home', title: TITLE, ...address },
]);

const done = async (): Promise<void> => userEvent.click(within(await formOf(TITLE)).getByRole('button', { name: strings['customize.done'] }));

it('Done asks while an address stands there: Keep editing keeps it, Discard closes', LONG, async () => {
  await renderPage(page, { path: '/home?customize=1' });
  await address.fill(await formOf(TITLE));
  await done();
  await asks();
  await answer('keepEditing');
  await address.holds(await formOf(TITLE));
  await done();
  await asks();
  await answer('discard');
  await formGone(TITLE);
});

it('Done with nothing typed, or once the widget is added, closes at once', LONG, async () => {
  await renderPage(page, { path: '/home?customize=1' });
  const drawer = await formOf(TITLE);
  await address.fill(drawer);
  await userEvent.click(within(drawer).getByRole('button', { name: widgets['add.submit'] }));
  await vi.waitFor(() => expect(within(drawer).getByLabelText(widgets['add.url'])).toHaveValue(''));
  await done();
  await formGone(TITLE);
  asksNothing();
});
