import { expect, test } from 'bun:test';
import { FocusRoot, Text } from '../../term/prim';
import { drawTest } from '../../term/prim/testing';
import { CountryFlag } from './CountryFlag';

test('draws the code as text, never the emoji; nothing for an unknown code', async () => {
  const t = await drawTest(<FocusRoot><Text>Host <CountryFlag code="sg" label="Singapore" /> n12</Text><CountryFlag code="x1" /></FocusRoot>, { width: 40, height: 3 });
  const f = await t.settle();
  expect(f).toContain('Host SG n12');
  expect(f).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]/u);
  expect(f).not.toContain('X1');
  t.renderer.destroy();
});

test('a place that is given stands behind the code in words; quiet leaves the code alone', async () => {
  const t = await drawTest(<FocusRoot><Text>on <CountryFlag code="US" place="Ashburn, US East" />;</Text><Text>at <CountryFlag code="US" place="Ashburn, US East" quiet />;</Text></FocusRoot>, { width: 40, height: 3 });
  const f = await t.settle();
  expect(f).toContain('on US Ashburn, US East;');
  expect(f).toContain('at US;');
  t.renderer.destroy();
});

test('with text: the code, one space, the text; the text alone for an unknown code', async () => {
  const t = await drawTest(<FocusRoot><Text>at <CountryFlag code="sg">Singapore</CountryFlag>;</Text><Text><CountryFlag code="x1">Nowhere</CountryFlag></Text></FocusRoot>, { width: 40, height: 3 });
  const f = await t.settle();
  expect(f).toContain('at SG Singapore;');
  expect(f).toContain('Nowhere');
  expect(f).not.toContain('X1');
  expect(f).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]/u);
  t.renderer.destroy();
});
