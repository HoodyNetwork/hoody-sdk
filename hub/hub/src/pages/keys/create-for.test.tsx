// links.createFor: another page's link opens New key with a fixed set of rights ticked (Email, for calling it from one's own
// program). The form says which at its top while that is true, everything can be changed, and nothing is made before the
// press. A name this page does not know opens the form as always; a list of rights that did not load makes no key at all.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import { createBodies, sent } from './fixtures';
import { links } from './links';
import { keySetOf } from './logic';
import page from './page';
import strings from './strings.en.json';
import { findRight } from './testForm';

const READ = strings['right.mail.read'];
const SEND = strings['right.mail.send'];
const MANAGE = strings['right.mail.manage'];
const ticked = (set: 'mail-read' | 'mail-send') => strings[`nk.set.${set}`];

const open = async (path: string, state?: string) => {
  const view = await renderPage(page, { path, realm: 'all', ...(state ? { state } : {}) });
  return { view, d: await screen.findByRole('dialog', { name: strings['nk.title'] }, { timeout: 8000 }) };
};
const make = (d: HTMLElement) => userEvent.click(within(d).getByRole('button', { name: strings['nk.go'] }));

describe('keys: New key opened for Email', () => {
  beforeEach(() => {
    resetChanges();
    createBodies.length = 0;
    sent.create = 0;
  });

  it('mail-send: read and send are ticked and named at the top, and the key made holds these two and no other', async () => {
    const { view, d } = await open(links.createFor('mail-send'));
    expect(await within(d).findByText(ticked('mail-send'))).toBeInTheDocument();
    expect(await findRight(d, READ)).toBeChecked();
    expect(await findRight(d, SEND)).toBeChecked();
    expect(await findRight(d, MANAGE)).not.toBeChecked();
    await waitFor(() => expect(view.router.state.location.search).not.toHaveProperty('for'));
    expect(view.router.state.location.search).not.toHaveProperty('new');
    expect(sent.create).toBe(0);
    await userEvent.type(within(d).getByLabelText(strings['nk.name']), 'my-program');
    await make(d);
    await waitFor(() => expect(createBodies).toHaveLength(1), { timeout: 8000 });
    expect(createBodies[0]).toMatchObject({ alias: 'my-program', permissions: { mail: { read: true, send: true } } });
    expect(Object.keys((createBodies[0] as { permissions: object }).permissions)).toEqual(['mail']);
    expect(createBodies[0]).not.toHaveProperty('permission_template');
  }, 40000);

  it('mail-read: only reading; a changed tick takes the sentence away', async () => {
    const { d } = await open(links.createFor('mail-read'));
    expect(await within(d).findByText(ticked('mail-read'))).toBeInTheDocument();
    expect(await findRight(d, SEND)).not.toBeChecked();
    await userEvent.click(await findRight(d, MANAGE));
    expect(within(d).queryByText(ticked('mail-read'))).toBeNull();
  }, 40000);

  it.each(['/keys?new=1&for=computers.delete', '/keys?new=1&for=constructor', '/keys?new=1'])('%s: the form as always', async (path) => {
    const { d } = await open(path);
    expect(await within(d).findByRole('radio', { name: new RegExp(`^${strings['access.full']}`) })).toBeChecked();
    expect(d.textContent).not.toContain('Ticked for');
  }, 30000);

  it('the list of rights did not load: nothing is made, no Full key instead', async () => {
    const { d } = await open(links.createFor('mail-send'), 'noCatalogue');
    await userEvent.type(within(d).getByLabelText(strings['nk.name']), 'my-program');
    expect(within(d).queryByText(ticked('mail-send'))).toBeNull();
    await make(d);
    await new Promise((r) => setTimeout(r, 300)); // reason: a send would have left within this time
    expect(sent.create).toBe(0);
    expect(createBodies).toHaveLength(0);
  }, 30000);

  it('knows its own names only', () => {
    expect(keySetOf('mail-read')).toBe('mail-read');
    for (const x of ['toString', '__proto__', 'mail', '', undefined, 3]) expect(keySetOf(x)).toBeUndefined();
  });
});
