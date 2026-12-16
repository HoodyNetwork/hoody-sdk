// A terminal draws a StatusPill the same with or without `wrap` (it wraps a pill's words to the line anyway).
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, Box } from '../../term/prim';
import { StatusPill } from './Display';

async function frame(wrap: boolean | undefined): Promise<string> {
  const t = await drawTest(<FocusRoot><Box dir="column" width={40}><StatusPill tone="ok" dot {...(wrap === undefined ? {} : { wrap })}>Sent from a verified address with a long text</StatusPill></Box></FocusRoot>, { width: 40, height: 6 });
  try { return await t.settle(); } finally { t.renderer.destroy(); }
}

test('the same frame with wrap, wrap=false and no wrap', async () => {
  const plain = await frame(undefined);
  expect(await frame(true)).toBe(plain);
  expect(await frame(false)).toBe(plain);
  expect(plain).toContain('Sent from a verified');
});
