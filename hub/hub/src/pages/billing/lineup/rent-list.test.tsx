// Vitest: "Bare metal for rent", every machine as a row and opened in place. It took over what the old table of machines
// guarded: a price always says what it buys, the disks lose no fact however long or incomplete their line is, a
// pre-order is never promised within the hour, and every filter, the search and an old link still find their machine.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { listingRules } from '@core';
import { SR_ONLY, interpolate } from '@kit';
import { MAIL_PLANS } from '../fixtures';
import know from '../getserver/strings.en.json';
import page from '../page';
import { ssdOnly, type DiskType, type Listing } from '../servers/logic';
import market from '../servers/strings.en.json';
import billing from '../strings.en.json';
import { BARE_AI } from './offers.pure';
import foot from './PlansFoot.strings.en.json';
import words from './strings.en.json';
import type { Offer } from './offers.pure';
import { countriesLine, placesLine, setupLine, type W } from './words';

const WAIT = { timeout: 15_000 };
const SLOW = 30_000;
const PATH = '/billing?view=plans';
const plain = (el: Element | null | undefined) => (el?.textContent ?? '').replaceAll('\u00a0', ' ');
const row = (id: string) => document.getElementById(`row-machine:${id}`);
/** The rows for sale, in their order. */
const ids = () => within(screen.getByRole('list', { name: words.table })).getAllByRole('listitem').map((x) => x.id.replace('row-machine:', '')).filter((x) => x && !x.startsWith('row-'));
const list = async (query = '', state?: string) => {
  const r = await renderPage(page, { path: PATH + query, state });
  await screen.findByRole('list', { name: words.table }, WAIT);
  return r;
};
/** A fact of the opened machine, by its name; a name with a hover stands inside its own element. */
const fact = (id: string, label: string) => plain(within(row(id)!).getByText(label, { selector: 'dt, dt *' }).closest('dt')!.nextElementSibling);

describe('a row', () => {
  it('names the machine by its processor and says cores, threads, RAM, disks, place and delivery', async () => {
    await list();
    const text = plain(row('l01'));
    for (const part of ['Ryzen 9 5950X', '16 cores', '32 threads', '128 GB', 'NVMe', 'Falkenstein', words['ready.instant.short'], '2 left', '$69'])
      expect(text, part).toContain(part);
    expect(text).not.toContain('Falkenstein L');
    expect(plain(row('l02')), 'nine left is not few').not.toMatch(/\d left/);
    expect(within(row('l01')!).getByRole('button', { name: interpolate(words.getNamed, { name: 'AMD Ryzen 9 5950X' }) })).toBeEnabled();
  }, SLOW);

  it('a setup fee stands beside the month, with what is paid today', async () => {
    await list();
    expect(plain(row('l03'))).toContain('$179 a month');
    expect(plain(row('l03'))).toContain('$228 today, $49 is setup');
  }, SLOW);

  it('a machine no one can rent for 30 days says what today buys, never a month alone', async () => {
    await list('', 'servers-other-terms');
    expect(plain(row('p13'))).toMatch(/\$349\.70 for 90 days/);
    expect(plain(row('p06')), 'its month is for sale').toContain('$39.90 a month');
  }, SLOW);

  it('a pre-order says how long it takes, never within the hour and never instant', async () => {
    await list();
    for (const [id, days] of [['o01', '3'], ['o02', '5'], ['o03', '2']] as const) {
      expect(plain(row(id))).toContain(interpolate(words['ready.days_other'], { count: days }));
      expect(plain(row(id))).not.toContain(words['ready.now']);
      expect(plain(row(id))).not.toMatch(/instant/i);
    }
    // Not for sale: nothing of it is delivered, at once or later.
    expect(plain(row('u01'))).not.toMatch(/instant/i);
  }, SLOW);

  it('says Featured where the listing is, and how many are left where few are: a pre-order too, never one without a count', async () => {
    await list();
    expect(within(row('l01')!).getByText(words['tag.featured'])).toBeVisible();
    expect(within(row('l02')!).queryByText(words['tag.featured'])).toBeNull();
    expect(plain(row('l03'))).toContain('1 left');
    expect(plain(row('o03'))).toContain('2 left');
    expect(plain(row('o01'))).not.toMatch(/\d left/);
  }, SLOW);

  it('a screen reader hears the country after the city, once where both are the same; the flag is a picture beside it', async () => {
    await list();
    expect(plain(row('l03'))).toContain('Tokyo, Japan');
    expect(row('l03')!.querySelector(`.${SR_ONLY}`)).toHaveTextContent(', Japan');
    expect(within(row('l03')!).queryByRole('img', { name: /Japan|JP/ })).toBeNull();
    expect(plain(row('l04'))).not.toContain('Singapore, Singapore');
  }, SLOW);

  it('never shows the name of the server or the other name of its processor', async () => {
    await list();
    const all = plain(document.getElementById('machines'));
    for (const hidden of ['Falkenstein L', 'Tokyo L', 'Singapore M', 'Cascade Lake', 'Example DC']) expect(all, hidden).not.toContain(hidden);
  }, SLOW);

  it('equal machines are one row that says how many there are; the title counts the machines', async () => {
    await list('', 'servers-equal');
    const rows = ids().map((id) => plain(row(id)));
    expect(rows).toHaveLength(12);
    expect(rows.filter((x) => x.includes('D-2141I') && x.includes('Beauharnois'))).toEqual([expect.stringContaining('7 left')]);
    expect(rows.filter((x) => x.includes('Warsaw'))).toEqual([expect.stringContaining('4 left')]);
    expect(rows.filter((x) => /\d left/.test(x))).toHaveLength(2);
    expect(plain(document.getElementById('machines'))).toContain('21');
  }, SLOW);

  it('a link to any of the equal machines opens the row they share', async () => {
    await list('&sel=p11-5', 'servers-equal');
    expect(screen.queryByText(words['table.gone'])).toBeNull();
    const opened = document.querySelector('li[data-open]');
    expect(plain(opened)).toContain('Beauharnois');
    expect(plain(opened)).toContain('7 left');
  }, SLOW);

  it('the search and the filters stand above the machines', async () => {
    await list();
    const box = screen.getByRole('searchbox', { name: words['table.search'] });
    expect(box).toAppearBefore(screen.getByRole('list', { name: words.table }));
    expect(screen.getByRole('button', { name: words['filter.all'] })).toAppearBefore(screen.getByRole('list', { name: words.table }));
  }, SLOW);

  it.each(['servers-long-disk', 'servers-uncounted-disk', 'servers-kindless-disk'])('%s: the row and the opened machine lose no fact of the disks', async (state) => {
    await list('&sel=p12', state);
    const said = fact('p12', words['table.disk']);
    const wants = state === 'servers-long-disk' ? ['480 GB', '1.92 TB', '8 TB', '3.84 TB', '960 GB', '16 TB'] : state === 'servers-uncounted-disk' ? ['960 GB', 'SSD', 'not listed'] : ['1 TB', 'not listed', '1.92 TB', 'NVMe'];
    for (const part of wants) expect(said, part).toContain(part);
    const short = plain(row('p12')!.querySelector('[data-of="disk"]'));
    expect(short).toMatch(state === 'servers-long-disk' ? /2 SSD \+ 2 NVMe \+ 4 HDD \+ 2 NVMe \+ 2 SSD \+ 1 HDD/ : /not listed/);
  }, SLOW);
});

describe('finding a machine', () => {
  it('starts with the cheapest and turns to the dearest', async () => {
    const { router } = await list();
    expect(ids()[0]).toBe('l06');
    await act(async () => { await router.navigate({ href: `${PATH}&sort=-from` }); });
    await waitFor(() => expect(ids()[0]).toBe('o02'));
  }, SLOW);

  it.each([
    ['&diskType=HDD', ['l03']],
    ['&diskType=hdd', ['l03']],
    ['&ramType=DDR5', ['l07']],
    ['&ramType=ddr5', ['l07']],
    ['&cores=32..', ['l03', 'o02']],
    ['&country=JP', ['l03', 'l07']],
    ['&kind=offer', ['o01', 'o02', 'o03']],
    ['&q=Cascade', ['l05']],
    ['&q=Tokyo', ['l03', 'l07']],
  ])('%s', async (query, wanted) => {
    await list(query);
    await waitFor(() => expect([...ids()].sort()).toEqual(wanted), WAIT);
  }, SLOW);

  it('a link to a machine that has gone says so above the others', async () => {
    await list('&sel=missing');
    expect(screen.getByText(words['table.gone'])).toBeVisible();
    expect(ids()).toContain('l01');
  }, SLOW);

  it('says the speed and the traffic of its network on the row, and narrows by the speed', async () => {
    await list();
    const net = (id: string) => plain(row(id)!.querySelector('[data-of="net"]'));
    expect(net('l04')).toBe('500 Mbit/s 20 TB a month');
    expect(net('l01')).toBe(`1 Gbit/s ${market['stat.traffic.unlimited']}`);
    expect(screen.getByRole('button', { name: market['filter.bandwidth'] })).toBeVisible();
  }, SLOW);

  it('a link with a speed leaves out the slower one, and the fastest can stand first', async () => {
    await list('&bandwidth=1000..');
    await waitFor(() => expect(ids()).not.toContain('l04'), WAIT);
    expect(ids()).toContain('l01');
  }, SLOW);

  it('orders by the speed, the slower one after the faster ones', async () => {
    await list('&sort=-bandwidth');
    await waitFor(() => expect(ids().indexOf('l04')).toBeGreaterThan(ids().indexOf('l01')), WAIT);
  }, SLOW);

  it.each([['&unlimited=yes'], ['&traffic=30..']])('%s leaves out the slower one with capped traffic', async (query) => {
    await list(query);
    await waitFor(() => expect(ids()).not.toContain('l04'), WAIT);
    expect(ids()).toContain('l01');
  }, SLOW);

  it('nothing fits: says so, and one press brings all of them back', async () => {
    const { router } = await list('&cores=32..&price=..25');
    expect(ids()).toEqual([]);
    await userEvent.click(within(screen.getByText(words['table.none'])).getByRole('button', { name: words['table.clear'] }));
    await waitFor(() => expect(ids().length).toBeGreaterThan(5));
    expect(router.state.location.search).not.toHaveProperty('cores');
  }, SLOW);

  it('one that is not for sale stands folded at the end; an old link to it opens it, and it cannot be bought', async () => {
    await list();
    expect(row('u01')).not.toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: interpolate(words.gone_one, { count: '1' }) }));
    expect(plain(row('u01'))).toContain(words['tag.soldOut']);
    expect(within(row('u01')!).queryByRole('button', { name: /^Get/ })).toBeNull();
  }, SLOW);

  it('an old link opens a machine that is not for sale', async () => {
    await list('&sel=u01');
    await waitFor(() => expect(row('u01')).toHaveAttribute('data-open'), WAIT);
    expect(within(row('u01')!).queryByRole('button', { name: /^Get|^Reserve/ })).toBeNull();
  }, SLOW);
});

describe('the opened machine', () => {
  it('opens and closes with the keyboard, in place', async () => {
    const { router } = await list();
    const opener = within(row('l01')!).getByRole('button', { name: 'AMD Ryzen 9 5950X' });
    opener.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(opener).toHaveAttribute('aria-expanded', 'true'));
    expect(within(row('l01')!).getByRole('button', { name: words.getThis })).toBeEnabled();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(opener).toHaveAttribute('aria-expanded', 'false'));
    expect(router.state.location.search).not.toHaveProperty('sel');
  }, SLOW);

  it('says the benchmark by its name, and nothing where the listing has none', async () => {
    await list('&sel=l01');
    expect(fact('l01', market['group.processor'])).toMatch(/Geekbench.*46,000/);
  }, SLOW);
  it('opened, it says the speed of its network beside the traffic', async () => {
    await list('&sel=l04');
    await within(row('l04')!).findByText(words['open.place'], { selector: 'dt' }, WAIT);
    expect(fact('l04', market['group.network'])).toMatch(/500 Mbit\/s.*20 TB/);
  }, SLOW);
  it('says once what is left: its row where few are, a line of its own where the row is silent, nothing where it is not known', async () => {
    const { router } = await list('&sel=l02');
    expect(fact('l02', words['open.stock'])).toBe(interpolate(words.left_other, { count: '9' }));
    await act(async () => { await router.navigate({ href: `${PATH}&sel=l01` }); });
    await within(row('l01')!).findByText(words['open.place'], { selector: 'dt' }, WAIT);
    expect(plain(row('l01')).split(interpolate(words.left_other, { count: '2' }))).toHaveLength(2);
    expect(within(row('l01')!).queryByText(words['open.stock'], { selector: 'dt' })).toBeNull();
    expect(fact('l01', words['open.place'])).toMatch(/^Falkenstein[^\d]*$/);
    expect(plain(row('l01')!.querySelector('dl:last-of-type'))).not.toMatch(/Realm/);
    await act(async () => { await router.navigate({ href: `${PATH}&sel=o01` }); });
    await within(row('o01')!).findByText(words['open.place'], { selector: 'dt' }, WAIT);
    expect(within(row('o01')!).queryByText(words['open.stock'], { selector: 'dt' })).toBeNull();
  }, SLOW);
  it('an IPv4 of one\'s own is a line with a check, never a count; the traffic stays with the network', async () => {
    await list('&sel=l01');
    expect(fact('l01', words['open.ownIp'])).toBe(billing['plans.cmp.included']);
    const net = fact('l01', market['group.network']);
    expect(net).toContain(listingRules.listingFactWords['fact.traffic']);
    expect(net).not.toContain(listingRules.listingFactWords['fact.ipv4']);
  }, SLOW);
  it('one in stock is delivered at once and says how fast; a pre-order says its days, never instant', async () => {
    const { router } = await list('&sel=l01');
    const said = await within(row('l01')!).findByText(new RegExp(words['ready.instant.line']), {}, WAIT);
    expect(plain(said)).toContain(words['ready.now']);
    await act(async () => { await router.navigate({ href: `${PATH}&sel=o01` }); });
    await within(row('o01')!).findByText(words['open.delivery'], {}, WAIT);
    expect(plain(row('o01'))).not.toMatch(/instant|15 seconds/i);
  }, SLOW);
  it('opened, only the button that buys the chosen term is left', async () => {
    await list('&sel=l01');
    await within(row('l01')!).findByText(words['open.delivery'], {}, WAIT);
    expect(within(row('l01')!).queryByText(words.getOne)).toBeNull();
    expect(within(row('l01')!).getByRole('button', { name: words.getThis })).toBeEnabled();
    expect(within(row('l02')!).getByText(words.getOne)).toBeInTheDocument();
  }, SLOW);
  it('says that the wallet can not be read, instead of leaving its line out', async () => {
    await list('&sel=l01', 'own-wallet-unread');
    await waitFor(() => expect(fact('l01', words['open.wallet'])).toBe(words['open.wallet.unread']), WAIT);
  }, SLOW);
  it('says what it is built for, unless that is general use', async () => {
    const { router } = await list('&sel=l03');
    expect(fact('l03', listingRules.listingFactWords['fact.category'])).not.toBe('');
    await act(async () => { await router.navigate({ href: `${PATH}&sel=l01` }); });
    await within(row('l01')!).findByText(words['open.place'], { selector: 'dt' }, WAIT);
    expect(within(row('l01')!).queryByText(listingRules.listingFactWords['fact.category'], { selector: 'dt' })).toBeNull();
  }, SLOW);
  it('without a benchmark its processor line gives the cores', async () => {
    await list('&sel=o01');
    expect(fact('o01', market['group.processor'])).toMatch(/24/);
  }, SLOW);
  it('has no benchmark to show for a pre-order without one', async () => {
    await list('&sel=o01');
    expect(fact('o01', market['group.processor'])).not.toMatch(/Geekbench|PassMark|score/i);
  }, SLOW);

  it.each([
    ['l01', interpolate(know['must.unpaid.days_other'], { count: '3' })],
    ['l04', know['must.unpaid.none']],
    ['l02', know['must.unpaid.some']],
  ])('%s says that it ends, and what is deleted when', async (id, deleted) => {
    await list(`&sel=${id}`);
    const said = await within(row(id)!).findByText(new RegExp(words['open.end.text']), {}, WAIT);
    expect(plain(said)).toContain(deleted);
  }, SLOW);

  it('says the days of the term chosen in it, not those of the one it opened on', async () => {
    await list('&sel=l01', 'many');
    await userEvent.click(await within(row('l01')!).findByRole('radio', { name: /90 days/ }, WAIT));
    const days = (count: string) => interpolate(know['must.unpaid.days_other'], { count });
    await waitFor(() => expect(plain(row('l01'))).toContain(days('7')), WAIT);
    expect(plain(row('l01'))).not.toContain(days('3'));
  }, SLOW);

  it('says how short the wallet is, and offers to fill it', async () => {
    const { router } = await list('&sel=l01', 'servers-balance-short');
    await waitFor(() => expect(fact('l01', words['open.missing'])).toBe('$26.50'), WAIT); // $69 with $42.50 in the wallet
    await userEvent.click(within(row('l01')!).getByRole('button', { name: words['open.fill'] }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sheet: 'funds' }));
  }, SLOW);
});

describe('the head of the list', () => {
  const block = () => screen.getByRole('region', { name: words.table });
  it('says first that it is the same Hoody, then what is more than on Pro', async () => {
    await list();
    expect(within(block()).getByRole('heading', { name: words.same })).toBeVisible();
    const more = plain(within(block()).getByRole('list', { name: words.more }));
    for (const part of [words['more.alone'], words['more.computers'], words['more.vms'], `${BARE_AI}x`, words['line.links']]) expect(more, part).toContain(part);
    expect(more, 'what every plan has is no reason for bare metal').not.toContain(words['safe.disks']);
  }, SLOW);

  it('has one row of six facts, puts the largest plan\'s numbers under ours, and has no second heading', async () => {
    await list();
    const facts = within(within(block()).getByRole('list', { name: words.more })).getAllByRole('listitem').map(plain);
    expect(facts).toHaveLength(6);
    expect(facts.find((x) => x.startsWith(words['more.computers']))).toMatch(/Pro: \d+$/);
    expect(facts.find((x) => x.includes(`${BARE_AI}x`))).toMatch(/Pro: 5x$/);
    expect(within(block()).queryByRole('heading', { name: words.more })).toBeNull();
  }, SLOW);

  it('names instant delivery only for the machines that say so, and promises no time for all of them', async () => {
    await list();
    const facts = within(within(block()).getByRole('list', { name: words.more })).getAllByRole('listitem').map(plain);
    expect(facts.find((x) => x.startsWith(words['ready.now']))).toBe(words['ready.now'] + words['more.ready.sub']);
    expect(words['more.ready.sub'], 'the word the row has').toContain(words['ready.instant.short']);
    expect(facts.join(' ')).not.toMatch(/seconds/);
  }, SLOW);

  it('says how many Realms there are and what one is good for', async () => {
    await list();
    await userEvent.click(within(block()).getByRole('button', { name: words.better }));
    expect(within(block()).getByText(interpolate(words['better.realms'], { n: '1,000' }))).toBeVisible();
    expect(plain(block())).toContain(`${words['better.realms.text']} ${interpolate(words['better.on'], { plan: 'Pro', n: '50' })}`);
  }, SLOW);

  it('one press shows what is better, each with the number of Pro, and what every server has', async () => {
    await list();
    await userEvent.click(within(block()).getByRole('button', { name: words.better }));
    for (const k of ['better.power', 'better.drives'] as const) expect(within(block()).getByText(words[k]), k).toBeVisible();
    for (const [k, n, pro] of [['better.sites', '500', '50'], ['better.mail', '100', '10'], ['better.snaps', '1,000', null]] as const) {
      const line = plain(within(block()).getByText(interpolate(words[k], { n })).closest('dd'));
      expect(line, k).toMatch(/With Pro it is [\d,]+\.$/);
      if (pro) expect(line, k).toContain(interpolate(words['better.on'], { plan: 'Pro', n: pro }));
    }
    for (const k of ['safe.disks', 'safe.firewall', 'safe.https'] as const) expect(within(block()).getByText(`${words[k]}.`), k).toBeVisible();
    expect(plain(block()), 'a list of what is better warns of nothing').not.toMatch(/lose|lost|deleted|fails|no backups/i);
  }, SLOW);

  it('has no second switch of the term: the one over the plans rules it, and the list names the term', async () => {
    await list('&term=12');
    expect(screen.getAllByRole('radiogroup', { name: words.term })).toHaveLength(1);
    expect(within(block()).getByText(words['ahead.year'])).toBeVisible();
  }, SLOW);
});

describe('the switch of the term', () => {
  it('with Yearly the machines rented by the year come first, the others below one line', async () => {
    await list('&term=12', 'many');
    const items = within(screen.getByRole('list', { name: words.table })).getAllByRole('listitem').map((x) => x.id.replace('row-machine:', '') || plain(x));
    const line = items.indexOf(words['notFor.year']);
    expect(items.slice(0, line).sort()).toEqual(['l01', 'l02', 'l07']);
    expect(items.slice(line)).toContain('l06');
  }, SLOW);

  it('the card stays at the cheapest machine, and says how many cost less for the year', async () => {
    await list('&term=12', 'many');
    const text = plain(await screen.findByRole('region', { name: words.bare }, WAIT));
    expect(text).toContain('$29.90 a month');
    expect(text).toContain('3 of 11 machines: up to 18% less for 365 days');
  }, SLOW);
});

describe('reads that fail', () => {
  it('one source: says that some may be missing, and keeps the rest for sale', async () => {
    await list('', 'servers-one-failed');
    expect(screen.getByText(words['part.machines'])).toBeVisible();
    expect(ids()).toContain('l01');
    expect(ids()).not.toContain('o01');
  }, SLOW);

  it('both: the shared servers stay for sale, and Try again is offered', async () => {
    await renderPage(page, { path: PATH, state: 'servers-both-failed' });
    expect(await screen.findByText(words['part.machines.all'], {}, WAIT)).toBeVisible();
    expect(screen.getAllByRole('button', { name: words['have.again'] }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: interpolate(words.get, { name: 'Plus' }) })).toBeEnabled();
    expect(screen.queryByRole('list', { name: words.table })).toBeNull();
  }, SLOW);

  it('none for rent: no empty list and no Bare metal card', async () => {
    await renderPage(page, { path: PATH, state: 'servers-empty' });
    await screen.findByRole('button', { name: interpolate(words.get, { name: 'Plus' }) }, WAIT);
    expect(screen.queryByRole('list', { name: words.table })).toBeNull();
    expect(screen.queryByRole('region', { name: words.bare })).toBeNull();
  }, SLOW);
});

describe('the places on a card', () => {
  const w = ((key: keyof typeof words, vars: { list?: string; count?: number }) => interpolate(words[key], { list: vars.list ?? '', count: String(vars.count ?? '') })) as W;
  it('are the countries in one sentence', () => {
    expect(countriesLine(w, ['DE', 'SG', 'JP'])).toBe('The servers are in: Germany, Singapore, and Japan.');
  });
  it('name the cities of each, once', () => {
    const at = (country: string, city: string) => ({ country, city });
    expect(placesLine(w, [at('DE', 'Falkenstein'), at('DE', 'Nuremberg'), at('DE', 'Falkenstein'), at('SG', 'Singapore')])).toBe('The servers are in: Germany (Falkenstein, Nuremberg) and Singapore.');
  });
  it('are their number where the names are more than a hover takes', () => {
    const many = ['FR', 'DE', 'FI', 'SG', 'IN', 'CA', 'US', 'PL', 'GB', 'JP', 'NL', 'ES', 'IT', 'SE', 'NO', 'DK', 'CH', 'AT', 'BE', 'IE', 'PT', 'CZ', 'RO', 'BG', 'AU', 'NZ', 'BR', 'ZA', 'KR', 'AE'];
    expect(countriesLine(w, many)).toBe('The servers are in 30 countries.');
  });
});

describe('a payment with a setup in it', () => {
  const said = (firstDays: number, sale: boolean) => {
    let key = '';
    setupLine(((k: string) => { key = k; return k; }) as unknown as W, { firstCents: 20000, setupCents: 2000, firstDays, listing: { terms: [{ sale: sale ? {} : null }] } } as unknown as Offer);
    return key;
  };
  it('names its days where they are not the month beside it, and that a sale ends', () => {
    expect([said(30, false), said(30, true), said(90, false), said(90, true)]).toEqual(['pay.setupToday', 'pay.saleSetup', 'pay.setupTerm', 'pay.saleSetupTerm']);
  });
});

describe('the Bare metal card', () => {
  const card = () => screen.findByRole('region', { name: words.bare }, WAIT);
  const limits = MAIL_PLANS.server_rental!;

  it('says that the machine is for you alone, its AI allowance and the mailboxes of a rental', async () => {
    await list();
    const text = plain(await card());
    expect(text).toContain(words['whole.same']);
    expect(text).toContain(words['computers.any']);
    expect(text).toContain(`${words['line.ai']} ${BARE_AI}x`);
    expect(text).toContain(`${limits.max_mailboxes} ${words['line.mail_other']}`);
    expect(text).toContain(interpolate(words['line.domains_other'], { count: String(limits.max_custom_domains) }));
    // Only the number of computers has no limit.
    expect(text.replaceAll(words['computers.any'], '')).not.toMatch(/unlimited/i);
  }, SLOW);

  it.each(['plans-email-pending', 'plans-email-error'])('%s: no invented mailboxes, everything else stays', async (state) => {
    await list('', state);
    const text = plain(await card());
    expect(text).not.toMatch(/mailbox/);
    expect(text).toContain(words['whole.same']);
    expect(ids()).toContain('l01');
  }, SLOW);

  it.each(['plans-pending', 'plans-read-error'])('%s: the machines do not depend on the plans', async (state) => {
    await renderPage(page, { path: PATH, state });
    if (state === 'plans-pending') expect(await screen.findByLabelText(words.loading, {}, WAIT)).toBeInTheDocument();
    else {
      expect(await screen.findByText(words['part.plans'], {}, WAIT)).toBeVisible();
      await waitFor(() => expect(ids()).toContain('l01'), WAIT);
    }
  }, SLOW);
});

/** One column of the plans, by its name. */
const column = async (name: string) => {
  await list();
  return within(await screen.findByRole('region', { name }, WAIT));
};

describe('storage', () => {
  it('of a plan says SSD and NVMe, never hard drives', async () => {
    await userEvent.click((await column('Plus')).getByRole('button', { name: words['line.storage'] }));
    expect(await screen.findByText(words['line.storage.tip'], undefined, WAIT)).toBeInTheDocument();
  }, SLOW);

  it('of bare metal says nothing of the kind while one machine for rent has a hard drive', async () => {
    const bare = await column(words.bare);
    expect(bare.getByText(new RegExp(`${words['line.storage']}$`))).toBeInTheDocument();
    expect(bare.queryByRole('button', { name: words['line.storage'] })).toBeNull();
  }, SLOW);

  it.each<[string, DiskType[][], boolean]>([
    ['SSD and NVMe', [['NVMe'], ['SSD', 'NVMe']], true],
    ['one hard drive among them', [['NVMe'], ['NVMe', 'HDD']], false],
    ['SAS', [['SAS']], false],
    ['a machine that names no kind', [['NVMe'], []], false],
    ['no machine', [], false],
  ])('%s', (_name, kinds, fast) => {
    expect(ssdOnly(kinds.map((diskTypes) => ({ diskTypes, disks: diskTypes.map((type) => ({ type })) }) as unknown as Listing))).toBe(fast);
  });
  it('a machine with one drive that names no kind', () => {
    expect(ssdOnly([{ diskTypes: ['NVMe'], disks: [{ type: 'NVMe' }, { type: null }] } as unknown as Listing])).toBe(false);
  });
});

it.each([['Plus', MAIL_PLANS.paid_plans!.plus!], [words.bare, MAIL_PLANS.server_rental!]])('%s: mailboxes and own domains say what they are for and lead to the docs', async (name, limits) => {
  const at = await column(name);
  const own = limits.max_custom_domains as number;
  const says = [
    [words['line.mail_other'], words['line.mail.tip'], 'email-for-apps'],
    [interpolate(words[own === 1 ? 'line.domains_one' : 'line.domains_other'], { count: String(own) }), words['line.domains.tip'], 'email-domain'],
  ] as const;
  for (const [term, tip, docs] of says) {
    await userEvent.click(await at.findByRole('button', { name: term }, WAIT));
    expect(await screen.findByText(tip, undefined, WAIT)).toBeInTheDocument();
    expect((await screen.findByRole('link', { name: new RegExp(foot.docs) }, WAIT)).getAttribute('href')).toBe(`https://docs.hoody.com/web/${docs}/`);
    await userEvent.keyboard('{Escape}');
  }
}, SLOW);

it('processor, memory and snapshots say what they are: shared on a plan, all yours on bare metal', async () => {
  const plus = await column('Plus');
  const bare = within(await screen.findByRole('region', { name: words.bare }, WAIT));
  const cores = bare.getByRole('button', { name: new RegExp(`^(${words['line.cores_one']}|${words['line.cores_other']})$`) });
  const says = [
    [plus.getByRole('button', { name: words['line.vcpu'] }), words['line.vcpu.tip']], [plus.getByRole('button', { name: words['line.ram'] }), words['line.ram.tip']],
    [plus.getByRole('button', { name: words['line.snaps'] }), words['line.snaps.tip']], [cores, words['line.cores.tip']],
    [bare.getByRole('button', { name: words['line.ram'] }), words['line.ram.own']],
  ] as const;
  for (const [term, tip] of says) {
    await userEvent.click(term);
    expect(await screen.findByText(tip, undefined, WAIT)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
  }
}, SLOW);
