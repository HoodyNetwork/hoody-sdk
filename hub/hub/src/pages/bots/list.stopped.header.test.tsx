// Vitest: when no computer runs, the Bots page offers the stopped computers in a headerless
// list inside EmptyState (no nested table); each row has a Start button named for its computer.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

describe('bots: the stopped computers list when none runs', () => {
  it.each(['noRunning', 'noRunningLong', 'startUnknown'])('%s: lists stopped computers in a named list with Start buttons, no table', async (state) => {
    await renderPage(page, { state });
    const list = await screen.findByRole('list', { name: strings['list.noRunning.title'] });
    expect(screen.queryByRole('table', { name: strings['list.noRunning.title'] })).toBeNull();
    const items = within(list).getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(0);
    // The Start buttons are each named by their computer and display Start.
    const buttons = within(list).getAllByRole('button', { name: /^Start / });
    expect(buttons).toHaveLength(items.length);
    for (const b of buttons) expect(b).toHaveTextContent(strings['list.startShort']);
    // Each row names its computer as a link to it (kit ComputerLink), so its server shows on hover and focus.
    expect(within(list).getAllByRole('link')).toHaveLength(items.length);
  });
});
