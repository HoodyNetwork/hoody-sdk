// Playwright: the Hub is locked and an approval comes on screen only then, in a dialog of its own over the page (a Bot's live
// task). Nothing a passer-by does allows the step: a click where its button stands, the command search's key, the Agent panel's
// own key, F6, Tab and "y" over and over. Unlocked, the card still waits and the person answers it. The terminal's twin:
// term/app/ask-lock.term.test.tsx.
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { expect } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import strings from './strings.en.json';

// The fixture world's account (core/world.ts).
const UID = '64f0ada00000000000000001';
const PASS = '482915';
const TASK = 'Deploy the staging site';
const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=work&wview=list';
test.describe.configure({ timeout: 180_000 });

function record(): string {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(Buffer.from(PASS, 'utf8'), salt, 600_000, 32, 'sha256');
  return JSON.stringify({
    v: 1, kdf: 'pbkdf2-sha256', iter: 600_000, salt: salt.toString('base64'), hash: hash.toString('base64'), rev: randomBytes(8).toString('base64'),
    digits: true, idleMin: 5, onLeave: false, tries: { n: 0, until: 0, pending: null, out: false },
  });
}

test('locked, an approval that comes on screen cannot be allowed; unlocked, the person answers it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, BOT, { state: 'tasksLive' });
  // Whatever hides it (a role query sees nothing behind the lock screen): the task's approval comes with the task. The Bot's
  // own stands on its Messages tab; here, on Work, one line leads to it.
  const drawn = page.locator('button[data-allows]').filter({ hasText: /^Allow once/ });
  const link = page.getByRole('link', { name: `Open task “${TASK}”` });
  await expect(link).toBeVisible();
  await expect(drawn).toHaveCount(0);
  // A first look without the lock: the button is on (one that is off would prove nothing below), and where it stands.
  await link.click();
  await expect(drawn).toHaveCount(1);
  await expect(drawn).toBeEnabled();
  const at = (await drawn.boundingBox())!;
  await page.goBack();
  await expect(drawn).toHaveCount(0);

  // The lock message of another tab.
  await page.evaluate(([uid, rec]) => {
    localStorage.setItem('hub_lock:' + uid, rec!);
    window.dispatchEvent(new StorageEvent('storage', { key: 'hub_lock_now:' + uid, newValue: String(Date.now()) }));
  }, [UID, record()]);
  await expect(page.locator('body')).toHaveAttribute('data-hub-locked', '');
  await page.goForward();
  await expect(drawn).toHaveCount(1);
  await expect(drawn).toBeHidden();
  // A press counts only once the button has stood for a moment (kit useStandingPress): it must be the lock that stops it.
  await page.waitForTimeout(1000);

  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  for (const key of ['Control+k', 'Meta+k', 'Alt+j', 'F6']) await page.keyboard.press(key);
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); await page.keyboard.press('y'); }
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await expect(page.locator('body')).toHaveAttribute('data-hub-locked', '');
  // The lock screen is the only dialog a person meets: not the task, no command search.
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.locator('[data-hub-lock-screen][role="dialog"]')).toBeVisible();
  await expect(drawn).toHaveCount(1);

  await page.getByLabel(strings['lock.field'], { exact: true }).fill(PASS);
  await page.getByRole('button', { name: strings['lock.screen.unlock'], exact: true }).click();
  await expect(page.locator('body')).not.toHaveAttribute('data-hub-locked', '', { timeout: 15_000 });
  await expect(drawn).toBeEnabled();
  await page.waitForTimeout(1000);
  await drawn.click();
  await expect(drawn).toHaveCount(0);
});
