// announcements.pure.test.ts: the bars of the summary as the shell reads them (parsing, contradictions dropped, the
// stack's order, links the bar may open, the wire round trip the summary cache depends on).
import { describe, expect, it } from 'vitest';
import { DIFFERENT_DESTINATION_PAIRS, SAME_DESTINATION_PAIRS } from './announcementLinks.api-cases';
import { OFFICIAL_ACCEPTED, OFFICIAL_REFUSED } from './announcementLinks.cases';
import {
  ANNOUNCEMENT_SDK_REPOSITORY_URL, ANNOUNCEMENT_WEB_HOSTS, MAX_BARS, isAnnouncementSdkRepositoryLink, barWire, liveAt, parseBar, parseBars, safeAnnouncementLink, sortAnnouncements,
  type Announcement,
} from './announcements.pure';

const wire = (o: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'n1', bar_kind: 'notice', display: 'bar', title: 'Title', bar_text: null, dismissible: true,
  auto_close_after_seconds: null, auto_close_after_views: null, link_url: null, link_label: null, bar_rev: 1, bar_views: 0,
  starts_at: null, expires_at: null, created_at: '2026-11-24T10:00:00Z', ...o,
});
const bar = (o: Record<string, unknown> = {}): Announcement => parseBar(wire(o))!;

describe('parseBar', () => {
  it('reads a bar: bar_text when it has words, else the title; text kept as one line of plain text', () => {
    expect(bar()).toMatchObject({ id: 'n1', kind: 'notice', text: 'Title', dismissible: true, rev: 1, views: 0, link: null });
    expect(bar({ bar_text: 'Short words' }).text).toBe('Short words');
    expect(bar({ bar_text: '   ' }).text).toBe('Title');
    expect(bar({ bar_text: 'a\n\tb\u2028c\u202ed\u200b' }).text).toBe('a b c d');
    expect(bar({ bar_text: '<b>not bold</b>' }).text).toBe('<b>not bold</b>');
    expect(bar({ bar_views: undefined }).views).toBe(0);
  });
  it('drops what does not check', () => {
    for (const o of [
      { id: '' }, { id: 'a/b' }, { id: 'x'.repeat(65) }, { bar_kind: 'promo' }, { display: 'inbox' }, { title: '', bar_text: null },
      { title: 'x'.repeat(301) }, { dismissible: 'yes' }, { bar_rev: 0 }, { bar_rev: 1.5 }, { bar_views: -1 },
      { auto_close_after_seconds: 14 }, { auto_close_after_seconds: 301 }, { auto_close_after_views: 0 }, { auto_close_after_views: 11 },
      { starts_at: 'soon' }, { expires_at: 5 }, { created_at: null },
    ]) expect(parseBar(wire(o)), JSON.stringify(o)).toBeNull();
    expect(parseBar(null)).toBeNull();
    expect(parseBar([])).toBeNull();
  });
  it('a bar nobody may close: only incident or maintenance, and never closing by itself', () => {
    expect(bar({ bar_kind: 'incident', dismissible: false })).toMatchObject({ dismissible: false });
    expect(bar({ bar_kind: 'maintenance', dismissible: false })).toMatchObject({ dismissible: false });
    expect(parseBar(wire({ bar_kind: 'good_news', dismissible: false }))).toBeNull();
    expect(parseBar(wire({ bar_kind: 'notice', dismissible: false }))).toBeNull();
    expect(parseBar(wire({ bar_kind: 'incident', dismissible: false, auto_close_after_seconds: 30 }))).toBeNull();
    expect(parseBar(wire({ bar_kind: 'incident', dismissible: false, auto_close_after_views: 2 }))).toBeNull();
  });
  it('an unsafe link is dropped with its label, the bar stays', () => {
    const b = bar({ link_url: 'javascript:alert(1)', link_label: 'Go' });
    expect(b).toMatchObject({ link: null, linkLabel: null, text: 'Title' });
    expect(bar({ link_url: '/billing', link_label: '  See   plans ' })).toMatchObject({ link: { kind: 'hub', path: '/billing' }, linkLabel: 'See plans' });
  });
});

describe('safeAnnouncementLink', () => {
  it('internal Hub paths on the list, with their query and their section anchor', () => {
    expect(safeAnnouncementLink('/billing')).toEqual({ kind: 'hub', path: '/billing' });
    expect(safeAnnouncementLink('/computers/abc?tab=files')).toEqual({ kind: 'hub', path: '/computers/abc?tab=files' });
    expect(safeAnnouncementLink('/notifications/learn#browser')).toEqual({ kind: 'hub', path: '/notifications/learn#browser' });
    expect(safeAnnouncementLink('/billing?tab=plans#invoices')).toEqual({ kind: 'hub', path: '/billing?tab=plans#invoices' });
    expect(safeAnnouncementLink('/billing#x')).toEqual({ kind: 'hub', path: '/billing#x' });
  });
  it('exact https hosts on the list', () => {
    for (const h of ANNOUNCEMENT_WEB_HOSTS) expect(safeAnnouncementLink(`https://${h}/x`)).toEqual({ kind: 'web', href: `https://${h}/x` });
  });
  it('drops everything else', () => {
    for (const u of [
      'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'http://hoody.com/', 'https://evil.com/',
      'https://hoody.com.evil.com/', 'https://evil.hoody.com/', 'https://user@hoody.com/', 'https://user:pw@hoody.com/',
      'https://hoody.com:444/', '//hoody.com/', '/\\evil.com', '\\\\evil.com', '/admin', '/', '/billing/../admin',
      '/billing/%2e%2e/admin', '/billing%2fadmin', '/billing/../admin#x', '/billing/%2e%2e/admin#x', '/admin#billing', '#/billing', ' /billing', '/billing\u202e', '/bill\u0000ing', 'billing',
      'https://hoody.com/\u2028', '', 'x'.repeat(2049), 7, null,
    ]) expect(safeAnnouncementLink(u), String(u)).toBeNull();
  });
});

describe('the public SDK repository is the one place outside the platform a link may open', () => {
  const REPO = ANNOUNCEMENT_SDK_REPOSITORY_URL;
  it('the repository and its pages pass, on every platform, as the address written', () => {
    expect(REPO).toBe('https://github.com/HoodyNetwork/hoody-sdk');
    for (const u of [REPO, `${REPO}/`, `${REPO}/releases`, `${REPO}/releases/tag/v1.0.2`, `${REPO}/blob/main/README.md#install`, `${REPO}?tab=readme-ov-file`, `${REPO}#readme`, `${REPO}/issues?q=is%3Aopen`]) {
      expect(isAnnouncementSdkRepositoryLink(u), u).toBe(true);
      expect(safeAnnouncementLink(u), u).toEqual({ kind: 'web', href: u });
      expect(safeAnnouncementLink(u, ['hoody.com']), u).toEqual({ kind: 'web', href: u });
    }
  });
  it('nothing else on that host passes: another repository, a name that only starts the same, another case', () => {
    for (const u of [
      'https://github.com/', 'https://github.com/HoodyNetwork/', 'https://github.com/HoodyNetwork/hoody-sdk-fork',
      'https://github.com/HoodyNetwork/hoody-sdk.git', 'https://github.com/HoodyNetwork/hoody-sdk2/releases', 'https://github.com/hoodynetwork/hoody-sdk',
      'https://github.com/HoodyNetwork/Hoody-SDK', 'https://github.com/other/hoody-sdk', 'https://github.com/HoodyNetwork/other',
      'https://gist.github.com/HoodyNetwork/hoody-sdk', 'https://github.com.evil.com/HoodyNetwork/hoody-sdk', 'https://raw.githubusercontent.com/HoodyNetwork/hoody-sdk/main/x',
    ]) {
      expect(isAnnouncementSdkRepositoryLink(u), u).toBe(false);
      expect(safeAnnouncementLink(u), u).toBeNull();
    }
    // The organisation page is not the repository, but it is one of Hoody's official pages: it opens.
    expect(isAnnouncementSdkRepositoryLink('https://github.com/HoodyNetwork')).toBe(false);
    expect(safeAnnouncementLink('https://github.com/HoodyNetwork')).toEqual({ kind: 'web', href: 'https://github.com/HoodyNetwork' });
  });
  it('no way out of the repository, and no other way in', () => {
    for (const u of [
      `${REPO}/..`, `${REPO}/../other`, `${REPO}/releases/../../other`, `${REPO}/./x`, `${REPO}/%2e%2e/other`, `${REPO}/%2E%2E/other`, `${REPO}/a%2fb`, `${REPO}/a%2Fb`,
      `${REPO}//x`, `${REPO}\\x`, `${REPO}/a\\b`, `${REPO}/a b`, `${REPO}/\u00e9`, `${REPO}/\u202e`, `${REPO}@evil.com`, `${REPO}:443`, `${REPO}.evil.com`,
      'http://github.com/HoodyNetwork/hoody-sdk', 'HTTPS://github.com/HoodyNetwork/hoody-sdk', 'https://user@github.com/HoodyNetwork/hoody-sdk',
      'https://user:pw@github.com/HoodyNetwork/hoody-sdk', 'https://github.com:444/HoodyNetwork/hoody-sdk', 'https://GitHub.com/HoodyNetwork/hoody-sdk',
      ` ${REPO}`, `${REPO} `, `${REPO}/${'x'.repeat(512)}`, '', 7, null, undefined,
    ]) {
      expect(isAnnouncementSdkRepositoryLink(u), String(u)).toBe(false);
      expect(safeAnnouncementLink(u), String(u)).toBeNull();
    }
  });
});

describe('order and limits', () => {
  it('incident nobody may close, incident, maintenance nobody may close, maintenance, good news, notice', () => {
    const list = parseBars([
      wire({ id: 'no', bar_kind: 'notice' }),
      wire({ id: 'gn', bar_kind: 'good_news' }),
      wire({ id: 'm', bar_kind: 'maintenance' }),
      wire({ id: 'mp', bar_kind: 'maintenance', dismissible: false }),
      wire({ id: 'i', bar_kind: 'incident' }),
      wire({ id: 'ip', bar_kind: 'incident', dismissible: false }),
    ]);
    expect(list.map((a) => a.id)).toEqual(['ip', 'i', 'mp', 'm', 'gn', 'no']);
  });
  it('same rank: newest start (else creation) first, then id descending', () => {
    const list = sortAnnouncements([
      bar({ id: 'a', created_at: '2026-11-24T09:00:00Z' }),
      bar({ id: 'b', created_at: '2026-11-24T08:00:00Z', starts_at: '2026-11-24T11:00:00Z' }),
      bar({ id: 'c', created_at: '2026-11-24T09:00:00Z' }),
    ]);
    expect(list.map((a) => a.id)).toEqual(['b', 'c', 'a']);
  });
  it('not an array is none; an id given twice drops both; at most MAX_BARS', () => {
    expect(parseBars(undefined)).toEqual([]);
    expect(parseBars({ id: 'x' })).toEqual([]);
    expect(parseBars([wire({ id: 'd' }), wire({ id: 'd', bar_kind: 'incident' }), wire({ id: 'e' })]).map((a) => a.id)).toEqual(['e']);
    expect(parseBars(Array.from({ length: 14 }, (_, i) => wire({ id: 'n' + i })))).toHaveLength(MAX_BARS);
  });
  it('liveAt: started and not yet ended', () => {
    const t = Date.parse('2026-11-24T12:00:00Z');
    expect(liveAt(bar(), t)).toBe(true);
    expect(liveAt(bar({ starts_at: '2026-11-24T12:00:01Z' }), t)).toBe(false);
    expect(liveAt(bar({ expires_at: '2026-11-24T12:00:00Z' }), t)).toBe(false);
    expect(liveAt(bar({ starts_at: '2026-11-24T11:00:00Z', expires_at: '2026-11-24T13:00:00Z' }), t)).toBe(true);
  });
});

describe('barWire', () => {
  it('parseBar(barWire(a)) equals a, links and all', () => {
    for (const a of [
      bar(),
      bar({ bar_kind: 'incident', dismissible: false, expires_at: '2026-11-25T00:00:00Z', link_url: 'https://status.hoody.com/', link_label: 'Status' }),
      bar({ bar_kind: 'good_news', auto_close_after_seconds: 30, auto_close_after_views: 3, bar_views: 2, bar_rev: 4, link_url: '/plans?x=1', link_label: 'See' }),
    ]) expect(parseBar(barWire(a))).toEqual(a);
  });
});

// Hoody's official pages (the API's rule): exactly these spellings, on every platform.
// The case table is the API's, in announcementLinks.cases.ts; the API checks this file's safeAnnouncementLink
// against its own table too.
describe("Hoody's official pages are links, exactly as listed", () => {
  it.each(OFFICIAL_ACCEPTED)('%s opens as written, on every platform', (url) => {
    expect(safeAnnouncementLink(url)).toEqual({ kind: 'web', href: url });
    expect(safeAnnouncementLink(url, ['hoody.com'])).toEqual({ kind: 'web', href: url });
  });
  it.each(OFFICIAL_REFUSED)('%s is no link', (url) => {
    expect(safeAnnouncementLink(url)).toBeNull();
  });
  it('a bar with an X link draws it, and its wire round trip keeps it', () => {
    const b = bar({ bar_kind: 'good_news', link_url: 'https://x.com/Hoody_AI', link_label: 'Follow @Hoody_AI' });
    expect(b).toMatchObject({ link: { kind: 'web', href: 'https://x.com/Hoody_AI' }, linkLabel: 'Follow @Hoody_AI' });
    expect(parseBar(barWire(b))).toEqual(b);
    expect(bar({ link_url: 'https://t.me/hoody/5' }).link).toEqual({ kind: 'web', href: 'https://t.me/hoody/5' });
    expect(bar({ link_url: 'https://twitter.com/Hoody_AI', link_label: 'Follow' })).toMatchObject({ link: null, linkLabel: null });
  });
});

describe('one destination however it is spelled, read as the API reads it', () => {
  it.each(SAME_DESTINATION_PAIRS)('%s and %s are one place', (a, b) => {
    expect(safeAnnouncementLink(a)).not.toBeNull();
    expect(safeAnnouncementLink(a)).toEqual(safeAnnouncementLink(b));
  });
  it.each(DIFFERENT_DESTINATION_PAIRS)('%s and %s are two places', (a, b) => {
    expect(safeAnnouncementLink(a)).not.toBeNull();
    expect(safeAnnouncementLink(b)).not.toBeNull();
    expect(safeAnnouncementLink(a)).not.toEqual(safeAnnouncementLink(b));
  });
});

describe('the Hub opens no link the API would refuse (its rule)', () => {
  it('at most 512 characters', () => {
    const at = (n: number) => 'https://hoody.com/' + 'a'.repeat(n - 'https://hoody.com/'.length);
    expect(safeAnnouncementLink(at(512))).toEqual({ kind: 'web', href: at(512) });
    for (const n of [513, 1024, 2048]) expect(safeAnnouncementLink(at(n)), String(n)).toBeNull();
    expect(safeAnnouncementLink('/plans?x=' + 'a'.repeat(513 - '/plans?x='.length))).toBeNull();
  });
  it('printable ASCII only: no other letter, space or control anywhere', () => {
    for (const u of ['https://hoody.com/é', '/plans/é', 'https://hoody.com/café', 'https://hoody.com/a b', 'https://hoody.com/ ', '/billing?x=é', '/billing#а']) expect(safeAnnouncementLink(u), u).toBeNull();
  });
  it('no `//` anywhere in a Hub path, its query and anchor included', () => {
    for (const u of ['/plans//x', '/billing//x', '/billing?next=//evil.example', '/billing#//x']) expect(safeAnnouncementLink(u), u).toBeNull();
  });
  it('an address is written `https://` and its host', () => {
    for (const u of ['https:/hoody.com/x', 'https:hoody.com/x', 'https:///hoody.com/x']) expect(safeAnnouncementLink(u), u).toBeNull();
    expect(safeAnnouncementLink('HTTPS://hoody.com/x')).toEqual({ kind: 'web', href: 'https://hoody.com/x' });
  });
});
