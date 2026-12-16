// notifications.stored-text.test.ts: a notice's picture alt text and second-button label are shown only when the
// API's write path would store them exactly as they are. Every row of the API's own case table
// (announcementText.api-cases.ts, copied as it is) runs through the notice read path: a dropped alt drops the whole
// picture (the notice keeps its words), a dropped label reads null (the button stays, with words of its own).
import { describe, expect, it } from 'vitest';
import { STORED_TEXT_CASES } from './announcementText.api-cases';
import { notificationRow } from './notifications';

const HOSTS = ['hoody.com'];
const base = {
  id: 'n1', title: 'Hoody is on X', message: 'Follow us.', severity: 'INFO', type: 'ANNOUNCEMENT', created_at: '2026-12-03T10:00:00Z', is_read: false, is_global: true,
  link_url: 'https://x.com/Hoody_AI', link_label: 'Follow @Hoody_AI', secondary_link_url: 'https://t.me/hoody',
};
const picture = (alt: string) => ({ id: 'a'.repeat(64), dark_id: null, alt, width: 1500, height: 500 });
const cases = STORED_TEXT_CASES.map((c) => [c.name, c] as const);

describe('the API case table', () => {
  it('holds the rows the rule turns on', () => {
    const names = new Set(STORED_TEXT_CASES.map((c) => c.name));
    for (const n of ['emoji ZWJ sequence', 'Persian with ZWNJ', 'Hindi with ZWJ', 'soft hyphen inside a word', 'ZWJ between Latin letters', '41 letters', '201 letters']) {
      expect(names.has(n), n).toBe(true);
    }
  });
});

describe('picture alt text, as the API stores it', () => {
  it.each(cases)('%s', (_name, c) => {
    const r = notificationRow({ ...base, image: picture(c.text) }, HOSTS);
    if (c.alt === 'kept') {
      expect(r.image?.alt).toBe(c.text);
    } else {
      expect(r.image).toBeUndefined();
      expect(r.title).toBe('Hoody is on X');
    }
  });
});

describe('second-button label, as the API stores it', () => {
  it.each(cases)('%s', (_name, c) => {
    const r = notificationRow({ ...base, secondary_link_label: c.text }, HOSTS);
    expect(r.secondaryLink?.to).toEqual({ kind: 'web', href: 'https://t.me/hoody' });
    expect(r.secondaryLink?.label).toBe(c.label === 'kept' ? c.text : null);
  });
});
