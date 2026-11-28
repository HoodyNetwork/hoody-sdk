// Vitest: the Welcome map's tables from a server's country and city to its place on the map.
import { describe, expect, it } from 'vitest';
import { introMapHasLand as isLand } from '@kit/pure';
import { MAP_CITIES, MAP_COUNTRIES, mapPlaceOf } from './mapPins';

describe('mapPlaceOf', () => {
  it('Singapore is where the design pins it: 78.8 % across, 57.1 % down', () => {
    expect(mapPlaceOf('SG')).toEqual({ x: 78.8, y: 57.1 });
  });

  it('reads the code in either case', () => {
    expect(mapPlaceOf('sg')).toEqual(mapPlaceOf('SG'));
  });

  it('an unknown, empty or absent code has no place (no pin)', () => {
    expect(mapPlaceOf('ZZ')).toBeUndefined();
    expect(mapPlaceOf('')).toBeUndefined();
    expect(mapPlaceOf(undefined)).toBeUndefined();
    // A name that is on every object is not a country.
    expect(mapPlaceOf('constructor')).toBeUndefined();
  });

  it('every place is inside the map', () => {
    for (const code of MAP_COUNTRIES) {
      const place = mapPlaceOf(code);
      expect(place, code).toBeDefined();
      expect(place!.x, code).toBeGreaterThan(0);
      expect(place!.x, code).toBeLessThan(100);
      expect(place!.y, code).toBeGreaterThan(0);
      expect(place!.y, code).toBeLessThan(100);
    }
  });

  it('west is left of east and north is above south', () => {
    const us = mapPlaceOf('US')!;
    const de = mapPlaceOf('DE')!;
    const jp = mapPlaceOf('JP')!;
    const au = mapPlaceOf('AU')!;
    const fi = mapPlaceOf('FI')!;
    expect(us.x).toBeLessThan(de.x);
    expect(de.x).toBeLessThan(jp.x);
    expect(fi.y).toBeLessThan(de.y);
    expect(de.y).toBeLessThan(au.y);
  });

  it('a known city is pinned at its own site; an unknown or absent city falls back to the country', () => {
    // Falkenstein and Frankfurt are both in Germany but not at one place.
    expect(mapPlaceOf('DE', 'Falkenstein')).toEqual({ x: 53.4, y: 23.7 });
    expect(mapPlaceOf('DE', 'Frankfurt')).toEqual({ x: 52.4, y: 23.9 });
    expect(mapPlaceOf('DE', 'Frankfurt am Main')).toEqual(mapPlaceOf('DE', 'Frankfurt'));
    expect(mapPlaceOf('US', 'Hillsboro')!.x).toBeLessThan(mapPlaceOf('US', 'Ashburn')!.x);
    expect(mapPlaceOf('FI', 'Helsinki')).toEqual({ x: 56.9, y: 17.1 });
    expect(mapPlaceOf('FR', 'Paris')).toEqual({ x: 50.7, y: 24.8 });
    // Case, spaces and accents do not matter.
    expect(mapPlaceOf('br', '  São   Paulo ')).toEqual(mapPlaceOf('BR', 'sao paulo'));
    expect(mapPlaceOf('US', 'NEW YORK')).toEqual(mapPlaceOf('US', 'new york'));
    // The city-state with or without its city.
    expect(mapPlaceOf('SG', 'Singapore')).toEqual({ x: 78.8, y: 57.1 });
    // A city the table does not hold, an empty one, or a city of another country: the country's place.
    expect(mapPlaceOf('US', 'Boston')).toEqual(mapPlaceOf('US'));
    expect(mapPlaceOf('DE', '')).toEqual(mapPlaceOf('DE'));
    expect(mapPlaceOf('DE', 'Paris')).toEqual(mapPlaceOf('DE'));
    // No country: no pin, whatever the city.
    expect(mapPlaceOf(undefined, 'Paris')).toBeUndefined();
    expect(mapPlaceOf('ZZ', 'Paris')).toBeUndefined();
  });

  it('every city is inside the map, in its country\'s half of the world', () => {
    for (const [code, city] of MAP_CITIES) {
      const place = mapPlaceOf(code, city);
      expect(place, city).toBeDefined();
      expect(place!.x, city).toBeGreaterThan(0);
      expect(place!.x, city).toBeLessThan(100);
      expect(place!.y, city).toBeGreaterThan(0);
      expect(place!.y, city).toBeLessThan(100);
      // A city is near its country's fallback place (same region of the map), never across the world.
      const home = mapPlaceOf(code)!;
      expect(Math.abs(place!.x - home.x), city).toBeLessThan(15);
      expect(Math.abs(place!.y - home.y), city).toBeLessThan(15);
    }
  });

  it('every place is on or beside land of the dotted map (the tables and the map share one projection)', () => {
    const places = [...MAP_COUNTRIES.map((code) => [code, mapPlaceOf(code)!] as const), ...MAP_CITIES.map(([code, city]) => [city, mapPlaceOf(code, city)!] as const)];
    for (const [code, place] of places) {
      const col = Math.floor((place.x / 100) * 125);
      const row = Math.floor((place.y / 100) * 54);
      let near = false;
      for (let dc = -2; dc <= 2; dc++) for (let dr = -2; dr <= 2; dr++) near ||= isLand(col + dc, row + dr);
      expect(near, code).toBe(true);
    }
  });
});
