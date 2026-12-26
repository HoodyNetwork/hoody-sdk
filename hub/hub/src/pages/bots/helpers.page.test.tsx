// Settings > Helpers as a person meets it: what a helper is, one question, and everything else folded. Real: the page, its router and its
// sample data. Pinned: a new Bot shows the ticked box and no list; unticked, the same list as everywhere; no switch that "allows" a
// model; the fold says what is set in it and opens; the left list says each page's state in words.
import { describe, expect, it } from 'vitest';
import { configure, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

/** The drawer is a lazy chunk: the first test loads all of it, which takes long on a busy computer. */
const SLOW = 120_000;
configure({ asyncUtilTimeout: 60_000 });
const open = async (section: string, state: string): Promise<HTMLElement> => {
  await renderPage(page, { state, path: `/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&settings=${section}` });
  return screen.findByRole('dialog', {}, { timeout: 90_000 });
};
const box = (d: HTMLElement): HTMLElement => within(d).getByRole('checkbox', { name: /for its helpers too/ });
const fold = (d: HTMLElement): HTMLElement => within(d).getByRole('button', { name: new RegExp(`^${strings['experts.title']}`) });

describe('Settings > Helpers', () => {
  it('a new Bot: says what a helper is, the box is ticked, nothing else to choose', async () => {
    const d = await open('workers', 'idle');
    expect(await within(d).findByText(strings['workers.desc'])).toBeInTheDocument();
    expect(box(d)).toBeChecked();
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).getByText(strings['experts.none'])).toBeInTheDocument();
    expect(within(d).getByText(strings['helpers.cheaper'])).toBeInTheDocument();
  }, SLOW);

  it('unticked: the list opens on the Bot’s model, and Claude is one row of it like any other', async () => {
    const d = await open('workers', 'idle');
    await within(d).findByText(strings['workers.desc']);
    fireEvent.click(box(d));
    await waitFor(() => expect(box(d)).not.toBeChecked());
    const chosen = await within(d).findByRole('radio', { name: /Hoody Free/ });
    expect(chosen).toBeChecked();
    expect(within(d).getByRole('radio', { name: /Claude/ })).toBeInTheDocument();
    expect(within(d).queryAllByRole('switch')).toHaveLength(0);
  }, SLOW);

  it('a second choice in the fold is said on its closed line', async () => {
    const d = await open('workers', 'workersRouting');
    await within(d).findByText(strings['workers.desc']);
    expect(within(d).getByText(/^Set here: easy and hard tasks, a second model, and agents$/)).toBeInTheDocument();
    // A closed fold keeps its body in the page, hidden: what counts is whether it is open.
    expect(fold(d)).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(fold(d));
    await waitFor(() => expect(fold(d)).toHaveAttribute('aria-expanded', 'true'));
    expect(within(d).getByRole('button', { name: new RegExp(strings['routing.mode']) })).toBeInTheDocument();
    expect(within(d).getByText(strings['workers.parallel.max.help'])).toBeInTheDocument();
  }, SLOW);

  it('a combined model: no box, one line that says why, and the list', async () => {
    const d = await open('workers', 'workersCombined');
    expect(await within(d).findByText(strings['helpers.combined'])).toBeInTheDocument();
    expect(within(d).queryByRole('checkbox', { name: /for its helpers too/ })).toBeNull();
  }, SLOW);

  it('an agent too old says so and offers no list it could not save', async () => {
    const d = await open('workers', 'workersOld');
    expect(await within(d).findByText(strings['workers.needsUpdate'], { exact: false })).toBeInTheDocument();
    expect(within(d).queryByText(strings['helpers.which'])).toBeNull();
    expect(within(d).queryByText(strings['model.helperLegacy'], { exact: false })).toBeNull();
  }, SLOW);
});

describe('the left list', () => {
  it('says each page’s state in words', async () => {
    const d = await open('advanced', 'idle');
    await within(d).findByText(strings['advanced.desc']);
    for (const word of [strings['helpers.same'], strings['bot.autoApproveOff'], strings['voice.rail.default'], '2 rules', strings['advanced.rail']]) expect(within(d).getByText(word)).toBeInTheDocument();
  }, SLOW);
});

describe('Settings > Model', () => {
  it('says what the helpers use and where to change it, and does not ask it a second time', async () => {
    const d = await open('model', 'idle');
    expect(await within(d).findByText(strings['model.helpersSame'])).toBeInTheDocument();
    expect(within(d).queryByRole('checkbox')).toBeNull();
    fireEvent.click(within(d).getByRole('button', { name: strings['model.helpersLink'] }));
    expect(await within(d).findByText(strings['workers.desc'])).toBeInTheDocument();
  }, SLOW);
});

describe('Settings > Files', () => {
  it('the caps are folded and say their size as a person reads it', async () => {
    const d = await open('files', 'botFiles');
    await within(d).findByText(strings['files.settingsHelp']);
    expect(fold(d)).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(fold(d));
    await waitFor(() => expect(fold(d)).toHaveAttribute('aria-expanded', 'true'));
    expect(within(d).getByLabelText(strings['files.setting.max_file_bytes'])).toBeInTheDocument();
    expect(within(d).getByText(strings['files.sizeIs'].replace('{{size}}', '10 MB'))).toBeInTheDocument();
  }, SLOW);
});
