// Playwright: a button's words are drawn whole in Arabic, in every Style on offer. The label clips its overflow (one
// ellipsis), and the tails of Arabic letters reach past the words' own box, below, above and at the end: each label is
// photographed as it stands and once more with nothing clipped, and the two must be the same, pixel for pixel (a colour
// channel off by 24 of 255 or less counts as the same), at the two display scales customers have. A label that is cut on purpose (an ellipsis under a cap) is left out. The room the letters
// get moves nothing: a button is exactly as wide and as tall as without it, and a floating button that has shrunk to its
// glyph shows none of its words.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';
import { LOOKS } from '../../shell/looks';

const LABELS = 'header button:visible [data-btn-label], #hub-main :is(button, a):visible > [data-btn-label]';

/** Device pixels of `label` that differ between the page as it stands and the label with nothing clipped, and the first
 *  one's place in px from the label's own corner; empty when there is none. */
async function cutPixels(page: Page, label: Locator): Promise<string> {
  await label.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
  const b = (await label.boundingBox())!;
  const clip = { x: b.x - 3, y: b.y - 4, width: b.width + 6, height: b.height + 8 };
  const shot = async () => (await page.screenshot({ clip, animations: 'disabled', caret: 'hide', scale: 'device' })).toString('base64');
  const stands = await shot();
  await label.evaluate((el) => { (el as HTMLElement).style.overflow = 'visible'; });
  const free = await shot();
  await label.evaluate((el) => { (el as HTMLElement).style.overflow = ''; });
  return page.evaluate(async ([a, f]) => {
    const pixels = async (b64: string) => {
      const i = new Image();
      i.src = `data:image/png;base64,${b64}`;
      await i.decode();
      const c = document.createElement('canvas');
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      const x = c.getContext('2d')!;
      x.drawImage(i, 0, 0);
      return x.getImageData(0, 0, c.width, c.height);
    };
    const [{ data: m, width }, { data: n }] = [await pixels(a!), await pixels(f!)];
    const cut: number[] = [];
    for (let k = 0; k < m.length; k += 4) if (Math.max(Math.abs(m[k]! - n[k]!), Math.abs(m[k + 1]! - n[k + 1]!), Math.abs(m[k + 2]! - n[k + 2]!)) > 24) cut.push(k / 4);
    if (cut.length === 0) return '';
    const [x, y] = [(cut[0]! % width) / devicePixelRatio - 3, Math.floor(cut[0]! / width) / devicePixelRatio - 4];
    return `${cut.length} px, the first at ${x}, ${y}`;
  }, [stands, free]);
}

for (const scale of [1, 2] as const) {
  test.describe(`Arabic button labels at display scale ${scale}`, () => {
    test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: scale });

    for (const look of LOOKS) {
      test(`no letter of a button's words is cut (${look})`, async ({ page }) => {
        await page.addInitScript((l) => localStorage.setItem('hub_look_v1', l), look);
        const url = new URL(hubUrl('/billing?view=wallet'));
        url.searchParams.set('lang', 'ar');
        await page.goto(url.href);
        await page.locator('#hub-main').waitFor();
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await expect(page.locator('section[data-card="wallet"] [data-balance]')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const cut: string[] = [];
        let read = 0;
        for (const label of await page.locator(LABELS).all()) {
          const words = await label.evaluate((el) => (el.scrollWidth > el.clientWidth + 1 ? '' : (el.textContent ?? '').trim()));
          if (!/[\u0600-\u06ff]/.test(words)) continue; // reason: only Arabic words have these tails; one shortened by its ellipsis is cut on purpose
          read++;
          const lost = await cutPixels(page, label);
          if (lost) cut.push(`${words}: ${lost}`);
        }
        expect(read, 'Arabic labels read').toBeGreaterThan(3);
        expect(cut).toEqual([]);
      });
    }
  });
}

for (const touch of [false, true]) {
  test.describe(touch ? 'on touch' : 'with a mouse', () => {
    test.use({ hasTouch: touch, isMobile: touch });

    // On touch a button is at least --touch-min wide, and that floor sits on the label: a word of one letter meets it.
    test('the room for the tails moves nothing: a button is as wide and as tall as without it', async ({ page }) => {
      await page.goto(hubUrl('/_kit?tab=actions'));
      await page.locator('[data-gallery="button-marks"] button').first().waitFor(); // reason: any sample drawn means the tab is up
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(touch);
      const off = await page.locator('[data-gallery="button-marks"] button:has(> [data-btn-label])').evaluateAll((all) =>
        all.flatMap((b) => {
          const label = b.querySelector(':scope > [data-btn-label]') as HTMLElement;
          const own = label.innerHTML;
          return [own, 'i'].flatMap((words) => {
            label.innerHTML = words;
            const was = b.getBoundingClientRect();
            label.style.cssText = 'box-sizing:border-box;margin:0;padding:var(--label-pad) 0';
            const plain = b.getBoundingClientRect();
            label.style.cssText = '';
            label.innerHTML = own;
            return Math.abs(was.width - plain.width) > 0.01 || Math.abs(was.height - plain.height) > 0.01 ? [`${words}: ${was.width} x ${was.height}, plain ${plain.width} x ${plain.height}`] : [];
          });
        }),
      );
      expect(off).toEqual([]);
    });

    // Rows that each end in one button (kit/forms/SettingGroup.module.css): the buttons take the widest one's width, the words
    // stand at the start and the glyph at the end. A rule there that set the label's margin made the whole column a pixel wider.
    test('nor in setting rows: the column of buttons, its words and its glyphs stand where they stand without it', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(hubUrl('/account'));
      const buttons = page.locator('[data-setting-group] [data-sg-action] button:has(> [data-btn-label])');
      await expect(buttons.filter({ hasText: 'Change password' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const places = () =>
        buttons.evaluateAll((all) =>
          all.filter((b) => b.getClientRects().length > 0).map((b) => {
            const words = document.createRange();
            words.selectNodeContents(b.querySelector(':scope > [data-btn-label]')!);
            const glyph = b.querySelector(':scope > [data-btn-label] ~ *');
            const px = (r: DOMRect | undefined) => (r ? [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10) : []);
            return { name: b.textContent, button: px(b.getBoundingClientRect()), words: px(words.getBoundingClientRect()), glyph: px(glyph?.getBoundingClientRect()) };
          }),
        );
      const stands = await places();
      // Two buttons at one place across, as wide as each other, with words of two widths: a column that is shared.
      const shared = stands.filter((a) => stands.some((b) => b.button[0] === a.button[0] && b.button[2] === a.button[2] && Math.abs(b.words[2]! - a.words[2]!) > 4));
      expect(shared.length, 'buttons that take the width of a wider one').toBeGreaterThan(1);
      await page.addStyleTag({ content: '[data-btn-label] { box-sizing: border-box !important; margin: 0 !important; padding: var(--label-pad) 0 !important; }' });
      expect(await places()).toEqual(stands);
    });
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a floating button that has shrunk to its glyph shows no strip of its words', async ({ page }) => {
    await page.goto(hubUrl('/schedules'));
    const label = page.locator('[data-hub-fab] [data-btn-label]');
    await expect(label).toBeVisible();
    expect(await label.evaluate((el) => el.clientWidth)).toBeGreaterThan(20);
    const main = page.locator('#hub-main');
    await expect.poll(() => main.evaluate((m) => m.scrollHeight - m.clientHeight)).toBeGreaterThan(200); // reason: the rows are drawn
    await main.evaluate((m) => m.scrollTo({ top: 200 }));
    // clientWidth: the words and the padding, which is what the label's clip lets through.
    await expect.poll(() => label.evaluate((el) => el.clientWidth)).toBe(0);
  });
});
