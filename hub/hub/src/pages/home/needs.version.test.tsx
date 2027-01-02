// Needs you: a new version is one line, for one computer with its restart, for several with the window where they are ticked.
import { describe, expect, it } from 'vitest';
import { fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { beginRestart, fixtureWorld, type VersionFact } from '@core';
import words from '@kit/states/RestartComputer.strings.en.json';
import { needsItems, type NewVersion, type Waiting } from './logic';
import page from './page';
import './testWaits';

const fact = (id: string): VersionFact => ({ id, at: 1, started: null, programs: { running: '20261224-101112', newest: '20261228-124500', ready: true }, later: false });
const waits = (name: string): NewVersion => ({ id: name, name, handle: `${name}.0001`, target: { project: { id: 'p' }, container: { id: name } }, fact: fact(name) });
const who: Waiting[] = [{ kind: 'bot', id: 'b', name: 'Chief', href: '/bots?sel=b', why: 'answer' }];
const line = () => document.querySelector<HTMLElement>('[data-need="version"]');
const drawn = async () => {
  await waitFor(() => expect(line()).not.toBeNull(), { timeout: 8000 });
  return line()!;
};

describe('needs you: a new version', () => {
  it('stands first, so it is never behind "Show more", and counts', () => {
    const items = needsItems({ botsWaiting: 1, computers: [{ name: 'ember', handle: 'ember.0002' }], held: [], sending: 0, who, needNotices: [{ id: 'n', title: 'N', line: '', href: '/n' }], versions: [waits('atlas'), waits('fjord')] });
    expect(items.map((i) => i.key)).toEqual(['version', 'computers', 'who:b', 'notice:n']);
    expect(items[0]!.count).toBe(2);
    expect(needsItems({ botsWaiting: 0, computers: [], held: [], sending: 0, versions: [] })).toEqual([]);
  });

  it('one computer: Restart asks first and sends nothing by itself', async () => {
    await renderPage(page);
    const row = await drawn();
    expect(document.querySelector('[data-need]')).toBe(row);
    expect(row.textContent).toContain('Restart atlas to update it');
    expect(row.textContent).toContain(words['update.why']);
    fireEvent.click(within(row).getByRole('button', { name: 'Restart atlas' }));
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(row.textContent).toContain(words['update.why']);
  });

  it('Later takes the line away', async () => {
    await renderPage(page);
    fireEvent.click(within(await drawn()).getByRole('button', { name: /^Later/ }));
    await waitFor(() => expect(line()).toBeNull());
  });

  it('a restart pressed elsewhere after Later is said here, with how far it is', async () => {
    await renderPage(page);
    fireEvent.click(within(await drawn()).getByRole('button', { name: /^Later/ }));
    await waitFor(() => expect(line()).toBeNull());
    const atlas = fixtureWorld.current;
    void beginRestart({ project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } }, 'restart', null);
    const at = (await drawn()).querySelector('[data-computer-wait="line"] [role="group"]');
    expect(at?.getAttribute('aria-label')).toMatch(/^(?:Waiting for|Restarting) atlas/);
    expect(at?.querySelector('[aria-current="step"]')).not.toBeNull();
  });

  it('several: one line, with the way to the window on Computers', async () => {
    await renderPage(page, { state: 'newVersions' });
    // Project after project answers.
    await waitFor(() => expect(line()?.textContent).toMatch(/Restart \d computers to update them/), { timeout: 8000 });
    expect(within(line()!).getByRole('link', { name: /^Restart/ }).getAttribute('href')).toContain('/computers?win=version-restart');
  });
});
