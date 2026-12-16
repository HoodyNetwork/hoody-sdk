// In the terminal too, ExtLink showHost draws a masked address with its host (`https://<host>/••••`) and names the
// button with it; an address whose host is the secret part shows only the scheme and bullets.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { ExtLink } from './Link';

const ID = '0123456789abcdef01234567';
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);

test('a masked address with its id outside the host shows the host', async () => {
  t = await drawTest(<FocusRoot><ExtLink url={`https://shop.example.test/track/${ID}`} showHost /></FocusRoot>, { width: 60, height: 4 });
  await t.settle();
  expect(t.captureCharFrame()).toContain('https://shop.example.test/••••');
  expect(t.captureCharFrame()).not.toContain(ID);
  expect(getByRole(tree(), 'button', { name: /shop\.example\.test/ })).toBeTruthy();
});

test('a host that is the secret part stays scheme and bullets', async () => {
  t = await drawTest(<FocusRoot><ExtLink url={`https://${ID}.apps.example.test/x`} showHost /></FocusRoot>, { width: 60, height: 4 });
  await t.settle();
  expect(t.captureCharFrame()).toContain('https://••••');
  expect(t.captureCharFrame()).not.toContain('apps.example.test');
});
