// The message box shrinks and grows in one step (marked text replaced, cut, undone, spoken): a chat at its end stays at its
// end, and one that is read further up stays where it is. In the AI chat and in Ask.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, hubUrl } from '@app/e2e';
import { chatLink } from './links';

const lines = (n: number) => Array.from({ length: n }, (_, i) => `Line ${i + 1} of the text`).join('\n');
const box = (page: Page) => page.locator('textarea').filter({ visible: true }).last();

/** Marks what scrolls the chat, so every step asks the same box. */
async function mark(page: Page, log: string) {
  await expect.poll(() => page.evaluate((sel) => {
    let el = [...document.querySelectorAll<HTMLElement>(sel)].filter((x) => x.checkVisibility()).at(-1) ?? null;
    while (el && !(el.scrollHeight > el.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    if (!el) return false;
    el.dataset.testScroller = '';
    return true;
  }, log), { timeout: 30_000 }).toBe(true);
}
const place = (page: Page) => page.evaluate(() => {
  const el = document.querySelector('[data-test-scroller]')!;
  return { top: Math.round(el.scrollTop), below: Math.round(el.scrollHeight - el.scrollTop - el.clientHeight) };
});

const CHATS: Record<string, { log: string; open: (page: Page) => Promise<void> }> = {
  'the AI chat': {
    log: '[role="log"]',
    open: (page) => gotoHub(page, chatLink({ computer: 'atlas.00a1', realm: 'f1f1f1f1f1f1f1f1f1f1f1f1', sid: 's-old' })),
  },
  Ask: {
    log: '[role="log"]',
    open: async (page) => {
      await page.goto(hubUrl('/home').replace('/?', '/?ask=1&'));
      await page.locator('#hub-main').waitFor();
      await page.keyboard.press('Control+j');
      await box(page).fill(lines(30));
      await box(page).press('Enter');
      await expect(box(page)).toHaveValue('');
    },
  },
};

for (const [name, chat] of Object.entries(CHATS))
  test(`${name}: its place stays while the message box changes its height`, async ({ page, context }) => {
    test.setTimeout(150_000);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 1440, height: 760 });
    await chat.open(page);
    await expect(box(page)).toBeVisible({ timeout: 30_000 });
    await mark(page, chat.log);
    const put = (s: string) => page.evaluate((x) => navigator.clipboard.writeText(x), s);
    const steps: [string, () => Promise<void>][] = [
      ['five lines pasted', async () => { await put(lines(5)); await page.keyboard.press('ControlOrMeta+v'); }],
      ['eight others pasted over them', async () => { await put(lines(8)); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('ControlOrMeta+v'); }],
      ['undone', () => page.keyboard.press('ControlOrMeta+z')],
      ['spoken over the marked text', async () => { await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(lines(7)); }],
      ['cut', async () => { await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('ControlOrMeta+x'); }],
      ['put back', () => page.keyboard.press('ControlOrMeta+v')],
    ];
    const wrong: string[] = [];
    await box(page).click();
    // Where the chat rests at its end (a chat may keep a little room under its last row).
    await expect.poll(async () => (await place(page)).below, { timeout: 30_000 }).toBeLessThan(48);
    await page.waitForTimeout(1000);
    const rest = (await place(page)).below;
    for (const [what, step] of steps) {
      await step();
      await page.waitForTimeout(500);
      const { below } = await place(page);
      if (Math.abs(below - rest) > 2) wrong.push(`${what}: ${below} px below the end, not ${rest}`);
    }
    expect(wrong, 'a chat at its end').toEqual([]);
    // Somebody reads further up, by more than the box can shrink.
    await page.locator('[data-test-scroller]').hover({ position: { x: 60, y: 40 } });
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(700);
    const read = await place(page);
    expect(read.below).toBeGreaterThan(rest + 200);
    await box(page).focus();
    for (const [what, step] of steps.slice(1)) {
      await step();
      await page.waitForTimeout(500);
      const { top } = await place(page);
      if (Math.abs(top - read.top) > 1) wrong.push(`${what}: moved by ${top - read.top} px`);
    }
    expect(wrong, 'a chat read further up').toEqual([]);
  });

test('a long AI chat at its end stays there when the window gets narrower and wider', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await CHATS['the AI chat']!.open(page);
  await expect(box(page)).toBeVisible({ timeout: 30_000 });
  await mark(page, '[role="log"]');
  // More than the ten newest rows, so older ones are left undrawn; long enough to wrap anew at every width.
  for (let i = 0; i < 12; i++) {
    await box(page).fill(`Question ${i + 1}: ${'how is the nightly backup of the photos and the projects doing? '.repeat(12)}`);
    // Send waits while the turn before is still being filed.
    await expect(async () => { await box(page).press('Enter'); await expect(box(page)).toHaveValue('', { timeout: 700 }); }).toPass({ timeout: 20_000 });
  }
  await page.evaluate(() => { const el = document.querySelector('[data-test-scroller]')!; el.scrollTop = el.scrollHeight; });
  await expect.poll(() => page.locator('[data-distant]').count()).toBeGreaterThan(0);
  const wrong: string[] = [];
  for (const width of [900, 1440, 1100, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(700);
    const { below } = await place(page);
    if (below > 2) wrong.push(`${width} wide: ${below} px below the end`);
  }
  expect(wrong).toEqual([]);
});
