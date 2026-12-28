// The bare metal summary, the terminal points and the inspector share the same rental conditions.
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { listingRules, PLAN_REALMS } from '@core';
import { formatNumber, makeT } from '@kit';
import { sellsInstant, whyStats } from './parts/Detail.pure';
import { listings } from './fixtures';
import { MAIL_PLANS } from '../fixtures';
import { emailTip, emailValue } from '../mail-plans';
import page from '../page';
import billing from '../strings.en.json';
import strings from './strings.en.json';

vi.mock('../open-notice', () => ({ LISTINGS_OPEN_NOTICE: true }));

const WAIT = { timeout: 15_000 };
const SLOW = 30_000;
const fact = (el: HTMLElement, label: string) => within(el).getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement;
const intro = () => screen.getByRole('group', { name: strings['why.label'] });
const bt = makeT(billing);
const limits = MAIL_PLANS.server_rental!;
const rentalEmail = `${emailValue(limits, bt)} · ${limits.max_custom_domains} own domains`;

describe('why bare metal', () => {
  it('leads with one honest headline and seven short benefits before the table', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await screen.findByRole('table', {}, WAIT);
    const plate = intro();
    expect(plate.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const headline = within(plate).getByRole('heading', { name: strings['show.bare'] });
    expect(headline).toHaveTextContent('Spawn thousands of computers on one physical server');
    expect(within(plate).getByText(strings['show.vms'])).toHaveTextContent('depends on the hardware and your workload');
    expect(plate.textContent).not.toMatch(/unlimited|starting price|ready to rent|locations|largest server|\$/i);
    expect(within(plate).queryByRole('img')).toBeNull();
    expect(plate.querySelectorAll('dl')).toHaveLength(1);
    const benefits = plate.querySelector('dl')!;
    await within(plate).findByText(rentalEmail, {}, WAIT);
    await within(plate).findByText(strings['show.aiShared'], {}, WAIT);
    const delivery = within(plate).getByText(strings['why.instant']);
    expect(headline.compareDocumentPosition(delivery) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(delivery.compareDocumentPosition(benefits) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(listingRules.instantPromise.footnote)).toBeNull();

    const points = [
      [strings['show.private'], strings['show.privateLine']],
      [strings['show.power'], strings['show.powerLine']],
      [strings['show.isolation'], strings['show.isolationLine']],
      [strings['why.managed'], strings['show.managedLine']],
      [strings['show.includedAi'], 'Computers on this server share its allowance.'],
      // The email value, then the plans' own line for email on the account's own domains (the rental includes them).
      [billing['plans.email'], `${rentalEmail}Email on your own domain: you@yourdomain.com`],
      [strings['show.realms'], `${formatNumber(PLAN_REALMS.bareMetal)} per account`],
    ] as const;
    const titles = [...benefits.querySelectorAll('dt')];
    expect(titles.map((d) => d.textContent)).toEqual(points.map(([title]) => title));
    for (const [title, line] of points) {
      expect(title.split(/\s+/).length, title).toBeLessThanOrEqual(4);
      expect(fact(benefits, title).textContent).toBe(line);
    }
    for (const dt of titles) expect(dt.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    expect(fact(benefits, strings['show.isolation'])).toHaveTextContent(/KVM.*\/dev\/kvm/);
  }, SLOW);

  it('links the rental AI tier to the allowance FAQ and gives the same email tip and limits link as Plans', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    await userEvent.click(await screen.findByRole('button', { name: strings['show.aiShared'] }, WAIT));
    expect(await screen.findByRole('link', { name: billing['aiu.allowanceMore'] })).toHaveAttribute('href', expect.stringContaining('faq-aiAllowance'));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: rentalEmail }, WAIT));
    // The page's own list of benefits has terms too: only the open tip's.
    const tip = within(await screen.findByRole('dialog'));
    for (const r of emailTip(limits, bt)) {
      const label = tip.getByText(r.label, { selector: 'dt' });
      expect(label).toBeVisible();
      expect(label.nextElementSibling?.textContent).toBe(`${r.value}${r.note ?? ''}`);
    }
    expect(screen.getByRole('link', { name: billing['plans.emailUsage'] })).toHaveAttribute('href', expect.stringMatching(/\/mail\/usage$/));
  }, SLOW);

  it('follows changed rental limits without advertising a Free AI multiple', async () => {
    const { queryClient } = await renderPage(page, { path: '/billing?view=servers' });
    await screen.findByText(rentalEmail, {}, WAIT);
    await screen.findByText(strings['show.aiShared'], {}, WAIT);
    const update = (name: string, data: unknown) => {
      const query = queryClient.getQueryCache().getAll().find((q) => q.queryKey[2] === name);
      expect(query, name).toBeDefined();
      queryClient.setQueryData(query!.queryKey, data);
    };
    await act(async () => {
      update('plans', [{ ai_tier: 'pro', resources: { ai_multiplier: 9 } }, { ai_tier: 'bare_metal', resources: { ai_multiplier: 13 } }]);
      update('mailPlans', { server_rental: { ...limits, max_mailboxes: 28, sends_per_account_per_day: 765, max_custom_domains: 1 } });
    });
    expect(within(intro()).getByText(strings['show.aiShared'])).toBeVisible();
    expect(within(intro()).queryByText(/× the Free AI allowance/)).toBeNull();
    await within(intro()).findByText('28 mailboxes @hoody.email · 765 emails a day · 1 own domain');
  }, SLOW);

  for (const state of ['plans-pending', 'plans-read-error', 'plans-email-pending', 'plans-email-error']) {
    it(`${state} leaves a dash and keeps the other allowance and the list available`, async () => {
      await renderPage(page, { path: '/billing?view=servers', state });
      await screen.findByRole('table', {}, WAIT);
      const email = state.startsWith('plans-email');
      await within(intro()).findByText(email ? strings['show.aiShared'] : rentalEmail, {}, WAIT);
      expect(fact(intro(), email ? billing['plans.email'] : strings['show.includedAi'])).toHaveTextContent(/^—$/);
      expect(within(intro()).queryByRole('alert')).toBeNull();
    }, SLOW);
  }

  it('keeps the stock condition when filtering the market to pre-orders', async () => {
    await renderPage(page, { path: '/billing?view=servers&kind=offer' });
    await screen.findByRole('table', {}, WAIT);
    expect(within(intro()).getByText(strings['why.instant'])).toBeInTheDocument();
    expect(strings['why.instant']).toMatch(/in stock$/);
  }, SLOW);

  it('makes no instant promise for pre-orders or stock without a rental term', async () => {
    const stock = listings.filter((l) => l.kind === 'stock');
    const unbuyable = stock.filter((l) => l.terms.length === 0);
    const unavailable = [...unbuyable, ...listings.filter((l) => l.kind === 'offer')];
    expect(unbuyable.length, 'the sample market has stock with no term').toBeGreaterThan(0);
    expect(sellsInstant(unbuyable)).toBe(false);
    expect(sellsInstant(unavailable)).toBe(false);
    expect(sellsInstant(stock)).toBe(true);
    await renderPage(page, { path: '/billing?view=servers', state: 'servers-empty' });
    await screen.findByText(rentalEmail, {}, WAIT);
    expect(screen.queryByText(strings['why.instant'])).toBeNull();
  }, SLOW);

  it('keeps the benefits, notice and conditional delivery together beside the inspector', async () => {
    const { queryClient } = await renderPage(page, { path: '/billing?view=servers&sel=o01' });
    await screen.findByText(strings['row.vms.value'], {}, WAIT);
    // All seven are named, each with its icon and its line in its own tip, so the servers come first.
    const points = [
      [strings['show.private'], [strings['show.privateLine']]],
      [strings['show.power'], [strings['show.powerLine']]],
      [strings['show.isolation'], [strings['show.isolationLine']]],
      [strings['why.managed'], [strings['show.managedLine']]],
      [strings['show.includedAi'], [strings['show.aiShared'], billing['plans.aiTip']]],
      [billing['plans.email'], [emailValue(limits, bt), ...emailTip(limits, bt).flatMap((r) => [r.label, r.value])]],
      [strings['show.realms'], [`${formatNumber(PLAN_REALMS.bareMetal)} per account`]],
    ] as const;
    for (const [title, lines] of points) {
      const name = await within(intro()).findByRole('button', { name: title }, WAIT);
      expect(name).toBeVisible();
      expect(name.closest('div')!.querySelectorAll('svg[aria-hidden="true"]'), title).toHaveLength(1);
      await userEvent.click(name);
      const tip = await screen.findByRole('dialog', {}, WAIT);
      // The check reads every space of the page as a plain one, also the unbreakable one between a number and its unit.
      for (const line of lines) expect(tip, title).toHaveTextContent(line.replaceAll('\u00a0', ' '));
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(screen.queryByText(strings['show.bare'])).toBeNull();
    expect(screen.queryByText(strings['show.vms'])).toBeNull();
    expect(within(intro()).getByRole('status')).toHaveTextContent(billing['band.lowStock']);
    // The delivery condition stays in the intro, on a row of its own: not read as part of a benefit ("Managed by Hoody").
    const delivery = within(intro()).getByText(strings['why.instant']);
    expect(delivery.closest('dl'), 'the delivery pill is no benefit\'s value').toBeNull();
    expect(delivery.compareDocumentPosition(within(intro()).getByRole('button', { name: strings['show.realms'] })) & Node.DOCUMENT_POSITION_PRECEDING, 'under the benefits').toBeTruthy();
    const stock = queryClient.getQueryCache().getAll().find((q) => q.queryKey[2] === 'servers.stock');
    await act(async () => { queryClient.setQueryData(stock!.queryKey, []); });
    await waitFor(() => expect(within(intro()).queryByText(strings['why.instant'])).toBeNull());
    expect(within(intro()).getByRole('status')).toHaveTextContent(billing['band.lowStock']);
  }, SLOW);

  it('leaves the intro out when rentals are suspended', async () => {
    await renderPage(page, { path: '/billing?view=servers', state: 'servers-banned' });
    await screen.findByText(strings['banned.title'], {}, WAIT);
    expect(screen.queryByRole('group', { name: strings['why.label'] })).toBeNull();
    expect(screen.queryByText(strings['why.instant'])).toBeNull();
  }, SLOW);

  it('keeps the terminal points short and conditional on rentable stock', () => {
    const t = makeT(strings);
    expect(strings['why.computers']).toMatch(/default/);
    const labels = ['why.yours', 'why.computers', 'why.vms', 'why.managed'] as const;
    expect(whyStats(t, false).map((x) => x.label)).toEqual(labels.map((key) => t(key)));
    const all = whyStats(t, true);
    expect(all.map((x) => x.label)).toEqual([...labels, 'why.instant' as const].map((key) => t(key)));
    for (const { label, value } of all) {
      expect(label.split(/\s+/).length).toBeLessThanOrEqual(4);
      expect([label, value].join(' ')).not.toMatch(/unlimited/i);
    }
  });

  for (const sel of ['l01', 'o01']) {
    it(`the inspector's Machine group says computers and virtual machines (${sel})`, async () => {
      await renderPage(page, { path: `/billing?view=servers&sel=${sel}` });
      const value = await screen.findByText(strings['row.vms.value'], {}, WAIT);
      const box = value.closest('dl') as HTMLElement;
      expect(box, 'the Machine group').toHaveAttribute('aria-label', strings['group.machine']);
      expect(fact(box, strings['row.computers'])).toHaveTextContent(strings['why.computers.line']);
      expect(fact(box, strings['why.vms'])).toHaveTextContent(strings['row.vms.value']);
    }, SLOW);
  }

  it('the checkout leaves them out: its total stays on the first screen of a 120x40 terminal', async () => {
    await renderPage(page, { path: '/billing?checkout=rent&item=l01&days=30' });
    const dialog = await screen.findByRole('dialog', {}, WAIT);
    await within(dialog).findByRole('button', { name: billing['mkt.confirmCta'] }, { timeout: 20_000 });
    await userEvent.click(within(dialog).getByRole('button', { name: billing['story.hardwareDetails'] }));
    const facts = dialog.querySelector<HTMLElement>('[data-disclosure-panel]')!;
    const labels = [...facts.querySelectorAll('dt')].map((d) => d.textContent);
    expect(labels).not.toContain(strings['row.computers']);
    expect(labels).not.toContain(strings['why.vms']);
  }, SLOW);
});
