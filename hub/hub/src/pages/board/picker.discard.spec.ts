// Playwright: Escape in a filled-in form of Add a program asks first, and the question lies over the picker, where a pointer reaches it.
import { expect, test } from '@playwright/test';
import { hubUrl } from '@app/e2e';
import kit from '@kit/overlays/strings.en.json';
import strings from './strings.en.json';

for (const width of [1440, 390])
  test(`the question over the picker, ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(hubUrl('/board?connect=ssh'));
    const host = page.getByRole('textbox', { name: strings['ssh.host'] });
    await host.fill('build.example.org');
    const asked = page.getByRole('alertdialog', { name: kit.discardAsk });
    await page.keyboard.press('Escape');
    // A click lands only on what nothing covers.
    await asked.getByRole('button', { name: kit.keepEditing }).click();
    await expect(asked).toHaveCount(0);
    await expect(host).toHaveValue('build.example.org');
    await page.keyboard.press('Escape');
    await asked.getByRole('button', { name: kit.discard }).click();
    await expect(host).toHaveCount(0);
  });
