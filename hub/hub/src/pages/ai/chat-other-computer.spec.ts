// Playwright: a chat opened from Chats > All computers reads IN PLACE on its own computer, whatever computer the top bar
// shows (fixture state allComputers, All realms; the top bar keeps atlas). The chat's transcript, its approval and the
// composer are that computer's; the header names the computer as a chip; the list marks the chat's own row; the top bar
// never changes. A chat on a stopped computer says so in one band with Start <computer> and Open computer. At 1440 and on
// a phone (390): nothing sideways, the band's actions inside the viewport.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import head from '@kit/agent/ConvHeader.strings.en.json';
import kitConv from '@kit/agent/Conversation.strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the top bar's own words, read by a whole-Hub test
import shell from '@shell/strings.en.json';
import { chatLink } from './links';
import conv from './parts/Conversation.strings.en.json';
import paneStrings from './parts/Pane.strings.en.json';
import menuStrings from './menu/menu.strings.en.json';

const ACME = 'f2f2f2f2f2f2f2f2f2f2f2f2';
const PERSONAL = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const BOREALIS = 'borealis.00b2';
const CEDAR = 'cedar.00c3';
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
/** The shell's top bar (the conversation's own header carries data-size). */
const topBar = (page: Page) => page.locator('header:not([data-size])').first();
const where = (page: Page) => page.getByRole('list', { name: head['head.meta'], exact: true });

async function boot(page: Page, width: number, path: string): Promise<void> {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  // All realms (fxrealm=all), so the list holds Acme's computers too; the top bar's computer is atlas.
  await page.goto(hubUrl(path, { state: 'allComputers' }).replace('/?', '/?fxrealm=all&'));
  await page.locator('#hub-main').waitFor();
}

test('1440: a chat on borealis opened from All computers reads in place; the top bar keeps atlas', async ({ page }) => {
  await boot(page, 1440, '/ai');
  await page.getByRole('button', { name: menuStrings.options, exact: true }).click();
  await expect(page.getByRole('menuitemradio', { name: fill(paneStrings['scope.here'], { computer: 'atlas' }), exact: true })).toBeVisible();
  await page.getByRole('menuitemradio', { name: paneStrings['scope.all'], exact: true }).click();
  const row = page.locator('tr[data-row-id]').filter({ hasText: 'Restart the staging web server' });
  await row.click();
  await expect(page).toHaveURL(new RegExp(`computer=${BOREALIS.replace('.', '\\.')}`));
  // The chat itself, on borealis: its title and its first message in the transcript; never the old "show that computer" line.
  await expect(page.getByRole('heading', { name: 'Restart the staging web server', exact: true })).toBeVisible();
  await expect(page.getByRole('log').getByText('Restart the staging web server').first()).toBeVisible(); // the log is read for any of its messages: the first one with these words will do
  await expect(page.getByText(/Show that computer in the top bar/)).toHaveCount(0);
  // The header's chip names the chat's computer; the composer says where a message goes.
  await expect(where(page).getByText('borealis', { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder(fill(conv['conv.placeholderOn'], { computer: 'borealis' }))).toBeVisible();
  // The list marks the chat's own row.
  await expect(row).toHaveAttribute('aria-current', 'true');
  // The top bar did not move.
  await expect(topBar(page)).toContainText('atlas');
  await expect(topBar(page)).not.toContainText('borealis');
  await noSideScroll(page);
});

test('1440: All computers in the top bar leaves the open chat as it is, with its text and its attached file', async ({ page }) => {
  await boot(page, 1440, chatLink({ computer: BOREALIS, realm: ACME, sid: 'b-banner' }));
  const composer = page.getByPlaceholder(fill(conv['conv.placeholderOn'], { computer: 'borealis' }));
  await composer.fill('Use the attached notes');
  await page.locator('#hub-main input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('bigger banner') });
  const files = page.getByRole('list', { name: kitConv['agent.attList'], exact: true });
  await expect(files.getByText('notes.txt')).toBeVisible();
  await topBar(page).getByRole('button', { name: / Computer$/ }).click();
  await page.getByRole('menuitemradio', { name: shell['top.computerAll'], exact: true }).click();
  await expect(topBar(page).getByRole('button', { name: / Computer$/ })).toContainText(shell['top.computerAll']);
  await expect(composer).toHaveValue('Use the attached notes');
  await expect(files.getByText('notes.txt')).toBeVisible();
  await expect(where(page).getByText('borealis', { exact: true })).toBeVisible();
  await noSideScroll(page);
});

test('1440: a chat on a stopped computer says so in one band, with Start cedar and Open computer; nothing reads as failed', async ({ page }) => {
  await boot(page, 1440, chatLink({ computer: CEDAR, realm: PERSONAL, sid: 's-old' }));
  const band = page.locator('[data-computer-band="stopped"]');
  await expect(band).toHaveText(fill(conv['conv.at.stopped'], { computer: 'cedar' }));
  await expect(page.getByText(fill(conv['conv.at.stopped'], { computer: 'cedar' }))).toHaveCount(1);
  await expect(page.getByRole('button', { name: fill(conv['conv.at.start'], { computer: 'cedar' }), exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: conv['conv.at.open'], exact: true })).toBeVisible();
  await expect(where(page).getByText('cedar', { exact: true })).toBeVisible();
  await expect(topBar(page)).toContainText('atlas');
  // The header does not repeat it as "Can't reach": the chip says stopped, the band says what to do.
  await expect(page.locator('header[data-size]').getByText(head['head.status.unreachable'], { exact: true })).toHaveCount(0);
  // Open computer goes to cedar on Computers.
  await page.getByRole('button', { name: conv['conv.at.open'], exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`#/computers\\?sel=${CEDAR.replace('.', '\\.')}`));
});

test('390: the borealis chat on a phone: the chip, the transcript and the composer, nothing sideways', async ({ page }) => {
  await boot(page, 390, chatLink({ computer: BOREALIS, realm: ACME, sid: 'b-banner' }));
  await expect(page.getByRole('heading', { name: 'Make the start page banner load faster', exact: true })).toBeVisible();
  await expect(where(page).getByText('borealis', { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder(fill(conv['conv.placeholderOn'], { computer: 'borealis' }))).toBeVisible();
  // Its name says it too (a screen reader hears where a message goes).
  await expect(page.getByRole('textbox', { name: fill(conv['conv.composerOn'], { computer: 'borealis' }), exact: true })).toBeVisible();
  await noSideScroll(page);
});

test('390: the stopped band\'s actions sit inside the viewport', async ({ page }) => {
  await boot(page, 390, chatLink({ computer: CEDAR, realm: PERSONAL, sid: 's-old' }));
  const start = page.getByRole('button', { name: fill(conv['conv.at.start'], { computer: 'cedar' }), exact: true });
  await expect(start).toBeVisible();
  for (const b of [start, page.getByRole('button', { name: conv['conv.at.open'], exact: true })]) {
    const box = (await b.boundingBox())!;
    expect(box.x >= 0 && box.x + box.width <= 390.5, 'inside the viewport').toBe(true);
  }
  await noSideScroll(page);
});
