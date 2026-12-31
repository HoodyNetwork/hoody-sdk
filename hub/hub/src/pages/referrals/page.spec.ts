// Playwright: the Referrals page on fixtures: the sidebar's Account group leads here after Billing,
// Copy link copies the API's link, Row 1 puts Referral credit beside Your referral link (stacked on phone),
// custom codes sit in SettingRows with a ⋯ menu for Retire…, large balances stay whole inside
// their card, and a phone stacks every section with no sideways scroll. The cross-page tests need the whole
// Hub (HUB_PAGE unset or '*'); a referrals-only server skips them.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import { answerLines } from '../../kit/layouts/faq.testing';
import strings from './strings.en.json';

const ONLY = process.env.HUB_PAGE === 'referrals';
const LINK = 'https://api.hoody.com/auth/signup?ref=k7m2q9xa';
const LINK_CUSTOM = 'https://api.hoody.com/auth/signup?ref=maya-builds';
type Box = { x: number; y: number; width: number; height: number };

/** Row 1's two cells: Referral credit (#referral-credit) and Your referral link (#referral-link). */
const rowOne = (page: Page) =>
  page.evaluate(() => {
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    };
    const credit = document.getElementById('referral-credit')!.parentElement!;
    const links = document.getElementById('referral-link')!.parentElement!;
    return { credit: box(credit), links: box(links) };
  });

test.describe('wide', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a member sees credit, links, codes and levels side by side; Copy puts the link on the clipboard', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await gotoHub(page, '/referrals');
    await expect(page.getByText(LINK)).toBeVisible();
    await expect(page.getByRole('heading', { name: strings['credit.title'], exact: true })).toBeVisible();
    const levels = page.locator('#referral-levels');
    await expect(levels.getByText('5%')).toBeVisible();
    await expect(levels.getByText(strings['path.now'])).toBeVisible();
    // Row 1 at 1440: Your referral link first, then Referral credit, tops level.
    const { credit, links } = await rowOne(page);
    expect(credit.x).toBeGreaterThanOrEqual(links.x + links.width);
    expect(Math.abs(credit.y - links.y)).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: strings['link.copyMain'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);
    await noSideScroll(page);
  });

  test('custom code row shows the code, address, Copy icon and ⋯ menu for Retire…', async ({ page }) => {
    await gotoHub(page, '/referrals');
    const row = page.locator('[data-code="maya-builds"]');
    await expect(row).toBeVisible();
    await expect(row.getByText(LINK_CUSTOM)).toBeVisible();
    await expect(row.getByRole('button', { name: 'Copy the maya-builds link' })).toBeVisible();
    await row.getByRole('button', { name: strings['code.actions'].replace('{{code}}', 'maya-builds') }).click();
    await page.getByRole('menuitem', { name: new RegExp(strings['release.action']) }).click();
    await expect(page.getByRole('alertdialog', { name: 'Retire maya-builds?' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await noSideScroll(page);
  });

  test('the sidebar lists Referrals right after the billing page and opens the page', async ({ page }) => {
    test.skip(ONLY, 'needs the whole Hub');
    // Two whole pages load (Home, then Referrals): more than the default 30 s on a loaded host.
    test.setTimeout(90_000);
    await gotoHub(page, '/home');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    const links = await nav
      .getByRole('link')
      .evaluateAll((els) => els.map((el) => ({ href: el.getAttribute('href') ?? '', name: (el.textContent ?? '').trim() })));
    // The billing page by its address, not its words: its label ("Plans & Billing") is that page's own string.
    const at = links.findIndex((l) => /(^|#)\/billing([?#]|$)/.test(l.href));
    expect(at, `the sidebar links the billing page (${links.map((l) => l.href).join(' ')})`).toBeGreaterThanOrEqual(0);
    expect(links[at + 1]?.name).toBe(strings.nav);
    await nav.getByRole('link', { name: strings.nav, exact: true }).click();
    await expect(page).toHaveURL(/#\/referrals$/);
    await expect(page.getByText(LINK)).toBeVisible();
  });

  test('Account > Elsewhere has a Referrals row that opens the page', async ({ page }) => {
    test.skip(ONLY, 'needs the whole Hub');
    await gotoHub(page, '/account');
    await page.getByRole('button', { name: 'Referrals', exact: true }).click();
    await expect(page).toHaveURL(/#\/referrals$/);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the sections stack and nothing scrolls sideways', async ({ page }) => {
    await gotoHub(page, '/referrals');
    await expect(page.getByText(LINK)).toBeVisible();
    await expect(page.getByRole('heading', { name: strings['credit.title'], exact: true })).toBeVisible();
    const { credit, links } = await rowOne(page);
    expect(Math.abs(credit.x - links.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(credit.width - links.width)).toBeLessThanOrEqual(1);
    expect(credit.y).toBeGreaterThanOrEqual(links.y + links.height);
    await noSideScroll(page);
  });

  // The whole address stays readable on a phone. It wraps; nothing between the address and its
  // row clips it (no ellipsis, no hidden overflow), and its box stays inside the screen.
  test('each signup address shows in full, wrapped, never cut', async ({ page }) => {
    await gotoHub(page, '/referrals');
    for (const url of [LINK, LINK_CUSTOM]) {
      const a = page.getByRole('link', { name: new RegExp(url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
      await expect(a).toBeVisible();
      expect(await a.innerText()).toBe(url);
      const cut = await a.evaluate((el) => {
        const out: string[] = [];
        for (let n: Element | null = el; n && n.tagName !== 'SECTION'; n = n.parentElement) {
          const cs = getComputedStyle(n);
          if (n.scrollWidth > n.clientWidth + 1 && cs.overflowX !== 'visible') out.push(`${n.tagName} clips ${n.scrollWidth}>${n.clientWidth}`);
          if (cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap') out.push(`${n.tagName} ellipsis`);
        }
        const r = el.getBoundingClientRect();
        if (r.right > document.documentElement.clientWidth) out.push(`right ${r.right}`);
        return out;
      });
      expect(cut).toEqual([]);
    }
  });

  // Two active of three, then Create fills the third slot; at the cap the counter updates and New code hides.
  test('at 2 of 3 active, Create fills the third slot and New code goes away', async ({ page }) => {
    await gotoHub(page, '/referrals', { state: 'walletTwoActive' });
    await page.getByRole('textbox', { name: strings['create.label'] }).fill('team-plans');
    await expect(page.getByText(strings['check.available'])).toBeVisible();
    await page.getByRole('button', { name: strings['create.action'], exact: true }).click();
    await expect(page.getByText('3 of 3 active', { exact: false })).toBeVisible();
    await expect(page.getByRole('textbox', { name: strings['create.label'] })).toHaveCount(0);
    await noSideScroll(page);
  });

  // A Retire is pressed far below the outcomes at the top of the page: once the confirm closes, the refusal or the
  // pending banner scrolls into view.
  for (const [state, words] of [['releaseNotRemovable', 'Only an active code of your own can be retired.'], ['releasePending', 'Retiring maya-builds may have gone through']] as const) {
    test(`${state}: the outcome of a Retire is on screen after the confirm closes`, async ({ page }) => {
      await gotoHub(page, '/referrals', { state });
      await page.getByRole('button', { name: strings['code.actions'].replace('{{code}}', 'maya-builds') }).click();
      await page.getByRole('menuitem', { name: new RegExp(strings['release.action']) }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Retire code' }).click();
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      await expect(page.getByText(words, { exact: false })).toBeInViewport();
    });
  }

  test('earning paused: the band, one Your codes card, no Copy, nothing scrolls sideways', async ({ page }) => {
    await gotoHub(page, '/referrals', { state: 'earningPaused' });
    await expect(page.getByText(strings['band.earningPaused'])).toBeVisible();
    await expect(page.getByRole('button', { name: /copy/i })).toHaveCount(0);
    await noSideScroll(page);
  });
});

// MONEY: at usdText's largest amounts (13 digits) every digit and every label of the credit card stays whole and inside
// the card, at both widths: the amounts wrap, never clip, and no label is squeezed out. The rows are the kit Ledger's:
// their amounts end on one edge. A Creator's Withdraw… opens an explainer dialog.
test.describe('credit', () => {
  test('the ledger amounts end on one edge, and a Creator opens the Withdraw explainer from the credit section', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, '/referrals', { state: 'creator' });
    const card = page.locator('#referral-credit');
    const ledger = card.locator(`dl[aria-label="${strings['credit.ledger']}"]`);
    await expect(ledger).toBeVisible();
    const ends = await ledger.locator('dt + dd').evaluateAll((cells) => cells.map((c) => Math.round(c.getBoundingClientRect().right)));
    expect(ends.length).toBeGreaterThanOrEqual(2);
    for (const x of ends) expect(Math.abs(x - ends[0]!)).toBeLessThanOrEqual(1);
    await card.getByRole('button', { name: strings['withdraw.action'], exact: true }).click();
    const dialog = page.getByRole('dialog', { name: strings['withdraw.title'], exact: true });
    await expect(dialog.getByText(strings['withdraw.creator'])).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  for (const width of [1440, 390]) {
    test(`${width}: the largest amounts and their labels are whole and inside the card`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      await gotoHub(page, '/referrals', { state: 'bigCredit' });
      const card = page.locator('#referral-credit');
      const amount = card.getByText('$9,999,999,999,999.99');
      await expect(amount).toBeVisible();
      const box = (await card.boundingBox())!;
      const label = card.getByText(strings['credit.available']);
      const held = card.locator(`dl[aria-label="${strings['credit.ledger']}"] dt`).filter({ hasText: strings['credit.pending'] });
      for (const el of [amount, card.getByText('$8,888,888,888,888.88'), label, held]) {
        await expect(el).toBeVisible();
        const a = (await el.boundingBox())!;
        expect(a.x).toBeGreaterThanOrEqual(box.x - 1);
        expect(a.x + a.width).toBeLessThanOrEqual(box.x + box.width + 1);
        // nothing clipped: neither the element nor the cell around it hides any of its content
        expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth + 1 && n.parentElement!.scrollWidth <= n.parentElement!.clientWidth + 1)).toBe(true);
      }
      await noSideScroll(page);
    });
  }
});

// The page's questions: a location naming one lands on it, and Join's link peeks at the share's
// answer without leaving the confirm, at both widths.
test.describe('questions', () => {
  test.describe.configure({ timeout: 90_000 });
  for (const width of [1440, 390]) {
    test(`${width}: a location naming the hold question opens it, focused, and nothing scrolls sideways`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      await gotoHub(page, '/referrals#faq-hold');
      const q = page.locator('#faq-hold button[aria-expanded]');
      await expect(q).toHaveAttribute('aria-expanded', 'true');
      await expect(q).toBeFocused();
      await expect(page.locator('#faq-hold').getByText('What you owe is taken from it first.')).toBeVisible();
      await noSideScroll(page);
      await page.screenshot({ animations: 'disabled', path: info.outputPath('faq-hold.png') });
    });

    test(`${width}: Join's "See how credit works" shows the share's answer and Escape keeps the confirm open`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      await gotoHub(page, '/referrals', { state: 'canJoin' });
      await page.getByRole('button', { name: strings['join.action'] }).click();
      const dialog = page.getByRole('alertdialog');
      await expect(dialog.getByText(strings['join.creditOnly'])).toBeVisible();
      const link = dialog.getByRole('link', { name: strings['join.how'] });
      await link.click();
      for (const line of answerLines(strings['faq.rate.a'])) await expect(page.getByRole('dialog').getByText(line)).toBeVisible();
      await page.screenshot({ animations: 'disabled', path: info.outputPath('join-peek.png') });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await expect(link).toBeFocused();
    });
  }
});
