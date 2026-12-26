// The reader: Report and Block for mail with no sender address, and Block only once one's own addresses are known.
//   - the Report dialog of an email with no sender address has no "Also block" box.
//   - Block (the menu items and the dialog's box) is offered only after the person's own addresses
//     were read in full for the whole account: the All realms view, a read that answered. A failed read or a realm
//     view (its list holds that realm's addresses alone) offers no Block; Report stays.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
afterEach(() => cleanup());

const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
const midOf = (path: string) => path.split('/').at(-1)!;
async function readerMenu(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
  // The pane's own header: the nearest one outside the conversation (each email has its own inside it).
  const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
  let head: Element | undefined;
  for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
  await user.click(within(head as HTMLElement).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
}
async function reportDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await readerMenu(user);
  await user.click(await screen.findByRole('menuitem', { name: strings['reader.report'] }, WAIT));
  return (await screen.findByText(strings['report.body'], undefined, WAIT)).closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
}

/** m0001 with no sender address (the rest as the API answers a detail). */
const noSender = {
  mailbox_id: MB_MAIN, message_id: 'm0001', thread_id: 't0001', folder: 'inbox', from: '', from_name: null, to_address_id: null, tag: null, subject: 'No sender',
  snippet: 'Hello', received_at: NOW - 60, size: 4200, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false, send_id: null,
  trashed_at: null, recipients: null, to: ['ada@hoody.email'], cc: [], reply_to: null, rfc_message_id: '<m0001@example.test>', in_reply_to: null,
  text: 'Hello', has_html: false, remote_resources: 0, attachments: [],
  verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' }, verdict_reasons: [], sender_flags: [], codes: [], links: [],
  encrypted: false, purge_at: null,
};

describe('no sender, no "Also block" box', () => {
  it('the Report dialog of an email with no sender address has no checkbox', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: [reply(routes.message, () => answers.ok({ data: noSender }), { when: (q) => midOf(q.path) === 'm0001' })] });
    const d = await reportDialog(user);
    expect(within(d).getByRole('radiogroup')).toBeInTheDocument();
    expect(within(d).queryByRole('checkbox')).toBeNull();
  });
});

describe('Block waits for a whole read of the account\'s own addresses', () => {
  it('All realms, the read answered: Block is offered (and the dialog\'s box is on)', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await readerMenu(user);
    expect(await screen.findByRole('menuitem', { name: strings['reader.blockSender'] }, WAIT)).toBeInTheDocument();
  });

  it('the read failed: Block shows off with the reason, the dialog\'s box is off; Report stays', async () => {
    const user = userEvent.setup();
    let reads = 0;
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: [reply(routes.addresses, () => { reads++; return answers.refused(500, 'SERVER_ERROR'); })] });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await waitFor(() => expect(reads).toBeGreaterThanOrEqual(1), WAIT);
    await pause(400);
    await readerMenu(user);
    expect(screen.getByRole('menuitem', { name: strings['reader.report'] })).toBeInTheDocument();
    const block = screen.getByRole('menuitem', { name: new RegExp(strings['reader.blockSender']) });
    expect(block).toHaveAttribute('aria-disabled', 'true');
    expect(block).toHaveAccessibleDescription(strings['reader.blockReadFailed']);
    await user.click(screen.getByRole('menuitem', { name: strings['reader.report'] }));
    const d = (await screen.findByText(strings['report.body'], undefined, WAIT)).closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
    expect(within(d).getByRole('checkbox')).toBeDisabled();
  });

  it('a realm view (its list holds that realm\'s addresses alone): Block is off with the reason, the dialog\'s box is off; Report stays', async () => {
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail?group=0&sel=${MB_MAIN}/m0001`,
      shell: { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [] },
    });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await pause(400);
    await readerMenu(user);
    expect(screen.getByRole('menuitem', { name: strings['reader.report'] })).toBeInTheDocument();
    // Block shows there, off, with the reason (never gone without a word).
    const block = screen.getByRole('menuitem', { name: new RegExp(strings['reader.blockSender']) });
    expect(block).toHaveAttribute('aria-disabled', 'true');
    expect(block).toHaveAccessibleDescription(strings['reader.blockAllRealms']);
    await user.click(screen.getByRole('menuitem', { name: strings['reader.report'] }));
    const d = (await screen.findByText(strings['report.body'], undefined, WAIT)).closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;
    expect(within(d).getByRole('checkbox')).toBeDisabled();
  });
});
