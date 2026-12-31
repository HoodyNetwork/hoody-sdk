// Creation drawers ask before a close that would lose what the person typed or picked, whichever field it was in.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
/** The question before the close: a form's own, or a new email's, which names the email. */
const asked = () => screen.findByText((text) => text === kitStrings['drawer.discardAsk'] || text === strings['compose.discard'], undefined, WAIT);
/** A form over the page; a new email's window stands beside the page's own things, so it is a region of it. */
const drawer = (title: string) => screen.findByRole(title === strings['compose.title'] ? 'region' : 'dialog', { name: new RegExp(title) }, WAIT);

describe('creation drawers: any typed field counts', () => {
  it('new mailbox: a display name alone', async () => {
    await renderPage(page, { path: '/mail/addresses?new=mailbox' });
    const d = await drawer(strings['addr.newMailbox']);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.displayName'] }), 'Ada');
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  it('new sender rule: a label alone', async () => {
    await renderPage(page, { path: '/mail/senders?new=1' });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['col.label'] }), 'Newsletters');
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  it('new forwarding rule: the mode alone', async () => {
    await renderPage(page, { path: '/mail/forwarding?new=rule' });
    const d = await drawer(strings['fwd.newRule']);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['fwd.modes.forward_only']) }));
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  it('new email: a Cc recipient alone', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await drawer(strings['compose.title']);
    await userEvent.click(within(d).getByRole('button', { name: strings['compose.addCc'] }));
    await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.cc'] }), 'bob@example.test{Enter}');
    await userEvent.keyboard('{Escape}');
    await asked();
    expect(screen.getByRole('region', { name: new RegExp(strings['compose.title']) })).toBeInTheDocument();
    cleanup();
  });

  it('new email: an address typed in To but not yet a chip', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await drawer(strings['compose.title']);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test');
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  // The choices that are not typed text: the sending mailbox, the From address and the two switches count too.
  it('new email: the signature switch alone', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await drawer(strings['compose.title']);
    await userEvent.click(await within(d).findByRole('switch', { name: strings['compose.signature'] }, WAIT));
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  it('new email: the unsubscribe switch alone', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await drawer(strings['compose.title']);
    await userEvent.click(await within(d).findByRole('switch', { name: strings['compose.unsub'] }, WAIT));
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  it('new email: the From address alone (an alias of the sending mailbox)', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await drawer(strings['compose.title']);
    await userEvent.click(await within(d).findByRole('button', { name: new RegExp(strings['compose.from']) }, WAIT));
    await userEvent.click(await screen.findByRole('option', { name: /^signups@/ }, WAIT));
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  it('new email: another sending mailbox alone', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await drawer(strings['compose.title']);
    await userEvent.click(await within(d).findByRole('button', { name: new RegExp(strings['compose.from']) }, WAIT));
    await userEvent.click(await screen.findByRole('option', { name: /^work@/ }, WAIT));
    await userEvent.keyboard('{Escape}');
    await asked();
    cleanup();
  });

  it('new email: nothing changed closes at once, and a switch put back counts as unchanged', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const d = await drawer(strings['compose.title']);
    const sw = await within(d).findByRole('switch', { name: strings['compose.signature'] }, WAIT);
    await userEvent.click(sw);
    await userEvent.click(sw);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('region', { name: new RegExp(strings['compose.title']) })).toBeNull(), WAIT);
    expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
    cleanup();
  });
});
