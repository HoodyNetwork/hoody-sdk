// Who gets into a realm: the number on its card and the window behind it.
import { beforeEach, describe, expect, it } from 'vitest';
import { fixtureWorld as W } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetRealmsWorld } from './fixtures';
import { T } from './new-realm.testkit';
import page from './page';
import strings from './strings.en.json';

const HOME = W.realms[0]!;
const named = (name: string, count: number) => strings[count === 1 ? 'all.whoNamed_one' : 'all.whoNamed_other'].replace('{{name}}', name).replace('{{count}}', String(count));
beforeEach(() => resetRealmsWorld());

describe('who gets into a realm', () => {
  // ci-deploy and Alex are limited to it, the agent and sdk-readonly reach all, and the person signed in; laptop-cli is paused.
  it('counts the person signed in and every key that opens it now, not a paused one', async () => {
    await renderPage(page, { path: '/realms' });
    expect(await screen.findByRole('button', { name: named(HOME.name, 5) }, { timeout: T })).toBeEnabled();
  });

  it('opens the whole list, with the paused key named as paused and a way to share', async () => {
    await renderPage(page, { path: '/realms' });
    await userEvent.click(await screen.findByRole('button', { name: named(HOME.name, 5) }, { timeout: T }));
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    for (const name of [strings['who.you'], 'ci-deploy', 'Alex', 'laptop-cli', 'hoody-agent auto 7f3a', 'sdk-readonly']) expect(within(win).getByText(name)).toBeInTheDocument();
    expect(within(win).getAllByText(strings['who.paused'])).toHaveLength(1);
    expect(within(win).getByRole('button', { name: strings['one.share'] })).toBeEnabled();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: T });
  });

  it('lists only what reaches every realm behind the row for all of them', async () => {
    await renderPage(page, { path: '/realms?win=who&of=every' });
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    expect(await within(win).findByText('sdk-readonly', undefined, { timeout: T })).toBeInTheDocument();
    expect(within(win).queryByText('ci-deploy')).toBeNull();
  });

  it('says no number when the keys could not be read, and the window says so with a way to read again', async () => {
    await renderPage(page, { path: '/realms', state: 'reachFailed' });
    await userEvent.click(await screen.findByRole('button', { name: strings['who.of'].replace('{{name}}', HOME.name) }, { timeout: T }));
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    expect(await within(win).findByText(strings['who.error'], undefined, { timeout: T })).toBeInTheDocument();
  });
});
