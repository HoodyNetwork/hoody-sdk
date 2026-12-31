// Vitest: a note lives in its computer's group header:
// on the scripts list, what one computer says about its scripts (turned off, private, no answer, an older Scripts
// program) sits directly in that computer's group header meta (never a grey slab row wedged under the header, and
// never a list above the table). A computer with nothing to list still gets its group header with its reason; the
// note does not name the computer again (its group header does).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import stateStrings from '@kit/states/strings.en.json';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const table = () => screen.findByRole('table', { name: strings.title }, { timeout: 5000 });
// As a screen reader gets them: the letter in a computer's square and its flag are drawings (aria-hidden).
const rowsText = () => [...document.querySelectorAll('table tbody tr')].map((tr) => {
  const read = tr.cloneNode(true) as HTMLElement;
  read.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove());
  return read.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}).filter(Boolean);
const S = strings as Record<string, string>;

describe('the scripts list: each computer\'s problem in its own group header', () => {
  it('turned off, private and older-program computers each say so in their own group header, with no wedged note band', async () => {
    await renderPage(page);
    const tbl = await table();
    await within(tbl).findAllByRole('row', { name: /Weather lookup/ });
    const texts = rowsText();
    for (const [name, key] of [['borealis', 'group.problem.old'], ['cedar', 'group.problem.off'], ['harbor', 'group.problem.private']] as const) {
      expect(S[key], `${key} is a string`).toBeTruthy();
      const head = texts.findIndex((x) => x.startsWith(name));
      expect(head, `${name} has its group`).toBeGreaterThan(-1);
      expect(texts[head], `${name}'s group header carries its reason`).toContain(S[key]);
      // The group header names the computer: its note does not, and it is said once (no list above the table too).
      expect(S[key]).not.toContain('{{name}}');
      expect(screen.getAllByText(S[key]!)).toHaveLength(1);
    }
    // No wedged note slab rows anywhere in the table body.
    expect(document.querySelectorAll('table tbody tr [data-group-note]')).toHaveLength(0);
  });

  it('a computer with nothing to list keeps its group header with its reason', async () => {
    await renderPage(page);
    await within(await table()).findAllByRole('row', { name: /Weather lookup/ });
    const texts = rowsText();
    const cedar = texts.findIndex((x) => x.startsWith('cedar'));
    const harbor = texts.findIndex((x) => x.startsWith('harbor'));
    // cedar (off) then harbor (private): each group header carries its own reason directly with no slab row in between.
    expect(harbor - cedar).toBe(1);
  });

  it('a computer that keeps its scripts private has the place where that is changed behind the words', async () => {
    const { router } = await renderPage(page);
    const row = within(await table());
    await row.findAllByRole('row', { name: /Weather lookup/ });
    const way = row.getByRole('button', { name: stateStrings['computer.openAccess'] });
    expect(way.closest('tr')).toHaveTextContent(S['group.problem.private']!);
    await userEvent.click(way);
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers'));
    expect(router.state.location.search).toMatchObject({ sel: expect.stringMatching(/^harbor/), tab: 'permissions' });
  });

  // With no script at all the table draws its empty state and no group, so the notes name their computer
  // quietly above the list.
  it('with no script anywhere, the off computer still says so, naming itself, beside the empty state', async () => {
    await renderPage(page, { state: 'emptyOff' });
    const note = await screen.findByText(`cedar: ${S['group.problem.off']}`, undefined, { timeout: 5000 });
    expect(note.closest('[data-group-notes-empty]')).not.toBeNull();
    expect(screen.getByText(strings['empty.title'])).toBeInTheDocument();
    expect(screen.queryByText(/^atlas: /)).toBeNull();
  });
});
