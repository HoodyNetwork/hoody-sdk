// A computer's and its server's ids are for a support ticket or a script: they stand under Details in the computer's Settings,
// shown shortened as every id in the Hub, each with a copy of the whole one. The computer's own id also stands in the head,
// under its name: a few characters of its start and end, and a press to copy it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const LONG = { timeout: 20000 };
const atlas = computers.find((c) => c.name === 'atlas')!;
const fact = async (label: string) => {
  const details = (await screen.findByRole('heading', { name: strings['facts.title'] }, LONG)).closest('section') as HTMLElement;
  return within(details).getByText(label, { selector: 'li span' }).nextElementSibling as HTMLElement;
};

describe('the ids of a computer', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('Details: the computer\'s id shortened, the server by its name; each copies the whole id', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=settings' });
    const wrote = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const computer = await fact(strings['head.computerId']);
    expect(computer).toHaveTextContent(`${atlas.id.slice(0, 4)}…${atlas.id.slice(-4)}`);
    await userEvent.click(within(computer).getAllByRole('button').at(-1)!);
    expect(wrote).toHaveBeenLastCalledWith(atlas.id);
    expect(await fact(strings['fact.server'])).toHaveTextContent('Swift Otter');
    const server = await fact(strings['fact.serverIdLine']);
    expect(server).toHaveTextContent(`${atlas.server_id!.slice(0, 4)}…${atlas.server_id!.slice(-4)}`);
    await userEvent.click(within(server).getAllByRole('button').at(-1)!);
    expect(wrote).toHaveBeenLastCalledWith(atlas.server_id);
    expect(document.body.textContent).not.toContain(atlas.id);
  }, 60000);

  it('the head says the name and, once, the computer\'s own id shortened; a press copies the whole', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const wrote = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const head = (await screen.findByRole('heading', { level: 1, name: 'atlas' }, LONG)).closest('header') as HTMLElement;
    const short = `${atlas.id.slice(0, 4)}…${atlas.id.slice(-4)}`;
    // No other id beside it, the server's for one, and never the whole one.
    expect(head.textContent?.match(/[0-9a-f]{4}…[0-9a-f]{4}/g)).toEqual([short]);
    expect(head.textContent).not.toContain(atlas.id);
    await userEvent.click(within(head).getByText(short).closest('button') as HTMLElement);
    expect(wrote).toHaveBeenLastCalledWith(atlas.id);
  }, 60000);
});
