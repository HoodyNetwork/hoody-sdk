/**
 * Agent config sync — push local AI-agent CLI config/credentials into a computer.
 *
 * Purpose:
 *   Dev computers created with `--dev-kit` ship the agent CLIs (claude-code,
 *   codex, opencode, gemini) but NOT their credentials. This helper copies the
 *   relevant files from the operator's local home (`~/.codex`, `~/.claude`,
 *   `~/.config/opencode`, `~/.gemini`, …) into the computer so the tools are
 *   usable immediately.
 *
 * Design:
 *   - Filesystem-only transport. No vault. We send the file bytes over the
 *     files kit (capability-URL, HTTPS) and harden perms in-computer.
 *   - Only named files by default: sign-in, config and skills. Everything else
 *     (history, cache, other) stays behind unless asked for. Category flags let
 *     you narrow to e.g. credentials-only or skills-only.
 *   - Uses the PROPER raw-byte write path: `files.upload(path, Buffer)`. Passing a
 *     Buffer/Uint8Array sends the body verbatim (http-client.browser.ts), unlike
 *     `files.upload(path, {content})` which stores the JSON envelope.
 *   - Perms via TYPED endpoints `files.chmod` / `files.chown` (no shell-exec,
 *     no injection surface). Dirs 0700, files 0600, chown <user>:<user>.
 *
 * Wiring (browser-safety):
 *   This module uses node:fs/os/path. It is Node-only. The patch is applied
 *   from lib/index.ts (NOT lib/hoody-client.ts, which is in the browser entry),
 *   and build.config.ts stubs it for the browser build — mirroring
 *   screenshot-save.ts exactly.
 *
 * Attached to the agent namespace (AgentService.prototype):
 *   - agent.importLocalConfig(tool, options?)    — import one tool's local config
 *   - agent.importLocalConfigs(tools[], options?) — import several
 *   - agent.listLocalConfigTools()               — inspect the registry
 *
 * All three require a computer-scoped client (call `withComputer()` first).
 */
/** `other`: every file the tool's lists below don't name, such as pasted text or backups of edited files. */
export type SyncCategory = 'credentials' | 'config' | 'skills' | 'history' | 'cache' | 'other';
/**
 * Categories synced by default: only files the tool's lists below name as sign-in, config or skills.
 * Keys written in a named file go along, for example in `settings.json`, in Gemini's `.env` or inside a skill.
 */
export declare const DEFAULT_SYNC_CATEGORIES: SyncCategory[];
export interface AgentRoot {
    /** Local path, may start with `~`. A directory unless `isFile`. */
    local: string;
    /** Remote path, may start with `~` (expanded to destHome). */
    remote: string;
    /** True when this root is a single file rather than a directory. */
    isFile?: boolean;
    /** For file-roots, the category this file belongs to. */
    category?: SyncCategory;
}
export interface AgentConfigToolSpec {
    /** Tool id, e.g. 'codex'. */
    tool: string;
    /** Roots to sync (dirs and/or single files). */
    roots: AgentRoot[];
    /** Glob patterns (relative to a dir-root) classifying files into categories. */
    categories: Partial<Record<SyncCategory, string[]>>;
    /** Category assigned to files matching no glob (default 'other', which is not copied unless asked for). */
    defaultCategory?: SyncCategory;
}
export interface AgentConfigSyncOptions {
    /** Override the local path of the tool's PRIMARY (first) root. */
    source?: string;
    /** Override local paths per registry-root local string. */
    sources?: Record<string, string>;
    /** Computer home used to expand remote `~` (default '/home/user'). */
    destHome?: string;
    /** Computer user for chown (default 'user'). */
    user?: string;
    /** Categories to include (default DEFAULT_SYNC_CATEGORIES). */
    categories?: SyncCategory[];
    /** Convenience: shorthand for `categories` (single or list). */
    only?: SyncCategory | SyncCategory[];
    /** Also include history (projects/sessions/logs). */
    includeHistory?: boolean;
    /** Extra globs (relative to a root) to force-include regardless of category. */
    include?: string[];
    /** Extra globs (relative to a root) to force-exclude. */
    exclude?: string[];
    /** Plan only — do not write anything. */
    dryRun?: boolean;
    /** Parallel uploads (default 4). */
    concurrency?: number;
    /** File mode (default '0600'). */
    fileMode?: string;
    /** Directory mode (default '0700'). */
    dirMode?: string;
    /** chown synced paths to `<user>:<user>` (default true). */
    chown?: boolean;
    /** Follow symlinks while walking (default false — skipped & reported). */
    followSymlinks?: boolean;
    /** Max single-file size in bytes (default 25 MiB) — larger files skipped. */
    maxFileBytes?: number;
}
export interface SyncFileEntry {
    /** Absolute local source path. */
    local: string;
    /** Absolute remote destination path. */
    remote: string;
    /** Classified category. */
    category: SyncCategory;
    /** File size in bytes. */
    bytes: number;
}
export interface AgentConfigSyncResult {
    tool: string;
    dryRun: boolean;
    /** Files selected for sync. */
    planned: SyncFileEntry[];
    /** Files actually written (empty on dryRun). */
    written: SyncFileEntry[];
    /** Skipped paths with reason. */
    skipped: Array<{
        path: string;
        reason: string;
    }>;
    /** Per-file errors (write/chmod/chown). */
    errors: Array<{
        path: string;
        stage: string;
        message: string;
    }>;
    /** Total bytes written. */
    bytesWritten: number;
}
export declare const AGENT_CONFIG_TOOLS: Record<string, AgentConfigToolSpec>;
declare function expandLocal(p: string): string;
declare function expandRemote(p: string, destHome: string): string;
/** Translate a glob (supports `**`, `**​/`, `*`, `?`) to a RegExp anchored full-match. */
declare function globToRegExp(glob: string): RegExp;
declare function matchesAny(relPath: string, globs: string[] | undefined): boolean;
declare function classify(relPath: string, spec: AgentConfigToolSpec): SyncCategory;
declare function resolveCategories(opts: AgentConfigSyncOptions): SyncCategory[];
declare function buildPlan(spec: AgentConfigToolSpec, opts: AgentConfigSyncOptions, skipped: Array<{
    path: string;
    reason: string;
}>): Promise<SyncFileEntry[]>;
declare module '../generated/agent/agent.service.js' {
    interface AgentService {
        /**
         * Push a local agent CLI's config/credentials into the computer.
         * Requires a computer-scoped client (call `withComputer()` first).
         *
         * @example
         * const box = await client.withComputer(computer);
         * await box.agent.importLocalConfig('codex');                    // sign-in, config and skills; see them first with { dryRun: true }
         * await box.agent.importLocalConfig('claude', { only: 'credentials' });
         * await box.agent.importLocalConfig('gemini', { source: '/custom/.gemini', dryRun: true });
         */
        importLocalConfig(tool: string, options?: AgentConfigSyncOptions): Promise<AgentConfigSyncResult>;
        /** Import several tools with shared options. */
        importLocalConfigs(tools: string[], options?: AgentConfigSyncOptions): Promise<AgentConfigSyncResult[]>;
        /** Inspect the agent-config tool registry. */
        listLocalConfigTools(): AgentConfigToolSpec[];
    }
}
/**
 * Attach importLocalConfig/importLocalConfigs/listLocalConfigTools to
 * AgentService.prototype. Called from lib/index.ts (Node entry) after all
 * modules load. Idempotent.
 */
export declare function patchAgentConfigSyncPrototype(): void;
export declare const __testing: {
    expandLocal: typeof expandLocal;
    expandRemote: typeof expandRemote;
    globToRegExp: typeof globToRegExp;
    matchesAny: typeof matchesAny;
    classify: typeof classify;
    resolveCategories: typeof resolveCategories;
    buildPlan: typeof buildPlan;
};
export {};
