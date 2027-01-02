> _**HTTP skill · `code` namespace** · ~5,923 tokens · hoody-sdk v1.0.13_

# `code` — VS Code in the browser, per computer

## Purpose

**This is the VS Code IDE running in a browser tab — not a programmatic API.** The `code-N` URL is the full editor on the computer's files: file tree, diff view, debugger, terminals, extensions. The number picks the instance: `code-1` and `code-2` each have their own settings, state and process. Day-to-day use is "open the URL"; the methods read the service's state, stop instances, stage extensions and build URLs.

The URL can stand in an `<iframe>` of your own page, and with `?extension=<publisher>.<name>` it shows one extension's sidebar view alone, for example a coding agent such as Cline on a phone (workflow 2).

## When to use

- **Humans editing code**: hand the user the URL — that's the whole product.
- **Single-extension embed for an agent or tool** — `?extension=<publisher>.<name>` opens that extension's sidebar view full-screen; iframable, mobile-friendly, distributable behind a proxy alias.
- Pre-open a folder with `?folder=<abs-path>`, so the URL is bookmarkable.
- Stage a custom VSIX with `POST /api/v1/code/extensions/install`, then confirm with `GET /api/v1/code/extensions/list` that an instance actually installed it.
- Read which editor instances are running (`GET /status`) and which orchestrator and editor builds are deployed (`GET /api/v1/code/version`).

## When NOT to use

Not for: non-interactive shell → `terminal`/`exec`, file I/O without a UI → `files`, long-lived processes → `daemon`, headless web → `browser`, exposing a dev server that runs in the computer → a proxy alias with program `http` and its port (see the `api` namespace). Not a coding-agent control plane → `agent` (the typed in-computer AI-agent HTTP namespace, slug `agent`; a person uses the Hub, `hoody hub`, the agent's interface).

## Prerequisites

- A running computer. Set `P`, `C`, `N` (project id, computer id, server name) from `GET /api/v1/computers/{id}`.
- Address the service through its `code-N` URL. That hostname selects the instance. 
- VSIX staging needs a downloadable `.vsix` URL that the service may fetch: `http` or `https`, no credentials in the URL, and not an address inside the computer or on a private network.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Open the editor on a folder

```bash
echo "https://${P}-${C}-code-1.${N}.computers.hoody.com/?folder=/home/user/myrepo"   # the link for the person: no call is needed
```

- Whoever can open the link has the computer's files and a terminal: give it only to the person it is for. The `folder` is where the editor opens, not a limit.
- With a password, and on a short address of its own: Example 4, from "First the password" on. In that order: the address is open as soon as it exists.
- Leave `folder` out for the computer's default workspace. For another folder make the same link with that `folder`: the running instance is used again.
- `restart=true` in the URL restarts the instance's process. Never hand out or save such a URL: every time it is loaded it ends all terminals and tasks in the instance.

### 2. Embed a single extension (single-tool browser surface)

1. Make sure the extension is installed in that instance: stage it (workflow 3) or install it in the editor. It must have a sidebar view (an Activity Bar panel): for any other one the file explorer opens.
2. Open or iframe `https://{P}-{C}-code-1.{N}.computers.hoody.com/?extension=<publisher>.<name>&folder=<abs-path>`.
3. To share it: first a password on the program `code`, then a short address of its own (an alias with the landing query in `target_path`), both only on the person's yes. In that order: the address is open as soon as it exists. Both calls are in Example 4, from "First the password" on.

### 3. Stage a VSIX, apply it, confirm it installed

**Has `code` a password** (Example 4)? Then every call here needs it, the one for the page's frame too: add `-K <(printf 'user = "%s"\n' "$(sed 's/[\\"]/\\&/g' <file with user:password>)")` to each `curl`.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
# 1. stage it: downloaded (up to 60 s), not installed yet
curl -sS --fail-with-body -X POST "$KIT/api/v1/code/extensions/install" \
  -H 'Content-Type: application/json' -d '{"url":"https://example.com/acme.internal-tools-1.2.3.vsix"}'
```

**Step 2 ends all terminals and tasks in the instance**, so not while somebody works in it. Look first whether it runs: `GET $KIT/status` lists the running ones. If it runs and you did not start it, ask the person before you go on.

```bash
# 2. restart the instance. The page's frame does the installing
FRAME=$(curl -sS "$KIT/?restart=true" | grep -o '//[^"]*/api/v1/code/' | head -1) && curl -sS -o /dev/null -w '%{http_code}\n' "https:${FRAME:?no editor page}" &&   # 302: loaded
# 3. confirm: status "running" and installedVersion equal to a stagedVersion that is not null
curl -sSf "$KIT/api/v1/code/extensions/list" \
  | jq '[.observed.extensions[]? | select(.logicalKey == "acme.internal-tools") | {status, stagedVersion, installedVersion}]'
```

- A person can do step 2 in a browser: open the URL with `restart=true`, once.
- `stale` is normal after step 1 and in the first moments after step 2: ask again. `failed` usually means that nobody has loaded the page's frame yet: do that as in step 2, but without `restart=true` in the URL, and ask again. Still `failed`, with an `installedVersion` newer than the `stagedVersion`: the editor keeps the newer one, and staging an older one changes nothing. Still `failed` otherwise: the extension may need a newer VS Code than this editor has (`GET /api/v1/code/version`, `editor.vscodeVersion`). Starting again does not help then: stage an older version of it, with `"allowDowngrade":true`. `observed.status` `unavailable`: nothing can be concluded. The version numbers do not show that the extension activated.
- The staged file is shared: every other instance installs it at its own next start.
- Without the API: put the `.vsix` on the computer with the `files` skill, then in the editor Extensions view → `…` → "Install from VSIX…".

### 4. Inspect instances and versions

1. `GET /status` lists the running instances (id, port, folder, uptime) and the orchestrator's `basePort`.
2. `GET /api/v1/code/version` reports the orchestrator build and the packaged editor tree separately.

### 5. Stop an editor instance and release capacity

Stop an instance you no longer need: it ends its editors, integrated terminals, tasks and extension host, and keeps its settings, installed extensions and workspace state for its next start. Stop one you started, or one the person named: that nobody seems to use it is not visible here.

Send `DELETE /api/v1/code` to that instance's `code-<id>` URL (`<id>` is the instance index, `1` for the first editor).

A `200` means the instance was stopped, or its start was cancelled before a process existed; any process it had has exited. `404` with `unknown-instance` means there was nothing to stop.

## Quirks & gotchas

- On a `code-N` host the edge sets `id` from the hostname and overwrites a caller's value, so a query-string `id` cannot pick another instance. `code-0` is treated as `code-1`.
- The edge fills `folder` with the computer's default workspace only when the request carries no `folder`; an explicit `folder` wins.
- A request with a different `folder` for a running instance reuses that instance and its page loads the editor on the requested folder; no restart is needed. The instance keeps the folder it was started with as its own, which is the one `GET /status` reports. `restart=true` kills and respawns the instance.
- The entry path forwards only the query parameters it declares (`?folder`, `?id`, `?extension`, `?restart`, `?page-loader`, `?disable-walkthroughs`, `?hoody-code`, `?welcome-iframe-url`, `?page-loader-path`, `?proxy-domain`, `?locale`, `?app-name`) and drops any other name without reporting it.
- The query string on the entry path is capped at 8192 bytes; a longer one is answered `400` and starts nothing.
- The page embeds the editor from a separate host of the computer. That host is editor transport, not part of the kit API: use the `code-N` URL.
- Staging is not installation. The editor installs staged extensions only while an instance starts, and the stage directory is shared, so one stage reaches every instance at its next start.
- A stage that lands while an instance is starting can be installed with one version's details and another's contents. `GET /api/v1/code/extensions/list` reads only the installed version number, so it may not reveal that pairing; restarting the instance installs whatever is staged then, unless a newer version is installed. Stage before starting an instance.
- `GET /api/v1/code/extensions/list` keeps `desired` (what is staged) and `observed` (what this instance appears to have) apart. A section that could not be read reports `status: "unavailable"` and has no `extensions` key at all, and `partial` is then true.
- An observed entry's `status` is `running` (the instance is running and its installed version equals the staged version, or the extension is installed with nothing staged for it), `stale` (normal between a stage and the next start), `failed` (started after the stage and still lacks it), `stopped` or `unavailable`. `running` is a version comparison, not proof that the extension activated. Match entries on `logicalKey`, the lowercased `publisher.name`.
- For extensions there are only `list` and `install`: no call removes or unstages one.
- `allowDowngrade` is off by default, so a restage cannot silently roll an extension back; a refused downgrade is `409`.
- `GET /api/v1/code/version` reports the orchestrator and the packaged editor as two figures. It never contacts the network: no update check.
- `GET /api/v1/code/health`, `GET /status` and `GET /api/v1/code/version` take no query parameters; an `id` sent to them changes nothing.
- Building an extension-only URL does not open the editor or start an instance. Compose it from the `code-N` URL with the `extension` and `folder` query parameters. 
- `kit_slug` always `code`.

## Common errors

- `429` HTML page from the entry path — starting another instance would pass the instance limit this deployment is configured with (none by default). Nothing was started; stop an instance you do not need (workflow 5), then retry. An already running instance is still served at the limit.
- `403` — Refused by the Source IP Guard: Hoody Kit programs are reached through their URLs only. The body is the plain text `Forbidden`, not JSON. Use the `code-N` URL.
- `400` HTML page from the entry path: exactly one of `folder` and `id` carried a value, `id` is not an unsigned decimal integer or was sent twice, `id` exceeds `65535 - basePort`, or the query is over 8192 bytes. On a `code-N` host the edge fills `id`, and fills the default `folder` only when the `folder` key is absent, so an explicit empty `?folder=` still gets this `400`.
- `409` from the entry path: the instance's port is held by a process the orchestrator did not start. Retrying does not help until it is released.
- `503` from the entry path: the instance failed to start, was cancelled or did not become ready in time, exited or stopped before it was ready, or the orchestrator is shutting down. Worth retrying once the condition clears.
- `POST /api/v1/code/extensions/install` errors carry a stable `error` code: `destination-refused` (`403`, the URL is outside the fetch policy; do not publish a private file to get around it, install it as at the end of workflow 3), `downgrade-refused` (`409`), `not-a-vsix` (`422`), `editor-too-old` (`422`, newer `code` programs only: the extension needs a newer VS Code, nothing was staged; take an older version of it), `upstream-error` (`502`, may be retried), `upstream-timeout` (`504`), `installs-at-capacity` (`503`, honour `Retry-After`), `insufficient-storage` (`507`), `extension-too-large` (`413`, the archive is over the size limit). Branch on `error`, not on the message.
- Either extensions operation can return `invalid-selector` (`400`, an `id` the service cannot parse) or `internal-error` (`500`). Only `POST /api/v1/code/extensions/install` reads a request body, so only it returns `invalid-request` (`400`, malformed body or `url`), `unsupported-media-type` (`415`, body not sent as `application/json`) and `request-too-large` (`413`, body over the limit).
- `404` with `error: "unknown-instance"` from either extensions operation means the service has no extensions directory configured, despite the code's name; retrying with another instance id does not help. An instance that was never started answers 200, not 404: `instance.state` is `stopped` and `observed.status` is `unavailable`.
- `503` from `GET /api/v1/code/extensions/list` carries the normal result body with `desired.status: "unavailable"`: the staged set could not be read. `observed` is then normally `unavailable` too (a `reason`, no `extensions`), because it is compared with the staged set: it says nothing about what is installed.

## Related namespaces

→ `terminal`, `files`, `exec`, `browser`, `daemon`, `api` (proxy aliases and permissions).

## Examples

`P`, `C` and `N` are the project id, the computer id and the server name, from `GET /api/v1/computers/{id}`.

### 1. Extension-only embed — open one extension's sidebar view

**Goal:** show one extension's sidebar view alone, on the right folder. It must be installed in that instance.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
URL="$KIT/?extension=saoudrizwan.claude-dev&folder=/home/user/myrepo"
echo "$URL"
```

Name the extension as `publisher.name`, no version. The entry page forwards the value as sent; the editor also accepts a sidebar view container id such as `workbench.view.scm`, or part of one. A second surface (say Continue, `continue.continue`) goes on its own instance: build the same URL on `code-2`.

### 2. Which instances are running, and which builds

**Goal:** see what the service is doing before you restart anything.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
curl -sSf "$KIT/status" | jq '{basePort: .orchestrator.basePort, instances: [.instances[] | {id, port, folder, uptime}]}'
curl -sSf "$KIT/api/v1/code/version" | jq '{orchestrator: .orchestrator.version, editor: .editor.version, vscode: .editor.vscodeVersion, status: .editor.status}'
```

An instance that has not been opened since the service started is simply absent from `instances`.

### 3. Health check + extension verify — post-deploy smoke test

**Goal:** after a computer rebuild, confirm the `code` service is up AND instance 1 has the extension you ship installed at the staged version. This is a service-health and installed-version check; it does not prove the extension activated.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
(
# 1. Health — {status:"ok", service:"hoody-code", built, started, memory, fds, pid, ip, userAgent}
HEALTH=$(curl -sSf --max-time 30 "$KIT/api/v1/code/health" | jq -r .status)
[ "$HEALTH" = "ok" ] || { echo "service unhealthy"; exit 1; }
# 2. Extension — observed on this instance, running, and at the staged version (installed-only entries are `running` too):
curl -sSf --max-time 30 "$KIT/api/v1/code/extensions/list" \
  | jq -e '.observed.status == "ok"
           and any(.observed.extensions[]?; .logicalKey == "saoudrizwan.claude-dev" and .status == "running" and .stagedVersion != null and .installedVersion == .stagedVersion)' >/dev/null \
  || { echo "extension not installed on instance 1"; exit 1; }
echo "smoke PASS"
)
```

An instance that has not started since the rebuild is stopped. If its extensions directory exists and can be read, every entry reports `stopped`, including a staged version it has not installed yet. An instance that has never started has no such directory, so `observed.status` is `unavailable` and there is no `extensions` array. A running instance that has not installed the stage reports `stale` (`failed` if it started after the stage and its install grace has passed). Open the instance's URL once before the check, from a script with its frame (workflow 3, step 2, without `restart=true`).

### 4. Embed the editor in your own page, behind a branded URL

**Goal:** ship a dashboard / docs site / Notion-style canvas with VS Code (or a single extension) embedded as a panel.

HTML does not expand shell variables: in the `src` URLs below, replace `PROJECT_ID`, `COMPUTER_ID` and `SERVER` with the project id, the computer id and the server name of the computer (the same values as `${P}`, `${C}` and `${N}` in the shell examples), or set each iframe's `src` from script.

```html
<!-- Full editor, with a folder pre-loaded -->
<iframe
  src="https://PROJECT_ID-COMPUTER_ID-code-1.SERVER.computers.hoody.com/?folder=/home/user/myrepo"
  style="width:100%;height:100vh;border:0"
  allow="clipboard-read; clipboard-write; cross-origin-isolated"
></iframe>

<!-- Single extension only (no IDE chrome) — Cline as a service. Install it in that instance first (workflow 3), else the file explorer opens -->
<iframe
  src="https://PROJECT_ID-COMPUTER_ID-code-1.SERVER.computers.hoody.com/?extension=saoudrizwan.claude-dev&folder=/home/user/myrepo"
  style="width:100%;height:100vh;border:0"
  allow="clipboard-read; clipboard-write"
></iframe>
```

To keep the `computerId` out of the URL you hand out (the embedded editor can still reveal the computer identifiers in the page source), create a proxy alias on the `code` service with the landing query as its `target_path`, and use the URL the call returns. Leave `id` out of the target: the alias's `index` picks the instance, and a target query naming `id` is refused with `404 ALIAS_TARGET_QUERY_FORCED_KEY`. The alias is open as soon as it exists. **So put the password on first, then make the address,** both only on the person's yes. In the access rules and in the alias the editor's name is `code`; the alias takes `index` 1 (a `port` is ignored). The random ending keeps the name from being guessed, but whoever gets the address and opens the editor has the computer's files and terminals. The `folder` (and `extension`) in the target is a landing preference only: the editor opens there, but it does not confine the session, and anyone using the editor can open any other folder the computer user can read.

**First the password.** `file_version` in the first answer is the `N`, and each write raises it by one. Is there a group `site-02-login` already? Take another number of up to five digits: a `set` replaces it, and the read hides other names that only the project uses. Take no password of exactly 64 hex characters (`openssl rand -hex 32`): it is taken for a ready-made hash, and the login fails. A group there that already opens `code`, also by `*`, still opens it without the password: ask who keeps access.

```http
GET /api/v1/computers/{id}/proxy/permissions/effective

PUT /api/v1/computers/{id}/proxy/permissions/groups/site-02-login/password
If-Match: file:v<N>
{ "username": "…", "password": "…", "salt": "<random>" }

PUT /api/v1/computers/{id}/proxy/permissions/permissions/site-02-login
If-Match: file:v<N+1>
{ "program": "code", "access": true }
```

Then open `https://{P}-{C}-code-1.{N}.computers.hoody.com/` without the password until it answers 401, for up to 90 seconds. Still no 401? Stop, make no address, and read the effective rules again. This closes the editor on every instance and no other program: the computer's terminal, files and other programs stay as open as before to whoever knows their addresses (`api` skill, workflow 2).

**Then the address:**

```bash
curl -sX POST "https://api.hoody.com/api/v1/proxy/aliases" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg cid "$C" --arg a "agent-$(openssl rand -hex 8)" '{computer_id:$cid, program:"code", index:1, alias:$a,
        target_path:"/?extension=saoudrizwan.claude-dev&folder=/home/user/myrepo"}')"
```

Gate the alias with `* /api/v1/computers/{id}/proxy/permissions*` before you create it, as above. The same iframe pattern works for every Hoody kit UI (`files`, `terminal`, `display`, `desktop`, `browser`, `notes`, …); an `exec` script's response keeps the framing policy it sends.

## Reference

### `code` (1) — VS Code server

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/code` | Stop an editor instance | `?id` |

**Param notes:**

- `id` — Which instance to stop. On a `code-{N}` service URL it is set from the hostname, overriding any value sent, so a caller there neither needs to send it nor can change it. It is required: there is no default instance to stop, so a request without it is answered `400`. Read exactly as strictly as the selector used when opening the editor: an unsigned decimal integer, under the literal name `id` only, never given more than once, and at most `65535 - basePort`.

### `extensions` (2) — Extension staging and inspection

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/code/extensions/install` | Stage a VS Code extension from a URL | `?id` `body*` |
| `GET /api/v1/code/extensions/list` | Staged extensions, and what the instance appears to have installed | `?id` |

**Param notes:**

- `id` — Which instance this request is about. Required: a request without an `id` has named no instance and is rejected rather than defaulted to a first one. The value is an unsigned decimal integer, under the literal name `id` only, never given more than once, and at most `65535 - basePort`. Where it comes from: On a `code-N` service URL it is set from the hostname, so a caller using that URL neither sends it nor can override it, and the generated clients leave it out of the query for exactly that reason. It is required because there is no discovery branch here to fall back to: a request without an `id` has named no instance and is answered `400`.

**Body shapes:**

- `POST /api/v1/code/extensions/install` body — `{ url*: string, allowDowngrade: bool=false }`
  - `url` — HTTPS or HTTP URL of the `.vsix` to stage.
  - `allowDowngrade` — Permit replacing a staged version with an older one. Refused by default so a routine restage cannot silently roll an extension back.

### `kit` (3) — Health, version and status monitoring

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/code/health` | Service health check |  |
| `GET /status` | Get orchestrator and instance status |  |
| `GET /api/v1/code/version` | Versions of the running orchestrator and its packaged editor |  |

### `ui` (5) — Static assets and descriptors served by this host

| Method | Summary | Params |
|--------|---------|--------|
| `GET /favicon.ico` | Site icon |  |
| `GET /api/v1/code/manifest.json` | Web application manifest for installing the editor |  |
| `GET /robots.txt` | Crawler policy |  |
| `GET /security.txt` | Security contact information |  |
| `GET /.well-known/security.txt` | Security contact information at its well-known location |  |

