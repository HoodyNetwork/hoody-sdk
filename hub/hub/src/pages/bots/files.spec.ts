import { expect, type Page } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import conv from '@kit/agent/Conversation.strings.en.json';
import strings from './strings.en.json';

const bot = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const text = (name: string, contents = 'notes') => ({ name, mimeType: 'text/plain', buffer: Buffer.from(contents) });
const activity = (page: Page) => page.locator('[data-activity]');
const attach = (page: Page) => activity(page).getByRole('button', { name: strings['files.attach'], exact: true });
/** The first row of the menu that "Attach files" opens. */
const upload = (page: Page) => page.getByRole('menuitem', { name: conv['agent.addUpload'] });
const picker = (page: Page) => activity(page).locator('input[type=file]');
const box = (page: Page) => activity(page).getByRole('textbox', { name: strings['say.label'], exact: true });
const send = (page: Page) => activity(page).getByRole('button', { name: strings['say.send'], exact: true });

async function shot(page: Page, name: string, width: number) {
  const directory = process.env.HUB_BOT_FILES_SHOTS;
  if (directory) await page.screenshot({ path: `${directory}/${name}-${width}.png`, animations: 'disabled' });
}

for (const width of [1440, 390]) {
  test.describe(`Bot files at ${width}px`, () => {
    test.beforeEach(async ({ hubPage }) => {
      await hubPage.setViewportSize({ width, height: 900 });
    });

    test('adds, pastes and drops attachments, explains a refusal, and sends files without words', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFiles' });
      const choosing = page.waitForEvent('filechooser');
      await attach(page).click();
      await upload(page).click();
      await (await choosing).setFiles(text('brief.txt'));
      await expect(activity(page).getByText('brief.txt', { exact: true })).toBeVisible();
      // A paste event carries its clipboard only when built as a ClipboardEvent in the page.
      await box(page).evaluate((el) => {
        const data = new DataTransfer();
        data.items.add(new File(['{"ok":true}'], 'check.json', { type: 'application/json' }));
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      });
      await expect(activity(page).getByText('check.json', { exact: true })).toBeVisible();
      const dropped = await page.evaluateHandle(() => {
        const data = new DataTransfer();
        data.items.add(new File(['# Plan'], 'plan.md', { type: 'text/markdown' }));
        return data;
      });
      await box(page).dispatchEvent('dragover', { dataTransfer: dropped });
      await box(page).dispatchEvent('drop', { dataTransfer: dropped });
      await expect(activity(page).getByText('plan.md', { exact: true })).toBeVisible();
      await shot(page, 'composer-with-attachments', width);
      await picker(page).setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') });
      await expect(activity(page).getByText(strings['files.refuse.type'].replace('{{name}}', 'scan.pdf'), { exact: true })).toBeVisible();
      await shot(page, 'composer-refusal', width);
      await expect(box(page)).toHaveValue('');
      await send(page).click();
      // Taken: the box is empty, and the conversation's line says that the Bot works.
      await expect(activity(page).getByText('brief.txt', { exact: true })).toHaveCount(0);
      await expect(activity(page).locator('[data-activity-line]').getByRole('status').first()).toContainText('Working'); // reason: the second region, the tasks' own, is spoken only
      await shot(page, 'file-only-sent', width);
    });

    test('checks a cut file-only send from its held manifest', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFilesHeld' });
      await picker(page).setInputFiles(text('brief.txt'));
      await expect(activity(page).getByText('brief.txt', { exact: true })).toBeVisible();
      await send(page).click();
      const check = activity(page).getByRole('button', { name: 'Check again', exact: true });
      await expect(check).toBeVisible();
      await expect(activity(page).getByText('brief.txt', { exact: true })).toBeVisible();
      await shot(page, 'held-with-files', width);
      await check.click();
      await expect(check).toHaveCount(0);
      await expect(activity(page).locator('[data-activity-line]').getByRole('status').first()).toContainText('Working'); // reason: the second region, the tasks' own, is spoken only
    });

    test('previews, downloads and deletes from Activity, and draws the archive rows', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFiles' });
      const expired = activity(page).getByText(strings['files.state.expired'], { exact: true });
      await expect(expired).toBeVisible();
      await expect(activity(page).getByRole('button', { name: 'Open chart.png larger', exact: true })).toBeVisible();
      await shot(page, 'activity-file-cards', width);
      const received = page.waitForEvent('download');
      await activity(page).getByRole('button', { name: 'Download orders.csv', exact: true }).click();
      expect((await received).suggestedFilename()).toBe('orders.csv');
      await activity(page).getByRole('button', { name: 'Actions for orders.csv', exact: true }).click();
      await page.getByRole('menuitem', { name: strings['files.deleteAction'], exact: true }).click();
      const confirm = page.getByRole('alertdialog', { name: 'Delete orders.csv?', exact: true });
      await confirm.getByRole('button', { name: strings['files.delete'], exact: true }).click();
      await activity(page).getByRole('button', { name: 'Check again', exact: true }).click();
      await expect(activity(page).getByText(strings['files.state.deleted'], { exact: true })).toBeVisible();
      await activity(page).getByRole('button', { name: strings['archive.open'], exact: true }).click();
      await expect(page.getByRole('dialog', { name: /archive/i }).getByText('orders.csv', { exact: true })).toBeVisible();
    });

    test('offers no attachments in a conversation started before file tools, and says a restart turns them on', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFilesLegacy' });
      await expect(activity(page).getByText(strings['files.leadOff'], { exact: true })).toBeVisible();
      await expect(box(page)).toBeVisible();
      await expect(attach(page)).toHaveCount(0);
      await shot(page, 'legacy-lead-composer', width);
    });

    test('names the size limit and the Files setting that lifts it when a text file is refused as too large', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFilesTooLarge' });
      await picker(page).setInputFiles(text('brief.txt'));
      await expect(activity(page).getByText('brief.txt', { exact: true })).toBeVisible();
      await send(page).click();
      await expect(activity(page).getByText(strings['files.server.largeSwitch'].replace('{{max}}', '4 B'), { exact: true })).toBeVisible();
      await shot(page, 'refused-too-large', width);
    });

    test('names "Accept files from me" in the composer when the owner switch is off', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFilesDisabled' });
      await expect(activity(page).getByText(strings['files.server.disabled'], { exact: true })).toBeVisible();
      await expect(attach(page)).toHaveCount(0);
      await shot(page, 'owner-files-off', width);
    });

    test('keeps the words and the files when the agent answers a send with 503: not sent, nothing held', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFilesUnavailable' });
      await box(page).fill('Make a chart');
      await picker(page).setInputFiles(text('brief.txt'));
      await expect(activity(page).getByText('brief.txt', { exact: true })).toBeVisible();
      await send(page).click();
      await expect(activity(page).getByText(strings['say.failed'], { exact: true })).toBeVisible();
      await expect(activity(page).getByText(strings['say.maybe'], { exact: true })).toHaveCount(0);
      await expect(box(page)).toHaveValue('Make a chart');
      await expect(activity(page).getByText('brief.txt', { exact: true })).toBeVisible();
      await shot(page, 'unavailable-kept-draft', width);
    });

    test('keeps a dropped message with an unknown delivery held, asks to look first, and offers only Stop tracking', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFilesDropUnknown' });
      await picker(page).setInputFiles(text('brief.txt'));
      await expect(activity(page).getByText('brief.txt', { exact: true })).toBeVisible();
      await send(page).click();
      const check = activity(page).getByRole('button', { name: 'Check again', exact: true });
      await check.click();
      await expect(activity(page).getByText(strings['say.maybeDropped'], { exact: true })).toBeVisible();
      await expect(check).toHaveCount(0);
      await expect(activity(page).getByRole('button', { name: /Stop tracking/ })).toBeVisible();
      await shot(page, 'dropped-unknown-held', width);
    });

    test('says when the delivery of a file the Bot shared could not be confirmed', async ({ hubPage: page }) => {
      await gotoHub(page, bot, { state: 'botFileDeliveryUnknown' });
      await expect(activity(page).getByText(strings['log.kind.fileUnknown'], { exact: true })).toBeVisible();
      await expect(activity(page).getByText(strings['log.fileUnknown'], { exact: true })).toBeVisible();
      await shot(page, 'outcome-unknown-row', width);
    });

    test('shows the Files settings, usage and owner switches', async ({ hubPage: page }) => {
      await gotoHub(page, `${bot}&settings=files`, { state: 'botFiles' });
      const drawer = page.getByRole('dialog', { name: /settings/i });
      await expect(drawer.getByRole('switch', { name: strings['files.accept'], exact: true })).toBeChecked();
      const any = drawer.getByRole('switch', { name: strings['files.any'], exact: true });
      await expect(any).not.toBeChecked();
      await expect(drawer.getByText(strings['files.anyWarning'], { exact: true })).toBeVisible();
      await shot(page, 'settings-files', width);
      // The kit switch's input sits under its drawn track: toggle it from the keyboard, as a person tabbing through would.
      await any.press('Space');
      await expect(any).toBeChecked();
      const save = drawer.getByRole('button', { name: 'Save', exact: true });
      await expect(save).toBeEnabled();
      await save.click();
      await expect(drawer.getByText('Saved', { exact: true })).toBeVisible();
    });
  });
}

for (const state of ['botFilesDisabled', 'botFilesUnlisted']) {
  test(`keeps the attach control out when ${state} disallows it`, async ({ hubPage: page }) => {
    await gotoHub(page, bot, { state });
    await expect(box(page)).toBeVisible();
    await expect(attach(page)).toHaveCount(0);
  });
}
