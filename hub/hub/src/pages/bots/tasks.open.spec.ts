// Playwright: a Bot's task opens. The row's title is a real link: a plain press opens the task view in place (its address carries
// the task, Back closes it), a Ctrl/Cmd press opens it in a new tab and leaves this page alone, the keyboard reaches it. A task
// whose conversation the agent holds shows it live with its approval actionable, and the card offers the Bot's Allow everything
// (it opens the setting, as the header's button does; nothing changes; closing both leaves no history entry behind); Open in AI
// goes to that chat. The header's Allow everything button opens Settings > Behaviour with the switch focused, without changing
// it. At 390 and 1440 wide, nothing in the task view runs past its box.
import { expect, type Locator, type Page } from '@playwright/test';
import { gotoHub, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

const BASE = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=work&wview=list';
const openName = (title: string) => strings['work.openOne'].replace('{{title}}', title);

/** Controls and text lines in `box` that run past its left or right edge. */
async function pastEdge(box: Locator): Promise<string[]> {
  return box.evaluate((root) => {
    const edge = root.getBoundingClientRect();
    const out: string[] = [];
    for (const el of root.querySelectorAll<HTMLElement>('button, a, dt, dd, h2, h3, p, li')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > edge.right + 1 || r.left < edge.left - 1) out.push(`${el.tagName} ${(el.textContent ?? '').trim().slice(0, 40)}`);
    }
    return out;
  });
}

for (const width of [390, 1440]) {
  test.describe(`a task opens at ${width}px`, () => {
    test.beforeEach(async ({ hubPage }) => {
      await hubPage.setViewportSize({ width, height: 900 });
    });

    test('a plain press on the title opens the task view in place; Back closes it', async ({ hubPage: page }) => {
      await gotoHub(page, BASE, { state: 'working' });
      const link = page.getByRole('link', { name: openName('Draft reply to a reader') });
      await expect(link).toBeVisible();
      await link.click();
      const view = page.getByRole('dialog', { name: 'Draft reply to a reader' });
      await expect(view).toBeVisible();
      await expect(page).toHaveURL(/wsel=sess-a2/);
      await expect(view.getByText(strings['work.state.waiting'], { exact: true })).toBeVisible();
      expect(await pastEdge(view)).toEqual([]);
      await noSideScroll(page);
      await page.goBack();
      await expect(view).toHaveCount(0);
      await expect(page).not.toHaveURL(/wsel=/);
    });

    test('a task the agent holds shows its conversation live, with its approval actionable and Open in AI to its chat', async ({ hubPage: page }) => {
      await gotoHub(page, `${BASE}&wsel=s-wait`, { state: 'tasksLive' });
      const view = page.getByRole('dialog', { name: 'Deploy the staging site' });
      await expect(view).toBeVisible();
      await expect(view.getByText('deploy.sh staging').first()).toBeVisible(); // reason: the request is named in the facts line and in the conversation's card
      await expect(view.getByRole('button', { name: /^Allow once/ })).toBeVisible();
      const ai = view.getByRole('link', { name: strings['task.view.openAI'] });
      await expect(ai).toHaveAttribute('href', /\/ai\/c\/s-wait\?computer=atlas\.00a1&realm=/);
      expect(await pastEdge(view)).toEqual([]);
    });
  });
}

const historyIndex = (page: Page) => page.evaluate(() => (history.state as { __TSR_index?: number } | null)?.__TSR_index ?? -1);

/** The Bot's Allow everything button while it is Off. It stands with the Bot's model and server behind its job in the header ("About Chief"). */
async function allowButton(page: Page): Promise<Locator> {
  const about = strings['place.about'].replace('{{bot}}', 'Chief');
  await page.getByRole('button', { name: new RegExp(`^${about}`) }).click();
  return page.getByRole('dialog', { name: about }).getByRole('button', { name: `${strings['allow.chipOff']}. Open settings.` });
}

test('a live task\'s approval card offers the Bot\'s Allow everything: it opens Behaviour with the switch focused, and changes nothing', async ({ hubPage: page }) => {
  await gotoHub(page, BASE, { state: 'tasksLive' });
  const start = await historyIndex(page);
  await page.getByRole('link', { name: openName('Deploy the staging site') }).click();
  const view = page.getByRole('dialog', { name: 'Deploy the staging site' });
  // The card shows Allow once and Deny; everything else stands behind its More choices. The person has read the card by then: a
  // conversation that has come to rest slides up as the choices open (kit glide.ts), one that is still coming in does not.
  await expect(view.getByRole('button', { name: /^Allow once/ })).toBeVisible();
  await page.waitForTimeout(3000);
  await view.getByRole('button', { name: 'More choices' }).click();
  const offer = view.getByRole('button', { name: strings['allow.cardAll'] });
  await expect(offer).toBeEnabled();
  // A press counts only once the button has stood for a moment (kit useStandingPress): it is brought into view, stands, and then the
  // first press of the mouse counts. Nothing else on the card is touched before: any other press there makes the card look again
  // where its buttons are, and would hide a first press that is refused.
  await offer.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const at = (await offer.boundingBox())!;
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  // The setting itself, never a confirm of the card's own: the switch focused and unchanged; the task stays in the address.
  await expect(page).toHaveURL(/settings=behaviour/);
  await expect(page).toHaveURL(/wsel=s-wait/);
  const sw = page.getByRole('switch', { name: strings['behaviour.yolo'] });
  await expect(sw).toBeFocused();
  await expect(sw).not.toBeChecked();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // Closing Settings brings the task back, its card still waiting with its own choices; nothing changed.
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/settings=/);
  await expect(view.getByRole('button', { name: /^Allow once/ })).toBeEnabled();
  // Under "Why am I asked?" the card names Allow once and Deny as the call-only choices.
  await view.getByText('Why am I asked?', { exact: true }).click();
  await expect(view.getByText('Allow once and Deny apply to this call only.')).toBeVisible();
  // Closing the task too steps back over both drawers' entries: Back afterwards never reopens Behaviour or the task.
  await expect.poll(() => view.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  await expect.poll(() => historyIndex(page)).toBe(start);
  await expect(await allowButton(page)).toBeVisible();
});

test('the keyboard reaches a task\'s title and Enter opens it', async ({ hubPage: page }) => {
  await gotoHub(page, BASE, { state: 'working' });
  const link = page.getByRole('link', { name: openName('Read deploy log') });
  await link.focus();
  await page.keyboard.press('Enter');
  const view = page.getByRole('dialog', { name: 'Read deploy log' });
  await expect(view).toBeVisible();
  // The view handles Escape once the keyboard is in it (its focus moves in after it draws).
  await expect.poll(() => view.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Read deploy log' })).toHaveCount(0);
  await expect(link).toBeFocused();
});

// A second tab is opened, so this test keeps its own page (the shared one refuses a context holding two).
test('a Ctrl or Cmd press opens the task in a new tab and leaves this page alone', async ({ page, context }) => {
  await gotoHub(page, BASE, { state: 'working' });
  const link = page.getByRole('link', { name: openName('Read deploy log') });
  await expect(link).toBeVisible();
  const [tab] = await Promise.all([context.waitForEvent('page'), link.click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] })]);
  // A new tab starts on about:blank; wait for it to reach the task's own address.
  await tab.waitForURL(/wsel=sess-a1/);
  await expect(page.getByRole('dialog', { name: 'Read deploy log' })).toHaveCount(0);
  await expect(page).not.toHaveURL(/wsel=/);
  await tab.close();
});

test('the message box\'s approvals menu leads to Behaviour with the switch focused, and changes nothing', async ({ hubPage: page }) => {
  await gotoHub(page, '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief', { state: 'idle' });
  await page.getByRole('button', { name: `Approvals: ${strings['allow.chipOff']}`, exact: true }).click();
  await expect(page.getByRole('menuitemradio', { name: new RegExp(`^${strings['allow.chipOff']}`) })).toBeChecked();
  await page.getByRole('menuitem', { name: 'All permission settings' }).click();
  await expect(page).toHaveURL(/settings=behaviour/);
  const sw = page.getByRole('switch', { name: strings['behaviour.yolo'] });
  await expect(sw).toBeFocused();
  await expect(sw).not.toBeChecked();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('the header\'s Allow everything button opens Behaviour with the switch focused, and changes nothing', async ({ hubPage: page }) => {
  await gotoHub(page, '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief', { state: 'idle' });
  const chip = await allowButton(page);
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page).toHaveURL(/settings=behaviour/);
  const sw = page.getByRole('switch', { name: strings['behaviour.yolo'] });
  await expect(sw).toBeFocused();
  await expect(sw).not.toBeChecked();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
