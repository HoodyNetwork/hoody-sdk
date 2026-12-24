> _**CLI skill · `browser` namespace** · ~12,319 tokens · hoody-sdk v1.0.8_

# `browser` — Per-computer Chromium or Firefox instances, one per slot

## Purpose

Long-lived browsers on the computer, one per `browser-X` hostname slot (by default slot X is `browser_port` 30000+X and `display` 500+X). Chromium runs the stealth engine by default (metadata reports `engine: patchright`). `--no-stealth` selects the standard engine (`engine: playwright`), which Firefox always runs and which Chromium falls back to when the stealth engine cannot be loaded.

## When to use

- JS-heavy pages, screenshots, PDFs, console and network capture.
- Logged-in sessions across navigations; anti-fingerprint work (the default stealth engine).
- A step a person must do, such as a login or a CAPTCHA (workflow 4).
- A dedicated recorded "project browser" the user watches live and you inspect anytime (workflow 5).
- Clicking, typing and waiting on page elements without writing JS (workflow 6).
- A page checked or photographed on a schedule (workflow 8).
- External CDP on Chromium through the URL that `hoody browser devtoolsurls get` returns (on by default; Firefox never exposes it).

## When NOT to use

- Plain HTTP, persistence, server scripts, stream UI, shell → `curl`/`sqlite`/`exec`/`display`/`terminal`.

## Prerequisites

- Headful is the default and needs an X display. Through a `browser-X` URL the proxy sets it; elsewhere pass `--display-id` on `start` and `restart` (`--display` on `launch` and `relaunch`) or set `DISPLAY`. Extensions need a headful instance.
- `hoody browser pdf export` works only on a headless Chromium instance: start it with `--no-show-browser`. Firefox and headful instances return `501 NOT_SUPPORTED`.
- Flags: most fields are kebab-case flags (`instanceGeneration` → `--instance-generation`), an object field takes one flag per key (`target.ref` → `--target-ref`) or JSON (`--target-within <json>`, `--user-profile <json>`), and booleans are switches (`--no-stealth`, `--no-show-browser`, `--no-start`, `--clear`, `--include-values`).
- `-y` only skips the CLI's question: use it on what you made here or what the person asked for.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

## Common workflows

`C` is the computer id. `--browser-id X` picks the slot (default 1).

### 1. Open a page: picture, text or PDF

Takes an empty slot, opens the page, saves a picture and stops only the browser it started:

```bash
case "$(hoody --computer "$C" browser get --browser-id 4 --no-start 2>&1 >/dev/null)" in
*'Error [404'*)   # nothing runs on slot 4
  GEN=$(hoody --computer "$C" browser start --browser-id 4 --no-show-browser -o json | jq -er .instanceGeneration) &&
  hoody --computer "$C" browser navigate --browser-id 4 --instance-generation "$GEN" --url https://example.com &&
  hoody --computer "$C" browser screenshots capture --browser-id 4 --instance-generation "$GEN" --full-page --out-file page.png
  [ -n "$GEN" ] && hoody --computer "$C" browser stop --browser-id 4 --expected-generation "$GEN" ;;
*) echo 'slot 4 is in use or did not answer 404: take another number' ;;
esac
```

In place of the picture: `browser text get`, `browser html get`, `browser markdown get`, or `browser pdf export --out-file page.pdf`, each with the same `--browser-id 4 --instance-generation "$GEN"`. `screenshots capture --out-file` writes on the machine you run it on; `hoody --computer "$C" browser screenshots save --browser-id 4 --out-file /home/user/page.png` writes on the computer.

- Leave the stop out to keep working in the same browser. Stopping loses its tabs, cookies and logins, so stop only a browser you started.
- On a slot that already runs one, `hoody browser start` hands that browser back and applies none of your new options. It answers 409 `INSTANCE_BACKEND_MISMATCH` when `stealth` differs, and an omitted one counts as on: on a browser started with `--no-stealth` or `--browser firefox --no-use-remote-debugging-port`, repeat that option on every later start. For other options take another slot.
- `hoody browser navigate` without `--tab-id` opens a new tab each time; `--only-if-not-exists` reuses a tab already on that URL. A `--url` on `hoody browser screenshots capture`, `hoody browser pdf export` or `hoody browser markdown get` is different: it replaces the page in the active tab.
- No display (503 `DISPLAY_UNAVAILABLE`, or 400 `display is required`): start headless, as above.

### 2. Authenticated scraping

Example 6 is this workflow as one runnable script.

1. Whoever can open the slot's `browser-X` or `cdp-X` URL can use the login you are about to put in. If others can open this computer's URLs, set a password first, with the person's yes: `api` skill, workflow 2, step a, with the program `browser` and access `true` in place of `http` and its ports. It covers `browser-X` and `cdp-X` of every slot, no other program (whoever can open the terminal still gets at the browser), and your own calls then need it too: `--kit-auth password --kit-user <user>`, with the password in `HOODY_KIT_PASSWORD`. Then start with `--no-use-remote-debugging-port` to turn CDP off.
2. `hoody browser start` with matching `--user-agent`, `--viewport` and `--locale`, on a slot with no instance (`hoody browser get` with `--no-start` answers 404). Keep its `instanceGeneration` and send it on every call below (`--instance-generation`), so they act only on that instance.
3. `hoody browser cookies batch set`: each cookie needs `name`, `value` and either an absolute http(s) `url` or both `domain` and `path` (never `url` together with `domain` or `path`). Pass one `--cookies name=…,value=…,url=…` flag per cookie, or for a secret value the whole list as JSON on stdin (`--cookies @-`) so it stays out of the command line.
4. `hoody browser navigate` to the protected URL, then `hoody browser text get` or `hoody browser html get`.
5. `hoody browser cookies clear` with that `instanceGeneration`, also when a step before it failed. It empties the whole cookie jar of that instance, but the page stays open: if you started the browser for this job only, end it with `hoody browser stop` too.

An instance idle for 1 h is stopped, and the next call that starts one gets a fresh browser without the cookies. Any API request to it restarts the hour, except `GET /api/v1/browser/status` and the history, health, metrics, fingerprint, checkpoint-list and launch-preview calls.

### 3. JS eval + logs

On the default stealth engine two things are missing without an error: a script does not see the page's own globals (`window.__NEXT_DATA__`, app stores read as `undefined`), and the console log leaves out what the page writes (`capture: "partial"`), so an empty list proves nothing.

1. When you need either, `hoody browser start` with `--no-stealth` on an empty slot, then `hoody browser navigate`.
2. `hoody browser evaluate` (`--script 'document.title'`) returns `{ "result": … }`. `--timeout-ms` (default and maximum 30000) bounds the script: a miss is 504 `TIMEOUT` with `details.phase` `evaluate`.
3. `hoody browser logs console list` (`--since`, `--type`) and `hoody browser logs network list` (`--since`). Each buffer keeps the last 500 entries. Page with `--limit` and `--after <nextCursor>`, which leaves the buffer as it is; `--clear` empties it for every reader.

### 4. Hand a step to a person (login, CAPTCHA)

1. On a running headful instance, start the handoff: `hoody --computer "$C" browser handoff start --browser-id X --reason verification`. Add `--private` when the person types a password: page reads pause too, and nothing of that time is logged.
2. The returned `handoffUrl` is a path. Give the person `https://{P}-{C}-browser-X.{N}.computers.hoody.com` followed by it, and only that person: it opens the slot's dashboard, and whoever can open it controls the browser, the new login included.
3. They press Done, or tell you they finished and you call `hoody --computer "$C" browser handoff complete <handoffId> --browser-id X`. It expires after 10 minutes unless you set `--expires-in-ms` (at most 1800000, 30 minutes).
4. Meanwhile calls that change the browser, screenshots and page scripts answer 409 `HANDOFF_ACTIVE`. Look with `hoody browser handoff get`. When it has ended, take a new `hoody browser snapshot get` first: old refs are void and changes are refused until then. After a private handoff the page also refuses text, HTML, scripts and screenshots (409 `TAB_PROTECTED`): use snapshots there, or open an unrelated page.

### 5. Dedicated project browser — suggest it to the user

When the work is a website project or business research, **offer** the user a dedicated recorded browser. Set it up when they ask, don't spin it up unprompted.

1. Pick a slot number X (e.g. 2) and start it headful: `hoody --computer "$C" browser start --browser-id 2`. Add any identity the project needs: its own egress proxy (`--proxy-server`, `--proxy-username`, `--proxy-password`, `--proxy-bypass`), `--user-agent`, `--viewport`, `--locale`, `--geolocation`, extensions.
2. The live view is `https://{P}-{C}-browser-X.{N}.computers.hoody.com/?view=display&start=false`. Whoever can open that host watches and controls the browser, its logins included: if that is too open, restrict it first (see workflow 2, step 1), then give the user the link. Keep its last parameter: without it, opening the link on an empty slot starts a browser with default options, and your later `hoody browser start` does not change it. If that has happened, only `hoody browser stop` and a new start bring the project options, and that loses what the person opened there: ask first. The bare root URL is a dashboard with the same view plus tabs, captures, history and logs.
3. `hoody browser devtoolsurls get` adds a live DevTools inspector as a second link. That link gives full control of the browser, so hand it only to someone you would give the browser to.
4. What is browsed there, by the user or by you, goes into the slot's history (top-level navigations, best effort, kept 30 days by default) and survives the browser. Read it with `hoody browser history list` (`--since`, `--domain`, `--limit`). `hoody browser history clear` cannot be undone and has no domain filter, so one site's history cannot be cleared: with `--before` it deletes every older entry of the slot, without it ALL of the slot's history. Use it only when the user asked for it.
5. After an idle stop (1 h without use) run `hoody browser start` again with the same options before the user reopens the link.
6. Console and network buffers die with the instance. To keep them, offer a scheduled Hoody Exec script (as in workflow 8) that reads on with `--after <nextCursor>` and stores the entries in `sqlite` or `files`. For what the page itself logs, start the slot with `--no-stealth`.

### 6. Drive a page: snapshot, act, wait

```bash
# slot 4 and GEN: a browser you started and navigated (workflow 1, without its stop)
S=$(hoody --computer "$C" browser snapshot get --browser-id 4 --instance-generation "$GEN" --mode interactive -o json)
SNAP=$(jq -r .snapshotId <<<"$S"); jq -r .snapshot <<<"$S"   # refs look like [ref=e12]: take yours from here
hoody --computer "$C" browser act --browser-id 4 --instance-generation "$GEN" --action fill --target-label 'Email' --value 'a@example.com'
hoody --computer "$C" browser act --browser-id 4 --instance-generation "$GEN" --action click --target-ref e12 --target-snapshot-id "$SNAP"
hoody --computer "$C" browser wait --browser-id 4 --instance-generation "$GEN" --condition-kind text --condition-target-selector body --condition-text 'Saved'
```

1. These calls never start an instance. With the generation, a stopped or replaced browser answers 409 `INSTANCE_CHANGED` instead of acting on a fresh one; without it, an empty slot answers 404 `NOT_FOUND`.
2. `hoody browser snapshot get` returns the accessibility tree with `[ref=eN]` markers and a `snapshotId`. Entered form values read as `<value hidden>` unless you pass `--include-values`.
3. `hoody browser act` takes one of `click | fill | type | press | select | check | hover | scroll | drag | upload`, and one target: a ref with its `snapshotId`, or exactly one of `selector`, `role` (+ `name`), `label`, `text`, `placeholder`, `testId`. There is no `--target`: use `--target-selector`, `--target-role` (+ `--target-name`), `--target-label`, `--target-text`, `--target-placeholder`, `--target-test-id`. A drag's end takes the `to` flags (`--to-ref` with `--to-snapshot-id`, `--to-selector`, ...). A 200 means the browser did it, not that the site accepted it.
4. `hoody browser wait` observes the result. Its condition is `target`, `text`, `url`, `loadState`, `count`, `attribute`, `checked`, `response` or `networkQuiet`, or `all`/`any` over several. `text` and `target` need a target (`--condition-target-selector`, ..., or `--condition-target-ref` with `--condition-target-snapshot-id`); `target` also needs `--condition-state` (`visible`, ...); `all`/`any` take `--condition-conditions <json>`. A miss is 504 `TIMEOUT`, never `matched: false`.
5. Take a new snapshot before you use refs again: a newer snapshot or a main-frame navigation makes the old ones 409 `STALE_SNAPSHOT`. So does a new document in the ref's iframe.
6. When an error carries `details.outcome` `unknown`, the action may have run: look at the page before you repeat a click or a submit. `not-started` is safe to send again.

`hoody browser viewport get` and `hoody browser viewport set` read and change the viewport of a running instance without a restart.

### 7. Agent loop: batch steps, frames, events, files

1. Events: `hoody browser events list --browser-id X --limit 0` before you act returns no events and the current `nextCursor`. Pass each answer's `nextCursor` as `--after` to read only newer events (tabs, dialogs, network, actions); `--type` and `--tab-id` filter, and each filter needs its own cursor. `--wait-ms` waits for a match.
2. Frames: `hoody browser frames list --browser-id X` returns up to 200 live frames, each with a `frameId` that survives that frame's navigations. Put it in a target that is not a ref (`--target-frame-id`) to act inside that frame; a ref already belongs to its frame. `within` (`--target-within <json>`) is a second target, matching one element, that scopes the search to a container.
3. Batch: `hoody browser actions run --browser-id X --steps @steps.json` runs 1 to 20 steps in order under one time budget. A step is one action as in workflow 6 (`{"action":"click","target":{"selector":"#save"}}`) or `{"wait": <condition>}`. It stops at the first failing step and rolls nothing back; the error carries `details.failedStep`, `details.completedSteps` and `details.outcome`.
4. Send a failed batch again only when `details.outcome` is `not-started` and `details.completedSteps` is 0. Otherwise check the page, or read what ran by the `operationId` you sent (`--operation-id`): `hoody browser operations get <operationId> --browser-id X`. For 15 minutes after it ends, a repeat with the same `operationId` and request answers the stored result instead of running again.
5. Popups: add `--expect kind=popup` to an action; the tab it opened is in `expected[].openedTabs`. An unmet expectation reads `met: false` there; the action itself still answers 200.
6. Files: a download is cancelled unless you ask for it with `--expect kind=download` on the action that starts it; the answer's `expected[].artifact` holds the `artifactId`. When the URL itself is the file, `hoody browser navigate` answers 422 `NAVIGATION_IS_DOWNLOAD` unless you send `--download collect`, and then returns the stored file in `download`. Either way, save the bytes with `hoody browser artifacts download <artifactId> --browser-id X --out-file report.csv` before the browser stops, because artifacts last at most 1 hour and end with it. To upload, store the file first with `hoody browser artifacts create --browser-id X --name form.pdf --content-base64 "$(base64 -w0 form.pdf)"` (files up to about 90 KB fit a command line; send a larger one through the HTTP API), then use the `upload` action on the page's file input with `--files artifactId=<artifactId>`.

### 8. Do it on a schedule

For a page checked every hour or photographed every morning, write one Hoody Exec script: the SDK client `hoody` is already there, so no key and no chain of shell calls. Example 11 is complete. Give the script a slot of its own, use full paths (`/home/user/...`: scheduled scripts run as root), and run it once through its schedule and look at the file before you say it works.

## Quirks & gotchas

- The `browser-X` hostname selects the instance: the proxy derives `browser_port` and `display` from it and overrides caller-supplied values. A `browser_id` (or another instance selector in the query or JSON body) that names a different instance is refused with 400 `INSTANCE_SELECTOR_CONFLICT`, `details.field` naming it, and nothing runs: leave it out or call that instance's own host. Choose the slot with `--browser-id X`, a whole number (0, 1, 2, ...). The CLI puts it in the hostname, and any other value is refused with an error before any request is sent.
- **Many calls start a browser with default options when none runs on the slot**, unless you pass `--no-start` or an `instanceGeneration`. `hoody browser snapshot get`, `hoody browser act`, `hoody browser wait`, `hoody browser stop`, `hoody browser shutdown`, `hoody browser devtoolsurls get` and `hoody browser viewport get`/`hoody browser viewport set` never start one, nor do the history, health and metrics calls.
- A later start with a different `--allowed-origins`, `--checkpoint-id` or `--default-motion` is refused with 409 `REQUIRES_RESTART`; every other difference except `stealth` is ignored without a word.
- `hoody browser restart` keeps the options the browser was started with unless you send new ones, but it is a new browser: tabs, cookies and logins are lost.
- `--stealth` is ignored on Firefox: the stealth engine is Chromium-only.
- Extensions need a headful instance and run on a persistent profile.
- `--chromium-version`: full / major / channel (`stable|beta|dev|canary`); the first start with a new version blocks on the download.
- Console/network logs: `dropped` counts what the 500-entry buffers discarded. On the stealth engine the console log leaves out what the page writes with its console API, uncaught errors and unhandled rejections; the response says so with `capture: "partial"` and a `reason`.
- **An instance idle for 1 h is stopped, healthy or not.** The clock restarts at the end of every API request to the instance (except `GET /api/v1/browser/status` and the history, health, metrics, fingerprint, checkpoint-list and launch-preview calls), at a top-level navigation (a person clicking in the live view counts), at an attach through the `cdp-X` relay and at a start that finds it running. A request in flight or an open `cdp-X` connection keeps it alive; a connection on a legacy `http-<port>` URL does not. Recorded history survives.
- Instances do NOT survive a restart of the browser service or of the computer.
- **History is scoped by the host:** through a `browser-N` host you read and clear only instance N's history. To cover several instances, call each one's host. It is stored at `/hoody/storage/hoody-browser/history` and skips `about:blank`.
- **On the stealth engine a script runs in an isolated JavaScript world.** It sees the DOM, but globals the page's own scripts define read as `undefined`, and the call still returns 200. To read page JS state, start the slot with `--no-stealth`, or read what the page wrote into the DOM (for example the text of `<script id="__NEXT_DATA__">`).
- A script that returns nothing gives `{}`.
- **An action by ref that navigates the page itself (a link click, a submit, a `pushState`) answers 200; the NEXT use of that snapshot's refs is stale.** A ref that is already stale answers `409 STALE_SNAPSHOT` without `details.outcome`: nothing was sent, take a new snapshot. If the page navigates during the action, the 409 carries `details.outcome` (workflow 6, step 6). Targets by selector, role, label, text, placeholder and testId are not affected.
- **Treat the `cdp-X` URL like a credential:** anyone who can reach it controls the browser (navigate, run script, read cookies and page content). CDP is on by default on Chromium, so start with `--no-use-remote-debugging-port` when the computer is shared. `hoody browser restart` keeps the setting the instance was started with unless you pass `--use-remote-debugging-port true|false`. Firefox refuses it (`400 VALIDATION_ERROR`), so start Firefox with `--browser firefox --no-use-remote-debugging-port`.
- Use the URLs `hoody browser devtoolsurls get` returns rather than building one: by default `https://{P}-{C}-cdp-X.{N}.computers.hoody.com/`, paired with `browser-X`, which a CDP client takes as it is (`connectOverCDP("https://{P}-{C}-cdp-X.{N}.computers.hoody.com/")`). It answers 404 when no instance runs, and 200 with null URLs when CDP is off.
- The `cdp-X` host relays only discovery (`/`, `/json`, `/json/list`, `/json/version`), `/json/protocol`, the `/devtools/` front end and DevTools WebSockets; `/json/new`, `/json/activate` and `/json/close` return 404. A discovery request starts Chromium instance X when it is not running, unless it comes from a web page (`403 CDP_CSRF_COLD_START`). A WebSocket attaches only to a running instance.
- At launch, viewport and geolocation are **JSON strings**, not `"WxH"` / `"lat,lng"`: `--viewport '{"width":1280,"height":800}'`, `--geolocation '{"latitude":48.8,"longitude":2.3,"accuracy":50}'`. `--viewport null` turns off fixed-viewport emulation.
- `hoody browser viewport set` takes a fixed size with `--viewport-width` and `--viewport-height` (1 to 8192), or `--viewport null` for responsive. Responsive works only on Chromium (`501 NOT_SUPPORTED`) and only on an instance started responsive (`409 REQUIRES_RESTART`: `hoody browser restart --browser-id X --viewport null`; tabs, cookies and logins are lost). `502 VIEWPORT_APPLY_INCOMPLETE` means the size was kept but some tabs did not apply it (`details.failedTabs`).
- Screenshot format is `png | jpeg | base64` (NO `json`). Base64 mode returns `{ data: "<b64>" }` only (a request with `marks` adds the marks fields): there is NO `mimeType` or `dataUrl` in the response.
- `hoody browser screenshots save` without a path, or with a bare file name, saves under `/hoody/storage/hoody-sdk/screenshots` on the computer.

## Common errors

Branch on the code, not on the message.

- `VALIDATION_ERROR` 400 — malformed viewport or geolocation, history `limit` not 1–500 or `offset` below 0, and `display is required when showBrowser=true (no DISPLAY detected)`, which happens only off the `browser-X` route.
- `NOT_FOUND` 404 — no instance on the slot, and this call does not start one.
- `INSTANCE_BACKEND_MISMATCH` 409 — `stealth` differs from the running instance's engine: repeat the option it was started with, or take another slot. Stopping it instead loses its tabs, cookies and logins.
- `INSTANCE_CHANGED` 409 — the `instanceGeneration` sent no longer matches the running instance (`details.expected` is null when no instance exists); re-read `hoody browser get`.
- `INSTANCE_SELECTOR_CONFLICT` 400 — an instance selector (`details.field`, such as `browser_id`) is malformed or names another instance than the `browser-X` host; nothing ran (see Quirks).
- `TIMEOUT` 504 from `hoody browser snapshot get`, `hoody browser act` or `hoody browser wait` — the call spent its own budget (default 10000 ms, max 30000). `details.phase` says where; `details.outcome` `not-started` means nothing was sent. For `hoody browser wait` this is how a condition that never held is reported, without `details.outcome`.
- `TIMEOUT` 504 with `details.outcome` `unknown` — the request passed the service's own deadline (600 s by default) and the work was not cancelled: with `details.phase` `launch` the instance may still come up (check `hoody browser get` with `--no-start`), with `proxy` or `server` the call may already have taken effect. Look before you repeat it. A 408 means the request's body never arrived in full.
- `STALE_SNAPSHOT` 409 — a newer snapshot or a navigation replaced the ref's snapshot, or its iframe loaded a new document or was removed (`details.reason` `frame-navigated` or `frame-gone`); take a new snapshot. When `details.outcome` is present, read it before repeating an action.
- `TAB_BUSY` 409 — another operation holds that tab (`hoody browser act`, `hoody browser snapshot get`, `hoody browser navigate`, `hoody browser tabs close`, or a screenshot, PDF or markdown call that carries a URL); `details.op` names it; wait for it. `hoody browser wait` never holds the tab.
- `AMBIGUOUS_TARGET` 409 — the target matched more than one element; narrow it or use a ref.
- `TAB_NOT_FOUND` 404 — no tab with that id; `details.openTabs` lists the open ones (ids start at 1).
- `HANDOFF_ACTIVE` 409 — a person has the browser (workflow 4); look with `hoody browser handoff get` and retry when it has ended. `TAB_PROTECTED` 409 — the page was used in a private handoff: use snapshots.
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

Set `P`, `C`, `N` (project id, computer id, server name) from `hoody computers get` first. Examples 1–5 and 8–9 use slot 1 (`browser-1`, `--browser-id 1`); Examples 6, 7 and 11 use slots 2, 3 and 5 so their launch options do not collide with slot 1's running instance.

### 1. Spin up a headless instance and navigate to a URL

**Step 1 — start.** Headless needs no X display. The answer holds `instanceGeneration`, `engine`, `headless`, `chromiumBuildId`, `browser_host` and `browser_port`. On a running slot it returns the existing instance and ignores new options (a different `stealth` is a `409`).

```bash
hoody --computer "$C" browser start --browser-id 1 \
  --no-show-browser --no-stealth -o json \
  | jq '{engine,headless,chromiumBuildId,browser_port}'
```

**Step 2 — navigate.** `hoody browser navigate` opens a tab and waits for load.

```bash
hoody --computer "$C" browser navigate --browser-id 1 \
  --url https://httpbin.org/html
```

### 2. Full-page PNG screenshot

**Goal:** capture the entire scrolled height of the page Example 1 opened (not just the viewport). The default format `png` returns raw `image/png` bytes; `base64` returns `{ data: "<b64>" }`.

```bash
hoody --computer "$C" browser screenshots capture --browser-id 1 \
  --full-page --out-file /tmp/page.png
# Or through a pipe; -o raw prints the base64 string itself:
hoody --computer "$C" browser screenshots capture --browser-id 1 \
  --full-page --format base64 -o raw | base64 -d > /tmp/page.png
```

### 3. Get the page HTML and the rendered text

**Goal:** read the post-JS DOM (HTML) and the page text (`body.innerText`; for an XML or SVG document the root element's text).

```bash
hoody --computer "$C" browser html get --browser-id 1 | head -c 200
hoody --computer "$C" browser text get --browser-id 1 | head -c 200
```

### 4. Execute JavaScript in the page and capture the return value

**Goal:** run a script in the page. It reads the DOM on every engine; the page's own JS globals only when the reported engine is `playwright` (see Quirks). The answer is `{ result }`, or `{}` when the script returns nothing.

```bash
hoody --computer "$C" browser evaluate --browser-id 1 \
  --script 'document.title'
hoody --computer "$C" browser evaluate --browser-id 1 \
  --script 'JSON.stringify({title: document.title, links: document.querySelectorAll("a").length})'
```

### 5. Set cookies and read them back

**Goal:** prime the cookie jar, then verify. Each cookie needs `name`, `value`, and either an absolute http(s) `url` or both `domain` and `path`; do not combine them (400 `VALIDATION_ERROR` naming the field). Optional: `httpOnly`, `secure` (with `url` leave it out, or it must match the scheme), `sameSite` (`Strict|Lax|None`), `expires` (Unix seconds, -1 = session).

```bash
# One --cookies per cookie: comma-separated key=value pairs; url, or domain + path.
hoody --computer "$C" browser cookies batch set --browser-id 1 \
  --cookies name=session,value=abc123,url=https://httpbin.org \
  --cookies name=theme,value=dark,url=https://httpbin.org
hoody --computer "$C" browser cookies list --browser-id 1 \
  --url https://httpbin.org
```

### 6. Authenticated scrape — set session cookie, browse, extract, clear

**Goal:** scrape a logged-in page without re-doing OAuth. Pre-load the session cookie a real login would have set, hit the protected URL, read text, then clear the jar and stop that browser. Use a slot nothing else uses: the check below refuses a slot that already has an instance, but not one started there at the same moment. Pass the `instanceGeneration` your start returned on every call, so the cookie, the page and the clear touch only that instance. The cookie value is a login: read it without echo and keep it out of command lines and source (in a shell that exports every assignment, `set -a`, run `set +a` first).

```bash
# Only on an empty slot (404): start on a running slot makes no new instance (it hands that one back, or refuses).
case "$(hoody --computer "$C" browser get --browser-id 2 --no-start 2>&1 >/dev/null)" in
*'Error [404'*)
  GEN=$(hoody --computer "$C" browser start --browser-id 2 \
    --no-show-browser --no-stealth --no-use-remote-debugging-port -o json | jq -er .instanceGeneration) && [ -n "$GEN" ] &&
  unset SESSION_TOKEN && read -rs SESSION_TOKEN &&   # the cookie value: not echoed, not in argv, not exported
  SESSION_TOKEN="$SESSION_TOKEN" jq -n '[{name:"sessionid",value:env.SESSION_TOKEN,url:"https://app.example.com"}]' \
    | hoody --computer "$C" browser cookies batch set --browser-id 2 \
        --instance-generation "$GEN" --cookies @- &&
  hoody --computer "$C" browser navigate --browser-id 2 --instance-generation "$GEN" \
    --url https://app.example.com/dashboard &&
  hoody --computer "$C" browser text get --browser-id 2 --instance-generation "$GEN" | head -c 400 ||
  true   # a failed step (or head closing the pipe) still reaches the lines below, also under set -e
  unset SESSION_TOKEN
  # both lines touch only the instance this block started; the logged-in page is still open, so end it too
  [ -n "$GEN" ] && hoody --computer "$C" browser cookies clear -y --browser-id 2 --instance-generation "$GEN"
  [ -n "$GEN" ] && hoody --computer "$C" browser stop --browser-id 2 --expected-generation "$GEN" ;;
*) echo 'slot 2 is in use or did not answer 404: use a free slot' ;;
esac
```

### 7. `hoody browser navigate` with explicit viewport, locale, and User-Agent

**Goal:** mimic a French mobile Safari to test geo/UA-gated content. These settings apply only when `hoody browser start` creates the instance, so use a slot with none: a running one keeps its own (or answers 409 `INSTANCE_BACKEND_MISMATCH`), and stopping it to relaunch loses its tabs, cookies and logins. `hoody browser start` takes `--viewport` and `--geolocation` as JSON strings; `hoody browser launch` takes typed flags instead (`--viewport-width`, `--viewport-height`, `--no-viewport`, `--geolocation-latitude`, `--geolocation-longitude`, `--geolocation-accuracy`); `hoody browser viewport set` resizes a running instance.

```bash
hoody --computer "$C" browser start --browser-id 3 \
  --no-show-browser --stealth \
  --viewport '{"width":390,"height":844}' \
  --locale fr-FR --timezone-id Europe/Paris \
  --user-agent 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' \
  --geolocation '{"latitude":48.8566,"longitude":2.3522,"accuracy":20}'
hoody --computer "$C" browser navigate --browser-id 3 \
  --url https://httpbin.org/headers
hoody --computer "$C" browser text get --browser-id 3 | head -c 500
# Resize it later without a restart:
hoody --computer "$C" browser viewport set --browser-id 3 \
  --viewport-width 844 --viewport-height 390
```

### 8. Inspect browsing history (filter by domain; delete older entries only on request)

**Goal:** read slot N's history through its `browser-N` host, at most 500 entries per page. The delete at the end cannot be undone and has no domain filter: it removes every entry older than the cutoff on that slot, for all domains.

```bash
hoody --computer "$C" browser history list --browser-id 1 \
  --since "$(date -u -d '1 hour ago' +%FT%TZ)" --limit 50 -o json \
  | jq '{total, has_more}'
hoody --computer "$C" browser history list --browser-id 1 --domain httpbin.org --limit 20 -o json \
  | jq '.entries | length'
# Only if the user asked for it: drop slot 1's entries older than 7 days, for every domain (--yes skips the question).
# hoody --computer "$C" browser history clear --yes --browser-id 1 --before "$(date -u -d '7 days ago' +%FT%TZ)"
```

### 9. Capture instance metadata (engine, viewport, debug URL)

**Goal:** see what was actually launched: engine (`playwright`/`patchright`), Chromium build, executable path, current display, debug socket. `--no-start` asks *without* starting one (404 if no instance exists).

```bash
hoody --computer "$C" browser get --browser-id 1 --no-start -o json \
  | jq '{engine, headless, chromiumBuildId, browser_port}'
hoody --computer "$C" browser tabs list --browser-id 1 --no-start
```

For an external CDP client, `hoody browser devtoolsurls get` returns the live `webSocketDebuggerUrl` (null when CDP is off).

### 10. Stop — the ONLY safe ending

**Goal:** end exactly the browser you started. Stopping deletes its profile, so tabs, cookies and logins are gone and never carry over to the next instance; history stays. One `hoody browser stop` is a complete teardown. A forgotten instance ends by itself after 1 h without use. A browser that was killed can leave its profile, cookies included, on the computer until a later start removes it.

```bash
# X and GEN: the slot you started and the instanceGeneration its start returned. Only that
# instance stops; a 409 means it is gone or was replaced: leave the slot alone.
: "${X:?no slot}" "${GEN:?no generation}" &&
hoody --computer "$C" browser stop --browser-id "$X" --expected-generation "$GEN"
hoody --computer "$C" browser stats -o json | jq '.instances.total'
```

- `hoody browser stop` waits a bounded time for the process to exit and answers 200 even when that is not confirmed. The slot then answers `502 INSTANCE_QUARANTINED` to a start until the process has exited: retry later.
- `404 Instance not found` means nothing runs on the slot (a stop guarded by a generation answers 409 instead).
- `hoody browser shutdown` does the same teardown without a generation guard and answers before it has finished; `hoody browser get` answering 404 right after it does not show that the process exited. Prefer `hoody browser stop`.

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

```bash
hoody --computer "$C" exec scripts write page-shot.js --if-not-exists --content "$(cat page-shot.js)" &&
hoody --computer "$C" exec schedules run --script-path page-shot.js -o json   # status must be "ok"
hoody --computer "$C" files get /home/user/page-shots
```

The CLI waits 30 s, the script may take 120 s. After a timeout do not run it again: read how it ended with `hoody --computer "$C" exec schedules history list --script-path page-shot.js -o json`.

The script's URL can be opened like every other URL of the computer, and each call takes a picture. Deleting the script ends the schedule (see the `exec` skill).

## Reference

### `hoody browser` (62) — Browser automation and control

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody browser act` | action | Perform one element action (click, fill, type, press, select, check, hover, scroll, drag) | `browser.page.act` | `hoody browser act --browser-id 1 --tab-id 1 --action hover --target-selector '#menu'` |
| `hoody browser actions run` | action | Run a batch of actions and waits in one tab | `browser.page.actMany` | `hoody browser actions run --browser-id 1 --tab-id 1 --steps @steps.json` |
| `hoody browser artifacts create` | write | Store a file as an artifact | `browser.artifacts.create` | `hoody browser artifacts create --instance-generation gen_4a1c9f2b7d3e5081 --timeout-ms 10000 --name my-resource --content-base64 JVBERi0xLjQK` |
| `hoody browser artifacts delete` | destructive | Delete an artifact | `browser.artifacts.delete` | `hoody browser artifacts delete art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081 -y` |
| `hoody browser artifacts download` | read | Download an artifact's bytes | `browser.artifacts.download` | `hoody browser artifacts download art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081` |
| `hoody browser artifacts get` | read | Read an artifact's record | `browser.artifacts.get` | `hoody browser artifacts get art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081` |
| `hoody browser artifacts list` | read | List the stored artifacts | `browser.artifacts.list` | `hoody browser artifacts list --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081` |
| `hoody browser artifacts pdftext read` | read | Read the text of a PDF artifact | `browser.artifacts.readPdfText` | `hoody browser artifacts pdftext read art_0f3c9a1e7b2d4c6f8a0b1c2d3e4f5a6b --browser-id 1 --max-chars 100000` |
| `hoody browser challenges list` | read | List the CAPTCHAs and bot challenges on a tab | `browser.challenges.list` | `hoody browser challenges list --browser-id 1 --tab-id 1` |
| `hoody browser challenges policy set` | write | Watch a tab for CAPTCHAs, or hand them to a person | `browser.challenges.setPolicy` | `hoody browser challenges policy set --browser-id 1 --on-challenge off --tab-id 10` |
| `hoody browser checkpoints delete` | destructive | Delete a stopped checkpoint | `browser.checkpoints.delete` | `hoody browser checkpoints delete cp_0123456789abcdef0123456789abcdef --browser-id 1 --timeout-ms 10000 -y` |
| `hoody browser checkpoints list` | read | List browser checkpoints | `browser.checkpoints.list` | `hoody browser checkpoints list --browser-id 1 --after-checkpoint-id cp_0123456789abcdef0123456789abcdef` |
| `hoody browser contexts create` | write | Create a browser context | `browser.contexts.create` | `hoody browser contexts create --browser-id 1 --timeout-ms 10000` |
| `hoody browser contexts delete` | destructive | Delete a browser context | `browser.contexts.delete` | `hoody browser contexts delete ctx_4a1c9f2b7d3e50819f1c2a7b3e5d4c6a8b0e1f2a3b4c5d6e --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081 -y` |
| `hoody browser contexts list` | read | List browser contexts | `browser.contexts.list` | `hoody browser contexts list --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081` |
| `hoody browser cookies batch set` | write | Set cookies | `browser.cookies.setMany` | `hoody browser cookies batch set --browser-id 1 --cookies name=session,value=example,url=https://example.com` |
| `hoody browser cookies clear` | destructive | Clear all cookies | `browser.cookies.clear` | `hoody browser cookies clear --browser-id 1 --no-start --instance-generation <instance-generation>` |
| `hoody browser cookies list` | read | Get cookies | `browser.cookies.list` | `hoody browser cookies list --browser-id 1 --no-start` |
| `hoody browser devtoolsurls get` | read | Get DevTools URLs | `browser.instances.getDevtoolsUrls` | `hoody browser devtoolsurls get --browser-id 1` |
| `hoody browser evaluate` | action | Execute JavaScript (POST) | `browser.page.evaluate` | `hoody browser evaluate --browser-id 1 --script document.title` |
| `hoody browser events list` | read | Read or wait for browser events | `browser.events.list` | `hoody browser events list --browser-id 1 --tab-id 1` |
| `hoody browser extract` | read | Extract structured rows from a tab | `browser.page.extract` | `hoody browser extract --browser-id 1 --tab-id 10 --fields 'key={"read":"text"}'` |
| `hoody browser frames list` | read | List the live frames of a tab | `browser.frames.list` | `hoody browser frames list --browser-id 1 --tab-id 1` |
| `hoody browser get` | read | Get instance metadata | `browser.instances.get` | `hoody browser get --browser-id 1 --no-start` |
| `hoody browser handoff complete` | action | Return control to the agent | `browser.handoff.complete` | `hoody browser handoff complete hof_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --timeout-ms 10000` |
| `hoody browser handoff get` | read | Read the active or latest handoff | `browser.handoff.get` | `hoody browser handoff get --browser-id 1 --timeout-ms 10000` |
| `hoody browser handoff start` | action | Hand a visible browser to a person | `browser.handoff.start` | `hoody browser handoff start --browser-id 1 --timeout-ms 10000` |
| `hoody browser health` | read | Health check | `browser.kit.getHealth` | `hoody browser health` |
| `hoody browser history clear` | destructive | Delete browsing history | `browser.history.clear` | `hoody browser history clear --before 2026-01-01T00:00:00Z --browser-id 1 -y` |
| `hoody browser history list` | read | Query browsing history | `browser.history.list` | `hoody browser history list --since 2026-01-01T00:00:00Z --domain example.com` |
| `hoody browser html get` | read | Get page HTML | `browser.page.getHtml` | `hoody browser html get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser launch` | action | Create or retrieve a browser instance, with the launch options in the request body | `browser.instances.launch` | `hoody browser launch --browser-id 1 --use-remote-debugging-port` |
| `hoody browser logs console list` | read | Get console logs (use `--clear` to also clear) | `browser.logs.listConsole` | `hoody browser logs console list --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser logs network list` | read | Get network logs (use `--clear` to also clear) | `browser.logs.listNetwork` | `hoody browser logs network list --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser markdown get` | read | Get page as Markdown | `browser.page.getMarkdown` | `hoody browser markdown get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser navigate` | action | Navigate to URL (POST) | `browser.page.navigate` | `hoody browser navigate --browser-id 1 --url https://example.com` |
| `hoody browser open` | action | Open the Browser kit service (browser automation UI) in your browser |  | `hoody browser open` |
| `hoody browser operations get` | read | Read the result of an operation sent with an operation ID | `browser.operations.get` | `hoody browser operations get abc-123 --browser-id 1 --timeout-ms 10000` |
| `hoody browser pdf export` | read | Export page as PDF | `browser.page.exportPdf` | `hoody browser pdf export --browser-id 1 --tab-id 1 --no-start --out-file <out-file>` |
| `hoody browser recordings delete` | destructive | Delete a recording | `browser.recordings.delete` | `hoody browser recordings delete rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081 -y` |
| `hoody browser recordings get` | read | Read a recording | `browser.recordings.get` | `hoody browser recordings get rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081` |
| `hoody browser recordings start` | action | Start a recording (events-only timeline) | `browser.recordings.start` | `hoody browser recordings start --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081 --mode events` |
| `hoody browser recordings stop` | action | Stop a recording and store its timeline | `browser.recordings.stop` | `hoody browser recordings stop rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation gen_4a1c9f2b7d3e5081` |
| `hoody browser relaunch` | action | Restart the browser instance, with the launch options in the request body | `browser.instances.relaunch` | `hoody browser relaunch --browser-id 1` |
| `hoody browser restart` | action | Restart browser instance | `browser.instances.restart` | `hoody browser restart --browser-id 1` |
| `hoody browser screenshots capture` | read | Capture browser screenshot | `browser.page.captureScreenshot` | `hoody browser screenshots capture --browser-id 1 --no-start --out-file <out-file>` |
| `hoody browser screenshots save` | action | Capture a browser screenshot and save it to a file in the computer | `browser.page.saveScreenshot` | `hoody browser screenshots save --browser-id 1 -o json` |
| `hoody browser shutdown` | destructive | Shutdown browser instance | `browser.instances.shutdown` | `hoody browser shutdown --browser-id 1` |
| `hoody browser snapshot get` | read | Accessibility snapshot of a tab with element refs | `browser.page.getSnapshot` | `hoody browser snapshot get --browser-id 1 --tab-id 1` |
| `hoody browser snapshot scoped` | read | Accessibility snapshot of the subtree under one root element | `browser.page.getScopedSnapshot` | `hoody browser snapshot scoped --browser-id 1 --tab-id 1` |
| `hoody browser start` | action | Create or retrieve browser instance | `browser.instances.start` | `hoody browser start --browser-id 1 --fingerprint-id default` |
| `hoody browser stats` | read | Server metrics | `browser.kit.getStats` | `hoody browser stats` |
| `hoody browser stop` | action | Stop browser instance | `browser.instances.stop` | `hoody browser stop --browser-id 1` |
| `hoody browser tabs activate` | action | Bring a tab to the front | `browser.tabs.activate` | `hoody browser tabs activate --browser-id 1 --no-start --tab-id 1` |
| `hoody browser tabs close` | write | Close a browser tab | `browser.tabs.close` | `hoody browser tabs close --browser-id 1 --no-start --tab-id <tab-id> --instance-generation <instance-generation>` |
| `hoody browser tabs list` | read | List browser tabs | `browser.tabs.list` | `hoody browser tabs list --browser-id 1 --no-start` |
| `hoody browser tabs open` | action | Open a new tab | `browser.tabs.open` | `hoody browser tabs open --browser-id 1` |
| `hoody browser text get` | read | Get page text | `browser.page.getText` | `hoody browser text get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser traverse` | action | Go back or forward one step in a tab's history, or reload it | `browser.page.traverse` | `hoody browser traverse --browser-id 1 --tab-id 10 --direction back` |
| `hoody browser viewport get` | read | Show the instance's current viewport policy | `browser.viewport.get` | `hoody browser viewport get --browser-id 1` |
| `hoody browser viewport set` | write | Change the viewport of a running instance | `browser.viewport.set` | `hoody browser viewport set --viewport-width 10 --viewport-height 10 --browser-id 1` |
| `hoody browser wait` | action | Wait for a condition in a tab | `browser.page.wait` | `hoody browser wait --browser-id 1 --tab-id 1 --condition-kind target --condition-target-selector '#submit' --condition-state attached` |

