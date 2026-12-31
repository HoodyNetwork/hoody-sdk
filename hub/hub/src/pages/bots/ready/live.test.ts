// Vitest: Add on a computer, whole: this page's calls through core's api(), the SDK's helper behind them, a played agent,
// and the commands run by a real shell in a home folder of their own.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AGENT, R1, R2, TARGET, UID, boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { capture, plan } from '@core';
import { bump } from '@core/ctx';
import { HUB_LANGUAGES, installLanguage } from '@kit/lang';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets } from '../data';
import { inTheirLanguage } from './add.logic';
import catalogue from './catalogue.gen.json';
import type { AddInput, AddStepNews } from './create';
import { FILE_MAX_BYTES, callsTo, createLive, tidyOf } from './live';
import { loadTemplate } from './texts';

const INPUT: AddInput = { template: 'hoody/site-guard', version: '', answers: { address: 'https://shop.example' }, computerId: 'c1', botId: 'site-guard', name: 'Site Guard', model: 'hoody-ai/hoody-free' };
type Bot = Record<string, unknown>;
let home = '';
let bots: Map<string, Bot>;
let messages: { text: string; key: string | undefined }[];
/** What the agent says of the helpers of a new Bot; an older one says nothing. */
let follows: Bot;
/** Answers in place of the computer for one call; undefined: the computer answers. */
let instead: (c: Call) => Reply | undefined;
let input: AddInput;

const path = (c: Call): string => new URL(c.url).pathname;
const isAgent = (c: Call, method: string, rest: string): boolean => c.method === method && path(c) === `/api/v1/agent${rest}`;
const isRun = (c: Call): boolean => path(c).endsWith('/terminal/execute');
const shell = (c: Call): Reply => {
  const r = spawnSync('bash', ['-c', String(c.body.command)], { cwd: String(c.body.cwd), env: { ...process.env, HOME: home }, maxBuffer: 1 << 24 });
  return { status: 200, body: { mode: 'raw', completion: 'exited', stdout_b64: r.stdout.toString('base64'), stderr_b64: r.stderr.toString('base64'), exit_code: r.status } };
};
const agent = (c: Call): Reply => {
  const [, id = '', sub] = path(c).replace('/api/v1/agent/bots', '').split('/');
  if (id === '' && c.method === 'POST') {
    if (bots.has(c.body.id)) return { status: 409, body: { code: 'bot_exists' } };
    const bot: Bot = { ...c.body, uid: `uid-${bots.size + 1}`, realm: new URL(c.url).searchParams.get('realm') ?? 'global', files: { any_type_owner: false }, ...follows };
    bots.set(c.body.id, bot);
    return { status: 200, body: bot };
  }
  const bot = bots.get(id);
  if (!bot) return { status: 404, body: { code: 'bot_not_found' } };
  if (sub === 'messages') {
    messages.push({ text: c.body.text, key: c.headers['idempotency-key'] });
    return { status: 202, body: { id: 'm-1' } };
  }
  if (c.method === 'PATCH') Object.assign(bot, c.body);
  if (c.method === 'DELETE') bots.delete(id);
  return { status: 200, body: bot };
};
const start = (realm = 'all'): void => {
  boot({ realm });
  registerTargets([{ id: 'c1', project_id: TARGET.project.id, server_name: TARGET.container.server_name ?? '' }]);
  onFetch((c) => instead(c) ?? (isRun(c) ? shell(c) : c.url.startsWith(AGENT) ? agent(c) : { status: 404, body: { code: 'NOT_FOUND' } }));
};
const add = async (over: Partial<AddInput> = {}, goesOn = false) => {
  const told: AddStepNews[] = [];
  const result = await createLive({ ...input, ...over }, (news) => told.push(news), new AbortController().signal, goesOn);
  return { result, told };
};
const goOn = (over: Partial<AddInput> = {}) => add(over, true);
const folder = (id = 'site-guard'): string => join(home, 'bots', id);
/** What `work` comes to when its pauses pass at once: a call that is tried again for a minute takes no minute here. */
const hurried = async <T>(work: () => Promise<T>): Promise<T> => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  // The checksums are really made, beside this thread: while one is under way no time passes, or a busy machine would use up
  // the helper's minute before its first call.
  let sums = 0;
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  const spy = vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (...a) => {
    sums++;
    try { return await digest(...a); } finally { sums--; }
  });
  try {
    let open = true;
    const end = work().finally(() => { open = false; });
    end.catch(() => undefined); // told by the await below
    while (open) {
      if (sums === 0 && vi.getTimerCount() > 0) await vi.advanceTimersByTimeAsync(250);
      await new Promise((r) => setImmediate(r));
    }
    return await end;
  } finally {
    spy.mockRestore();
    vi.useRealTimers();
  }
};

beforeEach(async () => {
  home = mkdtempSync(join(tmpdir(), 'ready-bots-'));
  bots = new Map();
  messages = [];
  follows = { workers_follow_bot: true };
  instead = () => undefined;
  input = { ...INPUT, version: (await loadTemplate(INPUT.template)).version };
  start();
});
afterEach(() => {
  installLanguage('en', null, []);
  rmSync(home, { recursive: true, force: true });
});

describe('Delete Bot, for a Bot that Add made', () => {
  const KEY = 'c1~global~site-guard';
  let entries: Map<string, string>;
  /** A watch as the Bot's timers.ts keeps it, with its two schedule entries on the played computer. */
  const withTimer = (job = `bun ${folder()}/job.ts`): void => {
    const dir = join(home, '.hoody', 'timers', 'site-guard-1');
    mkdirSync(join(folder(), 'state'), { recursive: true });
    writeFileSync(join(folder(), 'state', 'timer.json'), JSON.stringify({ dir, entries: { watch: 'e-1', job: 'e-2' } }));
    writeFileSync(join(folder(), 'settings.json'), '{}');
    entries = new Map([['e-1', `sh ${dir}/timer.sh run`], ['e-2', job]]);
    instead = (c) => {
      const id = /\/entries\/([^/]+)$/.exec(path(c))?.[1];
      if (id === undefined) return undefined;
      const command = entries.get(id);
      if (command === undefined) return { status: 404, body: { code: 'NOT_FOUND' } };
      if (c.method === 'DELETE') entries.delete(id);
      return { status: 200, body: { data: { id, command } } };
    };
  };
  const uid = (): string => String(bots.get('site-guard')?.uid);

  it('ends its schedule entries and takes back its programs, once the Bot is gone; what came later stays', async () => {
    await add();
    withTimer();
    const tidy = await tidyOf({ botKey: KEY, uid: uid() });
    expect([...entries.keys()], 'the look before the delete changes nothing').toEqual(['e-1', 'e-2']);
    expect(existsSync(join(folder(), 'watch.ts'))).toBe(true);
    bots.delete('site-guard');
    await tidy();
    expect([...entries.keys()]).toEqual([]);
    expect(existsSync(join(folder(), 'watch.ts'))).toBe(false);
    expect(existsSync(join(folder(), 'settings.json'))).toBe(true);
  });

  it('an entry that does not run this Bot stays, and it says that a timer may be left', async () => {
    await add();
    withTimer('a backup of the person');
    const tidy = await tidyOf({ botKey: KEY, uid: uid() });
    bots.delete('site-guard');
    expect(await tidy()).toEqual({ timerLeft: true });
    expect([...entries.keys()]).toEqual(['e-2']);
  });

  it('a computer that refuses after the delete: it says that a timer may be left', async () => {
    await add();
    withTimer();
    const tidy = await tidyOf({ botKey: KEY, uid: uid() });
    bots.delete('site-guard');
    instead = (c) => (isRun(c) ? { status: 403, body: { code: 'FORBIDDEN' } } : undefined);
    expect(await tidy()).toEqual({ timerLeft: true });
  });

  it('a folder that could not be read before the delete: nothing is touched, and it says that a timer may be left', async () => {
    await add();
    withTimer();
    const played = instead;
    instead = (c) => (isRun(c) ? { status: 403, body: { code: 'FORBIDDEN' } } : undefined);
    const tidy = await tidyOf({ botKey: KEY, uid: uid() });
    bots.delete('site-guard');
    instead = played;
    expect(await tidy()).toEqual({ timerLeft: true });
    expect([...entries.keys()]).toEqual(['e-1', 'e-2']);
    expect(existsSync(join(folder(), 'watch.ts'))).toBe(true);
  });

  it('touches nothing for another Bot of this name, nor for one made by hand, and deletes no Bot', async () => {
    await add();
    withTimer();
    const other = await tidyOf({ botKey: KEY, uid: 'uid-of-another-realm' });
    expect(await other()).toEqual({ timerLeft: false });
    writeFileSync(join(folder(), '.hoody-template.json'), '{}');
    const byHand = await tidyOf({ botKey: KEY, uid: uid() });
    expect(await byHand()).toEqual({ timerLeft: false });
    expect([...entries.keys()]).toEqual(['e-1', 'e-2']);
    expect(existsSync(join(folder(), 'watch.ts'))).toBe(true);
    expect(calls.filter((c) => c.method === 'DELETE' && path(c).includes('/agent/bots/'))).toEqual([]);
  });

  it('the same name can be added again after the delete, into the folder that stayed', async () => {
    await add();
    withTimer();
    const tidy = await tidyOf({ botKey: KEY, uid: uid() });
    bots.delete('site-guard');
    await tidy();
    const { result } = await add();
    expect(result).toMatchObject({ state: 'ready', botKey: KEY });
    expect(existsSync(join(folder(), 'watch.ts'))).toBe(true);
  });
});

describe('Add on a computer', () => {
  it('puts the programs there, makes the Bot, reads both back and says the first message once', async () => {
    const template = await loadTemplate(input.template);
    const { result, told } = await add();
    expect(result).toMatchObject({ state: 'ready', botKey: 'c1~global~site-guard' });
    expect(told.filter((n) => n.state === 'done').map((n) => n.step)).toEqual(['look', 'files', 'bot', 'check', 'first_message']);
    // Every file is there, letter for letter, and nothing else but the helper's own record.
    expect(readdirSync(folder()).sort()).toEqual([...Object.keys(template.files), '.hoody-template.json'].sort());
    for (const [name, text] of Object.entries(template.files)) expect(readFileSync(join(folder(), name), 'utf8') === text, name).toBe(true);
    expect(bots.get('site-guard')).toMatchObject({ name: 'Site Guard', model: 'hoody-ai/hoody-free', role: template.role, guardrail_check: template.guardrail_check, yolo: template.auto_approve });
    expect(String(bots.get('site-guard')?.instructions)).toContain(folder());
    expect(messages).toHaveLength(1);
    expect(messages[0]!.text).toContain('https://shop.example');
    expect(messages[0]!.key).toBe('template-start-uid-1');
  });

  it('on a page in another language the first message ends with the person’s language; job, instructions and files stay the same', async () => {
    const template = await loadTemplate(input.template);
    const instructions = (await add(), bots.get('site-guard')?.instructions);
    const [english] = messages;
    expect(english?.text).toBe('Please watch my website https://shop.example.');
    bots.clear();
    rmSync(folder(), { recursive: true, force: true });
    installLanguage('tr', {}, ['tr']);
    expect((await add()).result).toMatchObject({ state: 'ready' });
    expect(messages[1]?.text).toBe(`${english?.text}\nLütfen bana Türkçe yaz.`);
    expect(bots.get('site-guard')).toMatchObject({ role: template.role, instructions });
  });

  const OTHERS = HUB_LANGUAGES.filter((l) => l.tag !== 'en');
  /** What a first message has after its English words, on a page in this language. */
  const lineIn = (tag: string, message = 'Hello.'): string => {
    installLanguage(tag, {}, [tag]);
    const all = inTheirLanguage(message);
    expect(all.startsWith(message)).toBe(true);
    return all.slice(message.length);
  };
  it.each(OTHERS)('$tag: the line stands alone and asks for this language by its own name', ({ tag, name }) => {
    expect(lineIn(tag)).toMatch(/^\n[^\n]+[.。]$/u);
    expect(lineIn(tag).toLowerCase()).toContain(name.replace(/ \(.*\)$/, '').toLowerCase());
  });
  it.each(catalogue.templates.map((b, i) => [b.id, OTHERS[i % OTHERS.length]!.tag] as const))('%s: the line in every language, nothing in English, and an Add sends it (here in %s)', async (id, tag) => {
    const template = await loadTemplate(id);
    for (const l of OTHERS) expect(lineIn(l.tag, template.first_message)).toBe(lineIn(l.tag));
    expect(lineIn('en', template.first_message)).toBe('');
    const [slug, line] = [id.split('/')[1]!, lineIn(tag)];
    const answers = Object.fromEntries(template.ask.map((q) => [q.id, q.type === 'url' ? 'https://shop.example' : 'an answer']));
    const { result } = await add({ template: id, version: template.version, answers, botId: slug, name: template.name });
    expect(result).toMatchObject({ botKey: `c1~global~${slug}` });
    expect(messages).toHaveLength(1);
    expect(messages[0]!.text.endsWith(line)).toBe(true);
    expect(messages[0]!.text.split(line)).toHaveLength(2);
  });

  it('sends every call to this computer: commands to its own terminal, once and for themselves, and the Bot under its realm', async () => {
    start(R1);
    const { result } = await add();
    expect(result).toMatchObject({ state: 'ready', botKey: `c1~${R1}~site-guard` });
    const [runs, others] = [calls.filter(isRun), calls.filter((c) => !isRun(c))];
    for (const c of runs) {
      expect(new URL(c.url).search).toBe('?ephemeral=true');
      expect(new URL(c.url).hostname).toMatch(/^p1-c1-terminal-0\.sv1\./);
      expect(c.body).toMatchObject({ mode: 'raw', wait: true, cwd: '/' });
    }
    expect(others.length).toBeGreaterThan(0);
    for (const c of others) expect(new URL(c.url).searchParams.get('realm')).toBe(R1);
  });

  it('goes on where it stopped, with the same Bot and one message', async () => {
    instead = (c) => (isAgent(c, 'POST', '/bots') ? { status: 422, body: { code: 'model_unknown', message: 'no such model' } } : undefined);
    const first = await add();
    expect(first.result).toMatchObject({ state: 'unfinished', botKey: null, checked: true, missing: ['bot'], status: 422, code: 'model_unknown', firstMessage: { state: 'not_sent' } });
    expect(first.told).toContainEqual({ step: 'bot', state: 'refused', code: 'model_unknown' });
    expect(existsSync(folder())).toBe(true);
    instead = () => undefined;
    expect((await goOn()).result).toMatchObject({ state: 'ready', botKey: 'c1~global~site-guard' });
    expect((await goOn()).result).toMatchObject({ state: 'ready' });
    expect(bots.size).toBe(1);
    expect(messages).toHaveLength(1);
  });

  it('a first press never ends at a Bot that was there before, nor finishes one with its own answers', async () => {
    // Half made: the Bot is there, its first message is not.
    instead = (c) => (c.method === 'POST' && path(c).endsWith('/messages') ? { status: 403, body: { code: 'forbidden' } } : undefined);
    expect((await add()).result).toMatchObject({ state: 'unfinished', missing: ['first message'] });
    instead = () => undefined;
    const other = { answers: { address: 'https://other.example' } };
    expect((await add(other)).result).toMatchObject({ state: 'refused', code: 'BOT_EXISTS', field: 'id' });
    expect(messages).toEqual([]);
    expect((await goOn()).result).toMatchObject({ state: 'ready' });
    expect((await add(other)).result).toMatchObject({ state: 'refused', code: 'BOT_EXISTS' });
    expect(messages.map((m) => m.text).join()).not.toContain('other.example');
    expect(bots.size).toBe(1);
  });

  it('a Bot of the same folder in another realm is left alone, also when it was deleted there', async () => {
    expect((await add()).result).toMatchObject({ state: 'ready', botKey: 'c1~global~site-guard' });
    start(R1);
    expect((await add()).result).toMatchObject({ state: 'refused', code: 'FOLDER_IN_USE', field: 'folder' });
    bots.clear();
    expect((await add()).result).toMatchObject({ state: 'refused', code: 'FOLDER_IN_USE' });
    expect(bots.size).toBe(0);
    // In its own realm the name is free again.
    start();
    expect((await add()).result).toMatchObject({ state: 'ready', botKey: 'c1~global~site-guard' });
  });

  it('a file the computer does not take, after the Bot is made: says that the Bot is there, and Go on finishes', async () => {
    const full = (c: Call): boolean => isRun(c) && bots.size > 0 && String(c.body.command).includes('base64 -d');
    instead = (c) => (full(c) ? { status: 200, body: { mode: 'raw', completion: 'exited', stdout_b64: '', stderr_b64: btoa('No space left on device'), exit_code: 1 } } : undefined);
    expect((await add()).result).toMatchObject({ state: 'unfinished', botKey: 'c1~global~site-guard', status: 422, code: 'COMPUTER_REFUSED' });
    instead = () => undefined;
    expect((await goOn()).result).toMatchObject({ state: 'ready' });
    expect(bots.size).toBe(1);
    expect(messages).toHaveLength(1);
  });

  it('a first message that got no answer and is a day old: not sent again, and never told as ready', async () => {
    instead = (c) => (c.method === 'POST' && path(c).endsWith('/messages') ? { status: 502, body: {} } : undefined);
    expect((await hurried(() => add())).result).toMatchObject({ state: 'unfinished', firstMessage: { state: 'unknown' } });
    instead = () => undefined;
    const record = join(folder(), '.hoody-template.json');
    const was = JSON.parse(readFileSync(record, 'utf8')) as { startedAt: number };
    writeFileSync(record, JSON.stringify({ ...was, startedAt: was.startedAt - 24 * 3_600_000 }));
    expect((await goOn()).result).toMatchObject({ state: 'unfinished', botKey: 'c1~global~site-guard', checked: true, missing: [], firstMessage: { state: 'unknown' }, code: 'FIRST_MESSAGE_UNKNOWN' });
    expect(messages).toEqual([]);
  });

  it('a refused first look is a refusal with its reason: nothing was made', async () => {
    instead = (c) => (isRun(c) ? { status: 403, body: { code: 'restriction_unknown' } } : undefined);
    expect((await add()).result).toEqual({ state: 'refused', code: 'restriction_unknown' });
    expect(existsSync(folder())).toBe(false);
    expect(bots.size).toBe(0);
  });

  it('a Bot that is not from here is left alone, and so is a folder', async () => {
    bots.set('site-guard', { id: 'site-guard', uid: 'theirs', role: 'r', instructions: 'i', realm: 'global' });
    expect((await add()).result).toMatchObject({ state: 'refused', code: 'BOT_EXISTS', field: 'id' });
    expect(bots.get('site-guard')).toMatchObject({ uid: 'theirs', instructions: 'i' });
    expect(existsSync(folder())).toBe(false);
    mkdirSync(folder('mine'), { recursive: true });
    writeFileSync(join(folder('mine'), 'diary.txt'), 'x');
    expect((await add({ botId: 'mine' })).result).toMatchObject({ state: 'refused', code: 'FOLDER_IN_USE' });
    expect(readdirSync(folder('mine'))).toEqual(['diary.txt']);
    expect(messages).toEqual([]);
  });

  it('a wrong answer, or another version than the list shows, is refused before anything is sent', async () => {
    expect((await add({ answers: { address: 'no address' } })).result).toMatchObject({ state: 'refused', code: 'ANSWER_INVALID', field: 'address' });
    expect((await add({ version: '0.0.1' })).result).toEqual({ state: 'refused', code: 'OTHER_VERSION' });
    // The agent's own status is read under All realms (botPlace.ts); nothing else is sent.
    expect(calls.filter((c) => !isAgent(c, 'GET', '/hoody/auth/status'))).toEqual([]);
  });

  it('files that do not load are a refusal of their own, not a lost connection: nothing was sent', async () => {
    expect((await add({ template: 'hoody/nobody' })).result).toEqual({ state: 'refused', code: 'FILES_NOT_LOADED' });
    expect(calls).toEqual([]);
  });

  it('once another account, realm or computer is shown, nothing more is sent', async () => {
    let after = 0;
    let moved = false;
    instead = (c) => {
      if (moved) after += 1;
      if (!isAgent(c, 'POST', '/bots')) return undefined;
      moved = true;
      const made = agent(c);
      bump('target');
      return made;
    };
    const { result } = await add();
    expect(result).toMatchObject({ state: 'unfinished', checked: false });
    expect(after).toBe(0);
  });
});

describe('one call', () => {
  const o = {};
  const to = () => callsTo('c1', capture(TARGET));
  it('a refusal keeps its status, its code and how long to wait', async () => {
    instead = () => ({ status: 503, body: { code: 'agent_starting' }, headers: { 'retry-after': '4' } });
    await expect(to().getBot('x', o)).rejects.toEqual({ status: 503, code: 'agent_starting', retryAfterMs: 4000 });
    instead = () => ({ status: 0, network: true });
    await expect(to().getBot('x', o)).rejects.toMatchObject({ status: 0 });
  });

  it('a command that ran into its time limit, or whose answer was cut, is no answer', async () => {
    const answer = { mode: 'raw', stdout_b64: '', stderr_b64: '', exit_code: null };
    instead = () => ({ status: 200, body: { ...answer, completion: 'timeout', timed_out: true } });
    await expect(to().run('sleep 100', o)).rejects.toEqual({ status: 0 });
    instead = () => ({ status: 200, body: { ...answer, exit_code: 0, stdout_truncated: true } });
    await expect(to().run('ls', o)).rejects.toEqual({ status: 0, code: 'RESPONSE_TOO_LARGE' });
  });

  it('a file is there whole or not at all, whatever its name and text hold', async () => {
    const at = join(home, "it's a 'folder'", 'näme $HOME.txt');
    const text = `'$HOME' "\`id\`" \\ ü 🙂\n\n`;
    await to().writeFile(at, text, o);
    expect(readFileSync(at, 'utf8')).toBe(text);
    await to().writeFile(at, 'second', o);
    expect(readFileSync(at, 'utf8')).toBe('second');
    expect(readdirSync(join(home, "it's a 'folder'"))).toHaveLength(1);
    writeFileSync(join(home, 'file'), '');
    await expect(to().writeFile(join(home, 'file', 'in-a-file.txt'), 'x', o)).rejects.toEqual({ status: 422, code: 'COMPUTER_REFUSED' });
  });

  it('every file of every ready-made Bot fits into one command, and a longer one is refused unsent', async () => {
    for (const { id } of catalogue.templates) {
      for (const [name, text] of Object.entries((await loadTemplate(id)).files)) expect(new TextEncoder().encode(text).length, `${id} ${name}`).toBeLessThanOrEqual(FILE_MAX_BYTES);
    }
    // The longest that is allowed really goes through the shell.
    const most = 'x'.repeat(FILE_MAX_BYTES);
    await to().writeFile(join(home, 'most.txt'), most, o);
    expect(readFileSync(join(home, 'most.txt'), 'utf8') === most).toBe(true);
    const sent = calls.length;
    await expect(to().writeFile(join(home, 'more.txt'), `${most}x`, o)).rejects.toMatchObject({ status: 0, code: 'REQUEST_REFUSED' });
    expect(calls.length).toBe(sent);
  });
});

describe('the model a Bot is added with', () => {
  it('an ordinary model is the Bot’s own, and an empty one is left to the agent', async () => {
    await add();
    expect(bots.get('site-guard')).toMatchObject({ model: 'hoody-ai/hoody-free' });
    expect(bots.get('site-guard')).not.toHaveProperty('backend');
    await add({ botId: 'second', name: 'Second', model: '' });
    expect(bots.get('second')).not.toHaveProperty('model');
  });
  it('Claude’s sign-in: the Bot runs on it, and Hoody Free writes the titles beside it', async () => {
    const { result } = await add({ model: plan.planSpec('claude', 'claude-haiku-5-5') });
    expect(result.state).toBe('ready');
    expect(bots.get('site-guard')).toMatchObject({ backend: 'acp', delegated_model: 'claude-haiku-5-5', model: 'hoody-ai/hoody-free' });
    expect(bots.get('site-guard')).not.toHaveProperty('delegated_agent');
  });
  it('the plan’s own choice names no model, and Google’s plan names its agent', async () => {
    await add({ model: plan.planSpec('claude', '') });
    expect(bots.get('site-guard')).toMatchObject({ backend: 'acp' });
    expect(bots.get('site-guard')).not.toHaveProperty('delegated_model');
    await add({ botId: 'second', name: 'Second', model: plan.planSpec('antigravity', 'gemini-3-pro') });
    expect(bots.get('second')).toMatchObject({ backend: 'acp', delegated_agent: 'antigravity', delegated_model: 'gemini-3-pro' });
  });
  /** What was sent for the helpers, one entry per call. */
  const forHelpers = (): unknown[] => calls.filter((c) => c.method === 'PATCH' && 'worker_backend' in c.body).map((c) => c.body);
  it('an agent whose helpers follow the Bot: nothing is sent for them', async () => {
    await add({ model: plan.planSpec('claude', 'claude-haiku-5-5') });
    await add({ botId: 'second', name: 'Second' });
    expect(forHelpers()).toEqual([]);
  });
  it.each([
    ['a Hoody model', 'hoody-ai/hoody-free', { worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'hoody-ai/hoody-free' }],
    ['Claude’s sign-in', plan.planSpec('claude', 'claude-haiku-5-5'), { worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-haiku-5-5' }],
    ['Google’s plan', plan.planSpec('antigravity', 'gemini-3-pro'), { worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'antigravity', worker_delegated_model: 'gemini-3-pro' }],
  ])('an older agent, which would run them on a model of its own, %s: they get the Bot’s before the first message', async (_n, model, sent) => {
    follows = {};
    start(R1);
    const { result } = await add({ model });
    expect(result).toEqual({ state: 'ready', botKey: `c1~${R1}~site-guard`, programsMissing: [] });
    expect(forHelpers()).toEqual([sent]);
    const at = (method: string, rest: string): number => calls.findIndex((c) => isAgent(c, method, rest));
    const patch = calls[at('PATCH', '/bots/site-guard')]!;
    expect(Object.fromEntries(new URL(patch.url).searchParams)).toEqual({ expect_uid: 'uid-1', realm: R1 });
    expect(at('PATCH', '/bots/site-guard')).toBeLessThan(at('POST', '/bots/site-guard/messages'));
  });
  const refused = (c: Call): Reply | undefined => (c.method === 'PATCH' && 'worker_backend' in c.body ? { status: 422, body: { code: 'validation_error' } } : undefined);
  it('an older agent that refuses it: the Bot is added all the same, and it is said that its helpers have another model', async () => {
    follows = {};
    instead = refused;
    expect((await add()).result).toMatchObject({ state: 'ready', helpersUnset: true });
    expect(forHelpers()).toHaveLength(1);
  });
  it('a Bot whose model is left to the agent: nothing is sent and nothing is said', async () => {
    follows = {};
    expect((await add({ model: '' })).result).not.toHaveProperty('helpersUnset');
    expect(forHelpers()).toEqual([]);
  });
  it('an older agent, broken off after the Bot was made: said there and after Go on, for the Bot as it is read then', async () => {
    follows = {};
    const noMessage = (c: Call): Reply | undefined => (isAgent(c, 'POST', '/bots/site-guard/messages') ? { status: 422, body: { code: 'validation_error' } } : undefined);
    instead = (c) => refused(c) ?? noMessage(c);
    expect((await add()).result).toMatchObject({ state: 'unfinished', botKey: 'c1~global~site-guard', helpersUnset: true });
    instead = () => undefined;
    expect((await goOn()).result).toMatchObject({ state: 'ready', helpersUnset: true });
    Object.assign(bots.get('site-guard')!, forHelpers()[0]);
    expect((await goOn()).result).not.toHaveProperty('helpersUnset');
  });
});

describe('an agent that does not serve Global (signed in with a key for some realms)', () => {
  const served = (...realm_ids: string[]) => (c: Call): Reply | undefined => {
    if (isAgent(c, 'GET', '/hoody/auth/status')) return { status: 200, body: { account_id: UID, auth_active: true, owner_fingerprint: 'f1', restriction: 'realms', realm_ids } };
    return path(c).startsWith('/api/v1/agent/bots') && !realm_ids.includes(new URL(c.url).searchParams.get('realm') ?? '') ? { status: 404, body: { code: 'not_found' } } : undefined;
  };
  const made = () => calls.filter((c) => isAgent(c, 'POST', '/bots')).map((c) => new URL(c.url).searchParams.get('realm'));
  it('one realm: the Bot is made there, once, and everything about it happens there', async () => {
    instead = served(R1);
    expect((await add()).result).toMatchObject({ state: 'ready', botKey: `c1~${R1}~site-guard` });
    expect(made()).toEqual([R1]);
  });
  it('the answer to the create got lost: the Bot is found there again, its files stay and there is one', async () => {
    let lost = false;
    instead = (c) => {
      const no = served(R1)(c);
      if (no || lost || !isAgent(c, 'POST', '/bots')) return no;
      lost = true; agent(c);
      return { status: 502, body: {} };
    };
    expect((await hurried(() => add())).result).toMatchObject({ state: 'ready', botKey: `c1~${R1}~site-guard` });
    expect([...bots.keys()]).toEqual(['site-guard']);
    expect(existsSync(folder())).toBe(true);
  });
  it('several realms: nothing is guessed or written, and the realm is named as the reason', async () => {
    instead = served(R1, R2);
    expect((await add()).result).toEqual({ state: 'refused', code: 'REALM_NOT_SERVED' });
    expect(calls.map((c) => c.method)).toEqual(['GET']);
  });
});
