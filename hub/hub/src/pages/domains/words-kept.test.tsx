// Vitest: the forms of a domain and of the free addresses ask before an address of this page without them takes what was
// typed or chosen; an untouched one goes at once, and one that saved closes without a question. A checkout's and a
// contact's: typed-details-kept.test.tsx.
import { afterEach, expect, it } from 'vitest';
import { asksNothing, formGone, formOf, keepsWords, LONG, pressed, typed, WAIT, type Filled } from '@app/testing.kept';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import addressStrings from './addresses/strings.en.json';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ADA = '/domains/ada.dev';
const DNS = `${ADA}?tab=dns`;
const FREE = '/domains/addresses';
const MENU = 'status-page.hoody.link';
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const of = (key: 'renew.settingsTitle' | 'ns.title' | 'owner.changeTitle' | 'owner.addressTitle' | 'privacy.drawerTitle') => strings[key].replace('{{name}}', 'ada.dev');

/** The days field takes its number when it is left. */
const days = typed(named(strings['renew.leadField']), '20', true);
const lead: Filled = { ...days, fill: async (d) => { await days.fill(d); await userEvent.tab(); } };
const hosts = typed(named(strings['ns.hostsLabel']), 'ns1.example.net');
const ownServers: Filled = {
  ...hosts,
  fill: async (d) => {
    await userEvent.click(await within(d).findByRole('radio', { name: named(strings['ns.custom']) }, WAIT));
    await hosts.fill(d);
  },
};

keepsWords(page, [
  { what: 'the renewal settings', at: `${ADA}?renewal=settings`, without: ADA, title: of('renew.settingsTitle'), ...lead },
  { what: 'the nameservers', at: `${ADA}?nameservers=1`, without: ADA, title: of('ns.title'), ...ownServers },
  { what: 'another owner', at: `${ADA}?owner=change`, without: ADA, title: of('owner.changeTitle'), ...pressed('checkbox', new RegExp(`^${strings['owner.agree'].slice(0, 20)}`)) },
  { what: "the owner's address", at: `${ADA}?owner=address`, without: ADA, title: of('owner.addressTitle'), ...typed(named(strings['contact.f.city'])) },
  { what: 'the privacy', at: `${ADA}?privacy=1`, without: ADA, title: of('privacy.drawerTitle'), open: { state: 'byRequest' }, ...pressed('switch', strings['privacy.switch']) },
  { what: 'a record', at: `${DNS}&record=new`, without: DNS, title: strings['dns.addTitle'], ...typed(strings['dns.f.name']) },
  { what: 'the records as text', at: `${DNS}&records=text`, without: DNS, title: strings['text.title'], ...typed(named(strings['text.label'])) },
  { what: 'a new free address', at: `${FREE}?new=1`, without: FREE, title: named(addressStrings['new.title']), open: { state: 'addressesNone' }, ...typed(named(addressStrings['f.name']), 'my-own-shop', true) },
  { what: 'a free address', at: `${FREE}?address=${MENU}`, without: FREE, title: named(addressStrings['edit.title']), open: { state: 'addresses' }, ...typed(named(addressStrings['f.port']), '5000', true) },
]);

it("an owner's address that is saved closes its form without a question", LONG, async () => {
  const title = of('owner.addressTitle');
  await renderPage(page, { path: `${ADA}?owner=address` });
  await typed(named(strings['contact.f.city'])).fill(await formOf(title));
  await userEvent.click(within(await formOf(title)).getAllByRole('button', { name: strings['renew.save'] }).at(-1)!);
  await formGone(title);
  asksNothing();
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
