// announcements.pure.test.ts: the bars of the summary as the shell reads them (parsing, contradictions dropped, the
// stack's order, links the bar may open, the wire round trip the summary cache depends on).
import { describe, expect, it } from 'vitest';
import {
  ANNOUNCEMENT_WEB_HOSTS, MAX_BARS, barWire, liveAt, parseBar, parseBars, safeAnnouncementLink, sortAnnouncements,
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
