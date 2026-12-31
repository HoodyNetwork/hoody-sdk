// Vitest: the computer named beside the code and beside the results leads to that computer on Computers.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

describe('the computer is a link to Computers', () => {
  // "How it runs" stands beside the code and beside the results alike.
  it.each([['the code', ''], ['the results', '&tab=overview']])('the computer beside %s opens that computer', async (_, tab) => {
    const r = await renderPage(page, { state: 'default', path: `/scripts?sel=atlas.00a1~weather.ts${tab}` });
    // The one beside its label "Computer": the frame around the page names the computer too.
    const fact = (await screen.findByText(strings['fact.computer'], { selector: 'span' }, { timeout: 15_000 })).parentElement!;
    await userEvent.click(within(fact).getByRole('button', { name: strings['computer.open'].replace('{{name}}', 'atlas') }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/computers'));
    expect(JSON.stringify(r.router.state.location.search)).toContain('atlas.0000000000a1');
  });
});
