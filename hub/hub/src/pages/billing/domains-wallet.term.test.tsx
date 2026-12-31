// The wallet pays domains and servers. What the terminal's list says is still needed before a server's renewal counts a
// domain that is paid first, although the list names servers only.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let session: PageSession | null = null;
afterEach(() => {
  session?.close();
  session = null;
});

const flat = (frame: string): string => frame.replace(/[\s│┃|]+/g, ' ');
const open = async (fx: string): Promise<string> => {
  session = await renderPage({ page: 'billing', path: '/billing?view=wallet', fx, cols: 160, rows: 60 });
  return flat(await session.settle());
};

test('a domain paid before the server is part of what the wallet still needs', async () => {
  const said = await open('wallet-domain-first');
  expect(said).toContain('Tokyo Workshop');
  // $16.99 for the domain and $35.00 for the server, from $45.00. The sentence wraps in its cell after "this".
  expect(said).toContain('Add $6.99 before this');
  expect(said).not.toContain('ada.dev');
  expect(session!.failures).toEqual([]);
}, 180_000);

test('a wallet that pays for the server and has no domain to pay asks for nothing', async () => {
  const said = await open('wallet-renew-on');
  expect(said).toContain('Tokyo Workshop');
  expect(said).not.toContain('before this');
  expect(session!.failures).toEqual([]);
}, 180_000);
