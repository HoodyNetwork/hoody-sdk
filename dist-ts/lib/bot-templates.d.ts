import type { AgentBotsCreateRequest } from '../generated/types.js';
import { type BotFromTemplateOptions as CoreOptions, type BotFromTemplateResult, type BotTemplate, type BotTemplateCallOptions, type BotTemplateRemoval, type BotTemplateRemovalOptions, type BotTemplateStatus } from './bot-templates-core.js';
/** Everything a new Bot can be given, except what the template and the call itself decide. */
export type BotTemplateBotFields = Omit<AgentBotsCreateRequest, 'id' | 'name' | 'role' | 'instructions' | 'guardrails' | 'guardrail_check'>;
export type BotFromTemplateOptions = CoreOptions<BotTemplateBotFields>;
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
/** Install the three calls on the generated Bots service. Runs once when this module loads; calling it again does nothing. */
export declare function patchBotTemplateExtensions(): void;
