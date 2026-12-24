// Playwright: the reader's header holds the subject, who is in the conversation and the ⋯, never a row of answer
// buttons. Reply (the one accent), Reply all and Forward stand after the conversation's last email, inside the pane's
// width (one row where the pane is wide; wrapping, never cut, on a phone), and on a phone the header takes well under a
// quarter of the screen.
import { expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import kitStrings from '@kit/strings.en.json';
import strings from './strings.en.json';

const replyTo = new RegExp(`^${strings['reader.replyTo'].split('{{who}}')[0]}`);

test('the reader header and the answers at 390, 768 and 1440 px', async ({ page }) => {
  for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    // t0001 opens on m0001 (from team@hoody.email); in this world it has a Cc, so all three answers show. (t0002's
    // newest email claims Ada's own address: no Reply there.)
    await gotoHub(page, '/mail?sel=7b0000000000000000000001%2Ft0001', { state: 'replyRefused' });
    const convo = page.getByRole('list', { name: strings['reader.thread'] });
    await expect(convo).toBeVisible();
    const title = page.locator('[data-hub-title]').last(); // the reader's title, after the page's own
    const head = title.locator('xpath=ancestor::header[1]');
    for (const name of [strings['reader.reply'], strings['reader.replyAll'], strings['reader.forward']]) {
      await expect(head.getByRole('button', { name, exact: true }), `${width}: no ${name} in the header`).toHaveCount(0);
    }
    await expect(head.getByRole('button', { name: replyTo }), `${width}: no Reply in the header`).toHaveCount(0);
    const more = page.getByRole('button', { name: kitStrings['action.more'] }).last(); // the reader's ⋯, after the list toolbar's
    await expect(more).toBeVisible();
    // The answers: after the conversation's last email, Reply first, Reply all and Forward beside it.
    const answers = page.locator('[data-answers]');
    const reply = answers.getByRole('button', { name: replyTo });
    const all = answers.getByRole('button', { name: strings['reader.replyAll'], exact: true });
    const fwd = answers.getByRole('button', { name: strings['reader.forward'], exact: true });
    await expect(reply).toBeVisible();
    await expect(all).toBeVisible();
    await expect(fwd).toBeVisible();
    const [c, r, a, f, m, t] = await Promise.all([convo, reply, all, fwd, more, title].map((l) => l.boundingBox()));
    expect(c && r && a && f && m && t, `${width}: reader drawn`).toBeTruthy();
    expect(r!.y, `${width}: the answers come after the last email`).toBeGreaterThanOrEqual(c!.y + c!.height - 1);
    expect(r!.x, `${width}: Reply leads the row`).toBeLessThan(a!.x);
    expect(a!.x, `${width}: Reply all before Forward`).toBeLessThan(f!.x + (f!.y > a!.y + 4 ? width : 0));
    expect(Math.max(r!.x + r!.width, a!.x + a!.width, f!.x + f!.width), `${width}: the answers stay inside the screen`).toBeLessThanOrEqual(width);
    if (width >= 1440) expect(Math.abs((r!.y + r!.height / 2) - (f!.y + f!.height / 2)), `${width}: one row`).toBeLessThan(6);
    // The ⋯ keeps the title row; on a phone the whole header stays within a quarter of the screen.
    expect(Math.abs((m!.y + m!.height / 2) - (t!.y + t!.height / 2)), `${width}: More on the title row`).toBeLessThan(16);
    if (width < 768) {
      const h = await head.boundingBox();
      expect(h!.y + h!.height, `${width}: header within a quarter of the screen`).toBeLessThan(height / 4);
    }
    await noSideScroll(page);
  }
});
