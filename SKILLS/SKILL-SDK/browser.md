> _**SDK skill · `browser` namespace** · ~37,956 tokens · hoody-sdk v1.0.8_

# `browser` — Per-computer Chromium or Firefox instances, one per slot

## Purpose

Long-lived browsers on the computer, one per `browser-X` hostname slot (by default slot X is `browser_port` 30000+X and `display` 500+X). Chromium runs the stealth engine by default (metadata reports `engine: patchright`). `stealth: false` selects the standard engine (`engine: playwright`), which Firefox always runs and which Chromium falls back to when the stealth engine cannot be loaded.

## When to use

- JS-heavy pages, screenshots, PDFs, console and network capture.
- Logged-in sessions across navigations; anti-fingerprint work (the default stealth engine).
- A step a person must do, such as a login or a CAPTCHA (workflow 4).
- A dedicated recorded "project browser" the user watches live and you inspect anytime (workflow 5).
- Clicking, typing and waiting on page elements without writing JS (workflow 6).
- A page checked or photographed on a schedule (workflow 8).
- External CDP on Chromium through the URL that `instances.getDevtoolsUrls` returns (on by default; Firefox never exposes it).

## When NOT to use

- Plain HTTP, persistence, server scripts, stream UI, shell → `curl`/`sqlite`/`exec`/`display`/`terminal`.

## Prerequisites

- Headful is the default and needs an X display. Through a `browser-X` URL the proxy sets it; elsewhere pass `display` or set `DISPLAY`. Extensions need a headful instance.
- `page.exportPdf` works only on a headless Chromium instance: start it with `showBrowser: false`. Firefox and headful instances return `501 NOT_SUPPORTED`.

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

## Common workflows

`client` is scoped to one computer (`withComputer()`). The last argument `{ serviceIndex: X }` picks the slot (default 1).

### 1. Open a page: picture, text or PDF

Takes an empty slot, opens the page, saves a picture and stops only the browser it started:

```typescript
import { writeFileSync } from 'node:fs';
const slot = { serviceIndex: 4 };
const empty = await client.browser.instances.get({ start: false }, slot).then(() => false, (e: any) => e.status === 404);
if (!empty) throw new Error('slot 4 is in use or did not answer 404: take another number');
const gen = (await client.browser.instances.start({ showBrowser: false }, slot)).data?.instanceGeneration;
if (!gen) throw new Error('start returned no instanceGeneration: stop here');
try {
  await client.browser.page.navigate({ url: 'https://example.com', instanceGeneration: gen }, undefined, slot);
  const shot = await client.browser.page.captureScreenshot({ instanceGeneration: gen, fullPage: true, format: 'base64' }, slot);
  writeFileSync('page.png', Buffer.from((shot.data as any).data, 'base64'));
} finally {
  await client.browser.instances.stop({ expectedGeneration: gen }, slot); // only what this code started
}
```

In place of the picture: `page.getText`, `page.getHtml`, `page.getMarkdown` or `page.exportPdf`, each with `({ instanceGeneration: gen }, slot)`. `page.saveScreenshot` writes the file on the computer instead (see Quirks).

- Leave the stop out to keep working in the same browser. Stopping loses its tabs, cookies and logins, so stop only a browser you started.
- On a slot that already runs one, `instances.start` hands that browser back and applies none of your new options. It answers 409 `INSTANCE_BACKEND_MISMATCH` when `stealth` differs, and an omitted one counts as on: on a browser started with `stealth: false` or `browser: 'firefox'`, repeat that option on every later start. For other options take another slot.
- `page.navigate` without `tabId` opens a new tab each time; `onlyIfNotExists: true` reuses a tab already on that URL. A `url` on `page.captureScreenshot`, `page.exportPdf` or `page.getMarkdown` is different: it replaces the page in the active tab.
- No display (503 `DISPLAY_UNAVAILABLE`, or 400 `display is required`): start headless, as above.

### 2. Authenticated scraping

Example 6 is this workflow as one runnable script.

1. Whoever can open the slot's `browser-X` or `cdp-X` URL can use the login you are about to put in. If others can open this computer's URLs, set a password first, with the person's yes: `api` skill, workflow 2, step a, with the program `browser` and access `true` in place of `http` and its ports. It covers `browser-X` and `cdp-X` of every slot, no other program (whoever can open the terminal still gets at the browser), and your own calls then need it too: `hoody.withComputer(computerId, { kitAuth: { type: 'password', username, password } })`. Then start with `useRemoteDebuggingPort: false` to turn CDP off.
2. `instances.start` with matching `userAgent`, `viewport` and `locale`, on a slot with no instance (`instances.get` with `start: false` answers 404). Keep its `instanceGeneration` and send it on every call below, so they act only on that instance.
3. `cookies.setMany`: each cookie needs `name`, `value` and either an absolute http(s) `url` or both `domain` and `path` (never `url` together with `domain` or `path`). 
4. `page.navigate` to the protected URL, then `page.getText` or `page.getHtml`.
5. `cookies.clear` with that `instanceGeneration`, also when a step before it failed. It empties the whole cookie jar of that instance, but the page stays open: if you started the browser for this job only, end it with `instances.stop` too.

An instance idle for 1 h is stopped, and the next call that starts one gets a fresh browser without the cookies. Any API request to it restarts the hour, except `GET /api/v1/browser/status` and the history, health, metrics, fingerprint, checkpoint-list and launch-preview calls.

### 3. JS eval + logs

On the default stealth engine two things are missing without an error: a script does not see the page's own globals (`window.__NEXT_DATA__`, app stores read as `undefined`), and the console log leaves out what the page writes (`capture: "partial"`), so an empty list proves nothing.

1. When you need either, `instances.start` with `stealth: false` on an empty slot, then `page.navigate`.
2. `page.evaluate` (`{ script: 'document.title' }`) returns `{ "result": … }`. `timeoutMs` (default and maximum 30000) bounds the script: a miss is 504 `TIMEOUT` with `details.phase` `evaluate`.
3. `logs.listConsole` (`since`, `type`) and `logs.listNetwork` (`since`). Each buffer keeps the last 500 entries. Page with `limit` and `after: nextCursor`, which leaves the buffer as it is; `clear: true` empties it for every reader.

### 4. Hand a step to a person (login, CAPTCHA)

1. On a running headful instance, start the handoff: `client.browser.handoff.start({ reason: 'verification' }, undefined, { serviceIndex: X })`. Add `private: true` when the person types a password: page reads pause too, and nothing of that time is logged.
2. The returned `handoffUrl` is a path. Give the person `https://{P}-{C}-browser-X.{N}.computers.hoody.com` followed by it, and only that person: it opens the slot's dashboard, and whoever can open it controls the browser, the new login included.
3. They press Done, or tell you they finished and you call `client.browser.handoff.complete({ handoffId }, undefined, { serviceIndex: X })`. It expires after 10 minutes unless you set `expiresInMs` (at most 1800000, 30 minutes).
4. Meanwhile calls that change the browser, screenshots and page scripts answer 409 `HANDOFF_ACTIVE`. Look with `handoff.get`. When it has ended, take a new `page.getSnapshot` first: old refs are void and changes are refused until then. After a private handoff the page also refuses text, HTML, scripts and screenshots (409 `TAB_PROTECTED`): use snapshots there, or open an unrelated page.

### 5. Dedicated project browser — suggest it to the user

When the work is a website project or business research, **offer** the user a dedicated recorded browser. Set it up when they ask, don't spin it up unprompted.

1. Pick a slot number X (e.g. 2) and start it headful: `client.browser.instances.start({}, { serviceIndex: 2 })`. Add any identity the project needs: its own egress proxy (`proxyServer`, `proxyUsername`, `proxyPassword`, `proxyBypass`), `userAgent`, `viewport`, `locale`, `geolocation`, extensions.
2. The live view is `https://{P}-{C}-browser-X.{N}.computers.hoody.com/?view=display&start=false`. Whoever can open that host watches and controls the browser, its logins included: if that is too open, restrict it first (see workflow 2, step 1), then give the user the link. Keep its last parameter: without it, opening the link on an empty slot starts a browser with default options, and your later `instances.start` does not change it. If that has happened, only `instances.stop` and a new start bring the project options, and that loses what the person opened there: ask first. The bare root URL is a dashboard with the same view plus tabs, captures, history and logs.
3. `instances.getDevtoolsUrls` adds a live DevTools inspector as a second link. That link gives full control of the browser, so hand it only to someone you would give the browser to.
4. What is browsed there, by the user or by you, goes into the slot's history (top-level navigations, best effort, kept 30 days by default) and survives the browser. Read it with `history.list` (`since`, `domain`, `limit`). `history.clear` cannot be undone and has no domain filter, so one site's history cannot be cleared: with `before` it deletes every older entry of the slot, without it ALL of the slot's history. Use it only when the user asked for it.
5. After an idle stop (1 h without use) run `instances.start` again with the same options before the user reopens the link.
6. Console and network buffers die with the instance. To keep them, offer a scheduled Hoody Exec script (as in workflow 8) that reads on with `after: nextCursor` and stores the entries in `sqlite` or `files`. For what the page itself logs, start the slot with `stealth: false`.

### 6. Drive a page: snapshot, act, wait

```typescript
// slot and gen: a browser you started and navigated (workflow 1, without its stop)
const snap = await client.browser.page.getSnapshot({ instanceGeneration: gen, mode: 'interactive' }, slot);
console.log(snap.data!.snapshot); // refs look like [ref=e12]: take yours from here
await client.browser.page.act({ instanceGeneration: gen, action: 'fill', target: { label: 'Email' }, value: 'a@example.com' }, undefined, slot);
await client.browser.page.act({ instanceGeneration: gen, action: 'click', target: { ref: 'e12', snapshotId: snap.data!.snapshotId } }, undefined, slot);
await client.browser.page.wait({ instanceGeneration: gen, condition: { kind: 'text', target: { selector: 'body' }, text: 'Saved' } }, undefined, slot);
```

1. These calls never start an instance. With the generation, a stopped or replaced browser answers 409 `INSTANCE_CHANGED` instead of acting on a fresh one; without it, an empty slot answers 404 `NOT_FOUND`.
2. `page.getSnapshot` returns the accessibility tree with `[ref=eN]` markers and a `snapshotId`. Entered form values read as `<value hidden>` unless you pass `includeValues: true`.
3. `page.act` takes one of `click | fill | type | press | select | check | hover | scroll | drag | upload`, and one target: a ref with its `snapshotId`, or exactly one of `selector`, `role` (+ `name`), `label`, `text`, `placeholder`, `testId`. A 200 means the browser did it, not that the site accepted it.
4. `page.wait` observes the result. Its condition is `target`, `text`, `url`, `loadState`, `count`, `attribute`, `checked`, `response` or `networkQuiet`, or `all`/`any` over several. A miss is 504 `TIMEOUT`, never `matched: false`.
5. Take a new snapshot before you use refs again: a newer snapshot or a main-frame navigation makes the old ones 409 `STALE_SNAPSHOT`. So does a new document in the ref's iframe.
6. When an error carries `details.outcome` `unknown`, the action may have run: look at the page before you repeat a click or a submit. `not-started` is safe to send again.

`viewport.get` and `viewport.set` read and change the viewport of a running instance without a restart.

### 7. Agent loop: batch steps, frames, events, files

1. Events: `events.list({ limit: 0 })` before you act returns no events and the current `nextCursor`. Pass each answer's `nextCursor` as `after` to read only newer events (tabs, dialogs, network, actions); `type` and `tabId` filter, and each filter needs its own cursor. `waitMs` waits for a match.
2. Frames: `frames.list()` returns up to 200 live frames, each with a `frameId` that survives that frame's navigations. Put it in a target that is not a ref to act inside that frame; a ref already belongs to its frame. `within` is a second target, matching one element, that scopes the search to a container.
3. Batch: `page.actMany({ steps })` runs 1 to 20 steps in order under one time budget. A step is one action as in workflow 6 (`{"action":"click","target":{"selector":"#save"}}`) or `{"wait": <condition>}`. It stops at the first failing step and rolls nothing back; the error carries `details.failedStep`, `details.completedSteps` and `details.outcome`.
4. Send a failed batch again only when `details.outcome` is `not-started` and `details.completedSteps` is 0. Otherwise check the page, or read what ran by the `operationId` you sent: `operations.get(operationId)`. For 15 minutes after it ends, a repeat with the same `operationId` and request answers the stored result instead of running again.
5. Popups: add `expect: [{ kind: 'popup' }]` to an action; the tab it opened is in `expected[].openedTabs`. An unmet expectation reads `met: false` there; the action itself still answers 200.
6. Files: a download is cancelled unless you ask for it with `expect: [{ kind: 'download' }]` on the action that starts it; the answer's `expected[].artifact` holds the `artifactId`. When the URL itself is the file, `page.navigate` answers 422 `NAVIGATION_IS_DOWNLOAD` unless you send `download: 'collect'`, and then returns the stored file in `download`. Either way, save the bytes with `artifacts.download(artifactId)` before the browser stops, because artifacts last at most 1 hour and end with it. To upload, store the file first with `artifacts.create({ name: 'form.pdf', contentBase64 })`, then use the `upload` action on the page's file input with `files: [{ artifactId }]`.

### 8. Do it on a schedule

For a page checked every hour or photographed every morning, write one Hoody Exec script: the SDK client `hoody` is already there, so no key and no chain of shell calls. Example 11 is complete. Give the script a slot of its own, use full paths (`/home/user/...`: scheduled scripts run as root), and run it once through its schedule and look at the file before you say it works.

## Quirks & gotchas

- The `browser-X` hostname selects the instance: the proxy derives `browser_port` and `display` from it and overrides caller-supplied values. A `browser_id` (or another instance selector in the query or JSON body) that names a different instance is refused with 400 `INSTANCE_SELECTOR_CONFLICT`, `details.field` naming it, and nothing runs: leave it out or call that instance's own host. Choose the slot by passing `{ serviceIndex: X }` as the template-vars argument, e.g. `page.navigate({ url }, {}, { serviceIndex: 2 })` (default 1). A `browser_id` option on methods that have one picks the `browser-X` host too; `viewport.get`, `viewport.set` and `kit.*` have none. If you pass both, they must name the same slot; otherwise the SDK throws a `ValidationError` before sending a request.
- **Many calls start a browser with default options when none runs on the slot**, unless you pass `start: false` or an `instanceGeneration`. `page.getSnapshot`, `page.act`, `page.wait`, `instances.stop`, `instances.shutdown`, `instances.getDevtoolsUrls` and `viewport.get`/`viewport.set` never start one, nor do the history, health and metrics calls.
- A later start with a different `allowedOrigins`, `checkpointId` or `defaultMotion` is refused with 409 `REQUIRES_RESTART`; every other difference except `stealth` is ignored without a word.
- `instances.restart` keeps the options the browser was started with unless you send new ones, but it is a new browser: tabs, cookies and logins are lost.
- `stealth: true` is ignored on Firefox: the stealth engine is Chromium-only.
- Extensions need a headful instance and run on a persistent profile.
- `chromiumVersion`: full / major / channel (`stable|beta|dev|canary`); the first start with a new version blocks on the download.
- Console/network logs: `dropped` counts what the 500-entry buffers discarded. On the stealth engine the console log leaves out what the page writes with its console API, uncaught errors and unhandled rejections; the response says so with `capture: "partial"` and a `reason`.
- **An instance idle for 1 h is stopped, healthy or not.** The clock restarts at the end of every API request to the instance (except `GET /api/v1/browser/status` and the history, health, metrics, fingerprint, checkpoint-list and launch-preview calls), at a top-level navigation (a person clicking in the live view counts), at an attach through the `cdp-X` relay and at a start that finds it running. A request in flight or an open `cdp-X` connection keeps it alive; a connection on a legacy `http-<port>` URL does not. Recorded history survives.
- Instances do NOT survive a restart of the browser service or of the computer.
- **History is scoped by the host:** through a `browser-N` host you read and clear only instance N's history. To cover several instances, call each one's host. It is stored at `/hoody/storage/hoody-browser/history` and skips `about:blank`.
- **On the stealth engine a script runs in an isolated JavaScript world.** It sees the DOM, but globals the page's own scripts define read as `undefined`, and the call still returns 200. To read page JS state, start the slot with `stealth: false`, or read what the page wrote into the DOM (for example the text of `<script id="__NEXT_DATA__">`).
- A script that returns nothing gives `{}`.
- **An action by ref that navigates the page itself (a link click, a submit, a `pushState`) answers 200; the NEXT use of that snapshot's refs is stale.** A ref that is already stale answers `409 STALE_SNAPSHOT` without `details.outcome`: nothing was sent, take a new snapshot. If the page navigates during the action, the 409 carries `details.outcome` (workflow 6, step 6). Targets by selector, role, label, text, placeholder and testId are not affected.
- **Treat the `cdp-X` URL like a credential:** anyone who can reach it controls the browser (navigate, run script, read cookies and page content). CDP is on by default on Chromium, so start with `useRemoteDebuggingPort: false` when the computer is shared.
- Use the URLs `instances.getDevtoolsUrls` returns rather than building one: by default `https://{P}-{C}-cdp-X.{N}.computers.hoody.com/`, paired with `browser-X`, which a CDP client takes as it is (`connectOverCDP("https://{P}-{C}-cdp-X.{N}.computers.hoody.com/")`). It answers 404 when no instance runs, and 200 with null URLs when CDP is off.
- The `cdp-X` host relays only discovery (`/`, `/json`, `/json/list`, `/json/version`), `/json/protocol`, the `/devtools/` front end and DevTools WebSockets; `/json/new`, `/json/activate` and `/json/close` return 404. A discovery request starts Chromium instance X when it is not running, unless it comes from a web page (`403 CDP_CSRF_COLD_START`). A WebSocket attaches only to a running instance.
- At launch, viewport and geolocation are **JSON strings**, not `"WxH"` / `"lat,lng"`: `viewport: '{"width":1280,"height":800}'`, `geolocation: '{"latitude":48.8,"longitude":2.3,"accuracy":50}'`. `viewport: 'null'` turns off fixed-viewport emulation.
- `viewport.set` takes an object, never a string: `{ viewport: { width: 1280, height: 800 } }` (integers 1 to 8192) or `{ viewport: null }` for responsive. Responsive works only on Chromium (`501 NOT_SUPPORTED`) and only on an instance started responsive (`409 REQUIRES_RESTART`: stop it and start it again with `viewport: 'null'` (the string) or `noViewport: true`; tabs, cookies and logins are lost). `502 VIEWPORT_APPLY_INCOMPLETE` means the size was kept but some tabs did not apply it (`details.failedTabs`).
- Screenshot format is `png | jpeg | base64` (NO `json`). Base64 mode returns `{ data: "<b64>" }` only (a request with `marks` adds the marks fields): there is NO `mimeType` or `dataUrl` in the response.
- `page.saveScreenshot(path?, options?)` captures the page and writes the image on the computer's filesystem, not on the machine the SDK runs on. `path` is an absolute `.png`, `.jpg` or `.jpeg` file in a folder that exists; a bare file name, or no `path`, saves under `/hoody/storage/hoody-sdk/screenshots`. Options: `dir` (instead of `path`: a generated file name in that folder, which is created), `format` (`'png'`, the default, or `'jpeg'`; it must agree with the extension) and `browserOptions` (`{ browser_id, url, tabId, fullPage, quality }`). It resolves to `{ path, size, timestamp, source, format }` itself, with no `.data` envelope, throws `ScreenshotSaveError` (read its `code`) and needs a client scoped to one computer (`withComputer()`).

## Common errors

Branch on the code, not on the message.

- `VALIDATION_ERROR` 400 — malformed viewport or geolocation, history `limit` not 1–500 or `offset` below 0, and `display is required when showBrowser=true (no DISPLAY detected)`, which happens only off the `browser-X` route.
- `NOT_FOUND` 404 — no instance on the slot, and this call does not start one.
- `INSTANCE_BACKEND_MISMATCH` 409 — `stealth` differs from the running instance's engine: repeat the option it was started with, or take another slot. Stopping it instead loses its tabs, cookies and logins.
- `INSTANCE_CHANGED` 409 — the `instanceGeneration` sent no longer matches the running instance (`details.expected` is null when no instance exists); re-read `instances.get`.
- `INSTANCE_SELECTOR_CONFLICT` 400 — an instance selector (`details.field`, such as `browser_id`) is malformed or names another instance than the `browser-X` host; nothing ran (see Quirks).
- `TIMEOUT` 504 from `page.getSnapshot`, `page.act` or `page.wait` — the call spent its own budget (default 10000 ms, max 30000). `details.phase` says where; `details.outcome` `not-started` means nothing was sent. For `page.wait` this is how a condition that never held is reported, without `details.outcome`. `page.act` and `page.wait` take `timeoutMs` in the body object, but `page.getSnapshot` takes the budget as the option `operationTimeoutMs` (its `timeoutMs` option is the client's request timeout).
- `TIMEOUT` 504 with `details.outcome` `unknown` — the request passed the service's own deadline (600 s by default) and the work was not cancelled: with `details.phase` `launch` the instance may still come up (check `instances.get` with `start: false`), with `proxy` or `server` the call may already have taken effect. Look before you repeat it. A 408 means the request's body never arrived in full.
- `STALE_SNAPSHOT` 409 — a newer snapshot or a navigation replaced the ref's snapshot, or its iframe loaded a new document or was removed (`details.reason` `frame-navigated` or `frame-gone`); take a new snapshot. When `details.outcome` is present, read it before repeating an action.
- `TAB_BUSY` 409 — another operation holds that tab (`page.act`, `page.getSnapshot`, `page.navigate`, `tabs.close`, or a screenshot, PDF or markdown call that carries a URL); `details.op` names it; wait for it. `page.wait` never holds the tab.
- `AMBIGUOUS_TARGET` 409 — the target matched more than one element; narrow it or use a ref.
- `TAB_NOT_FOUND` 404 — no tab with that id; `details.openTabs` lists the open ones (ids start at 1).
- `HANDOFF_ACTIVE` 409 — a person has the browser (workflow 4); look with `handoff.get` and retry when it has ended. `TAB_PROTECTED` 409 — the page was used in a private handoff: use snapshots.
- `INSTALL_IN_PROGRESS` 503 — a browser or extension this instance needs is being installed; retry later.
- `INSTANCE_QUARANTINED` 502 — the slot's previous browser process has not been confirmed exited, so no new instance can start there yet; retry later rather than restarting the computer.
- `HISTORY_DISABLED` 404 — history is turned off on this deployment. `SHUTTING_DOWN` 503 — the service is stopping; retry shortly.
- `METHOD_NOT_ALLOWED` 405 — only GET, POST, PUT, PATCH and DELETE are accepted.

## Related namespaces

- `display` — headful renders into `display-{n}`; the `?view=display` page iframes it.
- `terminal` — helper CLIs.
- `curl` — JS-free HTTP.
- `files` — pull artefacts out.
- `sqlite` — persist scraped data.
- `exec` — server post-processing and scheduled scripts.

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `computers.get` (`client.api.computers.get(computerId)`) first. Examples 1–5 and 8–9 use slot 1 (`browser-1`, the SDK default); Examples 6, 7 and 11 use slots 2, 3 and 5 so their launch options do not collide with slot 1's running instance.

### 1. Spin up a headless instance and navigate to a URL

**Step 1 — start.** Headless needs no X display. The answer holds `instanceGeneration`, `engine`, `headless`, `chromiumBuildId`, `browser_host` and `browser_port`. On a running slot it returns the existing instance and ignores new options (a different `stealth` is a `409`).

```typescript
const meta = await client.browser.instances.start({
  showBrowser: false,
  stealth: false,
});
console.log(meta.data!.engine, meta.data!.headless, meta.data!.chromiumBuildId);
```

**Step 2 — navigate.** `page.navigate` opens a tab and waits for load.

```typescript
await client.browser.page.navigate({
  url: 'https://httpbin.org/html',
});
```

### 2. Full-page PNG screenshot

**Goal:** capture the entire scrolled height of the page Example 1 opened (not just the viewport). The default format `png` returns raw `image/png` bytes; `base64` returns `{ data: "<b64>" }`.

```typescript
import { writeFileSync } from 'fs';
const r = await client.browser.page.captureScreenshot({
  fullPage: true,
  format: 'base64',
});
const b64 = (r.data as any).data as string; // kit returns { data: "<b64>" }; the client wraps it
writeFileSync('/tmp/page.png', Buffer.from(b64, 'base64'));
```

### 3. Get the page HTML and the rendered text

**Goal:** read the post-JS DOM (HTML) and the page text (`body.innerText`; for an XML or SVG document the root element's text).

```typescript
const html = await client.browser.page.getHtml();
const text = await client.browser.page.getText();
console.log(String(html.data).slice(0, 200), '\n---\n', String(text.data).slice(0, 200));
```

### 4. Execute JavaScript in the page and capture the return value

**Goal:** run a script in the page. It reads the DOM on every engine; the page's own JS globals only when the reported engine is `playwright` (see Quirks). The answer is `{ result }`, or `{}` when the script returns nothing.

```typescript
const t = await client.browser.page.evaluate({ script: 'document.title' });
const r = await client.browser.page.evaluate(
  { script: 'JSON.stringify({title: document.title, links: document.querySelectorAll("a").length})' },
);
console.log(t.data, r.data);
```

### 5. Set cookies and read them back

**Goal:** prime the cookie jar, then verify. Each cookie needs `name`, `value`, and either an absolute http(s) `url` or both `domain` and `path`; do not combine them (400 `VALIDATION_ERROR` naming the field). Optional: `httpOnly`, `secure` (with `url` leave it out, or it must match the scheme), `sameSite` (`Strict|Lax|None`), `expires` (Unix seconds, -1 = session).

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

**Goal:** scrape a logged-in page without re-doing OAuth. Pre-load the session cookie a real login would have set, hit the protected URL, read text, then clear the jar and stop that browser. Use a slot nothing else uses: the check below refuses a slot that already has an instance, but not one started there at the same moment. Pass the `instanceGeneration` your start returned on every call, so the cookie, the page and the clear touch only that instance. The cookie value is a login: read it without echo and keep it out of command lines and source (in a shell that exports every assignment, `set -a`, run `set +a` first).

```typescript
const slot = { serviceIndex: 2 }; // _templateVars: routes every call to browser-2
// Only on an empty slot (404): start on a running slot makes no new instance (it hands that one back, or refuses).
const free = await client.browser.instances.get({ start: false }, slot).then(() => false, (e: any) => e.status === 404);
if (!free) throw new Error('slot 2 is in use or did not answer 404: use a free slot');
const gen = (await client.browser.instances.start({ showBrowser: false, stealth: false, useRemoteDebuggingPort: false }, slot)).data?.instanceGeneration;
if (!gen) throw new Error('start returned no instanceGeneration: stop here');
const g = { instanceGeneration: gen }; // every call below acts only on that instance
try {
  await client.browser.cookies.setMany(
    { cookies: [{ name: 'sessionid', value: process.env.SESSION_TOKEN!, url: 'https://app.example.com' }] },
    g, slot,
  );
  await client.browser.page.navigate({ url: 'https://app.example.com/dashboard', instanceGeneration: gen }, undefined, slot);
  const t = await client.browser.page.getText(g, slot);
  console.log(String(t.data).slice(0, 400));
} finally { // also after a failed step; both touch only the instance this code started
  await client.browser.cookies.clear(g, slot).catch(() => {});
  await client.browser.instances.stop({ expectedGeneration: gen }, slot); // the logged-in page is still open: end it too
}
```

### 7. `page.navigate` with explicit viewport, locale, and User-Agent

**Goal:** mimic a French mobile Safari to test geo/UA-gated content. These settings apply only when `instances.start` creates the instance, so use a slot with none: a running one keeps its own (or answers 409 `INSTANCE_BACKEND_MISMATCH`), and stopping it to relaunch loses its tabs, cookies and logins.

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

### 8. Inspect browsing history (filter by domain; delete older entries only on request)

**Goal:** read slot N's history through its `browser-N` host, at most 500 entries per page. The delete at the end cannot be undone and has no domain filter: it removes every entry older than the cutoff on that slot, for all domains.

```typescript
const since = new Date(Date.now() - 3600_000).toISOString();
const recent = await client.browser.history.list({ since, limit: 50 });
console.log(recent.data!.total, recent.data!.has_more);
const one = await client.browser.history.list({ domain: 'httpbin.org', limit: 20 });
// Only if the user asked for it: drop slot 1's entries older than 7 days, for every domain.
// const before = new Date(Date.now() - 7 * 86400_000).toISOString();
// await client.browser.history.clear(undefined, { before, browser_id: '1' }); // in the options, not the body: that picks the slot
```

### 9. Capture instance metadata (engine, viewport, debug URL)

**Goal:** see what was actually launched: engine (`playwright`/`patchright`), Chromium build, executable path, current display, debug socket. `start: false` asks *without* starting one (404 if no instance exists).

```typescript
const meta = await client.browser.instances.get({ start: false });
const tabs = await client.browser.tabs.list({ start: false });
console.log(meta.data!.engine, meta.data!.chromiumBuildId, tabs.data);
```

For an external CDP client, `instances.getDevtoolsUrls` returns the live `webSocketDebuggerUrl` (null when CDP is off).

### 10. Stop — the ONLY safe ending

**Goal:** end exactly the browser you started. Stopping deletes its profile, so tabs, cookies and logins are gone and never carry over to the next instance; history stays. One `instances.stop` is a complete teardown. A forgotten instance ends by itself after 1 h without use. A browser that was killed can leave its profile, cookies included, on the computer until a later start removes it.

```typescript
// n and gen: the slot number you started and the instanceGeneration its start returned. Only
// that instance stops; a 409 means it is gone or was replaced: leave the slot alone.
if (!gen) throw new Error('no instanceGeneration: an unguarded stop could end another instance');
await client.browser.instances.stop({ expectedGeneration: gen }, { serviceIndex: n });
const m = await client.browser.kit.getStats();
console.log(m.data!.instances?.total);
```

- `instances.stop` waits a bounded time for the process to exit and answers 200 even when that is not confirmed. The slot then answers `502 INSTANCE_QUARANTINED` to a start until the process has exited: retry later.
- `404 Instance not found` means nothing runs on the slot (a stop guarded by a generation answers 409 instead).
- `instances.shutdown` does the same teardown without a generation guard and answers before it has finished; `instances.get` answering 404 right after it does not show that the process exited. Prefer `instances.stop`.

### 11. A picture of a page every morning (Hoody Exec script)

**Goal:** one script with the SDK that is already there. Save it as `page-shot.js`:

```js
// @schedule 0 7 * * *
// @schedule-timeout 120000
// @timeout 120000
// @description Saves a full-page picture of example.com every day at 07:00 UTC
const fs = require('node:fs');

module.exports = async (req, res) => {
  const slot = { serviceIndex: 5 }; // a slot only this script uses
  const busy = await hoody.browser.instances.get({ start: false }, slot)
    .then(() => true, (e) => { if (e.status === 404) return false; throw e; });
  if (busy) throw new Error('browser slot 5 is in use');

  const gen = (await hoody.browser.instances.start({ showBrowser: false }, slot)).data.instanceGeneration;
  try {
    await hoody.browser.page.navigate({ url: 'https://example.com', instanceGeneration: gen }, undefined, slot);
    const shot = await hoody.browser.page.captureScreenshot({ instanceGeneration: gen, fullPage: true, format: 'base64' }, slot);
    const file = `/home/user/page-shots/${new Date().toISOString().slice(0, 10)}.png`; // full path: this runs as root
    fs.mkdirSync('/home/user/page-shots', { recursive: true });
    fs.writeFileSync(file, Buffer.from(shot.data.data, 'base64'));
    res.json({ file });
  } finally {
    await hoody.browser.instances.stop({ expectedGeneration: gen }, slot); // only the browser this run started
  }
};
```

Install it (refused if a script of that name exists), run it once through its schedule, then look at the picture:

```typescript
import { readFileSync } from 'node:fs';
await client.exec.scripts.write({ path: 'page-shot.js', content: readFileSync('page-shot.js', 'utf8'), ifNotExists: true });
const run = await client.exec.schedules.run({ scriptPath: 'page-shot.js' });
console.log(run.data); // status must be "ok"
```

The client waits 30 s, the script may take 120 s. After a timeout do not run it again: read how it ended with `client.exec.schedules.listHistory({ scriptPath: 'page-shot.js' })`.

The script's URL can be opened like every other URL of the computer, and each call takes a picture. Deleting the script ends the schedule (see the `exec` skill).

## Reference

**Accessor:** `client.browser`  |  **Import:** `import * as browser from 'hoody-sdk/browser'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.browser.artifacts.create()` returns `Promise<BrowserArtifactsCreateResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Services** (the ones the notes and examples above call most come first):

- `client.browser.page`: act, actMany, captureScreenshot, evaluate, exportPdf, extract, getHtml, getMarkdown, getScopedSnapshot, getSnapshot, getText, navigate, traverse, wait, saveScreenshot
- `client.browser.instances`: get, getDevtoolsUrls, launch, relaunch, restart, shutdown, start, stop
- `client.browser.cookies`: clear, list, setMany
- `client.browser.history`: clear, list, listAll, listIterator
- `client.browser.handoff`: complete, get, start
- `client.browser.kit`: getHealth, getStats
- `client.browser.tabs`: activate, close, list, open
- `client.browser.artifacts`: create, delete, download, get, list, readPdfText
- `client.browser.challenges`: list, setPolicy
- `client.browser.checkpoints`: delete, list
- `client.browser.contexts`: create, delete, list
- `client.browser.events`: list
- `client.browser.frames`: list
- `client.browser.logs`: listConsole, listNetwork
- `client.browser.operations`: get
- `client.browser.recordings`: delete, get, start, stop
- `client.browser.viewport`: get, set

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section when the name is there, else in the table below: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

| Parameter | In | Description |
|---|---|---|
| `browser_id` | query | Selects the instance: SDK and CLI clients send the request to the `browser-<N>` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-<N>` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | query | Controls instance creation behavior. Default mode: instances are created automatically. Set to `false` to prevent creation. When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `tabId` | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `instanceGeneration` | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `allowedOrigins` | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |

### `client.browser.page` (15) — Operations for interacting with browser tabs and content

#### `act` — Perform a native element action

```typescript
client.browser.page.act(data: BrowserPageActRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, operationId: string, action*: "click" | "fill" | "type" | "press" | "select" | "check" | "hover" | "scroll" | "drag" | "upload", target: Target, motion: "instant" | "smooth", to: Target, before: WaitCondition[], expect: { kind*: "popup" | "download" }[], dialog: DialogPolicy, value: string, delayMs: int, key: string, files: { artifactId*: string }[], values: string[], checked: bool, button: "left" | "middle" | "right"="left", clickCount: int=1, modifiers: ("Alt" | "Control" | "Meta" | "Shift")[], deltaX: number, deltaY: number, after: { condition: WaitCondition, observation*: "none" | "interactive" | "diff" }|null, point: { captureId*: string, x*: number, y*: number }, toPoint: { captureId*: string, x*: number, y*: number } }`

- Which endpoints each action takes (checked before anything runs, 400 otherwise): click, hover, fill, type, select and check need `target`; press takes an optional `target` (without one the key goes to the focused element); scroll takes an optional `target` and, without one, needs a non-zero `deltaX` or `deltaY`; drag needs `target` and `to`; upload needs `target` and `files`. …

**HTTP:** `POST /api/v1/browser/action`
**CLI:** `hoody browser act --action <action> --target-selector <target-selector>` (`--target-selector` is needed for every action except press and scroll, unless another target names the element: `--target-ref` with `--target-snapshot-id`, `--target-role`, `--target-label`, `--target-text`, `--target-placeholder` or `--target-test-id`)

---

#### `actMany` — Run a batch of action and wait steps on one tab

```typescript
client.browser.page.actMany(data: BrowserPageActManyRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, operationId: string, motion: "instant" | "smooth", steps*: ActionStep[] }`

- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted.
- `operationId` — … The same id with a different request is `409 OPERATION_CONFLICT` (`details.reason` `payload`); a repeat while the first is still running is `409 TAB_BUSY` with `details.operationId` and `details.state` `running`. …
- `motion` — How every action step of the batch is paced, unless the step sets its own `motion`: `instant` (input goes out at once, as before) or `smooth` (the pointer moves along a natural path to the point it acts on, and typing and key presses get varied timing). … A query `motion` is `400 VALIDATION_ERROR`.
- `steps` — 1 to 20 steps, run in order. An empty list or more than 20 steps is `400 VALIDATION_ERROR` (`details.limit` `steps`, `details.value` the number sent, `details.max` 20).

**HTTP:** `POST /api/v1/browser/actions`
**CLI:** `hoody browser actions run --steps <steps>`

---

#### `captureScreenshot` — Capture browser screenshot

```typescript
client.browser.page.captureScreenshot(options?: { browser_id?: string; start?: boolean; url?: string; tabId?: number; instanceGeneration?: string; format?: "png" | "jpeg" | "base64"; quality?: number; fullPage?: boolean; selector?: string; clip?: string; mask?: string; maskColor?: string; hide?: string; scale?: "device" | "css"; marks?: "interactive"; annotate?: boolean; operationTimeoutMs?: number; allowedOrigins?: string[] })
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
| `marks` | query | `interactive`: answer the marks JSON (see the description) instead of an image. Needs `format=base64`. The key's presence alone makes this a marks request: an empty or other value is a `400 VALIDATION_ERROR` naming `marks`, never a plain screenshot. With `marks`, `url`, `selector`, `clip`, `mask`, `hide` and `maskColor` are each a `400 VALIDATION_ERROR` naming the parameter (`mask` and `hide` are applied inside the page; take a plain screenshot with `mask` to keep private data out of an image), and so are `fullPage=true` and a `scale` other than `css`. A marks request never starts an instance (`404 NOT_FOUND` when none runs) and takes the tab gate (`409 TAB_BUSY`). It inherits the running instance's navigation scope, so `allowedOrigins` with `marks` is a `400 VALIDATION_ERROR` naming `allowedOrigins`, whatever its value. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`marks must not be repeated`). |
| `annotate` | query | Read only with `marks`: `true` adds `annotatedData`, a copy of the image with each mark's outline and number drawn off the page (never a second capture). `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `annotate`. Ignored without `marks`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`annotate must not be repeated`). |
| `operationTimeoutMs` | query `timeoutMs` | Read only with `marks`: the marks request's whole budget, its wait for the instance's other screenshots included (default 10000). A value outside 1–30000 is a `400 VALIDATION_ERROR`; the server bounds the request by `timeoutMs` + 5 s. Ignored without `marks` (a plain screenshot keeps its own 30 s bounds). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`). |

**Returns:** `Promise<ApiResponse<ArrayBuffer> | BrowserPageCaptureScreenshotResponse>` — the response Content-Type picks the branch, always under `.data`: JSON gives the parsed value, a binary type (or a non-text body sent as an attachment) an `ArrayBuffer`, and any other type, such as an HTML or plain-text body, a string, which the declared type does not list (narrow it before use)  |  **HTTP:** `GET /api/v1/browser/screenshot`
**CLI:** `hoody browser screenshots capture`

---

#### `evaluate` — Execute JavaScript (POST)

```typescript
client.browser.page.evaluate(data: BrowserPageEvaluateRequest, options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[] })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | Optional guard: the instance generation from /metadata (query, or a JSON body's key on POST). A mismatch is `409 INSTANCE_CHANGED` and the script does not run (also when no instance exists: `details.expected` is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |

**Body:** `{ script: string, tabId: int, scriptBase64: bool, instanceGeneration: string, timeoutMs: int=30000, allowedOrigins: string[] }`

- `tabId` — Tab to evaluate in (from `/tabs`; tab ids start at 1). Omitted: the active tab. Unknown → `404 TAB_NOT_FOUND`, malformed → `400`.
- `instanceGeneration` — Optional guard, as the query parameter: a stale one is `409 INSTANCE_CHANGED` and the script does not run.
- `timeoutMs` — Time limit for the script, in milliseconds (1 to 30000, default 30000). … Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`).
- `allowedOrigins` — … Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. … If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. …

**HTTP:** `POST /api/v1/browser/eval`
**CLI:** `hoody browser evaluate`

---

#### `exportPdf` — Export page as PDF

```typescript
client.browser.page.exportPdf(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; url?: string; format?: string; landscape?: boolean; printBackground?: boolean; margin?: string; allowedOrigins?: string[] })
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

#### `extract` — Extract structured rows from a tab

```typescript
client.browser.page.extract(data: BrowserPageExtractRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string|null, tabId: int, timeoutMs: int=10000, root: Target, rows*: Target, fields*: { [key: string]: ExtractField }, limit: int=100 }`

- Optional root must match exactly one element. With root, rows must omit frameId, ref and within. Otherwise rows may target a frame or use one unique within container. Zero containers or zero ordinary rows give an empty result. A missing required root or single row ref is an error.
- `tabId` — The id of an open tab, from /tabs (tab ids start at 1). Omit to use the active tab. An id no open tab has is 404 TAB_NOT_FOUND. Null is 400 VALIDATION_ERROR.
- `root` — Optional container for the rows. It must match exactly one element: none is 404 ELEMENT_NOT_FOUND and several are 409 AMBIGUOUS_TARGET. Rows are then matched inside it, and rows must omit frameId, ref and within.
- `rows` — The elements to read, one row per match in document order. … A ref reads that one element as the only row, and a ref that matches nothing is 404 ELEMENT_NOT_FOUND. frameId reads inside one frame, and within limits the rows to one container that must match at most once (none gives an empty result).
- `limit` — Most rows to return. Over 1000 is 400 VALIDATION_ERROR with details.limit rows.

**HTTP:** `POST /api/v1/browser/extract`
**CLI:** `hoody browser extract --fields <fields>`

---

#### `getHtml` — Get page HTML

```typescript
client.browser.page.getHtml(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[] })
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/browser/html`
**CLI:** `hoody browser html get`

---

#### `getMarkdown` — Get page as Markdown

```typescript
client.browser.page.getMarkdown(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; url?: string; onlyMainContent?: boolean; includeImages?: boolean; includeLinks?: boolean; frontmatter?: boolean; maxChars?: number; allowedOrigins?: string[] })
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
client.browser.page.getText(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[] })
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/browser/text`
**CLI:** `hoody browser text get`

---

#### `navigate` — Navigate to URL (POST)

```typescript
client.browser.page.navigate(data: BrowserPageNavigateRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[] })
```

**Body:** `{ url*: string, tabId: int, waitUntil: "commit" | "domcontentloaded" | "load"="load", timeoutMs: int, download: "cancel" | "collect"="cancel", instanceGeneration: string, active: bool=true, onlyIfNotExists: bool=false, ignoreGetParameters: bool=false, allowedOrigins: string[] }`

**HTTP:** `POST /api/v1/browser/browse`
**CLI:** `hoody browser navigate --url <url>`

---

#### `traverse` — Navigate tab history (back, forward, reload)

```typescript
client.browser.page.traverse(data: BrowserPageTraverseRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string, tabId: int, direction*: "back" | "forward" | "reload", waitUntil: "commit" | "domcontentloaded" | "load"="load", timeoutMs: int=10000, dialog: DialogPolicy }`

- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED. Empty string → 400 VALIDATION_ERROR; JSON null is treated as omitted.
- `tabId` — The tab to navigate, an open tab id from `/tabs`; tab ids start at 1. Omitted: the active tab. An id that no open tab has returns `404 TAB_NOT_FOUND` with `details.openTabs`. A malformed id (a negative or fractional number, `null`, `""` or an array) returns `400 VALIDATION_ERROR`.

**HTTP:** `POST /api/v1/browser/navigate`
**CLI:** `hoody browser traverse --direction <direction>`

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
client.browser.instances.get(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[] })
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

**Body:** `{ chromiumVersion: string, fingerprintId: string, useRemoteDebuggingPort: bool, remoteDebuggingPort: int, remoteDebuggingAddress: string, extensions: string[], extensionsDir: string, extensionsStoreIds: string[], proxyServer: string, proxyUsername: string, proxyPassword: string, proxyBypass: string, enableQuic: bool, enableDnsOverHttps: bool, dnsOverHttpsUrl: string, display: int | string, showBrowser: bool, sessionName: string, timezoneId: string, locale: string, userAgent: string, viewport: { width: int, height: int, deviceScaleFactor: number, screenWidth: int, screenHeight: int }|null, noViewport: bool, geolocation: { latitude: number, longitude: number, accuracy: number }, launchArguments: string[], browser: "chromium" | "firefox", firefoxVersion: string, firefoxExecutablePath: string, showDevtools: bool, userProfile: object, isMobile: bool, hasTouch: bool, colorScheme: "light" | "dark" | "no-preference", reducedMotion: "reduce" | "no-preference", forcedColors: "active" | "none", permissions: string[], webrtcPolicy: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp", expectedGeneration: string, stealth: bool, iframe: bool, iframe_url: string, maximize_new_windows: bool, extraHTTPHeaders: { [key: string]: string }, allowedOrigins: string[], checkpointId: string, defaultMotion: "instant" | "smooth" }`

**HTTP:** `POST /api/v1/browser/start`
**CLI:** `hoody browser launch`

---

#### `relaunch` — Restart browser instance (options in a JSON body)

```typescript
client.browser.instances.relaunch(data?: BrowserInstancesRelaunchRequest, options?: { browser_id?: string; start?: boolean })
```

**Body:** `{ start: bool, chromiumVersion: string, fingerprintId: string, useRemoteDebuggingPort: bool, remoteDebuggingPort: int, remoteDebuggingAddress: string, extensions: string[], extensionsDir: string, extensionsStoreIds: string[], proxyServer: string, proxyUsername: string, proxyPassword: string, proxyBypass: string, enableQuic: bool, enableDnsOverHttps: bool, dnsOverHttpsUrl: string, display: int | string, showBrowser: bool, sessionName: string, timezoneId: string, locale: string, userAgent: string, viewport: { width: int, height: int, deviceScaleFactor: number, screenWidth: int, screenHeight: int }|null, noViewport: bool, geolocation: { latitude: number, longitude: number, accuracy: number }, launchArguments: string[], browser: "chromium" | "firefox", firefoxVersion: string, firefoxExecutablePath: string, showDevtools: bool, userProfile: object, isMobile: bool, hasTouch: bool, colorScheme: "light" | "dark" | "no-preference", reducedMotion: "reduce" | "no-preference", forcedColors: "active" | "none", permissions: string[], webrtcPolicy: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp", expectedGeneration: string, unset: string[], stealth: bool, iframe: bool, iframe_url: string, maximize_new_windows: bool, extraHTTPHeaders: { [key: string]: string }, allowedOrigins: string[], checkpointId: string, defaultMotion: "instant" | "smooth" }`

**HTTP:** `POST /api/v1/browser/restart`
**CLI:** `hoody browser relaunch`

---

#### `restart` — Restart browser instance

```typescript
client.browser.instances.restart(options?: { browser_id?: string; start?: boolean; chromiumVersion?: string; fingerprintId?: string; useRemoteDebuggingPort?: boolean; remoteDebuggingPort?: number; remoteDebuggingAddress?: string; extensions?: string; extensionsDir?: string; extensionsStoreIds?: string; proxyServer?: string; proxyUsername?: string; proxyPassword?: string; proxyBypass?: string; enableQuic?: boolean; enableDnsOverHttps?: boolean; dnsOverHttpsUrl?: string; display?: number | string; showBrowser?: boolean; sessionName?: string; timezoneId?: string; locale?: string; userAgent?: string; viewport?: string; noViewport?: boolean; geolocation?: string; launchArguments?: string[]; browser?: "chromium" | "firefox"; firefoxVersion?: string; firefoxExecutablePath?: string; showDevtools?: boolean; userProfile?: Record<string, unknown>; isMobile?: boolean; hasTouch?: boolean; colorScheme?: "light" | "dark" | "no-preference"; reducedMotion?: "reduce" | "no-preference"; forcedColors?: "active" | "none"; permissions?: string[]; webrtcPolicy?: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp"; expectedGeneration?: string; unset?: string; stealth?: boolean; iframe?: boolean; iframe_url?: string; maximize_new_windows?: boolean; allowedOrigins?: string[]; checkpointId?: string; defaultMotion?: "instant" | "smooth" })
```

| Parameter | In | Description |
|---|---|---|
| `chromiumVersion` | query | Chromium/Chrome version selection for the instance. This option applies only when `browser=chromium`. Supported formats: Full version: `136.0.7103.113`; Major version: `136` (the build supplied with the computer when it has that major, else a known stable patch for the current OS); Channel tag: `stable`, `beta`, `dev`, `canary` Any other value is a `400 VALIDATION_ERROR` naming `chromiumVersion`. A full version that no download source has is a `400 VALIDATION_ERROR` too, answered once the download is refused. A major version with no known build is treated as if omitted. Omitted, the server uses the Chrome major of a `userAgent` you pass, and otherwise the Chrome build supplied with the computer: the stable build from its last successful update, so it starts without a download. It may lag the newest stable, and `browserFullVersion` in the metadata reports the version that started. If the computer has no supplied build, the server resolves the current `stable` build. Pass `stable` (or a version) to resolve it when the instance starts; a build the computer does not have is downloaded on first use. The request **blocks** until the requested browser build is available on the server. |
| `fingerprintId` | query | Base fingerprint profile id. The server uses the `context` and `launch` defaults of the configured fingerprint profile with this id, then applies any request overrides over them (top-level options and `userProfile` values both win over the profile). An unknown id starts with an empty profile. The id is 1-64 letters, digits, `-` or `_`; any other value is `400 VALIDATION_ERROR`. |
| `useRemoteDebuggingPort` | query | If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. When omitted, the instance keeps its setting. |
| `remoteDebuggingPort` | query | Ignored. The kit always assigns the DevTools port itself (a caller-supplied value is never honoured, for isolation); read the assigned URLs from `/devtools-url` or the instance metadata. Kept only so older clients do not fail validation. |
| `remoteDebuggingAddress` | query | Interface address to ask of the browser for the DevTools port: a host name or IPv4 address (`400 VALIDATION_ERROR` naming `remoteDebuggingAddress` otherwise). Empty means not set. Current Chrome ignores it and listens on `127.0.0.1` only; the metadata's `remoteDebuggingAddress` is the address really in use. Connect through the URLs `/devtools-url` returns. |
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
| `launchArguments` | query | Additional Chromium/Firefox command-line arguments. Pass the query key repeatedly (`launchArguments=--a&launchArguments=--b`) or a single JSON array string (`launchArguments=["--a","--b"]`); every value is kept. Entries must be strings without a NUL character (400 otherwise). On Chromium, every entry must be a switch (`--name` or `--name=value`) that does not open a page: a positional URL or path and `--app` are refused, because a startup page loads before the browser's local-file block is in place. A kit started with local-file access enabled accepts `--app`. On every engine an entry that is not a switch is refused, and so are `--user-data-dir` and `--remote-debugging-pipe` on Chromium and `-profile` and `-juggler` on Firefox, which the kit manages itself (`400 VALIDATION_ERROR`). Chromium switches that name a program, library or file for the browser to run, load or write are refused whatever the kit's settings (`400 VALIDATION_ERROR`): every `--*-cmd-prefix`, `--*-launcher`, `--*-path`, `--*-dir`, `--*-file` and `--*-file-name`, `--load-apps`, `--load-and-launch-app`, `--pack-extension`, `--pack-extension-key`, `--webrtc-event-logging`, `--csd-debug-feature-directory`, `--browser-subprocess-path`, `--load-extension` and `--disable-extensions-except` (use `extensions`), `--register-pepper-plugins`, `--ppapi-flash-path`, `--log-file`, `--log-net-log`, `--trace-startup-file`, `--crash-dumps-dir`, `--trace-to-file`, `--trace-to-file-name`, `--disk-cache-dir`, `--ssl-key-log-file`, `--trace-config-file`, `--screenshot`, `--print-to-pdf`, `--custom-devtools-frontend`, `--export-uma-logs-to-file`, `--export-ukm-logs-to-file`, `--dump-browser-histograms`, `--enable-tracing-output`, `--local-sync-backend-dir`, and a `--js-flags` that passes V8 a flag that writes files (`--logfile`, `--log` and `--log-*`, `--prof*`, `--perf-*`, `--trace-turbo*`, `--redirect-code-traces*`, `--ll-prof`, `--gc-fake-mmap`, any `--*-file`, `--*-file-name`, `--*-filename`, `--*-path` or `--*-dir`); other V8 flags such as `--expose-gc` are accepted. On Firefox, flags that open a remote-control listener are refused the same way: `-marionette`, `--remote-debugging-port`, `--remote-allow-*`, `--start-debugger-server`, `--jsdebugger`, `--wait-for-jsdebugger` (one or two dashes, any case). |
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
| `webrtcPolicy` | query | Which network addresses WebRTC may use, so a page cannot read the computer's local or real address through it: `default` (the browser's own behaviour), `default_public_and_private_interfaces` (only the default route's interfaces), `default_public_interface_only` (only the default route's public address; no local addresses), `disable_non_proxied_udp` (no UDP that does not go through the proxy; WebRTC then needs a proxy to connect). Any other value is `400 VALIDATION_ERROR`. Chromium gets the `--webrtc-ip-handling-policy` switch, and its older name `--force-webrtc-ip-handling-policy`, added to your `launchArguments` (an entry of your own with either name next to `webrtcPolicy` is `400 VALIDATION_ERROR`; one from a fingerprint profile is replaced). Firefox gets the closest `media.peerconnection.ice.*` preferences (`default_address_only`, `no_host`, `proxy_only_if_behind_proxy`, `proxy_only`). Omitted, nothing is changed. |
| `unset` | query | Launch options to clear on this restart instead of inheriting them: a comma-separated list of option names (`unset=proxyServer,userAgent`; in a JSON body, an array of names). A cleared option takes the value it has when never set (the fingerprint profile's, else the default a fresh `/start` sends: `unset=stealth` is stealth again). Every launch option can be cleared, by its name or an alias (`noViewport` clears `viewport`, `quic` and `disableQuic` clear `enableQuic`, `doh` and `disableDnsOverHttps` clear `enableDnsOverHttps`, `dohUrl` clears `dnsOverHttpsUrl`). Clearing any Chrome version spelling (`chromiumVersion`, `chromeVersion`, `chromiumChannel`, `chromiumBuildId`) clears all four, and clearing `proxyServer` also clears `proxyUsername`, `proxyPassword` and `proxyBypass`. A name that is not a launch option (routing keys such as `browser_host`, `browser_port`, request controls such as `start`), an option this request also sets, or a JSON `null`, is `400 VALIDATION_ERROR` before anything stops. The cleared options are removed before the merge, and the merged result gets the usual checks before the running instance is stopped. Only on `/restart` (on `/start` it is `400 VALIDATION_ERROR`). Clearing `allowedOrigins` returns to the server's own origin list, or to no scope when the server has none. Clearing `checkpointId` starts with temporary storage and keeps the old checkpoint. Clearing `defaultMotion` returns to `instant`. |
| `stealth` | query | Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. When omitted, the instance keeps its setting. Bare `?stealth` is treated as `true`. |
| `iframe` | query | The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. When omitted, the instance keeps its setting. |
| `iframe_url` | query | Explicit URL for the display iframe. |
| `maximize_new_windows` | query | Control the `maximize_new_windows` flag stamped onto the generated display URL (always explicit `true`/`false`); when true the hoody-display client opens new top-level app windows maximized. When omitted, the instance keeps its setting. |
| `checkpointId` | query | Saved browser state to launch with, named by the caller: `cp_` followed by 32 lowercase hexadecimal digits. Only /start, /restart and /launch-preview accept it. Needs checkpoint storage on the server: `GET /checkpoints` answers `enabled: false` when there is none, and a `checkpointId` is then `400 VALIDATION_ERROR`. The first launch with a new name creates the checkpoint. Omit it to keep the running instance's choice on reuse or restart. A checkpoint holds one browser family and belongs to at most one instance at a time (`409 CHECKPOINT_IN_USE`). |
| `defaultMotion` | query | How `/action` and `/actions` pace input on this instance when a request does not say: `instant` (the default: input goes out at once) or `smooth` (natural pointer paths and varied typing and key timing; see `motion` on `POST /action`). A request's own `motion` wins. Launch option of `/start`, `/restart` and `/launch-preview` only (on any other route that addresses an instance it is `400 VALIDATION_ERROR`; `/stop`, `/shutdown`, `/devtools-url` and the server-wide routes ignore it); not taken from a fingerprint profile or `userProfile`. On a running instance, omit it to keep the current setting; a different explicit value on `/start` is `409 REQUIRES_RESTART` (an instance that never set it counts as `instant`). On `/restart`, omitted keeps the current setting and `unset=defaultMotion` returns to `instant`. Repeating it in the query is `400 VALIDATION_ERROR`, even when a JSON body sets it. |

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
client.browser.instances.start(options?: { browser_id?: string; chromiumVersion?: string; fingerprintId?: string; useRemoteDebuggingPort?: boolean; remoteDebuggingPort?: number; remoteDebuggingAddress?: string; extensions?: string; extensionsDir?: string; extensionsStoreIds?: string; proxyServer?: string; proxyUsername?: string; proxyPassword?: string; proxyBypass?: string; enableQuic?: boolean; enableDnsOverHttps?: boolean; dnsOverHttpsUrl?: string; display?: number | string; showBrowser?: boolean; sessionName?: string; timezoneId?: string; locale?: string; userAgent?: string; viewport?: string; noViewport?: boolean; geolocation?: string; launchArguments?: string[]; browser?: "chromium" | "firefox"; firefoxVersion?: string; firefoxExecutablePath?: string; showDevtools?: boolean; userProfile?: Record<string, unknown>; isMobile?: boolean; hasTouch?: boolean; colorScheme?: "light" | "dark" | "no-preference"; reducedMotion?: "reduce" | "no-preference"; forcedColors?: "active" | "none"; permissions?: string[]; webrtcPolicy?: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp"; expectedGeneration?: string; stealth?: boolean; iframe?: boolean; iframe_url?: string; maximize_new_windows?: boolean; allowedOrigins?: string[]; checkpointId?: string; defaultMotion?: "instant" | "smooth" })
```

| Parameter | In | Description |
|---|---|---|
| `useRemoteDebuggingPort` | query | If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. |
| `extensionsStoreIds` | query | Comma-separated list (or JSON array string) of Chrome Web Store extension IDs to download and load. Requires `showBrowser=true` and works only with `browser=chromium`. Each ID is 32 letters from `a` to `p`; anything else, or an ID the store does not offer, is a `400 VALIDATION_ERROR`. Downloads of the same extension are serialized across instances; an instance that waits more than 5 minutes for another instance's download fails with a "try again later" error. |
| `proxyServer` | query | Proxy server for browser traffic: an `http://`, `https://`, `socks4://`, `socks5://` or `socks5h://` URL with a host, or `socks://` on Chromium only; anything else is `400 VALIDATION_ERROR`. On Firefox a SOCKS URL needs its port (Firefox has no default SOCKS port). `socks5h://` is passed to the browser as `socks5://`, which resolves hostnames through the proxy too. Credentials in the URL itself (`user:pass@`) are `400 VALIDATION_ERROR`: send them as `proxyUsername` and `proxyPassword`. It replaces a proxy set in the fingerprint profile. Example: `socks5://127.0.0.1:9050` |
| `enableQuic` | query | Enable QUIC/HTTP3 transport. Defaults to `false` (QUIC blocked). Use `enableQuic=true` to re-enable QUIC. |
| `enableDnsOverHttps` | query | Enable DNS-over-HTTPS for browser DNS resolution. Defaults to `true`. The browser then asks the resolver of `dnsOverHttpsUrl` and no other: `localhost` and names in the computer's `/etc/hosts` still open, but names only the computer's own DNS knows do not, and nothing resolves while the resolver cannot be reached. `false` uses the computer's own DNS. With a proxy, the proxy resolves the names of pages. |
| `dnsOverHttpsUrl` | query | DoH resolver URL (HTTPS only, without a user name or password: `400 VALIDATION_ERROR`). Chromium keeps it in the browser's profile, so a checkpoint holds it too. Defaults to Cloudflare: `https://cloudflare-dns.com/dns-query`. |
| `showBrowser` | query | Whether to run the browser headful (visible). Defaults to `true`. |
| `noViewport` | query | Set to `true` to disable fixed-viewport emulation (alias for `viewport=null`). The page then resizes with the browser window instead of being pinned to an emulated resolution. Cannot be combined with a fixed `viewport` object. |
| `browser` | query | Browser engine to use (`chromium` or `firefox`). The raw HTTP query also accepts `chrome` as an alias of `chromium`; the SDK and the CLI accept only `chromium` and `firefox`. Fixed for the life of the instance. |
| `showDevtools` | query | Whether to open DevTools for every tab on launch (headful Chromium only) |
| `stealth` | query | Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. Defaults to `true`. Bare `?stealth` is treated as `true`. |
| `iframe` | query | The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. |
| `iframe_url` | query | Explicit URL for the display iframe. If not provided, the URL is auto-detected from the Host header subdomain pattern. |
| `maximize_new_windows` | query | Control the `maximize_new_windows` flag stamped onto generated display URLs (iframe pages, status pages, `iframe_url` metadata). The flag is always explicit (`true` or `false`); when true the hoody-display client opens new top-level app windows maximized. Enabled by default; set to `false` to keep the display client's centered default-size placement (the explicit `false` also overrides a display-side `default-settings.txt` enable). Explicit `iframe_url` values are never modified. |

**Parameters described under `restart`:** `chromiumVersion`, `fingerprintId`, `remoteDebuggingPort`, `remoteDebuggingAddress`, `extensions`, `extensionsDir`, `proxyUsername`, `proxyPassword`, `proxyBypass`, `display`, `sessionName`, `timezoneId`, `locale`, `userAgent`, `viewport`, `geolocation`, `launchArguments`, `firefoxVersion`, `firefoxExecutablePath`, `userProfile`, `isMobile`, `hasTouch`, `colorScheme`, `reducedMotion`, `forcedColors`, `permissions`, `webrtcPolicy`, `checkpointId`, `defaultMotion`.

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
client.browser.cookies.clear(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; contextId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | Optional guard: the instance generation from /metadata (query or JSON body). A mismatch is `409 INSTANCE_CHANGED` and no cookie is removed (also when no instance exists: `details.expected` is null), so a clear meant for an instance that was since replaced does not sign its replacement out. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |
| `contextId` | query | The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). (query or JSON body; the body value wins) |

**HTTP:** `DELETE /api/v1/browser/cookies`
**CLI:** `hoody browser cookies clear`

---

#### `list` — Get cookies

```typescript
client.browser.cookies.list(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; url?: string; allowedOrigins?: string[]; contextId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `url` | query | Filter cookies by URL: only the cookies a browser would send to it (host-only cookies match their exact host, a path matches at a `/` boundary; a `wss` URL gets what the `https` URL gets, Secure cookies included, and `ws` what `http` gets). An empty or relative value, or a scheme other than `http`, `https`, `ws` and `wss`, is a `400 VALIDATION_ERROR`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`): the server's rule is on the key, not on the operation, so it applies here too even though this parameter is declared inline rather than shared. |
| `contextId` | query | The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). |

**HTTP:** `GET /api/v1/browser/cookies`
**CLI:** `hoody browser cookies list`

---

#### `setMany` — Set cookies

```typescript
client.browser.cookies.setMany(data: BrowserCookiesSetManyRequest, options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[] })
```

**Body:** `{ cookies*: { name*: string, value*: string, url: string, domain: string, path: string, expires: number, httpOnly: bool, secure: bool, sameSite: "Strict" | "Lax" | "None", partitionKey: string, _crHasCrossSiteAncestor: bool }[], instanceGeneration: string|null, allowedOrigins: string[], contextId: string|null }`

- `instanceGeneration` — Optional generation from /metadata or /start. The body overrides the query. An empty string is 400 VALIDATION_ERROR. A JSON null means no guard. A mismatch is 409 INSTANCE_CHANGED and no cookies are set.
- `allowedOrigins` — … Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. … If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. …
- `contextId` — The browser context to use: `ctx_default` (as omitted or JSON `null`), or an id from `POST /api/v1/browser/contexts`. Empty or malformed is `400 VALIDATION_ERROR`; an id of an earlier instance `409 INSTANCE_CHANGED`; a context that is gone `404 CONTEXT_NOT_FOUND`.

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

### `client.browser.handoff` (3) — Hand a visible browser to a person and take it back

#### `complete` — Return control to the agent

```typescript
client.browser.handoff.complete(data: BrowserHandoffCompleteRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000, handoffId*: string }`

- `instanceGeneration` — Optional generation guard: a value that is not the running instance's generation is 409 INSTANCE_CHANGED. Empty is invalid. JSON null omits the guard.

**HTTP:** `POST /api/v1/browser/handoff/complete`
**CLI:** `hoody browser handoff complete <handoffId>`

---

#### `get` — Read the active or latest handoff

```typescript
client.browser.handoff.get(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | Optional generation guard: a value that is not the running instance's generation is 409 INSTANCE_CHANGED. Empty is invalid. JSON null omits the guard. |
| `operationTimeoutMs` | query `timeoutMs` | Milliseconds this call may take (1 to 30000, default 10000). |

**HTTP:** `GET /api/v1/browser/handoff`
**CLI:** `hoody browser handoff get`

---

#### `start` — Hand a visible browser to a person

```typescript
client.browser.handoff.start(data?: BrowserHandoffStartRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000, tabId: int, reason: "verification" | "approval" | "other"="other", private: bool=false, expiresInMs: int=600000 }`

- `instanceGeneration` — Optional generation guard: a value that is not the running instance's generation is 409 INSTANCE_CHANGED. Empty is invalid. JSON null omits the guard.

**HTTP:** `POST /api/v1/browser/handoff`
**CLI:** `hoody browser handoff start`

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
client.browser.tabs.activate(data: BrowserTabsActivateRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[] })
```

**Body:** `{ tabId*: int, instanceGeneration: string }`

- Other keys are refused (`400 VALIDATION_ERROR`, `Unsupported body keys: …`).
- `instanceGeneration` — A mismatch is `409 INSTANCE_CHANGED`.

**HTTP:** `POST /api/v1/browser/tab/activate`
**CLI:** `hoody browser tabs activate --tab-id <tab-id>`

---

#### `close` — Close a browser tab

```typescript
client.browser.tabs.close(data?: BrowserTabsCloseRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[] })
```

**Body:** `{ tabId: int, instanceGeneration: string, allowedOrigins: string[] }`

- `instanceGeneration` — … Tab ids start again at 1 in every new instance, so a close meant for an instance that was since replaced would close a tab of its replacement: a mismatch is `409 INSTANCE_CHANGED` and nothing is closed (also when no instance exists: `details.expected` is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). …
- `allowedOrigins` — … Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. … If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. …

**HTTP:** `POST /api/v1/browser/tab/close`
**CLI:** `hoody browser tabs close`

---

#### `list` — List browser tabs

```typescript
client.browser.tabs.list(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[] })
```

**HTTP:** `GET /api/v1/browser/tabs`
**CLI:** `hoody browser tabs list`

---

#### `open` — Open a new tab

```typescript
client.browser.tabs.open(data?: BrowserTabsOpenRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[] })
```

**Body:** `{ url: string, active: bool=true, waitUntil: "commit" | "domcontentloaded" | "load", timeoutMs: int, instanceGeneration: string, contextId: string|null }`

- Other keys are refused (`400 VALIDATION_ERROR`, `Unsupported body keys: …`).
- `instanceGeneration` — As on `/browse`: a mismatch is `409 INSTANCE_CHANGED`.
- `contextId` — The browser context to use: `ctx_default` (as omitted or JSON `null`), or an id from `POST /api/v1/browser/contexts`. Empty or malformed is `400 VALIDATION_ERROR`; an id of an earlier instance `409 INSTANCE_CHANGED`; a context that is gone `404 CONTEXT_NOT_FOUND`.

**HTTP:** `POST /api/v1/browser/tab/new`
**CLI:** `hoody browser tabs open`

---

### `client.browser.artifacts` (6) — Files the instance holds (create, list, get, download, delete, the text of a PDF)

**Shared parameters of `client.browser.artifacts`:**

| Parameter | In | Description |
|---|---|---|
| `operationTimeoutMs` | query `timeoutMs` | Budget for the whole operation in milliseconds (1 to 30000, default 10000); the server bounds the request by `timeoutMs` plus 5 s. A plain integer. Repeating this key in the query string is `400 VALIDATION_ERROR`. |
| `artifactId` | path | The artifact's id (`art_` and 32 lowercase hex digits), from `POST /artifacts`, `GET /artifacts` or a collected download. Any other form is `400 VALIDATION_ERROR` (`details.field` `artifactId`). |

#### `create` — Store a file as an artifact

```typescript
client.browser.artifacts.create(data: BrowserArtifactsCreateRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000, name*: string, mimeType: string="application/octet-stream", contentBase64*: string }`

- Other keys are refused (`400 VALIDATION_ERROR`), the instance address (`browser_host`, `browser_port`) included: address the instance in the query.
- `instanceGeneration` — Optional generation from /metadata or /start; a mismatch, or no running instance, is `409 INSTANCE_CHANGED` and nothing is changed. Overrides the query. An empty string is `400 VALIDATION_ERROR`; a JSON null means no guard.
- `name` — Non-empty filename (<= 1024 raw chars; sanitized to <= 128 code points, separators stripped; '.' and '..' refused).
- `mimeType` — The file's media type, a lowercase `type/subtype` token. The server lowercases a value and cuts its parameters (`; charset=…`) before it checks and stores it; anything else is `400 VALIDATION_ERROR`. The content is never inspected.
- `contentBase64` — The file's bytes as strict RFC 4648 base64: the standard alphabet with padding, no line breaks or spaces. Decoded, at most 67108864 bytes (64 MiB); the whole request body at most 25165824 bytes (24 MiB) by default, which holds a little less than 18 MiB decoded.

**HTTP:** `POST /api/v1/browser/artifacts`
**CLI:** `hoody browser artifacts create --name <name> --content-base64 <content-base64>`

---

#### `delete` — Delete an artifact

```typescript
client.browser.artifacts.delete(artifactId: string, data?: BrowserArtifactsDeleteRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000 }`

- Optional. Other keys are refused (`400 VALIDATION_ERROR`), the instance address (`browser_host`, `browser_port`) included: address the instance in the query.

**Body fields described under `create`:** `instanceGeneration`.

**HTTP:** `DELETE /api/v1/browser/artifacts/{artifactId}`
**CLI:** `hoody browser artifacts delete <artifactId>`

---

#### `download` — Download an artifact's bytes

```typescript
client.browser.artifacts.download(artifactId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `GET /api/v1/browser/artifacts/{artifactId}/content`
**CLI:** `hoody browser artifacts download <artifactId>`

---

#### `get` — Read an artifact's record

```typescript
client.browser.artifacts.get(artifactId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**HTTP:** `GET /api/v1/browser/artifacts/{artifactId}`
**CLI:** `hoody browser artifacts get <artifactId>`

---

#### `list` — List the stored artifacts

```typescript
client.browser.artifacts.list(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; kind?: "upload" | "download" | "recording" })
```

| Parameter | In | Description |
|---|---|---|
| `kind` | query | List only artifacts of this kind. Any other value, or repeating this key, is `400 VALIDATION_ERROR`. |

**HTTP:** `GET /api/v1/browser/artifacts`
**CLI:** `hoody browser artifacts list`

---

#### `readPdfText` — Read the text of a PDF artifact

```typescript
client.browser.artifacts.readPdfText(data: BrowserArtifactsReadPdfTextRequest, options?: { browser_id?: string })
```

**Body:** `{ artifactId*: string, pages: int[]|null, maxChars: int=100000, timeoutMs: int=10000, instanceGeneration: string|null }`

- `pages` — … Each entry is a plain JSON integer (`3`, never `3.0`, `"3"` or `null`); a bad or repeated entry is a `400 VALIDATION_ERROR` with `details.field` `pages[i]` (for a repeat, the later index). A page past the end of the document is a `400 VALIDATION_ERROR` with `details.field` `pages` and `details.pageCount`. Omitted or null: every page, at most 2000 in one call.
- `instanceGeneration` — From /metadata or /start. A different generation, or no instance running, is `409 INSTANCE_CHANGED` and nothing is read. An empty string is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`); JSON null means no check.

**HTTP:** `POST /api/v1/browser/pdf-text`
**CLI:** `hoody browser artifacts pdftext read <artifactId>`

---

### `client.browser.challenges` (2) — CAPTCHAs and bot challenges on a tab (list, set the policy)

#### `list` — List the CAPTCHAs and bot challenges on a tab

```typescript
client.browser.challenges.list(options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value, or in a JSON body a value that is not a string, is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`); JSON null means no guard. |
| `operationTimeoutMs` | query `timeoutMs` | Budget in milliseconds (1 to 30000, default 10000). A value over 30000 is `400 VALIDATION_ERROR` with `details.limit` `timeoutMs`, `details.value` and `details.max` 30000, whether or not an instance runs. |

**HTTP:** `GET /api/v1/browser/challenges`
**CLI:** `hoody browser challenges list`

---

#### `setPolicy` — Watch a tab for CAPTCHAs, or hand them to a person

```typescript
client.browser.challenges.setPolicy(data: BrowserChallengesSetPolicyRequest, options?: { browser_id?: string })
```

**Body:** `{ onChallenge*: "off" | "report" | "handoff", tabId: int, instanceGeneration: string|null, timeoutMs: int=10000 }`

- `onChallenge` — Body only (in the query it is `400 VALIDATION_ERROR`, even when the body also has it): `off`, `report` or `handoff`.
- `instanceGeneration` — Optional generation guard (`409 INSTANCE_CHANGED` on a mismatch). Empty or not a string is `400 VALIDATION_ERROR`; JSON null means no guard.
- `timeoutMs` — Budget in milliseconds (1 to 30000, default 10000). A value over 30000 is `400 VALIDATION_ERROR` with `details.limit` `timeoutMs`, `details.value` and `details.max` 30000, whether or not an instance runs.

**HTTP:** `POST /api/v1/browser/challenges`
**CLI:** `hoody browser challenges policy set --on-challenge <on-challenge>`

---

### `client.browser.checkpoints` (2) — Browser checkpoints

#### `delete` — Delete a stopped checkpoint

```typescript
client.browser.checkpoints.delete(checkpointId: string, data?: BrowserCheckpointsDeleteRequest, options?: { browser_id?: string; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `checkpointId` | path | The checkpoint to delete: `cp_` followed by 32 lowercase hexadecimal digits. |
| `operationTimeoutMs` | query `timeoutMs` | Time budget for this request in milliseconds, 1 to 30000 (default 10000). When it runs out the answer is `504 TIMEOUT`. |

**Body:** `{ timeoutMs: int=10000 }`

**HTTP:** `DELETE /api/v1/browser/checkpoints/{checkpointId}`
**CLI:** `hoody browser checkpoints delete <checkpointId>`

---

#### `list` — List browser checkpoints

```typescript
client.browser.checkpoints.list(options?: { browser_id?: string; afterCheckpointId?: string; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `afterCheckpointId` | query | Paging cursor: list only checkpoints whose ID sorts after this one. Send the previous page's `nextAfterCheckpointId`; omit it for the first page. |
| `operationTimeoutMs` | query `timeoutMs` | Time budget for this request in milliseconds, 1 to 30000 (default 10000). When it runs out the answer is `504 TIMEOUT`. |

**HTTP:** `GET /api/v1/browser/checkpoints`
**CLI:** `hoody browser checkpoints list`

---

### `client.browser.contexts` (3) — Browser contexts

#### `create` — Create a browser context

```typescript
client.browser.contexts.create(data?: BrowserContextsCreateRequest, options?: { browser_id?: string })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000 }`

- `instanceGeneration` — Optional guard: the generation from /metadata. A JSON `null` is no guard. An empty value is `400 VALIDATION_ERROR`; a mismatch is `409 INSTANCE_CHANGED`.

**HTTP:** `POST /api/v1/browser/contexts`
**CLI:** `hoody browser contexts create`

---

#### `delete` — Delete a browser context

```typescript
client.browser.contexts.delete(contextId: string, data?: BrowserContextsDeleteRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `contextId` | path | The id `POST /contexts` returned. A malformed id is `400 VALIDATION_ERROR`; `ctx_default` is `400 VALIDATION_ERROR` (it cannot be deleted). |
| `operationTimeoutMs` | query `timeoutMs` | The operation's budget in milliseconds (1 to 30000, default 10000). A value outside the range, not a whole number, or a repeated query key is `400 VALIDATION_ERROR`. |

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000 }`

- `instanceGeneration` — Optional guard: the generation from /metadata. A JSON `null` is no guard. An empty value is `400 VALIDATION_ERROR`; a mismatch is `409 INSTANCE_CHANGED`.

**HTTP:** `DELETE /api/v1/browser/contexts/{contextId}`
**CLI:** `hoody browser contexts delete <contextId>`

---

#### `list` — List browser contexts

```typescript
client.browser.contexts.list(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**Parameters described under `delete`:** `operationTimeoutMs`.

**HTTP:** `GET /api/v1/browser/contexts`
**CLI:** `hoody browser contexts list`

---

### `client.browser.events` (1) — Browser events of a tab

#### `list` — Read or wait for browser events

```typescript
client.browser.events.list(options?: { browser_id?: string; instanceGeneration?: string; after?: string; tabId?: number; type?: "tab.opened" | "tab.closed" | "tab.crashed" | "tab.navigated" | "dialog.dismissed" | "network.request" | "network.response" | "network.finished" | "network.failed" | "action.settled" | "upload.chooser_cancelled" | "challenge.detected" | "challenge.cleared" | "context.created" | "context.closed" | "recording.started" | "recording.paused" | "recording.resumed" | "recording.stopped"; limit?: number; operationTimeoutMs?: number; waitMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | The `instanceGeneration` from /metadata or /start. When given, the read runs only on that instance (`409 INSTANCE_CHANGED` otherwise), in addition to the check of `after`. An empty value is `400 VALIDATION_ERROR`. |
| `after` | query | Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance and inherits the running instance's navigation scope: `allowedOrigins` with a cursor is a `400 VALIDATION_ERROR` naming `allowedOrigins`. |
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
client.browser.logs.listConsole(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; type?: string; since?: string; clear?: boolean; allowedOrigins?: string[]; after?: string; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | Optional guard: the instance generation from /metadata. A mismatch is `409 INSTANCE_CHANGED` and nothing is read or cleared (also when no instance exists: `details.expected` is null), so a `clear=true` meant for an instance that was since replaced does not empty its replacement's buffer. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |
| `type` | query | Filter by message type (log, error, warning, info, etc.). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`type must not be repeated`). |
| `since` | query | Only return entries at or after this time: an ISO 8601 date or date-time, like `2026-10-05T12:00:00Z`. Omitted or empty means no time filter. Any other value (an epoch number, a word like `yesterday`) is a `400 VALIDATION_ERROR` naming `since`, never an unfiltered list. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`since must not be repeated`). |
| `clear` | query | Clear the buffer after reading. `true` clears it; `false`, an empty value or omitting it leaves it. Any other value is a `400 VALIDATION_ERROR` naming `clear`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clear must not be repeated`). With a limit, clear only through nextCursor. Without a limit, clear all rows including staged observations. The returned page precedes clearing. |
| `after` | query | Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance and inherits the running instance's navigation scope: `allowedOrigins` with a cursor is a `400 VALIDATION_ERROR` naming `allowedOrigins`. |
| `limit` | query | Limit matching rows. Empty means the default. |

**HTTP:** `GET /api/v1/browser/console`
**CLI:** `hoody browser logs console list`

---

#### `listNetwork` — Get network logs

```typescript
client.browser.logs.listNetwork(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; since?: string; clear?: boolean; allowedOrigins?: string[]; after?: string; limit?: number })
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

### `client.browser.recordings` (4) — Event timelines of an instance

**Shared parameters of `client.browser.recordings`:**

| Parameter | In | Description |
|---|---|---|
| `recordingId` | path | Opaque generation-scoped recording identifier returned by POST /recordings (rec_ + 16 generation hex + 32 random hex). Malformed → 400 VALIDATION_ERROR; another generation's id → 409 INSTANCE_CHANGED; missing or being deleted in the current generation → 404 RECORDING_NOT_FOUND. |
| `instanceGeneration` | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated); a JSON body property of the same name overrides the query. |
| `operationTimeoutMs` | query `timeoutMs` | Request deadline in ms (1 to 30000, default 10000; a JSON body property overrides the query). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). |

#### `delete` — Delete a recording

```typescript
client.browser.recordings.delete(recordingId: string, data?: BrowserRecordingsDeleteRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000 }`

- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED; an empty string → 400 VALIDATION_ERROR; null is read as omitted. Overrides the query.

**HTTP:** `DELETE /api/v1/browser/recordings/{recordingId}`
**CLI:** `hoody browser recordings delete <recordingId>`

---

#### `get` — Read a recording

```typescript
client.browser.recordings.get(recordingId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `instanceGeneration` | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated). |
| `operationTimeoutMs` | query `timeoutMs` | Request deadline in ms (1 to 30000, default 10000). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). |

**HTTP:** `GET /api/v1/browser/recordings/{recordingId}`
**CLI:** `hoody browser recordings get <recordingId>`

---

#### `start` — Start a recording (events-only timeline)

```typescript
client.browser.recordings.start(data: BrowserRecordingsStartRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000, mode*: "events" | "trace" | "video", includeScreenshots: bool=false, maxDurationMs: int=600000, maxBytes: int=52428800, name: string|null }`

- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED; an empty string → 400 VALIDATION_ERROR; null is read as omitted. Overrides the query.

**HTTP:** `POST /api/v1/browser/recordings`
**CLI:** `hoody browser recordings start --mode <mode>`

---

#### `stop` — Stop a recording and store its timeline

```typescript
client.browser.recordings.stop(recordingId: string, data?: BrowserRecordingsStopRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number })
```

**Body:** `{ instanceGeneration: string|null, timeoutMs: int=10000 }`

- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED; an empty string → 400 VALIDATION_ERROR; null is read as omitted. Overrides the query.

**HTTP:** `POST /api/v1/browser/recordings/{recordingId}/stop`
**CLI:** `hoody browser recordings stop <recordingId>`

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
- `DialogPolicy` — `{ type*: "alert" | "confirm" | "prompt" | "beforeunload", response*: "accept" | "dismiss", promptText: string, message: string }`
  - Authorizes handling of ONE dialog raised once this action is dispatched (an earlier one stops the action); it never requires one (no dialog → `dialog: null`). A dialog that does not match, or a second dialog, is dismissed and the action fails with 409 UNEXPECTED_DIALOG (details.outcome says whether the mutation had completed).
  - `message` — If set, the dialog's message must equal this exactly to be handled.
- `WaitCondition` — `{ kind*: "target" | "text" | "url" | "loadState" | "count" | "attribute" | "checked" | "all" | "any" | "response" | "networkQuiet", conditions: WaitCondition[], eq: int, min: int, max: int, attribute: string, equals: string, contains: string, present: bool, checked: bool, stableForMs: int, target: Target, state: "attached" | "detached" | "visible" | "hidden" | "enabled" | "disabled" | "domcontentloaded" | "load", text: string, match: "contains" | "equals"="contains", url: string, urlPrefix: string, status: int, method: string, quietMs: int=500, maxInflight: int=0 }`
  - Discriminated by `kind`. target: {target, state}; text: {target, text, match?}; url: exactly one of {url} (absolute, compared as normalized href) or {urlPrefix} (verbatim startsWith on href); loadState: {state}. count: {target, eq} or {target, min?, max?}: the number of elements the target matches …
  - `conditions` — all/any kinds: 1 to 8 child conditions (max nesting depth 2, max 8 leaves per tree).
  - `attribute` — attribute kind: lowercase HTML/ARIA attribute name on the safe allowlist or a non-secret, non-value data-* name (value is refused).
  - `equals` — attribute kind: exact value match against the published value (mutually exclusive with present and contains).
  - `contains` — attribute kind: non-empty substring match against the published value (mutually exclusive with present and equals).
  - `present` — attribute kind: whether the attribute exists on the target (mutually exclusive with equals and contains; present:false is satisfied when the target is absent).
  - `checked` — checked kind: required expected checked state.
  - `stableForMs` — Optional sampled stability duration in ms (forbidden in /action before).
- `ExtractField` — `{ selector: string|null, read*: "text" | "attribute" | "href" | "exists", attribute: string, required: bool=false, type: "string" | "number" | "integer" | "boolean" | "url" }`
  - `selector` — Native light-DOM CSS relative to the row. Use :scope for direct children. Engine-only pseudo-classes and value attribute selectors are refused.
  - `attribute` — Required only for attribute. … Secret and value names are refused. href, src and poster resolve against the frame base URI.
  - `type` — Defaults to string, except exists (boolean only) and href (url, also accepts string). … A URL in text or a plain attribute must be absolute or start with /, ./, ../, ? or #.
- `ActionStep` — `{ action: "click" | "fill" | "type" | "press" | "select" | "check" | "hover" | "scroll" | "drag" | "upload", target: Target, motion: "instant" | "smooth", to: Target, before: WaitCondition[], expect: { kind*: "popup" | "download" }[], dialog: DialogPolicy, value: string, delayMs: int, key: string, files: { artifactId*: string }[], values: string[], checked: bool, button: "left" | "middle" | "right"="left", clickCount: int=1, modifiers: ("Alt" | "Control" | "Meta" | "Shift")[], deltaX: number, deltaY: number, after: { condition: WaitCondition, observation*: "none" | "interactive" | "diff" }|null, point: { captureId*: string, x*: number, y*: number }, toPoint: { captureId*: string, x*: number, y*: number }, wait: WaitCondition }`
  - One step of POST /actions: either `{"wait": WaitCondition}` alone (it waits as POST /wait does, inside the batch's budget), or an action object with `action` and the fields of a POST /action body: every action kind (`upload` with `files` included), `before`, `expect`, `point` and `toPoint` work on a step as on POST /action, and `after` is allowed on the last step only (400 with `details.step` on an earlier one). `instanceGeneration`, `tabId`, `timeoutMs` and `operationId` belong to the batch and are refused on a step (400). …

