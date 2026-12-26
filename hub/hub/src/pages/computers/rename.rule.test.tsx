// Rename says at the field which names are allowed, before anything is sent: a name with a space, two letters or an
// umlaut was sent, refused by the API, and the dialog said only "This didn't go through".
import { answers, reply } from '@core';
import { interpolate } from '@kit';
import { expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

it('a name the API refuses is named at the field and never sent; an allowed one goes out', async () => {
  const sent: string[] = [];
  await renderPage(page, {
    path: '/computers?sel=atlas.00a1&tab=ports',
    rules: [reply(routes.rename, (r) => { sent.push(String((r.body as { name?: string } | undefined)?.name ?? '')); return answers.ok({ data: {} }); })],
  });
  await userEvent.click(await screen.findByRole('button', { name: interpolate(strings['menu.actions'], { name: 'atlas' }) }, { timeout: 8000 }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.rename'] }));
  const d = await screen.findByRole('alertdialog');
  const field = within(d).getByRole('textbox', { name: strings['rename.label'] });
  const go = within(d).getByRole('button', { name: strings['rename.go'] });
  // The name it has: the rule is a hint, not an error.
  expect(d).toHaveTextContent(strings['rename.help']);
  expect(field).not.toHaveAttribute('aria-invalid', 'true');

  for (const name of ['my new laptop', 'ab', 'Büro']) {
    await userEvent.clear(field);
    expect(field, 'an empty field is no error yet').not.toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(field, name);
    expect(field, name).toHaveAttribute('aria-invalid', 'true');
    expect(field, name).toHaveAccessibleDescription(expect.stringContaining(strings['field.nameRule']));
    expect(go, name).toBeDisabled();
  }

  await userEvent.clear(field);
  await userEvent.type(field, 'my-new-laptop');
  expect(field).not.toHaveAttribute('aria-invalid', 'true');
  await userEvent.click(go);
  await waitFor(() => expect(sent).toEqual(['my-new-laptop']), { timeout: 8000 });
}, 40000);
