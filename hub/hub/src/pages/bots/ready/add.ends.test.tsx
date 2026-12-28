// An Add that was refused or broke off: what the person reads, what stays typed, and the way on.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { plan } from '@core';
import signStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import page from '../page';
import type * as Create from './create';
import type { AddInput, AddResult, AddStepNews, CreateBotFromTemplate } from './create';
import { forgetLeft } from './left';

const sent: AddInput[] = [];
/** Of each call, whether it went on with an earlier one. */
const wentOn: (boolean | undefined)[] = [];
/** How the calls end, one after the other; none left: the sample data plays. 'throws': no answer came. */
let answers: (AddResult | 'throws')[] = [];
/** What each of those calls tells about its steps before it ends. */
let news: AddStepNews[] = [];
vi.mock('./create', async (original) => {
  const real = await original<typeof Create>();
  const create: CreateBotFromTemplate = (input, onStep, signal, goesOn) => {
    sent.push(input);
    wentOn.push(goesOn);
    const next = answers.shift();
    if (next === undefined) return real.createBotFromTemplate(input, onStep, signal);
    news.forEach(onStep);
    return next === 'throws' ? Promise.reject(new Error('gone')) : Promise.resolve(next);
  };
  return { ...real, createBotFromTemplate: create };
});

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready'), import('./AddDrawer')]);
}, 60_000);
beforeEach(() => {
  forgetLeft();
  sent.length = 0;
  wentOn.length = 0;
  answers = [];
  news = [];
});

type Unfinished = Extract<AddResult, { state: 'unfinished' }>;
const unfinished = (over: Partial<Unfinished>): Unfinished => ({ state: 'unfinished', botKey: null, checked: true, missing: ['bot'], programsMissing: [], firstMessage: { text: '', state: 'not_sent' }, ...over });
/** Each step's name with how it stands, as a screen reader says it. */
const steps = async () => within(await screen.findByRole('list', { name: 'The steps' })).getAllByRole('listitem').map((li) => {
  const said = li.textContent ?? '';
  return ['Done', 'Needs you', 'To do', 'Waiting', "Can't tell"].find((word) => said.includes(`· ${word}`));
});

const KEY = 'c-atlas~global~site-guard';
const drawer = async () => within(await screen.findByRole('dialog'));
const website = async () => (await drawer()).findByRole('textbox', { name: /^Which website should I watch\?/ });
const button = async (name: string) => (await drawer()).findByRole('button', { name });
const pressAdd = async () => {
  const add = await button('Add');
  await waitFor(() => expect(add).not.toBeDisabled());
  await waitFor(() => expect(add).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(add);
};
/** Opens the drawer, answers its question and presses Add. */
const add = async (state?: string) => {
  const r = await renderPage(page, { path: '/bots/ready/hoody/site-guard?drawer=add', ...(state ? { state } : {}) });
  await userEvent.type(await website(), 'shop.example');
  await pressAdd();
  return r;
};

describe('refused: nothing was made, and what was typed stays', () => {
  it('at the question it is about', async () => {
    await add('readyRefused');
    expect(await screen.findByText('Enter a full web address, for example https://my-app.example')).toBeInTheDocument();
    expect(await website()).toHaveValue('https://shop.example');
    await waitFor(async () => expect(await website()).toHaveFocus());
  });

  it('at the name when its folder is there already, with another name to take', async () => {
    await add('readyFolder');
    expect(await screen.findByText('A folder of this name is there already. Nothing is overwritten. Choose another name.')).toBeInTheDocument();
    expect(await website()).toHaveValue('https://shop.example');
    expect((await drawer()).getByRole('textbox', { name: 'Name' })).toHaveValue('Site Guard');
    await userEvent.click(await button('Use the name Site Guard 2'));
    answers = [{ state: 'ready', botKey: `${KEY}-2`, programsMissing: [] }];
    await pressAdd();
    expect(await screen.findByText('Site Guard 2 is ready')).toBeInTheDocument();
    expect(sent[1]).toMatchObject({ botId: 'site-guard-2', name: 'Site Guard 2', answers: { address: 'https://shop.example' } });
  });

  it('at the name when a Bot of it exists', async () => {
    answers = [{ state: 'refused', code: 'BOT_EXISTS' }];
    await add();
    expect(await screen.findByText('A Bot with this identifier already exists on this computer.')).toBeInTheDocument();
    expect(await button('Use the name Site Guard 2')).toBeInTheDocument();
  });

  it.each([
    ['OTHER_VERSION', 'A Bot of this name is there already, made from another version. Choose another name.'],
    ['NOT_FROM_TEMPLATE', 'A Bot of this name is there already, and it was not made from a ready-made Bot. Choose another name.'],
  ])('at the name for %s, with another name to take', async (code, words) => {
    answers = [{ state: 'refused', code }];
    await add();
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(await website()).toHaveValue('https://shop.example');
    await userEvent.click(await button('Use the name Site Guard 2'));
    await pressAdd();
    expect(await screen.findByText('Site Guard 2 is ready')).toBeInTheDocument();
    expect(sent[1]).toMatchObject({ botId: 'site-guard-2' });
  });

  it('at the name when it is too long for the Bot', async () => {
    answers = [{ state: 'refused', code: 'TEXT_TOO_LONG', field: 'folder' }];
    await add();
    expect(await screen.findByText('This name is too long for this Bot. Choose a shorter one.')).toBeInTheDocument();
  });

  it.each(['BOT_EXISTS', 'FOLDER_IN_USE'])('%s after an earlier call had begun: Go on would never end, so the form with another name', async (code) => {
    answers = [unfinished({}), { state: 'refused', code }];
    await add();
    await userEvent.click(await button('Go on'));
    await userEvent.click(await button('Use the name Site Guard 2'));
    expect(await website()).toHaveValue('https://shop.example');
    await pressAdd();
    expect(await screen.findByText('Site Guard 2 is ready')).toBeInTheDocument();
    expect(wentOn).toEqual([false, true, false]);
  });

  it('too old after an earlier call had begun: back to the form, for the Bot was taken back', async () => {
    answers = [unfinished({}), { state: 'refused', code: 'AGENT_TOO_OLD' }];
    await add();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText(/^The Hoody agent on atlas is too old for this\. Nothing was made\./)).toBeInTheDocument();
    expect(await website()).toHaveValue('https://shop.example');
    expect((await drawer()).queryByRole('button', { name: 'Go on' })).toBeNull();
    expect(screen.queryByText(/Its programs are there/)).toBeNull();
  });

  it('with the way to the update when the agent is too old', async () => {
    const { router } = await add('readyAgentOld');
    expect(await screen.findByText(/^The Hoody agent on atlas is too old for this\. Nothing was made\./)).toBeInTheDocument();
    const went = vi.spyOn(router, 'navigate');
    await userEvent.click(await button('Update it from Computers'));
    expect(went).toHaveBeenCalledWith(expect.objectContaining({ href: '/computers?sel=atlas.c-atlas' }));
    // What was typed is not thrown away without asking.
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    expect(await website()).toHaveValue('https://shop.example');
    await userEvent.click(await button('Discard'));
    // Only the Bots page is served here, so the address of Computers itself is not reached.
    await waitFor(() => expect(router.state.location.pathname).not.toContain('/ready'));
  });

  it.each([
    ['not_built_yet', 'Ready-made Bots cannot be added yet. Nothing was made.'],
    ['COMPUTER_REFUSED', 'atlas did not allow it. Nothing was made. Look whether it is running and signed in, then try again.'],
    ['SOMETHING_NEW', 'It was not added, and nothing was made. The reason given: SOMETHING_NEW'],
  ])('above the button for %s', async (code, words) => {
    answers = [{ state: 'refused', code }];
    await add();
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(await website()).toHaveValue('https://shop.example');
    expect(await button('Add')).toBeInTheDocument();
  });

  it('for Claude Code that is too old for a Bot: the sentence, never the code, and its update by one press, which ends the refusal', async () => {
    plan.endPlanJobs();
    answers = [{ state: 'refused', code: 'delegated_version_unsupported' }];
    await add();
    expect(await screen.findByText('Not added')).toBeInTheDocument();
    // Said once, by the update's own line.
    expect(document.body.textContent?.match(/too old/g)).toHaveLength(1);
    expect(screen.getByText(/^Claude Code on .+ is too old\.$/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('delegated_version_unsupported');
    expect(await website()).toHaveValue('https://shop.example');
    await userEvent.click(await button(signStrings.update));
    await waitFor(() => expect(screen.queryByText('Not added')).toBeNull());
    expect(await button('Add')).toBeInTheDocument();
    // Pressed once, for the update: the Bot is asked for again only by the person.
    expect(sent).toHaveLength(1);
  });
});

describe('broken off', () => {
  it('without the Bot: Go on sends exactly the same again and finishes', async () => {
    await add('readyNoBot');
    expect(await screen.findByText(/^Its programs are there, the Bot is not made yet\./)).toBeInTheDocument();
    expect((await drawer()).queryByRole('button', { name: 'Open the Bot' })).toBeNull();
    // The words of the dialog's own × are the same: the footer's one is the one with text.
    expect((await drawer()).getAllByRole('button', { name: 'Close' }).length).toBeGreaterThan(0);
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
  });

  it('with files missing: does not say that they are there', async () => {
    answers = [unfinished({ missing: ['file look.ts', 'bot'] })];
    await add();
    expect(await screen.findByText(/^Not all of its programs are there, and the Bot is not made yet\./)).toBeInTheDocument();
  });

  it('with the Bot: names what is missing, and offers Go on and the Bot', async () => {
    const { router } = await add('readyHalf');
    expect(await screen.findByText(/^The Bot is made\. Still missing: watch\.ts, accepting any file/)).toBeInTheDocument();
    expect(await button('Go on')).toBeInTheDocument();
    await userEvent.click(await button('Open the Bot'));
    await waitFor(() => expect(decodeURIComponent(router.state.location.href)).toBe(`/bots?sel=${KEY}`));
  });

  it('without an answer: says that nobody knows, and Go on is safe', async () => {
    answers = ['throws'];
    await add();
    expect(await screen.findByText(/^The connection broke off, so it is not known how far it came\. .*It never makes a second Bot\./)).toBeInTheDocument();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(sent[1]).toEqual(sent[0]);
  });

  it('without an answer before anything began: Go on is a first call again, so a Bot of that name there now is somebody else\'s', async () => {
    news = [{ step: 'look', state: 'begun' }];
    answers = ['throws', { state: 'refused', code: 'BOT_EXISTS' }];
    await add();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('A Bot with this identifier already exists on this computer.')).toBeInTheDocument();
    expect(await website()).toHaveValue('https://shop.example');
    await userEvent.click(await button('Use the name Site Guard 2'));
    await pressAdd();
    expect(await screen.findByText('Site Guard 2 is ready')).toBeInTheDocument();
    expect(wentOn).toEqual([false, false, false]);
  });

  it('without an answer once its files were on their way: Go on finishes that one, however often it breaks off', async () => {
    news = [{ step: 'look', state: 'done' }, { step: 'files', state: 'begun' }];
    answers = ['throws', 'throws'];
    await add();
    await userEvent.click(await button('Go on'));
    await waitFor(() => expect(wentOn).toHaveLength(2));
    news = [];
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(wentOn).toEqual([false, true, true]);
  });

  it('refused when it went on: does not say that nothing was made', async () => {
    answers = [unfinished({}), { state: 'refused', code: 'COMPUTER_REFUSED' }];
    await add();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText(/The reason given: COMPUTER_REFUSED/)).toBeInTheDocument();
    expect(screen.queryByText(/nothing was made/i)).toBeNull();
    expect(await button('Go on')).toBeInTheDocument();
  });

  it.each([
    ['when it went on', [unfinished({}), { state: 'refused', code: 'delegated_version_unsupported' }]],
    ['at its Bot', [unfinished({ code: 'delegated_version_unsupported', status: 409 })]],
    ['with the Bot made', [unfinished({ botKey: KEY, missing: ['first message'], code: 'delegated_version_unsupported', status: 409 })]],
  ] as [string, AddResult[]][])('Claude Code too old for a Bot (%s): said once, never the code; "Update it" takes nothing else away, and Go on stays', async (_n, ends) => {
    plan.endPlanJobs();
    answers = [...ends];
    await add();
    if (ends.length > 1) await userEvent.click(await button('Go on'));
    const update = await button(signStrings.update);
    expect(screen.getByText(/^Claude Code on .+ is too old\.$/)).toBeInTheDocument();
    expect(document.body.textContent?.match(/too old/g)).toHaveLength(1);
    expect(document.body.textContent).not.toContain('delegated_version_unsupported');
    const made = ends.some((e) => e.state === 'unfinished' && e.botKey !== null);
    const stands = async () => {
      expect(screen.getByText('Not finished yet')).toBeInTheDocument();
      expect(await button('Add another one instead')).toBeInTheDocument();
      expect(await button('Go on')).toBeInTheDocument();
      if (made) {
        expect(screen.getByText(/^The Bot is made\. Still missing: the first message\./)).toBeInTheDocument();
        expect(await button('Open the Bot')).toBeInTheDocument();
      }
    };
    await stands();
    await userEvent.click(update);
    await waitFor(() => expect(screen.queryByText(/too old/)).toBeNull());
    await stands();
  });
});

describe('the drawer was closed after it broke off', () => {
  /** Away from the drawer and back to it, within one Hub (a page drawn anew is a new start, which keeps nothing). */
  const again = async ({ router }: Awaited<ReturnType<typeof add>>) => {
    await act(() => router.navigate({ href: '/bots/ready/hoody/site-guard', ignoreBlocker: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(() => router.navigate({ href: '/bots/ready/hoody/site-guard?drawer=add' }));
  };
  it('the next Add opens on it: Go on sends the same again and makes no second Bot', async () => {
    answers = [unfinished({ botKey: KEY, missing: ['first message'] })];
    const r = await add();
    await screen.findByText(/^The Bot is made\. Still missing: the first message\./);
    await again(r);
    expect(await screen.findByText(/^The Bot is made\. Still missing: the first message\./)).toBeInTheDocument();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(sent[1]).toEqual(sent[0]);
    expect(wentOn).toEqual([false, true]);
  });

  it('left while it was working: nobody knows how far it came, and Go on is offered', async () => {
    const r = await add('readyWorking');
    await screen.findByRole('list', { name: 'The steps' });
    await waitFor(() => expect(sent).toHaveLength(1));
    await again(r);
    expect(await screen.findByText(/^The connection broke off, so it is not known how far it came\./)).toBeInTheDocument();
    expect(await button('Go on')).toBeInTheDocument();
  });

  it('"Add another one instead" opens the form with the same answers and the next free name', async () => {
    answers = [unfinished({})];
    const r = await add();
    await userEvent.click(await button('Add another one instead'));
    expect(await website()).toHaveValue('https://shop.example');
    expect((await drawer()).getByRole('textbox', { name: 'Name' })).toHaveValue('Site Guard 2');
    await pressAdd();
    expect(await screen.findByText('Site Guard 2 is ready')).toBeInTheDocument();
    expect(wentOn).toEqual([false, false]);
    // Finished: the next Add is a fresh form.
    await again(r);
    expect(await website()).toHaveValue('');
  });
});

const UNCHECKED = 'The computer did not answer at the end, so it is not certain what is there. Go on checks it and finishes the rest.';

describe('nothing could be read back at the end', () => {
  it('says only that it is not certain, calls nothing missing, and Go on sends the same again', async () => {
    await add('readyUnchecked');
    expect(await screen.findByText(UNCHECKED)).toBeInTheDocument();
    expect((await drawer()).queryByText(/missing|not made yet|not all of its programs|accepting any file|first message/i)).toBeNull();
    expect(await steps()).toEqual(['Done', 'Done', "Can't tell", "Can't tell", 'To do']);
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
  });

  it('with a Bot that is there: the same words, Go on and the Bot, also when only the first message is called missing', async () => {
    answers = [unfinished({ botKey: KEY, checked: false, missing: ['first message'], firstMessage: { text: 'Please watch.', state: 'not_sent' } })];
    await add();
    expect(await screen.findByText(UNCHECKED)).toBeInTheDocument();
    expect(await button('Go on')).toBeInTheDocument();
    expect(await button('Open the Bot')).toBeInTheDocument();
    expect(screen.queryByText(/Still missing/)).toBeNull();
    expect((await drawer()).queryByRole('button', { name: 'Copy the first message' })).toBeNull();
  });
});

describe('the steps after it broke off', () => {
  it('a step without an answer stands as the reading back found it', async () => {
    news = [{ step: 'look', state: 'done' }, { step: 'files', state: 'unknown' }, { step: 'bot', state: 'unknown' }, { step: 'check', state: 'done' }];
    answers = [unfinished({ missing: ['bot', 'first message'] })];
    await add();
    await screen.findByText(/^Its programs are there, the Bot is not made yet\./);
    expect(await steps()).toEqual(['Done', 'Done', 'Needs you', 'Done', 'To do']);
  });
  it('a refused step is the one that needs the person', async () => {
    news = [{ step: 'look', state: 'done' }, { step: 'files', state: 'begun' }, { step: 'files', state: 'refused', code: 'disk_full' }];
    answers = [unfinished({ missing: ['file look.ts', 'bot'], code: 'disk_full' })];
    await add();
    expect(await screen.findByText(/The reason given: disk_full\./)).toBeInTheDocument();
    expect(await steps()).toEqual(['Done', 'Needs you', 'To do', 'To do', 'To do']);
  });
});

describe('only the first message is missing', () => {
  const UNSURE = 'It is not certain that its first message arrived. Go on checks it.';
  const LOOK = 'Look into the chat. If this message is not there, send it yourself.';
  const copy = async () => (await drawer()).queryByRole('button', { name: 'Copy the first message' });
  /** The main button is the last one of the drawer; the Bot's own button stands beside it. */
  const mainButton = async () => (await drawer()).getAllByRole('button').at(-1);
  const unknown = unfinished({ botKey: KEY, missing: ['first message'], firstMessage: { text: 'Please watch https://shop.example.', state: 'unknown' } });

  it('not sent: missing like anything else, so Go on sends the same again and finishes; no Copy', async () => {
    await add('readyNotSent');
    expect(await screen.findByText(/^The Bot is made\. Still missing: the first message\./)).toBeInTheDocument();
    expect(await mainButton()).toHaveAccessibleName('Go on');
    expect(await button('Open the Bot')).toBeInTheDocument();
    expect(await copy()).toBeNull();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
  });

  it('not known: says so, Go on checks it and finishes; no Copy before that', async () => {
    await add('readyMaybeSent');
    expect(await screen.findByText(UNSURE)).toBeInTheDocument();
    expect(await mainButton()).toHaveAccessibleName('Go on');
    expect(await button('Open the Bot')).toBeInTheDocument();
    expect(await copy()).toBeNull();
    expect(screen.queryByText(LOOK)).toBeNull();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText('Site Guard is ready')).toBeInTheDocument();
    expect(sent[1]).toEqual(sent[0]);
  });

  it('still not known after Go on: look into the chat, with the message to copy and the Bot to open', async () => {
    const { router } = await add('readyMaybeStill');
    await screen.findByText(UNSURE);
    expect(await copy()).toBeNull();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText(LOOK)).toBeInTheDocument();
    expect((await drawer()).getByText('Please watch my website https://shop.example.')).toBeInTheDocument();
    expect(await copy()).toBeInTheDocument();
    expect((await drawer()).queryByRole('button', { name: 'Go on' })).toBeNull();
    expect(sent).toHaveLength(2);
    await userEvent.click(await button('Open the Bot'));
    await waitFor(() => expect(decodeURIComponent(router.state.location.href)).toBe(`/bots?sel=${KEY}`));
  });

  it('not sent, with nothing listed as missing: the first message is still named', async () => {
    answers = [{ ...unknown, missing: [], firstMessage: { text: 'Please watch.', state: 'not_sent' } }];
    await add();
    expect(await screen.findByText(/^The Bot is made\. Still missing: the first message\./)).toBeInTheDocument();
  });

  it('a Go on that was refused did not come back with unknown: still no Copy', async () => {
    answers = [unknown, { state: 'refused', code: 'COMPUTER_REFUSED' }];
    await add();
    await screen.findByText(UNSURE);
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText(/The reason given: COMPUTER_REFUSED/)).toBeInTheDocument();
    expect(screen.getByText(UNSURE)).toBeInTheDocument();
    expect(await copy()).toBeNull();
    expect(await button('Go on')).toBeInTheDocument();
  });

  it('unknown while other parts are missing too: no Copy, also after Go on', async () => {
    answers = [unfinished({}), { ...unknown, missing: ['file watch.ts', 'first message'] }];
    await add();
    await userEvent.click(await button('Go on'));
    expect(await screen.findByText(/Still missing: watch\.ts, the first message/)).toBeInTheDocument();
    expect(await copy()).toBeNull();
    expect(await button('Go on')).toBeInTheDocument();
  });
});
