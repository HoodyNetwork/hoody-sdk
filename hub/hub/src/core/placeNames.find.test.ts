// Vitest: a city that is its country too is shown in the Hub's language, and every search finds it by both names.
import { afterEach, describe, expect, it } from 'vitest';
import { computerFinder, whatText, type FindableComputer } from './whatText';
import { matchesSearch } from '../kit/data/DataTableViewLogic';
import { installLanguage } from '../kit/lang';
import { findRows } from '../kit/pick/pick.pure';
import { cityHere, foundByBoth } from '../kit/placeNames';

afterEach(() => installLanguage('en', null, []));
const found = (c: FindableComputer, typed: string): boolean => computerFinder(whatText(typed))(c);

describe.each([['de', 'Singapur', 'Singap'], ['ja', 'シンガポール', 'シンガ'], ['ar', 'سنغافورة', 'سنغاف']])('%s', (tag, here, begun) => {
  // A row holds the one name or the other: the shown one where the Hub words it, the API's where a page hands it on.
  it.each(['here', 'english'])('lists, pickers and the computers a text means find it by both names (the row holds: %s)', (holds) => {
    installLanguage(tag, {}, [tag]);
    const city = holds === 'here' ? cityHere('Singapore', 'SG') : 'Singapore';
    const c: FindableComputer = { id: 'a1b2c3d4e5f60718293a4b5c', name: 'atlas', server: { name: 'Bright Lynx', city } };
    for (const typed of ['Singapore', 'singapore', here, begun]) {
      expect(matchesSearch(['atlas', `Bright Lynx · ${city}`], typed), `list: ${typed}`).toBe(true);
      expect(findRows([{ id: 'x', name: 'atlas', line: city }], typed), `picker: ${typed}`).toHaveLength(1);
      expect(found(c, typed), `computers: ${typed}`).toBe(true);
    }
    expect(matchesSearch(['atlas', city], `atlas ${here}`)).toBe(true);
    expect(matchesSearch(['atlas', 'Frankfurt'], 'Singapore')).toBe(false);
    expect(found({ ...c, server: { name: 'Calm Falcon', city: 'Frankfurt' } }, here)).toBe(false);
  });
});

it('in English, and for a text without such a city, nothing is added', () => {
  expect(foundByBoth('Bright Lynx · Singapore')).toBe('Bright Lynx · Singapore');
  installLanguage('de', {}, ['de']);
  expect(foundByBoth('Frankfurt')).toBe('Frankfurt');
  expect(foundByBoth('Bright Lynx · Singapur')).toBe('Bright Lynx · Singapur singapore');
});
