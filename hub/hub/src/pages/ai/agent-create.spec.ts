import { expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './agents/strings.en.json';
import tools from './agents/toolNames.strings.en.json';

test('the empty Agents view invites creation and shows the agent after saving', async ({ page }) => {
  await gotoHub(page, '/ai/agents', { state: 'emptyAgents' });
  await expect(page.getByText(strings['create.empty'])).toBeVisible();
  await page.getByRole('button', { name: strings['create.open'], exact: true }).click();
  const dialog = page.getByRole('dialog', { name: strings['create.open'] });
  await expect(dialog.getByRole('button', { name: strings['create.submit'] })).toBeDisabled();
  await dialog.getByRole('textbox', { name: strings['create.name'], exact: true }).fill('team-notes');
  await dialog.getByRole('textbox', { name: strings['create.description'], exact: true }).fill('Summarize team notes');
  await dialog.getByRole('textbox', { name: strings['create.instructions'], exact: true }).fill('Summarize the main decisions and open questions.');
  await dialog.getByRole('button', { name: strings['model.change'] }).click();
  const models = page.getByRole('dialog', { name: strings['model.change'] });
  await expect(models).toBeVisible();
  await expect(models.getByText(strings['ov.modelInherits'], { exact: true })).toBeVisible();
  await expect(models.getByText(strings['create.modelInheritsHelp'], { exact: true })).toBeVisible();
  await models.getByText('Hoody Free', { exact: true }).click();
  await expect(models).toBeHidden();
  await dialog.getByRole('button', { name: strings['create.chooseTools'] }).click();
  for (const label of [tools['name.read_file'], tools['name.grep']]) {
    await dialog.getByText(label, { exact: true }).click();
    await expect(dialog.getByRole('checkbox', { name: label })).toBeChecked();
  }
  await dialog.getByRole('button', { name: strings['create.submit'] }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row', { name: /team-notes/ })).toBeVisible();
  await expect(page.getByRole('button', { name: strings['create.open'], exact: true })).toHaveCount(1);
});

test('the Tools checklist has one visible label and an accessible group name', async ({ page }) => {
  await gotoHub(page, '/ai/agents', { state: 'emptyAgents' });
  await page.getByRole('button', { name: strings['create.open'], exact: true }).click();
  const dialog = page.getByRole('dialog', { name: strings['create.open'] });
  await dialog.getByRole('button', { name: strings['create.chooseTools'] }).click();
  await expect(dialog.getByRole('checkbox', { name: tools['name.read_file'] })).toBeVisible();
  await expect(dialog.getByRole('group', { name: strings['create.tools'], exact: true })).toBeVisible();
  await expect(dialog.getByText(strings['create.tools'], { exact: true })).toHaveCount(1);
});

test('a reserved name gets create-specific guidance', async ({ page }) => {
  await gotoHub(page, '/ai/agents', { state: 'emptyAgents' });
  await page.getByRole('button', { name: strings['create.open'], exact: true }).click();
  const dialog = page.getByRole('dialog', { name: strings['create.open'] });
  await dialog.getByRole('textbox', { name: strings['create.name'], exact: true }).fill('bot');
  await dialog.getByRole('button', { name: strings['create.submit'] }).click();
  await expect(dialog.getByText(strings['create.invalid'])).toBeVisible();
  await dialog.getByRole('textbox', { name: strings['create.name'], exact: true }).clear();
  await expect(dialog.getByText(strings['create.invalid'])).toBeHidden();
  await expect(dialog.getByText(strings['create.enterName'])).toBeVisible();
});

test('a computer with an older agent asks for an update', async ({ page }) => {
  await gotoHub(page, '/ai/agents', { state: 'agentCreateUnavailable' });
  await page.getByRole('button', { name: strings['create.open'], exact: true }).click();
  const dialog = page.getByRole('dialog', { name: strings['create.open'] });
  await dialog.getByRole('textbox', { name: strings['create.name'], exact: true }).fill('team-notes');
  const submit = dialog.getByRole('button', { name: strings['create.submit'] });
  await submit.click();
  await expect(dialog.getByText(strings['create.unsupported'])).toBeVisible();
  await dialog.getByRole('textbox', { name: strings['create.description'], exact: true }).fill('Summarize team notes');
  await expect(dialog.getByText(strings['create.unsupported'])).toBeVisible();
  await expect(submit).toBeDisabled();
});
