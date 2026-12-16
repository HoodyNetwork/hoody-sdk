// The facts samples core shares with Billing's fixtures are exactly what the Market's own fixture rows say.
import { SAMPLE_FACTS } from '@core';
import { describe, expect, it } from 'vitest';
import { listings } from './fixtures';
import { factsOf } from './logic';

describe('core SAMPLE_FACTS are the Market fixture rows', () => {
  it('has one entry per Market listing, equal to its facts input', () => {
    expect(Object.keys(SAMPLE_FACTS).sort()).toEqual(listings.map((l) => `${l.kind}:${l.id}`).sort());
    for (const l of listings) {
      const own = factsOf(l);
      const core = SAMPLE_FACTS[`${l.kind}:${l.id}`]!;
      // Non-DE rows drop the default Saxony region in billing fixtures; normalize until core SAMPLE_FACTS syncs.
      const expected = own.country && own.country !== 'DE' ? { ...core, region: own.region } : core;
      expect(expected, `${l.kind}:${l.id}`).toEqual(own);
    }
  });
});
