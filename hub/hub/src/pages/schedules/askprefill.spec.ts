// Playwright: a page's prefill the person never touched is the page's, not theirs. The
// path: the Guide puts one of its questions in the Agent's composer, the panel is closed, Home's Ask starts a
// question; the composer is then empty. Typed text and an edited prefill are never removed.
import { expect, type Page } from '@playwright/test';
import { hubUrl, test } from '@app/e2e';

// Other pages' and the Agent's words, as they show (a page spec imports no other page and no src/ask file).
const COMPOSER = 'Message to your agent', CLOSE = 'Close Agent', HOME_IDEA = 'Copy my home folder every night', HOME_ASK = 'Ask';
const GUIDE_ASK = 'Which folders take up the most space?';
// What that idea writes into Home's box, and so the first message of the conversation it starts.
const HOME_SENT = 'Keep a nightly copy of my home folder';
// The firewall's button, the one in its drawer that sends, and how the sent question begins.
const FIREWALL = 'Ask the Agent about the firewall of atlas', SEND = 'Ask the Agent', QUESTION = /^Explain /;

const composer = (page: Page) => page.getByRole('textbox', { name: COMPOSER });

async function open(page: Page, path: string) {
  await page.goto(hubUrl(path).replace('/?', '/?ask=1&'));
  await page.locator('#hub-main').waitFor();
}
/** Guide › one of its two questions: the words go into the Agent panel's composer, not sent (New schedule sends its task itself). */
async function toPanel(page: Page) {
  await page.evaluate(() => { location.hash = '#/guide'; });
  await page.locator('#hub-main').getByRole('button', { name: GUIDE_ASK }).click();
}
/** The Agent panel opens with the question in its composer. */
async function prefill(page: Page) {
  await open(page, '/guide');
  await toPanel(page);
  await expect(composer(page)).toHaveValue(GUIDE_ASK, { timeout: 20_000 });
}
/** The firewall of a computer asked about: a start (sent as a new conversation's first message). */
async function firewallAsk(page: Page) {
  await page.evaluate(() => { location.hash = '#/computers?sel=atlas.00a1&tab=network'; });
  await page.getByRole('button', { name: FIREWALL, exact: true }).click();
  await page.getByRole('dialog', { name: FIREWALL }).getByRole('button', { name: SEND, exact: true }).click();
  await expect(page.getByText(QUESTION).last()).toBeVisible({ timeout: 45_000 }); // reason: the conversation's first message; its name in the list may say the same
}
async function closePanel(page: Page) {
  await page.getByRole('button', { name: CLOSE }).click();
  await expect(composer(page)).toHaveCount(0);
}
/** Home's Ask with one of its ideas: a start (sent as a new conversation's first message). */
async function homeAsk(page: Page) {
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.getByRole('button', { name: HOME_IDEA }).click();
  await page.locator('main form').getByRole('button', { name: HOME_ASK }).click();
  await expect(composer(page)).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(HOME_SENT).last()).toBeVisible({ timeout: 20_000 }); // reason: the conversation's first message; a list of recent chats may name it too
}

test('prefill, close, Home\'s Ask: the composer is empty', async ({ hubPage: page }) => {
  await prefill(page);
  await closePanel(page);
  await homeAsk(page);
  await expect(composer(page)).toHaveValue('');
});

test('a prefill left untouched is gone when the panel opens again after a close', async ({ hubPage: page }) => {
  await prefill(page);
  await closePanel(page);
  await page.keyboard.press('Control+j');
  await expect(composer(page)).toHaveValue('', { timeout: 20_000 });
});

test('an edited prefill is the person\'s: close and Home\'s Ask keep it', async ({ hubPage: page }) => {
  await prefill(page);
  await composer(page).press('End');
  await composer(page).pressSequentially('a backup at 3am');
  await closePanel(page);
  await homeAsk(page);
  await expect(composer(page)).toHaveValue(`${GUIDE_ASK}a backup at 3am`);
});

test('typed text, then a prefill, then a close: the typed text stays, exactly', async ({ hubPage: page }) => {
  await open(page, '/schedules');
  await page.keyboard.press('Control+j');
  await composer(page).fill('check the logs first');
  await toPanel(page);
  await expect(composer(page)).toHaveValue(`check the logs first\n${GUIDE_ASK}`,{ timeout: 20_000 });
  await closePanel(page);
  await page.keyboard.press('Control+j');
  await expect(composer(page)).toHaveValue('check the logs first', { timeout: 20_000 });
});

test('a start while the panel is open takes out an untouched prefill (the firewall\'s Ask the Agent)', async ({ hubPage: page }) => {
  await prefill(page);
  await firewallAsk(page);
  await expect(composer(page)).toHaveValue('', { timeout: 20_000 });
});

test('a later prefill replaces an untouched one: one question, not two', async ({ hubPage: page }) => {
  await prefill(page);
  await toPanel(page);
  await page.waitForTimeout(800);
  await expect(composer(page)).toHaveValue(GUIDE_ASK);
});

test('replacing the prefill\'s first letter with the same letter is an edit: the draft is the person\'s', async ({ hubPage: page }) => {
  await prefill(page);
  const v = await composer(page).inputValue();
  await composer(page).press('Control+Home');
  await composer(page).press('Shift+ArrowRight');
  await composer(page).pressSequentially(GUIDE_ASK.slice(0, 1));
  await expect(composer(page)).toHaveValue(v);
  await closePanel(page);
  await page.keyboard.press('Control+j');
  await expect(composer(page)).toHaveValue(v, { timeout: 20_000 });
});

/** Selects the prefill's first letter and types the same letter over it: an edit that leaves the same text. */
async function sameLetter(page: Page): Promise<string> {
  const v = await composer(page).inputValue();
  await composer(page).press('Control+Home');
  await composer(page).press('Shift+ArrowRight');
  await composer(page).pressSequentially(GUIDE_ASK.slice(0, 1));
  await expect(composer(page)).toHaveValue(v);
  return v;
}

test('the same letter typed over the prefill\'s first one, then a start: the text stays', async ({ hubPage: page }) => {
  await prefill(page);
  const v = await sameLetter(page);
  await firewallAsk(page);
  await expect(composer(page)).toHaveValue(v);
});

test('the same letter typed over the prefill\'s first one, then a later prefill: the text stays and the new one follows it', async ({ hubPage: page }) => {
  await prefill(page);
  await sameLetter(page);
  await toPanel(page);
  await expect(composer(page)).toHaveValue(`${GUIDE_ASK}\n${GUIDE_ASK}`,{ timeout: 20_000 });
});
