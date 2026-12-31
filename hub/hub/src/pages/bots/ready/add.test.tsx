// A ready-made Bot in the New Bot window: the form, what is sent, and every way it can end with its way on.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, userEvent, waitFor, within } from '@app/testing';
import { plan } from '@core';
import signStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import { modelField, openModels, signInMaker } from '../newbot.testkit';
import words from '../parts/newbot2/strings.en.json';
import { proposedName } from './add.logic';
import { CREATE, button, drawer, isOff, loadWindow, made, openChooser, openForm, pressCreate, showsModel, website } from './add.testkit';
import { ownZone } from './asks';
import type * as Create from './create';
import type { AddInput, AddResult, AddStepNews, CreateBotFromTemplate } from './create';
import { forgetLeft } from './left';

/** The Claude plan's models, as the chooser names them (it leaves "Claude" out before a model's name). */
const CLAUDES = /Fable|Haiku|Opus/;
/** What was sent, and how the next call ends: null plays the sample data. */
const sent: AddInput[] = [];
let answer: CreateBotFromTemplate | null = null;
vi.mock('./create', async (original) => {
  const real = await original<typeof Create>();
  const create: CreateBotFromTemplate = (input, onStep, signal) => {
    sent.push(input);
    return (answer ?? real.createBotFromTemplate)(input, onStep, signal);
  };
  return { ...real, createBotFromTemplate: create };
});

beforeAll(async () => { await loadWindow(); }, 60_000);
beforeEach(() => {
  forgetLeft();
  sent.length = 0;
  answer = null;
  // The chooser draws only the rows its box has room for: give every box a size, as ../model.picker.test.tsx does.
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => { vi.restoreAllMocks(); });

/** An answer with an hour, as it is sent from a device in this time zone. */
const zoned = (when: string): string => {
  const zone = ownZone();
  return zone === null ? when : `${when} (my time zone: ${zone})`;
};
const field = async (name: string) => (await drawer()).findByRole('textbox', { name }, { timeout: 8000 });
const fillAndCreate = async (address = 'shop.example') => {
  await userEvent.type(await website(), address);
  await pressCreate();
};
const ends = (result: AddResult): CreateBotFromTemplate => () => Promise.resolve(result);

describe('the form', () => {
  it.each([['site-guard', 'rights.all'], ['backup-keeper', 'rights.asks']] as const)('says beside Create whether the Bot acts without asking: %s', async (slug, key) => {
    await openForm(undefined, slug);
    expect(await button(CREATE)).toBeInTheDocument();
    expect(await button(words['rights.go'].replace('{{rights}}', words[key]))).toHaveTextContent(words[key]);
  });

  it('sends the answers, the computer, the free name and the model, with https:// put before the address', async () => {
    await openForm();
    await fillAndCreate();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({ template: 'hoody/site-guard', version: '1.0.0', answers: { address: 'https://shop.example' }, computerId: 'c-atlas', botId: 'site-guard', name: 'Site Guard', model: 'hoody-ai/hoody-free' });
  });

  it('asks for a missing answer and for a full address, at the question, and sends nothing', async () => {
    await openForm();
    await website();
    await pressCreate();
    expect(await screen.findByText('Please answer this question.')).toBeInTheDocument();
    expect(await website()).toHaveFocus();
    await userEvent.type(await website(), 'my shop');
    expect(screen.queryByText('Please answer this question.')).toBeNull();
    await pressCreate();
    expect(await screen.findByText('Enter a full web address, for example https://my-app.example')).toBeInTheDocument();
    expect(await website()).toHaveValue('my shop');
    expect(sent).toHaveLength(0);
  });

  it('hands an optional question over empty', async () => {
    await openForm(undefined, 'morning-brief');
    await userEvent.type(await field(words['q.sources']), 'news.example');
    // Beside a town its time counts, so no time zone goes with the hour; here none is given.
    await pressCreate();
    await waitFor(() => expect(sent[0]?.answers).toEqual({ sources: 'news.example', time: zoned('Every day at 8:00'), place: '' }));
  });

  it('takes the person’s own words after "Other time", asks for them when they are missing, and shows an example', async () => {
    await openForm(undefined, 'morning-brief');
    await userEvent.type(await field(words['q.sources']), 'news.example');
    await userEvent.type(await field(words['q.place']), 'Lisbon');
    await userEvent.click((await drawer()).getByRole('radio', { name: words['q.otherTime'] }));
    const own = await field('In your own words');
    expect(own).toHaveAttribute('placeholder', words['eg.when']);
    await pressCreate();
    expect(await screen.findByText('Please answer this question.')).toBeInTheDocument();
    await waitFor(async () => expect(await field('In your own words')).toHaveFocus());
    await userEvent.type(await field('In your own words'), 'Fridays at 6:00');
    await pressCreate();
    await waitFor(() => expect(sent[0]?.answers).toEqual({ sources: 'news.example', time: 'Fridays at 6:00', place: 'Lisbon' }));
  });

  it('asks Backup Keeper’s folder and its computer in two fields and sends one line', async () => {
    await openForm(undefined, 'backup-keeper');
    expect(await field(words['q.folder'])).toHaveAttribute('placeholder', words['eg.folder']);
    await pressCreate();
    expect(await screen.findByText('Please answer this question.')).toBeInTheDocument();
    await userEvent.type(await field(words['q.folder']), '/home/user/my-shop');
    await pressCreate();
    // The Bot will live on atlas, so the one other computer that runs is picked already.
    const zone = ownZone();
    const source = `/home/user/my-shop (on the computer cinder)${zone === null ? '' : `. My time zone: ${zone}`}`;
    await waitFor(() => expect(sent[0]).toMatchObject({ computerId: 'c-atlas', answers: { source } }));
  });

  it('says at once that Backup Keeper has nothing to copy from, with the way to a computer, and why the others cannot be used', async () => {
    const from = async () => (await drawer()).findByRole('button', { name: /On which computer\?/ }, { timeout: 8000 });
    const { unmount, router } = await openForm('readyAlone', 'backup-keeper');
    await from();
    const d = await drawer();
    expect(await d.findByText('It needs a second computer: a copy on the same one is lost together with it.')).toBeInTheDocument();
    expect(d.queryByText('It needs 2 computers.')).toBeNull();
    await userEvent.click(await from());
    expect((await screen.findAllByText('Not running: the Bot cannot copy from it.')).length).toBeGreaterThan(0);
    await userEvent.click(await screen.findByRole('button', { name: /^New computer/ }));
    // Its form opens over this one, which keeps its answers.
    expect(await screen.findByRole('dialog', { name: 'New computer' }, { timeout: 30000 })).toBeInTheDocument();
    expect(router.state.location.searchStr).toContain('backup-keeper');
    unmount();
    await openForm('readyOtherRealm', 'backup-keeper');
    await userEvent.click(await from());
    expect((await screen.findAllByText('In another realm: the Bot cannot reach it.')).length).toBeGreaterThan(0);
  }, 60_000);

  it('counts the characters only near the end, cuts nothing, and keeps what was typed when it is too long', async () => {
    await openForm(undefined, 'morning-brief');
    await userEvent.click(await field(words['q.sources']));
    await userEvent.paste('a'.repeat(400));
    expect(screen.queryByText(/ of 500 characters/)).toBeNull();
    await userEvent.paste('b'.repeat(120));
    expect(await screen.findByText('520 of 500 characters')).toBeInTheDocument();
    await pressCreate();
    expect(await screen.findByText('Please keep this answer to 500 characters at most.')).toBeInTheDocument();
    expect(await field(words['q.sources'])).toHaveValue('a'.repeat(400) + 'b'.repeat(120));
    expect(sent).toHaveLength(0);
  });

  it('starts on the proposed model where the computer can use it, else on the usual one, and says so', async () => {
    const { unmount } = await openForm('readyProposed');
    await website();
    await showsModel(/Haiku 5\.5/);
    expect(screen.queryByText(/^Proposed:/)).toBeNull();
    await fillAndCreate();
    await waitFor(() => expect(sent[0]?.model).toBe('anthropic/claude-haiku-5-5'));
    unmount();
    await openForm();
    await website();
    await showsModel(/Hoody Free/);
    // Which of the two lines: Claude is not connected there, or it is and cannot be used (add.ownclaude.test.tsx has both apart).
    expect(await screen.findByText(/^(?:Proposed: Claude Haiku 5\.5, not available on atlas\. Hoody Free is chosen\.|Uses Hoody Free, because Claude isn’t connected on atlas)$/)).toBeInTheDocument();
  });

  it('names Claude’s models as people know them, and leaves every other name as it is', () => {
    expect(['claude-haiku-5-5', 'claude-opus-5', 'claude-sonnet-5-5-20261001', 'gpt-6-mini', ''].map(proposedName)).toEqual(['Claude Haiku 5.5', 'Claude Opus 5', 'Claude Sonnet 5.5', 'gpt-6-mini', '']);
  });

  it('takes the person’s Claude, signed in on that computer, and sends it as the model', async () => {
    await openForm();
    await userEvent.type(await website(), 'shop.example');
    await userEvent.click((await (await openChooser()).findAllByRole('option', { name: /^Claude/ }))[0]!);
    await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
    expect(modelField()).toHaveTextContent(/Claude/);
    await pressCreate();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(plan.planModelOf(sent[0]!.model)?.member).toBe('claude');
  });

  it('Claude that is signed in there: the plan’s models stand in the chooser by their names', async () => {
    await openForm('claudeSignedIn');
    await userEvent.type(await website(), 'shop.example');
    const all = await openChooser();
    await waitFor(() => expect(all.getAllByRole('option').some((o) => CLAUDES.test(o.textContent ?? ''))).toBe(true));
  });

  it('Claude that is not signed in there: its sign-in opens in the window, and nothing is sent', async () => {
    await openForm('claudePlan');
    await userEvent.type(await website(), 'shop.example');
    // Every model of the computer is in sight, and none of the Claude plan's among them.
    const all = await openChooser();
    const shown = (await all.findAllByRole('option')).map((o) => o.textContent ?? '');
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.filter((name) => CLAUDES.test(name))).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: words.model })).toBeNull());
    await signInMaker('Claude');
    expect(await screen.findByText(signStrings['runs.claude'].replace('{{computer}}', 'atlas'), undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('goes back from the models to the form with Escape, and what was typed is still there', async () => {
    await openForm();
    await userEvent.type(await website(), 'shop.example');
    await openChooser();
    await userEvent.keyboard('{Escape}');
    expect(await website()).toHaveValue('shop.example');
    // The short list closes the same way, and the window stays.
    await openModels();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(await website()).toHaveValue('shop.example');
  });

  it('says how many computers it needs, when that is more than one', async () => {
    await openForm(undefined, 'backup-keeper');
    expect(await screen.findByText('It needs 2 computers.')).toBeInTheDocument();
  });

  it('sends once when Create is pressed twice', async () => {
    let finish: (r: AddResult) => void = () => undefined;
    answer = () => new Promise((resolve) => { finish = resolve; });
    await openForm();
    await userEvent.type(await website(), 'shop.example');
    await waitFor(async () => expect(isOff(await button(CREATE))).toBe(false), { timeout: 8000 });
    const create = await button(CREATE);
    await act(async () => {
      create.click();
      create.click();
      await Promise.resolve();
    });
    expect(sent).toHaveLength(1);
    await act(async () => finish({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [] }));
    await made();
    expect(sent).toHaveLength(1);
  });
});

describe('ready', () => {
  it('the page of the new Bot opens by itself', async () => {
    answer = ends({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [] });
    const { router } = await openForm();
    await fillAndCreate();
    await made();
    expect(decodeURIComponent(router.state.location.href)).toBe('/bots?sel=c-atlas~global~site-guard');
  });
  it('names a program the computer does not have, and waits for the press', async () => {
    const { router } = await openForm('readyNoProgram');
    await fillAndCreate();
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(screen.getByText('This computer does not have: pdftotext')).toBeInTheDocument();
    expect(screen.queryByText(/^Its helpers may cost/)).toBeNull();
    expect(router.state.location.searchStr).toContain('templateBot');
    await userEvent.click(await button('Open Site Guard'));
    await made();
  });
  it('an older agent that did not take the model for the helpers: said with the place to choose it', async () => {
    answer = ends({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [], helpersUnset: true });
    await openForm();
    await fillAndCreate();
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(screen.getByText('Its helpers may cost AI credit. Choose their model in the Bot\'s Settings → Helpers.')).toBeInTheDocument();
  });
});

describe('while it works', () => {
  it('shows the five steps in their order and where it is', async () => {
    await openForm('readyWorking');
    await fillAndCreate();
    expect(await screen.findByText(words.starts.replace('{{name}}', 'Site Guard').replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    const steps = await screen.findByRole('list', { name: 'The steps' });
    const names = ['Look at the computer', 'Put its programs there', 'Make the Bot', 'Check', 'Tell it what to do'];
    expect(within(steps).getAllByRole('listitem').map((li) => names.find((n) => li.textContent?.includes(n)))).toEqual(names);
    expect(await within(steps).findByText(/^Adding Site Guard on atlas/)).toBeInTheDocument();
  });
  it('told as look, bot, files, check: each line says only what was told of it, in the same order on the screen', async () => {
    let tell: (news: AddStepNews) => void = () => undefined;
    answer = (_input, onStep) => {
      tell = onStep;
      return new Promise(() => undefined);
    };
    await openForm();
    await fillAndCreate();
    await waitFor(() => expect(sent).toHaveLength(1));
    const list = await screen.findByRole('list', { name: 'The steps' });
    /** Each line as [its name, how it stands], as a screen reader says it. */
    const lines = () => within(list).getAllByRole('listitem').map((li) => {
      const said = li.textContent ?? '';
      return [
        ['Look at the computer', 'Put its programs there', 'Make the Bot', 'Check', 'Tell it what to do'].find((n) => said.includes(n)),
        ['Done', 'Needs you', 'To do', 'Waiting', "Can't tell"].find((word) => said.includes(`· ${word}`)),
      ];
    });
    const told = (...news: AddStepNews[]) => act(() => news.forEach((n) => tell(n)));
    const shows = (look: string, files: string, bot: string, check: string, message: string) =>
      expect(lines()).toEqual([['Look at the computer', look], ['Put its programs there', files], ['Make the Bot', bot], ['Check', check], ['Tell it what to do', message]]);

    told({ step: 'look', state: 'begun' }, { step: 'look', state: 'done' }, { step: 'bot', state: 'begun' });
    shows('Done', 'To do', 'Waiting', 'To do', 'To do');
    told({ step: 'bot', state: 'done' });
    shows('Done', 'To do', 'Done', 'To do', 'To do');
    told({ step: 'files', state: 'begun' });
    shows('Done', 'Waiting', 'Done', 'To do', 'To do');
    told({ step: 'files', state: 'done' }, { step: 'check', state: 'begun' });
    shows('Done', 'Done', 'Done', 'Waiting', 'To do');
    told({ step: 'check', state: 'done' });
    shows('Done', 'Done', 'Done', 'Done', 'To do');
  });
  it('a step without an answer is no error: it is not certain, and is being checked', async () => {
    await openForm('readyUnsure');
    await fillAndCreate();
    expect(await screen.findByText(/^One step got no answer\. It is not certain yet and is being checked\./)).toBeInTheDocument();
    const said = within(await screen.findByRole('list', { name: 'The steps' })).getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(said[2]).toContain("Can't tell");
    expect(said.join()).not.toContain('Needs you');
    expect((await drawer()).queryByRole('alert')).toBeNull();
  });
});
