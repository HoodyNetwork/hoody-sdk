// Email and Domains are released pages (status 'ready'): without ?preview=1 both are in a person's Hub. Email: its
// sidebar entry, the unread count on that entry (and on the phone bar), its Home widget, its Guide topics, its palette
// page and every command, and its deep links (/mail, /mail/addresses, ?new=1) land on a served page. Domains: its
// sidebar entry, its palette page and every command, and its deep links. ?preview=1 changes nothing for either. Every one
// of these is derived from the served list alone (app/main.tsx passes visiblePages to the router, and the shell reads
// the router's pages).
import { describe, expect, it } from 'vitest';
import { contributionsOf } from '../shell/contributions';
import { navEntries } from '../shell/nav';
import { unreadCounted } from '../shell/navCount';
import { servesPath } from '../shell/pageLinks';
import { discoverPages, visiblePages } from './pages';

const all = discoverPages().pages;
const served = (preview: boolean) => visiblePages(all, { preview, only: '', fixtures: false });
const mail = all.find((p) => p.id === 'mail')!;
const domains = all.find((p) => p.id === 'domains')!;

describe('Email without ?preview=1', () => {
  const pages = served(false);
  it('a sidebar entry', () => expect(navEntries(pages).map((e) => e.page.id)).toContain('mail'));
  it('an unread count on that entry and on the phone bar', () => {
    expect(mail.navCount?.unread).toBe(true);
    expect(unreadCounted(pages).map((p) => p.id)).toContain('mail');
  });
  it('a Home widget and every Guide topic', () => {
    const c = contributionsOf(pages);
    expect(c.widgets.map((w) => w.pageId)).toContain('mail');
    expect(mail.guide?.length ?? 0).toBeGreaterThan(0);
    expect(c.guideTopics.filter((g) => g.pageId === 'mail').length).toBe(mail.guide?.length ?? 0);
  });
  it('a palette page, every command, and the deep links (/mail, /mail/addresses, ?new=1) land on a served page', () => {
    expect(pages.map((p) => p.id)).toContain('mail');
    expect(mail.commands?.length ?? 0).toBeGreaterThan(0);
    for (const c of mail.commands ?? []) expect(servesPath(pages, c.to ?? mail.path), c.id).toBe(true);
    for (const to of ['/mail', '/mail/addresses', '/mail?new=1', '/mail/usage']) expect(servesPath(pages, to), to).toBe(true);
  });
});

describe('Domains without ?preview=1', () => {
  const pages = served(false);
  it('a sidebar entry', () => expect(navEntries(pages).map((e) => e.page.id)).toContain('domains'));
  it('a palette page, every command, and the deep links (/domains, Find, Prices, Contacts) land on a served page', () => {
    expect(pages.map((p) => p.id)).toContain('domains');
    expect(domains.commands?.length ?? 0).toBeGreaterThan(0);
    for (const c of domains.commands ?? []) expect(servesPath(pages, c.to ?? domains.path), c.id).toBe(true);
    for (const to of ['/domains', '/domains/new', '/domains/tlds', '/domains/contacts']) expect(servesPath(pages, to), to).toBe(true);
  });
});

describe('Email and Domains with ?preview=1', () => {
  it('the same sidebar entries, widgets, Guide topics and unread counts as without it', () => {
    const theirs = (preview: boolean) => {
      const pages = served(preview);
      const c = contributionsOf(pages);
      const ours = (id: string) => id === 'mail' || id === 'domains';
      return {
        nav: navEntries(pages).map((e) => e.page.id).filter(ours),
        widgets: c.widgets.map((w) => w.pageId).filter(ours),
        guide: c.guideTopics.map((g) => g.pageId).filter(ours),
        unread: unreadCounted(pages).map((p) => p.id).filter(ours),
      };
    };
    expect(theirs(true)).toEqual(theirs(false));
    expect(theirs(false).nav).toEqual(['mail', 'domains']);
  });
});
