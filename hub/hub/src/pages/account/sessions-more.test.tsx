// Vitest: the count of signed-in devices at the top of Account reads the first page of sessions (50) only. For example:
// "50 devices signed in" beside a sessions list of 266. With more pages it says "N+".
import { renderPage, screen } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const more = new RegExp(`^${strings['safe.devicesMore'].replace('+', '\\+').replace('{{count}}', '\\d+')}$`);
const exact = new RegExp(`^${strings['safe.devices_other'].replace('{{count}}', '\\d+')}$`);

describe('account: how many devices are signed in, on the first view', () => {
  it('says "N+" when more pages of sessions exist', async () => {
    await renderPage(page, { state: 'sessions-more' });
    expect((await screen.findAllByText(more, {}, { timeout: 10000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(exact)).toBeNull();
  });
  it('gives the exact count when one page holds them all', async () => {
    await renderPage(page);
    expect((await screen.findAllByText(exact, {}, { timeout: 10000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(more)).toBeNull();
  });
});
