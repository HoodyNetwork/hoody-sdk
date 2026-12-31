// Two questions a mailbox's settings must never lose:
//   - taking it out of its last realm asks each time, also after the question was closed with Back and the mailbox changed since;
//   - a mailbox being deleted cannot be shared: Share is off and says why, also from an address that asks to share it.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { invalidate } from './data';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10_000 };
const T = { timeout: 60_000 };
const REALM = fixtureWorld.realms[0]!.id;
const OWN = fixtureWorld.projects[0]!.id;
const box = (o: Record<string, unknown> = {}) => ({
  id: MB_MAIN, address: 'ada@hoody.email', display_name: 'Ada', signature_text: null, state: 'active', role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
  storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, retention_days: 90, trash_days: 30, realm_ids: [REALM],
  project_id: null, pgp_encrypt_fingerprint: null, revision: 1, is_default: true, ...o,
});
afterEach(() => cleanup());

const lastRealm = async () => {
  const group = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
  return (await within(group).findAllByRole('switch', undefined, WAIT)).find((b) => (b as HTMLInputElement).checked)!;
};
const question = () => screen.queryByText(strings['box.realmsNoneBody']);

describe('taking a mailbox out of its last realm', () => {
  it('asks again after Back and a change of the mailbox', T, async () => {
    let revision = 1;
    const r = await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=sharing`, rules: [reply(routes.mailbox, () => answers.ok(box({ revision, signature_text: `v${revision}` })))] });
    await userEvent.click(await lastRealm());
    await waitFor(() => expect(question()).not.toBeNull(), WAIT);
    await act(async () => { r.router.history.back(); });
    await waitFor(() => expect(question()).toBeNull(), WAIT);
    revision = 2;
    await act(async () => { await invalidate(['mailbox']); });
    await waitFor(async () => expect(await lastRealm()).not.toBeDisabled(), WAIT);
    await userEvent.click(await lastRealm());
    await waitFor(() => expect(question()).not.toBeNull(), WAIT);
  });

  it('stays open after Back and Forward when the mailbox changes', T, async () => {
    let revision = 1;
    const r = await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=sharing`, rules: [reply(routes.mailbox, () => answers.ok(box({ revision, signature_text: `v${revision}` })))] });
    await userEvent.click(await lastRealm());
    await waitFor(() => expect(question()).not.toBeNull(), WAIT);
    await act(async () => { r.router.history.back(); });
    await waitFor(() => expect(question()).toBeNull(), WAIT);
    await act(async () => { r.router.history.forward(); });
    await waitFor(() => expect(question()).not.toBeNull(), WAIT);
    revision = 2;
    await act(async () => { await invalidate(['mailbox']); });
    expect(question()).not.toBeNull();
  });
});

describe('a mailbox being deleted', () => {
  it('cannot be shared: Share is off with the reason, and no address picks a project for it', T, async () => {
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=sharing&share=${OWN}`,
      rules: [reply(routes.mailbox, () => answers.ok(box({ state: 'deleting', restorable: true, restore_until: Math.floor(Date.now() / 1000) + 86_400 })))],
    });
    const share = await screen.findByRole('button', { name: strings['share.go'] }, WAIT);
    await waitFor(() => expect(share).toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(share).toHaveAccessibleDescription(strings['box.deleting']);
    // Nobody can use it now: the line about what sharing gives is not said.
    expect(screen.queryByText(strings['share.projectHelp'])).toBeNull();
    // The chooser takes nothing either, and still says that no project is picked.
    const pick = screen.getByRole('button', { name: new RegExp(strings['share.pick']) });
    expect(pick).toBeDisabled();
    expect(pick).toHaveTextContent(strings['share.pickFirst']);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
