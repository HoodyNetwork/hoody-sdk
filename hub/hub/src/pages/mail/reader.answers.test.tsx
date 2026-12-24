// The reader's answers and actions:
//   - the person's own email (Sent, or from their own address) has no Reply and no Reply all (the reply
//     would go back to them); Forward stays.
//   - Reply all only when it reaches someone Reply does not; the footer's Trash says "Trash".
//   - a conversation row of an email with files says "Has files" in words (the terminal has no paperclip).
//   - Report with Also block says the block was made, in the one toast.
//   - Show headers opens them right under the message header, above the email and its Details.
//   - under reply-only sending, Reply all and Forward say a reply may go to the sender only.
//   - outside the All realms view Block shows off with the reason, and so does the dialog's box.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_MAIN, usageItems, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { id?: string; title?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { id?: string; title?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
beforeEach(() => { log.toasts.length = 0; });
afterEach(() => cleanup());

const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
const titles = () => log.toasts.map((x) => x.title);
/** A button of the open reader's footer (after any of the list's own). */
const footerButton = async (name: string): Promise<HTMLElement> => (await screen.findAllByRole('button', { name }, WAIT)).at(-1)!;
/** The reader's own ⋯ (its header is the last one with a More actions button). */
async function readerMenu(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await footerButton(strings['reader.forward']);
  const heads = [...document.querySelectorAll('header')].filter((h) => within(h as HTMLElement).queryAllByRole('button', { name: /more|actions|⋯/i }).length > 0);
  await user.click(within(heads.at(-1) as HTMLElement).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT);
}
const dialogOf = async (text: string) => (await screen.findByText(text, undefined, WAIT)).closest('[role="alertdialog"], [role="dialog"]') as HTMLElement;

describe('no Reply on the person\'s own email', () => {
  it('a Sent email: Forward, no Reply and no Reply all', async () => {
    await renderPage(page, { path: `/mail?group=0&box=sent&sel=${MB_MAIN}/m0012` });
    await footerButton(strings['reader.forward']);
    await pause(300);
    expect(screen.queryByRole('button', { name: strings['reader.reply'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['reader.replyAll'] })).toBeNull();
  });

  it('an Inbox email from the person\'s own mailbox (m0003, ada@hoody.email): no Reply; someone else\'s has it', async () => {
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0003` });
    await footerButton(strings['reader.forward']);
    await pause(300);
    expect(screen.queryByRole('button', { name: strings['reader.reply'] })).toBeNull();
    cleanup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    expect(await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT)).toBeInTheDocument();
  });
});

describe('Reply all only when it reaches someone else; Trash is one word', () => {
  it('an email to the mailbox alone: no Reply all; one also to a colleague: Reply all', async () => {
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await footerButton(strings['reader.forward']);
    await pause(300);
    expect(screen.queryByRole('button', { name: strings['reader.replyAll'] })).toBeNull();
    cleanup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: world({ ccFirst: true }) });
    expect(await footerButton(strings['reader.replyAll'])).toBeInTheDocument();
  });

  it('the footer\'s Trash says "Trash"', async () => {
    expect(strings['reader.trash']).toBe('Trash');
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    expect(await footerButton('Trash')).toBeInTheDocument();
  });
});

describe('a conversation row with files says so in words', () => {
  it('t0001: the other email (m0002, with files) reads "Has files" on its row', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    await waitFor(() => expect(within(list).getAllByRole('img', { name: strings['col.attMark'] }).length).toBe(1), WAIT);
  });
});

describe('Report with Also block says the block was made', () => {
  const reportRule = (reported: boolean) => reply(routes.report, (r) => {
    const [mb, , mid] = r.path.split('/').slice(-4, -1);
    return answers.ok({ mailbox_id: mb, message_id: mid, folder: 'spam', reported });
  });
  async function reportAndBlock(reported: boolean): Promise<void> {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: [reportRule(reported)] });
    await readerMenu(user);
    await user.click(await screen.findByRole('menuitem', { name: strings['reader.report'] }, WAIT));
    const d = await dialogOf(strings['report.body']);
    const box = within(d).getByRole('checkbox');
    await waitFor(() => expect(box).not.toBeDisabled(), WAIT);
    await user.click(box);
    await user.click(within(d).getByRole('button', { name: strings['report.send'] }));
  }

  it('a recorded report: "Reported and blocked."', async () => {
    await reportAndBlock(true);
    await waitFor(() => expect(titles()).toContain(strings['report.doneBlocked']), WAIT);
    expect(titles()).not.toContain(strings['report.done']);
  });

  it('a report the API did not record: the block is said with the move', async () => {
    await reportAndBlock(false);
    await waitFor(() => expect(titles()).toContain(strings['report.movedBlocked']), WAIT);
    expect(titles()).not.toContain(strings['reader.moved.spam']);
  });
});

describe('Show headers opens them inside Details', () => {
  it('opens the Details disclosure and shows the Headers section', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await readerMenu(user);
    await user.click(screen.getByRole('menuitem', { name: strings['reader.headers'] }));
    const headers = await screen.findByRole('heading', { name: strings['reader.headersTitle'] }, WAIT);
    const details = screen.getByRole('button', { name: strings['reader.details'] });
    expect(details).toHaveAttribute('aria-expanded', 'true');
    expect(details.compareDocumentPosition(headers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('reply-only sending says to whom a reply may go', () => {
  it('Reply all and Forward say "only reply to the sender"', async () => {
    const replyOnly = reply(routes.usage, () => answers.ok({
      tier: 'paid', resets_at: NOW + 3600, items: usageItems({ mode: 'reply_only' }), sending: { mode: 'reply_only', state: 'ok', external_available: true },
      forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
    }));
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: [replyOnly, ...world({ ccFirst: true })] });
    await waitFor(async () => expect(await footerButton(strings['reader.replyAll'])).toHaveAccessibleDescription(strings['compose.replyOnlyOne']), WAIT);
    expect(await footerButton(strings['reader.forward'])).toHaveAccessibleDescription(strings['compose.replyOnlyOne']);
  });
});

describe('a realm view shows Block off, with the reason', () => {
  it('Block sender and Block domain are off and say why; the dialog\'s box says why too', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, shell: { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [] } });
    await readerMenu(user);
    for (const name of [strings['reader.blockSender'], strings['reader.blockDomain']]) {
      const item = screen.getByRole('menuitem', { name: new RegExp(name) });
      expect(item).toHaveAttribute('aria-disabled', 'true');
      expect(item).toHaveAccessibleDescription(strings['reader.blockAllRealms']);
    }
    await user.click(screen.getByRole('menuitem', { name: strings['reader.report'] }));
    const d = await dialogOf(strings['report.body']);
    const box = within(d).getByRole('checkbox');
    expect(box).toBeDisabled();
    expect(within(d).getByText(strings['reader.blockAllRealms'])).toBeInTheDocument();
  });
});
