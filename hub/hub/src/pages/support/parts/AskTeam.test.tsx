// "Ask the team" at the end of an open Questions row: who gets the button, the one field and what goes along with it, and
// the outcomes it shares with New ticket (a lost answer is held and never sent again, a refusal keeps the text).
import { act, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { capture, heldAttempts, holdAttempt, reply, type FixtureRequest, type FixtureRule } from '@core';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import { bump, resetCore } from '@core/ctx';
import type { QuestionsAsideProps } from '@kit';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fixtures, { requestLog, T_OPEN } from '../fixtures';
import { links } from '../links';
import { askTeam } from '../logic';
import page from '../page';
import { routes } from '../routes';
import pageStrings from '../strings.en.json';
import AskTeam, { Form } from './AskTeam';
import { NewTicket } from './NewTicket';
import { ServerRequest } from './ServerRequest';
import strings from './AskTeam.strings.en.json';

type From = Omit<QuestionsAsideProps, 'onOpen'>;
const FILES: From = { pageId: 'files', page: 'Files', pageEnglish: 'Files', computer: 'atlas' };
const message = 'My upload stops at 80 %.\nI tried it twice.';
const lock = 'support:create';
const writes = () => requestLog.filter((r) => r.route === 'create');
const button = (name: string) => screen.getByRole('button', { name });
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  requestLog.length = 0;
});
afterEach(() => resetCore());

/** The button and the form it opens, side by side as the shell draws them (shell/QuestionsAside.tsx). */
function Ask(from: From) {
  const [asked, setAsked] = useState(false);
  return <><AskTeam {...from} onOpen={() => setAsked(true)} />{asked && <Form {...from} onClose={() => setAsked(false)} />}</>;
}
type State = keyof typeof fixtures.states;
async function draw(state: State = 'default', from = FILES, rules: readonly FixtureRule[] = []) {
  function Row() {
    return <><h1 data-hub-title tabIndex={-1}>Page</h1><Ask {...from} /></>;
  }
  return renderPage({ ...page, load: async () => ({ default: Row }) }, { path: '/support', rules: [...rules, ...fixtures.states[state]] });
}
async function open() {
  await userEvent.click(await screen.findByRole('button', { name: strings.open }));
  const drawer = await screen.findByRole('dialog', { name: strings.open });
  return { drawer, box: within(drawer).getByRole('textbox', { name: strings.label }) };
}
async function send(box: HTMLElement, value = message) {
  type(box, value);
  await userEvent.click(button(pageStrings['action.send']));
}

describe('who gets the button', () => {
  it.each(['default', 'nearLimit', 'banned'] as const)('an account that can write a ticket (%s)', async (state) => {
    await draw(state);
    expect(await screen.findByRole('button', { name: strings.open })).toBeVisible();
  });
  it.each(['member', 'noPermission', 'token'] as const)('nobody whose tickets Support refuses (%s)', async (state) => {
    await draw(state);
    await screen.findByRole('heading', { name: 'Page' });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByRole('button', { name: strings.open })).toBeNull();
  });
  it('nobody while Support is off; a passing failure keeps the button', async () => {
    const { unmount } = await draw('default', FILES, [reply(routes.limits, { status: 503, body: { statusCode: 503, error: 'SUPPORT_UNAVAILABLE', message: 'x' } })]);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByRole('button', { name: strings.open })).toBeNull();
    unmount();
    await draw('default', FILES, [reply(routes.limits, { status: 500, body: { statusCode: 500, error: 'INTERNAL_SERVER_ERROR', message: 'x' } })]);
    expect(await screen.findByRole('button', { name: strings.open }, { timeout: 8000 })).toBeVisible();
  });
});

describe('the one field', () => {
  it('has the focus, names what goes along and sends one ordinary ticket', async () => {
    const { router } = await draw();
    const { drawer, box } = await open();
    expect(within(drawer).getAllByRole('textbox')).toHaveLength(1);
    await waitFor(() => expect(box).toHaveFocus());
    expect(box).toHaveAccessibleDescription(/this page \(Files\).*\(atlas\)\. Never paste passwords, keys or tokens\./);
    expect(isOff(button(pageStrings['action.send']))).toBe(true);
    await send(box, `  ${message}  `);
    expect(await within(drawer).findByText(strings.sent)).toBeVisible();
    expect(writes().map((r) => r.body)).toEqual([{
      category: 'files', subject: 'Files: My upload stops at 80 %. I tried it twice.', client_key: expect.stringMatching(/^.{8,64}$/),
      body: `${message}\n\nPage: Files\nComputer: atlas`,
    }]);
    expect(within(drawer).queryByRole('textbox')).toBeNull();
    await userEvent.click(within(drawer).getByRole('link', { name: pageStrings['server.view'] }));
    await waitFor(() => expect(router.state.location.href).toMatch(/^\/support\?sel=[a-f0-9]{24}$/));
  });
  it('names no computer when none is chosen', async () => {
    await draw('default', { pageId: 'realms', page: 'Realms', pageEnglish: 'Realms' });
    const { box } = await open();
    expect(box).toHaveAccessibleDescription(/this page \(Realms\)\. Never/);
    await send(box);
    await screen.findByText(strings.sent);
    expect(writes()[0]?.body).toMatchObject({ category: 'other', body: `${message}\n\nPage: Realms` });
  });
  it('asks before it drops a draft', async () => {
    await draw();
    const { drawer, box } = await open();
    type(box, message);
    await userEvent.click(within(drawer).getByRole('button', { name: 'Cancel' }));
    await screen.findByText('Discard changes?');
    expect(box).toHaveValue(message);
    expect(writes()).toHaveLength(0);
  });
  it('closes with its draft when the account changes', async () => {
    await draw();
    const { box } = await open();
    type(box, message);
    act(() => bump('switch'));
    await waitFor(() => expect(box).not.toBeInTheDocument());
    expect((await open()).box).toHaveValue('');
    expect(writes()).toHaveLength(0);
  });
});

describe('outcomes', () => {
  it('holds a lost answer: the text stays, locked, over a close, and is never sent twice', async () => {
    await draw('sendUnknown');
    const { box } = await open();
    await send(box);
    await screen.findByText(/Your message may have been sent/);
    expect(box).toHaveAttribute('readonly');
    await userEvent.click(button('Cancel'));
    const again = await open();
    expect(again.box).toHaveValue(message);
    expect(again.box).toHaveAttribute('readonly');
    expect(within(again.drawer).queryByRole('button', { name: pageStrings['action.send'] })).toBeNull();
    await userEvent.click(button('Check again'));
    await screen.findByText(/Not found \(checked/);
    await userEvent.click(button('Stop tracking'));
    await userEvent.click(await screen.findByRole('button', { name: 'Stop tracking anyway' }));
    await waitFor(() => expect(again.box).not.toHaveAttribute('readonly'));
    expect(again.box).toHaveValue(message);
    expect(heldAttempts(lock)).toHaveLength(0);
    expect(writes()).toHaveLength(1);
  });
  it.each([
    ['quotaReached', /most new tickets allowed today/],
    ['busy', /Support is taking no new messages/],
    ['duplicate', /You already sent this/],
  ] as const)('says a refusal in plain words and keeps the text (%s)', async (state, words) => {
    await draw(state);
    const { box } = await open();
    await send(box);
    await screen.findByText(words);
    expect(box).toHaveValue(message);
    expect(isOff(button(pageStrings['action.send']))).toBe(true);
    expect(writes()).toHaveLength(1);
  });
  it('waits for a send held elsewhere and leads to it', async () => {
    const { router } = await draw();
    const { box } = await open();
    await act(async () => {
      const got = await holdAttempt(lock, { by: lock, meta: { category: 'billing', ticket: null } });
      if (!got.ok) throw new Error(got.code);
      got.hold.sent();
    });
    const link = await screen.findByRole('link', { name: pageStrings['cmd.open'] });
    expect(box).toHaveAttribute('readonly');
    await userEvent.click(link);
    await waitFor(() => expect(router.state.location.href).toBe(links.newTicket));
    expect(writes()).toHaveLength(0);
  });
  it('asks before it leaves a written message for the send held elsewhere', async () => {
    const { router } = await draw();
    const { box } = await open();
    type(box, message);
    const before = router.state.location.href;
    await act(async () => {
      const got = await holdAttempt(lock, { by: lock, meta: { category: 'billing', ticket: null } });
      if (!got.ok) throw new Error(got.code);
      got.hold.sent();
    });
    await userEvent.click(await screen.findByRole('link', { name: pageStrings['cmd.open'] }));
    await screen.findByText('Discard changes?');
    expect(router.state.location.href).toBe(before);
    expect(box).toHaveValue(message);
    await userEvent.click(button('Discard'));
    await waitFor(() => expect(router.state.location.href).toBe(links.newTicket));
    await waitFor(() => expect(box).not.toBeInTheDocument());
    expect(writes()).toHaveLength(0);
  });
  it('gets its late refusal back, with its text; New ticket and Bare metal show nothing of it', async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const rules = fixtures.states.quotaReached.map((rule) => {
      const respond = rule.answer;
      if (rule.route !== routes.create || typeof respond !== 'function') return rule;
      return { ...rule, answer: async (req: FixtureRequest) => { const r = await respond(req); await pending; return r; } };
    });
    let show!: (which: 'ask' | 'new' | 'metal') => void;
    function Forms() {
      const [which, setWhich] = useState<'ask' | 'new' | 'metal'>('ask');
      show = setWhich;
      const none = () => undefined;
      return <><h1 data-hub-title tabIndex={-1}>Page</h1>{which === 'ask' ? <Ask {...FILES} /> : which === 'new' ? <NewTicket onClose={none} onCreated={none} /> : <ServerRequest ctx={capture()} country="" onClose={none} />}</>;
    }
    await renderPage({ ...page, load: async () => ({ default: Forms }) }, { path: '/support', rules });
    const { box } = await open();
    await send(box);
    await waitFor(() => expect(writes()).toHaveLength(1));
    act(() => show('new'));
    await waitFor(() => expect(box).not.toBeInTheDocument());
    await act(async () => { finish(); });
    await waitFor(() => expect(heldAttempts(lock)).toHaveLength(0));
    expect(await screen.findByRole('textbox', { name: pageStrings['new.message'] })).toHaveValue('');
    expect(screen.queryByText(/most new tickets allowed today/)).toBeNull();
    act(() => show('metal'));
    expect(await screen.findByRole('textbox', { name: pageStrings['server.label'] })).toHaveValue('');
    expect(screen.queryByText(/most new tickets allowed today/)).toBeNull();
    act(() => show('ask'));
    const again = await open();
    expect(await within(again.drawer).findByText(/most new tickets allowed today/)).toBeVisible();
    expect(again.box).toHaveValue(message);
    expect(writes()).toHaveLength(1);
  });
  it('keeps its lost text out of New ticket', async () => {
    let toNew!: () => void;
    function Forms() {
      const [other, setOther] = useState(false);
      toNew = () => setOther(true);
      return <><h1 data-hub-title tabIndex={-1}>Page</h1>{other ? <NewTicket onClose={() => undefined} onCreated={() => undefined} /> : <Ask {...FILES} />}</>;
    }
    await renderPage({ ...page, load: async () => ({ default: Forms }) }, { path: '/support', rules: fixtures.states.sendUnknown });
    const { box } = await open();
    await send(box);
    await screen.findByText(/Your message may have been sent/);
    act(() => toNew());
    expect(await screen.findByRole('textbox', { name: pageStrings['new.message'] })).toHaveValue('');
    expect(heldAttempts(lock)).toHaveLength(1);
    expect(writes()).toHaveLength(1);
  });
});

describe('the ticket it writes', () => {
  const from = { pageId: 'bots', page: 'Bots', pageEnglish: 'Bots' };
  const subject = (text: string) => askTeam(text, from).draft.subject;
  it('takes the page and the first words as the subject, on one line, cut at a word', () => {
    expect(subject('Hello\r\nthere\tyou')).toBe('Bots: Hello there you');
    const long = subject(`${'word '.repeat(40)}`);
    expect(long).toBe(`Bots: ${'word '.repeat(12).trim()}…`);
    expect(subject('x'.repeat(300))).toBe(`Bots: ${'x'.repeat(60)}…`);
    expect(subject('a\u0007b\u202ec')).toBe('Bots: abc');
    expect(subject(`e${'\u0301'.repeat(30)}`).length).toBeLessThan(12);
  });
  it('sorts by page, and every other page under Other', () => {
    const category = (pageId: string) => askTeam('Hi', { ...from, pageId }).draft.category;
    expect(['computers', 'files', 'tunnels', 'ai', 'bots', 'billing', 'referrals', 'account'].map(category))
      .toEqual(['computers', 'files', 'networking', 'ai', 'bots', 'billing', 'affiliates', 'account']);
    expect(['vault', 'constructor', '__proto__'].map(category)).toEqual(['other', 'other', 'other']);
  });
  it('refuses an empty and a too long message before anything is sent', () => {
    expect(askTeam(' \u200b ', from).problem).toBe('new.need.message');
    expect(askTeam('x'.repeat(4000), from).problem).not.toBeNull();
    expect(askTeam(message, from).problem).toBeNull();
  });
});

it.each(['files', 'support'])('the earlier ticket of a duplicate is one press away (%s)', async (pageId) => {
  const { router } = await draw('duplicate', { ...FILES, pageId });
  const { box } = await open();
  await send(box);
  await userEvent.click(await screen.findByRole('link', { name: pageStrings['server.view'] }));
  await waitFor(() => expect(router.state.location.href).toBe(links.ticket(String(T_OPEN.id))));
  expect(screen.queryByText('Discard changes?')).toBeNull();
  // On Support the ticket opens on the same page: the form ends by itself. Any other page is left, and the shell closes it.
  if (pageId === 'support') await waitFor(() => expect(box).not.toBeInTheDocument());
});
