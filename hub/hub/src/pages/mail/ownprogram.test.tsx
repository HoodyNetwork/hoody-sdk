// "Use it from your own program": from the "..." of a mailbox; it has the mailbox's ID, a call that reads and one that sends, and the
// way to a key with only email's rights. A mailbox the person only reads, or a plan that cannot send, gets no sending example.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { links as keys } from '../keys/links';
import { MB_MAIN, MB_SHARED } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const windowOf = () => screen.findByRole('dialog', { name: strings['own.open'] }, WAIT);

it('opens from the mailbox\'s menu with its ID, both calls and a key for reading and sending', async () => {
  await renderPage(page, { path: '/mail/addresses' });
  const row = await waitFor(() => {
    const el = [...document.querySelectorAll<HTMLElement>('li, tr')].find((x) => (x.textContent ?? '').includes('ada@hoody.email') && x.querySelector('button[aria-haspopup]'));
    expect(el).toBeDefined();
    return el!;
  }, WAIT);
  await userEvent.click(within(row).getAllByRole('button').at(-1)!);
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['own.open'] }, WAIT));
  const d = await windowOf();
  const text = d.textContent ?? '';
  expect(text).toContain('hoody.api.mail.messages.list(');
  expect(text).toContain('hoody.api.mail.send(');
  expect(text.split(MB_MAIN).length).toBe(4); // in both calls, and by itself to copy
  expect(within(d).getByRole('link', { name: strings['own.key'] }).getAttribute('href')).toContain(keys.createFor('mail-send'));
});

it('a mailbox shared to read: the reading call and a key that only reads', async () => {
  await renderPage(page, { state: 'memberRead', path: `/mail/addresses?program=${MB_SHARED}` });
  const d = await windowOf();
  expect(d.textContent).toContain('hoody.api.mail.messages.list(');
  expect(d.textContent).not.toContain('hoody.api.mail.send(');
  expect(within(d).getByText(strings['own.noEdit'])).toBeInTheDocument();
  expect(within(d).getByRole('link', { name: strings['own.key'] }).getAttribute('href')).toContain(keys.createFor('mail-read'));
});
