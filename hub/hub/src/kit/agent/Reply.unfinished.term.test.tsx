// The terminal reply's rule, as the web's: a reply still being written draws its fenced code with no Copy; a finished one keeps it.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { Prose } from './Reply';

const MD = 'Run this:\n\n```sh\nnpm test\n```\n';

async function frame(unfinished: boolean): Promise<string> {
  const t = await drawTest(<FocusRoot><Box width={60}><Prose text={MD} unfinished={unfinished} /></Box></FocusRoot>, { width: 60, height: 12 });
  const f = await t.settle();
  t.renderer.destroy();
  return f;
}

test('a finished reply: its code block has Copy', async () => {
  const f = await frame(false);
  expect(f).toContain('npm test');
  expect(f).toMatch(/copy/i);
});

test('an unfinished reply: its code block draws with no Copy', async () => {
  const f = await frame(true);
  expect(f).toContain('npm test');
  expect(f).not.toMatch(/copy/i);
});
