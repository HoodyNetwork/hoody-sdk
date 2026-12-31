// Settings > Helpers as a person meets it: what a helper is, whose model they use, what they may do and their limits. Real: the page,
// its router and its sample data. Pinned: a new Bot shows "Same as the Bot" and no list; with "Another one", the same list as
// everywhere; no switch that "allows" a model; nothing folded; the left list says each page's state in words.
import { describe, expect, it } from 'vitest';
import { configure, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { modelField, openModels, queryModelField } from './modelField.testing';
import page from './page';
import strings from './strings.en.json';

/** The drawer is a lazy chunk: the first test loads all of it, which takes long on a busy computer. */
const SLOW = 120_000;
configure({ asyncUtilTimeout: 60_000 });
const open = async (section: string, state: string): Promise<HTMLElement> => {
  await renderPage(page, { state, path: `/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&settings=${section}` });
  return screen.findByRole('dialog', {}, { timeout: 90_000 });
};
const whose = (d: HTMLElement): HTMLElement => within(d).getByRole('button', { name: new RegExp(`${strings['helpers.whose']}$`) });
const fold = (d: HTMLElement, title: string): HTMLElement => within(d).getByRole('button', { name: new RegExp(`^${title}`) });

describe('Settings > Helpers', () => {
  it('a new Bot: says what a helper is, their model is the Bot’s, no other model to choose', async () => {
    const d = await open('workers', 'idle');
    expect(await within(d).findByText(strings['workers.desc'])).toBeInTheDocument();
    expect(whose(d)).toHaveTextContent(strings['helpers.whose.same']);
    expect(queryModelField(strings['helpers.which'])).toBeNull();
    expect(within(d).queryByText(strings['routing.mode'])).toBeNull();
  }, SLOW);

  it('another one: the list opens on the Bot’s model, and Claude is one row of it like any other', async () => {
    const d = await open('workers', 'idle');
    await within(d).findByText(strings['workers.desc']);
    await userEvent.click(whose(d));
    await userEvent.click(await screen.findByRole('option', { name: strings['helpers.whose.own'] }));
    await waitFor(() => expect(modelField(strings['helpers.which'])).toHaveTextContent('Hoody Free'));
    // The one switch is about roles, never one that allows a model.
    expect(within(d).getAllByRole('switch')).toHaveLength(1);
    const list = await openModels(strings['helpers.which']);
    expect(within(list).getAllByRole('option').some((o) => /Claude/.test(o.textContent ?? ''))).toBe(true);
  }, SLOW);

  it('a model per task, a second model, the agents and the limits stand in view', async () => {
    const d = await open('workers', 'workersRouting');
    await within(d).findByText(strings['workers.desc']);
    expect(within(d).queryByRole('button', { name: /^More for experts/ })).toBeNull();
    for (const label of [strings['routing.mode'], strings['helpers.second'], strings['workers.parallel.max']]) expect(within(d).getByRole('button', { name: new RegExp(label) })).toBeVisible();
    expect(within(d).getByRole('group', { name: strings['agents.label'] })).toBeVisible();
  }, SLOW);

  it('a combined model: nothing to choose there, one line that says why, and the list', async () => {
    const d = await open('workers', 'workersCombined');
    expect(await within(d).findByText(strings['helpers.combined'])).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: new RegExp(`${strings['helpers.whose']}$`) })).toBeNull();
    expect(within(d).getAllByText(strings['helpers.which'])[0]).toBeInTheDocument();
  }, SLOW);

  it('an agent too old says so and offers no list it could not save', async () => {
    const d = await open('workers', 'workersOld');
    expect(await within(d).findByText(strings['workers.needsUpdate'], { exact: false })).toBeInTheDocument();
    expect(within(d).queryByText(strings['helpers.which'])).toBeNull();
    expect(within(d).queryByText(strings['model.helperLegacy'], { exact: false })).toBeNull();
  }, SLOW);
});

describe('the left list', () => {
  it('says each page’s state in words, and has no page Advanced', async () => {
    const d = await open('advanced', 'idle');
    await within(d).findByText(strings['program.pageDesc']);
    for (const word of [strings['helpers.same'], strings['bot.autoApproveOff'], strings['voice.rail.default'], '2 rules']) expect(within(d).getByText(word)).toBeInTheDocument();
    expect(within(d).queryByText('Advanced')).toBeNull();
  }, SLOW);
});

describe('Settings > Model', () => {
  it('says what the helpers use and where to change it, and does not ask it a second time', async () => {
    const d = await open('model', 'idle');
    const row = (await within(d).findByText(strings['helpers.whose'])).closest('[data-sg-row]');
    expect(row).toHaveTextContent(strings['helpers.whose.same']);
    fireEvent.click(within(d).getByRole('button', { name: strings['model.helpersLink'] }));
    expect(await within(d).findByText(strings['workers.desc'])).toBeInTheDocument();
  }, SLOW);
});

describe('Settings > Files', () => {
  it('the limits are folded, and their sizes are in MB', async () => {
    const d = await open('files', 'botFiles');
    await within(d).findByText(strings['files.settingsHelp']);
    const limits = () => fold(d, strings['files.limits']);
    expect(limits()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(limits());
    await waitFor(() => expect(limits()).toHaveAttribute('aria-expanded', 'true'));
    expect(within(d).getByRole('textbox', { name: strings['files.setting.max_file_bytes'] })).toHaveValue('10');
    expect(within(d).getByRole('textbox', { name: strings['files.setting.max_disk_bytes'] })).toHaveValue('256');
  }, SLOW);
});
