> _**HTTP skill · `code` namespace** · ~6,732 tokens · hoody-sdk v1.0.8_

# `code` — VS Code in the browser, per computer

## Purpose

**This is the VS Code IDE running in a browser tab — not a programmatic API.** Open `https://{P}-{C}-code-1.{N}.computers.hoody.com/` and you get the full editor: file tree, diff view, debugger, terminals, extensions marketplace, all backed by the computer's filesystem. The `code-N` URL is served by an **orchestrator** that starts one isolated editor instance per index and returns a page that embeds it. The index is the hostname: `code-1` is instance 1, `code-2` is instance 2, each with its own settings, state and running process.

On a `code-N` host the platform's edge fills in the two parameters the entry page needs. It sets the instance selector `id` from the hostname, overwriting anything the caller sent, and it sets `folder` to the computer's default workspace when the request names none. Add `?folder=<abs-path>` to open a different folder. Talking to a bare kit server with no edge in front of it, a client must send both `folder` and `id` itself: with neither the entry path returns the kit specification, with only one it returns `400`.

The methods in this namespace read the service's state (health, running instances, versions), stop editor instances, stage extensions and confirm what an instance has installed, and build embed URLs. Day-to-day use is "open the URL".

Like the other kit UIs, `code` is **iframable**: drop the `code-N` URL into an `<iframe>` and you've embedded VS Code in your own page. Same for every other kit UI (`files`, `terminal`, `display`, `desktop`, `browser`, `notes`, …), except that an `exec` script's response keeps the framing policy it sends — you can compose a full HTML "operating system" out of Hoody kit iframes with no native code, just URLs and standard CSP / cookie wiring.

**Headline mode: extension-only embed.** Add `?extension=<publisher>.<name>` and the editor hides its chrome and opens that extension's **sidebar view** filling the viewport. It works for an installed extension that contributes a sidebar view (an Activity Bar panel); when no sidebar view of that extension can be found, even after activating it, the editor falls back to the file explorer. Pair such an extension with the iframable kit URL and you have:

- A coding agent (e.g. **Cline** — `saoudrizwan.claude-dev`) accessible from any browser, including mobile phones with no IDE installed.
- The same agent embedded into your own dashboard, a docs site, a Notion page, a Slack canvas (URL preview), a CRM, or any other HTML surface.
- A focused tool surface from any other extension with its own sidebar view (Continue, Roo Cline, GitLens, …) without exposing the full editor. An extension that only adds editors, commands or previews has no sidebar view to open.
- A branded deployment: point a proxy alias at the `code` service and hand out the alias URL instead of one that carries the `computerId` (Example 7). The embedded editor can still reveal the computer identifiers in the page's HTML; the alias brands the link, it does not hide the computer.

The computer's filesystem still backs the extension (it can edit files, run terminals, hit the network, etc.) — same persistent state as the full IDE. To run two single-extension surfaces side by side, give each its own instance through its own hostname: Cline on `code-1`, Continue on `code-2`.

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

1. Open `https://{P}-{C}-code-1.{N}.computers.hoody.com/?folder=<abs-path>`. Leave `folder` out to open the computer's default workspace.
2. To switch folders, open the same URL with another `folder`. A running instance is reused, and the page loads the editor on the folder the request names. `GET /status` keeps reporting the folder the instance was started with. Add `restart=true` only when you mean to restart the instance's process, and never hand out or save a URL with it: every time it is loaded it ends the instance's process with all its terminals and tasks.

### 2. Embed a single extension (single-tool browser surface)

1. Make sure the extension is installed in that instance: stage it (workflow 3) or install it in the editor.
2. Open or iframe `https://{P}-{C}-code-1.{N}.computers.hoody.com/?extension=<publisher>.<name>&folder=<abs-path>`.
3. Brand it with `POST /api/v1/proxy/aliases` (program `code`, the landing query in `target_path`) and gate it with `* /api/v1/computers/{id}/proxy/permissions*` before sharing.

### 3. Stage a VSIX, apply it, confirm it installed

1. `POST /api/v1/code/extensions/install` with the `.vsix` URL. A success means the file is staged, not installed: the response reports `requiresRestartToApply: true` and `appliesAt: "next-instance-start"`. 
2. Start or restart the instance that should have it (open its URL with `restart=true`, once: this ends all terminals and tasks in it, so not while somebody works in it) in a browser; from a script the URL alone installs nothing, load the page's frame too (Example 4, step 2). Staging is shared across instances, so every instance attempts to install it at its next start.
3. `GET /api/v1/code/extensions/list` and read `observed`: to confirm installation at the staged version, require `status: "running"`, a non-null `stagedVersion` and `installedVersion === stagedVersion` (an installed extension with nothing staged also reports `running`). This compares version numbers only; it does not show that the extension activated.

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
- A stage that lands while an instance is starting can be installed with one version's details and another's contents. `GET /api/v1/code/extensions/list` reads only the installed version number, so it may not reveal that pairing; restarting the instance installs whatever is staged then. Stage before starting an instance.
- `GET /api/v1/code/extensions/list` keeps `desired` (what is staged) and `observed` (what this instance appears to have) apart. A section that could not be read reports `status: "unavailable"` and has no `extensions` key at all, and `partial` is then true.
- An observed entry's `status` is `running` (the instance is running and its installed version equals the staged version, or the extension is installed with nothing staged for it), `stale` (normal between a stage and the next start), `failed` (started after the stage and still lacks it), `stopped` or `unavailable`. `running` is a version comparison, not proof that the extension activated. Match entries on `logicalKey`, the lowercased `publisher.name`.
- `allowDowngrade` is off by default, so a restage cannot silently roll an extension back; a refused downgrade is `409`.
- `GET /api/v1/code/version` reports the orchestrator and the packaged editor as two figures because they are built and deployed separately. It never contacts the network and there is no update check.
- `GET /api/v1/code/health`, `GET /status` and `GET /api/v1/code/version` take no query parameters; an `id` sent to them changes nothing.
- Building an extension-only URL does not open the editor or start an instance. Compose it from the `code-N` URL with the `extension` and `folder` query parameters. 
- `kit_slug` always `code`.

## Common errors

- `429` HTML page from the entry path — starting another instance would pass the instance limit this deployment is configured with (none by default). Nothing was started; stop an instance you do not need (workflow 5), then retry. An already running instance is still served at the limit.
- `403` — Refused by the Source IP Guard: Hoody Kit programs are reached through their URLs only. The body is the plain text `Forbidden`, not JSON. Use the `code-N` URL.
- `400` HTML page from the entry path: exactly one of `folder` and `id` carried a value, `id` is not an unsigned decimal integer or was sent twice, `id` exceeds `65535 - basePort`, or the query is over 8192 bytes. On a `code-N` host the edge fills `id`, and fills the default `folder` only when the `folder` key is absent, so an explicit empty `?folder=` still gets this `400`.
- `409` from the entry path: the instance's port is held by a process the orchestrator did not start. Retrying does not help until it is released.
- `503` from the entry path: the instance failed to start, was cancelled or did not become ready in time, exited or stopped before it was ready, or the orchestrator is shutting down. Worth retrying once the condition clears.
- `POST /api/v1/code/extensions/install` errors carry a stable `error` code: `destination-refused` (`403`, the URL is outside the fetch policy; do not publish a private file to get around it, install it as at the end of Example 4), `downgrade-refused` (`409`), `not-a-vsix` (`422`), `upstream-error` (`502`, may be retried), `upstream-timeout` (`504`), `installs-at-capacity` (`503`, honour `Retry-After`), `insufficient-storage` (`507`), `extension-too-large` (`413`, the archive is over the size limit). Branch on `error`, not on the message.
- Either extensions operation can return `invalid-selector` (`400`, an `id` the service cannot parse) or `internal-error` (`500`). Only `POST /api/v1/code/extensions/install` reads a request body, so only it returns `invalid-request` (`400`, malformed body or `url`), `unsupported-media-type` (`415`, body not sent as `application/json`) and `request-too-large` (`413`, body over the limit).
- `404` with `error: "unknown-instance"` from either extensions operation means the service has no extensions directory configured, despite the code's name; retrying with another instance id does not help. An instance that was never started answers 200, not 404: `instance.state` is `stopped` and `observed.status` is `unavailable`.
- `503` from `GET /api/v1/code/extensions/list` carries the normal result body with `desired.status: "unavailable"`: the staged set could not be read. `observed` is then normally `unavailable` too (a `reason`, no `extensions`), because it is compared with the staged set: it says nothing about what is installed.

## Related namespaces

→ `terminal`, `files`, `exec`, `browser`, `daemon`, `api` (proxy aliases and permissions).

## Examples

`code` is a **URL-first** namespace — for most workflows the kit URL itself (with the right query string and / or iframe wrapper) IS the deliverable. The methods here read state, stage extensions and build URLs; they do not drive the editor. URL-composition steps are pure string templates and need no kit call. Set `P`, `C`, `N` (project id, computer id, server name) from `GET /api/v1/computers/{id}` first.

### 1. Open the editor with a folder pre-loaded — bookmarkable URL

**Goal:** ship a teammate a single URL that opens VS Code already pointing at the right repo.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
URL="$KIT/?folder=/home/user/myrepo"
echo "$URL"
# The edge sets id=1 from the code-1 hostname. Leave ?folder out to open the
# computer's default workspace instead.
```

### 2. Extension-only embed — open one extension's sidebar view

**Goal:** open `code-1` as a single extension's panel — the editor chrome is hidden and the extension's sidebar view fills the viewport. Pair it with a folder so the extension opens with the right repo selected. The extension must be installed in that instance and contribute a sidebar view; otherwise the file explorer opens instead.

URL pattern (no kit call):

```
https://${P}-${C}-code-1.${N}.computers.hoody.com/?extension=<publisher>.<name>&folder=<absolute-path>
```

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
URL="$KIT/?extension=saoudrizwan.claude-dev&folder=/home/user/myrepo"
echo "$URL"
```

Name the extension as `publisher.name`, no version. The entry page forwards the value as sent; the editor also accepts a sidebar view container id such as `workbench.view.scm`, or part of one. A second surface (say Continue, `continue.continue`) goes on its own instance: build the same URL on `code-2`.

### 3. Open another folder on a running instance

**Goal:** instance 1 is open on `/home/user/myrepo` and you want the editor on `/home/user/other`. Open the same instance URL with the new `folder`: the running instance is reused and the page loads the editor on that folder. `GET /status` keeps reporting the folder the instance was started with.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
URL="$KIT/?folder=/home/user/other"
echo "$URL"   # open it in the browser; no restart needed
```

Add `restart=true` only when the process itself must restart, for example to apply a staged extension (Example 4). Restarting ends that instance's running editor session, including its terminals. Other instances are untouched.

### 4. Stage a custom VSIX and confirm it installed

**Goal:** push an internal extension (`.vsix`) into the editor and confirm the instance has it installed.

**Step 1 — stage it.**

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
curl -sf -X POST "$KIT/api/v1/code/extensions/install" \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com/acme.internal-tools-1.2.3.vsix"}' \
  | jq '{outcome, appliesAt, stageScope, key: .extension.logicalKey}'
# → {"outcome":"staged","appliesAt":"next-instance-start","stageScope":"shared-across-instances","key":"acme.internal-tools"}
```

The download may take 60 s.

**Step 2 — apply it** by starting or restarting the instance: open its URL with `restart=true`, once. This ends all terminals and tasks in a running instance, so not while somebody works in it. In a browser the URL is enough. From a script, with that URL in `$URL`, also load the frame in the page it answers, because the editor in that frame installs the file when it is first loaded: `FRAME=$(curl -sS "$URL" | grep -o '//[^"]*/api/v1/code/' | head -1); curl -sS -o /dev/null -w '%{http_code}\n' "https:${FRAME:?no editor page}"` (302: loaded). Every other instance picks it up at its own next start.

**Step 3 — confirm.** To confirm installation at the staged version, require `status: "running"`, a non-null `stagedVersion` and an equal `installedVersion`: an extension installed on the instance with nothing staged also reports `running`. This compares version numbers; it does not show that the extension activated.

```bash
curl -sf "$KIT/api/v1/code/extensions/list" | jq '{partial,
  observed: [.observed.extensions[]? | select(.logicalKey == "acme.internal-tools")
             | {status, stagedVersion, installedVersion}]}'
```

`stale` right after a stage is normal; `failed` means the instance started after the stage, had time to install it, and still does not have it, usually because nobody has loaded the page's frame yet (step 2): load it and ask again. If `observed.status` is `unavailable` there is no `extensions` array and nothing can be concluded from it.

To install without the API: drop the VSIX on the computer filesystem through the `files` namespace and use the editor's Extensions view → `…` menu → "Install from VSIX…".

### 5. Which instances are running, and which builds

**Goal:** see what the service is doing before you restart anything.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
curl -sf "$KIT/status" | jq '{basePort: .orchestrator.basePort, instances: [.instances[] | {id, port, folder, uptime}]}'
curl -sf "$KIT/api/v1/code/version" | jq '{orchestrator: .orchestrator.version, editor: .editor.version, vscode: .editor.vscodeVersion, status: .editor.status}'
```

An instance that has not been opened since the service started is simply absent from `instances`.

### 6. Health check + extension verify — post-deploy smoke test

**Goal:** after a computer rebuild, confirm the `code` service is up AND instance 1 has the extension you ship installed at the staged version. This is a service-health and installed-version check; it does not prove the extension activated.

```bash
KIT="https://${P}-${C}-code-1.${N}.computers.hoody.com"
# 1. Health — {status:"ok", service:"hoody-code", built, started, memory, fds, pid, ip, userAgent}
HEALTH=$(curl -sf --max-time 30 "$KIT/api/v1/code/health" | jq -r .status)
[ "$HEALTH" = "ok" ] || { echo "service unhealthy"; exit 1; }
# 2. Extension — observed on this instance, running, and at the staged version (installed-only entries are `running` too):
curl -sf --max-time 30 "$KIT/api/v1/code/extensions/list" \
  | jq -e '.observed.status == "ok"
           and any(.observed.extensions[]?; .logicalKey == "saoudrizwan.claude-dev" and .status == "running" and .stagedVersion != null and .installedVersion == .stagedVersion)' >/dev/null \
  || { echo "extension not installed on instance 1"; exit 1; }
echo "smoke PASS"
```

An instance that has not started since the rebuild is stopped. If its extensions directory exists and can be read, every entry reports `stopped`, including a staged version it has not installed yet. An instance that has never started has no such directory, so `observed.status` is `unavailable` and there is no `extensions` array. A running instance that has not installed the stage reports `stale` (`failed` if it started after the stage and its install grace has passed). Open the instance's URL once before the check, from a script with its frame (Example 4, step 2).

### 7. Embed the editor in your own page, behind a branded URL

**Goal:** ship a dashboard / docs site / Notion-style canvas with VS Code (or a single extension) embedded as a panel.

HTML does not expand shell variables: in the `src` URLs below, replace `PROJECT_ID`, `COMPUTER_ID` and `SERVER` with the project id, the computer id and the server name of the computer (the same values as `${P}`, `${C}` and `${N}` in the shell examples), or set each iframe's `src` from script.

```html
<!-- Full editor, with a folder pre-loaded -->
<iframe
  src="https://PROJECT_ID-COMPUTER_ID-code-1.SERVER.computers.hoody.com/?folder=/home/user/myrepo"
  style="width:100%;height:100vh;border:0"
  allow="clipboard-read; clipboard-write; cross-origin-isolated"
></iframe>

<!-- Single extension only (no IDE chrome) — Cline as a service -->
<iframe
  src="https://PROJECT_ID-COMPUTER_ID-code-1.SERVER.computers.hoody.com/?extension=saoudrizwan.claude-dev&folder=/home/user/myrepo"
  style="width:100%;height:100vh;border:0"
  allow="clipboard-read; clipboard-write"
></iframe>
```

To keep the `computerId` out of the URL you hand out (the embedded editor can still reveal the computer identifiers in the page source), create a proxy alias on the `code` service with the landing query as its `target_path`, and use the URL the call returns. Leave `id` out of the target: the alias's `index` picks the instance, and a target query naming `id` is refused with `404 ALIAS_TARGET_QUERY_FORCED_KEY`. Put a password group on `code` before you run this (see the gate below): the random ending keeps the name from being guessed, but whoever gets the address and opens the editor has the computer's files and terminals. The `folder` (and `extension`) in the target is a landing preference only: the editor opens there, but it does not confine the session, and anyone using the editor can open any other folder the computer user can read.

```bash
curl -sX POST "https://api.hoody.com/api/v1/proxy/aliases" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "$(jq -nc --arg cid "$C" --arg a "agent-$(openssl rand -hex 8)" '{computer_id:$cid, program:"code", index:1, alias:$a,
        target_path:"/?extension=saoudrizwan.claude-dev&folder=/home/user/myrepo"}')"
```

Gate the alias with `* /api/v1/computers/{id}/proxy/permissions*` before sharing it (see the `api` namespace). The same iframe pattern works for every Hoody kit UI (`files`, `terminal`, `display`, `desktop`, `browser`, `notes`, …); an `exec` script's response keeps the framing policy it sends.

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

