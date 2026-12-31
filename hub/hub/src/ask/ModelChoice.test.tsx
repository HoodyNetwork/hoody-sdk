// The panel's model: its name stands there and a press opens the one list; a message that waits for the person's plan says so in
// one sentence with one button, and goes again only with a press.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, reply } from '@core';
import planStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import { makeT } from '@kit/strings';
import { UserState } from './Column';
import type * as C from './conv';
import { targetOf, type AskEngine, type PlansNow } from './engine';
import { PanelModel, PanelModelDrawer, PlanRow, waitsForPlan } from './ModelChoice';
import { forgetLastForTests } from '@kit/pickers/lastModel';
import { pickedModel, pickModel } from './modelPick';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const ACCOUNT = fixtureWorld.account.id;
const soon = { timeout: 5000 };
const planSays = (signedIn: boolean, on: boolean) => ({
  status: 'ok',
  report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: signedIn ? 'logged_in' : 'logged_out', enabled: on, startable: signedIn }, ...(google === null ? [] : [{ name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true }])] },
  ...(google === null ? {} : { antigravity: { models: google.length ? google : null, efforts: [], tier: null, quota: null, importable: false } }),
  claude_code: { models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], aliases: [], efforts: ['low'] },
});
let now = { signedIn: true, on: true };
let switches = 0;
/** Google's plan, signed in, and the models it names (none until the agent has asked for them); null: not on the computer. */
let google: { id: string; display_name: string }[] | null = null;

/** `own`: the message came from New chat, which keeps the choices it was made with. */
function engine(def: PlansNow['def'], own = false) {
  const resend = vi.fn();
  const eng = {
    slot: { account: ACCOUNT, name: 'atlas', project: 'p1', computer: atlas.id, server: atlas.server_name, realm: REALM },
    realmUsed: REALM,
    plans: async (): Promise<PlansNow> => ({ claude: plan.planOf({ ok: true, body: planSays(now.signedIn, now.on) }, 'claude'), agy: plan.planOf({ ok: true, body: planSays(now.signedIn, now.on) }, 'antigravity'), def, from: Date.now() }) as PlansNow,
    resend,
    hasOwnChoices: () => own,
  } as unknown as AskEngine;
  return { eng, resend };
}

beforeEach(() => {
  now = { signedIn: true, on: true };
  switches = 0;
  google = null;
  bootFixtureCore({ rules: [
    reply(plan.planRoutes.acp, () => answers.ok(planSays(now.signedIn, now.on))),
    reply(plan.planRoutes.acpEnabled, () => { switches += 1; now = { ...now, on: true }; return answers.ok({ status: 'ok' }); }),
  ] });
  chooseComputer(atlas);
});
afterEach(() => { cleanup(); plan.endPlanJobs(); forgetLastForTests(); });

describe('the panel’s model', () => {
  /** The model of a new conversation, with its list open. */
  const openList = async (onConnect = vi.fn()) => {
    render(<main id="hub-main"><PanelModel eng={engine(null).eng} snap={null} onConnect={onConnect} /></main>);
    fireEvent.click(await screen.findByRole('button', undefined, soon));
    return { box: await screen.findByRole('dialog', undefined, soon), onConnect };
  };

  it('says the picked model by its name, never the raw id', async () => {
    pickModel(ACCOUNT, 'claude-code/claude-opus-5-6');
    render(<PanelModel eng={engine(null).eng} snap={null} onConnect={vi.fn()} />);
    await screen.findByText(/Opus 5\.6/, undefined, soon);
    expect(document.body.textContent).not.toMatch(/claude-|Claude Code/);
  });

  it('opening the list switches nothing on; picking a ready Claude model keeps it for the next new conversation', async () => {
    const { box, onConnect } = await openList();
    const row = await within(box).findByRole('option', { name: /Opus 5\.6/ }, soon);
    expect(switches).toBe(0);
    fireEvent.click(row);
    await waitFor(() => expect(pickedModel(ACCOUNT)).toBe('claude-code/claude-opus-5-6'));
    expect(onConnect).not.toHaveBeenCalled();
    expect(switches).toBe(0);
  });

  it('"Claude" pressed while signed out leads to its sign-in, and nothing is chosen, also when it is signed in later', async () => {
    now = { signedIn: false, on: false };
    const { box, onConnect } = await openList();
    const makers = within(box).getByRole('group', { name: 'Show the models of one provider' });
    fireEvent.click(await within(makers).findByRole('button', { name: /Claude.*Sign in/ }, soon));
    await waitFor(() => expect(onConnect).toHaveBeenCalledWith(expect.objectContaining({ provider: 'claude' })));
    expect(pickedModel(ACCOUNT)).toBeNull();
    now = { signedIn: true, on: true };
    await new Promise((done) => setTimeout(done, 500));
    expect(pickedModel(ACCOUNT)).toBeNull();
  });

  it('the models that Google\'s plan names stand in the list, and one of them is kept', async () => {
    google = [{ id: 'gemini-made-up', display_name: 'Gemini Made Up' }];
    const { box } = await openList();
    fireEvent.click(await within(box).findByRole('option', { name: /Gemini Made Up/ }, soon));
    await waitFor(() => expect(pickedModel(ACCOUNT)).toBe('antigravity/gemini-made-up'));
  });

  it('the picked Claude is signed out later: its window offers the sign-in again, never "Signed in"', async () => {
    now = { signedIn: true, on: false };
    const { eng } = engine(null);
    pickModel(ACCOUNT, 'claude-code/claude-opus-5-6', '', '', atlas.id);
    const drawer = () => <main id="hub-main"><PanelModelDrawer eng={eng} at={null} open onOpenChange={() => {}} /></main>;
    const view = render(drawer());
    fireEvent.click(await screen.findByRole('button', { name: planStrings['ready.claude'] }, soon));
    await waitFor(() => expect(switches).toBe(1), soon);
    await waitFor(() => expect(plan.planJob({ target: targetOf('p1', atlas.id, atlas.server_name), realm: REALM }, 'claude').view().at).toBe('done'), soon);
    view.unmount();
    now = { signedIn: false, on: true };
    // A read a moment later may only lag behind the sign-in: one that comes well after it is believed.
    const clock = Date.now.bind(Date);
    const later = vi.spyOn(Date, 'now').mockImplementation(() => clock() + 11 * 60_000);
    try {
      render(drawer());
      expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
      expect(screen.queryByText(planStrings['done.claude'])).toBeNull();
    } finally { later.mockRestore(); }
  });

  it('signed in here, and the next reads do not know of it yet: the window closes by itself and never asks for the sign-in again', async () => {
    now = { signedIn: false, on: true };
    pickModel(ACCOUNT, 'claude-code/claude-opus-5-6', '', '', atlas.id);
    const onOpenChange = vi.fn();
    render(<main id="hub-main"><PanelModelDrawer eng={engine(null).eng} at={null} open onOpenChange={onOpenChange} /></main>);
    const box = await screen.findByRole('dialog', { name: strings['ask.modelTitle'] }, soon);
    const row = await within(box).findByRole('button', { name: planStrings['sign.claude'] }, soon);
    // The sign-in's own read finds it; the page's reads after it still say signed out.
    now = { signedIn: true, on: true };
    let done = false;
    const off = plan.onPlanReady(() => { done = true; now = { signedIn: false, on: true }; });
    // Every state that is drawn from then on, not only the last one.
    const back = new Set<string>();
    const eyes = new MutationObserver(() => {
      if (done) for (const word of [planStrings['sign.claude'], planStrings['needs.claude'], planStrings['work.link']]) if (box.textContent?.includes(word)) back.add(word);
    });
    eyes.observe(box, { subtree: true, childList: true, characterData: true });
    fireEvent.click(row);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false), soon);
    off();
    await act(async () => { await new Promise((r) => setTimeout(r, 2600)); });
    expect(pickedModel(ACCOUNT)).toBe('claude-code/claude-opus-5-6');
    now = { signedIn: true, on: true };
    await act(async () => { await new Promise((r) => setTimeout(r, 1500)); });
    eyes.disconnect();
    expect([...back]).toEqual([]);
  }, 20_000);
});

describe('a message that waits for the plan', () => {
  const row = (reason: string): C.UserMsg => ({ id: 'u1', key: 'k1', text: 'hello', state: 'notSent', reason, at: Date.now() - 1000 }) as unknown as C.UserMsg;

  it('is told from every other Not sent row, for Claude and for Google', () => {
    expect(waitsForPlan(row('ask.planOut.claude'))).toBe('claude');
    expect(waitsForPlan(row('ask.planOut.antigravity'))).toBe('antigravity');
    expect(waitsForPlan(row('ask.claudeUnavailable'))).toBeNull();
  });

  it('signed out: one sentence, one button, and no Send again before the plan can answer', async () => {
    now = { signedIn: false, on: false };
    const { eng, resend } = engine('claude');
    render(<PlanRow msg={row('ask.planOut.claude')} eng={eng} member="claude" />);
    expect(screen.getByText(strings['ask.planOut.claude'])).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText(strings['ask.sendAgain'])).toBeNull();
    expect(resend).not.toHaveBeenCalled();
    expect(switches).toBe(0);
  });

  it('once the plan can answer, the message goes again with one press, not by itself', async () => {
    now = { signedIn: true, on: false };
    const { eng, resend } = engine('claude');
    render(<PlanRow msg={row('ask.planOut.claude')} eng={eng} member="claude" />);
    fireEvent.click(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon));
    const again = await screen.findByText(strings['ask.sendAgain'], undefined, soon);
    expect(resend).not.toHaveBeenCalled();
    expect(switches).toBe(1);
    fireEvent.click(again);
    expect(resend).toHaveBeenCalledTimes(1);
    expect(resend).toHaveBeenCalledWith('u1');
  });

  it('the sign-in ends later: the next message that waits offers it again, never an old "Signed in" with no button', async () => {
    now = { signedIn: true, on: false };
    const { eng } = engine('claude');
    const first = render(<PlanRow msg={row('ask.planOut.claude')} eng={eng} member="claude" />);
    fireEvent.click(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon));
    await screen.findByText(strings['ask.sendAgain'], undefined, soon);
    first.unmount();
    now = { signedIn: false, on: true };
    await new Promise((r) => setTimeout(r, 20));
    render(<PlanRow msg={{ ...row('ask.planOut.claude'), at: Date.now() }} eng={eng} member="claude" />);
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    expect(screen.getByText(strings['ask.planOut.claude'])).toBeInTheDocument();
  });

  it('another model is picked instead: the message can be sent again at once; its words can be edited at any time', async () => {
    now = { signedIn: false, on: false };
    const { eng, resend } = engine('claude');
    const onEdit = vi.fn();
    render(<UserState msg={row('ask.planOut.claude')} eng={eng} t={makeT(strings) as never} onEdit={onEdit} />);
    await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon);
    fireEvent.click(screen.getByRole('button', { name: strings['ask.attEdit'] }));
    expect(onEdit).toHaveBeenCalledWith('u1');
    act(() => pickModel(ACCOUNT, 'claude-code/claude-opus-5-6'));
    expect(screen.queryByText(strings['ask.sendAgain'])).toBeNull();
    act(() => pickModel(ACCOUNT, 'hoody-ai/hoody-free'));
    fireEvent.click(screen.getByRole('button', { name: strings['ask.sendAgain'] }));
    expect(resend).toHaveBeenCalledWith('u1');
    expect(screen.queryByRole('button', { name: planStrings['sign.claude'] })).toBeNull();
  });

  it('a message that came from New chat goes where it was started, whatever the panel picks: its sign-in stays, and no Edit takes its words out of its choices', async () => {
    now = { signedIn: false, on: false };
    const { eng } = engine('claude', true);
    act(() => pickModel(ACCOUNT, 'hoody-ai/hoody-free'));
    render(<UserState msg={{ ...row('ask.planOut.claude'), ownChoices: true }} eng={eng} t={makeT(strings) as never} onEdit={vi.fn()} />);
    expect(await screen.findByRole('button', { name: planStrings['sign.claude'] }, soon)).toBeInTheDocument();
    expect(screen.getByText(strings['ask.planOut.claude'])).toBeInTheDocument();
    expect(screen.queryByText(strings['ask.sendAgain'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['ask.attEdit'] })).toBeNull();
  });
});
