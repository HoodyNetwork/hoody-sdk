// Vitest: the key drawer sends only the fields the person changed, is bound to the link it opened on or, opened
// before the link was read, to the first link it sees, tells an unread key list from a gone key, and says a mint
// proved made by any read-back lost its secret.
import { CoreQueryProvider, bootFixtureCore } from '@core';
import { render, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import { editKeyBody, type Change, type LinkKey } from './data';
import { KeyDrawer } from './parts/LinkDrawers';
import strings from './strings.en.json';

const key: LinkKey = { id: 'k1', name: 'ci', prefix: 'hk_k1', enabled: true, allowlist: ['203.0.113.7'], expiresAt: null, notes: 'old', holderNote: '', createdAt: '2026-10-01T00:00:00Z', rotatedAt: null };
const change = (run: Change<unknown, never>['run']) =>
  ({ run, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined }) as never;

function setup() {
  const mint = vi.fn(async () => ({ outcome: 'done' as const }));
  const edit = vi.fn(async () => ({ outcome: 'done' as const }));
  bootFixtureCore({ rules: [] });
  const ui = (p: { editing: LinkKey | null; editId?: string; known?: boolean; linkId?: string }) => (
    <KeyDrawer open onClose={() => undefined} mint={change(mint as never)} edit={change(edit as never)} {...p} />
  );
  return { mint, edit, ui };
}

describe('an edit sends only what changed', () => {
  it('a notes-only save leaves the allowlist (restricted elsewhere since) and the name out of the PATCH', async () => {
    const { edit, ui } = setup();
    render(ui({ editing: key, editId: 'k1', linkId: 'L1' }), { wrapper: CoreQueryProvider });
    const notes = screen.getByLabelText(strings['keyForm.notes']);
    await userEvent.clear(notes);
    await userEvent.type(notes, 'new note');
    await userEvent.click(screen.getByRole('button', { name: strings['ui.save'] }));
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    const fields = (edit.mock.calls[0] as unknown as [{ fields: Record<string, unknown> }])[0].fields;
    expect(fields).toEqual({ notes: 'new note' });
    expect(editKeyBody(fields)).toEqual({ notes: 'new note' });
  });
  it('the body carries only the fields given', () => {
    expect(editKeyBody({ allowlist: ['198.51.100.1'] })).toEqual({ ipv4_allow: ['198.51.100.1'] });
    expect(editKeyBody({})).toEqual({});
  });
});

describe('bound to the link it opened on', () => {
  it('New key on a link replaced while open: says so and mints nothing', async () => {
    const { mint, ui } = setup();
    const view = render(ui({ editing: null, linkId: 'L1' }), { wrapper: CoreQueryProvider });
    view.rerender(ui({ editing: null, linkId: 'L2' }));
    await waitFor(() => expect(screen.getByText(strings['keyForm.replaced'])).toBeInTheDocument());
    const b = screen.queryByRole('button', { name: strings['keyForm.create'] }) as HTMLButtonElement | null;
    if (b) await userEvent.click(b).catch(() => undefined);
    expect(mint).not.toHaveBeenCalled();
  });
  it('the same link refreshed still mints', async () => {
    const { mint, ui } = setup();
    const view = render(ui({ editing: null, linkId: 'L1' }), { wrapper: CoreQueryProvider });
    view.rerender(ui({ editing: null, linkId: 'L1' }));
    await userEvent.click(screen.getByRole('button', { name: strings['keyForm.create'] }));
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
  });
});

describe('a deep link opened before the link was read', () => {
  it('binds to the first link that arrives, edits it, and still sees a later replacement', async () => {
    const { edit, ui } = setup();
    // The Bot view answered first: the drawer is open for k1 with no link and no key list yet.
    const view = render(ui({ editing: null, editId: 'k1', known: false }), { wrapper: CoreQueryProvider });
    expect(screen.getByText(strings['keyForm.unread'])).toBeInTheDocument();
    view.rerender(ui({ editing: key, editId: 'k1', known: true, linkId: 'L1' }));
    await waitFor(() => expect(screen.getByLabelText(strings['keyForm.notes'])).toBeInTheDocument());
    expect(screen.queryByText(strings['keyForm.replaced'])).toBeNull();
    const notes = screen.getByLabelText(strings['keyForm.notes']);
    await userEvent.clear(notes);
    await userEvent.type(notes, 'n2');
    await userEvent.click(screen.getByRole('button', { name: strings['ui.save'] }));
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    view.rerender(ui({ editing: key, editId: 'k1', known: true, linkId: 'L2' }));
    await waitFor(() => expect(screen.getByText(strings['keyForm.replaced'])).toBeInTheDocument());
  });
});

describe('a mint proved made by a read-back', () => {
  it('says its secret was lost, whichever read-back proved it', () => {
    bootFixtureCore({ rules: [] });
    const base = change((async () => ({ outcome: 'done' })) as never) as Record<string, unknown>;
    // The mint's lost answer was proved by core's own read-back right after it (no Check again pressed).
    const mint = { ...base, outcome: 'idle', proved: true } as never;
    render(<KeyDrawer open onClose={() => undefined} mint={mint} edit={change((async () => ({ outcome: 'done' })) as never)} editing={null} linkId="L1" />, { wrapper: CoreQueryProvider });
    expect(screen.getByText(strings['keyForm.madeLost'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['keyForm.create'] })).toBeDisabled();
  });
});

// A New key deep link can open before any link is read. Until this opening is bound to a
// read link, Create is disabled and its handler sends nothing; once the link arrives it mints for that link.
describe('a New key deep link opened before the link was read', () => {
  it('sends nothing while no link is bound, then mints once the first link arrives', async () => {
    const { mint, ui } = setup();
    const view = render(ui({ editing: null }), { wrapper: CoreQueryProvider });
    const create = () => screen.getByRole('button', { name: strings['keyForm.create'] }) as HTMLButtonElement;
    expect(create()).toBeDisabled();
    await userEvent.click(create()).catch(() => undefined);
    view.rerender(ui({ editing: null, linkId: '' }));
    expect(create()).toBeDisabled();
    await userEvent.click(create()).catch(() => undefined);
    expect(mint).not.toHaveBeenCalled();
    view.rerender(ui({ editing: null, linkId: 'L1' }));
    await waitFor(() => expect(create()).not.toBeDisabled());
    await userEvent.click(create());
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
  });
});

// A fresh read of the key being edited never erases what is typed; a field the person left alone
// follows it; a field they edited that the read changed as well is a conflict, settled before anything is sent.
describe('a key refreshed while it is edited', () => {
  const conflict = (label: string) => strings['keyForm.conflict'].replace('{{name}}', label);
  it('keeps the typed addresses, follows the untouched note, and Save sends only the edit', async () => {
    const { edit, ui } = setup();
    const view = render(ui({ editing: key, editId: 'k1', linkId: 'L1' }), { wrapper: CoreQueryProvider });
    const ips = screen.getByLabelText(strings['ip.label']);
    await userEvent.clear(ips);
    await userEvent.type(ips, '198.51.100.9');
    // A refetch: the same key, a new object; someone else changed its note meanwhile.
    view.rerender(ui({ editing: { ...key, notes: 'theirs' }, editId: 'k1', linkId: 'L1' }));
    await waitFor(() => expect((screen.getByLabelText(strings['keyForm.notes']) as HTMLTextAreaElement).value).toBe('theirs'));
    expect((screen.getByLabelText(strings['ip.label']) as HTMLTextAreaElement).value).toBe('198.51.100.9');
    await userEvent.click(screen.getByRole('button', { name: strings['ui.save'] }));
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect((edit.mock.calls[0] as unknown as [{ fields: Record<string, unknown> }])[0].fields).toEqual({ allowlist: ['198.51.100.9'] });
  });
  it('a half-typed address stays when a read changed another field of the key', async () => {
    const { ui } = setup();
    const view = render(ui({ editing: key, editId: 'k1', linkId: 'L1' }), { wrapper: CoreQueryProvider });
    const ips = screen.getByLabelText(strings['ip.label']) as HTMLTextAreaElement;
    // The addresses shown, then one more being typed: it does not read as an address yet.
    const typed = `${ips.value}${ips.value === '' ? '' : '\n'}192.168.1`;
    await userEvent.type(ips, `${ips.value === '' ? '' : '{enter}'}192.168.1`);
    expect(ips.value).toBe(typed);
    view.rerender(ui({ editing: { ...key, notes: 'theirs' }, editId: 'k1', linkId: 'L1' }));
    await waitFor(() => expect((screen.getByLabelText(strings['keyForm.notes']) as HTMLTextAreaElement).value).toBe('theirs'));
    expect((screen.getByLabelText(strings['ip.label']) as HTMLTextAreaElement).value).toBe(typed);
  });
  it('a half-typed address and a read that changed the list: the typed text stays and the change is shown as a conflict', async () => {
    const { ui } = setup();
    const view = render(ui({ editing: key, editId: 'k1', linkId: 'L1' }), { wrapper: CoreQueryProvider });
    const ips = screen.getByLabelText(strings['ip.label']) as HTMLTextAreaElement;
    const typed = `${ips.value}${ips.value === '' ? '' : '\n'}192.168.1`;
    await userEvent.type(ips, `${ips.value === '' ? '' : '{enter}'}192.168.1`);
    view.rerender(ui({ editing: { ...key, allowlist: ['192.0.2.1'] }, editId: 'k1', linkId: 'L1' }));
    expect(await screen.findByText(conflict(strings['ip.label']))).toBeInTheDocument();
    expect((screen.getByLabelText(strings['ip.label']) as HTMLTextAreaElement).value).toBe(typed);
  });
  it('an edited address list that a read restricted too: Save is held until the person picks; the new value sends nothing', async () => {
    const { edit, ui } = setup();
    const view = render(ui({ editing: key, editId: 'k1', linkId: 'L1' }), { wrapper: CoreQueryProvider });
    const ips = screen.getByLabelText(strings['ip.label']);
    await userEvent.clear(ips);
    await userEvent.type(ips, '198.51.100.9');
    view.rerender(ui({ editing: { ...key, allowlist: ['192.0.2.1'] }, editId: 'k1', linkId: 'L1' }));
    expect(await screen.findByText(conflict(strings['ip.label']))).toBeInTheDocument();
    expect((screen.getByLabelText(strings['ip.label']) as HTMLTextAreaElement).value).toBe('198.51.100.9');
    const save = screen.getByRole('button', { name: strings['ui.save'] }) as HTMLButtonElement;
    expect(save).toBeDisabled();
    await userEvent.click(save).catch(() => undefined);
    expect(edit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: strings['keyForm.conflictTheirs'] }));
    await waitFor(() => expect((screen.getByLabelText(strings['ip.label']) as HTMLTextAreaElement).value).toBe('192.0.2.1'));
    expect(screen.queryByText(conflict(strings['ip.label']))).toBeNull();
  });
  it('keeping the typed value sends it as an edit of the value that was shown', async () => {
    const { edit, ui } = setup();
    const view = render(ui({ editing: key, editId: 'k1', linkId: 'L1' }), { wrapper: CoreQueryProvider });
    const notes = screen.getByLabelText(strings['keyForm.notes']);
    await userEvent.clear(notes);
    await userEvent.type(notes, 'mine');
    view.rerender(ui({ editing: { ...key, notes: 'theirs' }, editId: 'k1', linkId: 'L1' }));
    expect(await screen.findByText(conflict(strings['keyForm.notes']))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['keyForm.conflictMine'] }));
    await waitFor(() => expect(screen.queryByText(conflict(strings['keyForm.notes']))).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: strings['ui.save'] }));
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect((edit.mock.calls[0] as unknown as [{ fields: Record<string, unknown> }])[0].fields).toEqual({ notes: 'mine' });
  });
});
