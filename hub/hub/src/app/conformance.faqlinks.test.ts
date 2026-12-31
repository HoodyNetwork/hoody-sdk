// The one link an answer may have (FaqItem.action; its form in the source is conformance.anatomy.faq.test.ts's). Here the questions of
// every page are built and each address is followed: it is a place inside the Hub that a page of the Hub draws, and its words
// name that place. `linkProblems` is pure, so its own bad cases run beside the check of the pages.
import { describe, expect, it } from 'vitest';
import { matchScreen, type PageScreen } from '@kit/page';
import type { FaqItem } from '@kit';
import { discoverPages } from './pages';

interface Place { readonly path: string; readonly screens?: readonly PageScreen[] }

/** Whether a page of the Hub draws this address: the page's own path, or one of the screens below it. */
export function isPlace(pages: readonly Place[], href: string): boolean {
  if (!href.startsWith('/') || href.startsWith('//')) return false;
  const path = href.split(/[?#]/)[0]!.replace(/\/$/, '') || '/';
  return pages.some((p) => {
    if (path === p.path) return true;
    if (p.path === '/' || !path.startsWith(`${p.path}/`)) return false;
    return !!p.screens && matchScreen(path.slice(p.path.length + 1).split('/'), p.screens) !== null;
  });
}

/** Words that say nothing about where the button leads. */
const EMPTY = /^(?:click |press )?(?:here|this|more|open|go|link|details|see more|read more|learn more|find out more)[.…]?$/i;

export function linkProblems(page: string, items: readonly Pick<FaqItem, 'id' | 'action'>[], pages: readonly Place[]): string[] {
  const out: string[] = [];
  for (const { id, action } of items) {
    if (!action) continue;
    if (!isPlace(pages, action.href)) out.push(`${page}: the answer '${id}' leads to ${action.href}, which is no place in the Hub`);
    if (!action.label.trim() || EMPTY.test(action.label.trim())) out.push(`${page}: the button of the answer '${id}' says "${action.label}", not where it leads`);
  }
  return out;
}

type Builder = (t: (key: string) => string, ...more: unknown[]) => { items: readonly FaqItem[] };
/** The places of an open thing, for a page whose questions lead to more than one of them. */
const PLACES: Readonly<Record<string, unknown>> = { bots: { apps: '/bots?sel=chief&tab=apps', helpers: '/bots?sel=chief&settings=workers' } };
const builders = import.meta.glob<{ pageFaq?: Builder }>('../pages/*/faq.ts', { eager: true });
const tables = import.meta.glob<{ default: Record<string, string> }>('../pages/*/strings.en.json', { eager: true });

describe('the link under an answer: fixtures', () => {
  const pages: Place[] = [{ path: '/billing' }, { path: '/vms', screens: [{ id: 'list', path: '' }, { id: 'item', path: ':name' }] }];
  const of = (href: string, label = 'Settings') => linkProblems('x', [{ id: 'rate', action: { label, href } }], pages);
  it('a page, a view of it and a screen below it are places', () => {
    for (const href of ['/billing', '/billing?view=wallet#subscriptions', '/vms/win11?tab=ports']) expect(of(href), href).toEqual([]);
  });
  it('an answer without a link is no problem', () => expect(linkProblems('x', [{ id: 'rate' }], pages)).toEqual([]));
  it.each(['https://docs.hoody.com/x', '//docs.hoody.com', 'billing', '/bills', '/billing/old', '/vms/win11/ports', ''])('mutant: %s is no place in the Hub', (href) => {
    expect(of(href).join('\n')).toMatch(/is no place in the Hub/);
  });
  it.each(['here', 'Learn more', 'Click here', 'More', ' '])('mutant: a button that says "%s"', (label) => {
    expect(of('/billing', label).join('\n')).toMatch(/not where it leads/);
  });
});

describe('the link under an answer: every page', () => {
  const { pages } = discoverPages();
  it.each(Object.keys(builders))('%s', (file) => {
    const page = file.split('/')[2]!;
    const build = builders[file]!.pageFaq;
    expect(build, `${file} exports pageFaq`).toBeTypeOf('function');
    const table = tables[`../pages/${page}/strings.en.json`]!.default;
    const t = (key: string) => table[key] ?? key;
    // Some links stand there only while one thing is open: its name or its address is the second word, so it is given once too.
    // A page with more than one such place takes them by name.
    const open = PLACES[page] ?? `/${page}`;
    const problems = [build!(t), build!(t, open)].flatMap(({ items }) => linkProblems(page, items, pages));
    expect([...new Set(problems)]).toEqual([]);
  });
});
