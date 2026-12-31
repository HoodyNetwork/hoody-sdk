// The menu lists the mailboxes and the page's other views: the page beside it draws no second list of them, and an email
// list without the reading pane neither offers a width to pull nor writes one.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { hostEnv } from '@core';
import { listed } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

const store = () => hostEnv().local!;
afterEach(() => { cleanup(); store().removeItem('hub.v3.pane.mail.rail'); store().removeItem('hub.v3.pane.mail.list'); });

describe('the page beside the menu', () => {
  it('lists no mailboxes of its own and leaves the pane widths alone', async () => {
    await renderPage(page, { path: '/mail' });
    await listed();
    expect(screen.queryByRole('group', { name: strings['rail.inboxes'] })).toBeNull();
    expect(screen.queryByRole('navigation', { name: strings['rail'] })).toBeNull();
    expect(screen.queryByRole('separator', { name: strings['resize'] })).toBeNull();
    expect(store().getItem('hub.v3.pane.mail.rail')).toBeNull();
    expect(store().getItem('hub.v3.pane.mail.list')).toBeNull();
  });
});
