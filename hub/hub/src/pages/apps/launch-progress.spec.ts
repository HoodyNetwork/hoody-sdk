import { expect, test } from '@playwright/test';
import { gotoHub, hubUrl } from '@app/e2e';
import strings from './strings.en.json';

test('Programs shows the launch step, elapsed time, output and retry', async ({ page }) => {
  const origin = new URL(hubUrl('/programs')).origin;
  await page.context().route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await gotoHub(page, '/programs?tab=apps&appsel=c3d4e5');
  await expect(page.getByRole('heading', { name: 'Firefox' })).toBeVisible();
  await page.addScriptTag({ type: 'module', content: `
    import { ops } from '/src/pages/apps/parts/ops.ts';
    ops.patch('c3d4e5', { state: 'starting', phase: 'create' });
  ` });
  await expect(page.getByText(/Setting up the app’s terminal… \(\d+ min \d+ s\)/)).toBeVisible();
  await expect(page.getByText(strings['launch.slow'])).toBeVisible();
  await expect(page.getByRole('link', { name: strings['launch.output'] })).toBeVisible();
  await page.addScriptTag({ type: 'module', content: `
    import { ops } from '/src/pages/apps/parts/ops.ts';
    ops.patch('c3d4e5', { state: 'exited', exitCode: 7 });
  ` });
  await expect(page.getByText(strings['launch.exit'].replace('{{code}}', '7'))).toBeVisible();
  await expect(page.getByRole('button', { name: strings['act.retry'], exact: true })).toBeVisible();
});
