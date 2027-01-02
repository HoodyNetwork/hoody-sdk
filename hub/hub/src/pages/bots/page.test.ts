// Vitest: the bots page in its fixture states, by keyboard and role.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import page from './page';
import strings from './strings.en.json';
import ipStrings from '@kit/forms/IpAllowlistField.strings.en.json';
import K from '@kit/agent/Conversation.strings.en.json';
import N from '@kit/agent/NeedsBar.strings.en.json';
import hintStrings from '@kit/widgets/AgentHint.strings.en.json';
import { openLinkRow } from './link.testkit';
import { ALL_BOTS, forgetCards, listAs, renderCards } from './list.testkit';
import { closeModels, modelField, openModels, pickModel } from './modelField.testing';
import { jobField, modelField as newBotModel, openModels as openNewBotModels, openMore } from './newbot.testkit';
import apps from './parts/apps/apps.strings.en.json';
import calm from './parts/link/calm.strings.en.json';
import newWords from './parts/newbot2/strings.en.json';
import desk from './parts/place/desk.module.css';
import rowWords from './parts/TabRow.strings.en.json';

// All Bots opens as the dense table; Cards is the remembered choice (list.testkit).
afterEach(forgetCards);
// The whole list draws only the rows its box has room for: give every box a size.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => void vi.restoreAllMocks());
// The page loads lazily: load it once so no test pays for the first import.
beforeAll(async () => {
  await import('./view');
}, 30000);

/** The window of a new key, with the row of its allowed addresses open (More, then Where and until when). */
async function keyAddresses(state: string): Promise<{ dialog: HTMLElement; field: () => HTMLTextAreaElement }> {
  await open(state, '&tab=link&drawer=key');
  const dialog = await screen.findByRole('dialog', { name: strings['keyForm.newTitle'] });
  await userEvent.click(within(dialog).getByRole('button', { name: new RegExp(`^${calm.more}`) }));
  await userEvent.click(within(dialog).getByRole('button', { name: new RegExp(`^${calm.where}`) }));
  return { dialog, field: () => within(dialog).getByLabelText<HTMLTextAreaElement>(new RegExp(strings['ip.label'])) };
}
/** The New Bot window, with the fields under More open. */
async function newBot(state?: string, extra = ''): Promise<HTMLElement> {
  await renderPage(page, { state, path: `/bots?drawer=new${extra}` });
  const dialog = await screen.findByRole('dialog', { name: strings['newBot.title'] });
  await openMore(dialog);
  return dialog;
}

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state?: string, extra = '') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });

describe('bots list', () => {
  it('lists the Bot that needs you first and opens a Bot with Enter', async () => {
    const { router } = await renderPage(page, { path: ALL_BOTS });
    const table = await screen.findByRole('table', { name: strings.title });
    await within(table).findByRole('row', { name: /Chief/ });
    const rows = within(table).getAllByRole('row');
    const botRows = rows.filter((r) => /Chief|Support|Digest|Scout/.test(r.textContent ?? ''));
    expect(botRows[0]?.textContent).toContain('Chief');
    const first = rows.find((r) => r.getAttribute('tabindex') === '0');
    if (!first) throw new Error('no keyboard row');
    first.focus();
    await userEvent.keyboard('{Enter}');
    expect(String((router.state.location.search as Record<string, unknown>).sel)).toContain('~');
  });

  it('offers "Use with your agent" in the head\'s menu, and it opens there (AgentHint)', async () => {
    await renderPage(page, { path: ALL_BOTS });
    await screen.findByRole('table', { name: strings.title }, { timeout: 6000 });
    await userEvent.click(screen.getByRole('button', { name: strings['bot.more'] }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${hintStrings['hint.label']}`) }));
    expect(await screen.findByRole('dialog', { name: new RegExp(hintStrings['hint.label']) })).toBeInTheDocument();
  });

  it('names the chat apps each Bot has set up; a card without any says the Hub is the only way in, never a dash', async () => {
    await renderCards(page);
    const table = await screen.findByRole('table', { name: strings.title });
    const chief = await within(table).findByRole('row', { name: /Chief/ });
    expect(within(chief).getByText(strings['chan.kind.telegram'])).toBeInTheDocument();
    expect(within(chief).getByText(strings['chan.kind.slack'])).toBeInTheDocument();
    expect(within(chief).getByText(strings['chan.kind.discord'])).toBeInTheDocument();
    const support = within(table).getByRole('row', { name: /Support/ });
    expect(within(support).getByText(strings['chan.kind.discord'])).toBeInTheDocument();
    expect(within(support).queryByText(strings['chan.kind.telegram'])).not.toBeInTheDocument();
    expect(within(support).queryByText(strings['chan.kind.slack'])).not.toBeInTheDocument();
    const bare = within(table).getAllByRole('row').find((r) => /Digest|Scout/.test(r.textContent ?? '') && !/Telegram|Slack|Discord/.test(r.textContent ?? ''));
    expect(bare).toBeDefined();
    expect(bare?.textContent).toContain(strings['reach.hubOnly']);
    expect(bare?.textContent).not.toContain('—');
  });

  // The table's Chat apps cell of a Bot without any shows a dash, never a blank cell; a rail leaves that dash out
  // (railgrid.spec).
  it('the table shows a dash in the Chat apps cell of a Bot without any', async () => {
    await renderPage(page, { path: ALL_BOTS });
    await listAs('list');
    const table = await screen.findByRole('table', { name: strings.title });
    const digest = await within(table).findByRole('row', { name: /Digest/ });
    expect(digest.textContent).toContain('—');
    expect(digest.textContent).not.toContain(strings['reach.hubOnly']);
  });

  it('says Bots run on a computer when there is none', async () => {
    await renderPage(page, { state: 'noComputer' });
    expect(await screen.findByText(strings['list.noComputer.title'])).toBeInTheDocument();
  });

  it('offers to start a stopped computer when none runs', async () => {
    await renderPage(page, { state: 'noRunning' });
    expect(await screen.findByText(strings['list.noRunning.title'])).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Start / }).length).toBeGreaterThan(0);
  });

  it('names a stopped computer in ?computer= instead of an empty list under a raw id', async () => {
    await renderPage(page, { path: `${ALL_BOTS}&computer=c-boreal` });
    expect(await screen.findByText(strings['list.noMatchStopped'].replace('{{name}}', 'boreal'))).toBeInTheDocument();
    expect(screen.queryByText('c-boreal')).toBeNull();
    // Six facets stay behind the Filters button (kit rule, more than 3 chip facets): its window names what is chosen.
    await userEvent.click(document.querySelector<HTMLElement>('[data-filters-trigger]')!);
    const box = within(await screen.findByRole('dialog', { name: 'Filters' }));
    const facet = () => box.getByRole('tab', { name: new RegExp(`^${strings['filter.computer']}`) });
    // The window's own code arrives a moment after its frame.
    await waitFor(facet, { timeout: 8000 });
    await userEvent.click(facet());
    expect(facet()).toHaveTextContent(new RegExp(`^${strings['filter.computer']}boreal$`));
    expect(screen.queryByText('c-boreal')).toBeNull();
  });

  it('names a stopped computer in ?computer= when none runs, offers to start that one, and shows no raw id', async () => {
    await renderPage(page, { state: 'noRunning', path: '/bots?computer=c-boreal' });
    expect(await screen.findByText(strings['list.stoppedComputer.title'].replace('{{name}}', 'boreal'))).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: strings['list.startShort'] })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: strings['list.start'].replace('{{name}}', 'cinder') })).toBeNull();
    expect(screen.queryByText(/c-boreal/)).toBeNull();
  });

  it('the Start of the named stopped computer starts that one (a lost answer is held under its name, never another computer\'s)', async () => {
    await renderPage(page, { state: 'startUnknown', path: '/bots?computer=c-boreal' });
    await userEvent.click(await screen.findByRole('button', { name: strings['list.startShort'] }));
    expect(await screen.findByText(strings['start.heldTitle'].replace('{{name}}', 'boreal'))).toBeInTheDocument();
    expect(screen.queryByText(strings['start.heldTitle'].replace('{{name}}', 'cinder'))).toBeNull();
    expect(screen.queryByText(strings['start.heldTitle'].replace('{{name}}', 'atlas'))).toBeNull();
  });

  it('says a ?computer= that names no computer here is not one of yours when nothing runs either, offers to show every computer, and never prints the raw id', async () => {
    await renderPage(page, { state: 'noRunning', path: '/bots?computer=c-nope' });
    expect(await screen.findByText(strings['list.noMatchUnknown'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['list.stoppedComputer.all'] })).toBeInTheDocument();
    expect(screen.queryByText(/c-nope/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['list.stoppedComputer.all'] }));
    expect(await screen.findByText(strings['list.noRunning.title'])).toBeInTheDocument();
  });

  it('says a ?computer= that names no computer here is not one of yours, and never prints the raw id', async () => {
    await renderPage(page, { path: '/bots?computer=c-nope' });
    expect(await screen.findByText(strings['list.noMatchUnknown'])).toBeInTheDocument();
    expect(screen.queryByText(/c-nope/)).toBeNull();
  });

  it('shows the error with a retry', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('a Bot waiting for you', () => {
  it('shows the card in Messages; another tab names it in one line and offers no answer', async () => {
    await open('waitingApprove', '&tab=work&wview=list');
    const line = await screen.findByRole('region', { name: N['needs.aria'] });
    expect(line).toHaveTextContent('npm install && npm run build');
    expect(screen.getByRole('tab', { name: new RegExp(strings['tab.work']) })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) })).toBeNull();
    await userEvent.click(within(line).getByRole('button', { name: N['needs.show'] }));
    expect(await screen.findByRole('region', { name: K['agent.needsApproval'] })).toBeInTheDocument();
  });

  it('approves once and says the decision was used', async () => {
    await open('waitingApprove');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) }));
    expect(await screen.findByText(K['agent.d.once'])).toBeInTheDocument();
  });

  it('after a lost answer offers only a check, never a second send', async () => {
    await open('gateRecovery');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) }));
    expect((await screen.findAllByText(K['agent.decisionUnknown'])).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) })).toBeNull();
    expect(screen.getAllByRole('button', { name: K['agent.checkAgain'] }).length).toBeGreaterThan(0);
  });

  it('asks a question and sends the typed answer', async () => {
    await open('waitingAnswer');
    const send = await screen.findByRole('button', { name: new RegExp(`^${K['agent.sendAnswer']}`) });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText(K['agent.somethingElseField']), 'main');
    expect(send).toBeEnabled();
  });
});

/** The label of the model field in a Bot's settings. */
const MODEL = 'Model';

describe('the Bot page', () => {
  it('insets the tab strip like the header and the body, not flush against the list', async () => {
    await open('idle');
    const tab = (await screen.findAllByRole('tab', { name: new RegExp(`^${strings['tab.activity']}`) }))[0]!;
    // Head, tabs and body are parts of one box, so they start at one edge; that box stands in from the list by its own margin,
    // and holds the same room inside at its end, where its bar is.
    const row = tab.closest('[data-sticky-tabs]')!;
    const box = row.parentElement!;
    expect(box).toHaveClass(desk.desk!);
    expect([...box.children].filter((x) => x.matches('[data-chat-head], [data-sticky-tabs], [data-pane-tab]'))).toHaveLength(3);
    const css = readFileSync(join(__dirname, 'parts/place/desk.module.css'), 'utf8');
    expect(/\n {2}\.desk\.desk \{([^}]*)\}/.exec(css)?.[1]).toMatch(/margin: 0 var\(--sp-6\) /);
    expect(box).toHaveAttribute('data-bar-in', 'pane');
  });

  it('shows no card, no line and no count when nothing waits', async () => {
    await open('quietNoTasks');
    await screen.findByRole('tab', { name: strings['tab.activity'] });
    expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull();
    expect(screen.queryByRole('region', { name: N['needs.aria'] })).toBeNull();
  });

  it('opens Settings at a section from the URL and from the model chip', async () => {
    await open('idle', '&settings=behaviour');
    const dialog = await screen.findByRole('dialog', { name: /Settings for Chief/ });
    expect(within(dialog).getByLabelText(strings['behaviour.name'])).toBeInTheDocument();
  });

  it('saves a model on choice, without a Save button', async () => {
    await open('idle', '&settings=model');
    const dialog = await screen.findByRole('dialog', { name: /Settings for Chief/ });
    // The closed field shows the model; its list opens over it, and a ready one saves on the press.
    await waitFor(() => expect(modelField(MODEL)).toHaveTextContent('Hoody Free'), { timeout: 8000 });
    await pickModel(MODEL, /Hoody Fast/, 'Hoody Fast');
    expect(await within(dialog).findByText(strings['model.saved'])).toBeInTheDocument();
    await waitFor(() => expect(modelField(MODEL)).toHaveTextContent('Hoody Fast'));
    expect(within(dialog).queryByRole('button', { name: strings['ui.save'] })).toBeNull();
  });

  it('lists every model once', async () => {
    await open('idle', '&settings=model');
    await screen.findByRole('dialog', { name: /Settings for Chief/ });
    await waitFor(() => expect(modelField(MODEL)).toHaveTextContent('Hoody Free'), { timeout: 8000 });
    const list = await openModels(MODEL);
    await within(list).findByRole('option', { name: /Hoody Free/ }, { timeout: 8000 });
    const names = within(list).getAllByRole('option').map((o) => o.textContent ?? '');
    expect(names.length).toBeGreaterThan(2);
    expect(new Set(names).size).toBe(names.length);
    await closeModels(MODEL);
  });

  it('says a Bot that is gone is gone', async () => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~nobody')}` });
    expect(await screen.findByText(strings['bot.gone'])).toBeInTheDocument();
  });

  it('asks before it resets and names the Bot to delete', async () => {
    await open('idle', '&do=delete');
    const dialog = await screen.findByRole('alertdialog', { name: /Delete Chief/ });
    expect(within(dialog).getByRole('button', { name: strings['danger.deleteGo'] })).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Chief');
    expect(within(dialog).getByRole('button', { name: strings['danger.deleteGo'] })).toBeEnabled();
  });
});

describe('link and keys', () => {
  it('offers a link with a preview of the address when there is none', async () => {
    await open('noLink', '&tab=link');
    expect(await screen.findByText(strings['link.none'])).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: strings['link.give'] })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: strings['giveLink.title'] });
    expect(within(dialog).getByText('https://quiet-amber-heron-bot.hoody.bot')).toBeInTheDocument();
    await openLinkRow(dialog, 'name');
    const name = within(dialog).getByLabelText(strings['giveLink.labelField']);
    await userEvent.clear(name);
    await userEvent.type(name, 'Bad Name');
    expect(await within(dialog).findByText(strings['label.err.bad_char'])).toBeInTheDocument();
  });

  it('lists keys by state', async () => {
    await open('idle', '&tab=link');
    const keys = await screen.findByRole('table', { name: /keys/ });
    expect(within(keys).getByText('my-app chat')).toBeInTheDocument();
    expect(keys.querySelector('[data-key-state="paused"]')?.textContent).toContain(strings['keys.state.paused']);
    expect(keys.querySelector('[data-key-state="expired"]')?.textContent).toContain(strings['keys.state.expired']);
  });

  it('refuses a bad allowed address and keeps Make key off', async () => {
    const { dialog, field } = await keyAddresses('idle');
    await userEvent.type(field(), '10.0.0.1/24');
    expect(await within(dialog).findByText(/host|whole range/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['keyForm.create'] })).toBeDisabled();
  });

  it('Add my IP (the kit field) adds the address and shows where it is, with details on a press', async () => {
    const { dialog, field } = await keyAddresses('idle');
    await userEvent.click(within(dialog).getByRole('button', { name: ipStrings['ipf.add'] }));
    const note = (await within(dialog).findByText(ipStrings['ipf.added'])).closest('[role="status"]') as HTMLElement;
    expect(within(note).getByText('203.0.113.57')).toBeInTheDocument();
    expect(within(note).getByRole('img', { name: 'Portugal' })).toBeInTheDocument();
    expect(field().value).toContain('203.0.113.57');
    await userEvent.click(within(note).getByRole('button', { name: 'Details for 203.0.113.57' }));
    expect(await screen.findByText('Europe/Lisbon')).toBeInTheDocument();
  });

  it('an IPv6 answer asks for an IPv4 address: not shown, never added', async () => {
    const { dialog, field } = await keyAddresses('myIpV6');
    await userEvent.click(within(dialog).getByRole('button', { name: ipStrings['ipf.add'] }));
    expect(await within(dialog).findByText(ipStrings['ipf.useV4'])).toBeInTheDocument();
    expect(within(dialog).queryByText('2001:db8::7')).toBeNull();
    expect(field().value).not.toContain('2001:db8::7');
  });

  it('shows a fresh secret hidden, and drops it when the drawer closes', async () => {
    await open('idle', '&tab=link&drawer=key');
    const dialog = await screen.findByRole('dialog', { name: strings['keyForm.newTitle'] });
    await userEvent.click(within(dialog).getByRole('button', { name: strings['keyForm.create'] }));
    const secret = await screen.findByRole('dialog', { name: /Copy the key/ });
    expect(secret.textContent).not.toContain('EXAMPLEnotArealKey');
    await userEvent.click(within(secret).getByRole('button', { name: strings['secret.done'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.body.textContent).not.toContain('EXAMPLEnotArealKey');
  });

  it('puts Panic behind a confirmation that says what stops', async () => {
    await open('idle', '&tab=link');
    // Panic sits last in the menu of the link's own head, never a loose red button.
    const head = (await screen.findByRole('heading', { name: strings['linkGlance.title'] })).closest('header') as HTMLElement;
    expect(screen.queryByRole('button', { name: new RegExp(`^${strings['panic.button']}`) })).toBeNull();
    await userEvent.click(within(head).getByRole('button', { name: 'More actions' }));
    const panic = await screen.findByRole('menuitem', { name: new RegExp(`^${strings['panic.button']}`) });
    expect(screen.getAllByRole('menuitem').at(-1)).toBe(panic);
    await userEvent.click(panic);
    const dialog = await screen.findByRole('alertdialog', { name: strings['panic.confirmTitle'] });
    expect(within(dialog).getByRole('button', { name: strings['panic.confirm'] })).toBeInTheDocument();
  });
});

describe('new Bot', () => {
  it('suggests a name you can re-roll', async () => {
    const dialog = await newBot();
    const name = () => within(dialog).getByLabelText<HTMLInputElement>(strings['newBot.name']).value;
    const first = name();
    // One word, as a person is called (a computer has three).
    expect(first).toMatch(/^\p{Lu}\p{L}+$/u);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['newBot.reroll'] }));
    expect(name()).toMatch(/^\p{Lu}\p{L}+$/u);
    expect(name()).not.toBe(first);
  });

  it('without a computer, asks for one before any model', async () => {
    await renderPage(page, { path: '/bots?drawer=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['newBot.title'] });
    expect(within(dialog).queryByRole('option')).toBeNull();
  });

  it('starts on the Hoody model, selected', async () => {
    // The model list belongs to a computer: nothing is read until one is chosen.
    const dialog = await newBot(undefined, '&initial=c-atlas');
    // The closed field on the question's box says it.
    expect(newBotModel(dialog)).toHaveTextContent('Hoody Free');
    // Its list shows the models, with that one selected.
    const hoody = await within(await openNewBotModels()).findByRole('option', { name: /Hoody Free/ }, { timeout: 8000 });
    expect(hoody).toHaveAttribute('aria-selected', 'true');
  });

  it('on a computer whose agent lists no provider, Hoody Free is gone: Create says so and makes no Bot', async () => {
    const dialog = await newBot('noModels', '&initial=c-atlas');
    await userEvent.type(jobField(dialog), 'Watch my deploys.');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['newBot.create'] }));
    expect(await within(dialog).findByText('Hoody Free is no longer on atlas. Choose another model.')).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['newBot.done'])).toBeNull();
  });

  it('shows what the link will look like, with the domain of the links that exist', async () => {
    const dialog = await newBot('zoneFromLink');
    await userEvent.click(within(dialog).getByRole('switch', { name: strings['newBot.link'] }));
    expect(await within(dialog).findByText(strings['newbot.linkWill'].replace('{{address}}', 'quiet-amber-heron-bot.hoody.bot'))).toBeInTheDocument();
  });

  it('takes the domain from whatever link exists, not from one the page knows', async () => {
    const dialog = await newBot('zoneOtherDomain');
    await userEvent.click(within(dialog).getByRole('switch', { name: strings['newBot.link'] }));
    expect(await within(dialog).findByText(strings['newbot.linkWill'].replace('{{address}}', 'quiet-amber-heron-bot.pals.example.test'))).toBeInTheDocument();
  });

  it('says a refused model was refused, with where to pick another', async () => {
    const dialog = await newBot('newBotModelRefused', '&initial=c-atlas');
    await userEvent.type(jobField(dialog), 'Watch my deploys.');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['newBot.create'] }));
    // The sentence says where another one is; the way back leads to the form that holds the list, with what was typed.
    expect(await within(dialog).findByText(strings['newBot.model.refused'], { exact: false })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: newWords['failed.change'] }));
    expect(newBotModel(dialog)).toBeEnabled();
    expect(jobField(dialog)).toHaveValue('Watch my deploys.');
  });

  it('before any link exists it shows the name it will start with, not a made-up domain', async () => {
    const dialog = await newBot('zoneUnknown');
    await userEvent.click(within(dialog).getByRole('switch', { name: strings['newBot.link'] }));
    expect(await within(dialog).findByText(strings['link.nameOnly'].replace('{{name}}', 'quiet-amber-heron-bot'))).toBeInTheDocument();
    expect(within(dialog).queryByText(/https:\/\//)).not.toBeInTheDocument();
  });

  it('creates the Bot and opens its chat by itself', async () => {
    const { router } = await renderPage(page, { path: '/bots?drawer=new&initial=c-atlas' });
    const dialog = await screen.findByRole('dialog', { name: strings['newBot.title'] });
    expect(newBotModel(dialog)).toHaveTextContent('Hoody Free');
    await userEvent.type(jobField(dialog), 'Watch my deploys.');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['newBot.create'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['newBot.title'] })).toBeNull(), { timeout: 8000 });
    const at = router.state.location.search as Record<string, unknown>;
    expect(String(at.sel).split('~')[0]).toBe(fixtureWorld.computer('atlas').id);
    expect(at.drawer).toBeUndefined();
  });
});

// In the Details panel (it opens from the header, ?details=1).
describe('the status with no link', () => {
  it('is a button that opens Give it a link', async () => {
    await open('noLink', '&details=1');
    const rail = await screen.findByRole('button', { name: strings['rail.linkGive'] });
    await userEvent.click(rail);
    expect(await screen.findByRole('dialog', { name: strings['giveLink.title'] })).toBeInTheDocument();
  });

  it('is plain text once the Bot has a link', async () => {
    await open('idle', '&details=1');
    expect((await screen.findAllByText(strings['link.status.active'])).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: strings['rail.linkGive'] })).not.toBeInTheDocument();
  });
});

describe('chat apps and tasks', () => {
  it('shows a card for each chat app with its state, and the apps to add', async () => {
    await open('idle', '&tab=apps');
    const list = await screen.findByRole('list', { name: strings['apps.table'].replace('{{name}}', 'Chief') });
    const card = (name: string) => within(list).getByRole('heading', { name }).closest('li')!;
    expect(within(card('Support chat')).getByText(strings['chan.state.running'])).toBeInTheDocument();
    expect(within(card('Community server')).getByText(strings['chan.state.paused'])).toBeInTheDocument();
    expect(within(card('Team workspace')).getByText(rowWords.noOwner)).toBeInTheDocument();
    expect(within(card(apps['add.title'])).getAllByRole('button')).toHaveLength(3);
  });

  it('shows the task that waits for approval', async () => {
    await open('working', '&tab=work&wview=list');
    expect(await screen.findByText('Read deploy log')).toBeInTheDocument();
  });
});

describe('the activity log', () => {
  it('Load older adds the earlier messages and hides itself when none remain', async () => {
    await open();
    const older = await screen.findByRole('button', { name: strings['activity.older'] });
    const list = screen.getByRole('list', { name: strings['activity.title'] });
    const before = within(list).getAllByRole('listitem').length;
    await userEvent.click(older);
    await waitFor(() => expect(within(screen.getByRole('list', { name: strings['activity.title'] })).getAllByRole('listitem').length).toBeGreaterThan(before));
    expect(screen.queryByRole('button', { name: strings['activity.older'] })).toBeNull();
  });
});
