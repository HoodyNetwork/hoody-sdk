// notifications.row.test.ts: one notice of the list as the Hub reads it (core notificationRow), with the fields of rich
// notices: its picture, read all or none, and its second link. A row without them (an older API) reads
// exactly as before.
import { describe, expect, it } from 'vitest';
import { DIFFERENT_DESTINATION_PAIRS, SAME_DESTINATION_PAIRS } from './announcementLinks.api-cases';
import { ANNOUNCEMENT_WEB_HOSTS } from './announcements.pure';
import { notificationRow } from './notifications';

const HOSTS = ['hoody.com', 'docs.hoody.com'];
const A = 'a'.repeat(64);
const D = 'd'.repeat(64);
const base = {
  id: 'n1', title: 'Hoody is on X', message: 'Follow us.', severity: 'INFO', type: 'ANNOUNCEMENT', created_at: '2026-12-03T10:00:00Z', is_read: false, is_global: true,
};
const picture = (o: Record<string, unknown> = {}) => ({ id: A, dark_id: D, alt: 'Hoody is on X', width: 1500, height: 500, ...o });
const row = (o: Record<string, unknown> = {}) => notificationRow({ ...base, ...o }, HOSTS);

describe('a row from an older API reads as before', () => {
  it('no picture and no second link: the same object as before (old-API proof)', () => {
    expect(row({ link_url: 'https://hoody.com/x', link_label: 'Read' })).toEqual({
      id: 'n1', title: 'Hoody is on X', message: 'Follow us.', severity: 'INFO', type: 'ANNOUNCEMENT', at: '2026-12-03T10:00:00Z', read: false, global: true,
      link: { to: { kind: 'web', href: 'https://hoody.com/x' }, label: 'Read' },
    });
    expect(Object.keys(row())).toEqual(['id', 'title', 'message', 'severity', 'type', 'at', 'read', 'global']);
    expect(Object.keys(row({ image: null, secondary_link_url: null, secondary_link_label: null }))).toEqual(['id', 'title', 'message', 'severity', 'type', 'at', 'read', 'global']);
  });
});

describe('the picture: all or none', () => {
  it('reads every field, the dark variant optional', () => {
    expect(row({ image: picture() }).image).toEqual({ id: A, darkId: D, alt: 'Hoody is on X', width: 1500, height: 500 });
    expect(row({ image: picture({ dark_id: null }) }).image).toEqual({ id: A, alt: 'Hoody is on X', width: 1500, height: 500 });
    const { dark_id: _d, ...noDark } = picture();
    expect(row({ image: noDark }).image).toEqual({ id: A, alt: 'Hoody is on X', width: 1500, height: 500 });
    // The bounds themselves.
    expect(row({ image: picture({ width: 600, height: 150 }) }).image).toMatchObject({ width: 600, height: 150 });
    expect(row({ image: picture({ width: 2400, height: 1200 }) }).image).toMatchObject({ width: 2400, height: 1200 });
    // The shape's edges: 3:2 and 4:1.
    expect(row({ image: picture({ width: 600, height: 400 }) }).image).toMatchObject({ width: 600, height: 400 });
    expect(row({ image: picture({ width: 2400, height: 600 }) }).image).toMatchObject({ width: 2400, height: 600 });
  });
  it('its words are read as stored: one line of plain text, up to 200 code points', () => {
    expect(row({ image: picture({ alt: 'x'.repeat(200) }) }).image?.alt).toHaveLength(200);
    expect(row({ image: picture({ alt: '🙂'.repeat(200) }) }).image?.alt).toBe('🙂'.repeat(200));
  });
  it.each([
    ['no id', { id: undefined }],
    ['an id that is not a picture id', { id: 'A'.repeat(64) }],
    ['a short id', { id: 'a'.repeat(63) }],
    ['a dark id that is not one', { dark_id: 'zz' }],
    ['a dark id of the wrong type', { dark_id: 7 }],
    ['too narrow', { width: 599 }],
    ['too wide', { width: 2401 }],
    ['too short', { height: 149 }],
    ['too tall', { height: 1201 }],
    ['taller than 3:2', { width: 600, height: 401 }],
    ['wider than 4:1', { width: 2400, height: 599 }],
    ['a size that is not whole', { width: 1500.5 }],
    ['a size that is a string', { height: '500' }],
    ['no words', { alt: '' }],
    ['only spaces', { alt: '   ' }],
    ['words too long', { alt: 'x'.repeat(201) }],
    ['words that are not text', { alt: 7 }],
    ['more than 200 code points of words', { alt: '🙂'.repeat(201) }],
    ['words over two lines', { alt: 'Hoody\non X' }],
    ['words with a carriage return', { alt: 'Hoody\ron X' }],
    ['words with a tab', { alt: 'Hoody\ton X' }],
    ['words with a line separator', { alt: 'Hoody\u2028on X' }],
    ['words with a direction override', { alt: 'Hoody on \u202eX' }],
    ['words with a direction isolate', { alt: 'Hoody on \u2066X' }],
    ['words with an invisible space', { alt: 'Hoody\u200bon X' }],
    ['words with a control', { alt: 'Hoody\u0007on X' }],
    ['words with spaces around them', { alt: ' Hoody on X ' }],
    ['a dark id equal to the light one', { dark_id: A }],
  ])('%s: no picture, the notice stays', (_why, o) => {
    const r = row({ image: picture(o) });
    expect(r.image).toBeUndefined();
    expect(r.title).toBe('Hoody is on X');
  });
  it('not an object is no picture', () => {
    for (const v of ['x', 7, [picture()], true]) expect(row({ image: v }).image).toBeUndefined();
  });
  it('a bar-only row has no picture, whatever it carries', () => {
    expect(row({ display: 'bar', image: picture() }).image).toBeUndefined();
    expect(row({ display: 'both', image: picture() }).image).toMatchObject({ id: A });
    expect(row({ display: 'inbox', image: picture() }).image).toMatchObject({ id: A });
  });
});

describe('the second link', () => {
  const two = (o: Record<string, unknown> = {}) =>
    row({ link_url: 'https://x.com/Hoody_AI', link_label: 'Follow @Hoody_AI', secondary_link_url: 'https://t.me/hoody', secondary_link_label: 'Join us on Telegram', ...o });
  it('is read beside the first, with its words', () => {
    const r = two();
    expect(r.link).toEqual({ to: { kind: 'web', href: 'https://x.com/Hoody_AI' }, label: 'Follow @Hoody_AI' });
    expect(r.secondaryLink).toEqual({ to: { kind: 'web', href: 'https://t.me/hoody' }, label: 'Join us on Telegram' });
    expect(two({ secondary_link_url: '/billing', secondary_link_label: null }).secondaryLink).toEqual({ to: { kind: 'hub', path: '/billing' }, label: null });
  });
  it('never alone: no first link (or one that does not pass), no second', () => {
    expect(two({ link_url: null }).secondaryLink).toBeUndefined();
    expect(two({ link_url: 'https://evil.example/' }).secondaryLink).toBeUndefined();
    expect(two({ link_url: 'https://evil.example/' }).link).toBeUndefined();
  });
  it('never the same place as the first', () => {
    expect(two({ secondary_link_url: 'https://x.com/Hoody_AI' }).secondaryLink).toBeUndefined();
    expect(two({ link_url: '/billing', secondary_link_url: '/billing' }).secondaryLink).toBeUndefined();
  });
  it('never the same destination, however it is spelled (the API\'s own pairs, on its default hosts)', () => {
    const rowOn = (a: string, b: string) =>
      notificationRow({ ...base, link_url: a, link_label: 'First', secondary_link_url: b, secondary_link_label: 'Second' }, ANNOUNCEMENT_WEB_HOSTS);
    for (const [a, b] of SAME_DESTINATION_PAIRS) {
      const r = rowOn(a, b);
      expect(r.link?.to, `${a} | ${b}`).toBeDefined();
      expect(r.secondaryLink, `${a} | ${b}`).toBeUndefined();
    }
    for (const [a, b] of DIFFERENT_DESTINATION_PAIRS) expect(rowOn(a, b).secondaryLink?.to, `${a} | ${b}`).toBeDefined();
  });
  it('its words: at most 40 code points, one line as stored; anything else leaves the button with no words of its own', () => {
    expect(two({ secondary_link_label: 'x'.repeat(40) }).secondaryLink?.label).toBe('x'.repeat(40));
    for (const label of ['x'.repeat(41), 'Join\nus', ' Join us', 'Join\u202eus', '', 7]) {
      const r = two({ secondary_link_label: label });
      expect(r.secondaryLink?.to, String(label)).toEqual({ kind: 'web', href: 'https://t.me/hoody' });
      expect(r.secondaryLink?.label, String(label)).toBeNull();
    }
  });
  it('a bar-only row has no second link', () => {
    expect(two({ display: 'bar' }).secondaryLink).toBeUndefined();
    expect(two({ display: 'bar' }).link?.label).toBe('Follow @Hoody_AI');
  });
  it('one the Hub may not open is dropped with its words; the first stays', () => {
    for (const u of ['https://twitter.com/Hoody_AI', 'https://t.me/s/hoody', 'javascript:alert(1)', '', 7]) {
      const r = two({ secondary_link_url: u });
      expect(r.secondaryLink, String(u)).toBeUndefined();
      expect(r.link?.label).toBe('Follow @Hoody_AI');
    }
  });
});
