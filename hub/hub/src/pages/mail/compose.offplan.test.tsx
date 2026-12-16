// With no sending in the plan, or the account's sending paused, nothing in the compose drawer can be sent, so every
// field and control of the draft is off too; a used-up day still lets a draft be written.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

// Off = not editable: Subject and Message are read-only instead of disabled (their text stays selectable and copyable).
const off = (el: HTMLElement): boolean => el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled') || el.hasAttribute('readonly');

/** Every control of the draft: From, To, Add Cc, Add Bcc, Subject, Message, Attach files, the signature and
 *  unsubscribe switches (Send and Close are the drawer's own). */
async function controls(state: string): Promise<HTMLElement[]> {
  await renderPage(page, { state, path: '/mail?new=1' });
  const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
  await within(d).findByText(strings['compose.sub.new'], undefined, WAIT);
  // The account's limits are read before the drawer can say anything about sending.
  await waitFor(() => expect(within(d).getByRole('button', { name: strings['compose.send'] })).toHaveAttribute('aria-disabled', 'true'), WAIT);
  const w = within(d);
  const one = (role: string, name: string): HTMLElement => w.getAllByRole(role, { name: (n) => n.includes(name) })[0]!;
  return [
    one('button', strings['compose.from']),
    one('textbox', strings['compose.to']),
    one('button', strings['compose.addCc']),
    one('button', strings['compose.addBcc']),
    w.getByRole('textbox', { name: strings['compose.subject'] }),
    w.getByRole('textbox', { name: strings['compose.body'] }),
    one('button', strings['attach.add']),
    w.getByRole('switch', { name: strings['compose.signature'] }),
    w.getByRole('switch', { name: strings['compose.unsub'] }),
  ];
}

describe('compose controls when nothing can be sent', () => {
  for (const state of ['notEntitled', 'suspended']) {
    it(`${state}: every control of the draft is off`, async () => {
      const all = await controls(state);
      await waitFor(() => expect(all.filter((c) => !off(c)).map((c) => c.getAttribute('aria-label') ?? c.textContent)).toEqual([]), WAIT);
    });
  }
  it('sendsCapped: the draft stays editable', async () => {
    const all = await controls('sendsCapped');
    const [, to, , , subject, body] = all;
    for (const f of [to!, subject!, body!]) expect(off(f)).toBe(false);
  });
});
