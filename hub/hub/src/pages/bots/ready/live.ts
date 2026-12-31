// Add on a real computer: the SDK's helper for ready-made Bots (templates.helper.ts, a pinned copy) with this page's calls
// handed in. Each call is one declared route sent through core's api(). What fails is told to the helper the way it reads
// it: { status (0 = no answer), code, retryAfterMs }. The helper repeats what may be repeated and reads back what is
// there, so no call of it shows a notice of its own.
import { agent, alive, api, botGetRoute, botsListRoute, capture, defineRoute, isRecord, plan, type CallInput, type Ctx, type Route } from '@core';
import { ROUTES, computerTarget, helpersElsewhere, helpersOnBot, newBotRealm } from '../data';
import { botPlace } from '../botPlace';
import { DEFAULT_MODEL, botKey, parseBotKey } from '../logic';
import { inTheirLanguage } from './add.logic';
import type { AddResult, CreateBotFromTemplate, RefusedLevel } from './create';
import { BotTemplateError, botTemplateStatus, createBotFromTemplate, removeBotFromTemplate, type BotTemplateBot, type BotTemplateCallContext, type BotTemplateCalls } from './templates.helper';
import { loadTemplate } from './texts';

const ENTRY = '/api/v1/cron/users/:user/entries/:entry';
const routes = {
  // One command on pipes in the computer's own terminal program, as pages/computers sends it (routes.ts `execute`).
  run: defineRoute({
    method: 'POST', path: '/api/v1/terminal/execute', scope: 'kit', kit: 'terminal', index: 0, query: ['ephemeral'],
    body: ['command', 'mode', 'wait', 'timeout', 'cwd'], maxBytes: 1 << 20, timeoutMs: 75000,
  }),
  entry: defineRoute({ method: 'GET', path: ENTRY, scope: 'kit', kit: 'cron', index: 1, framed: false }),
  entryDelete: defineRoute({ method: 'DELETE', path: ENTRY, scope: 'kit', kit: 'cron', index: 1 }),
};
const RUN_SECONDS = 60;

/** One argument of a command is at most 128 KB on Linux, and a file goes there as base64 in one. */
export const FILE_MAX_BYTES = 90_000;

/** `level`: the Bot's model does not have the thinking level (the levels it takes, where the agent named them). */
interface CallFailed { status: number; code?: string; retryAfterMs?: number; level?: RefusedLevel }
const noAnswer = (code?: string): CallFailed => ({ status: 0, ...(code === undefined ? {} : { code }) });

/** What core's api() threw, as the helper reads it. */
function callFailed(e: unknown, ctx: Ctx): CallFailed {
  // Another account, realm or computer is shown now: this Add ends, nothing of it is sent again.
  if (!alive(ctx)) return noAnswer('ABORTED');
  const x = isRecord(e) ? e : {};
  const code = typeof x.code === 'string' && x.code !== '' ? x.code : undefined;
  // The Hub itself refused to send it: the same call would be refused again.
  if (x.notSent === true && typeof x.status !== 'number' && code !== undefined) return noAnswer('REQUEST_REFUSED');
  const wait = typeof x.retryAfterMs === 'number' ? x.retryAfterMs : typeof x.retryAfter === 'number' ? x.retryAfter * 1000 : undefined;
  const takes = agent.refusedLevel(code, isRecord(x.details) ? x.details : null);
  return { status: typeof x.status === 'number' ? x.status : 0, ...(code === undefined ? {} : { code }), ...(wait === undefined ? {} : { retryAfterMs: wait }), ...(takes === undefined ? {} : { level: takes ? { efforts: takes } : {} }) };
}

const bytesOf = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const base64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const quoted = (text: string): string => `'${text.replace(/'/g, "'\\''")}'`;

/** The helper's calls to one computer, all under the context the Add began in. `seen` is told every Bot that is read; a Bot made
 *  here has its helpers on `model` too, as New Bot has it. */
export function callsTo(computerId: string, ctx: Ctx, seen: (bot: BotTemplateBot) => void = () => undefined, model = '', place?: string): BotTemplateCalls {
  const target = computerTarget(computerId);
  // Where a new Bot goes, as New Bot decides it. Once the Bot is there the helper names its realm.
  const all = newBotRealm(ctx.realm);
  const first = all === undefined ? undefined : place ?? all;
  const send = async (route: Route, input: CallInput, o: BotTemplateCallContext): Promise<unknown> => {
    try {
      return await api(route, { ...input, ctx, target, recovers: true, ...(o.signal ? { signal: o.signal } : {}) });
    } catch (e) {
      throw callFailed(e, ctx);
    }
  };
  const ofBot = (route: Route, input: CallInput, o: BotTemplateCallContext): Promise<unknown> => {
    const realm = o.realm ?? first;
    return send(route, { ...input, ...(realm === undefined ? {} : { realm }) }, o);
  };
  const botIn = (raw: unknown): BotTemplateBot => {
    if (!isRecord(raw) || typeof raw.uid !== 'string' || typeof raw.role !== 'string' || typeof raw.instructions !== 'string') throw noAnswer('PARSE_ERROR');
    const bot = raw as unknown as BotTemplateBot;
    seen(bot);
    return bot;
  };
  const run: BotTemplateCalls['run'] = async (command, o) => {
    const raw = await send(routes.run, { query: { ephemeral: true }, body: { command, mode: 'raw', wait: true, timeout: RUN_SECONDS, cwd: '/' } }, o);
    if (!isRecord(raw) || typeof raw.stdout_b64 !== 'string' || typeof raw.stderr_b64 !== 'string') throw noAnswer('PARSE_ERROR');
    // Half an answer is none: the list of files in it would look shorter than it is.
    if (raw.stdout_truncated === true || raw.stderr_truncated === true) throw noAnswer('RESPONSE_TOO_LARGE');
    if (raw.timed_out === true || raw.completion === 'timeout') throw noAnswer();
    const text = new TextDecoder();
    return { stdout: text.decode(bytesOf(raw.stdout_b64)), stderr: text.decode(bytesOf(raw.stderr_b64)), exitCode: typeof raw.exit_code === 'number' ? raw.exit_code : null };
  };
  return {
    run,
    // Written beside the file and moved onto its name, so nobody ever finds half of it there.
    writeFile: async (path, text, o) => {
      const bytes = new TextEncoder().encode(text);
      if (bytes.length > FILE_MAX_BYTES) throw noAnswer('REQUEST_REFUSED');
      const [to, folder] = [quoted(path), quoted(path.slice(0, path.lastIndexOf('/')) || '/')];
      const r = await run(`mkdir -p -- ${folder} || exit 1\nt=${to}.new.$$\nprintf %s '${base64(bytes)}' | base64 -d >"$t" && mv -f -- "$t" ${to} || { rm -f -- "$t"; exit 1; }`, o);
      // A failed call, not a refusal of the helper's own: it then reads back what is there and says what is missing.
      if (r.exitCode !== 0) throw { status: 422, code: 'COMPUTER_REFUSED' } satisfies CallFailed;
    },
    getBot: async (id, o) => botIn(await ofBot(botGetRoute, { params: { id } }, o)),
    restingBots: async (o) => {
      const raw = await ofBot(botsListRoute, { query: { limit: 1 } }, o);
      return isRecord(raw) && typeof raw.suspended_count === 'number' ? raw.suspended_count : 0;
    },
    createBot: async (bot, o) => {
      const made = botIn(await ofBot(ROUTES.create, { body: bot }, o));
      const theirs = helpersOnBot({ ...made }, model);
      // Refused or unanswered, the Bot stays as that agent made it; what is read back at the end says so (helpersElsewhere).
      if (theirs) await ofBot(ROUTES.patch, { params: { id: bot.id }, query: { expect_uid: made.uid }, body: theirs }, made.realm === undefined ? o : { ...o, realm: made.realm }).catch(() => undefined);
      return made;
    },
    updateBot: (id, changes, uid, o) => ofBot(ROUTES.patch, { params: { id }, query: { expect_uid: uid }, body: changes }, o),
    deleteBot: (id, uid, o) => ofBot(ROUTES.remove, { params: { id }, query: { expect_uid: uid } }, o),
    getEntry: async (user, entry, o) => {
      const raw = await send(routes.entry, { params: { user, entry } }, o);
      const row = isRecord(raw) && isRecord(raw.data) ? raw.data : raw;
      if (!isRecord(row) || typeof row.command !== 'string') throw noAnswer('PARSE_ERROR');
      return { command: row.command };
    },
    deleteEntry: (user, entry, o) => send(routes.entryDelete, { params: { user, entry } }, o),
    sendMessage: (id, text, key, o) => ofBot(ROUTES.sendMessage, { params: { id }, body: { text }, idem: key }, o),
  };
}

/** A first press makes a new Bot or none. The helper takes a Bot that it made in this folder before for its own and goes on
 *  with it: right for Go on, but here the person means another Bot, and these answers would reach nobody. The folder is
 *  one per computer, so that Bot may live in a realm which is not shown, or not be in the list yet. */
function onlyNew(calls: BotTemplateCalls, wanted: string): BotTemplateCalls {
  let asked = false;
  return {
    ...calls,
    getBot: async (id, o) => {
      if (asked) return calls.getBot(id, o);
      // The folder's record names another realm: the helper would make the Bot there.
      if (o.realm !== undefined && o.realm !== wanted) throw new BotTemplateError('FOLDER_IN_USE', 'The folder belongs to a Bot of another realm.', 'folder');
      await calls.getBot(id, o);
      throw new BotTemplateError('BOT_EXISTS', 'A Bot with this id is there already.', 'id');
    },
    // From here on the Bot that is read is the one this press makes.
    createBot: (bot, o) => {
      asked = true;
      return calls.createBot(bot, o);
    },
  };
}

const LOOK_MS = 8_000;
const TIDY_MS = 30_000;

/** Delete Bot, for a Bot that Add made. Asked before the delete: does the record in its folder name this very Bot, by its uid?
 *  (One folder per computer: a Bot of the same id in another realm may own it.) What comes back is run once the Bot is gone:
 *  it ends the Bot's timer, then takes back the files of Add that nobody changed, and says whether a timer may be left.
 *  Neither part ever rejects or deletes a Bot. A folder that could not be read is left alone, and a timer may be left. */
export async function tidyOf(v: { botKey: string; uid: string }): Promise<() => Promise<{ timerLeft: boolean }>> {
  const nothing = async (): Promise<{ timerLeft: boolean }> => ({ timerLeft: false });
  const p = parseBotKey(v.botKey);
  if (!p) return nothing;
  let read: BotTemplateBot | null = null;
  const calls = callsTo(p.computerId, capture(computerTarget(p.computerId)), (bot) => { read = bot; });
  const uidRead = (): string | undefined => read?.uid;
  try {
    const { bot, watch } = await botTemplateStatus(calls, p.id, { waitMs: LOOK_MS });
    if (!bot || uidRead() !== v.uid) return nothing;
    return async () => {
      try {
        const done = await removeBotFromTemplate({ ...calls, deleteBot: () => Promise.reject(noAnswer('REQUEST_REFUSED')) }, p.id, { gone: true, waitMs: TIDY_MS });
        return { timerLeft: done.kept.some((k) => k === 'watch' || k.startsWith('schedule entry')) };
      } catch {
        return { timerLeft: watch !== 'none' };
      }
    };
  } catch {
    return async () => ({ timerLeft: true });
  }
}

/** The picked model as the Bot is made with it, as New Bot does it: a plan's model (Claude's sign-in) is what the Bot runs on,
 *  and its own `model` beside it only writes titles and does small checks: Hoody Free. */
export function runsOn(spec: string, effort?: string): { model?: string; bot?: Record<string, unknown> } {
  const lead = plan.leadOfSpec(spec);
  const level = effort ? { effort } : {};
  if (lead.backend !== 'acp') return spec === '' ? {} : { model: spec, ...(effort ? { bot: level } : {}) };
  const model = lead.model.trim();
  return { model: DEFAULT_MODEL, bot: { backend: 'acp', ...level,...(lead.agent ? { delegated_agent: lead.agent } : {}), ...(model === '' ? {} : { delegated_model: model }) } };
}

/** Adds one ready-made Bot. Rejects only when no answer came or it was ended from outside; every other end is a result. */
export const createLive: CreateBotFromTemplate = async (input, onStep, signal, goesOn = false): Promise<AddResult> => {
  const ctx = capture(computerTarget(input.computerId));
  // They load at the press. When they do not (a Hub opened before an update asks for files that are gone), nothing was sent.
  const template = await loadTemplate(input.template).catch(() => null);
  if (template === null) return { state: 'refused', code: 'FILES_NOT_LOADED' };
  if (template.version !== input.version) return { state: 'refused', code: 'OTHER_VERSION' };
  // Part of the Bot's address in the Hub: where it is sent to, until an answer names it.
  const { realm: wanted, pick } = await botPlace(input.computerId, ctx);
  // Said before anything is written. What an earlier call began is looked at as it stands.
  if (pick && !goesOn) return { state: 'refused', code: 'REALM_NOT_SERVED' };
  let realm = wanted;
  let read: BotTemplateBot | undefined;
  const calls = callsTo(input.computerId, ctx, (bot) => { realm = bot.realm ?? realm; read = bot; }, input.model, wanted);
  try {
    const r = await createBotFromTemplate(goesOn ? calls : onlyNew(calls, wanted), { ...template, first_message: inTheirLanguage(template.first_message) }, {
      id: input.botId, name: input.name, answers: { ...input.answers }, ...runsOn(input.model, input.effort), start: true, signal, onStep,
    });
    const key = r.missing.includes('bot') ? null : botKey(input.computerId, realm, r.id);
    const helpers = key !== null && helpersElsewhere({ ...read }, input.model) ? { helpersUnset: true as const } : {};
    // `ready` also when nobody will ever know whether the first message arrived: then the person is told so, not that an answer comes.
    if (r.ready && r.messageState !== 'unknown' && key !== null) return { state: 'ready', botKey: key, programsMissing: r.programsMissing, ...helpers };
    const why = isRecord(r.reason) || r.reason instanceof Error ? (r.reason as { status?: unknown; code?: unknown; level?: RefusedLevel }) : {};
    return {
      state: 'unfinished', botKey: key, checked: r.checked, missing: r.missing, programsMissing: r.programsMissing,
      firstMessage: { text: r.firstMessage, state: r.messageState }, ...helpers,
      ...(typeof why.status === 'number' ? { status: why.status } : {}), ...(typeof why.code === 'string' ? { code: why.code } : {}), ...(why.level ? { level: why.level } : {}),
    };
  } catch (e) {
    if (e instanceof BotTemplateError) return { state: 'refused', code: e.code, ...(e.field === undefined ? {} : { field: e.field }) };
    // The computer or its agent refused the first look: nothing was made yet. (A later refusal ends as a result above.)
    if (!signal.aborted && isRecord(e) && typeof e.status === 'number' && e.status > 0) return { state: 'refused', code: typeof e.code === 'string' ? e.code : `HTTP ${e.status}` };
    throw e;
  }
};
