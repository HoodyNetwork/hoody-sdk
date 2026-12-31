// "download hub" and "sdk" in the terminal's search: a terminal saves no file, so each hands its address to the browser.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function opened(typed: string): Promise<string[]> {
  const out: string[] = [];
  s = await renderPage({ page: 'schedules', cols: 120, rows: 40, webOrigin: 'https://hub.example', openExternal: (url) => { out.push(url); } });
  await s.keys.press('k', { ctrl: true });
  await s.settle();
  for (const c of typed) await s.keys.press(c);
  await s.settle();
  await s.keys.press('return');
  await s.settle();
  return out;
}

test('"download hub" opens the one-file Hub of the web Hub\'s own site', async () => {
  expect(await opened('download hub')).toEqual(['https://hub.example/auth/hoody-hub.html']);
}, 240_000);

test('"sdk" opens the public repository', async () => {
  expect(await opened('sdk')).toEqual(['https://github.com/HoodyNetwork/hoody-sdk']);
}, 240_000);
