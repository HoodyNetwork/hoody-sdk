// The registration agreement in the terminal, buying a domain and making someone else its legal owner: where the read
// names its address, a button of its own under the box opens it (a box takes every press on its line, so a link in its
// words could be reached by no key). Where none is named: the sentence alone.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const flat = (frame: string): string => frame.replace(/\s+/g, ' ');
const PLACES = [
  ['buying a domain', '/domains/new?quote=ada-studio.com', 'I accept the domain registration agreement'],
  ['a new legal owner', '/domains/ada.dev?owner=change', 'The new owner accepts the domain registration'],
] as const;

for (const [what, path, sentence] of PLACES) {
  test(`${what}, with an address: a button of its own opens the agreement`, async () => {
    s = await renderPage({ page: 'domains', fx: 'agreement', path, cols: 120, rows: 120 });
    const frame = flat(await s.settle());
    expect(frame).toContain(sentence);
    expect(frame).toContain(strings['agreement.open']);
  }, 180_000);

  test(`${what}, without an address: the sentence alone`, async () => {
    s = await renderPage({ page: 'domains', path, cols: 120, rows: 120 });
    const frame = flat(await s.settle());
    expect(frame).toContain(sentence);
    expect(frame).not.toContain(strings['agreement.open']);
  }, 180_000);
}
