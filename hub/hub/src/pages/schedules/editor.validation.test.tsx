// Vitest: a new command schedule keeps Create enabled and validates Command on edit or press. Typing a command and
// erasing it leaves the field's own error; dropping the command for the agent step and coming back starts the form
// fresh, with no error on a Command field nobody has touched since.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const cmdChoice = () => screen.findByRole('button', { name: new RegExp(`^${strings['new.cmd']}`) });
const cmdField = () => screen.findByRole('textbox', { name: new RegExp(`^${strings['e.cmd']}`) });

describe('validation on a new command schedule', () => {
  it('a command typed and erased: the field says why', async () => {
    await renderPage(page, { path: '/schedules?edit=new' });
    await userEvent.click(await cmdChoice());
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByText(strings['e.badCmd'])).toBeNull();
    const cmd = await cmdField();
    await userEvent.type(cmd, 'x');
    await userEvent.clear(cmd);
    expect(within(dialog).getAllByText(strings['e.badCmd'])).toHaveLength(1);
    expect(cmd).toHaveAttribute('aria-invalid', 'true');
  });

  it('a command dropped for the agent step: back on the form, a typed name leaves Command untouched without an error until submit', async () => {
    await renderPage(page, { path: '/schedules?edit=new' });
    await userEvent.click(await cmdChoice());
    await userEvent.type(await cmdField(), 'rm -rf /tmp/cache');
    await userEvent.click(screen.getByRole('button', { name: strings['new.back'] }));
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['new.agent']) }));
    const ask = await screen.findByRole('alertdialog', { name: strings['new.leaveCmd'] });
    await userEvent.click(within(ask).getByRole('button', { name: strings['new.leaveCmdGo'] }));
    const drawer = await screen.findByRole('dialog', { name: strings['new.agentTitle'] });
    await userEvent.click(within(drawer).getByRole('button', { name: strings['new.back'] }));
    await userEvent.click(await cmdChoice());
    await userEvent.type(screen.getByRole('textbox', { name: new RegExp(`^${strings['e.name']}`) }), 'nightly');
    const cmd = await cmdField();
    expect(cmd).toHaveValue('');
    expect(cmd).not.toHaveAttribute('aria-invalid', 'true');
    expect(within(screen.getByRole('dialog')).queryByText(strings['e.badCmd'])).toBeNull();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: strings['ed.create'] }));
    expect(within(screen.getByRole('dialog')).getAllByText(strings['e.badCmd'])).toHaveLength(1);
    expect(cmd).toHaveAttribute('aria-invalid', 'true');
  });
});
