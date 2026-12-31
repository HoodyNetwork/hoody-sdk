// The opened email as a card on the web: Escape closes "How it arrived" before the email; an email that was held back offers its
// decision by name and carries no green word about its sender; "Sender checked" promises the domain only; and the writing window
// keeps Attach files in its foot.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { MB_MAIN, world } from './fixtures';
import { arrived, lines, listed, replyButton } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const path = `/mail?group=0&sel=${MB_MAIN}/m0001`;
afterEach(() => cleanup());
const panel = () => screen.queryByRole('region', { name: strings['arrive.title'] });

describe('How it arrived', () => {
  it('Escape closes it and keeps the email; the next Escape leads back to the list', async () => {
    await renderPage(page, { path });
    await arrived();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull(), WAIT);
    expect(await replyButton()).toBeInTheDocument();
    expect(lines()).toHaveLength(0);
    await userEvent.keyboard('{Escape}');
    await listed();
  });

  it('says the proven domain, never that it is the person', async () => {
    await renderPage(page, { path });
    const p = await arrived();
    expect(within(p).getByText(strings['trail.real'].replace('{{domain}}', 'acme.example.test'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['arrive.checked'] })).toBeInTheDocument();
  });

  it('a sender without any proof is said in the head, without a press', async () => {
    const verdicts = { spf: 'none', dkim: 'none', dmarc: 'none', spam: 'clean', ai: 'none', hook: 'none' };
    await renderPage(page, { path, rules: world({ firstDetail: { verdicts } }) });
    expect(await screen.findByRole('button', { name: strings['arrive.unsure'] }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['arrive.checked'] })).toBeNull();
  });
});

describe('an email that was held back', () => {
  it('offers Let in and Move to Spam by name, no Bot, and no green word about its sender', async () => {
    await renderPage(page, { path, rules: world({ firstDetail: { folder: 'held' } }) });
    const foot = await waitFor(() => { const el = document.querySelector<HTMLElement>('[data-answers]'); expect(el).not.toBeNull(); return within(el!); }, WAIT);
    const names = foot.getAllByRole('button').map((b) => b.textContent);
    expect(names.slice(0, 2)).toEqual([strings['inbox.letIn'], strings['reader.spam']]);
    expect(names).not.toContain(strings['ask.bot']);
    expect(screen.queryByRole('button', { name: strings['arrive.checked'] })).toBeNull();
  });
});

describe('the writing window', () => {
  it('has Attach files once, in its foot', async () => {
    await renderPage(page, { path: '/mail?new=1' });
    const w = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    const attach = await within(w).findAllByRole('button', { name: strings['attach.add'] }, WAIT);
    expect(attach).toHaveLength(1);
    expect(attach[0]!.closest('footer')).not.toBeNull();
  });
});
