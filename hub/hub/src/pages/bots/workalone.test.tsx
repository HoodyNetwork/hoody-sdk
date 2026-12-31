// Vitest: a Bot whose computer's agent is not signed in answers, but sets no timer. The Bot's page says it once,
// for the Bot's own computer; New Bot says it under the computer it is made on. Signed in, or not known: nothing is said. The
// sign-in is only ever the person's press.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { AGENT_SIGN_OUT } from '@app/AgentSignIn';
import signIn from '@app/agentSignIn.strings.en.json';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import type * as Core from '@core';
import page from './page';
import words from './parts/WorkAlone.strings.en.json';
import strings from './strings.en.json';

const w = vi.hoisted(() => ({
  offered: true, signIns: [] as string[], checks: [] as string[], replaces: [] as string[],
  answer: 'signedIn' as 'signedIn' | 'unknown' | 'refused' | 'otherAccount', canReplace: true, replaceAnswers: [] as unknown[],
  check: 'unread' as 'unread' | 'login' | 'account',
}));
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  return {
    ...real,
    signInOffered: (ctx: Core.Ctx) => w.offered && real.signInOffered(ctx),
    signInAgent: (_ctx: Core.Ctx, target: Core.Target) => {
      w.signIns.push(target.container.id);
      return Promise.resolve(w.answer === 'refused' ? { kind: 'refused', reason: 'refused' } : w.answer === 'otherAccount' ? { kind: 'notAllowed', reason: 'otherAccount' } : { kind: w.answer });
    },
    agentReplaceOffer: () => Promise.resolve(w.canReplace),
    replaceAgentLogin: (_ctx: Core.Ctx, target: Core.Target) => {
      w.replaces.push(target.container.id);
      return Promise.resolve(w.replaceAnswers.shift() ?? { kind: 'signedIn' });
    },
    checkAgentLogin: (_ctx: Core.Ctx, target: Core.Target) => {
      w.checks.push(target.container.id);
      return Promise.resolve(w.check);
    },
  };
});

beforeAll(async () => {
  await Promise.all([import('./view'), import('./parts/newbot2/NewBotWindow')]);
}, 60_000);
beforeEach(() => { w.offered = true; w.signIns = []; w.checks = []; w.replaces = []; w.answer = 'signedIn'; w.canReplace = true; w.replaceAnswers = []; w.check = 'unread'; });

const OUT = 'agentSignInEnded';
const CHIEF = `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}`;
const RELAY = `/bots?sel=${encodeURIComponent('c-cinder~global~relay')}`;
const NEW = '/bots?drawer=new&initial=c-atlas';
const need = (computer: string) => words['alone.need'].replace('{{computer}}', computer);
const key = (computer: string) => words['alone.key'].replace('{{computer}}', computer);
const other = (computer: string) => words['alone.other'].replace('{{computer}}', computer);
const notice = (computer: string) => strings['notice.agentOut'].replace('{{computer}}', computer);
const says = (text: string) => screen.queryAllByText((_, el) => el?.textContent?.includes(text) === true && ![...el.children].some((c) => c.textContent?.includes(text)));
/** The line's own button: the notice above the list has one with the same words, for the computer at the top. */
const own = (computer: string) => within(says(need(computer))[0]!.closest<HTMLElement>('[data-acts]')!).getByRole('button', { name: words['alone.press'] });

it('the page of a Bot says it once: the list\'s notice about the same computer is not beside it', async () => {
  await renderPage(page, { state: OUT, path: CHIEF });
  await waitFor(() => expect(says(need('atlas'))).toHaveLength(1));
  expect(screen.getAllByRole('button', { name: words['alone.press'] })).toHaveLength(1);
  expect(says(notice('atlas'))).toHaveLength(0);
  // What the press gives is said before it: a key for the whole account, and when it ends.
  expect(says(key('atlas'))).toHaveLength(1);
  // atlas is the computer the Hub shows: the press changes nothing at the top.
  expect(says(other('atlas'))).toHaveLength(0);
  expect(w.signIns).toEqual([]);
});

it('a Bot that is gone has no page for the line: the list it leads back to has the notice, with its button', async () => {
  await renderPage(page, { state: OUT, path: '/bots?sel=' + encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~nobody') });
  await screen.findByText(strings['bot.gone'], undefined, { timeout: 20_000 });
  expect(says(need('atlas'))).toHaveLength(0);
  await userEvent.click(screen.getByRole('button', { name: strings['bot.backToList'] }));
  await waitFor(() => expect(says(notice('atlas'))).toHaveLength(1));
  expect(screen.getAllByRole('button', { name: words['alone.press'] })).toHaveLength(1);
  expect(says(need('atlas'))).toHaveLength(0);
});

it('stands above the tabs, and on a phone, which opens the messages at their end, at the chat box, but not while a request waits', async () => {
  const { unmount } = await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  expect(says(need('cinder'))[0]!.closest('[data-say-dock]')).toBeNull();
  unmount();
  // The phone query of the kit's useIsPhone (kit/overlays/shared.ts PHONE_QUERY).
  const mm = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: q === '(width < 600px)', media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  try {
    const phone = await renderPage(page, { state: OUT, path: RELAY });
    await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
    const docked = says(need('cinder'))[0]!.closest('[data-say-dock]')!;
    expect(docked).not.toBeNull();
    // Closed there, it is not lost: it stands above the tabs, with its button and without a second close.
    await userEvent.click(within(docked as HTMLElement).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(says(need('cinder'))[0]!.closest('[data-say-dock]')).toBeNull());
    expect(says(need('cinder'))).toHaveLength(1);
    expect(says(key('cinder'))).toHaveLength(1);
    phone.unmount();
    // Chief waits for an answer: its card has the room at the chat box.
    const waiting = await renderPage(page, { state: OUT, path: CHIEF });
    await waitFor(() => expect(says(need('atlas'))).toHaveLength(1));
    expect(says(need('atlas'))[0]!.closest('[data-say-dock]')).toBeNull();
    waiting.unmount();
  } finally {
    window.matchMedia = mm;
  }
});

it('a Bot on another computer: names that one, says that the sign-in shows it, and signs that one in at the press', async () => {
  await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  expect(says(other('cinder'))).toHaveLength(1);
  expect(says(need('atlas'))).toHaveLength(0);
  expect(w.signIns).toEqual([]);
  await userEvent.click(own('cinder'));
  await waitFor(() => expect(w.signIns).toEqual(['c-cinder']));
});

it('a press that did not sign it in says so at the line, also when it changed the computer at the top', async () => {
  w.answer = 'refused';
  await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  await waitFor(() => expect(says(signIn['signin.why.refused']).length).toBeGreaterThan(0));
  expect(says(need('cinder'))).toHaveLength(1);
  expect(says(key('cinder'))).toHaveLength(1);
  expect(w.signIns).toEqual(['c-cinder']);
});

it('not certain that it was signed in, and another computer is at the top by then: "Check again" asks the Bot\'s own', async () => {
  w.answer = 'unknown';
  await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  const again = await screen.findByRole('button', { name: signIn['signin.check'] });
  expect(says(signIn['signin.unknown.own']).length).toBeGreaterThan(0);
  const atlas = fixtureWorld.computers[0]!;
  act(() => { chooseComputer({ id: atlas.id, project_id: '1'.repeat(24) }); });
  await userEvent.click(again.isConnected ? again : await screen.findByRole('button', { name: signIn['signin.check'] }));
  await waitFor(() => expect(w.checks).toEqual(['c-cinder']));
  expect(w.signIns).toEqual(['c-cinder']);
});

const inWords = (k: 'signin.otherAccount.replace' | 'signin.otherAccount' | 'signin.replaceNotChecked' | 'signin.why.liveLogin', computer: string) => signIn[k].replaceAll('{{computer}}', computer);

it('another account holds the agent: the line says so, and its button replaces that sign-in, on the Bot\'s own computer', async () => {
  w.answer = 'otherAccount';
  w.replaceAnswers = [{ kind: 'refused', reason: 'notChecked' }, { kind: 'signedIn' }];
  await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  // What a replace does is said before it, and nothing was replaced by the first press.
  const replace = await screen.findByRole('button', { name: signIn['signin.replace'] });
  expect(says(inWords('signin.otherAccount.replace', 'cinder'))).toHaveLength(1);
  expect(w.replaces).toEqual([]);
  // The agent could not check that sign-in just now: nothing changed, and the same press again.
  await userEvent.click(replace);
  await waitFor(() => expect(says(inWords('signin.replaceNotChecked', 'cinder'))).toHaveLength(1));
  await userEvent.click(screen.getByRole('button', { name: signIn['signin.retry'] }));
  await waitFor(() => expect(w.replaces).toEqual(['c-cinder', 'c-cinder']));
  // Replaced, while this page's own read still says signed out: Check again, and no other press.
  expect(await screen.findByRole('button', { name: signIn['signin.check'] })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: signIn['signin.replace'] })).toBeNull();
  expect(w.signIns).toEqual(['c-cinder']);
});

it('a replace that was cancelled changed nothing: said so, and the line has its button again', async () => {
  w.answer = 'otherAccount';
  w.replaceAnswers = [{ kind: 'refused', reason: 'cancelled' }];
  await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  await userEvent.click(await screen.findByRole('button', { name: signIn['signin.replace'] }));
  await waitFor(() => expect(says(signIn['signin.cancelled'])).toHaveLength(1));
  expect(w.signIns).toEqual(['c-cinder']);
  // The button works: the plain sign-in once more, which replaces nothing.
  await userEvent.click(own('cinder'));
  await waitFor(() => expect(w.signIns).toEqual(['c-cinder', 'c-cinder']));
  expect(w.replaces).toEqual(['c-cinder']);
});

it('the other account\'s sign-in still works, or this agent cannot replace one: said so, and no press that would do it', async () => {
  w.answer = 'otherAccount';
  w.replaceAnswers = [{ kind: 'refused', reason: 'liveLogin' }];
  const first = await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  await userEvent.click(await screen.findByRole('button', { name: signIn['signin.replace'] }));
  await waitFor(() => expect(says(inWords('signin.why.liveLogin', 'cinder'))).toHaveLength(1));
  expect(screen.queryByRole('button', { name: signIn['signin.replace'] })).toBeNull();
  expect(within(says(need('cinder'))[0]!.closest<HTMLElement>('[role="group"], section, div')!).queryByRole('button', { name: words['alone.press'] })).toBeNull();
  expect(w.replaces).toEqual(['c-cinder']);
  first.unmount();
  w.canReplace = false;
  await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  await waitFor(() => expect(says(inWords('signin.otherAccount', 'cinder'))).toHaveLength(1));
  expect(screen.queryByRole('button', { name: signIn['signin.replace'] })).toBeNull();
  expect(w.replaces).toEqual(['c-cinder']);
});

it.each([
  ['this agent cannot replace it', false, 'signin.otherAccount'],
  ['a replace found it still working', true, 'signin.why.liveLogin'],
] as const)('another account stays signed in there (%s): the command to copy, and Check again, which brings the line\'s button back once the agent is signed out', async (_what, canReplace, text) => {
  w.answer = 'otherAccount';
  w.canReplace = canReplace;
  w.replaceAnswers = [{ kind: 'refused', reason: 'liveLogin' }];
  await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  if (canReplace) await userEvent.click(await screen.findByRole('button', { name: signIn['signin.replace'] }));
  const said = inWords(text, 'cinder');
  expect(said).toContain('then come back here');
  await waitFor(() => expect(says(said)).toHaveLength(1));
  const notice = within(says(said)[0]!.closest<HTMLElement>('[data-acts]')!);
  // The command alone goes to the clipboard, nothing of the sentence around it.
  const copied: string[] = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x: string) => { copied.push(x); return Promise.resolve(); } } });
  act(() => { notice.getByRole('button', { name: signIn['signin.copyCommand'] }).click(); });
  await waitFor(() => expect(copied).toEqual([AGENT_SIGN_OUT]));
  // Not signed out yet: what to do stays, with nothing else to press at the line.
  w.check = 'account';
  await userEvent.click(notice.getByRole('button', { name: signIn['signin.check'] }));
  await waitFor(() => expect(w.checks).toEqual(['c-cinder']));
  await waitFor(() => expect(screen.getByRole('button', { name: signIn['signin.check'] })).toBeEnabled());
  expect(says(said)).toHaveLength(1);
  expect(within(says(need('cinder'))[0]!.closest<HTMLElement>('[data-acts]')!).queryByRole('button')).toBeNull();
  // Signed out there: the notice goes, and the plain sign-in is back.
  w.check = 'login';
  await userEvent.click(screen.getByRole('button', { name: signIn['signin.check'] }));
  await waitFor(() => expect(says(said)).toHaveLength(0));
  w.answer = 'signedIn';
  await userEvent.click(own('cinder'));
  await waitFor(() => expect(w.signIns).toEqual(['c-cinder', 'c-cinder']));
});

/** Another account holds cinder's agent and nothing here can replace it: the notice with the command, on Relay's page. */
async function otherAccountThere() {
  w.answer = 'otherAccount';
  w.canReplace = false;
  const r = await renderPage(page, { state: OUT, path: RELAY });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(1));
  await userEvent.click(own('cinder'));
  await screen.findByRole('button', { name: signIn['signin.copyCommand'] });
  return r;
}

it('the Bot cannot be read for a moment: the way out is back with the page, though the line was away', async () => {
  const { queryClient: client } = await otherAccountThere();
  const view = client.getQueryCache().findAll().filter((q) => q.queryKey[2] === 'view' && q.state.status === 'success');
  expect(view.length).toBeGreaterThan(0);
  act(() => { for (const q of view) q.setState({ ...q.state, status: 'error', error: new Error('network'), fetchStatus: 'idle' }); });
  await waitFor(() => expect(says(need('cinder'))).toHaveLength(0));
  act(() => { for (const q of view) q.setState({ ...q.state, status: 'success', error: null, fetchStatus: 'idle' }); });
  expect(await screen.findByRole('button', { name: signIn['signin.copyCommand'] })).toBeVisible();
  expect(screen.queryByRole('button', { name: words['alone.press'] })).toBeNull();
  expect(w.signIns).toEqual(['c-cinder']);
});

it('New Bot on another computer: the press shows that one at the top, and the way out stands in the form, which stays open', async () => {
  w.answer = 'otherAccount';
  w.canReplace = false;
  await renderPage(page, { state: OUT, path: '/bots?drawer=new&initial=c-cinder' });
  const drawer = within(await screen.findByRole('dialog'));
  await userEvent.click(await drawer.findByRole('button', { name: words['alone.press'] }));
  expect(await drawer.findByRole('button', { name: signIn['signin.copyCommand'] })).toBeVisible();
  await act(async () => { await new Promise((done) => { setTimeout(done, 500); }); });
  expect(drawer.getByRole('button', { name: signIn['signin.copyCommand'] })).toBeVisible();
  expect(drawer.getByRole('button', { name: strings['newBot.create'] })).toBeInTheDocument();
  expect(w.signIns).toEqual(['c-cinder']);
});

it('on a phone the line moves with the tabs, and the way out with it', async () => {
  const mm = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: q === '(width < 600px)', media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  try {
    await otherAccountThere();
    expect(says(need('cinder'))[0]!.closest('[data-say-dock]')).not.toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(`^${strings['tab.link']}`) }));
    await waitFor(() => expect(says(need('cinder'))[0]?.closest('[data-say-dock]')).toBeNull());
    expect(await screen.findByRole('button', { name: signIn['signin.copyCommand'] })).toBeVisible();
    expect(screen.queryByRole('button', { name: words['alone.press'] })).toBeNull();
  } finally {
    window.matchMedia = mm;
  }
});

it('in every language the line says whose sign-in is missing, in the words of Messages, and the way out holds the command itself', () => {
  const src = join(import.meta.dirname, '..', '..');
  const table = (path: string) => JSON.parse(readFileSync(join(src, path), 'utf8')) as Record<string, string>;
  const languages = readdirSync(join(src, 'app')).flatMap((f) => /^agentSignIn\.strings\.(.+)\.json$/.exec(f)?.[1] ?? []);
  expect(languages).toHaveLength(12);
  for (const l of languages) {
    const missing = table(`pages/bots/parts/WorkAlone.strings.${l}.json`)['alone.need']!.split('{{computer}}')[1]!.replace(/[.。]$/, '');
    expect(table(`pages/bots/parts/Peers.strings.${l}.json`)['peers.msg.signedOut'], l).toContain(missing);
    const box = table(`app/agentSignIn.strings.${l}.json`);
    for (const k of ['signin.otherAccount', 'signin.otherAccount.writer', 'signin.why.liveLogin']) expect(box[k]!.split(AGENT_SIGN_OUT), `${l} ${k}`).toHaveLength(2);
  }
});

it('an access key cannot sign it in: the line and why, no button, and nothing about a key that nobody gets', async () => {
  w.offered = false;
  await renderPage(page, { state: OUT, path: CHIEF });
  await waitFor(() => expect(says(need('atlas'))).toHaveLength(1));
  expect(says(signIn['signin.shared'])).toHaveLength(1);
  expect(says(key('atlas'))).toHaveLength(0);
  expect(screen.queryByRole('button', { name: words['alone.press'] })).toBeNull();
});

it('a signed-in agent: nothing is said on the Bot\'s page, nor in New Bot', async () => {
  const { unmount } = await renderPage(page, { path: CHIEF });
  await screen.findAllByText('Chief');
  expect(says(need('atlas'))).toHaveLength(0);
  unmount();
  await renderPage(page, { path: NEW });
  await screen.findByRole('button', { name: strings['newBot.create'] });
  expect(says(need('atlas'))).toHaveLength(0);
});

it('New Bot says it before Create, for the computer that is chosen', async () => {
  await renderPage(page, { state: OUT, path: NEW });
  const drawer = within(await screen.findByRole('dialog'));
  const line = await drawer.findByText((t) => t.includes(need('atlas')));
  const create = drawer.getByRole('button', { name: strings['newBot.create'] });
  expect(line.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await userEvent.click(drawer.getByRole('button', { name: new RegExp(strings['picker.computer.label']) }));
  await userEvent.click(within(await screen.findByRole('dialog', { name: strings['picker.computer.label'] })).getByText('cinder'));
  expect(await drawer.findByText((t) => t.includes(need('cinder')) && t.includes(key('cinder')))).toBeInTheDocument();
  expect(drawer.queryByText((t) => t.includes(need('atlas')))).toBeNull();
  expect(w.signIns).toEqual([]);
  await userEvent.click(drawer.getByRole('button', { name: words['alone.press'] }));
  await waitFor(() => expect(w.signIns).toEqual(['c-cinder']));
});
