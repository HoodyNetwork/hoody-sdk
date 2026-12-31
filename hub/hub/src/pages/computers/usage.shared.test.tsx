// The line "Where it runs" on a computer's page says whose CPU, memory and disk these are, by the server's kind, behind the help
// button beside the size. On shared hardware they are the server's, shared by every computer on it, and nothing is reserved for
// one computer. On a whole machine the size reads "4 dedicated cores": there the person's own computers share the machine, and
// "none is reserved for this one" right beside it would read as the opposite. The same with usage off and on.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import overview from './parts/inside/overview/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const WHERE = overview['where.title'];
const T = { timeout: 15_000 };
const where = async (sel: string): Promise<HTMLElement> => {
  await renderPage(page, { path: `/computers?sel=${sel}` });
  return screen.findByRole('region', { name: WHERE }, T);
};
/** What the help button beside the size says; closed again. */
const help = async (line: HTMLElement): Promise<string> => {
  await userEvent.click(within(line).getByRole('button', { name: `About ${WHERE}` }));
  const said = (await screen.findByRole('dialog', {}, T)).textContent ?? '';
  await userEvent.keyboard('{Escape}');
  return said;
};
const RESERVED = /none is reserved/;

describe('computers: usage is shared across the server', () => {
  it('a whole machine: dedicated cores, shared by the person\'s own computers, before and after turning usage on', async () => {
    const line = await where('atlas.00a1');
    expect(line).toHaveTextContent(`4 ${strings['card.dedicated_other']}`);
    expect(await help(line)).toContain(strings['create.dedicatedHelp']);
    await userEvent.click(within(line).getByRole('button', { name: overview['where.usage'] }));
    await within(line).findAllByRole('meter', {}, T);
    const said = await help(line);
    expect(said).toContain(strings['create.dedicatedHelp']);
    expect(said).not.toMatch(RESERVED);
  }, 40_000);

  it('a slice of shared hardware: the server is named, and none is reserved for one computer', async () => {
    const line = await where('borealis.00b2');
    const said = await help(line);
    expect(said).toMatch(RESERVED);
    expect(said).not.toContain(strings['create.dedicatedHelp']);
    expect(line).not.toHaveTextContent(/dedicated/);
  }, 40_000);
});
