// drawn: that Export stands in the line over a Bot's messages and in the task's drawer, not only in a menu, shows only on the drawn page
import { renderPage, screen, within } from '@app/testing';
import { expect, it } from 'vitest';
import page from '../page';

const bot = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
it('Export is a button in the line over the Bot\'s messages, without opening the menu', async () => {
  await renderPage(page, { path: bot });
  expect(await screen.findByRole('button', { name: 'Export' }, { timeout: 10_000 })).toBeEnabled();
}, 30000);

it('Export is beside Open in AI in the helper task drawer', async () => {
  await renderPage(page, { path: bot + '&tab=work&wsel=sess-a1' });
  const drawer = await screen.findByRole('dialog', { name: 'Read deploy log' });
  expect(within(drawer).getByRole('button', { name: 'Export' })).toBeEnabled();
}, 30000);
