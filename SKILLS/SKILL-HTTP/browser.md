> _**HTTP skill · `browser` namespace** · ~44,258 tokens · hoody-sdk v1.0.13_

# `browser` — Per-computer Chromium or Firefox instances, one per slot

## Purpose

Long-lived browsers on the computer, one per `browser-X` hostname slot (by default slot X is `browser_port` 30000+X and `display` 500+X). Chromium runs the stealth engine by default (metadata reports `engine: patchright`). `stealth=false` selects the standard engine (`engine: playwright`), which Firefox always runs and which Chromium falls back to when the stealth engine cannot be loaded.

## When to use

- JS-heavy pages, screenshots, PDFs, console and network capture.
- Logged-in sessions across navigations; anti-fingerprint work (the default stealth engine).
- A step a person must do, such as a login or a CAPTCHA (workflow 4).
- A dedicated recorded "project browser" the user watches live and you inspect anytime (workflow 5).
- Clicking, typing and waiting on page elements without writing JS (workflow 6).
- A page checked or photographed on a schedule (workflow 8).
- External CDP on Chromium through the URL that `GET /api/v1/browser/devtools-url` returns (on by default; Firefox never exposes it).

## When NOT to use

- Plain HTTP, persistence, server scripts, stream UI, shell → `curl`/`sqlite`/`exec`/`display`/`terminal`.

## Prerequisites

- Headful is the default and needs an X display. Through a `browser-X` URL the proxy sets it; elsewhere pass `?display=` or set `DISPLAY`. Extensions need a headful instance.
- `GET /api/v1/browser/pdf` works on every Chromium instance, headless or with a window, so a page the person is signed in to is printed in the browser it is open in. Firefox answers `501 NOT_SUPPORTED`; `409 TAB_BUSY` can mean that the page's own print dialog is open.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

## Common workflows

`P`, `C` and `N` are the project id, the computer id and the server name. The `browser-X` host picks the slot.

### 1. Open a page: picture, text or PDF

Takes an empty slot, opens the page, saves a picture and the text, and stops only the browser it started. `httpStatus` in the `POST /api/v1/browser/browse` answer is the site's own status: check it, or you may save an error page.

```bash
KIT="https://${P}-${C}-browser-4.${N}.computers.hoody.com/api/v1/browser"
if [ "$(curl -s -o /dev/null -w '%{http_code}' "$KIT/metadata?start=false")" = 404 ]; then   # nothing runs on slot 4
  GEN=$(curl -sSf "$KIT/start?showBrowser=false&exclusive=true" | jq -er .instanceGeneration) &&
  curl -sSf "$KIT/browse?url=https%3A%2F%2Fexample.com&instanceGeneration=$GEN" &&
  curl -sSf "$KIT/screenshot?fullPage=true&instanceGeneration=$GEN" -o page.png &&
  curl -sSf "$KIT/text?instanceGeneration=$GEN" -o page.txt; RC=$?
  [ -n "$GEN" ] && curl -s "$KIT/stop?expectedGeneration=$GEN"
  [ "$RC" = 0 ] || { echo 'a step failed: do not use the files' >&2; false; }
else echo 'slot 4 is in use or did not answer 404: take another number'; fi
```

Keep only the reads you need, or use `$KIT/html`, `$KIT/markdown` (JSON, the text is in `.markdown`) or `$KIT/pdf` (`-o page.pdf`), each with `?instanceGeneration=$GEN`.

- **A page you built: two pictures, phone and desktop.** Phone: start with `&viewport=%7B%22width%22%3A390%2C%22height%22%3A844%7D&isMobile=true&hasTouch=true` (not in Firefox). Desktop: another free slot, 1440 x 900, without these two. Look at both: nothing cut off or covered, no scrolling sideways.
- Leave the stop out to keep working in the same browser: it ends by itself after 1 h without use. Stopping loses its tabs, cookies and logins, so stop only a browser you started.
- On a slot that already runs one, `GET /api/v1/browser/start` hands that browser back and applies none of your options. When `stealth` differs it answers 409 `INSTANCE_BACKEND_MISMATCH`, and an omitted one counts as on: on a browser started with `stealth=false` or `browser=firefox`, repeat that option. For other options take another slot. With `exclusive=true` the start answers 409 `INSTANCE_EXISTS` instead and changes nothing, so a browser you get is yours. An older browser service ignores it without a word: always look first too, as above.
- `POST /api/v1/browser/browse` opens a new tab each time, unless you name a `tabId` or add `onlyIfNotExists=true` (takes a tab already on that URL and loads it again: what was typed there is lost). A `url` on `GET /api/v1/browser/screenshot`, `GET /api/v1/browser/pdf` or `GET /api/v1/browser/markdown` replaces the page in the active tab.
- No display (503 `DISPLAY_UNAVAILABLE`, or 400 `display is required`): start headless, as above.

**The page that is open already as a PDF** (the person is signed in there): use that browser and send no address, because an address replaces the page. The slot is the number in the browser's link (`browser-<n>`). Not known? Read the tabs of 1, 2, 3 and so on, as in the first line below: 404 means that no browser runs there. Then take the `id` of the tab with the right `url`, and do not stop the browser afterwards.

```bash
KIT="https://${P}-${C}-browser-1.${N}.computers.hoody.com/api/v1/browser"
curl -sSf "$KIT/tabs?start=false" | jq .      # id, url, isActive of every tab
curl -sSf "$KIT/pdf?start=false&tabId=<id>&printBackground=true" -o page.pdf
```

### 2. Authenticated scraping

Type name and password into the form (workflow 6), let the person sign in (workflow 4), or set a session cookie you were given (Example 1, one runnable script). For each of them:

1. Whoever can open the slot's `browser-X` or `cdp-X` URL can use the login. If others can open this computer's URLs, set a password first, with the person's yes: `api` skill, workflow 2, step a, with the program `browser` and access `true` in place of `http` and its ports. It covers `browser-X` and `cdp-X` of every slot, no other program: a browser with a window also stands on a display of its own (`display-<500+X>`), which stays open, and whoever can open the terminal still gets at the browser. To shut those too: `SKILL-HTTP.md § How to gate`, "Close the tools, open nothing wider". Your own calls then need it too: `curl -K <(printf 'user = "%s"\n' "$(sed 's/[\\"]/\\&/g' <file with user:password>)")`.
2. Start on an empty slot (workflow 1) and add `useRemoteDebuggingPort=false`, which turns `cdp-X` off. For a cookie taken from another browser also use its `userAgent`, `viewport` and `locale`.
3. Send the start's `instanceGeneration` on every call: after an idle stop (1 h) a call without it starts a fresh browser that is not signed in.
4. When the job is done, also after a failed step, end the browser you started for it with `GET /api/v1/browser/stop`: the login goes with it. In a browser that stays, `DELETE /api/v1/browser/cookies` empties the whole cookie jar, other sites included, and the open page stays open.

**Your own page behind HTTP Basic** (also a password group): in Chromium open `https://<user>:<password>@<host>/` once, both percent-encoded, then work at the address without them; on the first, the page's `fetch('/…')` fails. The tab list and metadata show the password: share neither, and stop the browser when done.

### 3. JS eval + logs

**Start with `stealth=false` for what the page itself logs or defines.** The default stealth engine leaves out both without an error: `console.log` and uncaught errors are missing (`capture: "partial"`, so an empty list proves nothing), and `window.__NEXT_DATA__` or an app store reads as `undefined`.

In the block of workflow 1, add `&stealth=false` to the start and put these in place of the screenshot and text lines:

```bash
  curl -sSf "$KIT/console?instanceGeneration=$GEN&type=error" &&   # without type: everything
  curl -sSf "$KIT/network?instanceGeneration=$GEN" &&
  curl -sSf -X POST "$KIT/eval?instanceGeneration=$GEN" -H 'Content-Type: application/json' -d '{"script":"document.title"}'; RC=$?   # { "result": … }
```

A raw `text/plain` body also works, and `GET /api/v1/browser/eval?script=` takes the script in the query.

- `POST /api/v1/browser/eval`: a script may take 30 s at most (504 `TIMEOUT`, `details.phase` `evaluate`).
- `GET /api/v1/browser/console` and `GET /api/v1/browser/network` each keep the last 500 entries. `since=<ISO time>` filters; page with `limit` and `after=<nextCursor>`. `clear=true` empties the log for every reader.
- **Read the JSON a page got instead of reading it off the page.** Find the request with `GET /api/v1/browser/network` (`resourceType=xhr,fetch`, `urlPrefix=<address>`), then read it by its `requestId` with `GET /api/v1/browser/network/{requestId}` and `body=response`. Nothing is sent to the site. Look at `responseBody.truncated`: a body is cut at 100,000 characters, `maxChars` allows up to 1000000. Do it at once: the browser drops bodies soon, and then the answer is 410 `BODY_UNAVAILABLE`. Bodies are not masked and can hold secrets: never print them whole for the person.
- `POST /api/v1/browser/network/rules` blocks requests, answers them itself or changes their headers; `POST /api/v1/browser/network/conditions` takes the browser offline or slows it down. Both hold for every tab until they are removed (`DELETE /api/v1/browser/network/rules`, `{"reset": true}`) or the browser stops: remove them after a test. If others use this browser, give your own context (`contextId`) both when you set and when you remove (in `POST /api/v1/browser/network/rules` it goes into each rule: `"scope":{"contextId":"…"}`): without it you change every tab, and removing takes away the others' rules and slowdowns too.
- `GET /api/v1/browser/performance` says how fast the page in a tab loaded and why it is slow. With `reload=true` it loads the page again: what was typed there and not saved is lost.

### 4. Hand a step to a person (login, CAPTCHA)

Opens the page in a browser with a window on an empty slot and prints the link for the person (the `handoffUrl` in the answer is only its path):

```bash
KIT="https://${P}-${C}-browser-4.${N}.computers.hoody.com/api/v1/browser"
if [ "$(curl -s -o /dev/null -w '%{http_code}' "$KIT/metadata?start=false")" = 404 ]; then   # nothing runs on slot 4
  GEN=$(curl -sSf "$KIT/start?useRemoteDebuggingPort=false&exclusive=true" | jq -er .instanceGeneration) &&
  curl -sSf "$KIT/browse?url=https%3A%2F%2Fexample.com%2Flogin&instanceGeneration=$GEN" &&
  curl -sSf -X POST "$KIT/handoff" -H 'Content-Type: application/json' \
    -d '{"instanceGeneration":"'"$GEN"'","reason":"verification","private":true,"expiresInMs":1800000}' | jq -r --arg host "${KIT%/api/*}" '$host + .handoffUrl' ||
  echo 'no link: a step failed, or somebody just took slot 4 (GEN is empty): take another number' >&2
else echo 'slot 4 is in use or did not answer 404: take another number'; fi
```

Then:

```bash
curl -sSf "$KIT/handoff"   # state "ready": the person still has it; go on only at "completed"
curl -sSf "$KIT/snapshot?instanceGeneration=$GEN&mode=interactive"   # the first call afterwards
```

- `expired` (time over), `closed` and `crashed` also end it, but nobody pressed Done: ask the person, take the snapshot and start a new handoff. If no working tab is left, open one with `POST /api/v1/browser/tab/new` before the snapshot: `POST /api/v1/browser/browse` is still refused then. `completed` only says that Done was pressed: see in the snapshot that the login is there.
- Give the link only to that person: whoever can open it controls the browser, the new login included.
- `"private":true` is for a password: you cannot read the page meanwhile and nothing of that tab, or of one opened meanwhile, is logged (other open tabs still are). Afterwards that page still refuses text, HTML, scripts and screenshots (409 `TAB_PROTECTED`): use snapshots there, or open an unrelated page. Leave it out for a CAPTCHA alone.
- Without `expiresInMs` it ends after 10 minutes; 30 is the most. When the person says they are done but did not press Done: `POST /api/v1/browser/handoff/complete` with `{"handoffId":"…"}`.
- Until `GET /api/v1/browser/handoff` says that it has ended, calls that change something in the browser, screenshots and page scripts answer 409 `HANDOFF_ACTIVE`; after it the same calls are refused until you have taken the snapshot (only a new tab may be opened, when none works), and older refs are void. `GET /api/v1/browser/stop`, `GET /api/v1/browser/restart` and `GET /api/v1/browser/shutdown` are not refused, during it or after it: they end the browser with what the person is doing in it.

### 5. Dedicated project browser — suggest it to the user

For a website project or business research, **offer** the user a recorded browser of its own that they can watch. Start it when they agree, not unprompted.

1. Look for an empty slot as in workflow 1, then start it there with a window, e.g. on 2: `GET https://{P}-{C}-browser-2.{N}.computers.hoody.com/api/v1/browser/start?exclusive=true`. `409 INSTANCE_EXISTS`: somebody has that slot, take another one (without `exclusive` you would get their browser, and your proxy would not apply). Chromium's window opens at 1920×1080. Add the identity the project needs: an egress proxy (`proxyServer`, `proxyUsername`, `proxyPassword`, `proxyBypass`), `userAgent`, `viewport`, `locale`, `geolocation`, extensions. **A SOCKS proxy with a login is refused with `400`,** and so is a login inside the proxy's URL: take the provider's HTTP or HTTPS proxy, with name and password in their own fields. If there is only SOCKS, make it the computer's upstream (`egress`, workflow 1) and give the browser the egress address, `https://{P}-{C}-egress-1.{N}.computers.hoody.com:443`, as its proxy, without a login; that works only where the access rules ask for none. Check in the browser which IP a site sees before you rely on it.
2. Give the user `https://{P}-{C}-browser-2.{N}.computers.hoody.com/?view=display&start=false`, the live view. Whoever can open that host watches and controls the browser, its logins included: if that is too open, restrict it first (workflow 2, step 1). Keep `start=false`: without it the link starts a browser with default options on an empty slot, and only `GET /api/v1/browser/stop` and a new start bring yours. That loses what the person opened there: ask first. Without the whole query the link is a dashboard: the same view plus tabs, captures, history and logs.
3. `GET /api/v1/browser/devtools-url` gives a second link, a live DevTools inspector. It is full control of the browser: only for someone you would give the browser to.
4. What the user or you open there goes into the slot's history (top-level navigations, best effort, kept 30 days) and survives the browser. Read it with `GET /api/v1/browser/history` (`since`, `domain`, `limit`; Example 3). `DELETE /api/v1/browser/history` cannot be undone and has no domain filter (`domain` or `since` there is a 400): with `before` it deletes every older entry of the slot, without it ALL of the slot's history. Say what goes and wait for the yes.
5. After an idle stop (1 h without use) start it again with the same options before the user opens the link.
6. The console and network logs end with the browser. To keep them, offer a scheduled script (workflow 8) that reads on from the last `nextCursor` and stores the entries in `sqlite` or `files`. What the page itself logs is only there when step 1 started it with `stealth=false` (workflow 3): decide it then, because a change later loses the logins.

### 6. Fill in a form, sign in, click

In a browser you started and navigated (workflow 1 without its picture and stop; for a login see workflow 2 first). Look at the fields, then send the whole form as one call:

```bash
VIEW=$(curl -sSf "$KIT/snapshot?instanceGeneration=$GEN&mode=interactive")
SNAP=$(jq -r .snapshotId <<<"$VIEW"); jq -r .snapshot <<<"$VIEW"
# SITE_PASSWORD is an exported variable: the password itself never stands in a command
jq -n --arg g "$GEN" '{instanceGeneration:$g,timeoutMs:30000,steps:[
    {action:"fill",target:{label:"Email"},value:"a@example.com"},
    {action:"fill",target:{label:"Password"},value:env.SITE_PASSWORD},
    {action:"click",target:{role:"button",name:"Sign in"}},
    {wait:{kind:"target",target:{label:"Password"},state:"hidden"}}]}' |
  curl -sS --fail-with-body -X POST "$KIT/actions" -H 'Content-Type: application/json' --data-binary @-
```

One action alone, here on a ref out of the snapshot (`[ref=e12]`, with that answer's `snapshotId`), and one wait alone:

```bash
curl -s -X POST "$KIT/action" -H 'Content-Type: application/json' \
  -d '{"instanceGeneration":"'"$GEN"'","action":"click","target":{"ref":"e12","snapshotId":"'"$SNAP"'"}}'
curl -s -X POST "$KIT/wait" -H 'Content-Type: application/json' \
  -d '{"instanceGeneration":"'"$GEN"'","condition":{"kind":"text","target":{"selector":"body"},"text":"Saved"}}'
```

- **A 200 from `POST /api/v1/browser/action` or `POST /api/v1/browser/actions` means that the browser did it, not that the site accepted it:** end with a wait, as here for the password field to be gone (`hidden` also holds when the page no longer has it), or for a text only the next page shows. A `POST /api/v1/browser/wait` that is not met is 504 `TIMEOUT`.
- Actions: `click | fill | type | press | select | check | hover | scroll | drag | upload | drop` (`drop`: workflow 7). The target is a ref with its `snapshotId`, or exactly one of `selector`, `role` (+ `name`), `label`, `text`, `placeholder`, `testId`. `select` needs `values`, a list of option values or labels (`"values":["pro"]`); `check` needs `checked`, `true` or `false`.
- Wait conditions (`kind`): `target` (with `state` `visible`, `hidden`, `enabled`, ...), `text`, `url` (`url` or `urlPrefix`), `loadState`, `count`, `attribute`, `checked`, `response`, `networkQuiet`, or `all`/`any` over several. For search results wait for the first row (`target`, `visible`), not for a word that may already be on the page.
- A batch (`POST /api/v1/browser/actions`) has 1 to 20 steps under one time budget (default 10 s, at most 30 s), stops at the first failing step (`details.failedStep`) and rolls nothing back. Send it again only when the error's `details.outcome` is `not-started` and `details.completedSteps` is 0.
- `details.outcome` `unknown` means that it may have run: look at the page before you repeat a click or a submit.
- **A page that asks "Really delete?" in a dialog of the browser:** without a rule for it the dialog is dismissed and the click answers 409 `UNEXPECTED_DIALOG`. When the person wants the thing done, click again with `"dialog":{"type":"confirm","response":"accept"}`; `message` with the exact text accepts only that question. Other types: `alert`, `prompt`, `beforeunload`. Read `details.outcome` first: the click may already have done something.
- A newer snapshot or a page change makes old refs 409 `STALE_SNAPSHOT`: take a new snapshot. The other targets are not affected.
- Typed values read as `<value hidden>` in a snapshot unless you pass `includeValues=true`.
- None of these calls starts a browser: a stopped or replaced one answers 409 `INSTANCE_CHANGED`; without the generation an empty slot answers 404 `NOT_FOUND`.

### 7. Download or upload a file; popups

A download is cancelled unless the action that starts it asks for it:

```bash
ART=$(curl -sSf -X POST "$KIT/action" -H 'Content-Type: application/json' \
  -d '{"instanceGeneration":"'"$GEN"'","action":"click","target":{"text":"Export CSV"},"expect":[{"kind":"download"}]}' | jq -er '.expected[0] | .artifact.artifactId // error(.reason)') &&
curl -sSf "$KIT/artifacts/$ART/content" -o report.csv
```

Upload: store the file, then put it into the page's file input.

```bash
ART=$(base64 -w0 form.pdf | jq -R '{name:"form.pdf",contentBase64:.}' |
  curl -sSf -X POST "$KIT/artifacts" -H 'Content-Type: application/json' --data-binary @- | jq -er .artifactId) &&
curl -s -X POST "$KIT/action" -H 'Content-Type: application/json' \
  -d '{"instanceGeneration":"'"$GEN"'","action":"upload","target":{"label":"CV"},"files":[{"artifactId":"'"$ART"'"}]}'
```

- Save the file with `GET /api/v1/browser/artifacts/{artifactId}/content` before the browser stops: artifacts last at most 1 hour and end with it. For a big file give both calls more time: `timeoutMs` 30000, the most (without it 10 s).
- When the URL itself is the file, `POST /api/v1/browser/browse` answers 422 `NAVIGATION_IS_DOWNLOAD` unless you send `download=collect`; then the stored file is in `download`.
- A drop area without a file input: the action `drop` in place of `upload`, with the area as target and the same `files` (1 to 10, together at most 16 MiB). For text or a link give `"data":{"text":"…"}` or `"data":{"url":"…"}` in place of the files. 422 `INVALID_ACTION_TARGET`: the page did not take it there.
- Popups: add `"expect":[{"kind":"popup"}]` to the action; the new tab is in `expected[].openedTabs`. An unmet expectation reads `met: false`, still with a 200.
- An element inside a frame, a stream of events, an action that must not run twice: `GET /api/v1/browser/frames`, `GET /api/v1/browser/events` and `operationId` (Quirks).

### 8. Do it on a schedule

For a page checked every hour or photographed every morning, write one Hoody Exec script: the SDK client `hoody` is already there, so no key and no chain of shell calls. Example 4 is complete. Give the script a slot of its own, use full paths (`/home/user/...`: scheduled scripts run as root), and run it once through its schedule and look at the file before you say it works.

### An app that runs on the person's machine

The person runs `hoody browser look 3000` on their machine, where the app listens on port 3000, and leaves it running. It starts a browser of its own on the first free slot from 20 to 29 and prints the number. From then on that browser, and no other, opens the app at its usual address, `http://localhost:3000/`: use it like every other slot (workflow 6) with the number the person gives you.

- A page that asks a second program on that machine, such as its API on port 8000, needs that port too: `hoody browser look 3000 8000`. Requests to a port that was not named fail in the browser.
- `localhost` with any other port is the computer itself, as in every browser there.
- When the browser stops, the redirect is gone, and a new start on the slot does not bring it back. Do not start, restart or stop the slot yourself; ask the person to run the command again.
- The command has to run where the app runs, so not in the computer and not over `ssh hoody.com`. It was tried on Linux, not yet on macOS and Windows.

### A browser window the person shares

For a site that needs the person's own sign-in, ask them to run `hoody browser share` on their machine. A window opens there. They sign in, keep the sites open in that one window, press Enter and leave it running. The window is then a slot like every other one, on the first free number from 20 to 29: the names of the files in `~/.hoody/browser-share/` on the computer are the numbers in use. They see everything you do in it. Read Example 5 before your first call to it, and never stop the slot unless the person asks: that ends their share.

### Save the sign-ins of a browser, load them again

The file holds the cookies and what the sites stored: whoever has it is signed in as the person. Say that once. Keep it where only their account can read it, and never show a value, only how many cookies and sites there are.

```bash
KIT="https://${P}-${C}-browser-4.${N}.computers.hoody.com/api/v1/browser"   # slot 4
F="$HOME/logins-$(date +%F-%H%M%S).json"
(umask 077; curl -sSf "$KIT/storage-state?start=false" -o "$F") &&
  jq '{cookies: (.cookies | length), sites: ([.cookies[].domain] | unique | length)}' "$F"
```

Later, load the file you saved into a browser that runs on this slot (it adds and overwrites, and clears nothing):

```bash
F="<the file>"
curl -sS --fail-with-body -X POST "$KIT/storage-state?start=false" -H 'Content-Type: application/json' --data-binary @"$F"
```

- Look at the open tabs before you load. If one of these sites is open there, say so and wait: loading replaces its cookies, and so the sign-in, under the open page. Only when the file also holds localStorage or IndexedDB of that site does it answer 409 `STORAGE_ORIGIN_IN_USE` normally before it writes anything.
- A site that keeps its sign-in in a database of the browser needs `&indexedDB=true` when you save; one that keeps it in sessionStorage needs `&sessionStorage=true` while its tab is open (look in the file: the site must stand in `sessionStorage`; a tab that could not be read stands in `skipped`). Loading that file opens an empty tab for each such entry and names it in `tabs` of the answer: open the site in the tab with that `tabId`, in any other tab it is not signed in. Firefox takes only cookies: a file that also holds localStorage, IndexedDB or sessionStorage is refused whole (501 `NOT_SUPPORTED`), so send only its `cookies` there.

### Test a site like a new visitor

For "Test my app like a new visitor" take an empty slot (workflow 1), so no sign-in is there. Stay on the site, sign in nowhere, send no form, change nothing. Then name each page you opened and what is broken on it, and say where the pictures are.

## Quirks & gotchas

- The `browser-X` hostname selects the instance: the proxy derives `browser_port` and `display` from it and overrides caller-supplied values. A `browser_id` (or another instance selector in the query or JSON body) that names a different instance is refused with 400 `INSTANCE_SELECTOR_CONFLICT`, `details.field` naming it, and nothing runs: leave it out or call that instance's own host. Choose the slot with the `browser-X` host.
- **Many calls start a browser with default options when none runs on the slot**, unless you pass `start=false` or an `instanceGeneration`. So `GET /api/v1/browser/metadata?start=false` and `GET /api/v1/browser/tabs?start=false` only look at what runs there (404: nothing). `GET /api/v1/browser/snapshot`, `POST /api/v1/browser/action`, `POST /api/v1/browser/wait`, `GET /api/v1/browser/stop`, `GET /api/v1/browser/shutdown`, `GET /api/v1/browser/devtools-url` and `GET /api/v1/browser/viewport`/`POST /api/v1/browser/viewport` never start one, nor do the history, health and metrics calls.
- A later start with a different `allowedOrigins`, `checkpointId` or `defaultMotion` is refused with 409 `REQUIRES_RESTART`, and one for another engine (Firefox or Chromium without stealth on a running stealth Chromium, or the other way round) with 409 `INSTANCE_BACKEND_MISMATCH`; every other difference is ignored without a word.
- `GET /api/v1/browser/restart` keeps the options the browser was started with unless you send new ones (a change between stealth Chromium and any other engine is 409 `INSTANCE_BACKEND_MISMATCH`: stop it, then start anew), but it is a new browser: tabs, cookies and logins are lost, except those of a browser started with a checkpoint (`checkpointId`), which keeps its stored logins (never one that sits in sessionStorage; in Chromium not one in a session cookie, a cookie without an end date; in Firefox only cookies and localStorage are kept).
- **End a browser only with `GET /api/v1/browser/stop` and the generation its start gave you** (`expectedGeneration=$GEN`; check first that `GEN` is not empty). A 409 means that yours is gone or was replaced: leave the slot alone. Stopping deletes the profile: tabs, cookies and logins are gone, history stays; the stored logins of a checkpoint stay for the next start with it, with the exceptions named above. A browser that was killed can leave its profile, cookies included, on the computer until a later start removes it.
- `GET /api/v1/browser/stop` waits a bounded time for the end and answers 200 even when it did not see it: the slot then refuses a start with 502 `INSTANCE_QUARANTINED` for a while. `GET /api/v1/browser/shutdown` does not wait and has no guard: do not use it.
- `stealth=true` is ignored on Firefox: the stealth engine is Chromium-only.
- Extensions need a headful instance and run on a persistent profile.
- `chromiumVersion`: full / major / channel (`stable|beta|dev|canary`); the first start with a new version blocks on the download.
- Console/network logs: `dropped` counts what the 500-entry buffers discarded. On the stealth engine the console log leaves out what the page writes with its console API, uncaught errors and unhandled rejections; the response says so with `capture: "partial"` and a `reason`.
- **An instance idle for 1 h is stopped, healthy or not.** The clock restarts at the end of every API request to the instance (except `GET /api/v1/browser/status` and the history, health, metrics, fingerprint, checkpoint-list and launch-preview calls), at a top-level navigation (a person clicking in the live view counts), at an attach through the `cdp-X` relay and at a start that finds it running. A request in flight or an open `cdp-X` connection keeps it alive; a connection on a legacy `http-<port>` URL does not. Recorded history survives.
- Instances do NOT survive a restart of the browser service or of the computer.
- **History is scoped by the host:** through a `browser-N` host you read and clear only instance N's history. To cover several instances, call each one's host. It is stored at `/hoody/storage/hoody-browser/history` and skips `about:blank`.
- **On the stealth engine a script runs in an isolated JavaScript world.** It sees the DOM, but globals the page's own scripts define read as `undefined`, and the call still returns 200. To read page JS state, start the slot with `stealth=false`, or read what the page wrote into the DOM (for example the text of `<script id="__NEXT_DATA__">`).
- Frames: `GET /api/v1/browser/frames` lists up to 200, each with a `frameId` that survives that frame's navigations. Put it into a target that is not a ref to act in that frame; a ref already belongs to its frame. `within` is a second target, matching one element, that the search stays inside.
- Events (tabs, dialogs, network, actions): `GET /api/v1/browser/events?limit=0` before you act gives the current `nextCursor`; pass it as `after` to read only newer ones. `type` and `tabId` filter, each filter with its own cursor; `waitMs` waits for a match.
- For an action or a batch that must not run twice, send an `operationId` of your own: a repeat of the same request within 15 minutes after its end answers the stored result. `GET /api/v1/browser/operations/{operationId}` shows what ran.
- A script that returns nothing gives `{}`.
- **An action by ref that navigates the page itself (a link click, a submit, a `pushState`) answers 200; the NEXT use of that snapshot's refs is stale.** A ref that is already stale answers `409 STALE_SNAPSHOT` without `details.outcome`: nothing was sent, take a new snapshot. If the page navigates during the action, the 409 carries `details.outcome` (workflow 6).
- **Treat the `cdp-X` URL like a credential:** anyone who can reach it controls the browser (navigate, run script, read cookies and page content). CDP is on by default on Chromium, so start with `useRemoteDebuggingPort=false` when the computer is shared.
- Use the URLs `GET /api/v1/browser/devtools-url` returns rather than building one: by default `https://{P}-{C}-cdp-X.{N}.computers.hoody.com/`, paired with `browser-X`, which a CDP client takes as it is (`connectOverCDP("https://{P}-{C}-cdp-X.{N}.computers.hoody.com/")`). It answers 404 when no instance runs, and 200 with null URLs when CDP is off.
- The `cdp-X` host relays only discovery (`/`, `/json`, `/json/list`, `/json/version`), `/json/protocol`, the `/devtools/` front end and DevTools WebSockets; `/json/new`, `/json/activate` and `/json/close` return 404. A discovery request starts Chromium instance X when it is not running, unless it comes from a web page (`403 CDP_CSRF_COLD_START`). A WebSocket attaches only to a running instance.
- At launch, viewport and geolocation are **JSON strings**, not `"WxH"` / `"lat,lng"`: `viewport={"width":1280,"height":800}`, `geolocation={"latitude":48.8,"longitude":2.3,"accuracy":50}` (URL-encoded in a query; a JSON body may hold plain objects). `viewport=null` turns off fixed-viewport emulation.
- `POST /api/v1/browser/viewport` takes an object, never a string: `{"viewport":{"width":1280,"height":800}}` (integers 1 to 8192) or `{"viewport":null}` for responsive. Responsive works only on Chromium (`501 NOT_SUPPORTED`) and only on an instance started responsive (`409 REQUIRES_RESTART`: stop it and start it again with `viewport=null`; tabs, cookies and logins are lost). `502 VIEWPORT_APPLY_INCOMPLETE` means the size was kept but some tabs did not apply it (`details.failedTabs`).
- Screenshot format is `png | jpeg | webp | base64` (no `json`). `quality` (0-100) holds for `jpeg` (80 without it) and `webp` (100 without it: give a lower one for a small file). A WebP over 16383 pixels wide or high is `422 PAGE_TOO_LARGE`. `base64` returns `{ data: "<b64>" }` and nothing else (a request with `marks` adds the marks fields).

## Common errors

Branch on the code, not on the message.

- `VALIDATION_ERROR` 400 — malformed viewport or geolocation, history `limit` not 1–500 or `offset` below 0, and `display is required when showBrowser=true (no DISPLAY detected)`, which happens only off the `browser-X` route.
- `NOT_FOUND` 404 — no instance on the slot, and this call does not start one.
- `INSTANCE_BACKEND_MISMATCH` 409 — `stealth` differs from the running instance's engine: repeat the option it was started with, or take another slot. Stopping it instead loses its tabs, cookies and logins.
- `INSTANCE_CHANGED` 409 — the `instanceGeneration` sent no longer matches the running instance (`details.expected` is null when no instance exists); look with `GET /api/v1/browser/metadata` and `start=false` (404: your browser is gone; without that option a fresh one starts, not signed in).
- `BROWSER_DISCONNECTED` 502 — the tab or the whole browser closed while the call ran. Look which with `GET /api/v1/browser/tabs` and `start=false` (404: the browser is gone, with its tabs; only a checkpoint may have kept its logins). A click or a submit may have gone through: check before you repeat it.
- `INSTANCE_SELECTOR_CONFLICT` 400 — an instance selector (`details.field`, such as `browser_id`) is malformed or names another instance than the `browser-X` host; nothing ran (see Quirks).
- `TIMEOUT` 504 from `GET /api/v1/browser/snapshot`, `POST /api/v1/browser/action` or `POST /api/v1/browser/wait` — the call spent its own budget (default 10000 ms, max 30000). `details.phase` says where; `details.outcome` `not-started` means nothing was sent. For `POST /api/v1/browser/wait` this is how a condition that never held is reported, without `details.outcome`.
- `TIMEOUT` 504 with `details.outcome` `unknown` and `details.phase` `launch`, `proxy` or `server` — the service stopped waiting (after 600 s by default, for a call with a time budget of its own about 5 s after that budget), and the work may still go on: with `details.phase` `launch` the instance may still come up (check `GET /api/v1/browser/metadata` with `start=false`), with `proxy` or `server` the call may already have taken effect. Look before you repeat it. With another phase (`action`, `upload`, `engine`) the call's own time ran out after the work had begun: look first here too. A 408 means the request's body never arrived in full.
- `TIMEOUT` 504 with `details.phase` `navigation` from `POST /api/v1/browser/browse`, or from a screenshot, PDF or markdown call that carries a URL — the site did not answer or finish within 30 s, the most there is. A page that had not arrived does not arrive later, and the tab keeps the page it had: do not read it as the new one, call again. When only the page's files are slow, `POST /api/v1/browser/browse` with `waitUntil=domcontentloaded` does not wait for them.
- `STALE_SNAPSHOT` 409 — a newer snapshot or a navigation replaced the ref's snapshot, or its iframe loaded a new document or was removed (`details.reason` `frame-navigated` or `frame-gone`); take a new snapshot. When `details.outcome` is present, read it before repeating an action.
- `TAB_BUSY` 409 — another operation holds that tab (`POST /api/v1/browser/action`, `GET /api/v1/browser/snapshot`, `POST /api/v1/browser/browse`, `POST /api/v1/browser/tab/close`, or a screenshot, PDF or markdown call that carries a URL); `details.op` names it; wait for it. `POST /api/v1/browser/wait` never holds the tab.
- `AMBIGUOUS_TARGET` 409 — the target matched more than one element; narrow it or use a ref.
- `TAB_NOT_FOUND` 404 — no tab with that id; `details.openTabs` lists the open ones (ids start at 1).
- `HANDOFF_ACTIVE` 409 — a person has the browser (workflow 4); look with `GET /api/v1/browser/handoff` and retry when it has ended. `TAB_PROTECTED` 409 — the page was used in a private handoff: use snapshots.
- `SHARE_KEY_REQUIRED` 401, `SHARE_ENDED` 410, `BROWSER_AWAY` 503, `NOT_ON_SHARED_BROWSER` 501, `SITE_NOT_SHARED` 403: the slot is a window that a person shares (Example 5). After `SHARE_ENDED` ask them for a new share, or start a browser of the computer on the slot.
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

`P`, `C` and `N` are the project id, the computer id and the server name, from `GET /api/v1/computers/{id}`.

### 1. Authenticated scrape — set session cookie, browse, extract, clear

**Goal:** read a page behind a login with a session cookie you were given, then clear the cookie jar and stop that browser. Use a slot nothing else uses: the check refuses a slot that already has an instance, but not one started there at the same moment (`exclusive=true` refuses that too, unless the browser service is an older one). The cookie value is a login: read it without echo and keep it out of command lines and source (in a shell that exports every assignment, `set -a`, run `set +a` first).

Each cookie needs `name`, `value`, and either an absolute http(s) `url` or both `domain` and `path`, never `url` together with one of them (400 `VALIDATION_ERROR` names the field). Optional: `httpOnly`, `secure` (with `url` leave it out, or it must match the scheme), `sameSite` (`Strict|Lax|None`), `expires` (Unix seconds, -1 = session). `GET $KIT/cookies?instanceGeneration=$GEN` reads them back with their values: do not print a login.

```bash
KIT="https://${P}-${C}-browser-2.${N}.computers.hoody.com/api/v1/browser"   # slot 2
# Only on an empty slot (404): start on a running slot makes no new instance (it hands that one back, or refuses).
if [ "$(curl -s -o /dev/null -w '%{http_code}' "$KIT/metadata?start=false")" = 404 ]; then
  GEN=$(curl -sSf "$KIT/start?showBrowser=false&stealth=false&useRemoteDebuggingPort=false&exclusive=true" | jq -er .instanceGeneration) && [ -n "$GEN" ] &&
  unset SESSION_TOKEN && read -rs SESSION_TOKEN &&   # the cookie value: not echoed, not in argv, not exported
  SESSION_TOKEN="$SESSION_TOKEN" jq -n '{cookies:[{name:"sessionid",value:env.SESSION_TOKEN,url:"https://app.example.com"}]}' \
    | curl -sSf -X POST "$KIT/cookies?instanceGeneration=$GEN" \
        -H 'Content-Type: application/json' --data-binary @- &&
  curl -sSf "$KIT/browse?url=https%3A%2F%2Fapp.example.com%2Fdashboard&instanceGeneration=$GEN" &&
  curl -sSf "$KIT/text?instanceGeneration=$GEN" | head -c 400 ||
  true   # a failed step (or head closing the pipe) still reaches the lines below, also under set -e
  unset SESSION_TOKEN
  [ -n "$GEN" ] && curl -sS -X DELETE "$KIT/cookies?instanceGeneration=$GEN" || true   # → {"cleared": true}
  [ -n "$GEN" ] && curl -sS "$KIT/stop?expectedGeneration=$GEN"   # the logged-in page is still open: end it too
else echo 'slot 2 is in use or did not answer 404: use a free slot'
fi
```

### 2. `POST /api/v1/browser/browse` with explicit viewport, locale, and User-Agent

**Goal:** look like a phone in France to a site that goes by language, time zone, the browser's location or the device. One that goes by the IP address still sees the computer's. These settings apply only when `GET /api/v1/browser/start` creates the instance, so use an empty slot: look first that nothing runs on slot 3, as in workflow 1 (an older browser service ignores the exclusive option below).

```bash
KIT="https://${P}-${C}-browser-3.${N}.computers.hoody.com/api/v1/browser"   # slot 3
curl -sSf "$KIT/start?showBrowser=false&stealth=true&exclusive=true\
&viewport=%7B%22width%22%3A390%2C%22height%22%3A844%7D&isMobile=true&hasTouch=true\
&locale=fr-FR\
&timezoneId=Europe%2FParis\
&userAgent=Mozilla%2F5.0%20(iPhone%3B%20CPU%20iPhone%20OS%2017_4%20like%20Mac%20OS%20X)%20AppleWebKit%2F605.1.15%20(KHTML%2C%20like%20Gecko)%20Version%2F17.4%20Mobile%2F15E148%20Safari%2F604.1\
&geolocation=%7B%22latitude%22%3A48.8566%2C%22longitude%22%3A2.3522%2C%22accuracy%22%3A20%7D" >/dev/null &&
curl -sSf -X POST "$KIT/browse" \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://httpbin.org/headers","active":true,"onlyIfNotExists":false}' &&
curl -sSf "$KIT/text" | head -c 500
```

### 3. Inspect browsing history (filter by domain; delete older entries only on request)

**Goal:** read slot N's history through its `browser-N` host, at most 500 entries per page. The delete at the end cannot be undone and has no domain filter: it removes every entry older than the cutoff on that slot, for all domains.

```bash
KIT="https://${P}-${C}-browser-1.${N}.computers.hoody.com/api/v1/browser"
# Slot 1's navs in the last hour, max 50:
SINCE=$(date -u -d '1 hour ago' +%FT%TZ)
curl -sSf "$KIT/history?since=$SINCE&limit=50" | jq '{total, has_more, sample: .entries[0]}'
# Just one domain:
curl -sSf "$KIT/history?domain=httpbin.org&limit=20" | jq '.entries | length'
# Only if the user asked for it: drop slot 1's entries older than 7 days, for every domain.
# BEFORE=$(date -u -d '7 days ago' +%FT%TZ)
# curl -sX DELETE "$KIT/history?before=$BEFORE&browser_id=1" | jq .   # → {"deleted": <n>}
```

### 4. A picture of a page every morning (Hoody Exec script)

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

  const gen = (await hoody.browser.instances.start({ showBrowser: false, exclusive: true }, slot)).data.instanceGeneration;
  try {
    const nav = await hoody.browser.page.navigate({ url: 'https://example.com', instanceGeneration: gen }, undefined, slot);
    if (nav.data.httpStatus >= 400) throw new Error(`the site answered ${nav.data.httpStatus}`);
    const shot = await hoody.browser.page.captureScreenshot({ instanceGeneration: gen, fullPage: true, format: 'base64' }, slot);
    const file = `/home/user/page-shots/${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.png`; // full path: this runs as root; the time keeps an earlier picture of the day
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
EXEC="https://${P}-${C}-exec-1.${N}.computers.hoody.com/api/v1/exec"
jq -n --rawfile s page-shot.js '{path:"page-shot.js",content:$s,ifNotExists:true}' \
  | curl -sS --fail-with-body -X POST "$EXEC/scripts/write" -H 'Content-Type: application/json' --data-binary @- &&
curl -s -X POST "$EXEC/schedules/trigger" -H 'Content-Type: application/json' \
  -d '{"scriptPath":"page-shot.js"}'   # status must be "ok"
curl -s "https://${P}-${C}-files-1.${N}.computers.hoody.com/api/v1/files/home/user/page-shots"
```

The script's URL can be opened like every other URL of the computer, and each call takes a picture. Deleting the script ends the schedule (see the `exec` skill).

### 5. Work in a window the person shares

- **Every call to the slot needs its key.** hoody-browser writes it to `~/.hoody/browser-share/<number>.json` on the computer and deletes the file when the share ends. Send it as the header `X-Hoody-Share-Key`, without printing it: `-H "X-Hoody-Share-Key: $(jq -r .key ~/.hoody/browser-share/20.json)"`. Do not print the key or put it in a file of yours.
- **Only the shared sites open.** Any other one answers `403 SITE_NOT_SHARED`, and the person is asked in their terminal. Tell them which site you need and why, and try again after their yes. After a no, do not ask again. A frame with such a site stays empty, or shows in a picture and is missing among the frames.
- Open your own tabs and close them when you are done. A tab the person opened cannot be closed (`403 NOT_YOUR_TAB`).
- Cookies, downloads that shall be kept, recordings, handoff, a new viewport, a restart and `cdp-X` do not exist there (`501 NOT_ON_SHARED_BROWSER`, the message says why). An upload sends the content of a file of the computer.
- The clipboard is theirs: keys that copy, cut or paste, and a middle click if their machine runs Linux, answer `403 COMMAND_NOT_SHARED`. Read text from the page and type it.
- When the person's machine sleeps, calls wait, then answer `503 BROWSER_AWAY`: nothing was done, send the call again later. A click that was running answers `details.outcome` `unknown`: look at the page before you repeat it.
- The share was tried on Linux and Windows, not yet on macOS.

## Reference

**Param notes for every section** (a parameter named here means this wherever a row lists it, unless its own section says otherwise):

- `browser_id` — Selects the instance: SDK and CLI clients send the request to the `browser-<N>` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-<N>` hostname it selects nothing; there `browser_host` + `browser_port` name the instance.
- `instanceGeneration` — Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance.
- `X-Hoody-Share-Key` — Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it.
- `tabId` — The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema.
- `start` — Controls instance creation behavior. Default mode: instances are created automatically. Set to `false` to prevent creation. When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value.
- `allowedOrigins` — Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere.

### `artifacts` (6) — Files the instance holds (create, list, get, download, delete, the text of a PDF)

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/browser/artifacts` | Store a file as an artifact | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body*` |
| `DELETE /api/v1/browser/artifacts/{artifactId}` | Delete an artifact | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/artifacts/{artifactId}/content` | Download an artifact's bytes | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/artifacts/{artifactId}` | Read an artifact's record | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/artifacts` | List the stored artifacts | `?browser_id` `?instanceGeneration` `?timeoutMs` `?kind` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/pdf-text` | Read the text of a PDF artifact | `?browser_id` `H:X-Hoody-Share-Key` `body*` |

**Param notes:**

- `timeoutMs` — Budget for the whole operation in milliseconds (1 to 30000, default 10000); the server bounds the request by `timeoutMs` plus 5 s. A plain integer. Repeating this key in the query string is `400 VALIDATION_ERROR`.
- `artifactId` — The artifact's id (`art_` and 32 lowercase hex digits), from `POST /artifacts`, `GET /artifacts` or a collected download. Any other form is `400 VALIDATION_ERROR` (`details.field` `artifactId`).
- `kind` — List only artifacts of this kind. Any other value, or repeating this key, is `400 VALIDATION_ERROR`. One of: `upload`, `download`, `recording`, `network`.

**Body shapes:**

- `POST /api/v1/browser/artifacts` body — `{ instanceGeneration: string|null, timeoutMs: int=10000, name*: string, mimeType: string="application/octet-stream", contentBase64*: string }` — Other keys are refused (`400 VALIDATION_ERROR`), the instance address (`browser_host`, `browser_port`) included: address the instance in the query.
  - `instanceGeneration` — Optional generation from /metadata or /start; a mismatch, or no running instance, is `409 INSTANCE_CHANGED` and nothing is changed. Overrides the query. An empty string is `400 VALIDATION_ERROR`; a JSON null means no guard.
  - `timeoutMs` — Budget for the whole operation in milliseconds (1 to 30000, default 10000; a plain integer). Overrides the query. The server bounds the request by `timeoutMs` plus 5 s.
  - `name` — Non-empty filename (<= 1024 raw chars; sanitized to <= 128 code points, separators stripped; '.' and '..' refused).
  - `mimeType` — The file's media type, a lowercase `type/subtype` token. The server lowercases a value and cuts its parameters (`; charset=…`) before it checks and stores it; anything else is `400 VALIDATION_ERROR`. The content is never inspected.
  - `contentBase64` — The file's bytes as strict RFC 4648 base64: the standard alphabet with padding, no line breaks or spaces. Decoded, at most 67108864 bytes (64 MiB); the whole request body at most 25165824 bytes (24 MiB) by default, which holds a little less than 18 MiB decoded.
- `DELETE /api/v1/browser/artifacts/{artifactId}` body — `{ instanceGeneration: string|null, timeoutMs: int=10000 }` — Optional. Other keys are refused (`400 VALIDATION_ERROR`), the instance address (`browser_host`, `browser_port`) included: address the instance in the query.
- `POST /api/v1/browser/pdf-text` body — `{ artifactId*: string, pages: int[]|null, maxChars: int=100000, timeoutMs: int=10000, instanceGeneration: string|null }`
  - `artifactId` — The PDF's artifact id: `art_` and 32 lowercase hex digits, from `/browse` with `download: "collect"` or from `POST /artifacts`. There is no URL input. An id of another instance, or of this address before a restart, is `404 ARTIFACT_NOT_FOUND`; an expired one is `410 ARTIFACT_EXPIRED`.
  - `pages` — … Each entry is a plain JSON integer (`3`, never `3.0`, `"3"` or `null`); a bad or repeated entry is a `400 VALIDATION_ERROR` with `details.field` `pages[i]` (for a repeat, the later index). A page past the end of the document is a `400 VALIDATION_ERROR` with `details.field` `pages` and `details.pageCount`. Omitted or null: every page, at most 2000 in one call.
  - `maxChars` — Budget for the text of all returned pages together, in UTF-16 code units. The page that does not fit is cut and returned with `partial: true`, and reading stops.
  - `timeoutMs` — Budget for the whole call, in milliseconds: waiting for the reader, reading the artifact and extracting the text. When it runs out the read is stopped (`504 TIMEOUT`, `details.phase` `conversion`).
  - `instanceGeneration` — From /metadata or /start. A different generation, or no instance running, is `409 INSTANCE_CHANGED` and nothing is read. An empty string is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`); JSON null means no check.

### `challenges` (2) — CAPTCHAs and bot challenges on a tab (list, set the policy)

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/challenges` | List the CAPTCHAs and bot challenges on a tab | `?browser_id` `?instanceGeneration` `?tabId` `?timeoutMs` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/challenges` | Watch a tab for CAPTCHAs, or hand them to a person | `?browser_id` `H:X-Hoody-Share-Key` `body*` |

**Param notes:**

- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value, or in a JSON body a value that is not a string, is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`); JSON null means no guard.
- `timeoutMs` — Budget in milliseconds (1 to 30000, default 10000). A value over 30000 is `400 VALIDATION_ERROR` with `details.limit` `timeoutMs`, `details.value` and `details.max` 30000, whether or not an instance runs.

**Body shapes:**

- `POST /api/v1/browser/challenges` body — `{ onChallenge*: "off" | "report" | "handoff", tabId: int, instanceGeneration: string|null, timeoutMs: int=10000 }`
  - `onChallenge` — Body only (in the query it is `400 VALIDATION_ERROR`, even when the body also has it): `off`, `report` or `handoff`.
  - `tabId` — The tab to watch, from /tabs (tab ids start at 1). Omitted: the active tab. An unknown id (0 included) is `404 TAB_NOT_FOUND`.
  - `instanceGeneration` — Optional generation guard (`409 INSTANCE_CHANGED` on a mismatch). Empty or not a string is `400 VALIDATION_ERROR`; JSON null means no guard.

### `checkpoints` (2) — Browser checkpoints

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/browser/checkpoints/{checkpointId}` | Delete a stopped checkpoint | `?browser_id` `?timeoutMs` `body` |
| `GET /api/v1/browser/checkpoints` | List browser checkpoints | `?browser_id` `?afterCheckpointId` `?timeoutMs` |

**Param notes:**

- `checkpointId` — The checkpoint to delete: `cp_` followed by 32 lowercase hexadecimal digits.
- `timeoutMs` — Time budget for this request in milliseconds, 1 to 30000 (default 10000). When it runs out the answer is `504 TIMEOUT`.
- `afterCheckpointId` — Paging cursor: list only checkpoints whose ID sorts after this one. Send the previous page's `nextAfterCheckpointId`; omit it for the first page.

**Body shapes:**

- `DELETE /api/v1/browser/checkpoints/{checkpointId}` body — `{ timeoutMs: int=10000 }`
  - `timeoutMs` — Time budget for this request in milliseconds, 1 to 30000 (default 10000). When it runs out the answer is `504 TIMEOUT`. Wins over the `timeoutMs` query parameter.

### `contexts` (5) — Browser contexts

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/browser/contexts` | Create a browser context | `?browser_id` `H:X-Hoody-Share-Key` `body` |
| `DELETE /api/v1/browser/contexts/{contextId}` | Delete a browser context | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/contexts` | List browser contexts | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/storage-state` | Export cookies and site storage | `?browser_id` `?start` `?instanceGeneration` `?timeoutMs` `?allowedOrigins` `?indexedDB` `?sessionStorage` `?contextId` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/storage-state` | Import cookies and site storage | `?browser_id` `?start` `?allowedOrigins` `H:X-Hoody-Share-Key` `body*` |

**Param notes:**

- `timeoutMs` — The operation's budget in milliseconds (1 to 30000, default 10000). A value outside the range, not a whole number, or a repeated query key is `400 VALIDATION_ERROR`. _(on `DELETE /api/v1/browser/contexts/{contextId}`, `GET /api/v1/browser/contexts`)_
- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). _(on `GET /api/v1/browser/storage-state`)_
- `timeoutMs` — Time limit for the export, in milliseconds (1 to 30000, default 30000; query or JSON body). Running out is `504 TIMEOUT` (`details.phase` `engine`). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`). _(on `GET /api/v1/browser/storage-state`)_
- `indexedDB` — Add each origin's IndexedDB databases to the export. `true` or `false`; any other value is a `400 VALIDATION_ERROR`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`indexedDB must not be repeated`).
- `sessionStorage` — Add each open tab's sessionStorage to the export. `true` or `false`; any other value is a `400 VALIDATION_ERROR`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`sessionStorage must not be repeated`).
- `contextId` — The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). _(on `GET /api/v1/browser/storage-state`)_

**Body shapes:**

- `POST /api/v1/browser/contexts` body — `{ instanceGeneration: string|null, timeoutMs: int=10000, proxy: { server*: string, username: string|null, password: string|null, bypass: string|null }|null }` — Optional. `proxy`, `instanceGeneration` and `timeoutMs`; any other key is `400 VALIDATION_ERROR`.
  - `instanceGeneration` — Optional guard: the generation from /metadata. A JSON `null` is no guard. An empty value is `400 VALIDATION_ERROR`; a mismatch is `409 INSTANCE_CHANGED`.
  - `timeoutMs` — The operation's budget in milliseconds (1 to 30000, default 10000).
  - `proxy` — A proxy for this context alone, in place of the instance's. Every request of the context's tabs goes through it, and it resolves their host names (with `socks4://` on Chromium the browser looks them up itself); the default context and the other contexts keep their own routes. …
- `DELETE /api/v1/browser/contexts/{contextId}` body — `{ instanceGeneration: string|null, timeoutMs: int=10000 }` — Optional. `instanceGeneration` and `timeoutMs` (also accepted in the query; the body wins); any other key is `400 VALIDATION_ERROR`.
- `POST /api/v1/browser/storage-state` body — `{ cookies: { name*: string, value*: string, domain: string, path: string, expires: number, httpOnly: bool, secure: bool, sameSite: "Strict" | "Lax" | "None", partitionKey: string, _crHasCrossSiteAncestor: bool }[], origins: { origin*: string, localStorage*: object[], indexedDB: browser_StorageDatabase[] }[], timeoutMs: int=30000, instanceGeneration: string, sessionStorage: { tabId: int, origin*: string, items*: object[] }[], skipped: object[], skippedTruncated: bool, contextId: string|null }` — At least one of `cookies`, `origins` and `sessionStorage`. Other top-level keys are refused (`400 VALIDATION_ERROR`, `Unsupported body keys: …`), and so is any key of an `origins` entry other than `origin`, `localStorage` and `indexedDB`.
  - `cookies` — Cookies to add, as on `POST /api/v1/browser/cookies` (`url`, or `domain` with `path`)
  - `origins` — localStorage entries and IndexedDB databases to write, per origin
  - `timeoutMs` — Time limit for the whole import
  - `instanceGeneration` — A mismatch is `409 INSTANCE_CHANGED`; nothing is written.
  - `sessionStorage` — sessionStorage to write: each entry opens one new tab that holds it.
  - `skipped` — Accepted so an export can be sent back as it is, and ignored.
  - `skippedTruncated` — Accepted so an export can be sent back as it is, and ignored.
  - `contextId` — The browser context to use: `ctx_default` (as omitted or JSON `null`), or an id from `POST /api/v1/browser/contexts`. Empty or malformed is `400 VALIDATION_ERROR`; an id of an earlier instance `409 INSTANCE_CHANGED`; a context that is gone `404 CONTEXT_NOT_FOUND`.

### `cookies` (3) — Cookie management

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/browser/cookies` | Clear all cookies | `?browser_id` `?start` `?instanceGeneration` `?allowedOrigins` `?contextId` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/cookies` | Get cookies | `?browser_id` `?start` `?instanceGeneration` `?url` `?allowedOrigins` `?contextId` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/cookies` | Set cookies | `?browser_id` `?start` `?instanceGeneration` `?allowedOrigins` `H:X-Hoody-Share-Key` `body*` |

**Param notes:**

- `instanceGeneration` — Optional guard: the instance generation from /metadata (query or JSON body). A mismatch is `409 INSTANCE_CHANGED` and no cookie is removed (also when no instance exists: `details.expected` is null), so a clear meant for an instance that was since replaced does not sign its replacement out. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). _(on `DELETE /api/v1/browser/cookies`)_
- `contextId` — The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). (query or JSON body; the body value wins) _(on `DELETE /api/v1/browser/cookies`)_
- `url` — Filter cookies by URL: only the cookies a browser would send to it (host-only cookies match their exact host, a path matches at a `/` boundary; a `wss` URL gets what the `https` URL gets, Secure cookies included, and `ws` what `http` gets). An empty or relative value, or a scheme other than `http`, `https`, `ws` and `wss`, is a `400 VALIDATION_ERROR`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`): the server's rule is on the key, not on the operation, so it applies here too even though this parameter is declared inline rather than shared.
- `contextId` — The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). _(on `GET /api/v1/browser/cookies`)_

**Body shapes:**

- `DELETE /api/v1/browser/cookies` body — `{ instanceGeneration: string|null, allowedOrigins: string[], contextId: string|null }` — Optional. `contextId` and `instanceGeneration` may be sent here instead of in the query; a value in the body wins over the query parameter of the same name.
  - `instanceGeneration` — Optional guard: the generation from /metadata. A JSON `null` is no guard. An empty value is `400 VALIDATION_ERROR`; a mismatch is `409 INSTANCE_CHANGED`.
  - `contextId` — The browser context to use: `ctx_default` (as omitted or JSON `null`), or an id from `POST /api/v1/browser/contexts`. Empty or malformed is `400 VALIDATION_ERROR`; an id of an earlier instance `409 INSTANCE_CHANGED`; a context that is gone `404 CONTEXT_NOT_FOUND`.
- `POST /api/v1/browser/cookies` body — `{ cookies*: { name*: string, value*: string, url: string, domain: string, path: string, expires: number, httpOnly: bool, secure: bool, sameSite: "Strict" | "Lax" | "None", partitionKey: string, _crHasCrossSiteAncestor: bool }[], instanceGeneration: string|null, allowedOrigins: string[], contextId: string|null }`
  - `instanceGeneration` — Optional generation from /metadata or /start. The body overrides the query. An empty string is 400 VALIDATION_ERROR. A JSON null means no guard. A mismatch is 409 INSTANCE_CHANGED and no cookies are set.

### `events` (1) — Browser events of a tab

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/events` | Read or wait for browser events | `?browser_id` `?instanceGeneration` `?after` `?tabId` `?type` `?limit` `?timeoutMs` `?waitMs` `H:X-Hoody-Share-Key` |

**Param notes:**

- `instanceGeneration` — The `instanceGeneration` from /metadata or /start. When given, the read runs only on that instance (`409 INSTANCE_CHANGED` otherwise), in addition to the check of `after`. An empty value is `400 VALIDATION_ERROR`.
- `after` — Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance and inherits the running instance's navigation scope: `allowedOrigins` with a cursor is a `400 VALIDATION_ERROR` naming `allowedOrigins`.
- `tabId` — Return only events of this tab. Tab ids start at 1. A closed tab's events stay readable while they are kept; 0 or an id that never existed returns no events. Empty means every tab.
- `type` — Return only events of this type.
- `limit` — The most events to return. `0` returns none and answers at once, with the current position in `nextCursor` and `dropped` up to it.
- `timeoutMs` — Time limit for the whole read, in milliseconds.
- `waitMs` — How long to wait for a matching event when there is none yet, in milliseconds. `0` answers at once. At most `timeoutMs`. With no match in time the answer is a `200` with no events.

### `frames` (1) — Live frames of a tab

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/frames` | List live frames of a tab with stable frame IDs | `?browser_id` `?instanceGeneration` `?tabId` `?timeoutMs` `H:X-Hoody-Share-Key` |

**Param notes:**

- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema.
- `timeoutMs` — Budget for the whole browser operation, starting at handler entry (instance provisioning is never inside it). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code.

### `handoff` (3) — Hand a visible browser to a person and take it back

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/browser/handoff/complete` | Return control to the agent | `?browser_id` `H:X-Hoody-Share-Key` `body*` |
| `GET /api/v1/browser/handoff` | Read the active or latest handoff | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/handoff` | Hand a visible browser to a person | `?browser_id` `H:X-Hoody-Share-Key` `body` |

**Param notes:**

- `instanceGeneration` — Optional generation guard: a value that is not the running instance's generation is 409 INSTANCE_CHANGED. Empty is invalid. JSON null omits the guard.
- `timeoutMs` — Milliseconds this call may take (1 to 30000, default 10000).

**Body shapes:**

- `POST /api/v1/browser/handoff/complete` body — `{ instanceGeneration: string|null, timeoutMs: int=10000, handoffId*: string }`
  - `handoffId` — The `handoffId` from the ready answer of POST /handoff.
- `POST /api/v1/browser/handoff` body — `{ instanceGeneration: string|null, timeoutMs: int=10000, tabId: int, reason: "verification" | "approval" | "other"="other", private: bool=false, expiresInMs: int=600000 }`
  - `timeoutMs` — Milliseconds this call may take, including the wait for requests already running (1 to 30000, default 10000).
  - `tabId` — The tab to hand over, from /tabs (tab ids start at 1). Omitted: the active tab.
  - `reason` — Why the person is asked to act. The dashboard shows it.
  - `private` — Pause agent reads too and suppress collection for the selected and newly discovered pages.
  - `expiresInMs` — Milliseconds the person has before the handoff expires (1 to 1800000, default 600000).

### `history` (2) — Browsing history

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/browser/history` | Delete browsing history | `?before` `?browser_id` `body` |
| `GET /api/v1/browser/history` | Query browsing history | `?since` `?domain` `?browser_id` `?limit` `?offset` |

**Param notes:**

- `before` — Delete entries before this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up.
- `browser_id` — Delete entries for specific browser ID only: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p<port>` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). _(on `DELETE /api/v1/browser/history`)_
- `since` — Return entries at or after this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up.
- `domain` — Filter by domain (exact match)
- `browser_id` — Filter by browser ID: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p<port>` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). _(on `GET /api/v1/browser/history`)_
- `limit` — Maximum entries to return (1-500, a whole number)
- `offset` — Number of entries to skip for pagination (a whole number)

**Body shapes:**

- `DELETE /api/v1/browser/history` body — `{ before: string, browser_id: string | int }` — The same two filters as a JSON object, instead of the query. Any other key, or a body that is not a JSON object, is `400 VALIDATION_ERROR`.
  - `before` — Delete entries before this ISO 8601 timestamp
  - `browser_id` — Delete entries for this browser ID only (see the `browser_id` query parameter)

### `instances` (13) — Operations for creating and managing browser instances

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/metadata` | Get instance metadata | `?browser_id` `?start` `?instanceGeneration` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/devtools-url` | Get DevTools URLs | `?browser_id` `?start` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/start` | Create or retrieve browser instance (options in a JSON body) | `?browser_id` `H:X-Hoody-Share-Key` `body` |
| `POST /api/v1/browser/restart` | Restart browser instance (options in a JSON body) | `?browser_id` `?start` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/restart` | Restart browser instance | `?browser_id` `?start` `?chromiumVersion` `?fingerprintId` `?useRemoteDebuggingPort` `?remoteDebuggingPort` `?remoteDebuggingAddress` `?extensions` `?extensionsDir` `?extensionsStoreIds` `?proxyServer` `?proxyUsername` `?proxyPassword` `?proxyBypass` `?enableQuic` `?enableDnsOverHttps` `?dnsOverHttpsUrl` `?display` `?showBrowser` `?sessionName` `?timezoneId` `?locale` `?userAgent` `?viewport` `?noViewport` `?geolocation` `?launchArguments` `?browser` `?firefoxVersion` `?firefoxExecutablePath` `?showDevtools` `?userProfile` `?isMobile` `?hasTouch` `?colorScheme` `?reducedMotion` `?forcedColors` `?permissions` `?webrtcPolicy` `?expectedGeneration` `?unset` `?stealth` `?iframe` `?iframe_url` `?maximize_new_windows` `?allowedOrigins` `?checkpointId` `?defaultMotion` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/shutdown` | Shutdown browser instance | `?browser_id` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/start` | Create or retrieve browser instance | `?browser_id` `?chromiumVersion` `?fingerprintId` `?useRemoteDebuggingPort` `?remoteDebuggingPort` `?remoteDebuggingAddress` `?extensions` `?extensionsDir` `?extensionsStoreIds` `?proxyServer` `?proxyUsername` `?proxyPassword` `?proxyBypass` `?enableQuic` `?enableDnsOverHttps` `?dnsOverHttpsUrl` `?display` `?showBrowser` `?sessionName` `?timezoneId` `?locale` `?userAgent` `?viewport` `?noViewport` `?geolocation` `?launchArguments` `?browser` `?firefoxVersion` `?firefoxExecutablePath` `?showDevtools` `?userProfile` `?isMobile` `?hasTouch` `?colorScheme` `?reducedMotion` `?forcedColors` `?permissions` `?webrtcPolicy` `?expectedGeneration` `?exclusive` `?stealth` `?iframe` `?iframe_url` `?maximize_new_windows` `?allowedOrigins` `?checkpointId` `?defaultMotion` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/stop` | Stop browser instance | `?browser_id` `?expectedGeneration` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/launch-preview` | Preview a launch without starting it | `?browser_id` `?chromiumVersion` `?fingerprintId` `?useRemoteDebuggingPort` `?remoteDebuggingPort` `?remoteDebuggingAddress` `?extensions` `?extensionsDir` `?extensionsStoreIds` `?proxyServer` `?proxyUsername` `?proxyPassword` `?proxyBypass` `?enableQuic` `?enableDnsOverHttps` `?dnsOverHttpsUrl` `?display` `?showBrowser` `?sessionName` `?timezoneId` `?locale` `?userAgent` `?viewport` `?noViewport` `?geolocation` `?launchArguments` `?browser` `?firefoxVersion` `?firefoxExecutablePath` `?showDevtools` `?userProfile` `?isMobile` `?hasTouch` `?colorScheme` `?reducedMotion` `?forcedColors` `?permissions` `?webrtcPolicy` `?expectedGeneration` `?exclusive` `?stealth` `?iframe` `?iframe_url` `?maximize_new_windows` `?allowedOrigins` `?checkpointId` `?defaultMotion` |
| `POST /api/v1/browser/launch-preview` | Preview a launch without starting it (JSON body) | `?browser_id` `body` |
| `GET /api/v1/browser/fingerprints` | List fingerprint profiles |  |
| `GET /api/v1/browser/fingerprints/{id}` | Show one fingerprint profile |  |
| `GET /api/v1/browser/status` | Instance status (passive) | `?browser_id` `?browser_host` `?browser_port` `?start` `H:X-Hoody-Share-Key` |

**Param notes:**

- `chromiumVersion` — Chromium/Chrome version selection for the instance. This option applies only when `browser=chromium`. Supported formats: Full version: `136.0.7103.113`; Major version: `136` (the build supplied with the computer when it has that major, else a known stable patch for the current OS); Channel tag: `stable`, `beta`, `dev`, `canary` Any other value is a `400 VALIDATION_ERROR` naming `chromiumVersion`. A full version that no download source has is a `400 VALIDATION_ERROR` too, answered once the download is refused. A major version with no known build is treated as if omitted. Omitted, the server uses the Chrome major of a `userAgent` you pass, and otherwise the Chrome build supplied with the computer: the stable build from its last successful update, so it starts without a download. It may lag the newest stable, and `browserFullVersion` in the metadata reports the version that started. If the computer has no supplied build, the server resolves the current `stable` build. Pass `stable` (or a version) to resolve it when the instance starts; a build the computer does not have is downloaded on first use. The request **blocks** until the requested browser build is available on the server.
- `fingerprintId` — Base fingerprint profile id. The server uses the `context` and `launch` defaults of the configured fingerprint profile with this id, then applies any request overrides over them (top-level options and `userProfile` values both win over the profile). An unknown id starts with an empty profile. The id is 1-64 letters, digits, `-` or `_`; any other value is `400 VALIDATION_ERROR`.
- `useRemoteDebuggingPort` — If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `remoteDebuggingPort` — Ignored. The kit always assigns the DevTools port itself (a caller-supplied value is never honoured, for isolation); read the assigned URLs from `/devtools-url` or the instance metadata. Kept only so older clients do not fail validation.
- `remoteDebuggingAddress` — Interface address to ask of the browser for the DevTools port: a host name or IPv4 address (`400 VALIDATION_ERROR` naming `remoteDebuggingAddress` otherwise). Empty means not set. Current Chrome ignores it and listens on `127.0.0.1` only; the metadata's `remoteDebuggingAddress` is the address really in use. Connect through the URLs `/devtools-url` returns.
- `extensions` — Comma-separated list (or JSON array string) of absolute extension directory paths to load. A path that contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile.
- `extensionsDir` — Directory containing extension subfolders to load (each subfolder is treated as an extension). A subfolder whose name contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile.
- `extensionsStoreIds` — Chrome Web Store extension IDs to download and load (Chromium only). Requires `showBrowser=true` and works only with `browser=chromium`. Each ID is 32 letters from `a` to `p`; anything else, or an ID the store does not offer, is a `400 VALIDATION_ERROR`. Downloads of the same extension are serialized across instances; an instance that waits more than 5 minutes for another instance's download fails with a "try again later" error. _(on `GET /api/v1/browser/restart`)_
- `proxyServer` — Proxy server URL (http, https, socks4, socks5, socks5h) with a host (on Firefox a SOCKS URL with its port); anything else, or credentials in the URL itself (`user:pass@`, send them as `proxyUsername` and `proxyPassword`), is `400 VALIDATION_ERROR` _(on `GET /api/v1/browser/restart`)_
- `proxyUsername` — Proxy username (if required). Only with an `http://` or `https://` `proxyServer`: the browser cannot authenticate to a SOCKS proxy, so `proxyUsername` or `proxyPassword` with a `socks://`, `socks4://`, `socks5://` or `socks5h://` proxy is a `400 VALIDATION_ERROR`.
- `proxyPassword` — Proxy password (if required)
- `proxyBypass` — Comma-separated list of hosts that should bypass the proxy. A NUL character is `400 VALIDATION_ERROR`.
- `enableQuic` — Enable QUIC/HTTP3 transport (`false` blocks QUIC). When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `enableDnsOverHttps` — Enable DNS-over-HTTPS for browser DNS resolution. When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `dnsOverHttpsUrl` — DoH resolver URL (HTTPS only, without a user name or password). When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `display` — X display number or identifier for headful mode. Required when `showBrowser=true` and no `DISPLAY` environment variable is set on the server. The number must be from 1 to 65535 (`400 VALIDATION_ERROR` otherwise).
- `showBrowser` — Whether to run the browser headful (visible). When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `sessionName` — Custom session name for identifying this browser instance
- `timezoneId` — IANA timezone identifier for browser geolocation. Matched in any letter case and passed to the browser in its canonical spelling (`europe/paris` becomes `Europe/Paris`).
- `locale` — BCP 47 language tag for browser locale
- `userAgent` — User agent string to apply to the browser context.
- `viewport` — Viewport configuration as JSON string. Example: {"width":1920,"height":1080,"deviceScaleFactor":1} Pass `null` to disable fixed-viewport emulation entirely: the page then follows the real browser window size (responsive; most useful in headful mode).
- `noViewport` — Set to `true` to disable fixed-viewport emulation (alias for `viewport=null`). The page then resizes with the browser window instead of being pinned to an emulated resolution. Cannot be combined with a fixed `viewport` object. On a restart, `false` turns off a `noViewport=true` the instance was started with, and the default viewport comes back. When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `geolocation` — Geolocation configuration as JSON string. Example: {"latitude":40.7128,"longitude":-74.0060,"accuracy":100} Anything other than a JSON object (`null`, an array, a number) is a `400 VALIDATION_ERROR`, and so is an object without both `latitude` and `longitude` or with a negative `accuracy` (meters).
- `launchArguments` — Additional Chromium/Firefox command-line arguments. Pass the query key repeatedly (`launchArguments=--a&launchArguments=--b`) or a single JSON array string (`launchArguments=["--a","--b"]`); every value is kept. Entries must be strings without a NUL character (400 otherwise). On Chromium, every entry must be a switch (`--name` or `--name=value`) that does not open a page: a positional URL or path and `--app` are refused, because a startup page loads before the browser's local-file block is in place. A kit started with local-file access enabled accepts `--app`. On every engine an entry that is not a switch is refused, and so are `--user-data-dir` and `--remote-debugging-pipe` on Chromium and `-profile` and `-juggler` on Firefox, which the kit manages itself (`400 VALIDATION_ERROR`). Chromium switches that name a program, library or file for the browser to run, load or write are refused whatever the kit's settings (`400 VALIDATION_ERROR`): every `--*-cmd-prefix`, `--*-launcher`, `--*-path`, `--*-dir`, `--*-file` and `--*-file-name`, `--load-apps`, `--load-and-launch-app`, `--pack-extension`, `--pack-extension-key`, `--webrtc-event-logging`, `--csd-debug-feature-directory`, `--browser-subprocess-path`, `--load-extension` and `--disable-extensions-except` (use `extensions`), `--register-pepper-plugins`, `--ppapi-flash-path`, `--log-file`, `--log-net-log`, `--trace-startup-file`, `--crash-dumps-dir`, `--trace-to-file`, `--trace-to-file-name`, `--disk-cache-dir`, `--ssl-key-log-file`, `--trace-config-file`, `--screenshot`, `--print-to-pdf`, `--custom-devtools-frontend`, `--export-uma-logs-to-file`, `--export-ukm-logs-to-file`, `--dump-browser-histograms`, `--enable-tracing-output`, `--local-sync-backend-dir`, and a `--js-flags` that passes V8 a flag that writes files (`--logfile`, `--log` and `--log-*`, `--prof*`, `--perf-*`, `--trace-turbo*`, `--redirect-code-traces*`, `--ll-prof`, `--gc-fake-mmap`, any `--*-file`, `--*-file-name`, `--*-filename`, `--*-path` or `--*-dir`); other V8 flags such as `--expose-gc` are accepted. On Firefox, flags that open a remote-control listener are refused the same way: `-marionette`, `--remote-debugging-port`, `--remote-allow-*`, `--start-debugger-server`, `--jsdebugger`, `--wait-for-jsdebugger` (one or two dashes, any case).
- `browser` — Browser engine (`chromium` or `firefox`). The raw HTTP query also accepts `chrome` as an alias of `chromium`; the SDK and the CLI accept only `chromium` and `firefox`. Fixed for the life of the instance: when omitted, the instance keeps its engine. _(on `GET /api/v1/browser/restart`)_
- `firefoxVersion` — Firefox version label (informational only). Playwright-managed Firefox builds are used by default. If omitted, a Playwright Firefox build is downloaded on demand. A value that is not a label (letters, digits, `.`, `-` or `_`, at most 64 characters) is ignored.
- `firefoxExecutablePath` — Absolute path to a Firefox executable already on the computer (overrides download). It must be a file the browser's user may execute, and its real path (links resolved) must be a Firefox executable in a location this browser service accepts, such as its own Firefox folder. Anything else is `400 VALIDATION_ERROR`. It must also be the Firefox build this browser service downloads itself: another build is not refused, but it may fail to start, or start with requests on its tabs failing.
- `showDevtools` — Whether to open DevTools for every tab on launch (headful Chromium only). When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `userProfile` — Optional user profile object (JSON string): `locale`, `timezoneId`, `userAgentString`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `deviceProfile.viewport`, `deviceProfile.isMobile` and `deviceProfile.hasTouch`. Precedence for each field: the top-level request option (`locale`, `timezoneId`, `userAgent`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `viewport`, `isMobile`, `hasTouch`) > `userProfile` > the fingerprint profile (`fingerprintId`, `default` when omitted) > the engine default. A value set here always replaces the fingerprint profile's value. `geolocation` and `deviceProfile.viewport` must be objects and get the same checks as the top-level `geolocation` and `viewport`; `deviceProfile.isMobile` and `deviceProfile.hasTouch` must be booleans, and the three media features take the top-level values; a bad value is a `400 VALIDATION_ERROR` naming the field. `deviceProfile.isMobile: true` with Firefox is refused as `isMobile=true` is. An empty value (`null`, `false`, `0`, `""`) is treated as not set; any other value that is not an object is `400 VALIDATION_ERROR`.
- `isMobile` — Emulate a mobile device: the page's `<meta name="viewport">` is honoured and touch events are enabled, as on a phone. `true` or `false` (also `1`/`0`, `yes`/`no`, `on`/`off`; a bare `?isMobile` is `true`); any other value is `400 VALIDATION_ERROR`. Chromium only: `isMobile=true` with `browser=firefox` is `400 VALIDATION_ERROR`, answered before anything starts. Needs a fixed viewport: `isMobile=true` (or `userProfile.deviceProfile.isMobile`) with `noViewport=true` or `viewport=null`, or with no viewport of the caller's own on a fingerprint profile whose `context.viewport` is null, is `400 VALIDATION_ERROR`. Combine it with `viewport` (and its `deviceScaleFactor`), `userAgent` and `hasTouch` for a consistent phone profile. Overrides `userProfile.deviceProfile.isMobile` and a fingerprint profile's `context.isMobile`.
- `hasTouch` — Emulate a touch screen: touch events on both engines, and `navigator.maxTouchPoints` above 0 on Chromium (Firefox leaves it at 0). Same value forms as `isMobile`; any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.deviceProfile.hasTouch` and a fingerprint profile's `context.hasTouch`.
- `colorScheme` — The `prefers-color-scheme` media feature pages see: `light`, `dark` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.colorScheme` and a fingerprint profile's `context.colorScheme`; omitted everywhere, the engine's default (`light`).
- `reducedMotion` — The `prefers-reduced-motion` media feature pages see: `reduce` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.reducedMotion` and a fingerprint profile's `context.reducedMotion`.
- `forcedColors` — The `forced-colors` media feature pages see: `active` or `none`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.forcedColors` and a fingerprint profile's `context.forcedColors`.
- `permissions` — Browser permissions granted to every site from the start, so pages never show the prompt: a comma-separated list, a JSON array string, or the query key repeated. Chromium: `geolocation`, `midi`, `midi-sysex`, `notifications`, `camera`, `microphone`, `background-sync`, `ambient-light-sensor`, `accelerometer`, `gyroscope`, `magnetometer`, `clipboard-read`, `clipboard-write`, `payment-handler`, `storage-access`, `local-fonts`, `local-network-access`, `screen-wake-lock`. Firefox: `geolocation`, `persistent-storage`, `push`, `notifications`, `screen-wake-lock`, `local-network-access`. Any other name, or a name the engine does not grant, is `400 VALIDATION_ERROR` (at most 32 names). The list replaces a fingerprint profile's `context.permissions`; an empty list grants none. A `geolocation` in effect always adds the `geolocation` permission.
- `webrtcPolicy` — Which network addresses WebRTC may use, so a page cannot read the computer's local or real address through it: `default` (the browser's own behaviour), `default_public_and_private_interfaces` (only the default route's interfaces), `default_public_interface_only` (only the default route's public address; no local addresses), `disable_non_proxied_udp` (no UDP that does not go through the proxy; WebRTC then needs a proxy to connect). Any other value is `400 VALIDATION_ERROR`. Chromium gets the `--webrtc-ip-handling-policy` switch, and its older name `--force-webrtc-ip-handling-policy`, added to your `launchArguments` (an entry of your own with either name next to `webrtcPolicy` is `400 VALIDATION_ERROR`; one from a fingerprint profile is replaced). Firefox gets the closest `media.peerconnection.ice.*` preferences (`default_address_only`, `no_host`, `proxy_only_if_behind_proxy`, `proxy_only`). Omitted, nothing is changed.
- `expectedGeneration` — Act only on the instance you last saw: the `instanceGeneration` from `/metadata` or `/start`. When another instance runs at the address (it was restarted or replaced), or none does, the answer is `409 INSTANCE_CHANGED` with `details.expected` set to the current generation (or `null`), and nothing is stopped, started or changed. An empty value, a repeated query key (whatever a JSON body sends), a JSON `null` or a value that is not a string is `400 VALIDATION_ERROR`.
- `unset` — Launch options to clear on this restart instead of inheriting them: a comma-separated list of option names (`unset=proxyServer,userAgent`; in a JSON body, an array of names). A cleared option takes the value it has when never set (the fingerprint profile's, else the default a fresh `/start` sends: `unset=stealth` is stealth again). Every launch option can be cleared, by its name or an alias (`noViewport` clears `viewport`, `quic` and `disableQuic` clear `enableQuic`, `doh` and `disableDnsOverHttps` clear `enableDnsOverHttps`, `dohUrl` clears `dnsOverHttpsUrl`). Clearing any Chrome version spelling (`chromiumVersion`, `chromeVersion`, `chromiumChannel`, `chromiumBuildId`) clears all four, and clearing `proxyServer` also clears `proxyUsername`, `proxyPassword` and `proxyBypass`. A name that is not a launch option (routing keys such as `browser_host`, `browser_port`, request controls such as `start`), an option this request also sets, or a JSON `null`, is `400 VALIDATION_ERROR` before anything stops. The cleared options are removed before the merge, and the merged result gets the usual checks before the running instance is stopped. Only on `/restart` (on `/start` it is `400 VALIDATION_ERROR`). Clearing `allowedOrigins` returns to the server's own origin list, or to no scope when the server has none. Clearing `checkpointId` starts with temporary storage and keeps the old checkpoint. Clearing `defaultMotion` returns to `instant`.
- `stealth` — Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. When omitted, the instance keeps its setting. Bare `?stealth` is treated as `true`. _(on `GET /api/v1/browser/restart`)_
- `iframe` — The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `iframe_url` — Explicit URL for the display iframe. _(on `GET /api/v1/browser/restart`)_
- `maximize_new_windows` — Control the `maximize_new_windows` flag stamped onto the generated display URL (always explicit `true`/`false`); when true the hoody-display client opens new top-level app windows maximized. When omitted, the instance keeps its setting. _(on `GET /api/v1/browser/restart`)_
- `checkpointId` — Saved browser state to launch with, named by the caller: `cp_` followed by 32 lowercase hexadecimal digits. Only /start, /restart and /launch-preview accept it. Needs checkpoint storage on the server: `GET /checkpoints` answers `enabled: false` when there is none, and a `checkpointId` is then `400 VALIDATION_ERROR`. The first launch with a new name creates the checkpoint. Omit it to keep the running instance's choice on reuse or restart. A checkpoint holds one browser family and belongs to at most one instance at a time (`409 CHECKPOINT_IN_USE`).
- `defaultMotion` — How `/action` and `/actions` pace input on this instance when a request does not say: `instant` (the default: input goes out at once) or `smooth` (natural pointer paths and varied typing and key timing; see `motion` on `POST /action`). A request's own `motion` wins. Launch option of `/start`, `/restart` and `/launch-preview` only (on any other route that addresses an instance it is `400 VALIDATION_ERROR`; `/stop`, `/shutdown`, `/devtools-url` and the server-wide routes ignore it); not taken from a fingerprint profile or `userProfile`. On a running instance, omit it to keep the current setting; a different explicit value on `/start` is `409 REQUIRES_RESTART` (an instance that never set it counts as `instant`). On `/restart`, omitted keeps the current setting and `unset=defaultMotion` returns to `instant`. Repeating it in the query is `400 VALIDATION_ERROR`, even when a JSON body sets it.
- `useRemoteDebuggingPort` — If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `extensionsStoreIds` — Comma-separated list (or JSON array string) of Chrome Web Store extension IDs to download and load. Requires `showBrowser=true` and works only with `browser=chromium`. Each ID is 32 letters from `a` to `p`; anything else, or an ID the store does not offer, is a `400 VALIDATION_ERROR`. Downloads of the same extension are serialized across instances; an instance that waits more than 5 minutes for another instance's download fails with a "try again later" error. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `proxyServer` — Proxy server for browser traffic: an `http://`, `https://`, `socks4://`, `socks5://` or `socks5h://` URL with a host, or `socks://` on Chromium only; anything else is `400 VALIDATION_ERROR`. On Firefox a SOCKS URL needs its port (Firefox has no default SOCKS port). `socks5h://` is passed to the browser as `socks5://`, which resolves hostnames through the proxy too. Credentials in the URL itself (`user:pass@`) are `400 VALIDATION_ERROR`: send them as `proxyUsername` and `proxyPassword`. It replaces a proxy set in the fingerprint profile. Example: `socks5://127.0.0.1:9050` _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `enableQuic` — Enable QUIC/HTTP3 transport. Defaults to `false` (QUIC blocked). Use `enableQuic=true` to re-enable QUIC. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `enableDnsOverHttps` — Enable DNS-over-HTTPS for browser DNS resolution. Defaults to `true`. The browser then asks the resolver of `dnsOverHttpsUrl` and no other: `localhost` and names in the computer's `/etc/hosts` still open, but names only the computer's own DNS knows do not, and nothing resolves while the resolver cannot be reached. `false` uses the computer's own DNS. With a proxy, the proxy resolves the names of pages. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `dnsOverHttpsUrl` — DoH resolver URL (HTTPS only, without a user name or password: `400 VALIDATION_ERROR`). Chromium keeps it in the browser's profile, so a checkpoint holds it too. Defaults to Cloudflare: `https://cloudflare-dns.com/dns-query`. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `showBrowser` — Whether to run the browser headful (visible). Defaults to `true`. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `noViewport` — Set to `true` to disable fixed-viewport emulation (alias for `viewport=null`). The page then resizes with the browser window instead of being pinned to an emulated resolution. Cannot be combined with a fixed `viewport` object. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `browser` — Browser engine to use (`chromium` or `firefox`). The raw HTTP query also accepts `chrome` as an alias of `chromium`; the SDK and the CLI accept only `chromium` and `firefox`. Fixed for the life of the instance. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `showDevtools` — Whether to open DevTools for every tab on launch (headful Chromium only) _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `exclusive` — Only start a new browser. When one already runs, starts or restarts at the address, whoever started it, the answer is `409 INSTANCE_EXISTS` and nothing is started or changed; one that is stopping is waited for. Of several such starts sent at the same moment only one succeeds, so a `200` means that this request started the browser. Default `false`: a running browser is returned. Any value but `true` or `false`, a repeated query key, or `expectedGeneration` beside `true` is `400 VALIDATION_ERROR`.
- `stealth` — Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. Defaults to `true`. Bare `?stealth` is treated as `true`. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `iframe` — The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `iframe_url` — Explicit URL for the display iframe. If not provided, the URL is auto-detected from the Host header subdomain pattern. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `maximize_new_windows` — Control the `maximize_new_windows` flag stamped onto generated display URLs (iframe pages, status pages, `iframe_url` metadata). The flag is always explicit (`true` or `false`); when true the hoody-display client opens new top-level app windows maximized. Enabled by default; set to `false` to keep the display client's centered default-size placement (the explicit `false` also overrides a display-side `default-settings.txt` enable). Explicit `iframe_url` values are never modified. _(on `GET /api/v1/browser/start`, `GET /api/v1/browser/launch-preview`)_
- `browser_host` — Instance host. Optional; must be paired with browser_port.
- `browser_port` — Instance port. Optional; must be paired with browser_host.
- `start` — Accepted and ignored: this route never starts an instance. _(on `GET /api/v1/browser/status`)_

**Body shapes:**

- `POST /api/v1/browser/start` body — `{ chromiumVersion: string, fingerprintId: string, useRemoteDebuggingPort: bool, remoteDebuggingPort: int, remoteDebuggingAddress: string, extensions: string[], extensionsDir: string, extensionsStoreIds: string[], proxyServer: string, proxyUsername: string, proxyPassword: string, proxyBypass: string, enableQuic: bool, enableDnsOverHttps: bool, dnsOverHttpsUrl: string, display: int | string, showBrowser: bool, sessionName: string, timezoneId: string, locale: string, userAgent: string, viewport: { width: int, height: int, deviceScaleFactor: number, screenWidth: int, screenHeight: int }|null, noViewport: bool, geolocation: { latitude: number, longitude: number, accuracy: number }, launchArguments: string[], browser: "chromium" | "firefox", firefoxVersion: string, firefoxExecutablePath: string, showDevtools: bool, userProfile: object, isMobile: bool, hasTouch: bool, colorScheme: "light" | "dark" | "no-preference", reducedMotion: "reduce" | "no-preference", forcedColors: "active" | "none", permissions: string[], webrtcPolicy: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp", expectedGeneration: string, exclusive: bool, stealth: bool, iframe: bool, iframe_url: string, maximize_new_windows: bool, extraHTTPHeaders: { [key: string]: string }, allowedOrigins: string[], checkpointId: string, defaultMotion: "instant" | "smooth", attach: { port*: int, key*: string } }` — The launch options as a JSON object, merged over the query string (the body wins on a repeated key). Options that address the instance (`browser_host`, `browser_port`) may be sent here too.
  - _(48 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/browser/restart` body — `{ start: bool, chromiumVersion: string, fingerprintId: string, useRemoteDebuggingPort: bool, remoteDebuggingPort: int, remoteDebuggingAddress: string, extensions: string[], extensionsDir: string, extensionsStoreIds: string[], proxyServer: string, proxyUsername: string, proxyPassword: string, proxyBypass: string, enableQuic: bool, enableDnsOverHttps: bool, dnsOverHttpsUrl: string, display: int | string, showBrowser: bool, sessionName: string, timezoneId: string, locale: string, userAgent: string, viewport: { width: int, height: int, deviceScaleFactor: number, screenWidth: int, screenHeight: int }|null, noViewport: bool, geolocation: { latitude: number, longitude: number, accuracy: number }, launchArguments: string[], browser: "chromium" | "firefox", firefoxVersion: string, firefoxExecutablePath: string, showDevtools: bool, userProfile: object, isMobile: bool, hasTouch: bool, colorScheme: "light" | "dark" | "no-preference", reducedMotion: "reduce" | "no-preference", forcedColors: "active" | "none", permissions: string[], webrtcPolicy: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp", expectedGeneration: string, unset: string[], stealth: bool, iframe: bool, iframe_url: string, maximize_new_windows: bool, extraHTTPHeaders: { [key: string]: string }, allowedOrigins: string[], checkpointId: string, defaultMotion: "instant" | "smooth" }` — The launch options as a JSON object, merged over the query string (the body wins on a repeated key). Options that address the instance (`browser_host`, `browser_port`) may be sent here too.
  - _(48 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/browser/launch-preview` body — `{ chromiumVersion: string, fingerprintId: string, useRemoteDebuggingPort: bool, remoteDebuggingPort: int, remoteDebuggingAddress: string, extensions: string[], extensionsDir: string, extensionsStoreIds: string[], proxyServer: string, proxyUsername: string, proxyPassword: string, proxyBypass: string, enableQuic: bool, enableDnsOverHttps: bool, dnsOverHttpsUrl: string, display: int | string, showBrowser: bool, sessionName: string, timezoneId: string, locale: string, userAgent: string, viewport: { width: int, height: int, deviceScaleFactor: number, screenWidth: int, screenHeight: int }|null, noViewport: bool, geolocation: { latitude: number, longitude: number, accuracy: number }, launchArguments: string[], browser: "chromium" | "firefox", firefoxVersion: string, firefoxExecutablePath: string, showDevtools: bool, userProfile: object, isMobile: bool, hasTouch: bool, colorScheme: "light" | "dark" | "no-preference", reducedMotion: "reduce" | "no-preference", forcedColors: "active" | "none", permissions: string[], webrtcPolicy: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp", expectedGeneration: string, exclusive: bool, stealth: bool, iframe: bool, iframe_url: string, maximize_new_windows: bool, extraHTTPHeaders: { [key: string]: string }, allowedOrigins: string[], checkpointId: string, defaultMotion: "instant" | "smooth" }` — Any `/start` option, by the same name.
  - _(47 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_

### `kit` (2) — Server monitoring and health check operations

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/health` | Health check |  |
| `GET /api/v1/browser/metrics` | Server metrics |  |

### `logs` (2) — Console and network logs

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/console` | Get console logs | `?browser_id` `?tabId` `?start` `?instanceGeneration` `?type` `?since` `?clear` `?allowedOrigins` `?after` `?limit` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/network` | Get network logs | `?browser_id` `?tabId` `?start` `?instanceGeneration` `?since` `?clear` `?allowedOrigins` `?after` `?limit` `?urlPrefix` `?method` `?resourceType` `?status` `?state` `H:X-Hoody-Share-Key` |

**Param notes:**

- `instanceGeneration` — Optional guard: the instance generation from /metadata. A mismatch is `409 INSTANCE_CHANGED` and nothing is read or cleared (also when no instance exists: `details.expected` is null), so a `clear=true` meant for an instance that was since replaced does not empty its replacement's buffer. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`).
- `type` — Filter by message type (log, error, warning, info, etc.). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`type must not be repeated`).
- `since` — Only return entries at or after this time: an ISO 8601 date or date-time, like `2026-10-05T12:00:00Z`. Omitted or empty means no time filter. Any other value (an epoch number, a word like `yesterday`) is a `400 VALIDATION_ERROR` naming `since`, never an unfiltered list. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`since must not be repeated`).
- `clear` — Clear the buffer after reading. `true` clears it; `false`, an empty value or omitting it leaves it. Any other value is a `400 VALIDATION_ERROR` naming `clear`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clear must not be repeated`). With a limit, clear only through nextCursor. Without a limit, clear all rows including staged observations. The returned page precedes clearing. _(on `GET /api/v1/browser/console`)_
- `after` — Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance and inherits the running instance's navigation scope: `allowedOrigins` with a cursor is a `400 VALIDATION_ERROR` naming `allowedOrigins`.
- `limit` — Limit matching rows. Empty means the default.
- `clear` — Clear the buffer after reading. `true` clears it; `false`, an empty value or omitting it leaves it. Any other value is a `400 VALIDATION_ERROR` naming `clear`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clear must not be repeated`). With a limit, clear only through nextCursor. Without a limit, clear all rows including staged observations. The returned page precedes clearing. A full clear advances past its own staged losses. A limited clear can report these losses on the next read. _(on `GET /api/v1/browser/network`)_
- `urlPrefix` — Only requests whose address starts with this text. Capitals count; `#` is `400 VALIDATION_ERROR`, because a request address has no fragment. Not together with `clear=true` (`400 VALIDATION_ERROR`).
- `method` — Only requests with this HTTP method, in capital letters. Not together with `clear=true` (`400 VALIDATION_ERROR`).
- `resourceType` — Only requests of these types, separated by commas: `document`, `stylesheet`, `image`, `media`, `font`, `script`, `texttrack`, `xhr`, `fetch`, `eventsource`, `websocket`, `manifest`, `other`, `ping`, `beacon`, `cspreport`. `xhr,fetch` are the calls a page makes for data. Not together with `clear=true` (`400 VALIDATION_ERROR`).
- `status` — Only requests answered with this HTTP status (`404`) or class (`4xx`). A request without an answer never matches. Not together with `clear=true` (`400 VALIDATION_ERROR`).
- `state` — Only requests in this state. Not together with `clear=true` (`400 VALIDATION_ERROR`). One of: `request`, `response`, `finished`, `failed`.

### `network` (1) — What a page requested, and what it gets (requests, HAR export, rules, conditions)

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/network/har` | Export the requests on record as a HAR file | `?browser_id` `?instanceGeneration` `?timeoutMs` `?tabId` `?urlPrefix` `?method` `?resourceType` `?status` `?state` `?body` `?includeSecrets` `H:X-Hoody-Share-Key` |

**Param notes:**

- `timeoutMs` — Budget for the whole operation in milliseconds (1 to 30000, default 10000).
- `tabId` — Only requests of this open tab (tab ids start at 1). Omitted: every tab, closed ones too.
- `urlPrefix` — Only requests whose address starts with this text. Capitals count; `#` is `400 VALIDATION_ERROR`, because a request address has no fragment.
- `method` — Only requests with this HTTP method, in capital letters.
- `resourceType` — Only requests of these types, separated by commas: `document`, `stylesheet`, `image`, `media`, `font`, `script`, `texttrack`, `xhr`, `fetch`, `eventsource`, `websocket`, `manifest`, `other`, `ping`, `beacon`, `cspreport`. `xhr,fetch` are the calls a page makes for data.
- `status` — Only requests answered with this HTTP status (`404`) or class (`4xx`). A request without an answer never matches.
- `state` — Only requests in this state. One of: `request`, `response`, `finished`, `failed`.
- `body` — Which bodies to include. One of: `none`, `response`, `request`, `both`.
- `includeSecrets` — Show addresses, headers, cookies and sent bodies as they are.

### `network.conditions` (2) — Offline and slow network

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/network/conditions` | Read network conditions | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/network/conditions` | Go offline or slow the network down | `?browser_id` `?contextId` `?timeoutMs` `H:X-Hoody-Share-Key` `body*` |

**Param notes:**

- `timeoutMs` — The operation's budget in milliseconds (1 to 30000, default 10000).
- `contextId` — The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`).

**Body shapes:**

- `POST /api/v1/browser/network/conditions` body — `{ contextId: string|null, offline: bool|null, latencyMs: int|null, downloadKbps: int|null, uploadKbps: int|null, reset: bool|null, instanceGeneration: string|null, timeoutMs: int=10000 }` — At least one condition, or `reset`. Any other key is `400 VALIDATION_ERROR`.
  - `contextId` — Only this context. Omitted: the instance.
  - `offline` — True: requests of pages, frames and workers fail without reaching the network. The exceptions are in the description of the route.
  - `latencyMs` — Chromium only. The least time in milliseconds from a request to its answer. 0: none.
  - `downloadKbps` — Chromium only. Kilobits a second towards the browser. 0: no limit.
  - `uploadKbps` — Chromium only. Kilobits a second from the browser. 0: no limit.
  - `reset` — Back to normal: for the instance and every context, or with `contextId` that context follows the instance again. Goes with no condition.
  - `instanceGeneration` — Optional guard: the generation from /metadata. A mismatch is `409 INSTANCE_CHANGED`.

### `network.requests` (2) — One request of a page (read it, keep its body as a file)

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/network/{requestId}` | Read one request: headers, timing and bodies | `?browser_id` `?instanceGeneration` `?timeoutMs` `?body` `?maxChars` `?includeSecrets` `?waitMs` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/network/{requestId}/artifact` | Keep the body of a request as an artifact | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |

**Param notes:**

- `requestId` — The `requestId` of a row of GET /network, of a network event in GET /events, or of a `response` condition or expectation that matched.
- `timeoutMs` — Budget for the whole operation in milliseconds (1 to 30000, default 10000).
- `body` — Which bodies to read. One of: `none`, `response`, `request`, `both`. _(on `GET /api/v1/browser/network/{requestId}`)_
- `maxChars` — The most characters of each body: of its text, or of its base64.
- `includeSecrets` — Show the address and all headers as they are.
- `waitMs` — How long to wait for the response to be complete when it is not yet, in milliseconds. `0` answers at once. At most `timeoutMs`. Used with `body=response` or `both`.

**Body shapes:**

- `POST /api/v1/browser/network/{requestId}/artifact` body — `{ body: "response" | "request"="response", name: string|null, waitMs: int=0, timeoutMs: int=10000, instanceGeneration: string|null }` — All fields are optional; other keys are refused.
  - `body` — Which body to keep. JSON body only.
  - `name` — The file name, at most 1024 characters. Without it, a name is made from the address and the type. JSON body only.
  - `waitMs` — How long to wait for the response to be complete when it is not yet, in milliseconds. `0` answers at once. At most `timeoutMs`. JSON body only.
  - `timeoutMs` — Budget for the whole operation in milliseconds (1 to 30000, default 10000). Overrides the query.
  - `instanceGeneration` — Optional generation from /metadata or /start. Overrides the query. A JSON null means no guard.

### `network.rules` (4) — Rules that block, mock or change requests

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/browser/network/rules` | Block, mock or change requests | `?browser_id` `?block` `?position` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |
| `DELETE /api/v1/browser/network/rules` | Delete all network rules | `?browser_id` `?tabId` `?contextId` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |
| `DELETE /api/v1/browser/network/rules/{ruleId}` | Delete a network rule | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/network/rules` | List network rules | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |

**Param notes:**

- `block` — Short form: resource types to block for the whole instance, separated by commas. A `block` in the body wins.
- `position` — Where the new rules go in the list. A `position` in the body wins. One of: `first`, `last`.
- `timeoutMs` — The operation's budget in milliseconds (1 to 30000, default 10000).
- `tabId` — Only the rules scoped to this tab. Not together with `contextId`.
- `contextId` — The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`).

**Body shapes:**

- `POST /api/v1/browser/network/rules` body — `{ rules: browser_NetworkRuleInput[]|null, block: ("document" | "stylesheet" | "image" | "media" | "font" | "script" | "texttrack" | "xhr" | "fetch" | "eventsource" | "manifest" | "other")[] | string | null, position: "first" | "last"|null="last", instanceGeneration: string|null, timeoutMs: int=10000 }` — Rules, the short form, or both. Any other key is `400 VALIDATION_ERROR`.
  - `rules` — The rules, in order.
  - `block` — Resource types to block for the whole instance: a list, or one text with commas.
  - `position` — `first` puts the new rules before the ones already there.
  - `instanceGeneration` — Optional guard: the generation from /metadata. A mismatch is `409 INSTANCE_CHANGED`.
- `DELETE /api/v1/browser/network/rules` body — `{ tabId: int|null, contextId: string|null, instanceGeneration: string|null, timeoutMs: int=10000 }` — Optional. The same fields as in the query; the body wins. Any other key is `400 VALIDATION_ERROR`.
  - `tabId` — Only the rules scoped to this tab.
  - `contextId` — Only the rules scoped to this context.
- `DELETE /api/v1/browser/network/rules/{ruleId}` body — `{ instanceGeneration: string|null, timeoutMs: int=10000 }` — Optional. The same fields as in the query; the body wins. Any other key is `400 VALIDATION_ERROR`.

### `operations` (1) — Results of actions sent with an operation ID

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/operations/{operationId}` | Read the result of an operation sent with an operationId | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |

**Param notes:**

- `operationId` — The `operationId` sent with POST /action or POST /actions.
- `instanceGeneration` — The generation that ran the operation. If it no longer matches the running instance → 409 INSTANCE_CHANGED, unless the server still keeps that generation's records (then it answers them, `source` `server`). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`).
- `timeoutMs` — Budget for the read, in milliseconds. Default 10000. Outside 1 to 30000 → 400.

### `page` (16) — Operations for interacting with browser tabs and content

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/browser/action` | Perform a native element action | `?browser_id` `H:X-Hoody-Share-Key` `body*` |
| `POST /api/v1/browser/actions` | Run a batch of action and wait steps on one tab | `?browser_id` `H:X-Hoody-Share-Key` `body*` |
| `GET /api/v1/browser/screenshot` | Capture browser screenshot | `?browser_id` `?start` `?url` `?tabId` `?instanceGeneration` `?format` `?quality` `?fullPage` `?selector` `?clip` `?mask` `?maskColor` `?hide` `?scale` `?marks` `?annotate` `?timeoutMs` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/eval` | Execute JavaScript (POST) | `?browser_id` `?start` `?instanceGeneration` `?allowedOrigins` `H:X-Hoody-Share-Key` `body*:application/json,text/plain` |
| `GET /api/v1/browser/eval` | Execute JavaScript | `?browser_id` `?start` `?instanceGeneration` `?tabId` `?timeoutMs` `?scriptBase64` `?script*` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/pdf` | Export page as PDF | `?browser_id` `?tabId` `?start` `?instanceGeneration` `?url` `?format` `?landscape` `?printBackground` `?margin` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/extract` | Extract structured rows from a tab | `?browser_id` `H:X-Hoody-Share-Key` `body*` |
| `GET /api/v1/browser/html` | Get page HTML | `?browser_id` `?tabId` `?start` `?instanceGeneration` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/markdown` | Get page as Markdown | `?browser_id` `?tabId` `?start` `?instanceGeneration` `?url` `?onlyMainContent` `?includeImages` `?includeLinks` `?frontmatter` `?maxChars` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/snapshot` | Capture or page a scoped accessibility snapshot | `?browser_id` `?instanceGeneration` `?tabId` `?timeoutMs` `?maxChars` `?includeValues` `?mode` `?maxDepth` `?cursor` `?sinceSnapshotId` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/snapshot` | Accessibility snapshot of a tab with element refs | `?browser_id` `?instanceGeneration` `?tabId` `?timeoutMs` `?maxChars` `?includeValues` `?mode` `?maxDepth` `?cursor` `?sinceSnapshotId` `H:X-Hoody-Share-Key` |
| `GET /api/v1/browser/text` | Get page text | `?browser_id` `?tabId` `?start` `?instanceGeneration` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/browse` | Navigate to URL (POST) | `?browser_id` `?start` `?allowedOrigins` `H:X-Hoody-Share-Key` `body*` |
| `GET /api/v1/browser/browse` | Navigate to URL | `?browser_id` `?start` `?url` `?tabId` `?waitUntil` `?timeoutMs` `?instanceGeneration` `?active` `?onlyIfNotExists` `?ignoreGetParameters` `?download` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/navigate` | Navigate tab history (back, forward, reload) | `?browser_id` `H:X-Hoody-Share-Key` `body*` |
| `POST /api/v1/browser/wait` | Wait for a condition in a tab | `?browser_id` `H:X-Hoody-Share-Key` `body*` |

**Param notes:**

- `url` — The URL to navigate to. Repeating this key IN THE QUERY STRING is a `400 VALIDATION_ERROR` (`url must not be repeated`), on GET and on POST alike: a request naming two destinations is answered rather than silently resolved to one of them. The rule is about the query string only: a JSON body property named `url` is governed by the body schema. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR` (`url must be an http, https or data URL, about:blank, or a chrome URL on Chromium; file and other local schemes are refused`), and a value that is not an absolute URL (such as `/etc/hostname`) is a `400 VALIDATION_ERROR` (`url must be an absolute URL, like https://example.com/`). Every other `about:` page is refused (Firefox's `about:reader?url=file:…` loads a local file), and `chrome:` is refused on Firefox, where it is the browser's own privileged UI. A value that is not a string is `url must be a string`. The `url` is checked before an instance is started, a tab is looked up, created or reused, or anything is navigated, and before `/pdf`'s `501 NOT_SUPPORTED`. On `/screenshot` and `/pdf` a supplied but empty `url=` is a `400 VALIDATION_ERROR` too (omit `url` to capture the current tab). The browser itself blocks local files as well (see "Local files" in the API overview). _(on `GET /api/v1/browser/screenshot`, `GET /api/v1/browser/browse`)_
- `format` — Output format: `png` (default), `jpeg` and `webp` answer the image bytes; a WebP image can be at most 16383 pixels wide and high (`422 PAGE_TOO_LARGE`). `base64` answers JSON with the PNG bytes base64-encoded. Any other value is a `400 VALIDATION_ERROR` naming `format`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`format must not be repeated`). _(on `GET /api/v1/browser/screenshot`)_
- `quality` — Image quality for `jpeg` and `webp` (0-100); not used for `png` or `base64`. Without it a JPEG has quality 80 and a WebP quality 100, which on Chromium loses nothing; a lower value makes a smaller file. A value that is not an integer from 0 to 100 is a `400 VALIDATION_ERROR` naming `quality`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`quality must not be repeated`).
- `fullPage` — Capture the entire scrollable page. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `fullPage`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`fullPage must not be repeated`).
- `selector` — Capture only the first element matching this CSS selector, at its own size; the page is scrolled to bring it into view. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `>>` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`selector=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `selector`. No match is `404 ELEMENT_NOT_FOUND`, and a match that is not visible (hidden, or with no size) or that `hide` covers (itself or anything it is rendered inside: an ancestor, a slot, a shadow host) is `422 ELEMENT_NOT_VISIBLE`, both at once rather than after the capture timeout. Cannot be combined with `clip` or `fullPage=true` (`400 VALIDATION_ERROR`). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`selector must not be repeated`).
- `clip` — Capture one area: `x,y,width,height` in CSS pixels from the page's top-left corner, for example `0,0,800,600`. `x` and `y` from 0 to 1000000, `width` and `height` above 0 and at most 16384; an empty `clip=` is refused too. With `fullPage=true` the area is measured on the whole page, otherwise on the viewport, and it is cut to what is there; an area entirely outside is a `400 VALIDATION_ERROR` naming `clip`, and so is a malformed value. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clip must not be repeated`).
- `mask` — Paint over every element matching this CSS selector with an opaque box in `maskColor`: in the top page and its open shadow roots, not inside iframes. A selector list such as `.cookie-banner, .ad` covers several. This is the option for keeping private data out of an image. Each box covers the match's own border box (content that overflows it or is positioned outside it is not covered); a match with `display: contents` has no box, so its rendered descendants are covered instead, and one with text directly inside it is `422 ELEMENT_NOT_VISIBLE` naming `mask` (mask an element that has a box). A selector that matches nothing covers nothing and the capture still succeeds, so check it against the page first (for example with /snapshot) when the cover matters. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `>>` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`mask=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `mask`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`mask must not be repeated`).
- `maskColor` — The colour of the `mask` boxes, as an opaque hex colour: `#RGB` or `#RRGGBB` (a colour with alpha, which would let the covered content show through, is refused). Default `#FF00FF` (pink). Any other value, an empty one, or `maskColor` without `mask`, is a `400 VALIDATION_ERROR` naming `maskColor`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maskColor must not be repeated`).
- `hide` — Leave out every element matching this CSS selector: a style rule (`visibility: hidden; opacity: 0`, both `!important`) is added to the page, every iframe and every open shadow root for the capture only and removed after it, so matches keep their space and are not painted, children included (except a child that sets `visibility: visible` inside a `display: contents` match, which has no box of its own to fade). It is a style rule, not a cover: a declaration the page itself marks `!important` in an element's `style` attribute wins over it, and a selector that matches nothing hides nothing while the capture still succeeds. To keep private data out of an image, use `mask`. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `>>` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`hide=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `hide`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`hide must not be repeated`).
- `scale` — `device` (default, also when `scale` is empty): one image pixel per device pixel, so a page with `devicePixelRatio` 2 gives an image twice its CSS size. `css`: one image pixel per CSS pixel. Any other non-empty value is a `400 VALIDATION_ERROR` naming `scale`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`scale must not be repeated`).
- `marks` — `interactive`: answer the marks JSON (see the description) instead of an image. Needs `format=base64`. The key's presence alone makes this a marks request: an empty or other value is a `400 VALIDATION_ERROR` naming `marks`, never a plain screenshot. With `marks`, `url`, `selector`, `clip`, `mask`, `hide` and `maskColor` are each a `400 VALIDATION_ERROR` naming the parameter (`mask` and `hide` are applied inside the page; take a plain screenshot with `mask` to keep private data out of an image), and so are `fullPage=true` and a `scale` other than `css`. A marks request never starts an instance (`404 NOT_FOUND` when none runs) and takes the tab gate (`409 TAB_BUSY`). It inherits the running instance's navigation scope, so `allowedOrigins` with `marks` is a `400 VALIDATION_ERROR` naming `allowedOrigins`, whatever its value. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`marks must not be repeated`).
- `annotate` — Read only with `marks`: `true` adds `annotatedData`, a copy of the image with each mark's outline and number drawn off the page (never a second capture). `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `annotate`. Ignored without `marks`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`annotate must not be repeated`).
- `timeoutMs` — Read only with `marks`: the marks request's whole budget, its wait for the instance's other screenshots included (default 10000). A value outside 1–30000 is a `400 VALIDATION_ERROR`; the server bounds the request by `timeoutMs` + 5 s. Ignored without `marks` (a plain screenshot keeps its own 30 s bounds). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`). _(on `GET /api/v1/browser/screenshot`)_
- `instanceGeneration` — Optional guard: the instance generation from /metadata (query, or a JSON body's key on POST). A mismatch is `409 INSTANCE_CHANGED` and the script does not run (also when no instance exists: `details.expected` is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). _(on `POST /api/v1/browser/eval`, `GET /api/v1/browser/eval`)_
- `timeoutMs` — Time limit for the script, in milliseconds (1 to 30000, default 30000). When it is spent the kit stops the script and answers `504 TIMEOUT` (`details.phase` `evaluate`); `details.terminated: false` means the script could not be stopped and may still be running, so check the tab before repeating a script with side effects. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`). _(on `GET /api/v1/browser/eval`)_
- `scriptBase64` — Set to `true` when `script` is base64-encoded (a `base64:` prefix on the script is also accepted). Avoids URL-encoding issues for scripts with special characters. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `scriptBase64`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`scriptBase64 must not be repeated`); a body property of the same name is governed by the body schema.
- `script` — JavaScript code to execute (can be base64 encoded). Repeating this key IN THE QUERY STRING is a `400 VALIDATION_ERROR` (`script must not be repeated`): two copies are two different programs and only the last would run. The rule is about the query string only: a JSON body property named `script` is governed by the body schema.
- `url` — Optional URL to navigate to before generating the PDF. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR` (`url must be an http, https or data URL, about:blank, or a chrome URL on Chromium; file and other local schemes are refused`), and a value that is not an absolute URL (such as `/etc/hostname`) is a `400 VALIDATION_ERROR` (`url must be an absolute URL, like https://example.com/`). Every other `about:` page is refused (Firefox's `about:reader?url=file:…` loads a local file), and `chrome:` is refused on Firefox, where it is the browser's own privileged UI. A value that is not a string is `url must be a string`. The `url` is checked before an instance is started, a tab is looked up, created or reused, or anything is navigated, and before `/pdf`'s `501 NOT_SUPPORTED`. On `/screenshot` and `/pdf` a supplied but empty `url=` is a `400 VALIDATION_ERROR` too (omit `url` to capture the current tab). The browser itself blocks local files as well (see "Local files" in the API overview). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`): the server's rule is on the key, not on the operation, so it applies here too even though this parameter is declared inline rather than shared. _(on `GET /api/v1/browser/pdf`)_
- `format` — Paper format: one of Letter, Legal, Tabloid, Ledger, A0, A1, A2, A3, A4, A5 or A6 (any letter case). Any other value is a `400 VALIDATION_ERROR` naming `format`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`format must not be repeated`). _(on `GET /api/v1/browser/pdf`)_
- `landscape` — Use landscape orientation. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `landscape`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`landscape must not be repeated`).
- `printBackground` — Include background graphics. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `printBackground`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`printBackground must not be repeated`).
- `margin` — Uniform margin: a non-negative number of pixels, or a number followed by `px`, `in`, `cm` or `mm` (e.g. '1cm', '0.5in'). Any other value, or a margin that leaves no printable area (twice the margin at least the paper's shorter side, such as `5in` on Letter), is a `400 VALIDATION_ERROR` naming `margin`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`margin must not be repeated`).
- `url` — Optional URL to navigate the tab to before reading it. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR`, and so is a value that is not an absolute URL or an empty `url=` (omit `url` to read the current page). The `url` is checked before an instance is started, a tab is looked up, or anything is navigated. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`). _(on `GET /api/v1/browser/markdown`)_
- `onlyMainContent` — `true`: only the main content (Defuddle's extraction). `false`: the whole page body, after the same cleanup. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `onlyMainContent`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`onlyMainContent must not be repeated`).
- `includeImages` — `false` removes images from the Markdown (embeds such as YouTube videos stay). `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `includeImages`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeImages must not be repeated`).
- `includeLinks` — `true` adds `links`: every `http`/`https` link on the page, resolved, without fragments, published like the Markdown's links, sorted and deduplicated, at most 10 000. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `includeLinks`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeLinks must not be repeated`).
- `frontmatter` — `true` puts a YAML frontmatter block (`title`, `author`, `site`, `published`, `language`, `description`, `source`; empty keys left out) on top of the Markdown. The block is not counted against `maxChars`. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `frontmatter`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`frontmatter must not be repeated`).
- `maxChars` — Longest Markdown body returned, in characters. A longer one is cut at the last line break within the limit when there is one after the first character, otherwise at the limit without splitting a surrogate pair; `truncated` is then true. Any value outside 1 to 2000000 is a `400 VALIDATION_ERROR` naming `maxChars`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maxChars must not be repeated`). _(on `GET /api/v1/browser/markdown`)_
- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema. _(on `POST /api/v1/browser/snapshot`, `GET /api/v1/browser/snapshot`)_
- `timeoutMs` — Budget for the whole browser operation, starting at handler entry (instance provisioning is never inside it). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code. _(on `POST /api/v1/browser/snapshot`, `GET /api/v1/browser/snapshot`)_
- `maxChars` — Hard cut on a line boundary; `truncated` reports it. A truncated excerpt may not parse as standalone YAML. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maxChars must not be repeated`). _(on `POST /api/v1/browser/snapshot`, `GET /api/v1/browser/snapshot`)_
- `includeValues` — Include the CONTENTS of form controls in the snapshot. Off by default: the accessibility tree serialises `input.value`, so a snapshot taken after the agent typed a password, card number or token would hand those back on every subsequent loop iteration. With the default, the value of a non-empty textbox, searchbox, spinbutton, slider or editable combobox (an input with a `<datalist>`, or `role=combobox`) renders as `<value hidden>`, whatever its label contains, and every node enclosing such a hidden value keeps its role and ref but loses its name (the browser puts a field's value into the name of a cell, row, button or link holding it; a native `<select>`'s choice does not count) (a text input or textarea given another role is treated as an editable region; a button-type input keeps its label); only a native `<select>` keeps its option names, when it holds nothing but `<option>`, `<optgroup>` and `<hr>` elements and none of them uses `aria-owns` or `aria-labelledby` or is editable (every other node in it keeps its role and ref but not its name or text), and the content of every other combobox, ARIA autocomplete popups and customizable selects with rich option content included, is hidden whole (an empty one renders with no value at all, so the caller can still tell them apart). Content inside an editable region (a `contenteditable` element, or a whole page in `designMode`) is hidden too: the region keeps its role and ref, its contents become `<value hidden>`, and its name is shown only when it is authored (`aria-label`, or `aria-labelledby` pointing at non-editable content); a whole page in `designMode` is one `<value hidden>` with no refs; text the snapshot folds from an editor into an enclosing element is hidden there too, as is the name of an element labelled (`aria-labelledby` or `<label>`) by an editor or by content holding a text field, or owning one (`aria-owns`), or named by a `<legend>`, `<caption>` or `<figcaption>` (hidden or not) holding one, shadow roots and slots included, and of an editor whose `aria-labelledby` names no visible text. If privacy checks time out or the evidence changes, text, computed names and link targets are hidden. Returned refs remain usable if the document and root are still verified. Navigation or an unverified root invalidates them. Neither fallback is retained, paged or compared. The filter guards against accidental exposure, not against a page that copies typed text into ordinary content. Set to `true` only when the values are known not to be sensitive. Omitted or empty uses the default (false); any other value than `true` or `false` is a `400 VALIDATION_ERROR`, and repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeValues must not be repeated`).
- `mode` — Interactive flattens ref-bearing controls and pointer targets, preserving filtered inline text. One of: `full`, `interactive`.
- `maxDepth` — Zero is the first node. Applied before flattening. Omit for unlimited depth.
- `cursor` — A `nextCursor` from an earlier answer, passed back verbatim: reads the next page of that capture, on the tab it came from. Not with `root`, `mode`, `maxDepth`, `sinceSnapshotId` or `includeValues=true`.
- `sinceSnapshotId` — A `snapshotId` this tab returned earlier, passed back verbatim: the answer holds only the changes since that capture when it can (see CHANGES in the description). Not with `includeValues=true`.
- `waitUntil` — Navigation readiness to wait for. networkidle is deliberately not offered. Repeating this key IN THE QUERY STRING is a `400 VALIDATION_ERROR` (`waitUntil must not be repeated`), on GET and on POST alike: two copies could disagree about when the navigation is done and only the last would be read. The rule is about the query string only: a JSON body property named `waitUntil` is governed by the body schema, not by this. One of: `commit`, `domcontentloaded`, `load`.
- `timeoutMs` — Budget for viewport settling + navigation. Omitted: the navigation itself may take up to 30000 ms (the server bounds the request with its request timeout, 600000 ms by default); with `download=collect`, 30000 ms bound the navigation and the download together (and the server bounds the request by 35 s). Present: the whole budget, and the server bounds the request by timeoutMs + 5 s. Either way a navigation that runs out of time is a `504 TIMEOUT` (phase navigation). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code. _(on `GET /api/v1/browser/browse`)_
- `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED (also when no instance exists, and no instance is spawned). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema. _(on `GET /api/v1/browser/browse`)_
- `active` — Make the tab active (focused) after navigation. Strict boolean: spell it `true` or `false` and nothing else. `1`, `0`, `yes`, `no`, `on`, `off`, `TRUE`, and a present-but-empty `?active=` are each rejected with `400 VALIDATION_ERROR` (`details.field` names the parameter) before any tab is created or reused. A supplied value is never coerced and never silently falls back to the default. ONLY omitting the parameter takes the default. Repeating the key is not an error on this parameter: the instance reads the last occurrence. That leniency is specific to the `/browse` booleans. The server rejects a repeated QUERY key named `url`, `waitUntil`, `script`, `scriptBase64`, `tabId`, `instanceGeneration`, `maxChars`, `includeValues` or `timeoutMs` with `400 VALIDATION_ERROR`. Those name a destination, a program or a bound, where two disagreeing copies must not resolve silently to one. That rule inspects the query string and nothing else: a JSON body property sharing one of those names, array-valued or not, is governed by the operation's body schema instead.
- `onlyIfNotExists` — Reuse an existing tab whose URL already equals the target instead of opening a new one. Only tabs of the default context (`ctx_default`) are reused, never a tab of an extra context or of a browser context a CDP client created. The reused tab is still navigated (this is tab reuse, not a navigation dedup). Same strict boolean rule as `active`: only `true` or `false`; anything else is `400 VALIDATION_ERROR`, never coerced. Tab URLs are compared only once the request is admitted: a refusal (`409 HANDOFF_ACTIVE` during a handoff) names no tab and says `reused: false`.
- `ignoreGetParameters` — Ignore query parameters when checking for existing URL. Same strict boolean rule as `active`: only `true` or `false`; anything else is `400 VALIDATION_ERROR`, never coerced.
- `download` — What to do when `url` answers with a file download. `cancel` (the default): cancel it and answer `422 NAVIGATION_IS_DOWNLOAD`. `collect`: store the file as an artifact and return it in `download` (`409 QUOTA_EXCEEDED` when the artifact store is full, `413 ARTIFACT_TOO_LARGE` over 64 MiB); only that 200 keeps it, so a request that ends another way (an error, `504 TIMEOUT`, the caller leaving) keeps no artifact. Any other value, or repeating this key in the query string, is `400 VALIDATION_ERROR`.

**Body shapes:**

- `POST /api/v1/browser/action` body — `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, operationId: string, action*: "click" | "fill" | "type" | "press" | "select" | "check" | "hover" | "scroll" | "drag" | "upload" | "drop", target: browser_Target, motion: "instant" | "smooth", to: browser_Target, before: browser_WaitCondition[], expect: { kind*: "popup" | "download" | "response", url: string, urlPrefix: string, method: string, status: int }[], dialog: browser_DialogPolicy, value: string, delayMs: int, key: string, files: { artifactId*: string }[], data: { text: string, html: string, url: string }, values: string[], checked: bool, button: "left" | "middle" | "right"="left", clickCount: int=1, modifiers: ("Alt" | "Control" | "Meta" | "Shift")[], deltaX: number, deltaY: number, after: { condition: browser_WaitCondition, observation*: "none" | "interactive" | "diff" }|null, point: { captureId*: string, x*: number, y*: number }, toPoint: { captureId*: string, x*: number, y*: number } }` — Which endpoints each action takes (checked before anything runs, 400 otherwise): click, hover, fill, type, select and check need `target`; press takes an optional `target` (without one the key goes to the focused element); scroll takes an optional `target` and, without one, needs a non-zero `deltaX` or `deltaY`; drag needs `target` and `to`; upload needs `target` and `files`; drop needs `target` and either `files` or `data`. …
  - _(20 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/browser/actions` body — `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, operationId: string, motion: "instant" | "smooth", steps*: browser_ActionStep[] }`
  - `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted.
  - `tabId` — Tab to act on (from /tabs; tab ids start at 1); omitted → active tab; unknown → 404 TAB_NOT_FOUND.
  - `timeoutMs` — Budget for the whole batch, every step and wait included (body overrides query).
  - `operationId` — … The same id with a different request is `409 OPERATION_CONFLICT` (`details.reason` `payload`); a repeat while the first is still running is `409 TAB_BUSY` with `details.operationId` and `details.state` `running`. …
  - `motion` — How every action step of the batch is paced, unless the step sets its own `motion`: `instant` (input goes out at once, as before) or `smooth` (the pointer moves along a natural path to the point it acts on, and typing and key presses get varied timing). … A query `motion` is `400 VALIDATION_ERROR`.
  - `steps` — 1 to 20 steps, run in order. An empty list or more than 20 steps is `400 VALIDATION_ERROR` (`details.limit` `steps`, `details.value` the number sent, `details.max` 20).
- `POST /api/v1/browser/eval` body — `{ script: string, tabId: int, scriptBase64: bool, instanceGeneration: string, timeoutMs: int=30000, allowedOrigins: string[] }` — Executes a JavaScript snippet provided in the request body. …
  - `script` — JavaScript code to execute
  - `tabId` — Tab to evaluate in (from `/tabs`; tab ids start at 1). Omitted: the active tab. Unknown → `404 TAB_NOT_FOUND`, malformed → `400`.
  - `scriptBase64` — Set to `true` when `script` is base64-encoded.
  - `instanceGeneration` — Optional guard, as the query parameter: a stale one is `409 INSTANCE_CHANGED` and the script does not run.
- `POST /api/v1/browser/extract` body — `{ instanceGeneration: string|null, tabId: int, timeoutMs: int=10000, root: browser_Target, rows*: browser_Target, fields*: { [key: string]: browser_ExtractField }, limit: int=100 }` — Optional root must match exactly one element. With root, rows must omit frameId, ref and within. Otherwise rows may target a frame or use one unique within container. Zero containers or zero ordinary rows give an empty result. A missing required root or single row ref is an error.
  - `instanceGeneration` — Require this generation. Null omits the guard.
  - `tabId` — The id of an open tab, from /tabs (tab ids start at 1). Omit to use the active tab. An id no open tab has is 404 TAB_NOT_FOUND. Null is 400 VALIDATION_ERROR.
  - `timeoutMs` — Time budget in milliseconds for finding the rows and reading them.
  - `root` — Optional container for the rows. It must match exactly one element: none is 404 ELEMENT_NOT_FOUND and several are 409 AMBIGUOUS_TARGET. Rows are then matched inside it, and rows must omit frameId, ref and within.
  - `rows` — The elements to read, one row per match in document order. … A ref reads that one element as the only row, and a ref that matches nothing is 404 ELEMENT_NOT_FOUND. frameId reads inside one frame, and within limits the rows to one container that must match at most once (none gives an empty result).
  - `fields` — 1–20 field names matching ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$ except __proto__, constructor and prototype. Each maps to one ExtractField.
  - `limit` — Most rows to return. Over 1000 is 400 VALIDATION_ERROR with details.limit rows.
- `POST /api/v1/browser/snapshot` body — `{ instanceGeneration: string|null, tabId: int, timeoutMs: int=10000, maxChars: int=30000, includeValues: bool=false, mode: "full" | "interactive"="full", maxDepth: int, cursor: string, sinceSnapshotId: string, root: browser_Target }`
  - `instanceGeneration` — Null omits the generation guard. Empty is invalid.
  - `tabId` — The tab to read, from /tabs (tab ids start at 1). Omitted: the active tab; a cursor reads the tab it came from.
  - `includeValues` — Only for non-sensitive form values. Never retained, compared or paged.
  - `mode` — Interactive flattens ref-bearing controls and pointer targets, preserving filtered inline text.
  - `root` — The one element whose subtree is captured, named like any Target (a ref, a semantic or CSS target, optionally with `frameId` and `within`). Must match exactly one element. Omitted: the whole page.
- `POST /api/v1/browser/browse` body — `{ url*: string, tabId: int, waitUntil: "commit" | "domcontentloaded" | "load"="load", timeoutMs: int, download: "cancel" | "collect"="cancel", instanceGeneration: string, active: bool=true, onlyIfNotExists: bool=false, ignoreGetParameters: bool=false, allowedOrigins: string[] }`
  - _(8 fields carry longer docs — see the spec shipped as `hoody-sdk/openapi.json` for full field semantics)_
- `POST /api/v1/browser/navigate` body — `{ instanceGeneration: string, tabId: int, direction*: "back" | "forward" | "reload", waitUntil: "commit" | "domcontentloaded" | "load"="load", timeoutMs: int=10000, dialog: browser_DialogPolicy }`
  - `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED. Empty string → 400 VALIDATION_ERROR; JSON null is treated as omitted.
  - `tabId` — The tab to navigate, an open tab id from `/tabs`; tab ids start at 1. Omitted: the active tab. An id that no open tab has returns `404 TAB_NOT_FOUND` with `details.openTabs`. A malformed id (a negative or fractional number, `null`, `""` or an array) returns `400 VALIDATION_ERROR`.
  - `direction` — Single-step navigation direction.
  - `waitUntil` — Navigation readiness to wait for (same choices as /browse; networkidle is not offered).
  - `timeoutMs` — Budget for viewport settling and navigation (plain JSON integer; body overrides query).
- `POST /api/v1/browser/wait` body — `{ instanceGeneration: string, tabId: int, timeoutMs: int=10000, condition*: browser_WaitCondition }`
  - `timeoutMs` — Budget for the whole browser operation (body overrides query).

### `performance` (1) — Page speed: load times, Core Web Vitals and the costliest requests

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/performance` | Measure how fast the page in a tab loads and reacts | `?browser_id` `?instanceGeneration` `?tabId` `?reload` `?cpuSlowdown` `?timeoutMs` `H:X-Hoody-Share-Key` |

**Param notes:**

- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance, the answer is `409 INSTANCE_CHANGED`. An empty value is `400 VALIDATION_ERROR`.
- `reload` — Load the page again and measure that load from its start. A page that is the result of a form is refused with `409 RELOAD_SENDS_FORM`.
- `cpuSlowdown` — How many times slower the device is, from 1 to 20. 4 is a common choice for a phone. Only with `reload=true`, for that one load. Chromium only.
- `timeoutMs` — Budget in milliseconds (1 to 30000). Omitted: 10000, or 30000 with `reload=true`.

### `recordings` (4) — Event timelines of an instance

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/browser/recordings/{recordingId}` | Delete a recording | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/recordings/{recordingId}` | Read a recording | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/recordings` | Start a recording (events-only timeline) | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body*` |
| `POST /api/v1/browser/recordings/{recordingId}/stop` | Stop a recording and store its timeline | `?browser_id` `?instanceGeneration` `?timeoutMs` `H:X-Hoody-Share-Key` `body` |

**Param notes:**

- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated); a JSON body property of the same name overrides the query. _(on `DELETE /api/v1/browser/recordings/{recordingId}`, `POST /api/v1/browser/recordings`, `POST /api/v1/browser/recordings/{recordingId}/stop`)_
- `timeoutMs` — Request deadline in ms (1 to 30000, default 10000; a JSON body property overrides the query). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). _(on `DELETE /api/v1/browser/recordings/{recordingId}`, `POST /api/v1/browser/recordings`, `POST /api/v1/browser/recordings/{recordingId}/stop`)_
- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated). _(on `GET /api/v1/browser/recordings/{recordingId}`)_
- `timeoutMs` — Request deadline in ms (1 to 30000, default 10000). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). _(on `GET /api/v1/browser/recordings/{recordingId}`)_

**Body shapes:**

- `DELETE /api/v1/browser/recordings/{recordingId}` body — `{ instanceGeneration: string|null, timeoutMs: int=10000 }`
  - `instanceGeneration` — From /metadata; mismatch → 409 INSTANCE_CHANGED; an empty string → 400 VALIDATION_ERROR; null is read as omitted. Overrides the query.
  - `timeoutMs` — Budget for deleting the recording in ms (1 to 30000, default 10000; a plain JSON integer; overrides the query).
- `POST /api/v1/browser/recordings` body — `{ instanceGeneration: string|null, timeoutMs: int=10000, mode*: "events" | "trace" | "video", includeScreenshots: bool=false, maxDurationMs: int=600000, maxBytes: int=52428800, name: string|null }`
  - `timeoutMs` — Budget for starting the recording in ms (1 to 30000, default 10000; a plain JSON integer; overrides the query).
  - `mode` — Recording mode. Only "events" is supported in v1; "trace" and "video" answer 501 NOT_SUPPORTED before any side effect.
  - `includeScreenshots` — Per-action screenshots (default false). In v1, true answers 501 NOT_SUPPORTED before any side effect (the timeline is events-only).
  - `maxDurationMs` — Maximum recording duration in ms (1 s to 10 min), counted on an absolute clock that a pause does not stop. Reaching it stops the recording (`stopReason` `max-duration`). A plain JSON integer.
  - `maxBytes` — Maximum timeline size in bytes (64 KiB to 50 MiB, UTF-8 JSON). Reserved in the artifact store until the recording stops or is deleted. Reaching it stops the recording (`stopReason` `max-bytes`). A plain JSON integer.
  - `name` — Optional label for the timeline artifact (cut to 128 characters; path separators and control characters are removed; null is read as omitted).
- `POST /api/v1/browser/recordings/{recordingId}/stop` body — `{ instanceGeneration: string|null, timeoutMs: int=10000 }`
  - `timeoutMs` — Budget for stopping the recording in ms (1 to 30000, default 10000; a plain JSON integer; overrides the query).

### `tabs` (5) — Browser tab lifecycle

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/browser/tab/activate` | Make a tab the active one | `?browser_id` `?start` `?allowedOrigins` `H:X-Hoody-Share-Key` `body*` |
| `POST /api/v1/browser/tab/close` | Close a browser tab | `?browser_id` `?start` `?allowedOrigins` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/tabs` | List browser tabs | `?browser_id` `?start` `?instanceGeneration` `?allowedOrigins` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/tab/new` | Open a new tab | `?browser_id` `?start` `?allowedOrigins` `H:X-Hoody-Share-Key` `body` |
| `GET /api/v1/browser/fingerprint-report` | What sites see in a tab | `?browser_id` `?instanceGeneration` `?tabId` `?timeoutMs` `H:X-Hoody-Share-Key` |

**Param notes:**

- `instanceGeneration` — The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). _(on `GET /api/v1/browser/fingerprint-report`)_
- `timeoutMs` — Time limit for the read, in milliseconds (1 to 30000, default 10000; query or JSON body). Running out is `504 TIMEOUT` (`details.phase` `engine`). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`).

**Body shapes:**

- `POST /api/v1/browser/tab/activate` body — `{ tabId*: int, instanceGeneration: string }` — Other keys are refused (`400 VALIDATION_ERROR`, `Unsupported body keys: …`).
  - `tabId` — The tab to activate (from `/tabs`; tab ids start at 1)
  - `instanceGeneration` — A mismatch is `409 INSTANCE_CHANGED`.
- `POST /api/v1/browser/tab/close` body — `{ tabId: int, instanceGeneration: string, allowedOrigins: string[] }`
  - `tabId` — The ID of the tab to close, from `/tabs` (tab ids start at 1)
  - `instanceGeneration` — … Tab ids start again at 1 in every new instance, so a close meant for an instance that was since replaced would close a tab of its replacement: a mismatch is `409 INSTANCE_CHANGED` and nothing is closed (also when no instance exists: `details.expected` is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). …
- `POST /api/v1/browser/tab/new` body — `{ url: string, active: bool=true, waitUntil: "commit" | "domcontentloaded" | "load", timeoutMs: int, instanceGeneration: string, contextId: string|null }` — Other keys are refused (`400 VALIDATION_ERROR`, `Unsupported body keys: …`).
  - `url` — Optional. Navigate the new tab here; the same rules as `/browse` (absolute `http`, `https` or `data`, `about:blank`, `chrome:` on Chromium engines).
  - `active` — Make the new tab the active one and bring it to the front (default true).
  - `waitUntil` — With `url`: as on `/browse`.
  - `timeoutMs` — With `url`: as on `/browse`. Without `url`: the time limit for opening the tab (default 30000).
  - `instanceGeneration` — As on `/browse`: a mismatch is `409 INSTANCE_CHANGED`.
  - `contextId` — The browser context to use: `ctx_default` (as omitted or JSON `null`), or an id from `POST /api/v1/browser/contexts`. Empty or malformed is `400 VALIDATION_ERROR`; an id of an earlier instance `409 INSTANCE_CHANGED`; a context that is gone `404 CONTEXT_NOT_FOUND`.

### `viewport` (2) — Runtime viewport policy of a running instance

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/browser/viewport` | Get the current viewport policy | `?browser_host` `?browser_port` `H:X-Hoody-Share-Key` |
| `POST /api/v1/browser/viewport` | Change the viewport at runtime | `?browser_host` `?browser_port` `H:X-Hoody-Share-Key` `body*` |

**Param notes:**

- `browser_host` — Instance host. Optional. Must be paired with browser_port; when both are omitted the single running instance is selected (400 AMBIGUOUS_INSTANCE with more than one).
- `browser_port` — Instance port. Optional. Must be paired with browser_host.

**Body shapes:**

- `POST /api/v1/browser/viewport` body — `{ viewport*: { width*: int, height*: int }|null, instanceGeneration: string }`
  - `viewport` — Fixed size {width,height} (integers 1..8192, no other keys), or null for responsive.
  - `instanceGeneration` — … A mismatch is `409 INSTANCE_CHANGED` and the viewport is not changed (also when no instance runs at the given address: `details.expected` is null). An empty or non-string value is `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). …


### Body schemas

- `browser_Target` — `{ ref: string, snapshotId: string, frameId: string, within: browser_Target, selector: string, role: string, name: string, label: string, text: string, placeholder: string, testId: string, exact: bool=true }`
  - … Exactly ONE of ref, selector, role, label, text, placeholder, testId must be set (400 otherwise). … Every target is strict: more than one match → 409 AMBIGUOUS_TARGET. … `frameId` is forbidden with `ref` (400): a ref already belongs to the frame it was captured in, so act inside an iframe with a ref from /snapshot or with `frameId`. …
  - `ref` — Element reference from the latest /snapshot of this tab (e.g. "e12"). Requires snapshotId.
  - `snapshotId` — The snapshotId the ref came from. Must be the tab's latest and no main-frame navigation may have happened since (409 STALE_SNAPSHOT otherwise). …
  - `frameId` — Frame ID from GET /frames: scopes a semantic or CSS target to that frame. Forbidden when ref is set.
  - `selector` — A single CSS selector (forced through Playwright's css engine; ">>" chaining and other engines are rejected with 400, and so is CSS the browser does not accept, such as `[a=1]`).
  - `role` — ARIA role (Playwright's closed role list; unknown → 400). Combine with name.
  - `name` — Accessible name, only with role.
- `browser_DialogPolicy` — `{ type*: "alert" | "confirm" | "prompt" | "beforeunload", response*: "accept" | "dismiss", promptText: string, message: string }`
  - Authorizes handling of ONE dialog raised once this action is dispatched (an earlier one stops the action); it never requires one (no dialog → `dialog: null`). A dialog that does not match, or a second dialog, is dismissed and the action fails with 409 UNEXPECTED_DIALOG (details.outcome says whether the mutation had completed).
  - `message` — If set, the dialog's message must equal this exactly to be handled.
- `browser_WaitCondition` — `{ kind*: "target" | "text" | "url" | "loadState" | "count" | "attribute" | "checked" | "all" | "any" | "response" | "networkQuiet", conditions: browser_WaitCondition[], eq: int, min: int, max: int, attribute: string, equals: string, contains: string, present: bool, checked: bool, stableForMs: int, target: browser_Target, state: "attached" | "detached" | "visible" | "hidden" | "enabled" | "disabled" | "domcontentloaded" | "load", text: string, match: "contains" | "equals"="contains", url: string, urlPrefix: string, status: int, method: string, quietMs: int=500, maxInflight: int=0 }`
  - Discriminated by `kind`. target: {target, state}; text: {target, text, match?}; url: exactly one of {url} (absolute, compared as normalized href) or {urlPrefix} (verbatim startsWith on href); loadState: {state}. count: {target, eq} or {target, min?, max?}: the number of elements the target matches …
  - `conditions` — all/any kinds: 1 to 8 child conditions (max nesting depth 2, max 8 leaves per tree).
  - `attribute` — attribute kind: lowercase HTML/ARIA attribute name on the safe allowlist or a non-secret, non-value data-* name (value is refused).
  - `equals` — attribute kind: exact value match against the published value (mutually exclusive with present and contains).
  - `contains` — attribute kind: non-empty substring match against the published value (mutually exclusive with present and equals).
  - `present` — attribute kind: whether the attribute exists on the target (mutually exclusive with equals and contains; present:false is satisfied when the target is absent).
  - `checked` — checked kind: required expected checked state.
  - `stableForMs` — Optional sampled stability duration in ms (forbidden in /action before).
- `browser_ExtractField` — `{ selector: string|null, read*: "text" | "attribute" | "href" | "exists", attribute: string, required: bool=false, type: "string" | "number" | "integer" | "boolean" | "url" }`
  - `selector` — Native light-DOM CSS relative to the row. Use :scope for direct children. Engine-only pseudo-classes and value attribute selectors are refused.
  - `attribute` — Required only for attribute. … Secret and value names are refused. href, src and poster resolve against the frame base URI.
  - `type` — Defaults to string, except exists (boolean only) and href (url, also accepts string). … A URL in text or a plain attribute must be absolute or start with /, ./, ../, ? or #.
- `browser_ActionStep` — `{ action: "click" | "fill" | "type" | "press" | "select" | "check" | "hover" | "scroll" | "drag" | "upload" | "drop", target: browser_Target, motion: "instant" | "smooth", to: browser_Target, before: browser_WaitCondition[], expect: { kind*: "popup" | "download" | "response", url: string, urlPrefix: string, method: string, status: int }[], dialog: browser_DialogPolicy, value: string, delayMs: int, key: string, files: { artifactId*: string }[], data: { text: string, html: string, url: string }, values: string[], checked: bool, button: "left" | "middle" | "right"="left", clickCount: int=1, modifiers: ("Alt" | "Control" | "Meta" | "Shift")[], deltaX: number, deltaY: number, after: { condition: browser_WaitCondition, observation*: "none" | "interactive" | "diff" }|null, point: { captureId*: string, x*: number, y*: number }, toPoint: { captureId*: string, x*: number, y*: number }, wait: browser_WaitCondition }`
  - One step of POST /actions: either `{"wait": WaitCondition}` alone (it waits as POST /wait does, inside the batch's budget), or an action object with `action` and the fields of a POST /action body: every action kind (`upload` and `drop` with `files` included), `before`, `expect`, `point` and `toPoint` work on a step as on POST /action, and `after` is allowed on the last step only (400 with `details.step` on an earlier one). `instanceGeneration`, `tabId`, `timeoutMs` and `operationId` belong to the batch and are refused on a step (400). …
- `browser_NetworkRuleInput` — `{ match*: { url: string|null, urlPrefix: string|null, urlPattern: string|null, method: string|null, resourceTypes: ("document" | "stylesheet" | "image" | "media" | "font" | "script" | "texttrack" | "xhr" | "fetch" | "eventsource" | "manifest" | "other")[]|null }, scope: { tabId: int|null, contextId: string|null }|null, times: int|null, action*: "block" | "mock" | "modify", mock: { status: int|null=200, headers: object|null, body: string|null, bodyBase64: string|null, artifactId: string|null }|null, modify: { setRequestHeaders: object|null, removeRequestHeaders: string[]|null }|null }`
  - `match` — Which requests are meant. Everything named must fit; at least one field is needed. One of `url`, `urlPrefix` and `urlPattern` at most.
  - `scope` — Exactly one of `tabId` and `contextId`. Omitted: the whole instance, with every tab and popup opened later. The rule goes when its tab or context closes.
  - `modify` — With `action: modify`: at least one change to the headers the browser sends. An answer cannot be changed on the way back; use a mock. On Firefox only without an address in `match` (`urlPattern: "*"` is fine).
- `browser_StorageDatabase` — `{ name*: string, version*: int, stores*: browser_StorageObjectStore[] }`
  - `stores` — An import takes at most 200 per database.
- `browser_StorageObjectStore` — `{ name*: string, autoIncrement*: bool, keyPath: string, keyPathArray: string[], indexes*: { name*: string, keyPath: string, keyPathArray: string[], multiEntry*: bool, unique*: bool }[], records*: { key: any, keyEncoded: any, value: any, valueEncoded: any }[] }`
  - `indexes` — An import takes at most 100 per store.
  - `records` — In key order. An import takes at most 50000 records per origin.
