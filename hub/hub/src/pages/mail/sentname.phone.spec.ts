// Playwright: on a phone the name over a sent reply ("me to …", the press that opens it) wraps when the address is long and stays in the
// window. The kit's text button doesn't shrink on a touch screen (Link.module.css); this one has to (`shrink`, parts/Reader.tsx).
// The sample's addresses are short, so the long one is written into the drawn button.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const LONG = strings['reader.meTo'].replace('{{who}}', 'northern-lights-reports-and-analysis@customer-projects.example.test');
const meTo = new RegExp(`^${strings['reader.meTo'].split('{{who}}')[0]}`);

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

test('a long address over a sent reply wraps inside the window', async ({ page }) => {
  await gotoHub(page, '/mail?sel=7b0000000000000000000001%2Ft0900', { state: 'conversations' });
  const press = page.getByRole('list', { name: strings['reader.thread'] }).getByRole('button', { name: meTo });
  await press.first().waitFor();
  const at = await press.first().evaluate((el, long) => {
    const name = el.querySelector('bdi')!;
    const before = name.getBoundingClientRect().height;
    name.textContent = long;
    const box = el.getBoundingClientRect(), words = name.getBoundingClientRect();
    return { left: box.left, right: Math.max(box.right, words.right), window: innerWidth, height: box.height, lines: words.height / before };
  }, LONG);
  expect(at.left).toBeGreaterThanOrEqual(0);
  expect(at.right, 'the whole name').toBeLessThanOrEqual(at.window);
  expect(at.lines, 'on more than one line').toBeGreaterThan(1.5);
  expect(at.height).toBeGreaterThanOrEqual(44);
});
