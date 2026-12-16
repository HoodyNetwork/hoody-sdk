// Email is a preview page: without ?preview=1 nothing of it exists in a person's Hub (no sidebar entry, no Home widget,
// no Guide topic, no palette page or command, and a direct /mail link lands on no served page, as for any hidden page);
// with ?preview=1 all of them are there. Every one of these is derived from the served list alone (app/main.tsx passes
// visiblePages to the router, and the shell reads the router's pages).
import { describe, expect, it } from 'vitest';
import { contributionsOf } from '../shell/contributions';
import { navEntries } from '../shell/nav';
import { servesPath } from '../shell/pageLinks';
import { discoverPages, visiblePages } from './pages';

const all = discoverPages().pages;
const served = (preview: boolean) => visiblePages(all, { preview, only: '', fixtures: false });
const mail = all.find((p) => p.id === 'mail')!;

describe('Email without ?preview=1', () => {
  const pages = served(false);
  it('no sidebar entry', () => expect(navEntries(pages).map((e) => e.page.id)).not.toContain('mail'));
  it('no Home widget and no Guide topic', () => {
    const c = contributionsOf(pages);
    expect(c.widgets.map((w) => w.pageId)).not.toContain('mail');
    expect(c.guideTopics.map((g) => g.pageId)).not.toContain('mail');
  });
  it('no palette page or command, and no deep link (/mail, /mail/addresses, ?new=1) lands on a served page', () => {
    expect(pages.map((p) => p.id)).not.toContain('mail');
    for (const c of mail.commands ?? []) expect(servesPath(pages, c.to ?? mail.path)).toBe(false);
    for (const to of ['/mail', '/mail/addresses', '/mail?new=1', '/mail/usage']) expect(servesPath(pages, to)).toBe(false);
  });
});

describe('Email with ?preview=1', () => {
  const pages = served(true);
  it('the sidebar entry, the widget, the guide topics, the commands and the deep links are all there', () => {
    expect(navEntries(pages).map((e) => e.page.id)).toContain('mail');
    const c = contributionsOf(pages);
    expect(c.widgets.map((w) => w.pageId)).toContain('mail');
    expect(c.guideTopics.filter((g) => g.pageId === 'mail').length).toBe(mail.guide?.length ?? 0);
    for (const cmd of mail.commands ?? []) expect(servesPath(pages, cmd.to ?? mail.path)).toBe(true);
  });
});
