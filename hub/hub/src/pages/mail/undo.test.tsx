// Undo after a move: the message under the list takes exactly these emails back to the folder they came from, stands eight
// seconds, says how many are back when the server refuses some, and is not offered for deleting for good.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN, world } from './fixtures';
import { inMailBar } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

interface Said { title?: string; body?: string; tone?: string; action?: { label: string; onAction: () => unknown }; ms?: number | undefined }
const log = vi.hoisted(() => ({ toasts: [] as unknown[], closed: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: object, ms?: number) => { log.toasts.push({ ...c, ms }); return `toast-${log.toasts.length}`; }, closeToast: (key: string) => { log.closed.push(key); } };
});
vi.mock('@core', async (orig) => {
  const core = await orig<typeof import('@core')>();
  return { ...core, hostEnv: () => ({ ...core.hostEnv(), browserPage: true }) };
});

const WAIT = { timeout: 8000 };
beforeEach(() => { log.toasts.length = 0; log.closed.length = 0; });
afterEach(() => cleanup());
const said = () => log.toasts as Said[];
const lines = () => [...document.querySelectorAll<HTMLElement>('li[data-row-id]')];
const ids = () => lines().map((l) => l.dataset.rowId);
async function open(path = '/mail', rules?: ReturnType<typeof world>) {
  await renderPage(page, { state: 'many', path, ...(rules ? { rules } : {}) });
  await waitFor(() => expect(lines().length).toBeGreaterThan(3), WAIT);
}
async function tickAnd(n: number, name: string) {
  for (const l of lines().slice(0, n)) await userEvent.click(within(l).getByRole('checkbox'));
  await userEvent.click(within(screen.getAllByRole('toolbar')[0]!).getByRole('button', { name }));
  await waitFor(() => expect(said().some((x) => x.action?.label === strings['inbox.undo'])).toBe(true), WAIT);
  return said().find((x) => x.action?.label === strings['inbox.undo'])!;
}
const press = (x: Said) => act(async () => { await x.action!.onAction(); });

describe('Undo', () => {
  it.each([['archive', strings['bulk.archive']], ['spam', strings['bulk.spam']], ['trash', strings['bulk.trash']]])('%s: the same emails stand in the Inbox again', async (_id, name) => {
    await open();
    const before = ids();
    const msg = await tickAnd(2, name);
    expect(msg.ms).toBe(8000);
    await waitFor(() => expect(ids()).not.toContain(before[0]), WAIT);
    expect(ids()).not.toContain(before[1]);
    await press(msg);
    // The Inbox has no batch move: the emails go back one after the other, and the message comes after the last.
    await waitFor(() => expect(said().at(-1)).toMatchObject({ tone: 'ok', title: expect.stringContaining('back where') }), { timeout: 40_000 });
    await waitFor(() => expect(ids().slice(0, before.length)).toEqual(before), WAIT);
    expect(said().at(-1)!.action).toBeUndefined();
    // One after the other: how far it is, said while it runs. Trash is taken back in one request.
    const going = said().filter((x) => x.tone === 'info').map((x) => x.title);
    said().forEach((x, i) => { if (x.tone === 'info') expect(log.closed).toContain(`toast-${i + 1}`); });
    if (_id === 'trash') expect(going).toEqual([]);
    else { expect(going[0]).toMatch(/^0 of \d+ emails are back\.$/); expect(going[1]).toMatch(/^1 of \d+ emails are back\.$/); }
  }, 60_000);

  it('an email that is no longer in Trash: the message names how many are back', async () => {
    let refuse = false;
    const batch = reply(routes.batch, (q) => {
      const { items, action } = q.body as { items: Record<string, unknown>[]; action: string };
      if (action === 'restore') refuse = true;
      return answers.ok({ items: items.map((x, i) => ({ ...x, result: action === 'restore' && i === 0 ? 'not_allowed' : 'ok' })), failed_groups: [] });
    });
    await open('/mail', [batch, ...world()]);
    const msg = await tickAnd(3, strings['bulk.trash']);
    await press(msg);
    await waitFor(() => expect(refuse).toBe(true), WAIT);
    await waitFor(() => expect(said().at(-1)!.tone).toBe('warn'), WAIT);
    const last = said().at(-1)!;
    expect(last.tone).toBe('warn');
    expect(last.title).toMatch(/^\d+ of \d+ emails are back\.$/);
    expect(last.body).toBe(strings['undo.moved']);
  });

  it.each([['archive', 'archive'], ['held', undefined]])('an email from %s opened over the Inbox goes back there, never to the Inbox', async (folder, back) => {
    const moves: (string | undefined)[] = [];
    const row = {
      mailbox_id: MB_MAIN, message_id: 'k1', thread_id: 'kt1', folder, from: 'someone@lab.example.test', from_name: 'Lab', to_address_id: null, tag: null, subject: 'Kept', snippet: 'Hello',
      received_at: 1_700_000_000, size: 100, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: null, recipients: null,
      to: ['ada@hoody.email'], cc: [], reply_to: null, rfc_message_id: '<k1@example.test>', in_reply_to: null, text: 'Hello', has_html: false, remote_resources: 0, attachments: [],
      verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' }, verdict_reasons: [], sender_flags: [], codes: [], links: [], encrypted: false, purge_at: null,
    };
    const mine = { when: (q: { path: string }) => q.path.includes('/k1') };
    await renderPage(page, { state: 'many', path: `/mail?group=0&sel=${MB_MAIN}/k1`, rules: [
      reply(routes.message, () => answers.ok({ data: row }), mine),
      reply(routes.messageSet, (q) => { const f = (q.body as { folder?: string }).folder; moves.push(f); return answers.ok({ data: { folder: f } }); }, mine),
      ...world(),
    ] });
    // From Archive the bar has Spam; from Held it lets the email in. Either leaves the folder it stood in.
    const [name, to] = folder === 'archive' ? [strings['reader.spam'], 'spam'] : [strings['inbox.letIn'], 'inbox'];
    await userEvent.click(await inMailBar(name!));
    await waitFor(() => expect(moves).toEqual([to]), WAIT);
    await waitFor(() => expect(said().length).toBeGreaterThan(0), WAIT);
    const msg = said().find((x) => x.action?.label === strings['inbox.undo']);
    if (back === undefined) { expect(msg).toBeUndefined(); return; }
    await press(msg!);
    await waitFor(() => expect(moves).toEqual([to, back]), WAIT);
  });

  it('deleting for good asks first and offers none', async () => {
    await renderPage(page, { state: 'many', path: '/mail?box=trash' });
    await waitFor(() => expect(lines().length).toBeGreaterThan(0), WAIT);
    await userEvent.click(within(lines()[0]!).getByRole('checkbox'));
    await userEvent.click(within(screen.getAllByRole('toolbar')[0]!).getByRole('button', { name: strings['bulk.delete_forever'] }));
    const ask = await screen.findByRole('alertdialog', undefined, WAIT);
    await userEvent.click(within(ask).getByRole('button', { name: strings['bulk.delete_forever'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    expect(said().some((x) => x.action?.label === strings['inbox.undo'])).toBe(false);
  });
});
