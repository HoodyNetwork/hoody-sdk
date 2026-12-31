// Changing the key of a storage that is connected already: which of its fields the program takes for that, and the body it gets.
// Who and where (host, user, bucket, region) can't change this way: that is another storage, added anew.
import { tokenText } from './logic';
import { providerOf, type Field, type ProviderId } from './providers';

/** What the program lets be changed (hoody-files, UPDATABLE_CREDENTIAL_KEYS). A service whose key has another name can't change it. */
export const KEY_FIELDS = [
  'pass', 'password', 'key', 'key_pem', 'passphrase', 'key_file_pass', 'token', 'refresh_token', 'auth_token', 'bearer_token', 'session_token',
  'secret', 'secret_key', 'secret_access_key', 'access_key_id', 'client_secret', 'client_id', 'service_account_credentials', 'private_key',
] as const;
const CLIENT = ['client_id', 'client_secret'];
/** Two halves of one key: the program takes them together or not at all. */
const PAIR = ['access_key_id', 'secret_access_key'];

/** The fields of a storage's key: `main` asked at once, `more` folded (an own client). Nothing in `main`: this service's key can't
 *  be changed here. */
export function keyFields(type: ProviderId): { main: Field[]; more: Field[] } {
  const can = (providerOf(type)?.fields ?? []).filter((f) => (KEY_FIELDS as readonly string[]).includes(f.key));
  const secret = can.some((f) => !CLIENT.includes(f.key) && f.kind !== 'text');
  return secret ? { main: can.filter((f) => !CLIENT.includes(f.key)), more: can.filter((f) => CLIENT.includes(f.key)) } : { main: [], more: [] };
}

/** What is still missing, by key: a pair needs both halves; otherwise one field is enough, and with none the first is asked for. */
export function keyMissing(fields: readonly Field[], values: Readonly<Record<string, string>>): string[] {
  const has = (k: string) => !!(values[k] ?? '').trim();
  const there = (k: string) => fields.some((f) => f.key === k);
  const pair = PAIR.every(there) ? PAIR.filter((k) => !has(k)) : [];
  const needs = fields.filter((f) => f.needs && has(f.key) && !has(f.needs)).map((f) => f.needs!);
  const main = fields.filter((f) => !CLIENT.includes(f.key));
  const none = !pair.length && main.length > 0 && !main.some((f) => has(f.key)) ? [main[0]!.key] : [];
  return [...new Set([...pair, ...needs, ...none])];
}

/** The body of the change; null while something is missing or can't be read. A storage signs in with a password or with a private
 *  key: the new one takes the place of the other, and a new key without a passphrase drops the old passphrase. */
export function keyBody(type: ProviderId, fields: readonly Field[], values: Readonly<Record<string, string>>): Record<string, string | null> | null {
  if (!fields.length || keyMissing(fields, values).length) return null;
  const body: Record<string, string | null> = {};
  for (const f of fields) {
    const raw = values[f.key] ?? '';
    if (!raw.trim()) continue;
    if (f.kind === 'token') {
      const token = tokenText(raw);
      if (token === null) return null;
      body[f.key] = token;
    } else if (f.kind === 'pem') body[f.key] = raw.trim().replace(/\r\n|\r|\n/g, '\\n');
    else body[f.key] = f.kind === 'text' ? raw.trim() : raw;
  }
  if (providerOf(type)?.oneOf?.includes('key_pem')) {
    if (body.key_pem) { body.pass = null; body.key_file_pass ??= null; }
    else if (body.pass) { body.key_pem = null; body.key_file_pass = null; }
    // A passphrase alone changes nothing of how it signs in.
    else return null;
  }
  return body;
}
