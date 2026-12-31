// What the page says about files, cost, drafts and stopping, by who does the work: a Bot that works by itself in the folder, or the Feed
// that only writes drafts. The same sentence for both would be false for one of them.
import { fixtureWorld } from '@core';
import { cryptIdleForTests } from '@core/cryptStore';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { moreButton } from './testRig';
import { botWorks } from './words';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import run from './parts/Run.strings.en.json';

const SOON = { timeout: 12_000 };
beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });

const open = (state: string, path = '/feed') => renderPage(page, { state, path });
const start = (): string => document.querySelector('[data-feed-start]')?.textContent ?? document.body.textContent ?? '';

describe('who does the work', () => {
  it('is a Bot only where one gets the answers; an older agent does not say it', () => {
    const settings = (dispatch?: 'auto' | 'off') => ({ bots: ['chief'], settings: { dispatch } }) as unknown as Parameters<typeof botWorks>[0];
    expect(botWorks(settings('auto'))).toBe(true);
    expect(botWorks(settings('off'))).toBe(false);
    expect(botWorks(settings())).toBe(false);
    expect(botWorks({ ...settings('auto'), bots: [] })).toBe(false);
  });
});

describe('switching Feeds off for the computer', () => {
  it('asks first, says it is about every Feed, and the page then has the way back', async () => {
    await renderPage(page, { state: 'running', path: '/feed?sheet=settings', shell: { realms: [], realmId: 'all', computers: [{ id: fixtureWorld.current.id, name: fixtureWorld.current.name }] } });
    const sheet = within(await screen.findByRole('dialog', { name: 'Settings' }, SOON));
    await userEvent.click(sheet.getByRole('button', { name: /^More/ }));
    expect(sheet.getByText(interpolate(strings['set.off'], { name: fixtureWorld.current.name }))).toBeVisible();
    await userEvent.click(sheet.getByRole('button', { name: strings['set.offPress'] }));
    const asked = within(await screen.findByRole('alertdialog', undefined, SOON));
    expect(asked.getByText(interpolate(strings['set.offTitle'], { name: 'atlas' }))).toBeVisible();
    expect(asked.getByText(/^Every Feed here stands still, not only this one\./)).toBeVisible();
    expect(engineOf('running')!.enabled).toBe(true);
    await userEvent.click(asked.getByRole('button', { name: strings['set.offDo'] }));
    await expect.poll(() => engineOf('running')!.enabled, SOON).toBe(false);
    await userEvent.click(await screen.findByRole('button', { name: strings['off.on'] }, SOON));
    await expect.poll(() => engineOf('running')!.enabled, SOON).toBe(true);
  });
});

describe('before Start', () => {
  it('a Bot will work: it is named, with the folder and who pays its work, without opening anything', async () => {
    await open('newWorks');
    await expect.poll(start, SOON).toContain('works by itself and can change files in this folder.');
    expect(start()).toContain('works with its own model, and its cost is separate.');
    expect(screen.getByRole('link', { name: strings['start.botAsks'] })).toHaveAttribute('href', expect.stringMatching(/\/bots\?sel=.+settings=guardrails/));
  });
  it('the Feed writes drafts: no word about a Bot that changes files', async () => {
    await open('new');
    await expect.poll(start, SOON).toContain('Costs nothing until you press.');
    expect(document.querySelector('[data-feed-works]')).toBeNull();
    expect(start()).not.toContain('works with its own model');
  });
});

describe('in the settings', () => {
  const settings = async (state: string) => {
    await open(state, '/feed?sheet=settings');
    return within(await screen.findByRole('dialog', { name: 'Settings' }, SOON));
  };
  it('a Bot works: the folder, the cost, the limit and deleting say so', async () => {
    const dialog = await settings('chief');
    expect(await dialog.findByText(strings['start.folderHelpWorks'], undefined, SOON)).toBeInTheDocument();
    expect(dialog.queryByText(strings['start.folderHelp'])).toBeNull();
    expect(dialog.getByText(strings['set.cost.botsPay'])).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: /^More/ }));
    expect(dialog.getByText(strings['set.limitBots'])).toBeInTheDocument();
    expect(dialog.getByText(`${strings['set.deleteHelp']} ${strings['set.goneWorks']}`)).toBeInTheDocument();
  });
  it('the Feed writes drafts: nothing reaches the folder before Put in, and no Bot is named', async () => {
    const dialog = await settings('onlyAsks');
    expect(await dialog.findByText(strings['start.folderHelp'], undefined, SOON)).toBeInTheDocument();
    expect(dialog.queryByText(strings['set.cost.botsPay'])).toBeNull();
    await userEvent.click(dialog.getByRole('button', { name: /^More/ }));
    expect(dialog.queryByText(strings['set.limitBots'])).toBeNull();
    expect(dialog.getByText(strings['set.deleteHelp'])).toBeInTheDocument();
  });
});

describe('while it runs', () => {
  it('at the limit a Bot at work goes on, and the line says so; without one it does not', async () => {
    const { unmount } = await open('limitWorks');
    await expect.poll(() => document.querySelector('[data-feed-line]')?.textContent, SOON).toContain(strings['stand.limitBots']);
    unmount();
    dropDecks();
    await open('dailyLimit');
    await expect.poll(() => document.querySelector('[data-feed-line]')?.textContent, SOON).toContain('50 cents');
    expect(document.querySelector('[data-feed-line]')).not.toHaveTextContent(strings['stand.limitBots']);
  });
  it('Made says whose work it shows', async () => {
    await open('chief', '/feed?sheet=made');
    expect(await screen.findByText(strings['made.emptyWorks'], undefined, SOON)).toBeVisible();
    expect(screen.queryByText(strings['made.empty'])).toBeNull();
  });
});

describe('Not sure', () => {
  it('marks a suggested answer, decides nothing, and the card stays open', async () => {
    await open('played');
    const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
    const press = await screen.findAllByRole('button', { name: run['card.unsure'] }, SOON);
    const title = now().getAttribute('aria-label');
    const decided = engineOf('played')!.feeds[0]!.places.filter((p) => p.state === 'decided').length;
    await userEvent.click(press[0]!);
    await expect.poll(() => now().querySelector('[data-feed-advice], [data-feed-takes]')?.textContent ?? '', SOON).not.toBe('');
    await expect.poll(() => now().querySelector('[data-feed-takes]')?.textContent ?? now().querySelector('[data-feed-advice]')?.textContent, SOON).not.toBe(run['card.asking']);
    expect(now().getAttribute('aria-label')).toBe(title);
    expect(within(now()).queryByRole('button', { name: run['card.unsure'] })).toBeNull();
    expect(engineOf('played')!.feeds[0]!.places.filter((p) => p.state === 'decided')).toHaveLength(decided);
    expect(moreButton()).not.toBeNull();
  });
});
