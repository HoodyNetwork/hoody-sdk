// Get a computer, SSH key field: a line above the field says SSH is optional, because the terminal and the agent stand in the Hub.
// Both come with the Hoody kit, so with the kit off the line is gone (create.copy-choice: no help line promises a browser terminal
// without the kit). There is no computer yet, so the line has no ways.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { toPlace } from './create.testkit';
import tip from './parts/ssh/SshTip.strings.en.json';
import page from './page';
import strings from './strings.en.json';

async function openMore() {
  await renderPage(page, { path: '/computers' });
  await userEvent.click(await screen.findByRole('button', { name: strings['action.get'] }, { timeout: 8000 }));
  const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 });
  await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
  return d;
}

describe('create: the SSH key is optional', () => {
  it('one line says so, without a way to a computer that is not there yet', async () => {
    const d = await openMore();
    await toPlace(d, strings['create.ssh']);
    expect(within(d).getByRole('textbox', { name: strings['create.ssh'] })).toBeInTheDocument();
    expect(within(d).getAllByText(tip.tip)).toHaveLength(1);
    expect(within(d).queryByText(tip.terminal)).toBeNull();
    expect(within(d).queryByText(strings['create.sshOptional'])).toBeNull();
  }, 40000);

  it('with the Hoody kit off there is no browser terminal, so the line is gone', async () => {
    const d = await openMore();
    await userEvent.click(within(d).getByRole('switch', { name: new RegExp(strings['create.hoodyKit']) }));
    const ask = await screen.findByRole('alertdialog', {}, { timeout: 4000 });
    await userEvent.click(within(ask).getByRole('button', { name: strings['create.kitOffGo'] }));
    await toPlace(d, strings['create.ssh']);
    expect(within(d).getByRole('textbox', { name: strings['create.ssh'] })).toBeInTheDocument();
    expect(within(d).queryByText(tip.tip)).toBeNull();
    expect(within(d).queryByText(strings['create.sshOptional'])).toBeNull();
  }, 40000);
});
