import { expect, it } from 'vitest';
import { oneFacts } from './ServerDetail.logic';
import { provesRename, renamed, renameInput } from './ServerDetail.rename';

const id = '0112233445566778899aabbc';
const name = 'paid-2e0a34ab83ef451127a91b0c';
const version = '102030405060708090a0b0c0';
const next = '102030405060708090a0b0c1';
const send = { serverId: id, rentalId: id, technical: name, free: false, realm: 'all', version, desired: 'Denver Lab' };
const server = { id, name, display_name: send.desired, display_name_version: next };
const data = { id, server_id: id, is_free_tier: false, server };

it('preserves the literal PATCH body and only settles a matching success', () => {
  const written = { server_id: id, display_name: 'Denver Lab', display_name_version: next };
  expect(renameInput(send)).toEqual({ params: { id }, body: { display_name: 'Denver Lab', expected_version: version } });
  expect(renamed({ statusCode: 200, data: written }, send)).toBe(true);
  expect(renamed({ statusCode: 200, data: written }, { ...send, desired: ' Denver  Lab ' })).toBe(true);
  expect(renamed({ statusCode: 200, data: { ...written, display_name_version: version } }, { ...send, desired: ' Denver  Lab ' })).toBe(true);
  for (const bad of [{ server_id: 'another' }, { display_name: 'denver lab' }, { display_name_version: 'bad' }, { display_name_version: null }]) {
    expect(renamed({ statusCode: 200, data: { ...written, ...bad } }, send)).toBe(false);
  }
});

it.each(['Ha‘ena Lab', 'O‘zbek Lab', 'ᠮ\u180eᠠ', '漢\ufe00', '漢\ufe0d', '漢\u{e0100}', 'Free-Swift-Fox-Abc-Ca-001 Lab'])(
  'settles and proves a saved spelling of %s', (desired) => {
    const attempt = { ...send, desired };
    const written = { server_id: id, display_name: desired, display_name_version: next };
    expect(renamed({ statusCode: 200, data: written }, attempt)).toBe(true);
    expect(provesRename(oneFacts({ data: { ...data, server: { ...server, display_name: desired } } }, id), attempt)).toBe(true);
  },
);

it('requires the same assignment, technical identity, spelling and a changed revision to release a hold', () => {
  const proof = (raw: unknown) => provesRename(oneFacts({ data: raw }, id), send);
  expect(proof(data)).toBe(true);
  for (const change of [{ server_id: 'other' }, { id: '5112233445566778899aabbc' }, { is_free_tier: true }, { status: 'terminated' }]) {
    expect(proof({ ...data, ...change })).toBe(false);
  }
  for (const change of [{ name: 'other' }, { display_name: 'DENVER LAB' }, { display_name_version: version }, { display_name_version: null }, { id: 'other' }]) {
    expect(proof({ ...data, server: { ...server, ...change } })).toBe(false);
  }
});
