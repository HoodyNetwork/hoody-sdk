// One plan's lines in the terminal, drawn alone: a name or a price of any length stays whole, the figures are the web
// card's own, and what stands in for a missing button is always in view.
import { afterEach, expect, test } from 'bun:test';
import { Button, makeT } from '@kit';
import { installLanguage } from '@kit/lang';
import type { ReactNode } from 'react';
import { FocusRoot } from '../../../term/prim';
import { OverlayHost } from '../../../term/prim/Overlay';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { planCard } from '../logic';
import ar from '../strings.ar.json';
import strings from '../strings.en.json';
import ja from '../strings.ja.json';
import type { RawPlan } from '../types';
import type { PlanRegion } from '../plans-regions';
import { PlanOffer } from './PlanOffer';
import { figureWords, offerFacts, type PlanOfferProps } from './PlanOffer.pure';
import { PlanOffers } from './PlanOffers';

let d: TestTerm | null = null;
afterEach(() => { d?.renderer.destroy(); d = null; installLanguage('en', null, []); });

const t = makeT(strings);
const plan = (title = 'Plus') =>
  planCard({
    id: 'plan-plus', family_id: 'fam-plus', price_cents_per_month: 1000, hold_days: 7, ai_tier: 'plus', sort_order: 1, max_proxy_aliases: 50, max_bot_urls: 25,
    resources: { cpu_cores: 3, ram_gb: 6, disk_limit_gb: 75, network_limit_mbps: 50, max_computers: 12, snapshots_per_computer: 25, ai_multiplier: 2 },
    text: { title, type_label: 'Shared server' },
  } as unknown as RawPlan);
const button = (label: string): ReactNode => <Button literal fullWidth iconEnd="arrow-right">{label}</Button>;

async function draw(over: Partial<PlanOfferProps>, width = 77): Promise<string> {
  const props: PlanOfferProps = {
    t, plan: plan(), purpose: 'Host a site.', owned: null, layers: 1, price: { amount: '$10', per: '/ month' }, action: button('Choose Plus'), ...over,
  };
  d = await drawTest(<FocusRoot><OverlayHost><PlanOffer {...props} /></OverlayHost></FocusRoot>, { width, height: 30 });
  return d.settle();
}
const flat = (frame: string): string => frame.replace(/\s+/g, ' ');
const lineOf = (frame: string, text: string): number => frame.split('\n').findIndex((l) => l.includes(text));

test('name, price and button share the first line while they fit, the button at the right edge', async () => {
  const frame = await draw({ pick: 'Recommended', owned: '1 on this plan' });
  const first = frame.split('\n')[0]!;
  expect(first).toStartWith('Plus  ✦ Recommended · 1 on this plan');
  expect(first).toMatch(/\$10 \/ month {2}\[Choose Plus →\]$/);
  expect(first).toHaveLength(77);
});

// A price cut short is a wrong price. The button says the plan's name again (getNamed), so it is as long as the name: it is
// whole where a line holds it; on a narrower one it is cut, and the whole name stands in the heading above it.
for (const width of [77, 44]) {
  test(`${width} columns: a long name and a long price wrap whole, ${width === 77 ? 'the button whole on its line' : 'only the button is cut'}`, async () => {
    const title = 'Plus for teams with a very long plan name from the catalogue';
    const choose = t('getNamed', { plan: title });
    const frame = await draw({ plan: plan(title), pick: 'Recommended', owned: '24 on this plan', price: { amount: '$12,345.67', per: '/ month', note: '$148,148.04 billed yearly' }, action: button(choose) }, width);
    expect(flat(frame)).toContain(title);
    expect(flat(frame)).toContain('✦ Recommended · 24 on this plan');
    for (const whole of ['$12,345.67 / month', '$148,148.04 billed yearly']) expect(lineOf(frame, whole), `${whole}\n${frame}`).toBeGreaterThan(-1);
    if (width === 77) {
      expect(frame).toContain(`[${choose} →]`);
      expect(frame).not.toContain('…');
    } else {
      expect(frame).toContain('[Choose Plus for teams');
      expect(frame.split('\n').filter((l) => l.includes('…')), frame).toHaveLength(1);
    }
  });
}

test('the figures are the ones the web card draws', async () => {
  const p = plan();
  const frame = await draw({ plan: p });
  const words = figureWords(t, offerFacts(t, p, { owned: null }).figures);
  expect(words).toEqual(['3 vCPU', '6 GB memory', '75 GB disk', 'Network up to 50 Mbit/s']);
  expect(frame).toContain(words.join(' · '));
});

test('an email limit not read yet is a dash with its name, and the plan is offered all the same', async () => {
  const frame = await draw({ email: { limits: undefined } });
  expect(frame).toContain(`Up to 12 computers · ${strings['plans.email']} —`);
  expect(frame).toContain('[Choose Plus →]');
});

const FRA = { id: 'de-fra', country: 'DE', name: 'Frankfurt, Germany' };
const HEL = { id: 'fi-hel', country: 'FI', name: 'Helsinki, Finland' };
async function drawBoth(plus: PlanRegion[] | null, pro: PlanRegion[] | null, words: typeof t = t): Promise<string> {
  const offer = (title: string, places: PlanRegion[] | null): PlanOfferProps => ({
    t: words, plan: { ...plan(title), id: title }, purpose: 'Host a site.', owned: null, layers: 1, price: { amount: '$10', per: '/ month' },
    action: button(words('getNamed', { plan: title })), places,
  });
  d = await drawTest(<FocusRoot><OverlayHost><PlanOffers offers={[offer('Plus', plus), offer('Pro', pro)]} /></OverlayHost></FocusRoot>, { width: 77, height: 30 });
  return d.settle();
}
test('plans that run in different places say theirs beside the computers, with the fold closed', async () => {
  const frame = await drawBoth([FRA, HEL], [FRA]);
  const holds = frame.split('\n').filter((l) => l.includes('Up to 12 computers'));
  expect(holds, frame).toHaveLength(2);
  expect(holds[0]).toContain('DE FI 2 locations');
  expect(holds[1]).toContain('DE 1 location');
  expect(frame).not.toContain(strings['fit.atCheckout']);
});
test('the same places: one line above the plans; more than a line holds gives way to codes and their number', async () => {
  const pick = strings['fit.atCheckout'];
  expect((await drawBoth([FRA, HEL], [HEL, FRA])).split('\n')[0]!.trimEnd()).toBe(`Available in Germany, Finland · ${pick}`);
  d!.renderer.destroy();
  const many = ['DE', 'FI', 'SG', 'US', 'GB', 'AU'].map((country) => ({ id: country, country, name: country }));
  expect((await drawBoth(many, many)).split('\n')[0]!.trimEnd()).toBe(`DE FI SG US GB AU 6 locations · ${pick}`);
});

// The terminal installs no language today (kit/chooseLanguage.term.ts). These two hold the lines for when it does: names of
// places in that language, and room counted in cells, where a Japanese letter takes two.
const placed = (codes: string[]): PlanRegion[] => codes.map((country) => ({ id: country, country, name: country }));
test('Japanese: countries by their Japanese names; a line too wide in cells gives way to codes, both plans whole', async () => {
  installLanguage('ja', {}, ['ja']);
  const jaT = makeT(ja as unknown as typeof strings);
  const pick = ja['fit.atCheckout'];
  const three = placed(['DE', 'FI', 'SG']);
  const frame = await drawBoth(three, three, jaT);
  expect(frame.split('\n')[0]!.trimEnd(), frame).toBe(`${ja['story.placesIn'].replace('{{list}}', 'ドイツ、フィンランド、シンガポール')} · ${pick}`);
  for (const name of ['Plus', 'Pro']) expect(frame).toContain(`[${ja['getNamed'].replace('{{plan}}', name)} →]`);
  d!.renderer.destroy();
  // Fewer than 76 letters and more than 76 cells.
  const four = placed(['DE', 'FI', 'SG', 'US']);
  expect((await drawBoth(four, four, jaT)).split('\n')[0]!.trimEnd()).toBe(`DE FI SG US ${ja['story.places_other'].replace('{{count}}', '4')} · ${pick}`);
});
test('Arabic: countries by their Arabic names, prices and buttons whole', async () => {
  installLanguage('ar', {}, ['ar']);
  const arT = makeT(ar as unknown as typeof strings);
  const two = placed(['DE', 'FI']);
  const frame = await drawBoth(two, two, arT);
  expect(frame.split('\n')[0]!.trimEnd(), frame).toBe(`${ar['story.placesIn'].replace('{{list}}', 'ألمانيا وفنلندا')} · ${ar['fit.atCheckout']}`);
  for (const name of ['Plus', 'Pro']) {
    const line = frame.split('\n').find((l) => l.includes(`[${ar['getNamed'].replace('{{plan}}', name)} →]`));
    expect(line, frame).toContain('$10 / month');
  }
  expect(frame).not.toContain('…');
});

test('no button: its reason stands in its place; without one, "Not listed"', async () => {
  const why = 'Not an upgrade for Singapore production frontend and application';
  expect(flat(await draw({ action: undefined, actionNote: why }))).toContain(why);
  d!.renderer.destroy();
  expect(await draw({ action: undefined })).toContain(strings['plans.notListed']);
});

test('a warning and the reason for the pick show with the fold closed', async () => {
  const frame = await draw({ warning: strings['plans.regionsFull'], reason: strings['fit.start'] });
  expect(frame).toContain(`! ${strings['plans.regionsFull']}`);
  expect(frame).toContain(strings['fit.start']);
  expect(frame).toContain('▸ Everything in Plus');
  expect(frame).not.toContain(strings['ai.included']);
});
