// The API can say it couldn't check a computer's proxy rules: proxy_permissions_scope 'unknown' and
// has_proxy_permissions null (the API's computer reads). That is "Couldn't check", never open (as if 'none' or false) and
// never locked, and where Access can only repeat the list's word it says so.
import { describe, expect, it } from 'vitest';
import { access } from './logic';
import { listedWord } from './parts/AccessDrawer';
import acc from './parts/AccessDrawer.strings.en.json';
import strings from './strings.en.json';

describe("computers: proxy access the API couldn't check", () => {
  // Precedence: a known scope wins (the API sends 'unknown' with null, never a known scope with null); then 'unknown'
  // or null is unchecked; then the boolean alone; nothing at all is unknown.
  const scopes = ['computer', 'project', 'both', 'none', 'unknown', undefined] as const;
  const flags = [true, false, null, undefined] as const;
  const expected = (sc: (typeof scopes)[number], has: (typeof flags)[number]) =>
    sc === 'computer' || sc === 'project' || sc === 'both' ? { state: 'set', scope: sc }
    : sc === 'none' ? { state: 'open' }
    : sc === 'unknown' || has === null ? { state: 'unchecked' }
    : has === true ? { state: 'set', scope: 'unknown' }
    : has === false ? { state: 'open' }
    : { state: 'unknown' };
  it.each(scopes.flatMap((sc) => flags.map((has) => [sc, has] as const)))(
    'scope %s with has_proxy_permissions %s: a known scope wins, then unknown or null is unchecked, then the boolean',
    (sc, has) => {
      const c = { ...(sc !== undefined && { proxy_permissions_scope: sc }), ...(has !== undefined && { has_proxy_permissions: has }) };
      expect(access(c)).toEqual(expected(sc, has));
    },
  );
  it("the API's own couldn't-check answer ('unknown' with null) is unchecked, never open or locked", () => {
    expect(access({ proxy_permissions_scope: 'unknown', has_proxy_permissions: null })).toEqual({ state: 'unchecked' });
    expect(access({ proxy_permissions_scope: 'unknown', has_proxy_permissions: false })).toEqual({ state: 'unchecked' });
    expect(access({ proxy_permissions_scope: 'unknown', has_proxy_permissions: true })).toEqual({ state: 'unchecked' });
    expect(access({ has_proxy_permissions: null })).toEqual({ state: 'unchecked' });
  });

  it("Access, where the rules can't be read, says Couldn't check, not Shared by link", () => {
    const say = (words: Record<string, string>) => (k: string, v?: Record<string, string>) => Object.entries(v ?? {}).reduce((x, [n, w]) => x.replace(`{{${n}}}`, w), words[k] ?? k);
    const word = listedWord(access({ proxy_permissions_scope: 'unknown', has_proxy_permissions: null }).state, say(strings) as never, say(acc) as never);
    expect(word).toContain(strings['access.word.unchecked']);
    expect(word).not.toContain(strings['access.word.open']);
  });
});
