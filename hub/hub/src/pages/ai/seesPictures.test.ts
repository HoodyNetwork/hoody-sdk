// Vitest: a model is said to see no pictures only when the agent's list says what it takes and names no picture.
import type { providers } from '@core';
import { expect, it } from 'vitest';
import { seesNoPictures } from './seesPictures';

const cat = { bySpec: { text: { input_modalities: ['text'] }, both: { input_modalities: ['text', 'image'] }, empty: { input_modalities: [] }, silent: {}, odd: { input_modalities: 'text' } } } as unknown as providers.Catalogue;

it.each([['text', true], ['both', false], ['empty', false], ['silent', false], ['odd', false], ['unlisted', false], [null, false]] as const)('%s: %s', (spec, no) => {
  expect(seesNoPictures(cat, spec)).toBe(no);
});
it('a list that was not read says nothing', () => {
  expect(seesNoPictures(null, 'text')).toBe(false);
});
