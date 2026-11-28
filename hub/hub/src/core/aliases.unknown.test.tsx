// core's alias list read (aliasList, parsed by aliasRowsOf): an answer without the list, or with a row whose id cannot be
// read, is a read error for every caller, never an empty or shorter list (either could prove a held removal, or show
// a computer without its alias). A readable empty list is empty.
import { describe, expect, it } from 'vitest';
import { aliasList, aliasRoutes, answers, bootFixtureCore, queryClient, reply } from '@core';

async function read(body: unknown): Promise<{ v?: unknown; e?: unknown }> {
  bootFixtureCore({ rules: [reply(aliasRoutes.list, answers.ok(body, 200))] });
  queryClient.clear();
  return aliasList.fetch('c1').then((v) => ({ v }), (e: unknown) => ({ e }));
}

describe('aliasList', () => {
  it('an answer without the list is a read error', async () => {
    for (const body of [{ data: {} }, { data: null }, {}, { data: { aliases: 'none' } }]) {
      const r = await read(body);
      expect(r.v, JSON.stringify(body)).toBeUndefined();
      expect(r.e).toMatchObject({ code: 'BAD_ANSWER' });
    }
  });
  it('a row without an id is a read error, not a shorter list', async () => {
    const r = await read({ data: { aliases: [{ id: 'a1', alias: 'one', url: 'https://one.example.test' }, { alias: 'two' }] } });
    expect(r.e).toMatchObject({ code: 'BAD_ANSWER' });
  });
  it('a row whose id is blank or padded is a read error: it cannot stand in for the alias a removal waits on', async () => {
    for (const id of [' ', '\t', ' a1', 'a1 ', '']) {
      const r = await read({ data: { aliases: [{ id, alias: 'one', url: 'https://one.example.test' }] } });
      expect(r.v, JSON.stringify(id)).toBeUndefined();
      expect(r.e).toMatchObject({ code: 'BAD_ANSWER' });
    }
    expect(await read({ data: { aliases: [{ id: 'a1', alias: 'one' }] } })).toMatchObject({ v: [{ id: 'a1' }] });
  });
  it('a readable empty list is empty', async () => {
    expect(await read({ data: { aliases: [] } })).toEqual({ v: [] });
  });
});
