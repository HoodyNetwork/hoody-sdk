// Every request the computers page may make, declared once. Nothing leaves the page except through a
// route declared here (core refuses anything else unsent).
import { REALM_LIMIT_CODE, accessRulesRoute, accountContainersRoute, aliasRoutes, computerLifecycleRoute, computerReadRoute, projectReadRoute, projectRulesRoute, computerRuntimeRoute, computerStatsRoute, containersRoute, defineRoute, myIpRoute, probeRoute, programRoutes, redeemRoute, retrySetupRoute, serversRoute, subsListRoute } from '@core';
import { DELETE_CODES, MAKE_DEFAULT_CODES } from './parts/defaultSwitch.logic';

const CREATE_BODY = [
  'name', 'server_id', 'computer_image', 'ssh_public_key', 'comment', 'color', 'realm_ids', 'hoody_kit',
  'dev_kit', 'ai', 'ramdisk', 'autostart', 'kvm', 'environment_vars',
] as const;

/** Codes a create refusal may keep: environment values are secrets, so every other text is rebuilt. */
export const CREATE_CODES = ['COMPUTER_NAME_IN_USE', 'SSH_PUBLIC_KEY_IN_USE', 'SERVER_COMPUTER_LIMIT', 'PROJECT_COMPUTER_LIMIT', 'ENV_BLOCK_TOO_LARGE', 'ENV_UNREPRESENTABLE', REALM_LIMIT_CODE] as const;

export const routes = {
  // reads
  list: containersRoute,
  // The account's computers in every realm (base host): an empty realm's "add one from another realm" picker.
  accountList: accountContainersRoute,
  projects: probeRoute,
  read: computerReadRoute,
  // A chat's local address reads the same route through core's computerRuntime (core/computerRuntime.ts).
  runtime: computerRuntimeRoute,
  stats: computerStatsRoute,
  servers: serversRoute,
  // The account's servers' AI use (the Servers cards' footer; Billing reads the same answer).
  aiUsage: defineRoute({ method: 'GET', path: '/users/me/free-ai-usage', scope: 'base' }),
  subscriptions: subsListRoute,
  // The computer's own access rules (who can open its programs). The answer holds the groups' credentials in
  // clear: secret, and the page keeps only core's reading of it (core/access-doc.ts rulesFrom).
  accessRules: accessRulesRoute,
  // The rules that apply to the computer, its project's included (parts/access.effective.ts). No secret is in it.
  accessEffective: defineRoute({ method: 'GET', path: '/computers/:id/proxy/permissions/effective', scope: 'realm' }),
  // The computer's schedules, as the Schedules page reads them: the Permissions tab asks only whether there is one.
  cronEntries: defineRoute({ method: 'GET', path: '/api/v1/cron/entries', scope: 'kit', kit: 'cron', index: 1, query: ['page', 'limit'], framed: false, maxBytes: 4 * 1048576 }),
  // The other kinds of schedules, as the Schedules page reads them: only how many there are (counts.ts).
  scriptTimers: defineRoute({ method: 'GET', path: '/api/v1/exec/schedules/list', scope: 'kit', kit: 'exec', index: 1 }),
  webTimers: defineRoute({ method: 'GET', path: '/api/v1/curl/schedule', scope: 'kit', kit: 'curl', index: 1, framed: false, maxBytes: 4 * 1048576 }),
  // What a web request program that stands still has saved, a file for each.
  webSaved: defineRoute({ method: 'GET', path: '/api/v1/files/hoody/storage/hoody-curl/schedules', scope: 'kit', kit: 'files', index: 1, maxBytes: 4 * 1048576 }),
  chatLoops: defineRoute({ method: 'GET', path: '/loops', scope: 'agent', realm: 'list', framed: false }),
  // The address this page's Hoody API sees (the access drawer's "Only my IP").
  myIp: myIpRoute,
  // changes (never retried, never resent: a lost answer is read back)
  lifecycle: computerLifecycleRoute,
  rename: defineRoute({ method: 'PUT', path: '/computers/:id', scope: 'realm', body: ['name'] }),
  setColour: defineRoute({ method: 'PUT', path: '/computers/:id', scope: 'realm', body: ['color'] }),
  // A set that adds a realm the account does not use yet may be refused by the account's Realm limit (a refusal: nothing changed).
  // `expected_realm_ids`: the set read right before the send; the API saves only while the stored set is still that one
  // (412 REALM_IDS_CHANGED, nothing saved), and refuses the check on a stored set it cannot read (409 REALM_IDS_UNREADABLE).
  setRealms: defineRoute({ method: 'PUT', path: '/computers/:id', scope: 'base', body: ['realm_ids', 'expected_realm_ids'], codes: [REALM_LIMIT_CODE] }),
  setSshKey: defineRoute({ method: 'PUT', path: '/computers/:id', scope: 'realm', body: ['ssh_public_key'] }),
  copy: defineRoute({ method: 'POST', path: '/computers/:id/copy', scope: 'realm', body: ['name', 'target_project_id', 'target_server_id', 'copy_firewall_rules', 'copy_network_rules'] }),
  // A live default is refused (403 COMPUTER_IS_DEFAULT), and so is the last live computer on the account's free server
  // (409 LAST_COMPUTER_ON_FREE_SERVER): declared, so core keeps the codes and the dialog says which.
  remove: defineRoute({ method: 'DELETE', path: '/computers/:id', scope: 'realm', codes: DELETE_CODES }),
  // The same delete on the base host (every realm), for an expired computer in a project's Computers tab: that tab reads
  // the base host, and an expired computer may be in no realm the top bar shows.
  removeBase: defineRoute({ method: 'DELETE', path: '/computers/:id', scope: 'base', codes: DELETE_CODES }),
  // The account's default computer (parts/defaultSwitch.logic.ts). Both on the base host only: the API refuses them on a
  // realm host and to a key (sign-in sessions only), so the page sends them only in a sign-in session under All realms.
  // The candidates read: the owner's own computers, which may be the default and why not, and what a delete of each
  // would still be refused for.
  defaultCandidates: defineRoute({ method: 'GET', path: '/computers/default-candidates', scope: 'base' }),
  // Make one the default (empty body; never retried, never resent: a lost answer is read back through the candidates).
  makeDefault: defineRoute({ method: 'POST', path: '/computers/:id/make-default', scope: 'base', codes: MAKE_DEFAULT_CODES }),
  create: defineRoute({
    method: 'POST', path: '/projects/:pid/computers', scope: 'realm', body: CREATE_BODY,
    secret: true, codes: CREATE_CODES,
  }),
  redeem: redeemRoute,
  retrySetup: retrySetupRoute,
  // the computer's own terminal program: one raw command, once, on pipes, in the folder `cwd` (always sent: without it
  // the program starts from its own default folder, not /). Its refusals of that folder come before anything runs.
  execute: defineRoute({
    method: 'POST', path: '/api/v1/terminal/execute', scope: 'kit', kit: 'terminal', index: 0, query: ['ephemeral'],
    body: ['command', 'mode', 'wait', 'timeout', 'cwd'], maxBytes: 1 << 20, timeoutMs: 75000,
  }),
  // the computer's own terminal program: its session list, read for the Desktop tab's desktops (desktop.ts desktopsOf)
  desktopSessions: defineRoute({ method: 'GET', path: '/api/v1/terminal/sessions', scope: 'kit', kit: 'terminal', index: 0, maxBytes: 4 << 20, timeoutMs: 15000 }),
  // The environments the terminal program offers for a desktop (a program without the route answers 404
  // and the Desktop tab offers desktop.ts DESKTOP_ENVS_FALLBACK).
  desktopEnvs: defineRoute({ method: 'GET', path: '/api/v1/system/desktop-envs', scope: 'kit', kit: 'terminal', index: 0, maxBytes: 64 << 10, timeoutMs: 15000 }),
  // Which environment runs on which display: the environments' session programs, then the display each one draws on (its
  // answer has the whole environment of the process: data.ts keeps the display's number only).
  envSessions: defineRoute({ method: 'GET', path: '/api/v1/system/processes', scope: 'kit', kit: 'terminal', index: 0, query: ['filter'], maxBytes: 1 << 20, timeoutMs: 15000 }),
  envProcess: defineRoute({ method: 'GET', path: '/api/v1/system/processes/:pid', scope: 'kit', kit: 'terminal', index: 0, maxBytes: 1 << 20, timeoutMs: 15000 }),
  // Whether the program that starts an environment is there.
  envProgram: defineRoute({ method: 'GET', path: '/api/v1/files/usr/bin/:program', scope: 'kit', kit: 'files', index: 1, query: ['stat'], maxBytes: 16 << 10, timeoutMs: 15000 }),
  // Stop desktop, step 1: stop display 1600 + N and everything on it (the program answers once it is gone: up to 25 s
  // waiting for a screenshot, then 10 s before SIGKILL). Never retried, never resent by itself.
  displayStop: defineRoute({ method: 'POST', path: '/api/v1/system/displays/:display/stop', scope: 'kit', kit: 'terminal', index: 0, timeoutMs: 45000 }),
  // Stop desktop, step 2: end desktop N's session (terminal 1600 + N), only the shell the
  // session list showed (?incarnation=). Without it the desktop's address would find the session still there and wait
  // for a display nobody starts (hoody-terminal's display redirect starts a desktop only with its session).
  desktopEnd: defineRoute({ method: 'DELETE', path: '/api/v1/terminal/:n', scope: 'kit', kit: 'terminal', index: (n: number) => n >= 1601 && n <= 9999, query: ['incarnation'], timeoutMs: 15000 }),
  // the computer's daemon: programs (the Programs tab)
  programsOverview: programRoutes.overview,
  programStart: programRoutes.start,
  programStop: programRoutes.stop,
  programRestart: programRoutes.restart,
  // A restart's receipt by its idempotency key (reads only): the one proof that a held restart applied.
  programRestartReceipt: programRoutes.restartReceipt,
  aliases: aliasRoutes.list,
  aliasCreate: aliasRoutes.create,
  aliasRemove: aliasRoutes.remove,
  // Edit an alias: its name, or the port an http/https alias goes to (core's alias edit; PATCH only, the API serves no
  // PUT here). Only the changed keys are sent; a port sent alone keeps the alias's stored program (http stays http, https
  // stays https).
  aliasEdit: aliasRoutes.edit,
  // Use your own domain: the HTTPS state of each domain pointed at an alias, and the ask to check one again (core's).
  customDomains: aliasRoutes.customDomains,
  customDomainCheck: aliasRoutes.customDomainCheck,
  programBoot: programRoutes.boot,
  // projects (the Projects view): name and colour only. Never realm_ids here: a realm change is a credential
  // question the API guards separately. The API refuses to delete a project that still holds computers (422
  // PROJECT_HAS_COMPUTERS); the Hub never sends its opt-in to delete them too. The page counts first, account-wide
  // (base: a project is the same in every realm view), so the dialog can say why before anything is sent. A lost
  // delete answer is checked by reading the project itself on the base host: only its 404 proves the delete.
  // A project made in a realm the account does not use yet may be refused by the account's Realm limit; an account
  // that holds no server may own only a few projects (PROJECT_LIMIT_REACHED).
  projectCreate: defineRoute({ method: 'POST', path: '/projects', scope: 'realm', body: ['alias', 'color'], codes: [REALM_LIMIT_CODE, 'PROJECT_LIMIT_REACHED'] }),
  projectUpdate: defineRoute({ method: 'PUT', path: '/projects/:pid', scope: 'realm', body: ['alias', 'color'] }),
  projectRemove: defineRoute({ method: 'DELETE', path: '/projects/:pid', scope: 'realm' }),
  projectComputers: defineRoute({ method: 'GET', path: '/projects/:pid/computers', scope: 'base', query: ['page', 'limit', 'include_expired', 'include_deleting'] }),
  // Also names a listed computer's project that the realm's own list lacks: that list holds only projects tagged with
  // the realm, while a computer's realms are its own (read only for such a project).
  project: projectReadRoute,
  // A project's people: every membership row with its account's username and alias. Base host, like the project
  // read above (a project is the same in every realm view); never sent on a shared-key session (projectPerms.logic.ts).
  members: defineRoute({ method: 'GET', path: '/projects/:pid/permissions', scope: 'base', query: ['page', 'limit'] }),
  // Its people changed: add one account (exactly one of user_id or username), change a member's level, remove
  // them. Base host only, like the read: the server refuses them on a realm-scoped URL or a realm-limited key.
  memberAdd: defineRoute({ method: 'POST', path: '/projects/:pid/permissions', scope: 'base', body: ['user_id', 'username', 'permission_level'] }),
  memberSet: defineRoute({ method: 'PUT', path: '/projects/:pid/permissions/:mid', scope: 'base', body: ['permission_level'] }),
  memberRemove: defineRoute({ method: 'DELETE', path: '/projects/:pid/permissions/:mid', scope: 'base' }),
  // A project's access rules: the document every computer in it inherits. It holds the groups' passwords and
  // keys, so it is secret (never cached raw: data.ts keeps rulesFrom only) and framed pages never send it
  // (public/auth/shared.js FRAMED_SENSITIVE_ROUTES). Base host only: the server refuses it on a realm-scoped URL.
  projectRules: projectRulesRoute,
  // Changed: the whole document (Only my IP, Private) or none at all (No project rules), each against the
  // version read (If-Match). Secret, framed-refused and base host only, like the read. A secret route keeps only the
  // codes it lists: SERVER_REQUIRED is the refusal while the project's owner holds no server (No project rules, the
  // DELETE, stays open).
  projectRulesSet: defineRoute({ method: 'PUT', path: '/projects/:pid/proxy/permissions', scope: 'base', secret: true, ifMatch: true, body: ['project', 'groups', 'permissions', 'default', 'enable_proxy'], codes: ['SERVER_REQUIRED'] }),
  projectRulesClear: defineRoute({ method: 'DELETE', path: '/projects/:pid/proxy/permissions', scope: 'base', ifMatch: true }),
} as const;
