// Vitest: the kept SSH servers in the account's vault: only whole rows are read, a change goes on top of what another device wrote,
// a list this Hub does not know is never written over, and a session without the vault's right asks nothing.
// drawn: the list is read only while something on screen follows it (useSshServers).
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answers, bootFixtureCore, forgetSshServer, KEPT_MAX, keepSshServer, refreshSshServers, reply, useSshServers, vaultKeyPutRoute, type KeptSsh } from '@core';
import { parseKept, readStored, resetSshServersForTests, SSH_SERVERS_KEY, withKept } from './sshServers';

const one = (id: string, more: Partial<KeptSsh> = {}): KeptSsh => ({ id, name: 'Backup server', host: 'db.example.com', user: 'ops', port: 22, computer: 'c1', ...more });
const AT = 'hub_fx_themes';
type Stored = Record<string, { value: string; n: number }>;
const stored = (): Stored => JSON.parse(sessionStorage.getItem(AT) ?? '{}') as Stored;
/** As another device: the vault's entry changes and its version goes up. */
const elsewhere = (value: unknown) => {
  const all = stored();
  sessionStorage.setItem(AT, JSON.stringify({ ...all, [SSH_SERVERS_KEY]: { value: JSON.stringify(value), n: (all[SSH_SERVERS_KEY]?.n ?? 0) + 1 } }));
};
const inVault = () => JSON.parse(stored()[SSH_SERVERS_KEY]!.value) as { v: number; servers: KeptSsh[] };

let seen: ReturnType<typeof useSshServers>;
function View() { seen = useSshServers(); return null; }
const show = async (s: string) => { render(<View />); await waitFor(() => expect(seen.s).toBe(s)); };

beforeEach(() => { sessionStorage.clear(); resetSshServersForTests(); bootFixtureCore({ rules: [] }); });
afterEach(() => { cleanup(); act(() => { resetSshServersForTests(); }); });

it('reads whole rows and leaves the others out, also a password that stands beside one', () => {
  expect(parseKept('x')).toEqual([]);
  expect(parseKept([{ ...one('a'), password: 'x' }, null, { id: 'b' }, one('c', { port: 0 }), one('d', { port: 70000 }), one('e', { name: ' ' }), one('f', { host: 'a\nb' }), one('a', { name: 'Twice' })])).toEqual([one('a')]);
});

it('tells no list from one that is not its own', () => {
  expect(readStored(null)).toEqual([]);
  expect(readStored('{"v":1,"servers":[]}')).toEqual([]);
  expect(readStored('{"v":2,"servers":[]}')).toBeNull();
  expect(readStored('nothing')).toBeNull();
});

it('puts a changed one in its place, a new one last, and none into a full list', () => {
  expect(withKept([one('a'), one('b')], one('a', { name: 'New' })).map((x) => x.name)).toEqual(['New', 'Backup server']);
  const full = Array.from({ length: KEPT_MAX }, (_, i) => one(`k${i}`));
  expect(withKept(full, one('z'))).toBe(full);
});

it('keeps one for the account, and shows it', async () => {
  await show('ready');
  expect(seen.list).toEqual([]);
  await act(async () => { expect(await keepSshServer(one('a'))).toBeNull(); });
  expect(seen.list).toEqual([one('a')]);
  expect(inVault()).toEqual({ v: 1, servers: [one('a')] });
});

it('a change goes on top of what another device has written since', async () => {
  await show('ready');
  await act(async () => { await keepSshServer(one('a')); });
  elsewhere({ v: 1, servers: [one('a'), one('b', { name: 'From the phone' })] });
  await act(async () => { expect(await keepSshServer(one('c'))).toBeNull(); });
  expect(inVault().servers.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  await act(async () => { expect(await forgetSshServer('a')).toBeNull(); });
  expect(seen.list.map((x) => x.id)).toEqual(['b', 'c']);
});

it('two changes at once both stay', async () => {
  await show('ready');
  await act(async () => { await Promise.all([keepSshServer(one('a')), keepSshServer(one('b'))]); });
  expect(inVault().servers.map((x) => x.id)).toEqual(['a', 'b']);
});

it('another device writes between the read and the write: refused by the vault, done again on top of it', async () => {
  let puts = 0;
  // The rule never answers: at the first write it only lets the other device be faster.
  bootFixtureCore({ rules: [reply(vaultKeyPutRoute, answers.ok({}), { when: () => { if (puts++ === 0) elsewhere({ v: 1, servers: [one('b')] }); return false; } })] });
  await show('ready');
  await act(async () => { expect(await keepSshServer(one('a'))).toBeNull(); });
  expect(puts).toBe(2);
  expect(inVault().servers.map((x) => x.id)).toEqual(['b', 'a']);
});

it('an answer that was lost is read back: kept once, not written again', async () => {
  let puts = 0;
  bootFixtureCore({ rules: [reply(vaultKeyPutRoute, () => { puts++; elsewhere({ v: 1, servers: [one('a')] }); return answers.lost(0); })] });
  await show('ready');
  await act(async () => { expect(await keepSshServer(one('a'))).toBeNull(); });
  expect(puts).toBe(1);
  expect(seen.list).toEqual([one('a')]);
});

it('a list a newer Hoody wrote is not shown and not written over', async () => {
  elsewhere({ v: 2, servers: ['?'] });
  await show('foreign');
  await act(async () => { expect(await keepSshServer(one('a'))).toBe('foreign'); });
  expect(inVault()).toEqual({ v: 2, servers: ['?'] });
});

it('a full list says so and stays', async () => {
  elsewhere({ v: 1, servers: Array.from({ length: KEPT_MAX }, (_, i) => one(`k${i}`)) });
  await show('ready');
  await act(async () => { expect(await keepSshServer(one('z'))).toBe('full'); });
  expect(inVault().servers).toHaveLength(KEPT_MAX);
});

it('what another device kept shows at the next read', async () => {
  await show('ready');
  elsewhere({ v: 1, servers: [one('b')] });
  await act(async () => { await refreshSshServers(); });
  expect(seen.list).toEqual([one('b')]);
});
