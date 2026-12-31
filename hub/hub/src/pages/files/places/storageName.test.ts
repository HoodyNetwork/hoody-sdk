// What a connected storage is called: two of one service are told apart by what is known of them.
import { describe, expect, it } from 'vitest';
import type { Backend, Mount } from '../storage/logic';
import storageStrings from '../storage/strings.en.json';
import { storageName } from './storageName';
import strings from './strings.en.json';

const say = (table: Record<string, string>) => ((k: string, v: Record<string, string> = {}) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => v[x] ?? '')) as never;
const backend = (id: string, user = ''): Backend => ({ id, type: 'drive', user, mountPaths: [] });
const mount = (id: string, of: string, label: string): Mount => ({ id, backend: of, label, path: `/mnt/${id}`, status: 'mounted', error: '', delivery: { auto: true, pending: null, uploads: null, waitsOn: '' } });
const names = (bs: Backend[], ms: Mount[]) => ms.map((m) => storageName(say(strings), say(storageStrings), bs.find((b) => b.id === m.backend), m, bs, ms));

describe('storageName', () => {
  it('two of one service with no account known: each has the name it was opened with', () => {
    const two = names([backend('b-000001'), backend('b-000002')], [mount('m1', 'b-000001', 'Google Drive'), mount('m2', 'b-000002', 'Google Drive 2')]);
    expect(two).toEqual([{ name: 'Google Drive', which: '' }, { name: 'Google Drive 2', which: '' }]);
  });

  it('opened with the same name: the connection tells them apart', () => {
    const two = names([backend('b-000001'), backend('b-000002')], [mount('m1', 'b-000001', 'Google Drive'), mount('m2', 'b-000002', 'Google Drive')]);
    expect(two.map((x) => x.name)).toEqual(['Google Drive', 'Google Drive']);
    expect(two[0]!.which).not.toBe(two[1]!.which);
  });

  it('two accounts: the account tells them apart', () => {
    const two = names([backend('b-000001', 'ada@example.test'), backend('b-000002', 'bo@example.test')], [mount('m1', 'b-000001', 'ada@example.test on Google Drive'), mount('m2', 'b-000002', 'bo@example.test on Google Drive')]);
    expect(two.map((x) => x.which)).toEqual(['ada@example.test', 'bo@example.test']);
  });
});
