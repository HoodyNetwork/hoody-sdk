// What a create that is answered "created" can lack: the SSH key that was sent (it lost a uniqueness race; the API notes it
// on the create, the answer's ssh_public_key is null), or the virtual machines that were asked for (the answer's kvm is
// false). The create's select keeps only those two facts, so the drawer can say them.
// | 1 | the create's select answers 'none' for an answer with ssh_public_key null, 'set' for one naming a key | 'select keeps the key state' |
// | 2 | the create's select answers whether virtual machines are on; undefined when the answer does not say   | 'select keeps the virtual machines state' |
// | 3 | but for the id, nothing else of the answer leaves select (no key text, no environment)               | 'select keeps nothing else' |
// | 4 | keyNotInstalled only when a key was sent and the answer names none                                   | 'keyNotInstalled' |
// | 5 | kvmLeftOff only when virtual machines were asked for and the answer says they are off                | 'kvmLeftOff' |
// The drawer's own words: create.kvmoff.test.tsx.
import { describe, expect, it } from 'vitest';
import { createdWith, keyNotInstalled, kvmLeftOff } from './create-logic';
import { computersTable } from './data';

const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl user@host';
const select = (raw: unknown) => computersTable.changes!.create!.select!(raw, undefined as never);
const answer = (computer: Record<string, unknown>) => ({ statusCode: 201, message: 'Computer creation initiated successfully', data: computer });

describe('create: what the new computer lacks', () => {
  it('select keeps the key state', () => {
    expect(select(answer({ id: 'a'.repeat(24), name: 'box', ssh_public_key: null }))).toMatchObject({ key: 'none' });
    expect(select(answer({ id: 'a'.repeat(24), name: 'box', ssh_public_key: KEY }))).toMatchObject({ key: 'set' });
    expect(select({ data: { computer: { id: 'a'.repeat(24), ssh_public_key: null } } })).toMatchObject({ key: 'none' });
    expect(select(answer({ id: 'a'.repeat(24), name: 'box' }))).toEqual({ id: 'a'.repeat(24), key: undefined, kvm: undefined });
    expect(select(null)).toEqual({ key: undefined, kvm: undefined });
  });

  it('select keeps the virtual machines state', () => {
    expect(select(answer({ id: 'a'.repeat(24), name: 'box', kvm: false }))).toMatchObject({ kvm: false });
    expect(select(answer({ id: 'a'.repeat(24), name: 'box', kvm: true }))).toMatchObject({ kvm: true });
    expect(select({ data: { computer: { id: 'a'.repeat(24), kvm: false } } })).toMatchObject({ kvm: false });
    expect(select(answer({ id: 'a'.repeat(24), name: 'box', kvm: 'no' }))).toMatchObject({ kvm: undefined });
  });

  it('select keeps nothing else', () => {
    const out = select(answer({ id: 'a'.repeat(24), name: 'box', kvm: true, ssh_public_key: KEY, environment_vars: { TOKEN: 'secret-value' } }));
    expect(out).toEqual({ id: 'a'.repeat(24), key: 'set', kvm: true });
    expect(JSON.stringify(out)).not.toContain('AAAA');
    expect(JSON.stringify(out)).not.toContain('secret-value');
  });

  it('keyNotInstalled', () => {
    expect(keyNotInstalled({ name: 'box', ssh_public_key: KEY }, createdWith(answer({ ssh_public_key: null })))).toBe(true);
    expect(keyNotInstalled({ name: 'box', ssh_public_key: KEY }, createdWith(answer({ ssh_public_key: KEY })))).toBe(false);
    // No key was sent: an answer with none is the plain case.
    expect(keyNotInstalled({ name: 'box' }, createdWith(answer({ ssh_public_key: null })))).toBe(false);
    // The answer does not say (a held create proved later has no answer): nothing is claimed.
    expect(keyNotInstalled({ name: 'box', ssh_public_key: KEY }, undefined)).toBe(false);
  });

  it('kvmLeftOff', () => {
    expect(kvmLeftOff({ name: 'box', kvm: true }, createdWith(answer({ kvm: false })))).toBe(true);
    expect(kvmLeftOff({ name: 'box', kvm: true }, createdWith(answer({ kvm: true })))).toBe(false);
    // Not asked for: off is the plain case.
    expect(kvmLeftOff({ name: 'box' }, createdWith(answer({ kvm: false })))).toBe(false);
    // The answer does not say: nothing is claimed.
    expect(kvmLeftOff({ name: 'box', kvm: true }, createdWith(answer({ name: 'box' })))).toBe(false);
    expect(kvmLeftOff({ name: 'box', kvm: true }, undefined)).toBe(false);
  });
});
