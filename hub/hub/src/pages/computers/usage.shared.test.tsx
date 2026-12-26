// The Usage section says whose CPU, memory and disk these are, by the server's kind. On shared hardware they are the
// server's, shared by every computer on it, and nothing is reserved for one computer. On a whole machine the CPU reads
// "4", with "dedicated cores" under it: there the person's own computers share the machine, and "none is reserved for this one" right
// under it would read as the opposite. It is the section's one-sentence description: the same with usage off and on.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const usage = async (sel: string): Promise<HTMLElement> => {
  await renderPage(page, { path: `/computers?sel=${sel}` });
  const title = await screen.findByRole('heading', { name: strings['ov.status'] }, { timeout: 8000 });
  return title.closest('#status[role="group"]') as HTMLElement;
};
const RESERVED = /none is reserved/;

describe('computers: usage is shared across the server', () => {
  it('a whole machine: dedicated cores, shared by the person\'s own computers, before and after turning usage on', async () => {
    const section = await usage('atlas.00a1');
    expect(within(section).getByText('4', { selector: 'dd' })).toBeVisible();
    expect(within(section).getByText(strings['card.dedicated_other'])).toBeVisible();
    expect(within(section).getByText(strings['create.dedicatedHelp'])).toBeVisible();
    await userEvent.click(within(section).getByRole('switch', { name: strings['usage.show'] }));
    await within(section).findAllByRole('meter', {}, { timeout: 8000 });
    expect(within(section).getAllByText(strings['create.dedicatedHelp'])).toHaveLength(1);
    expect(within(section).queryByText(RESERVED)).toBeNull();
  });

  it('a slice of shared hardware: the server is named, and none is reserved for one computer', async () => {
    const section = await usage('borealis.00b2');
    expect(within(section).getByText(RESERVED)).toBeVisible();
    expect(within(section).queryByText(strings['create.dedicatedHelp'])).toBeNull();
    expect(within(section).queryByText(/dedicated/)).toBeNull();
  });
});
