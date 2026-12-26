// The list of the ready-made Bots: what the real catalogue's data makes of each Bot, its order, and how its panel is drawn.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { botShape } from '@kit/pure';
import page from '../page';
import raw from './catalogue.gen.json';
import { KINDS, LINKED_KINDS, isShown, parseCatalogue } from './catalogue';
import { FIRST, WAYS, botIcon, firstBots, inOrder, messageLines, needsOthers, wayOf, worksWhenAsked } from './words';

/** The Bots of the real catalogue that are shown live. */
const REAL = parseCatalogue(raw as unknown).filter((b) => isShown(b, false));

describe('what the data says about each Bot', () => {
  it('every Bot has a mark of its own, on a card and in a row', () => {
    expect(REAL.length).toBeGreaterThan(1);
    expect(new Set(REAL.map(botIcon)).size).toBe(REAL.length);
    expect(new Set(REAL.map((b) => botShape(b.title)[1])).size).toBe(REAL.length);
  });
  it('a Bot keeps the picture of its card after Add, also as the second of its name', () => {
    // Two hundred names of other Bots meet every shape they share: a ready-made Bot without one of its own takes one of those.
    const shared = new Set(Array.from({ length: 200 }, (_, i) => botShape(`Helper ${i}x`)[1]));
    expect(shared.size).toBeGreaterThan(3);
    for (const b of REAL) {
      expect({ bot: b.title, shared: shared.has(botShape(b.title)[1]) }).toEqual({ bot: b.title, shared: false });
      expect(botShape(`${b.title} 2`)).toEqual(botShape(b.title));
    }
  });
  it('who works on what a person gives it, and who watches something by itself', () => {
    const asked = (slug: string) => worksWhenAsked(REAL.find((b) => b.slug === slug)!);
    expect(['invoice-desk', 'meeting-notes', 'school-digest', 'second-brain', 'website-builder'].map(asked)).toEqual([true, true, true, true, true]);
    expect(['backup-keeper', 'daily-desk', 'morning-brief', 'page-watch', 'server-caretaker', 'site-guard'].map(asked)).toEqual([false, false, false, false, false, false]);
  });
  it('a Bot that makes something and puts it online works on an order, also when it reads public pages for it', () => {
    const watch = REAL.find((b) => b.slug === 'page-watch')!;
    expect(wayOf(watch)).toBe('watch');
    expect(wayOf({ ...watch, permissions: [...watch.permissions, { id: 'puts_a_page_online', known: 'puts_a_page_online', sentence: 'puts a page online' }] })).toBe('asked');
  });
  it('a Bot with a permission this Hub does not know is not said to wait for the person', () => {
    const invoice = REAL.find((b) => b.slug === 'invoice-desk')!;
    expect(worksWhenAsked({ ...invoice, permissions: [...invoice.permissions, { id: 'new_one', known: null, sentence: 'does something new' }] })).toBe(false);
  });
  it('the Bot to begin with needs one computer, no sign-in and no other Bot; there is one for each way', () => {
    const first = firstBots(REAL);
    expect(first).toHaveLength(FIRST.size);
    expect(new Set(first.map(wayOf))).toEqual(new Set(WAYS));
    // The one that makes something comes first, also where only these few are shown.
    expect(first[0]?.slug).toBe('website-builder');
    for (const b of first) expect({ id: b.id, computers: b.computers, signIns: b.signIns.length, others: needsOthers(b), tested: b.measured?.passed }).toEqual({ id: b.id, computers: 1, signIns: 0, others: false, tested: true });
  });
  it('every Bot names one of the kinds the Hub has words for', () => {
    for (const b of REAL) expect({ bot: b.id, known: KINDS.some((kind) => kind === b.kind) }).toEqual({ bot: b.id, known: true });
  });
  it('the order leaves nobody out and keeps each kind together', () => {
    const order = inOrder(REAL);
    expect(order.map((b) => b.id).sort()).toEqual(REAL.map((b) => b.id).sort());
    expect(order.map((b) => b.kind)).toEqual(KINDS.flatMap((kind) => REAL.filter((b) => b.kind === kind).map(() => kind)));
  });
  it('the Bot to begin with stands first in its kind, one that needs the others last', () => {
    for (const kind of KINDS) {
      const ofKind = inOrder(REAL).filter((b) => b.kind === kind);
      const begin = ofKind.filter((b) => FIRST.has(b.id));
      expect(ofKind.slice(0, begin.length)).toEqual(begin);
      const helped = ofKind.filter(needsOthers);
      expect(ofKind.slice(ofKind.length - helped.length)).toEqual(helped);
    }
    expect(inOrder(REAL)[0]?.slug).toBe('website-builder');
  });
  it('an old link’s kind leads to one of today’s', () => {
    for (const kind of Object.values(LINKED_KINDS)) expect(KINDS).toContain(kind);
  });
});

describe('the example message', () => {
  it('breaks into lines and keeps every word', () => {
    for (const b of REAL) expect(messageLines(b.example).replaceAll('\n', ' ')).toBe(b.example);
    expect(messageLines('Kept: no. 17, a link. Later more.')).toBe('Kept: no. 17, a link.\nLater more.');
  });
  it('writes money in one form, as Invoice Desk prints it', () => {
    const all = REAL.map((b) => b.example).join('\n');
    expect(all).toMatch(/\d\.\d\d EUR/);
    expect(all).not.toMatch(/€|\beuros?\b|\d,\d\d EUR/i);
  });
});

describe('the panel', () => {
  // The page's code loads once before the first drawing: on a busy computer that alone takes 13 seconds.
  beforeAll(async () => { await Promise.all([import('../view'), import('./Ready')]); }, 60_000);
  const open = async (slug: string) => {
    await renderPage(page, { path: `/bots/ready?bot=hoody%2F${slug}` });
    return screen.findByRole('region', { name: 'Details' }, { timeout: 5000 });
  };
  it('shows the Bot at work beside one message of its own; the others’ messages lie hidden, for its height', async () => {
    const panel = await open('site-guard');
    await waitFor(() => expect(panel.querySelectorAll('[data-drawing-bright]')).toHaveLength(1));
    expect(within(panel).getAllByRole('listitem')).toHaveLength(1);
    expect(within(panel).getByRole('listitem')).toHaveTextContent(/is down since/);
    expect(panel.querySelectorAll('ol[aria-hidden="true"]').length).toBeGreaterThan(1);
  });
  it('says which one is good to begin with', async () => {
    expect(within(await open('site-guard')).getByText('Good first Bot')).toBeVisible();
  });
  it('says nothing of the kind on another', async () => {
    expect(within(await open('page-watch')).queryByText('Good first Bot')).toBeNull();
  });
  it('who made them is said once, above the list', async () => {
    await open('site-guard');
    expect(screen.getAllByText(/\bby Hoody\b/)).toHaveLength(1);
  });
});
