> _**SDK skill · `exec` namespace** · ~33,406 tokens · hoody-sdk v1.0.13_

# `exec` — micro-services: any script or API as an instant HTTP endpoint

## Purpose

**For scripts, webhooks, jobs at fixed times, or a small API the person asked to have on Hoody Exec.** An ordinary site, page, app or API the person will open runs as a registered `daemon` program with its checked link (§ Give a checked link). A `.ts` / `.js` file written with `scripts.write` has an address at once and stays there after a restart: no server, no build, no deploy. **The script already has the Hoody SDK (`hoody`), the AI (`ai`), a shell (`$`) and a database, with no import, install or key: start from the complete script in workflow 1 instead of calling Hoody with `curl` and a token written in the file.**

**Only `.ts` / `.js` files run at an address**, never `.sh` or `.py`: write a short script that runs them with `$`, like any other program on the computer. A `.md` file beside the scripts can be read at its own address: put no secret in it.

A **public** address for a script is an alias: workflow 3, only on the person's yes, with any access rule set first.

**Scripts run as root, with full rights on the computer, and are NOT a sandbox.** Anyone who can call a script can do everything the script does: never let strangers choose what it runs.

## When to use

- A small API or endpoint the person asked to have on Hoody Exec, instead of a Node app + framework.
- A script on a schedule (`// @schedule`, workflow 2).
- **"Build a workflow"**: several steps, checks, retries and AI calls in one script. What lasts between requests is in "State between requests" in Quirks.
- Webhooks (GitHub, a payment provider, your CI; workflow 4), data jobs, tools for an AI.
- An address for a command or a Python program (example 6).
- Describe inputs / outputs in a companion `.openapi.json` file per script, auto-publish OpenAPI.
- Install and pin npm deps in the kit's one shared scripts-root `package.json` (every script uses the same versions), stream logs/metrics.

## When NOT to use

- **Untrusted-input code execution** — it's not sandboxed. Use a fresh computer (or a stricter runtime) per untrusted caller.
- Long-lived processes / supervisors → `daemon` (exec is request/response).
- Schedules that must also run while the kit is stopped → `cron`. (An Exec schedule runs as root inside the kit. It comes back after a restart of the kit or the computer; while the kit is stopped nothing fires, and missed runs are not caught up.)
- File I/O outside the scripts dir → `files`. Interactive shells → `terminal`. Computer lifecycle → `api`. Headless web → `browser`.

## Prerequisites

- Scripts dir `/hoody/storage/hoody-exec/scripts/{subdomain}/{instanceId}/` (subdomain defaults to `default`, e.g. `…/scripts/default/1/`) is service-managed; write only via `scripts.write`.
- **Global `hoody` is the SDK of this computer** (`hoody.sqlite.sql.query` gives `{ rows }`, no `.data`): no `require`, login or `withComputer()`, no token under the default allow policy. `require('hoody-sdk')` works too, with no install step; a script that declares its own `hoody` or builds `new HoodyClient(...)` (explicit config) keeps its own.
- **Account calls (`hoody.api.*`) and other computers (`hoody.withComputer(id)`, with `await`) need an account token**, which the global reads as `HOODY_TOKEN` from the script's `.env` companion (`<script>.env`, or `_default.env` of its folder); without one the call fails with `HOODY_CLIENT_NOT_CONFIGURED`. A token limited to a realm needs `HOODY_REALM=<realm_id>` in the same file, for the CLI too, else account calls get `403`. Put a token there only after the person agreed: whoever can call the script then acts with their account, so give that script a `// @token` too. A kit protected by proxy permissions takes the credential its group expects as `kitAuth` (`hoody.withComputer(id, { kitAuth })`); none is read from the environment.
- `upgrade_required` at the first use of `hoody`: the installed SDK is too old (a 1.0.0-beta copy is never updated by itself). Request the newest release with `modules.install` (the package hoody-sdk with the tag `latest`; 1.0.1 is the oldest that works), then `kit.restart`. Otherwise Exec keeps the SDK current: a newer stable release that `^` of the installed version allows becomes active at the next kit start. A version you declare in the scripts-root `package.json` limits that (an exact one stops it), and a request outside it is rejected: change the declaration first.
- The `hoody` CLI is also on `$PATH` if you'd rather shell out, but exec sets no account token. Kit commands for this computer need none; account commands and other computers do: after the person agreed (see above), put `HOODY_TOKEN=<token>` in the script's `.env` companion. A program the script starts without an `env` of its own gets the script's `process.env`, those values included.

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

These workflows are complete: an endpoint is workflow 1, a job at fixed times 2, a link for other people 3, a webhook of a service that signs its calls 4, and what went wrong 5. "Quirks & gotchas" is only for file uploads, WebSockets, `pre.js` / `post.js`, CORS, cookies, helper files, state between requests and the settings of the AI.

### 1. Write, validate, check the route

A complete script: it takes a message, lets the built-in AI summarize it, stores both in a database and answers with JSON. Copy its shape for your own.

```typescript
import { randomBytes } from 'node:crypto';

// 1. Look up the exact SDK method first: signature, parameters and an example, from the SDK copy scripts load
const found = await client.exec.sdkTypes.list({ kit: 'sqlite', q: 'sql query' });
console.log(found.data.methods.map((m) => m.signature));

// 2. Write it. Callers must send the token; without that line anyone who has the address can run the script
const token = randomBytes(24).toString('hex');
console.log(token);   // note it now: later reads show [REDACTED]
await client.exec.scripts.write({
  path: 'feedback.js',
  ifNotExists: true,
  typecheck: true,
  content: `// @token ${token}
// @timeout 60s
// @description Saves a message with a one-line summary written by the AI
if (req.method !== 'POST') return res.status(405).json({ error: 'send a POST' });
const text = req.body?.text;
if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'text is missing' });

let summary;
try {
  summary = (await ai.generate('Summarize in one short line: ' + text)).text;   // built in: no key, no import
} catch (e) {
  return res.status(502).json({ error: 'the AI did not answer: ' + e.message });
}

const db = 'feedback';   // /hoody/databases/feedback.db, kept across restarts
await hoody.sqlite.kit.getHealth();   // starts the database service if it sleeps and waits for it
await hoody.sqlite.sql.run({
  db, create_db_if_missing: true,
  sql: 'CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, at TEXT, text TEXT, summary TEXT)',
});
const { rows } = await hoody.sqlite.sql.query({
  db,
  sql: 'INSERT INTO messages (at, text, summary) VALUES (?, ?, ?) RETURNING id',
  params: [new Date().toISOString(), text, summary],
});
return { id: rows[0].id, summary };   // an object is sent as JSON
`,
});

// 3. Check the route (this does not run the script): matched must be true, scriptPath the file you wrote (the resolvedPath of step 2: default/1/feedback.js)
const route = (await client.exec.routes.resolve({ path: '/feedback' })).data;
if (!route?.matched || route.scriptPath !== 'default/1/feedback.js') throw new Error('not your script answers there');      // the type has scriptPath only after `matched`
console.log(route.scriptPath, (await client.exec.scripts.read({ path: 'feedback.js' })).data!.content);   // the stored text

// 4. Only when the person asked you to run it:
const r = await client.exec.run('feedback', {
  method: 'POST',
  headers: { 'X-Token': token },
  body: { text: 'The invoice page is slow on my phone.' },
});
console.log(r.data);   // { id: 1, summary: '...' }
```

1. **Already there, without import or key.** `hoody`: every kit of this computer (`hoody.files.readText(path)`, `hoody.files.upload(path, text)`, `hoody.sqlite.sql.query({ db, sql, params })`, `hoody.curl.run({ url, method, json })`, `hoody.notifications.send({ display: '1', summary, body })`, …). `ai`: `(await ai.generate(prompt)).text`, `(await ai.object({ schema: z.object({ … }), prompt })).object`, `return (await ai.stream(prompt)).textStream`. `$` runs a program, `fetch` calls any URL, `Database` is `bun:sqlite`; `fs`, `path`, `crypto`, `z`, `axios`, `cheerio`, `dayjs`, `lodash`, `yaml` and `jwt` are loaded too, and any other npm package installs itself at its first `require`. `metadata.query` holds the query and route parameters (`req.query` does NOT exist), `shared` is memory between requests (lost on restart), `process.env` the environment variables set on the computer and the values of the script's own `.env` file (workflow 4), which win; a key that is already set on the computer needs no second copy. **Most kits start on their first request.** A read waits for that; a call that writes can fail once with `502 BACKEND_GATEWAY_ERROR`, so first await `hoody.sqlite.kit.getHealth()` (with the name of that kit), as the scripts here do.
2. **What it answers.** A returned object is JSON, a string is text or HTML, nothing is 204; `res.status(400).json({ … })` sets a status. To stream, return an async generator, or `return res.sse(async (send) => { await send({ data: … }); })` for server-sent events. An error you do not catch is a 500 with the message `VM Error in script '<name>': …`. `// @timeout 60s` ends the waiting with a 504, not the work itself; without the line the limit is an hour. **Give a time limit its unit** (`60s`, `5m`): a bare number is milliseconds.
3. **Scripts and every program they start run as root, and `HOME` is not set: write full paths (`/home/user/...`).** `~/papers` is the error `ERR_TILDE_PATH` in `fs`, `Bun.file`, `Bun.write` and `Database` (`fs.existsSync` and `.exists()` just say `false`), and in a command it is another folder, like `$HOME/papers`; a `.env` file cannot set `HOME` or `PATH`. A file written with `hoody.files.upload` belongs to `user`; one written with `fs` or by a program belongs to root, so hand it over with ``await $`chown user:user ${file}` ``.
4. **A write replaces a file of that name without asking.** `ifNotExists: true` refuses instead (409: choose another name). To change a script, `scripts.read` it first, then write without that switch and set `ifRevision` to the `data.revision` you read: if the script changed since, you get `409 REVISION_MISMATCH` and nothing is written. A `.env` file has no history: what you overwrite there is gone. Single keys: `client.exec.env.updateKeys({ scriptPath, scope: 'script', set, ifRevision })` with that file's `files[].revision` from `env.listKeys` (`null`: no file yet).
5. **The type check finds wrong SDK calls before the script runs.** `typecheck: true` answers 400 with line and message in `details.validation.typecheck.diagnostics`, often with the methods that do exist (`hint.candidates`). The first check installs the compiler and can take minutes, longer than your call waits: after a timeout read the script back for a few minutes. Written means that your new text is there: before that you get a 404, or the old text of a script you change. If it does not come, the check may have refused it: send the same write again and read its answer. A check that cannot run does not stop the write (`typecheck.error` says why). Missing directories are created and the syntax is checked by default; a failed check is 400 with the report in `details.validation`.
6. **Give the person the address only after the route check.** With the Hoody Agent's own `hoody_exec_*` tools: write and validate, then call `hoody_exec_routes` with `action: "resolve"` and the path you mean. Go on only when the answer has `matched: true` and as `scriptPath` the file you wrote, in its long form (`default/1/feedback.js`); give its `script_url.private_url` exactly as returned and say it is not checked. Never invoke a script just to prove its link: running it does its real work. That address is for the computer's owner; anyone else gets an alias (workflow 3).
7. The address is the file's path without its extension, straight after the host, never `/api/v1/exec/…`: `users/[id].js` answers at `/users/42`, and the route check names its pattern `/users/[id]`.

### 2. Run a script on a schedule

A complete scheduled script: every night it packs a folder, and when that fails the person gets a notification and the history says `error`.

```typescript
import { randomBytes } from 'node:crypto';

const jobToken = randomBytes(24).toString('hex');   // the script has an address too; the schedule itself needs no token
await client.exec.scripts.write({
  path: 'backup-projects.js',
  ifNotExists: true,
  typecheck: true,
  content: `// @token ${jobToken}
// @schedule 0 3 * * *
// @schedule-timeout 10m
// @description Every night at 03:00 UTC: packs /home/user/projects into /home/user/backups
const source = '/home/user/projects';   // full paths: ~ and $HOME are not /home/user here
const file = '/home/user/backups/projects-' + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + '.tgz';   // with the time: a second run replaces nothing
const part = file + '.part';
try {
  await $\`install -d -o user -g user /home/user/backups\`;
  await $\`tar -czf \${part} -C \${source} .\`.quiet();   // $ throws when a program ends with an error code
  await $\`chown user:user \${part}\`;
  fs.renameSync(part, file);                          // only a complete archive gets the real name
  return { file, bytes: fs.statSync(file).size };
} catch (e) {
  const why = e.stderr?.toString().trim() || e.message;
  await hoody.notifications.kit.getHealth()           // starts the service if it sleeps and waits for it
    .then(() => hoody.notifications.send({ display: '1', summary: 'Nightly backup failed', body: why.slice(0, 900), urgency: 'critical' }))
    .catch((n) => console.error('the notification failed too:', n.message));
  throw new Error('backup failed: ' + why);           // without a throw the run counts as ok
}
`,
});
console.log((await client.exec.schedules.list()).data.schedules);   // it is registered: nextFire

// Run it once now, through the schedule. This does the real job.
const run = await client.exec.schedules.run({ scriptPath: 'backup-projects.js', force: true });
console.log(run.data.status, run.data.error);   // 'ok', or 'error' and the thrown text
console.log((await client.files.list('/home/user/backups')).data!.paths);   // look at the result itself

// Later: what happened at night
console.log((await client.exec.schedules.listHistory({ scriptPath: 'backup-projects.js', limit: 5 })).data.entries);
```

1. **The times are UTC**, in 5 fields (`minute hour day month weekday`) or as `@hourly`, `@daily`, `@weekly`; one `// @schedule` per file. A fixed UTC hour moves by one hour for the person when their clocks change: for 08:00 in Berlin all year write `// @schedule 0 6,7 * * *`, and return first thing when it is not 8 in `Europe/Berlin`. Every `scripts.write` registers the file again (`schedules.reload` is only for files changed some other way). Without `// @schedule-timeout` (or `// @timeout`) a run gets 30 seconds; at the limit it is recorded as `timeout`, but the script and the programs it started are not stopped, and the next run can start beside them: set the limit above the longest run.
2. **Run it once through the schedule and look at the result itself**, not only at `ok`: `ok` means nothing was thrown. `notes` in the answer and in the history names a program the script started that failed all the same. That run does the real job: if it sends, orders, pays or deletes and the person did not ask for a run, ask first. If your own call times out, the run goes on: read the history.
3. **A program that fails must fail the script.** `$` throws by itself; after `.nothrow()`, `spawnSync` or `spawn`, test the exit code and `throw`. A `res.status(500)` does not count as a failure in a scheduled run.
4. A run has no caller: `req.body` is `null`, `metadata.trigger` is `'cron'`, and `fetch('/x')` with a relative address throws. A run that is still going when the next one is due makes that one drop out; runs missed while the computer or the kit was off are not caught up. After a restart of the computer the schedule comes back by itself.
5. Because of the `// @token`, web callers without it get 401 and `schedules.run` needs `force: true`. The notification reaches the devices on which the person turned alerts on (→ see `notifications`); the history keeps the error either way.
6. Stop it, keeping the script: `client.exec.magicComments.update({ path: 'backup-projects.js', comments: { schedule: '' } })`; then `schedules.list` no longer shows it. Or delete the script you wrote, keeping a copy for 30 days: `client.exec.scripts.delete({ path: 'backup-projects.js', confirm: 'true', keepCopy: true })`. Archives of earlier nights stay, and nothing deletes old ones: tell the person.

### 3. Give a script a public address

Only on the person's yes to this script being public; a yes to building it is not that yes. With the Hoody Agent's tools make an alias only through `hoody_exec_aliases`, and use `hoody_proxy_permissions_get` / `hoody_proxy_permissions_set` for access rules. Never give out the `exec-1` address: under the default policy it also opens the management API, which writes and runs scripts as root.

1. **Decide first who may use it: the alias is open as soon as it exists.** For programs that can send a header, the script's `// @token` is enough (workflow 1). For people with a browser, set a password on `exec` BEFORE you create the alias. That rule covers every script on this computer, their other links and webhooks, your own calls to this kit and a script's `hoody.exec.*` calls included, so tell the person. Read the rules (write with the `file_version` you read, also when there are none) and take a group name like `site-01-login` (up to five digits) that is not in them yet: a write replaces the group of that name, and the read hides other names that only the project uses. Take no password of exactly 64 hex characters (`openssl rand -hex 32`): it is taken for a ready-made hash, and the login fails. A group there that already opens `exec`, also by `*`, still opens it without the password: ask who keeps access.

```typescript
const proxy = client.api.computers.proxy;
const rules = (await proxy.getEffectivePermissions(computerId)).data;   // no passwords in it; look at rules.groups before you write
const group = await proxy.setPasswordGroup(computerId, 'site-01-login', { username, password, salt }, { ifMatch: `file:v${rules.file_version ?? 0}` });
await proxy.setGroupPermission(computerId, 'site-01-login', { program: 'exec', access: true }, { ifMatch: `file:v${group.data.file_version}` });
```

2. With a password rule, first GET `/api/v1/exec/scripts/list` on the `exec-1` host without the password until it answers 401 (never the script itself: that runs it): the old rules can still count for up to 90 seconds. Still no 401 then? Stop, create no alias, and read the effective rules again. After the 401 create the alias: `client.api.proxy.aliases.create({ computer_id, program: 'exec', target_path: '/<script>', alias: '<name>' })`. The `url` in the answer, `https://<alias>.{server_name}.computers.hoody.com`, is the address to give. `409 ALIAS_IN_USE`: take another name, never take over the other alias.
3. With the password rule everybody else gets 401. A token, JWT or IP group also needs the `default` policy `deny`, which closes every other link without a grant of its own, the owner's included: only when the person asked for that. Never remove or replace existing rules to do this.
4. **What the alias opens.** An exec alias that leaves `allow_path_override` out is pinned to the script: it answers at the alias root and at `/<your-script>`, with the visitor's method, body and the query keys the target does not set; any other path is `404 ALIAS_PATH_PINNED`. Set `allow_path_override: true` only when callers need other paths: the alias then opens EVERY script of the kit, all but the management API under `/api/v1/exec/` (`404 ALIAS_PATH_PROGRAM_API`). For an uptime check, pin an alias to `/api/v1/exec/health`; never pin one to another management endpoint: writing, running and deleting scripts would be public. An alias keeps the value it was created with: before you share an old link, check its `allow_path_override` in `client.api.proxy.aliases.list()`.

### 4. A webhook that checks who is calling

GitHub and many other services sign each call with a secret you share with them. This script refuses every call whose signature is wrong; the secret stands in its `.env` file (`webhook.env` for `webhook.js`), never in the code. At GitHub choose the content type `application/json`: with the form type the event is a string in `req.body.payload`, so this script answers 200 but logs no `ref`. GitHub's first call is the test event `ping`, which has no `ref` either.

```typescript
import { createHmac, randomBytes } from 'node:crypto';

await client.exec.scripts.write({
  path: 'webhook.js',
  ifNotExists: true,
  typecheck: true,
  content: `// @description Receives GitHub push events; a call without the right signature gets 401
const secret = process.env.WEBHOOK_SECRET;
if (!secret) return res.status(500).json({ error: 'WEBHOOK_SECRET is not set' });
const sig = String(req.headers['x-hub-signature-256'] || '');
const want = 'sha256=' + crypto.createHmac('sha256', secret)
  .update(req.rawBody || Buffer.alloc(0)).digest('hex');   // the bytes as received, never req.body
const a = Buffer.from(sig), b = Buffer.from(want);
if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'bad signature' });

const event = req.headers['x-github-event'];   // from here on the call is genuine
console.log(event, req.body?.ref);
return { ok: true };
`,
});
const secret = randomBytes(32).toString('hex');
console.log(secret);   // enter this one at the sender
await client.exec.scripts.write({ path: 'webhook.env', content: `WEBHOOK_SECRET=${secret}`, ifNotExists: true });
const route = (await client.exec.routes.resolve({ path: '/webhook' })).data;
if (!route?.matched || route.scriptPath !== 'default/1/webhook.js') throw new Error('not your script answers there');

// Try it, signed like the sender does. This runs the script.
const body = { ref: 'refs/heads/main' };
const signature = 'sha256=' + createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
const reply = await client.exec.run('webhook', {
  method: 'POST', body, headers: { 'X-GitHub-Event': 'push', 'X-Hub-Signature-256': signature },
});
console.log(reply.data);   // { ok: true }
```

- The sender needs an address of its own: the alias of workflow 3 for `/webhook`, on the person's yes.
- Another service: take its header name and its way to sign from its own documentation. A service that cannot sign: a `// @token` line (workflow 1) instead of the check; it sends the token as header `X-Token`, or as `?token=` in the address.
- `req.body` is the parsed JSON; written out again it no longer has the sender's bytes, so only `req.rawBody` fits the signature.

### 5. What went wrong: calls, runs, logs

- **The last failed calls of one script**: `client.exec.logs.listExecutions({ scriptPath: 'feedback.js', status: 'failed', limit: 10 })`, each with time, status, first error line and `executionId`. What that one call logged, its `console.log` lines too (the last 100 lines; `lines` takes up to 10000): `client.exec.logs.get({ executionId })`. `failed` means 500 and above, or a call cut off because the service stopped: a 400 or 404, a 401 the script itself sent, as in workflow 4, or a 499 (the caller hung up) is listed only without `status`. One page looks through at most 500 calls and can be empty although older ones failed: while `next` is not null, ask again with `before` set to it. Not in this list, but in the log file `access/access.log` (time, address, status): a call refused for its `// @token`, and a 500 because the script does not compile (the answer is a page titled `500 Script Compilation Error`, or with `Accept: application/json` JSON with `details.code` `SCRIPT_COMPILE_ERROR`).
- **The last runs of a schedule**, without starting one: `client.exec.schedules.listHistory({ scriptPath: 'backup-projects.js', limit: 10 })`. Each entry has `ts` (when the run ended, UTC), `durationMs`, `status` (`ok`, `error`, `timeout`, …), `error` and `notes`.
- What runs now: `kit.listRequests`. A run past its time limit is no longer in it, but can still be working (scheduled ones count in `cron.active` of `kit.getStats`). Follow a log live: example 4. Counters: example 5.
- After a change of the file the next call runs the new text. `client.exec.cache.clear` with `hostname` (optionally with `execId`) or `clearAll: true` (the host name alone: all its exec IDs) drops what `// @mode worker` scripts and helper files keep in memory; `shared` survives unless you add `clearState: true`.
- All scripts share one `package.json`: a package version you change there changes for every script (example 1 pins one).

## Quirks & gotchas

- **Other shapes of a script.** Code at the top level with a `return` is the normal one; `module.exports = async (req, res) => …` and many `export default` forms work too. A script may also export one function per HTTP method (`export async function GET(request)`, `POST`, …; the first argument is a Web `Request`): `HEAD` falls back to `GET`, `OPTIONS` is answered automatically, and any other method without an export answers 405 with `Allow`.
- **Reads redact secrets.** `scripts.read` replaces the values of `// @token` and `// @ai-key` lines with `[REDACTED]`. Writing that content back keeps the stored secret for each placeholder, counted from the top: a placeholder on the second `// @token` line gets the second stored token, whatever stands on the first, so to remove or reorder one of several, or to add one above another, write the real values; a placeholder with no stored secret to restore is refused.
- `req.rawBody` (workflow 4) needs no directive. A script that declares `// @rawBody` (or `// @rawBody true`) gets neither `req.body` nor `req.rawBody`: `req` stays the raw request stream, and you read it yourself. `// @rawBody false` is the normal parsing; with any other text after `// @rawBody` the line is ignored. `GET` and `HEAD` bodies are never read.
- `scripts.delete` needs `confirm: 'true'`. With `keepCopy: true` the answer names the kept copy in `kept.version`, and for 30 days `client.exec.scripts.restore({ path, version, ifRevision: null })` puts it back; a file over 1 MiB, or no room left for copies, refuses the delete with 409. Without a copy the file is gone.
- **Import an SDK only under an unused exec ID of its own:** `client.exec.sdks.import({ execId: 'petstore', source_url })`. Left out, it is the one of the address you call: `1`, the folder of all your normal scripts. Deleting an SDK removes its whole folder, your own scripts in it too, and keeps no copy: never delete `1`. (Only a computer restarted since the update of January 2, 2027 keeps your own files and those you changed: don't count on it.)
- `scripts.write` defaults `createDirs:true`, `validate:true`. `.md`/`.yaml`/`.env`/any other non-`.ts`/`.js`/`.json` extension skip; `.json` JSON.parse; only `.ts`/`.js` full pipeline.
- Call a script at its bare path (`POST /greeting`), NOT `/api/v1/exec/...`. From the SDK: `client.exec.run('greeting', { method: 'POST', body, query, headers })` (`method` defaults to `GET`); the script's own answer is `.data`, and `kitAuth` and `ApiError` work as in every other call.
- `computers.proxy.listServices` returning `[]` is normal (it lists only services named in proxy permission rules or hooks).
- `schedules.run` and `schedules.listHistory` scope a relative `scriptPath` by the kit URL you call, like `scripts.write`: through the `exec-1` kit URL, `tick.js` means `default/1/tick.js` (the `scriptRel` of `schedules.list`), and a path that already starts with `default/1/` is kept as is. An absolute `scriptPath` is used as given (history converts it to the root-relative form); a script at the scripts root, outside any deployment folder, is reachable from a deployment URL only by its absolute path.
- `scripts.write`/`delete` accept optional `execId` + `subdomain`; query wins.
- `magicComments.update` and `magicComments.get` resolve `path` like `scripts.write`: through the `exec-1` kit URL, `tick.js` is looked up as `default/1/tick.js` first (the `execId` / `subdomain` parameters pick another deployment), then as given relative to the scripts root, so the root-relative `default/1/tick.js` (the write's `resolvedPath`, or its `path` in `scripts.list`) also works; the first that exists is used, and none answers 404 `Script not found`.
- `magicComments.updateMany` with neither `directory` nor `execId` edits the calling deployment's own tree (`default/1` through `exec-1`); a `directory` resolves like a script path (under the calling deployment's tree first, then relative to the scripts root). It edits only `.ts` files unless you pass `extension: '.js'`.
- `magicComments.update` sets `// @schedule` (`comments.schedule`; an empty string removes it; `@monthly` and `@yearly` work too). A scheduled run without `// @schedule-timeout` uses `@timeout`, else 30 s. The update starts the schedule refresh and does not wait for it: confirm the registration with `schedules.list` and its `nextFire`.
- A `@schedule` fire bypasses the script's `@token`, and a script that also declares `@websocket` is not registered (`schedules.listHistory` records it as `incompatible`). The `curl` kit's schedules take 6 fields (seconds first); the `cron` namespace takes 5, in the computer's own crontab.
- **The built-in AI needs no provider, base URL or key of yours.** In scope: `ai`, `openai` (provider factory), `model` (the default model), `generateText`, `streamText`, `generateObject`; `// @ai false` turns them off. Default model: **`hoody-ai/hoody-free`**. `// @ai-key <custom-tag>` replaces the built-in key. `// @ai-model <provider/model>`, `// @ai-temperature 0.7` and `// @ai-max-tokens 2048` set the defaults of the `ai` helpers. What a model costs and what happens without wallet credit is decided by the AI service. A paid model spends the person's AI credit, on every call by anyone who has the address: use one only after their yes to the most it may cost. A token limited to realms cannot read the AI balance (403 `REALM_TOKEN_ACCOUNT_MONEY`): treat the credit as unknown, keep the free default, and let the AI service decide when the user asked for a paid model.
- **How the built-in AI is called.** `ai` is a name in the script's own scope, not a global: `globalThis.ai` is undefined, a module the script imports does not see it (pass `ai` in), and `pre.js` / `post.js` get no AI helpers. Every helper returns a result object, never a bare string (workflow 1, note 1). `ai.generate` also takes `{ prompt, system, messages, model, temperature, maxTokens }`. `<script>.system.md` beside the script, else `_system.md` in the same directory, is the default `system` of `ai.generate` / `ai.stream` / `ai.object` (never read it yourself); an explicit `system` option replaces it, and the raw `generateText` / `streamText` / `generateObject` get none, so pass `system` to them yourself. `@ai-model` also picks the injected `model` that `generateText({ model, prompt })` takes.
- **State between requests.** The script body runs again on every request, so its top-level `let` / `const` / `Map` start empty each time. `shared` is one object per deployment (`<hostname>/<execId>`), the same object for every script of that deployment, kept between requests in both modes. `// @mode worker` additionally keeps `globalThis` values between requests (one VM per deployment, shared by its worker scripts); the default serverless mode builds a fresh VM per request. Both are memory only: lost on restart, and dropped together when the kit evicts an idle deployment from its bounded cache (`--vm-cache-cap`, default 1000 deployments). Keep anything that must last in `bun:sqlite` (`Database` is predefined), the `sqlite` kit or the `files` kit.
- **Reading or setting `shared` from outside a script.** `client.exec.store.get` / `set` must name the deployment the script runs in. On a computer's normal `exec-1` address the hostname is `default` and the exec ID is `1`: `client.exec.store.set({ hostname: 'default', execId: '1', path: 'settings', value: { theme: 'dark' } })`, and scripts read it as `shared.settings`. A value stored under the computer's address, or under `default` without the exec ID, is accepted, but no script on that address reads it.
- **Streamed text needs its type.** A stream goes out as `text/plain` with no charset, and a browser then shows `ü` as other characters. Set it first: `res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return (await ai.stream(prompt)).textStream`.
- **Request body.** `req.body` is parsed JSON, a urlencoded form as an object (a repeated key keeps its last value), or for `multipart/form-data` the text fields only; any other content type is a Buffer. Uploaded files are in `req.files`, one entry per file (empty files and repeated field names included): `{ fieldName, filename, type, size, data }` with `data` a Buffer and `type` the MIME type the runtime reports: from the part's declared Content-Type or from the filename, depending on the Bun version (`a.pdf` sent as `text/plain` gave `application/pdf` on Bun 1.4.5 and `text/plain` on 1.5.0), and `""` when neither says anything. The sender chooses both, so check the bytes when the type matters.
- **`pre.js` / `post.js` are per directory.** They run around each HTTP request to a script in their own directory (its `index` included) and never for subdirectories or parent directories, so `admin/pre.js` does not guard `admin/deep/x.js`. `.ts` works too, but where both are there only the `.ts` one runs: look before you add a guard. They also run around each `@schedule` fire of a script in their directory: the fire has no client-supplied headers and `req.body` is `null`, so a header guard like the `X-Admin-Key` check in example 8 stops the scheduled script (its run still says `ok`). To let scheduled fires through such a guard, test `metadata.trigger === 'cron'` before the header check, or keep scheduled scripts in a directory without the guard. A non-null return from `pre.js` (or a response it already ended) skips the script; to pass data on, set it on `req`. `post.js` receives the script's return value as `mainResult`, and a non-null return replaces the response. `post.js` still runs after a script that answered with `res.json()` / `res.send()`, but that answer stays as sent and `res.setHeader` then throws: check `res.headersSent` before touching the response. `post.js` also runs after a `pre.js` stop, with the `pre.js` value as `mainResult` (return nothing to keep it). A WebSocket connection runs `pre.js` once, before the handshake (never per message, never `post.js`): a non-null return or a started or ended `res` refuses the upgrade with that error status (else 403) and no socket opens (`req.body` is `null` on an upgrade, so body-reading checks must allow for it); what it sets on `req` reaches `ws.open(socket, req)`; `// @websocket-pre false` in the socket script skips it.
- **WebSocket scripts register handlers; they do not handle upgrades.** Both `// @websocket` and `// @mode worker` are required, or the socket is closed with `4400`. Assign `ws.open = (socket, req) => …`, `ws.message = (socket, data) => …`, `ws.close = (socket, code, reason) => …` (or `ws.on('message', …)`); never start a `ws` server or call `handleUpgrade`. The script body runs when the first socket connects, with `metadata.method === 'WEBSOCKET_INIT'`: once per script, or for a dynamic route once per route value while it has sockets (after that room's last socket closes, the next connection runs the body again with fresh variables; a changed script file serves new sockets from a fresh run with its own handler and connection pool, so a broadcast from one run does not reach the other; an HTTP request uses the pool currently registered for the script, and handlers it assigns replace that pool's handlers, so register them only when `metadata.method === 'WEBSOCKET_INIT'`). Its top-level variables are shared by all sockets of that run, and its `req` / `metadata` are the first socket's request (`metadata.query` its query string alone, `metadata.parameters` its route params), so read each socket's own query from `socket.data.query` (or the `req` that `ws.open(socket, req)` receives) and keep per-connection state on `socket.data` (which also holds `headers`, `ip`). `data` is a string for text frames and a Buffer for binary ones; `socket.send` / `ws.broadcast(data, exceptSocket?)` send a plain object or array as JSON text and a string, Buffer or other binary value as given. An HTTP request to the same script re-runs the body and sees the same `ws.connections` / `ws.broadcast`.
- **Helper files and other directives.** Load a file of your own with `const { x } = await import('./lib/x.js')` or `require('./lib/x.js')`; the path counts from the file that says it. The helper exports with `export function x` or `module.exports = { x }`; a bare `module.exports = fn` arrives as `.default` of the `import`. A helper sees the script's `fetch` and `process.env`, and its own top-level variables are kept between requests, in memory like `shared`, separate per exec ID. A helper path counted from the wrong directory may still load, with a warning that names the path to write. The script's `process.env` is the kit's environment, then the computer's own variables, plus every `_default.env` from the scripts root down to the script's directory, then the script's own `<name>.env`, merged per variable (the nearest file wins). `__dirname` and `__filename` are not defined in the script itself (using one throws), and a relative path is not resolved from the script's directory: in the script and its helpers, `new Database('app.sqlite')`, `fs.writeFileSync('x.json', …)`, `Bun.write` and `process.cwd()` use the deployment's own data directory (persistent, separate per exec ID). Read a file that sits beside the script with `fs.readFileSync(require.resolve('./data.json'), 'utf8')`, or build its path from `import.meta.dirname`. Helpers that import each other in a circle as ES modules do not get the script's `process.env` and are shared by every deployment: break the circle, or use `module.exports`. `// @description …`, `// @tags a,b` and `// @label x` only describe the script for `scripts.list` (which filters on `label` / `tags`) and change nothing at runtime. `// @enabled false` answers 404 without running the script; repeat `// @token` to accept several tokens; a caller sends the token as `Authorization: Bearer`, as the password of `Authorization: Basic`, as `X-Token` or as `?token=`, and only the first token found in that order is compared (a wrong Bearer token fails even beside a good `X-Token`; an `Authorization` header with another scheme, or a Basic value without a password, is skipped); `@token` takes one word (the rest of the line is ignored, with a warning). `return { status: 301, body }` answers 200 with that object: set a status with `res.status()`.
- **`cookie` is v2.** `const { parseCookie, stringifySetCookie } = require('cookie')`: `parseCookie(req.headers.cookie ?? '')` reads cookies, `stringifySetCookie({ name: 'sid', value: 'abc', httpOnly: true, path: '/' })` writes one (`stringifySetCookie(name, value, options)` works too). The v1 `cookie.parse(header)` and `cookie.serialize(name, value, options)` also work in scripts (`require`, `import`, the preloaded `cookie`).
- **URL, query and CORS.** `req.url` is the path and query (`/x?a=1`), not a full URL. `metadata.query` is decoded like a form (`+` is a space) and keeps only the last value of a repeated key. On HTTP requests route params are merged into `metadata.query` and `metadata.parameters` (and a socket's `socket.data.query`) over query keys of the same name, so for the query string alone use `new URL(req.url, 'http://x').searchParams` (`.getAll('key')` for every value). By default each response reflects the caller's `Origin` and sends `Access-Control-Allow-Credentials: true`; `// @cors-credentials false` keeps the reflection without it. With any `@cors` line (`*` reflects any origin, `https://app.example` one origin, `none` blocks), credentials are sent only with `// @cors-credentials true`. For a literal `Access-Control-Allow-Origin: *`, call `res.setHeader('Access-Control-Allow-Origin', '*')` and add `// @cors-credentials false`: the policy is applied before the script runs, so the script's header is sent as set, but without that line `Access-Control-Allow-Credentials: true` goes out beside it and browsers refuse the pair on a credentialed request. These directives shape the script's own responses: an ordinary `OPTIONS` preflight is answered by the kit's global policy (reflected origin, credentials) and never reaches the script (platform hook dispatch is the exception).
- **`.md` URLs serve Markdown files, never scripts.** `/guide.md` serves the file `guide.md` as `text/markdown`, behind the `@token` of `guide.ts` / `guide.js` beside it; a script named `guide.md.ts` is never reached. (A proxy hook names its target script, so it can still run one for a `.md` URL.)

## Common errors

- **Error body.** A management API error (`/api/v1/exec/…`) is `{error, code, details, timestamp}`: `error` is the message quoted on this page, the top-level `code` only restates the status (`ERROR_400`, `ERROR_409`), and a named code (`INVALID_PATH`, `REVISION_MISMATCH`, …) is `details.code`, beside that refusal's other fields (`details.validation`, `details.path`). So `ApiError.code` is `ERROR_<status>`: read the named code from `err.details?.code` (not every refusal has one).
- `400 Script validation failed` — the report is `details.validation`; fix it, or skip the checks with `validate:false`.
- `409 File already exists` on a create-only write: the name is taken, choose another.
- `403 script has @token …` from `schedules.run`: send `force: true`.
- On a new computer Exec installs the SDK when it first starts. Until then, usually for one to eight minutes, the lookup of workflow 1 step 1 answers `404 SDK_NOT_INSTALLED`: ask again every 20 seconds, for at most 10 minutes. If it still says so, tell the person that the install did not finish.
- `503 PACKAGE_INSTALLING` on a script's first call: a package it needs (`packages`) is still being installed and the script has not run, so ask again after the seconds in `Retry-After`. After a `504` "Script timeout" it may have done part of its work: never repeat a script that writes without looking first.
- Inside a script, an error with `code` `HOODY_SDK_INSTALLING`: the SDK is being installed, try again in a moment; `HOODY_CLIENT_NOT_CONFIGURED`: an account call without `HOODY_TOKEN` (Prerequisites).
- `relative fetch() is not available in cron context`: a scheduled run has no address of its own, write the full URL.
- `400 confirm=true parameter required for safety`.
- `403 Path is excluded from access` — some segment of the path is a reserved directory name: `node_modules`, `.git`, `.hoody-cache`, `_sdk` or `_hoody`. The check is per segment and applies at any depth, so `api/node_modules/x.ts` is refused as surely as `node_modules/x.ts`.
- `400 Invalid JSON` on `.json` — `validate:false` bypasses.

## Related namespaces

- `files` (FS outside scripts dir), `cron` (also runs while the Exec kit is stopped), `notifications` (alerts on the person's devices), `sqlite` (the databases scripts write), `terminal`, `daemon` (`kit.restart` restarts the exec kit only; `shared` state, open WebSockets and requests still running after the drain time are lost, for every script of the computer), `proxyLogs` (edge vs kit logs).

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `computers.get` (`client.api.computers.get(computerId)`) first. A script that calls the AI is in workflow 1, a scheduled one in workflow 2, a webhook in workflow 4.

- The file names are examples, so the writes are create-only: at `409` choose another name. A script without a `// @token` line runs for anyone who has its address.

### 1. Pin npm deps — `modules.test` → `modules.install` → `packages.pin`

**Goal:** install `left-pad`, make sure the kit's package.json declares it, then pin it to an exact version so future installs are deterministic.

**Step 1 — check.** Returns `installed[]` and `missing[]` per module so you can decide what to install.

```typescript
const r = await client.exec.modules.test({ code: 'const leftPad = require("left-pad");' });
console.log(r.data!.missing);
```

**Step 2 — install.** `modules` accepts a string or array; specs may pin (`"left-pad@1.3.0"`).

```typescript
await client.exec.modules.install({ modules: ['left-pad'] });
```

**Step 3 — declare it.** `modules.install` skips npm when a usable copy already resolves, so it does not always add a declaration, and `packages.pin` pins only what `dependencies` declares. Read the manifest; only when it has no `left-pad` entry, add a range for it (an update overwrites the version that every script uses). A `404 package.json not found` on the read (and on the update or pin) means no install has created the manifest yet: create it with `packages.manifest.create` first.

```typescript
const m = await client.exec.packages.manifest.get();
if (!m.data!.dependencies?.['left-pad']) {
  await client.exec.packages.manifest.update({ dependencies: { 'left-pad': '^1.3.0' } });
}
```

**Step 4 — pin to exact versions.** Each declared range is replaced by the version actually installed, provided it satisfies the range. For a range, a package that is not installed, or whose installed version falls outside the range, is listed under `unpinnable` with the reason instead; so is a selected package that `dependencies` does not declare (`"not declared in dependencies"`). Read `unpinnable` in the answer rather than assuming the pin took. A declaration that is already an exact version is left as it is, without checking that it is installed.

```typescript
await client.exec.packages.pin({ packages: ['left-pad'] });
```

### 2. Validate-only flow + magic comments

**Goal:** lint a script (and its magic comments — `@cors`, `@timeout`, `@description`, `@schedule`, `@token`, `@websocket`, …) BEFORE writing it. Useful in CI / pre-commit / LLM-output gating. (`@method` / `@route` are not directives — HTTP method dispatch is per-handler logic.)

```typescript
const code = `// @cors *
// @timeout 5000
// @description Greeting handler
module.exports = (req, res) => res.json({ hi: 1 });`;
const v = await client.exec.scripts.validate({ code });
const m = await client.exec.magicComments.validate({ code });
console.log(v.data!.valid, m.data!.magicComments);
```

**Decide by `publishable`**: `true` means `scripts.write` would accept the code (give the check the `language` of the file's ending, `js` or `ts`: without it, TypeScript passes that a `.js` file refuses), and `blocking` lists what it would refuse (`[{type, message}]`). `valid` is stricter: a `require()`d module that is not installed yet makes it `false`, while `scripts.write` only warns and the runtime installs it on first execution. `results.{syntax,typescript,dependencies}` tell which check failed. Magic comments never make a script invalid: a directive whose value cannot be used is reported in `results.magicCommentWarnings` (or `warnings` from `magicComments.validate`), so read those too. Most such values leave the earlier valid value or the default in effect, but an invalid `@enabled` value disables the script. A versioned import such as `require('lodash@4')` is refused at runtime although `publishable` stays `true` (`results.dependencies.invalidModules` lists it): import the bare package name, declare the version in the scripts-root `package.json` (`packages.manifest.update` with `dependencies`) and install a copy that satisfies it (`packages.install`; `packages.pin` as in example 1).

### 3. Auto-publish OpenAPI for your scripts

**Goal:** your scripts get route entries in a single OpenAPI 3.0 document the proxy can serve. By default test and spec files, symlinks and `pre.js` / `post.js` middleware get none, but **a test or spec script can still be called at its address**. Request/response shapes come only from a script's companion `.openapi.json` file; a script without one gets a generic `GET` entry, and a companion that cannot be read or parsed leaves that script out and is listed under `x-schema-errors` in the document.

**Step 1 — list what would be in the spec** (route paths derived from filenames):

```typescript
const r = await client.exec.openapi.listScripts();
console.log(r.data!.data.scripts);
```

**Step 2 — fetch the served spec** (what an OpenAPI viewer / SDK generator will see). `format=json|yaml`.

```typescript
import { writeFileSync } from 'node:fs';
const r = await client.exec.openapi.get({ format: 'json' });
writeFileSync('/tmp/user-scripts.openapi.json', JSON.stringify(r.data, null, 2));
```

**Step 3 — combine the auto-generated spec with hand-written documents** using `openapi.merge`. It is a union, not an overlay: the generated documents come first and the first definition of each path and method wins, so a later document cannot add auth or examples to a generated operation (its duplicate is listed in `x-merge-conflicts`); edit the returned document for that. Merge generates from the scripts only for the `directories` you name (`scripts` means the calling deployment's scripts directory, the `<subdomain|default>/<execId>` the kit URL names, unless you pass `subdomain` / `execId`); without them it merges just the `specs` you pass. It answers `{success, data}` with the merged document in `data`.

```typescript
import { readFileSync } from 'node:fs';
const layer = JSON.parse(readFileSync('/tmp/layer.json', 'utf8'));
const merged = await client.exec.openapi.merge({ directories: ['scripts'], specs: [layer] });
const doc = merged.data!.data;   // the merged OpenAPI document
```

`openapi.merge` and `openapi.generate` only RETURN a document; neither writes anything, and `openapi.get` (step 2) regenerates from the scripts on every call, so it never shows a merge. Store the merged document yourself if you need to keep or publish it. `openapi.validateSchema` validates a script's companion `.openapi.json` file (the per-script schema sidecar in the `openapi-json` format), not the merged/served spec.

### 4. Tail script logs in real time

**Goal:** watch what your handler logged for the last N requests. Default `logs.list` returns kit-wide log files; `logs.get` slices a specific one.

```typescript
const list = await client.exec.logs.list();
const logName = list.data.logs[0]?.name;   // entries key on `name`, not `file`
if (typeof logName !== 'string') throw new Error('No log file available');
const tail = await client.exec.logs.get({ file: logName, lines: '200', tail: true });

// Live tail: stream() resolves to an async iterable of SSE events. A `message` event's data is {"line": "..."};
// a `gap` event ({reason, file} or {reason, skippedFiles}) reports log lines the follower could not deliver.
for await (const ev of await client.exec.logs.stream({ file: logName, follow: true })) {
  const data = JSON.parse(ev.raw);
  console.log(ev.event === 'gap' ? `Log gap: ${ev.raw}` : data.line);
}
```
First come the lines that are in the file, then each new one; after a break the stream begins at the top of the file again. The log of one call is the file `executions/<executionId>/execution.log`; `client.exec.logs.listExecutions({ scriptPath, limit: 1 })` names the newest finished call; one that still runs is in `client.exec.kit.listRequests()`.

Per-request execution logging is ON by default (`@log-level` defaults to `standard`); `// @log-level none` turns that logging off for the script. The kit's separate access log still records the requests routed to scripts; it does not cover management API calls or CORS preflights, which are answered before it.

### 5. Monitor active requests + per-script stats

**Goal:** "is anything stuck?" + "which script is the hot path?". `kit.getStats` is a single snapshot (open WebSockets: `websocket.active`); `kit.listRequests` lists in-flight script HTTP requests and running `@schedule` fires (`method: "CRON"`; one that ran past its time limit is no longer listed, but `cron.active` in `kit.getStats` counts it while it still works); `scripts.listStats` lists scripts with traffic, with their request, error and `activeWs` counters (100 by default, at most 500 per call: compare `count` with `total`; sort by `requests`, `errors`, `p95`, `ws_active` or the default `lastActivity`); `scripts.getStats` reports on ONE script: take `scriptPath` verbatim from that listing. An empty body, a wrong path, a script without traffic yet or unavailable metrics all answer the stub `{"metrics":{}}`.

```typescript
const stats = await client.exec.kit.getStats();
const active = await client.exec.kit.listRequests();
const hot = await client.exec.scripts.listStats({ sort: 'requests', limit: 10 });
const first = hot.data.scripts[0];  // scriptPath is root-relative, e.g. default/1/feedback.js
const perf = first
  ? await client.exec.scripts.getStats({ scriptPath: first.scriptPath })
  : undefined;  // no script has run yet
```

For Prometheus scraping, `GET /api/v1/exec/monitor/metrics` returns text/plain in standard exposition format.

### 6. Wrap a bash one-liner as an HTTP API with `Bun.$`

**Goal:** turn `df -h /` into a JSON HTTP endpoint with no scaffolding. `Bun.$` is in scope inside any script.

```typescript
await client.exec.scripts.write({
  path: 'disk-usage.js',
  ifNotExists: true,
  content: `module.exports = async (req, res) => {
  const out = await Bun.$\`df -h --output=source,size,used,avail,target /\`.text();
  res.json({ disk: out.trim().split('\\n').slice(1).map(l => l.split(/\\s+/)) });
};
`,
});
```

Same pattern works for `python3 -c "..."`, `ffmpeg`, native binaries, anything on `$PATH`. The script handler runs inside the computer as a normal process.

### 7. WebSocket endpoint — rooms with broadcast, plus HTTP on the same path

**Goal:** a chat room per URL (`/rooms/red`, `/rooms/blue`): every text message goes to everyone in that room, sender included, and a plain HTTP request to the same path posts into the room. Anyone who has the address can join, read and post: for a private room add a `// @token <word>` line, which guards the socket too (a browser sends it as `?token=<word>`). The rules behind it are in "WebSocket scripts register handlers" in Quirks.

**Step 1 — write `rooms/[room].js`** with `scripts.write` as in workflow 1, path `rooms/[room].js`:

```javascript
// file: rooms/[room].js
// @mode worker
// @websocket
const room = metadata.parameters.room;   // the body also re-runs on every HTTP request; the socket run happens once per room in use
if (metadata.method === 'WEBSOCKET_INIT') {   // register handlers only here: an HTTP run would replace them
  ws.open = (socket, req) => { socket.data.count = 0; };   // per-connection state lives on socket.data
  ws.message = (socket, data) => {       // data: a string (a Buffer for binary frames)
    socket.data.count++;
    ws.broadcast(JSON.stringify({ room, text: data, n: socket.data.count }));   // this room only, sender included
  };
  ws.close = (socket, code, reason) => {};
  return;
}
// Plain HTTP on the same path: the body runs again per request and sees this room's sockets.
if (req.method === 'POST') ws.broadcast(JSON.stringify({ room, text: req.body.text, n: 0 }));
return { room, sockets: ws.connections.size };
```

**Step 2 — connect.** Top-level variables of the script are shared by every socket of the room; anything an HTTP request must share with the socket handlers goes in `shared`.

```javascript
const sock = new WebSocket(`wss://${P}-${C}-exec-1.${N}.computers.hoody.com/rooms/red`);
sock.onopen = () => sock.send('hi');
sock.onmessage = (e) => console.log(JSON.parse(e.data));   // → {"room":"red","text":"hi","n":1}
// From any HTTP client: POST /rooms/red {"text":"from http"} → {"room":"red","sockets":1}
```

### 8. Middleware — guard a directory with `pre.js`, wrap answers with `post.js`

**Goal:** every script in `admin/` requires `X-Admin-Key`, and every answer is wrapped in an envelope. What they cover (their OWN directory only, `@schedule` fires and WebSocket handshakes included) is in "`pre.js` / `post.js` are per directory" in Quirks.

**Step 1 — write the three files and the key** in a folder that does not exist yet (`pre.js` and `post.js` act on every script already in it, and a replaced `_default.env` is gone), with create-only `scripts.write` calls (workflow 1): `admin/pre.js`, `admin/post.js`, `admin/users.js`, and `admin/_default.env` (its values show up in `process.env` of every script in `admin/`).

```
# file: admin/_default.env   (the key: a long random word, for example from `openssl rand -hex 24`)
ADMIN_KEY=<your-admin-key>
```

```javascript
// file: admin/pre.js
const key = process.env.ADMIN_KEY;
if (!key || req.headers['x-admin-key'] !== key) {   // no key configured: refuse as well
  res.status(401);
  return { error: 'unauthorized' };   // a non-null return stops here: admin/users.js does not run
}
req.user = 'admin';                   // returning nothing continues; req carries data to the script
```

```javascript
// file: admin/post.js
if (res.statusCode >= 400 || res.headersSent) return;   // post.js also runs after a pre.js stop or a res.json() answer; returning nothing keeps it
res.setHeader('X-Envelope', 'v1');
return { ok: true, data: mainResult };   // mainResult = what the script returned
```

```javascript
// file: admin/users.js
return { users: [], by: req.user };   // return the value so post.js can wrap it; a res.json() answer is already sent
```

**Step 2 — call it.**

```
GET https://{P}-{C}-exec-1.{N}.computers.hoody.com/admin/users  with  X-Admin-Key: <your-admin-key> → 200 {"ok":true,"data":{"users":[],"by":"admin"}}, X-Envelope: v1
GET https://{P}-{C}-exec-1.{N}.computers.hoody.com/admin/users  without the header           → 401 {"error":"unauthorized"}
```

### 9. File upload — `multipart/form-data` and `req.files`

**Goal:** accept a form with a `title` field and a `document` file. Text fields are in `req.body`; files are only in `req.files`, one `{ fieldName, filename, type, size, data }` entry per file ("Request body" in Quirks says what `data` and `type` hold).

**Step 1 — write `upload.js`** with `scripts.write` (workflow 1):

```javascript
// file: upload.js
const doc = (req.files ?? []).find((f) => f.fieldName === 'document');
if (!doc) { res.status(400); return { error: 'document missing' }; }
return { title: req.body.title, filename: doc.filename, type: doc.type, size: doc.size, text: doc.data.toString('utf8') };
```

**Step 2 — post a form.** Submit a `multipart/form-data` request to the script's `/upload` URL (`https://{P}-{C}-exec-1.{N}.computers.hoody.com/upload`) with the text field `title=notes` and a file field named `document`. Uploading `a.txt` containing the five bytes `hello` returns `title: "notes"`, `filename: "a.txt"`, `size: 5` and `text: "hello"`, plus the runtime-reported `type`.

## Reference

**Accessor:** `client.exec`  |  **Import:** `import * as exec from 'hoody-sdk/exec'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.exec.cache.clear()` returns `Promise<ExecCacheClearResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Services** (the ones the notes and examples above call most come first):

- `client.exec.scripts`: delete, getStats, getSummary, getTree, getUsage, list, listDeleted, listHistory, listStats, move, read, readVersion, restore, validate, validateDependencies, validateReturnType, validateSyntax, validateTypes, write, listFiles, readFile, writeFile, deleteFile
- `client.exec.logs`: clear, get, list, listExecutions, listExecutionsAll, listExecutionsIterator, search, stream
- `client.exec.schedules`: list, listHistory, reload, run
- `client.exec`: run, listCallableScripts, call, remote
- `client.exec.kit`: getHealth, getMetrics, getStats, getStatus, listRequests, restart
- `client.exec.openapi`: generate, get, getSchema, listScripts, merge, validateSchema
- `client.exec.magicComments`: get, getSchema, parse, print, update, updateMany, validate
- `client.exec.modules`: install, listBundled, test
- `client.exec.packages.manifest`: create, get, update
- `client.exec.routes`: list, resolve, test
- `client.exec.store`: clear, get, set
- `client.exec.cache`: clear
- `client.exec.env`: listKeys, updateKeys
- `client.exec.packages`: compare, install, pin
- `client.exec.sdkTypes`: list
- `client.exec.sdks`: delete, get, import, list
- `client.exec.namespaces`: list
- `client.exec.ops`: settle
- `client.exec.templates`: create, delete, generate, list, preview, update
- `client.exec.tests`: delete, list, set

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the table below: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

| Parameter | In | Description |
|---|---|---|
| `execId` | query | Optional execution scope. When provided, relative paths resolve under default/{execId}/ unless subdomain is also set. Query value takes precedence over body. Lowercase alphanumeric, no hyphens: the `-exec-` part of a hostname cannot carry one, so a hyphenated execId names a tree no request could route to and is rejected with 400. |
| `subdomain` | query | Optional subdomain namespace used with execId for path resolution. |

### `client.exec.scripts` (25) — Script CRUD (read/write/move/delete), metadata and live traffic counters

#### `delete` — Delete Script

```typescript
client.exec.scripts.delete(options: { path: string; confirm: "true"; keepCopy?: boolean; ifRevision?: string; opId?: string; expectRoute?: string; note?: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | query | Script path relative to the scripts directory, for example `api/users.js`. Under the call's scope (`execId` / `exec_id` / `subdomain`, else the Host's `[<subdomain>.]…-exec-<execId>`) it is read as `<subdomain\|default>/<execId>/<path>` unless it already starts with that prefix. Leading slashes are dropped (a path inside the scripts directory is made relative to it), so an absolute computer path such as `/home/user/file.txt` names a file under the scripts directory, not on the computer. |
| `confirm` | query | Safety confirmation; must be the literal `true` or the request is rejected with 400. `confirm=false` is refused too: the check is for the literal value, not for truthiness. |
| `keepCopy` | query | When true, keep a copy in Recently deleted (scripts/history/deleted) that scripts/restore can put back. Needs a regular file. |
| `ifRevision` | query | Delete only this revision (from scripts/read). A different current revision is 409 `REVISION_MISMATCH`, nothing deleted. |
| `opId` | query | Journals the change under this id (16-64 letters, digits, `_` or `-`). Resending the identical request with the same id after it finished answers the stored outcome without changing anything again. Reusing the id for a different request is 409 `OP_ID_REUSED`; an operation not yet finished answers 409 `OP_IN_PROGRESS` or `OP_OUTCOME_UNKNOWN`, and one ops/settle settled as never received answers 409 `OP_FENCED`. ops/settle tells what became of it when the answer was lost. |
| `expectRoute` | query | JSON text of `{"route": "/path", "answeredBy": "<script path relative to the scripts root>" \| null}`: refuse the delete (409 `ROUTE_EFFECT_CHANGED`, nothing done) unless, after it, the route is answered by `answeredBy`. route/resolve with `omit` previews it. |
| `note` | query | A short note (one line, at most 120 printable characters). It is validated but not saved with the retained copy. |

**HTTP:** `DELETE /api/v1/exec/scripts/delete`
**CLI:** `hoody exec scripts delete <path>`

---

#### `getStats` — Get Script Performance

```typescript
client.exec.scripts.getStats(data?: ExecScriptsGetStatsRequest)
```

**Body:** `{ scriptPath: string|null }`

- `scriptPath` — Script to report on, as `/monitor/scripts` lists it (relative to the scripts directory) or as an absolute path. An unknown script returns `{"metrics": {}}`; a non-string value is refused with a 400.

**HTTP:** `POST /api/v1/exec/monitor/script-performance`
**CLI:** `hoody exec scripts stats get`

---

#### `getSummary` — Get Scripts Summary

```typescript
client.exec.scripts.getSummary(options?: { execId?: string; subdomain?: string })
```

**HTTP:** `GET /api/v1/exec/monitor/scripts-summary`

---

#### `getTree` — Get Script Tree

```typescript
client.exec.scripts.getTree(data?: ExecScriptsGetTreeRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ baseDir: string="", maxDepth: int=10, includeMetadata: bool=false, execId: string, exec_id: string, subdomain: string }`

- `baseDir` — … A directory that does not exist is 404 (the scope's own root before its first script is an empty tree), a file is 400 `NOT_A_DIRECTORY`, and an excluded directory such as `node_modules` is 403. …
- `execId` — Optional execution scope in request body. Query execId/exec_id takes precedence when both are provided. Lowercase alphanumeric, no hyphens: the `-exec-` part of a hostname cannot carry one, so a hyphenated execId names a tree no request could route to and is rejected with 400.
- `exec_id` — Alias for execId (snake_case). Lowercase alphanumeric, no hyphens: the `-exec-` part of a hostname cannot carry one, so a hyphenated execId names a tree no request could route to and is rejected with 400.

**HTTP:** `POST /api/v1/exec/scripts/tree`
**CLI:** `hoody exec scripts tree get`

---

#### `getUsage` — Get Script Usage

```typescript
client.exec.scripts.getUsage(options: { scriptPath: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `scriptPath` | query | The script to report on, scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix. |

**HTTP:** `GET /api/v1/exec/monitor/script-usage`

---

#### `list` — List Scripts

```typescript
client.exec.scripts.list(options?: { dir?: string; filter?: string; metadata?: string; label?: string; tags?: string; mode?: string; enabled?: string; websocket?: string; remote?: "any" | "none" | "messages" | "call" | "eval"; recursive?: string; include_comments?: string; exhaustive?: boolean; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `dir` | query | Directory to list, relative to the scripts directory and read under the call's scope (`execId` / `exec_id` / `subdomain`, else the Host's), like scripts/read paths. Omitted or empty lists the scope's root, the whole scripts directory when the call has no scope. A directory that does not exist is 404, except the scope's own root before its first script, which lists as empty unless `exhaustive` is true (then it is 404 too). A file is 400 `NOT_A_DIRECTORY`, and an excluded directory such as `node_modules` is 403. |
| `filter` | query | File-name pattern, default `*` (every file). `*` matches any run of characters and `{a,b}` either alternative (`*.{js,ts}`); every other character, `?` included, matches itself. It is matched against each file's name, never against directories, which a listing that is not recursive always shows. An unusable pattern is 400. |
| `metadata` | query | Set `true` to include each entry's size, creation time and modification time (as `metadata`). Any non-empty value turns it on, `false` included. |
| `label` | query | Keep only the scripts whose `@label` magic comment is exactly this value. Like every filter, it lists recursively and adds each script's `magicComments`; filters combine (all must match). Empty is no filter. |
| `tags` | query | Keep only the scripts whose `@tags` magic comment lists this one tag (exact match). Empty is no filter. |
| `mode` | query | Keep only the scripts whose `@mode` magic comment is exactly this value, such as `worker` or `serverless`. Empty is no filter. |
| `enabled` | query | Keep only the enabled scripts (`true`) or only the disabled ones (any other non-empty value). A script without `@enabled` counts as enabled. Empty is no filter. |
| `websocket` | query | `true` keeps only the scripts with `@websocket` on. Any other non-empty value filters nothing but still lists recursively with magic comments. |
| `remote` | query | Keep only scripts by their remote operations: `any` (at least one of `@remote-messages`, `@remote-call`, `@remote-eval` is on), `none` (all off), or `messages` / `call` / `eval` (that one is on). Lists recursively and adds each script's `magicComments` and `remote` summary, like the other filters. Any other value is refused with 400. |
| `recursive` | query | Only the literal `true` lists every file below `dir` (files only; directories such as `node_modules` and `.git` are skipped). Any other value lists `dir` itself, its files and directories. A filter (`label`, `tags`, `mode`, `enabled`, `websocket`, `remote`) lists recursively whatever this says. |
| `include_comments` | query | Only the literal `true` adds each script's `magicComments` (and `remote` for a script that can take remote operations); a filter adds them too. The first 30 lines of each file are read for them. |
| `exhaustive` | query | When true, list every entry below `dir` recursively with its `type` (file, directory, symlink, fifo, socket, block-device, character-device, unknown), in `entries` instead of `scripts`. Nothing is hidden (dot-files, node_modules, .git, .hoody-cache, _sdk, _hoody) and no symlink is followed. Combine only with `dir`, `execId`, `exec_id` and `subdomain` (other options are refused with 400). The answer is complete or an error, never partial: more than 10000 entries is 422 with `details.code` `TOO_MANY_ENTRIES`; a name or link target that is not valid UTF-8 is 422 with `details.code` `NAME_NOT_UTF8` (`details.parent`, and the raw name as `details.nameHex`); an entry or directory that disappears or is replaced during the scan, or a directory whose dev, inode, mtime or ctime changed after it was read (checked once the scan is done), restarts it, and a tree still changing after 3 restarts is 409 with `details.code` `TREE_CHANGED`. This is best effort, for a tree nobody mutates concurrently: a change undone within one timestamp tick, or on a filesystem without fine timestamps, can go unseen. |

**HTTP:** `GET /api/v1/exec/scripts/list`
**CLI:** `hoody exec scripts list`

---

#### `listDeleted` — Deleted Scripts

```typescript
client.exec.scripts.listDeleted(options?: { execId?: string; subdomain?: string })
```

**HTTP:** `GET /api/v1/exec/scripts/history/deleted`

---

#### `listHistory` — Script History

```typescript
client.exec.scripts.listHistory(options: { path: string; limit?: number; cursor?: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | query | The script whose earlier versions to list, scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix. Required (400 `INVALID_PATH` when missing or empty); a path in an excluded directory such as `node_modules` is 403. |
| `limit` | query | Versions per page, 1 to 50. Default 20. Write it as plain digits, like 25: no `+`, no leading zeros, no spaces, no fraction (`16.0`), no exponent (`1e3`), no hex. Any other value is refused with 400. |
| `cursor` | query | The `next` value of the previous page. |

**HTTP:** `GET /api/v1/exec/scripts/history`
**CLI:** `hoody exec scripts history list <path>`

---

#### `listStats` — List Monitor Scripts

```typescript
client.exec.scripts.listStats(options?: { limit?: number; sort?: string })
```

| Parameter | In | Description |
|---|---|---|
| `limit` | query | Maximum number of scripts to return. Default 100; empty is the same as left out. A value below 1 is raised to 1 and a value above 500 is lowered to 500. Write it as plain digits, like 25: no `+`, no leading zeros, no spaces, no fraction (`16.0`), no exponent (`1e3`), no hex. Over raw HTTP any other value is refused with 400. |
| `sort` | query | Sort key: `lastActivity` (default), `requests`, `errors`, `p95` or `ws_active`. `lastActivity` puts the most recent activity first; each other key sorts descending by the matching metric. Any other value is not refused: it sorts by last activity, like `lastActivity`. |

**HTTP:** `GET /api/v1/exec/monitor/scripts`
**CLI:** `hoody exec scripts stats list`

---

#### `move` — Move Script

```typescript
client.exec.scripts.move(data: ExecScriptsMoveRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ from*: string, to*: string, overwrite: bool=false, companions: "move" | "leave"="move", execId: string, exec_id: string, subdomain: string }`

- `overwrite` — When true, replace a file at `to`; otherwise that is a 409 and nothing is moved. Covers the file itself only, never a companion at the new name.
- `companions` — … `move` takes them along inside the same hostname and exec ID, with the script's address in the last two updated; one that cannot go along stays and is named in the answer. …

**Body fields described under `getTree`:** `execId`, `exec_id`.

**HTTP:** `POST /api/v1/exec/scripts/move`
**CLI:** `hoody exec scripts move --from <from> --to <to>`

---

#### `read` — Read Script

```typescript
client.exec.scripts.read(options: { path: string; execId?: string; subdomain?: string })
```

**Parameters described under `delete`:** `path`.

**HTTP:** `GET /api/v1/exec/scripts/read`
**CLI:** `hoody exec scripts read <path>`

---

#### `readVersion` — Read Script Version

```typescript
client.exec.scripts.readVersion(options: { path: string; version: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | query | The script whose version to read (a live or a Recently deleted one), scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix. Required (400 `INVALID_PATH` when missing or empty); a path in an excluded directory such as `node_modules` is 403. |
| `version` | query | The version to read, from scripts/history or scripts/history/deleted. A version ID: `h-` (history) or `d-` (deleted copy), 1 to 12 lowercase letters or digits, `-`, then 8 hexadecimal digits, for example `h-mjuohs00-8d7c6b5a`. Use the ID the service returned. Unknown: 404 `VERSION_NOT_FOUND`. |

**HTTP:** `GET /api/v1/exec/scripts/history/read`
**CLI:** `hoody exec scripts history read <path> <version>`

---

#### `restore` — Restore Script

```typescript
client.exec.scripts.restore(data: ExecScriptsRestoreRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ execId: string, exec_id: string, subdomain: string, path*: string, version*: string, ifRevision*: string|null, opId: string, expectRoute: { route*: string, answeredBy*: string|null }, note: string }`

- `ifRevision` — Required: the file's current revision, or null when it is absent (after a delete). A different current revision is 409 `REVISION_MISMATCH`, nothing changed.
- `opId` — … Reusing the id for a different request is 409 `OP_ID_REUSED`; an operation not yet finished answers 409 `OP_IN_PROGRESS` or `OP_OUTCOME_UNKNOWN`, and one ops/settle settled as never received answers 409 `OP_FENCED`. ops/settle tells what became of it when the answer was lost.
- `expectRoute` — Refuse the change (409 `ROUTE_EFFECT_CHANGED`, nothing done) unless, after it, this URL path is still answered by `answeredBy`. route/resolve with `omit` previews a delete.
- `note` — A short note kept with the version this change writes (one line, at most 120 printable characters).

**Body fields described under `getTree`:** `execId`, `exec_id`.

**HTTP:** `POST /api/v1/exec/scripts/restore`
**CLI:** `hoody exec scripts restore <path> <version> --if-revision <if-revision>`

---

#### `validate` — Validate Script

```typescript
client.exec.scripts.validate(data: ExecScriptsValidateRequest)
```

**Body:** `{ code*: string, language: string, extension: string, typecheck: bool=false }`

- `typecheck` — When true, also type-check the code with the TypeScript compiler against the hoody-sdk declarations in `<scripts>/node_modules` and the script globals (`hoody`, `req`, `res`, …). Imports TypeScript cannot resolve are not reported; types from relative helper files are not checked (`any`). …

**HTTP:** `POST /api/v1/exec/validate/script`
**CLI:** `hoody exec scripts validate --code <code>`

---

#### `validateDependencies` — Validate Dependencies

```typescript
client.exec.scripts.validateDependencies(data: ExecScriptsValidateDependenciesRequest)
```

**Body:** `{ code*: string }`

**HTTP:** `POST /api/v1/exec/validate/dependencies`
**CLI:** `hoody exec scripts dependencies validate --code <code>`

---

#### `validateReturnType` — Validate Return Type

```typescript
client.exec.scripts.validateReturnType(data: ExecScriptsValidateReturnTypeRequest)
```

**Body:** `{ typeDefinition*: string, value*: any }`

**HTTP:** `POST /api/v1/exec/validate/return-type`
**CLI:** `hoody exec scripts returntype validate --type-definition <type-definition> --value <value>`

---

#### `validateSyntax` — Validate Syntax

```typescript
client.exec.scripts.validateSyntax(data: ExecScriptsValidateSyntaxRequest)
```

**Body:** `{ code*: string }`

**HTTP:** `POST /api/v1/exec/validate/syntax`
**CLI:** `hoody exec scripts syntax validate --code <code>`

---

#### `validateTypes` — Validate TypeScript

```typescript
client.exec.scripts.validateTypes(data: ExecScriptsValidateTypesRequest)
```

**Body:** `{ code*: string, typecheck: bool=false }`

**Body fields described under `validate`:** `typecheck`.

**HTTP:** `POST /api/v1/exec/validate/typescript`
**CLI:** `hoody exec scripts types validate --code <code>`

---

#### `write` — Write Script

```typescript
client.exec.scripts.write(data: ExecScriptsWriteRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ path*: string, content*: string, createDirs: bool=true, validate: bool=true, ifNotExists: bool=false, typecheck: bool=false, execId: string, exec_id: string, subdomain: string, ifRevision: string|null, opId: string, expectRoute: { route*: string, answeredBy*: string|null }, note: string }`

- `content` — Content. … In a `.js` / `.ts` script or a `.sdk.json` marker, a placeholder with no stored value (a new file, or no matching line) is refused with 400 and `details.code` `REDACTED_SECRET_UNRESOLVED`; the placeholder is never stored as a secret.
- `ifNotExists` — … When true and the name already exists as anything (a file, a directory, a live or dangling symlink, which is never followed), nothing is written and the answer is 409; a symlinked ancestor directory is still 403. The existence check and the create are one atomic step, so of several concurrent creates (from any process) exactly one succeeds. …
- `typecheck` — … Imports TypeScript cannot resolve are not reported; types from relative helper files are not checked (`any`). … Only with validation on, for a .js/.ts path: a type error refuses the write with 400 (`details.validation.typecheck.diagnostics`); a check that could not run does not.
- `ifRevision` — Write only over this revision (from scripts/read); null means create only (like `ifNotExists`). A different current revision is 409 `REVISION_MISMATCH`, nothing written. Not with `ifNotExists`.

**Body fields described under `getTree`:** `execId`, `exec_id`.
**Body fields described under `restore`:** `opId`, `expectRoute`, `note`.

**HTTP:** `POST /api/v1/exec/scripts/write`
**CLI:** `hoody exec scripts write <path> --content <content>`

---

#### `listFiles` — SDK helper

```typescript
client.exec.scripts.listFiles(options?: ExecListFilesOptions, templateVars?: ExecScriptsTemplateVars)
```

**Returns:** `Promise<ExecScriptsListResponse>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `readFile` — SDK helper

```typescript
client.exec.scripts.readFile(path: string, options?: ExecReadFileOptions & { kind?: 'file' | 'markdown' }, templateVars?: ExecScriptsTemplateVars)
```

**Returns:** `Promise<ExecScriptsReadResponse>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `readFile` — SDK helper

```typescript
client.exec.scripts.readFile<TContent extends Record<string, unknown> = Record<string, unknown>>(path: string, options: ExecReadFileOptions & { kind: ExecScriptJsonKind }, templateVars?: ExecScriptsTemplateVars)
```

**Returns:** `Promise<ExecReadJsonFileResponse<TContent>>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `writeFile` — SDK helper

```typescript
client.exec.scripts.writeFile(path: string, content: string, options?: ExecWriteFileOptions, requestOptions?: ExecScriptsRequestOptions, templateVars?: ExecScriptsTemplateVars)
```

**Returns:** `Promise<ExecScriptsWriteResponse>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `writeFile` — SDK helper

```typescript
client.exec.scripts.writeFile<TContent extends Record<string, unknown> = Record<string, unknown>>(path: string, data: TContent, options: ExecWriteJsonFileOptions, requestOptions?: ExecScriptsRequestOptions, templateVars?: ExecScriptsTemplateVars)
```

**Returns:** `Promise<ExecScriptsWriteResponse>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `deleteFile` — SDK helper

```typescript
client.exec.scripts.deleteFile(path: string, options?: ExecDeleteFileOptions, templateVars?: ExecScriptsTemplateVars)
```

**Returns:** `Promise<ExecScriptsDeleteResponse>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.exec.logs` (8) — Script execution logs

#### `clear` — Clear Logs

```typescript
client.exec.logs.clear(options: { confirm: "true"; file?: string; type?: "all" | "request" | "access" | "cron" | "other"; olderThanDays?: string })
```

| Parameter | In | Description |
|---|---|---|
| `file` | query | Clear only this log file, as `logs/list` names it: a file at the top of the logs directory, `access/access.log` or `cron/fires.log` (or a rotated `.…` copy), or `executions/<id>/<file>` (`execution.log`, `request.log`, `response.log`, `summary.json`, `metadata.json`). Any other non-empty name, or one longer than 256 characters, is 400 `Invalid log file name`. With a name, `type` chooses nothing (it is still checked) and `olderThanDays` still applies. Left out or empty, `type` chooses the files. |
| `type` | query | Which logs to clear: `all`, `request`, `access`, `cron` or `other`. Any other value is refused with 400. |
| `olderThanDays` | query | Clear only the logs last written more than this many days ago: a number, 0 or more; a fraction is part of a day (`0.5` is 12 hours). `0` clears the logs last written before now (a file stamped in the future stays). Left out or empty, no age is checked. Write it as plain digits, like 25 or 0.5: no `+`, no extra leading zeros (`007`, `00.5`), no spaces, no `.5` or `5.`, no exponent (`1e3`), no hex. Any other value is refused with 400. |
| `confirm` | query | Safety confirmation; must be the literal `true` or the request is rejected with 400. |

**HTTP:** `DELETE /api/v1/exec/logs/clear`
**CLI:** `hoody exec logs clear`

---

#### `get` — Read Log

```typescript
client.exec.logs.get(data: ExecLogsGetRequest)
```

**Body:** `{ file: string|null, executionId: string|null, lines: int|null | string=100, tail: bool|null=true, search: string|null } (at least one of: file | executionId required)`

- `lines` — Maximum number of lines to return, 1 to 10000. Default 100. A string of digits in that range is also accepted (surrounding whitespace and leading zeros are ignored); any other value is refused with a 400.

**HTTP:** `POST /api/v1/exec/logs/read`
**CLI:** `hoody exec logs get`

---

#### `list` — List Logs

```typescript
client.exec.logs.list(options?: { type?: "all" | "request" | "access" | "cron" | "other"; limit?: string })
```

| Parameter | In | Description |
|---|---|---|
| `type` | query | Which logs to list: `all`, `request` (execution files under `executions/`), `access`, `cron` or `other`. Any other value is refused with 400. |
| `limit` | query | Maximum number of log files to return, newest first, with no upper bound. Only the leading integer of the value is read, so `25abc` means 25 and `2.5` means 2 (a `0x` prefix is read as hexadecimal). When omitted, or when the value has no leading number, is zero or negative, up to 100 log files are returned. No value is refused. |

**HTTP:** `GET /api/v1/exec/logs/list`
**CLI:** `hoody exec logs list`

---

#### `listExecutions` — List Script Executions

```typescript
client.exec.logs.listExecutions(options: { scriptPath: string; status?: "all" | "failed"; since?: string; until?: string; limit?: number; before?: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `scriptPath` | query | The script whose calls to list, scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix. |
| `status` | query | `failed` lists only calls that failed. Default `all`. |
| `since` | query | ISO 8601 lower bound on `receivedAt`. Optional. |
| `until` | query | ISO 8601 upper bound on `receivedAt`. Optional. |
| `limit` | query | Calls per page, 1 to 100. Default 50; empty is the same as left out. Write it as plain digits, like 25: no `+`, no leading zeros, no spaces, no fraction (`16.0`), no exponent (`1e3`), no hex. Any other value is refused with 400. |
| `before` | query | The `next` value of the previous page. |

**HTTP:** `GET /api/v1/exec/logs/executions`

---

#### `listExecutionsAll` — List Script Executions (collect all pages)

```typescript
client.exec.logs.listExecutionsAll(/* the arguments of listExecutions */)
```

**Returns:** `Promise<Item<ExecLogsListExecutionsResponse>[]>` — every item of `data.executions`, pages collected from the cursor you pass, or from where `listExecutions()` starts without one (`listExecutions()` fetches one page). `listExecutionsIterator()` streams the same items instead of collecting them.  |  **HTTP:** `GET /api/v1/exec/logs/executions`

---

#### `listExecutionsIterator` — List Script Executions (async iterator)

```typescript
client.exec.logs.listExecutionsIterator(/* the arguments of listExecutions */)
```

**Returns:** `AsyncGenerator<Item<ExecLogsListExecutionsResponse>, void, unknown>` — one item of `data.executions` per step, the next page fetched on demand from the cursor you pass, or from where `listExecutions()` starts without one (`listExecutions()` fetches one page).  |  **HTTP:** `GET /api/v1/exec/logs/executions`

---

#### `search` — Search Logs

```typescript
client.exec.logs.search(data: ExecLogsSearchRequest)
```

**Body:** `{ query: string, regex: string, files: string[], limit: int=1000, caseSensitive: bool=false }`

- `query` — Literal text to search for. Send `query` or `regex`; with neither the call is refused with 400 `query or regex is required`.
- `regex` — Regular expression to search for, at most 64 characters (a longer one is refused with 400 `Invalid regex: pattern exceeds 64 chars`). Shapes that can make matching slow are refused with 400 too: a brace count above 50, nested repetition such as `(a+)+`, quantified alternation such as `(a|b)*`, and more than eight unbounded quantifiers (`*`, `+`, `{n,}`). …
- `limit` — Most matches to return, with no maximum. … The value is read as a number and rounded down: `5.5` is 5, and a value between 0 and 1 (`0.5`) returns no match. …
- `caseSensitive` — When true, letter case must match, for `query` and for `regex` alike. When false (the default), case is ignored.

**HTTP:** `POST /api/v1/exec/logs/search`
**CLI:** `hoody exec logs search`

---

#### `stream` — Stream Logs

```typescript
client.exec.logs.stream(options: { file: string; follow?: boolean; idleTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `file` | query | Log file to stream, as `logs/list` names it: a file at the top of the logs directory, `access/access.log` or `cron/fires.log` (or a rotated `.…` copy), or `executions/<id>/<file>` (`execution.log`, `request.log`, `response.log`, `summary.json`, `metadata.json`). Any other non-empty name, or one longer than 256 characters, is 400 `Invalid log file name`. |
| `follow` | query | Keep the stream open and send new lines as they are written. Default `true`. Over raw HTTP the query value may also be `1` or `0`. |

**Returns:** `Promise<IEventStream>`  |  **HTTP:** `GET /api/v1/exec/logs/stream`
**CLI:** `hoody exec logs stream --file <file>`

---

### `client.exec.schedules` (4) — Script schedules

#### `list` — List Schedules

```typescript
client.exec.schedules.list()
```

**HTTP:** `GET /api/v1/exec/schedules/list`
**CLI:** `hoody exec schedules list`

---

#### `listHistory` — Schedule History

```typescript
client.exec.schedules.listHistory(options?: { scriptPath?: string; since?: string; limit?: number; includeRotated?: boolean; cursor?: string })
```

| Parameter | In | Description |
|---|---|---|
| `scriptPath` | query | Filter entries to one script. An absolute path must be inside scripts-dir. A relative path is scoped like scripts/read: on a host that names an execId (`-exec-<id>`) or a subdomain, it is read as `<subdomain\|default>/<execId>/<path>` (`<subdomain>/<path>` when there is no execId) unless it already starts with that prefix; a `default.` subdomain counts as none. On any other host it is relative to scripts-dir. A path outside scripts-dir is 400. Optional. |
| `since` | query | ISO 8601 lower bound on `ts`. Optional. |
| `limit` | query | Max entries to return. Default 100; empty or `0` is the same as left out. A negative value is raised to 1 and a value above 1000 is lowered to 1000. Write it as plain digits, like 25: no `+`, no leading zeros, no spaces, no fraction (`16.0`), no exponent (`1e3`), no hex. Over raw HTTP any other value is refused with 400. |
| `includeRotated` | query | When true, also scan rotated fires.log.* files (slower). |
| `cursor` | query | Continuation token from a previous truncated response; resumes the backward scan where it stopped. Optional. |

**HTTP:** `GET /api/v1/exec/schedules/history`
**CLI:** `hoody exec schedules history list`

---

#### `reload` — Reload Schedules

```typescript
client.exec.schedules.reload(data?: ExecSchedulesReloadRequest)
```

**Body:** `{ dry_run: bool|null=false }`

- `dry_run` — When true, compute the diff against the filesystem but do not apply. … Must be a JSON boolean or `null`. … Other values, such as the string `"false"` or the number `0`, are refused with 400 `dry_run must be a boolean` and nothing is reloaded.

**HTTP:** `POST /api/v1/exec/schedules/reload`
**CLI:** `hoody exec schedules reload`

---

#### `run` — Trigger Schedule

```typescript
client.exec.schedules.run(data: ExecSchedulesRunRequest)
```

**Body:** `{ scriptPath*: string, force: bool=false }`

- `scriptPath` — Path of a script with a valid @schedule directive. An absolute path must be inside scripts-dir. … A path outside scripts-dir is 400.

**HTTP:** `POST /api/v1/exec/schedules/trigger`
**CLI:** `hoody exec schedules run --script-path <script-path>`

---

### `client.exec` (4) — Script execution and templates

#### `run` — Run a user script with any method, a query, a body and headers, through the SDK transport (kitAuth, retries, middleware, ApiError).

```typescript
client.exec.run<TResponse = unknown>(path: string, options?: ExecScriptCallOptions)
```

**Returns:** `Promise<ApiResponse<TResponse>>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `listCallableScripts` — List the user scripts the connected exec computer can run by name.

```typescript
client.exec.listCallableScripts(options?: ListCallableScriptsOptions & { forceRefresh?: boolean; services?: ExecDynamicServices })
```

**Returns:** `Promise<CallableScript[]>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `call` — Call a user script by name, using the discovered HTTP method.

```typescript
client.exec.call<TResponse = unknown>(scriptNameOrPath: string, params?: Record<string, unknown>, options?: CallScriptOptions & { services?: ExecDynamicServices })
```

**Returns:** `Promise<ApiResponse<TResponse>>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `remote` — A handle on a live script's remote channel; nothing is sent until an op is called.

```typescript
client.exec.remote(urlOrPath: string, options?: ExecRemoteOptions)
```

**Returns:** `ExecRemoteConnection`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.exec.kit` (6) — Health, statistics, active requests, metrics and restart of the exec service

#### `getHealth` — Health Check

```typescript
client.exec.kit.getHealth()
```

**HTTP:** `GET /api/v1/exec/health`
**CLI:** `hoody exec health`

---

#### `getMetrics` — Prometheus Export

```typescript
client.exec.kit.getMetrics()
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/exec/monitor/metrics`
**CLI:** `hoody exec metrics`

---

#### `getStats` — Get Stats

```typescript
client.exec.kit.getStats()
```

**HTTP:** `GET /api/v1/exec/monitor/stats`
**CLI:** `hoody exec stats`

---

#### `getStatus` — Get Restart Status

```typescript
client.exec.kit.getStatus()
```

**HTTP:** `GET /api/v1/exec/system/restart-status`
**CLI:** `hoody exec status`

---

#### `listRequests` — Get Active Requests

```typescript
client.exec.kit.listRequests()
```

**HTTP:** `GET /api/v1/exec/monitor/active-requests`
**CLI:** `hoody exec requests list`

---

#### `restart` — Restart Server

```typescript
client.exec.kit.restart(data?: ExecKitRestartRequest)
```

**Body:** `{ graceful: bool=true, drainTimeoutMs: int=5000, reason: string="API restart request" }`

**HTTP:** `POST /api/v1/exec/system/restart`
**CLI:** `hoody exec restart`

---

### `client.exec.openapi` (6) — OpenAPI spec generation and serving

#### `generate` — Generate User OpenAPI

```typescript
client.exec.openapi.generate(data?: ExecOpenapiGenerateRequest)
```

**Body:** `{ directory: string|null="scripts", directories: string[]|null, subdomain: string|null, execId: string|null, recursive: bool|null=true, includePatterns: string[]|null, excludePatterns: string[]|null, title: string|null="Generated API", description: string|null="Auto-generated from user scripts", version: string|null="1.0.0", baseUrl: string|null }`

- What to scan and how to label the generated document. Every field is optional: `null` takes the default, as does an empty string for a text field, and a value of the wrong type is refused with a 400.
- `directories` — Alternative to `directory`. Only the first entry is scanned, and only when `directory` is not given; use `/user-openapi/merge` to combine several directories.
- `subdomain` — Subdomain namespace: letters, digits, dots, hyphens and underscores, not made only of dots and not a reserved directory name (`node_modules`, `.git`, `.hoody-cache`, `_sdk`, `_hoody`, in any case); it is lowercased. Surrounding whitespace is ignored. … Any other value is refused with a 400.
- `execId` — Exec ID namespace: 1 to 64 letters or digits, with no dots, hyphens or underscores (a hostname cannot carry them); it is lowercased. Surrounding whitespace is ignored. When omitted, `null` or empty, it is taken from the Host header. Any other value is refused with a 400.

**HTTP:** `POST /api/v1/exec/user-openapi/generate`
**CLI:** `hoody exec openapi generate`

---

#### `get` — Serve Generated Spec

```typescript
client.exec.openapi.get(options?: { dir?: string; directory?: string; format?: "json" | "yaml"; subdomain?: string; execId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `dir` | query | Directory relative to the selected execution namespace, or already prefixed with that namespace. Default `scripts` selects the namespace root, or the scripts root when no namespace applies. Leading slashes are dropped, so an absolute filesystem path is not supported. |
| `directory` | query | Alias of `dir`. Ignored when `dir` is provided. |
| `format` | query | Output format. `json` (default) or `yaml`. |
| `subdomain` | query | Limit scan to scripts under this subdomain. Falls back to the Host header when omitted. |
| `execId` | query | Limit scan to scripts under this execId. Falls back to the Host header when omitted. |

**HTTP:** `GET /api/v1/exec/user-openapi/spec`
**CLI:** `hoody exec openapi get`

---

#### `getSchema` — Serve Schema File

```typescript
client.exec.openapi.getSchema(options?: { file?: string; path?: string; subdomain?: string; execId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `file` | query | Script path relative to the selected execution namespace (the scripts root when none applies), or already prefixed with that namespace, for example `default/1/api/users.ts`. Either `file` or `path` is required. Leading slashes are dropped, so an absolute filesystem path is not supported. |
| `path` | query | Alias of `file`. Either `file` or `path` must be provided. |
| `subdomain` | query | Resolve `file` under this subdomain. Falls back to the Host header when omitted. |
| `execId` | query | Resolve `file` under this execId. Falls back to the Host header when omitted. |

**HTTP:** `GET /api/v1/exec/user-openapi/schema`
**CLI:** `hoody exec openapi schema get`

---

#### `listScripts` — List User Scripts

```typescript
client.exec.openapi.listScripts(options?: { directory?: string; dir?: string; subdomain?: string; execId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `directory` | query | Directory relative to the selected execution namespace, or already prefixed with that namespace. Default `scripts` selects the namespace root, or the scripts root when no namespace applies. Leading slashes are dropped, so an absolute filesystem path is not supported. |
| `dir` | query | Alias of `directory`. Ignored when `directory` is provided. |

**Parameters described under `get`:** `subdomain`, `execId`.

**HTTP:** `GET /api/v1/exec/user-openapi/list`
**CLI:** `hoody exec openapi scripts list`

---

#### `merge` — Merge OpenAPI Specs

```typescript
client.exec.openapi.merge(data?: ExecOpenapiMergeRequest)
```

**Body:** `{ directories: string[]|null, specs: object[]|null, title: string|null="Merged API", description: string|null="Combined OpenAPI specification", version: string|null="1.0.0", subdomain: string|null, execId: string|null }`

- The documents to merge: directories to generate from, documents to include, or both. Every field is optional: `null` takes the default, as does an empty string for a text field, and a value of the wrong type is refused with a 400.
- `specs` — OpenAPI documents to merge, as objects; any other entry is refused with a 400. A document without a `paths` object contributes no paths.

**Body fields described under `generate`:** `subdomain`, `execId`.

**HTTP:** `POST /api/v1/exec/user-openapi/merge`
**CLI:** `hoody exec openapi merge`

---

#### `validateSchema` — Validate User Schema

```typescript
client.exec.openapi.validateSchema(data: ExecOpenapiValidateSchemaRequest)
```

**Body:** `{ file: string|null, path: string|null, subdomain: string|null, execId: string|null } (at least one of: file | path required)`

- `file` — Script path relative to the scripts directory, e.g. `default/api/users.ts`. Its `.openapi.json` companion is the file validated. A non-string is refused with a 400.
- `path` — Alias of `file`. Ignored when `file` is provided. A non-string is refused with a 400.

**Body fields described under `generate`:** `subdomain`, `execId`.

**HTTP:** `POST /api/v1/exec/user-openapi/validate`
**CLI:** `hoody exec openapi schema validate`

---

### `client.exec.magicComments` (7) — Magic comments

#### `get` — Read Magic Comments

```typescript
client.exec.magicComments.get(options: { path: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `path` | query | A script path resolved like scripts/read: under the call's scope first (`execId` / `exec_id` / `subdomain`, else the Host's `[<subdomain>.]…-exec-<execId>`), as `<subdomain\|default>/<execId>/<path>` unless it already starts with that prefix; when no file is there, relative to the scripts directory (so `default/1/x.ts` still works from any Host). An absolute path inside the scripts directory is read relative to it. `resolvedPath` in the answer names the file used. |

**HTTP:** `GET /api/v1/exec/magic-comments/read`
**CLI:** `hoody exec magiccomments get <path>`

---

#### `getSchema` — Get Magic Comments Schema

```typescript
client.exec.magicComments.getSchema()
```

**HTTP:** `GET /api/v1/exec/magic-comments/schema`
**CLI:** `hoody exec magiccomments schema get`

---

#### `parse` — Parse Magic Comments Text

```typescript
client.exec.magicComments.parse(data: ExecMagicCommentsParseRequest)
```

**Body:** `{ text*: string }`

**HTTP:** `POST /api/v1/exec/magic-comments/parse`

---

#### `print` — Print Magic Comments Text

```typescript
client.exec.magicComments.print(data: ExecMagicCommentsPrintRequest)
```

**Body:** `{ text*: string, set*: { enabled: bool|null, mode: "worker" | "serverless"|null, timeout: int|null | string, log-level: "none" | "minimal" | "standard" | "full" | "debug"|null, debug: bool|null, log-request-body: bool|null | "full" | "redacted" | "off", log-response-body: bool|null | "full" | "redacted" | "off", log-max-body-size: int|null | string, log-exclude-headers: string[]|null, log-retention-days: int|null, debug-instrument: bool|null, await-promises: bool|null, concurrent: bool|null | int, cors: string|null, cors-credentials: bool|null, cors-methods: string|null, cors-headers: string|null, cors-max-age: int|null, websocket: bool|null, websocket-pre: bool|null, ai: bool|null, ai-model: string|null, ai-temperature: number|null, ai-max-tokens: int|null, description: string|null, tags: string[]|null, label: string|null, schedule: string|null, schedule-timeout: int|null | string, remote-messages: bool|null, remote-call: bool|null, remote-eval: bool|null } }`

- `set` — … An empty string is refused: send null. A key that is not a directive is 400 `UNKNOWN_DIRECTIVE`; `token`, `tokens`, `ai-key` and `remote-token` are 400 `SECRET_DIRECTIVE` (edit their lines in the code); a value the schema refuses is 400 `INVALID_VALUE`, and so is a CORS sub-directive set next to `cors: "none"`.

**HTTP:** `POST /api/v1/exec/magic-comments/print`

---

#### `update` — Update Magic Comments Handler

```typescript
client.exec.magicComments.update(data: ExecMagicCommentsUpdateRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ path*: string, comments*: { enabled: bool|null, token: string|null | string[], mode: "worker" | "serverless"|null, timeout: int|null | string, log-level: "none" | "minimal" | "standard" | "full" | "debug"|null, debug: bool|null, log-request-body: bool|null | "full" | "redacted" | "off", log-response-body: bool|null | "full" | "redacted" | "off", log-max-body-size: int|null | string, log-exclude-headers: string[]|null, log-retention-days: int|null, debug-instrument: bool|null, await-promises: bool|null, concurrent: bool|null | int, cors: string|null, cors-credentials: bool|null, cors-methods: string|null, cors-headers: string|null, cors-max-age: int|null, websocket: bool|null, websocket-pre: bool|null, ai: bool|null, ai-model: string|null, ai-temperature: number|null, ai-max-tokens: int|null, ai-key: string|null, description: string|null, tags: string[]|null, label: string|null, schedule: string|null, schedule-timeout: int|null | string, remote-messages: bool|null, remote-call: bool|null, remote-eval: bool|null, remote-token: "[REDACTED]"|null | object | object[], tokens: string[]|null }, dry_run: bool|null=false, ifRevision: string, opId: string, execId: string, exec_id: string, subdomain: string }`

- `comments` — Directives to set, keyed by directive name. … Keys that are not directives are ignored. A value that would not read back from the script as sent is refused with a 400, and so is a CORS sub-directive set in the same request as `cors: none`, which the script would ignore.
- `ifRevision` — Update only over this revision (magic-comments/read `revision`). A different current revision is 409 `REVISION_MISMATCH`, nothing written. Optional.
- `opId` — … Reusing the id for a different request is 409 `OP_ID_REUSED`; an operation not yet finished answers 409 `OP_IN_PROGRESS` or `OP_OUTCOME_UNKNOWN`, and one ops/settle settled as never received answers 409 `OP_FENCED`. ops/settle tells what became of it when the answer was lost.
- `execId` — Optional execution scope in request body. Query execId/exec_id takes precedence when both are provided. Lowercase alphanumeric, no hyphens: the `-exec-` part of a hostname cannot carry one, so a hyphenated execId names a tree no request could route to and is rejected with 400.
- `exec_id` — Alias for execId (snake_case). Lowercase alphanumeric, no hyphens: the `-exec-` part of a hostname cannot carry one, so a hyphenated execId names a tree no request could route to and is rejected with 400.

**HTTP:** `PUT /api/v1/exec/magic-comments/update`
**CLI:** `hoody exec magiccomments update <path>`

---

#### `updateMany` — Bulk Update Magic Comments

```typescript
client.exec.magicComments.updateMany(data: ExecMagicCommentsUpdateManyRequest)
```

**Body:** `{ directory: string|null, execId: string|null, comments*: { enabled: bool|null, token: string|null | string[], mode: "worker" | "serverless"|null, timeout: int|null | string, log-level: "none" | "minimal" | "standard" | "full" | "debug"|null, debug: bool|null, log-request-body: bool|null | "full" | "redacted" | "off", log-response-body: bool|null | "full" | "redacted" | "off", log-max-body-size: int|null | string, log-exclude-headers: string[]|null, log-retention-days: int|null, debug-instrument: bool|null, await-promises: bool|null, concurrent: bool|null | int, cors: string|null, cors-credentials: bool|null, cors-methods: string|null, cors-headers: string|null, cors-max-age: int|null, websocket: bool|null, websocket-pre: bool|null, ai: bool|null, ai-model: string|null, ai-temperature: number|null, ai-max-tokens: int|null, ai-key: string|null, description: string|null, tags: string[]|null, label: string|null, schedule: string|null, schedule-timeout: int|null | string, remote-messages: bool|null, remote-call: bool|null, remote-eval: bool|null, remote-token: "[REDACTED]"|null | object | object[], tokens: string[]|null }, extension: string|null=".ts", recursive: bool|null=true, dry_run: bool|null=false }`

**Body fields described under `update`:** `comments`.

**HTTP:** `POST /api/v1/exec/magic-comments/bulk-update`
**CLI:** `hoody exec magiccomments batch update --comments-enabled` (or `--comments-mode <comments-mode>` or `--comments-timeout <comments-timeout>` instead of `--comments-enabled`: one of them is required)

---

#### `validate` — Validate Magic Comments

```typescript
client.exec.magicComments.validate(data: ExecMagicCommentsValidateRequest)
```

**Body:** `{ code*: string }`

**HTTP:** `POST /api/v1/exec/validate/magic-comments`
**CLI:** `hoody exec magiccomments validate --code <code>`

---

### `client.exec.modules` (3) — Bundled dependencies

#### `install` — Install Dependencies

```typescript
client.exec.modules.install(data: ExecModulesInstallRequest)
```

**Body:** `{ modules*: string | string[], force: bool=false }`

- `force` — When true, reinstall modules that are already present instead of reporting them as `already-installed`. The copy of `hoody-sdk` in use is never replaced live: `force` only skips that shortcut, and a newer version is staged for the next hoody-exec restart (a version that is not newer is `rejected`).

**HTTP:** `POST /api/v1/exec/dependencies/install`
**CLI:** `hoody exec modules install --modules <modules>`

---

#### `listBundled` — List Bundled Dependencies

```typescript
client.exec.modules.listBundled()
```

**HTTP:** `GET /api/v1/exec/dependencies/bundled`
**CLI:** `hoody exec modules bundled list`

---

#### `test` — Check Dependencies

```typescript
client.exec.modules.test(data: ExecModulesTestRequest)
```

**Body:** `{ code: string|null, modules: string[]|null } (at least one of: code | modules required)`

**HTTP:** `POST /api/v1/exec/dependencies/check`
**CLI:** `hoody exec modules test`

---

### `client.exec.packages.manifest` (3) — The package.json that lists the scripts' runtime dependencies

#### `create` — Init Package Json

```typescript
client.exec.packages.manifest.create(data?: ExecPackagesManifestCreateRequest)
```

**Body:** `{ name: string="hoody-exec-project", version: string="1.0.0", description: string="Hoody Exec project", force: bool=false }`

**HTTP:** `POST /api/v1/exec/package/init`
**CLI:** `hoody exec packages manifest create`

---

#### `get` — Read Package Json

```typescript
client.exec.packages.manifest.get()
```

**HTTP:** `GET /api/v1/exec/package/read`
**CLI:** `hoody exec packages manifest get`

---

#### `update` — Update Package Json

```typescript
client.exec.packages.manifest.update(data?: ExecPackagesManifestUpdateRequest)
```

**Body:** `{ dependencies: { [key: string]: string }|null, scripts: { [key: string]: string }|null, metadata: object|null, remove: string[]|null }`

- `dependencies` — Dependencies to add or change, as package name → version range, e.g. `{"lodash": "^4.17.21"}`. A version that is not a string, or an invalid spec, is refused with a 400.
- `scripts` — package.json `scripts` entries to add or change, as script name → command. A command that is not a string is refused with a 400.

**HTTP:** `POST /api/v1/exec/package/update`
**CLI:** `hoody exec packages manifest update`

---

### `client.exec.routes` (3) — Route resolution, discovery, and testing

#### `list` — Discover Routes

```typescript
client.exec.routes.list(data?: ExecRoutesListRequest)
```

**Body:** `{ baseDir: string="", includeMetadata: bool=false, hostname: string, execId: string }`

**HTTP:** `POST /api/v1/exec/route/discover`
**CLI:** `hoody exec routes list`

---

#### `resolve` — Resolve Route

```typescript
client.exec.routes.resolve(data: ExecRoutesResolveRequest)
```

**Body:** `{ path*: string, hostname: string|null, execId: string|null, omit: string }`

- `path` — URL path to resolve, e.g. `/api/users/42`. A non-string is refused with a 400.
- `hostname` — Hostname namespace: letters, digits, dots, hyphens and underscores, not `.` or `..` and not a reserved directory name (`node_modules`, `.git`, `.hoody-cache`, `_sdk`, `_hoody`). Surrounding whitespace is ignored. … Any other value is refused with a 400.
- `execId` — Exec ID namespace: 1 to 64 letters or digits, with no dots, hyphens or underscores (a hostname cannot carry them). Surrounding whitespace is ignored. When omitted, `null` or empty, it is taken from the Host header. Any other value is refused with a 400.

**HTTP:** `POST /api/v1/exec/route/resolve`
**CLI:** `hoody exec routes resolve --path <path>`

---

#### `test` — Test Route

```typescript
client.exec.routes.test(data: ExecRoutesTestRequest)
```

**Body:** `{ paths*: string[], hostname: string|null, execId: string|null }`

- `paths` — URL paths to resolve, e.g. `["/api/users", "/api/users/42"]`. A non-string entry is refused with a 400.

**Body fields described under `resolve`:** `hostname`, `execId`.

**HTTP:** `POST /api/v1/exec/route/test`
**CLI:** `hoody exec routes test --paths <paths>`

---

### `client.exec.store` (3) — Shared state store

#### `clear` — Clear Shared State

```typescript
client.exec.store.clear(data: ExecStoreClearRequest)
```

**Body:** `{ hostname: string, execId: string, path: string, clearAll: bool=false }`

- `execId` — Exec ID of one deployment: the `<id>` of the host's `-exec-<id>` segment, for example `1`. … Any other value must be lowercase letters and digits only, and cannot be sent with a `hostname` written as `<hostname>/<execId>`; otherwise the request is refused with 400.
- `clearAll` — When true and nothing else is sent, clear the shared state of every hostname and exec ID. … `execId` or `path` without `hostname` is refused with 400. When false (the default), `hostname` is required (400 otherwise).

**HTTP:** `POST /api/v1/exec/shared-state/clear`
**CLI:** `hoody exec store clear`

---

#### `get` — Get Shared State

```typescript
client.exec.store.get(data: ExecStoreGetRequest)
```

**Body:** `{ hostname*: string, execId: string, path: string }`

**Body fields described under `clear`:** `execId`.

**HTTP:** `POST /api/v1/exec/shared-state/get`
**CLI:** `hoody exec store get --hostname <hostname>`

---

#### `set` — Set Shared State

```typescript
client.exec.store.set(data: ExecStoreSetRequest)
```

**Body:** `{ hostname*: string, execId: string, path: string, value*: any, merge: bool=false }`

**Body fields described under `clear`:** `execId`.

**HTTP:** `POST /api/v1/exec/shared-state/set`
**CLI:** `hoody exec store set --hostname <hostname> --value <value>`

---

### `client.exec.cache` (1) — Exec discovery cache

#### `clear` — Clear Cache

```typescript
client.exec.cache.clear(data: ExecCacheClearRequest)
```

**Body:** `{ hostname: string, execId: string, scriptPath: string, clearVm: bool=true, clearState: bool=false, clearAll: bool=false }`

- `execId` — Exec ID of one deployment: the `<id>` of the host's `-exec-<id>` segment, for example `1`. … Any other value must be lowercase letters and digits only, and cannot be sent with a `hostname` written as `<hostname>/<execId>`; otherwise the request is refused with 400.
- `scriptPath` — DEPRECATED: scriptPath-based clear returns HTTP 400. VM cache is keyed by hostname. Use hostname or clearAll=true instead.
- `clearAll` — When true and no `hostname`, `execId` or `scriptPath` is sent, `clearVm` and `clearState` apply to every hostname and exec ID. … `execId` without `hostname` is refused with 400. When false (the default), `hostname` is required (400 otherwise).

**HTTP:** `POST /api/v1/exec/cache/clear`
**CLI:** `hoody exec cache clear`

---

### `client.exec.env` (2) — Env

#### `listKeys` — List Env Keys

```typescript
client.exec.env.listKeys(options: { scriptPath: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `scriptPath` | query | The script whose env chain to list, scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix. |

**HTTP:** `GET /api/v1/exec/env/keys`

---

#### `updateKeys` — Update Env Keys

```typescript
client.exec.env.updateKeys(data: ExecEnvUpdateKeysRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ scriptPath*: string, scope*: "script" | "folder" | "root", rel: string, set: { [key: string]: string }, unset: string[], ifRevision*: string|null, opId: string }`

- `ifRevision` — Required: the file's revision from env/keys, or null when it does not exist yet. A different current revision is 409 `REVISION_MISMATCH`, nothing changed.
- `opId` — … Reusing the id for a different request is 409 `OP_ID_REUSED`; an operation not yet finished answers 409 `OP_IN_PROGRESS` or `OP_OUTCOME_UNKNOWN`, and one ops/settle settled as never received answers 409 `OP_FENCED`. ops/settle tells what became of it when the answer was lost.

**HTTP:** `POST /api/v1/exec/env/update`

---

### `client.exec.packages` (3) — Runtime dependency management

#### `compare` — Compare Packages

```typescript
client.exec.packages.compare(data?: ExecPackagesCompareRequest)
```

**HTTP:** `POST /api/v1/exec/package/compare`
**CLI:** `hoody exec packages compare`

---

#### `install` — Install Packages

```typescript
client.exec.packages.install(data?: ExecPackagesInstallRequest)
```

**Body:** `{ packages: string[], dev: bool=false, save: bool=true, force: bool=false }`

**HTTP:** `POST /api/v1/exec/package/install`
**CLI:** `hoody exec packages install`

---

#### `pin` — Pin Versions

```typescript
client.exec.packages.pin(data?: ExecPackagesPinRequest)
```

**Body:** `{ packages: string[], module: string }`

**HTTP:** `POST /api/v1/exec/package/pin`
**CLI:** `hoody exec packages pin`

---

### `client.exec.sdkTypes` (1) — SDK types

#### `list` — Get SDK Types

```typescript
client.exec.sdkTypes.list(options?: { kit?: string; q?: string; limit?: number; raw?: boolean | "true" | "false" | "1" | "0" })
```

| Parameter | In | Description |
|---|---|---|
| `kit` | query | Kit to list: a client property (`files`, `api`, `exec`, `sqlite`, …), or `client` for the client's own methods (`withComputer`, `login`, …). Any letter case. An unknown kit is a 404 with `details.kits`. |
| `q` | query | Words, all of which must appear in the method's path, name or summary (any letter case). |
| `limit` | query | Most methods to return, 1 to 100 (default 20). `total` counts every match. Write it as plain digits, like 25: no `+`, no leading zeros, no spaces, no fraction (`16.0`), no exponent (`1e3`), no hex. Any other value is refused with 400. |
| `raw` | query | When true, also return the `.d.ts` text of the files declaring the returned methods (`dts`, at most 256 KB). Needs `kit` or `q`. |

**HTTP:** `GET /api/v1/exec/sdk-types`
**CLI:** `hoody exec sdktypes list`

---

### `client.exec.sdks` (4) — Imported SDK management

#### `delete` — Delete SDK

```typescript
client.exec.sdks.delete(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | The SDK ID: the exec ID it was imported under, for example `petstore`. Its directory is `default/<id>`. |

**HTTP:** `DELETE /api/v1/exec/sdk/{id}`
**CLI:** `hoody exec sdks delete <id>`

---

#### `get` — Get SDK

```typescript
client.exec.sdks.get(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | The SDK ID: the exec ID it was imported under, for example `petstore`. Its directory is `default/<id>`. |

**HTTP:** `GET /api/v1/exec/sdk/{id}`
**CLI:** `hoody exec sdks get <id>`

---

#### `import` — Import SDK

```typescript
client.exec.sdks.import(data: ExecSdksImportRequest)
```

**Body:** `{ execId: string|null, source_url*: string, source_auth: { type*: "bearer" | "basic", token: string, username: string, password: string } (at least one of: token | username+password required)|null, middleware: { pre: string|null, post: string|null }|null, magic_comments: { enabled: bool|null, token: string|null | string[], mode: "worker" | "serverless"|null, timeout: int|null | string, log-level: "none" | "minimal" | "standard" | "full" | "debug"|null, concurrent: bool|null | int, cors: string|null, websocket: bool|null }|null, force: bool|null=false }`

- `execId` — Exec ID the SDK is imported under: 1 to 64 lowercase letters or digits. Give the SDK one of its own, for example `petstore`: a folder that already holds scripts and no SDK (often `1`) is refused. When omitted, it is taken from the Host header.
- `source_url` — HTTPS URL of the OpenAPI document to import. It must name a domain (not an IP address), use port 443, and end in `.json`, `.yaml`, `/documentation/json` or `/documentation/yaml`.
- `source_auth` — Credentials sent when fetching `source_url`: either `{"type": "bearer", "token": "…"}` or `{"type": "basic", "username": "…", "password": "…"}`. Credentials that could not be sent as given are refused with a 400, never dropped. Other members are ignored.
- `magic_comments` — Magic-comment directives written into every generated proxy file, keyed by directive name. Only the members listed here are accepted; any other key is refused with a 400, and so is a value that would not read back from the generated file as sent. …
- `force` — Overwrite conflicting files (untracked files, and files changed since the last import) instead of answering 409 with a dry-run report.

**HTTP:** `POST /api/v1/exec/sdk/import`
**CLI:** `hoody exec sdks import --source-url <source-url>`

---

#### `list` — List SDKs

```typescript
client.exec.sdks.list()
```

**HTTP:** `GET /api/v1/exec/sdk/list`
**CLI:** `hoody exec sdks list`

---

### `client.exec.namespaces` (1) — Script namespaces on disk (exec-IDs and imported SDKs)

#### `list` — List All Exec Ids

```typescript
client.exec.namespaces.list()
```

**HTTP:** `GET /api/v1/exec/list`
**CLI:** `hoody exec namespaces list`

---

### `client.exec.ops` (1) — Ops

#### `settle` — Settle Op

```typescript
client.exec.ops.settle(data: ExecOpsSettleRequest)
```

**Body:** `{ opId*: string, sentAfter*: number }`

**HTTP:** `POST /api/v1/exec/ops/settle`

---

### `client.exec.templates` (6) — Script templates

#### `create` — Create Custom Template

```typescript
client.exec.templates.create(data: ExecTemplatesCreateRequest)
```

**Body:** `{ name*: string, code*: string, metadata: { category: string="custom", tags: string[], description: string="Custom template", params: string[], version: string="1.0.0", author: string="User" }|null }`

- `name` — Template name: letters, digits, dots, hyphens and underscores, at most 64 characters, starting with a letter or digit and never containing `..`. A name already taken by a built-in template is refused with a 409.
- `code` — Template source. It is stored after a generated metadata header. A non-string is refused with a 400.
- `metadata` — Template metadata. An omitted or null `metadata` takes the defaults, as does an omitted member; a member of the wrong type, or a metadata value that is neither an object nor null, is refused with a 400.

**HTTP:** `POST /api/v1/exec/templates/create-custom`
**CLI:** `hoody exec templates create --name <name> --code <code>`

---

#### `delete` — Delete Custom Template

```typescript
client.exec.templates.delete(name: string)
```

| Parameter | In | Description |
|---|---|---|
| `name` | path | The custom template to delete, as templates/list names it: letters, digits, dots, hyphens and underscores, at most 64 characters, starting with a letter or digit and never containing `..` (400 otherwise). A built-in template cannot be deleted: its name, like any name with no custom template, is 404. |

**HTTP:** `DELETE /api/v1/exec/templates/delete-custom/{name}`
**CLI:** `hoody exec templates delete <name>`

---

#### `generate` — Generate From Template

```typescript
client.exec.templates.generate(data: ExecTemplatesGenerateRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ name*: string, variables: object, outputPath: string, saveFile: bool=false, execId: string, exec_id: string, subdomain: string }`

- `outputPath` — Where to save the script when `saveFile` is true, as scripts/write takes a path: under the call's scope (`execId` / `exec_id` / `subdomain`, else the Host's `[<subdomain>.]…-exec-<execId>`), as `<subdomain|default>/<execId>/<outputPath>` unless it already starts with that prefix; relative to the scripts directory only when the call has no scope. …
- `saveFile` — When true, write the generated script to `outputPath` (required then). When false (the default), only return the code.
- `execId` — Optional execution scope in request body. Query execId/exec_id takes precedence when both are provided. Lowercase alphanumeric, no hyphens: the `-exec-` part of a hostname cannot carry one, so a hyphenated execId names a tree no request could route to and is rejected with 400.
- `exec_id` — Alias for execId (snake_case). Lowercase alphanumeric, no hyphens: the `-exec-` part of a hostname cannot carry one, so a hyphenated execId names a tree no request could route to and is rejected with 400.

**HTTP:** `POST /api/v1/exec/templates/generate`
**CLI:** `hoody exec templates generate <name>`

---

#### `list` — List Templates

```typescript
client.exec.templates.list(options?: { category?: string; includeBuiltin?: boolean; includeCustom?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `category` | query | Filter templates to a single metadata category (e.g. `api`, `utility`). Omit to list all categories. |
| `includeBuiltin` | query | Include built-in templates in the result set. Default `true`. Over raw HTTP the query value may also be `1` or `0`. |
| `includeCustom` | query | Include user-supplied templates (from `_hoody/templates/`) in the result set. Default `true`. |

**HTTP:** `GET /api/v1/exec/templates/list`
**CLI:** `hoody exec templates list`

---

#### `preview` — Preview Template

```typescript
client.exec.templates.preview(options: { name: string; variables?: string })
```

| Parameter | In | Description |
|---|---|---|
| `name` | query | Template to preview: a built-in one or a custom template's (see templates/list). Required. A name that is not a built-in one must keep the custom-name rule (letters, digits, dots, hyphens and underscores, at most 64 characters, starting with a letter or digit and never containing `..`), or it is 400; a name with no template is 404. |
| `variables` | query | JSON text of an object, such as `{"NAME":"users"}`: each value replaces the literal `{{<key>}}` placeholders in the template code. The answer's `code` has them replaced and `originalCode` is the code as stored. Text that is not valid JSON is answered with 500. Nothing is saved. |

**HTTP:** `GET /api/v1/exec/templates/preview`
**CLI:** `hoody exec templates preview <name>`

---

#### `update` — Update Custom Template

```typescript
client.exec.templates.update(name: string, data?: ExecTemplatesUpdateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `name` | path | The custom template to change, as templates/list names it: letters, digits, dots, hyphens and underscores, at most 64 characters, starting with a letter or digit and never containing `..` (400 otherwise). A built-in template cannot be changed: its name, like any name with no custom template, is 404. |

**Body:** `{ code: string, metadata: object }`

- `code` — New template source, stored as sent after the template's metadata header. Omitted or null keeps the current source; a value that is not a string is refused with 400.
- `metadata` — Metadata members to change: `category`, `description`, `version` and `author` (strings), `tags` and `params` (arrays of strings). … Omitted or null changes no member; a member of the wrong type, or a value that is not an object, is refused with 400.

**HTTP:** `PUT /api/v1/exec/templates/update-custom/{name}`
**CLI:** `hoody exec templates update <name>`

---

### `client.exec.tests` (3) — Tests

#### `delete` — Delete Script Tests

```typescript
client.exec.tests.delete(options: { scriptPath: string; ifRevision: string; opId?: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `scriptPath` | query | The script whose saved cases to remove, scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix. |
| `ifRevision` | query | The saved set's revision from tests/list. A different current revision is 409 `REVISION_MISMATCH`, nothing removed. |
| `opId` | query | Journals the change under this id (16-64 letters, digits, `_` or `-`). Resending the identical request with the same id after it finished answers the stored outcome without changing anything again. Reusing the id for a different request is 409 `OP_ID_REUSED`; an operation not yet finished answers 409 `OP_IN_PROGRESS` or `OP_OUTCOME_UNKNOWN`, and one ops/settle settled as never received answers 409 `OP_FENCED`. ops/settle tells what became of it when the answer was lost. |

**HTTP:** `DELETE /api/v1/exec/tests/delete`

---

#### `list` — List Script Tests

```typescript
client.exec.tests.list(options: { scriptPath: string; execId?: string; subdomain?: string })
```

| Parameter | In | Description |
|---|---|---|
| `scriptPath` | query | The script whose saved cases to list, scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix. |

**HTTP:** `GET /api/v1/exec/tests/list`

---

#### `set` — Put Script Tests

```typescript
client.exec.tests.set(data: ExecTestsSetRequest, options?: { execId?: string; subdomain?: string })
```

**Body:** `{ scriptPath*: string, cases*: object[], ifRevision*: string|null, opId: string }`

- `scriptPath` — The script the cases belong to (it must exist), scoped like scripts/read: under the call's execId / subdomain unless it already starts with that prefix.
- `ifRevision` — Required: the saved set's revision from tests/list, or null when none is saved. A different current revision is 409 `REVISION_MISMATCH`, nothing changed.
- `opId` — … Reusing the id for a different request is 409 `OP_ID_REUSED`; an operation not yet finished answers 409 `OP_IN_PROGRESS` or `OP_OUTCOME_UNKNOWN`, and one ops/settle settled as never received answers 409 `OP_FENCED`. ops/settle tells what became of it when the answer was lost.

**HTTP:** `PUT /api/v1/exec/tests/put`

