// Vitest: the vault page's questions. The builder is the one list the list pane, the entry panel and the New/Replace
// drawer read: twelve questions in a fixed order, each answered from its own strings. One answer depends on the host: Export
// saves a file to the device, so where there is no browser page (the terminal) its answer says where Export is.
import { afterAll, describe, expect, it } from 'vitest';
import { installHostEnv, resetHostEnvForTests, webHostEnv, type HostEnv } from '@core/host-env';
import { said } from '@kit/layouts/faq.testing';
import { pageFaq } from './faq';
import { KEY_MAX } from './logic';
import strings from './strings.en.json';

const IDS = ['vaultFor', 'showValue', 'valueInput', 'scope', 'encrypt', 'metadata', 'export', 'hoody', 'undo', 'fromApp', 'dotenv', 'keyRights'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;
/** This file runs without a window, where the web env says "no browser page": each suite names its host. */
const onHost = (browserPage: boolean): void => {
  resetHostEnvForTests({ unresolved: true });
  installHostEnv(Object.create(webHostEnv, { browserPage: { value: browserPage } }) as HostEnv);
};
afterAll(() => resetHostEnvForTests());

describe('vault pageFaq', () => {
  onHost(true);
  const { items, byId } = pageFaq(t as never);
  const say = (id: (typeof IDS)[number]) => said(byId[id].a);

  it('lists the twelve questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('the questions stand in two groups, each group in one piece', () => {
    expect(items.map((i) => i.group)).toEqual([...Array(4).fill(strings['faq.group.entries']), ...Array(5).fill(strings['faq.group.protection']), ...Array(3).fill(strings['faq.group.use'])]);
  });

  it('every question is a question and every answer is short', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a.split(/\s+/).length, i.id).toBeLessThanOrEqual(45);
      expect(i.a).not.toMatch(/<|\{\{/);
    }
  });

  it('the name rule under the field is the one the field checks (logic.ts KEY_MAX)', () => {
    expect(strings['edit.nameDesc']).toContain(`up to ${KEY_MAX}.`);
  });

  it('the export answer says what stays readable in each kind of file', () => {
    expect(say('export')).toContain('a password locks plain values, encrypted ones keep theirs. Names and details stay readable');
    expect(say('export')).toContain("anyone with the file can read values that aren't encrypted");
  });

  it('who can read the vault is said: a key only with its right, never the people a realm is shared with', () => {
    expect(say('vaultFor')).toContain('An access key needs the Vault right');
    expect(say('vaultFor')).toContain("People you share a realm with can't read it");
  });

  it('a realm and Global are looked up apart: neither answer nor name promises the other', () => {
    expect(say('scope')).toContain("A realm's entries are found only there.");
    expect(byId.scope.a).not.toMatch(/every realm/);
  });

  it('the list never shows values, and Copy gives the decrypted value of an encrypted entry', () => {
    expect(strings.subtitle).toContain('The list shows names only.');
    expect(say('showValue')).toContain(`press the eye or ${strings['value.copy']}.`);
    expect(say('showValue')).toContain('An encrypted value asks for its password first, then is shown or copied decrypted.');
  });

  it('what is lost or not protected is said: a replaced value, metadata, a password only the person has', () => {
    expect(byId.valueInput.a).toContain('Replacing it overwrites the old value **for good**.');
    expect(say('encrypt')).toContain('If you lose the password, nobody can open the value again');
    expect(say('encrypt')).toContain(`Replacing the value keeps encryption on unless you choose ${strings['edit.plain']}`);
    // What "Not marked" means stands on the entry itself.
    expect(strings['detail.plainHint']).toContain('No encryption is recorded for this entry.');
    expect(byId.export.a).toContain('this realm or Global');
    expect(byId.metadata.a).toContain('They are **not encrypted**');
    expect(byId.metadata.a).toContain('a change replaces all of them');
  });
});

describe('vault pageFaq where there is no browser page (the terminal)', () => {
  onHost(false);
  const { items, byId } = pageFaq(t as never);

  it('keeps all twelve questions, Export included: no question is filtered by host', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    expect(byId.export).toBe(items[6]);
    expect(byId.export.q).toBe(strings['faq.export.q']);
  });

  it('answers Export with where it is, not with what the web export does', () => {
    expect(byId.export.a).toBe(strings['faq.export.a.terminal']);
    expect(said(byId.export.a)).toMatch(/^Only in the web Hub/);
    expect(byId.export.a).not.toMatch(/locks the values/);
    for (const i of items.slice(0, 6)) expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
  });
});
