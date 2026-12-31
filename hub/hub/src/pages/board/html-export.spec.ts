import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { gotoHub, hubUrl } from '@app/e2e';
import strings from './strings.en.json';

const policies = {
  network: 'frame-ancestors *',
  networkAndFiles: 'frame-ancestors * file:',
};

test('the Board download obeys the program’s framing policy from disk, a web address and a web blob', async ({ page }, info) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(12_000);
  let policy = policies.network;
  let exported = '';
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (req.url === '/program') {
      res.setHeader('Content-Security-Policy', policy);
      res.end('<!doctype html><h1>Sample program</h1>');
    } else if (req.url === '/export') {
      res.end(exported);
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a loopback HTTP server');
    const origin = `http://127.0.0.1:${address.port}`;
    const hub = new URL(hubUrl('/board')).origin;
    await page.context().route('**/*', (route) => {
      const url = new URL(route.request().url());
      return url.origin === origin || url.origin === hub || url.protocol === 'file:' ? route.continue() : route.abort();
    });
    const tileName = 'Sample program';
    await gotoHub(page, '/board');
    await page.getByRole('button', { name: strings['board.addProgram'], exact: true }).first().click(); // reason: the empty Board also exposes the add action in its toolbar
    await page.getByRole('row', { name: /^atlas/ }).click();
    await page.getByRole('button', { name: 'Addresses', exact: true }).click();
    await page.getByRole('row', { name: /^Web address/ }).click();
    await page.getByRole('textbox', { name: strings['picker.urlLabel'], exact: true }).fill(origin + '/program');
    await page.getByRole('textbox', { name: strings['picker.nameLabel'], exact: true }).fill(tileName);
    await page.getByRole('button', { name: strings['picker.add'], exact: true }).click();
    await page.getByRole('button', { name: strings.boards, exact: true }).click();
    await page.getByRole('menuitem', { name: new RegExp(strings['board.html']) }).click();
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: strings['html.download'], exact: true }).click();
    const download = await downloadEvent;
    const disk = info.outputPath(download.suggestedFilename());
    await download.saveAs(disk);
    exported = await readFile(disk, 'utf8');

    const frame = page.frameLocator('iframe[title="Sample program"]');
    const loaded = frame.getByRole('heading', { name: tileName });
    const file = pathToFileURL(disk).href;

    const blocked = page.waitForEvent('console', {
      predicate: (msg) => msg.type() === 'error' && msg.text().includes(`"${policies.network}"`),
    });
    await page.goto(file);
    await blocked;
    await expect(loaded).toHaveCount(0);
    await expect(page.getByRole('link', { name: strings['tile.openNew'] })).toHaveAttribute('href', origin + '/program');
    await expect(page.getByText(strings['html.frameHelp'])).toBeVisible();
    await page.screenshot({ path: info.outputPath('disk-blocked.png') });

    const openWebCopies = async () => {
      await page.goto(origin + '/export');
      await expect(loaded).toBeVisible();
      const blob = await page.evaluate((text) => URL.createObjectURL(new Blob([text], { type: 'text/html' })), exported);
      await page.goto(blob);
      await expect(loaded).toBeVisible();
    };
    await openWebCopies();

    policy = policies.networkAndFiles;
    await page.goto(file);
    await expect(loaded).toBeVisible();
    await page.screenshot({ path: info.outputPath('disk-loaded.png') });
    await openWebCopies();

    await page.goto(file);
    const opaque = await page.evaluate((text) => URL.createObjectURL(new Blob([text], { type: 'text/html' })), exported);
    // Chromium gives a blob created by a file an opaque origin. The Hub's download opens as a file instead.
    await page.goto(opaque, { waitUntil: 'networkidle' });
    expect(new URL(opaque).origin).toBe('null');
    await expect(loaded).toHaveCount(0);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
