// Playwright: the reader's header never wraps a row of answer buttons. Reply stays beside the subject's ⋯ (on the title
// row where the header is wide, on the line under the title where it is narrow, as every page header does), Reply all
// and Forward sit in the reader's footer, and on a phone the header takes well under a third of the screen.
import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import kitStrings from '@kit/strings.en.json';
import strings from './strings.en.json';

test('the reader header at 390, 768 and 1440 px', async ({ page }) => {
  for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await gotoHub(page, '/mail?sel=7b0000000000000000000001%2Ft0002');
    await expect(page.getByText(strings['reader.thread']).first()).toBeVisible(); // the conversation strip and its fold both say it
    const reply = page.getByRole('button', { name: strings['reader.reply'], exact: true }).last(); // the reader pane's header, after the list's rows
    await expect(reply).toBeVisible();
    const head = reply.locator('xpath=ancestor::header[1]');
    await expect(head.getByRole('button', { name: strings['reader.replyAll'], exact: true })).toHaveCount(0);
    await expect(head.getByRole('button', { name: strings['reader.forward'], exact: true })).toHaveCount(0);
    const more = page.getByRole('button', { name: kitStrings['action.more'] }).last(); // the reader's ⋯, after the list toolbar's
    const title = page.locator('[data-hub-title]').last(); // the reader's title, after the page's own
    const [r, m, t] = [await reply.boundingBox(), await more.boundingBox(), await title.boundingBox()];
    expect(r && m && t, `${width}: header drawn`).toBeTruthy();
    if (width >= 1440) {
      // One row: Reply and the ⋯ level with each other and with the title.
      expect(Math.abs((r!.y + r!.height / 2) - (m!.y + m!.height / 2)), `${width}: Reply and More on one row`).toBeLessThan(6);
      expect(r!.y, `${width}: Reply on the title row`).toBeLessThan(t!.y + t!.height);
    } else {
      // The ⋯ keeps the title row; Reply takes the one line under the subject and sender line, never a second line.
      expect(Math.abs((m!.y + m!.height / 2) - (t!.y + t!.height / 2)), `${width}: More on the title row`).toBeLessThan(16);
      expect(r!.y + r!.height, `${width}: header within a quarter of the screen`).toBeLessThan(height / 4);
    }
    await expect(page.getByRole('button', { name: strings['reader.replyAll'], exact: true }).last()).toBeVisible();
    await expect(page.getByRole('button', { name: strings['reader.forward'], exact: true }).last()).toBeVisible();
  }
});
