// Vitest: how a long queue is said. In the list of all Bots a queue of 3 or 4 digits shows the short form ("4321 waiting") as its whole
// text: the long one is neither drawn nor a native title. The open Bot says it once, in whole words, on the line above its message box.
import { renderPage, screen, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const NOTES = 'c-atlas~c0ffee00c0ffee00c0ffee01~notes';
const SHORT = strings['status.queuedShort'].replace('{{count}}', '4321');
const LONG = strings['status.queuedN_other'].replace('{{count}}', '4321');

describe('a queue of 4321 messages', () => {
  it('the list shows the short form as its only words', async () => {
    await renderPage(page, { state: 'manyQueued', path: ALL_BOTS });
    const row = await waitForRow();
    const short = within(row).getAllByText(SHORT);
    expect(short).toHaveLength(1);
    expect(short[0]!.closest('[title]')).toBeNull();
    expect(row.textContent).not.toContain(LONG);
    expect(row.querySelector('[title*="waiting"]')).toBeNull();
  }, 30000);

  it('the open Bot says it once, whole, as a status', async () => {
    await renderPage(page, { state: 'manyQueued', path: `/bots?sel=${encodeURIComponent(NOTES)}` });
    await screen.findByRole('heading', { level: 2, name: 'Notes' });
    const said = await screen.findAllByText(LONG);
    expect(said).toHaveLength(1);
    expect(said[0]!.closest('[role="status"]')).not.toBeNull();
    expect(said[0]!.closest('[title]')).toBeNull();
    expect(screen.queryByText(SHORT)).toBeNull();
  }, 30000);
});

const waitForRow = async () => (await screen.findByText('Notes')).closest('tr') as HTMLElement;
