// Playwright: the ai page's flows on fixtures (run by hub:check --page ai).
import { type Page, expect } from '@playwright/test';
import { expectLinkSearchDroppedOnReload, expectSearchStaysOutOfUrl, gotoHub, test } from '@app/e2e';
import kit from '@kit/pickers/ModelChooser.strings.en.json';
import calm from './calm.strings.en.json';
import agentStrings from './agents/strings.en.json';
import strings from './strings.en.json';

/** The button that names the model of one use ("helper", "bots") and opens the list to change it. */
const changeOf = (page: Page, part: 'helper' | 'bots') => page.locator(`[data-def-change="${part}"]`).getByRole('button', { name: new RegExp(`${part === 'helper' ? strings['def.helper'] : strings['def.bots']}$`) });
const TWO_BOTS = strings['acc.usedBots_other'].replace('{{count}}', '2');
/** An account's tile: Hoody AI, Claude, Google and OpenAI always have one. */
const tileOf = (page: Page, name: string) => page.getByRole('list', { name: strings['sec.accounts'], exact: true }).getByRole('listitem').filter({ has: page.locator('strong').getByText(name, { exact: true }) });

test('wide model rows align both choices; the Bots thinking level starts where their name does', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/ai/models');
  const helper = page.locator('[data-def-change="helper"]');
  const bots = page.locator('[data-def-change="bots"]');
  const help = page.getByText(calm['now.botsLevel'], { exact: true });
  const level = page.locator('[data-sg-row]').filter({ has: help });
  await expect(help).toBeVisible();
  const start = (el: Element) => el.getBoundingClientRect().x;
  const column = await helper.evaluate(start);
  expect(await bots.evaluate(start)).toBeCloseTo(column, 0);
  expect(await level.getByText(agentStrings['ov.effort'], { exact: true }).evaluate(start)).toBeCloseTo(
    await page.getByRole('heading', { name: calm['now.bots'], exact: true }).evaluate(start), 0,
  );
  await expect(level.getByRole('button', { name: calm['now.botsLevel.go'] })).toBeVisible();
});

for (const width of [320, 390]) {
  test(`model choices stack below their labels without horizontal overflow at ${width}px`, async ({ hubPage: page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/ai/models');
    for (const part of ['helper', 'bots']) {
      const choice = page.locator(`[data-def-change="${part}"]`);
      await expect(choice).toBeVisible();
      const fits = await choice.evaluate((el) => {
        const row = el.parentElement!;
        const label = row.querySelector('h3')!;
        // Boxes, not scrollWidth: the "i" has a larger touch area that nobody sees and that reaches past the row.
        const end = row.getBoundingClientRect().right + 1;
        return label.getBoundingClientRect().bottom <= el.getBoundingClientRect().top && document.documentElement.scrollWidth <= window.innerWidth
          && [...row.querySelectorAll('*')].every((part) => part.getBoundingClientRect().right <= end);
      });
      expect(fits).toBe(true);
    }
  });
}

test('the page shows what the computer uses and the connected accounts', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models');
  await expect(changeOf(page, 'helper')).toBeVisible();
  await expect(tileOf(page, 'OpenAI')).toContainText(strings['page.accKey']);
});

test('Connect an account opens the provider directory and Esc closes it', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models');
  await page.getByRole('button', { name: strings['connect.open'] }).first().click(); // the header button; the empty-state button repeats it
  await expect(page.getByRole('dialog')).toBeVisible();
  // Its button says the kind of server beside the name.
  await expect(page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${kit['dir.endpoint']}`) })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('the key step takes a key in a password field and keeps Check and save off until one is typed', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models?connect=google');
  await page.getByRole('radio', { name: strings['connect.apikey'], exact: true }).click();
  const field = page.getByLabel(/^Google Gemini API key/);
  await expect(field).toHaveAttribute('type', 'password');
  await expect(field).toHaveValue('');
  await expect(page.getByRole('button', { name: strings['key.save'] })).toBeDisabled();
  await field.fill('sk-fixture-0000000000000000');
  await expect(page.getByRole('button', { name: strings['key.save'] })).toBeEnabled();
});

test('Change opens the picker, a pick shows what changes before it saves', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models?pick=helper');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('option', { name: /GPT-5/ }).first().click(); // the chooser's Ready view ; the first GPT-5 option is OpenAI's
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('button', { name: strings['impact.save'] })).toBeVisible();
});

test('a send that may have gone through says so and offers Check again', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models?pick=helper', { state: 'pending' });
  await page.getByRole('dialog').getByRole('option', { name: /GPT-5/ }).first().click(); // same chooser: the first GPT-5 option is the one saved
  await page.getByRole('button', { name: strings['impact.save'] }).click();
  await expect(page.getByRole('alert').filter({ hasText: strings['def.notConfirmed'] }).first()).toBeVisible(); // the banner under the row is the alert; a toast may repeat it, so the first is enough
});

test('Escape from the default-model confirm returns focus to that row\'s model button', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models?pick=helper');
  await page.getByRole('dialog').getByRole('option', { name: /GPT-5/ }).first().click(); // same chooser as above
  await expect(page.getByRole('button', { name: strings['impact.save'] })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(changeOf(page, 'helper')).toBeFocused();
});

test('the command palette connects a provider directly', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models?connect=openai');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('radio', { name: strings['connect.useChatgpt'], exact: true })).toBeVisible();
});

test('the Spending period changes the rows and survives a reload', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models?section=spending');
  await expect(page.getByText('gpt-3.5-turbo')).toBeVisible();
  await page.getByText(strings['spend.p.d30'], { exact: true }).click();
  await expect(page).toHaveURL(/period=30d/);
  await expect(page.getByText('gpt-3.5-turbo')).toHaveCount(0);
  await page.reload();
  await page.locator('#hub-main').waitFor(); // the reload boots the whole app again, as gotoHub waits for it
  await expect(page).toHaveURL(/period=30d/);
  await expect(page.getByRole('radio', { name: strings['spend.p.d30'] })).toBeChecked();
  // The 30-day rows are back after the reload: GPT-5 (the row draws the model's name) is their second row.
  await expect(page.getByRole('list', { name: strings['spend.title'] }).getByRole('listitem').nth(1)).toContainText(/^GPT-5\s*OpenAI/);
  await expect(page.getByText('gpt-3.5-turbo')).toHaveCount(0);
});

// OpenAI is the connected account with a key to test and disconnect; its tile owns its own menu button.
const openAccountMenu = (page: Page) => tileOf(page, 'OpenAI').getByRole('button', { name: 'More actions' }).click();

test('Test shows its result in the account\'s tile for a few seconds, then clears', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models');
  await openAccountMenu(page);
  await page.getByRole('menuitem', { name: strings['acc.act.test'] }).click();
  await expect(tileOf(page, 'OpenAI').getByText(strings['acc.testValid'])).toBeVisible();
  await expect(page.getByText(strings['acc.testValid'])).toBeHidden({ timeout: 12000 });
  await expect(tileOf(page, 'OpenAI').getByText(strings['page.accKey'], { exact: true })).toBeVisible(); // how it connects is said again
});

test('Disconnect opens a dialog that says what stops and what does not switch', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models');
  await openAccountMenu(page);
  await page.getByRole('menuitem', { name: strings['acc.act.disconnect'] }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  // In the dialog: the page's FAQ answer says the same sentence.
  await expect(page.getByRole('alertdialog').getByText(strings['dis.nothingSwitches'], { exact: false })).toBeVisible();
});

test('searching the other accounts moves neither the four tiles nor Spending', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models', { state: 'many' });
  await expect(accountRows(page)).toHaveCount(6);
  const spending = page.getByRole('list', { name: strings['spend.title'] }).getByRole('listitem');
  await expect(spending.nth(1)).toBeVisible(); // its own read may end after the accounts'
  const before = await spending.allInnerTexts();
  await accountsBox(page).fill('Venice');
  await expect(accountRows(page)).toHaveCount(1);
  expect(await spending.allInnerTexts()).toEqual(before);
  for (const name of ['Hoody AI', 'Claude', 'Google', 'OpenAI']) await expect(tileOf(page, name)).toBeVisible();
  await expect(page).not.toHaveURL(/[?&](acc)?q=/);
});

/** The connected providers beside the four tiles: a table of their own from the ninth on (the state "many" has 26). */
const accountsTable = (page: Page) => page.getByRole('table', { name: calm['acc.others'] });

/** That table's search box, in its own toolbar. */
const accountsBox = (page: Page) => accountsTable(page).locator('xpath=ancestor::*[.//input[@type="search"]][1]').getByRole('searchbox');
const accountRows = (page: Page) => accountsTable(page).locator('tbody tr');
/** Its columns are the ones planned for the width it has now: before that every column stands there, whatever the room. What a look
 *  keeps before the rows, for the bar of a selected one, is not theirs. */
const planned = (page: Page, width?: number) => expect.poll(() => accountsTable(page).evaluate((tb, w) => {
  const box = tb.parentElement!;
  const room = (w ?? box.clientWidth) - (Number.parseFloat(getComputedStyle(box).paddingInlineStart) || 0);
  return box.getAttribute('data-plan-width') === String(room) && (w === undefined || Math.round(tb.getBoundingClientRect().width) === room);
}, width), { timeout: 20_000 }).toBe(true);

test('@search the Accounts search narrows the rows and never writes its URL key', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models', { state: 'many' });
  // The search stays out of the URL, proved by the shared helper (the URL, history state and every link, sampled through a settle window).
  await expectSearchStaysOutOfUrl(page, { param: 'acc', box: accountsBox(page) }, {
    text: 'venice',
    searched: async () => {
      await expect(accountRows(page)).toHaveCount(1);
      await expect(accountRows(page).first()).toContainText('Venice');
    },
  });
});

test('Show more keeps the first accounts and searches all providers', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models', { state: 'many' });
  const rows = accountRows(page);
  await expect(rows).toHaveCount(6);
  const first = await rows.first().innerText();
  await page.getByRole('button', { name: 'Show more', exact: true }).click();
  await expect(rows).toHaveCount(12);
  await expect(rows.first()).toHaveText(first, { useInnerText: true });
  await expect(page).toHaveURL(/[?&]accpage=2/);
  await accountsBox(page).fill('Venice');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Venice');
  await accountsBox(page).clear();
  await expect(rows).toHaveCount(6);
});

test('@sort an Accounts column header sorts and keeps its own sort key', async ({ hubPage: page }) => {
  await gotoHub(page, '/ai/models', { state: 'many' });
  const header = accountsTable(page).getByRole('columnheader').first(); // the provider column heads the table
  await header.getByRole('button').click();
  await expect(page).toHaveURL(/[?&]accsort=/);
});

test('@reload the Accounts search does not survive a reload', async ({ hubPage: page }) => {
  test.slow(); // the proof opens the page three times (preflight, link, reload) and waits out a settle window after each
  // The link's accq searches once on load; the helper proves it is adopted and gone after the reload.
  await expectLinkSearchDroppedOnReload(page, { param: 'acc', box: accountsBox(page) }, {
    text: 'venice',
    path: '/ai/models',
    goto: { state: 'many' },
    keep: { accsort: 'provider', accpage: '1' },
    searched: async () => {
      await expect(accountRows(page)).toHaveCount(1);
      await expect(accountRows(page).first()).toContainText('Venice');
    },
    unsearched: async () => {
      await expect(accountRows(page)).toHaveCount(6); // the unsearched list is back, its first page
      await expect(accountRows(page).first()).toContainText('AI21 Labs');
    },
  });
});

test('an account\'s tile shows how it connects and who uses it whole at 390, 700, 900, 1100 and 1350 wide', async ({ hubPage: page }) => {
  test.setTimeout(240_000); // fifteen page loads in one test
  const cases = [390, 700, 900, 1100, 1350].flatMap(
    (w) =>
      [
        [w, undefined, 'Hoody AI', strings['page.accIncluded'], calm['use.chatsBots'].replace('{{bots}}', TWO_BOTS)],
        // The longest way to connect: a key that is set outside Hoody.
        [w, 'external', 'Claude', strings['page.accExternal'], null],
        // The list of Bots cannot be read: who uses it is not known, and it says so.
        [w, 'partial', 'OpenAI', strings['page.accKey'], strings['acc.usedUnknown']],
      ] as const,
  );
  for (const [width, state, account, label, uses] of cases) {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/ai/models', { state });
    const tile = tileOf(page, account);
    for (const words of uses === null ? [label] : [label, uses]) {
      const said = tile.getByText(words, { exact: true });
      // First visit loads the screen's own chunk.
      await expect(said).toBeVisible({ timeout: 20_000 });
      // Clipped = the words or the block they stand in hold more than they show, or reach past their tile.
      const clipped = await said.evaluate((el) => [el, el.parentElement!].some((e) => e.scrollWidth > e.clientWidth + 1) || el.getBoundingClientRect().right > el.closest('li')!.getBoundingClientRect().right);
      expect(clipped, `"${words}" cut at ${width}px`).toBe(false);
    }
  }
});

test('the table of the other accounts keeps Used by at 900, 1100 and 1350 wide, and cuts none of its words', async ({ hubPage: page }) => {
  test.slow(); // three page loads
  // 1350 gives the table less room than 1100 beside both rails. At 820 and below it has no room for Used by.
  for (const width of [900, 1100, 1350]) {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/ai/models', { state: 'many' });
    await expect(accountsTable(page)).toBeVisible({ timeout: 20_000 });
    await planned(page);
    await expect(accountsTable(page).getByRole('columnheader', { name: strings['acc.used'] })).toBeVisible({ timeout: 20_000 });
    const row = accountRows(page).filter({ hasText: 'Cohere' });
    for (const words of [strings['page.accKey'], calm['use.bots'].replace('{{bots}}', TWO_BOTS)]) {
      const cell = row.getByRole('cell', { name: words, exact: true });
      await expect(cell).toBeVisible();
      expect(await cell.evaluate((td) => [td, ...td.querySelectorAll('*')].some((e) => e.scrollWidth > e.clientWidth + 1)), `"${words}" cut at ${width}px`).toBe(false);
    }
  }
});

test('the Accounts columns hold their own words down to their floors: no table width that keeps Used by cuts a label', async ({ hubPage: page }) => {
  test.slow(); // one page, narrowed step by step
  // No viewport measured (820-1100 wide) gives the table its floors (below a content width of 840 the settings section
  // rail folds and the table widens), so the table's own box is narrowed from 760px, 2px at a time, while Used by is
  // kept, and past the point where it is shed: down to the floors' sum (over 600px since the provider's column keeps
  // room for its mark and name) every column has its floor and no more (floors under the words would cut "Key set
  // outside Hoody" and "In use by 2 Bots"). The words are measured in the run's own font, so a floor too small for it fails here.
  await page.setViewportSize({ width: 900, height: 900 });
  await gotoHub(page, '/ai/models', { state: 'many' });
  const table = accountsTable(page);
  await expect(table).toBeVisible({ timeout: 20_000 });
  // As wide as the sweep starts.
  await table.evaluate((tb) => { (tb.parentElement as HTMLElement).style.width = '760px'; });
  await planned(page, 760);
  const used = table.getByRole('columnheader', { name: strings['acc.used'] });
  await expect(used).toBeVisible();
  const row = table.getByRole('row').filter({ hasText: 'Cohere' });
  const uses = row.getByRole('cell', { name: calm['use.bots'].replace('{{bots}}', TWO_BOTS), exact: true });
  await expect(uses).toBeVisible();
  // Every account of this sample has a stored key. The longest way to connect is written into that cell, so its floor is measured with it.
  const how = await row.getByRole('cell', { name: strings['page.accKey'], exact: true }).elementHandle();
  const cut = (td: Element) => [td, ...td.querySelectorAll('*')].some((e) => e.scrollWidth > e.clientWidth + 1);
  let kept = 0;
  let shed = false;
  for (let w = 760; w >= 520; w -= 2) {
    await table.evaluate((tb, px) => { (tb.parentElement as HTMLElement).style.width = `${px}px`; }, w);
    await planned(page, w);
    if ((await used.count()) === 0) { shed = true; break; } // narrower than the floors: a column is shed, the floors no longer hold
    kept++;
    const said = await how!.evaluate((td, words) => {
      const text = document.createTreeWalker(td, NodeFilter.SHOW_TEXT).nextNode()!;
      if (text.nodeValue !== words) text.nodeValue = words;
      return td.isConnected && (td as HTMLElement).innerText.trim();
    }, strings['page.accExternal']);
    expect(said).toBe(strings['page.accExternal']);
    expect(await how!.evaluate(cut), `"${strings['page.accExternal']}" cut at a ${w}px table`).toBe(false);
    expect(await uses.evaluate(cut), `Used by cut at a ${w}px table`).toBe(false);
  }
  expect(kept).toBeGreaterThan(10); // the sweep reached the floors with Used by still there
  expect(shed).toBe(true); // and went past them: every width down to the floors' sum was checked
});

test('@perf Change on the 7k catalogue: time to the chooser\'s first rows (evidence)', async ({ hubPage: page }, info) => {
  // The real chat catalogue (fixture state catalogue7k: 206 providers, 7,042 models). Recorded, never asserted.
  test.skip(process.env.HUB_PERF !== '1', 'HUB_PERF=1 only');
  test.setTimeout(180_000);
  const runs: number[] = [];
  await gotoHub(page, '/ai/models', { state: 'catalogue7k' });
  const change = changeOf(page, 'helper');
  const drawer = page.getByRole('dialog', { name: strings['def.helper'] }); // the list is named by what it chooses for
  for (let i = 0; i < 5; i++) {
    await expect(change).toBeEnabled({ timeout: 60_000 });
    const t0 = await page.evaluate(() => performance.now());
    await change.click();
    await drawer.getByRole('option').first().waitFor({ timeout: 60_000 }); // reason: any first row ends the measure
    runs.push((await page.evaluate(() => performance.now())) - t0);
    await expect(async () => {
      await page.keyboard.press('Escape');
      await expect(drawer).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 30_000 });
  }
  const sorted = [...runs].sort((a, b) => a - b);
  info.annotations.push({ type: 'perf', description: `ai catalogue7k Change→first rows ms: ${runs.map((x) => x.toFixed(0)).join(', ')} (median ${sorted[2]!.toFixed(0)})` });
  expect(runs).toHaveLength(5);
});
