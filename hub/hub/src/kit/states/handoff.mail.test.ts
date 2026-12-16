// The Email page's hand-off (the formatted view of an email, choosing files in Compose): the browser opens on the same
// email, folder or compose drawer. Only fixed words and ids travel (a 24-hex mailbox id; a conversation or email id of
// the API's shape, 1 to 64 of letters, digits, _ and -, never one starting hdy_); a search, a filter, any other key or
// text is dropped, and a value that is not exactly its shape drops that key.
import { describe, expect, test } from 'vitest';
import { hubWebAddress, pageRoute } from './handoff.pure';

const MB = '7b0000000000000000000001';
const TH = '7c00000000000000000000aa';
const MSG = '7d00000000000000000000bb';

describe('handoff.pure: /mail', () => {
  test('the open email, its folder and the email picked in its conversation travel', () => {
    expect(pageRoute(`/mail?box=sent&sel=${MB}%2F${TH}&m=${MSG}`, '/mail')).toBe(`/mail?box=sent&sel=${MB}%2F${TH}&m=${MSG}`);
    expect(pageRoute(`/mail?sel=${MB}/${TH}`, '/mail')).toBe(`/mail?sel=${MB}%2F${TH}`);
    expect(pageRoute(`/mail?group=0&sel=${MB}%2F${MSG}`, '/mail')).toBe(`/mail?group=0&sel=${MB}%2F${MSG}`);
    expect(pageRoute('/mail?box=archive', '/mail')).toBe('/mail?box=archive');
  });

  test('a compose drawer travels: new, a reply (to all) or a forward of a listed email', () => {
    expect(pageRoute('/mail?new=1', '/mail')).toBe('/mail?new=1');
    expect(pageRoute(`/mail?reply=${MB}%2F${MSG}`, '/mail')).toBe(`/mail?reply=${MB}%2F${MSG}`);
    expect(pageRoute(`/mail?reply=${MB}%2F${MSG}%2Fall`, '/mail')).toBe(`/mail?reply=${MB}%2F${MSG}%2Fall`);
    expect(pageRoute(`/mail?fwd=${MB}%2F${MSG}`, '/mail')).toBe(`/mail?fwd=${MB}%2F${MSG}`);
  });

  test('the whole address carries it after the page path', () => {
    const at = hubWebAddress(`/mail?sel=${MB}%2F${TH}`, 'https://hub.example.com', undefined, ['/', '/mail']);
    expect(at).toBe(`https://hub.example.com/auth/home#/mail?sel=${MB}%2F${TH}`);
  });

  test('searches, filters, other keys and anything not of its shape never travel', () => {
    const canary = 'hdy_K5canaryQz7x4Lp9Tv';
    expect(pageRoute(`/mail?q=${canary}&sel=${MB}%2F${TH}`, '/mail')).toBe(`/mail?sel=${MB}%2F${TH}`);
    expect(pageRoute(`/mail?tag=${canary}&unread=1`, '/mail')).toBe('/mail');
    for (const to of [
      `/mail?sel=${canary}`, `/mail?sel=${MB}%2F${canary}`, `/mail?sel=${MB}`, `/mail?sel=${MB.toUpperCase()}%2F${TH}`, `/mail?box=${canary}`,
      `/mail?new=2`, `/mail?reply=${MB}%2F${MSG}%2Fsome`, `/mail?fwd=${MB}%2F${MSG}%2Fall`, `/mail?m=${MSG}`, `/mail?group=1`,
      `/mail/${canary}?sel=${MB}%2F${TH}`, `/mail/addresses?new=mailbox`, `/mail?sel=${MB}%2F${TH}&sel=${MB}%2F${MSG}`,
    ]) expect(pageRoute(to, '/mail'), to).toBe('/mail');
  });

  test("a conversation or email id of the API's shape travels, not only 24-hex", () => {
    // The API names conversation and email ids ^[0-9A-Za-z_-]{1,64}$: each one keeps the reader and the reply.
    for (const id of ['t0001', 'm0002', 'Ab_9-xY', 'z'.repeat(64)]) {
      expect(pageRoute(`/mail?sel=${MB}%2F${id}&m=${id}`, '/mail'), id).toBe(`/mail?sel=${MB}%2F${id}&m=${id}`);
      expect(pageRoute(`/mail?reply=${MB}%2F${id}%2Fall`, '/mail'), id).toBe(`/mail?reply=${MB}%2F${id}%2Fall`);
      expect(pageRoute(`/mail?fwd=${MB}%2F${id}`, '/mail'), id).toBe(`/mail?fwd=${MB}%2F${id}`);
    }
    // The mailbox stays 24 lowercase hex; a token-shaped id, a 65-character id or one with other signs never travels.
    for (const to of [
      `/mail?sel=t0001%2F${TH}`, `/mail?sel=${MB}%2Fhdy_K5canary`, `/mail?reply=${MB}%2Fhdy_K5canary`, `/mail?fwd=${MB}%2F${'z'.repeat(65)}`,
      `/mail?sel=${MB}%2Fa.b`, `/mail?sel=${MB}%2Fa%20b`,
    ]) expect(pageRoute(to, '/mail'), to).toBe('/mail');
    expect(pageRoute(`/mail?sel=${MB}%2F${TH}&m=hdy_K5canary`, '/mail')).toBe(`/mail?sel=${MB}%2F${TH}`);
  });

  test('one compose drawer at most, as Compose opens one (a reply before a forward before a new email)', () => {
    expect(pageRoute(`/mail?new=1&reply=${MB}%2F${MSG}&fwd=${MB}%2F${MSG}`, '/mail')).toBe(`/mail?reply=${MB}%2F${MSG}`);
    expect(pageRoute(`/mail?new=1&fwd=${MB}%2F${MSG}`, '/mail')).toBe(`/mail?fwd=${MB}%2F${MSG}`);
  });

  test('other pages still carry nothing of it', () => {
    expect(pageRoute(`/vault?sel=${MB}%2F${TH}`, '/vault')).toBe('/vault');
  });
});
