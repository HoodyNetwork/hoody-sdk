// The password or the private key typed for a server over SSH: what the terminal takes of them, and why it would not. Plain checks, so
// that the field can say it before Connect; nothing here keeps or sends a value.
//   - A password: at most SSH_PASSWORD_MAX bytes and none of SSH_PASSWORD_REFUSED (the terminal's own rule), said with the sign.
//   - A private key: a text that begins with "-----BEGIN ... PRIVATE KEY-----". One with a passphrase cannot be used yet, a
//     public key or PuTTY's own file is told apart.
import { SSH_KEY_MAX, SSH_PASSWORD_MAX, SSH_PASSWORD_REFUSED } from '@core';

/** How the person signs in: with what they type here, or with a key that is on the computer already. */
export type SignWay = 'password' | 'key' | 'computer';
export type Secret = { readonly ssh_password: string } | { readonly ssh_key: string };

export type PasswordFault = { readonly why: 'empty' | 'long' | 'control' } | { readonly why: 'sign'; readonly sign: string };
export function passwordFault(v: string): PasswordFault | null {
  if (v === '') return { why: 'empty' };
  if (/[\u0000-\u001f\u007f]/.test(v)) return { why: 'control' };
  const sign = [...v].find((c) => SSH_PASSWORD_REFUSED.includes(c));
  if (sign !== undefined) return { why: 'sign', sign };
  return new TextEncoder().encode(v).length > SSH_PASSWORD_MAX ? { why: 'long' } : null;
}

export type KeyFault = 'empty' | 'public' | 'putty' | 'not' | 'cut' | 'long' | 'passphrase';
const BODY = /-----BEGIN ([A-Z0-9 ]*)PRIVATE KEY-----([\s\S]*?)-----END \1PRIVATE KEY-----/;
/** Whether an OpenSSH key names a cipher: it is locked with a passphrase then. */
function openSshLocked(body: string): boolean {
  try {
    const bin = atob(body.replace(/\s+/g, ''));
    const magic = 'openssh-key-v1\u0000';
    if (!bin.startsWith(magic)) return false;
    const at = magic.length;
    const len = bin.charCodeAt(at + 2) * 256 + bin.charCodeAt(at + 3);
    return bin.slice(at + 4, at + 4 + len) !== 'none';
  } catch { return false; }
}
export function keyFault(v: string): KeyFault | null {
  const text = v.trim();
  if (text === '') return 'empty';
  if (text.length > SSH_KEY_MAX) return 'long';
  if (/^PuTTY-User-Key-File-/.test(text)) return 'putty';
  if (/^(?:ssh-|ecdsa-sha2-|sk-)\S+ AAAA/.test(text) || text.startsWith('---- BEGIN SSH2 PUBLIC KEY') || /^-----BEGIN [A-Z0-9 ]*PUBLIC KEY-----/.test(text)) return 'public';
  if (!/^-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(text)) return 'not';
  const m = BODY.exec(text);
  if (!m) return 'cut';
  if (m[1]!.includes('ENCRYPTED') || /^\s*Proc-Type:.*ENCRYPTED/m.test(m[2]!) || (m[1] === 'OPENSSH ' && openSshLocked(m[2]!))) return 'passphrase';
  return null;
}

/** The key as the terminal takes it: its text with plain line ends and one at its end, in base64. */
export function keyValue(v: string): string {
  const bytes = new TextEncoder().encode(v.trim().replace(/\r\n?/g, '\n') + '\n');
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** What goes into the request; null: nothing does, or it is not fit to be sent. */
export function secretOf(way: SignWay, password: string, key: string): Secret | null {
  if (way === 'password') return passwordFault(password) ? null : { ssh_password: password };
  if (way === 'key') return keyFault(key) ? null : { ssh_key: keyValue(key) };
  return null;
}
