// What a person types to get to the chats: "new chat" led to Notifications ("What you get notified about") and "chats" to
// the AI settings, because no page had a command of that name. Both words now find the chats first.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import addressStrings from '../../pages/domains/addresses/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The first result under "BEST MATCHES", without its mark and keys. */
async function firstFor(typed: string, fx?: string): Promise<string> {
  s = await renderPage({ page: fx ? 'account' : 'home', ...(fx ? { fx } : {}), cols: 120, rows: 40 });
  await s.keys.press('k', { ctrl: true });
  await s.settle();
  for (const c of typed) await s.keys.press(c);
  const rows = (await s.settle()).split('\n');
  const at = rows.findIndex((l) => l.includes('BEST MATCHES'));
  expect(at, s.frame).toBeGreaterThan(-1);
  return rows[at + 1]!.replace(/^.*▌\s*/, '').split(/\s{2,}/)[0]!;
}

/** Waits up to some seconds of real time until the words stand on the screen: what a page reads first may come late. */
async function shows(words: string): Promise<void> {
  for (let i = 0; i < 60 && !s!.frame.includes(words); i++) { await new Promise((r) => setTimeout(r, 100)); await s!.settle(); }
  expect(s!.frame).toContain(words);
}

test('"new chat" finds New chat first', async () => {
  expect(await firstFor('new chat')).toBe('New chat');
}, 240_000);

test('"chats" finds the list of chats first, not a setting about them', async () => {
  expect(await firstFor('chats')).toBe('Chats');
}, 240_000);

test('"new computer" finds the form first', async () => {
  expect(await firstFor('new computer')).toBe('New computer');
  await s!.keys.press('enter');
  await s!.settle();
  expect(s!.frame).not.toContain('What you get notified about');
  expect(s!.frame).toContain('New computer');
}, 240_000);

test('"terminal" offers opening the terminal of the computer in use first, then the SSH key', async () => {
  expect(await firstFor('terminal')).toBe('Open terminal');
  const rows = s!.frame.split('\n');
  const at = rows.findIndex((l) => l.includes('BEST MATCHES'));
  expect(rows[at + 1]).toContain('atlas');
  expect(rows.slice(at + 2, at + 6).join('\n')).toMatch(/SSH key/);
}, 240_000);

test('"terminal", then Enter, hands the terminal\'s address on', async () => {
  const opened: string[] = [];
  s = await renderPage({ page: 'home', cols: 120, rows: 40, openExternal: (u) => { opened.push(u); } });
  await s.keys.press('k', { ctrl: true });
  await s.settle();
  for (const c of 'terminal') await s.keys.press(c);
  await s.settle();
  await s.keys.press('enter');
  await s.settle();
  expect(opened).toHaveLength(1);
  expect(opened[0]).toContain('-terminal-1.');
}, 240_000);

test('"new computer" with an access key says to sign in, and leads to Account', async () => {
  expect(await firstFor('new computer', 'access-key')).toBe('New computer');
  expect(s!.frame).toContain('Sign in to your account to create a computer');
  await s!.keys.press('enter');
  await s!.settle();
  expect(s!.frame).toContain('Signed in with an access key');
}, 240_000);

test('"new folder" opens its form in Files', async () => {
  expect(await firstFor('new folder')).toBe('New folder');
  await s!.keys.press('enter');
  await shows('Full path /home/user/');
  // Closed, it stays closed, and the list stands there.
  await s!.keys.press('escape');
  await s!.settle();
  expect(s!.frame).not.toContain('Full path /home/user/');
  expect(s!.frame).toContain('Files');
}, 240_000);

test('New address opens the form of a free address, not just the list', async () => {
  s = await renderPage({ page: 'domains', fx: 'addresses', path: '/domains?add=1', cols: 120, rows: 40 });
  await shows(addressStrings['new.title']);
}, 240_000);

test('"servers" finds the page Servers first, not a notice about them', async () => {
  expect(await firstFor('servers')).toBe('Servers');
}, 240_000);
