// The refusal-code table (codes.ts): every reader code (V3_CODES) has a row, a strings row and a repair
// line; an unknown code still gets a usable line.
import { describe, expect, it } from 'vitest';
import { V3_CODES } from '../v3/walk';
import { contractNames, refusalLine, shownLabel, shownPath } from './client';
import { ANYWHERE_WORD, vendorWord } from './words';
import { hintFor, REPAIR_HINTS, refusalKeyOf } from './codes';
import { repairLine } from './loop';
import strings from './strings.en.json';
import { designerContract } from './v3adapter';

const STRINGS = strings as Record<string, string>;
const P = new Set(['p', 'x']);
const V3 = contractNames(designerContract());
const has = (c: string): boolean => Object.prototype.hasOwnProperty.call(REPAIR_HINTS, c);

describe('the code table', () => {
  it('has a row for every code of the reader’s closed V3_CODES but text:* (those by family), and the gate’s word', () => {
    expect(V3_CODES).toHaveLength(27);
    for (const c of V3_CODES) {
      if (c.startsWith('text:')) expect(hintFor(c), c).toBe(has(c) ? REPAIR_HINTS[c] : 'the reply is not plain strict JSON');
      else expect(has(c), c).toBe(true);
    }
    expect(REPAIR_HINTS.word).toBeDefined();
  });
  it('has no row outside V3_CODES and word (a removed code, such as account, fails here)', () => {
    const known = new Set<string>([...V3_CODES, 'word']);
    for (const c of Object.keys(REPAIR_HINTS)) expect(known.has(c), c).toBe(true);
    expect(has('account')).toBe(false);
  });
  it('account-word, account-reach and required each have their own repair line and panel line', () => {
    for (const c of ['account-word', 'account-reach', 'required']) {
      expect(repairLine(c, '/p')).toBe(`refused: ${c} at /p (${REPAIR_HINTS[c]}); send the whole document again.`);
      expect(refusalLine(c, '/p', P)).toEqual({ key: `refusal.${c}`, vars: { path: '/p' } });
    }
    expect(STRINGS['refusal.account']).toBeUndefined();
  });
  it('every row has a panel string; the generic one exists', () => {
    for (const c of Object.keys(REPAIR_HINTS)) expect(STRINGS[refusalKeyOf(c)], c).toBeDefined();
    expect(STRINGS['refusal.other']).toContain('{{code}}');
    expect(refusalKeyOf('code:markup')).toBe('refusal.code-markup');
  });
  it('an unknown code still gives a usable repair line and panel line', () => {
    for (const c of ['brand-new', 'account-later']) {
      const line = repairLine(c, '/layout/shell/tiers/phone');
      expect(line).toBe(`refused: ${c} at /layout/shell/tiers/phone (the value there is not allowed); send the whole document again.`);
      expect(refusalLine(c, '/x', P)).toEqual({ key: 'refusal.other', vars: { code: c, path: '/x' } });
    }
    expect(hintFor('text:exponent')).toBe('the reply is not plain strict JSON');
    expect(hintFor('code:svg')).toBe('a text holds something that looks like code');
  });
  it('a known code gets its own panel line with the path', () => {
    expect(refusalLine('place', '/layout/pages/home', V3)).toEqual({ key: 'refusal.place', vars: { path: '/layout/pages/home' } });
    expect(refusalLine('text:too-big', '', V3)).toEqual({ key: 'refusal.text-too-big', vars: { path: '/' } });
  });
  it('a path shows only the contract’s own names and indices; a made-up key (a provider’s name, say) shows as …', () => {
    expect(shownPath('/layout/pages/home/0', V3)).toBe('/layout/pages/home/0');
    expect(shownPath('/layout/mistral/zzqq', V3)).toBe('/layout/…/…');
    expect(shownPath('/Mistral~1key', V3)).toBe('/…');
    expect(shownPath('/layout/123456', V3)).toBe('/layout/…');
    expect(refusalLine('shape', '/mistral', V3)).toEqual({ key: 'refusal.shape', vars: { path: '/…' } });
    expect(refusalLine('Brand New!', '/x', P)).toEqual({ key: 'refusal.other', vars: { code: '…', path: '/x' } });
    // Without the names, nothing of the path is shown but its indices.
    expect(refusalLine('place', '/layout/2')).toEqual({ key: 'refusal.place', vars: { path: '/…/2' } });
  });
  it('the v3 contract’s names: its keys, its list ids and its blocks, and no vendor', () => {
    const dc = designerContract();
    for (const k of ['layout', 'pages', 'home', ...dc.lists.shells, ...dc.blocks.map((b) => b.id)]) expect(V3.has(k), k).toBe(true);
    for (const n of V3) expect(vendorWord(n), n).toBeNull();
  });
  it('a contract id the provider-word rule refuses (an icon or destination named for a provider) is never shown', () => {
    const all = new Set<string>();
    const dc = designerContract();
    for (const k of Object.keys(dc.lists) as Array<keyof typeof dc.lists>) for (const v of dc.lists[k]) all.add(v);
    const vendorIds = [...all].filter((n) => vendorWord(n) !== null);
    expect(vendorIds.length, 'the contract names no provider: this check would be vacuous').toBeGreaterThan(0);
    for (const n of V3) expect(vendorWord(n), n).toBeNull();
    for (const n of vendorIds) expect(shownPath(`/layout/${n}`, V3), n).toBe('/layout/…');
    // A caller's own names set holding a provider word still shows it as …
    expect(shownPath('/google', new Set(['google']))).toBe('/…');
  });
  it('a model label shows a router service in front of the model in short', () => {
    expect(shownLabel(`${ANYWHERE_WORD.toUpperCase()}: Big model`)).toBe('AI service: Big model');
    expect(shownLabel(`big (${ANYWHERE_WORD.slice(0, 4)}-${ANYWHERE_WORD.slice(4)})`)).toBe('big (AI service)');
    expect(shownLabel('Claude Sonnet')).toBe('Claude Sonnet');
  });
  it('no hint or refusal string names a vendor', () => {
    for (const s of [...Object.values(REPAIR_HINTS), ...Object.entries(STRINGS).filter(([k]) => k.startsWith('refusal.')).map(([, v]) => v)]) {
      expect(vendorWord(s), s).toBeNull();
    }
  });
});
