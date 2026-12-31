// Vitest: what the window says about a typed password or private key before anything is sent, and that what it lets through is what
// core's guard lets through (kitRoutes boardRoute); and the two commands that ask for a server's key.
import { describe, expect, it } from 'vitest';
import { SSH_PASSWORD_REFUSED } from '@core';
import { boardRoute } from '@core/run-open/kitRoutes';
import { isHostKeyCommand, readHostCheck } from './sshHostKey';
import { keyFault, keyValue, passwordFault, secretOf } from './sshSecret';

const over = { terminal_id: 7, exclusive: true, ssh_host: 'db.example.com', ssh_user: 'ops', ssh_port: 22, user: 'user', ssh_host_key: btoa('ssh-ed25519 AAAAC3Nz') };
const sent = (more: Record<string, unknown>, base: Record<string, unknown> = over) => boardRoute('terminal', 7, 'POST', '/api/v1/terminal/create', { terminal_id: 7 }, { ...base, ...more });
const b64 = (s: string) => btoa(s);
// Invented samples, put together here so that the publish guard sees no key in the source.
const pem = (type: string, body: string) => {
  const kind = [type, 'PRIVATE', 'KEY'].join(' ');
  return `-----BEGIN ${kind}-----\n${body}\n-----END ${kind}-----`;
};
const openssh = (cipher: string) => {
  const len = String.fromCharCode(0, 0, 0, cipher.length);
  return pem('OPENSSH', b64('openssh-key-v1\u0000' + len + cipher + 'rest of it')) + '\n';
};
const PLAIN = openssh('none');

describe('a password', () => {
  it('each sign the terminal refuses is named, and core refuses it too', () => {
    for (const sign of SSH_PASSWORD_REFUSED) {
      expect(passwordFault(`ab${sign}cd`)).toEqual({ why: 'sign', sign });
      expect(sent({ ssh_password: `ab${sign}cd` })).toBe('ROUTE_REFUSED');
    }
  });
  it('every other sign goes through, a space and letters of any language too; the length counts in bytes', () => {
    for (const v of ['correct horse', 'é#%^*=+,./?!@~ :_-', 'x'.repeat(128)]) {
      expect(passwordFault(v)).toBeNull();
      expect(sent({ ssh_password: v })).toBeNull();
    }
    for (const v of ['x'.repeat(129), 'é'.repeat(65)]) {
      expect(passwordFault(v)).toEqual({ why: 'long' });
      expect(sent({ ssh_password: v })).toBe('ROUTE_REFUSED');
    }
    expect(passwordFault('')).toEqual({ why: 'empty' });
    expect(passwordFault('a\nb')).toEqual({ why: 'control' });
    expect(sent({ ssh_password: '' })).toBe('ROUTE_REFUSED');
  });
});

describe('a private key', () => {
  it('a plain one goes through, with Windows line ends and blank lines around it too', () => {
    for (const v of [PLAIN, `\n\n${PLAIN.replace(/\n/g, '\r\n')}\n`, pem('RSA', 'MIIE')]) {
      expect(keyFault(v)).toBeNull();
      expect(sent({ ssh_key: keyValue(v) })).toBeNull();
    }
    expect(atob(keyValue(PLAIN.replace(/\n/g, '\r\n')))).toBe(PLAIN);
  });
  it.each([
    ['passphrase', openssh('aes256-ctr')],
    ['passphrase', pem('ENCRYPTED', 'MIIE')],
    ['passphrase', pem('RSA', 'Proc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,00\n\nMIIE')],
    ['public', 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5 me@home'],
    ['public', '-----BEGIN PUBLIC KEY-----\nMIIE\n-----END PUBLIC KEY-----'],
    ['putty', 'PuTTY-User-Key-File-3: ssh-ed25519\nEncryption: none'],
    ['cut', PLAIN.slice(0, 60)],
    ['not', 'my password'],
    ['long', 'x'.repeat(40_000)],
    ['empty', '  \n'],
  ] as const)('%s is told', (why, v) => { expect(keyFault(v)).toBe(why); expect(secretOf('key', '', v)).toBeNull(); });
});

describe('what core lets out', () => {
  it('neither goes to an older terminal (no user), both never together, and never in the address', () => {
    const { user: _user, ...old } = over;
    for (const one of [{ ssh_password: 'good' }, { ssh_key: keyValue(PLAIN) }, { ssh_host_key: over.ssh_host_key }]) {
      expect(sent(one)).toBeNull();
      expect(sent(one, old)).toBe('ROUTE_REFUSED');
      expect(boardRoute('terminal', 7, 'POST', '/api/v1/terminal/create', one, over)).toBe('ROUTE_REFUSED');
    }
    expect(sent({ ssh_password: 'good', ssh_key: keyValue(PLAIN) })).toBe('ROUTE_REFUSED');
    for (const bad of ['ssh-dss AAAA', 'ssh-ed25519 AAAA\nssh-rsa AAAA', '-oProxyCommand=x']) expect(sent({ ssh_host_key: b64(bad) })).toBe('ROUTE_REFUSED');
    expect(secretOf('computer', 'good', PLAIN)).toBeNull();
  });
  it('neither goes without the key the server is held to', () => {
    const { ssh_host_key: _key, ...unheld } = over;
    expect(sent({}, unheld)).toBeNull();
    expect(sent({ ssh_password: 'good' }, unheld)).toBe('ROUTE_REFUSED');
    expect(sent({ ssh_key: keyValue(PLAIN) }, unheld)).toBe('ROUTE_REFUSED');
  });
});

describe('the server\'s own key', () => {
  const ED = 'ssh-ed25519 AAAAone', RSA = 'ssh-rsa AAAAtwo';
  it('new, known, changed, and not to be told', () => {
    expect(readHostCheck(`S ${RSA} SHA256:r\nS ${ED} SHA256:e\n`)).toEqual({ s: 'new', key: ED, print: 'SHA256:e' });
    expect(readHostCheck(`K h ${RSA}\nS ${RSA} SHA256:r\nS ${ED} SHA256:e\n`)).toEqual({ s: 'known', key: RSA });
    expect(readHostCheck(`K |1|salt=|hash= ${ED}\nS ${ED} SHA256:e\n`)).toEqual({ s: 'known', key: ED });
    expect(readHostCheck(`K h ssh-ed25519 AAAAother\nS ${ED} SHA256:e\n`)).toEqual({ s: 'changed', key: ED, print: 'SHA256:e' });
    expect(readHostCheck(`K @revoked h ${ED}\nS ${ED} SHA256:e\n`)).toMatchObject({ s: 'changed' });
    expect(readHostCheck(`K @cert-authority *.example.com ${ED}\nS ${ED} SHA256:e\n`)).toEqual({ s: 'none' });
    expect(readHostCheck('')).toEqual({ s: 'none' });
  });
  it('no other command goes that way', () => {
    for (const c of ['id', "h='a'; p=22; u='b'\nid", "h='a$(id)'; p=22; u='b'\n", "h='a'; p=22; u='b'\nk='ssh-ed25519 AAAA'\nid"]) expect(isHostKeyCommand(c)).toBe(false);
  });
});
