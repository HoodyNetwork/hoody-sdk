// With no sending in the plan, or the account's sending paused, nothing in the compose drawer can be sent, so every
// field and control of the draft is off too; a used-up day still lets a draft be written.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

// Off = not editable: Subject and Message are read-only instead of disabled (their text stays selectable and copyable).
const off = (el: HTMLElement): boolean => el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled') || el.hasAttribute('readonly');

/** Every control of the draft: From, To, Add Cc, Add Bcc, Subject, Message, Attach files, the signature and
 *  unsubscribe switches (Send and Close are the drawer's own). */
async function controls(state: string | undefined, rules?: ReturnType<typeof world>): Promise<HTMLElement[]> {
  await renderPage(page, { ...(state ? { state } : {}), ...(rules ? { rules } : {}), path: '/mail?new=1' });
  const d = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
  await within(d).findByText(strings['compose.sub.new'], undefined, WAIT);
  // The account's limits are read before the drawer can say anything about sending.
  await waitFor(() => expect(within(d).getByRole('button', { name: strings['compose.send'] })).toHaveAttribute('aria-disabled', 'true'), WAIT);
  const w = within(d);
  const one = (role: string, name: string): HTMLElement => w.getAllByRole(role, { name: (n) => n.includes(name) })[0]!;
  // One mailbox only: From is a read-only field, nothing to pick.
  const from = w.queryAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0] ?? w.getByRole('textbox', { name: strings['compose.from'] });
  return [
    from,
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
  it('receive only on the no-server plan: every control is off, the band says receive only with the free server, never Get more', async () => {
    const all = await controls(undefined, world({ solo: true, noServer: true }));
    await waitFor(() => expect(all.filter((c) => !off(c)).map((c) => c.getAttribute('aria-label') ?? c.textContent)).toEqual([]), WAIT);
    const d = screen.getByRole('region', { name: strings['compose.title'] });
    expect(within(d).getAllByText(strings['freeServer.receiveOnly']).length).toBeGreaterThan(0);
    // The way there opens beside the email being written, never in its place.
    expect(within(d).getByRole('link', { name: new RegExp(`^${strings['freeServer.get']}`) })).toHaveAttribute('target', '_blank');
    for (const role of ['button', 'link']) expect(within(d).queryByRole(role, { name: new RegExp(`^${strings['usage.upgrade']}`) })).toBeNull();
  });
  it('receive only, on a mailbox shared with the person: off the same way (no shared-mailbox way round it)', async () => {
    // No mailbox of their own: the draft can only go from the shared one, so nothing but the receive-only rule stops it.
    const all = await controls(undefined, world({ editor: true, sharedOnly: true, noServer: true }));
    const d = screen.getByRole('region', { name: strings['compose.title'] });
    // From is on the shared mailbox (its owner's-limits note shows under From).
    await waitFor(() => expect(d.textContent).toContain(strings['share.ownerLimits']), WAIT);
    await waitFor(() => expect(all.filter((c) => !off(c)).map((c) => c.getAttribute('aria-label') ?? c.textContent)).toEqual([]), WAIT);
  });
  it('sendsCapped: the draft stays editable', async () => {
    const all = await controls('sendsCapped');
    const [, to, , , subject, body] = all;
    for (const f of [to!, subject!, body!]) expect(off(f)).toBe(false);
  });
});
