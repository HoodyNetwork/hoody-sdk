// @vitest-environment node
// Where an email reached the person (the list's To column, "to …" in the reader's byline): one of the mailbox's own
// addresses (a +tag form of one included) comes first; else a made-up name on one of the person's catch-all domains (the
// account's subdomain while its catch-all is on, a custom domain with the catch-all on), told as a catch-all arrival. A
// domain whose catch-all is off, and a Bcc to the person (not in To or Cc), give nothing. It is said for a catch-all
// arrival, or for an address that is not the mailbox's main one (an alias).
import { describe, expect, it } from 'vitest';
import { arrivalOf, arrivalShown } from './logic';

const SUB = 'ada.hoody.email';
const own = (stored: string[], catchAllDomains: (string | null | undefined)[] = [SUB, 'ada.example.test']) => ({ stored: new Set(stored.map((a) => a.toLowerCase())), catchAllDomains });
const MINE = own(['ada@hoody.email', `shop@${SUB}`]);

describe('arrivalOf', () => {
  it('an exact own address, and the +tag form of one, is that address (no catch-all)', () => {
    expect(arrivalOf(['lee@lab.example.test', `Shop@${SUB}`], MINE)).toEqual({ address: `Shop@${SUB}`, catchAll: false });
  });

  it('a +tag form of an own address is said without its +tag (the tag is said apart), in the case it came in', () => {
    expect(arrivalOf([`shop+orders@${SUB}`], MINE)).toEqual({ address: `shop@${SUB}`, catchAll: false });
    expect(arrivalOf([`Shop+Orders@${SUB}`], MINE)).toEqual({ address: `Shop@${SUB}`, catchAll: false });
  });

  it('a made-up name on the catch-all subdomain is a catch-all arrival, in its plain form', () => {
    expect(arrivalOf(['lee@lab.example.test', `Hello-Desk+x@${SUB}`], MINE)).toEqual({ address: `hello-desk@${SUB}`, catchAll: true });
  });

  it('a made-up name on a catch-all custom domain is a catch-all arrival', () => {
    expect(arrivalOf(['orders@ada.example.test'], MINE)).toEqual({ address: 'orders@ada.example.test', catchAll: true });
  });

  it('a name on one of the person\'s own domains whose catch-all is off gives nothing; an own address later in the list still wins', () => {
    expect(arrivalOf(['someone@mail.example.test'], MINE)).toBeNull();
    expect(arrivalOf(['someone@mail.example.test', 'ADA@hoody.email'], MINE)).toEqual({ address: 'ADA@hoody.email', catchAll: false });
    expect(arrivalOf([`made-up@${SUB}`], own(['ada@hoody.email'], []))).toBeNull();
  });

  it('a Bcc to the person (nothing of theirs in To or Cc) gives nothing', () => {
    expect(arrivalOf(['team@acme.example.test', 'ops@acme.example.test'], MINE)).toBeNull();
    expect(arrivalOf([], MINE)).toBeNull();
  });

  it('a stored address beats a catch-all name, whatever the order', () => {
    expect(arrivalOf([`made-up@${SUB}`, 'ada@hoody.email'], MINE)).toEqual({ address: 'ada@hoody.email', catchAll: false });
  });
});

describe('arrivalShown', () => {
  const MAIN = 'ada@hoody.email';
  it('the mailbox\'s main address, in any case or as a +tag form of it, is not said', () => {
    expect(arrivalShown({ address: 'ada@hoody.email', catchAll: false }, MAIN)).toBe(false);
    expect(arrivalShown({ address: 'ADA@Hoody.email', catchAll: false }, MAIN)).toBe(false);
    expect(arrivalShown({ address: 'ada+github@hoody.email', catchAll: false }, MAIN)).toBe(false);
  });

  it('an alias (another of the mailbox\'s own addresses) is said', () => {
    expect(arrivalShown({ address: `shop@${SUB}`, catchAll: false }, MAIN)).toBe(true);
    expect(arrivalShown({ address: `shop+orders@${SUB}`, catchAll: false }, MAIN)).toBe(true);
  });

  it('a catch-all arrival is said, whatever the main address', () => {
    expect(arrivalShown({ address: `x@${SUB}`, catchAll: true }, MAIN)).toBe(true);
    expect(arrivalShown({ address: `ada@${SUB}`, catchAll: true }, `ada@${SUB}`)).toBe(true);
  });

  it('a mailbox with no main address says its own addresses; no arrival says nothing', () => {
    expect(arrivalShown({ address: `shop@${SUB}`, catchAll: false }, null)).toBe(true);
    expect(arrivalShown(null, MAIN)).toBe(false);
    expect(arrivalShown(null, null)).toBe(false);
  });
});
