// computer-proofs.ts: the strict readers behind the proofs of the two computer settings several pages change under one
// lock: a computer's realm set ('computer.realms': Computers, Realms) and its SSH key ('computer.ssh_key': Computers,
// Keys). Every page that records or proves one of these changes uses these, so a held change gets the same answer
// whichever page sent it. A field the read did not carry, or carried as anything else, proves nothing: never an empty
// set, never a removed key.
import { isRealmId } from './realm-id';

/** A computer's realm set as the API answered it: a list of realm ids (a repeated id counts once), or null when it is
 *  missing or holds anything else. Never filtered into a smaller list: a malformed answer is unknown, so it can neither
 *  be the baseline a whole-set write keeps nor prove a held one. */
export function realmSetOf(v: unknown): string[] | null {
  return Array.isArray(v) && v.every(isRealmId) ? [...new Set(v as string[])] : null;
}

/** The held realm-set change's proof: a fresh row of that computer (`rows`, any list the change reads) whose realm set
 *  (strict: realmSetOf) is exactly the sent one (`identity.realms`, sorted). A missing or malformed set proves nothing. */
export function realmSetProves(identity: unknown, rows: readonly unknown[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: unknown; realms?: unknown };
  if (typeof i.computer !== 'string' || !Array.isArray(i.realms)) return undefined;
  const row = rows.find((r) => (r as { id?: unknown } | null)?.id === i.computer);
  const now = row ? realmSetOf((row as { realm_ids?: unknown }).realm_ids) : null;
  return now && JSON.stringify([...now].sort()) === JSON.stringify(i.realms) ? 'applied' : undefined;
}

/** A key as the server may store it: the algorithm and the base64 body (the comment and spacing left out). */
export function sshKeyBody(key: string | null | undefined): string | null {
  const parts = typeof key === 'string' ? key.trim().split(/\s+/) : [];
  return parts.length >= 2 && parts[0] && parts[1] ? `${parts[0]} ${parts[1]}` : null;
}

/** A short print of a public key, the identity of a change under the shared `computer.ssh_key` lock. Not a secret's
 *  protection: a public key is not secret; the print only tells changes apart. '' and null are 'none'. */
export function sshKeyPrint(key: string | null | undefined): string {
  const k = (key ?? '').trim();
  if (!k) return 'none';
  let h = 0x811c9dc5;
  for (let n = 0; n < k.length; n++) h = Math.imul(h ^ k.charCodeAt(n), 0x01000193) >>> 0;
  return h.toString(16);
}

/** What a held SSH key change records: the computer and prints of the whole key and of its body (`body` lets a
 *  stored key without its comment still match). */
export function sshKeyIdentity(computer: string, key: string | null): { computer: string; key: string; body: string } {
  return { computer, key: sshKeyPrint(key), body: sshKeyPrint(sshKeyBody(key)) };
}

/** The held SSH key change's proof: a fresh row of that computer whose `ssh_public_key` is the key sent (whole, or the
 *  same body), or none after a removal. None is what the API answers for an empty slot, null (a removal stores null),
 *  or '' (a page's select of that null). A row without the field, or with another type, proves nothing, a removal
 *  included. A hold recorded with the whole-key print only (no `body`) still matches on the whole key. */
export function sshKeyProves(identity: unknown, rows: readonly unknown[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: unknown; key?: unknown; body?: unknown };
  if (typeof i.computer !== 'string' || typeof i.key !== 'string') return undefined;
  const row = rows.find((r) => (r as { id?: unknown } | null)?.id === i.computer) as { ssh_public_key?: unknown } | undefined;
  if (!row || (typeof row.ssh_public_key !== 'string' && row.ssh_public_key !== null)) return undefined;
  const now = row.ssh_public_key || null;
  if (sshKeyPrint(now) === i.key) return 'applied';
  return typeof i.body === 'string' && i.body !== 'none' && sshKeyPrint(sshKeyBody(now)) === i.body ? 'applied' : undefined;
}
