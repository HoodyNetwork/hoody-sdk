// Home in a terminal for an account with an expired old server and a live paid plan (no computer yet): the plan's
// server takes a computer, so Home shows its empty view with Get a computer, never "Your server has expired".
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const flat = (frame: string): string => frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1).replace(/[│┌┐└┘─█▀▄]/g, ' ').trim()).join(' ').replace(/\s+/g, ' ');
// The setup panel and the empty view show in the All-realms view: the fixture opens on one realm.
const allRealms = async (): Promise<void> => {
  const { switchTo } = (await import('../../core/realm')) as { switchTo(t: string): Promise<boolean> };
  expect(await switchTo('all')).toBe(true);
};

test('120x40: an expired old server and a live paid plan: the empty view with Get a computer', async () => {
  s = await renderPage({ page: 'home', fx: 'expiredPaid', cols: 120, rows: 40, afterBoot: allRealms });
  const text = flat(await s.settle());
  expect(text, s.frame).toContain(strings['empty.titleAll']);
  expect(text, s.frame).not.toContain(strings['setup.expired.title']);
  expect(text, s.frame).toContain(strings['action.getComputer']);
  expect(text, s.frame).toContain(strings['empty.bodyAll']);
  expect(s.failures).toEqual([]);
}, 240_000);

test('control: the expired old server with no plan keeps "Your server has expired"', async () => {
  s = await renderPage({ page: 'home', fx: 'expired', cols: 120, rows: 40, afterBoot: allRealms });
  const text = flat(await s.settle());
  expect(text, s.frame).toContain(strings['setup.expired.title']);
}, 240_000);
