/**
 * Ready-made Bots, the core: make one from a template, tell how far it is, take it back. Every call
 * to the computer is handed in (BotTemplateCalls), and this file imports nothing, so that a caller
 * without the SDK's client can carry it as it stands. lib/bot-templates.ts builds the calls from the
 * client. Browser-safe. Maintained in lib/, not generated.
 *
 * A template is a Bot's texts plus the programs it works with. Making one means: the programs go
 * into the Bot's folder on its computer, then the Bot is created, then both are read back.
 *
 * One id per try. The caller chooses the Bot's id, and a repeated call with it finishes what is
 * missing instead of making a second Bot. What this module made is written down in a record in
 * the folder (RECORD), so that a repeat knows its own work from somebody else's Bot or folder,
 * and so that taking back removes exactly what was made. One gap: the Bot's realm is known only
 * from that record. Cut off before the creation was answered, or with the record deleted or another
 * folder passed, and the agent switched to another realm before the repeat, a second Bot is made there.
 *
 * The Bot's watch (its timer) is NOT made here: the Bot's helper sets it up after the first
 * message, because the person approves its schedule entry there. botTemplateStatus() says how far it is.
 */
/** What is read of a Bot. */
export interface BotTemplateBot {
    uid: string;
    /** The realm it lives in: the same id is free in every other one. */
    realm?: string;
    role: string;
    instructions: string;
    guardrails?: string | null;
    guardrail_check?: string | null;
    files?: {
        any_type_owner?: boolean;
    } | null;
}
/**
 * The calls to one computer. A call that fails throws an object with `status` (the HTTP status; 0
 * when no answer came) and, where the answer had them, `code` and `retryAfterMs`.
 */
export interface BotTemplateCalls {
    /** Runs a shell command in the computer's terminal, as its user. */
    run(command: string, o: BotTemplateCallContext): Promise<{
        stdout: string;
        stderr: string;
        exitCode: number | null;
    }>;
    /** Writes a text file (an absolute path); missing folders are made. */
    writeFile(path: string, text: string, o: BotTemplateCallContext): Promise<unknown>;
    getBot(id: string, o: BotTemplateCallContext): Promise<BotTemplateBot>;
    /** How many Bots only rest (`suspended_count` of the list): the agent hides them, their ids stay taken. */
    restingBots(o: BotTemplateCallContext): Promise<number>;
    createBot(bot: {
        id: string;
        name: string;
        role: string;
        instructions: string;
        guardrails: string;
        guardrail_check: 'strict' | 'lenient' | 'off';
        [field: string]: unknown;
    }, o: BotTemplateCallContext): Promise<BotTemplateBot>;
    /** `expectUid`: refused when the Bot under this id is another one. */
    updateBot(id: string, changes: {
        files: {
            any_type_owner: boolean;
        };
    }, expectUid: string, o: BotTemplateCallContext): Promise<unknown>;
    deleteBot(id: string, expectUid: string, o: BotTemplateCallContext): Promise<unknown>;
    /** A schedule entry of the computer's user. */
    getEntry(user: string, id: string, o: BotTemplateCallContext): Promise<{
        command: string;
    }>;
    deleteEntry(user: string, id: string, o: BotTemplateCallContext): Promise<unknown>;
    /** Says something to the Bot as its owner. `key`: an idempotency key. */
    sendMessage(id: string, text: string, key: string, o: BotTemplateCallContext): Promise<unknown>;
}
export interface BotTemplateCallContext {
    signal?: AbortSignal;
    /** The Bot's realm, once it is known. Every call about a Bot must name it to the agent. */
    realm?: string;
}
/** One question the person answers before the Bot is made. */
export interface BotTemplateQuestion {
    id: string;
    text: string;
    type: 'url' | 'text';
    required: boolean;
}
/** A ready-made Bot, whole: its texts, its questions and the programs for its folder. */
export interface BotTemplate {
    /** Such as `hoody/site-guard`. */
    template: string;
    version: string;
    name: string;
    role: string;
    /** `{{folder}}` stands for the Bot's folder, here and in `guardrails`. */
    instructions: string;
    guardrails: string;
    guardrail_check: 'strict' | 'lenient' | 'off';
    /** Whether the Bot's helpers work without asking for each approval. */
    auto_approve: boolean;
    /** Whether its owner may send it files of any type. */
    any_file_type: boolean;
    /** What the person says first; `{{<question id>}}` stands for an answer. */
    first_message: string;
    ask: BotTemplateQuestion[];
    /** Programs that must be on the computer. */
    programs: string[];
    /** File name to text. */
    files: Record<string, string>;
}
/** `Fields`: what else a new Bot can be given, beside what the template and the call itself decide. */
export interface BotFromTemplateOptions<Fields extends object = Record<string, unknown>> {
    /** The Bot's id. Keep it for a repeat: the same id never makes a second Bot in the same realm. */
    id: string;
    /** Question id to answer. */
    answers?: Record<string, string>;
    /** Default: the template's name. */
    name?: string;
    /** The model the Bot runs on. Default: the agent's own. To run it on an account you signed in with, use `bot`. */
    model?: string;
    /** Further fields of the new Bot, as `bots.create` takes them (`backend`, `delegated_model`, `yolo`, ...). */
    bot?: Fields;
    /** The Bot's folder, an absolute path. Default: `bots/<id>` in the home folder. */
    folder?: string;
    /** Send the first message once everything is there. Default false: it comes back in `firstMessage`. */
    start?: boolean;
    /** How long to go on trying while the computer or its agent does not answer (it is starting, say). Default 60 s. */
    waitMs?: number;
    signal?: AbortSignal;
    /** Told when a step begins and how it ended, for a progress line. */
    onStep?: (progress: BotTemplateProgress) => void;
}
export type BotTemplateStep = 'look' | 'files' | 'bot' | 'check' | 'first_message';
/**
 * `refused`: the computer said no, `code` says why. `unknown`: no answer came, so it may have gone
 * through; the step `check` reads back what is there. A step that is not reached is not told.
 */
export interface BotTemplateProgress {
    step: BotTemplateStep;
    state: 'begun' | 'done' | 'refused' | 'unknown';
    code?: string;
}
export interface BotFromTemplateResult {
    id: string;
    template: string;
    version: string;
    folder: string;
    /** Everything is there, read back from the computer. Programs that are not installed do not count: see `programsMissing`. */
    ready: boolean;
    /** What this call made: `bot`, `file <name>`, `any file type`, `first message`. */
    made: string[];
    /** What is not there. Repeat the call with the same id to finish it. */
    missing: string[];
    /** Whether files and Bot were read back at the end. False: something in `missing` may be there after all. */
    checked: boolean;
    /** Programs the template needs and this computer does not have. */
    programsMissing: string[];
    /** The first message, with the answers in it. */
    firstMessage: string;
    /** `unknown`: it was sent and no answer came. For 23 hours the same call sends it again, and the Bot takes it once. */
    messageState: BotTemplateMessageState;
    /**
     * Why something is missing: what the failed call threw (with its `status` and `code`), or a BotTemplateError.
     * With `ready` true only FIRST_MESSAGE_UNKNOWN: the message is too old to be sent again, look into the chat.
     */
    reason?: unknown;
}
export type BotTemplateMessageState = 'not_sent' | 'sent' | 'unknown';
/** `none`: not set up. `waits_for_approval`: the person has not approved its schedule entry. */
export type BotTemplateWatch = 'none' | 'waits_for_approval' | 'running' | 'ended';
export interface BotTemplateStatus {
    id: string;
    folder: string;
    /** Whether a Bot with this id exists that was made from a template. */
    bot: boolean;
    /** Absent when nothing from a template is in the folder. */
    template?: string;
    version?: string;
    filesMissing: string[];
    /** Files that differ from what was put there. */
    filesChanged: string[];
    /** `unknown`: it was sent and no answer came. Look into the chat before you send it by hand. */
    firstMessage: BotTemplateMessageState;
    watch: BotTemplateWatch;
}
export interface BotTemplateRemoval {
    id: string;
    /** Where the Bot lived. */
    folder: string;
    /** Whether files of the Bot or the person are still in `folder`. */
    filesLeft: boolean;
    /** `bot`, `watch`, `schedule entry <id>`, `file <name>`, `folder`. */
    removed: string[];
    /** What stays, because it came later, was changed since, or could not be recognised as the Bot's. */
    kept: string[];
}
export type BotTemplateErrorCode = 'TEMPLATE_UNKNOWN' | 'BAD_ID' | 'BAD_FOLDER' | 'ANSWER_MISSING' | 'ANSWER_UNKNOWN' | 'ANSWER_INVALID' | 'TEXT_TOO_LONG' | 'BOT_EXISTS' | 'BOT_RESTING' | 'OTHER_VERSION' | 'FOLDER_IN_USE' | 'NOT_FROM_TEMPLATE' | 'COMPUTER_REFUSED' | 'AGENT_TOO_OLD' | 'FIRST_MESSAGE_UNKNOWN';
/** A refusal of these three calls. Nothing is left behind when making a Bot rejects with one. */
export declare class BotTemplateError extends Error {
    readonly code: BotTemplateErrorCode;
    readonly field?: string | undefined;
    constructor(code: BotTemplateErrorCode, message: string, field?: string | undefined);
}
/**
 * Makes a ready-made Bot. `options.id` is the Bot's id and the key of the try: the same call again
 * finishes what is missing and never makes a second Bot in the same realm. Resolves also when only a
 * part could be made (`ready` false, `missing`, `reason`); rejects with a BotTemplateError when it was
 * refused, and then nothing is left behind. When the first look at the computer fails, it rejects with
 * what that call threw, and nothing was changed.
 */
export declare function createBotFromTemplate<Fields extends object = Record<string, unknown>>(calls: BotTemplateCalls, t: BotTemplate, options: BotFromTemplateOptions<Fields>): Promise<BotFromTemplateResult>;
/** What the status and the removal take. */
export interface BotTemplateCallOptions {
    /** The folder the Bot was made in, when one was named. */
    folder?: string;
    /** Default 60 s. */
    waitMs?: number;
    signal?: AbortSignal;
}
/** What of a ready-made Bot is there, read from the computer. */
export declare function botTemplateStatus(calls: BotTemplateCalls, id: string, options?: BotTemplateCallOptions): Promise<BotTemplateStatus>;
export interface BotTemplateRemovalOptions extends BotTemplateCallOptions {
    /** Remove the whole folder, also what came later. */
    files?: boolean;
    /**
     * The Bot was deleted already. Without this a Bot that is not found is refused with BOT_RESTING
     * while the agent hides some Bots, because it may be one of them.
     */
    gone?: boolean;
}
/** Takes back what createBotFromTemplate() made. What came later stays, unless `files: true` removes the whole folder. */
export declare function removeBotFromTemplate(calls: BotTemplateCalls, id: string, options?: BotTemplateRemovalOptions): Promise<BotTemplateRemoval>;
