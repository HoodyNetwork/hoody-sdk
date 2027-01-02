// What a plan's offer says is worked out once (PlanOffer.pure.ts) for the web card and the terminal's lines. These hold the
// numbers to the plan the API sent, the web card to those facts, and the shared billing note to what is true of every plan.
import { cleanup, render, screen } from '@app/testing';
import { makeT } from '@kit';
import { installLanguage } from '@kit/lang';
import { beforeEach, describe, expect, it } from 'vitest';
import { planCard } from '../logic';
import ar from '../strings.ar.json';
import strings from '../strings.en.json';
import type { RawPlan } from '../types';
import { PlanOffer } from './PlanOffer';
import { figureWords, offerFacts, offerPlaces, sharedNote, sharedPlaces } from './PlanOffer.pure';

const t = makeT(strings);
const RES = { cpu_cores: 3, ram_gb: 6, disk_limit_gb: 75, network_limit_mbps: 50, max_computers: 12, snapshots_per_computer: 25, ai_multiplier: 2 };
const raw = (resources: Record<string, unknown> = {}, over: Record<string, unknown> = {}): RawPlan =>
  ({
    id: 'plan-plus', family_id: 'fam-plus', price_cents_per_month: 1000, hold_days: 7, ai_tier: 'plus', sort_order: 1,
    max_proxy_aliases: 50, max_bot_urls: 25, resources: { ...RES, ...resources }, text: { title: 'Plus', type_label: 'Shared server' }, ...over,
  }) as unknown as RawPlan;
const facts = (p: RawPlan, owned: string | null = null, pick?: string) => offerFacts(t, planCard(p), { owned, pick });

beforeEach(() => { cleanup(); installLanguage('en', null, []); });

describe('offerFacts', () => {
  it('the figures, limits and names are the plan’s own', () => {
    const f = facts(raw());
    expect(f.title).toBe('Plus');
    expect(figureWords(t, f.figures)).toEqual(['3 vCPU', '6 GB memory', '75 GB disk', 'Network up to 50 Mbit/s']);
    expect(f.computers).toBe('Up to 12 computers');
    expect(f.ai).toBe('Included Hoody AI');
    expect(f.limits.map((l) => l.text)).toEqual(['25 Bot links to share your Bots', '50 custom URLs for sites and domains', '25 snapshots per computer']);
  });

  it('a value the API left out is left out, never a zero or a guess', () => {
    const f = facts(raw({ disk_limit_gb: undefined, max_computers: undefined, snapshots_per_computer: undefined }));
    expect(figureWords(t, f.figures)).toEqual(['3 vCPU', '6 GB memory', 'Network up to 50 Mbit/s']);
    expect(f.computers).toBeNull();
    expect(f.limits.map((l) => l.id)).toEqual(['boturls', 'aliases']);
  });

  it('the line beside the name: the pick before the kind of server, then what the account owns', () => {
    expect(facts(raw()).eyebrow).toBe('Shared server');
    expect(facts(raw(), '1 on this plan').eyebrow).toBe('Shared server · 1 on this plan');
    expect(facts(raw(), '1 on this plan', 'Recommended').eyebrow).toBe('Recommended · 1 on this plan');
  });
});

describe('the web card draws those facts', () => {
  it('each figure and limit of the card is the one the terminal says', () => {
    const plan = planCard(raw());
    render(
      <PlanOffer t={t} plan={plan} purpose="For apps." owned={null} price={{ amount: '$10', per: '/ month', note: 'Paid monthly from your wallet' }}
        layers={1} places={[{ id: 'de-fra', country: 'DE', name: 'Frankfurt, Germany' }]} email={{ limits: undefined }} />,
    );
    const card = screen.getByRole('group', { name: 'Plus' });
    const f = offerFacts(t, plan, { owned: null });
    const drawn = [...card.querySelectorAll('dl > div')].map((d) => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.textContent]);
    expect(drawn).toEqual(f.figures.map((c) => [c.label, [c.prefix, c.figure, c.unit].filter(Boolean).join(' ')]));
    for (const words of [f.computers!, f.ai!, ...f.limits.map((l) => l.text), '1 location', 'Not listed']) expect(card).toHaveTextContent(words);
    expect(card.querySelector('[data-fact="email"] [data-fact-value]')).toHaveTextContent('—');
  });

  // The card draws the number large and its unit small. Sizes come with invisible direction marks in Arabic.
  it('in Arabic each figure still has its unit apart, and "up to" stands outside the figure’s left-to-right run', () => {
    installLanguage('ar', {}, ['ar']);
    const ta = makeT({ ...strings, ...ar }); // as the Hub does it: a line not translated yet stays English
    const plan = planCard(raw());
    expect(offerFacts(ta, plan, { owned: null }).figures.map((c) => [c.prefix, c.figure, c.unit])).toEqual([['', '3', ''], ['', '6', 'GB'], ['', '75', 'GB'], ['حتى', '50', 'Mbit/s']]);
    render(<PlanOffer t={ta} plan={plan} purpose="For apps." owned={null} price={{ amount: '$10', per: '/ month' }} layers={1} />);
    const net = [...screen.getByRole('group', { name: 'Plus' }).querySelectorAll('dl dd')].at(-1)!;
    expect(net).toHaveTextContent('حتى 50 Mbit/s');
    expect(net.querySelector('bdi[dir="ltr"]')?.textContent).toBe('50 Mbit/s');
  });
});

describe('offerPlaces', () => {
  it('one entry per country, every place named', () => {
    const at = (id: string, country: string, name: string) => ({ id, country, name });
    expect(offerPlaces(t, [at('de-fra', 'DE', 'Frankfurt, Germany'), at('fi-hel', 'FI', 'Helsinki, Finland'), at('de-ber', 'DE', 'Berlin, Germany')])).toEqual({
      countries: [{ code: 'DE', names: 'Frankfurt, Germany, Berlin, Germany' }, { code: 'FI', names: 'Helsinki, Finland' }],
      label: 'Available in Frankfurt, Germany, Helsinki, Finland, Berlin, Germany',
      inCountries: 'Available in Germany, Finland',
      count: '3 locations',
    });
  });
});

describe('sharedPlaces', () => {
  const [fra, hel] = [{ id: 'de-fra', country: 'DE', name: 'Frankfurt, Germany' }, { id: 'fi-hel', country: 'FI', name: 'Helsinki, Finland' }];
  it('is said once only when every plan runs in the same places, in any order', () => {
    expect(sharedPlaces([[fra, hel], [hel, fra]])).toEqual([fra, hel]);
    expect(sharedPlaces([[fra, hel], [fra]])).toBeNull();
    expect(sharedPlaces([[fra]])).toEqual([fra]);
  });
  it('is not said while one plan has no place with room, or its places are not read', () => {
    expect(sharedPlaces([[fra], []])).toBeNull();
    expect(sharedPlaces([[], []])).toBeNull();
    expect(sharedPlaces([[fra], null])).toBeNull();
    expect(sharedPlaces([undefined, [fra]])).toBeNull();
    expect(sharedPlaces([])).toBeNull();
  });
  it('names each country once, and a place without a country by its own name', () => {
    const ber = { id: 'de-ber', country: 'DE', name: 'Berlin, Germany' };
    expect(offerPlaces(t, [fra, ber, hel, { id: 'x', country: '', name: 'X1' }]).inCountries).toBe('Available in Germany, Finland, X1');
  });
  it('names the countries in the Hub’s language', () => {
    installLanguage('de', {}, ['de']);
    expect(offerPlaces(t, [fra, hel]).inCountries).toBe('Available in Deutschland und Finnland');
    installLanguage('en', null, []);
    expect(offerPlaces(t, [fra, hel]).inCountries).toBe('Available in Germany, Finland');
  });
});

describe('sharedNote', () => {
  const PAID = 'Paid monthly from your wallet';
  it('is said once only when every plan says it', () => {
    expect(sharedNote([PAID, PAID])).toBe(PAID);
    // A digit in a server's name changes nothing.
    expect(sharedNote(['Changes node-42 in place', 'Changes node-42 in place'])).toBe('Changes node-42 in place');
    // One plan alone keeps its own ("… is on this plan" under a line would point at nothing).
    expect(sharedNote([PAID])).toBeNull();
    expect(sharedNote([PAID, 'Monthly only'])).toBeNull();
    expect(sharedNote([PAID, undefined])).toBeNull();
    expect(sharedNote([])).toBeNull();
  });
  it('an amount stays with its plan, also when two plans cost the same', () => {
    expect(sharedNote(['$100.00 billed yearly', '$100.00 billed yearly'])).toBeNull();
  });
  it('a note that is not plain text stays with its plan, also when both plans hold the same one', () => {
    const node = <b>{PAID}</b>;
    expect(sharedNote([node, node])).toBeNull();
    expect(sharedNote([PAID, node])).toBeNull();
  });
});
