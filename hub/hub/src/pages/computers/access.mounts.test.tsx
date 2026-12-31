// Vitest: "Ask the Agent" about access is mounted on this page: a button of a computer's head while its Access is open (its
// Overview has none), and an entry in the "..." of the list's head. Both open the kit's drawer, and both sit behind the
// rules' own right (resources.proxy_aliases), the list's only when it shows computers.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import ask from '@kit/widgets/AskAgent.strings.en.json';
import { computers } from './fixtures';
import page from './page';
import access from './parts/inside/access/strings.en.json';
import pageStrings from './strings.en.json';

const COLD = { timeout: 30000 };

describe('computers: Ask the Agent about access is mounted', () => {
  it('in a computer’s head on its Access, never on its Overview, opening the drawer with Explain first', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const place = await screen.findByRole('tab', { name: pageStrings['place.access'] }, COLD);
    expect(screen.queryByRole('button', { name: /^Explain/ })).toBeNull();
    expect(screen.queryByRole('button', { name: access.ask })).toBeNull();
    await userEvent.click(place);
    await userEvent.click(await screen.findByRole('button', { name: access.ask }, COLD));
    const d = await screen.findByRole('dialog', undefined, COLD);
    expect(within(d).getByRole('button', { name: ask['aa.explain'] })).toBeInTheDocument();
  }, 60000);

  it('in the "..." of the list, opening the drawer with Explain first', async () => {
    await renderPage(page, { path: '/computers' });
    await screen.findByRole('link', { name: computers[0]!.name }, COLD);
    await userEvent.click(await screen.findByRole('button', { name: pageStrings['head.more'] }, COLD));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(pageStrings['head.askAccess']) }, COLD));
    const d = await screen.findByRole('dialog', undefined, COLD);
    expect(within(d).getByRole('button', { name: ask['aa.explain'] })).toBeInTheDocument();
  }, 60000);

  it('a sign-in that may not see the rules is offered neither', async () => {
    await renderPage(page, { path: '/computers', state: 'limited' });
    await screen.findByRole('link', { name: computers[0]!.name }, COLD);
    await userEvent.click(await screen.findByRole('button', { name: pageStrings['head.more'] }, COLD));
    await waitFor(() => expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0), COLD);
    expect(screen.queryByRole('menuitem', { name: new RegExp(pageStrings['head.askAccess']) })).toBeNull();
  }, 60000);
});
