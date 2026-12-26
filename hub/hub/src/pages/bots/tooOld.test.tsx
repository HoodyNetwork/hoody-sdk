// A Bot, or a ready-made Bot, on a computer whose agent is too old: the restart that helps stands right there, with its question.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts } from '@core';
import type { ShellData } from '@kit';
import { afterEach, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const slow = { timeout: 15_000 };

afterEach(() => resetRestarts());

describe('a Bot on a computer that is too old', () => {
  it('the band says so with "Restart atlas", and asks before anything is sent', async () => {
    const sent: string[] = [];
    await renderPage(page, { state: 'noExpect', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief', shell, rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ status: 'success', data: {} }); })] });
    const words = `${strings['bot.needsUpdate']} A restart brings the latest version.`;
    expect(await screen.findByText(words, undefined, slow)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
    const box = await screen.findByRole('alertdialog', { name: 'Restart atlas?' });
    await userEvent.click(within(box).getByRole('button', { name: 'Not now' }));
    expect(sent).toEqual([]);
    expect(screen.getByText(words)).toBeVisible();
  }, 120_000);
});

describe('a ready-made Bot for a computer that is too old', () => {
  it('Add is refused: the drawer keeps the answers and offers the restart', async () => {
    await renderPage(page, { state: 'readyAgentOld', path: '/bots/ready/hoody/site-guard?drawer=add', shell });
    const site = await screen.findByRole('textbox', { name: /^Which website/ }, slow);
    await userEvent.type(site, 'shop.example');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText(/is too old for this/, undefined, slow)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
    expect(screen.getByRole('textbox', { name: /^Which website/ })).toHaveValue('https://shop.example');
  }, 120_000);
});
