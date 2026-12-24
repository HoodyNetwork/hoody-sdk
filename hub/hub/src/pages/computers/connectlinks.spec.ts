// Playwright: Computer › Connect with every program link (two lists, thirteen rows: the ten programs with a page of
// computers/links.ts KIT_PROGRAMS but Workspaces, which is reached from its own page and never offered as a link of one
// computer, and the three used from code) and the SSH section at
// 1440, 1024 and a 390 px phone: no sideways scroll, and in every link row the name (or address) and the actions never
// overlap. Layout needs a real browser.
import { expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

for (const [width, touch] of [[1440, false], [1024, false], [390, true]] as const)
  test.describe(`${width} px${touch ? ' touch' : ''}`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch });
    test('every program row fits: no overlap, no sideways scroll', async ({ page }) => {
      await gotoHub(page, '/computers?sel=atlas.00a1&tab=connect');
      await page.locator('section#connect-ssh').getByRole('heading', { name: strings['ssh.gateway.title'] }).waitFor({ timeout: 20_000 });
      // The ones used from code are folded.
      await page.locator('section#connect-api').getByRole('button', { name: new RegExp(`^${strings['connect.api']}`) }).click();
      const lists = page.locator('section#connect-links ul, section#connect-api ul');
      await expect(lists).toHaveCount(2);
      await expect(lists.nth(0).locator(':scope > li')).toHaveCount(10);
      await expect(lists.nth(1).locator(':scope > li')).toHaveCount(3);
      await noSideScroll(page);
      const bad = await lists.evaluateAll((uls) => {
        const out: string[] = [];
        for (const ul of uls)
          for (const li of ul.querySelectorAll(':scope > li')) {
            const els = [...li.querySelectorAll('strong, bdi, button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
            for (let i = 0; i < els.length; i++)
              for (let j = i + 1; j < els.length; j++) {
                // An element inside another (the address's <bdi> in its own button) is one part, not an overlap.
                if (els[i]!.contains(els[j]!) || els[j]!.contains(els[i]!)) continue;
                const a = els[i]!.getBoundingClientRect(), b = els[j]!.getBoundingClientRect();
                const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                if (w > 1 && h > 1) out.push(`${li.textContent?.slice(0, 20)}: ${i}/${j}`);
              }
            const lr = li.getBoundingClientRect();
            for (const e of els) {
              const r = e.getBoundingClientRect();
              if (r.right > lr.right + 1 || r.left < lr.left - 1) out.push(`${li.textContent?.slice(0, 20)}: out of its row`);
            }
          }
        return out;
      });
      expect(bad).toEqual([]);
    });
  });
