import { expect, test, type Page } from '@playwright/test';
import { gotoHub, hubUrl } from '@app/e2e';
import strings from './strings.en.json';
import options from './options/strings.en.json';

async function mockBrowser(page: Page) {
  const hub = new URL(hubUrl('/board')).origin;
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === hub) return route.continue();
    if (!route.request().isNavigationRequest() || !/-browser-\d+\./.test(url.hostname)) return route.abort();
    const status = url.searchParams.get('view') !== 'display';
    const responsive = !status && url.searchParams.get('noViewport') === 'true';
    const pageSize = responsive ? 'width:100%;height:100%' : 'width:min(100%, calc((100vh - 32px) * 16 / 9));height:min(100%, 56.25vw)';
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><style>
      body{margin:0;display:grid;grid-template-rows:1fr auto;height:100vh}
      main{display:grid;place-items:center;min-height:0;background:#17191d}
      article{${pageSize};background:#f8f6f2;color:#283043}
      nav{height:32px}
      </style><main><article>Browser page</article></main>${status ? '<nav><button>Fit</button><button>Viewport</button></nav>' : ''}`,
    });
  });
}

async function expectResponsiveBrowser(page: Page, session: number) {
  const browser = page.locator(`iframe[title="browser-${session} on atlas"]`);
  const frame = browser.contentFrame();
  await expect(browser).toHaveAttribute('src', /[?&]view=display(?:&|$)/);
  const viewport = frame.getByRole('main');
  const content = viewport.getByRole('article');
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await expect(content).toBeVisible();
    await expect.poll(async () => {
      const [outer, inner] = await Promise.all([viewport.boundingBox(), content.boundingBox()]);
      return outer && inner ? Math.max(Math.abs(outer.width - inner.width), Math.abs(outer.height - inner.height)) : Infinity;
    }).toBeLessThanOrEqual(1);
  }
}

async function openPicker(page: Page) {
  await gotoHub(page, '/board');
  await page.getByRole('button', { name: strings['board.addProgram'], exact: true }).first().click(); // reason: the empty slot and Board toolbar offer the same action
  await page.getByRole('row', { name: /^atlas/ }).click();
  await page.getByRole('row', { name: /^Browser,/ }).click();
}

test('a stopped browser selected in the picker opens with a responsive viewport', async ({ page }) => {
  await mockBrowser(page);
  await openPicker(page);
  await page.getByRole('row', { name: /^browser-1/ }).click();
  await expectResponsiveBrowser(page, 1);
  await page.getByRole('button', { name: 'Tile menu' }).click();
  await page.getByRole('menuitem', { name: strings['tile.browserControls'] }).click();
  const browser = page.locator('iframe[title="browser-1 on atlas"]').contentFrame();
  await expect(browser.getByRole('button', { name: 'Fit' })).toBeVisible();
  await expect(browser.getByRole('button', { name: 'Viewport' })).toBeVisible();
  await page.getByRole('button', { name: 'Tile menu' }).click();
  await page.getByRole('menuitem', { name: strings['tile.browserFull'] }).click();
  await expect(browser.getByRole('button', { name: 'Fit' })).toHaveCount(0);
});

test('a browser started with options fits and keeps the controls', async ({ page }) => {
  await mockBrowser(page);
  await openPicker(page);
  await page.getByRole('row', { name: new RegExp(strings['picker.newBrowser']) }).click();
  const start = page.getByRole('button', { name: /^Start browser-\d+$/ });
  const label = await start.textContent();
  const session = Number(label?.match(/browser-(\d+)/)?.[1]);
  expect(session).toBeGreaterThan(0);
  await start.click();
  await expectResponsiveBrowser(page, session);
});

test('both Recent shortcuts open the full browser display', async ({ page }) => {
  await mockBrowser(page);
  await openPicker(page);
  await page.getByRole('row', { name: /^browser-1/ }).click();
  await expectResponsiveBrowser(page, 1);
  await page.setViewportSize({ width: 1440, height: 900 });
  const close = async () => {
    await page.getByRole('button', { name: 'Tile menu' }).click();
    await page.getByRole('menuitem', { name: strings['tile.close'] }).click();
  };
  await close();
  await page.getByRole('group', { name: strings['empty.recent'] }).getByRole('button', { name: /browser-1/i }).click();
  await expectResponsiveBrowser(page, 1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await close();
  await page.getByRole('button', { name: strings['board.addProgram'], exact: true }).first().click(); // reason: the empty slot and Board toolbar offer the same action
  await page.getByRole('row', { name: /^browser-1/ }).click();
  await expectResponsiveBrowser(page, 1);
});

test('a program link and Reset open the full responsive display', async ({ page }) => {
  await mockBrowser(page);
  await gotoHub(page, '/board/open/atlas.00a1/browser-1');
  const setView = async (reset: boolean) => {
    await page.getByRole('button', { name: 'Tile menu' }).click();
    await page.getByRole('menuitem', { name: strings['tile.options'] }).click();
    const drawer = page.getByRole('dialog', { name: 'Options for browser-1' });
    if (reset) await drawer.getByRole('button', { name: options['panel.resetAll'] }).click();
    else await drawer.getByRole('radio', { name: options['browser.view.status'] }).click();
    await drawer.getByRole('button', { name: options['panel.save'], exact: true }).click();
  };
  await expectResponsiveBrowser(page, 1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await setView(false);
  await expect(page.locator('iframe[title="browser-1 on atlas"]').contentFrame().getByRole('button', { name: 'Fit' })).toBeVisible();
  await setView(true);
  await expectResponsiveBrowser(page, 1);
});
