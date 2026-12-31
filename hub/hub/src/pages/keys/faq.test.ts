// Vitest: the keys page's questions. The builder is the one list every tab, the key drawers and the made-share
// panel read: twelve questions in a fixed order under three headings, each answered from its own strings, the answers tied to the rules they state.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import { fullHelpKey } from './logic';
import { checkSshKey } from './ssh-logic';
import strings from './strings.en.json';

const IDS = ['whatIsKey', 'rights', 'realms', 'endsAndAddresses', 'shareRealm', 'shareMessage', 'sshKey', 'leaked', 'password', 'change', 'agentKey', 'sshOff'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('keys pageFaq', () => {
  const { items, byId } = pageFaq(t as never);
  /** An answer's words, without the marks of its bold words. */
  const say = (id: (typeof IDS)[number]) => said(byId[id].a);

  it('lists the twelve questions in order under three headings, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    const [keys, sharing, ssh] = [strings['faq.group.keys'], strings['faq.group.sharing'], strings['faq.group.ssh']];
    expect(items.map((i) => i.group)).toEqual([keys, keys, keys, keys, sharing, sharing, ssh, keys, keys, keys, keys, ssh]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short, in plain paragraphs and lists', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a).not.toMatch(/<|\{\{/);
    }
  });

  it('the rights answer says what holds in every case: the vault is off with Full; the drawer says a made key never gets more', () => {
    // What Full covers beyond that depends on the server's list; the drawer's own help line says which (logic.ts fullHelpKey).
    expect(fullHelpKey(null)).toBe('nk.fullBilling');
    expect(fullHelpKey({ rights: [], full: {}, billing: true, templates: [] } as never)).toBe('nk.fullBilling');
    expect(fullHelpKey({ rights: [], full: {}, billing: false, templates: [] } as never)).toBe('nk.fullH');
    expect(say('rights')).toMatch(/Full can spend your money, read your files and delete your computers/);
    expect(say('rights')).toMatch(/Not part of Full: the vault, sending email and moving domains away/);
    expect(t('nk.delegateH')).toBe('Its keys never get more than it has.');
    expect(say('rights')).not.toMatch(/billing|everything/);
  });

  it('the key and the share message are shown once, and the message gives access', () => {
    expect(say('whatIsKey')).toMatch(/It is shown only once: if you lose it, make a new one/);
    expect(say('shareMessage')).toMatch(/shown only once and gives access/);
    expect(t('share.withTokenH')).toBe('Off: the prompt and QR code, when available, leave the token out; the QR code opens this Hub. On: they can hold the token, so keep them as safe as the message.');
    expect(t('share.promptHelp')).toBe('For an agent. With the token off, it holds a placeholder.');
  });

  it('the share answer says what it can cost and what outlasts it', () => {
    expect(say('shareRealm')).toMatch(/later ones too/);
    expect(say('shareRealm')).toMatch(/All permissions include reading secrets and deleting data/);
    expect(say('shareRealm')).toMatch(/You pay for computers they add and AI they turn on/);
    expect(say('shareRealm')).toMatch(/SSH keys, program addresses, storage shares and Bot links can outlast the share/);
    expect(say('shareRealm')).not.toMatch(/never holds money rights/);
  });

  it('the realm and end rules: a limited key is never widened to all realms, a date counts from its start in UTC', () => {
    expect(say('realms')).toMatch(/A key made with one realm selected works only there/);
    expect(say('realms')).toMatch(/A limited key can't get all realms/);
    expect(say('endsAndAddresses')).toMatch(/A date means the start of that day, UTC/);
    expect(say('endsAndAddresses')).toMatch(/With no IPv4 address listed, it works anywhere/);
  });

  it('the SSH answer asks for the public key, and a private key is refused (ssh-logic checkSshKey)', () => {
    expect(say('sshKey')).toContain('the .pub file, never the private one');
    expect(checkSshKey('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG000000000000000000000000000000000000000009 me')).toMatchObject({ ok: true });
    expect(checkSshKey(['-----BEGIN', 'OPENSSH PRIVATE KEY-----'].join(' '))).toMatchObject({ ok: false, why: 'private' });
  });
});
