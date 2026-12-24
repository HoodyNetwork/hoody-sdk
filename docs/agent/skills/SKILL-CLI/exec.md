> _**CLI skill · `exec` namespace** · ~17,293 tokens · hoody-sdk v1.0.8_

# `exec` — micro-services: any script or API as an instant HTTP endpoint

## Purpose

**For scripts, webhooks, automations, or an API the person asked to have on Hoody Exec.** An ordinary site, page, app or API the person will open runs as a registered `daemon` program with its checked link (§ Give a checked link). A `.ts` / `.js` file written with `hoody exec scripts write` is a live HTTP handler at once: no framework, no build step, no deploy. **A script already has the Hoody SDK (`hoody`), the AI (`ai`), a shell (`$`) and a database in scope, with no import, install or key: start from the complete script in workflow 1 instead of calling Hoody with `curl` and a token written in the file.** The kit keeps it loaded and ready: each request is fast, supervised, schematized via magic comments / OpenAPI, log-streamed, metric-instrumented, and updateable by overwriting the file. Treat each script like a tiny microservice — single responsibility, simple in spirit, but it can shell out to anything (curl, ffmpeg, Python, native binaries, …) since it runs as a normal process inside the computer.

**Routes only auto-mount for `.ts` / `.js` files.** Bare `.sh` / `.py` files dropped in the scripts dir are NOT exposed as HTTP — wrap them by writing a thin `.ts` handler that shells out via `Bun.$`. From a `.ts` handler you can run anything on `$PATH` (curl, ffmpeg, Python, native binaries) in one line.

A **public** address for a script is an alias: workflow 3, only on the person's yes, with any access rule set first.

**Trust model — read carefully.** Scripts run inside the computer with full computer privileges, as root. They are NOT a sandbox for untrusted user code. Anyone who can invoke a script can do everything the script can do (read files, hit other kits, spawn processes). Use them for *your* APIs / cron logic / webhooks / ETL — don't expose them as an arbitrary code-execution surface to anonymous internet users without thinking through the gate stack first.

## When to use

- A small API or endpoint the person asked to have on Hoody Exec, instead of a Node app + framework.
- A script on a schedule (`// @schedule`, workflow 2).
- **"Build a workflow"** — multi-step pipelines (call agent A → validate with agent B → trigger action C, fan-out / fan-in, retry logic, conditional branches). One script = one orchestrator; each step is a function call inside the same Bun process, so no inter-service plumbing. What lasts between requests is in "State between requests" in Quirks.
- Webhooks (GitHub / a payment provider / your CI), ETL pipelines, batch transformers, AI agent tools.
- Wrap a bash one-liner or Python helper as an HTTP API with zero scaffolding.
- Describe inputs / outputs in a companion `.openapi.json` file per script, auto-publish OpenAPI.
- Install and pin npm deps in the kit's one shared scripts-root `package.json` (every script uses the same versions), stream logs/metrics.

## When NOT to use

- **Untrusted-input code execution** — it's not sandboxed. Use a fresh computer (or a stricter runtime) per untrusted caller.
- Long-lived processes / supervisors → `daemon` (exec is request/response).
- Schedules that must also run while the kit is stopped → `cron`. (An Exec schedule runs as root inside the kit. It comes back after a restart of the kit or the computer; while the kit is stopped nothing fires, and missed runs are not caught up.)
- File I/O outside the scripts dir → `files`. Interactive shells → `terminal`. Computer lifecycle → `api`. Headless web → `browser`.

## Prerequisites

- Scripts dir `/hoody/storage/hoody-exec/scripts/{subdomain}/{instanceId}/` (subdomain defaults to `default`, e.g. `…/scripts/default/1/`) is service-managed; write only via `hoody exec scripts write`.
- **The global `hoody` is the Hoody SDK, scoped to the computer the script runs on**: `hoody.files.readText(path)` or `hoody.curl.run({...})` needs no `require`, login or `withComputer()`, and no token under the default allow policy. `require('hoody-sdk')` works too, with no install step; a script that declares its own `hoody` or builds `new HoodyClient(...)` (explicit config) keeps its own.
- **Account calls (`hoody.api.*`) and other computers (`hoody.withComputer(id)`, with `await`) need an account token**, which the global reads as `HOODY_TOKEN` from the script's `.env` companion (`<script>.env`, or `_default.env` of its folder); without one the call fails with `HOODY_CLIENT_NOT_CONFIGURED`. Put a token there only after the person agreed: whoever can call the script then acts with their account, so give that script a `// @token` too. A kit protected by proxy permissions takes the credential its group expects as `kitAuth` (`hoody.withComputer(id, { kitAuth })`); none is read from the environment.
- `upgrade_required` at the first use of `hoody`: the installed SDK is too old (a 1.0.0-beta copy is never updated by itself). Request the version the error names (1.0.1) with `hoody exec modules install` (the package hoody-sdk at that version), then `hoody exec restart`. Otherwise Exec keeps the SDK current: a newer stable release that `^` of the installed version allows becomes active at the next kit start. A version you declare in the scripts-root `package.json` limits that (an exact one stops it), and a request outside it is rejected: change the declaration first.
- The `hoody` CLI is also on `$PATH` if you'd rather shell out, but exec sets no account token. Kit commands for this computer need none; account commands and other computers do: after the person agreed (see above), put `HOODY_TOKEN=<token>` in the script's `.env` companion. A program the script starts without an `env` of its own gets the script's `process.env`, those values included.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Write, validate, check the route

A complete script: it takes a message, lets the built-in AI summarize it, stores both in a database and answers with JSON. Everything it uses (`req`, `res`, `ai`, `hoody`) is already there; copy its shape for your own.

```bash
# P, C, N: project id, computer id, server name (hoody computers get <id>)
KIT="https://${P}-${C}-exec-1.${N}.computers.hoody.com"

# 1. Look up the exact SDK method first: signature, parameters and an example, from the SDK copy scripts load
hoody --computer "$C" exec sdktypes list --kit sqlite --query "sql query" -o json

# 2. Write it. Callers must send the token; without that line anyone who has the address can run the script
TOKEN=$(openssl rand -hex 24); echo "$TOKEN"   # note it now: later reads show [REDACTED]
CODE=$(cat <<'JS'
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
JS
)
hoody --computer "$C" exec scripts write feedback.js --if-not-exists --typecheck -o json --content "// @token $TOKEN
$CODE" || exit 1   # refused (name taken, or an error found): go no further, /feedback may be another script

# 3. Check the route (this does not run the script): matched must be true, scriptPath the file you wrote (the resolvedPath of step 2: default/1/feedback.js)
hoody --computer "$C" exec routes resolve --path /feedback -o json
hoody --computer "$C" exec scripts read feedback.js -o json | jq -r .content   # the stored text

# 4. Only when the person asked you to run it:
curl -sS -X POST "$KIT/feedback" -H "X-Token: $TOKEN" -H 'Content-Type: application/json' \
  -d '{"text":"The invoice page is slow on my phone."}'
# → {"id": 1, "summary": "..."}
```

1. **What a script has at hand, without import or key.** `hoody`: every kit of this computer (`hoody.files.readText(path)`, `hoody.files.upload(path, text)`, `hoody.sqlite.sql.query({ db, sql, params })`, `hoody.curl.run({ url, method, json })`, `hoody.notifications.send({ display: '1', summary, body })`, …). `ai`: `(await ai.generate(prompt)).text`, `(await ai.object({ schema: z.object({ … }), prompt })).object`, `return (await ai.stream(prompt)).textStream`. `$` runs a program, `fetch` calls any URL, `Database` is `bun:sqlite`; `fs`, `path`, `crypto`, `z`, `axios`, `cheerio`, `dayjs`, `lodash`, `yaml` and `jwt` are loaded too, and any other npm package installs itself at its first `require`. `metadata` holds the query and route parameters, `shared` is memory between requests (lost on restart), `process.env` the `.env` values. **Most kits start on their first request.** A read waits for that; a call that writes can fail once with `502 BACKEND_GATEWAY_ERROR`, so call that kit's `hoody exec health` first, as the scripts here do.
2. **What it answers.** A returned object is JSON, a string is text or HTML, nothing is 204; `res.status(400).json({ … })` sets a status. To stream, return an async generator, or `return res.sse(async (send) => { await send({ data: … }); })` for server-sent events. An error you do not catch is a 500 with the message `VM Error in script '<name>': …`. `// @timeout 60s` ends the waiting with a 504, not the work itself; without the line the limit is an hour. **Give a time limit its unit** (`60s`, `5m`): a bare number is milliseconds.
3. **Scripts and every program they start run as root, and `HOME` is not set.** Write full paths (`/home/user/...`): `~/papers` is not expanded in `fs`, `Bun.file`, `Bun.write` and `Database` (error `ERR_TILDE_PATH`, which names the full path; `Bun.file('~/x')` itself does not throw, reading or writing it does; `fs.existsSync` and the file's `.exists()` just say `false`), means `/papers` in a `$` command and `/root/papers` in `bash`; `$HOME/papers` means `/papers`; and a `.env` file cannot set `HOME` or `PATH`. A file written with `hoody.files.upload` belongs to `user`; one written with `fs` or by a program belongs to root, so hand it over with ``await $`chown user:user ${file}` ``.
4. **A write replaces a file of that name without asking.** `--if-not-exists` refuses instead (409: choose another name). To change a script, read it first (`hoody exec scripts read`) and write it without that switch. A `.env` file has no history: what you overwrite there is gone.
5. **The type check finds wrong SDK calls before the script runs.** `--typecheck` answers 400 with line, message and the methods that do exist in `details.validation.typecheck.diagnostics` (`hint.candidates`). The first check installs the compiler and can outlast the 30 seconds your call waits: after a timeout read the script back before you write again. A check that cannot run does not stop the write (`typecheck.error` says why). Missing directories are created and the syntax is checked by default; a failed check is 400 with the report in `details.validation`.
6. **Give the person the address only after the route check.** With the Hoody Agent's own `hoody_exec_*` tools: write and validate, then call `hoody_exec_routes` with `action: "resolve"` and the path you mean. Go on only when the answer has `matched: true` and the `scriptPath` you wrote (the write's `resolvedPath`, such as `default/1/feedback.js`); give its `script_url.private_url` exactly as returned and say it is not checked. A dynamic route answers with its pattern (such as `/users/[id]`). Never invoke a script just to prove its link: running it does its real work. That address is for the computer's owner; anyone else gets an alias (workflow 3).
7. Only when the person asked you to run it: call the bare path, never `/api/v1/exec/…`: `POST {EXEC_BASE_URL}/<path-without-extension>`, or the script's own subcommand of `hoody exec` (see Quirks). `hoody exec scripts read` shows the stored text, `hoody exec scripts list` all scripts.

### 2. Run a script on a schedule

A complete scheduled script: every night it packs a folder, and when that fails the person gets a notification and the history says `error`.

```bash
TOKEN=$(openssl rand -hex 24)   # the script has an address too; the schedule itself needs no token
CODE=$(cat <<'JS'
// @schedule 0 3 * * *
// @schedule-timeout 10m
// @description Every night at 03:00 UTC: packs /home/user/projects into /home/user/backups
const source = '/home/user/projects';   // full paths: ~ and $HOME are not /home/user here
const file = '/home/user/backups/projects-' + new Date().toISOString().slice(0, 10) + '.tgz';
const part = file + '.part';
try {
  await $`install -d -o user -g user /home/user/backups`;
  await $`tar -czf ${part} -C ${source} .`.quiet();   // $ throws when a program ends with an error code
  await $`chown user:user ${part}`;
  fs.renameSync(part, file);                          // only a complete archive gets the real name
  return { file, bytes: fs.statSync(file).size };
} catch (e) {
  const why = e.stderr?.toString().trim() || e.message;
  await hoody.notifications.kit.getHealth()           // starts the service if it sleeps and waits for it
    .then(() => hoody.notifications.send({ display: '1', summary: 'Nightly backup failed', body: why.slice(0, 900), urgency: 'critical' }))
    .catch((n) => console.error('the notification failed too:', n.message));
  throw new Error('backup failed: ' + why);           // without a throw the run counts as ok
}
JS
)
hoody --computer "$C" exec scripts write backup-projects.js --if-not-exists --typecheck -o json --content "// @token $TOKEN
$CODE" || exit 1   # refused: stop here, or the run below starts whatever script has that name
hoody --computer "$C" exec schedules list -o json     # it is registered: nextFire

# Run it once now, through the schedule. This does the real job.
hoody --computer "$C" exec schedules run --script-path backup-projects.js --force -o json
# → {"triggered": true, "status": "ok", "durationMs": ...}; a failed run has "status": "error" and the thrown text in "error"
hoody --computer "$C" files get /home/user/backups    # look at the result itself

# Later: what happened at night
hoody --computer "$C" exec schedules history list --script-path backup-projects.js --limit 5 -o json
```

1. **The times are UTC**, in 5 fields (`minute hour day month weekday`) or as `@hourly`, `@daily`, `@weekly`; one `// @schedule` per file. Every `hoody exec scripts write` registers the file again (`hoody exec schedules reload` is only for files changed some other way). Without `// @schedule-timeout` (or `// @timeout`) a run gets 30 seconds; at the limit it is recorded as `timeout`, while programs it started may still be running.
2. **Run it once through the schedule and look at the result itself**, not only at `ok`: `ok` means nothing was thrown. `notes` in the answer and in the history names a program the script started that failed all the same. That run does the real job: if it sends, orders, pays or deletes and the person did not ask for a run, ask first. If your own call times out, the run goes on: read the history.
3. **A program that fails must fail the script.** `$` throws by itself; after `.nothrow()`, `spawnSync` or `spawn`, test the exit code and `throw`. A `res.status(500)` does not count as a failure in a scheduled run.
4. A run has no caller: `req.body` is `null`, `metadata.trigger` is `'cron'`, and `fetch('/x')` with a relative address throws. A run that is still going when the next one is due makes that one drop out; runs missed while the computer or the kit was off are not caught up. After a restart of the computer the schedule comes back by itself.
5. Because of the `// @token`, web callers without it get 401 and `hoody exec schedules run` needs `--force`. The notification reaches the devices on which the person turned alerts on (→ see `notifications`); the history keeps the error either way.
6. Stop it, keeping the script: `hoody --computer "$C" exec magiccomments update backup-projects.js --comments-schedule ''`; then `hoody exec schedules list` no longer shows it. Or delete the script you wrote, keeping a copy for 30 days: `hoody --computer "$C" exec scripts delete backup-projects.js --keep-copy -y`. Archives of earlier nights stay, and nothing deletes old ones: tell the person.

### 3. Give a script a public address

Only on the person's explicit yes to this exposure and its scope; a yes to building the script, YOLO mode or a trust grant is not that yes. With the Hoody Agent's tools make an alias only through `hoody_exec_aliases`, and use `hoody_proxy_permissions_get` / `hoody_proxy_permissions_set` for access rules. Never give out the `exec-1` address: under the default policy it also opens the management API, which writes and runs scripts as root.

1. **Decide first who may use it: the alias is open as soon as it exists.** For programs that can send a header, the script's `// @token` is enough (workflow 1). For people with a browser, set a password on `exec` BEFORE you create the alias. That rule covers every script on this computer, their other links and webhooks, your own calls to this kit and a script's `hoody.exec.*` calls included, so tell the person. Read the rules (`file_version` is `0` when there are none) and take a group name that is not in them yet, because a write replaces the group of that name:

```bash
hoody --computer "$C" computers proxy permissions get -o json
hoody --computer "$C" computers proxy groups password set exec-users --auth-username '<user>' --auth-password '<password>' --salt '<random>' --if-match 'file:v<N>'
hoody --computer "$C" computers proxy groups permissions set exec-users exec --access true --if-match 'file:v<N+1>'
```

2. With a password rule, first call the script's `exec-1` address without the password until it answers 401: the old rules still count for about 10 to 20 seconds. Then create the alias (`--computer-id`, `--program exec`, and `--target-path '/<your-script>'` as the landing page): `hoody proxy aliases create --computer-id <id> --program exec --target-path /<script> --alias <name>`. The `url` in the answer, `https://<alias>.{server_name}.computers.hoody.com`, is the address to give. `409 ALIAS_IN_USE`: take another name, never take over the other alias.
3. With the password rule everybody else gets 401. A token, JWT or IP group also needs the `default` policy `deny`, which closes every other link without a grant of its own, the owner's included: only when the person asked for that. Never remove or replace existing rules to do this.
4. **What the alias opens.** An exec alias that leaves `--allow-path-override` out is pinned to the script: it answers at the alias root and at `/<your-script>`, with the visitor's method, body and the query keys the target does not set; any other path is `404 ALIAS_PATH_PINNED`. Pass `--allow-path-override` only when callers need other paths: the alias then opens EVERY script of the kit, all but the management API under `/api/v1/exec/` (`404 ALIAS_PATH_PROGRAM_API`). For an uptime check, pin an alias to `/api/v1/exec/health`; never pin one to another management endpoint: writing, running and deleting scripts would be public. An alias keeps the value it was created with: before you share an old link, check its `allow_path_override` in `hoody proxy aliases list -o json`.

### 4. Pin deps, iterate

1. `hoody exec modules test` → `hoody exec modules install` → `hoody exec packages pin` (example 3). All scripts share one `package.json`: a version you change there changes for every script.
2. `hoody exec scripts validate` + `hoody exec magiccomments validate` (`// @description`, `// @cors`, `// @timeout`).
3. `hoody exec scripts write` (auto-validates unless `--no-validate`).
4. `hoody exec cache clear` — drop cached worker VMs, selected by `--hostname` (optionally with `--exec-id`) or `--clear-all`; a call with neither is a 400. The `shared` state survives unless you also pass `--clear-state`.

### 5. Debug + OpenAPI

1. `hoody exec logs list` / `hoody exec logs search` / `hoody exec logs get` (one JSON response; `lines` and `tail` pick the slice). For a live tail use `hoody exec logs stream` (SSE).
2. `hoody exec requests list` / `hoody exec stats`; per script, `hoody exec scripts stats list` first, then `hoody exec scripts stats get` with one `scriptPath` from that listing (example 7).
3. `hoody exec openapi scripts list`, then `hoody exec openapi generate` / `hoody exec openapi get` (a document built from the current scripts) or `hoody exec openapi merge` (example 5). None of the three writes anything to disk.

## Quirks & gotchas

- **Direct execution / top-level `return` is the canonical script shape**; `req`, `res`, `metadata`, `shared`, `console`, `require` and `hoody` (a hoody-sdk client scoped to the computer the script runs on) are auto-injected. `module.exports = handler` and many `export default` forms are accepted as compatibility inputs. A script may instead export one function per HTTP method (`export async function GET(request)`, `POST`, …; the first argument is a Web `Request`): `HEAD` falls back to `GET`, `OPTIONS` is answered automatically, and any other method without an export answers 405 with `Allow`. The pattern-normaliser never rewrites the stored file; it rewrites the code at load time on every request, independent of `validate`.
- **Reads redact secrets.** `hoody exec scripts read` replaces the values of `// @token` and `// @ai-key` lines with `[REDACTED]`. Writing that content back keeps the stored secret for each placeholder; a placeholder with no stored secret to restore is refused.
- **`req.rawBody` holds the request bytes as received** (a Buffer), next to the parsed `req.body`, whenever the kit parses the body for you. Verify webhook signatures against `req.rawBody`; re-serialising `req.body` does not reproduce the sender's bytes. A script that declares `// @rawBody` (or `// @rawBody true`) gets neither field: `req` stays the raw request stream, so read and hash that stream yourself. `// @rawBody false` keeps normal parsing, so `req.body` and `req.rawBody` are set as usual. These three lines are the only accepted forms: with any other text after `// @rawBody` the line is ignored and the body is parsed. `GET` and `HEAD` bodies are never read.
- `hoody exec scripts delete <path>` asks before it deletes; pass `-y` when no one is at the terminal. With `--keep-copy` the answer names the kept copy in `kept.version`, and for 30 days a `POST` to `$KIT/api/v1/exec/scripts/restore` with `{"path":"<path>","version":"<kept.version>","ifRevision":null}` (no command for it) puts it back; a file over 1 MiB, or no room left for copies, refuses the delete with 409. Without a copy the file is gone.
- `hoody exec scripts write` creates missing directories and validates by default (`--no-create-dirs` and `--no-validate` turn that off). `.md`/`.yaml`/`.env`/any other non-`.ts`/`.js`/`.json` extension skip; `.json` JSON.parse; only `.ts`/`.js` full pipeline.
- Invocation = bare path (`POST /greeting`), NOT `/api/v1/exec/...`. The CLI mounts every script as a subcommand of `hoody exec`, named by its route with `/` written `-` (`/admin/users` is `admin-users`; a route parameter is a positional argument). A script without an `.openapi.json` sidecar takes `--method` (default `GET`), `--query-param key=value`, `--header 'Name: value'` and `--body <json|@file.json>`; one with a sidecar takes its declared fields as flags (and `-<method>` is appended to the name when it declares several methods). A script named like a built-in subcommand (`logs`, `scripts`, `stats`, …) or a reserved word such as `admin` or `internal` is not mounted: call its URL. The list is cached for 5 minutes; `hoody exec scripts write`, `hoody exec scripts move` and `hoody exec scripts delete` drop the cache, and `--refresh-scripts` re-reads it.
- Proxy-alias uses `--program exec`; `hoody computers proxy services list` returning `[]` is normal (it lists only services named in proxy permission rules or hooks).
- `hoody exec schedules run` and `hoody exec schedules history list` scope a relative `scriptPath` by the kit URL you call, like `hoody exec scripts write`: through the `exec-1` kit URL, `tick.js` means `default/1/tick.js` (the `scriptRel` of `hoody exec schedules list`), and a path that already starts with `default/1/` is kept as is. An absolute `scriptPath` is used as given (history converts it to the root-relative form); a script at the scripts root, outside any deployment folder, is reachable from a deployment URL only by its absolute path.
- `hoody exec scripts write`/`delete` accept optional `execId` + `subdomain`; query wins.
- `hoody exec magiccomments update` and `hoody exec magiccomments get` resolve `path` like `hoody exec scripts write`: through the `exec-1` kit URL, `tick.js` is looked up as `default/1/tick.js` first (the `execId` / `subdomain` parameters pick another deployment), then as given relative to the scripts root, so the root-relative `default/1/tick.js` (the write's `resolvedPath`, or its `path` in `hoody exec scripts list`) also works; the first that exists is used, and none answers 404 `Script not found`.
- `hoody exec magiccomments batch update` with neither `--dir` nor `--exec-id` edits the calling deployment's own tree (`default/1` through `exec-1`); a `--dir` resolves like a script path (under the calling deployment's tree first, then relative to the scripts root). It edits only `.ts` files unless you pass `--extension .js`.
- `hoody exec magiccomments update` sets `// @schedule` (`comments.schedule`; an empty string removes it; `@monthly` and `@yearly` work too). A scheduled run without `// @schedule-timeout` uses `@timeout`, else 30 s. The update starts the schedule refresh and does not wait for it: confirm the registration with `hoody exec schedules list` and its `nextFire`.
- A `@schedule` fire bypasses the script's `@token`, and a script that also declares `@websocket` is not registered (`hoody exec schedules history list` records it as `incompatible`). The `curl` kit's schedules take 6 fields (seconds first); the `cron` namespace takes 5, in the computer's own crontab.
- **Built-in AI, zero setup — never wire up your own provider/key for AI in a script.** Every endpoint gets these script-scoped bindings, enabled by default (off with `// @ai false`): `ai`, `openai` (provider factory), `model` (the default model instance), and `generateText`/`streamText`/`generateObject`. They are already wired to **Hoody AI** (`https://ai.hoody.com/api/v1` unless the kit runs with another `--ai-url`; default model **`hoody-ai/hoody-free`** unless `--ai-default-model` changes it). **No `require()`, no base URL, and no API key**: the key defaults to `computer-<hash>`, and `// @ai-key <custom-tag>` replaces it. `// @ai-model <provider/model>`, `// @ai-temperature 0.7` and `// @ai-max-tokens 2048` set the defaults of the `ai` helpers. What a model costs and what happens without wallet credit is decided by the AI service. A paid model spends the person's AI credit, on every call by anyone who has the address: use one only when they asked for it. A token limited to realms cannot read the AI balance (403 `REALM_TOKEN_ACCOUNT_MONEY`): treat the credit as unknown, keep the free default, and let the AI service decide when the user asked for a paid model.
- **How the built-in AI is called.** `ai` is a name in the script's own scope, not a global: `globalThis.ai` is undefined, a module the script imports does not see it (pass `ai` in), and `pre.js` / `post.js` get no AI helpers. Every helper returns the SDK result object, never a bare string: `(await ai.generate(prompt)).text`, `return (await ai.stream(prompt)).textStream` (streamed as `text/plain`), `(await ai.object({ schema, prompt })).object`. `ai.generate` also takes `{ prompt, system, messages, model, temperature, maxTokens }`. `<script>.system.md` beside the script, else `_system.md` in the same directory, is the default `system` of `ai.generate` / `ai.stream` / `ai.object` (never read it yourself); an explicit `system` option replaces it, and the raw `generateText` / `streamText` / `generateObject` get none, so pass `system` to them yourself. `@ai-model` also picks the injected `model` that `generateText({ model, prompt })` takes.
- **State between requests.** The script body runs again on every request, so its top-level `let` / `const` / `Map` start empty each time. `shared` is one object per deployment (`<hostname>/<execId>`), the same object for every script of that deployment, kept between requests in both modes. `// @mode worker` additionally keeps `globalThis` values between requests (one VM per deployment, shared by its worker scripts); the default serverless mode builds a fresh VM per request. Both are memory only: lost on restart, and dropped together when the kit evicts an idle deployment from its bounded cache (`--vm-cache-cap`, default 1000 deployments). Keep anything that must last in `bun:sqlite` (`Database` is predefined), the `sqlite` kit or the `files` kit.
- **Request body.** `req.body` is parsed JSON, a urlencoded form as an object (a repeated key keeps its last value), or for `multipart/form-data` the text fields only; any other content type is a Buffer. Uploaded files are in `req.files`, one entry per file (empty files and repeated field names included): `{ fieldName, filename, type, size, data }` with `data` a Buffer and `type` the MIME type the runtime reports: from the part's declared Content-Type or from the filename, depending on the Bun version (`a.pdf` sent as `text/plain` gave `application/pdf` on Bun 1.4.5 and `text/plain` on 1.5.0), and `""` when neither says anything. The sender chooses both, so check the bytes when the type matters.
- **`pre.js` / `post.js` are per directory.** They run around each HTTP request to a script in their own directory (its `index` included) and never for subdirectories or parent directories, so `admin/pre.js` does not guard `admin/deep/x.js`. `.ts` works too. They also run around each `@schedule` fire of a script in their directory: the fire has no client-supplied headers and `req.body` is `null`, so a header guard like the `X-Admin-Key` check in example 10 stops the scheduled script (its run still says `ok`). To let scheduled fires through such a guard, test `metadata.trigger === 'cron'` before the header check, or keep scheduled scripts in a directory without the guard. A non-null return from `pre.js` (or a response it already ended) skips the script; to pass data on, set it on `req`. `post.js` receives the script's return value as `mainResult`, and a non-null return replaces the response. `post.js` still runs after a script that answered with `res.json()` / `res.send()`, but that answer stays as sent and `res.setHeader` then throws: check `res.headersSent` before touching the response. `post.js` also runs after a `pre.js` stop, with the `pre.js` value as `mainResult` (return nothing to keep it). A WebSocket connection runs `pre.js` once, before the handshake (never per message, never `post.js`): a non-null return or a started or ended `res` refuses the upgrade with that error status (else 403) and no socket opens (`req.body` is `null` on an upgrade, so body-reading checks must allow for it); what it sets on `req` reaches `ws.open(socket, req)`; `// @websocket-pre false` in the socket script skips it.
- **WebSocket scripts register handlers; they do not handle upgrades.** Both `// @websocket` and `// @mode worker` are required, or the socket is closed with `4400`. Assign `ws.open = (socket, req) => …`, `ws.message = (socket, data) => …`, `ws.close = (socket, code, reason) => …` (or `ws.on('message', …)`); never start a `ws` server or call `handleUpgrade`. The script body runs when the first socket connects, with `metadata.method === 'WEBSOCKET_INIT'`: once per script, or for a dynamic route once per route value while it has sockets (after that room's last socket closes, the next connection runs the body again with fresh variables; a changed script file serves new sockets from a fresh run with its own handler and connection pool, so a broadcast from one run does not reach the other; an HTTP request uses the pool currently registered for the script, and handlers it assigns replace that pool's handlers, so register them only when `metadata.method === 'WEBSOCKET_INIT'`). Its top-level variables are shared by all sockets of that run, and its `req` / `metadata` are the first socket's request (`metadata.query` its query string alone, `metadata.parameters` its route params), so read each socket's own query from `socket.data.query` (or the `req` that `ws.open(socket, req)` receives) and keep per-connection state on `socket.data` (which also holds `headers`, `ip`). `data` is a string for text frames and a Buffer for binary ones; `socket.send` / `ws.broadcast(data, exceptSocket?)` send a plain object or array as JSON text and a string, Buffer or other binary value as given. An HTTP request to the same script re-runs the body and sees the same `ws.connections` / `ws.broadcast`.
- **Helper files and other directives.** Load a file of your own with `await import('./lib/x.js')` (resolved from the script's file). The helper exports with `export function x` or `module.exports = { x }`, then `const { x } = await import(…)`; a bare `module.exports = fn` arrives as `.default`. The helper can `require('./sibling.js')`: a helper's relative paths count from the helper's own directory (a `./round.js` inside the helper `./lib/price.js` is the `round.js` next to that helper, not next to the script); `require('./lib/x.js')` from the script body works too (resolved from the script's file). A helper file runs in its deployment's context (the one `// @mode worker` scripts of that exec ID share): it sees the script's `fetch` and `process.env` (the script's `.env` values included), and its module-level state (`const items = []`, `globalThis.store ??= {}` in the helper) is kept between requests in both modes, separate per exec ID, in memory like `shared`. A relative helper path counted from the wrong directory (`require('../../lib/store.js')` one level too high) is looked up from each parent directory up to the deployment's own directory and loads the one file it matches, with a warning naming the path to write; several matches or none fail with the paths tried. The script's `process.env` is the kit's environment plus every `_default.env` from the scripts root down to the script's directory, then the script's own `<name>.env`, merged per variable (the nearest file wins). `__dirname` and `__filename` are not defined in the script itself (using one throws), and a relative path is not resolved from the script's directory: in the script and its helpers, `new Database('app.sqlite')`, `fs.writeFileSync('x.json', …)`, `Bun.write` and `process.cwd()` use the deployment's own data directory (persistent, separate per exec ID). Read a file that sits beside the script with `fs.readFileSync(require.resolve('./data.json'), 'utf8')`, or build its path from `import.meta.dirname`. A helper that is part of an import cycle between ES modules is the exception: the kit's own loader loads it, so it shares the kit's `globalThis` and `process.env` and is a single instance for every deployment. Break the cycle, or write that helper as CommonJS (`module.exports`). `// @description …`, `// @tags a,b` and `// @label x` only describe the script for `hoody exec scripts list` (which filters on `label` / `tags`) and change nothing at runtime. `// @enabled false` answers 404 without running the script; repeat `// @token` to accept several tokens; a caller sends the token as `Authorization: Bearer`, as the password of `Authorization: Basic`, as `X-Token` or as `?token=`, and only the first token found in that order is compared (a wrong Bearer token fails even beside a good `X-Token`; an `Authorization` header with another scheme, or a Basic value without a password, is skipped); `@token` takes one word (the rest of the line is ignored, with a warning). A returned object is always the JSON body: `return { status: 301, body }` answers 200 with that object, so set a status with `res.status()`.
- **`cookie` is v2.** `const { parseCookie, stringifySetCookie } = require('cookie')`: `parseCookie(req.headers.cookie ?? '')` reads cookies, `stringifySetCookie({ name: 'sid', value: 'abc', httpOnly: true, path: '/' })` writes one (`stringifySetCookie(name, value, options)` works too). The v1 `cookie.parse(header)` and `cookie.serialize(name, value, options)` also work in scripts (`require`, `import`, the preloaded `cookie`).
- **URL, query and CORS.** `req.url` is the path and query (`/x?a=1`), not a full URL. `metadata.query` is decoded like a form (`+` is a space) and keeps only the last value of a repeated key. On HTTP requests route params are merged into `metadata.query` and `metadata.parameters` (and a socket's `socket.data.query`) over query keys of the same name, so for the query string alone use `new URL(req.url, 'http://x').searchParams` (`.getAll('key')` for every value). By default each response reflects the caller's `Origin` and sends `Access-Control-Allow-Credentials: true`; `// @cors-credentials false` keeps the reflection without it. With any `@cors` line (`*` reflects any origin, `https://app.example` one origin, `none` blocks), credentials are sent only with `// @cors-credentials true`. For a literal `Access-Control-Allow-Origin: *`, call `res.setHeader('Access-Control-Allow-Origin', '*')` and add `// @cors-credentials false`: the policy is applied before the script runs, so the script's header is sent as set, but without that line `Access-Control-Allow-Credentials: true` goes out beside it and browsers refuse the pair on a credentialed request. These directives shape the script's own responses: an ordinary `OPTIONS` preflight is answered by the kit's global policy (reflected origin, credentials) and never reaches the script (platform hook dispatch is the exception).
- **`.md` URLs serve Markdown files, never scripts.** `/guide.md` serves the file `guide.md` as `text/markdown`, behind the `@token` of `guide.ts` / `guide.js` beside it; a script named `guide.md.ts` is never reached. (A proxy hook names its target script, so it can still run one for a `.md` URL.)

## Common errors

- **Error body.** A management API error (`/api/v1/exec/…`) is `{error, code, details, timestamp}`: `error` is the message quoted on this page, the top-level `code` only restates the status (`ERROR_400`, `ERROR_409`), and a named code (`INVALID_PATH`, `REVISION_MISMATCH`, …) is `details.code`, beside that refusal's other fields (`details.validation`, `details.path`).
- `400 Script validation failed` — the report is `details.validation`; fix it, or skip the checks with `--no-validate`.
- `409 File already exists` on a create-only write: the name is taken, choose another.
- `403 script has @token …` from `hoody exec schedules run`: send `--force`.
- On a new computer Exec installs the SDK when it first starts. Until then, for about a minute, the lookup of workflow 1 step 1 answers `404 SDK_NOT_INSTALLED`: ask again.
- Inside a script, an error with `code` `HOODY_SDK_INSTALLING`: the SDK is being installed, try again in a moment; `HOODY_CLIENT_NOT_CONFIGURED`: an account call without `HOODY_TOKEN` (Prerequisites).
- `relative fetch() is not available in cron context`: a scheduled run has no address of its own, write the full URL.
- `400 confirm=true parameter required for safety`.
- `403 Path is excluded from access` — some segment of the path is a reserved directory name: `node_modules`, `.git`, `.hoody-cache`, `_sdk` or `_hoody`. The check is per segment and applies at any depth, so `api/node_modules/x.ts` is refused as surely as `node_modules/x.ts`.
- `400 Invalid JSON` on `.json` — `--no-validate` bypasses.

## Related namespaces

- `files` (FS outside scripts dir), `cron` (also runs while the Exec kit is stopped), `notifications` (alerts on the person's devices), `sqlite` (the databases scripts write), `terminal`, `daemon` (`hoody exec restart` restarts the exec kit only; `shared` state, open WebSockets and requests still running after the drain time are lost, for every script of the computer), `proxyLogs` (edge vs kit logs).

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `hoody computers get` first. A script that calls the AI is in workflow 1, a scheduled one in workflow 2.

- The file names are examples, so the writes are create-only: at `409` choose another name (workflow 1, step 4). A script without a `// @token` line runs for anyone who has its address.
- **A script is called at its bare path**: `hello.js` answers at `https://{P}-{C}-exec-1.{N}.computers.hoody.com/hello`, NOT under `/api/v1/exec/...`.
- **`req.query` does NOT exist**: read query and route parameters from `metadata.query` (or `metadata.parameters`).

### 1. Multi-step workflow — agent A → check with B → action C

**Goal:** one script orchestrates three steps as plain async functions. The three steps are stubbed here; in a real script swap them for `hoody.curl.run({ url, method: 'POST', json })` or other calls on the injected `hoody` client. Write it as in workflow 1, `// @token` line included: without it anyone who has the address triggers the action.

```javascript
// file: workflow.js
module.exports = async (req, res) => {
  const callA = async () => ({ score: 0.91, label: 'spam' });
  const checkB = async (a) => ({ verdict: a.score > 0.8 ? 'block' : 'allow' });
  const actC  = async (v) => ({ executed: v === 'block' ? 'quarantined' : 'delivered' });
  const a = await callA();
  const b = await checkB(a);
  res.json({ a, b, c: await actC(b.verdict) });
};
// POST /workflow → {"a":{"score":0.91,"label":"spam"},"b":{"verdict":"block"},"c":{"executed":"quarantined"}}
```

### 2. Webhook receiver with HMAC signature verification

**Goal:** GitHub-style `X-Hub-Signature-256` verification using `crypto.timingSafeEqual`. Reject 401 on bad sig.

**Step 1 — write the verifier, then its secret.** The secret goes in the script's `.env` companion (`webhook.env`), never in the code; enter the printed one at the sender. Without a secret the script refuses every call. No `npm install` needed: `crypto` is a runtime built-in.

```bash
WEBHOOK=$(cat <<'JS'
const crypto = require('crypto');
const SECRET = process.env.WEBHOOK_SECRET;
module.exports = async (req, res) => {
  if (!SECRET) return res.status(500).json({ error: 'WEBHOOK_SECRET is not set' });
  const sig = req.headers['x-hub-signature-256'] || '';
  const body = req.rawBody || Buffer.alloc(0);  // the bytes as received
  const expect = 'sha256=' + crypto.createHmac('sha256', SECRET).update(body).digest('hex');
  let ok = false;
  try { ok = sig.length === expect.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect)); } catch {}
  if (!ok) return res.status(401).json({ error: 'bad sig' });
  res.json({ accepted: true, payload: req.body });
};
JS
)
hoody --computer "$C" exec scripts write webhook.js --if-not-exists --content "$WEBHOOK" || exit 1
WEBHOOK_SECRET=$(openssl rand -hex 32); echo "$WEBHOOK_SECRET"
hoody --computer "$C" exec scripts write webhook.env --if-not-exists --content "WEBHOOK_SECRET=$WEBHOOK_SECRET" || exit 1
```

### 3. Pin npm deps — `hoody exec modules test` → `hoody exec modules install` → `hoody exec packages pin`

**Goal:** install `left-pad`, make sure the kit's package.json declares it, then pin it to an exact version so future installs are deterministic.

**Step 1 — check.** Returns `installed[]` and `missing[]` per module so you can decide what to install.

```bash
hoody --computer "$C" exec modules test --code 'const leftPad = require("left-pad");' -o json
```

**Step 2 — install.** `modules` accepts a string or array; specs may pin (`"left-pad@1.3.0"`).

```bash
hoody --computer "$C" exec modules install --modules left-pad
```

**Step 3 — declare it.** `hoody exec modules install` skips npm when a usable copy already resolves, so it does not always add a declaration, and `hoody exec packages pin` pins only what `dependencies` declares. Read the manifest; only when it has no `left-pad` entry, add a range for it (an update overwrites the version that every script uses). A `404 package.json not found` on the read (and on the update or pin) means no install has created the manifest yet: create it with `hoody exec packages manifest create` first.

```bash
MANIFEST=$(hoody --computer "$C" exec packages manifest get -o json) || echo "no manifest yet, or no answer"
[ -n "$MANIFEST" ] && [ "$(jq -r '.dependencies["left-pad"] // "none"' <<<"$MANIFEST")" = none ] && \
  hoody --computer "$C" exec packages manifest update --dependencies left-pad=^1.3.0
```

**Step 4 — pin to exact versions.** Each declared range is replaced by the version actually installed, provided it satisfies the range. For a range, a package that is not installed, or whose installed version falls outside the range, is listed under `unpinnable` with the reason instead; so is a selected package that `dependencies` does not declare (`"not declared in dependencies"`). Read `unpinnable` in the answer rather than assuming the pin took. A declaration that is already an exact version is left as it is, without checking that it is installed.

```bash
hoody --computer "$C" exec packages pin --packages left-pad -o json   # repeat --packages, or comma-separate, for several packages
```

### 4. Validate-only flow + magic comments

**Goal:** lint a script (and its magic comments — `@cors`, `@timeout`, `@description`, `@schedule`, `@token`, `@websocket`, …) BEFORE writing it. Useful in CI / pre-commit / LLM-output gating. (`@method` / `@route` are not directives — HTTP method dispatch is per-handler logic.)

```bash
CODE='// @cors *
// @timeout 5000
// @description Greeting handler
module.exports = (req, res) => res.json({ hi: 1 });'
hoody --computer "$C" exec scripts validate --code "$CODE" -o json   # without -o json only a success line prints
hoody --computer "$C" exec magiccomments validate --code "$CODE" -o json
```

**Decide by `publishable`**: `true` means `hoody exec scripts write` would accept the code, and `blocking` lists what it would refuse (`[{type, message}]`). `valid` is stricter: a `require()`d module that is not installed yet makes it `false`, while `hoody exec scripts write` only warns and the runtime installs it on first execution. `results.{syntax,typescript,dependencies}` tell which check failed. Magic comments never make a script invalid: a directive whose value cannot be used is reported in `results.magicCommentWarnings` (or `warnings` from `hoody exec magiccomments validate`), so read those too. Most such values leave the earlier valid value or the default in effect, but an invalid `@enabled` value disables the script. A versioned import such as `require('lodash@4')` is refused at runtime although `publishable` stays `true` (`results.dependencies.invalidModules` lists it): import the bare package name, declare the version in the scripts-root `package.json` (`hoody exec packages manifest update` with `dependencies`) and install a copy that satisfies it (`hoody exec packages install`; `hoody exec packages pin` as in example 3).

### 5. Auto-publish OpenAPI for your scripts

**Goal:** every script the runtime can route gets a route entry in a single OpenAPI 3.0 document the proxy can serve (test and spec files, symlinks and `pre.js` / `post.js` middleware are not routes, so they get none). Request/response shapes come only from a script's companion `.openapi.json` file; a script without one gets a generic `GET` entry, and a companion that cannot be read or parsed leaves that script out and is listed under `x-schema-errors` in the document.

**Step 1 — list what would be in the spec** (route paths derived from filenames):

```bash
hoody --computer "$C" exec openapi scripts list
```

**Step 2 — fetch the served spec** (what an OpenAPI viewer / SDK generator will see). `--format json|yaml`.

```bash
hoody --computer "$C" exec openapi get --format json -o json > /tmp/user-scripts.openapi.json
```

**Step 3 — combine the auto-generated spec with hand-written documents** using `hoody exec openapi merge`. It is a union, not an overlay: the generated documents come first and the first definition of each path and method wins, so a later document cannot add auth or examples to a generated operation (its duplicate is listed in `x-merge-conflicts`); edit the returned document for that. Merge generates from the scripts only for the `directories` you name (`scripts` means the calling deployment's scripts directory, the `<subdomain|default>/<execId>` the kit URL names, unless you pass `--subdomain` / `--exec-id`); without them it merges just the `specs` you pass. It answers `{success, data}` with the merged document in `data`.

```bash
# --specs takes a file holding an ARRAY of document objects. The command prints the
# merged document (the answer's .data); -o json prints the whole {success, data} answer.
jq -s . /tmp/layer.json > /tmp/specs.json
hoody --computer "$C" exec openapi merge --dirs scripts --specs @/tmp/specs.json > /tmp/merged.openapi.json
```

`hoody exec openapi merge` and `hoody exec openapi generate` only RETURN a document; neither writes anything, and `hoody exec openapi get` (step 2) regenerates from the scripts on every call, so it never shows a merge. Store the merged document yourself if you need to keep or publish it. `hoody exec openapi schema validate` validates a script's companion `.openapi.json` file (the per-script schema sidecar in the `openapi-json` format), not the merged/served spec.

### 6. Tail script logs in real time

**Goal:** watch what your handler logged for the last N requests. Default `hoody exec logs list` returns kit-wide log files; `hoody exec logs get` slices a specific one.

```bash
hoody --computer "$C" exec logs list
hoody --computer "$C" exec logs get --file "$LOG_FILE" --lines 200 --tail -o json   # $LOG_FILE from `exec logs list` → .logs[].name
# Live tail: prints each event as it arrives until you stop it (Ctrl-C).
hoody --computer "$C" exec logs stream --file "$LOG_FILE"
# One-shot dump of the whole file; the command exits when the server closes the stream.
hoody --computer "$C" exec logs stream --file "$LOG_FILE" --no-follow
```

Per-request execution logging is ON by default (`@log-level` defaults to `standard`); `// @log-level none` turns that logging off for the script. The kit's separate access log still records the requests routed to scripts; it does not cover management API calls or CORS preflights, which are answered before it.

### 7. Monitor active requests + per-script stats

**Goal:** "is anything stuck?" + "which script is the hot path?". `hoody exec stats` is a single snapshot (open WebSockets: `websocket.active`); `hoody exec requests list` lists in-flight script HTTP requests and running `@schedule` fires (`method: "CRON"`); `hoody exec scripts stats list` lists scripts with traffic, with their request, error and `activeWs` counters (100 by default, at most 500 per call: compare `count` with `total`; sort by `requests`, `errors`, `p95`, `ws_active` or the default `lastActivity`); `hoody exec scripts stats get` reports on ONE script: take `scriptPath` verbatim from that listing. An empty body, a wrong path, a script without traffic yet or unavailable metrics all answer the stub `{"metrics":{}}`.

```bash
hoody --computer "$C" exec stats
hoody --computer "$C" exec requests list
hoody --computer "$C" exec scripts stats list --sort requests --limit 10
hoody --computer "$C" exec scripts stats get --script-path default/1/feedback.js -o json
```

For Prometheus scraping, `GET /api/v1/exec/monitor/metrics` returns text/plain in standard exposition format.

### 8. Wrap a bash one-liner as an HTTP API with `Bun.$`

**Goal:** turn `df -h /` into a JSON HTTP endpoint with no scaffolding. `Bun.$` is in scope inside any script.

```bash
DU=$(cat <<'JS'
module.exports = async (req, res) => {
  const out = await Bun.$`df -h --output=source,size,used,avail,target /`.text();
  res.json({ disk: out.trim().split('\n').slice(1).map(l => l.split(/\s+/)) });
};
JS
)
hoody --computer "$C" exec scripts write disk-usage.js --if-not-exists --content "$DU"
```

Same pattern works for `python3 -c "..."`, `ffmpeg`, native binaries, anything on `$PATH`. The script handler runs inside the computer as a normal process.

### 9. WebSocket endpoint — rooms with broadcast, plus HTTP on the same path

**Goal:** a chat room per URL (`/rooms/red`, `/rooms/blue`): every text message goes to everyone in that room, sender included, and a plain HTTP request to the same path posts into the room. Anyone who has the address can join, read and post: for a private room add a `// @token <word>` line, which guards the socket too (a browser sends it as `?token=<word>`). The rules behind it are in "WebSocket scripts register handlers" in Quirks.

**Step 1 — write `rooms/[room].js`** with `hoody exec scripts write` as in workflow 1, path `rooms/[room].js`:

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

### 10. Middleware — guard a directory with `pre.js`, wrap answers with `post.js`

**Goal:** every script in `admin/` requires `X-Admin-Key`, and every answer is wrapped in an envelope. What they cover (their OWN directory only, `@schedule` fires and WebSocket handshakes included) is in "`pre.js` / `post.js` are per directory" in Quirks.

**Step 1 — write the three files and the key** in a folder that does not exist yet (`pre.js` and `post.js` act on every script already in it, and a replaced `_default.env` is gone), with create-only `hoody exec scripts write` calls (workflow 1): `admin/pre.js`, `admin/post.js`, `admin/users.js`, and `admin/_default.env` (its values show up in `process.env` of every script in `admin/`).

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

### 11. File upload — `multipart/form-data` and `req.files`

**Goal:** accept a form with a `title` field and a `document` file. Text fields are in `req.body`; files are only in `req.files`, one `{ fieldName, filename, type, size, data }` entry per file ("Request body" in Quirks says what `data` and `type` hold).

**Step 1 — write `upload.js`** with `hoody exec scripts write` (workflow 1):

```javascript
// file: upload.js
const doc = (req.files ?? []).find((f) => f.fieldName === 'document');
if (!doc) { res.status(400); return { error: 'document missing' }; }
return { title: req.body.title, filename: doc.filename, type: doc.type, size: doc.size, text: doc.data.toString('utf8') };
```

**Step 2 — post a form.** Submit a `multipart/form-data` request to the script's `/upload` URL (`https://{P}-{C}-exec-1.{N}.computers.hoody.com/upload`) with the text field `title=notes` and a file field named `document`. Uploading `a.txt` containing the five bytes `hello` returns `title: "notes"`, `filename: "a.txt"`, `size: 5` and `text: "hello"`, plus the runtime-reported `type`.

## Reference

### `hoody exec` (68) — Script execution and templates

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody exec cache clear` | destructive | Clear Cache | `exec.cache.clear` | `hoody exec cache clear --hostname default --clear-vm` |
| `hoody exec health` | read | Health Check | `exec.kit.getHealth` | `hoody exec health` |
| `hoody exec logs clear` | destructive | Clear Logs | `exec.logs.clear` | `hoody exec logs clear --file access/access.log --type all -y` |
| `hoody exec logs get` | read | Read Log | `exec.logs.get` | `hoody exec logs get --file execution.log --lines 100 --tail` |
| `hoody exec logs list` | read | List Logs | `exec.logs.list` | `hoody exec logs list --type all --limit 10` |
| `hoody exec logs search` | read | Search Logs | `exec.logs.search` | `hoody exec logs search --query 'my search' --files access/access.log` |
| `hoody exec logs stream` | read | Stream Logs | `exec.logs.stream` | `hoody exec logs stream --file access/access.log --follow` |
| `hoody exec magiccomments batch update` | write | Bulk Update Magic Comments | `exec.magicComments.updateMany` | `hoody exec magiccomments batch update --dir api --exec-id 1 --comments-enabled` |
| `hoody exec magiccomments get` | read | Read Magic Comments | `exec.magicComments.get` | `hoody exec magiccomments get api/users.ts --exec-id 1` |
| `hoody exec magiccomments schema get` | read | Get Magic Comments Schema | `exec.magicComments.getSchema` | `hoody exec magiccomments schema get` |
| `hoody exec magiccomments update` | write | Update Magic Comments Handler | `exec.magicComments.update` | `hoody exec magiccomments update api/users.ts --exec-id 1 --comments-enabled` |
| `hoody exec magiccomments validate` | read | Validate Magic Comments | `exec.magicComments.validate` | `hoody exec magiccomments validate --code <code>` |
| `hoody exec metrics` | read | Prometheus Export | `exec.kit.getMetrics` | `hoody exec metrics` |
| `hoody exec modules bundled list` | read | List Bundled Dependencies | `exec.modules.listBundled` | `hoody exec modules bundled list` |
| `hoody exec modules install` | write | Install Dependencies | `exec.modules.install` | `hoody exec modules install --modules <modules>` |
| `hoody exec modules test` | read | Check Dependencies | `exec.modules.test` | `hoody exec modules test --code <code>` |
| `hoody exec namespaces list` | read | List All Exec Ids | `exec.namespaces.list` | `hoody exec namespaces list` |
| `hoody exec open` | action | Open the page a script serves (runs the script) in your browser |  | `hoody exec open --path /my-script` |
| `hoody exec openapi generate` | action | Generate an OpenAPI document from the scripts | `exec.openapi.generate` | `hoody exec openapi generate --dir scripts --subdomain my-app` |
| `hoody exec openapi get` | read | Serve Generated Spec | `exec.openapi.get` | `hoody exec openapi get --dir scripts --format json` |
| `hoody exec openapi merge` | write | Merge OpenAPI documents into one | `exec.openapi.merge` | `hoody exec openapi merge --dirs scripts --specs @specs.json` |
| `hoody exec openapi schema get` | read | Serve Schema File | `exec.openapi.getSchema` | `hoody exec openapi schema get --file api/users.ts --subdomain my-app` |
| `hoody exec openapi schema validate` | read | Validate User Schema | `exec.openapi.validateSchema` | `hoody exec openapi schema validate --file api/users.ts --subdomain my-app --exec-id 1` |
| `hoody exec openapi scripts list` | read | List User Scripts | `exec.openapi.listScripts` | `hoody exec openapi scripts list --subdomain my-app --exec-id 1` |
| `hoody exec packages compare` | read | Compare Packages | `exec.packages.compare` | `hoody exec packages compare` |
| `hoody exec packages install` | write | Install Packages | `exec.packages.install` | `hoody exec packages install --packages axios --dev` |
| `hoody exec packages manifest create` | write | Init Package Json | `exec.packages.manifest.create` | `hoody exec packages manifest create --name hoody-exec-project --version 1.0.0` |
| `hoody exec packages manifest get` | read | Read Package Json | `exec.packages.manifest.get` | `hoody exec packages manifest get` |
| `hoody exec packages manifest update` | write | Update Package Json | `exec.packages.manifest.update` | `hoody exec packages manifest update --dependencies 'lodash=^4.17.21' --scripts 'my-task=node scripts/my-task.js'` |
| `hoody exec packages pin` | write | Pin Versions | `exec.packages.pin` | `hoody exec packages pin --packages axios` |
| `hoody exec requests list` | read | Get Active Requests | `exec.kit.listRequests` | `hoody exec requests list` |
| `hoody exec restart` | destructive | Restart Server | `exec.kit.restart` | `hoody exec restart --graceful --drain-timeout-ms 5000 -y` |
| `hoody exec routes list` | read | Discover Routes | `exec.routes.list` | `hoody exec routes list --include-metadata --hostname example.com` |
| `hoody exec routes resolve` | read | Resolve Route | `exec.routes.resolve` | `hoody exec routes resolve --path /api/users/42 --hostname default` |
| `hoody exec routes test` | read | Test Route | `exec.routes.test` | `hoody exec routes test --paths /api/users --hostname default` |
| `hoody exec schedules history list` | read | Schedule History | `exec.schedules.listHistory` | `hoody exec schedules history list --script-path tick.js --since 2026-01-01T00:00:00Z` |
| `hoody exec schedules list` | read | List Schedules | `exec.schedules.list` | `hoody exec schedules list` |
| `hoody exec schedules reload` | action | Reload Schedules | `exec.schedules.reload` | `hoody exec schedules reload --dry-run` |
| `hoody exec schedules run` | action | Trigger Schedule | `exec.schedules.run` | `hoody exec schedules run --script-path tick.js --force` |
| `hoody exec scripts delete` | destructive | Delete Script | `exec.scripts.delete` | `hoody exec scripts delete api/users.js --keep-copy --op-id 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody exec scripts dependencies validate` | read | Validate Dependencies | `exec.scripts.validateDependencies` | `hoody exec scripts dependencies validate --code <code>` |
| `hoody exec scripts list` | read | List scripts in the caller's scripts directory (one level; --recursive true descends) | `exec.scripts.list` | `hoody exec scripts list --dir api --metadata true` |
| `hoody exec scripts move` | write | Move Script | `exec.scripts.move` | `hoody exec scripts move --exec-id 1 --from api/users.js --to <to> --companions move` |
| `hoody exec scripts read` | read | Read Script | `exec.scripts.read` | `hoody exec scripts read api/users.js --exec-id 1` |
| `hoody exec scripts returntype validate` | read | Validate Return Type | `exec.scripts.validateReturnType` | `hoody exec scripts returntype validate --type-definition <type_definition> --value @value.json` |
| `hoody exec scripts stats get` | read | Get Script Performance | `exec.scripts.getStats` | `hoody exec scripts stats get --script-path default/1/api/users.js` |
| `hoody exec scripts stats list` | read | List tracked scripts with their request, error and latency counters | `exec.scripts.listStats` | `hoody exec scripts stats list --limit 100 --sort lastActivity` |
| `hoody exec scripts syntax validate` | read | Validate Syntax | `exec.scripts.validateSyntax` | `hoody exec scripts syntax validate --code <code>` |
| `hoody exec scripts tree get` | read | Get Script Tree | `exec.scripts.getTree` | `hoody exec scripts tree get --exec-id 1 --max-depth 10` |
| `hoody exec scripts types validate` | read | Validate TypeScript | `exec.scripts.validateTypes` | `hoody exec scripts types validate --code <code>` |
| `hoody exec scripts validate` | read | Validate Script | `exec.scripts.validate` | `hoody exec scripts validate --code <code>` |
| `hoody exec scripts write` | write | Write Script | `exec.scripts.write` | `hoody exec scripts write api/users.js --exec-id 1 --content Hello --create-dirs` |
| `hoody exec sdks delete` | destructive | Delete an imported SDK | `exec.sdks.delete` | `hoody exec sdks delete 1 -y` |
| `hoody exec sdks get` | read | Get an imported SDK | `exec.sdks.get` | `hoody exec sdks get 1` |
| `hoody exec sdks import` | write | Import an SDK from an OpenAPI document URL | `exec.sdks.import` | `hoody exec sdks import --exec-id 1 --source-url https://example.com/openapi.json --source-auth-type bearer --source-auth-token <source_auth.token>` |
| `hoody exec sdks list` | read | List imported SDKs | `exec.sdks.list` | `hoody exec sdks list` |
| `hoody exec sdktypes list` | read | List SDK methods | `exec.sdkTypes.list` | `hoody exec sdktypes list --limit 20` |
| `hoody exec stats` | read | Get Stats | `exec.kit.getStats` | `hoody exec stats` |
| `hoody exec status` | read | Get Restart Status | `exec.kit.getStatus` | `hoody exec status` |
| `hoody exec store clear` | destructive | Clear Shared State | `exec.store.clear` | `hoody exec store clear --hostname default --path settings -y` |
| `hoody exec store get` | read | Get Shared State | `exec.store.get` | `hoody exec store get --hostname default --path settings` |
| `hoody exec store set` | write | Set Shared State | `exec.store.set` | `hoody exec store set --hostname default --path settings --value @value.json --merge` |
| `hoody exec templates create` | write | Create Custom Template | `exec.templates.create` | `hoody exec templates create --name my-resource --code <code> --metadata-category custom --metadata-description 'Custom template'` |
| `hoody exec templates delete` | destructive | Delete Custom Template | `exec.templates.delete` | `hoody exec templates delete my-resource -y` |
| `hoody exec templates generate` | action | Generate From Template | `exec.templates.generate` | `hoody exec templates generate my-resource --exec-id 1 --variables @variables.json` |
| `hoody exec templates list` | read | List Templates | `exec.templates.list` | `hoody exec templates list --category api --include-builtin` |
| `hoody exec templates preview` | read | Preview Template | `exec.templates.preview` | `hoody exec templates preview my-resource` |
| `hoody exec templates update` | write | Update Custom Template | `exec.templates.update` | `hoody exec templates update my-resource` |

