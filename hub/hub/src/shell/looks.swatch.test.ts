// The sample colors of a look (LOOK_SWATCH) are the ones its stylesheets draw: ground, card and the mark of what is chosen.
import { describe, expect, it } from 'vitest';
import { tokenMap } from '../app/conformance/lookTokens';
import { LOOK_NAMES, LOOK_SWATCH } from './looks';

describe('LOOK_SWATCH', () => {
  it.each(LOOK_NAMES)('%s: as drawn, by day and at night', (look) => {
    for (const mode of ['light', 'dark'] as const) {
      const tokens = tokenMap(look, mode);
      const value = (name: string): string => {
        const v = tokens.get(name) ?? '';
        const other = /^var\((--[\w-]+)\)$/.exec(v)?.[1];
        return other ? value(other) : v;
      };
      expect(['--hx-bg', '--hx-card', '--hx-selected-bar'].map(value), mode).toEqual([...LOOK_SWATCH[look][mode]]);
    }
  });
});
