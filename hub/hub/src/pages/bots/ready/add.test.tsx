// Add a ready-made Bot: the form, what is sent, and every way it can end with its way on.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { plan } from '@core';
import signStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import page from '../page';
import { proposedName } from './add.logic';
import { ownZone } from './asks';
import type * as Create from './create';
import type { AddInput, AddResult, AddStepNews, CreateBotFromTemplate } from './create';
import { forgetLeft } from './left';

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

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready'), import('./AddDrawer')]);
}, 60_000);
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

const open = (state?: string, slug = 'site-guard') => renderPage(page, { path: `/bots/ready/hoody/${slug}?drawer=add`, ...(state ? { state } : {}) });
const drawer = async () => within(await screen.findByRole('dialog'));
const website = async () => (await drawer()).findByRole('textbox', { name: /^Which website should I watch\?/ });
/** An answer with an hour, as it is sent from a device in this time zone. */
const zoned = (when: string): string => {
  const zone = ownZone();
  return zone === null ? when : `${when} (my time zone: ${zone})`;
};
const button = async (name: string) => (await drawer()).findByRole('button', { name });
/** Add, once it can be pressed (the computer's models are read). */
const pressAdd = async () => {
  const add = await button('Add');
  await waitFor(() => expect(add).not.toHaveAttribute('aria-disabled', 'true'));
  await waitFor(() => expect(add).not.toBeDisabled());
  await userEvent.click(add);
};
const fillAndAdd = async (address = 'shop.example') => {
  await userEvent.type(await website(), address);
  await pressAdd();
};
const ends = (result: AddResult): CreateBotFromTemplate => () => Promise.resolve(result);

describe('the form', () => {
  it.each([['site-guard', 1], ['backup-keeper', 0]] as const)('says beside Add that a Bot runs its programs without asking, only where it does: %s', async (slug, times) => {
    await open(undefined, slug);
    expect(await button('Add')).toBeInTheDocument();
    expect((await drawer()).queryAllByText('Runs its programs without asking you each time')).toHaveLength(times);
  });

  it('sends the answers, the computer, the free name and the model, with https:// put before the address', async () => {
    await open();
    await fillAndAdd();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({ template: 'hoody/site-guard', version: '1.0.0', answers: { address: 'https://shop.example' }, computerId: 'c-atlas', botId: 'site-guard', name: 'Site Guard', model: 'hoody-ai/hoody-free' });
  });

  it('asks for a missing answer and for a full address, at the question, and sends nothing', async () => {
    await open();
    await pressAdd();
    expect(await screen.findByText('Please answer this question.')).toBeInTheDocument();
    expect(await website()).toHaveFocus();
    await userEvent.type(await website(), 'my shop');
    expect(screen.queryByText('Please answer this question.')).toBeNull();
    await pressAdd();
    expect(await screen.findByText('Enter a full web address, for example https://my-app.example')).toBeInTheDocument();
    expect(await website()).toHaveValue('my shop');
    expect(sent).toHaveLength(0);
  });

  it('hands an optional question over empty', async () => {
    await open(undefined, 'morning-brief');
    const d = await drawer();
    await userEvent.type(await d.findByRole('textbox', { name: /^Which sites/ }), 'news.example');
    // Beside a town its time counts, so no time zone goes with the hour; here none is given.
    await pressAdd();
    await waitFor(() => expect(sent[0]?.answers).toEqual({ sources: 'news.example', time: zoned('Every day at 8:00'), place: '' }));
  });

  it('takes the person’s own words after "Something else", asks for them when they are missing, and shows an example', async () => {
    await open(undefined, 'morning-brief');
    const d = await drawer();
    await userEvent.type(await d.findByRole('textbox', { name: /^Which sites/ }), 'news.example');
    await userEvent.type(d.getByRole('textbox', { name: /^Your town/ }), 'Lisbon');
    await userEvent.click(d.getByRole('radio', { name: 'Something else' }));
    expect(d.getByText('For example: weekdays at 7:30')).toBeInTheDocument();
    await pressAdd();
    expect(await screen.findByText('Please answer this question.')).toBeInTheDocument();
    const words = d.getByRole('textbox', { name: /^In your own words/ });
    await waitFor(() => expect(words).toHaveFocus());
    await userEvent.type(words, 'Fridays at 6:00');
    await pressAdd();
    await waitFor(() => expect(sent[0]?.answers).toEqual({ sources: 'news.example', time: 'Fridays at 6:00', place: 'Lisbon' }));
  });

  it('asks Backup Keeper’s folder and its computer in two fields and sends one line', async () => {
    await open(undefined, 'backup-keeper');
    const d = await drawer();
    expect(await d.findByText('For example: /home/user/my-cli')).toBeInTheDocument();
    await pressAdd();
    expect(await screen.findByText('Please answer this question.')).toBeInTheDocument();
    await userEvent.type(d.getByRole('textbox', { name: /^Which folder should it copy\?/ }), '/home/user/my-shop');
    await pressAdd();
    // The Bot will live on atlas, so the one other computer that runs is picked already.
    const zone = ownZone();
    const source = `/home/user/my-shop (on the computer cinder)${zone === null ? '' : `. My time zone: ${zone}`}`;
    await waitFor(() => expect(sent[0]).toMatchObject({ computerId: 'c-atlas', answers: { source } }));
  });

  it('says at once that Backup Keeper has nothing to copy from, with the way to a computer, and why the others cannot be used', async () => {
    const { unmount, router } = await open('readyAlone', 'backup-keeper');
    const d = await drawer();
    expect(await d.findByText('It needs a second computer: a copy on the same one is lost together with it.')).toBeInTheDocument();
    expect(d.queryByText('It needs 2 computers.')).toBeNull();
    await userEvent.click(d.getByRole('button', { name: /On which computer is the folder\?/ }));
    expect(await screen.findByText('Not running: the Bot cannot copy from it.')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(d.getByRole('button', { name: 'Get a computer' }));
    // Its form opens over this one, which keeps its answers.
    expect(await screen.findByRole('dialog', { name: 'Get a computer' }, { timeout: 30000 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/bots/ready/hoody/backup-keeper');
    unmount();
    await open('readyOtherRealm', 'backup-keeper');
    await userEvent.click(await (await drawer()).findByRole('button', { name: /On which computer is the folder\?/ }));
    expect(await screen.findByText('In another realm: the Bot cannot reach it.')).toBeInTheDocument();
  }, 60_000);

  it('counts the characters only near the end, cuts nothing, and keeps what was typed when it is too long', async () => {
    await open(undefined, 'morning-brief');
    const about = await (await drawer()).findByRole('textbox', { name: /^Which sites/ });
    await userEvent.click(about);
    await userEvent.paste('a'.repeat(400));
    expect(screen.queryByText(/ of 500 characters/)).toBeNull();
    await userEvent.paste('b'.repeat(120));
    expect(await screen.findByText('520 of 500 characters')).toBeInTheDocument();
    await pressAdd();
    expect(await screen.findByText('Please keep this answer to 500 characters at most.')).toBeInTheDocument();
    expect(about).toHaveValue('a'.repeat(400) + 'b'.repeat(120));
    expect(sent).toHaveLength(0);
  });

  it('starts on the proposed model where the computer can use it, else on the usual one, and says which', async () => {
    const { unmount } = await open('readyProposed');
    expect(await screen.findByText('The model proposed for this Bot.')).toBeInTheDocument();
    await fillAndAdd();
    await waitFor(() => expect(sent[0]?.model).toBe('anthropic/claude-haiku-5-5'));
    unmount();
    await open();
    expect(await screen.findByText(/^atlas cannot use the proposed Claude Haiku 5\.5 now, so it starts on /)).toBeInTheDocument();
  });

  it('names Claude’s models as people know them, and leaves every other name as it is', () => {
    expect(['claude-haiku-5-5', 'claude-opus-5', 'claude-sonnet-5-5-20261001', 'gpt-6-mini', ''].map(proposedName)).toEqual(['Claude Haiku 5.5', 'Claude Opus 5', 'Claude Sonnet 5.5', 'gpt-6-mini', '']);
  });

  it('takes the person’s Claude, signed in on that computer, and sends it as the model', async () => {
    await open();
    await userEvent.type(await website(), 'shop.example');
    await userEvent.click(await button('Change model'));
    const d = await drawer();
    await userEvent.click((await d.findAllByRole('option', { name: /^Claude/ }))[0]!);
    await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
    expect(await screen.findByText('The model you chose.')).toBeInTheDocument();
    await pressAdd();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(plan.planModelOf(sent[0]!.model)?.member).toBe('claude');
  });

  it('Claude that is not signed in there: its sign-in opens in the drawer, and nothing is sent', async () => {
    await open('claudePlan');
    await userEvent.type(await website(), 'shop.example');
    await userEvent.click(await button('Change model'));
    const d = await drawer();
    expect(d.queryByRole('option', { name: /Claude (?:Fable|Haiku|Opus)/ })).toBeNull();
    await userEvent.click(await d.findByRole('radio', { name: 'Use your Claude account' }));
    expect(await d.findByText(signStrings['runs.claude'].replace('{{computer}}', 'atlas'), undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('goes back from the models to the form with Escape, and what was typed is still there', async () => {
    await open();
    await userEvent.type(await website(), 'shop.example');
    await userEvent.click(await button('Change model'));
    expect(await screen.findByRole('button', { name: 'Back to the form' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(await website()).toHaveValue('shop.example');
  });

  it('says how many computers it needs, when that is more than one', async () => {
    await open(undefined, 'backup-keeper');
    expect(await screen.findByText('It needs 2 computers.')).toBeInTheDocument();
  });

  it('sends once when Add is pressed twice', async () => {
    let finish: (r: AddResult) => void = () => undefined;
    answer = () => new Promise((resolve) => { finish = resolve; });
    await open();
    await userEvent.type(await website(), 'shop.example');
    const add = await button('Add');
    await waitFor(() => expect(add).not.toBeDisabled());
    await act(async () => {
      add.click();
      add.click();
      await Promise.resolve();
    });
    expect(sent).toHaveLength(1);
    await act(async () => finish({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [] }));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(sent).toHaveLength(1);
  });
});

describe('ready', () => {
  it('opens the chat of the new Bot', async () => {
    answer = ends({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [] });
    const { router } = await open();
    await fillAndAdd();
    await userEvent.click(await button('Open Site Guard'));
    await waitFor(() => expect(decodeURIComponent(router.state.location.href)).toBe('/bots?sel=c-atlas~global~site-guard'));
  });
  it('names a program the computer does not have', async () => {
    await open('readyNoProgram');
    await fillAndAdd();
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(screen.getByText('This computer does not have: pdftotext')).toBeInTheDocument();
    expect(screen.queryByText(/helpers/i)).toBeNull();
  });
  it('an older agent that did not take the model for the helpers: said with the place to choose it', async () => {
    answer = ends({ state: 'ready', botKey: 'c-atlas~global~site-guard', programsMissing: [], helpersUnset: true });
    await open();
    await fillAndAdd();
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(screen.getByText('Its helpers may cost AI credit. Choose their model in the Bot\'s Settings → Helpers.')).toBeInTheDocument();
  });
});

describe('while it works', () => {
  it('shows the five steps in their order and where it is', async () => {
    await open('readyWorking');
    await fillAndAdd();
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
    await open();
    await fillAndAdd();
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
    await open('readyUnsure');
    await fillAndAdd();
    expect(await screen.findByText(/^One step got no answer\. It is not certain yet and is being checked\./)).toBeInTheDocument();
    const said = within(await screen.findByRole('list', { name: 'The steps' })).getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(said[2]).toContain("Can't tell");
    expect(said.join()).not.toContain('Needs you');
    expect((await drawer()).queryByRole('alert')).toBeNull();
  });
});
