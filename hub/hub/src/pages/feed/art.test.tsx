// The Feed's drawings: which one stands in which empty place, that none stands in the card of a question, and that a screen
// reader hears nothing of them. How they are drawn is tested in the kit (kit/drawings/Drawing.test.tsx). Last, the buttons under
// the drawing of an agent too old.
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, versionRoute } from '@core';
import { Drawing, artComputerStarting, artDrafts, artFeed, artLostPage, artNotebook, type ShellData } from '@kit';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); resetRestarts(); });

type Art = Parameters<typeof Drawing>[0]['art'];
/** What a drawing looks like as markup, to know it again on the page. */
const looks = (art: Art): string => {
  const { container, unmount } = render(<Drawing art={art} />);
  const { innerHTML } = container.querySelector('svg')!;
  unmount();
  return innerHTML;
};
/** The drawings of what lies in front: an open view, else the card on the screen, else the page. The cards behind keep theirs. */
const shown = (): Element[] => [...(document.querySelector('[role="dialog"]') ?? document.querySelector('[data-now]') ?? document).querySelectorAll('[data-drawing]')];
const words = (text: string | RegExp) => screen.findByText(text, undefined, { timeout: 5000 });

describe('the drawings of the Feed', () => {
  it.each([
    ['an agent too old', 'old', '/feed', "This computer's agent is too old for the Feed.", artFeed],
    ['switched off', 'off', '/feed', 'The Feed is switched off on this computer.', artFeed],
    ['a Feed that is gone', 'running', '/feed?feed=nothing', 'This Feed is not here any more.', artLostPage],
    ['nothing finished yet', 'running', '/feed?sheet=made', 'Nothing is finished yet. The first draft comes after a few answers.', artDrafts],
    ['nothing learned yet', 'running', '/feed?sheet=learned', 'Nothing yet. Press Improve to say what should be different.', artNotebook],
    ['nothing new to ask', 'nothingNew', '/feed', 'Nothing new right now.', artFeed],  ] as const)('%s: one drawing, its own, and hidden from a screen reader', async (_, state, path, says, art) => {
    const look = looks(art);
    await renderPage(page, { state, path });
    await words(says);
    // The one of a computer that is too old comes in a file of its own (kit/drawings/ShellPicture.tsx).
    await expect.poll(() => shown().map((x) => x.innerHTML), { timeout: 5000 }).toEqual([look]);
    expect(shown()[0]!.getAttribute('aria-hidden')).toBe('true');
  });

  it('while the computer restarts: the computer that starts', async () => {
    const look = looks(artComputerStarting);
    let down = false;
    const atlas: ShellData = { realms: [], realmId: 'r1', computers: [{ id: fixtureWorld.computers[0]!.id, name: 'atlas', running: true }] };
    await renderPage(page, { state: 'firstFeed', path: '/feed', shell: atlas, rules: [
      reply(versionRoute, () => (down ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }))),
      reply(computerLifecycleRoute, () => { down = true; return answers.ok({ status: 'success', data: {} }); }),
    ] });
    await userEvent.click(await screen.findByRole('button', { name: 'Restart atlas' }, { timeout: 5000 }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
    await words('Restarting atlas');
    await expect.poll(() => shown().map((x) => x.innerHTML), { timeout: 5000 }).toEqual([look]);
  }, 30_000);

  it('a question that is being answered has none beside it', async () => {
    await renderPage(page, { state: 'running', path: '/feed' });
    await words('Installs are flat. Start with a landing page?');
    expect(shown()).toEqual([]);
  });
});

it('a restart that was refused: one Check again, not two', async () => {
  const atlas: ShellData = { realms: [], realmId: 'r1', computers: [{ id: fixtureWorld.computers[0]!.id, name: 'atlas', running: true }] };
  await renderPage(page, { state: 'firstFeed', path: '/feed', shell: atlas, rules: [
    reply(versionRoute, () => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] })),
    reply(computerLifecycleRoute, () => answers.refused(409, 'CONFLICT')),
  ] });
  await userEvent.click(await screen.findByRole('button', { name: 'Restart atlas' }, { timeout: 5000 }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
  await words('atlas was not restarted. Nothing changed.');
  expect(screen.getAllByRole('button', { name: 'Check again' })).toHaveLength(1);
}, 30_000);
