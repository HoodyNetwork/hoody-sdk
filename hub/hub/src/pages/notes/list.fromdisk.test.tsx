// A Hub opened from disk gets no answer it can read from a computer that its access rules close: the empty place of the notes list
// gives the rules as the reason, with the way to them, as it does at a web address. Also where the computers were silent before the
// list said that they have rules. With access rules in front of the sample computers the page reads them as live (coreApi.ts).
// drawn: which of the page's empty places stands there is what the page draws, and nothing else tells it
import { act, renderPage, screen, waitFor } from '@app/testing';
import { edgeWorld } from '@core/fixtures.edge';
import { webHostEnv } from '@core/host-env';
import { computersPage } from '@core/power';
import { refusedComputers } from '@core/shut-note';
import { afterEach, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const LONG = { timeout: 60_000 };
vi.setConfig({ testTimeout: 100_000 });
const words = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');

afterEach(() => { vi.restoreAllMocks(); });

/** The page's computers have given no answer, and then the list is read that says which of them have rules. */
async function open(address: { origin: string; protocol: string }): Promise<void> {
  vi.spyOn(webHostEnv, 'pageAddress', 'get').mockReturnValue({ ...address, pathname: '/hub.html', search: '' });
  await renderPage(page, { path: '/notes', edge: { ...edgeWorld('six'), toProgram: () => ({ network: true }) } });
  expect(await screen.findByText(strings['empty.unreadTitle'], undefined, LONG)).toBeInTheDocument();
  await act(async () => { await computersPage.fetch(); });
}

// location.origin there: "null" in Firefox, "file://" in Chromium and Safari.
it.each(['null', 'file://'])('from disk (origin %s) the empty list says that the access rules keep the Hub out', async (origin) => {
  await open({ origin, protocol: 'file:' });
  await waitFor(() => expect(words()).toContain('Your access rules keep this Hub out of'), LONG);
  await waitFor(() => expect(screen.queryByText(strings['empty.unreadTitle'])).toBeNull(), LONG);
  expect(screen.getByRole('button', { name: 'Look at the rules' })).toBeInTheDocument();
});

it('at a web address no answer stays no answer', async () => {
  await open({ origin: 'https://api.example.com', protocol: 'https:' });
  expect(screen.getByText(strings['empty.unreadTitle'])).toBeInTheDocument();
  expect(words()).not.toContain('Your access rules');
  // Nothing was noted either, so nothing can come later.
  expect([...refusedComputers()]).toEqual([]);
});
