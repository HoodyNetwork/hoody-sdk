// Claude in a list that takes its models, on answers in the shape a real computer sends (it names every model also while nobody is
// signed in): not signed in it is ONE card under "Use your own account", signed in its models stand under the heading "Claude", and
// signed out again a Claude model in use says what is missing, once. "Set up on the AI page" stands only where a press goes there.
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { useMemo } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agent, plan, providers } from '@core';
import { setTarget, type Target } from '@core/ctx';
import { boot, onFetch } from '@core/test/env';
import { evidence7k } from './fixtures/evidence7k';
import { ModelChooser, type ModelChooserProps } from './ModelChooser';
import { NO_MODEL_PREFS } from './modelPickLogic';
import type { ModelCatalogue } from './useModelCatalogue';
import mc from './ModelChooser.strings.en.json';
import signStrings from './PlanSignIn.strings.en.json';

const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const off = () => Promise.resolve({ ok: false as const, err: { kind: 'failed' as const, code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const api = () => new Proxy({} as providers.ProvidersApi, { get: () => off });

const NAMES = ['Fable 5', 'Fable 5.1', 'Fable 5.2', 'Haiku 4.5', 'Haiku 5.5', 'Opus 5.6', 'Sonnet 5.6'];
const answer = (row: Record<string, unknown>) => ({
  status: 'ok',
  report: { agents: [{ name: 'claude', ...row }, { name: 'antigravity', installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false }] },
  claude_code: { aliases: ['fable', 'haiku', 'opus', 'sonnet'], models: NAMES.map((n) => ({ id: `claude-${n.toLowerCase().replace(/[ .]/g, '-')}`, label: `Claude ${n}` })), efforts: ['low', 'medium', 'high'] },
});
/** Nobody ever signed in: the program is not there yet. */
const FRESH = answer({ installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false });
const IN = answer({ installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true });
/** Signed out again: the program and its switch stay. */
const OUT = answer({ installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: true, startable: true });
/** Signed in, and the switch is off. */
const OFF = answer({ installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: false, startable: true });
const NONE = { status: 'ok', report: { agents: [] } };

type HostProps = Partial<ModelChooserProps> & { said: unknown };
function Host({ said, ...p }: HostProps) {
  // Both programs of the one answer, as useModelCatalogue reads it.
  const evidence = useMemo((): providers.Evidence => {
    const google = agent.googleSetOf(said);
    return { ...evidence7k('freeOnly'), claude: { state: 'ok', value: { ...agent.claudeSetOf({ ok: true, body: said }), ...(google.state !== 'absent' || google.missing ? { google } : {}) } } };
  }, [said]);
  const cat: ModelCatalogue = {
    evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
    attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
  };
  return (
    <ModelChooser label="Model" catalogue={cat} computer={{ id: 'c1', name: 'atlas', row: { id: 'c1', project_id: 'p1', server_name: 'sv1' } }}
      rules={providers.rulesFor('bot', { plans: true })} purpose="bot" api={api} go={() => undefined} value="" onChoose={() => undefined}
      planSignIn={{ realm: 'global', tooOld: true }} {...p} />
  );
}

const card = () => screen.queryByRole('radio', { name: mc['mc.account.claude'] });
const options = () => screen.queryAllByRole('option').map((o) => o.textContent ?? '');
const claudeOptions = () => options().filter((x) => /Claude (?:Fable|Haiku|Opus|Sonnet)|own choice/.test(x));

beforeEach(() => {
  boot();
  setTarget(A);
});

describe('the one picker ("More models") has the cards of all three, whatever the computer says', () => {
  const pick = { prefs: NO_MODEL_PREFS, onPrefs: () => undefined };
  const cards = () => within(screen.getByRole('radiogroup', { name: mc['mc.accounts'] })).getAllByRole('radio').map((c) => c.getAttribute('aria-label'));
  const ALL = [mc['mc.account.claude'], mc['mc.account.antigravity'], mc['mc.account.openai']];
  const google = () => screen.getByRole('radio', { name: mc['mc.account.antigravity'] });
  const GOOGLE_IN = { ...IN, report: { agents: [IN.report.agents[0], { name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true }] } };

  it.each([['nobody signed in', FRESH], ['signed in to both', GOOGLE_IN], ['an agent without either', NONE]])('%s', (_n, said) => {
    render(<Host said={said} pick={pick} />);
    expect(cards()).toEqual(ALL);
  });

  it('Google not signed in: a press opens its sign-in right here', async () => {
    const go = vi.fn();
    render(<Host said={FRESH} pick={pick} go={go} />);
    await userEvent.click(google());
    expect(screen.getByRole('heading', { level: 4, name: mc['mc.account.title.antigravity'] })).toBeInTheDocument();
    expect(go).not.toHaveBeenCalled();
  });

  it('Google\'s program not on this computer: the card says "Not set up yet", never that the agent is too old', () => {
    render(<Host said={FRESH} pick={pick} planSignIn={{ realm: 'global' }} />);
    expect(google()).toHaveAccessibleDescription(new RegExp(mc['mc.account.setup']));
    expect(google()).toBeEnabled();
  });

  it('signed out of Google with one of its models in use: it is named, with the sign-in beside it, and answers again after it', async () => {
    const spec = 'antigravity/gemini-four';
    const at = (logged_in: string) => ({
      ...IN, report: { agents: [IN.report.agents[0], { ...GOOGLE_IN.report.agents[1], logged_in }] },
      antigravity: { models: [{ id: 'gemini-four', display_name: 'Gemini Four' }], efforts: [], quota: null, tier: null, importable: false },
    });
    const onChoose = vi.fn();
    const r = render(<Host said={at('logged_out')} pick={pick} value={spec} onChoose={onChoose} />);
    expect(screen.getByText('Sign in with Google to use Gemini Four.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: mc['mc.account.sign.antigravity'] }));
    r.rerender(<Host said={at('logged_in')} pick={pick} value={spec} onChoose={onChoose} />);
    await vi.waitFor(() => expect(onChoose).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ kind: 'model', spec })));
  });

  it('"Your own endpoint" is offered only where a press on it leads somewhere', () => {
    const endpoint = () => screen.queryByRole('button', { name: mc['dir.endpoint'] });
    const r = render(<Host said={FRESH} pick={pick} offer={{ endpoint: true }} />);
    expect(endpoint()).toBeNull();
    r.rerender(<Host said={FRESH} pick={pick} offer={{ endpoint: true }} away={vi.fn()} />);
    expect(endpoint()).toBeInTheDocument();
  });

  it('Google\'s models left out by the rules, on the AI page: the card leads to its place there', async () => {
    const away = vi.fn();
    const plans = providers.rulesFor('default', { plans: true });
    render(<Host said={GOOGLE_IN} pick={pick} away={away} rules={{ ...plans, eligible: (spec, ev) => !spec.startsWith('antigravity') && plans.eligible(spec, ev) }} />);
    await userEvent.click(google());
    expect(away).toHaveBeenCalledWith('connect', 'google');
  });
});

describe('Claude in a model list, as a real computer answers', () => {
  it.each([['nobody ever signed in', FRESH], ['signed out again', OUT]])('%s: one card "Claude" with its sign-in, and none of its models', (_n, said) => {
    render(<Host said={said} accountRealm="global" />);
    expect(card()).toHaveAccessibleDescription('Sign in at Claude\nClaude models');
    // Beside OpenAI's, and first.
    const cards = within(screen.getByRole('radiogroup', { name: mc['mc.accounts'] })).getAllByRole('radio');
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([mc['mc.account.claude'], mc['mc.account.openai']]);
    expect(claudeOptions()).toEqual([]);
    expect(document.body.textContent).not.toMatch(/Claude Code|Set up on the AI page/);
    // One way in: no second button for the same thing.
    expect(screen.queryByRole('button', { name: /Claude/ })).toBeNull();
  });

  it('a press on the card opens the sign-in right here, never the AI page', async () => {
    const go = vi.fn();
    render(<Host said={FRESH} go={go} />);
    await userEvent.click(card()!);
    expect(screen.getByRole('heading', { level: 4, name: 'Claude' })).toBeInTheDocument();
    expect(go).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: mc['setup.back'] }));
    expect(card()).toBeInTheDocument();
  });

  it('the card names no model: once the sign-in is through its models are shown and none is chosen', async () => {
    const onChoose = vi.fn();
    const r = render(<Host said={FRESH} value="hoody-ai/free" onChoose={onChoose} />);
    await userEvent.click(card()!);
    r.rerender(<Host said={IN} value="hoody-ai/free" onChoose={onChoose} />);
    expect(await screen.findByRole('option', { name: /Claude Opus 5\.6/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Claude' })).toBeInTheDocument();
    expect(onChoose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('option', { name: /Claude Haiku 5\.5/ }));
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ spec: 'claude-code/claude-haiku-5-5' }));
  });

  it('signed in: its models stand under the heading "Claude", and the card leads to all of them', async () => {
    const onChoose = vi.fn();
    render(<Host said={IN} onChoose={onChoose} />);
    expect(card()).toHaveAccessibleDescription('Signed in with Claude\nClaude models');
    expect(screen.getByRole('group', { name: 'Claude · Your plan' })).toBeInTheDocument();
    expect(claudeOptions().length).toBeGreaterThan(0);
    expect(options().join(' ')).not.toContain('Needs setup');
    expect(document.body.textContent).not.toContain('Claude Code');
    await userEvent.click(card()!);
    expect(screen.getByRole('heading', { name: 'Claude' })).toBeInTheDocument();
    for (const n of NAMES) expect(screen.getByRole('option', { name: new RegExp(`Claude ${n.replace('.', '\\.')}(?!\\.)`) })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: /Claude Opus 5\.6/ }));
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ kind: 'model', spec: 'claude-code/claude-opus-5-6', readiness: 'ready' }));
  });

  it('signed in and only not switched on: its models carry no warning', () => {
    render(<Host said={OFF} />);
    expect(claudeOptions().length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/Needs setup|Set up on the AI page/);
  });

  it('signed out again with a Claude model in use: it is named once, with the sign-in beside it', async () => {
    const onChoose = vi.fn();
    const r = render(<Host said={OUT} value="claude-code/claude-opus-5-6" onChoose={onChoose} />);
    expect(screen.getByText('Sign in at Claude to use Claude Opus 5.6.')).toBeInTheDocument();
    expect(claudeOptions()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in at Claude' }));
    expect(screen.getByRole('heading', { level: 4, name: 'Claude Opus 5.6' })).toBeInTheDocument();
    // Opened from that model: signed in again, it is the one that answers.
    r.rerender(<Host said={IN} value="claude-code/claude-opus-5-6" onChoose={onChoose} />);
    await vi.waitFor(() => expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ kind: 'model', spec: 'claude-code/claude-opus-5-6' })));
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  describe('signed in here a moment ago, and the list\'s own read does not know of it yet', () => {
    const SIGN = /Sign in at Claude|Not signed in|Not set up yet/;
    /** The sign-in is done by its own job: that one's read of the computer finds it. */
    const signIn = async () => {
      onFetch((c) => (new URL(c.url, 'https://base.test').pathname.endsWith('/acp/agents') ? { status: 200, body: IN } : { status: 200, body: {} }));
      const job = plan.planJob({ target: A, realm: 'global' }, 'claude');
      act(() => job.start());
      await waitFor(() => expect(job.view().at).toBe('done'));
      return job;
    };
    beforeEach(() => plan.endPlanJobs());

    it('the list with its sign-in: the card does not ask for it, a press on it says that the models are on their way, and they come', async () => {
      const job = await signIn();
      const onChoose = vi.fn();
      const own = { realm: 'global' };
      const r = render(<Host said={OUT} onChoose={onChoose} planSignIn={own} />);
      expect(document.body.textContent).not.toMatch(SIGN);
      // Every state that is drawn from here on, not only the last one.
      const back: string[] = [];
      const eyes = new MutationObserver(() => { const m = SIGN.exec(document.body.textContent ?? ''); if (m) back.push(m[0]); });
      eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
      const doneAt = job.view().doneAt;
      await userEvent.click(card()!);
      expect(screen.getByText(signStrings['models.claude'])).toBeInTheDocument();
      expect(screen.queryByText(signStrings['work.link'])).toBeNull();
      // The press made no second sign-in.
      expect(job.view()).toMatchObject({ at: 'done', doneAt });
      r.rerender(<Host said={IN} onChoose={onChoose} planSignIn={own} />);
      expect(await screen.findByRole('option', { name: /Claude Opus 5\.6/ })).toBeInTheDocument();
      eyes.disconnect();
      expect(back).toEqual([]);
      expect(onChoose).not.toHaveBeenCalled();
    });

    it('a model of it in use: it is not said that one has to sign in for it', async () => {
      await signIn();
      const r = render(<Host said={OUT} value="claude-code/claude-opus-5-6" />);
      expect(document.body.textContent).not.toMatch(SIGN);
      r.unmount();
      // Without a sign-in done here the same read says it.
      plan.endPlanJobs();
      render(<Host said={OUT} value="claude-code/claude-opus-5-6" />);
      expect(screen.getByText('Sign in at Claude to use Claude Opus 5.6.')).toBeInTheDocument();
    });

    it('a list that only leads to the AI page (the review model): told its realm, it does not ask for the sign-in either', async () => {
      await signIn();
      const r = render(<Host said={OUT} planSignIn={undefined} planRealm="global" away={vi.fn()} />);
      expect(card()).not.toHaveAccessibleDescription(SIGN);
      r.unmount();
      plan.endPlanJobs();
      render(<Host said={OUT} planSignIn={undefined} planRealm="global" away={vi.fn()} />);
      expect(card()).toHaveAccessibleDescription(SIGN);
    });
  });

  it('where the caller has only the way to the AI page, the card says so and goes there', async () => {
    const away = vi.fn();
    render(<Host said={FRESH} planSignIn={undefined} away={away} />);
    expect(card()).toHaveAccessibleDescription(`Sign in at Claude\n${mc['dir.how.ai']}`);
    await userEvent.click(card()!);
    expect(away).toHaveBeenCalledWith('claude', undefined);
  });

  it('an agent that has no Claude: the card stands there and leads to the API key; no card where the list does not take its models', async () => {
    const r = render(<Host said={NONE} />);
    expect(card()).toHaveAccessibleDescription(`${mc['mc.account.unavailable']}\n${mc['mc.account.keyInstead']}`);
    await userEvent.click(card()!);
    expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent('Anthropic');
    await userEvent.click(screen.getByRole('button', { name: mc['setup.back'] }));
    r.rerender(<Host said={FRESH} rules={providers.rulesFor('explain')} purpose="explain" planSignIn={undefined} />);
    expect(card()).toBeNull();
  });
});
