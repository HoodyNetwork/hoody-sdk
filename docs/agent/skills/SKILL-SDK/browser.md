> _**SDK skill · `browser` namespace** · ~30,760 tokens · hoody-sdk v1.0.6_

# `browser` — Per-computer Chromium or Firefox instances, one per slot

## Purpose

- Long-lived browser instances per computer, one per `browser-X` hostname slot (by default the proxy maps slot X to `browser_port` 30000+X and `display` 500+X).
- Chromium runs the stealth engine by default (`stealth` defaults to `true`; metadata reports `engine: patchright`; if the stealth engine cannot be loaded the kit falls back to the standard engine and reports `engine: playwright` even with `stealth=true`). `stealth=false` selects the standard engine (`engine: playwright`). Firefox always runs the standard engine.
- Surfaces: nav, screenshot, JS eval, PDF, HTML/text, cookies, console+network logs, history, CDP, accessibility snapshot with element refs, element actions, waits, runtime viewport.

## When to use

- JS-heavy pages, screenshots, PDFs.
- Authenticated sessions across navs.
- Anti-fingerprint via `stealth=true`.
- Console/network capture.
- Dedicated recorded "project browser" the user can watch live and you can inspect anytime (workflow 6).
- Clicking, typing and waiting on page elements without writing JS (workflow 7).
- External CDP on Chromium through the URL that `instances.getDevtoolsUrls` returns (on by default; `useRemoteDebuggingPort=false` turns it off; Firefox never exposes it).

## When NOT to use

- Plain HTTP, persistence, server scripts, stream UI, shell → `curl`/`sqlite`/`exec`/`display`/`terminal`.

## Prerequisites

- Headful (default `showBrowser=true`) needs X display: `?display=` or `DISPLAY`. Extensions also require `showBrowser=true`.
- `page.exportPdf` works only on a headless Chromium instance: start it with `showBrowser=false`. Firefox and headful instances return `501 NOT_SUPPORTED`. 

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

## Common workflows

### 1. Start + navigate
1. `instances.start` on the slot's hostname + overrides (proxy, stealth, fingerprintId, viewport, locale, timezoneId, userAgent, geolocation).
2. `page.navigate` — `tabId`, `onlyIfNotExists=true`. 
3. `instances.get`.

### 2. Extract content
After browse: `page.getHtml`/`page.getText`/`page.captureScreenshot`/`page.exportPdf` — params in Reference. `page.exportPdf` needs a headless Chromium instance (see Prerequisites).

### 3. Authenticated scraping
1. `instances.start` matching `userAgent`/`viewport`/`locale`.
2. `cookies.setMany` with a `cookies` list of `{name, value, url}` entries; each cookie needs `name`, `value` and either an absolute http(s) `url` or both `domain` and `path` (never `url` together with `domain` or `path`). 
3. `page.navigate` to protected URL.
4. `page.getHtml`/`page.getText`.
5. `cookies.clear`.

### 4. JS eval + logs
1. `instances.start` with `stealth=false` for full console capture (stop a slot that already runs with `stealth=true` first) → `page.navigate`.
2. `page.evaluate` (`{script}` JSON body). On the default stealth engine the script cannot see page JS globals (see Quirks). `timeoutMs` (default and maximum 30000) bounds the script: a miss is 504 `TIMEOUT` with `details.phase` `evaluate`.
3. `logs.listConsole` (`since`, `type`, `clear=true`; `limit` and `after` page by `nextCursor`).
4. `logs.listNetwork`.

### 5. History
`history.list` (filters: `since`/`domain`; scoped to the slot's host) and `history.clear` (`before` + `browser_id` AND). In history, `browser_id` is the slot number X the navigation ran on.

### 6. Dedicated project browser — suggest it to the user
When the work is a website project or business research, **offer** the user a dedicated recorded browser. This is a suggestion to the user only — set it up when they ask, don't spin it up unprompted.
1. Pick a slot number X (e.g. 2) and start headful on that slot: `instances.start` addressed to the `browser-X` hostname (`{ serviceIndex: X }` as the last, template-vars argument) with `showBrowser=true`. The proxy derives `browser_port` (30000+X by default) and `display` (500+X by default) from the hostname and overrides any values you send. Add any per-project identity: own egress proxy (`proxyServer`/`proxyUsername`/`proxyPassword`/`proxyBypass`), `stealth`, `userAgent`, `viewport`, `locale`, `geolocation`, extensions.
2. Give the user the direct live-view URL — the standard kit URL with the `browser-` slug and `?view=display`: `https://{P}-{C}-browser-X.{N}.computers.hoody.com/?view=display`. That page is display 500+X alone, full page while the instance runs headful (otherwise it shows the browser page; the bare root URL is the instance's own page: the same live view inside a dashboard with its tabs, captures, history, logs and launch options), so an instance started on display 500+X gets its own stable viewing URL — changing the X in the URL is how you address each browser's live window. `instances.getDevtoolsUrls` adds a live DevTools inspector as a second link; that link gives full control of the browser, so hand it only to someone you would give the browser to.
3. What is browsed there — by the user clicking around in the live view or by the agent via the API — is recorded in per-slot history when history is enabled (top-level navigations, kept 30 days by default; recording is best effort, so a burst of page-driven changes can be merged or dropped; see Quirks; `history.list` through the `browser-X` host): live debugging and business research accumulate into one project trail. The instance itself is reaped once it has been idle past the deployment's max age (see Quirks) — history survives; re-run `instances.start` with the same options to revive the window. When auto-start is enabled, opening the live-view link on an empty slot can start an instance with default options rather than the project options; a later `instances.start` returns that instance without applying the new options, or answers 409 `INSTANCE_BACKEND_MISMATCH` if `stealth` differs. After a reap, run `instances.start` with the project options before the user reopens the link. If the link already started a default instance, run `instances.stop` first and then `instances.start` again.
4. Then offer log capture as a follow-up: console/network buffers hold only the last 500 entries and die with the instance, so a recurring `cron` job (or agent loop) draining `logs.listConsole`/`logs.listNetwork` with `clear=true` (or reading on with `after=<nextCursor>`, which leaves the buffer as it is) into `sqlite`/`files`/agent memory preserves the captured entries for later sessions. For full console capture start the slot with `stealth=false`: the default stealth engine omits the page's console calls and errors.

### 7. Drive a page: snapshot, act, wait
These three operations never start an instance (without `instanceGeneration`, they return 404 `NOT_FOUND` on an empty slot; with it, they return 409 `INSTANCE_CHANGED`), so run `instances.start` and `page.navigate` first.
1. `instances.get` and keep `instanceGeneration`. Passing it back on the calls below turns "the instance was replaced" into a 409 `INSTANCE_CHANGED` instead of acting on a fresh browser.
2. `page.getSnapshot` returns the tab's accessibility tree as YAML with `[ref=eN]` markers, plus a `snapshotId`. Entered form values read as `<value hidden>` unless `includeValues=true`.
3. `page.act` with `action` (one of `click | fill | type | press | select | check | hover | scroll | drag`) and a `target`: either `{ref, snapshotId}` from the latest snapshot, or exactly one of `selector`, `role` (+ `name`), `label`, `text`, `placeholder`, `testId`. A 200 means the browser operation completed, not that the site accepted it.
4. `page.wait` with a condition (`kind`: `target`, `text`, `url`, `loadState`, `count`, `attribute`, `checked`, `response` or `networkQuiet`, or `all`/`any` over several) to observe the result. A miss is 504 `TIMEOUT`, never `matched: false`.
5. Take a new snapshot before using refs again: a newer snapshot or a main-frame navigation invalidates the old refs (409 `STALE_SNAPSHOT`); a ref inside an iframe also goes stale when that frame loads a new document or is removed.
`viewport.get`/`viewport.set` read and change the viewport of a running instance without a restart.

### 8. Agent loop: batch steps, frames, events
1. Read the event position before you act: `events.list({ limit: 0 })` returns no events and the current `nextCursor`. Pass each answer's `nextCursor` as `after` to read only newer events (tab, dialog, network and action events; `type` and `tabId` choose which); keep one cursor per filter. `waitMs` waits for a match.
2. List a tab's frames: `frames.list()` returns up to 200 live frames, each with a `frameId` that survives that frame's navigations. Put `frameId` in a semantic or CSS target to act inside that frame; `frameId` is not allowed with `ref`, because a ref already belongs to its frame. `within` (a second target, one level, matching one element) scopes the search to a container.
3. Run several steps on one tab: `page.actMany({ steps })` takes 1 to 20 steps in order under one `timeoutMs` budget. A step is an `/action` body or `{"wait": <condition>}`. The batch stops at the first failing step; there is no rollback and no branching. The error carries `details.failedStep`, `details.completedSteps` and `details.outcome`.
4. Retry rule: send a failed batch again only when `details.outcome` is `not-started` and `details.completedSteps` is 0. Otherwise check the page, or read what ran by the `operationId` you sent: `operations.get(operationId)`. While its record is kept (15 minutes after it settles), a repeat with the same `operationId` and request answers the stored result instead of running again.
5. To catch a popup, add `expect: [{ "kind": "popup" }]` to an action: the tab it opened is in `expected[].openedTabs`. An unmet expectation is reported there with `met: false`; the action itself still answers 200.

## Quirks & gotchas

- The `browser-X` hostname selects the instance: the proxy derives `browser_port` (30000+X by default) and `display` (500+X by default) from it and overrides caller-supplied values. A `browser_id` (or another instance selector in the query or JSON body) that names a different instance is refused with 400 `INSTANCE_SELECTOR_CONFLICT`, `details.field` naming it, and nothing runs: leave it out or call that instance's own host. In the SDK, a `browser_id` option on methods that have one picks the `browser-X` host. `viewport.get`, `viewport.set` and `kit.*` have no `browser_id` option; use `{ serviceIndex: X }` in the method's template-vars argument to select the host. If you pass both `browser_id` and `serviceIndex`, they must name the same slot; otherwise the SDK throws a `ValidationError` before sending a request. Choose the slot by passing `{ serviceIndex: X }` as the template-vars argument, e.g. `page.navigate({ url }, {}, { serviceIndex: 2 })` (default 1). On history, `browser_id` also filters, equal to X.
- Many instance-dependent endpoints auto-create an absent instance unless `start=false`. Where a deployment disables auto-start, those endpoints create one only with explicit `start=true`. `page.getSnapshot`, `page.act`, `page.wait`, `instances.stop`, `instances.shutdown`, `instances.getDevtoolsUrls` and `viewport.get`/`viewport.set` never create one. `history.*` and `kit.getStats`/`kit.getHealth` are server-wide and do not create an instance. `instances.start` explicitly starts an instance.
- `stealth` defaults true; bare `?stealth`=true. Mid-flight change throws `Instance backend mismatch` — `instances.stop` first.
- A later `instances.start` that leaves `stealth` out asks for the stealth backend, so on an instance started with `stealth: false` or `browser: 'firefox'` it is such a change (409): repeat that option on every later `instances.start`.
- `stealth=true` is ignored on Firefox: the stealth engine is Chromium-only.
- Extensions need `showBrowser=true` and run on a persistent profile.
- `chromiumVersion`: full / major / channel (`stable|beta|dev|canary`); first new version blocks on download.
- Console/network logs: 500-entry ring buffers (`dropped` counts what they discarded) — page through them with `limit` and `after` (the previous answer's `nextCursor`), filter with `since`, or empty them with `clear=true`. On the default `stealth=true` engine (when the metadata reports `engine: patchright`; after a fallback to the standard engine capture is full), console capture leaves out what the page writes with its console API, uncaught errors and unhandled rejections; the response reports `capture: "partial"` with a `reason`. Start with `stealth=false` for full console capture.
- **An instance idle for 1 h (deployment default) is stopped, healthy or not.** The idle clock is restarted by real use: every API request routed to the instance except `GET /status`, which never counts as use (counted from the END of the request), a top-level page navigation (including a person clicking around in the live view), attaching through the `cdp-X` relay, and starting an instance that already exists. An instance with a request in flight or an open `cdp-X` relay connection is never reaped; a connection on a legacy `http-<port>` URL does not count, so keep making API requests. The instance's own heartbeat is liveness only and does NOT keep it alive, so an instance you want to keep (logged-in cookies, session state) needs a request at least once per idle window. A later call that is allowed to auto-start creates a fresh instance, with none of the cookies or session state the old one held; recorded history survives.
- Instances do NOT survive kit-process restarts: graceful shutdown (SIGTERM/SIGINT) terminates every child.
- When history is enabled, it records navigations including headful clicks; the page-navigation listener skips empty URLs and `about:blank`. It is stored at `/hoody/storage/hoody-browser/history`, retained 30 d by default. Where a deployment turns history off, the history endpoints answer `404 HISTORY_DISABLED`.
- **History is scoped by the host:** through a `browser-N` host, `history.list` returns and `history.clear` clears only instance N's history (add `before` to keep newer entries); leaving `browser_id` out does not widen it, and a `browser_id` naming another instance is refused with 400 `INSTANCE_SELECTOR_CONFLICT`. To read or clear several instances, call each instance's host.
- `browser_id` history filter sanitised as path component.
- **On the default stealth engine (`stealth=true` with metadata `engine: patchright`; check the reported engine, since a fallback reports `engine: playwright`), `eval` runs the script in an isolated JavaScript world.** It sees the DOM, but not the globals the page's own scripts define (`window.__NEXT_DATA__`, SPA stores, config objects): those read as `undefined` and the call still returns 200. On `stealth=false` (`engine: playwright`) the script runs in the page's main world. To read page JS state, start the slot with `stealth=false`, or read what the page wrote into the DOM (for example the text of `<script id="__NEXT_DATA__">`).
- `eval` POST accepts JSON `{"script":"..."}` (what the SDK and CLI send) or a `Content-Type: text/plain` body holding the raw script. The response is `{ "result": ... }`; a script that returns nothing gives `{}`.
- **A ref-addressed `page.act` that navigates the page itself (a link click, a submit, a `pushState`) answers 200; the NEXT use of that snapshot's refs is stale.** A 200 means the browser operation completed, not that the site's transaction succeeded: observe the result with `page.wait` and a new snapshot. A ref that is already stale answers `409 STALE_SNAPSHOT` without `details.outcome`; no input was dispatched. Take a new snapshot. If the page navigates during the action itself, the 409 carries `details.outcome`: `not-started` means input was withheld (this includes a navigation while the target is resolved or actionability is awaited); `unknown` means the action may have been dispatched. For `unknown`, check the page (`page.wait`, a new snapshot, the URL) before repeating a click or submit. Selector, role, label, text, placeholder and testId targets are not affected.
- Chromium CDP defaults to `useRemoteDebuggingPort=true`; pass `useRemoteDebuggingPort=false` at start to turn it off. `instances.getDevtoolsUrls` answers 404 only when the instance is missing; with CDP off it returns 200 with null URLs. Use the URLs `instances.getDevtoolsUrls` returns rather than building one. By default the returned URLs are on the `cdp-X` relay host paired 1:1 with `browser-X` (`https://{P}-{C}-cdp-X.{N}.computers.hoody.com/`); a deployment that turns the relay URLs off returns the legacy `http-<port>` host instead, where `<port>` is the debugging port. Point a CDP client at the returned URL (for example `connectOverCDP("https://{P}-{C}-cdp-X.{N}.computers.hoody.com/")`). The rest of this bullet describes the `cdp-X` relay. A discovery request (`/`, `/json`, `/json/list`, `/json/version`) may cold-start Chromium instance X when it is not running: only when cold start is enabled (the default; a deployment can turn it off) and the request does not come from a web page, which gets `403 CDP_CSRF_COLD_START` instead. A DevTools WebSocket only attaches to a running instance. Only read-only endpoints (the discovery paths, `/json/protocol`, the `/devtools/` front end) and DevTools WebSocket sessions are relayed; `/json/new`, `/json/activate` and `/json/close` return 404. Treat the `cdp-X` URL like a credential: anyone who can reach it controls the browser (navigate, run script, read cookies and page content), so start with `useRemoteDebuggingPort=false` when the computer is shared.
- Launch options: the `viewport` and `geolocation` query parameters are **JSON strings**, not free-form `"WxH"` / `"lat,lng"`; the kit `JSON.parse`s a string value and rejects one that does not parse. In a JSON request body the same fields may also be plain objects. Examples: `viewport='{"width":1280,"height":800}'`, `geolocation='{"latitude":48.8,"longitude":2.3,"accuracy":50}'`. A launch `viewport` of `null` or `none` turns off fixed-viewport emulation. The runtime `viewport.set` is different: its body is an object, `{"viewport":{"width":1280,"height":800}}` or `{"viewport":null}` (integers 1–8192); a string there is a 400 `VALIDATION_ERROR`.
- `viewport.set` takes `{viewport:{width, height}}` (1-8192 px) or `{viewport:null}` for responsive. Responsive works only on Chromium (`501 NOT_SUPPORTED`) and only on an instance started responsive (`409 REQUIRES_RESTART`: stop it and start it again with `viewport: 'null'` (the string) or `noViewport: true`). `502 VIEWPORT_APPLY_INCOMPLETE` means the policy was kept but some tabs did not apply it (`details.failedTabs`). `viewport.get` never starts an instance.
- Screenshot `format` enum is `png | jpeg | base64` (NO `json`). Base64 mode returns `{ data: "<b64>" }` only — there is NO `mimeType` or `dataUrl` in the response (the kit's JSON body has `data` only).
- `page.saveScreenshot(path?, options?)` captures the page and writes the image on the computer's filesystem, not on the machine the SDK runs on. `path` is an absolute `.png`, `.jpg` or `.jpeg` file in a folder that exists; a bare file name, or no `path`, saves under `/hoody/storage/hoody-sdk/screenshots`. Options: `dir` (instead of `path`: a generated file name in that folder, which is created), `format` (`'png'`, the default, or `'jpeg'`; it must agree with the extension) and `browserOptions` (`{ browser_id, url, tabId, fullPage, quality }`). It resolves to `{ path, size, timestamp, source, format }` itself, with no `.data` envelope, throws `ScreenshotSaveError` (read its `code`) and needs a client scoped to one computer (`withComputer()`).

## Common errors

- `VALIDATION_ERROR` 400 — malformed `viewport`/`geolocation`, history `limit` not 1–500, `offset`<0.
- `NOT_FOUND` 404 — no instance on the slot: `instances.stop` and `instances.shutdown` return `Instance not found`; `instances.getDevtoolsUrls` returns a longer message. Instance-dependent calls that do not start an absent instance, including `page.getSnapshot`/`page.act`/`page.wait` (they never auto-start) and applicable calls with `start=false`, can return different messages (`Not found: No active browser instance …`). Branch on the code, not the message.
- `HISTORY_DISABLED` 404 `History is disabled` — history endpoints where the deployment turned history off.
- `INSTANCE_BACKEND_MISMATCH` 409 (message starts `Instance backend mismatch`) — `stealth` differs from the running instance's backend; `instances.stop` then `instances.start`.
- `VALIDATION_ERROR` 400 `display is required when showBrowser=true (no DISPLAY detected)` — `showBrowser=true` with no `display` field on `instances.start` and no `$DISPLAY` env.
- `TIMEOUT` 408 / 504 — the request passed the kit's request deadline (600 s by default). While the request is launching or restarting the instance this is a 504 with `details.phase: "launch"` and `details.outcome: "unknown"`: the instance may still come up, so check `instances.get` with `start=false` before retrying. After the request was forwarded to a running instance it is a 504 with `details.phase: "proxy"` and `details.outcome: "unknown"`: the call may already have taken effect (a `viewport.set` included), so inspect the state before repeating a mutation. A request that times out while its body is still arriving is a 408. Any other work the kit does itself (a long `history.list` query, an `instances.stop` waiting for the start of the same instance) is a 504 with `details.phase: "server"` and `details.outcome: "unknown"`: the work is not cancelled and may still complete, so inspect the state before repeating a mutation. A call with a budget of its own answers 504 with the phase it stopped in (`evaluate` for `page.evaluate`, `navigation` for `page.navigate`, `engine` for `page.getText` and `page.exportPdf`).
- `TIMEOUT` 504 — an automation call (`page.getSnapshot`, `page.act`, `page.wait`) spent its `timeoutMs` budget (default 10000, max 30000). `details.phase` says where; `details.outcome` `not-started` means the action was never dispatched. For `page.wait` this is how a condition that never held is reported, and its 504 carries no `details.outcome`. In the SDK, `page.act` and `page.wait` take `timeoutMs` in the body object, but `page.getSnapshot` takes the budget as the option `operationTimeoutMs` (its `timeoutMs` option is the client's request timeout).
- `STALE_SNAPSHOT` 409 — the ref's snapshot is no longer the tab's latest, or the main frame navigated, or the iframe the ref sits in loaded a new document or was removed (`details.reason` `frame-navigated` or `frame-gone`); take a new snapshot. When `details.outcome` is present, read it before repeating an action (see Quirks).
- `INSTANCE_CHANGED` 409 — the `instanceGeneration` sent no longer matches the running instance (`details.expected` is null when no instance exists); re-read `instances.get`.
- `TAB_BUSY` 409 — another gated operation is in flight on that tab (`page.act`, `page.getSnapshot`, `page.navigate`, `tabs.close`, or a screenshot, PDF or markdown call that carries a `url`); `details.op` names it; wait for it. `page.wait` never takes the gate.
- `AMBIGUOUS_TARGET` 409 — the target matched more than one element; narrow it or use a ref.
- `TAB_NOT_FOUND` 404 — no tab with that `tabId`; `details.openTabs` lists the open ones.
- `INSTANCE_QUARANTINED` 502 — the slot's previous browser process has not been confirmed exited, so no new instance can start there yet; retry later.
- `SHUTTING_DOWN` 503 — the kit is shutting down.
- `METHOD_NOT_ALLOWED` 405 — only GET/POST/DELETE/PUT/PATCH.

## Related namespaces

- `display` — headful renders into `display-{n}`; the `?view=display` page iframes it.
- `terminal` — helper CLIs.
- `curl` — JS-free HTTP.
- `files` — pull artefacts out.
- `sqlite` — persist scraped data.
- `exec` — server post-processing.

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `computers.get` (`client.api.computers.get(computerId)`) first. Warning: The `browser-X` hostname selects the instance; the proxy overwrites a `browser_port` or `display` in the query, and a `browser_id` (or a `browser_port`/`display` in a JSON body) that names another instance is refused with 400 `INSTANCE_SELECTOR_CONFLICT` (in the SDK, `browser_id` on a method that has it, or `serviceIndex` in the template-vars argument, picks the host instead) (see the Quirks gotcha). Examples 1–5 and 8–9 use slot 1 (`browser-1`, the SDK default); Examples 6 and 7 use slots 2 and 3 so their different launch options do not collide with slot 1's running instance.

### 1. Spin up a headless instance and navigate to a URL

**Goal:** boot a Chromium instance, point it at a page, confirm it's alive. Headless avoids the X-display dependency (`showBrowser=false`).

**Step 1 — start.** Returns the start-response payload (`engine`, `headless`, `chromiumBuildId`, `browser_host`, `browser_port`). `instances.start` is idempotent — calling it again on the same slot returns the existing instance and ignores new options (a different `stealth` value is rejected with `409`).

```typescript
const meta = await client.browser.instances.start({
  showBrowser: false,
  stealth: false,
});
console.log(meta.data!.engine, meta.data!.headless, meta.data!.chromiumBuildId);
```

**Step 2 — navigate.** `page.navigate` opens or reuses a tab and waits for load.

```typescript
await client.browser.page.navigate({
  url: 'https://httpbin.org/html',
});
```

### 2. Full-page PNG screenshot

**Goal:** capture the entire scrolled height (not just the viewport). `format=base64` returns `{ data: "<b64>" }`; the default `format=png` returns raw `image/png` bytes.

```typescript
import { writeFileSync } from 'fs';
const r = await client.browser.page.captureScreenshot({
  fullPage: true,
  format: 'base64',
  url: 'https://httpbin.org/html',
});
const b64 = (r.data as any).data as string; // kit returns { data: "<b64>" }; the client wraps it
writeFileSync('/tmp/page.png', Buffer.from(b64, 'base64'));
```

### 3. Get the page HTML and the rendered text

**Goal:** read the post-JS DOM (HTML) and the page text. `page.getText` returns `body.innerText` when the document has a body. Without one, such as in an XML or SVG document, it returns the root element's text content, or an empty string if there is no root element.

```typescript
const html = await client.browser.page.getHtml();
const text = await client.browser.page.getText();
console.log(String(html.data).slice(0, 200), '\n---\n', String(text.data).slice(0, 200));
```

### 4. Execute JavaScript in the page and capture the return value

**Goal:** run a script in the page context. Over HTTP, `GET /api/v1/browser/eval?script=` puts the script in the query (size-bound by URL). `page.evaluate` accepts `{ script }` JSON via the SDK / CLI / `Content-Type: application/json`; raw `Content-Type: text/plain` HTTP also works (body = script source). Either shape returns `{ result }` (`{}` when the script returns nothing). The script reads the DOM on every engine; page JS globals (`window.__NEXT_DATA__`, app stores) are visible when the reported engine is `playwright` (including after a fallback), and read as `undefined` when it is `patchright` (see Quirks).

```typescript
const t = await client.browser.page.evaluate({ script: 'document.title' });
const r = await client.browser.page.evaluate(
  { script: 'JSON.stringify({title: document.title, links: document.querySelectorAll("a").length})' },
);
console.log(t.data, r.data);
```

### 5. Set cookies and read them back

**Goal:** prime the cookie jar, then verify. POST body is a JSON object `{ cookies: [...] }` whose entries need `name`, `value`, and either an absolute http(s) `url` or both `domain` and `path`; do not combine `url` with `domain` or `path` (400 `VALIDATION_ERROR` naming the field). Optional: `httpOnly`, `secure`, `sameSite` (`Strict|Lax|None`), `expires` (Unix seconds, -1 = session).

```typescript
await client.browser.cookies.setMany({
  cookies: [
    { name: 'session', value: 'abc123', url: 'https://httpbin.org' },
    { name: 'theme',   value: 'dark',   url: 'https://httpbin.org' },
  ],
});
const jar = await client.browser.cookies.list({ url: 'https://httpbin.org' });
console.log(jar.data!.cookies);
```

### 6. Authenticated scrape — set session cookie, browse, extract, clear

**Goal:** scrape a logged-in page without re-doing OAuth. Pre-load the session cookie a real login would have set, hit the protected URL, read text, then DELETE the jar.

```typescript
const slot = { serviceIndex: 2 }; // _templateVars: routes every call to browser-2
await client.browser.instances.start({ showBrowser: false, stealth: false }, slot);
await client.browser.cookies.setMany(
  { cookies: [{ name: 'sessionid', value: 'REAL_TOKEN', url: 'https://app.example.com' }] },
  undefined, slot,
);
await client.browser.page.navigate({ url: 'https://app.example.com/dashboard' }, undefined, slot);
const t = await client.browser.page.getText(undefined, slot);
await client.browser.cookies.clear(undefined, slot);
```

### 7. `page.navigate` with explicit viewport, locale, and User-Agent

**Goal:** mimic a French mobile Safari to test geo/UA-gated content. Browser-context settings (`viewport`, `locale`, `timezoneId`, `userAgent`) apply when `instances.start` creates a new instance: on a slot that already has one, `start` returns that instance with its existing settings (or answers 409 `INSTANCE_BACKEND_MISMATCH` when the stealth backend differs: an omitted `stealth` counts as on and Firefox always as off; a different `browser` on the same backend is not refused, the running instance is returned), so stop it first to relaunch with these. `page.navigate` carries the navigation body.

`viewport` is a JSON string such as `'{"width":390,"height":844}'`. `geolocation` is a JSON string such as `'{"latitude":48.8566,"longitude":2.3522,"accuracy":20}'`.

```typescript
const slot = { serviceIndex: 3 }; // _templateVars: routes every call to browser-3
await client.browser.instances.start({
  showBrowser: false, stealth: true,
  viewport: '{"width":390,"height":844}', locale: 'fr-FR', timezoneId: 'Europe/Paris',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  geolocation: '{"latitude":48.8566,"longitude":2.3522,"accuracy":20}',
}, slot);
await client.browser.page.navigate(
  { url: 'https://httpbin.org/headers', active: true, onlyIfNotExists: false },
  undefined, slot,
);
const t = await client.browser.page.getText(undefined, slot);
```

### 8. Inspect browsing history (filter by domain, then delete older entries)

**Goal:** When history is enabled, the kit records browser navigations under `/hoody/storage/hoody-browser/history` by default, but recording is not guaranteed. The page-navigation listener skips `about:blank`; API-triggered navigations are recorded through a separate path. Retention defaults to 30 days and is configurable, as is the directory. A query returns at most 500 entries per page. The delete step has no domain filter: it removes every entry older than the cutoff on the selected slot, for all domains. Query (through a `browser-N` host, slot N's entries only), then selectively delete.

```typescript
const since = new Date(Date.now() - 3600_000).toISOString();
const recent = await client.browser.history.list({ since, limit: 50 });
console.log(recent.data!.total, recent.data!.has_more);
const before = new Date(Date.now() - 7 * 86400_000).toISOString();
await client.browser.history.clear({ before, browser_id: '1' }); // slot 1's entries, every domain
```

### 9. Capture instance metadata (engine, viewport, debug URL)

**Goal:** introspect what the kit actually launched — engine (`playwright`/`patchright`), Chromium build, executable path, current display, debug socket. Use `start=false` to query *without* auto-starting (404 if no instance exists).

```typescript
const meta = await client.browser.instances.get({ start: false });
const tabs = await client.browser.tabs.list({ start: false });
console.log(meta.data!.engine, meta.data!.chromiumBuildId, tabs.data);
```

For an external CDP attachment, `instances.getDevtoolsUrls` returns the live `webSocketDebuggerUrl` (CDP is on by default; default `useRemoteDebuggingPort=true`). If you started with `useRemoteDebuggingPort=false`, the call still returns 200 but `webSocketDebuggerUrl` is null. A 404 `Instance not found` means no instance exists at all (this route never starts an instance and ignores `start`).

### 10. Stop and shutdown — the ONLY safe ending

**Goal:** browser instances stay alive across requests until they are stopped or the kit process restarts (graceful kit restart SIGTERMs every child — see Quirks & gotchas). The idle sweep reaps an instance nobody has used for the max age (1 h by default), so a forgotten instance is eventually reclaimed, and one you still need must see a request at least once per idle window. A slot whose previous process has not been confirmed exited answers `502 INSTANCE_QUARANTINED` until it has; retry later rather than restarting the computer.

`instances.stop` and `instances.shutdown` both end the child, and its SIGTERM handler deletes its profile dir (the same cleanup as `/shutdown`). Every Chromium instance runs on a persistent profile of its own, with or without extensions (an extension profile under the kit's browser data dir, otherwise under the temp dir), and a new instance never reuses one, so cookies and logins do not carry over to the next instance. Profile cleanup is best-effort: a child killed before it cleans up (SIGKILL, OOM) can leave its profile behind; it is normally removed when a later instance starts, though a profile the kit cannot prove stale is kept. One `instances.stop` per instance is a complete teardown — calling both is redundant.

```typescript
for (const serviceIndex of [1, 2, 3]) {
  try { await client.browser.instances.stop(undefined, { serviceIndex }); } catch {}
}
const m = await client.browser.kit.getStats();
console.log(m.data!.instances?.total);
```

A `404 Instance not found` from `instances.stop` means no instance is registered on that slot and none is quarantined; a slot whose last exit was not confirmed answers `502 INSTANCE_QUARANTINED` instead. Neither `instances.stop` nor `instances.shutdown` creates an instance: on an empty slot both answer `404 Instance not found`. `instances.stop` waits a bounded time for the child to exit before it answers, and answers 200 even when that exit is not confirmed: the slot is then quarantined and answers `502 INSTANCE_QUARANTINED` until the process exits; `instances.shutdown` answers 200 as soon as shutdown starts and finishes in the background. The instance leaves routing before the reply, so `instances.get` with `start=false` answers 404 at once and does not show that the process exited. To wait for the teardown, call `instances.stop` on the same slot: it waits for the shutdown in flight to settle, then answers `404 Instance not found` (or `502 INSTANCE_QUARANTINED` when the exit was not confirmed). A later `instances.start` answers `502 INSTANCE_QUARANTINED` if the exit was not confirmed. Use `instances.stop` alone when you need the bounded wait.

## Reference

**Accessor:** `client.browser`  |  **Import:** `import * as browser from 'hoody-sdk/browser'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.browser.cookies.clear()` returns `Promise<BrowserCookiesClearResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Services** (the ones the notes and examples above call most come first):

- `client.browser.page`: act, actMany, captureScreenshot, evaluate, exportPdf, getHtml, getMarkdown, getScopedSnapshot, getSnapshot, getText, navigate, wait, saveScreenshot
- `client.browser.instances`: get, getDevtoolsUrls, launch, relaunch, restart, shutdown, start, stop
- `client.browser.cookies`: clear, list, setMany
- `client.browser.history`: clear, list, listAll, listIterator
- `client.browser.kit`: getHealth, getStats
- `client.browser.tabs`: activate, close, list, open
- `client.browser.events`: list
- `client.browser.frames`: list
- `client.browser.logs`: listConsole, listNetwork
- `client.browser.operations`: get
- `client.browser.viewport`: get, set

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section when the name is there, else in the table below: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

| Parameter | In | Description |
|---|---|---|
| `browser_id` | query | Selects the instance: SDK and CLI clients send the request to the `browser-<N>` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-<N>` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | query | Controls instance creation behavior. Default mode: instances are created automatically. Set to `false` to prevent creation. When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `tabId` | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `instanceGeneration` | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |

### `client.browser.page` (13) — Operations for interacting with browser tabs and content

#### `act` — Perform a native element action

```typescript
client.browser.page.act(data: BrowserPageActRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, operationId: string, action*: "click" | "fill" | "type" | "press" | "select" | "check" | "hover" | "scroll" | "drag", target: Target, to: Target, before: WaitCondition[], expect: { kind*: "popup" }[], dialog: DialogPolicy, value: string, delayMs: int=0, key: string, values: string[], checked: bool, button: "left" | "middle" | "right"="left", clickCount: int=1, modifiers: ("Alt" | "Control" | "Meta" | "Shift")[], deltaX: number, deltaY: number }`

- Which endpoints each action takes (checked before anything runs, 400 otherwise): click, hover, fill, type, select and check need `target`; press takes an optional `target` (without one the key goes to the focused element); scroll takes an optional `target` and, without one, needs a non-zero `deltaX` or `deltaY`; drag needs `target` and `to`.
- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted.
- `operationId` — … The same id with a different request is `409 OPERATION_CONFLICT` (`details.reason` `payload`); a repeat while the first is still running is `409 TAB_BUSY` with `details.operationId` and `details.state` `running`. …
- `before` — 1 to 8 preconditions (at most 16 leaves total, stableForMs forbidden) checked once in order with zero waiting before target resolution or dispatch. First unmet precondition fails with 409 PRECONDITION_FAILED (outcome not-started).
- `expect` — One to ten entries. Each popup requires a distinct engine-reported opening from this tab after dispatch. Claims remain active through collection.
- `delayMs` — type: delay between keys. Code points × delayMs must be smaller than timeoutMs (400).
- `key` — press: Playwright key syntax (e.g. "Enter", "Control+a", "Shift++" for the + key): one key, optionally after modifiers (Shift, Control, Alt, Meta, ControlOrMeta). An unknown key name → 400 before anything is sent, and so is an unknown modifier or a chord ending in a + separator. …
- `deltaX` — scroll: horizontal wheel distance in CSS pixels (decimals allowed; positive scrolls right). Without a `target`, `deltaX` or `deltaY` must be non-zero.
- `deltaY` — scroll: vertical wheel distance in CSS pixels (decimals allowed; positive scrolls down). Without a `target`, `deltaX` or `deltaY` must be non-zero.

**HTTP:** `POST /api/v1/browser/action`
**CLI:** `hoody browser act --action <action>`

---

#### `actMany` — Run a batch of action and wait steps on one tab

```typescript
client.browser.page.actMany(data: BrowserPageActManyRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, operationId: string, steps*: ActionStep[] }`

- `steps` — 1 to 20 steps, run in order. An empty list or more than 20 steps is `400 VALIDATION_ERROR` (`details.limit` `steps`, `details.value` the number sent, `details.max` 20).

**Body fields described under `act`:** `instanceGeneration`, `operationId`.

**HTTP:** `POST /api/v1/browser/actions`
**CLI:** `hoody browser actions run --steps <steps>`

---

#### `captureScreenshot` — Capture browser screenshot

```typescript
client.browser.page.captureScreenshot(options?: { browser_id?: string; start?: boolean; url?: string; tabId?: number; instanceGeneration?: string; format?: "png" | "jpeg" | "base64"; quality?: number; fullPage?: boolean; selector?: string; clip?: string; mask?: string; maskColor?: string; hide?: string; scale?: "device" | "css" })
```

| Parameter | In | Description |
|---|---|---|
| `url` | query | The URL to navigate to. Repeating this key IN THE QUERY STRING is a `400 VALIDATION_ERROR` (`url must not be repeated`), on GET and on POST alike: a request naming two destinations is answered rather than silently resolved to one of them. The rule is about the query string only: a JSON body property named `url` is governed by the body schema. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR` (`url must be an http, https or data URL, about:blank, or a chrome URL on Chromium; file and other local schemes are refused`), and a value that is not an absolute URL (such as `/etc/hostname`) is a `400 VALIDATION_ERROR` (`url must be an absolute URL, like https://example.com/`). Every other `about:` page is refused (Firefox's `about:reader?url=file:…` loads a local file), and `chrome:` is refused on Firefox, where it is the browser's own privileged UI. A value that is not a string is `url must be a string`. The `url` is checked before an instance is started, a tab is looked up, created or reused, or anything is navigated, and before `/pdf`'s `501 NOT_SUPPORTED`. On `/screenshot` and `/pdf` a supplied but empty `url=` is a `400 VALIDATION_ERROR` too (omit `url` to capture the current tab). The browser itself blocks local files as well (see "Local files" in the API overview). |
| `format` | query | Output format: `png` (default) and `jpeg` answer the image bytes; `base64` answers JSON with the PNG bytes base64-encoded. Any other value is a `400 VALIDATION_ERROR` naming `format`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`format must not be repeated`). |
| `quality` | query | Image quality for JPEG format (0-100); not used for `png` or `base64`. A value that is not an integer from 0 to 100 is a `400 VALIDATION_ERROR` naming `quality`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`quality must not be repeated`). |
| `fullPage` | query | Capture the entire scrollable page. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `fullPage`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`fullPage must not be repeated`). |
| `selector` | query | Capture only the first element matching this CSS selector, at its own size; the page is scrolled to bring it into view. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `>>` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`selector=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `selector`. No match is `404 ELEMENT_NOT_FOUND`, and a match that is not visible (hidden, or with no size) or that `hide` covers (itself or anything it is rendered inside: an ancestor, a slot, a shadow host) is `422 ELEMENT_NOT_VISIBLE`, both at once rather than after the capture timeout. Cannot be combined with `clip` or `fullPage=true` (`400 VALIDATION_ERROR`). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`selector must not be repeated`). |
| `clip` | query | Capture one area: `x,y,width,height` in CSS pixels from the page's top-left corner, for example `0,0,800,600`. `x` and `y` from 0 to 1000000, `width` and `height` above 0 and at most 16384; an empty `clip=` is refused too. With `fullPage=true` the area is measured on the whole page, otherwise on the viewport, and it is cut to what is there; an area entirely outside is a `400 VALIDATION_ERROR` naming `clip`, and so is a malformed value. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clip must not be repeated`). |
| `mask` | query | Paint over every element matching this CSS selector with an opaque box in `maskColor`: in the top page and its open shadow roots, not inside iframes. A selector list such as `.cookie-banner, .ad` covers several. This is the option for keeping private data out of an image. Each box covers the match's own border box (content that overflows it or is positioned outside it is not covered); a match with `display: contents` has no box, so its rendered descendants are covered instead, and one with text directly inside it is `422 ELEMENT_NOT_VISIBLE` naming `mask` (mask an element that has a box). A selector that matches nothing covers nothing and the capture still succeeds, so check it against the page first (for example with /snapshot) when the cover matters. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `>>` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`mask=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `mask`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`mask must not be repeated`). |
| `maskColor` | query | The colour of the `mask` boxes, as an opaque hex colour: `#RGB` or `#RRGGBB` (a colour with alpha, which would let the covered content show through, is refused). Default `#FF00FF` (pink). Any other value, an empty one, or `maskColor` without `mask`, is a `400 VALIDATION_ERROR` naming `maskColor`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maskColor must not be repeated`). |
| `hide` | query | Leave out every element matching this CSS selector: a style rule (`visibility: hidden; opacity: 0`, both `!important`) is added to the page, every iframe and every open shadow root for the capture only and removed after it, so matches keep their space and are not painted, children included (except a child that sets `visibility: visible` inside a `display: contents` match, which has no box of its own to fade). It is a style rule, not a cover: a declaration the page itself marks `!important` in an element's `style` attribute wins over it, and a selector that matches nothing hides nothing while the capture still succeeds. To keep private data out of an image, use `mask`. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `>>` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`hide=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `hide`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`hide must not be repeated`). |
| `scale` | query | `device` (default, also when `scale` is empty): one image pixel per device pixel, so a page with `devicePixelRatio` 2 gives an image twice its CSS size. `css`: one image pixel per CSS pixel. Any other non-empty value is a `400 VALIDATION_ERROR` naming `scale`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`scale must not be repeated`). |

**Returns:** `Promise<ApiResponse<ArrayBuffer> | BrowserPageCaptureScreenshotResponse>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/browser/screenshot`
**CLI:** `hoody browser screenshots capture`

---

#### `evaluate` — Execute JavaScript (POST)

```typescript
client.browser.page.evaluate(data: BrowserPageEvaluateRequest, options?: { browser_id?: string; start?: boolean; instanceGeneration?: string })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | Optional guard: the instance generation from /metadata (query, or a JSON body's key on POST). A mismatch is `409 INSTANCE_CHANGED` and the script does not run (also when no instance exists: `details.expected` is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |

**Body:** `{ script: string, tabId: int, scriptBase64: bool, instanceGeneration: string, timeoutMs: int=30000 }`

- `tabId` — Tab to evaluate in (from `/tabs`; tab ids start at 1). Omitted: the active tab. Unknown → `404 TAB_NOT_FOUND`, malformed → `400`.
- `instanceGeneration` — Optional guard, as the query parameter: a stale one is `409 INSTANCE_CHANGED` and the script does not run.
- `timeoutMs` — Time limit for the script, in milliseconds (1 to 30000, default 30000). … Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`).

**HTTP:** `POST /api/v1/browser/eval`
**CLI:** `hoody browser evaluate`

---

#### `exportPdf` — Export page as PDF

```typescript
client.browser.page.exportPdf(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; url?: string; format?: string; landscape?: boolean; printBackground?: boolean; margin?: string })
```

| Parameter | In | Description |
|---|---|---|
| `url` | query | Optional URL to navigate to before generating the PDF. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR` (`url must be an http, https or data URL, about:blank, or a chrome URL on Chromium; file and other local schemes are refused`), and a value that is not an absolute URL (such as `/etc/hostname`) is a `400 VALIDATION_ERROR` (`url must be an absolute URL, like https://example.com/`). Every other `about:` page is refused (Firefox's `about:reader?url=file:…` loads a local file), and `chrome:` is refused on Firefox, where it is the browser's own privileged UI. A value that is not a string is `url must be a string`. The `url` is checked before an instance is started, a tab is looked up, created or reused, or anything is navigated, and before `/pdf`'s `501 NOT_SUPPORTED`. On `/screenshot` and `/pdf` a supplied but empty `url=` is a `400 VALIDATION_ERROR` too (omit `url` to capture the current tab). The browser itself blocks local files as well (see "Local files" in the API overview). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`): the server's rule is on the key, not on the operation, so it applies here too even though this parameter is declared inline rather than shared. |
| `format` | query | Paper format: one of Letter, Legal, Tabloid, Ledger, A0, A1, A2, A3, A4, A5 or A6 (any letter case). Any other value is a `400 VALIDATION_ERROR` naming `format`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`format must not be repeated`). |
| `landscape` | query | Use landscape orientation. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `landscape`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`landscape must not be repeated`). |
| `printBackground` | query | Include background graphics. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `printBackground`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`printBackground must not be repeated`). |
| `margin` | query | Uniform margin: a non-negative number of pixels, or a number followed by `px`, `in`, `cm` or `mm` (e.g. '1cm', '0.5in'). Any other value, or a margin that leaves no printable area (twice the margin at least the paper's shorter side, such as `5in` on Letter), is a `400 VALIDATION_ERROR` naming `margin`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`margin must not be repeated`). |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/browser/pdf`
**CLI:** `hoody browser pdf export`

---

#### `getHtml` — Get page HTML

```typescript
client.browser.page.getHtml(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string })
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/browser/html`
**CLI:** `hoody browser html get`

---

#### `getMarkdown` — Get page as Markdown

```typescript
client.browser.page.getMarkdown(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; url?: string; onlyMainContent?: boolean; includeImages?: boolean; includeLinks?: boolean; frontmatter?: boolean; maxChars?: number })
```

| Parameter | In | Description |
|---|---|---|
| `url` | query | Optional URL to navigate the tab to before reading it. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR`, and so is a value that is not an absolute URL or an empty `url=` (omit `url` to read the current page). The `url` is checked before an instance is started, a tab is looked up, or anything is navigated. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`). |
| `onlyMainContent` | query | `true`: only the main content (Defuddle's extraction). `false`: the whole page body, after the same cleanup. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `onlyMainContent`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`onlyMainContent must not be repeated`). |
| `includeImages` | query | `false` removes images from the Markdown (embeds such as YouTube videos stay). `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `includeImages`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeImages must not be repeated`). |
| `includeLinks` | query | `true` adds `links`: every `http`/`https` link on the page, resolved, without fragments, published like the Markdown's links, sorted and deduplicated, at most 10 000. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `includeLinks`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeLinks must not be repeated`). |
| `frontmatter` | query | `true` puts a YAML frontmatter block (`title`, `author`, `site`, `published`, `language`, `description`, `source`; empty keys left out) on top of the Markdown. The block is not counted against `maxChars`. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `frontmatter`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`frontmatter must not be repeated`). |
| `maxChars` | query | Longest Markdown body returned, in characters. A longer one is cut at the last line break within the limit when there is one after the first character, otherwise at the limit without splitting a surrogate pair; `truncated` is then true. Any value outside 1 to 2000000 is a `400 VALIDATION_ERROR` naming `maxChars`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maxChars must not be repeated`). |

**HTTP:** `GET /api/v1/browser/markdown`
**CLI:** `hoody browser markdown get`

---

#### `getScopedSnapshot` — Capture or page a scoped accessibility snapshot

```typescript
client.browser.page.getScopedSnapshot(data?: BrowserPageGetScopedSnapshotRequest, options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number; maxChars?: number; includeValues?: boolean; mode?: "full" | "interactive"; maxDepth?: number; cursor?: string; sinceSnapshotId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema. |
| `operationTimeoutMs` | query `timeoutMs` | Budget for the whole browser operation, starting at handler entry (instance provisioning is never inside it). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code. |
| `maxChars` | query | Hard cut on a line boundary; `truncated` reports it. A truncated excerpt may not parse as standalone YAML. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maxChars must not be repeated`). |
| `includeValues` | query | Include the CONTENTS of form controls in the snapshot. Off by default: the accessibility tree serialises `input.value`, so a snapshot taken after the agent typed a password, card number or token would hand those back on every subsequent loop iteration. With the default, the value of a non-empty textbox, searchbox, spinbutton, slider or editable combobox (an input with a `<datalist>`, or `role=combobox`) renders as `<value hidden>`, whatever its label contains, and every node enclosing such a hidden value keeps its role and ref but loses its name (the browser puts a field's value into the name of a cell, row, button or link holding it; a native `<select>`'s choice does not count) (a text input or textarea given another role is treated as an editable region; a button-type input keeps its label); only a native `<select>` keeps its option names, when it holds nothing but `<option>`, `<optgroup>` and `<hr>` elements and none of them uses `aria-owns` or `aria-labelledby` or is editable (every other node in it keeps its role and ref but not its name or text), and the content of every other combobox, ARIA autocomplete popups and customizable selects with rich option content included, is hidden whole (an empty one renders with no value at all, so the caller can still tell them apart). Content inside an editable region (a `contenteditable` element, or a whole page in `designMode`) is hidden too: the region keeps its role and ref, its contents become `<value hidden>`, and its name is shown only when it is authored (`aria-label`, or `aria-labelledby` pointing at non-editable content); a whole page in `designMode` is one `<value hidden>` with no refs; text the snapshot folds from an editor into an enclosing element is hidden there too, as is the name of an element labelled (`aria-labelledby` or `<label>`) by an editor or by content holding a text field, or owning one (`aria-owns`), or named by a `<legend>`, `<caption>` or `<figcaption>` (hidden or not) holding one, shadow roots and slots included, and of an editor whose `aria-labelledby` names no visible text. If privacy checks time out or the evidence changes, text, computed names and link targets are hidden. Returned refs remain usable if the document and root are still verified. Navigation or an unverified root invalidates them. Neither fallback is retained, paged or compared. The filter guards against accidental exposure, not against a page that copies typed text into ordinary content. Set to `true` only when the values are known not to be sensitive. Omitted or empty uses the default (false); any other value than `true` or `false` is a `400 VALIDATION_ERROR`, and repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeValues must not be repeated`). |
| `mode` | query | Interactive flattens ref-bearing controls and pointer targets, preserving filtered inline text. |
| `maxDepth` | query | Zero is the first node. Applied before flattening. Omit for unlimited depth. |
| `cursor` | query | A `nextCursor` from an earlier answer, passed back verbatim: reads the next page of that capture, on the tab it came from. Not with `root`, `mode`, `maxDepth`, `sinceSnapshotId` or `includeValues=true`. |
| `sinceSnapshotId` | query | A `snapshotId` this tab returned earlier, passed back verbatim: the answer holds only the changes since that capture when it can (see CHANGES in the description). Not with `includeValues=true`. |

**Body:** `{ instanceGeneration: string|null, tabId: int, timeoutMs: int=10000, maxChars: int=30000, includeValues: bool=false, mode: "full" | "interactive"="full", maxDepth: int, cursor: string, sinceSnapshotId: string, root: Target }`

- `includeValues` — Only for non-sensitive form values. Never retained, compared or paged.
- `root` — The one element whose subtree is captured, named like any Target (a ref, a semantic or CSS target, optionally with `frameId` and `within`). Must match exactly one element. Omitted: the whole page.

**HTTP:** `POST /api/v1/browser/snapshot`
**CLI:** `hoody browser snapshot scoped`

---

#### `getSnapshot` — Accessibility snapshot of a tab with element refs

```typescript
client.browser.page.getSnapshot(options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number; maxChars?: number; includeValues?: boolean; mode?: "full" | "interactive"; maxDepth?: number; cursor?: string; sinceSnapshotId?: string })
```

**Parameters described under `getScopedSnapshot`:** `instanceGeneration`, `operationTimeoutMs`, `maxChars`, `includeValues`, `mode`, `maxDepth`, `cursor`, `sinceSnapshotId`.

**HTTP:** `GET /api/v1/browser/snapshot`
**CLI:** `hoody browser snapshot get`

---

#### `getText` — Get page text

```typescript
client.browser.page.getText(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string })
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/browser/text`
**CLI:** `hoody browser text get`

---

#### `navigate` — Navigate to URL (POST)

```typescript
client.browser.page.navigate(data: BrowserPageNavigateRequest, options?: { browser_id?: string; start?: boolean })
```

**Body:** `{ url*: string, tabId: int, waitUntil: "commit" | "domcontentloaded" | "load"="load", timeoutMs: int, instanceGeneration: string, active: bool=true, onlyIfNotExists: bool=false, ignoreGetParameters: bool=false }`

- `url` — … Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR` (`url must be an http, https or data URL, about:blank, or a chrome URL on Chromium; file and other local schemes are refused`), and a value that is not an absolute URL (such as `/etc/hostname`) is a `400 VALIDATION_ERROR` (`url must be an absolute URL, like https://example.com/`). …
- `timeoutMs` — Omitted: the navigation may take up to 30000 ms. Present: the whole budget. Either way a navigation that runs out of time is a 504 TIMEOUT (phase navigation).
- `active` — Whether the tab becomes the active one. … ANY other value (`0`, `1`, `"yes"`, `"on"`, `""`, `null`, or an array) is rejected with `400 VALIDATION_ERROR` (`details.field` names the property) before a tab is created or reused; it is never coerced. …
- `onlyIfNotExists` — Reuse an existing tab already on this URL instead of opening a new one. Same value rule as `active`: send a JSON boolean (the strings `"true"`/`"false"` are tolerated because one parser reads both the query and the body spelling); anything else is `400 VALIDATION_ERROR`, never coerced.
- `ignoreGetParameters` — Compare URLs for `onlyIfNotExists` with the query string stripped. Same value rule as `active`: send a JSON boolean (the strings `"true"`/`"false"` are tolerated because one parser reads both the query and the body spelling); anything else is `400 VALIDATION_ERROR`, never coerced.

**HTTP:** `POST /api/v1/browser/browse`
**CLI:** `hoody browser navigate --url <url>`

---

#### `wait` — Wait for a condition in a tab

```typescript
client.browser.page.wait(data: BrowserPageWaitRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, condition*: WaitCondition }`

- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted.

**HTTP:** `POST /api/v1/browser/wait`
**CLI:** `hoody browser wait --condition-kind <condition-kind>`

---

#### `saveScreenshot` — Capture a browser screenshot and save it to the computer filesystem.

```typescript
client.browser.page.saveScreenshot(path?: string, options?: Omit<SaveScreenshotOptions, 'source' | 'path'>)
```

**Returns:** `Promise<SaveScreenshotResult>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.browser.instances` (8) — Operations for creating and managing browser instances

**Shared parameters of `client.browser.instances`:**

| Parameter | In | Description |
|---|---|---|
| `expectedGeneration` | query | Act only on the instance you last saw: the `instanceGeneration` from `/metadata` or `/start`. When another instance runs at the address (it was restarted or replaced), or none does, the answer is `409 INSTANCE_CHANGED` with `details.expected` set to the current generation (or `null`), and nothing is stopped, started or changed. An empty value, a repeated query key (whatever a JSON body sends), a JSON `null` or a value that is not a string is `400 VALIDATION_ERROR`. |

#### `get` — Get instance metadata

```typescript
client.browser.instances.get(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string })
```

**HTTP:** `GET /api/v1/browser/metadata`
**CLI:** `hoody browser get`

---

#### `getDevtoolsUrls` — Get DevTools URLs

```typescript
client.browser.instances.getDevtoolsUrls(options?: { browser_id?: string; start?: boolean })
```

**HTTP:** `GET /api/v1/browser/devtools-url`
**CLI:** `hoody browser devtoolsurls get`

---

#### `launch` — Create or retrieve browser instance (options in a JSON body)

```typescript
client.browser.instances.launch(data?: BrowserInstancesLaunchRequest, options?: { browser_id?: string })
```

**Body:** `{ chromiumVersion: string, fingerprintId: string, useRemoteDebuggingPort: bool, remoteDebuggingPort: int, remoteDebuggingAddress: string, extensions: string[], extensionsDir: string, extensionsStoreIds: string[], proxyServer: string, proxyUsername: string, proxyPassword: string, proxyBypass: string, enableQuic: bool, enableDnsOverHttps: bool, dnsOverHttpsUrl: string, display: int | string, showBrowser: bool, sessionName: string, timezoneId: string, locale: string, userAgent: string, viewport: { width: int, height: int, deviceScaleFactor: number, screenWidth: int, screenHeight: int }|null, noViewport: bool, geolocation: { latitude: number, longitude: number, accuracy: number }, launchArguments: string[], browser: "chromium" | "firefox", firefoxVersion: string, firefoxExecutablePath: string, showDevtools: bool, userProfile: object, isMobile: bool, hasTouch: bool, colorScheme: "light" | "dark" | "no-preference", reducedMotion: "reduce" | "no-preference", forcedColors: "active" | "none", permissions: string[], webrtcPolicy: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp", expectedGeneration: string, stealth: bool, iframe: bool, iframe_url: string, maximize_new_windows: bool, extraHTTPHeaders: { [key: string]: string } }`

**HTTP:** `POST /api/v1/browser/start`
**CLI:** `hoody browser launch`

---

#### `relaunch` — Restart browser instance (options in a JSON body)

```typescript
client.browser.instances.relaunch(data?: BrowserInstancesRelaunchRequest, options?: { browser_id?: string; start?: boolean })
```

**Body:** `{ start: bool, chromiumVersion: string, fingerprintId: string, useRemoteDebuggingPort: bool, remoteDebuggingPort: int, remoteDebuggingAddress: string, extensions: string[], extensionsDir: string, extensionsStoreIds: string[], proxyServer: string, proxyUsername: string, proxyPassword: string, proxyBypass: string, enableQuic: bool, enableDnsOverHttps: bool, dnsOverHttpsUrl: string, display: int | string, showBrowser: bool, sessionName: string, timezoneId: string, locale: string, userAgent: string, viewport: { width: int, height: int, deviceScaleFactor: number, screenWidth: int, screenHeight: int }|null, noViewport: bool, geolocation: { latitude: number, longitude: number, accuracy: number }, launchArguments: string[], browser: "chromium" | "firefox", firefoxVersion: string, firefoxExecutablePath: string, showDevtools: bool, userProfile: object, isMobile: bool, hasTouch: bool, colorScheme: "light" | "dark" | "no-preference", reducedMotion: "reduce" | "no-preference", forcedColors: "active" | "none", permissions: string[], webrtcPolicy: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp", expectedGeneration: string, unset: string[], stealth: bool, iframe: bool, iframe_url: string, maximize_new_windows: bool, extraHTTPHeaders: { [key: string]: string } }`

**HTTP:** `POST /api/v1/browser/restart`
**CLI:** `hoody browser relaunch`

---

#### `restart` — Restart browser instance

```typescript
client.browser.instances.restart(options?: { browser_id?: string; start?: boolean; chromiumVersion?: string; fingerprintId?: string; useRemoteDebuggingPort?: boolean; remoteDebuggingPort?: number; remoteDebuggingAddress?: string; extensions?: string; extensionsDir?: string; extensionsStoreIds?: string; proxyServer?: string; proxyUsername?: string; proxyPassword?: string; proxyBypass?: string; enableQuic?: boolean; enableDnsOverHttps?: boolean; dnsOverHttpsUrl?: string; display?: number | string; showBrowser?: boolean; sessionName?: string; timezoneId?: string; locale?: string; userAgent?: string; viewport?: string; noViewport?: boolean; geolocation?: string; launchArguments?: string[]; browser?: "chromium" | "firefox"; firefoxVersion?: string; firefoxExecutablePath?: string; showDevtools?: boolean; userProfile?: Record<string, unknown>; isMobile?: boolean; hasTouch?: boolean; colorScheme?: "light" | "dark" | "no-preference"; reducedMotion?: "reduce" | "no-preference"; forcedColors?: "active" | "none"; permissions?: string[]; webrtcPolicy?: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp"; expectedGeneration?: string; unset?: string; stealth?: boolean; iframe?: boolean; iframe_url?: string; maximize_new_windows?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `chromiumVersion` | query | Chromium/Chrome version selection for the instance. This option applies only when `browser=chromium`. Supported formats: Full version: `136.0.7103.113`; Major version: `136` (mapped to a known stable patch for the current OS); Channel tag: `stable`, `beta`, `dev`, `canary` Any other value is a `400 VALIDATION_ERROR` naming `chromiumVersion`. A full version that no download source has is a `400 VALIDATION_ERROR` too, answered once the download is refused. A major version with no known build is treated as if omitted. Omitted, the server uses the Chrome major of a `userAgent` you pass, and otherwise the Chrome build supplied with the computer: the stable build from its last successful update, so it starts without a download. It may lag the newest stable, and `browserFullVersion` in the metadata reports the version that started. If the computer has no supplied build, the server resolves the current `stable` build. Pass `stable` (or a version) to resolve it when the instance starts; a build the computer does not have is downloaded on first use. The request **blocks** until the requested browser build is available on the server. |
| `fingerprintId` | query | Base fingerprint profile id. The server uses the `context` and `launch` defaults of the configured fingerprint profile with this id, then applies any request overrides over them (top-level options and `userProfile` values both win over the profile). An unknown id starts with an empty profile. The id is 1-64 letters, digits, `-` or `_`; any other value is `400 VALIDATION_ERROR`. |
| `useRemoteDebuggingPort` | query | If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. When omitted, the instance keeps its setting. |
| `remoteDebuggingPort` | query | Ignored. The kit always assigns the DevTools port itself (a caller-supplied value is never honoured, for isolation); read the assigned URLs from `/devtools-url` or the instance metadata. Kept only so older clients do not fail validation. |
| `remoteDebuggingAddress` | query | Interface address the DevTools port binds to: a host name or IPv4 address (`400 VALIDATION_ERROR` naming `remoteDebuggingAddress` otherwise). Empty means not set. Connect through the URLs `/devtools-url` returns. |
| `extensions` | query | Comma-separated list (or JSON array string) of absolute extension directory paths to load. A path that contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile. |
| `extensionsDir` | query | Directory containing extension subfolders to load (each subfolder is treated as an extension). A subfolder whose name contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile. |
| `extensionsStoreIds` | query | Chrome Web Store extension IDs to download and load (Chromium only). Requires `showBrowser=true` and works only with `browser=chromium`. Each ID is 32 letters from `a` to `p`; anything else, or an ID the store does not offer, is a `400 VALIDATION_ERROR`. Downloads of the same extension are serialized across instances; an instance that waits more than 5 minutes for another instance's download fails with a "try again later" error. |
| `proxyServer` | query | Proxy server URL (http, https, socks4, socks5, socks5h) with a host (on Firefox a SOCKS URL with its port); anything else, or credentials in the URL itself (`user:pass@`, send them as `proxyUsername` and `proxyPassword`), is `400 VALIDATION_ERROR` |
| `proxyUsername` | query | Proxy username (if required). Only with an `http://` or `https://` `proxyServer`: the browser cannot authenticate to a SOCKS proxy, so `proxyUsername` or `proxyPassword` with a `socks://`, `socks4://`, `socks5://` or `socks5h://` proxy is a `400 VALIDATION_ERROR`. |
| `proxyPassword` | query | Proxy password (if required) |
| `proxyBypass` | query | Comma-separated list of hosts that should bypass the proxy. A NUL character is `400 VALIDATION_ERROR`. |
| `enableQuic` | query | Enable QUIC/HTTP3 transport (`false` blocks QUIC). When omitted, the instance keeps its setting. |
| `enableDnsOverHttps` | query | Enable DNS-over-HTTPS for browser DNS resolution. When omitted, the instance keeps its setting. |
| `dnsOverHttpsUrl` | query | DoH resolver URL (HTTPS only, without a user name or password). When omitted, the instance keeps its setting. |
| `display` | query | X display number or identifier for headful mode. Required when `showBrowser=true` and no `DISPLAY` environment variable is set on the server. The number must be from 1 to 65535 (`400 VALIDATION_ERROR` otherwise). |
| `showBrowser` | query | Whether to run the browser headful (visible). When omitted, the instance keeps its setting. |
| `sessionName` | query | Custom session name for identifying this browser instance |
| `timezoneId` | query | IANA timezone identifier for browser geolocation. Matched in any letter case and passed to the browser in its canonical spelling (`europe/paris` becomes `Europe/Paris`). |
| `locale` | query | BCP 47 language tag for browser locale |
| `userAgent` | query | User agent string to apply to the browser context. |
| `viewport` | query | Viewport configuration as JSON string. Example: {"width":1920,"height":1080,"deviceScaleFactor":1} Pass `null` to disable fixed-viewport emulation entirely: the page then follows the real browser window size (responsive; most useful in headful mode). |
| `noViewport` | query | Set to `true` to disable fixed-viewport emulation (alias for `viewport=null`). The page then resizes with the browser window instead of being pinned to an emulated resolution. Cannot be combined with a fixed `viewport` object. On a restart, `false` turns off a `noViewport=true` the instance was started with, and the default viewport comes back. When omitted, the instance keeps its setting. |
| `geolocation` | query | Geolocation configuration as JSON string. Example: {"latitude":40.7128,"longitude":-74.0060,"accuracy":100} Anything other than a JSON object (`null`, an array, a number) is a `400 VALIDATION_ERROR`, and so is an object without both `latitude` and `longitude` or with a negative `accuracy` (meters). |
| `launchArguments` | query | Additional Chromium/Firefox command-line arguments. Pass the query key repeatedly (`launchArguments=--a&launchArguments=--b`) or a single JSON array string (`launchArguments=["--a","--b"]`); every value is kept. Entries must be strings without a NUL character (400 otherwise). On Chromium, every entry must be a switch (`--name` or `--name=value`) that does not open a page: a positional URL or path and `--app` are refused, because a startup page loads before the browser's local-file block is in place. A kit started with local-file access enabled accepts `--app`. On every engine an entry that is not a switch is refused, and so are `--user-data-dir` and `--remote-debugging-pipe` on Chromium and `-profile` and `-juggler` on Firefox, which the kit manages itself (`400 VALIDATION_ERROR`). Chromium switches that name a program, library or file for the browser to run, load or write are refused whatever the kit's settings (`400 VALIDATION_ERROR`): every `--*-cmd-prefix` and `--*-launcher`, `--browser-subprocess-path`, `--load-extension` and `--disable-extensions-except` (use `extensions`), `--register-pepper-plugins`, `--ppapi-flash-path`, `--log-file`, `--log-net-log`, `--trace-startup-file`, `--crash-dumps-dir`, `--trace-to-file`, `--trace-to-file-name`, `--disk-cache-dir`, `--ssl-key-log-file`, `--trace-config-file`, `--screenshot`, `--print-to-pdf`, `--custom-devtools-frontend`, `--export-uma-logs-to-file`, `--export-ukm-logs-to-file`, `--dump-browser-histograms`, `--enable-tracing-output`, `--local-sync-backend-dir`, and a `--js-flags` that passes V8 a flag that writes files (`--logfile`, `--log` and `--log-*`, `--prof*`, `--perf-*`, `--trace-turbo*`, `--redirect-code-traces*`, `--ll-prof`, `--gc-fake-mmap`, any `--*-file`, `--*-file-name`, `--*-filename`, `--*-path` or `--*-dir`); other V8 flags such as `--expose-gc` are accepted. On Firefox, flags that open a remote-control listener are refused the same way: `-marionette`, `--remote-debugging-port`, `--remote-allow-*`, `--start-debugger-server`, `--jsdebugger`, `--wait-for-jsdebugger` (one or two dashes, any case). |
| `browser` | query | Browser engine (`chromium` or `firefox`). The raw HTTP query also accepts `chrome` as an alias of `chromium`; the SDK and the CLI accept only `chromium` and `firefox`. Fixed for the life of the instance: when omitted, the instance keeps its engine. |
| `firefoxVersion` | query | Firefox version label (informational only). Playwright-managed Firefox builds are used by default. If omitted, a Playwright Firefox build is downloaded on demand. A value that is not a label (letters, digits, `.`, `-` or `_`, at most 64 characters) is ignored. |
| `firefoxExecutablePath` | query | Absolute path to a Firefox executable already on the computer (overrides download). It must be a file the browser's user may execute, and its real path (links resolved) must be a Firefox executable in a location this browser service accepts, such as its own Firefox folder. Anything else is `400 VALIDATION_ERROR`. It must also be the Firefox build this browser service downloads itself: another build is not refused, but it may fail to start, or start with requests on its tabs failing. |
| `showDevtools` | query | Whether to open DevTools for every tab on launch (headful Chromium only). When omitted, the instance keeps its setting. |
| `userProfile` | query | Optional user profile object (JSON string): `locale`, `timezoneId`, `userAgentString`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `deviceProfile.viewport`, `deviceProfile.isMobile` and `deviceProfile.hasTouch`. Precedence for each field: the top-level request option (`locale`, `timezoneId`, `userAgent`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `viewport`, `isMobile`, `hasTouch`) > `userProfile` > the fingerprint profile (`fingerprintId`, `default` when omitted) > the engine default. A value set here always replaces the fingerprint profile's value. `geolocation` and `deviceProfile.viewport` must be objects and get the same checks as the top-level `geolocation` and `viewport`; `deviceProfile.isMobile` and `deviceProfile.hasTouch` must be booleans, and the three media features take the top-level values; a bad value is a `400 VALIDATION_ERROR` naming the field. `deviceProfile.isMobile: true` with Firefox is refused as `isMobile=true` is. An empty value (`null`, `false`, `0`, `""`) is treated as not set; any other value that is not an object is `400 VALIDATION_ERROR`. |
| `isMobile` | query | Emulate a mobile device: the page's `<meta name="viewport">` is honoured and touch events are enabled, as on a phone. `true` or `false` (also `1`/`0`, `yes`/`no`, `on`/`off`; a bare `?isMobile` is `true`); any other value is `400 VALIDATION_ERROR`. Chromium only: `isMobile=true` with `browser=firefox` is `400 VALIDATION_ERROR`, answered before anything starts. Needs a fixed viewport: `isMobile=true` (or `userProfile.deviceProfile.isMobile`) with `noViewport=true` or `viewport=null`, or with no viewport of the caller's own on a fingerprint profile whose `context.viewport` is null, is `400 VALIDATION_ERROR`. Combine it with `viewport` (and its `deviceScaleFactor`), `userAgent` and `hasTouch` for a consistent phone profile. Overrides `userProfile.deviceProfile.isMobile` and a fingerprint profile's `context.isMobile`. |
| `hasTouch` | query | Emulate a touch screen: touch events on both engines, and `navigator.maxTouchPoints` above 0 on Chromium (Firefox leaves it at 0). Same value forms as `isMobile`; any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.deviceProfile.hasTouch` and a fingerprint profile's `context.hasTouch`. |
| `colorScheme` | query | The `prefers-color-scheme` media feature pages see: `light`, `dark` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.colorScheme` and a fingerprint profile's `context.colorScheme`; omitted everywhere, the engine's default (`light`). |
| `reducedMotion` | query | The `prefers-reduced-motion` media feature pages see: `reduce` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.reducedMotion` and a fingerprint profile's `context.reducedMotion`. |
| `forcedColors` | query | The `forced-colors` media feature pages see: `active` or `none`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.forcedColors` and a fingerprint profile's `context.forcedColors`. |
| `permissions` | query | Browser permissions granted to every site from the start, so pages never show the prompt: a comma-separated list, a JSON array string, or the query key repeated. Chromium: `geolocation`, `midi`, `midi-sysex`, `notifications`, `camera`, `microphone`, `background-sync`, `ambient-light-sensor`, `accelerometer`, `gyroscope`, `magnetometer`, `clipboard-read`, `clipboard-write`, `payment-handler`, `storage-access`, `local-fonts`, `local-network-access`, `screen-wake-lock`. Firefox: `geolocation`, `persistent-storage`, `push`, `notifications`, `screen-wake-lock`, `local-network-access`. Any other name, or a name the engine does not grant, is `400 VALIDATION_ERROR` (at most 32 names). The list replaces a fingerprint profile's `context.permissions`; an empty list grants none. A `geolocation` in effect always adds the `geolocation` permission. |
| `webrtcPolicy` | query | Which network addresses WebRTC may use, so a page cannot read the computer's local or real address through it: `default` (the browser's own behaviour), `default_public_and_private_interfaces` (only the default route's interfaces), `default_public_interface_only` (only the default route's public address; no local addresses), `disable_non_proxied_udp` (no UDP that does not go through the proxy; WebRTC then needs a proxy to connect). Any other value is `400 VALIDATION_ERROR`. Chromium gets the `--force-webrtc-ip-handling-policy` switch, added to your `launchArguments` (a `--force-webrtc-ip-handling-policy` entry of your own next to `webrtcPolicy` is `400 VALIDATION_ERROR`; one from a fingerprint profile is replaced). Firefox gets the closest `media.peerconnection.ice.*` preferences (`default_address_only`, `no_host`, `proxy_only_if_behind_proxy`, `proxy_only`). Omitted, nothing is changed. |
| `unset` | query | Launch options to clear on this restart instead of inheriting them: a comma-separated list of option names (`unset=proxyServer,userAgent`; in a JSON body, an array of names). A cleared option takes the value it has when never set (the fingerprint profile's, else the default a fresh `/start` sends: `unset=stealth` is stealth again). Every launch option can be cleared, by its name or an alias (`noViewport` clears `viewport`, `quic` and `disableQuic` clear `enableQuic`, `doh` and `disableDnsOverHttps` clear `enableDnsOverHttps`, `dohUrl` clears `dnsOverHttpsUrl`). Clearing any Chrome version spelling (`chromiumVersion`, `chromeVersion`, `chromiumChannel`, `chromiumBuildId`) clears all four, and clearing `proxyServer` also clears `proxyUsername`, `proxyPassword` and `proxyBypass`. A name that is not a launch option (routing keys such as `browser_host`, `browser_port`, request controls such as `start`), an option this request also sets, or a JSON `null`, is `400 VALIDATION_ERROR` before anything stops. The cleared options are removed before the merge, and the merged result gets the usual checks before the running instance is stopped. Only on `/restart` (on `/start` it is `400 VALIDATION_ERROR`). |
| `stealth` | query | Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. When omitted, the instance keeps its setting. Bare `?stealth` is treated as `true`. |
| `iframe` | query | The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. When omitted, the instance keeps its setting. |
| `iframe_url` | query | Explicit URL for the display iframe. |
| `maximize_new_windows` | query | Control the `maximize_new_windows` flag stamped onto the generated display URL (always explicit `true`/`false`); when true the hoody-display client opens new top-level app windows maximized. When omitted, the instance keeps its setting. |

**HTTP:** `GET /api/v1/browser/restart`
**CLI:** `hoody browser restart`

---

#### `shutdown` — Shutdown browser instance

```typescript
client.browser.instances.shutdown(options?: { browser_id?: string })
```

**HTTP:** `GET /api/v1/browser/shutdown`
**CLI:** `hoody browser shutdown`

---

#### `start` — Create or retrieve browser instance

```typescript
client.browser.instances.start(options?: { browser_id?: string; chromiumVersion?: string; fingerprintId?: string; useRemoteDebuggingPort?: boolean; remoteDebuggingPort?: number; remoteDebuggingAddress?: string; extensions?: string; extensionsDir?: string; extensionsStoreIds?: string; proxyServer?: string; proxyUsername?: string; proxyPassword?: string; proxyBypass?: string; enableQuic?: boolean; enableDnsOverHttps?: boolean; dnsOverHttpsUrl?: string; display?: number | string; showBrowser?: boolean; sessionName?: string; timezoneId?: string; locale?: string; userAgent?: string; viewport?: string; noViewport?: boolean; geolocation?: string; launchArguments?: string[]; browser?: "chromium" | "firefox"; firefoxVersion?: string; firefoxExecutablePath?: string; showDevtools?: boolean; userProfile?: Record<string, unknown>; isMobile?: boolean; hasTouch?: boolean; colorScheme?: "light" | "dark" | "no-preference"; reducedMotion?: "reduce" | "no-preference"; forcedColors?: "active" | "none"; permissions?: string[]; webrtcPolicy?: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp"; expectedGeneration?: string; stealth?: boolean; iframe?: boolean; iframe_url?: string; maximize_new_windows?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `useRemoteDebuggingPort` | query | If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. |
| `extensionsStoreIds` | query | Comma-separated list (or JSON array string) of Chrome Web Store extension IDs to download and load. Requires `showBrowser=true` and works only with `browser=chromium`. Each ID is 32 letters from `a` to `p`; anything else, or an ID the store does not offer, is a `400 VALIDATION_ERROR`. Downloads of the same extension are serialized across instances; an instance that waits more than 5 minutes for another instance's download fails with a "try again later" error. |
| `proxyServer` | query | Proxy server for browser traffic: an `http://`, `https://`, `socks4://`, `socks5://` or `socks5h://` URL with a host, or `socks://` on Chromium only; anything else is `400 VALIDATION_ERROR`. On Firefox a SOCKS URL needs its port (Firefox has no default SOCKS port). `socks5h://` is passed to the browser as `socks5://`, which resolves hostnames through the proxy too. Credentials in the URL itself (`user:pass@`) are `400 VALIDATION_ERROR`: send them as `proxyUsername` and `proxyPassword`. It replaces a proxy set in the fingerprint profile. Example: `socks5://127.0.0.1:9050` |
| `enableQuic` | query | Enable QUIC/HTTP3 transport. Defaults to `false` (QUIC blocked). Use `enableQuic=true` to re-enable QUIC. |
| `enableDnsOverHttps` | query | Enable DNS-over-HTTPS for browser DNS resolution. Defaults to `true`. |
| `dnsOverHttpsUrl` | query | DoH resolver URL (HTTPS only, without a user name or password: `400 VALIDATION_ERROR`). On Chromium it is a browser command-line switch: do not put a secret in it. Defaults to Cloudflare: `https://cloudflare-dns.com/dns-query`. |
| `showBrowser` | query | Whether to run the browser headful (visible). Defaults to `true`. |
| `noViewport` | query | Set to `true` to disable fixed-viewport emulation (alias for `viewport=null`). The page then resizes with the browser window instead of being pinned to an emulated resolution. Cannot be combined with a fixed `viewport` object. |
| `browser` | query | Browser engine to use (`chromium` or `firefox`). The raw HTTP query also accepts `chrome` as an alias of `chromium`; the SDK and the CLI accept only `chromium` and `firefox`. Fixed for the life of the instance. |
| `showDevtools` | query | Whether to open DevTools for every tab on launch (headful Chromium only) |
| `stealth` | query | Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. Defaults to `true`. Bare `?stealth` is treated as `true`. |
| `iframe` | query | The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. |
| `iframe_url` | query | Explicit URL for the display iframe. If not provided, the URL is auto-detected from the Host header subdomain pattern. |
| `maximize_new_windows` | query | Control the `maximize_new_windows` flag stamped onto generated display URLs (iframe pages, status pages, `iframe_url` metadata). The flag is always explicit (`true` or `false`); when true the hoody-display client opens new top-level app windows maximized. Enabled by default; set to `false` to keep the display client's centered default-size placement (the explicit `false` also overrides a display-side `default-settings.txt` enable). Explicit `iframe_url` values are never modified. |

**Parameters described under `restart`:** `chromiumVersion`, `fingerprintId`, `remoteDebuggingPort`, `remoteDebuggingAddress`, `extensions`, `extensionsDir`, `proxyUsername`, `proxyPassword`, `proxyBypass`, `display`, `sessionName`, `timezoneId`, `locale`, `userAgent`, `viewport`, `geolocation`, `launchArguments`, `firefoxVersion`, `firefoxExecutablePath`, `userProfile`, `isMobile`, `hasTouch`, `colorScheme`, `reducedMotion`, `forcedColors`, `permissions`, `webrtcPolicy`.

**HTTP:** `GET /api/v1/browser/start`
**CLI:** `hoody browser start`

---

#### `stop` — Stop browser instance

```typescript
client.browser.instances.stop(options?: { browser_id?: string; expectedGeneration?: string })
```

**HTTP:** `GET /api/v1/browser/stop`
**CLI:** `hoody browser stop`

---

### `client.browser.cookies` (3) — Cookie management

#### `clear` — Clear all cookies

```typescript
client.browser.cookies.clear(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | Optional guard: the instance generation from /metadata (query or JSON body). A mismatch is `409 INSTANCE_CHANGED` and no cookie is removed (also when no instance exists: `details.expected` is null), so a clear meant for an instance that was since replaced does not sign its replacement out. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |

**HTTP:** `DELETE /api/v1/browser/cookies`
**CLI:** `hoody browser cookies clear`

---

#### `list` — Get cookies

```typescript
client.browser.cookies.list(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; url?: string })
```

| Parameter | In | Description |
|---|---|---|
| `url` | query | Filter cookies by URL: only the cookies a browser would send to it (host-only cookies match their exact host, a path matches at a `/` boundary; a `wss` URL gets what the `https` URL gets, Secure cookies included, and `ws` what `http` gets). An empty or relative value, or a scheme other than `http`, `https`, `ws` and `wss`, is a `400 VALIDATION_ERROR`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`): the server's rule is on the key, not on the operation, so it applies here too even though this parameter is declared inline rather than shared. |

**HTTP:** `GET /api/v1/browser/cookies`
**CLI:** `hoody browser cookies list`

---

#### `setMany` — Set cookies

```typescript
client.browser.cookies.setMany(data: BrowserCookiesSetManyRequest, options?: { browser_id?: string; start?: boolean; instanceGeneration?: string })
```

**Body:** `{ cookies*: { name*: string, value*: string, url: string, domain: string, path: string, expires: number, httpOnly: bool, secure: bool, sameSite: "Strict" | "Lax" | "None", partitionKey: string, _crHasCrossSiteAncestor: bool }[], instanceGeneration: string|null }`

- `instanceGeneration` — Optional generation from /metadata or /start. The body overrides the query. An empty string is 400 VALIDATION_ERROR. A JSON null means no guard. A mismatch is 409 INSTANCE_CHANGED and no cookies are set.

**HTTP:** `POST /api/v1/browser/cookies`
**CLI:** `hoody browser cookies batch set --cookies <cookies>`

---

### `client.browser.history` (4) — Browsing history

#### `clear` — Delete browsing history

```typescript
client.browser.history.clear(data?: BrowserHistoryClearRequest, options?: { before?: string; browser_id?: string })
```

| Parameter | In | Description |
|---|---|---|
| `before` | query | Delete entries before this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up. |
| `browser_id` | query | Delete entries for specific browser ID only: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p<port>` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). |

**Body:** `{ before: string, browser_id: string | int }`

**HTTP:** `DELETE /api/v1/browser/history`
**CLI:** `hoody browser history clear`

---

#### `list` — Query browsing history

```typescript
client.browser.history.list(options?: { since?: string; domain?: string; browser_id?: string; limit?: number; offset?: number })
```

| Parameter | In | Description |
|---|---|---|
| `since` | query | Return entries at or after this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up. |
| `domain` | query | Filter by domain (exact match) |
| `browser_id` | query | Filter by browser ID: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p<port>` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). |
| `limit` | query | Maximum entries to return (1-500, a whole number) |
| `offset` | query | Number of entries to skip for pagination (a whole number) |

**HTTP:** `GET /api/v1/browser/history`
**CLI:** `hoody browser history list`

---

#### `listAll` — Query browsing history (collect all pages)

```typescript
client.browser.history.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<BrowserHistoryListResponse>[]>` — every item of `data.entries`, pages collected from the offset you pass, 0 by default (`list()` fetches one page). Each item is `NavigationRecord`. `listIterator()` streams the same items instead of collecting them.  |  **HTTP:** `GET /api/v1/browser/history`
**CLI:** `hoody browser history list`

---

#### `listIterator` — Query browsing history (async iterator)

```typescript
client.browser.history.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<BrowserHistoryListResponse>, void, unknown>` — one item of `data.entries` per step, the next page fetched on demand from the offset you pass, 0 by default (`list()` fetches one page). Each item is `NavigationRecord`.  |  **HTTP:** `GET /api/v1/browser/history`
**CLI:** `hoody browser history list`

---

### `client.browser.kit` (2) — Server monitoring and health check operations

#### `getHealth` — Health check

```typescript
client.browser.kit.getHealth()
```

**HTTP:** `GET /api/v1/browser/health`
**CLI:** `hoody browser health`

---

#### `getStats` — Server metrics

```typescript
client.browser.kit.getStats()
```

**HTTP:** `GET /api/v1/browser/metrics`
**CLI:** `hoody browser stats`

---

### `client.browser.tabs` (4) — Browser tab lifecycle

#### `activate` — Make a tab the active one

```typescript
client.browser.tabs.activate(data: BrowserTabsActivateRequest, options?: { browser_id?: string; start?: boolean })
```

**Body:** `{ tabId*: int, instanceGeneration: string }`

- Other keys are refused (`400 VALIDATION_ERROR`, `Unsupported body keys: …`).
- `instanceGeneration` — A mismatch is `409 INSTANCE_CHANGED`.

**HTTP:** `POST /api/v1/browser/tab/activate`
**CLI:** `hoody browser tabs activate --tab-id <tab-id>`

---

#### `close` — Close a browser tab

```typescript
client.browser.tabs.close(data?: BrowserTabsCloseRequest, options?: { browser_id?: string; start?: boolean })
```

**Body:** `{ tabId: int, instanceGeneration: string }`

- `instanceGeneration` — … Tab ids start again at 1 in every new instance, so a close meant for an instance that was since replaced would close a tab of its replacement: a mismatch is `409 INSTANCE_CHANGED` and nothing is closed (also when no instance exists: `details.expected` is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). …

**HTTP:** `POST /api/v1/browser/tab/close`
**CLI:** `hoody browser tabs close`

---

#### `list` — List browser tabs

```typescript
client.browser.tabs.list(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string })
```

**HTTP:** `GET /api/v1/browser/tabs`
**CLI:** `hoody browser tabs list`

---

#### `open` — Open a new tab

```typescript
client.browser.tabs.open(data?: BrowserTabsOpenRequest, options?: { browser_id?: string; start?: boolean })
```

**Body:** `{ url: string, active: bool=true, waitUntil: "commit" | "domcontentloaded" | "load", timeoutMs: int, instanceGeneration: string }`

- Other keys are refused (`400 VALIDATION_ERROR`, `Unsupported body keys: …`).
- `instanceGeneration` — As on `/browse`: a mismatch is `409 INSTANCE_CHANGED`.

**HTTP:** `POST /api/v1/browser/tab/new`
**CLI:** `hoody browser tabs open`

---

### `client.browser.events` (1) — Browser events of a tab

#### `list` — Read or wait for browser events

```typescript
client.browser.events.list(options?: { browser_id?: string; instanceGeneration?: string; after?: string; tabId?: number; type?: "tab.opened" | "tab.closed" | "tab.crashed" | "tab.navigated" | "dialog.dismissed" | "network.request" | "network.response" | "network.finished" | "network.failed" | "action.settled"; limit?: number; operationTimeoutMs?: number; waitMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | The `instanceGeneration` from /metadata or /start. When given, the read runs only on that instance (`409 INSTANCE_CHANGED` otherwise), in addition to the check of `after`. An empty value is `400 VALIDATION_ERROR`. |
| `after` | query | Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance. |
| `tabId` | query | Return only events of this tab. Tab ids start at 1. A closed tab's events stay readable while they are kept; 0 or an id that never existed returns no events. Empty means every tab. |
| `type` | query | Return only events of this type. |
| `limit` | query | The most events to return. `0` returns none and answers at once, with the current position in `nextCursor` and `dropped` up to it. |
| `operationTimeoutMs` | query `timeoutMs` | Time limit for the whole read, in milliseconds. |
| `waitMs` | query | How long to wait for a matching event when there is none yet, in milliseconds. `0` answers at once. At most `timeoutMs`. With no match in time the answer is a `200` with no events. |

**HTTP:** `GET /api/v1/browser/events`
**CLI:** `hoody browser events list`

---

### `client.browser.frames` (1) — Live frames of a tab

#### `list` — List live frames of a tab with stable frame IDs

```typescript
client.browser.frames.list(options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema. |
| `operationTimeoutMs` | query `timeoutMs` | Budget for the whole browser operation, starting at handler entry (instance provisioning is never inside it). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code. |

**HTTP:** `GET /api/v1/browser/frames`
**CLI:** `hoody browser frames list`

---

### `client.browser.logs` (2) — Console and network logs

#### `listConsole` — Get console logs

```typescript
client.browser.logs.listConsole(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; type?: string; since?: string; clear?: boolean; after?: string; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | Optional guard: the instance generation from /metadata. A mismatch is `409 INSTANCE_CHANGED` and nothing is read or cleared (also when no instance exists: `details.expected` is null), so a `clear=true` meant for an instance that was since replaced does not empty its replacement's buffer. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |
| `type` | query | Filter by message type (log, error, warning, info, etc.). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`type must not be repeated`). |
| `since` | query | Only return entries at or after this time: an ISO 8601 date or date-time, like `2026-10-05T12:00:00Z`. Omitted or empty means no time filter. Any other value (an epoch number, a word like `yesterday`) is a `400 VALIDATION_ERROR` naming `since`, never an unfiltered list. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`since must not be repeated`). |
| `clear` | query | Clear the buffer after reading. `true` clears it; `false`, an empty value or omitting it leaves it. Any other value is a `400 VALIDATION_ERROR` naming `clear`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clear must not be repeated`). With a limit, clear only through nextCursor. Without a limit, clear all rows including staged observations. The returned page precedes clearing. |
| `after` | query | Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance. |
| `limit` | query | Limit matching rows. Empty means the default. |

**HTTP:** `GET /api/v1/browser/console`
**CLI:** `hoody browser logs console list`

---

#### `listNetwork` — Get network logs

```typescript
client.browser.logs.listNetwork(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; since?: string; clear?: boolean; after?: string; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `clear` | query | Clear the buffer after reading. `true` clears it; `false`, an empty value or omitting it leaves it. Any other value is a `400 VALIDATION_ERROR` naming `clear`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clear must not be repeated`). With a limit, clear only through nextCursor. Without a limit, clear all rows including staged observations. The returned page precedes clearing. A full clear advances past its own staged losses. A limited clear can report these losses on the next read. |

**Parameters described under `listConsole`:** `instanceGeneration`, `since`, `after`, `limit`.

**HTTP:** `GET /api/v1/browser/network`
**CLI:** `hoody browser logs network list`

---

### `client.browser.operations` (1) — Results of actions sent with an operation ID

#### `get` — Read the result of an operation sent with an operationId

```typescript
client.browser.operations.get(operationId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `operationId` | path | The `operationId` sent with POST /action or POST /actions. |
| `instanceGeneration` | query | The generation that ran the operation. If it no longer matches the running instance → 409 INSTANCE_CHANGED, unless the server still keeps that generation's records (then it answers them, `source` `server`). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). |
| `operationTimeoutMs` | query `timeoutMs` | Budget for the read, in milliseconds. Default 10000. Outside 1 to 30000 → 400. |

**HTTP:** `GET /api/v1/browser/operations/{operationId}`
**CLI:** `hoody browser operations get <operationId>`

---

### `client.browser.viewport` (2) — Runtime viewport policy of a running instance

#### `get` — Get the current viewport policy

```typescript
client.browser.viewport.get(options?: { browser_host?: string; browser_port?: number })
```

| Parameter | In | Description |
|---|---|---|
| `browser_host` | query | Instance host. Optional. Must be paired with browser_port; when both are omitted the single running instance is selected (400 AMBIGUOUS_INSTANCE with more than one). |
| `browser_port` | query | Instance port. Optional. Must be paired with browser_host. |

**HTTP:** `GET /api/v1/browser/viewport`
**CLI:** `hoody browser viewport get`

---

#### `set` — Change the viewport at runtime

```typescript
client.browser.viewport.set(data: BrowserViewportSetRequest, options?: { browser_host?: string; browser_port?: number })
```

**Parameters described under `get`:** `browser_host`, `browser_port`.

**Body:** `{ viewport*: { width*: int, height*: int }|null, instanceGeneration: string }`

- `instanceGeneration` — … A mismatch is `409 INSTANCE_CHANGED` and the viewport is not changed (also when no instance runs at the given address: `details.expected` is null). An empty or non-string value is `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). …

**HTTP:** `POST /api/v1/browser/viewport`
**CLI:** `hoody browser viewport set --viewport-width <viewport-width> --viewport-height <viewport-height>`


### Body schemas

- `Target` — `{ ref: string, snapshotId: string, frameId: string, within: Target, selector: string, role: string, name: string, label: string, text: string, placeholder: string, testId: string, exact: bool=true }`
  - … Exactly ONE of ref, selector, role, label, text, placeholder, testId must be set (400 otherwise). … Every target is strict: more than one match → 409 AMBIGUOUS_TARGET. … `frameId` is forbidden with `ref` (400): a ref already belongs to the frame it was captured in, so act inside an iframe with a ref from /snapshot or with `frameId`. …
  - `ref` — Element reference from the latest /snapshot of this tab (e.g. "e12"). Requires snapshotId.
  - `snapshotId` — The snapshotId the ref came from. Must be the tab's latest and no main-frame navigation may have happened since (409 STALE_SNAPSHOT otherwise). …
  - `frameId` — Frame ID from GET /frames: scopes a semantic or CSS target to that frame. Forbidden when ref is set.
  - `selector` — A single CSS selector (forced through Playwright's css engine; ">>" chaining and other engines are rejected with 400, and so is CSS the browser does not accept, such as `[a=1]`).
  - `role` — ARIA role (Playwright's closed role list; unknown → 400). Combine with name.
  - `name` — Accessible name, only with role.
- `WaitCondition` — `{ kind*: "target" | "text" | "url" | "loadState" | "count" | "attribute" | "checked" | "all" | "any" | "response" | "networkQuiet", conditions: WaitCondition[], eq: int, min: int, max: int, attribute: string, equals: string, contains: string, present: bool, checked: bool, stableForMs: int, target: Target, state: "attached" | "detached" | "visible" | "hidden" | "enabled" | "disabled" | "domcontentloaded" | "load", text: string, match: "contains" | "equals"="contains", url: string, urlPrefix: string, status: int, method: string, quietMs: int=500, maxInflight: int=0 }`
  - Discriminated by `kind`. target: {target, state}; text: {target, text, match?}; url: exactly one of {url} (absolute, compared as normalized href) or {urlPrefix} (verbatim startsWith on href); loadState: {state}. count: {target, eq} or {target, min?, max?}: the number of elements the target matches …
  - `conditions` — all/any kinds: 1 to 8 child conditions (max nesting depth 2, max 8 leaves per tree).
  - `attribute` — attribute kind: lowercase HTML/ARIA attribute name on the safe allowlist or a non-secret, non-value data-* name (value is refused).
  - `equals` — attribute kind: exact value match against the published value (mutually exclusive with present and contains).
  - `contains` — attribute kind: non-empty substring match against the published value (mutually exclusive with present and equals).
  - `present` — attribute kind: whether the attribute exists on the target (mutually exclusive with equals and contains; present:false is satisfied when the target is absent).
  - `checked` — checked kind: required expected checked state.
  - `stableForMs` — Optional sampled stability duration in ms (forbidden in /action before).
- `DialogPolicy` — `{ type*: "alert" | "confirm" | "prompt" | "beforeunload", response*: "accept" | "dismiss", promptText: string, message: string }`
  - Authorizes handling of ONE dialog raised once this action is dispatched (an earlier one stops the action); it never requires one (no dialog → `dialog: null`). A dialog that does not match, or a second dialog, is dismissed and the action fails with 409 UNEXPECTED_DIALOG (details.outcome says whether the mutation had completed).
  - `message` — If set, the dialog's message must equal this exactly to be handled.
- `ActionStep` — `{ action: "click" | "fill" | "type" | "press" | "select" | "check" | "hover" | "scroll" | "drag", target: Target, to: Target, before: WaitCondition[], expect: { kind*: "popup" }[], dialog: DialogPolicy, value: string, delayMs: int=0, key: string, values: string[], checked: bool, button: "left" | "middle" | "right"="left", clickCount: int=1, modifiers: ("Alt" | "Control" | "Meta" | "Shift")[], deltaX: number, deltaY: number, wait: WaitCondition }`
  - … `instanceGeneration`, `tabId`, `timeoutMs` and `operationId` belong to the batch and are refused on a step (400). …
  - `before` — 1 to 8 preconditions (at most 16 leaves total, stableForMs forbidden) checked once in order with zero waiting before target resolution or dispatch. First unmet precondition fails with 409 PRECONDITION_FAILED (outcome not-started).
  - `expect` — One to ten entries. Each popup requires a distinct engine-reported opening from this tab after dispatch. Claims remain active through collection.
  - `delayMs` — type: delay between keys. Code points × delayMs must be smaller than timeoutMs (400).
  - `key` — press: Playwright key syntax (e.g. "Enter", "Control+a", "Shift++" for the + key): one key, optionally after modifiers (Shift, Control, Alt, Meta, ControlOrMeta). An unknown key name → 400 before anything is sent, and so is an unknown modifier or a chord ending in a + separator. …
  - `deltaX` — scroll: horizontal wheel distance in CSS pixels (decimals allowed; positive scrolls right). Without a `target`, `deltaX` or `deltaY` must be non-zero.
  - `deltaY` — scroll: vertical wheel distance in CSS pixels (decimals allowed; positive scrolls down). Without a `target`, `deltaX` or `deltaY` must be non-zero.

