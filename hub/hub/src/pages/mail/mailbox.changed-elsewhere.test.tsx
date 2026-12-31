// Mailbox settings changed somewhere else (another tab, another person, a key) while this page shows them:
//   - a save sends only the fields the person changed, and a field they left alone shows the newer value;
//   - what is typed during a save stays, and is not saved with it; leaving the page asks about it first;
//   - a name save answered after a newer mailbox was is never laid over that one;
//   - the AI filter's Test is off while a save of the filter is out or may have gone through;
//   - realms, Keep email for and Trash name the revision they were chosen on: a mailbox changed since is refused, shown
//     again, and a choice that is shorter by now asks first;
//   - the auto-reply, which the API only takes whole, is read again right before a save: a newer one is shown first;
//   - while a save of a section may have gone through, that section sends nothing: its button is Check again, which only
//     reads; once settled (or no longer tracked) the edits start from a new read, and only then can Save send;
//   - a lost answer is proved by a cleared field too, and never by a field the read leaves out.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, renderPage, screen, userEvent, waitFor, within, type RenderedPage } from '@app/testing';
import { answers, CoreQueryProvider, coreSource, fixtureWorld, reply, type FixtureRule } from '@core';
import kit from '@kit/strings.en.json';
import { invalidate, mailTable, mark } from './data';
import { MB_MAIN, MB_WORK, PROJECT_SHARED, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import { openArea } from './mailbox.testkit';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[], errors: [] as unknown[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return {
    ...m,
    showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; },
    showErrorToast: (_title: string, error: unknown) => { log.errors.push(error); return 'toast-e'; },
  };
});

const WAIT = { timeout: 10_000 };
const T = { timeout: 60_000 };
type Row = Record<string, unknown>;
beforeEach(() => { log.toasts.length = 0; log.errors.length = 0; });
afterEach(() => cleanup());

const REALM = fixtureWorld.realms[0]!.id;
const box = (o: Row = {}): Row => ({
  id: MB_MAIN, address: 'ada@hoody.email', display_name: 'Ada', signature_text: 'Old signature', state: 'active', role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
  storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, retention_days: 90, trash_days: 30, realm_ids: [REALM],
  project_id: null, pgp_encrypt_fingerprint: null, revision: 1, is_default: true, ...o,
});
const section = async (title: string): Promise<HTMLElement> => (await screen.findByRole('heading', { name: title }, WAIT)).closest('section') as HTMLElement;
/** The identity section once the mailbox is read (its loading form is another element). */
const identity = async (): Promise<HTMLElement> => (await screen.findByRole('textbox', { name: new RegExp(strings['box.displayName']) }, WAIT)).closest('section') as HTMLElement;
const field = (s: HTMLElement, name: string) => within(s).findByRole('textbox', { name: new RegExp(name) }, WAIT);
const save = (s: HTMLElement) => within(s).getByRole('button', { name: strings['box.save'] });
const noSave = (s: HTMLElement) => expect(within(s).queryByRole('button', { name: strings['box.save'] })).toBeNull();
/** The section's own Check again (its footer's: after the band's, where the section has one). */
const checkAgain = async (s: HTMLElement) => (await within(s).findAllByRole('button', { name: strings['held.check'] }, WAIT)).at(-1)!;
const stopTracking = async () => {
  // It waits while a check is out.
  await waitFor(() => expect(screen.getByRole('button', { name: kit['held.dismiss'] })).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  await userEvent.click(screen.getByRole('button', { name: kit['held.dismiss'] }));
  await userEvent.click(within(await screen.findByRole('alertdialog', undefined, WAIT)).getByRole('button', { name: kit['held.dismissGo'] }));
};
/** A mailbox save as an earlier build sent it: its lock is the exact fields, and no read of its own proves it. */
async function earlierSave(id: string, patch: Row) {
  const earlier = coreSource('mail', { reads: {}, changes: { mailboxSet: { ...mailTable.changes!.mailboxSet!, reads: [], lockKey: (v: { id: string; patch: Row }) => ({ id: v.id, keys: Object.keys(v.patch).sort().join(',') }) } as never } });
  const old = renderHook(() => earlier.useMutation('mailboxSet'), { wrapper: ({ children }) => <CoreQueryProvider>{children}</CoreQueryProvider> });
  await act(async () => { await old.result.current.mutateAsync({ id, patch } as never); });
}
const days = (n: number): string => strings[n === 1 ? 'addr.days_one' : 'addr.days_other'].replace('{{count}}', String(n));

/** One mailbox on a server that keeps it as the API does: `if_revision` refused when it is not the current one. */
function server(first: Row = {}) {
  const s = { box: box(first), bodies: [] as Row[], reads: 0, fail: false, gate: undefined as Promise<void> | undefined, lose: undefined as (() => void) | undefined };
  const rules: FixtureRule[] = [
    // `fail`: no read of the mailbox answers.
    reply(routes.mailbox, () => { s.reads++; return s.fail ? answers.refused(500, 'SERVER_ERROR') : answers.ok(s.box); }),
    reply(routes.mailboxSet, async (r) => {
      const { if_revision: shown, ...patch } = r.body as Row;
      s.bodies.push(r.body as Row);
      await s.gate;
      if (shown !== undefined && shown !== s.box.revision) return answers.refused(409, 'MAIL_MAILBOX_CHANGED');
      s.box = { ...s.box, ...patch, revision: Number(s.box.revision) + 1 };
      // `lose`: saved, but the answer never comes (it runs what happens before anyone reads again).
      if (s.lose) { s.lose(); return answers.lost(); }
      return answers.ok(s.box);
    }),
  ];
  /** Changed somewhere else; this page has not read it yet. */
  const elsewhere = (p: Row) => { s.box = { ...s.box, ...p, revision: Number(s.box.revision) + 1 }; };
  return { s, rules, elsewhere };
}

describe('name and signature', () => {
  const PATH = `/mail/addresses/${MB_MAIN}?section=identity`;

  it('saving the name sends the name alone: a signature changed elsewhere stays', T, async () => {
    const { s, rules, elsewhere } = server();
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    await userEvent.type(await field(sec, strings['box.displayName']), ' Lovelace');
    elsewhere({ signature_text: 'New signature' });
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ display_name: 'Ada Lovelace' }]), WAIT);
    await waitFor(async () => expect(await field(sec, strings['box.signature'])).toHaveValue('New signature'), WAIT);
    await waitFor(() => expect(within(sec).queryByRole('button', { name: strings['box.save'] })).toBeNull(), WAIT);
  });

  it('a field left alone shows the re-read value and is no edit; an edited one keeps what was typed', T, async () => {
    const { rules, elsewhere } = server();
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    elsewhere({ signature_text: 'New signature' });
    await act(async () => { await invalidate(['mailbox']); });
    await waitFor(async () => expect(await field(sec, strings['box.signature'])).toHaveValue('New signature'), WAIT);
    expect(within(sec).queryByRole('button', { name: strings['box.save'] })).toBeNull();
    await userEvent.type(name, 'x');
    elsewhere({ display_name: 'Grace' });
    await act(async () => { await invalidate(['mailbox']); });
    expect(name).toHaveValue('Adax');
    // The newer name is under the edit: the card says so.
    expect(await within(sec).findByText(strings['box.changed'], undefined, WAIT)).toBeInTheDocument();
    // Taken back to what it started from: no edit any more, so it shows what is saved now.
    await userEvent.type(name, '{Backspace}');
    await waitFor(() => expect(name).toHaveValue('Grace'), WAIT);
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
    expect(within(sec).queryByRole('button', { name: strings['box.save'] })).toBeNull();
  });

  it('what is typed during a save stays, and Save offers it again', T, async () => {
    const { s, rules } = server();
    let open!: () => void;
    s.gate = new Promise((r) => { open = r; });
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    const sig = await field(sec, strings['box.signature']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toHaveLength(1), WAIT);
    // While it is out: a longer signature, and the old name typed again over the one being saved.
    await userEvent.type(sig, '!');
    await userEvent.type(name, '{Backspace}{Backspace}');
    await act(async () => { open(); await s.gate; });
    await waitFor(() => expect(save(sec)).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(name).toHaveValue('Ada');
    expect(sig).toHaveValue('Old signature!');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ display_name: 'Ada L' }, { display_name: 'Ada', signature_text: 'Old signature!' }]), WAIT);
  });

  it('the old name typed back during a save whose answer was lost stays an edit once a read shows that save', T, async () => {
    const { s, rules } = server();
    let open!: () => void;
    s.gate = new Promise((r) => { open = r; });
    s.lose = () => undefined;
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toHaveLength(1), WAIT);
    await userEvent.type(name, '{Backspace}{Backspace}');
    const before = s.reads;
    await act(async () => { open(); await s.gate; });
    await waitFor(() => expect(s.reads).toBeGreaterThan(before), WAIT);
    await waitFor(() => expect(screen.queryByText(strings['held.setting'])).toBeNull(), WAIT);
    s.lose = undefined;
    await waitFor(() => expect(save(sec)).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(name).toHaveValue('Ada');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ display_name: 'Ada L' }, { display_name: 'Ada' }]), WAIT);
    await waitFor(() => expect(within(sec).queryByRole('button', { name: strings['box.save'] })).toBeNull(), WAIT);
  });

  it('while a name save may have gone through nothing is sent: the button is Check again, and only reads', T, async () => {
    const { s, rules } = server();
    // Saved, its answer lost, and the name changed elsewhere before this page could read it.
    s.lose = () => { s.box = { ...s.box, display_name: 'Marie', revision: 3 }; };
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    await userEvent.type(await field(sec, strings['box.displayName']), ' L');
    await userEvent.click(save(sec));
    expect(await screen.findByText(strings['held.setting'], undefined, WAIT)).toBeInTheDocument();
    s.lose = undefined;
    await userEvent.type(await field(sec, strings['box.signature']), '!');
    const before = s.reads;
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(s.reads).toBeGreaterThan(before), WAIT);
    noSave(sec);
    expect(s.bodies).toEqual([{ display_name: 'Ada L' }]);
    expect(s.box.display_name).toBe('Marie');
  });

  it('a check that proves the save sends nothing either; Save then sends only what differs from the new read', T, async () => {
    const { s, rules } = server();
    // Saved, the answer lost, and the reads that would prove it fail too.
    s.lose = () => { s.fail = true; };
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await checkAgain(sec);
    s.lose = undefined;
    // The old name typed back over the one that may be saved, and a longer signature.
    await userEvent.type(name, '{Backspace}{Backspace}');
    await userEvent.type(await field(sec, strings['box.signature']), '!');
    noSave(sec);
    s.fail = false;
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(save(sec)).toBeInTheDocument(), WAIT);
    expect(s.bodies).toEqual([{ display_name: 'Ada L' }]);
    expect(name).toHaveValue('Ada');
    // The name saved now is this page's own save, not a change made elsewhere.
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ display_name: 'Ada L' }, { display_name: 'Ada', signature_text: 'Old signature!' }]), WAIT);
    await waitFor(() => noSave(sec), WAIT);
  });

  it('two saves an earlier build held, each under a lock of its own: with one proved the other still keeps the card from sending', T, async () => {
    const { s, rules } = server();
    s.lose = () => undefined;
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    await earlierSave(MB_MAIN, { display_name: 'Ada L', signature_text: 'Mine' });
    await earlierSave(MB_MAIN, { display_name: 'Ada M', signature_text: 'Mine', plus_addressing: false });
    // The first one's values are what is saved now: a read proves that one, never the second.
    s.lose = undefined;
    s.box = { ...s.box, display_name: 'Ada L', plus_addressing: true, revision: 4 };
    await userEvent.type(await field(sec, strings['box.signature']), '!');
    const before = s.reads;
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(s.reads).toBeGreaterThan(before + 1), WAIT);
    expect(await checkAgain(sec)).toBeInTheDocument();
    noSave(sec);
    expect(s.bodies).toHaveLength(2);
    // The one left, no longer tracked: the card can save again.
    await stopTracking();
    await waitFor(() => expect(save(sec)).toBeInTheDocument(), WAIT);
    expect(s.bodies).toHaveLength(2);
  });

  it('Stop tracking starts the edits from a new read: a name typed back is no edit, and never undoes a later change', T, async () => {
    const { s, rules, elsewhere } = server();
    // Never saved, and no answer.
    s.lose = () => { s.box = { ...s.box, display_name: 'Ada' }; };
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await checkAgain(sec);
    s.lose = undefined;
    await userEvent.type(name, '{Backspace}{Backspace}');
    await stopTracking();
    await waitFor(() => expect(within(sec).queryByRole('button', { name: strings['held.check'] })).toBeNull(), WAIT);
    noSave(sec);
    elsewhere({ display_name: 'Marie' });
    await act(async () => { await invalidate(['mailbox']); });
    await waitFor(() => expect(name).toHaveValue('Marie'), WAIT);
    await userEvent.type(await field(sec, strings['box.signature']), '!');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ display_name: 'Ada L' }, { signature_text: 'Old signature!' }]), WAIT);
  });

  it('a name changed elsewhere before an unanswered save was settled: the card says so over the kept edit, and Discard takes the newer one', T, async () => {
    const { s, rules } = server();
    s.lose = () => { s.box = { ...s.box, display_name: 'Marie', revision: 3 }; };
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await checkAgain(sec);
    s.lose = undefined;
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
    await stopTracking();
    expect(await within(sec).findByText(strings['box.changed'], undefined, WAIT)).toBeInTheDocument();
    expect(name).toHaveValue('Ada L');
    expect(save(sec)).toBeInTheDocument();
    expect(s.bodies).toHaveLength(1);
    await userEvent.click(within(sec).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(name).toHaveValue('Marie'), WAIT);
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
    noSave(sec);
  });

  it('Stop tracking while the mailbox cannot be read: still nothing to send, until Check again has read it', T, async () => {
    const { s, rules } = server();
    s.lose = () => { s.fail = true; };
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    await userEvent.type(await field(sec, strings['box.displayName']), ' L');
    await userEvent.type(await field(sec, strings['box.signature']), '!');
    await userEvent.click(save(sec));
    await checkAgain(sec);
    s.lose = undefined;
    const before = s.reads;
    await stopTracking();
    await waitFor(() => expect(s.reads).toBeGreaterThan(before), WAIT);
    noSave(sec);
    // It went through: both edits are what is saved, so nothing is left to save.
    s.fail = false;
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(within(sec).queryByRole('button', { name: strings['held.check'] })).toBeNull(), WAIT);
    noSave(sec);
    expect(s.bodies).toHaveLength(1);
  });

  it('Stop tracking with nothing typed while the mailbox cannot be read: the card offers Check again until it has been read', T, async () => {
    const { s, rules } = server();
    s.lose = () => { s.fail = true; };
    const { queryClient } = await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    const cardCheck = () => within(sec).queryByRole('button', { name: strings['held.check'] });
    await earlierSave(MB_MAIN, { display_name: 'Ada L', signature_text: 'Mine' });
    // While the save is tracked its band has the button, and the card needs none.
    expect(await screen.findByText(strings['held.setting'], undefined, WAIT)).toBeInTheDocument();
    expect(cardCheck()).toBeNull();
    const before = s.reads;
    await stopTracking();
    // The read that would settle the card has failed.
    await waitFor(() => expect(s.reads).toBeGreaterThan(before), WAIT);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0), WAIT);
    const again = await checkAgain(sec);
    noSave(sec);
    s.fail = false;
    await userEvent.click(again);
    await waitFor(async () => expect(await field(sec, strings['box.displayName'])).toHaveValue('Ada L'), WAIT);
    await waitFor(() => expect(cardCheck()).toBeNull(), WAIT);
    expect(s.bodies).toHaveLength(1);
  });

  it('an unanswered save of another mailbox is named by its band, and does not keep this one from saving', T, async () => {
    const { s, rules } = server();
    s.lose = () => undefined;
    // `is_default` comes with the default mailbox alone: any other carries none (a false is no answer of the API).
    const lists = reply(routes.mailboxes, () => answers.ok({ items: [s.box, box({ id: MB_WORK, address: 'work@hoody.email', is_default: undefined })] }));
    await renderPage(page, { path: PATH, rules: [lists, ...rules] });
    const sec = await identity();
    await earlierSave(MB_WORK, { display_name: 'Ada at work', signature_text: 'Mine' });
    s.lose = undefined;
    s.bodies.length = 0;
    s.box = box();
    expect(await screen.findByText(strings['held.settingOf'].replace('{{address}}', 'work@hoody.email'), undefined, WAIT)).toBeInTheDocument();
    await userEvent.type(await field(sec, strings['box.displayName']), ' L');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ display_name: 'Ada L' }]), WAIT);
  });

  it('a later save\'s answer is newer than what an earlier save stored: a name changed elsewhere between them is shown', T, async () => {
    const { s, rules, elsewhere } = server();
    // Every read after the first never comes: only the saves' answers say what is saved.
    let reads = 0;
    const once = reply(routes.mailbox, () => ((reads += 1) === 1 ? answers.ok(s.box) : new Promise<never>(() => undefined)));
    await renderPage(page, { path: PATH, rules: [once, ...rules.slice(1)] });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await waitFor(() => expect(within(sec).queryByRole('button', { name: strings['box.save'] })).toBeNull(), WAIT);
    expect(name).toHaveValue('Ada L');
    elsewhere({ display_name: 'Marie' });
    await userEvent.type(await field(sec, strings['box.signature']), '!');
    await userEvent.click(save(sec));
    await waitFor(() => expect(name).toHaveValue('Marie'), WAIT);
    expect(s.bodies).toEqual([{ display_name: 'Ada L' }, { signature_text: 'Old signature!' }]);
    expect(within(sec).queryByRole('button', { name: strings['box.save'] })).toBeNull();
  });

  it.each([
    ['with more typed meanwhile the card says so, and the edit stays', ' L'],
    ['with nothing more typed the newer name shows', ''],
  ] as const)('a name saved first and answered last never hides the name changed elsewhere after it: %s', T, async (_what, more) => {
    const { s, rules, elsewhere } = server({ realm_ids: [], project_id: PROJECT_SHARED });
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    // The name is stored at once and answered last, with the mailbox as that save left it; the page's own re-reads never come.
    const late = reply(routes.mailboxSet, async (r) => {
      const patch = r.body as Row;
      s.bodies.push(patch);
      const now = { ...s.box, ...patch, revision: Number(s.box.revision) + 1 };
      s.box = now;
      if ('display_name' in patch) await gate;
      return answers.ok(now);
    });
    let reads = 0;
    const once = reply(routes.mailbox, () => ((reads += 1) === 1 ? answers.ok(s.box) : new Promise<never>(() => undefined)));
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity`, rules: [once, late, ...rules] });
    let sec = await identity();
    let name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, '!');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ display_name: 'Ada!' }]), WAIT);
    if (more) await userEvent.type(name, more);
    elsewhere({ display_name: 'Marie' });
    await openArea(strings['share.title']);
    // Stop sharing answers first, with the newer name: from then on the mailbox is shared with nobody, and has no menu.
    const menu = () => within(screen.getByRole('region', { name: strings['share.title'] })).queryByRole('button', { name: /More actions/ });
    await waitFor(() => expect(menu()).not.toBeNull(), WAIT);
    await userEvent.click(menu()!);
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['share.stop']) }, WAIT));
    await userEvent.click(within(await screen.findByRole('alertdialog', undefined, WAIT)).getByRole('button', { name: strings['share.stop'] }));
    await waitFor(() => expect(menu()).toBeNull(), WAIT);
    // Back on the name: what was typed there is kept behind the other tab.
    await openArea(strings['box.identity']);
    sec = await identity();
    name = await field(sec, strings['box.displayName']);
    expect(name).toHaveValue(`Ada!${more}`);
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
    await act(async () => { open(); await gate; });
    if (more) {
      expect(await within(sec).findByText(strings['box.changed'], undefined, WAIT)).toBeInTheDocument();
      expect(name).toHaveValue(`Ada!${more}`);
    } else {
      await waitFor(() => expect(name).toHaveValue('Marie'), WAIT);
      noSave(sec);
    }
    expect(s.bodies).toEqual([{ display_name: 'Ada!' }, { project_id: null }]);
  });

  it('a cleared signature is sent as null, alone', T, async () => {
    const { s, rules } = server();
    await renderPage(page, { path: PATH, rules });
    const sec = await identity();
    await userEvent.clear(await field(sec, strings['box.signature']));
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toEqual([{ signature_text: null }]), WAIT);
  });
});

describe('AI filter', () => {
  it('saving the rules sends the rules alone: a filter turned off elsewhere stays off', T, async () => {
    const bodies: unknown[] = [];
    let saved: Row = { mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: '', strict_mode: false, updated_at: null, available: true };
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=filter`,
      rules: [
        reply(routes.aiFilter, () => answers.ok(saved)),
        reply(routes.aiFilterSet, (r) => { bodies.push(r.body); saved = { ...saved, ...(r.body as Row) }; return answers.ok(saved); }),
      ],
    });
    const sec = await section(strings['aifilter.title']);
    await userEvent.type(await field(sec, strings['aifilter.rulesIn']), '!');
    saved = { ...saved, enabled_in: false };
    await userEvent.click(save(sec));
    await waitFor(() => expect(bodies).toEqual([{ rules_in: 'Keep receipts!' }]), WAIT);
    await waitFor(() => expect(within(sec).getByRole('switch', { name: strings['aifilter.in'] })).not.toBeChecked(), WAIT);
  });

  it('rules changed elsewhere before an unanswered save was settled: the card says so over the kept edit, and Save keeps it', T, async () => {
    const bodies: unknown[] = [];
    let saved: Row = { mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: '', strict_mode: false, updated_at: null, available: true };
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=filter`,
      rules: [
        reply(routes.aiFilter, () => answers.ok(saved)),
        reply(routes.aiFilterSet, (r) => {
          bodies.push(r.body);
          saved = { ...saved, ...(r.body as Row) };
          if (bodies.length > 1) return answers.ok(saved);
          // The first one's answer is lost, and the rules are changed elsewhere before this page reads them.
          saved = { ...saved, rules_in: 'Keep invoices' };
          return answers.lost();
        }),
      ],
    });
    const sec = await section(strings['aifilter.title']);
    const rulesIn = await field(sec, strings['aifilter.rulesIn']);
    await userEvent.type(rulesIn, '!');
    await userEvent.click(save(sec));
    await checkAgain(sec);
    await stopTracking();
    expect(await within(sec).findByText(strings['box.changed'], undefined, WAIT)).toBeInTheDocument();
    expect(rulesIn).toHaveValue('Keep receipts!');
    expect(bodies).toHaveLength(1);
    await userEvent.click(save(sec));
    await waitFor(() => expect(bodies).toEqual([{ rules_in: 'Keep receipts!' }, { rules_in: 'Keep receipts!' }]), WAIT);
    await waitFor(() => expect(within(sec).queryByText(strings['box.changed'])).toBeNull(), WAIT);
  });

  const testButton = () => screen.getByRole('button', { name: strings['aifilter.test'] });
  const testIsOn = () => waitFor(() => expect(testButton()).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  const testIsOff = (why: string) => {
    expect(testButton()).toHaveAttribute('aria-disabled', 'true');
    expect(testButton()).toHaveAccessibleDescription(why);
  };

  it('Test is off while a save is out, also with the old rules typed back over it: it would run the rules being saved', T, async () => {
    let puts = 0;
    let tests = 0;
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    let saved: Row = { mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: '', strict_mode: false, updated_at: null, available: true };
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=filter`,
      rules: [
        reply(routes.aiFilter, () => answers.ok(saved)),
        reply(routes.aiFilterSet, async (r) => { puts++; saved = { ...saved, ...(r.body as Row) }; await gate; return answers.ok(saved); }),
        reply(routes.aiFilterTest, () => { tests++; return answers.ok({ verdict: 'keep', reason: null }); }),
      ],
    });
    const sec = await section(strings['aifilter.title']);
    const rulesIn = await field(sec, strings['aifilter.rulesIn']);
    await testIsOn();
    await userEvent.type(rulesIn, '!');
    await userEvent.click(save(sec));
    await waitFor(() => expect(puts).toBe(1), WAIT);
    await userEvent.type(rulesIn, '{Backspace}');
    expect(rulesIn).toHaveValue('Keep receipts');
    testIsOff(strings['aifilter.saveFirst']);
    await userEvent.click(testButton());
    // Stored: what is typed is an edit of it now, and Test comes back once the page shows what is saved.
    await act(async () => { open(); await gate; });
    await waitFor(() => expect(within(sec).getByRole('button', { name: 'Discard' })).toBeEnabled(), WAIT);
    testIsOff(strings['aifilter.saveFirst']);
    await userEvent.click(within(sec).getByRole('button', { name: 'Discard' }));
    await testIsOn();
    expect(rulesIn).toHaveValue('Keep receipts!');
    // The press above sent nothing.
    expect(tests).toBe(0);
  });

  it('Test is off while a save may have gone through, on a page opened again too, until Check again has settled it', T, async () => {
    const s = { puts: 0, fail: false };
    let saved: Row = { mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: '', strict_mode: false, updated_at: null, available: true };
    const path = `/mail/addresses/${MB_MAIN}?section=filter`;
    const { router } = await renderPage(page, {
      path,
      rules: [
        reply(routes.aiFilter, () => (s.fail ? answers.refused(500, 'SERVER_ERROR') : answers.ok(saved))),
        // Stored, its answer lost, and the reads that would prove it fail too.
        reply(routes.aiFilterSet, (r) => { s.puts++; saved = { ...saved, ...(r.body as Row) }; s.fail = true; return answers.lost(); }),
      ],
    });
    const before = await section(strings['aifilter.title']);
    await userEvent.type(await field(before, strings['aifilter.rulesIn']), '!');
    await userEvent.click(save(before));
    await checkAgain(before);
    expect(testButton()).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { await router.navigate({ to: '/mail/addresses' as never }); });
    await waitFor(() => expect(before).not.toBeInTheDocument(), WAIT);
    await act(async () => { await router.navigate({ href: path } as never); });
    // Nothing typed here, and the old rules on the page: only the unanswered save says that Test may run others.
    const sec = await section(strings['aifilter.title']);
    expect(await field(sec, strings['aifilter.rulesIn'])).toHaveValue('Keep receipts');
    noSave(sec);
    await waitFor(() => testIsOff(strings['held.setting']), WAIT);
    s.fail = false;
    await userEvent.click(await checkAgain(sec));
    await testIsOn();
    expect(await field(sec, strings['aifilter.rulesIn'])).toHaveValue('Keep receipts!');
    expect(s.puts).toBe(1);
  });

  it('Stop tracking with nothing typed while the filter cannot be read: Check again stays, and Test waits for what it reads', T, async () => {
    const s = { puts: 0, reads: 0, fail: false };
    let saved: Row = { mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: '', strict_mode: false, updated_at: null, available: true };
    const path = `/mail/addresses/${MB_MAIN}?section=filter`;
    const { router, queryClient } = await renderPage(page, {
      path,
      rules: [
        reply(routes.aiFilter, () => { s.reads++; return s.fail ? answers.refused(500, 'SERVER_ERROR') : answers.ok(saved); }),
        // Stored, its answer lost, and the reads that would prove it fail too.
        reply(routes.aiFilterSet, (r) => { s.puts++; saved = { ...saved, ...(r.body as Row) }; s.fail = true; return answers.lost(); }),
      ],
    });
    const first = await section(strings['aifilter.title']);
    await userEvent.type(await field(first, strings['aifilter.rulesIn']), '!');
    await userEvent.click(save(first));
    await checkAgain(first);
    // Opened again: nothing is typed here, and the old rules show.
    await act(async () => { await router.navigate({ to: '/mail/addresses' as never }); });
    await waitFor(() => expect(first).not.toBeInTheDocument(), WAIT);
    await act(async () => { await router.navigate({ href: path } as never); });
    const sec = await section(strings['aifilter.title']);
    expect(await field(sec, strings['aifilter.rulesIn'])).toHaveValue('Keep receipts');
    await waitFor(() => expect(queryClient.isFetching()).toBe(0), WAIT);
    const before = s.reads;
    await stopTracking();
    // The band is gone, and the read that would settle the card has failed.
    await waitFor(() => expect(s.reads).toBeGreaterThan(before), WAIT);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0), WAIT);
    const again = await checkAgain(sec);
    testIsOff(strings['held.setting']);
    s.fail = false;
    await userEvent.click(again);
    await testIsOn();
    expect(await field(sec, strings['aifilter.rulesIn'])).toHaveValue('Keep receipts!');
    expect(within(sec).queryByRole('button', { name: strings['held.check'] })).toBeNull();
    expect(s.puts).toBe(1);
  });
});

describe('realms, Keep email for and Trash', () => {
  const pick = async (label: string, option: string) => {
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(label) }, WAIT));
    await userEvent.click(await screen.findByRole('option', { name: option }, WAIT));
  };

  it('a realm switch on an old page is refused, never put over the newer list; the next press is made on that list', T, async () => {
    const other = fixtureWorld.realms[1]!.id;
    const { s, rules, elsewhere } = server({ realm_ids: [REALM, other] });
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=sharing`, rules });
    const group = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
    const on = () => within(group).getAllByRole('switch').filter((b) => (b as HTMLInputElement).checked);
    await waitFor(() => expect(on()).toHaveLength(2), WAIT);
    // Taken out of the second realm elsewhere: the page still shows both.
    elsewhere({ realm_ids: [REALM] });
    const free = within(group).getAllByRole('switch').find((b) => !(b as HTMLInputElement).checked);
    await userEvent.click(free ?? on()[1]!);
    await waitFor(() => expect(s.bodies).toHaveLength(1), WAIT);
    expect(s.bodies[0]).toMatchObject({ if_revision: 1 });
    await waitFor(() => expect(log.toasts.map((x) => x.body)).toContain(strings['refusal.MAIL_MAILBOX_CHANGED']), WAIT);
    expect(s.box.realm_ids).toEqual([REALM]);
    await waitFor(() => expect(on()).toHaveLength(1), WAIT);
  });

  it('two changes one after the other are both saved: the second is made on what the first left', T, async () => {
    const { s, rules } = server({ realm_ids: [] });
    // The page's own re-read after a save never comes: only the save's answer says what it left.
    let reads = 0;
    const once = reply(routes.mailbox, () => ((reads += 1) === 1 ? answers.ok(s.box) : new Promise<never>(() => undefined)));
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=sharing`, rules: [once, ...rules.slice(1)] });
    const group = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
    const boxes = () => within(group).getAllByRole('switch') as HTMLInputElement[];
    await waitFor(() => expect(boxes().length).toBeGreaterThan(1), WAIT);
    await userEvent.click(boxes()[0]!);
    await waitFor(() => expect(boxes()[0]).toBeChecked(), WAIT);
    await waitFor(() => expect(boxes()[1]).not.toBeDisabled(), WAIT);
    await userEvent.click(boxes()[1]!);
    await waitFor(() => expect(boxes()[1]).toBeChecked(), WAIT);
    expect(s.box.realm_ids).toHaveLength(2);
    expect(log.toasts).toEqual([]);
    expect(log.errors).toEqual([]);
  });

  it('a realm switch right after Stop sharing is saved: it names the revision sharing left', T, async () => {
    const { s, rules } = server({ realm_ids: [], project_id: PROJECT_SHARED });
    // The page's own re-read never comes: only the answer of Stop sharing says what it left.
    let reads = 0;
    const once = reply(routes.mailbox, () => ((reads += 1) === 1 ? answers.ok(s.box) : new Promise<never>(() => undefined)));
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=sharing`, rules: [once, ...rules.slice(1)] });
    const region = await screen.findByRole('region', { name: strings['share.title'] }, WAIT);
    await userEvent.click(await within(region).findByRole('button', { name: /More actions/ }, WAIT));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['share.stop']) }, WAIT));
    const d = await screen.findByRole('alertdialog', undefined, WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['share.stop'] }));
    await waitFor(() => expect(s.bodies).toEqual([{ project_id: null }]), WAIT);
    const group = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
    const first = () => within(group).getAllByRole('switch')[0]!;
    await waitFor(() => expect(first()).not.toBeDisabled(), WAIT);
    await userEvent.click(first());
    await waitFor(() => expect(first()).toBeChecked(), WAIT);
    expect(s.bodies[1]).toMatchObject({ if_revision: 2 });
    expect(log.toasts).toEqual([]);
  });

  it('an answer that arrives late never replaces a newer one: the name saved meanwhile stays, and the next switch names its revision', T, async () => {
    const { s, rules } = server({ realm_ids: [], project_id: PROJECT_SHARED });
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    // Stop sharing is saved first and answers last; the page's own re-reads never come.
    const late = reply(routes.mailboxSet, async (r) => {
      const { if_revision: shown, ...patch } = r.body as Row;
      s.bodies.push(r.body as Row);
      if (shown !== undefined && shown !== s.box.revision) return answers.refused(409, 'MAIL_MAILBOX_CHANGED');
      const now = { ...s.box, ...patch, revision: Number(s.box.revision) + 1 };
      s.box = now;
      if ('project_id' in patch) await gate;
      return answers.ok(now);
    });
    let reads = 0;
    const once = reply(routes.mailbox, () => ((reads += 1) === 1 ? answers.ok(s.box) : new Promise<never>(() => undefined)));
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=sharing`, rules: [once, late, ...rules] });
    const region = await screen.findByRole('region', { name: strings['share.title'] }, WAIT);
    await userEvent.click(await within(region).findByRole('button', { name: /More actions/ }, WAIT));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['share.stop']) }, WAIT));
    await userEvent.click(within(await screen.findByRole('alertdialog', undefined, WAIT)).getByRole('button', { name: strings['share.stop'] }));
    await waitFor(() => expect(s.bodies).toHaveLength(1), WAIT);
    await openArea(strings['box.identity']);
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toHaveLength(2), WAIT);
    await waitFor(() => noSave(sec), WAIT);
    await act(async () => { open(); await gate; });
    expect(name).toHaveValue('Ada L');
    await openArea(strings['share.title']);
    const group = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
    const first = () => within(group).getAllByRole('switch')[0]!;
    await waitFor(() => expect(first()).not.toBeDisabled(), WAIT);
    await userEvent.click(first());
    await waitFor(() => expect(first()).toBeChecked(), WAIT);
    expect(s.bodies[2]).toMatchObject({ if_revision: 3 });
    expect(log.toasts).toEqual([]);
  });

  it.each([
    ['box.retention', { retention_days: null }, 30, { retention_days: 30, if_revision: 1 }],
    ['box.trashDays', { trash_days: null }, 7, { trash_days: 7, if_revision: 1 }],
  ] as const)('%s: a number in place of the plan\'s default asks first, also the plan\'s own as last read (the plan can keep mail longer by now)', T, async (label, own, n, body) => {
    const { s, rules } = server(own);
    const usage = reply(routes.usage, () => answers.ok({
      tier: 'no_server', resets_at: 1_900_000_000, sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
      items: [...usageItems().filter((x) => x.key !== 'retention_days_max' && x.key !== 'trash_days'), { key: 'retention_days_max', kind: 'days', value: 30 }, { key: 'trash_days', kind: 'days', value: 7 }],
    }));
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=data`, rules: [usage, ...rules] });
    await pick(strings[label], days(n));
    const d = await screen.findByRole('alertdialog', undefined, WAIT);
    expect(s.bodies).toEqual([]);
    await userEvent.click(within(d).getByRole('button', { name: strings['box.trashLowerConfirm'] }));
    await waitFor(() => expect(s.bodies).toEqual([body]), WAIT);
  });

  it('"longer" on an old page that is shorter by now is refused, and asks once the page shows the newer time', T, async () => {
    const { s, rules, elsewhere } = server({ retention_days: 30 });
    let plans = 0;
    const usage = reply(routes.usage, () => {
      plans++;
      return answers.ok({ tier: 'paid', resets_at: 1_900_000_000, items: usageItems(), sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [] });
    });
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=data`, rules: [usage, ...rules] });
    await screen.findByRole('button', { name: new RegExp(strings['box.retention']) }, WAIT);
    elsewhere({ retention_days: 'none' });
    const before = plans;
    await pick(strings['box.retention'], days(90));
    await waitFor(() => expect(s.bodies).toEqual([{ retention_days: 90, if_revision: 1 }]), WAIT);
    // The plan's days are read again with the mailbox.
    await waitFor(() => expect(plans).toBeGreaterThan(before), WAIT);
    expect(s.box.retention_days).toBe('none');
    await waitFor(() => expect(screen.getByRole('button', { name: new RegExp(strings['box.retention']) })).toHaveTextContent(strings['box.noLimit']), WAIT);
    await pick(strings['box.retention'], days(90));
    const d = await screen.findByRole('alertdialog', undefined, WAIT);
    expect(s.bodies).toHaveLength(1);
    await userEvent.click(within(d).getByRole('button', { name: strings['box.trashLowerConfirm'] }));
    await waitFor(() => expect(s.bodies[1]).toEqual({ retention_days: 90, if_revision: 2 }), WAIT);
  });

  it('the shorter-Trash question keeps the revision it was asked on', T, async () => {
    const { s, rules, elsewhere } = server();
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=data`, rules });
    await pick(strings['box.trashDays'], days(7));
    const d = await screen.findByRole('alertdialog', undefined, WAIT);
    elsewhere({ trash_days: 14 });
    await act(async () => { await invalidate(['mailbox']); });
    await userEvent.click(within(d).getByRole('button', { name: strings['box.trashLowerConfirm'] }));
    await waitFor(() => expect(s.bodies).toEqual([{ trash_days: 7, if_revision: 1 }]), WAIT);
    expect(s.box.trash_days).toBe(14);
  });
});

describe('auto-reply', () => {
  const PATH = `/mail/addresses/${MB_MAIN}?section=autoreply`;
  const first: Row = { mailbox_id: MB_MAIN, enabled: true, subject: 'Away', body_text: 'Back soon', starts_at: null, ends_at: null, once_per_sender_days: 7, updated_at: null };
  function arServer() {
    const s = { saved: first, puts: [] as Row[], fail: false, slow: false };
    const rules = [
      reply(routes.autoReply, () => (s.fail ? answers.refused(500, 'SERVER_ERROR') : answers.ok(s.saved))),
      reply(routes.autoReplySet, (r) => { s.puts.push(r.body as Row); s.saved = { ...s.saved, ...(r.body as Row) }; return answers.ok(s.saved); }),
    ];
    return { s, rules };
  }

  it('one changed elsewhere is shown first, with the edits kept; Save then keeps both', T, async () => {
    const { s, rules } = arServer();
    await renderPage(page, { path: PATH, rules });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    await userEvent.type(subject, '!');
    s.saved = { ...first, body_text: 'Back in June', once_per_sender_days: 3 };
    await userEvent.click(save(sec));
    expect(await within(sec).findByText(strings['box.changed'], undefined, WAIT)).toBeInTheDocument();
    expect(s.puts).toEqual([]);
    expect(subject).toHaveValue('Away!');
    expect(await field(sec, strings['ar.message'])).toHaveValue('Back in June');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.puts).toHaveLength(1), WAIT);
    expect(s.puts[0]).toMatchObject({ enabled: true, subject: 'Away!', body_text: 'Back in June', once_per_sender_days: 3 });
    await waitFor(() => expect(within(sec).queryByText(strings['box.changed'])).toBeNull(), WAIT);
  });

  it('the same field changed elsewhere: nothing is saved over it unseen, and Discard takes the newer one', T, async () => {
    const { s, rules } = arServer();
    await renderPage(page, { path: PATH, rules });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    await userEvent.type(subject, '!');
    s.saved = { ...first, subject: 'On leave' };
    await userEvent.click(save(sec));
    expect(await within(sec).findByText(strings['box.changed'], undefined, WAIT)).toBeInTheDocument();
    expect(s.puts).toEqual([]);
    await userEvent.click(within(sec).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(subject).toHaveValue('On leave'), WAIT);
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
  });

  it('a newer value read under an edit before any press: the notice shows at once, and Save then goes with one press', T, async () => {
    const { s, rules } = arServer();
    await renderPage(page, { path: PATH, rules });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    await userEvent.type(subject, '!');
    s.saved = { ...first, subject: 'On leave' };
    await act(async () => { await invalidate(['autoReply']); });
    expect(await within(sec).findByText(strings['box.changed'], undefined, WAIT)).toBeInTheDocument();
    expect(subject).toHaveValue('Away!');
    expect(s.puts).toEqual([]);
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.puts).toHaveLength(1), WAIT);
    expect(s.puts[0]).toMatchObject({ enabled: true, subject: 'Away!', body_text: 'Back soon' });
    await waitFor(() => expect(within(sec).queryByText(strings['box.changed'])).toBeNull(), WAIT);
  });

  it('when it cannot be read again nothing is saved, and the edits stay', T, async () => {
    const { s, rules } = arServer();
    await renderPage(page, { path: PATH, rules });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    await userEvent.type(subject, '!');
    s.fail = true;
    await userEvent.click(save(sec));
    await waitFor(() => expect(save(sec)).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(s.puts).toEqual([]);
    expect(log.errors).toEqual([{ outcome: 'not_sent' }]);
    expect(subject).toHaveValue('Away!');
    s.fail = false;
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.puts).toHaveLength(1), WAIT);
  });

  /** The first save is stored, its answer lost, and the reads that would prove it fail too (until `fail` is cleared). */
  const lostFirst = (s: ReturnType<typeof arServer>['s']) => reply(routes.autoReplySet, (r) => {
    s.puts.push(r.body as Row);
    s.saved = { ...s.saved, ...(r.body as Row) };
    if (s.puts.length > 1) return answers.ok(s.saved);
    s.fail = true;
    return answers.lost();
  });

  it('this page\'s own save whose answer was lost is not "changed somewhere else": once checked, the next Save goes on top of it', T, async () => {
    const { s, rules } = arServer();
    await renderPage(page, { path: PATH, rules: [lostFirst(s), ...rules] });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    await userEvent.type(subject, '!');
    await userEvent.click(save(sec));
    expect(await screen.findByText(strings['held.setting'], undefined, WAIT)).toBeInTheDocument();
    await userEvent.type(subject, '!');
    s.fail = false;
    noSave(sec);
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(save(sec)).toBeInTheDocument(), WAIT);
    expect(s.puts).toHaveLength(1);
    // Before the press: a save takes the notice away.
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.puts).toHaveLength(2), WAIT);
    expect(s.puts[1]).toMatchObject({ enabled: true, subject: 'Away!!', body_text: 'Back soon' });
    expect(screen.queryByText(strings['held.setting'])).toBeNull();
  });

  it('switched on by a save whose answer was lost, then off again: the next Save sends off, as the switch shows', T, async () => {
    const { s, rules } = arServer();
    s.saved = { ...first, enabled: false };
    await renderPage(page, { path: PATH, rules: [lostFirst(s), ...rules] });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    const on = () => within(sec).getByRole('switch', { name: strings['ar.on'] });
    await userEvent.click(on());
    await userEvent.click(save(sec));
    await checkAgain(sec);
    await userEvent.click(on());
    await userEvent.type(subject, '!');
    s.fail = false;
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(save(sec)).toBeInTheDocument(), WAIT);
    expect(s.puts).toHaveLength(1);
    expect(on()).not.toBeChecked();
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.puts).toHaveLength(2), WAIT);
    expect(s.puts[1]).toMatchObject({ enabled: false, subject: 'Away!' });
    expect(on()).not.toBeChecked();
  });

  it('written and switched on by a save whose answer was lost, then switched off again: Save is offered, and it is never sent as on', T, async () => {
    const { s, rules } = arServer();
    s.saved = { ...first, enabled: false, subject: '', body_text: '' };
    let offs = 0;
    const off = reply(routes.autoReplyOff, () => { offs++; s.saved = { ...s.saved, enabled: false }; return answers.ok(s.saved); });
    await renderPage(page, { path: PATH, rules: [lostFirst(s), off, ...rules] });
    const sec = await section(strings['ar.title']);
    const on = () => within(sec).getByRole('switch', { name: strings['ar.on'] });
    // Off with nothing written, the form opens with the switch.
    await userEvent.click(await within(sec).findByRole('switch', { name: strings['ar.on'] }, WAIT));
    await userEvent.type(await field(sec, strings['compose.subject']), 'Away');
    await userEvent.type(await field(sec, strings['ar.message']), 'Back soon');
    await userEvent.click(save(sec));
    await checkAgain(sec);
    // Off again, which is also what the page's old read says: only a new read tells that it differs.
    await userEvent.click(on());
    noSave(sec);
    s.fail = false;
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(save(sec)).toBeInTheDocument(), WAIT);
    expect(on()).not.toBeChecked();
    await userEvent.click(save(sec));
    await waitFor(() => expect(offs).toBe(1), WAIT);
    await waitFor(() => noSave(sec), WAIT);
    // The one time it was sent as on is the lost save itself.
    expect(s.puts).toHaveLength(1);
    expect(s.saved).toMatchObject({ enabled: false, subject: 'Away', body_text: 'Back soon' });
    expect(on()).not.toBeChecked();
  });

  it('Discard after a save whose answer was lost, then a new subject: it goes with one press, and is no change made elsewhere', T, async () => {
    const { s, rules } = arServer();
    await renderPage(page, { path: PATH, rules: [lostFirst(s), ...rules] });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    const discard = () => within(sec).queryByRole('button', { name: 'Discard' });
    await userEvent.type(subject, '!');
    await userEvent.click(save(sec));
    await checkAgain(sec);
    await userEvent.type(subject, '?');
    // Not offered before it is known what is saved.
    expect(discard()).toBeNull();
    s.fail = false;
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(discard()).not.toBeNull(), WAIT);
    await userEvent.click(discard()!);
    // It goes back to what the lost save stored, not to what was read before it.
    await waitFor(() => expect(subject).toHaveValue('Away!'), WAIT);
    await userEvent.clear(subject);
    await userEvent.type(subject, 'On leave');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.puts).toHaveLength(2), WAIT);
    expect(s.puts[1]).toMatchObject({ enabled: true, subject: 'On leave', body_text: 'Back soon' });
    expect(within(sec).queryByText(strings['box.changed'])).toBeNull();
  });

  it('the plain off after a held save, on a page opened again: Check again first, then the off call goes with one press', T, async () => {
    const { s, rules } = arServer();
    let offs = 0;
    const off = reply(routes.autoReplyOff, () => { offs++; s.saved = { ...s.saved, enabled: false }; return answers.ok(s.saved); });
    const { router } = await renderPage(page, { path: PATH, rules: [lostFirst(s), off, ...rules] });
    const before = await section(strings['ar.title']);
    await userEvent.type(await field(before, strings['compose.subject']), '!');
    await userEvent.click(save(before));
    await checkAgain(before);
    await act(async () => { await router.navigate({ to: '/mail/addresses' as never }); });
    await waitFor(() => expect(screen.queryByRole('heading', { name: strings['ar.title'] })).toBeNull(), WAIT);
    s.fail = false;
    await act(async () => { await router.navigate({ href: PATH } as never); });
    const sec = await section(strings['ar.title']);
    await userEvent.click(await within(sec).findByRole('switch', { name: strings['ar.on'] }, WAIT));
    noSave(sec);
    await userEvent.click(await checkAgain(sec));
    await waitFor(() => expect(save(sec)).toBeInTheDocument(), WAIT);
    expect(offs).toBe(0);
    await userEvent.click(save(sec));
    await waitFor(() => expect(offs).toBe(1), WAIT);
    expect(s.puts).toHaveLength(1);
    await waitFor(() => noSave(sec), WAIT);
  });

  /** Types, presses Save and leaves while the auto-reply is read again before it. `answer` lets that read in. */
  async function leaveWhileRead(change: Row) {
    const { s, rules } = arServer();
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    let out = 0;
    const slow = reply(routes.autoReply, async () => { if (s.slow) { out++; await gate; } return answers.ok(s.saved); });
    const { router } = await renderPage(page, { path: PATH, rules: [slow, ...rules] });
    const sec = await section(strings['ar.title']);
    await userEvent.type(await field(sec, strings['compose.subject']), '!');
    s.slow = true;
    s.saved = { ...first, ...change };
    await userEvent.click(save(sec));
    await waitFor(() => expect(out).toBe(1), WAIT);
    // Held until the read is in: the step ends when the save is out, or with the answer to the question.
    await act(async () => { void router.navigate({ to: '/mail/addresses' as never }); });
    expect(sec).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    return { s, sec, answer: () => act(async () => { open(); await gate; }) };
  }

  it('leaving the screen while it is read again waits for the save to go out, and needs no answer', T, async () => {
    const { s, sec, answer } = await leaveWhileRead({});
    await answer();
    await waitFor(() => expect(sec).not.toBeInTheDocument(), WAIT);
    await waitFor(() => expect(s.puts).toHaveLength(1), WAIT);
    expect(s.puts[0]).toMatchObject({ enabled: true, subject: 'Away!', body_text: 'Back soon' });
    expect(log.errors).toEqual([]);
  });

  it('leaving while it is read again, and it was changed elsewhere: asked about, the edits kept, nothing saved', T, async () => {
    const { s, sec, answer } = await leaveWhileRead({ body_text: 'Back in June' });
    await answer();
    const ask = await screen.findByRole('alertdialog', { name: kit['drawer.discardAsk'] }, WAIT);
    await userEvent.click(within(ask).getByRole('button', { name: kit['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    expect(within(sec).getByText(strings['box.changed'])).toBeInTheDocument();
    expect(await field(sec, strings['compose.subject'])).toHaveValue('Away!');
    expect(s.puts).toEqual([]);
  });

  it('text typed after a save whose answer was lost: leaving asks first; without it, leaving is free', T, async () => {
    const { s, rules } = arServer();
    const { router } = await renderPage(page, { path: PATH, rules: [lostFirst(s), ...rules] });
    const sec = await section(strings['ar.title']);
    const subject = await field(sec, strings['compose.subject']);
    await userEvent.type(subject, '!');
    await userEvent.click(save(sec));
    expect(await screen.findByText(strings['held.setting'], undefined, WAIT)).toBeInTheDocument();
    await userEvent.type(subject, '?');
    await act(async () => { void router.navigate({ to: '/mail/addresses' as never }); });
    const ask = await screen.findByRole('alertdialog', { name: kit['drawer.discardAsk'] }, WAIT);
    await userEvent.click(within(ask).getByRole('button', { name: kit['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    expect(subject).toHaveValue('Away!?');
    await userEvent.type(subject, '{Backspace}');
    await act(async () => { await router.navigate({ to: '/mail/addresses' as never }); });
    await waitFor(() => expect(sec).not.toBeInTheDocument(), WAIT);
  });
});

describe('leaving the screen during a save', () => {
  /** Leaves the settings (`shown`: what the save was made in) while the save is out, lets its answer in, and opens them again once the save has ended. */
  async function leaveAndReturn({ router, queryClient }: RenderedPage, path: string, shown: HTMLElement, answer: () => Promise<void>) {
    expect(shown).toBeInTheDocument();
    await act(async () => { await router.navigate({ to: '/mail/addresses' as never }); });
    await waitFor(() => expect(shown).not.toBeInTheDocument(), WAIT);
    expect(queryClient.isMutating()).toBe(1);
    await act(answer);
    await waitFor(() => expect(queryClient.isMutating()).toBe(0), WAIT);
    await act(async () => { await router.navigate({ href: path } as never); });
  }
  const settled = () => {
    expect(screen.queryByText(strings['held.setting'])).toBeNull();
    expect(log.errors).toEqual([]);
  };

  it.each([
    ['more text', '{End} and more', 'Ada L and more'],
    ['the old name typed back', '{Backspace}{Backspace}', 'Ada'],
  ])('%s since the save went out: asked about first, and kept', T, async (_what, typed, shown) => {
    const { s, rules } = server();
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    s.gate = gate;
    const { router } = await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity`, rules });
    const sec = await identity();
    const name = await field(sec, strings['box.displayName']);
    await userEvent.type(name, ' L');
    await userEvent.click(save(sec));
    await waitFor(() => expect(s.bodies).toHaveLength(1), WAIT);
    await userEvent.type(name, typed);
    // Held by the question, this step only ends with its answer.
    await act(async () => { void router.navigate({ to: '/mail/addresses' as never }); });
    const ask = await screen.findByRole('alertdialog', { name: kit['drawer.discardAsk'] }, WAIT);
    await userEvent.click(within(ask).getByRole('button', { name: kit['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    await act(async () => { open(); await gate; });
    // The save is done, and what was typed since is still there to save.
    await waitFor(() => expect(save(sec)).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    expect(name).toHaveValue(shown);
    expect(s.bodies).toEqual([{ display_name: 'Ada L' }]);
    settled();
  });

  it('the name: saved once, and shown when the settings are opened again', T, async () => {
    const { s, rules } = server();
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    s.gate = gate;
    const path = `/mail/addresses/${MB_MAIN}?section=identity`;
    const r = await renderPage(page, { path, rules });
    const before = await identity();
    await userEvent.type(await field(before, strings['box.displayName']), ' L');
    await userEvent.click(save(before));
    await waitFor(() => expect(s.bodies).toHaveLength(1), WAIT);
    await leaveAndReturn(r, path, before, async () => { open(); await gate; });
    const sec = await identity();
    await waitFor(async () => expect(await field(sec, strings['box.displayName'])).toHaveValue('Ada L'), WAIT);
    noSave(sec);
    expect(s.bodies).toEqual([{ display_name: 'Ada L' }]);
    settled();
  });

  it('the AI filter: saved once, and shown when the settings are opened again', T, async () => {
    const bodies: unknown[] = [];
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    let saved: Row = { mailbox_id: MB_MAIN, enabled_in: true, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: 'Keep receipts', rules_out: '', strict_mode: false, updated_at: null, available: true };
    const path = `/mail/addresses/${MB_MAIN}?section=filter`;
    const r = await renderPage(page, {
      path,
      rules: [
        reply(routes.aiFilter, () => answers.ok(saved)),
        reply(routes.aiFilterSet, async (q) => { bodies.push(q.body); await gate; saved = { ...saved, ...(q.body as Row) }; return answers.ok(saved); }),
      ],
    });
    const before = await section(strings['aifilter.title']);
    await userEvent.type(await field(before, strings['aifilter.rulesIn']), '!');
    await userEvent.click(save(before));
    await waitFor(() => expect(bodies).toHaveLength(1), WAIT);
    await leaveAndReturn(r, path, before, async () => { open(); await gate; });
    const sec = await section(strings['aifilter.title']);
    await waitFor(async () => expect(await field(sec, strings['aifilter.rulesIn'])).toHaveValue('Keep receipts!'), WAIT);
    noSave(sec);
    expect(bodies).toEqual([{ rules_in: 'Keep receipts!' }]);
    settled();
  });

  it('a realm: saved once, and on when the settings are opened again', T, async () => {
    const { s, rules } = server({ realm_ids: [] });
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    s.gate = gate;
    const path = `/mail/addresses/${MB_MAIN}?section=sharing`;
    const r = await renderPage(page, { path, rules });
    const first = async () => within(await screen.findByRole('group', { name: strings['box.realms'] }, WAIT)).getAllByRole('switch')[0]!;
    await userEvent.click(await first());
    await waitFor(() => expect(s.bodies).toHaveLength(1), WAIT);
    await leaveAndReturn(r, path, await first(), async () => { open(); await gate; });
    await waitFor(async () => expect(await first()).toBeChecked(), WAIT);
    expect(s.box.realm_ids).toHaveLength(1);
    expect(s.bodies).toHaveLength(1);
    expect(s.bodies[0]).toMatchObject({ if_revision: 1 });
    settled();
  });
});

describe('a lost answer is proved field by field', () => {
  type Change = { identity: (v: unknown) => unknown; proves: (i: unknown, a: readonly (readonly unknown[])[]) => unknown };
  const change = (k: string) => (mailTable.changes as unknown as Record<string, Change>)[k]!;
  const shown = (o: Row = {}) => ({ id: MB_MAIN, displayName: null, signature: null, plus: true, ...o });

  it('a cleared name or signature that reads empty was saved', () => {
    const { identity, proves } = change('mailboxSet');
    for (const patch of [{ display_name: null }, { signature_text: null }, { display_name: null, signature_text: null }]) {
      const id = identity({ id: MB_MAIN, patch });
      expect(proves(id, [[shown()]])).toBe('applied');
      expect(proves(id, [[shown({ displayName: 'Ada', signature: 'x' })]])).toBeUndefined();
      expect(proves(id, [[{ ...shown(), id: MB_WORK }]])).toBeUndefined();
    }
  });

  it('a field the read leaves out proves nothing', () => {
    const { identity, proves } = change('mailboxSet');
    expect(proves(identity({ id: MB_MAIN, patch: { realm_ids: [] } }), [[shown()]])).toBeUndefined();
    expect(proves(identity({ id: MB_MAIN, patch: { realm_ids: [] } }), [[shown({ realmIds: [] })]])).toBe('applied');
  });

  it('the AI filter: the settings that were sent decide, on that mailbox alone', () => {
    const { identity, proves } = change('aiFilterSet');
    const row = (o: Row = {}) => ({ of: MB_MAIN, enabledIn: false, enabledOut: true, model: null, rulesIn: 'a', rulesOut: 'b', strict: true, ...o });
    const id = identity({ mb: MB_MAIN, patch: { model: null, rulesIn: 'a' } });
    expect(proves(id, [[row()]])).toBe('applied');
    expect(proves(id, [[row({ enabledIn: true, strict: false })]])).toBe('applied');
    expect(proves(id, [[row({ rulesIn: 'c' })]])).toBeUndefined();
    expect(proves(id, [[row({ of: MB_WORK })]])).toBeUndefined();
  });

  it('an AI filter save an earlier build held (one mark of the whole filter) is proved by a read of the same filter', () => {
    const { proves } = change('aiFilterSet');
    const row = (o: Row = {}) => ({ of: MB_MAIN, enabledIn: false, enabledOut: true, model: null, rulesIn: 'a', rulesOut: 'b', strict: true, ...o });
    const id = { mb: MB_MAIN, digest: mark([false, true, '', 'a', 'b', true].join('\u0000')) };
    expect(proves(id, [[row()]])).toBe('applied');
    expect(proves(id, [[row({ rulesOut: 'c' })]])).toBeUndefined();
    expect(proves(id, [[row({ of: MB_WORK })]])).toBeUndefined();
  });

  it('every name, signature and plus addressing save of a mailbox is one lock, the one an earlier build used; other settings keep their own', () => {
    const lock = (patch: Row) => (mailTable.changes as unknown as Record<string, { lockKey: (v: unknown) => unknown }>).mailboxSet!.lockKey({ id: MB_MAIN, patch });
    const card = { id: MB_MAIN, keys: 'display_name,signature_text' };
    for (const patch of [{ display_name: 'A' }, { signature_text: null }, { plus_addressing: true }, { display_name: 'A', signature_text: 'B' }]) expect(lock(patch)).toEqual(card);
    expect(lock({ trash_days: 7 })).toEqual({ id: MB_MAIN, keys: 'trash_days' });
  });
});
