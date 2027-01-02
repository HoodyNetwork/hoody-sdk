// The whole way in one go, as a person walks it, with only the network made up: an empty computer (no Claude there), "Claude"
// pressed in New Bot, signed in, its best model chosen, the Bot created, "hello" written, and an answer. Then three more
// cases: signed in but never switched on; All realms chosen while the computer is in one realm; a Bot that was made before and
// could not answer. And the two beside Claude: Gemini and ChatGPT, one row each, by account or by key.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, renderHook, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, plan, queryClient } from '@core';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import kitStrings from '@kit/strings.en.json';
import pickWords from '@kit/pick/strings.en.json';
import chooserStrings from '@kit/pickers/ModelChooser.strings.en.json';
import pickStrings from '@kit/pickers/ModelPick.strings.en.json';
import signStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import setupStrings from '@kit/pickers/ProviderSetup.strings.en.json';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computerTarget, registerTargets, rowOf, useSaveSettings, type Computer } from './data';
import { jobField, modelField, openModels, openMore, pickModel, signInMaker } from './newbot.testkit';
import { modelField as fieldNamed, openModels as openList, queryModelField } from './modelField.testing';
import { BotPane } from './parts/BotPane';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import words from './parts/newbot2/strings.en.json';
import aloneStrings from './parts/WorkAlone.strings.en.json';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const SLOW = { timeout: 15_000 };
// Put together here, so no line of this file looks like a real address or code.
const LINK = `https://claude.com/cai/oauth/authorize?${new URLSearchParams({ client_id: 'made-up', response_type: 'code', redirect_uri: plan.CODE_PAGES[0]!, state: 'made-up-too' }).toString()}`;
const CODE = ['made-up-'.repeat(4), 'code-'.repeat(4)].join('#');
const AGY_LOGIN = "'/hoody/plugins/agent/hoody-claude-acp' agy login";
const GOOGLE_LINK = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: '1234-abc.apps.googleusercontent.com', redirect_uri: plan.agyLink.CALLBACK, response_type: 'code', scope: 'openid', state: 's123', code_challenge: 'c', code_challenge_method: 'S256' }).toString()}`;
const GOOGLE_SAYS = `${plan.agyLink.MARK_URL} ${GOOGLE_LINK}\r\n${plan.agyLink.MARK_PASTE}`;
const OPUS = 'Claude Opus 5.6';
const PICK_ONE = pickStrings['row.pick'].replace('{{name}}', 'Claude');

/** A computer with a Hoody agent of its own: what it has, what was asked of it, in order. */
function world(o: {
  installed?: boolean; login?: 'in' | 'out'; on?: Record<string, boolean>; google?: boolean | 'missing'; gpt?: 'account' | 'key'; backend?: boolean;
  /** What the computer says about Hoody Free (the model for titles beside a plan's model); absent: ready. */
  free?: 'no provider' | 'needs a key' | 'not listed' | 'refused at create' | 'list not read' | 'list loading';
  /** What becomes of a press on Claude's switch; absent: it holds. `lost`: the first one's answer never comes. */
  put?: 'lost' | 'refused';
  /** The plan is at its limit: what the turn's words say about its end ('' names no time). */
  limit?: string;
} = {}) {
  const w = {
    /** Providers connected here: by key or by a sign-in. */
    connected: new Set<string>(),
    /** What the account of a connected provider cannot use. */
    unusable: new Set<string>(),
    /** Set: the models are read only once this is over. */
    modelsWait: null as Promise<void> | null,
    /** What the ChatGPT sign-in's job says now. */
    job: 'pending',
    installed: o.installed ?? true,
    /** Claude Code's version as the computer names it (undefined: it names none), and what an update makes of it. */
    version: undefined as string | undefined,
    newest: '2.1.355',
    login: o.login ?? 'out',
    /** The switch, per realm: Global is one of its own. */
    on: { ...(o.on ?? {}) } as Record<string, boolean>,
    out: '',
    terminals: 0,
    open: null as string | null,
    bot: null as null | { realm: string; body: Record<string, unknown> },
    /** What the view says of the conversation it runs now. */
    session: {} as Record<string, unknown>,
    log: [] as Array<Record<string, unknown>>,
    /** What changed the computer, in order. */
    did: [] as string[],
    /** An agent that lets the helpers follow the Bot says so in the Bot's view; an older one says nothing. */
    follows: { workers_follow_bot: true } as Record<string, unknown>,
    /** The session cannot start: what a turn ends with. */
    code: true,
    /** The sign-in ended at Claude, and the computer still reads signed in. */
    ended: false,
    /** What Claude's sign-in says once it has the code. */
    says: 'Login successful.',
    /** What becomes of a save of the Bot: its answer (and every read after it) is lost, or it comes later; null: it is answered. */
    patch: null as null | 'lost' | Promise<void>,
    /** What every read of the Bot answers meanwhile: it still reads as it was before a save; null: as it is. */
    still: null as null | Record<string, unknown>,
    /** The Bot refuses every message; a promise: only once it is kept. */
    refuses: false as boolean | Promise<void>,
    /** What the agent calls a Claude Code too old for a Bot: today's agent, or the next one's own word, which also refuses to make a
     *  Bot on it (`late`: the computer got the old one only after the page had read it). */
    oldCode: 'step_limit_unavailable',
    late: null as null | string,
    /** While it says so, the computer's answer does not know of the sign-in yet. */
    lags: () => false,
    /** Every message that reached the Bot's computer. */
    sent: [] as string[],
    /** The computer's agent is signed out of Hoody: a Bot there answers, but sets no timer. */
    noTimers: false,
  };
  /** Another Bot on the same computer, on Hoody Free. */
  const shop = { id: 'shop', uid: 'u-2', name: 'shop', realm: R1, model: 'hoody-ai/hoody-free', backend: 'llm', revision: 1, turn_running: false, queued: 0, channels: [], yolo: true };
  const ready = (realm: string) => w.installed && w.login === 'in' && w.on[realm] === true;
  const row = (realm: string) => ({
    name: 'claude', installed: w.installed, install_state: w.installed ? 'ok' : 'missing_binary', logged_in: !w.installed ? 'unknown' : w.login === 'in' ? 'logged_in' : 'logged_out',
    enabled: w.on[realm] === true, startable: w.installed, setup_user: 'ada', install_hint: plan.COMMANDS.install, login_hint: plan.COMMANDS.login, ...(w.version === undefined ? {} : { version: w.version }),
  });
  /** A Bot's turn needs Claude Code 2.1.306: the agent refuses it before anything of it runs. */
  const old = () => w.version !== undefined && w.version.startsWith('2.1.') && Number(w.version.slice(4)) < 306;
  // Google's program: signed out where it is on the computer, else to be installed.
  let googleMissing = o.google === 'missing';
  const google = () => ({
    name: 'antigravity', installed: !googleMissing, install_state: googleMissing ? 'missing_binary' : 'ok', logged_in: googleMissing ? 'unknown' : 'logged_out', enabled: false, startable: !googleMissing, setup_user: 'ada',
    install_hint: googleMissing ? plan.AGY_INSTALL : '', login_hint: o.google === 'missing' ? AGY_LOGIN : '',
  });
  const provider = (id: string, display_name: string, methods: string[]) => ({
    id, prefix: `${id}/`, display_name, status: { state: w.connected.has(id) ? 'ready' : 'needs_key', ...(w.connected.has(id) ? { via: methods.includes('signin') ? 'signin' : 'stored_key' } : {}), methods, alternatives: {}, output_cap: true, shares_with: [] },
  });
  const listed = () => [
    ...(o.free === 'no provider' || o.free === 'not listed' ? [{ spec: 'hoody-ai/hoody-fast', display_name: 'Hoody Fast' }] : [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }]),
    { spec: 'anthropic/claude-made-up', display_name: 'Claude by key' },
    { spec: 'google/gemini-made-up', display_name: 'Gemini Made Up' },
    { spec: 'google/gemini-made-up-lite', display_name: 'Gemini Made Up lite' },
    { spec: 'openai/gpt-made-up', display_name: 'GPT Made Up' },
    { spec: 'openai/gpt-made-up-mini', display_name: 'GPT Made Up mini' },
  ];
  const view = () => ({
    id: String(w.bot?.body.id ?? 'ops'), uid: 'u-1', name: String(w.bot?.body.name ?? 'ops'), realm: w.bot?.realm, model: w.bot?.body.model, backend: w.bot?.body.backend, delegated_model: w.bot?.body.delegated_model,
    revision: w.did.some((d) => d.startsWith('save:')) ? 2 : 1, turn_running: false, queued: 0, channels: [], yolo: true,
    // The whole view, as a computer answers it: a read back proves a save only from a whole one.
    role: '', instructions: '', guardrail_check: 'strict', guardrails: '', allowed_computers: [], allowed_agents: [], pending_gate: null, ...w.follows, ...w.session,
  });
  const say = (text: string) => {
    const at = o.limit === undefined ? '2026-12-20T10:00:00Z' : new Date().toISOString();
    const seq = w.log.length + 1;
    w.log.push({ seq, role: 'user', text, at });
    if (o.limit !== undefined && w.bot?.body.backend === 'acp') w.log.push({ seq: seq + 1, role: 'system', kind: 'error', at, error_code: 'rate_limit', text: `[error] The Bot's turn stopped on an error (Claude AI usage limit reached${o.limit}), so what you asked was not carried out.` });
    else if (w.bot?.body.backend === 'llm') w.log.push({ seq: seq + 1, role: 'bot', text: `Hoody Free heard ${text}`, at });
    else if (w.ended) w.log.push({ seq: seq + 1, role: 'system', kind: 'error', at: new Date().toISOString(), error_code: 'auth', text: '[error] The Bot\'s turn stopped on an error (Claude Code is not signed in), so what you asked was not carried out.' });
    else if (ready(w.bot!.realm) && old()) w.log.push({ seq: seq + 1, role: 'system', kind: 'error', at: new Date().toISOString(), error_code: w.oldCode, text: `[error] The Bot's turn stopped on an error (${w.oldCode}), so what you asked was not carried out.` });
    else if (ready(w.bot!.realm)) w.log.push({ seq: seq + 1, role: 'bot', text: `You said ${text}`, at });
    else w.log.push({ seq: seq + 1, role: 'system', kind: 'error', at, ...(w.code ? { error_code: 'delegated_not_enabled' } : {}), text: `[error] The Bot's turn stopped on an error (Claude Code is not turned on for the Hoody agent that runs the session yet), so what you asked was not carried out; anything it did earlier in this turn may have gone through: check before repeating it. Turn Claude Code on with PUT /api/v1/agent/acp/agents/claude/enabled, then send it again.` });
  };
  const realmOf = (c: Call): string => new URL(c.url, 'https://base.test').searchParams.get('realm') ?? c.headers['x-hoody-realm'] ?? c.headers['x-realm'] ?? '';
  onFetch((c): Reply | Promise<Reply> => {
    const u = new URL(c.url, 'https://base.test');
    const p = u.pathname;
    const ok = (body: unknown): Reply => ({ status: 200, body });
    if (p.includes('/api/v1/terminal/')) {
      if (p.endsWith('/capabilities')) return ok({ ok: true });
      if (p.endsWith('/sessions')) return ok(w.open === null ? [] : [{ terminal_id: w.open, client_count: 1, cols: 90, rows: 20 }]);
      if (p.endsWith('/create')) {
        w.terminals += 1;
        w.out = 'ada@atlas:~$ ';
        w.open = String(c.body.terminal_id);
        return ok({ status: 'ok', terminal_id: String(c.body.terminal_id), incarnation: `inc-${w.terminals}` });
      }
      if (p.endsWith('/write')) {
        const input = String(c.body.input);
        if (input === plan.COMMANDS.install) {
          w.did.push('install');
          w.out += `${input}\r\nadded 3 packages\r\nada@atlas:~$ `;
          w.installed = true;
        } else if (input === plan.UPDATE) {
          w.did.push('update');
          w.out += `${input}\r\nnpm warn allow-scripts 1 package\r\nchanged 3 packages\r\nada@atlas:~$ `;
          w.version = w.newest;
        } else if (input === plan.COMMANDS.login) {
          w.did.push('sign in');
          w.out += `${input}\r\nIf the browser didn't open, visit: ${LINK}\r\nPaste code here if prompted > `;
        } else if (input === plan.AGY_INSTALL) {
          w.did.push('install google');
          w.out += `${input}\r\nada@atlas:~$ `;
          googleMissing = false;
        } else if (input === AGY_LOGIN) {
          w.did.push('sign in google');
          w.out += `${input}\r\n${GOOGLE_SAYS}\r\n`;
        } else if (input === '\r') {
          w.did.push('code');
          w.login = 'in';
          w.out += `\r\n${w.says}\r\nada@atlas:~$ `;
        }
        return ok({ status: 'ok' });
      }
      if (p.endsWith('/raw')) return { status: 200, text: w.out, headers: { 'content-type': 'text/plain' } };
      return ok({ status: 'ok' });
    }
    const a = p.includes('/api/v1/agent/') ? p.slice(p.indexOf('/api/v1/agent/') + '/api/v1/agent'.length) : null;
    if (a === null) return ok({ data: {} });
    if (a === '/version') return ok({ version: '9.9.9', session_protocol_version: 3, capabilities: ['bot_backend', 'provider_oauth_device', 'bot_expect', 'bot_row_error_code'].map((name) => ({ name, supported: name !== 'bot_backend' || o.backend !== false, available: true })) });
    // A computer without Claude names no model of it yet.
    if (a === '/acp/agents') return ok({
      status: 'ok', report: { agents: [w.lags() ? { ...row(realmOf(c)), logged_in: 'logged_out' } : row(realmOf(c)), ...(o.google ? [google()] : [])] },
      claude_code: { models: w.installed ? [{ id: 'claude-opus-5-6', label: OPUS }, { id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6' }] : [], aliases: ['opus'], efforts: ['low'] },
      ...(o.google ? { antigravity: { models: null, efforts: [], tier: null, quota: null, importable: false } } : {}),
    });
    if (a === '/acp/agents/claude/enabled') {
      w.did.push(`on:${realmOf(c)}`);
      if (o.put === 'refused') return { status: 409, body: { code: 'conflict', message: 'x' } };
      if (o.put === 'lost' && w.did.filter((d) => d.startsWith('on:')).length === 1) return { status: 502, body: {} };
      w.on[realmOf(c)] = c.body.enabled === true;
      return ok({ status: 'ok' });
    }
    if (o.free === 'list not read' && (a === '/providers' || a === '/models')) return { status: 500, body: { code: 'internal', message: 'x' } };
    if (o.free === 'list loading' && (a === '/providers' || a === '/models')) return new Promise<Reply>(() => undefined);
    if (a === '/providers') return ok({ providers: [...(o.free === 'no provider' ? [] : [{ id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: { state: o.free === 'needs a key' ? 'needs_key' : 'ready', ...(o.free === 'needs a key' ? {} : { via: 'included' }), methods: o.free === 'needs a key' ? ['api_key'] : [], alternatives: {}, output_cap: true, shares_with: [] } }]), provider('anthropic', 'Anthropic', ['api_key']), provider('google', 'Google Gemini', ['api_key']), provider('openai', 'OpenAI', o.gpt === 'key' ? ['api_key'] : ['api_key', 'signin'])] });
    if (a === '/models') {
      const read = () => ok({ models: u.searchParams.get('ready') === 'true' ? listed().filter((m) => m.spec.startsWith('hoody-ai/') || (w.connected.has(m.spec.slice(0, m.spec.indexOf('/'))) && !w.unusable.has(m.spec))) : listed() });
      return w.modelsWait ? w.modelsWait.then(read) : read();
    }
    // One model by its name: known on every computer, connected or not.
    const one = c.method === 'GET' && a.startsWith('/models/') ? listed().find((m) => a === `/models/${m.spec}`) : undefined;
    if (one) return ok({ model: one });
    const key = /^\/providers\/([a-z]+)\/auth\/api-key$/.exec(a);
    if (key && c.method === 'PUT') {
      w.did.push(`key:${key[1]}`);
      w.connected.add(key[1]!);
      return ok({ check: 'valid' });
    }
    if (/^\/providers\/[a-z]+\/auth$/.test(a)) return ok({ auth: { ready: false, oauth_stored: w.connected.has('openai'), api_key_stored: false } });
    if (a === '/providers/openai/auth/oauth' && c.method === 'POST') {
      w.did.push('chatgpt');
      return ok({ job_id: 'job-1', user_code: ['ABCD', '1234'].join('-'), verification_uri: 'https://auth.openai.com/codex/device', state: 'pending' });
    }
    if (a === '/providers/openai/auth/oauth/job-1') {
      if (w.job === 'complete') w.connected.add('openai');
      return ok({ state: w.job, status: w.job });
    }
    if (a === '/hoody/auth/status' && w.noTimers) return ok({ auth_active: false, account_id: null });
    if (a === '/agents') return ok({ items: [] });
    if (a === '/bots' && c.method === 'POST') {
      if (w.late !== null) {
        w.version = w.late;
        w.late = null;
      }
      if (w.oldCode === 'delegated_version_unsupported' && old() && c.body.backend === 'acp') {
        w.did.push('refused');
        return { status: 409, body: { code: w.oldCode, message: 'x', details: { agent: 'claude', version: w.version, min_version: '2.1.306', install_hint: plan.UPDATE } } };
      }
      w.did.push(`create:${realmOf(c)}`);
      if (o.free === 'refused at create' && c.body.model !== '') return { status: 422, body: { code: 'model_unavailable', message: 'x', details: { field: 'model' } } };
      w.bot = { realm: realmOf(c) || 'global', body: c.body };
      return ok({ ...view(), ...(ready(w.bot.realm) ? {} : { advisory: 'The Bot is saved, but its session cannot start yet.' }) });
    }
    if (/\/messages$/.test(a) && c.method === 'POST') {
      w.sent.push(String(c.body.text));
      const refused = { status: 429, body: { code: 'rate_limited', message: 'x' } };
      if (typeof w.refuses === 'object') return w.refuses.then(() => refused);
      if (w.refuses) return refused;
      say(String(c.body.text));
      return ok({ message_id: `m-${w.log.length}`, state: 'posted', turn_id: `t-${w.log.length}` });
    }
    if (a.startsWith('/bots/shop')) return ok(a === '/bots/shop' ? shop : { items: [], has_more: false });
    if (/\/log$/.test(a)) return ok({ items: w.log, has_more: false });
    if (/^\/bots\/[^/]+$/.test(a) && c.method === 'PATCH') {
      w.did.push(`save:${JSON.stringify(c.body)}`);
      Object.assign(w.bot!.body, c.body);
      if (w.patch === 'lost') return { status: 502, body: {} };
      if (w.patch) return w.patch.then(() => ok({ ...view(), revision: 2 }));
      return ok({ ...view(), revision: 2 });
    }
    if (/^\/bots\/[^/]+\/reset$/.test(a)) {
      w.did.push('restart');
      w.log = [];
      return ok({ status: 'ok', session_id: 'sess-new' });
    }
    if (/^\/bots\/[^/]+$/.test(a)) return w.patch === 'lost' && w.did.some((d) => d.startsWith('save:')) ? { status: 502, body: {} } : ok(w.still ?? view());
    if (/\/(delegates|channels|archive)$/.test(a)) return ok({ items: [], meta: { total: 0 } });
    return { status: 404, body: { code: 'not_found', message: 'x' } };
  });
  return Object.assign(w, { view, shop, say });
}
/** A message from before the page was opened, with the answer it got then. */
const say = (w: ReturnType<typeof world>, text: string) => w.say(text);

/** Opens another Bot in the same page. */
let goTo: (key: string) => void = () => undefined;

const atlas = { id: 'c1', name: 'atlas', server: 'sv1', flag: '', state: 'running', listState: 'ok', suspended: 0, hasMore: false, realmIds: [R1] } as unknown as Computer;
const borealis = { ...atlas, id: 'c2', name: 'borealis' } as Computer;

async function open(w: ReturnType<typeof world>, key: string | null = null, computers = [atlas], at = '/bots') {
  function Host() {
    const [at, setAt] = useState<string | null>(key);
    const [cardDrafts] = useState(() => new Map());
    const [unusedAnswers] = useState(() => new Map());
    goTo = setAt;
    return at === null
      ? <NewBotWindow open onClose={() => undefined} computers={computers} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={(k) => setAt(k)} />
      : <BotPane row={rowOf(at.endsWith('~shop') ? w.shop : w.view(), 'c1')} botKey={at} computers={[atlas]} realms={[]} models={[]} listLoaded cardDrafts={cardDrafts} unusedAnswers={unusedAnswers} />;
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}
/** The provider's mark stands beside its models: the list leaves the provider's name out. */
const shown = (name: string) => name.replace(/^Claude (?=\S)/, '');
/** A model by its name, or a provider that isn't connected by its plain one: its button on top of the list. */
const pick = async (name = OPUS) => {
  const maker = ({ Claude: 'Claude', Gemini: 'Google', ChatGPT: 'OpenAI' } as const)[name];
  return maker ? signInMaker(maker) : pickModel(new RegExp(`^${shown(name)}(?! (?:lite|mini))`));
};
/** The chosen model stands in the closed field. */
const chosen = (name: string) => expect(modelField()).toHaveTextContent(new RegExp(`${shown(name)}(?! (?:lite|mini))`));
/** No model is chosen; `there`: this one can be picked in the list, which closes again. */
const canPick = async (there: string) => {
  await waitFor(() => expect(modelField()).not.toHaveTextContent(shown(there).split(' ')[0]!), SLOW);
  const list = await openModels();
  const row = await within(list).findByRole('option', { name: new RegExp(`^${shown(there)}(?! (?:lite|mini))`) }, SLOW);
  expect(row).toHaveAttribute('aria-selected', 'false');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};
/** The keyboard is at the model. */
const atModels = () => waitFor(() => expect(document.getElementById('nb-model')?.contains(document.activeElement), 'the keyboard is at the model').toBe(true));
/** Create is off while a sign-in, an update or a switch goes on: a person presses it once it is free. */
const press = async (name: string) => {
  await screen.findByRole('button', { name }, SLOW);
  if (name === strings['newBot.create']) {
    await waitFor(() => {
      expect(screen.getByRole('button', { name })).toBeEnabled();
      expect(screen.getByRole('button', { name })).not.toHaveAttribute('aria-disabled', 'true');
    }, { timeout: 15_000 });
  }
  await userEvent.click(screen.getByRole('button', { name }));
  // Nothing was written about what the Bot should do: New Bot asks for it once, with this way past it.
  const anyway = screen.queryByRole('button', { name: words['job.anyway'] });
  if (anyway) await userEvent.click(anyway);
};
/** A plan at its limit keeps sending again behind the "..." of its note. This opens it; the item is there, whether it can be pressed or not. */
const moreAtLimit = async (name = strings['action.tryAgain']) => {
  await screen.findByRole('button', { name: strings['plan.limit.free'] }, SLOW);
  const note = document.querySelector<HTMLElement>('[data-state-note]')!;
  await userEvent.click(within(note).getByRole('button', { name: strings['bot.more'] }));
  return screen.findByRole('menuitem', { name: new RegExp(`^${name}`) }, SLOW);
};
const againAtLimit = async () => userEvent.click(await moreAtLimit());
const write = async (text: string) => {
  const box = await screen.findByRole('textbox', { name: strings['say.label'] }, SLOW);
  await userEvent.type(box, `${text}{Enter}`);
};
const paste = async () => {
  await userEvent.click(await screen.findByLabelText(signStrings['code.claude'], undefined, SLOW));
  await userEvent.paste(CODE);
};

beforeEach(() => {
  plan.endPlanJobs();
  queryClient.clear();
  registerTargets(['c1', 'c2'].map((id) => ({ id, project_id: 'p1', server_name: 'sv1' })));
});

/** The one window a provider is connected in, over the form. */
const connectWindow = (name: string) => screen.findByRole('dialog', { name: `Connect ${name}` }, SLOW);
const noConnectWindow = () => waitFor(() => expect(screen.queryByRole('dialog', { name: /^Connect / })).toBeNull(), SLOW);
/** What lies under a window is not for a person meanwhile. */
const under = (name: string) => screen.getByRole('button', { name, hidden: true });
/** The yellow buttons in reach: a step has exactly one. */
const mains = () => within(screen.queryByRole('dialog', { name: /^Connect / }) ?? screen.getByRole('dialog', { name: strings['newBot.title'] })).queryAllByRole('button').concat(screen.queryAllByRole('link')).filter((b) => b.getAttribute('data-variant') === 'primary').map((b) => b.textContent);
/** The three on top of the open list, each with what it says of itself. */
const makers = async () => {
  await openModels();
  return within(screen.getByRole('group', { name: pickWords['model.makers'] })).getAllByRole('button').map((b) => b.textContent);
};

/** Another computer in New Bot. */
const to = async (name: string) => {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['picker.computer.label']) }));
  await userEvent.click(await within(await screen.findByRole('listbox', { name: strings['picker.computer.label'] }, SLOW)).findByRole('option', { name: new RegExp(`^${name}`) }));
};
/** Signed in under the plain name: its best model stands selected, nobody is asked, and Create is free. */
const opusStands = async () => {
  await waitFor(() => chosen(OPUS), SLOW);
  expect(screen.queryByText(PICK_ONE)).toBeNull();
  await waitFor(() => expect(screen.getByRole('button', { name: strings['newBot.create'] })).toBeEnabled(), SLOW);
};
/** The field that connects Google by a key. */
const googleKey = () => screen.findByLabelText(setupStrings['key.label'].replace('{{provider}}', 'Google Gemini'), { exact: false }, SLOW);

describe('from "I want Claude" to an answer', () => {
  it('an empty computer: pick Claude, sign in, create, write, and the Bot answers on its best model', async () => {
    boot({ realm: R1 });
    const w = world({ installed: false });
    await open(w);
    await pick('Claude');
    // The link stands in the connect window; the code goes by itself once it is pasted, and the window with it.
    const link = await screen.findByRole('link', { name: new RegExp(signStrings['open.claude']) }, SLOW);
    expect(link).toHaveAttribute('href', LINK);
    expect(await connectWindow('Claude')).toContainElement(link);
    await paste();
    await noConnectWindow();
    // Its models stand there by name, the best one selected: Create is the next press.
    await opusStands();
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([`on:${R1}`, 'install', 'sign in', 'code', `create:${R1}`]);
    expect(w.bot?.body).toMatchObject({ backend: 'acp', delegated_model: 'claude-opus-5-6', model: 'hoody-ai/hoody-free' });
    // The code went to the terminal, and nowhere else.
    expect(calls.filter((c) => JSON.stringify([c.url, c.body]).includes(CODE.slice(0, 12))).map((c) => new URL(c.url).pathname)).toEqual(['/api/v1/terminal/write']);
  }, 60_000);

  it('signed in, never switched on (the owner\'s case): one press on the model, Create, and it answers; nobody reads a word of it', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in' });
    await open(w);
    let windows = 0;
    const eyes = new MutationObserver(() => { if (screen.queryByRole('dialog', { name: /^Connect / })) windows += 1; });
    eyes.observe(document.body, { subtree: true, childList: true });
    await pick();
    await waitFor(() => expect(w.did).toEqual([`on:${R1}`]), SLOW);
    expect(w.terminals).toBe(0);
    await press(strings['newBot.create']);
    eyes.disconnect();
    expect(windows, 'nothing to sign in to: no window, not for a moment').toBe(0);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
  }, 60_000);

  it('All realms chosen, the computer in one realm where Claude is on: the Bot goes to Global, so it is switched on for Global, once, and then created', async () => {
    boot({ realm: 'all' });
    const w = world({ login: 'in', on: { [R1]: true } });
    await open(w);
    await pick();
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual(['on:global', 'create:global']);
  }, 60_000);

  it('Create is out of reach before signing in: nothing is made by the sign-in itself; the best model stands selected, and a press creates it', async () => {
    boot({ realm: R1 });
    const w = world({ on: { [R1]: true } });
    await open(w);
    await pick('Claude');
    await screen.findByRole('link', { name: new RegExp(signStrings['open.claude']) }, SLOW);
    expect(under(strings['newbot.signFirst']).closest('[inert], [aria-hidden="true"]'), 'it lies under the window').not.toBeNull();
    expect(w.bot).toBeNull();
    await paste();
    await opusStands();
    await act(async () => { await new Promise((r) => setTimeout(r, 1_000)); });
    expect(w.bot, 'nothing is made on a model nobody saw').toBeNull();
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual(['sign in', 'code', `create:${R1}`]);
    expect(w.bot).toMatchObject({ body: { delegated_model: 'claude-opus-5-6' } });
  }, 60_000);

  it('one step, one main button: the link while signing in, then Create Bot; and no way to make a Bot that cannot answer', async () => {
    boot({ realm: R1 });
    const w = world({ on: { [R1]: true } });
    await open(w);
    await pick('Claude');
    const link = await screen.findByRole('link', { name: new RegExp(signStrings['open.claude']) }, SLOW);
    expect(mains()).toEqual([link.textContent]);
    expect(under(strings['newbot.signFirst'])).toHaveAttribute('data-variant', 'secondary');
    expect(screen.queryByRole('button', { name: /without/i })).toBeNull();
    await paste();
    // Signed in, the list has its models by name, the best one selected, and Create is the main button at once.
    await opusStands();
    expect(mains()).toEqual([strings['newBot.create']]);
    const list = await openModels();
    expect(within(list).getByRole('option', { name: new RegExp(`^${shown(OPUS)}`) })).toHaveAttribute('aria-selected', 'true');
    expect(within(list).getByRole('option', { name: /^Sonnet 5\.6/ })).toHaveAttribute('aria-selected', 'false');
    expect(w.bot).toBeNull();
  }, 60_000);

  it('back from Claude\'s page the code field has the keyboard; the clipboard is never read', async () => {
    boot({ realm: R1 });
    await open(world({ on: { [R1]: true } }));
    await pick('Claude');
    const field = await screen.findByLabelText(signStrings['code.claude'], undefined, SLOW);
    expect(field).not.toHaveFocus();
    const readText = vi.fn(async () => CODE);
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { readText, writeText: async () => undefined } } }));
    const seen = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    seen.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    expect(field).toHaveFocus();
    expect(readText).not.toHaveBeenCalled();
    seen.mockRestore();
    vi.unstubAllGlobals();
  }, 60_000);
});

describe('Claude Code too old for a Bot', () => {
  const tooOld = signStrings.old.replace('{{computer}}', 'atlas');
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 1_500)); });
  const claudeBot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };

  it.each(['2.1.220', '2.1.305'])('New Bot on %s, signed in: the press on the model updates it, no new sign-in, and the Bot made answers its first message', async (version) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = version;
    await open(w);
    // In no state that is drawn is there a word of signing in, from the first moment on: somebody is signed in.
    const wrong = new Set<string>();
    const eyes = new MutationObserver(() => {
      for (const word of [signStrings['work.link'], signStrings['sign.claude'], signStrings['needs.claude'], signStrings['work.finish']]) if (document.body.textContent?.includes(word)) wrong.add(word);
    });
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    await pick();
    // Said once, beside the model; the button keeps its word and waits.
    expect(await screen.findByText(signStrings['work.update'].replace('{{computer}}', 'atlas'), undefined, SLOW)).toBeInTheDocument();
    // Why it waits is read out at the button, too, and a press on it does nothing yet.
    const create = screen.getByRole('button', { name: strings['newBot.create'] });
    expect(create).toHaveAttribute('aria-disabled', 'true');
    expect(create).toHaveAccessibleDescription(signStrings['wait.claude']);
    await userEvent.click(create);
    expect(w.bot).toBeNull();
    await waitFor(() => expect(create).not.toHaveAttribute('aria-disabled'), SLOW);
    await press(strings['newBot.create']);
    await write('hello');
    eyes.disconnect();
    expect([...wrong]).toEqual([]);
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual(['update', `create:${R1}`]);
  }, 60_000);

  it.each([['2.1.306'], [undefined], ['custom']])('New Bot on %s: nothing is updated', async (version) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = version;
    await open(w);
    await pick();
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([`create:${R1}`]);
  }, 60_000);

  it('the update does not help: no Bot is made, and it says what is in the way', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = w.newest = '2.1.220';
    await open(w);
    await pick();
    expect(await screen.findByText(signStrings['why.inWay'].replaceAll('{{computer}}', 'atlas').replaceAll('{{version}}', '2.1.220'), undefined, { timeout: 40_000 })).toBeInTheDocument();
    expect(w.did).toEqual(['update']);
    expect(w.bot).toBeNull();
  }, 90_000);

  it('a Bot made before: one sentence and "Update it"; then the unanswered message goes again by itself, once', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText(tooOld, undefined, SLOW)).toBeInTheDocument();
    // The red row is gone, and nothing says that something may have gone through.
    expect(document.body.textContent).not.toContain('step_limit_unavailable');
    expect(screen.queryByText(strings['log.claude.done'], { exact: false })).toBeNull();
    expect(w.did).toEqual([]);
    // From here on the refusal is never drawn again, not for a moment.
    // Nor is a sign-in link named: somebody is signed in.
    let red = false;
    const eyes = new MutationObserver(() => { for (const word of [strings['log.kind.error'], signStrings['work.link']]) red ||= document.body.textContent?.includes(word) === true; });
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    await press(signStrings.update);
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    await settle();
    eyes.disconnect();
    expect(red).toBe(false);
    // The message stands there once, though it was sent twice.
    expect(screen.getAllByText('hello')).toHaveLength(1);
    expect(w.did).toEqual(['update']);
    expect(w.sent).toEqual(['hello']);
    expect(screen.queryByText(tooOld)).toBeNull();
    // Opened again, as after a reload: the refusal is not back, and nothing is sent.
    cleanup();
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    await settle();
    expect(document.body.textContent).not.toContain(strings['log.kind.error']);
    expect(screen.getAllByText('hello')).toHaveLength(1);
    expect(w.sent).toEqual(['hello']);
  }, 60_000);

  it('a Bot made before, on a computer whose agent sets no timers: that notice waits until the update is done, and is not drawn before', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = '2.1.220';
    w.noTimers = true;
    w.bot = claudeBot;
    say(w, 'hello');
    const need = aloneStrings['alone.need'].replace('{{computer}}', 'atlas');
    // Not for a moment before the computer has the new version.
    let early = false;
    const eyes = new MutationObserver(() => { early ||= w.version === '2.1.220' && document.body.textContent?.includes(need) === true; });
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText(tooOld, undefined, SLOW)).toBeInTheDocument();
    await settle();
    expect(calls.some((c) => c.url.includes('/hoody/auth/status'))).toBe(true);
    expect(document.body.textContent).not.toContain(need);
    await press(signStrings.update);
    await waitFor(() => expect(document.body.textContent).toContain(need), SLOW);
    eyes.disconnect();
    expect(screen.queryByText(tooOld)).toBeNull();
    // The unanswered message goes again by itself here too, once. Ended while it was on its way, this test left it to the next one.
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.sent).toEqual(['hello']);
    expect(w.did).toEqual(['update']);
    expect(early).toBe(false);
  }, 60_000);

  it('a Bot made before, and the update does not help: the message stays, with what is in the way, and is not sent', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = w.newest = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    await open(w, `c1~${R1}~ops`);
    await press(signStrings.update);
    expect(await screen.findByText(signStrings['why.inWay'].replaceAll('{{computer}}', 'atlas').replaceAll('{{version}}', '2.1.220'), undefined, { timeout: 40_000 })).toBeInTheDocument();
    expect(screen.getAllByText('hello')).toHaveLength(1);
    expect(w.did).toEqual(['update']);
    expect(w.sent).toEqual([]);
  }, 90_000);

  it('the next agent\'s own word for it on the refused turn: the same sentence, "Update it", and the message goes again', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.oldCode = 'delegated_version_unsupported';
    w.version = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    // Only the refusal says it: the version is not named.
    w.version = undefined;
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText(tooOld, undefined, SLOW)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('delegated_version_unsupported');
    expect(screen.queryByText(strings['log.claude.done'], { exact: false })).toBeNull();
    await press(signStrings.update);
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.sent).toEqual(['hello']);
  }, 60_000);

  it('it turned out too old only at Create (409): said, "Update it" stands under the model, and after it Create makes the Bot', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.oldCode = 'delegated_version_unsupported';
    w.version = '2.1.355';
    w.late = '2.1.220';
    await open(w);
    await pick();
    await press(strings['newBot.create']);
    // The window says it with "was not made"; its one button leads back to the form, where the update stands.
    expect(await screen.findByText(strings['runs.refused.tooOld'], { exact: false }, SLOW)).toBeInTheDocument();
    expect(w.bot).toBeNull();
    await press(words['failed.change']);
    await press(signStrings.update);
    await waitFor(() => expect(w.did).toEqual(['refused', 'update']), SLOW);
    await waitFor(() => expect(screen.queryByRole('button', { name: signStrings.update })).toBeNull(), SLOW);
    // The refusal ends with the update, not only with the next Create.
    expect(screen.queryByText(strings['runs.refused.tooOld'], { exact: false })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: strings['newBot.create'] })).toBeEnabled(), { timeout: 15_000 });
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual(['refused', 'update', `create:${R1}`]);
  }, 60_000);

  it('its version cannot be read: the refusal itself says it, and "Update it" does the same', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    w.version = undefined;
    await open(w, `c1~${R1}~ops`);
    await press(signStrings.update);
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual(['update']);
    expect(w.sent).toEqual(['hello']);
  }, 60_000);

  it('made ready for a chat in the same browser just before: the Bot still says "too old", and "Update it" updates', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    const job = plan.planJob({ target: computerTarget('c1'), realm: R1 }, 'claude');
    job.start(false, 'chat');
    await waitFor(() => expect(job.view()).toMatchObject({ at: 'done', old: true }), SLOW);
    await open(w, `c1~${R1}~ops`);
    await press(signStrings.update);
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual(['update']);
    expect(w.sent).toEqual(['hello']);
  }, 60_000);

  it('updated somewhere else since: it is said, one press sends the message again, and nothing goes by itself', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    w.version = '2.1.355';
    await open(w, `c1~${R1}~ops`);
    await screen.findByRole('textbox', { name: strings['say.label'] }, SLOW);
    await settle();
    expect(w.sent).toEqual([]);
    expect(screen.queryByText(tooOld)).toBeNull();
    expect(document.body.textContent).not.toContain('step_limit_unavailable');
    await press(strings['plan.again']);
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.sent).toEqual(['hello']);
    expect(w.did).toEqual([]);
  }, 60_000);

  it.each(['step_limit_unavailable', 'delegated_version_unsupported'])('updated since (%s), and the person writes something else: once the Bot has answered, the old message is only not answered, and nothing asks for an update', async (code) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.oldCode = code;
    w.version = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    w.version = '2.1.355';
    await open(w, `c1~${R1}~ops`);
    await write('and now?');
    expect(await screen.findByText('You said and now?', undefined, SLOW)).toBeInTheDocument();
    await settle();
    expect(screen.getByText('hello')).toBeInTheDocument();
    expect(screen.getByText(strings['log.plan.missed'].replace('{{name}}', strings['plan.claude']))).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(strings['log.kind.error']);
    expect(screen.queryByText(strings['log.claude.next.update'], { exact: false })).toBeNull();
    expect(w.sent).toEqual(['and now?']);
  }, 60_000);

  it('updated from outside while the page says that it is too old: the next read says it, the press types nothing', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.version = '2.1.220';
    w.bot = claudeBot;
    say(w, 'hello');
    await open(w, `c1~${R1}~ops`);
    await screen.findByText(tooOld, undefined, SLOW);
    w.version = '2.1.355';
    await press(signStrings.update);
    // The computer reads new at once: nothing is typed, and the message goes as after an update, once.
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    await settle();
    expect(w.did).toEqual([]);
    expect(w.sent).toEqual(['hello']);
  }, 60_000);
});

describe('nothing beside Claude\'s model stops the Bot', () => {
  it.each(['no provider', 'needs a key', 'not listed', 'list not read', 'list loading'] as const)('Hoody Free, which writes the titles: %s. Create works, sends it all the same, and Claude answers', async (free) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, free });
    await open(w);
    await pick();
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([`create:${R1}`]);
    expect(w.bot?.body).toMatchObject({ backend: 'acp', delegated_model: 'claude-opus-5-6', model: 'hoody-ai/hoody-free' });
  }, 60_000);

  it('Hoody Free refused by the computer at the create itself: made without it, by the same press', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, free: 'refused at create' });
    await open(w);
    await pick();
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([`create:${R1}`, `create:${R1}`]);
    // '' is the agent's own choice.
    expect(w.bot?.body).toMatchObject({ backend: 'acp', delegated_model: 'claude-opus-5-6', model: '' });
  }, 60_000);
});

describe('Claude\'s switch, pressed for the person', () => {
  it('the first press gets no answer: one more, then the Bot is made', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', put: 'lost' });
    await open(w);
    await pick();
    await press(strings['newBot.create']);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([`on:${R1}`, `on:${R1}`, `create:${R1}`]);
  }, 60_000);

  it('refused twice: one plain sentence, no Bot, and the form stays as it was typed', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', put: 'refused' });
    await open(w);
    const about = jobField();
    await userEvent.type(about, 'Read the build log.');
    await pick();
    const said = signStrings['why.switch'].replace('{{name}}', 'Claude');
    expect(await screen.findByText(said, undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([`on:${R1}`, `on:${R1}`]);
    // Create is a new press, so it tries once more, says the same, and makes nothing.
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.did).toHaveLength(4), SLOW);
    expect(await screen.findAllByText(said, undefined, SLOW)).toHaveLength(1);
    expect(w.bot).toBeNull();
    expect(about).toHaveValue('Read the build log.');
    chosen(OPUS);
    // Nothing of its switch or its interface is said.
    expect(screen.getByRole('dialog', { name: strings['newBot.title'] }).textContent).not.toMatch(/enable|turn(ed)? .{0,30}on\b|\/api\//i);
  }, 60_000);
});

describe('Gemini and ChatGPT beside Claude', () => {
  it('Google\'s program is not on the computer: a press on Google installs it and goes on to the sign-in, no key is asked for', async () => {
    boot({ realm: R1 });
    const w = world({ google: 'missing' });
    await open(w);
    await pick('Gemini');
    expect(await screen.findByRole('link', { name: new RegExp(signStrings['open.antigravity']) }, SLOW)).toHaveAttribute('href', GOOGLE_LINK);
    expect(w.did).toEqual(['install google', 'sign in google']);
    expect(screen.queryByLabelText(setupStrings['key.label'].replace('{{provider}}', 'Google Gemini'), { exact: false })).toBeNull();
  }, 60_000);

  it.each([['by account', { google: true }], ['Google\'s program not installed yet', { google: 'missing' as const }], ['an agent that can only take keys', { backend: false, gpt: 'key' as const }]])('nothing connected (%s): all three stand on top of the list, each to sign in, and Hoody Free is chosen', async (_n, has) => {
    boot({ realm: R1 });
    await open(world(has));
    await waitFor(() => chosen('Hoody Free'), SLOW);
    const all = await makers();
    expect(all).toHaveLength(4);
    for (const [i, name] of ['Claude', 'OpenAI', 'Google'].entries()) expect(all[i + 1]).toBe(`${name} ${pickWords['model.signIn']}`);
  }, 60_000);

  it('by key: the field opens in the connect window; connected, its models stand there and nothing is made before one is picked', async () => {
    boot({ realm: R1 });
    const w = world({});
    await open(w);
    await pick('Gemini');
    const field = await screen.findByLabelText(setupStrings['key.label'].replace('{{provider}}', 'Google Gemini'), { exact: false }, SLOW);
    expect(await connectWindow('Gemini')).toContainElement(field);
    expect(mains()).toEqual([setupStrings['key.save']]);
    expect(under(strings['newbot.connectFirst'])).toBeInTheDocument();
    expect(w.did).toEqual([]);
    await userEvent.type(field, ['made', 'up', 'key'].join('-'));
    await press(setupStrings['key.save']);
    expect(await screen.findByText(pickStrings['row.pickKey'].replace('{{name}}', 'Gemini'), undefined, SLOW)).toBeInTheDocument();
    await atModels();
    await canPick('Gemini Made Up');
    await press(strings['newbot.pickModel'].replace('{{name}}', 'Gemini'));
    expect(w.did).toEqual(['key:google']);
    await pick('Gemini Made Up');
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.did).toEqual(['key:google', `create:${R1}`]), SLOW);
    expect(w.bot?.body).toMatchObject({ model: 'google/gemini-made-up' });
    expect(w.bot?.body).not.toHaveProperty('backend');
  }, 60_000);

  it.each(['Gemini Made Up', 'Gemini Made Up lite'])('"%s" picked by its name, a look at a computer without Google, and back: it is still the picked one', async (name) => {
    boot({ realm: R1 });
    const w = world({});
    w.connected.add('google');
    await open(w, null, [atlas, borealis]);
    await pick(name);
    w.connected.delete('google');
    await to('borealis');
    // The look alone opens no window: one button says what is missing there.
    await screen.findByRole('button', { name: 'Connect Gemini' }, SLOW);
    expect(screen.queryByRole('dialog', { name: 'Connect Gemini' })).toBeNull();
    chosen(name);
    w.connected.add('google');
    await to('atlas');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Connect Gemini' })).toBeNull(), SLOW);
    chosen(name);
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.did).toEqual([`create:${R1}`]), SLOW);
    expect(w.bot?.body).toMatchObject({ model: name === 'Gemini Made Up' ? 'google/gemini-made-up' : 'google/gemini-made-up-lite' });
  }, 60_000);

  it('a model picked by its name, then a computer without its provider: connected there by the key, the Create that waited makes the Bot on it', async () => {
    boot({ realm: R1 });
    const w = world({});
    w.connected.add('google');
    await open(w, null, [atlas, borealis]);
    await pick('Gemini Made Up');
    w.connected.delete('google');
    await to('borealis');
    // Create opens the window, and closing it takes the Create back; the picked model stays, it stood there before.
    await press(strings['newbot.whenConnected']);
    await userEvent.click(within(await connectWindow('Gemini')).getByRole('button', { name: 'Close' }));
    await noConnectWindow();
    chosen('Gemini Made Up');
    await press(strings['newbot.whenConnected']);
    const field = await googleKey();
    expect(w.did).toEqual([]);
    await userEvent.type(field, ['made', 'up', 'key'].join('-'));
    await press(setupStrings['key.save']);
    await waitFor(() => expect(w.did).toEqual(['key:google', `create:${R1}`]), SLOW);
    expect(w.bot?.body).toMatchObject({ model: 'google/gemini-made-up' });
  }, 60_000);

  it('a model picked by its name that the key saved here cannot use: none takes its place, and the Create that waited makes nothing and ends', async () => {
    boot({ realm: R1 });
    const w = world({});
    w.connected.add('google');
    await open(w, null, [atlas, borealis]);
    await pick('Gemini Made Up');
    // The other computer has no key of Google yet, and the one saved there cannot use this model.
    w.connected.delete('google');
    w.unusable.add('google/gemini-made-up');
    await to('borealis');
    await press(strings['newbot.whenConnected']);
    const field = await googleKey();
    await userEvent.type(field, ['made', 'up', 'key'].join('-'));
    await press(setupStrings['key.save']);
    await waitFor(() => expect(w.did).toEqual(['key:google']), SLOW);
    await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
    expect(modelField()).not.toHaveTextContent('Gemini Made Up lite');
    expect(w.did).toEqual(['key:google']);
    // Nothing waits any more: usable again a moment later, the Bot is still made only by a press.
    await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
    expect(w.did).toEqual(['key:google']);
    await pick('Gemini Made Up lite');
    expect(w.did, 'the pick alone makes nothing').toEqual(['key:google']);
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.did).toEqual(['key:google', `create:${R1}`]), SLOW);
    expect(w.bot?.body).toMatchObject({ model: 'google/gemini-made-up-lite' });
  }, 60_000);

  it('a key saved: the window stays while its models are read, then it is gone and the keyboard is at the models', async () => {
    boot({ realm: R1 });
    const w = world({});
    await open(w);
    await pick('Gemini');
    await userEvent.type(await googleKey(), ['made', 'up', 'key'].join('-'));
    let read: () => void = () => undefined;
    w.modelsWait = new Promise<void>((r) => { read = r; });
    await press(setupStrings['key.save']);
    await screen.findByText(pickStrings['row.reading'], undefined, SLOW);
    expect(await connectWindow('Gemini')).toBeInTheDocument();
    w.modelsWait = null;
    read();
    await screen.findByText(pickStrings['row.pickKey'].replace('{{name}}', 'Gemini'), undefined, SLOW);
    await noConnectWindow();
    await atModels();
  }, 60_000);

  it('ChatGPT signed in: the window is gone and the keyboard is at the models', async () => {
    boot({ realm: R1 });
    const w = world({});
    await open(w);
    await pick('ChatGPT');
    await screen.findByText(setupStrings['gpt.waiting'], { exact: false }, SLOW);
    w.job = 'complete';
    await screen.findByText(pickStrings['row.pick'].replace('{{name}}', 'ChatGPT'), undefined, SLOW);
    await noConnectWindow();
    await atModels();
  }, 60_000);

  it('ChatGPT: its code and its page stand in the connect window; signed in, its models stand there by name', async () => {
    boot({ realm: R1 });
    const w = world({});
    await open(w);
    await pick('ChatGPT');
    expect(await screen.findByText(setupStrings['gpt.waiting'], { exact: false }, SLOW)).toBeInTheDocument();
    expect(mains()).toEqual([setupStrings['gpt.open']]);
    w.job = 'complete';
    expect(await screen.findByText(pickStrings['row.pick'].replace('{{name}}', 'ChatGPT'), undefined, SLOW)).toBeInTheDocument();
    await canPick('GPT Made Up');
    expect(mains()).toEqual([]);
    await press(strings['newbot.pickModel'].replace('{{name}}', 'ChatGPT'));
    expect(w.did).toEqual(['chatgpt']);
    await pick('GPT Made Up mini');
    expect(mains()).toEqual([strings['newBot.create']]);
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.did).toEqual(['chatgpt', `create:${R1}`]), SLOW);
    expect(w.bot?.body).toMatchObject({ model: 'openai/gpt-made-up-mini' });
  }, 60_000);
});

describe('what its helpers run on: one checkbox under the model, on by default', () => {
  it.each([['today\'s agent: nothing is sent for them', { workers_follow_bot: true }], ['an older agent, which would run them on a model of its own: they get the Bot\'s', {}]])('%s', async (_n, follows) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.follows = follows;
    await open(w);
    await pick(OPUS);
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.did.some((d) => d.startsWith('create:'))).toBe(true), SLOW);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(w.did.filter((d) => d.startsWith('save:'))).toEqual('workers_follow_bot' in follows ? [] : [`save:${JSON.stringify({ worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-opus-5-6' })}`]);
  }, 60_000);

  const HELPERS = /^(worker_|allowed_worker_|routing)/;
  const helperFields = (w: ReturnType<typeof world>) => Object.fromEntries(Object.entries(w.bot?.body ?? {}).filter(([k]) => HELPERS.test(k)));
  /** It stands under "More". */
  const follow = async (model: string) => {
    await openMore();
    return screen.findByRole('checkbox', { name: new RegExp(`^${strings['helpers.follow'].replace('{{model}}', model)}`) }, SLOW);
  };
  /** Their closed field, once it stands there. */
  const theirs = async () => {
    await waitFor(() => expect(queryModelField(strings['helpers.which'])).not.toBeNull(), SLOW);
    return queryModelField(strings['helpers.which'])!;
  };
  const pickTheirs = async (name: string) => {
    await userEvent.click(await theirs());
    const list = await screen.findByRole('dialog', { name: strings['helpers.which'] }, SLOW);
    await userEvent.click(await within(list).findByRole('option', { name: new RegExp(`^${shown(name)}`) }, SLOW));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['helpers.which'] })).toBeNull());
  };
  /** Claude, OpenAI or Google on top of their list, not connected yet: its sign-in or key opens in a window of its own. */
  const connectTheirs = async (name: string) => {
    await userEvent.click(await theirs());
    const list = await screen.findByRole('dialog', { name: strings['helpers.which'] }, SLOW);
    await userEvent.click(await within(list).findByRole('button', { name: `${name} ${pickWords['model.signIn']}` }, SLOW));
  };

  it.each([
    ['Hoody Free', null, 'hoody-ai/hoody-free'],
    [OPUS, OPUS, 'hoody-ai/hoody-free'],
    ['Gemini Made Up', 'Gemini Made Up', 'google/gemini-made-up'],
  ])('%s: named after the model just chosen, checked, and nothing about helpers is sent', async (name, row, model) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.connected.add('google');
    await open(w);
    if (row !== null) await pick(row);
    expect(await follow(name)).toBeChecked();
    expect(screen.getByText(strings['helpers.followHelp'])).toBeInTheDocument();
    expect(queryModelField(strings['helpers.which'])).toBeNull();
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.bot).not.toBeNull(), SLOW);
    expect(w.bot?.body).toMatchObject({ model });
    expect(helperFields(w)).toEqual({});
  }, 60_000);

  it('Claude with other helpers: the same list once more, on Hoody Free, and what is sent is that model alone', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    await open(w);
    await pick();
    await userEvent.click(await follow(OPUS));
    expect(await theirs()).toHaveTextContent('Hoody Free');
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.bot).not.toBeNull(), SLOW);
    expect(w.bot?.body).toMatchObject({ backend: 'acp', delegated_model: 'claude-opus-5-6' });
    expect(helperFields(w)).toEqual({ worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'hoody-ai/hoody-free' });
  }, 60_000);

  it('Hoody Free with helpers on Claude, not signed in: their list leads to the sign-in; they stay on Hoody Free until a model is picked for them', async () => {
    boot({ realm: R1 });
    const w = world({ on: { [R1]: true } });
    await open(w);
    await userEvent.click(await follow('Hoody Free'));
    await connectTheirs('Claude');
    await screen.findByRole('link', { name: new RegExp(signStrings['open.claude']) }, SLOW);
    expect(w.bot).toBeNull();
    await paste();
    // Connected: the window is gone, nothing was chosen by itself.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Connect Claude' })).toBeNull(), SLOW);
    expect(await theirs()).toHaveTextContent('Hoody Free');
    await pickTheirs(OPUS);
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.bot).not.toBeNull(), SLOW);
    expect(w.did).toEqual(['sign in', 'code', `create:${R1}`]);
    expect(w.bot?.body).toMatchObject({ model: 'hoody-ai/hoody-free' });
    expect(w.bot?.body).not.toHaveProperty('backend');
    expect(helperFields(w)).toEqual({ worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-opus-5-6' });
  }, 60_000);

  it('helpers: Google connected from their list, and Hoody Free stays theirs: nothing is changed by itself, and Create makes the Bot', async () => {
    boot({ realm: R1 });
    const w = world({});
    await open(w);
    await userEvent.click(await follow('Hoody Free'));
    await connectTheirs('Google');
    await userEvent.type(await googleKey(), ['made', 'up', 'key'].join('-'));
    await press(setupStrings['key.save']);
    // The window says that it is connected, and one press leads back.
    await press(chooserStrings['setup.chooseModel']);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Connect Gemini' })).toBeNull(), SLOW);
    expect(await theirs()).toHaveTextContent('Hoody Free');
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.did).toEqual(['key:google', `create:${R1}`]), SLOW);
    expect(helperFields(w)).toEqual({ worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'hoody-ai/hoody-free' });
  }, 60_000);

  it('unchecked and checked again: nothing about helpers is sent', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    await open(w);
    await userEvent.click(await follow('Hoody Free'));
    await pickTheirs('Claude Sonnet 5.6');
    await userEvent.click(await follow('Hoody Free'));
    await press(strings['newBot.create']);
    await waitFor(() => expect(w.bot).not.toBeNull(), SLOW);
    expect(helperFields(w)).toEqual({});
  }, 60_000);
});

describe('a Bot that was made before and cannot answer', () => {
  it.each([['with the agent\'s code', true], ['with its text alone', false]])('the owner\'s "hELLO" (%s): no red box, one press, and the message goes again', async (_n, code) => {
    boot({ realm: R1 });
    const w = world({ login: 'in' });
    w.code = code;
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    w.log = [];
    await open(w, `c1~${R1}~ops`);
    await write('hELLO');
    await press(signStrings['ready.claude']);
    await press(strings['plan.again']);
    expect(await screen.findByText('You said hELLO', undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([`on:${R1}`]);
    // Neither the agent's sentence nor an address of its interface is on the page outside the folded details.
    const shown = document.body.cloneNode(true) as HTMLElement;
    shown.querySelectorAll('[hidden]').forEach((el) => el.remove());
    expect(shown.textContent).toContain('hELLO');
    expect(shown.textContent).not.toContain('/api/v1/agent');
    expect(shown.textContent).not.toContain('not turned on');
  }, 60_000);

  it('the plan at its limit: until when, and a switch to Hoody Free that says it stays; one press, one question, and the message waits in the box', async () => {
    boot({ realm: R1 });
    const end = Math.floor(Date.now() / 1000) + 3600;
    const w = world({ login: 'in', on: { [R1]: true }, limit: `|${end}` });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    const [before, after] = strings['plan.limit.until'].replace('{{name}}', 'Claude').split('{{time}}') as [string, string];
    const said = await screen.findByText((text) => text.startsWith(before) && text.endsWith(after), undefined, SLOW);
    expect(said.textContent).toMatch(/\d{1,2}:\d{2}/);
    expect(document.body.textContent).not.toContain('usage limit reached|');
    expect(screen.getByText(strings['plan.limit.goes'])).toBeInTheDocument();
    // Nothing switches back when the limit ends, so the button names no end, and says on keyboard focus and hover how to go back.
    // The words were typed: React Aria opens a tip on hover only once the pointer is the input in use again.
    await userEvent.click(said);
    await userEvent.hover(screen.getByRole('button', { name: strings['plan.limit.free'] }));
    expect(await screen.findByRole('tooltip', undefined, SLOW)).toHaveTextContent(strings['plan.limit.stays']);
    expect(screen.queryByRole('button', { name: /until|for now/ })).toBeNull();
    await press(strings['plan.limit.free']);
    const ask = await screen.findByRole('alertdialog', { name: strings['conv.reset.title'].replace('{{name}}', 'ops') }, SLOW);
    expect(w.did).toEqual([`save:${JSON.stringify({ model: 'hoody-ai/hoody-free', backend: 'llm' })}`]);
    await userEvent.click(within(ask).getByRole('button', { name: strings['conv.reset'] }));
    await waitFor(() => expect(w.did).toHaveLength(2), SLOW);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    const box = await screen.findByRole('textbox', { name: strings['say.label'] }, SLOW);
    expect(box).toHaveValue('hello');
    await userEvent.type(box, '{Enter}');
    expect(await screen.findByText('Hoody Free heard hello', undefined, SLOW)).toBeInTheDocument();
  }, 60_000);

  it('at its limit, with no time said: no time is made up, and the message can go again', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, limit: ', resets 3pm' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    expect(await screen.findByText(strings['plan.limit.now'].replace('{{name}}', 'Claude'), undefined, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['plan.limit.free'] })).toBeInTheDocument();
    // The turn may have done something before it met the limit: said with the entry that sends it again.
    const again = await moreAtLimit();
    expect(again).toBeEnabled();
    expect(within(again).getByText(strings['log.claude.done'])).toBeInTheDocument();
    expect(w.did).toEqual([]);
  }, 60_000);

  it('at its limit, and the details of the message\'s files cannot be read: that is said, nothing sends the words without them, and they go back into the box', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, limit: ', resets 3pm' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    const at = new Date().toISOString();
    w.log.push({ seq: 1, role: 'user', text: 'Process the attached invoice', at, files: [{ made: 'up' }] });
    w.log.push({ seq: 2, role: 'system', kind: 'error', at, error_code: 'rate_limit', text: '[error] The Bot\'s turn stopped on an error (Claude AI usage limit reached, resets 3pm)' });
    await open(w, `c1~${R1}~ops`);
    const fill = await moreAtLimit(strings['plan.fill']);
    expect(screen.getByText(strings['files.unreadable'])).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: new RegExp(`^${strings['action.tryAgain']}`) })).toBeNull();
    await userEvent.click(fill);
    await waitFor(() => expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveValue('Process the attached invoice'), SLOW);
    expect(w.sent).toEqual([]);
  }, 60_000);

  it.each([
    ['somebody in Telegram', { via: 'telegram', who: 'Ana' }, false],
    ['a key', { via: 'openai', who: 'key:shop' }, false],
    ['somebody in Telegram, after the owner', { via: 'telegram', who: 'Ana' }, true],
  ])('at its limit, and the last message came from %s: nothing sends it in the owner\'s name, and the switch puts only the owner\'s own words in the box', async (_n, sender, after) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, limit: ', resets 3pm' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    const at = new Date().toISOString();
    if (after) w.log.push({ seq: 1, role: 'user', text: 'written by the owner', at });
    w.log.push({ seq: 2, role: 'user', text: 'written elsewhere', at, sender });
    w.log.push({ seq: 3, role: 'system', kind: 'error', at, error_code: 'rate_limit', text: '[error] The Bot\'s turn stopped on an error (Claude AI usage limit reached, resets 3pm)' });
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText(strings['plan.foreign'], undefined, SLOW)).toBeInTheDocument();
    // No way to send it, so no "..." either.
    expect(within(document.querySelector<HTMLElement>('[data-state-note]')!).queryByRole('button', { name: strings['bot.more'] })).toBeNull();
    for (const name of [strings['action.tryAgain'], strings['plan.again'], strings['plan.fill']]) expect(screen.queryByRole('button', { name })).toBeNull();
    // Its sender sends it again, so the warning stands here too.
    expect(screen.getByText(strings['log.claude.done'])).toBeInTheDocument();
    await press(strings['plan.limit.free']);
    const ask = await screen.findByRole('alertdialog', { name: strings['conv.reset.title'].replace('{{name}}', 'ops') }, SLOW);
    await userEvent.click(within(ask).getByRole('button', { name: strings['conv.reset'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(await screen.findByRole('textbox', { name: strings['say.label'] }, SLOW)).toHaveValue(after ? 'written by the owner' : '');
    expect(w.sent).toEqual([]);
  }, 60_000);

  it('the sign-in done, and the last message came from Telegram: the model is ready, and its sender has to send it again', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    const at = new Date().toISOString();
    w.log.push({ seq: 1, role: 'user', text: 'written elsewhere', at, sender: { via: 'telegram', who: 'Ana' } });
    w.log.push({ seq: 2, role: 'system', kind: 'error', at, error_code: 'delegated_not_enabled', text: '[error] The Bot\'s turn stopped on an error (Claude Code is not turned on)' });
    await open(w, `c1~${R1}~ops`);
    await press(signStrings['ready.claude']);
    expect(await screen.findByText(strings['plan.foreign'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.getByText(strings['plan.ready'].replace('{{model}}', OPUS))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['plan.again'] })).toBeNull();
    expect(w.sent).toEqual([]);
  }, 60_000);

  it('at its limit, with a new message begun in the box: the unanswered one joins it below, and nothing written is replaced', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, limit: ', resets 3pm' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    await screen.findByRole('button', { name: strings['plan.limit.free'] }, SLOW);
    const box = () => screen.getByRole('textbox', { name: strings['say.label'] });
    fireEvent.change(box(), { target: { value: 'And one more thing' } });
    await press(strings['plan.limit.free']);
    await waitFor(() => expect(box()).toHaveValue('And one more thing\n\nhello'), SLOW);
  }, 60_000);

  it('at its limit, while the switch to Hoody Free is on its way: the message cannot be sent again beside it, or it would go twice', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, limit: ', resets 3pm' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    let answer = () => undefined as void;
    w.patch = new Promise<void>((r) => { answer = () => r(); });
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    // The switch has not answered yet.
    await press(strings['plan.limit.free']);
    expect(await moreAtLimit()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    answer();
    await waitFor(() => expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveValue('hello'), SLOW);
    expect(w.log.filter((r) => r.role === 'user')).toHaveLength(1);
  }, 60_000);

  it('at its limit, sent again while the browser is offline: it did not go, so the card and its button stay', async () => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, limit: ', resets 3pm' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    await screen.findByRole('button', { name: strings['plan.limit.free'] }, SLOW);
    const box =screen.getByRole('textbox', { name: strings['say.label'] });
    fireEvent.change(box, { target: { value: 'And one more thing' } });
    const online = (on: boolean) => act(async () => {
      Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
      window.dispatchEvent(new Event(on ? 'online' : 'offline'));
    });
    const said = () => w.log.filter((r) => r.role === 'user').length;
    try {
      await online(false);
      await againAtLimit();
      expect(said()).toBe(1);
      expect(await screen.findByRole('button', { name: strings['plan.limit.free'] }, SLOW)).toBeInTheDocument();
      expect(box).toHaveValue('And one more thing');
    } finally {
      await online(true);
    }
    // Back online the same press sends it, and what is written stays.
    await againAtLimit();
    await waitFor(() => expect(said()).toBe(2), SLOW);
    expect(box).toHaveValue('And one more thing');
  }, 60_000);

  it.each([['its limit', 'rate_limit'], ['its sign-in', 'auth']])('an ordinary model failed on %s, and Claude was chosen since: Claude is not blamed, the row keeps its own cause', async (_n, code) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    // The conversation still runs the ordinary model: the saved choice counts from the next one.
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'openai/gpt-made-up', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    w.session = { session_id: 'sess-1', session_model: 'openai/gpt-made-up' };
    const at = '2026-12-20T10:00:00Z';
    w.log = [
      { seq: 1, role: 'user', text: 'hello', at, session_id: 'sess-1' },
      { seq: 2, role: 'system', kind: 'error', at, error_code: code, text: "[error] The Bot's turn stopped on an error (made up).", session_id: 'sess-1' },
    ];
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText(strings[code === 'auth' ? 'log.cause.auth' : 'log.cause.rate_limit'], undefined, SLOW)).toBeInTheDocument();
    // The computer has answered about Claude by then.
    await waitFor(() => expect(calls.some((c) => c.url.includes('/acp/agents'))).toBe(true), SLOW);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(screen.getByText(strings[code === 'auth' ? 'log.cause.auth' : 'log.cause.rate_limit'])).toBeInTheDocument();
    expect(screen.queryByText(strings['plan.limit.now'].replace('{{name}}', 'Claude'))).toBeNull();
    expect(screen.queryByRole('button', { name: strings['plan.limit.free'] })).toBeNull();
    expect(screen.queryByRole('button', { name: signStrings['sign.claude'] })).toBeNull();
  }, 60_000);

  // The row as the agent writes it for a Bot on a model that it no longer offers.
  const GONE = { role: 'system', kind: 'error', fail_kind: 'model', error_code: 'model_unavailable', text: "[error] The Bot's turn stopped on an error (Hoody no longer offers opencode/big-pickle, because OpenCode's free models work only in OpenCode's own app), so what you asked was not carried out; anything it did earlier in this turn may have gone through: check before repeating it. Choose another model in the Hub, in the Bot's settings under Model, and restart the conversation (PATCH /api/v1/agent/bots/ops, then POST /api/v1/agent/bots/ops/reset, since a new model runs from the Bot's next session), then send it again." };
  it.each([['its own model', null, 'log.cause.model'], ['Claude Code', 'acp', 'log.stopped']] as const)('a Bot on a model that is gone, running on %s: what the chat says of the agent\'s own row', async (_n, backend, said) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'opencode/big-pickle', backend: backend ?? 'llm', ...(backend ? { delegated_model: 'claude-opus-5-6' } : {}) } };
    w.session = { session_id: 'sess-1', ...(backend ? { session_backend: backend } : { session_model: 'opencode/big-pickle' }) };
    const at = '2026-12-20T10:00:00Z';
    w.log = [{ seq: 1, role: 'user', text: 'hello', at, session_id: 'sess-1' }, { seq: 2, at, session_id: 'sess-1', ...GONE }];
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText(strings[said], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings[said === 'log.stopped' ? 'log.cause.model' : 'log.stopped'])).toBeNull();
  }, 60_000);

  it('signed out: known before anything is written, the sign-in stands in the chat; opening it changed nothing', async () => {
    boot({ realm: R1 });
    const w = world({ on: { [R1]: true } });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    await open(w, `c1~${R1}~ops`);
    expect(await screen.findByText(signStrings['needs.claude'], undefined, SLOW)).toBeInTheDocument();
    expect(w.did).toEqual([]);
    await press(signStrings['sign.claude']);
    await paste();
    await noConnectWindow();
    expect(screen.queryByText(signStrings['needs.claude'])).toBeNull();
    // The button that opened the window is gone; the keyboard stays in the chat.
    await waitFor(() => expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveFocus(), SLOW);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    // Its header names the model that answers, never the one that writes titles.
    expect(document.body.textContent).not.toContain('Hoody Free');
    expect(document.body.textContent).toContain(OPUS);
  }, 60_000);

  it.each([['the computer says signed out', false], ['the computer still reads signed in', true]])('signed in once on this page, and the sign-in ends later (%s): the next failed message offers a sign-in, never "is ready"', async (_n, ended) => {
    boot({ realm: R1 });
    const w = world({ login: 'in' });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    await press(signStrings['ready.claude']);
    await press(strings['plan.again']);
    await screen.findByText('You said hello', undefined, SLOW);
    if (ended) w.ended = true;
    else w.login = 'out';
    await write('more');
    expect(await screen.findByRole('button', { name: signStrings['sign.claude'] }, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings['plan.ready'].replace('{{model}}', OPUS))).toBeNull();
    expect(screen.queryByText(signStrings['done.claude'])).toBeNull();
  }, 60_000);

  it.each([['it did', true], ['it did not', false]])('signed in anew, and Claude\'s program says it in words nobody here knows (%s): never "Signed in"; the message sent again finds out', async (_n, worked) => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true } });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    w.ended = true;
    w.says = 'All set, you may close this window.';
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    await press(signStrings['sign.claude']);
    await paste();
    const unsure = signStrings['why.unsure'].replace('{{name}}', 'Claude');
    expect(await screen.findByText(unsure, undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(signStrings['done.claude'])).toBeNull();
    expect(screen.queryByText(signStrings['needs.claude'])).toBeNull();
    expect(screen.getByRole('button', { name: signStrings.newLink })).toBeInTheDocument();
    // Nobody can tell whether it worked, so the window stays; closed, the page has the way on.
    await userEvent.click(within(await connectWindow('Claude')).getByRole('button', { name: 'Close' }));
    await noConnectWindow();
    if (worked) w.ended = false;
    await press(strings['plan.again']);
    if (worked) {
      expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: signStrings.newLink })).toBeNull();
    } else {
      // It failed on the sign-in once more: now it is known, and the sign-in is offered as at first.
      expect(await screen.findByRole('button', { name: signStrings['sign.claude'] }, SLOW)).toBeInTheDocument();
    }
    expect(screen.queryByText(unsure)).toBeNull();
  }, 60_000);
});

describe('signed in here, and the next reads of the computer do not know of it yet', () => {
  const claudeBot = () => ({ realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'acp', delegated_model: 'claude-opus-5-6' } });
  /** Every word of a sign-in that the page shows after the sign-in was done here. `reads` of the answers after it still say signed out. */
  const watch = (w: ReturnType<typeof world>, reads: number) => {
    const seen = new Set<string>();
    const r = { seen, done: false, left: reads, end: () => undefined as void };
    const look = () => {
      if (!r.done) return;
      const text = document.body.textContent ?? '';
      for (const word of [signStrings['needs.claude'], signStrings['sign.claude'], signStrings['work.link'], signStrings['code.claude'], pickStrings['row.signClaude'], strings['newbot.signFirst']]) if (text.includes(word)) seen.add(word);
    };
    const eyes = new MutationObserver(look);
    eyes.observe(document.body, { subtree: true, childList: true, characterData: true });
    const off = plan.onPlanReady(() => { r.done = true; });
    w.lags = () => r.done && r.left-- > 0;
    r.end = () => { eyes.disconnect(); off(); };
    return r;
  };

  it('a Bot\'s chat: the sign-in does not come back, and the next message is answered', async () => {
    boot({ realm: R1 });
    const w = world({ on: { [R1]: true } });
    w.bot = claudeBot();
    const after = watch(w, 3);
    await open(w, `c1~${R1}~ops`);
    await press(signStrings['sign.claude']);
    await paste();
    await waitFor(() => expect(after.done).toBe(true), SLOW);
    // Read again as a page does when the person comes back to it.
    for (let i = 0; i < 3; i++) {
      await act(async () => { await queryClient.invalidateQueries(); });
      await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    }
    expect(after.left).toBeLessThan(3);
    await write('hello');
    expect(await screen.findByText('You said hello', undefined, SLOW)).toBeInTheDocument();
    after.end();
    expect([...after.seen]).toEqual([]);
  }, 60_000);

  it('a Bot\'s Settings, on Claude and signed out: the sign-in under its row is done once, and its row never asks for it again', async () => {
    await import('./parts/SettingsDrawer');
    boot({ realm: R1 });
    const w = world({ on: { [R1]: true } });
    w.bot = claudeBot();
    const after = watch(w, 3);
    await open(w, `c1~${R1}~ops`, [atlas], '/bots?settings=model');
    const drawer = await screen.findByRole('dialog', undefined, SLOW);
    await userEvent.click(await within(drawer).findByRole('button', { name: signStrings['sign.claude'] }, SLOW));
    await userEvent.click(await within(await connectWindow('Claude')).findByLabelText(signStrings['code.claude'], undefined, SLOW));
    await userEvent.paste(CODE);
    await waitFor(() => expect(after.done).toBe(true), SLOW);
    // The computer is read again by itself until it knows.
    await waitFor(() => expect(after.left).toBeLessThan(0), { timeout: 15_000 });
    await waitFor(() => expect(fieldNamed(strings['model.title'])).toHaveTextContent(shown(OPUS)), SLOW);
    after.end();
    expect([...after.seen]).toEqual([]);
    expect(w.did.filter((d) => d === 'sign in')).toHaveLength(1);
  }, 60_000);

  it('a Bot on Hoody Free, "Claude" pressed in its Settings: from the code to its models, nothing goes back to the sign-in', async () => {
    await import('./parts/SettingsDrawer');
    boot({ realm: R1 });
    const w = world({ on: { [R1]: true } });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model: 'hoody-ai/hoody-free', backend: 'llm' } };
    const after = watch(w, 3);
    await open(w, `c1~${R1}~ops`, [atlas], '/bots?settings=model');
    await screen.findByRole('dialog', undefined, SLOW);
    const title = strings['model.title'];
    await waitFor(() => expect(queryModelField(title)).not.toBeNull(), SLOW);
    await userEvent.click(await within(await openList(title)).findByRole('button', { name: `Claude ${pickWords['model.signIn']}` }, SLOW));
    await userEvent.click(await screen.findByLabelText(signStrings['code.claude'], undefined, SLOW));
    await userEvent.paste(CODE);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Connect Claude' })).toBeNull(), SLOW);
    expect(await within(await openList(title)).findByRole('option', { name: new RegExp(`^${shown(OPUS)}`) }, SLOW)).toBeInTheDocument();
    after.end();
    expect([...after.seen]).toEqual([]);
    // Its models are there to pick from; the Bot keeps the one it has until then.
    expect(w.did.some((d) => d.startsWith('save:'))).toBe(false);
  }, 60_000);
});

describe('the plan at its limit: what goes wrong on the way', () => {
  const limited = async (model = 'hoody-ai/hoody-free') => {
    boot({ realm: R1 });
    const w = world({ login: 'in', on: { [R1]: true }, limit: `|${Math.floor(Date.now() / 1000) + 3600}` });
    w.bot = { realm: R1, body: { id: 'ops', name: 'ops', model, backend: 'acp', delegated_model: 'claude-opus-5-6' } };
    await open(w, `c1~${R1}~ops`);
    await write('hello');
    await screen.findByRole('button', { name: strings['plan.limit.free'] }, SLOW);
    return w;
  };
  const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 800)); });
  const restart = (name: string) => ({ name: strings['conv.reset.title'].replace('{{name}}', name) });

  it('Hoody Free pressed, and another Bot opened before the answer: that Bot is not asked to restart', async () => {
    const w = await limited();
    let answer = () => undefined as void;
    w.patch = new Promise<void>((r) => { answer = () => r(); });
    await press(strings['plan.limit.free']);
    await waitFor(() => expect(w.did).toHaveLength(1), SLOW);
    act(() => goTo(`c1~${R1}~shop`));
    await screen.findByRole('heading', { name: 'shop' }, SLOW);
    answer();
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 60_000);

  it('Hoody Free pressed, another tab of the Bot opened and Messages again before the answer: the message cannot go beside the switch, and the switch is not pressed twice', async () => {
    const w = await limited();
    let answer = () => undefined as void;
    w.patch = new Promise<void>((r) => { answer = () => r(); });
    await press(strings['plan.limit.free']);
    await waitFor(() => expect(w.did).toHaveLength(1), SLOW);
    await userEvent.click(screen.getByRole('tab', { name: strings['tab.link'] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['plan.limit.free'] })).toBeNull(), SLOW);
    await userEvent.click(screen.getByRole('tab', { name: strings['tab.activity'] }));
    expect(await moreAtLimit()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    // It says why, so it stays reachable: a press does nothing.
    await press(strings['plan.limit.free']);
    expect(w.did).toHaveLength(1);
    answer();
    await screen.findByRole('alertdialog', restart('ops'), SLOW);
    expect(box()).toHaveValue('hello');
    expect(w.did).toHaveLength(1);
    expect(w.log.filter((r) => r.role === 'user')).toHaveLength(1);
  }, 60_000);

  it('Hoody Free pressed, and the answer is lost: it may have been saved, never "not changed"; Check again only reads, and then the restart is asked for', async () => {
    const w = await limited();
    w.patch = 'lost';
    await press(strings['plan.limit.free']);
    expect(await screen.findByText(strings['settings.maybe'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(strings['plan.limit.notSaved'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['plan.limit.free'] })).toBeNull();
    w.patch = null;
    await press(kitStrings['outcome.pending.check']);
    await screen.findByRole('alertdialog', restart('ops'), SLOW);
    expect(box()).toHaveValue('hello');
    expect(w.did).toHaveLength(1);
  }, 60_000);

  it('Hoody Free pressed on a Bot with another model for its titles, and the answer is lost: Check again finds the save that arrived', async () => {
    const w = await limited('openai/gpt-made-up');
    w.patch = 'lost';
    await press(strings['plan.limit.free']);
    expect(await screen.findByText(strings['settings.maybe'], undefined, SLOW)).toBeInTheDocument();
    w.patch = null;
    await press(kitStrings['outcome.pending.check']);
    await screen.findByRole('alertdialog', restart('ops'), SLOW);
    expect(w.did).toHaveLength(1);
  }, 60_000);

  it('Hoody Free pressed, the answer is lost, and another save chose a paid model since: Check again never takes that for Hoody Free, and no restart is asked for', async () => {
    const w = await limited();
    w.patch = 'lost';
    await press(strings['plan.limit.free']);
    expect(await screen.findByText(strings['settings.maybe'], undefined, SLOW)).toBeInTheDocument();
    w.bot!.body.model = 'openai/gpt-made-up';
    w.patch = null;
    await press(kitStrings['outcome.pending.check']);
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(w.did).toHaveLength(1);
  }, 60_000);

  it('Hoody Free pressed, and the save never arrived: Check again cannot tell, so it can be let go of and pressed again', async () => {
    const w = await limited();
    w.still = w.view();
    w.patch = 'lost';
    await press(strings['plan.limit.free']);
    expect(await screen.findByText(strings['settings.maybe'], undefined, SLOW)).toBeInTheDocument();
    w.patch = null;
    await press(kitStrings['outcome.pending.check']);
    await settle();
    expect(screen.getByText(strings['settings.maybe'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['plan.limit.free'] })).toBeNull();
    await press(kitStrings['held.dismiss']);
    await press(kitStrings['held.dismissGo']);
    await waitFor(() => expect(screen.queryByText(strings['settings.maybe'])).toBeNull(), SLOW);
    await press(strings['plan.limit.free']);
    await screen.findByRole('alertdialog', restart('ops'), SLOW);
    expect(w.did).toHaveLength(2);
  }, 60_000);

  /** Saves the Bot's instructions as Settings does, and the answer is lost; no read can tell what became of it. */
  const settingsSaveLost = async (w: ReturnType<typeof world>) => {
    const other = renderHook(() => useSaveSettings({ botKey: `c1~${R1}~ops`, uid: 'u-1', revision: 1 }), { wrapper: CoreQueryProvider });
    w.patch = 'lost';
    await act(async () => { await other.result.current.run({ patch: { instructions: 'Be kind.' }, uid: 'u-1', revision: 1 }); });
    await settle();
    w.patch = null;
    expect(other.result.current.held()).toHaveLength(1);
    return other;
  };
  const freeButton = () => screen.getByRole('button', { name: strings['plan.limit.free'] });

  it('another save of Settings without an answer: a press sends nothing and claims nothing, that save stays, and once it is let go of in Settings the switch goes', async () => {
    const w = await limited();
    const other = await settingsSaveLost(w);
    await userEvent.click(freeButton());
    await settle();
    expect(w.did).toHaveLength(1);
    expect(screen.queryByText(strings['settings.maybe'])).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // Said in the note, beside the way to Settings; the button that waits for it names it too, as its reason.
    expect(within(screen.getByRole('button', { name: strings['bot.settings'] }).parentElement!).getByText(strings['conv.checkFirst'])).toBeInTheDocument();
    expect(freeButton()).toHaveAccessibleDescription(strings['conv.checkFirst']);
    expect(other.result.current.held()).toHaveLength(1);
    await act(async () => { other.result.current.dismiss(); });
    await waitFor(() => expect(screen.queryByText(strings['conv.checkFirst'])).toBeNull(), SLOW);
    await press(strings['plan.limit.free']);
    await screen.findByRole('alertdialog', restart('ops'), SLOW);
    expect(w.did).toHaveLength(2);
    expect(box()).toHaveValue('hello');
  }, 60_000);

  it('another save of Settings without an answer: the card opens Settings, where that save has its Check again', async () => {
    await import('./parts/SettingsDrawer');
    const w = await limited();
    await settingsSaveLost(w);
    await press(strings['bot.settings']);
    expect(await screen.findByText(strings['settings.maybe'], undefined, SLOW)).toBeInTheDocument();
  }, 60_000);

  it('the switch and another save of Settings both without an answer: Stop tracking on the card lets go of the switch alone', async () => {
    const w = await limited();
    w.still = w.view();
    w.patch = 'lost';
    await press(strings['plan.limit.free']);
    expect(await screen.findByText(strings['settings.maybe'], undefined, SLOW)).toBeInTheDocument();
    const other = renderHook(() => useSaveSettings({ botKey: `c1~${R1}~ops`, uid: 'u-1', revision: 1 }), { wrapper: CoreQueryProvider });
    await act(async () => { await other.result.current.run({ patch: { instructions: 'Be kind.' }, uid: 'u-1', revision: 1 }); });
    await settle();
    w.patch = null;
    expect(other.result.current.held()).toHaveLength(2);
    await press(kitStrings['held.dismiss']);
    await press(kitStrings['held.dismissGo']);
    await waitFor(() => expect(screen.queryByText(strings['settings.maybe'])).toBeNull(), SLOW);
    expect(other.result.current.held()).toHaveLength(1);
    expect(JSON.stringify(other.result.current.held())).toContain('"fields":"instructions"');
    // The button that is off carries the same words as its hidden description.
    expect(await screen.findByText(strings['conv.checkFirst'], { ignore: '[hidden]' }, SLOW)).toBeInTheDocument();
  }, 60_000);

  it('Hoody Free pressed, and another tab of the Bot open as the answer comes: the unanswered message waits in the box after the restart', async () => {
    const w = await limited();
    let answer = () => undefined as void;
    w.patch = new Promise<void>((r) => { answer = () => r(); });
    await press(strings['plan.limit.free']);
    await waitFor(() => expect(w.did).toHaveLength(1), SLOW);
    const tab = async (id: 'tab.work' | 'tab.activity') => userEvent.click(await screen.findByRole('tab', { name: new RegExp(`^${strings[id]}`) }, SLOW));
    await tab('tab.work');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['say.label'] })).toBeNull(), SLOW);
    answer();
    const ask = await screen.findByRole('alertdialog', restart('ops'), SLOW);
    await userEvent.click(within(ask).getByRole('button', { name: strings['conv.reset'] }));
    await waitFor(() => expect(w.did).toHaveLength(2), SLOW);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    await tab('tab.activity');
    await waitFor(() => expect(box()).toHaveValue('hello'), SLOW);
    expect(w.sent).toEqual(['hello']);
  }, 60_000);

  it('Hoody Free pressed, another Bot opened before the answer, and back: the unanswered message waits in this Bot\'s box, never in the other\'s', async () => {
    const w = await limited();
    let answer = () => undefined as void;
    w.patch = new Promise<void>((r) => { answer = () => r(); });
    await press(strings['plan.limit.free']);
    await waitFor(() => expect(w.did).toHaveLength(1), SLOW);
    act(() => goTo(`c1~${R1}~shop`));
    await screen.findByRole('heading', { name: 'shop' }, SLOW);
    answer();
    await settle();
    expect(box()).toHaveValue('');
    act(() => goTo(`c1~${R1}~ops`));
    await screen.findByRole('heading', { name: 'ops' }, SLOW);
    await waitFor(() => expect(box()).toHaveValue('hello'), SLOW);
    expect(w.sent).toEqual(['hello']);
  }, 60_000);

  it('Hoody Free pressed, and pressed again after the restart was cancelled: the unanswered message stands in the box once, and nothing else can send it too', async () => {
    const w = await limited();
    w.still = w.view();
    await userEvent.type(box(), 'half a new thought');
    const cancel = async () => {
      await screen.findByRole('alertdialog', restart('ops'), SLOW);
      await waitFor(() => expect(box()).toHaveValue('half a new thought\n\nhello'), SLOW);
      await press(kitStrings['action.cancel']);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    };
    await press(strings['plan.limit.free']);
    await cancel();
    expect(document.querySelector('[data-state-note]')).toBeNull();
    // Another Bot and back: the card stands there anew, and the box keeps its words.
    act(() => goTo(`c1~${R1}~shop`));
    await screen.findByRole('heading', { name: 'shop' }, SLOW);
    act(() => goTo(`c1~${R1}~ops`));
    await press(strings['plan.limit.free']);
    await cancel();
    expect(w.sent).toEqual(['hello']);
  }, 60_000);

  it('Send again, refused: the message stands in the empty box, and Try again sends it', async () => {
    const w = await limited();
    w.refuses = true;
    await againAtLimit();
    await screen.findByText(strings['say.failed'], undefined, SLOW);
    expect(box()).toHaveValue('hello');
    await press(strings['action.tryAgain']);
    await waitFor(() => expect(w.sent).toEqual(['hello', 'hello', 'hello']), SLOW);
  }, 60_000);

  it('Send again, refused only after another Bot was looked at and something new was written: the new words stay', async () => {
    const w = await limited();
    let refuse = () => undefined as void;
    w.refuses = new Promise<void>((r) => { refuse = () => r(); });
    await againAtLimit();
    await waitFor(() => expect(w.sent).toEqual(['hello', 'hello']), SLOW);
    act(() => goTo(`c1~${R1}~shop`));
    await screen.findByRole('heading', { name: 'shop' }, SLOW);
    act(() => goTo(`c1~${R1}~ops`));
    await screen.findByRole('heading', { name: 'ops' }, SLOW);
    fireEvent.change(box(), { target: { value: 'something new' } });
    refuse();
    await settle();
    expect(box()).toHaveValue('something new');
  }, 60_000);

  it('Send again, refused, with other words in the box: they stay, nothing offers to send them in its place, and the card is back', async () => {
    const w = await limited();
    await userEvent.type(box(), 'something else');
    w.refuses = true;
    await againAtLimit();
    await screen.findByText(strings['say.failed'], undefined, SLOW);
    expect(box()).toHaveValue('something else');
    expect(screen.queryByRole('button', { name: strings['action.tryAgain'] })).toBeNull();
    await againAtLimit();
    await waitFor(() => expect(w.sent).toEqual(['hello', 'hello', 'hello']), SLOW);
  }, 60_000);
});
