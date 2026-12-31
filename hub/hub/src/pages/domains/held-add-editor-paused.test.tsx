// Vitest: a held record add, the text editor's earlier draft, and a paused domain's renewal.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within, fireEvent, isOff } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { detailsOf } from './details.testing';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const dialogNamed = (name: string) => screen.findByRole('dialog', { name });
const fieldIn = (dialog: HTMLElement, label: string) => within(dialog).getByLabelText(label) as HTMLInputElement;
const lost: FixtureAnswer = { status: 502, body: { statusCode: 502, error: 'Bad Gateway', message: 'lost' } };

describe('a held record add, the text editor and a paused renewal', () => {
  it('a held record add keeps Check again (a read can prove it); only a new contact is unprovable', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new', rules: [reply(routes.recordAdd, () => lost)] });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['dns.addTitle']);
    await user.type(fieldIn(dialog, strings['dns.f.name']), '{Control>}a{/Control}files');
    await user.type(fieldIn(dialog, strings['dns.f.value.A']), '192.0.2.21');
    await user.click(within(dialog).getAllByRole('button').filter((b) => /^(Save record|Add record)$/.test(b.textContent ?? ''))[0]!);
    await screen.findByText(/may have gone through/);
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });

  it('after "Start again from the latest", closing the text editor asks before throwing the earlier draft away', async () => {
    await renderPage(page, { state: 'stale', path: '/domains/ada.dev?tab=dns&records=text' });
    const user = userEvent.setup();
    const dialog = await dialogNamed(strings['text.title']);
    const box = fieldIn(dialog, strings['text.label']);
    fireEvent.change(box, { target: { value: `${box.value}\nfiles A 192.0.2.21` } });
    await user.click(within(dialog).getByRole('button', { name: strings['text.replace'] }));
    const again = await within(dialog).findByRole('button', { name: strings['dns.startAgain'] });
    await waitFor(() => expect(isOff(again)).toBe(false));
    await user.click(again);
    await waitFor(() => expect(fieldIn(dialog, strings['text.label']).value).toContain('added-from-another-tab'));
    await user.keyboard('{Escape}');
    expect(await screen.findByText('Discard changes?')).toBeTruthy();
  });

  it('a paused domain\'s renewal says it will not renew while paused, with no date and no wallet answer', async () => {
    await renderPage(page, { path: '/domains/ember-lab.com' });
    expect(await screen.findByText((text) => text.includes(strings['renew.autoPaused']))).toBeTruthy();
    expect(within(await detailsOf(strings['ov.renewal'])).queryByText(strings['renew.wallet'])).toBeNull();
  });
});
