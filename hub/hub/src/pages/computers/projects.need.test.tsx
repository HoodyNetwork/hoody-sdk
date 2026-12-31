// New project: Make project is off while the name is empty, and the footer says so. A project always has a color: a typed code
// that is none never leaves the color list, which says what is wrong with it.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import cp from '@kit/forms/ColorPicker.strings.en.json';
import { projectSends } from './fixtures';
import page from './page';
import strings from './strings.en.json';

async function openNew(): Promise<HTMLElement> {
  projectSends.length = 0;
  await renderPage(page, { path: '/computers/projects' });
  await userEvent.click(await screen.findByRole('button', { name: strings['proj.new'] }, { timeout: 8000 }));
  return screen.findByRole('dialog', { name: strings['projd.newTitle'] });
}
const go = (d: HTMLElement) => within(d).getByRole('button', { name: strings['projd.create'] });

describe('computers: New project says what is missing', () => {
  it('an empty name: the footer asks for it; typed, the line goes and the button is on', async () => {
    const d = await openNew();
    expect(go(d)).toBeDisabled();
    expect(within(d).getByText(strings['projd.needName'])).toBeInTheDocument();
    await userEvent.type(within(d).getByLabelText(strings['projd.name']), 'Night jobs');
    await waitFor(() => expect(go(d)).toBeEnabled());
    expect(within(d).queryByText(strings['projd.needName'])).toBeNull();
    expect(within(d).queryByText(strings['projd.needColor'])).toBeNull();
    expect(projectSends).toHaveLength(0);
  }, 40000);

  it('a code that is no colour: the color list says so and stays open, and the project keeps the color it had', async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings['projd.name']), 'Night jobs');
    await waitFor(() => expect(go(d)).toBeEnabled());
    const field = within(d).getByRole('button', { name: new RegExp(`${cp['cp.any']}$`) });
    const had = field.textContent;
    await userEvent.click(field);
    const list = await screen.findByRole('dialog', { name: cp['cp.any'] });
    const box = within(list).getByRole('textbox', { name: cp['cp.hex'] });
    await userEvent.clear(box);
    await userEvent.type(box, 'zz{Enter}');
    expect(await within(list).findByRole('alert')).toHaveTextContent(cp['cp.hexInvalid']);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: cp['cp.any'] })).toBeNull());
    expect(field.textContent).toBe(had);
    expect(go(d)).toBeEnabled();
    expect(projectSends).toHaveLength(0);
  }, 40000);
});
