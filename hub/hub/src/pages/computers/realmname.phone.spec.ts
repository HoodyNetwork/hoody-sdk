// Playwright: on a phone a long realm name ends in "…" inside the window, and what stands behind it stays in sight. The kit's text button
// doesn't shrink on a touch screen (Link.module.css); a realm's has to (`shrink`, Bits.tsx RealmButton). The sample realms have short names, so
// the long one is written into the drawn button.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const LONG = 'Customer project Northern Lights reports and analysis 2027';
const opens = strings['realm.open'].replace('{{realm}}', 'Personal').replace('{{name}}', 'atlas');

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

test('a long realm name in a computer\'s details stays in the window, and so does all that stands beside it', async ({ page }) => {
  await gotoHub(page, '/computers?sel=atlas.00a1');
  const chips = page.getByRole('button', { name: opens, exact: true });
  await chips.first().waitFor();
  for (const chip of await chips.all()) {
    const at = await chip.evaluate((el, long) => {
      const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let name = words.nextNode() as Text | null;
      while (name && name.data.trim() !== 'Personal') name = words.nextNode() as Text | null;
      if (!name) throw new Error('the button does not show the name');
      name.data = long;
      const box = el.getBoundingClientRect(), cut = name.parentElement!;
      const beside = [...el.parentElement!.children].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0);
      return {
        left: Math.min(...beside.map((r) => r.left)), right: Math.max(...beside.map((r) => r.right)), window: innerWidth,
        width: box.width, height: box.height, ends: getComputedStyle(cut).textOverflow, shortened: cut.scrollWidth > cut.clientWidth,
      };
    }, LONG);
    expect(at.left).toBeGreaterThanOrEqual(0);
    expect(at.right, 'the name and what stands behind it').toBeLessThanOrEqual(at.window);
    expect(at).toMatchObject({ ends: 'ellipsis', shortened: true });
    expect(at.width).toBeGreaterThanOrEqual(44);
    expect(at.height).toBeGreaterThanOrEqual(44);
  }
});
