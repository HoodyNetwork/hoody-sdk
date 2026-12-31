// A folder keeps the name the Hub gave it when the person changes the language, so that name is known in every language.
import { describe, expect, it } from 'vitest';
import { GIVEN_NAMES, LABEL_MAX, namedByPerson, suggestLabel } from './logic';

const WORDS = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });
const ADA = 'ada@example.com';

describe('the names the Hub gives a storage', () => {
  it('are the ones its languages have, no more and no fewer', () => {
    const now = Object.values(WORDS).map((w) => ({ form: w['row.name'], s3: w['prov.s3'], sftp: w['prov.sftp'], webdav: w['prov.webdav'], smb: w['prov.smb'], ftp: w['prov.ftp'] }));
    expect(now.length).toBeGreaterThanOrEqual(12);
    const line = (x: object) => JSON.stringify(x);
    expect(GIVEN_NAMES.map(line).sort()).toEqual(now.map(line).sort());
  });

  it('every other kind is called the same in all of them', () => {
    const all = Object.values(WORDS);
    for (const k of Object.keys(WORDS['./strings.en.json']!).filter((x) => /^prov\.(?!s3$|sftp$|webdav$|smb$|ftp$)/.test(x))) expect(new Set(all.map((w) => w[k])).size, k).toBe(1);
  });

  it.each(['ada@example.com on MEGA', 'ada@example.com bei MEGA', 'ada@example.com على MEGA', 'MEGA 上的 ada@example.com', 'ada@example.com on MEGA 2', ''])('"%s" is not the person\'s own', (label) => {
    expect(namedByPerson(label, { type: 'mega', user: ADA }, 'MEGA')).toBe(false);
  });

  it.each(['Holiday', 'MEGA', 'ada@example.com on MEGA photos', 'ada@example.com'])('"%s" is', (label) => {
    expect(namedByPerson(label, { type: 'mega', user: ADA }, 'MEGA')).toBe(true);
  });

  it('a kind with a translated name, and one without an account', () => {
    expect(namedByPerson('SFTP-Server', { type: 'sftp', user: '' }, 'SFTP server')).toBe(false);
    expect(namedByPerson('ada bei Windows-Freigabe (SMB)', { type: 'smb', user: 'ada' }, 'Windows share (SMB)')).toBe(false);
    expect(namedByPerson('Backups', { type: 'sftp', user: '' }, 'SFTP server')).toBe(true);
  });

  it('a name too long to keep whole is still the Hub\'s', () => {
    const user = `${'a'.repeat(70)}@example.com`;
    const cut = suggestLabel(`${user} on MEGA`, []);
    expect(cut.length).toBeLessThanOrEqual(LABEL_MAX);
    expect(namedByPerson(cut, { type: 'mega', user }, 'MEGA')).toBe(false);
  });
});
