// "Can send files" on a Bot's key: what the answers mean, what is sent, and the switch in the key form.
import { CoreQueryProvider, bootFixtureCore } from '@core';
import { cleanup, render, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import { IDENTITIES, PROVES, editKeyBody, keyFilesCapOf, keyOf, linkMap, linkOf, mintKeyBody, type Change, type EditKeyFields, type LinkKey } from './data';
import { KeyDrawer } from './parts/LinkDrawers';
import words from './parts/link/Access.strings.en.json';
import calm from './parts/link/calm.strings.en.json';
import strings from './strings.en.json';

const ID = 'bk_0123456789abcdef01234567';
const key = (o: Partial<LinkKey> = {}): LinkKey => ({ id: ID, name: 'ci', prefix: 'hbk_', enabled: true, allowlist: [], expiresAt: null, notes: '', holderNote: '', createdAt: '2026-10-01T00:00:00Z', rotatedAt: null, access: 'chat', accessChosen: true, files: false, ...o });
const change = <T, V>(run: unknown): Change<T, V> =>
  ({ run, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => false, dismiss: () => undefined, held: () => undefined, dismissShown: async () => true, reset: () => undefined }) as unknown as Change<T, V>;

describe('what the answers say', () => {
  it('a key: true, false, or nothing where the answer does not say it', () => {
    expect(keyOf({ files: true }).files).toBe(true);
    expect(keyOf({ files: false }).files).toBe(false);
    expect('files' in keyOf({})).toBe(false);
    expect('files' in keyOf({ files: 'yes' })).toBe(false);
  });
  it('the link says whether the API knows it; the computer says whether its agent takes them', () => {
    expect(linkOf({ id: 'bu_1', keys: [], key_files: true }).keyFiles).toBe(true);
    expect(linkOf({ id: 'bu_1', keys: [] }).keyFiles).toBe(false);
    const cap = (o: Record<string, unknown>) => ({ capabilities: [{ name: 'bot_key_files', supported: true, available: true, ...o }] });
    expect(keyFilesCapOf(cap({}))).toBe(true);
    expect(keyFilesCapOf(cap({ available: false }))).toBe(false);
    // An older agent names other capabilities only.
    expect(keyFilesCapOf({ capabilities: [{ name: 'bot_key_access', supported: true, available: true }] })).toBe(false);
    expect(() => keyFilesCapOf({})).toThrow();
  });
});

describe('what is sent', () => {
  it('a new key names it only when it is on; an edit sends what was changed, off included', () => {
    const f = { name: 'ci', allowlist: [], expiresAt: null, notes: '' };
    expect(mintKeyBody({ ...f, files: true })).toMatchObject({ files: true });
    expect('files' in mintKeyBody({ ...f, files: false })).toBe(false);
    expect('files' in mintKeyBody(f)).toBe(false);
    expect(editKeyBody({ files: true })).toEqual({ files: true });
    expect(editKeyBody({ files: false })).toEqual({ files: false });
    expect(editKeyBody({ name: 'x' })).toEqual({ name: 'x' });
  });
  it('a change whose answer was lost is proved by what the key says now', () => {
    const wire = (o: Record<string, unknown>) => ({ id: ID, name: 'ci', prefix: 'hbk_', enabled: true, ipv4_allow: [], expires_at: null, notes: null, holder_note: null, status: 'active', created_at: '2026-10-01T00:00:00Z', rotated_at: null, ...o });
    const read = (k: Record<string, unknown>) => [[linkMap({ data: { bot_urls: [{ id: 'L1', label: 'l', url: 'https://x', computer_id: 'c1', bot: { realm: 'global', id: 'chief' }, owner_enabled: true, cors: false, limits: {}, keys: [k] }] } })]];
    const proved = (fields: EditKeyFields, k: Record<string, unknown>) => PROVES.keyChange!(IDENTITIES.keyChange!({ linkId: 'L1', keyId: ID, action: 'edit', fields }), read(wire(k)));
    expect(proved({ files: true }, { files: true })).toBe('applied');
    expect(proved({ files: true }, { files: false })).toBeUndefined();
    expect(proved({ files: true }, {})).toBeUndefined();
    expect(proved({ files: false }, { files: false })).toBe('applied');
  });
});

function form(editing: LinkKey | null, offered: boolean) {
  const mint = vi.fn(async (_: unknown) => ({ outcome: 'done' as const }));
  const edit = vi.fn(async (_: unknown) => ({ outcome: 'done' as const }));
  bootFixtureCore({ rules: [] });
  const drawer = (o: boolean, k = editing) => <KeyDrawer open linkId="L1" onClose={() => undefined} editing={k} editId={k?.id} rights accessCap filesOffered={o} mint={change(mint)} edit={change(edit)} />;
  const h = render(drawer(offered), { wrapper: CoreQueryProvider });
  return { mint, edit, now: (o: boolean, k = editing) => h.rerender(drawer(o, k)) };
}
const box = () => screen.queryByRole('switch', { name: words.files }) as HTMLInputElement | null;
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
/** The closed row that holds the switch: under More on a new key, in sight on a key being changed. */
const filesRow = () => screen.queryByRole('button', { name: new RegExp(`^${words['files.title']}`) });
const openMore = () => userEvent.click(screen.getByRole('button', { name: new RegExp(`^${calm.more}`) }));
const openFiles = async (isNew = false) => {
  if (isNew) await openMore();
  await userEvent.click(filesRow()!);
};

describe('the key form', () => {
  it('a new key: off, says who can ask about a file, and sends nothing of it unless it is turned on', async () => {
    const { mint } = form(null, true);
    await openMore();
    expect(filesRow()).toHaveTextContent(calm['files.no']);
    await userEvent.click(filesRow()!);
    expect(box()!.checked).toBe(false);
    expect(screen.getByText(words['files.line'])).toBeTruthy();
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect('files' in (mint.mock.calls[0]![0] as object)).toBe(false);
  });
  it('a new key with files on', async () => {
    const { mint } = form(null, true);
    await openFiles(true);
    await userEvent.click(box()!);
    expect(filesRow()).toHaveTextContent(calm['files.yes']);
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect(mint.mock.calls[0]![0]).toMatchObject({ files: true, access: 'chat' });
  });
  it('an API or an agent that does not know it: no switch, nothing sent', async () => {
    const { mint } = form(null, false);
    await openMore();
    expect(filesRow()).toBeNull();
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect('files' in (mint.mock.calls[0]![0] as object)).toBe(false);
  });
  it('an edit sends only the switch, on or off', async () => {
    for (const was of [false, true]) {
      const { edit } = form(key({ files: was }), true);
      await openFiles();
      expect(box()!.checked).toBe(was);
      await userEvent.click(box()!);
      await press(strings['ui.save']);
      await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
      expect(edit.mock.calls[0]![0]).toEqual({ keyId: ID, action: 'edit', fields: { files: !was } });
      cleanup();
    }
  });
  it('a key that has files on can always be turned off, also where the agent does not take them now', async () => {
    const { edit } = form(key({ files: true }), false);
    await openFiles();
    await userEvent.click(box()!);
    await press(strings['ui.save']);
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect(edit.mock.calls[0]![0]).toEqual({ keyId: ID, action: 'edit', fields: { files: false } });
  });
  it('a key whose answer does not say it gets no switch', () => {
    const { files: _, ...rest } = key();
    form(rest, true);
    expect(filesRow()).toBeNull();
  });
  it('turned off elsewhere while the form is open: the switch follows, and an edit of the name does not turn it on again', async () => {
    const { edit, now } = form(key({ files: true }), true);
    await openFiles();
    now(true, key({ files: false }));
    await waitFor(() => expect(box()!.checked).toBe(false));
    await userEvent.type(screen.getByLabelText(strings['keyForm.name']), '2');
    await press(strings['ui.save']);
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect(edit.mock.calls[0]![0]).toEqual({ keyId: ID, action: 'edit', fields: { name: 'ci2' } });
  });
});
