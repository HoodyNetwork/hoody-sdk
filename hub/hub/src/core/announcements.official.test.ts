// announcements.official.test.ts: the table of Hoody's official pages (ANNOUNCEMENT_OFFICIAL_PAGES) and its reader
// officialPageSite, which names the site a link is a page of ("Hoody on X"). Its own case table, then the API's as the API's tests list it.
import { describe, expect, it } from 'vitest';
import { ANNOUNCEMENT_OFFICIAL_PAGES, isAnnouncementOfficialPageLink, officialPageSite, safeAnnouncementLink } from './announcements.pure';
import { OFFICIAL_ACCEPTED as API_OFFICIAL_ACCEPTED, OFFICIAL_REFUSED as API_OFFICIAL_REFUSED } from './announcementLinks.api-cases';
import { OFFICIAL_ACCEPTED, OFFICIAL_REFUSED } from './announcementLinks.cases';

describe('officialPageSite', () => {
  it('the table: three pages, each its exact address', () => {
    expect(ANNOUNCEMENT_OFFICIAL_PAGES.map((p) => [p.site, p.base, p.extra?.source ?? null])).toEqual([
      ['X', 'https://x.com/Hoody_AI', null],
      ['Telegram', 'https://t.me/hoody', '^\\/[1-9][0-9]{0,9}$'],
      ['GitHub', 'https://github.com/HoodyNetwork', null],
    ]);
    expect(Object.isFrozen(ANNOUNCEMENT_OFFICIAL_PAGES)).toBe(true);
  });
  it('names the site of each accepted page', () => {
    expect(OFFICIAL_ACCEPTED.map((u) => officialPageSite(u))).toEqual(['X', 'Telegram', 'Telegram', 'Telegram', 'GitHub']);
    for (const u of OFFICIAL_ACCEPTED) expect(isAnnouncementOfficialPageLink(u)).toBe(true);
  });
  it.each(OFFICIAL_REFUSED)('%s names none', (url) => {
    expect(officialPageSite(url)).toBeNull();
    expect(isAnnouncementOfficialPageLink(url)).toBe(false);
  });
  it('the SDK repository is not an official page (its own rule), and nothing that is not a string is', () => {
    expect(officialPageSite('https://github.com/HoodyNetwork/hoody-sdk')).toBeNull();
    for (const v of [undefined, null, 7, {}, ['https://x.com/Hoody_AI'], '']) expect(officialPageSite(v)).toBeNull();
  });
});

describe("the API's own table of official pages, read the same way", () => {
  it.each(API_OFFICIAL_ACCEPTED)('%s is %s, and opens as written', (url, site) => {
    expect(officialPageSite(url)).toBe(site);
    expect(safeAnnouncementLink(url)).toEqual({ kind: 'web', href: url });
  });
  it.each(API_OFFICIAL_REFUSED)('%j names no site and opens nothing', (url) => {
    expect(officialPageSite(url)).toBeNull();
    expect(isAnnouncementOfficialPageLink(url)).toBe(false);
    expect(safeAnnouncementLink(url)).toBeNull();
  });
});
