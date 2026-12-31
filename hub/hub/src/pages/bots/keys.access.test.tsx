// Vitest: what a Bot's key can do. A new key can only chat unless the person picks full access or the computer's agent is
// known to refuse such a key; an edit sends the right only when it changed; an API that knows no rights is sent none and shown none; keys from before are limited or kept, one by one.
import { CoreQueryProvider, bootFixtureCore } from '@core';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { IDENTITIES, PROVES, editKeyBody, keyAccessCapOf, keyOf, linkMap, linkOf, mintKeyBody, type Change, type EditKeyFields, type KeyAccessCap, type LinkKey } from './data';
import { undecidedKeys } from './logic';
import openWords from './parts/ChatOpen.strings.en.json';
import { KeyDrawer } from './parts/LinkDrawers';
import words from './parts/link/Access.strings.en.json';
import calm from './parts/link/calm.strings.en.json';
import { MadeAccess, OldKeys } from './parts/link/KeyAccess';
import strings from './strings.en.json';
import kit from '@kit/strings.en.json';

const ID = 'bk_000000000000000000000001';
const key = (o: Partial<LinkKey> = {}): LinkKey => ({ id: ID, name: 'ci', prefix: 'hbk_1', enabled: true, allowlist: [], expiresAt: null, notes: '', holderNote: '', createdAt: '2026-10-01T00:00:00Z', rotatedAt: null, access: 'full', accessChosen: false, ...o });
type Sent = { keyId: string; action: string; fields?: EditKeyFields };
type Answer = { outcome: 'done' | 'failed' | 'pending' };
const change = (run: unknown, over: Record<string, unknown> = {}) =>
  ({ run, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, held: () => undefined, readBack: async () => true, dismiss: () => undefined, dismissShown: async () => true, reset: () => undefined, ...over }) as unknown as Change<never, never> as never;

describe('what the answers say', () => {
  it('a right is one of the two known words; anything else is no right', () => {
    expect(keyOf({ id: ID, access: 'chat', access_chosen: true })).toMatchObject({ access: 'chat', accessChosen: true });
    for (const access of [undefined, null, 'CHAT', 'read', 1]) expect('access' in keyOf({ id: ID, access })).toBe(false);
  });
  it('the link says whether the API knows rights, also without a key', () => {
    expect(linkOf({ id: 'bu_1', keys: [], key_access: true }).keyAccess).toBe(true);
    expect(linkOf({ id: 'bu_1', keys: [] }).keyAccess).toBe(false);
    expect(linkOf({ id: 'bu_1', keys: [], key_access: 'yes' }).keyAccess).toBe(false);
  });
  it('the agent takes a chat-only key only when it lists the capability as available', () => {
    const cap = (o: Record<string, unknown>) => ({ capabilities: [{ name: 'bot_key_access', supported: true, available: true, ...o }] });
    expect(keyAccessCapOf(cap({}))).toBe(true);
    expect(keyAccessCapOf(cap({ available: false }))).toBe(false);
    expect(keyAccessCapOf({ capabilities: [] })).toBe(false);
    expect(() => keyAccessCapOf({})).toThrow();
    expect(() => keyAccessCapOf(cap({ supported: 'yes' }))).toThrow();
  });
  it('undecided: full access nobody chose; a paused key counts, an expired one does not', () => {
    const now = Date.parse('2026-12-23T00:00:00Z');
    const rows = [key({ id: 'a' }), key({ id: 'b', enabled: false }), key({ id: 'c', expiresAt: '2026-12-01T00:00:00Z' }), key({ id: 'd', accessChosen: true }), key({ id: 'e', access: 'chat' }), key({ id: 'f', access: undefined, accessChosen: undefined })];
    expect(undecidedKeys(rows, now).map((k) => k.id)).toEqual(['a', 'b']);
  });
});

describe('what is sent', () => {
  it('a right only when there is one to send; keeping one sends no right', () => {
    const f = { name: 'ci', allowlist: [], expiresAt: null, notes: '' };
    expect(mintKeyBody({ ...f, access: 'chat' })).toMatchObject({ access: 'chat' });
    expect('access' in mintKeyBody(f)).toBe(false);
    expect(editKeyBody({ access: 'full' })).toEqual({ access: 'full' });
    expect(editKeyBody({ accessChosen: true })).toEqual({ access_chosen: true });
  });
});

describe('a change whose answer was lost', () => {
  const wire = (o: Record<string, unknown>) => ({ id: ID, name: 'ci', prefix: 'hbk_', enabled: true, ipv4_allow: [], expires_at: null, notes: null, holder_note: null, status: 'active', created_at: '2026-10-01T00:00:00Z', rotated_at: null, ...o });
  const read = (k: Record<string, unknown>) => [[linkMap({ data: { bot_urls: [{ id: 'L1', label: 'l', url: 'https://x', computer_id: 'c1', bot: { realm: 'global', id: 'chief' }, owner_enabled: true, cors: false, limits: {}, keys: [k] }] } })]];
  const proved = (fields: EditKeyFields, k: Record<string, unknown>) => PROVES.keyChange!(IDENTITIES.keyChange!({ linkId: 'L1', keyId: ID, action: 'edit', fields }), read(wire(k)));
  it('is proved by the right the key now has', () => {
    expect(proved({ access: 'chat' }, { access: 'chat', access_chosen: true })).toBe('applied');
    expect(proved({ access: 'chat' }, { access: 'full', access_chosen: false })).toBeUndefined();
    expect(proved({ access: 'chat' }, {})).toBeUndefined();
  });
  it('a kept right is proved only by the owner\'s choice on record, never by the right that was there before', () => {
    expect(proved({ accessChosen: true }, { access: 'full', access_chosen: true })).toBe('applied');
    expect(proved({ accessChosen: true }, { access: 'full', access_chosen: false })).toBeUndefined();
    expect(proved({ access: 'full' }, { access: 'full', access_chosen: false })).toBeUndefined();
  });
});

/** `cap`: what the computer's agent says; left out it takes chat-only keys, `cap: undefined` is "not answered yet". */
function form(editing: LinkKey | null, o: { rights?: boolean; cap?: KeyAccessCap } = {}) {
  const mint = vi.fn(async (_: unknown) => ({ outcome: 'done' as const }));
  const edit = vi.fn(async (_: unknown) => ({ outcome: 'done' as const }));
  const onClose = vi.fn();
  bootFixtureCore({ rules: [] });
  const drawer = (cap: KeyAccessCap) => <KeyDrawer open linkId="L1" onClose={onClose} editing={editing} editId={editing?.id} rights={o.rights ?? true} accessCap={cap} mint={change(mint)} edit={change(edit)} />;
  const h = render(drawer('cap' in o ? o.cap : true), { wrapper: CoreQueryProvider });
  return { mint, edit, onClose, capIs: (cap: KeyAccessCap) => h.rerender(drawer(cap)) };
}
const card = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('the key form', () => {
  it('a new key can only chat until the person picks full access', async () => {
    const { mint } = form(null);
    expect(card(words.chat).checked).toBe(true);
    // What else the right means has a row of its own, under More.
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${calm.more}`) }));
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${calm.means}`) }));
    for (const says of ['chat.not', 'chat.web', 'chat.note'] as const) expect(screen.getByText(words[says])).toBeTruthy();
    // Even such a key lets people ask for what is on the Bot's computer.
    expect(screen.getByText(openWords.warn)).toBeTruthy();
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect(mint.mock.calls[0]![0]).toMatchObject({ access: 'chat' });
  });
  it('full access is sent when picked', async () => {
    const { mint } = form(null);
    await userEvent.click(card(words.full));
    expect(screen.queryByText(words['full.before'])).toBeNull();
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect(mint.mock.calls[0]![0]).toMatchObject({ access: 'full' });
  });
  it('an API that knows no rights: no choice is shown and none is sent, and the form says what the key opens', async () => {
    const { mint } = form(null, { rights: false });
    expect(screen.queryByRole('radio', { name: words.chat })).toBeNull();
    // What the key opens, and before it is made also what whoever holds it can ask the Bot for.
    expect(screen.getAllByText(`${words.opens} ${openWords.warn}`)).toHaveLength(1);
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect('access' in (mint.mock.calls[0]![0] as object)).toBe(false);
  });
  it('limiting a full key says what stops, and sends only the right', async () => {
    const { edit } = form(key());
    expect(card(words.full).checked).toBe(true);
    expect(screen.queryByText((text) => text.includes(words.opens)), 'the two cards say what each right opens').toBeNull();
    await userEvent.click(card(words.chat));
    expect(screen.getByText(words['chat.stops'])).toBeTruthy();
    await press(strings['ui.save']);
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect(edit.mock.calls[0]![0]).toEqual({ keyId: ID, action: 'edit', fields: { access: 'chat' } });
  });
  it('opening a chat-only key says before Save that it will read past messages', async () => {
    form(key({ access: 'chat', accessChosen: true }));
    expect(screen.queryByText(words['full.before'])).toBeNull();
    await userEvent.click(card(words.full));
    expect(screen.getByText(words['full.before'])).toBeTruthy();
  });
  it('an edit that leaves the right alone does not send it', async () => {
    const { edit } = form(key());
    await userEvent.type(screen.getByLabelText(strings['keyForm.name']), '2');
    await press(strings['ui.save']);
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect(edit.mock.calls[0]![0]).toEqual({ keyId: ID, action: 'edit', fields: { name: 'ci2' } });
  });
  it('an agent that is too old: a new key starts on full access, says why, sends it, and nothing counts as edited', async () => {
    const { mint, onClose } = form(null, { cap: false });
    expect(card(words.full).checked).toBe(true);
    expect(screen.getByText(words['full.agentOld'])).toBeTruthy();
    expect(screen.queryByText(words['chat.agentOld'])).toBeNull();
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect(mint.mock.calls[0]![0]).toMatchObject({ access: 'full' });
    await press(strings['ui.cancel']);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(kit['drawer.discardAsk'])).toBeNull();
  });
  it('an agent that is too old: chat can still be picked, is said to be refused until the update, is sent, and counts as edited', async () => {
    const { mint, onClose } = form(null, { cap: false });
    await userEvent.click(card(words.chat));
    expect(screen.getByText(words['chat.agentOld'])).toBeTruthy();
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect(mint.mock.calls[0]![0]).toMatchObject({ access: 'chat' });
    await press(strings['ui.cancel']);
    expect(await screen.findByText(kit['drawer.discardAsk'])).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
  it('an agent that takes such keys, did not answer yet or could not be asked: a new key starts on chat', async () => {
    for (const cap of [true, undefined, null]) {
      const { mint, onClose } = form(null, { cap });
      expect(card(words.chat).checked, String(cap)).toBe(true);
      expect(screen.queryByText(words['full.agentOld'])).toBeNull();
      await press(strings['keyForm.create']);
      await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
      expect(mint.mock.calls[0]![0]).toMatchObject({ access: 'chat' });
      await press(strings['ui.cancel']);
      expect(onClose, String(cap)).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });
  it('an answer that comes while the form is open changes no choice, in either direction', async () => {
    for (const [first, then, right] of [[undefined, false, 'chat'], [null, false, 'chat'], [true, false, 'chat'], [false, true, 'full'], [false, null, 'full']] as const) {
      const { mint, capIs } = form(null, { cap: first });
      capIs(then);
      expect(card(words[right]).checked, `${first} then ${then}`).toBe(true);
      expect(screen.queryByText(words['chat.agentOld']) !== null).toBe(right === 'chat');
      expect(screen.queryByText(words['full.agentOld'])).toBeNull();
      await press(strings['keyForm.create']);
      await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
      expect(mint.mock.calls[0]![0]).toMatchObject({ access: right });
      cleanup();
    }
  });
  it('a link that goes away and returns while the form is open changes no choice; the next opening starts afresh', async () => {
    const mint = vi.fn(async (_: unknown) => ({ outcome: 'done' as const }));
    const onClose = vi.fn();
    const props = { onClose, editing: null, rights: true, mint: change(mint), edit: change(vi.fn()) };
    bootFixtureCore({ rules: [] });
    const h = render(<KeyDrawer {...props} open linkId="L1" accessCap={undefined} />, { wrapper: CoreQueryProvider });
    const awayAndBack = () => {
      h.rerender(<KeyDrawer {...props} open linkId="" accessCap={false} />);
      expect(screen.queryByRole('radio', { name: words.chat })).toBeNull();
      h.rerender(<KeyDrawer {...props} open linkId="L1" accessCap={false} />);
    };
    awayAndBack();
    expect(card(words.chat).checked).toBe(true);
    // Nothing was touched: closing asks nothing.
    await press(strings['ui.cancel']);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(kit['drawer.discardAsk'])).toBeNull();
    // Closed and opened again: the answer is known now.
    h.rerender(<KeyDrawer {...props} open={false} linkId="L1" accessCap={false} />);
    h.rerender(<KeyDrawer {...props} open linkId="L1" accessCap={false} />);
    await waitFor(() => expect(card(words.full).checked).toBe(true));
    await userEvent.click(card(words.chat));
    awayAndBack();
    expect(card(words.chat).checked).toBe(true);
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect(mint.mock.calls[0]![0]).toMatchObject({ access: 'chat' });
  });
  it('New key after the same drawer showed a key, in hand or not, starts afresh: no right is left over', async () => {
    for (const shown of [{ editId: ID, editing: key() }, { editId: ID, editing: null }]) {
      const onClose = vi.fn();
      const props = { open: true, linkId: 'L1', onClose, rights: true, accessCap: true, mint: change(vi.fn()), edit: change(vi.fn()) };
      bootFixtureCore({ rules: [] });
      const h = render(<KeyDrawer {...props} editing={null} />, { wrapper: CoreQueryProvider });
      await userEvent.click(card(words.full));
      h.rerender(<KeyDrawer {...props} {...shown} />);
      h.rerender(<KeyDrawer {...props} editing={null} />);
      await waitFor(() => expect(card(words.chat).checked).toBe(true));
      await press(strings['ui.cancel']);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(kit['drawer.discardAsk'])).toBeNull();
      cleanup();
    }
  });
  it('an edit of a full key says nothing of why a new key would start on full access', () => {
    form(key(), { cap: false });
    expect(card(words.full).checked).toBe(true);
    expect(screen.queryByText(words['full.agentOld'])).toBeNull();
  });
  it('an edit shows the key\'s own right, whatever the agent takes', async () => {
    const { edit } = form(key({ access: 'chat', accessChosen: true }), { cap: false });
    expect(card(words.chat).checked).toBe(true);
    await userEvent.type(screen.getByLabelText(strings['keyForm.name']), '2');
    await press(strings['ui.save']);
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect(edit.mock.calls[0]![0]).toEqual({ keyId: ID, action: 'edit', fields: { name: 'ci2' } });
  });
  it('says when the computer\'s agent is too old, and says nothing while that is not known', () => {
    const props = { open: true, linkId: 'L1', onClose: () => undefined, editing: null, rights: true, mint: change(vi.fn()), edit: change(vi.fn()) };
    bootFixtureCore({ rules: [] });
    const h = render(<KeyDrawer {...props} accessCap={undefined} />, { wrapper: CoreQueryProvider });
    expect(screen.queryByText(words['chat.agentOld'])).toBeNull();
    h.rerender(<KeyDrawer {...props} accessCap={null} />);
    expect(screen.queryByText(words['chat.agentOld'])).toBeNull();
    h.rerender(<KeyDrawer {...props} accessCap={false} />);
    expect(screen.getByText(words['chat.agentOld'])).toBeTruthy();
  });
  it('a choice once shown is sent, also when a later read no longer says that the API knows rights', async () => {
    const mint = vi.fn(async (_: unknown) => ({ outcome: 'failed' as const }));
    const props = { open: true, linkId: 'L1', onClose: () => undefined, editing: null, accessCap: true, mint: change(mint), edit: change(vi.fn()) };
    bootFixtureCore({ rules: [] });
    const h = render(<KeyDrawer {...props} rights />, { wrapper: CoreQueryProvider });
    h.rerender(<KeyDrawer {...props} rights={false} />);
    expect(card(words.chat).checked).toBe(true);
    await press(strings['keyForm.create']);
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));
    expect(mint.mock.calls[0]![0]).toMatchObject({ access: 'chat' });
  });
});

describe('beside a key just made', () => {
  it('says that it can only chat, or what it opens where there was no choice; nothing for a full access that was picked', () => {
    const { container, rerender } = render(<MadeAccess access="chat" cap={null} />);
    expect(screen.getByText(words['chat.made'])).toBeTruthy();
    expect(screen.queryByText(words['chat.agentOld'])).toBeNull();
    expect(screen.queryByText(words.opens)).toBeNull();
    rerender(<MadeAccess access="full" cap />);
    expect(container).toBeEmptyDOMElement();
    rerender(<MadeAccess access={undefined} cap={false} />);
    expect(screen.getByText(words.opens)).toBeTruthy();
    expect(screen.queryByText(words['chat.made'])).toBeNull();
    expect(screen.queryByText(words['chat.agentOld'])).toBeNull();
  });
});

/** The notice over a list that follows what was sent, as the page's fresh read does. */
function old(answer: (v: Sent, n: number) => Answer = () => ({ outcome: 'done' }), o: { cap: KeyAccessCap; stale?: boolean } = { cap: true }) {
  const sent: Sent[] = [];
  let add: (k: LinkKey) => void = () => undefined;
  let prove: (id: string) => void = () => undefined;
  let capNow: (c: KeyAccessCap) => void = () => undefined;
  function World() {
    const [keys, setKeys] = useState([key({ id: 'a', name: 'widget' }), key({ id: 'b', name: 'ci' })]);
    const [outcome, setOutcome] = useState<string>('idle');
    const [cap, setCap] = useState(o.cap);
    capNow = setCap;
    add = (k) => setKeys((l) => [...l, k]);
    // A read shows that the change whose answer was lost took effect (core's read-back).
    prove = (id) => { setOutcome('idle'); setKeys((l) => l.filter((k) => k.id !== id)); };
    const run = async (v: Sent) => {
      sent.push(v);
      const r = answer(v, sent.length);
      setOutcome(r.outcome);
      // `stale`: the list was not read again after the change.
      if (r.outcome === 'done' && !o.stale) setKeys((l) => l.filter((k) => k.id !== v.keyId));
      return r;
    };
    return <OldKeys keys={keys} cap={cap} change={change(run, { outcome, reset: () => setOutcome('idle'), dismiss: () => setOutcome('idle') })} />;
  }
  bootFixtureCore({ rules: [] });
  const view = render(<World />, { wrapper: CoreQueryProvider });
  return { sent, view, add: (k: LinkKey) => act(() => add(k)), proved: (id: string) => act(() => prove(id)), capIs: (c: KeyAccessCap) => act(() => capNow(c)) };
}
const two = words.old_other.replace('{{count}}', '2');

describe('keys from before', () => {
  it('counts them, and Limit all asks once before it limits exactly these', async () => {
    const { sent } = old();
    expect(screen.getByText(new RegExp(two))).toBeTruthy();
    await press(words['old.limitAll']);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    expect(within(dialog).getByText(words['limit.stops'])).toBeTruthy();
    expect(sent).toEqual([]);
    await userEvent.click(within(dialog).getByRole('button', { name: words['limit.go'] }));
    await waitFor(() => expect(sent).toEqual(['a', 'b'].map((keyId) => ({ keyId, action: 'edit', fields: { access: 'chat' } }))));
    await waitFor(() => expect(screen.queryByText(new RegExp(words['old.limitAll']))).toBeNull());
  });
  it('a key that turns up after the question was asked is not limited by its answer', async () => {
    const { sent, add } = old();
    await press(words['old.limitAll']);
    add(key({ id: 'c', name: 'late' }));
    await press(words['limit.go']);
    await waitFor(() => expect(sent.map((s) => s.keyId)).toEqual(['a', 'b']));
    expect(await screen.findByText(new RegExp(words.old_one.replace('{{count}}', '1')))).toBeTruthy();
  });
  it('the first change that is not confirmed stops the rest', async () => {
    const { sent } = old(() => ({ outcome: 'pending' }));
    await press(words['old.limitAll']);
    await press(words['limit.go']);
    await waitFor(() => expect(sent).toHaveLength(1));
    await act(async () => { await Promise.resolve(); });
    expect(sent).toHaveLength(1);
  });
  it('Choose limits the picked keys and keeps the others without sending a right', async () => {
    const { sent } = old();
    await press(words['old.choose']);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'ci' }));
    await press(strings['ui.save']);
    await waitFor(() => expect(sent).toEqual([
      { keyId: 'a', action: 'edit', fields: { accessChosen: true } },
      { keyId: 'b', action: 'edit', fields: { access: 'chat' } },
    ]));
  });
  it('a refused change leaves the rest counted and can be tried again', async () => {
    const { sent } = old((_, n) => ({ outcome: n === 2 ? 'failed' : 'done' }));
    await press(words['old.choose']);
    await press(strings['ui.save']);
    expect(await screen.findByText(words['limit.failedBody'])).toBeTruthy();
    await press(strings['ui.save']);
    await waitFor(() => expect(sent.map((s) => s.keyId)).toEqual(['a', 'b', 'b']));
  });
  it('Limit all says in words that a part is left, not only that something failed', async () => {
    old((_, n) => ({ outcome: n === 2 ? 'failed' : 'done' }));
    await press(words['old.limitAll']);
    await press(words['limit.go']);
    expect(await screen.findByText(words['limit.failedLine'])).toBeTruthy();
  });
  it('a lost answer that is proved later: the row stays stopped, and says that a part is left', async () => {
    const { sent, proved } = old((_, n) => ({ outcome: n === 1 ? 'pending' : 'done' }));
    await press(words['old.limitAll']);
    await press(words['limit.go']);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(screen.queryByText(words['limit.failedLine'])).toBeNull();
    proved('a');
    expect(await screen.findByText(words['limit.failedLine'])).toBeTruthy();
    // Nothing failed: the dialog does not say so.
    expect(document.querySelector('[data-dialog-outcome]')?.textContent ?? '').toBe('');
    expect(sent).toHaveLength(1);
    await press(words['limit.go']);
    await waitFor(() => expect(sent.map((s) => s.keyId)).toEqual(['a', 'b']));
  });
  it('Choose after a lost answer: proved, it says that a part is left; no longer tracked, it claims nothing', async () => {
    for (const proves of [true, false]) {
      const { sent, proved, view } = old(() => ({ outcome: 'pending' }));
      await press(words['old.choose']);
      await press(strings['ui.save']);
      expect(await screen.findByText(strings['keys.notConfirmed'])).toBeTruthy();
      expect(sent).toHaveLength(1);
      if (proves) proved('a');
      else {
        await press('Stop tracking');
        await userEvent.click(await screen.findByRole('button', { name: 'Stop tracking anyway' }));
      }
      await waitFor(() => expect(screen.queryByText(strings['keys.notConfirmed'])).toBeNull());
      expect(screen.queryByText(words['limit.failedBody']) !== null).toBe(proves);
      view.unmount();
    }
  });
  it('a key whose change was confirmed is decided at once, also while the list still shows it as before', async () => {
    const { sent } = old((_, n) => ({ outcome: n === 2 ? 'failed' : 'done' }), { cap: true, stale: true });
    await press(words['old.choose']);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'widget' }));
    await press(strings['ui.save']);
    expect(await screen.findByText(words['limit.failedBody'])).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'widget' })).toBeNull();
    await press(strings['ui.save']);
    await waitFor(() => expect(sent.map((s) => s.keyId)).toEqual(['a', 'b', 'b']));
    await waitFor(() => expect(screen.queryByText(new RegExp(words['old.limitAll']))).toBeNull());
  });
  it('closes the question when the computer\'s agent turns out to refuse such keys', async () => {
    const { capIs } = old();
    await press(words['old.limitAll']);
    expect(await screen.findByText(words['limit.stops'])).toBeTruthy();
    capIs(false);
    await waitFor(() => expect(screen.queryByText(words['limit.stops'])).toBeNull());
  });
  it('leaving the tab in the middle stops the rest', async () => {
    let answer: (r: Answer) => void = () => undefined;
    const run = vi.fn((_: unknown) => new Promise<Answer>((r) => { answer = r; }));
    bootFixtureCore({ rules: [] });
    const h = render(<OldKeys keys={[key({ id: 'a' }), key({ id: 'b' })]} cap change={change(run)} />, { wrapper: CoreQueryProvider });
    await press(words['old.limitAll']);
    await press(words['limit.go']);
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    h.unmount();
    await act(async () => { answer({ outcome: 'done' }); await Promise.resolve(); });
    expect(run).toHaveBeenCalledTimes(1);
  });
  it('says nothing where the agent is too old, or has not said: limiting would shut the keys out', () => {
    for (const cap of [false, null, undefined] as const) {
      const { view } = old(undefined, { cap });
      expect(screen.queryByText(new RegExp(two))).toBeNull();
      view.unmount();
    }
  });
});
