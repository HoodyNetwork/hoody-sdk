// Vitest: the two ways to start something on a computer, under two plain names: Open an app, and Keep a program running.
// Both stand in the head of both tabs, the tab decides which one is the primary, and the line under the title is true
// for both. In each form the other one is one press away, and nothing typed is lost on the way there and back: every
// field of the program form (its environment values too) and the words of the app search. The program form starts with
// the name and the command; how it runs comes after them, and a form set to Run once is not called "Keep a program
// running". A name or a command that is an app of the computer says so and opens it in one press.
// drawn: two forms on one page hand over what was typed as each opens and closes; only the drawn page has both of them
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import { links } from './links';
import page from './page';
import np from './sandbox/strings.en.json';
import strings from './strings.en.json';

const OPEN = 'Open an app';
const KEEP = 'Keep a program running';
const SLOW = { timeout: 15000 };

const head = async () => (await screen.findByRole('heading', { level: 1, name: 'Programs & apps' }, SLOW)).closest('header') as HTMLElement;
const form = () => screen.findByRole('dialog', { name: KEEP }, SLOW);
const launcher = () => screen.findByRole('dialog', { name: OPEN }, SLOW);
const field = (dlg: HTMLElement, name: string) => within(dlg).getByRole('textbox', { name: new RegExp(`^${name}`) });
/** The drawer's own question about unsaved changes, drawn in its footer. */
const noQuestion = () => expect(screen.queryByText('Discard changes?')).toBeNull();

describe('programs: the head names both ways on both tabs', () => {
  it('Background programs: Keep a program running is the primary, Open an app stands beside it', async () => {
    await renderPage(page);
    const h = within(await head());
    expect(h.getByRole('button', { name: KEEP })).toHaveAttribute('data-variant', 'primary');
    expect(h.getByRole('button', { name: OPEN })).not.toHaveAttribute('data-variant', 'primary');
    expect(screen.getByRole('tab', { name: 'Background programs', selected: true })).toBeInTheDocument();
  }, 60000);

  it('Apps: Open an app is the primary, Keep a program running stands beside it', async () => {
    await renderPage(page, { path: '/programs?tab=apps' });
    await screen.findByRole('table', { name: 'Opened apps' }, SLOW);
    const h = within(await head());
    expect(h.getByRole('button', { name: OPEN })).toHaveAttribute('data-variant', 'primary');
    expect(h.getByRole('button', { name: KEEP })).not.toHaveAttribute('data-variant', 'primary');
  }, 60000);

  it('the line under the title speaks of apps and of programs, the same on both tabs', async () => {
    const { router } = await renderPage(page);
    const line = strings['subtitle.both' as keyof typeof strings];
    expect(line).toMatch(/\bapps\b/i);
    expect(line).toMatch(/\bprograms\b/i);
    expect(within(await head()).getByText(line)).toBeInTheDocument();
    await router.navigate({ href: '/programs?tab=apps' } as never);
    await screen.findByRole('table', { name: 'Opened apps' }, SLOW);
    expect(within(await head()).getByText(line)).toBeInTheDocument();
  }, 60000);
});

describe('programs: the order of the program form', () => {
  it('name and command come first, how it runs after them, and it starts on Keep it', async () => {
    await renderPage(page, { path: links.newProgram });
    const dlg = await form();
    const mode = within(dlg).getByRole('radiogroup', { name: np['np.mode'] });
    for (const name of [np['np.name'], np['np.command']]) {
      expect(field(dlg, name).compareDocumentPosition(mode) & Node.DOCUMENT_POSITION_FOLLOWING, name).toBeTruthy();
    }
    expect(within(mode).getByRole('radio', { name: /^Keep it/ })).toBeChecked();
  }, 60000);

  it('no other choice stands above the name', async () => {
    await renderPage(page, { path: links.newProgram });
    const dlg = await form();
    const name = field(dlg, np['np.name']);
    for (const r of within(dlg).getAllByRole('radiogroup')) {
      expect(r.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING, r.getAttribute('aria-label') ?? '').toBeFalsy();
    }
  }, 60000);

  it('Run once renames the form, and Keep it names it back', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: links.newProgram });
    const dlg = await form();
    await user.type(field(dlg, np['np.command']), 'ls');
    await user.click(within(dlg).getByRole('radio', { name: /^Run once/ }));
    const once = await screen.findByRole('dialog', { name: 'Run a program once' });
    expect(within(once).queryByText(KEEP)).toBeNull();
    expect(field(once, np['np.command'])).toHaveValue('ls');
    await user.click(within(once).getByRole('radio', { name: /^Keep it/ }));
    expect(await form()).toBeInTheDocument();
  }, 60000);
});

describe('programs: one press to the other way, and nothing typed is lost', () => {
  beforeEach(() => noQuestion());

  it('the program form, to the app launcher and back: every field is still there', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: links.newProgram });
    let dlg = await form();
    await user.type(field(dlg, np['np.name']), 'my-site');
    await user.type(field(dlg, np['np.command']), 'node server.js');
    await user.click(within(dlg).getByRole('button', { name: np['np.adv'] }));
    await user.click(within(dlg).getByRole('button', { name: np['np.envAdd'] }));
    await user.type(within(dlg).getByRole('textbox', { name: np['np.envKey'].replace('{{n}}', '1') }), 'MODE');
    await user.click(within(dlg).getByRole('button', { name: OPEN }));
    const apps = await launcher();
    noQuestion();
    expect(router.state.location.search).toMatchObject({ tab: 'apps', launch: '1' });
    // What was typed goes nowhere near the address.
    expect(JSON.stringify(router.state.location)).not.toMatch(/my-site|server\.js|MODE/);
    await user.click(within(apps).getByRole('button', { name: KEEP }));
    dlg = await form();
    noQuestion();
    await waitFor(() => expect(field(dlg, np['np.name'])).toHaveValue('my-site'));
    expect(field(dlg, np['np.command'])).toHaveValue('node server.js');
    expect(within(dlg).getByRole('textbox', { name: np['np.envKey'].replace('{{n}}', '1') })).toHaveValue('MODE');
  }, 90000);

  it('the app search, to the program form and back: the words are still there', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?tab=apps&launch=1' });
    let apps = await launcher();
    await user.type(within(apps).getByRole('searchbox'), 'jupy');
    await user.click(within(apps).getByRole('button', { name: KEEP }));
    const dlg = await form();
    noQuestion();
    expect(router.state.location.search).not.toHaveProperty('launch');
    await user.click(within(dlg).getByRole('button', { name: OPEN }));
    apps = await launcher();
    expect(within(apps).getByRole('searchbox')).toHaveValue('jupy');
    expect(JSON.stringify(router.state.location)).not.toMatch(/jupy/);
  }, 90000);

  it('the words of the app search stay with their computer: on another one the search starts empty', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?tab=apps&launch=1' });
    const apps = await launcher();
    await user.type(within(apps).getByRole('searchbox'), 'jupy');
    await user.click(within(apps).getByRole('button', { name: KEEP }));
    await user.click(within(await form()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: KEEP })).toBeNull());
    const other = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
    await act(async () => { chooseComputer(other); });
    await screen.findByRole('link', { name: 'borealis' }, SLOW);
    await act(async () => { await router.navigate({ href: links.newProgram } as never); });
    await user.click(within(await form()).getByRole('button', { name: OPEN }));
    expect(within(await launcher()).getByRole('searchbox')).toHaveValue('');
  }, 90000);

  it('a form closed by the person starts empty the next time', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: links.newProgram });
    let dlg = await form();
    await user.type(field(dlg, np['np.name']), 'my-site');
    await user.click(within(dlg).getByRole('button', { name: OPEN }));
    await user.click(within(await launcher()).getByRole('button', { name: KEEP }));
    dlg = await form();
    await waitFor(() => expect(field(dlg, np['np.name'])).toHaveValue('my-site'));
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: KEEP })).toBeNull());
    await user.click(within(await head()).getByRole('button', { name: KEEP }));
    expect(field(await form(), np['np.name'])).toHaveValue('');
  }, 90000);
});

describe('programs: a name that is an app of this computer', () => {
  it('says so by the name, and one press opens it', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: links.newProgram });
    const dlg = await form();
    await user.type(field(dlg, np['np.name']), 'firefox');
    const open = await within(dlg).findByRole('button', { name: 'Open Firefox' }, SLOW);
    expect(within(dlg).getByText('Firefox is an app. Open it now?')).toBeInTheDocument();
    // Under the name, before the command: on a phone it stays above the fixed buttons.
    expect(open.compareDocumentPosition(field(dlg, np['np.command'])) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(open);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'apps', appsel: expect.any(String) }), SLOW);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: KEEP })).toBeNull());
    noQuestion();
  }, 90000);

  it('a command that starts an app says it under the command; a longer name is left alone', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: links.newProgram });
    const dlg = await form();
    await user.type(field(dlg, np['np.name']), 'firefox-news');
    await user.type(field(dlg, np['np.command']), '/usr/bin/firefox --kiosk');
    const open = await within(dlg).findByRole('button', { name: 'Open Firefox' }, SLOW);
    expect(open.compareDocumentPosition(field(dlg, np['np.command'])) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    await user.clear(field(dlg, np['np.command']));
    await user.type(field(dlg, np['np.command']), 'node server.js');
    await waitFor(() => expect(within(dlg).queryByRole('button', { name: 'Open Firefox' })).toBeNull(), SLOW);
  }, 90000);
});
