// computer-proofs.ts: the strict realm-set and SSH key readers every page proves its shared-lock changes with.
import { describe, expect, it } from 'vitest';
import { realmSetOf, realmSetProves, sshKeyBody, sshKeyIdentity, sshKeyPrint, sshKeyProves } from './computer-proofs';

const C = 'c'.repeat(24);
const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHf3hGx1mFvZk1D6c2zH4o7b1b0bqkVv8jJ8w5Q2nX1y ada@atlas';

describe('realm set reader', () => {
  it.each([
    ['a list of realm ids', [B, A, A], [B, A]],
    ['an empty list', [], []],
    ['missing', undefined, null],
    ['null', null, null],
    ['not a list', A, null],
    ['a list with a bad id', [A, 'bad'], null],
    ['a list with a number', [A, 7], null],
  ])('%s', (_, v, want) => {
    expect(realmSetOf(v)).toEqual(want);
  });
});

describe('realm set proof', () => {
  const sent = { computer: C, realms: [A, B] };
  it('a row of the computer with exactly the sent set proves it', () => {
    expect(realmSetProves(sent, [{ id: C, realm_ids: [B, A] }])).toBe('applied');
  });
  it('a row without realm_ids proves nothing, not even an empty set', () => {
    expect(realmSetProves({ computer: C, realms: [] }, [{ id: C }])).toBeUndefined();
    expect(realmSetProves({ computer: C, realms: [] }, [{ id: C, realm_ids: null }])).toBeUndefined();
    expect(realmSetProves({ computer: C, realms: [] }, [{ id: C, realm_ids: [] }])).toBe('applied');
  });
  it('a malformed set, another set, another computer or a malformed hold proves nothing', () => {
    expect(realmSetProves(sent, [{ id: C, realm_ids: [A, B, 'bad'] }])).toBeUndefined();
    expect(realmSetProves(sent, [{ id: C, realm_ids: [A] }])).toBeUndefined();
    expect(realmSetProves(sent, [{ id: A, realm_ids: [A, B] }])).toBeUndefined();
    expect(realmSetProves({ computer: C }, [{ id: C, realm_ids: [] }])).toBeUndefined();
    expect(realmSetProves(null, [{ id: C, realm_ids: [] }])).toBeUndefined();
  });
});

describe('ssh key proof', () => {
  it('prints are stable: none for empty, spacing at the ends ignored, the body without its comment', () => {
    expect(sshKeyPrint('')).toBe('none');
    expect(sshKeyPrint(null)).toBe('none');
    expect(sshKeyPrint(` ${KEY} `)).toBe(sshKeyPrint(KEY));
    expect(sshKeyBody(KEY)).toBe(KEY.split(' ').slice(0, 2).join(' '));
    expect(sshKeyBody('ssh-ed25519')).toBeNull();
  });
  it('the key sent, whole or without its comment, proves it', () => {
    const held = sshKeyIdentity(C, KEY);
    expect(sshKeyProves(held, [{ id: C, ssh_public_key: KEY }])).toBe('applied');
    expect(sshKeyProves(held, [{ id: C, ssh_public_key: sshKeyBody(KEY) }])).toBe('applied');
    expect(sshKeyProves(held, [{ id: C, ssh_public_key: `${sshKeyBody(KEY)} other@host` }])).toBe('applied');
  });
  it('a hold that recorded only the whole key still matches on the whole key', () => {
    const old = { computer: C, key: sshKeyPrint(KEY) };
    expect(sshKeyProves(old, [{ id: C, ssh_public_key: KEY }])).toBe('applied');
    expect(sshKeyProves(old, [{ id: C, ssh_public_key: sshKeyBody(KEY) }])).toBeUndefined();
  });
  it('a removal is proved only by a row that carries the field empty, never by a row without it', () => {
    const removal = sshKeyIdentity(C, null);
    expect(sshKeyProves(removal, [{ id: C, ssh_public_key: '' }])).toBe('applied');
    // The API's own answer for an empty slot (a removal stores null): the raw list rows Computers proves on carry it.
    expect(sshKeyProves(removal, [{ id: C, ssh_public_key: null }])).toBe('applied');
    expect(sshKeyProves(removal, [{ id: C }])).toBeUndefined();
    expect(sshKeyProves(removal, [{ id: C, ssh_public_key: 0 }])).toBeUndefined();
    expect(sshKeyProves(sshKeyIdentity(C, KEY), [{ id: C, ssh_public_key: null }])).toBeUndefined();
    expect(sshKeyProves(sshKeyIdentity(C, KEY), [{ id: C }])).toBeUndefined();
  });
  it('another key, another computer or a malformed hold proves nothing', () => {
    expect(sshKeyProves(sshKeyIdentity(C, KEY), [{ id: C, ssh_public_key: 'ssh-ed25519 AAAAother' }])).toBeUndefined();
    expect(sshKeyProves(sshKeyIdentity(C, KEY), [{ id: A, ssh_public_key: KEY }])).toBeUndefined();
    expect(sshKeyProves({ computer: C }, [{ id: C, ssh_public_key: '' }])).toBeUndefined();
  });
});
