import { describe, expect, it } from 'vitest';
import { installLanguage } from '../lang';
import { placeBeside, placeLine, unsaid } from './placeWords';

describe('placeLine', () => {
  it("the state's own name, as the API gives it, tells the side of the United States", () => {
    expect(placeLine({ city: 'Ashburn', region: 'Virginia', country: 'US' })).toBe('Ashburn, US East');
    expect(placeLine({ city: 'Vint Hill', region: 'virginia ', country: 'US' })).toBe('Vint Hill, US East');
    expect(placeLine({ city: 'Hillsboro', region: 'Oregon', country: 'us' })).toBe('Hillsboro, US West');
    expect(placeLine({ city: 'Hillsboro', region: 'OR', country: '🇺🇸' })).toBe('Hillsboro, US West');
  });

  it('a region that only repeats the country, or none: the city tells it', () => {
    expect(placeLine({ city: 'Ashburn', region: 'US', country: 'US' })).toBe('Ashburn, US East');
    expect(placeLine({ city: 'Hillsboro', region: 'United States', country: 'US' })).toBe('Hillsboro, US West');
    expect(placeLine({ city: 'Vint Hill', country: 'US' })).toBe('Vint Hill, US East');
  });

  it('a code says it too', () => {
    expect(placeLine({ city: 'Ashburn', region: 'us-east-1', country: 'US' })).toBe('Ashburn, US East');
    expect(placeLine({ city: 'Hillsboro', region: 'us-west', country: 'US' })).toBe('Hillsboro, US West');
  });

  it('a side that is not known is never made up', () => {
    expect(placeLine({ city: 'Dallas', region: 'Texas', country: 'US' })).toBe('Dallas, United States');
    expect(placeLine({ city: 'Ashburn', region: 'Georgia', country: 'US' })).toBe('Ashburn, United States');
    expect(placeLine({ city: 'Ashburn', region: 'North America', country: 'US' })).toBe('Ashburn, United States');
    expect(placeLine({ city: 'constructor', region: 'toString', country: 'US' })).toBe('constructor, United States');
    expect(placeLine({ region: 'us-eastern', country: 'US' })).toBe('United States');
  });

  it('elsewhere the country, whatever the region says', () => {
    expect(placeLine({ city: 'Beauharnois', region: 'Quebec', country: 'CA' })).toBe('Beauharnois, Canada');
    expect(placeLine({ city: 'Gravelines', region: 'FR', country: 'FR' })).toBe('Gravelines, France');
    expect(placeLine({ city: 'Falkenstein', region: 'Saxony', country: 'DE' })).toBe('Falkenstein, Germany');
  });

  it('a city that is its country is said once', () => {
    expect(placeLine({ city: 'Singapore', region: 'SG', country: 'SG' })).toBe('Singapore');
  });

  it('what the words beside it say is not said again', () => {
    const ashburn = { city: 'Ashburn', region: 'US', country: 'US' };
    expect(placeLine(ashburn, 'Ashburn')).toBe('US East');
    expect(placeLine(ashburn, 'Free server · Ashburn · 4 vCPU')).toBe('US East');
    expect(placeLine(ashburn, 'my ashburn lab')).toBe('US East');
    expect(placeLine(ashburn, 'Ashburn, US East')).toBe('');
    expect(placeLine(ashburn, 'Vivid Hawk')).toBe('Ashburn, US East');
    expect(placeLine({ city: 'Gravelines', region: 'FR', country: 'FR' }, 'France box')).toBe('Gravelines');
    expect(placeLine({ city: 'Rome', country: 'IT' }, 'Jerome')).toBe('Rome, Italy');
    expect(placeLine({ city: 'Singapore', region: 'SG', country: 'SG' }, 'Singapore')).toBe('');
    expect(placeLine({ city: 'Oslo' }, 'Oslo')).toBe('');
    expect(placeLine({ country: 'FR' }, 'France')).toBe('');
  });

  it('in another language too, beside a country the API writes in English', () => {
    installLanguage('de', {}, ['de']);
    try {
      expect(placeLine({ country: 'US' }, 'United States')).toBe('');
      expect(placeLine({ country: 'US' }, 'Vivid Hawk')).toBe('Vereinigte Staaten');
      expect(placeLine({ city: 'Denver', country: 'US' }, 'Denver lab')).toBe('Vereinigte Staaten');
      installLanguage('ar', {}, ['ar']);
      expect(unsaid(placeLine({ city: 'Gravelines', country: 'FR' }), 'Free · Gravelines')).toBe('فرنسا');
    } finally {
      installLanguage('en', null, []);
    }
  });

  it("a city its country's name holds is said once, also where that name has a comma", () => {
    expect(placeLine({ city: 'Hong Kong', country: 'HK' })).toBe('Hong Kong SAR China');
    installLanguage('pt-BR', {}, ['pt-BR']);
    try {
      expect(placeLine({ city: 'Hong Kong', country: 'HK' })).toBe('Hong Kong, RAE da China');
      expect(placeLine({ city: 'Hong Kong', country: 'HK' }, 'Hong Kong')).toBe('');
    } finally {
      installLanguage('en', null, []);
    }
  });

  it("the API's own name of the country beside it counts as said", () => {
    expect(placeLine({ country: 'CZ', country_name: 'Czech Republic' }, 'Czech Republic')).toBe('');
    expect(placeLine({ city: 'Prague', country: 'CZ', country_name: 'Czech Republic' }, 'Prague, Czech Republic')).toBe('');
    expect(placeLine({ city: 'Prague', country: 'CZ', country_name: 'Czech Republic' }, 'Prague')).toBe('Czechia');
    // The side says more than the country does.
    expect(placeLine({ city: 'Ashburn', country: 'US', country_name: 'United States' }, 'Ashburn, United States')).toBe('US East');
  });

  it('beside words alone: the rest, wherever the city stands in them', () => {
    expect(placeBeside('Ashburn', 'US')).toBe('US East');
    expect(placeBeside('Free server · Ashburn · 4 vCPU', '🇺🇸')).toBe('US East');
    expect(placeBeside('Hillsboro · Vivid Hawk', 'US')).toBe('US West');
    expect(placeBeside('\u2068Ashburn\u2069, United States', 'US')).toBe('US East');
    expect(placeBeside('Your new server is in Ashburn, United States.', 'US')).toBe('US East');
    // A name a person gave can hold another city: the first one counts.
    expect(placeBeside('Hillsboro · Ashburn backup', 'US')).toBe('US West');
    expect(placeBeside('Hillsboro · Vivid Hawk · ashburn-site', 'US')).toBe('US West');
    expect(placeBeside('Dallas · Vivid Hawk', 'US')).toBe('United States');
    expect(placeLine({ city: undefined, country: 'US' }, 'Free server · Ashburn · 4 vCPU')).toBe('US East');
    expect(placeBeside('Free server · Hong Kong · 4 vCPU', 'HK')).toBe('');
    expect(placeBeside('Frankfurt, Germany', 'DE')).toBe('');
    expect(placeBeside('Frankfurt', 'DE')).toBe('Germany');
    expect(placeBeside('Bright Lynx', 'DE')).toBe('Germany');
    expect(placeBeside('Singapore · Swift Otter', 'SG')).toBe('');
    expect(placeBeside('', 'DE')).toBe('Germany');
    expect(placeBeside('Frankfurt', undefined)).toBe('');
  });

  it('says what there is, and nothing for nothing', () => {
    expect(placeLine({ region: 'Virginia', country: 'US' })).toBe('US East');
    expect(placeLine({ city: 'Oslo' })).toBe('Oslo');
    expect(placeLine({ city: ' ', country: 'x1' })).toBe('');
    expect(placeLine({ city: 7, region: {}, country: null })).toBe('');
  });
});
