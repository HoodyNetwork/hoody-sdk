// Signed out, or not readable, at a press: Add and Go on call nothing, what was typed stays, and after the sign-in it goes
// on only when the person presses again. (What the reads themselves make of an agent's answers: agentNow.test.tsx.)
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, userEvent, waitFor } from '@app/testing';
import signInStrings from '@app/agentSignIn.strings.en.json';
import type * as Core from '@core';
import { button, loadWindow, made, nameField, openForm, pickComputer, press, pressCreate, website } from './add.testkit';
import type * as Now from './agentNow';
import type { AgentNow } from './agentNow';
import type * as Create from './create';
import type { AddInput, AddResult, CreateBotFromTemplate } from './create';
import { forgetLeft } from './left';

const w = vi.hoisted(() => ({ signIns: [] as string[] }));
const sent: AddInput[] = [];
let answers: AddResult[] = [];
/** What each read at a press says, one after the other; 'sample': as the fixture state says. */
let agent: (AgentNow | 'sample')[] = [];
let reads = 0;

vi.mock('./create', async (original) => {
  const real = await original<typeof Create>();
  const create: CreateBotFromTemplate = (input, onStep, signal) => {
    sent.push(input);
    const next = answers.shift();
    return next ? Promise.resolve(next) : real.createBotFromTemplate(input, onStep, signal);
  };
  return { ...real, createBotFromTemplate: create };
});
vi.mock('./agentNow', async (original) => {
  const real = await original<typeof Now>();
  return {
    ...real,
    agentNow: (id: string) => {
      reads++;
      const next = agent.shift() ?? 'ready';
      return next === 'sample' ? real.agentNow(id) : Promise.resolve(next);
    },
  };
});
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  return {
    ...real,
    signInAgent: (_ctx: Core.Ctx, target: Core.Target) => {
      w.signIns.push(target.container.id);
      return Promise.resolve({ kind: 'signedIn' });
    },
  };
});

beforeAll(async () => { await loadWindow(); }, 60_000);
beforeEach(() => {
  forgetLeft();
  sent.length = 0;
  answers = [];
  agent = [];
  reads = 0;
  w.signIns = [];
});

const FIRST = 'Sign in to your agent first';
const stopped: AddResult = { state: 'unfinished', botKey: null, checked: true, missing: ['bot'], programsMissing: [], firstMessage: { text: '', state: 'not_sent' } };
const add = async (state?: string) => {
  await openForm(state);
  await userEvent.type(await website(), 'shop.example');
  await userEvent.clear(await nameField());
  await userEvent.type(await nameField(), 'Shop Guard');
  await pressCreate();
};
const typedIsThere = async () => {
  expect(await website()).toHaveValue('https://shop.example');
  expect(await nameField()).toHaveValue('Shop Guard');
};

describe('signed out at the press of Add', () => {
  it('calls nothing, keeps what was typed, and goes on after the sign-in only at the next press', async () => {
    agent = ['signedOut'];
    await add();
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    await typedIsThere();
    // The focus comes to it, so that a screen reader says it.
    await waitFor(() => expect(screen.getByRole('group', { name: FIRST })).toHaveFocus());
    expect(screen.queryByText(/at the top of the Hub/)).toBeNull();
    await press(signInStrings['signin.press']);
    expect(await screen.findByText('The agent on atlas is signed in to your account.')).toBeInTheDocument();
    expect(w.signIns).toHaveLength(1);
    expect(screen.queryByText(FIRST)).toBeNull();
    expect(sent).toHaveLength(0);
    await typedIsThere();
    const before = reads;
    await pressCreate();
    await made('shop-guard');
    expect(sent).toHaveLength(1);
    // Read again at that press too.
    expect(reads).toBe(before + 1);
  });

  it('is asked at every press: still signed out, still nothing called', async () => {
    agent = ['signedOut', 'signedOut'];
    await add();
    await screen.findByText(FIRST);
    await pressCreate();
    await waitFor(() => expect(reads).toBe(2));
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('in the sample state: said before the first press, and after it', async () => {
    agent = ['sample'];
    await openForm('readySignedOut');
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    await userEvent.type(await website(), 'shop.example');
    await pressCreate();
    await waitFor(() => expect(reads).toBe(1));
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    expect(await website()).toHaveValue('https://shop.example');
  });
});

it('on a computer the Hub does not show: says that the sign-in shows it, and signs that one in', async () => {
  agent = ['signedOut'];
  await openForm();
  await userEvent.type(await website(), 'shop.example');
  await pickComputer('cinder');
  await pressCreate();
  expect(await screen.findByText(FIRST)).toBeInTheDocument();
  expect(screen.getByText('The sign-in also shows cinder at the top of the Hub.')).toBeInTheDocument();
  await press(signInStrings['signin.press']);
  expect(await screen.findByText('The agent on cinder is signed in to your account.')).toBeInTheDocument();
  expect(w.signIns).toEqual(['c-cinder']);
  expect(sent).toHaveLength(0);
  expect(await website()).toHaveValue('https://shop.example');
  await pressCreate();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({ computerId: 'c-cinder' });
});

describe('signed out between Add and Go on', () => {
  it('Go on calls nothing; after the sign-in the next press sends the same again', async () => {
    agent = ['ready', 'signedOut'];
    answers = [stopped];
    await add();
    await screen.findByText(/the Bot is not made yet\./);
    expect(sent).toHaveLength(1);
    await press('Go on');
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    // What broke off is still said, and Go on still stands there.
    expect(screen.getByText(/the Bot is not made yet\./)).toBeInTheDocument();
    await press(signInStrings['signin.press']);
    await screen.findByText('The agent on atlas is signed in to your account.');
    expect(sent).toHaveLength(1);
    await press('Go on');
    await made('shop-guard');
    // Everything typed is in it: the same call with the same id.
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[1]).toMatchObject({ botId: 'shop-guard', name: 'Shop Guard', answers: { address: 'https://shop.example' } });
  });
});

describe('the computer does not answer', () => {
  it('Add calls nothing and keeps what was typed; Try again reads anew first', async () => {
    agent = ['unread', 'unread'];
    await add();
    expect(await screen.findByText('atlas does not answer')).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    await typedIsThere();
    await press('Try again');
    await waitFor(() => expect(reads).toBe(2));
    expect(await screen.findByText('atlas does not answer')).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    await press('Try again');
    await made('shop-guard');
    expect(sent).toHaveLength(1);
  });

  it('Go on calls nothing', async () => {
    agent = ['ready', 'unread'];
    answers = [stopped];
    await add();
    await screen.findByText(/the Bot is not made yet\./);
    await press('Go on');
    expect(await screen.findByText('atlas does not answer')).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(await button('Go on')).toBeInTheDocument();
  });
});

describe('the call itself says that a Bot of this name rests', () => {
  it('at Add, right after the agent said that it is signed in: the Bot is of another account, and another name helps', async () => {
    answers = [{ state: 'refused', code: 'BOT_RESTING' }];
    await add();
    expect(await screen.findByText('A Bot of another account already has this name on this computer. Choose another name.')).toBeInTheDocument();
    expect(screen.queryByText(FIRST)).toBeNull();
    await typedIsThere();
    await press('Use the name Site Guard');
    await pressCreate();
    await made();
    expect(sent.map((i) => i.botId)).toEqual(['shop-guard', 'site-guard']);
  });

  it('at Add, when the agent refuses it as signed out: the same words and sign-in, and what was typed stays', async () => {
    answers = [{ state: 'refused', code: 'hoody_auth_expired' }];
    await add();
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    expect(await button(signInStrings['signin.press'])).toBeInTheDocument();
    await typedIsThere();
  });

  it('at Add, when the agent cannot tell (the code names no cause): not said as signed out; the sign-in and Check again, and what was typed stays', async () => {
    answers = [{ state: 'refused', code: 'restriction_unknown' }];
    await add();
    expect(await screen.findByText(signInStrings['signin.need.unsure'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    expect(screen.queryByText(FIRST)).toBeNull();
    expect(await button(signInStrings['signin.press'])).toBeInTheDocument();
    expect(await button(signInStrings['signin.check'])).toBeInTheDocument();
    await typedIsThere();
  });

  it('at Go on: the same words and sign-in, and what broke off is still said', async () => {
    answers = [stopped, { state: 'refused', code: 'BOT_RESTING' }];
    await add();
    await screen.findByText(/the Bot is not made yet\./);
    await press('Go on');
    expect(await screen.findByText(FIRST)).toBeInTheDocument();
    expect(screen.getByText(/the Bot is not made yet\./)).toBeInTheDocument();
    await press(signInStrings['signin.press']);
    await screen.findByText('The agent on atlas is signed in to your account.');
    // The sign-in alone sends nothing; the next press sends the same again.
    expect(sent).toHaveLength(2);
    await press('Go on');
    await made('shop-guard');
    expect(sent[2]).toEqual(sent[0]);
  });
});
