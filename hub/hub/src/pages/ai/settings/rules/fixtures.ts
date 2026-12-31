// Rules & safety in fixture mode (dev and shots). The agent features: one set of values per computer (the features are
// process-wide); a PATCH sets the names it sends and answers the features after the write. Folder path rules (when
// mounted): one folder's places, the same for every folder, with two paths inside the agent's own folder not listed. The checked rules and the hooks
// are what getHookRules and listHooks answer; a guarded write (its single-use nonce first) changes one computer's and realm's copy, so a
// rule or hook that is added, changed, switched or removed shows in the next read.
import { answers, reply, type FixtureRequest, type FixtureRule } from '@core';
import type { SettingsSessions } from '../connections/fixtures';
import { featureRoutes } from './features.routes';
import { hookRoutes, rulesRoutes } from './routes';

const SEED = { read_agents_md: true, read_claude_md: true, account_rotation: true, session_titles: true, hooks_agent_self_trust: false } as const;
const DEFAULTS: Record<string, boolean> = { ...SEED };
const WRITABLE = new Set(['read_agents_md', 'read_claude_md', 'account_rotation', 'session_titles']);

export function featureRules(): FixtureRule[] {
  const values = new Map<string, Record<string, boolean>>();
  const of = (r: FixtureRequest) => {
    const id = r.target?.container.id ?? '';
    if (!values.has(id)) values.set(id, { ...SEED });
    return values.get(id)!;
  };
  const body = (v: Record<string, boolean>) => ({
    features: Object.keys(SEED).map((name) => ({ name, value: v[name], default: DEFAULTS[name], set: v[name] !== DEFAULTS[name], writable: WRITABLE.has(name) })),
  });
  return [
    reply(featureRoutes.features, (r) => answers.ok(body(of(r)))),
    reply(featureRoutes.where, () => answers.ok({ allowed_directories: ['/srv/shared'], deny_paths: ['/home/ada/.ssh', '/home/ada/.aws'], deny_paths_hidden: 2 })),
    reply(featureRoutes.setFeatures, (r) => {
      const v = of(r);
      const sent = ((r.body ?? {}) as { features?: Record<string, unknown> }).features ?? {};
      for (const [k, x] of Object.entries(sent)) {
        if (!WRITABLE.has(k)) return answers.refused(403, 'settings_key_protected');
        if (typeof x !== 'boolean') return answers.refused(400, 'bad_request');
      }
      Object.assign(v, sent);
      return answers.ok(body(v));
    }),
  ];
}

const USER_FILE = '/home/ada/.hoody/settings.json';

/** The rules block of both reads: the user scope only (a read for no folder), complete, one revision. A rule text runs long so a
 *  narrow list wraps it. */
export const RULES_BLOCK = {
  live: [
    { id: 'rule-push', text: 'Never push to main; open a pull request instead.', kind: 'limit', tools: ['bash'], agents: [], scope: 'user' },
    {
      id: 'rule-migrations',
      text: 'Ask before changing a database migration, a deployment manifest or anything under infrastructure/, and say which environment the change reaches.',
      kind: 'check_in', tools: ['write_file', 'edit_file'], agents: [], scope: 'user',
    },
    { id: 'rule-english', text: 'Answer in British English.', kind: 'guidance', tools: [], agents: [], scope: 'user' },
  ],
  scopes: [{ scope: 'user', revision: 'rev-user-1' }],
  rules_complete: true,
  rule_warnings: [],
  warnings: [],
  timeout_ms: 20000,
  exec_trust: [],
} as const;

/** The user layer's hooks: a long command behind a five-tool matcher, one switched off, one with a label. */
const USER_HOOKS = [
  {
    event: 'PreToolUse', matcher: 'Bash|Write|Edit|MultiEdit|NotebookEdit',
    command: '/home/ada/.hoody/hooks/check-dangerous-commands-before-they-run.sh --strict --log /home/ada/.hoody/logs/hooks/pre-tool-use.log',
    timeout: 30, source: USER_FILE,
  },
  { event: 'PostToolUse', matcher: 'Write', command: 'prettier --write "$HOODY_TOOL_FILE"', source: USER_FILE, disabled: true },
  {
    event: 'Stop', matcher: '', command: '/home/ada/bin/notify-the-team-channel-that-the-agent-finished-its-turn --channel engineering-agents-and-automation',
    source: USER_FILE, label: 'Tell the team the agent finished',
  },
] as const;

const fileOf = (cwd: string) => `${cwd.replace(/\/+$/, '')}/.hoody/settings.json`;

/** listHooks of a settings session: the user layer's hooks, and on a session opened for a folder that folder's project hook
 *  (saved in `<folder>/.hoody/settings.json`). Trust is acknowledged (`ok`), so no Trust band shows. */
export function hooksListFor(cwd: string | undefined, now?: SampleHooks) {
  const project = cwd === undefined ? null : fileOf(cwd);
  return {
    status: 'ok',
    live: {
      hooks: now ? now.hooks.filter((h) => h.source === USER_FILE || h.source === project) : [...USER_HOOKS, ...(project ? [projectHook(project)] : [])],
      disabled: now?.disabled ?? false,
      warnings: [],
    },
    files: [{ scope: 'user', path: USER_FILE, exists: true, ...(now?.disabled ? { sets_disable_all: true } : {}) }, ...(project ? [{ scope: 'project', path: project, exists: true }] : [])],
    stale: false,
    trust: { state: now?.untrusted ? 'pending' : 'ok', hash: 'hooks-hash-1' },
    rules: now ? blockOf(now) : RULES_BLOCK,
  };
}

const projectHook = (source: string) => ({ event: 'PreToolUse', matcher: 'Bash', command: 'npm run lint -- --quiet', source });

/** What one computer holds for one realm. */
interface SampleHooks {
  rules: Record<string, unknown>[];
  /** One count for each scope's rules. */
  revisions: Record<'user' | 'project' | 'local', number>;
  hooks: Record<string, unknown>[];
  disabled: boolean;
  /** The folders' files read so far, each with its hook in `hooks`. */
  folders: Set<string>;
  /** The hooks wait for the person's trust. */
  untrusted: boolean;
}
const blockOf = (now: SampleHooks) => ({ ...RULES_BLOCK, live: now.rules, scopes: Object.entries(now.revisions).map(([scope, n]) => ({ scope, revision: `rev-${scope}-${n}` })) });

/** listHooks answers on a settings session the session fixture (connections/fixtures.ts, mcpRules) has open, for the folder it
 *  was opened for, and refuses any other session as gone, as the agent does. */
export function ruleHookRules(sessions: SettingsSessions, o: { untrusted?: boolean } = {}): FixtureRule[] {
  const held = new Map<string, SampleHooks>();
  const nonces = new Map<string, string>();
  let minted = 0;
  const of = (r: FixtureRequest): SampleHooks => {
    const key = `${r.target?.container.id ?? ''}:${r.query.realm ?? ''}`;
    let now = held.get(key);
    if (!now) {
      now = { rules: RULES_BLOCK.live.map((x) => ({ ...x })), revisions: { user: 1, project: 1, local: 1 }, hooks: USER_HOOKS.map((x) => ({ ...x })), disabled: false, folders: new Set(), untrusted: o.untrusted === true };
      held.set(key, now);
    }
    return now;
  };
  type Body = Record<string, unknown>;
  /** A guarded write: a settings session that is open, its own nonce for this op and scope (spent either way), the realm's own file. */
  const guarded = (op: string, write: (now: SampleHooks, body: Body, file: string) => ReturnType<typeof answers.ok>) => (r: FixtureRequest) => {
    const body = (r.body ?? {}) as Body;
    const nonce = String(body.nonce), bound = nonces.get(nonce);
    nonces.delete(nonce);
    if (!sessions.has(String(body.session_id))) return answers.refused(404, 'not_found');
    if (bound !== `${String(body.session_id)}:${op}:${String(body.scope)}`) return answers.refused(400, 'write_intent_invalid');
    const cwd = sessions.get(String(body.session_id));
    if (body.scope !== 'user' && cwd === undefined) return answers.refused(400, 'bad_request');
    return write(of(r), body, body.scope === 'user' ? USER_FILE : fileOf(cwd!));
  };
  const same = (b: Body, file: string) => (h: Body) => h.source === file && h.event === b.event && h.command === b.command && (h.matcher ?? '') === (b.matcher ?? '');
  const ok = (extra: Body = {}) => answers.ok({ status: 'ok', ...extra });
  return [
    reply(rulesRoutes.get, (r) => answers.ok({ rules: blockOf(of(r)) })),
    reply(rulesRoutes.list, (r) => {
      const sid = r.query.session_id ?? '';
      if (!sessions.has(sid)) return answers.refused(404, 'not_found');
      const now = of(r), cwd = sessions.get(sid), file = cwd === undefined ? '' : fileOf(cwd);
      if (file && !now.folders.has(file)) { now.folders.add(file); now.hooks.push(projectHook(file)); }
      return answers.ok(hooksListFor(cwd, now));
    }),
    reply(rulesRoutes.begin, (r) => {
      const b = (r.body ?? {}) as Body, sid = String(b.session_id);
      if (!sessions.has(sid)) return answers.refused(404, 'not_found');
      const nonce = `sample-nonce-${++minted}`;
      nonces.set(nonce, `${sid}:${String(b.op)}:${String(b.scope)}`);
      return ok({ nonce });
    }),
    reply(rulesRoutes.set, guarded('rules_set', (now, b) => {
      const scope = b.scope as keyof SampleHooks['revisions'];
      if (b.expected_revision !== `rev-${scope}-${now.revisions[scope]}`) return answers.refused(409, 'revision_conflict');
      now.rules = [...now.rules.filter((x) => x.scope !== scope), ...(b.rules as Body[]).map((x) => ({ ...x, scope }))];
      now.revisions[scope] += 1;
      return ok({ revision: `rev-${scope}-${now.revisions[scope]}`, warnings: [] });
    })),
    reply(hookRoutes.toggle, guarded('toggle', (now, b, file) => {
      const hook = now.hooks.find(same(b, file));
      if (!hook) return answers.refused(404, 'not_found');
      hook.disabled = b.disabled === true;
      return ok();
    })),
    reply(hookRoutes.remove, guarded('delete', (now, b, file) => {
      const at = now.hooks.findIndex(same(b, file));
      if (at < 0) return answers.refused(404, 'not_found');
      now.hooks.splice(at, 1);
      return ok();
    })),
    reply(hookRoutes.upsert, guarded('upsert', (now, b, file) => {
      const { event, command, matcher = '', timeout, name, description, when } = b;
      const said = { event, matcher, command, source: file, ...(timeout ? { timeout } : {}), ...(name ? { label: name } : {}), ...(description ? { description } : {}), ...(when ? { when } : {}) };
      const hook = now.hooks.find(same(b, file));
      if (hook) Object.assign(hook, said);
      else now.hooks.push(said);
      return ok();
    })),
    reply(hookRoutes.ackTrust, (r) => {
      const b = (r.body ?? {}) as Body;
      if (!sessions.has(String(b.session_id))) return answers.refused(404, 'not_found');
      if (b.hash !== 'hooks-hash-1') return answers.refused(400, 'bad_request');
      of(r).untrusted = false;
      return ok();
    }),
    reply(hookRoutes.disableAll, guarded('set_disabled', (now, b) => {
      now.disabled = b.value === true;
      return ok();
    })),
  ];
}
