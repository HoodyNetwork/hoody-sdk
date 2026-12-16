// The Email rail keeps its own saved width: setting it never writes the conversation list's saved width (and so the
// list's width never sets the rail).
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent } from '@app/testing';
import { hostEnv } from '@core';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const store = () => hostEnv().local!;
afterEach(() => { cleanup(); store().removeItem('hub.v3.pane.mail.rail'); store().removeItem('hub.v3.pane.mail.list'); });

describe('the rail width', () => {
  it("is saved under the rail's own key, not the conversation list's", async () => {
    await renderPage(page, { path: '/mail' });
    const handle = await screen.findByRole('separator', { name: strings['resize'] }, WAIT);
    handle.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(store().getItem('hub.v3.pane.mail.rail')).not.toBeNull();
    expect(store().getItem('hub.v3.pane.mail.list')).toBeNull();
  });
});
