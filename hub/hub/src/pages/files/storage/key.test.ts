import { describe, expect, it } from 'vitest';
import { KEY_FIELDS, keyBody, keyFields, keyMissing } from './key';
import { PROVIDERS } from './providers';

const all = (type: string) => { const f = keyFields(type); return [...f.main, ...f.more]; };
const keys = (type: string) => keyFields(type).main.map((f) => f.key);

describe('the key of a storage', () => {
  it('asks only for what the program lets be changed, of every kind', () => {
    for (const p of PROVIDERS) for (const f of all(p.id)) expect(KEY_FIELDS as readonly string[]).toContain(f.key);
    expect(keys('s3')).toEqual(['access_key_id', 'secret_access_key']);
    expect(keys('mega')).toEqual(['pass']);
    expect(keys('drive')).toEqual(['token']);
    expect(keyFields('drive').more.map((f) => f.key)).toEqual(['client_id', 'client_secret']);
  });
  it('has no fields for a service whose key the program does not change, or an unknown one', () => {
    expect(keys('gofile')).toEqual([]);
    expect(keys('nobody')).toEqual([]);
  });
  it('takes both halves of a pair, never one', () => {
    expect(keyMissing(all('s3'), { access_key_id: 'AKIA' })).toEqual(['secret_access_key']);
    expect(keyBody('s3', all('s3'), { access_key_id: 'AKIA' })).toBeNull();
    expect(keyBody('s3', all('s3'), { access_key_id: ' AKIA ', secret_access_key: 'x y' })).toEqual({ access_key_id: 'AKIA', secret_access_key: 'x y' });
  });
  it('names the first field when nothing is typed, and the half an own client lacks', () => {
    expect(keyMissing(all('mega'), {})).toEqual(['pass']);
    expect(keyMissing(all('drive'), { token: '{}', client_id: 'mine' })).toEqual(['client_secret']);
  });
  it('puts a new way to sign in in the place of the old one', () => {
    const f = all('sftp');
    expect(keyBody('sftp', f, { pass: 'new' })).toEqual({ pass: 'new', key_pem: null, key_file_pass: null });
    expect(keyBody('sftp', f, { key_pem: 'A\nB\n' })).toEqual({ key_pem: 'A\\nB', pass: null, key_file_pass: null });
    expect(keyBody('sftp', f, { key_pem: 'A', key_file_pass: 'p' })).toEqual({ key_pem: 'A', key_file_pass: 'p', pass: null });
    expect(keyBody('sftp', f, { key_file_pass: 'p' })).toBeNull();
  });
  it('sends no token it can not read', () => {
    expect(keyBody('drive', all('drive'), { token: 'hello' })).toBeNull();
  });
});
