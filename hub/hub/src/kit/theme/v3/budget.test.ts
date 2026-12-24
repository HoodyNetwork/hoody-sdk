// The ready-made documents grow with the catalogue (every page a theme can arrange adds its blocks to both). The reader
// refuses a document over its byte cap, and a refused Simple draws Full, so the room left is watched here.
import { expect, it } from 'vitest';
import { TEXT_LIMITS_V3 } from './contract';
import { buildFull, buildSimple } from './documents';
import { canonicalSize } from './read';

it.each([
  ['Full', buildFull()],
  ['Simple', buildSimple()],
])('%s takes at most three quarters of a document\'s byte cap', (_name, doc) => {
  expect(canonicalSize(doc)).toBeLessThanOrEqual(TEXT_LIMITS_V3.document * 0.75);
});
