/**
 * Ready-made Bots on the client: `box.agent.bots.createFromTemplate()`, `templateStatus()` and
 * `removeFromTemplate()`. The work is done in bot-templates-core.ts, which takes its calls handed in;
 * this file hands in the client's. Browser-safe (no Node imports). Maintained in lib/, not generated.
 *
 * The templates themselves are not part of the library: `hoody-sdk/bot-templates` reads them.
 */
import { BotsService } from '../generated/agent/bots.service.js';
import type { AgentBotsCreateRequest } from '../generated/types.js';
import {
  botTemplateStatus, createBotFromTemplate, removeBotFromTemplate,
  type BotFromTemplateOptions as CoreOptions, type BotFromTemplateResult, type BotTemplate, type BotTemplateCallOptions,
  type BotTemplateCallContext, type BotTemplateCalls, type BotTemplateRemoval, type BotTemplateRemovalOptions, type BotTemplateStatus,
} from './bot-templates-core.js';
import type { HoodyClient } from './hoody-client.js';
import { ownerOf } from './service-owner.js';

/** Everything a new Bot can be given, except what the template and the call itself decide. */
export type BotTemplateBotFields = Omit<AgentBotsCreateRequest, 'id' | 'name' | 'role' | 'instructions' | 'guardrails' | 'guardrail_check'>;
export type BotFromTemplateOptions = CoreOptions<BotTemplateBotFields>;

const withSignal = ({ signal }: BotTemplateCallContext): { signal?: AbortSignal } => (signal ? { signal } : {});
const ofBot = (o: BotTemplateCallContext): { signal?: AbortSignal; agentRealm?: string } => ({ ...withSignal(o), ...(o.realm !== undefined ? { agentRealm: o.realm } : {}) });

function callsOf(bots: BotsService, label: string): BotTemplateCalls {
  const box = ownerOf<HoodyClient>(bots, label);
  return {
    run: (command, o) => box.terminal.run(command, { timeout: 60, ...withSignal(o) }),
    writeFile: (path, text, o) => box.files.upload(path, text, withSignal(o)),
    getBot: async (id, o) => (await bots.get(id, ofBot(o))).data,
    // An agent from before Bots could rest does not send the number.
    restingBots: async (o) => (await bots.list({ limit: 1, cache: false, ...ofBot(o) })).data.suspended_count ?? 0,
    createBot: async (bot, o) => (await bots.create(bot, ofBot(o))).data,
    updateBot: (id, changes, expectUid, o) => bots.update(id, changes, { expect_uid: expectUid, ...ofBot(o) }),
    deleteBot: (id, expectUid, o) => bots.delete(id, { expect_uid: expectUid, ...ofBot(o) }),
    getEntry: async (user, id) => (await box.cron.entries.get(user, id)).data,
    deleteEntry: (user, id, o) => box.cron.entries.delete(user, id, withSignal(o)),
    sendMessage: (id, text, key, o) => box.agent.bots.messages.send(id, { text }, { idempotencyKey: key, ...ofBot(o) }),
  };
}

declare module '../generated/agent/bots.service.js' {
  interface BotsService {
    /**
     * Make a ready-made Bot: put the template's programs into the Bot's folder, create the Bot
     * and read both back. `options.id` is the Bot's id and the key of the try: the same call
     * again finishes what is missing and never makes a second Bot in the same realm. (Cut off
     * before the agent answered the creation, or without the record in the Bot's folder, and the
     * agent switched to another realm since: then the same call makes one there.) While the computer
     * or its agent does not answer it goes on trying for `waitMs`.
     *
     * Resolves also when only a part could be made: `ready` is false, `missing` names the rest
     * and `reason` says why. `reason` can also be set while `ready` is true: the first message is
     * too old to be sent again, look into the chat. Rejects with a BotTemplateError when it was refused: an answer that
     * is missing or not usable, an id or a folder that belongs to something else, an agent that is
     * too old. Then nothing is left behind. When the computer or its agent does not answer the
     * first look, it rejects with the client's own ApiError, and nothing was changed.
     *
     * The Bot sets up its watch after the first message (`firstMessage`, or `start: true`), and
     * the person approves it there; templateStatus() tells how far that is.
     */
    createFromTemplate(template: BotTemplate, options: BotFromTemplateOptions): Promise<BotFromTemplateResult>;
    /** Whether a Bot made with createFromTemplate(), its files and its watch are there. */
    templateStatus(id: string, options?: BotTemplateCallOptions): Promise<BotTemplateStatus>;
    /**
     * Take back what createFromTemplate() made: the Bot, its watch with the schedule entries, and
     * the files it put into the folder that nobody changed since. What came later (settings,
     * papers, results) stays in `folder`, unless `files: true` removes the whole folder.
     */
    removeFromTemplate(id: string, options?: BotTemplateRemovalOptions): Promise<BotTemplateRemoval>;
  }
}

const PATCHED = Symbol.for('hoody.bot-templates.patched');

/** Install the three calls on the generated Bots service. Runs once when this module loads; calling it again does nothing. */
export function patchBotTemplateExtensions(): void {
  const proto = BotsService.prototype as unknown as Record<string | symbol, unknown>;
  if (proto[PATCHED]) return;
  proto[PATCHED] = true;
  proto.createFromTemplate = async function (this: BotsService, template: BotTemplate, options: BotFromTemplateOptions) {
    return createBotFromTemplate(callsOf(this, 'agent.bots.createFromTemplate'), template, options);
  };
  proto.templateStatus = async function (this: BotsService, id: string, options?: BotTemplateCallOptions) {
    return botTemplateStatus(callsOf(this, 'agent.bots.templateStatus'), id, options);
  };
  proto.removeFromTemplate = async function (this: BotsService, id: string, options?: BotTemplateRemovalOptions) {
    return removeBotFromTemplate(callsOf(this, 'agent.bots.removeFromTemplate'), id, options);
  };
}

patchBotTemplateExtensions();
