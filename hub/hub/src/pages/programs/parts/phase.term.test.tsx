// What a kept Docker image is said to do while it has no container yet, in the terminal.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { DOWNLOADING, errorLogs } from '../fixtures';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; errorLogs.clear(); });

/** Its state stands beside its name, on 80 columns in the line below. */
const STATE = /postgres[^\n]*(\n[^\n]*)?Running/;

/** Draws until the program's own line (its name and its state) says this. The next look at the log comes after four real seconds. */
async function until(word: RegExp): Promise<string> {
  let f = await s!.settle();
  for (let i = 0; i < 150 &&!word.test(f); i++) { await new Promise((r) => { setTimeout(r, 100); }); f = await s!.releaseHeld(); }
  return f;
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: Downloading while its image downloads, then Running`, async () => {
    s = await renderPage({ page: 'programs', path: '/programs?sel=prog%3A50', fx: 'docker-downloading', cols, rows });
    expect(await until(/Downloading/)).toMatch(/Downloading/);
    errorLogs.set('50', `${DOWNLOADING}Status: Downloaded newer image for postgres:17\n`);
    const f = await until(STATE);
    expect(f).toMatch(STATE);
    expect(f).not.toMatch(/Downloading/);
  }, 240_000);
}
