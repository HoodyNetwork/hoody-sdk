// Vitest: an API that says nothing of what a key can do. The key list, New key and New Bot then show no choice, no word about
// a right, no notice about full keys and nothing empty in their place. Where a key is made, one sentence says what it opens.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { jobField, openMore } from './newbot.testkit';
import page from './page';
import { withoutKeyRights } from './keys.norights.testing';
import strings from './strings.en.json';
import words from './parts/link/Access.strings.en.json';

let putBack: () => void = () => undefined;
beforeAll(async () => {
  await import('./view');
  putBack = withoutKeyRights();
}, 30000);
afterAll(() => putBack());

const CHIEF = encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief');
/** Every sentence and button about a key's right, as whole words of the page. A counted sentence is looked for without its number. */
const SAID = Object.values(words).map((w) => w.replace(/^\{\{count\}\} /, '')).filter((w) => !w.includes('{{'));
/** "Choose" is also a word of other parts of these pages; the notice it belongs to is looked for by its other words. */
const said = (root: HTMLElement): string[] => SAID.filter((w) => w !== words['old.choose'] && (root.textContent ?? '').includes(w));
/** The same without the sentence that says what a key opens, and how often that one stands there. */
const besides = (root: HTMLElement): { opens: number; more: string[] } => {
  const parts = (root.textContent ?? '').split(words.opens);
  return { opens: parts.length - 1, more: SAID.filter((w) => w !== words['old.choose'] && parts.some((p) => p.includes(w))) };
};

describe('no word about key rights where the API knows none', () => {
  it('the same look finds the words where the API does say what a key can do', async () => {
    putBack();
    await renderPage(page, { state: 'idle', path: `/bots?sel=${CHIEF}&tab=link` });
    await screen.findAllByText('my-app chat');
    expect(said(document.body)).toEqual(expect.arrayContaining([words['can.chat'], words['can.full']]));
    expect(document.querySelectorAll('[data-key-access]').length).toBeGreaterThan(0);
    cleanup();
    putBack = withoutKeyRights();
  }, 60000);

  it('the key list, also with keys from before', async () => {
    for (const state of ['idle', 'oldKeys']) {
      await renderPage(page, { state, path: `/bots?sel=${CHIEF}&tab=link` });
      await screen.findByText(strings['keys.new']);
      await screen.findAllByText('my-app chat');
      expect(said(document.body), state).toEqual([]);
      expect(document.querySelectorAll('[data-key-access]').length, state).toBe(0);
      cleanup();
    }
  }, 60000);

  it('New key', async () => {
    await renderPage(page, { state: 'idle', path: `/bots?sel=${CHIEF}&tab=link&drawer=key` });
    const drawer = await screen.findByRole('dialog', { name: strings['keyForm.newTitle'] });
    await within(drawer).findByRole('button', { name: strings['keyForm.create'] });
    expect(besides(document.body)).toEqual({ opens: 1, more: [] });
    // Every key opens the same conversation: said once, and nothing beside it that sounds like a chat of one's own.
    expect((drawer.textContent ?? '').split('Everyone with a key shares one conversation with this Bot, yours included')).toHaveLength(2);
    expect(within(drawer).queryByText(strings['keyForm.desc'])).toBeNull();
    expect(within(drawer).queryAllByRole('radio')).toEqual([]);
    // No section is left without a title or without anything in it.
    for (const s of drawer.querySelectorAll('section')) expect((s.textContent ?? '').trim()).not.toBe('');
    cleanup();
  }, 60000);

  it('New Bot with a link and its first key', async () => {
    await renderPage(page, { state: 'idle', path: '/bots?drawer=new&initial=c-atlas' });
    const dialog = await screen.findByRole('dialog', { name: strings['newBot.title'] });
    await userEvent.type(jobField(dialog), 'Read the build log');
    await openMore(dialog);
    const sw = within(dialog).getByRole('switch', { name: strings['newBot.link'] });
    if (!(sw as HTMLInputElement).checked) await userEvent.click(sw);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['newBot.create'] }));
    await within(dialog).findByText(strings['newBot.done']);
    await within(dialog).findByText(strings['secret.note']);
    expect(besides(document.body)).toEqual({ opens: 1, more: [] });
    cleanup();
  }, 60000);
});
