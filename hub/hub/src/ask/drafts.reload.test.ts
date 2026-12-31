// Vitest: the side chat's draft over a reload of the tab (drafts.ts). A reload is the memory gone while the tab's storage stays.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ account: 'acc' as string | null }));
vi.mock('@core', async (real) => ({ ...(await real<object>()), capture: () => ({ account: st.account }) }));
import { claimDraft, draftGet, draftSet, dropUntouchedPrefill, notePrefill, reloadForTests } from './drafts';

const K = 'acc|p1|c1|r1';
const L = 'acc|p1|c2|r1';

beforeEach(() => { st.account = 'acc'; sessionStorage.clear(); reloadForTests(); });
afterEach(() => { reloadForTests(); sessionStorage.clear(); });

describe('the side chat’s draft over a reload', () => {
  it('stands at its own computer again', () => {
    draftSet(K, 'Half a sentence');
    reloadForTests();
    expect(draftGet(L)).toBeUndefined();
    expect(draftGet(K)).toBe('Half a sentence');
  });

  it('is gone once it was sent (the box is emptied)', () => {
    draftSet(K, 'Go');
    draftSet(K, '');
    expect(sessionStorage).toHaveLength(0);
    reloadForTests();
    expect(draftGet(K)).toBeUndefined();
  });

  it('another account reads nothing and writes nothing over it', () => {
    draftSet(K, 'Mine');
    reloadForTests();
    st.account = 'other';
    expect(draftGet('other|p1|c1|r1')).toBeUndefined();
    expect(draftGet(K)).toBeUndefined();
    draftSet(K, 'late');
    reloadForTests();
    st.account = 'acc';
    expect(draftGet(K)).toBe('Mine');
  });

  it('a page’s own words, untouched, are not kept: the person’s before them are', () => {
    draftSet(K, 'Mine');
    draftSet(K, 'Mine\nAbout this page');
    notePrefill(K, 'Mine', 'Mine\nAbout this page', false, null);
    reloadForTests();
    expect(draftGet(K)).toBe('Mine');
  });

  it('a page’s words the person made their own are kept, and taken out they are not', () => {
    draftSet(K, 'About this page');
    notePrefill(K, '', 'About this page', false, null);
    claimDraft(K);
    reloadForTests();
    expect(draftGet(K)).toBe('About this page');
    draftSet(L, 'About that page');
    notePrefill(L, '', 'About that page', false, null);
    dropUntouchedPrefill(L);
    reloadForTests();
    expect(draftGet(L)).toBeUndefined();
  });
});
