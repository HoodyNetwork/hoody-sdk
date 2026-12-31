// drawn: which rows of the list are drawn again after one press is known only to the page itself
// list.onerow.test.tsx: Archive on one email draws that email's row again, not every row of the list: not while the server is asked, and
// not when the email has left. Only an answer that takes long turns the other rows' buttons off, and it gives them back.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as KitModule from '@kit';
import { cleanup, fireEvent, renderPage, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { noPane } from './list.testkit';
import page from './page';
import { HOLD_ALL_MS } from './parts/MailList';
import { routes } from './routes';

const drawn = vi.hoisted(() => ({ at: [] as number[] }));
vi.mock('@kit', async (orig) => {
  const real = await orig<typeof KitModule>();
  // Every row says its time once: each drawing of a row is one call.
  return { ...real, When: ((p: Parameters<typeof real.When>[0]) => { drawn.at.push(Number(p.at)); return real.When(p); }) as typeof real.When };
});

beforeEach(() => { drawn.at.length = 0; });
afterEach(() => { vi.restoreAllMocks(); cleanup(); noPane(); });

const MANY = 25;
const row = (i: number) => ({
  mailbox_id: MB_MAIN, message_id: `n${i}`, thread_id: `nt${i}`, folder: 'inbox', from: 'someone@lab.example.test', from_name: 'Lab', to_address_id: null, tag: null,
  subject: `Email ${i}`, snippet: 'Hello', received_at: 1_700_000_000 - i * 60, size: 100, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false,
  send_id: null, trashed_at: null, recipients: null,
});
const rows = () => [...document.querySelectorAll<HTMLElement>('li[data-row-id]')];
const archive = (i: number) => rows()[i]!.querySelector<HTMLElement>('button[aria-label="Archive"]')!;
const off = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled');
const rest = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

/** The list with its emails; the server answers Archive when `answer` is called. */
async function listed() {
  let answer = (): void => undefined;
  const asked = new Promise<void>((done) => { answer = done; });
  let sent = 0;
  await renderPage(page, { path: '/mail?group=0', rules: [
    reply(routes.messages, () => answers.ok({ items: Array.from({ length: MANY }, (_, i) => row(i)).slice(sent), next_cursor: null })),
    reply(routes.batch, async (q) => {
      const b = q.body as { items: { mailbox_id: string; message_id: string }[] };
      await asked;
      sent = b.items.length;
      return answers.ok({ items: b.items.map((x) => ({ ...x, result: 'ok' })), failed_groups: [] });
    }),
  ] });
  await waitFor(() => expect(rows()).toHaveLength(MANY));
  await rest(700);
  return answer;
}

it('one press on Archive draws one row again, before the answer and after it', async () => {
  // However slow the computer of this test is: the answer counts as a quick one.
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((f: () => void, ms?: number, ...a: unknown[]) => real(f, ms === HOLD_ALL_MS ? 1e6 : ms, ...a)) as typeof setTimeout);
  const answer = await listed();
  const all = new Set(drawn.at), pressed = Math.max(...all);
  expect(all.size, 'each row is counted').toBe(MANY);
  /** The rows nobody pressed that were drawn again since the last question. */
  const others = () => { const n = new Set(drawn.at.filter((at) => at !== pressed)).size; drawn.at.length = 0; return n; };
  others();
  fireEvent.click(archive(0));
  await waitFor(() => expect(off(archive(0)), 'the pressed one goes off').toBe(true));
  const before = others();
  answer();
  await waitFor(() => expect(rows()).toHaveLength(MANY - 1));
  await rest(300);
  expect({ before, after: others() }).toEqual({ before: 0, after: 0 });
}, 30_000);

it('an answer that takes long turns the other rows off, and gives them back', async () => {
  const answer = await listed();
  fireEvent.click(archive(0));
  await waitFor(() => expect(off(archive(5))).toBe(true), { timeout: 5000 });
  answer();
  await waitFor(() => { expect(rows()).toHaveLength(MANY - 1); expect(rows().some((_, i) => off(archive(i)))).toBe(false); }, { timeout: 5000 });
}, 30_000);
