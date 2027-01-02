> _**CLI skill · `exec` namespace** · ~18,214 tokens · hoody-sdk v1.0.13_

# `exec` — micro-services: any script or API as an instant HTTP endpoint

## Purpose

**For scripts, webhooks, jobs at fixed times, or a small API the person asked to have on Hoody Exec.** An ordinary site, page, app or API the person will open runs as a registered `daemon` program with its checked link (§ Give a checked link). A `.ts` / `.js` file written with `hoody exec scripts write` has an address at once and stays there after a restart: no server, no build, no deploy. **The script already has the Hoody SDK (`hoody`), the AI (`ai`), a shell (`$`) and a database, with no import, install or key: start from the complete script in workflow 1 instead of calling Hoody with `curl` and a token written in the file.**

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

- Scripts dir `/hoody/storage/hoody-exec/scripts/{subdomain}/{instanceId}/` (subdomain defaults to `default`, e.g. `…/scripts/default/1/`) is service-managed; write only via `hoody exec scripts write`.
- **Global `hoody` is the SDK of this computer** (`hoody.sqlite.sql.query` gives `{ rows }`, no `.data`): no `require`, login or `withComputer()`, no token under the default allow policy. `require('hoody-sdk')` works too, with no install step; a script that declares its own `hoody` or builds `new HoodyClient(...)` (explicit config) keeps its own.
- **Account calls (`hoody.api.*`) and other computers (`hoody.withComputer(id)`, with `await`) need an account token**, which the global reads as `HOODY_TOKEN` from the script's `.env` companion (`<script>.env`, or `_default.env` of its folder); without one the call fails with `HOODY_CLIENT_NOT_CONFIGURED`. A token limited to a realm needs `HOODY_REALM=<realm_id>` in the same file, for the CLI too, else account calls get `403`. Put a token there only after the person agreed: whoever can call the script then acts with their account, so give that script a `// @token` too. A kit protected by proxy permissions takes the credential its group expects as `kitAuth` (`hoody.withComputer(id, { kitAuth })`); none is read from the environment.
- `upgrade_required` at the first use of `hoody`: the installed SDK is too old (a 1.0.0-beta copy is never updated by itself). Request the newest release with `hoody exec modules install` (the package hoody-sdk with the tag `latest`; 1.0.1 is the oldest that works), then `hoody exec restart`. Otherwise Exec keeps the SDK current: a newer stable release that `^` of the installed version allows becomes active at the next kit start. A version you declare in the scripts-root `package.json` limits that (an exact one stops it), and a request outside it is rejected: change the declaration first.
- The `hoody` CLI is also on `$PATH` if you'd rather shell out, but exec sets no account token. Kit commands for this computer need none; account commands and other computers do: after the person agreed (see above), put `HOODY_TOKEN=<token>` in the script's `.env` companion. A program the script starts without an `env` of its own gets the script's `process.env`, those values included.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

These workflows are complete: an endpoint is workflow 1, a job at fixed times 2, a link for other people 3, a webhook of a service that signs its calls 4, and what went wrong 5. "Quirks & gotchas" is only for file uploads, WebSockets, `pre.js` / `post.js`, CORS, cookies, helper files, state between requests and the settings of the AI.

### 1. Write, validate, check the route

A complete script: it takes a message, lets the built-in AI summarize it, stores both in a database and answers with JSON. Copy its shape for your own.

```bash
# C: the computer's id
# 1. Look up the exact SDK method first: signature, parameters and an example, from the SDK copy scripts load
hoody --computer "$C" exec sdktypes list --kit sqlite --query "sql query" -o json

# 2. Write it. Callers must send the token; without that line anyone who has the address can run the script
URL=; TOKEN=$(openssl rand -hex 24); echo "$TOKEN"   # note it now: later reads show [REDACTED]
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
hoody --computer "$C" exec scripts write feedback.js --if-not-exists --typecheck -o json --content "// @token ${TOKEN:?}
$CODE" &&   # refused (name taken, or an error found): nothing below runs, /feedback may be another script

# 3. Check the route (this does not run the script): matched must be true, scriptPath the file you wrote (the resolvedPath of step 2: default/1/feedback.js)
hoody --computer "$C" exec routes resolve --path /feedback -o json |
  jq -e 'if .matched and .scriptPath == "default/1/feedback.js" then . else error("not your script: \(.scriptPath)") end' &&
hoody --computer "$C" exec scripts read feedback.js -o json | jq -er .content &&   # the stored text
URL=$(hoody --computer "$C" exec open --path /feedback --url) && echo "$URL"      # its address; --url runs nothing

# 4. Only when the person asked you to run it:
curl -sS -X POST "${URL:?a step above failed}" -H "X-Token: $TOKEN" -H 'Content-Type: application/json' \
  -d '{"text":"The invoice page is slow on my phone."}'
# → {"id": 1, "summary": "..."}
```

1. **Already there, without import or key.** `hoody`: every kit of this computer (`hoody.files.readText(path)`, `hoody.files.upload(path, text)`, `hoody.sqlite.sql.query({ db, sql, params })`, `hoody.curl.run({ url, method, json })`, `hoody.notifications.send({ display: '1', summary, body })`, …). `ai`: `(await ai.generate(prompt)).text`, `(await ai.object({ schema: z.object({ … }), prompt })).object`, `return (await ai.stream(prompt)).textStream`. `$` runs a program, `fetch` calls any URL, `Database` is `bun:sqlite`; `fs`, `path`, `crypto`, `z`, `axios`, `cheerio`, `dayjs`, `lodash`, `yaml` and `jwt` are loaded too, and any other npm package installs itself at its first `require`. `metadata.query` holds the query and route parameters (`req.query` does NOT exist), `shared` is memory between requests (lost on restart), `process.env` the environment variables set on the computer and the values of the script's own `.env` file (workflow 4), which win; a key that is already set on the computer needs no second copy. **Most kits start on their first request.** A read waits for that; a call that writes can fail once with `502 BACKEND_GATEWAY_ERROR`, so first await `hoody.sqlite.kit.getHealth()` (with the name of that kit), as the scripts here do.
2. **What it answers.** A returned object is JSON, a string is text or HTML, nothing is 204; `res.status(400).json({ … })` sets a status. To stream, return an async generator, or `return res.sse(async (send) => { await send({ data: … }); })` for server-sent events. An error you do not catch is a 500 with the message `VM Error in script '<name>': …`. `// @timeout 60s` ends the waiting with a 504, not the work itself; without the line the limit is an hour. **Give a time limit its unit** (`60s`, `5m`): a bare number is milliseconds.
3. **Scripts and every program they start run as root, and `HOME` is not set: write full paths (`/home/user/...`).** `~/papers` is the error `ERR_TILDE_PATH` in `fs`, `Bun.file`, `Bun.write` and `Database` (`fs.existsSync` and `.exists()` just say `false`), and in a command it is another folder, like `$HOME/papers`; a `.env` file cannot set `HOME` or `PATH`. A file written with `hoody.files.upload` belongs to `user`; one written with `fs` or by a program belongs to root, so hand it over with ``await $`chown user:user ${file}` ``.
4. **A write replaces a file of that name without asking.** `--if-not-exists` refuses instead (409: choose another name). To change a script, `hoody exec scripts read` it first, then write without that switch and set `--if-revision` to the `revision` you read: if the script changed since, you get `409 REVISION_MISMATCH` and nothing is written. A `.env` file has no history: what you overwrite there is gone.
5. **The type check finds wrong SDK calls before the script runs.** `--typecheck` answers 400 with line and message in `details.validation.typecheck.diagnostics`, often with the methods that do exist (`hint.candidates`). The first check installs the compiler and can take minutes, longer than your call waits: after a timeout read the script back for a few minutes. Written means that your new text is there: before that you get a 404, or the old text of a script you change. If it does not come, the check may have refused it: send the same write again and read its answer. A check that cannot run does not stop the write (`typecheck.error` says why). Missing directories are created and the syntax is checked by default; a failed check is 400 with the report in `details.validation`.
6. **Give the person the address only after the route check.** With the Hoody Agent's own `hoody_exec_*` tools: write and validate, then call `hoody_exec_routes` with `action: "resolve"` and the path you mean. Go on only when the answer has `matched: true` and as `scriptPath` the file you wrote, in its long form (`default/1/feedback.js`); give its `script_url.private_url` exactly as returned and say it is not checked. Never invoke a script just to prove its link: running it does its real work. That address is for the computer's owner; anyone else gets an alias (workflow 3).
7. The address is the file's path without its extension, straight after the host, never `/api/v1/exec/…`: `users/[id].js` answers at `/users/42`, and the route check names its pattern `/users/[id]`.

### 2. Run a script on a schedule

A complete scheduled script: every night it packs a folder, and when that fails the person gets a notification and the history says `error`.

```bash
TOKEN=$(openssl rand -hex 24)   # the script has an address too; the schedule itself needs no token
CODE=$(cat <<'JS'
// @schedule 0 3 * * *
// @schedule-timeout 10m
// @description Every night at 03:00 UTC: packs /home/user/projects into /home/user/backups
const source = '/home/user/projects';   // full paths: ~ and $HOME are not /home/user here
const file = '/home/user/backups/projects-' + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + '.tgz';   // with the time: a second run replaces nothing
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
hoody --computer "$C" exec scripts write backup-projects.js --if-not-exists --typecheck -o json --content "// @token ${TOKEN:?}
$CODE" &&   # refused: the run below is left out, or it would start whatever script has that name
hoody --computer "$C" exec schedules list -o json &&     # it is registered: nextFire

# Run it once now, through the schedule. This does the real job.
hoody --computer "$C" exec schedules run --script-path backup-projects.js --force -o json
# → {"triggered": true, "status": "ok", "durationMs": ...}; a failed run has "status": "error" and the thrown text in "error"
hoody --computer "$C" files get /home/user/backups    # look at the result itself

# Later: what happened at night
hoody --computer "$C" exec schedules history list --script-path backup-projects.js --limit 5 -o json
```

1. **The times are UTC**, in 5 fields (`minute hour day month weekday`) or as `@hourly`, `@daily`, `@weekly`; one `// @schedule` per file. A fixed UTC hour moves by one hour for the person when their clocks change: for 08:00 in Berlin all year write `// @schedule 0 6,7 * * *`, and return first thing when it is not 8 in `Europe/Berlin`. Every `hoody exec scripts write` registers the file again (`hoody exec schedules reload` is only for files changed some other way). Without `// @schedule-timeout` (or `// @timeout`) a run gets 30 seconds; at the limit it is recorded as `timeout`, but the script and the programs it started are not stopped, and the next run can start beside them: set the limit above the longest run.
2. **Run it once through the schedule and look at the result itself**, not only at `ok`: `ok` means nothing was thrown. `notes` in the answer and in the history names a program the script started that failed all the same. That run does the real job: if it sends, orders, pays or deletes and the person did not ask for a run, ask first. If your own call times out, the run goes on: read the history.
3. **A program that fails must fail the script.** `$` throws by itself; after `.nothrow()`, `spawnSync` or `spawn`, test the exit code and `throw`. A `res.status(500)` does not count as a failure in a scheduled run.
4. A run has no caller: `req.body` is `null`, `metadata.trigger` is `'cron'`, and `fetch('/x')` with a relative address throws. A run that is still going when the next one is due makes that one drop out; runs missed while the computer or the kit was off are not caught up. After a restart of the computer the schedule comes back by itself.
5. Because of the `// @token`, web callers without it get 401 and `hoody exec schedules run` needs `--force`. The notification reaches the devices on which the person turned alerts on (→ see `notifications`); the history keeps the error either way.
6. Stop it, keeping the script: `hoody --computer "$C" exec magiccomments update backup-projects.js --comments-schedule ''`; then `hoody exec schedules list` no longer shows it. Or delete the script you wrote, keeping a copy for 30 days: `hoody --computer "$C" exec scripts delete backup-projects.js --keep-copy -y -o json` (keep `kept.version` of the answer: it brings the script back). Archives of earlier nights stay, and nothing deletes old ones: tell the person.

### 3. Give a script a public address

Only on the person's yes to this script being public; a yes to building it is not that yes. With the Hoody Agent's tools make an alias only through `hoody_exec_aliases`, and use `hoody_proxy_permissions_get` / `hoody_proxy_permissions_set` for access rules. Never give out the `exec-1` address: under the default policy it also opens the management API, which writes and runs scripts as root.

1. **Decide first who may use it: the alias is open as soon as it exists.** For programs that can send a header, the script's `// @token` is enough (workflow 1). For people with a browser, set a password on `exec` BEFORE you create the alias. That rule covers every script on this computer, their other links and webhooks, your own calls to this kit and a script's `hoody.exec.*` calls included, so tell the person. Read the rules (write with the `file_version` you read, also when there are none) and take a group name like `site-01-login` (up to five digits) that is not in them yet: a write replaces the group of that name, and the read hides other names that only the project uses. Take no password of exactly 64 hex characters (`openssl rand -hex 32`): it is taken for a ready-made hash, and the login fails. A group there that already opens `exec`, also by `*`, still opens it without the password: ask who keeps access.

```bash
hoody --computer "$C" computers proxy permissions effective get -o json   # without `effective` it prints the stored passwords
hoody --computer "$C" computers proxy groups password set site-01-login --auth-username '<user>' --auth-password '<password>' --salt '<random>' --if-match 'file:v<N>' &&
hoody --computer "$C" computers proxy groups permissions set site-01-login exec --access true --if-match 'file:v<N+1>'
```

2. With a password rule, first GET `/api/v1/exec/scripts/list` on the `exec-1` host without the password until it answers 401 (never the script itself: that runs it): the old rules can still count for up to 90 seconds. Still no 401 then? Stop, create no alias, and read the effective rules again. After the 401 create the alias: `hoody proxy aliases create --computer-id <id> --program exec --target-path /<script> --alias <name>`. The `url` in the answer, `https://<alias>.{server_name}.computers.hoody.com`, is the address to give. `409 ALIAS_IN_USE`: take another name, never take over the other alias.
3. With the password rule everybody else gets 401. A token, JWT or IP group also needs the `default` policy `deny`, which closes every other link without a grant of its own, the owner's included: only when the person asked for that. Never remove or replace existing rules to do this.
4. **What the alias opens.** An exec alias that leaves `--allow-path-override` out is pinned to the script: it answers at the alias root and at `/<your-script>`, with the visitor's method, body and the query keys the target does not set; any other path is `404 ALIAS_PATH_PINNED`. Pass `--allow-path-override` only when callers need other paths: the alias then opens EVERY script of the kit, all but the management API under `/api/v1/exec/` (`404 ALIAS_PATH_PROGRAM_API`). For an uptime check, pin an alias to `/api/v1/exec/health`; never pin one to another management endpoint: writing, running and deleting scripts would be public. An alias keeps the value it was created with: before you share an old link, check its `allow_path_override` in `hoody proxy aliases list -o json`.

### 4. A webhook that checks who is calling

GitHub and many other services sign each call with a secret you share with them. This script refuses every call whose signature is wrong; the secret stands in its `.env` file (`webhook.env` for `webhook.js`), never in the code. At GitHub choose the content type `application/json`: with the form type the event is a string in `req.body.payload`, so this script answers 200 but logs no `ref`. GitHub's first call is the test event `ping`, which has no `ref` either.

```bash
CODE=$(cat <<'JS'
// @description Receives GitHub push events; a call without the right signature gets 401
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
JS
)
hoody --computer "$C" exec scripts write webhook.js --if-not-exists --typecheck -o json --content "$CODE" &&   # a refused step ends the block
SECRET=$(openssl rand -hex 32) && echo "$SECRET" &&   # enter this one at the sender
hoody --computer "$C" exec scripts write webhook.env --if-not-exists --content "WEBHOOK_SECRET=$SECRET" &&
hoody --computer "$C" exec routes resolve --path /webhook -o json |
  jq -e 'if .matched and .scriptPath == "default/1/webhook.js" then . else error("not your script: \(.scriptPath)") end' &&

# Try it, signed like the sender does. This runs the script.
BODY='{"ref":"refs/heads/main"}' &&
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | awk '{print $NF}')" &&
curl -sS -X POST "$(hoody --computer "$C" exec open --path /webhook --url)" -H 'Content-Type: application/json' \
  -H 'X-GitHub-Event: push' -H "X-Hub-Signature-256: $SIG" -d "$BODY"   # → {"ok": true}
```

- The sender needs an address of its own: the alias of workflow 3 for `/webhook`, on the person's yes.
- Another service: take its header name and its way to sign from its own documentation. A service that cannot sign: a `// @token` line (workflow 1) instead of the check; it sends the token as header `X-Token`, or as `?token=` in the address.
- `req.body` is the parsed JSON; written out again it no longer has the sender's bytes, so only `req.rawBody` fits the signature.

### 5. What went wrong: calls, runs, logs

- **The last failed calls of one script**: `curl -sS "${URL%/feedback}/api/v1/exec/logs/executions?scriptPath=feedback.js&status=failed&limit=10"` (no command for it; `URL` as in workflow 1), each with time, status, first error line and `executionId`. What that one call logged, its `console.log` lines too (the last 100 lines; `lines` takes up to 10000): `hoody --computer "$C" exec logs get --execution-id <executionId>`. `failed` means 500 and above, or a call cut off because the service stopped: a 400 or 404, a 401 the script itself sent, as in workflow 4, or a 499 (the caller hung up) is listed only without `status`. One page looks through at most 500 calls and can be empty although older ones failed: while `next` is not null, ask again with `before` set to it. Not in this list, but in the log file `access/access.log` (time, address, status): a call refused for its `// @token`, and a 500 because the script does not compile (the answer is a page titled `500 Script Compilation Error`, or with `Accept: application/json` JSON with `details.code` `SCRIPT_COMPILE_ERROR`).
- **The last runs of a schedule**, without starting one: `hoody --computer "$C" exec schedules history list --script-path backup-projects.js --limit 10 -o json`. Each entry has `ts` (when the run ended, UTC), `durationMs`, `status` (`ok`, `error`, `timeout`, …), `error` and `notes`.
- What runs now: `hoody exec requests list`. A run past its time limit is no longer in it, but can still be working (scheduled ones count in `cron.active` of `hoody exec stats`). Follow a log live: example 4. Counters: example 5.
- After a change of the file the next call runs the new text. `hoody exec cache clear` with `--hostname` (optionally with `--exec-id`) or `--clear-all` (the host name alone: all its exec IDs) drops what `// @mode worker` scripts and helper files keep in memory; `shared` survives unless you add `--clear-state`.
- All scripts share one `package.json`: a package version you change there changes for every script (example 1 pins one).

## Quirks & gotchas

- **Other shapes of a script.** Code at the top level with a `return` is the normal one; `module.exports = async (req, res) => …` and many `export default` forms work too. A script may also export one function per HTTP method (`export async function GET(request)`, `POST`, …; the first argument is a Web `Request`): `HEAD` falls back to `GET`, `OPTIONS` is answered automatically, and any other method without an export answers 405 with `Allow`.
- **Reads redact secrets.** `hoody exec scripts read` replaces the values of `// @token` and `// @ai-key` lines with `[REDACTED]`. Writing that content back keeps the stored secret for each placeholder, counted from the top: a placeholder on the second `// @token` line gets the second stored token, whatever stands on the first, so to remove or reorder one of several, or to add one above another, write the real values; a placeholder with no stored secret to restore is refused.
- `req.rawBody` (workflow 4) needs no directive. A script that declares `// @rawBody` (or `// @rawBody true`) gets neither `req.body` nor `req.rawBody`: `req` stays the raw request stream, and you read it yourself. `// @rawBody false` is the normal parsing; with any other text after `// @rawBody` the line is ignored. `GET` and `HEAD` bodies are never read.
- `hoody exec scripts delete <path>` asks before it deletes; pass `-y` when no one is at the terminal. With `--keep-copy -o json` the answer names the kept copy in `kept.version`, and for 30 days `hoody --computer "$C" exec scripts restore <path> <kept.version> --if-revision null` puts it back; a file over 1 MiB, or no room left for copies, refuses the delete with 409. Without a copy the file is gone.
- **Import an SDK only under an unused exec ID of its own:** `hoody exec sdks import --exec-id petstore --source-url <url>`. Left out, it is the one of the address you call: `1`, the folder of all your normal scripts. Deleting an SDK removes its whole folder, your own scripts in it too, and keeps no copy: never delete `1`. (Only a computer restarted since the update of January 2, 2027 keeps your own files and those you changed: don't count on it.)
- `hoody exec scripts write` creates missing directories and validates by default (`--no-create-dirs` and `--no-validate` turn that off). `.md`/`.yaml`/`.env`/any other non-`.ts`/`.js`/`.json` extension skip; `.json` JSON.parse; only `.ts`/`.js` full pipeline.
- Call a script at its bare path (`POST /greeting`), NOT `/api/v1/exec/...`. The CLI mounts every script as a subcommand of `hoody exec`, named by its route with `/` written `-` (`/admin/users` is `admin-users`; a route parameter is a positional argument). A script without an `.openapi.json` sidecar takes `--method` (default `GET`), `--query-param key=value`, `--header 'Name: value'` and `--body <json|@file.json>`; one with a sidecar takes its declared fields as flags (and `-<method>` is appended to the name when it declares several methods). A script named like a built-in subcommand (`logs`, `scripts`, `stats`, …) or a reserved word such as `admin` or `internal` is not mounted: call its URL. The list is cached for 5 minutes; `hoody exec scripts write`, `hoody exec scripts move` and `hoody exec scripts delete` drop the cache, and `--refresh-scripts` re-reads it.
- `hoody computers proxy services list` returning `[]` is normal (it lists only services named in proxy permission rules or hooks).
- `hoody exec schedules run` and `hoody exec schedules history list` scope a relative `scriptPath` by the kit URL you call, like `hoody exec scripts write`: through the `exec-1` kit URL, `tick.js` means `default/1/tick.js` (the `scriptRel` of `hoody exec schedules list`), and a path that already starts with `default/1/` is kept as is. An absolute `scriptPath` is used as given (history converts it to the root-relative form); a script at the scripts root, outside any deployment folder, is reachable from a deployment URL only by its absolute path.
- `hoody exec scripts write`/`delete` accept optional `execId` + `subdomain`; query wins.
- `hoody exec magiccomments update` and `hoody exec magiccomments get` resolve `path` like `hoody exec scripts write`: through the `exec-1` kit URL, `tick.js` is looked up as `default/1/tick.js` first (the `execId` / `subdomain` parameters pick another deployment), then as given relative to the scripts root, so the root-relative `default/1/tick.js` (the write's `resolvedPath`, or its `path` in `hoody exec scripts list`) also works; the first that exists is used, and none answers 404 `Script not found`.
- `hoody exec magiccomments batch update` with neither `--dir` nor `--exec-id` edits the calling deployment's own tree (`default/1` through `exec-1`); a `--dir` resolves like a script path (under the calling deployment's tree first, then relative to the scripts root). It edits only `.ts` files unless you pass `--extension .js`.
- `hoody exec magiccomments update` sets `// @schedule` (`comments.schedule`; an empty string removes it; `@monthly` and `@yearly` work too). A scheduled run without `// @schedule-timeout` uses `@timeout`, else 30 s. The update starts the schedule refresh and does not wait for it: confirm the registration with `hoody exec schedules list` and its `nextFire`.
- A `@schedule` fire bypasses the script's `@token`, and a script that also declares `@websocket` is not registered (`hoody exec schedules history list` records it as `incompatible`). The `curl` kit's schedules take 6 fields (seconds first); the `cron` namespace takes 5, in the computer's own crontab.
- **The built-in AI needs no provider, base URL or key of yours.** In scope: `ai`, `openai` (provider factory), `model` (the default model), `generateText`, `streamText`, `generateObject`; `// @ai false` turns them off. Default model: **`hoody-ai/hoody-free`**. `// @ai-key <custom-tag>` replaces the built-in key. `// @ai-model <provider/model>`, `// @ai-temperature 0.7` and `// @ai-max-tokens 2048` set the defaults of the `ai` helpers. What a model costs and what happens without wallet credit is decided by the AI service. A paid model spends the person's AI credit, on every call by anyone who has the address: use one only after their yes to the most it may cost. A token limited to realms cannot read the AI balance (403 `REALM_TOKEN_ACCOUNT_MONEY`): treat the credit as unknown, keep the free default, and let the AI service decide when the user asked for a paid model.
- **How the built-in AI is called.** `ai` is a name in the script's own scope, not a global: `globalThis.ai` is undefined, a module the script imports does not see it (pass `ai` in), and `pre.js` / `post.js` get no AI helpers. Every helper returns a result object, never a bare string (workflow 1, note 1). `ai.generate` also takes `{ prompt, system, messages, model, temperature, maxTokens }`. `<script>.system.md` beside the script, else `_system.md` in the same directory, is the default `system` of `ai.generate` / `ai.stream` / `ai.object` (never read it yourself); an explicit `system` option replaces it, and the raw `generateText` / `streamText` / `generateObject` get none, so pass `system` to them yourself. `@ai-model` also picks the injected `model` that `generateText({ model, prompt })` takes.
- **State between requests.** The script body runs again on every request, so its top-level `let` / `const` / `Map` start empty each time. `shared` is one object per deployment (`<hostname>/<execId>`), the same object for every script of that deployment, kept between requests in both modes. `// @mode worker` additionally keeps `globalThis` values between requests (one VM per deployment, shared by its worker scripts); the default serverless mode builds a fresh VM per request. Both are memory only: lost on restart, and dropped together when the kit evicts an idle deployment from its bounded cache (`--vm-cache-cap`, default 1000 deployments). Keep anything that must last in `bun:sqlite` (`Database` is predefined), the `sqlite` kit or the `files` kit.
- **Reading or setting `shared` from outside a script.** `hoody exec store get` / `set` must name the deployment the script runs in. On a computer's normal `exec-1` address the hostname is `default` and the exec ID is `1`: `hoody exec store set --hostname default --exec-id 1 --path settings --value '{"theme":"dark"}'`, and scripts read it as `shared.settings`. A value stored under the computer's address, or under `default` without the exec ID, is accepted, but no script on that address reads it.
- **Streamed text needs its type.** A stream goes out as `text/plain` with no charset, and a browser then shows `ü` as other characters. Set it first: `res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return (await ai.stream(prompt)).textStream`.
- **Request body.** `req.body` is parsed JSON, a urlencoded form as an object (a repeated key keeps its last value), or for `multipart/form-data` the text fields only; any other content type is a Buffer. Uploaded files are in `req.files`, one entry per file (empty files and repeated field names included): `{ fieldName, filename, type, size, data }` with `data` a Buffer and `type` the MIME type the runtime reports: from the part's declared Content-Type or from the filename, depending on the Bun version (`a.pdf` sent as `text/plain` gave `application/pdf` on Bun 1.4.5 and `text/plain` on 1.5.0), and `""` when neither says anything. The sender chooses both, so check the bytes when the type matters.
- **`pre.js` / `post.js` are per directory.** They run around each HTTP request to a script in their own directory (its `index` included) and never for subdirectories or parent directories, so `admin/pre.js` does not guard `admin/deep/x.js`. `.ts` works too, but where both are there only the `.ts` one runs: look before you add a guard. They also run around each `@schedule` fire of a script in their directory: the fire has no client-supplied headers and `req.body` is `null`, so a header guard like the `X-Admin-Key` check in example 8 stops the scheduled script (its run still says `ok`). To let scheduled fires through such a guard, test `metadata.trigger === 'cron'` before the header check, or keep scheduled scripts in a directory without the guard. A non-null return from `pre.js` (or a response it already ended) skips the script; to pass data on, set it on `req`. `post.js` receives the script's return value as `mainResult`, and a non-null return replaces the response. `post.js` still runs after a script that answered with `res.json()` / `res.send()`, but that answer stays as sent and `res.setHeader` then throws: check `res.headersSent` before touching the response. `post.js` also runs after a `pre.js` stop, with the `pre.js` value as `mainResult` (return nothing to keep it). A WebSocket connection runs `pre.js` once, before the handshake (never per message, never `post.js`): a non-null return or a started or ended `res` refuses the upgrade with that error status (else 403) and no socket opens (`req.body` is `null` on an upgrade, so body-reading checks must allow for it); what it sets on `req` reaches `ws.open(socket, req)`; `// @websocket-pre false` in the socket script skips it.
- **WebSocket scripts register handlers; they do not handle upgrades.** Both `// @websocket` and `// @mode worker` are required, or the socket is closed with `4400`. Assign `ws.open = (socket, req) => …`, `ws.message = (socket, data) => …`, `ws.close = (socket, code, reason) => …` (or `ws.on('message', …)`); never start a `ws` server or call `handleUpgrade`. The script body runs when the first socket connects, with `metadata.method === 'WEBSOCKET_INIT'`: once per script, or for a dynamic route once per route value while it has sockets (after that room's last socket closes, the next connection runs the body again with fresh variables; a changed script file serves new sockets from a fresh run with its own handler and connection pool, so a broadcast from one run does not reach the other; an HTTP request uses the pool currently registered for the script, and handlers it assigns replace that pool's handlers, so register them only when `metadata.method === 'WEBSOCKET_INIT'`). Its top-level variables are shared by all sockets of that run, and its `req` / `metadata` are the first socket's request (`metadata.query` its query string alone, `metadata.parameters` its route params), so read each socket's own query from `socket.data.query` (or the `req` that `ws.open(socket, req)` receives) and keep per-connection state on `socket.data` (which also holds `headers`, `ip`). `data` is a string for text frames and a Buffer for binary ones; `socket.send` / `ws.broadcast(data, exceptSocket?)` send a plain object or array as JSON text and a string, Buffer or other binary value as given. An HTTP request to the same script re-runs the body and sees the same `ws.connections` / `ws.broadcast`.
- **Helper files and other directives.** Load a file of your own with `const { x } = await import('./lib/x.js')` or `require('./lib/x.js')`; the path counts from the file that says it. The helper exports with `export function x` or `module.exports = { x }`; a bare `module.exports = fn` arrives as `.default` of the `import`. A helper sees the script's `fetch` and `process.env`, and its own top-level variables are kept between requests, in memory like `shared`, separate per exec ID. A helper path counted from the wrong directory may still load, with a warning that names the path to write. The script's `process.env` is the kit's environment, then the computer's own variables, plus every `_default.env` from the scripts root down to the script's directory, then the script's own `<name>.env`, merged per variable (the nearest file wins). `__dirname` and `__filename` are not defined in the script itself (using one throws), and a relative path is not resolved from the script's directory: in the script and its helpers, `new Database('app.sqlite')`, `fs.writeFileSync('x.json', …)`, `Bun.write` and `process.cwd()` use the deployment's own data directory (persistent, separate per exec ID). Read a file that sits beside the script with `fs.readFileSync(require.resolve('./data.json'), 'utf8')`, or build its path from `import.meta.dirname`. Helpers that import each other in a circle as ES modules do not get the script's `process.env` and are shared by every deployment: break the circle, or use `module.exports`. `// @description …`, `// @tags a,b` and `// @label x` only describe the script for `hoody exec scripts list` (which filters on `label` / `tags`) and change nothing at runtime. `// @enabled false` answers 404 without running the script; repeat `// @token` to accept several tokens; a caller sends the token as `Authorization: Bearer`, as the password of `Authorization: Basic`, as `X-Token` or as `?token=`, and only the first token found in that order is compared (a wrong Bearer token fails even beside a good `X-Token`; an `Authorization` header with another scheme, or a Basic value without a password, is skipped); `@token` takes one word (the rest of the line is ignored, with a warning). `return { status: 301, body }` answers 200 with that object: set a status with `res.status()`.
- **`cookie` is v2.** `const { parseCookie, stringifySetCookie } = require('cookie')`: `parseCookie(req.headers.cookie ?? '')` reads cookies, `stringifySetCookie({ name: 'sid', value: 'abc', httpOnly: true, path: '/' })` writes one (`stringifySetCookie(name, value, options)` works too). The v1 `cookie.parse(header)` and `cookie.serialize(name, value, options)` also work in scripts (`require`, `import`, the preloaded `cookie`).
- **URL, query and CORS.** `req.url` is the path and query (`/x?a=1`), not a full URL. `metadata.query` is decoded like a form (`+` is a space) and keeps only the last value of a repeated key. On HTTP requests route params are merged into `metadata.query` and `metadata.parameters` (and a socket's `socket.data.query`) over query keys of the same name, so for the query string alone use `new URL(req.url, 'http://x').searchParams` (`.getAll('key')` for every value). By default each response reflects the caller's `Origin` and sends `Access-Control-Allow-Credentials: true`; `// @cors-credentials false` keeps the reflection without it. With any `@cors` line (`*` reflects any origin, `https://app.example` one origin, `none` blocks), credentials are sent only with `// @cors-credentials true`. For a literal `Access-Control-Allow-Origin: *`, call `res.setHeader('Access-Control-Allow-Origin', '*')` and add `// @cors-credentials false`: the policy is applied before the script runs, so the script's header is sent as set, but without that line `Access-Control-Allow-Credentials: true` goes out beside it and browsers refuse the pair on a credentialed request. These directives shape the script's own responses: an ordinary `OPTIONS` preflight is answered by the kit's global policy (reflected origin, credentials) and never reaches the script (platform hook dispatch is the exception).
- **`.md` URLs serve Markdown files, never scripts.** `/guide.md` serves the file `guide.md` as `text/markdown`, behind the `@token` of `guide.ts` / `guide.js` beside it; a script named `guide.md.ts` is never reached. (A proxy hook names its target script, so it can still run one for a `.md` URL.)

## Common errors

- **Error body.** A management API error (`/api/v1/exec/…`) is `{error, code, details, timestamp}`: `error` is the message quoted on this page, the top-level `code` only restates the status (`ERROR_400`, `ERROR_409`), and a named code (`INVALID_PATH`, `REVISION_MISMATCH`, …) is `details.code`, beside that refusal's other fields (`details.validation`, `details.path`).
- `400 Script validation failed` — the report is `details.validation`; fix it, or skip the checks with `--no-validate`.
- `409 File already exists` on a create-only write: the name is taken, choose another.
- `403 script has @token …` from `hoody exec schedules run`: send `--force`.
- On a new computer Exec installs the SDK when it first starts. Until then, usually for one to eight minutes, the lookup of workflow 1 step 1 answers `404 SDK_NOT_INSTALLED`: ask again every 20 seconds, for at most 10 minutes. If it still says so, tell the person that the install did not finish.
- `503 PACKAGE_INSTALLING` on a script's first call: a package it needs (`packages`) is still being installed and the script has not run, so ask again after the seconds in `Retry-After`. After a `504` "Script timeout" it may have done part of its work: never repeat a script that writes without looking first.
- Inside a script, an error with `code` `HOODY_SDK_INSTALLING`: the SDK is being installed, try again in a moment; `HOODY_CLIENT_NOT_CONFIGURED`: an account call without `HOODY_TOKEN` (Prerequisites).
- `relative fetch() is not available in cron context`: a scheduled run has no address of its own, write the full URL.
- `400 confirm=true parameter required for safety`.
- `403 Path is excluded from access` — some segment of the path is a reserved directory name: `node_modules`, `.git`, `.hoody-cache`, `_sdk` or `_hoody`. The check is per segment and applies at any depth, so `api/node_modules/x.ts` is refused as surely as `node_modules/x.ts`.
- `400 Invalid JSON` on `.json` — `--no-validate` bypasses.

## Related namespaces

- `files` (FS outside scripts dir), `cron` (also runs while the Exec kit is stopped), `notifications` (alerts on the person's devices), `sqlite` (the databases scripts write), `terminal`, `daemon` (`hoody exec restart` restarts the exec kit only; `shared` state, open WebSockets and requests still running after the drain time are lost, for every script of the computer), `proxyLogs` (edge vs kit logs).

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `hoody computers get` first. A script that calls the AI is in workflow 1, a scheduled one in workflow 2, a webhook in workflow 4.

- The file names are examples, so the writes are create-only: at `409` choose another name. A script without a `// @token` line runs for anyone who has its address.

### 1. Pin npm deps — `hoody exec modules test` → `hoody exec modules install` → `hoody exec packages pin`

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

### 2. Validate-only flow + magic comments

**Goal:** lint a script (and its magic comments — `@cors`, `@timeout`, `@description`, `@schedule`, `@token`, `@websocket`, …) BEFORE writing it. Useful in CI / pre-commit / LLM-output gating. (`@method` / `@route` are not directives — HTTP method dispatch is per-handler logic.)

```bash
CODE='// @cors *
// @timeout 5000
// @description Greeting handler
module.exports = (req, res) => res.json({ hi: 1 });'
hoody --computer "$C" exec scripts validate --code "$CODE" -o json   # without -o json only a success line prints
hoody --computer "$C" exec magiccomments validate --code "$CODE" -o json
```

**Decide by `publishable`**: `true` means `hoody exec scripts write` would accept the code (give the check the `language` of the file's ending, `js` or `ts`: without it, TypeScript passes that a `.js` file refuses), and `blocking` lists what it would refuse (`[{type, message}]`). `valid` is stricter: a `require()`d module that is not installed yet makes it `false`, while `hoody exec scripts write` only warns and the runtime installs it on first execution. `results.{syntax,typescript,dependencies}` tell which check failed. Magic comments never make a script invalid: a directive whose value cannot be used is reported in `results.magicCommentWarnings` (or `warnings` from `hoody exec magiccomments validate`), so read those too. Most such values leave the earlier valid value or the default in effect, but an invalid `@enabled` value disables the script. A versioned import such as `require('lodash@4')` is refused at runtime although `publishable` stays `true` (`results.dependencies.invalidModules` lists it): import the bare package name, declare the version in the scripts-root `package.json` (`hoody exec packages manifest update` with `dependencies`) and install a copy that satisfies it (`hoody exec packages install`; `hoody exec packages pin` as in example 1).

### 3. Auto-publish OpenAPI for your scripts

**Goal:** your scripts get route entries in a single OpenAPI 3.0 document the proxy can serve. By default test and spec files, symlinks and `pre.js` / `post.js` middleware get none, but **a test or spec script can still be called at its address**. Request/response shapes come only from a script's companion `.openapi.json` file; a script without one gets a generic `GET` entry, and a companion that cannot be read or parsed leaves that script out and is listed under `x-schema-errors` in the document.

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

### 4. Tail script logs in real time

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

### 5. Monitor active requests + per-script stats

**Goal:** "is anything stuck?" + "which script is the hot path?". `hoody exec stats` is a single snapshot (open WebSockets: `websocket.active`); `hoody exec requests list` lists in-flight script HTTP requests and running `@schedule` fires (`method: "CRON"`; one that ran past its time limit is no longer listed, but `cron.active` in `hoody exec stats` counts it while it still works); `hoody exec scripts stats list` lists scripts with traffic, with their request, error and `activeWs` counters (100 by default, at most 500 per call: compare `count` with `total`; sort by `requests`, `errors`, `p95`, `ws_active` or the default `lastActivity`); `hoody exec scripts stats get` reports on ONE script: take `scriptPath` verbatim from that listing. An empty body, a wrong path, a script without traffic yet or unavailable metrics all answer the stub `{"metrics":{}}`.

```bash
hoody --computer "$C" exec stats
hoody --computer "$C" exec requests list
hoody --computer "$C" exec scripts stats list --sort requests --limit 10
hoody --computer "$C" exec scripts stats get --script-path default/1/feedback.js -o json
```

For Prometheus scraping, `GET /api/v1/exec/monitor/metrics` returns text/plain in standard exposition format.

### 6. Wrap a bash one-liner as an HTTP API with `Bun.$`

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

### 7. WebSocket endpoint — rooms with broadcast, plus HTTP on the same path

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

### 8. Middleware — guard a directory with `pre.js`, wrap answers with `post.js`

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

### 9. File upload — `multipart/form-data` and `req.files`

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

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody exec` (71) — Script execution and templates

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody exec cache clear` | destructive | Clear Cache | `exec.cache.clear` | `hoody exec cache clear --hostname default --clear-vm` |
| `hoody exec health` | read | Health Check | `exec.kit.getHealth` | `hoody exec health` |
| `hoody exec logs clear` | destructive | Clear Logs | `exec.logs.clear` | `hoody exec logs clear --file access/access.log` |
| `hoody exec logs get` | read | Read Log | `exec.logs.get` | `hoody exec logs get --file execution.log --execution-id <execution-id> --lines 100 --tail` |
| `hoody exec logs list` | read | List Logs | `exec.logs.list` | `hoody exec logs list --type all --limit 10` |
| `hoody exec logs search` | read | Search Logs | `exec.logs.search` | `hoody exec logs search --query 'my search' --files access/access.log` |
| `hoody exec logs stream` | read | Stream Logs | `exec.logs.stream` | `hoody exec logs stream --file access/access.log --follow` |
| `hoody exec magiccomments batch update` | write | Bulk Update Magic Comments | `exec.magicComments.updateMany` | `hoody exec magiccomments batch update -c <computer_id> --dir default/1/jobs --comments-timeout 5m` |
| `hoody exec magiccomments get` | read | Read Magic Comments | `exec.magicComments.get` | `hoody exec magiccomments get api/users.ts --exec-id 1` |
| `hoody exec magiccomments schema get` | read | Get Magic Comments Schema | `exec.magicComments.getSchema` | `hoody exec magiccomments schema get` |
| `hoody exec magiccomments update` | write | Update Magic Comments Handler | `exec.magicComments.update` | `hoody exec magiccomments update api/users.ts --comments-description 'My description'` |
| `hoody exec magiccomments validate` | read | Validate Magic Comments | `exec.magicComments.validate` | `hoody exec magiccomments validate --code <code>` |
| `hoody exec metrics` | read | Prometheus Export | `exec.kit.getMetrics` | `hoody exec metrics` |
| `hoody exec modules bundled list` | read | List Bundled Dependencies | `exec.modules.listBundled` | `hoody exec modules bundled list` |
| `hoody exec modules install` | write | Install Dependencies | `exec.modules.install` | `hoody exec modules install --modules <modules>` |
| `hoody exec modules test` | read | Check Dependencies | `exec.modules.test` | `hoody exec modules test --code <code>` |
| `hoody exec namespaces list` | read | List All Exec Ids | `exec.namespaces.list` | `hoody exec namespaces list` |
| `hoody exec open` | action | Open the page a script serves (runs the script) in your browser |  | `hoody exec open --path /my-script` |
| `hoody exec openapi generate` | action | Generate an OpenAPI document from the scripts | `exec.openapi.generate` | `hoody exec openapi generate --dir scripts --subdomain my-app` |
| `hoody exec openapi get` | read | Serve Generated Spec | `exec.openapi.get` | `hoody exec openapi get --dir scripts --format json` |
| `hoody exec openapi merge` | write | Merge OpenAPI documents into one. Check every `servers` in the result: with --dirs it can name `http://localhost:8081` | `exec.openapi.merge` | `hoody exec openapi merge --dirs scripts --specs @specs.json` |
| `hoody exec openapi schema get` | read | Serve Schema File | `exec.openapi.getSchema` | `hoody exec openapi schema get --file api/users.ts --subdomain my-app` |
| `hoody exec openapi schema validate` | read | Validate User Schema | `exec.openapi.validateSchema` | `hoody exec openapi schema validate --file api/users.ts --subdomain my-app --exec-id 1` |
| `hoody exec openapi scripts list` | read | List User Scripts | `exec.openapi.listScripts` | `hoody exec openapi scripts list --subdomain my-app --exec-id 1` |
| `hoody exec packages compare` | read | Compare Packages | `exec.packages.compare` | `hoody exec packages compare` |
| `hoody exec packages install` | write | Install Packages | `exec.packages.install` | `hoody exec packages install --packages axios` |
| `hoody exec packages manifest create` | write | Create package.json. Refused (409) where there is one, and Exec often made it already: then use `hoody exec packages manifest update` | `exec.packages.manifest.create` | `hoody exec packages manifest create --name hoody-exec-project --version 1.0.0` |
| `hoody exec packages manifest get` | read | Read Package Json | `exec.packages.manifest.get` | `hoody exec packages manifest get` |
| `hoody exec packages manifest update` | write | Update Package Json | `exec.packages.manifest.update` | `hoody exec packages manifest update --dependencies 'lodash=^4.17.21' --scripts 'my-task=node scripts/my-task.js'` |
| `hoody exec packages pin` | write | Pin Versions | `exec.packages.pin` | `hoody exec packages pin --packages axios` |
| `hoody exec requests list` | read | Get Active Requests | `exec.kit.listRequests` | `hoody exec requests list` |
| `hoody exec restart` | destructive | Restart Server | `exec.kit.restart` | `hoody exec restart --graceful --drain-timeout-ms 5000` |
| `hoody exec routes list` | read | Discover Routes | `exec.routes.list` | `hoody exec routes list --include-metadata --hostname example.com` |
| `hoody exec routes resolve` | read | Resolve Route | `exec.routes.resolve` | `hoody exec routes resolve --path /api/users/42 --hostname default` |
| `hoody exec routes test` | read | Test Route | `exec.routes.test` | `hoody exec routes test --paths /api/users --hostname default` |
| `hoody exec schedules history list` | read | Schedule History | `exec.schedules.listHistory` | `hoody exec schedules history list --script-path tick.js --since 2026-01-01T00:00:00Z` |
| `hoody exec schedules list` | read | List Schedules | `exec.schedules.list` | `hoody exec schedules list` |
| `hoody exec schedules reload` | action | Read the schedules of all scripts again. With --dry-run nothing is reloaded: it only says what would change | `exec.schedules.reload` | `hoody exec schedules reload` |
| `hoody exec schedules run` | action | Trigger Schedule | `exec.schedules.run` | `hoody exec schedules run --script-path tick.js` |
| `hoody exec scripts delete` | destructive | Delete a script. --keep-copy keeps a copy for 30 days and prints the command that brings it back | `exec.scripts.delete` | `hoody exec scripts delete api/users.js --keep-copy` |
| `hoody exec scripts dependencies validate` | read | Validate Dependencies | `exec.scripts.validateDependencies` | `hoody exec scripts dependencies validate --code <code>` |
| `hoody exec scripts history list` | read | List the earlier versions of a script, newest first | `exec.scripts.listHistory` | `hoody exec scripts history list api/users.js --limit 20 --exec-id 1` |
| `hoody exec scripts history read` | read | Read an earlier version of a script | `exec.scripts.readVersion` | `hoody exec scripts history read api/users.js <version> --exec-id 1` |
| `hoody exec scripts list` | read | List scripts in the caller's scripts directory (one level; --recursive true descends) | `exec.scripts.list` | `hoody exec scripts list --dir api --metadata true` |
| `hoody exec scripts move` | write | Move Script | `exec.scripts.move` | `hoody exec scripts move --exec-id 1 --from api/users.js --to <to> --companions move` |
| `hoody exec scripts read` | read | Read Script | `exec.scripts.read` | `hoody exec scripts read api/users.js --exec-id 1` |
| `hoody exec scripts restore` | write | Put an earlier version of a script back. The version it replaces is not always kept in the history: copy it first if you need it | `exec.scripts.restore` | `hoody exec scripts restore api/users.js <version> --if-revision <if_revision>` |
| `hoody exec scripts returntype validate` | read | Validate Return Type | `exec.scripts.validateReturnType` | `hoody exec scripts returntype validate --type-definition <type_definition> --value @value.json` |
| `hoody exec scripts stats get` | read | Get Script Performance | `exec.scripts.getStats` | `hoody exec scripts stats get --script-path default/1/api/users.js` |
| `hoody exec scripts stats list` | read | List tracked scripts with their request, error and latency counters | `exec.scripts.listStats` | `hoody exec scripts stats list --limit 100 --sort lastActivity` |
| `hoody exec scripts syntax validate` | read | Validate Syntax | `exec.scripts.validateSyntax` | `hoody exec scripts syntax validate --code <code>` |
| `hoody exec scripts tree get` | read | Get Script Tree | `exec.scripts.getTree` | `hoody exec scripts tree get --exec-id 1 --max-depth 10` |
| `hoody exec scripts types validate` | read | Validate TypeScript | `exec.scripts.validateTypes` | `hoody exec scripts types validate --code <code>` |
| `hoody exec scripts validate` | read | Validate Script | `exec.scripts.validate` | `hoody exec scripts validate --code <code>` |
| `hoody exec scripts write` | write | Write Script | `exec.scripts.write` | `hoody exec scripts write api/users.js --exec-id 1 --content Hello --create-dirs` |
| `hoody exec sdks delete` | destructive | Delete an imported SDK. Your own files in its folder and files you changed stay. An exec service from before January 2, 2027 deletes the whole folder: never delete 1 there, it holds your normal scripts | `exec.sdks.delete` | `hoody exec sdks delete petstore` |
| `hoody exec sdks get` | read | Get an imported SDK | `exec.sdks.get` | `hoody exec sdks get petstore` |
| `hoody exec sdks import` | write | Import an SDK from an OpenAPI document URL into a folder of its own: always give an unused --exec-id, never 1, the folder of all your normal scripts | `exec.sdks.import` | `hoody exec sdks import --exec-id petstore --source-url https://example.com/openapi.json --source-auth-type bearer --source-auth-token <source_auth.token>` |
| `hoody exec sdks list` | read | List imported SDKs | `exec.sdks.list` | `hoody exec sdks list` |
| `hoody exec sdktypes list` | read | List SDK methods | `exec.sdkTypes.list` | `hoody exec sdktypes list --limit 20` |
| `hoody exec stats` | read | Get Stats | `exec.kit.getStats` | `hoody exec stats` |
| `hoody exec status` | read | Get Restart Status | `exec.kit.getStatus` | `hoody exec status` |
| `hoody exec store clear` | destructive | Clear the shared state of scripts, all of it without --path. Scripts on the normal address use hostname `default` with exec ID 1 | `exec.store.clear` | `hoody exec store clear --hostname default --exec-id 1 --path settings` |
| `hoody exec store get` | read | Get Shared State | `exec.store.get` | `hoody exec store get --hostname default --exec-id 1 --path settings` |
| `hoody exec store set` | write | Set the shared state of scripts. Scripts on the normal address read only hostname `default` with exec ID 1 | `exec.store.set` | `hoody exec store set --hostname default --exec-id 1 --path settings --value @value.json --merge` |
| `hoody exec templates create` | write | Create Custom Template | `exec.templates.create` | `hoody exec templates create --name my-resource --code <code> --metadata-category custom --metadata-description 'Custom template'` |
| `hoody exec templates delete` | destructive | Delete Custom Template | `exec.templates.delete` | `hoody exec templates delete my-resource` |
| `hoody exec templates generate` | action | Generate From Template | `exec.templates.generate` | `hoody exec templates generate my-resource --exec-id 1 --variables @variables.json` |
| `hoody exec templates list` | read | List Templates | `exec.templates.list` | `hoody exec templates list --category api --include-builtin` |
| `hoody exec templates preview` | read | Preview Template | `exec.templates.preview` | `hoody exec templates preview my-resource` |
| `hoody exec templates update` | write | Update Custom Template | `exec.templates.update` | `hoody exec templates update my-resource --code <code>` |

