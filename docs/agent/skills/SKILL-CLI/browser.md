> _**CLI skill · `browser` namespace** · ~16,064 tokens · hoody-sdk v1.0.13_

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
- `hoody browser pdf export` works on every Chromium instance, headless or with a window, so a page the person is signed in to is printed in the browser it is open in. Firefox answers `501 NOT_SUPPORTED`; `409 TAB_BUSY` can mean that the page's own print dialog is open.
- Flags: most fields are kebab-case flags (`instanceGeneration` → `--instance-generation`), an object field takes one flag per key (`target.ref` → `--target-ref`) or JSON (`--target-within <json>`, `--user-profile <json>`), and booleans are switches (`--no-stealth`, `--no-show-browser`, `--no-start`, `--clear`, `--include-values`).
- `-y` only skips the CLI's question: use it after the person's yes.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

## Common workflows

`C` is the computer id; the links need `P` and `N` too, its `project_id` and `server_name` from `hoody computers get "$C" -o json`. `--browser-id X` picks the slot (default 1). The commands below are complete: look into the Reference only for a job that is not here.

### 1. Open a page: picture, text or PDF

Takes an empty slot, opens the page, saves a picture and the text, and stops only the browser it started. `httpStatus` in the `hoody browser navigate` answer is the site's own status: check it, or you may save an error page.

```bash
case "$(hoody --computer "$C" browser get --browser-id 4 --no-start 2>&1 >/dev/null)" in
*'Error [404'*)   # nothing runs on slot 4
  GEN=$(hoody --computer "$C" browser start --browser-id 4 --no-show-browser --exclusive -o json | jq -er .instanceGeneration) &&
  hoody --computer "$C" browser navigate --browser-id 4 --instance-generation "$GEN" --url https://example.com &&
  hoody --computer "$C" browser screenshots capture --browser-id 4 --instance-generation "$GEN" --full-page --out-file page.png &&
  hoody --computer "$C" browser text get --browser-id 4 --instance-generation "$GEN" > page.txt; RC=$?
  [ -n "$GEN" ] && hoody --computer "$C" browser stop --browser-id 4 --expected-generation "$GEN"
  [ "$RC" = 0 ] || { echo 'a step failed: do not use the files' >&2; false; } ;;
*) echo 'slot 4 is in use or did not answer 404: take another number' ;;
esac
```

Other results, in place of the `screenshots capture` and `text get` lines (the last one keeps `; RC=$?`, which reports a failed step):

```bash
  hoody --computer "$C" browser html get --browser-id 4 --instance-generation "$GEN" > page.html &&   # or: markdown get … -o json | jq -er .markdown > page.md &&
  hoody --computer "$C" browser pdf export --browser-id 4 --instance-generation "$GEN" --out-file page.pdf &&
  hoody --computer "$C" browser screenshots save --browser-id 4 --full-page --out-file "/home/user/page-$(date +%F-%H%M%S).png"; RC=$?   # has no --instance-generation
```

`screenshots save` writes the file on the computer and replaces one that is already there, without asking. Every other `--out-file` is on the machine you run it on.

- **A page you built: two pictures, phone and desktop.** Phone: start with `--viewport '{"width":390,"height":844}' --is-mobile --has-touch` (not in Firefox). Desktop: another free slot, 1440 x 900, without these two. Look at both: nothing cut off or covered, no scrolling sideways.
- Leave the stop out to keep working in the same browser: it ends by itself after 1 h without use. Stopping loses its tabs, cookies and logins, so stop only a browser you started.
- On a slot that already runs one, `hoody browser start` hands that browser back and applies none of your options. When `stealth` differs it answers 409 `INSTANCE_BACKEND_MISMATCH`, and an omitted one counts as on: on a browser started with `--no-stealth` or `--browser firefox --no-use-remote-debugging-port`, repeat that option. For other options take another slot. With `--exclusive` the start answers 409 `INSTANCE_EXISTS` instead and changes nothing, so a browser you get is yours. An older browser service ignores it without a word: always look first too, as above. An older `hoody` refuses the option and starts nothing: update it.
- `hoody browser navigate` opens a new tab each time, unless you name a `--tab-id` or add `--only-if-not-exists` (takes a tab already on that URL and loads it again: what was typed there is lost). A `--url` on `hoody browser screenshots capture`, `hoody browser pdf export` or `hoody browser markdown get` replaces the page in the active tab.
- No display (503 `DISPLAY_UNAVAILABLE`, or 400 `display is required`): start headless, as above.

**The page that is open already as a PDF** (the person is signed in there): use that browser and send no address, because an address replaces the page. The slot is the number in the browser's link (`browser-<n>`). Not known? Read the tabs of 1, 2, 3 and so on, as in the first line below: 404 means that no browser runs there. Then take the `id` of the tab with the right `url`, and do not stop the browser afterwards.

```bash
hoody --computer "$C" browser tabs list --browser-id 1 --no-start -o json      # id, url, isActive of every tab
hoody --computer "$C" browser pdf export --browser-id 1 --no-start --tab-id <id> --print-background --out-file page.pdf
```

### 2. Authenticated scraping

Type name and password into the form (workflow 6), let the person sign in (workflow 4), or set a session cookie you were given (Example 1, one runnable script). For each of them:

1. Whoever can open the slot's `browser-X` or `cdp-X` URL can use the login. If others can open this computer's URLs, set a password first, with the person's yes: `api` skill, workflow 2, step a, with the program `browser` and access `true` in place of `http` and its ports. It covers `browser-X` and `cdp-X` of every slot, no other program: a browser with a window also stands on a display of its own (`display-<500+X>`), which stays open, and whoever can open the terminal still gets at the browser. To shut those too: `SKILL-CLI.md § How to gate`, "Close the tools, open nothing wider". Your own calls then need it too: `--kit-auth password --kit-user <user>`, with the password in `HOODY_KIT_PASSWORD`.
2. Start on an empty slot (workflow 1) and add `--no-use-remote-debugging-port`, which turns `cdp-X` off. For a cookie taken from another browser also use its `--user-agent`, `--viewport` and `--locale`.
3. Send the start's `instanceGeneration` on every call: after an idle stop (1 h) a call without it starts a fresh browser that is not signed in.
4. When the job is done, also after a failed step, end the browser you started for it with `hoody browser stop`: the login goes with it. In a browser that stays, `hoody browser cookies clear` empties the whole cookie jar, other sites included, and the open page stays open.

**Your own page behind HTTP Basic** (also a password group): in Chromium open `https://<user>:<password>@<host>/` once, both percent-encoded, then work at the address without them; on the first, the page's `fetch('/…')` fails. The tab list and metadata show the password: share neither, and stop the browser when done.

### 3. JS eval + logs

**Start with `--no-stealth` for what the page itself logs or defines.** The default stealth engine leaves out both without an error: `console.log` and uncaught errors are missing (`capture: "partial"`, so an empty list proves nothing), and `window.__NEXT_DATA__` or an app store reads as `undefined`.

In the block of workflow 1, add `--no-stealth` to the start and put these in place of the `screenshots capture` and `text get` lines:

```bash
  hoody --computer "$C" browser logs console list --browser-id 4 --instance-generation "$GEN" --type error -o json &&   # without --type: everything
  hoody --computer "$C" browser logs network list --browser-id 4 --instance-generation "$GEN" -o json &&
  hoody --computer "$C" browser evaluate --browser-id 4 --instance-generation "$GEN" --script 'document.title'; RC=$?   # the value alone; with -o json { "result": … }
```

- `hoody browser evaluate`: a script may take 30 s at most (504 `TIMEOUT`, `details.phase` `evaluate`).
- `hoody browser logs console list` and `hoody browser logs network list` each keep the last 500 entries. `--since <ISO time>` filters; page with `--limit` and `--after <nextCursor>`. `--clear` empties the log for every reader.
- **Read the JSON a page got instead of reading it off the page.** Find the request with `hoody browser logs network list` (`--resource-type xhr,fetch`, `--url-prefix <address>`), then read it by its `requestId` with `hoody browser network requests get` and `--body response`. Nothing is sent to the site. Look at `responseBody.truncated`: a body is cut at 100,000 characters, `--max-chars` allows up to 1000000. Do it at once: the browser drops bodies soon, and then the answer is 410 `BODY_UNAVAILABLE`. Bodies are not masked and can hold secrets: never print them whole for the person.
- `hoody browser network rules add` blocks requests, answers them itself or changes their headers; `hoody browser network conditions set` takes the browser offline or slows it down. Both hold for every tab until they are removed (`hoody browser network rules clear`, `--reset`) or the browser stops: remove them after a test. If others use this browser, give your own context (`--context-id`) both when you set and when you remove (in `hoody browser network rules add` it goes into each rule: `"scope":{"contextId":"…"}`): without it you change every tab, and removing takes away the others' rules and slowdowns too.
- `hoody browser performance get` says how fast the page in a tab loaded and why it is slow. With `--reload` it loads the page again: what was typed there and not saved is lost.

### 4. Hand a step to a person (login, CAPTCHA)

Opens the page in a browser with a window on an empty slot and prints the link for the person (the `handoffUrl` in the answer is only its path):

```bash
case "$(hoody --computer "$C" browser get --browser-id 4 --no-start 2>&1 >/dev/null)" in
*'Error [404'*)   # nothing runs on slot 4
  GEN=$(hoody --computer "$C" browser start --browser-id 4 --no-use-remote-debugging-port --exclusive -o json | jq -er .instanceGeneration) &&
  hoody --computer "$C" browser navigate --browser-id 4 --instance-generation "$GEN" --url https://example.com/login &&
  hoody --computer "$C" browser handoff start --browser-id 4 --instance-generation "$GEN" --reason verification --private --expires-in-ms 1800000 -o json \
    | jq -r --arg host "https://${P}-${C}-browser-4.${N}.computers.hoody.com" '$host + .handoffUrl' ;;
*) echo 'slot 4 is in use or did not answer 404: take another number' ;;
esac
```

Then:

```bash
hoody --computer "$C" browser handoff get --browser-id 4 -o json   # state "ready": the person still has it; go on only at "completed"
hoody --computer "$C" browser snapshot get --browser-id 4 --instance-generation "$GEN" --mode interactive -o json   # the first call afterwards
```

- `expired` (time over), `closed` and `crashed` also end it, but nobody pressed Done: ask the person, take the snapshot and start a new handoff. If no working tab is left, open one with `hoody browser tabs open` before the snapshot: `hoody browser navigate` is still refused then. `completed` only says that Done was pressed: see in the snapshot that the login is there.
- Give the link only to that person: whoever can open it controls the browser, the new login included.
- `--private` is for a password: you cannot read the page meanwhile and nothing of that tab, or of one opened meanwhile, is logged (other open tabs still are). Afterwards that page still refuses text, HTML, scripts and screenshots (409 `TAB_PROTECTED`): use snapshots there, or open an unrelated page. Leave it out for a CAPTCHA alone.
- Without `--expires-in-ms` it ends after 10 minutes; 30 is the most. When the person says they are done but did not press Done: `hoody --computer "$C" browser handoff complete <handoffId> --browser-id 4`.
- Until `hoody browser handoff get` says that it has ended, calls that change something in the browser, screenshots and page scripts answer 409 `HANDOFF_ACTIVE`; after it the same calls are refused until you have taken the snapshot (only a new tab may be opened, when none works), and older refs are void. `hoody browser stop`, `hoody browser restart` and `hoody browser shutdown` are not refused, during it or after it: they end the browser with what the person is doing in it.

### 5. Dedicated project browser — suggest it to the user

For a website project or business research, **offer** the user a recorded browser of its own that they can watch. Start it when they agree, not unprompted.

1. Look for an empty slot as in workflow 1, then start it there with a window, e.g. on 2: `hoody --computer "$C" browser start --browser-id 2 --exclusive`. `409 INSTANCE_EXISTS`: somebody has that slot, take another one (without `exclusive` you would get their browser, and your proxy would not apply). Chromium's window opens at 1920×1080. Add the identity the project needs: an egress proxy (`--proxy-server`, `--proxy-username`, `--proxy-password`, `--proxy-bypass`), `--user-agent`, `--viewport`, `--locale`, `--geolocation`, extensions. **A SOCKS proxy with a login is refused with `400`,** and so is a login inside the proxy's URL: take the provider's HTTP or HTTPS proxy, with name and password in their own fields. If there is only SOCKS, make it the computer's upstream (`egress`, workflow 1) and give the browser the egress address, `https://{P}-{C}-egress-1.{N}.computers.hoody.com:443`, as its proxy, without a login; that works only where the access rules ask for none. Check in the browser which IP a site sees before you rely on it.
2. Give the user `https://{P}-{C}-browser-2.{N}.computers.hoody.com/?view=display&start=false`, the live view. Whoever can open that host watches and controls the browser, its logins included: if that is too open, restrict it first (workflow 2, step 1). Keep `start=false`: without it the link starts a browser with default options on an empty slot, and only `hoody browser stop` and a new start bring yours. That loses what the person opened there: ask first. Without the whole query the link is a dashboard: the same view plus tabs, captures, history and logs.
3. `hoody browser devtoolsurls get` gives a second link, a live DevTools inspector. It is full control of the browser: only for someone you would give the browser to.
4. What the user or you open there goes into the slot's history (top-level navigations, best effort, kept 30 days) and survives the browser. Read it with `hoody browser history list` (`--since`, `--domain`, `--limit`; Example 3). `hoody browser history clear` cannot be undone and has no domain filter: with `--before` it deletes every older entry of the slot, without it ALL of the slot's history. Say what goes and wait for the yes.
5. After an idle stop (1 h without use) start it again with the same options before the user opens the link.
6. The console and network logs end with the browser. To keep them, offer a scheduled script (workflow 8) that reads on from the last `nextCursor` and stores the entries in `sqlite` or `files`. What the page itself logs is only there when step 1 started it with `--no-stealth` (workflow 3): decide it then, because a change later loses the logins.

### 6. Fill in a form, sign in, click

In a browser you started and navigated (workflow 1 without its picture and stop; for a login see workflow 2 first). Look at the fields, then send the whole form as one call:

```bash
VIEW=$(hoody --computer "$C" browser snapshot get --browser-id 4 --instance-generation "$GEN" --mode interactive -o json)
SNAP=$(jq -r .snapshotId <<<"$VIEW"); jq -r .snapshot <<<"$VIEW"
# SITE_PASSWORD is an exported variable: the password itself never stands in a command
jq -n '[{action:"fill",target:{label:"Email"},value:"a@example.com"},
        {action:"fill",target:{label:"Password"},value:env.SITE_PASSWORD},
        {action:"click",target:{role:"button",name:"Sign in"}},
        {wait:{kind:"target",target:{label:"Password"},state:"hidden"}}]' |
  hoody --computer "$C" browser actions run --browser-id 4 --instance-generation "$GEN" --timeout-ms 25000 --steps @-
```

One action alone, here on a ref out of the snapshot (`[ref=e12]`, with that answer's `snapshotId`), and one wait alone:

```bash
hoody --computer "$C" browser act --browser-id 4 --instance-generation "$GEN" --action click --target-ref e12 --target-snapshot-id "$SNAP"
hoody --computer "$C" browser wait --browser-id 4 --instance-generation "$GEN" --condition-kind text --condition-target-selector body --condition-text 'Saved'
```

- **A 200 from `hoody browser act` or `hoody browser actions run` means that the browser did it, not that the site accepted it:** end with a wait, as here for the password field to be gone (`hidden` also holds when the page no longer has it), or for a text only the next page shows. A `hoody browser wait` that is not met is 504 `TIMEOUT`.
- Actions: `click | fill | type | press | select | check | hover | scroll | drag | upload | drop` (`drop`: workflow 7). The target is a ref with its `snapshotId`, or exactly one of `selector`, `role` (+ `name`), `label`, `text`, `placeholder`, `testId`. `select` needs `values`, a list of option values or labels (`"values":["pro"]`); `check` needs `checked`, `true` or `false`. As flags: `--target-selector`, `--target-role` with `--target-name`, and so on (there is no `--target`); a drag's end takes `--to-ref` with `--to-snapshot-id`, `--to-selector`, ...; `--values pro` (a comma separates two), `--checked`. A label with a comma and `"checked":false` go through `actions run --steps`.
- Wait conditions (`kind`): `target` (with `state` `visible`, `hidden`, `enabled`, ...), `text`, `url` (`url` or `urlPrefix`), `loadState`, `count`, `attribute`, `checked`, `response`, `networkQuiet`, or `all`/`any` over several. As flags: `text` and `target` need a target (`--condition-target-selector`, `--condition-target-label`, ..., or `--condition-target-ref` with `--condition-target-snapshot-id`), `target` also `--condition-state`; `all`/`any` take `--condition-conditions <json>`. For search results wait for the first row (`target`, `visible`), not for a word that may already be on the page.
- A batch (`hoody browser actions run`) has 1 to 20 steps under one time budget (default 10 s, at most 30 s; stay below that, because the CLI itself gives up after 30 s and then you do not see what ran), stops at the first failing step (`details.failedStep`) and rolls nothing back. Send it again only when the error's `details.outcome` is `not-started` and `details.completedSteps` is 0.
- `details.outcome` `unknown` means that it may have run: look at the page before you repeat a click or a submit.
- **A page that asks "Really delete?" in a dialog of the browser:** without a rule for it the dialog is dismissed and the click answers 409 `UNEXPECTED_DIALOG`. When the person wants the thing done, click again with `--dialog-type confirm --dialog-response accept`; `--dialog-message` with the exact text accepts only that question. Other types: `alert`, `prompt`, `beforeunload`. Read `details.outcome` first: the click may already have done something.
- A newer snapshot or a page change makes old refs 409 `STALE_SNAPSHOT`: take a new snapshot. The other targets are not affected.
- Typed values read as `<value hidden>` in a snapshot unless you pass `--include-values`.
- None of these calls starts a browser: a stopped or replaced one answers 409 `INSTANCE_CHANGED`; without the generation an empty slot answers 404 `NOT_FOUND`.

### 7. Download or upload a file; popups

A download is cancelled unless the action that starts it asks for it:

```bash
ART=$(hoody --computer "$C" browser act --browser-id 4 --instance-generation "$GEN" --action click --target-text 'Export CSV' --expect kind=download -o json | jq -er '.expected[0] | .artifact.artifactId // error(.reason)') &&
hoody --computer "$C" browser artifacts download "$ART" --browser-id 4 --out-file report.csv
```

Upload: store the file, then put it into the page's file input. A file up to about 90 KB fits a command line; send a larger one through the HTTP API.

```bash
B64=$(base64 -w0 form.pdf) &&
ART=$(hoody --computer "$C" browser artifacts create --browser-id 4 --name form.pdf --content-base64 "$B64" -o json | jq -er .artifactId) &&
hoody --computer "$C" browser act --browser-id 4 --instance-generation "$GEN" --action upload --target-label 'CV' --files "artifactId=$ART"
```

- Save the file with `hoody browser artifacts download` before the browser stops: artifacts last at most 1 hour and end with it. For a big file give both calls more time: `--timeout-ms 25000` (without it 10 s).
- When the URL itself is the file, `hoody browser navigate` answers 422 `NAVIGATION_IS_DOWNLOAD` unless you send `--download collect`; then the stored file is in `download`.
- A drop area without a file input: the action `drop` in place of `upload`, with the area as target and the same `files` (1 to 10, together at most 16 MiB). For text or a link give `--data-text` or `--data-url` in place of the files. 422 `INVALID_ACTION_TARGET`: the page did not take it there.
- Popups: add `--expect kind=popup` to the action; the new tab is in `expected[].openedTabs`. An unmet expectation reads `met: false`, still with a 200.
- An element inside a frame, a stream of events, an action that must not run twice: `hoody browser frames list`, `hoody browser events list` and `operationId` (Quirks).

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
KIT="https://${P}-${C}-browser-4.${N}.computers.hoody.com/api/v1/browser"      # 4 is the slot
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

- The `browser-X` hostname selects the instance: the proxy derives `browser_port` and `display` from it and overrides caller-supplied values. A `browser_id` (or another instance selector in the query or JSON body) that names a different instance is refused with 400 `INSTANCE_SELECTOR_CONFLICT`, `details.field` naming it, and nothing runs: leave it out or call that instance's own host. Choose the slot with `--browser-id X`, a whole number (0, 1, 2, ...). The CLI puts it in the hostname, and refuses any other value before it sends anything, but an empty one (`--browser-id "$X"` with X unset) means slot 1.
- **Many calls start a browser with default options when none runs on the slot**, unless you pass `--no-start` or an `instanceGeneration`. So `hoody --computer "$C" browser get --browser-id X --no-start` and `hoody --computer "$C" browser tabs list --browser-id X --no-start` only look at what runs there (404: nothing). `hoody browser snapshot get`, `hoody browser act`, `hoody browser wait`, `hoody browser stop`, `hoody browser shutdown`, `hoody browser devtoolsurls get` and `hoody browser viewport get`/`hoody browser viewport set` never start one, nor do the history, health and metrics calls.
- A later start with a different `--allowed-origins`, `--checkpoint-id` or `--default-motion` is refused with 409 `REQUIRES_RESTART`, and one for another engine (Firefox or Chromium without stealth on a running stealth Chromium, or the other way round) with 409 `INSTANCE_BACKEND_MISMATCH`; every other difference is ignored without a word.
- `hoody browser restart` keeps the options the browser was started with unless you send new ones (a change between stealth Chromium and any other engine is 409 `INSTANCE_BACKEND_MISMATCH`: stop it, then start anew), but it is a new browser: tabs, cookies and logins are lost, except those of a browser started with a checkpoint (`--checkpoint-id`), which keeps its stored logins (never one that sits in sessionStorage; in Chromium not one in a session cookie, a cookie without an end date; in Firefox only cookies and localStorage are kept).
- **End a browser only with `hoody browser stop` and the generation its start gave you** (`--expected-generation "$GEN"`; check first that `GEN` is not empty). A 409 means that yours is gone or was replaced: leave the slot alone. Stopping deletes the profile: tabs, cookies and logins are gone, history stays; the stored logins of a checkpoint stay for the next start with it, with the exceptions named above. A browser that was killed can leave its profile, cookies included, on the computer until a later start removes it.
- `hoody browser stop` waits a bounded time for the end and answers 200 even when it did not see it: the slot then refuses a start with 502 `INSTANCE_QUARANTINED` for a while. `hoody browser shutdown` does not wait and has no guard: do not use it.
- `--stealth` is ignored on Firefox: the stealth engine is Chromium-only.
- Extensions need a headful instance and run on a persistent profile.
- `--chromium-version`: full / major / channel (`stable|beta|dev|canary`); the first start with a new version blocks on the download.
- Console/network logs: `dropped` counts what the 500-entry buffers discarded. On the stealth engine the console log leaves out what the page writes with its console API, uncaught errors and unhandled rejections; the response says so with `capture: "partial"` and a `reason`.
- **An instance idle for 1 h is stopped, healthy or not.** The clock restarts at the end of every API request to the instance (except `GET /api/v1/browser/status` and the history, health, metrics, fingerprint, checkpoint-list and launch-preview calls), at a top-level navigation (a person clicking in the live view counts), at an attach through the `cdp-X` relay and at a start that finds it running. A request in flight or an open `cdp-X` connection keeps it alive; a connection on a legacy `http-<port>` URL does not. Recorded history survives.
- Instances do NOT survive a restart of the browser service or of the computer.
- **History is scoped by the host:** through a `browser-N` host you read and clear only instance N's history. To cover several instances, call each one's host. It is stored at `/hoody/storage/hoody-browser/history` and skips `about:blank`.
- **On the stealth engine a script runs in an isolated JavaScript world.** It sees the DOM, but globals the page's own scripts define read as `undefined`, and the call still returns 200. To read page JS state, start the slot with `--no-stealth`, or read what the page wrote into the DOM (for example the text of `<script id="__NEXT_DATA__">`).
- Frames: `hoody --computer "$C" browser frames list --browser-id 4` lists up to 200, each with a `frameId` that survives that frame's navigations. Put it into a target that is not a ref (`--target-frame-id`) to act in that frame; a ref already belongs to its frame. `within` (`--target-within <json>`) is a second target, matching one element, that the search stays inside.
- Events (tabs, dialogs, network, actions): `hoody --computer "$C" browser events list --browser-id 4 --limit 0` before you act gives the current `nextCursor`; pass it as `--after` to read only newer ones. `--type` and `--tab-id` filter, each filter with its own cursor; `--wait-ms` waits for a match.
- For an action or a batch that must not run twice, send an `operationId` of your own (`--operation-id`): a repeat of the same request within 15 minutes after its end answers the stored result. `hoody --computer "$C" browser operations get <operationId> --browser-id 4` shows what ran.
- A script that returns nothing gives `{}`.
- **An action by ref that navigates the page itself (a link click, a submit, a `pushState`) answers 200; the NEXT use of that snapshot's refs is stale.** A ref that is already stale answers `409 STALE_SNAPSHOT` without `details.outcome`: nothing was sent, take a new snapshot. If the page navigates during the action, the 409 carries `details.outcome` (workflow 6).
- **Treat the `cdp-X` URL like a credential:** anyone who can reach it controls the browser (navigate, run script, read cookies and page content). CDP is on by default on Chromium, so start with `--no-use-remote-debugging-port` when the computer is shared. `hoody browser restart` keeps the setting the instance was started with unless you pass `--use-remote-debugging-port true|false`. Firefox refuses it (`400 VALIDATION_ERROR`), so start Firefox with `--browser firefox --no-use-remote-debugging-port`.
- Use the URLs `hoody browser devtoolsurls get` returns rather than building one: by default `https://{P}-{C}-cdp-X.{N}.computers.hoody.com/`, paired with `browser-X`, which a CDP client takes as it is (`connectOverCDP("https://{P}-{C}-cdp-X.{N}.computers.hoody.com/")`). It answers 404 when no instance runs, and 200 with null URLs when CDP is off.
- The `cdp-X` host relays only discovery (`/`, `/json`, `/json/list`, `/json/version`), `/json/protocol`, the `/devtools/` front end and DevTools WebSockets; `/json/new`, `/json/activate` and `/json/close` return 404. A discovery request starts Chromium instance X when it is not running, unless it comes from a web page (`403 CDP_CSRF_COLD_START`). A WebSocket attaches only to a running instance.
- At launch, viewport and geolocation are **JSON strings**, not `"WxH"` / `"lat,lng"`: `--viewport '{"width":1280,"height":800}'`, `--geolocation '{"latitude":48.8,"longitude":2.3,"accuracy":50}'`. `--viewport null` turns off fixed-viewport emulation.
- `hoody browser viewport set` takes a fixed size with `--viewport-width` and `--viewport-height` (1 to 8192), or `--viewport null` for responsive. Responsive works only on Chromium (`501 NOT_SUPPORTED`) and only on an instance started responsive (`409 REQUIRES_RESTART`: `hoody browser restart --browser-id X --viewport null`; tabs, cookies and logins are lost). `502 VIEWPORT_APPLY_INCOMPLETE` means the size was kept but some tabs did not apply it (`details.failedTabs`).
- Screenshot format is `png | jpeg | webp | base64` (no `json`). `--jpeg-quality` (0-100) holds for `jpeg` (80 without it) and `webp` (100 without it: give a lower one for a small file). A WebP over 16383 pixels wide or high is `422 PAGE_TOO_LARGE`. `base64` returns `{ data: "<b64>" }` and nothing else (a request with `marks` adds the marks fields); through a pipe: `--format base64 -o raw | base64 -d > page.png`.
- `hoody browser screenshots save` without a path, or with a bare file name, saves under `/hoody/storage/hoody-sdk/screenshots` on the computer.

## Common errors

Branch on the code, not on the message.

- `VALIDATION_ERROR` 400 — malformed viewport or geolocation, history `limit` not 1–500 or `offset` below 0, and `display is required when showBrowser=true (no DISPLAY detected)`, which happens only off the `browser-X` route.
- `NOT_FOUND` 404 — no instance on the slot, and this call does not start one.
- `INSTANCE_BACKEND_MISMATCH` 409 — `stealth` differs from the running instance's engine: repeat the option it was started with, or take another slot. Stopping it instead loses its tabs, cookies and logins.
- `INSTANCE_CHANGED` 409 — the `instanceGeneration` sent no longer matches the running instance (`details.expected` is null when no instance exists); look with `hoody browser get` and `--no-start` (404: your browser is gone; without that option a fresh one starts, not signed in).
- `BROWSER_DISCONNECTED` 502 — the tab or the whole browser closed while the call ran. Look which with `hoody browser tabs list` and `--no-start` (404: the browser is gone, with its tabs; only a checkpoint may have kept its logins). A click or a submit may have gone through: check before you repeat it.
- `INSTANCE_SELECTOR_CONFLICT` 400 — an instance selector (`details.field`, such as `browser_id`) is malformed or names another instance than the `browser-X` host; nothing ran (see Quirks).
- `TIMEOUT` 504 from `hoody browser snapshot get`, `hoody browser act` or `hoody browser wait` — the call spent its own budget (default 10000 ms, max 30000). `details.phase` says where; `details.outcome` `not-started` means nothing was sent. For `hoody browser wait` this is how a condition that never held is reported, without `details.outcome`.
- `TIMEOUT` 504 with `details.outcome` `unknown` and `details.phase` `launch`, `proxy` or `server` — the service stopped waiting (after 600 s by default, for a call with a time budget of its own about 5 s after that budget), and the work may still go on: with `details.phase` `launch` the instance may still come up (check `hoody browser get` with `--no-start`), with `proxy` or `server` the call may already have taken effect. Look before you repeat it. With another phase (`action`, `upload`, `engine`) the call's own time ran out after the work had begun: look first here too. A 408 means the request's body never arrived in full.
- `TIMEOUT` 504 with `details.phase` `navigation` from `hoody browser navigate`, or from a screenshot, PDF or markdown call that carries a URL — the site did not answer or finish within 30 s, the most there is. A page that had not arrived does not arrive later, and the tab keeps the page it had: do not read it as the new one, call again. When only the page's files are slow, `hoody browser navigate` with `--wait-until domcontentloaded` does not wait for them.
- `STALE_SNAPSHOT` 409 — a newer snapshot or a navigation replaced the ref's snapshot, or its iframe loaded a new document or was removed (`details.reason` `frame-navigated` or `frame-gone`); take a new snapshot. When `details.outcome` is present, read it before repeating an action.
- `TAB_BUSY` 409 — another operation holds that tab (`hoody browser act`, `hoody browser snapshot get`, `hoody browser navigate`, `hoody browser tabs close`, or a screenshot, PDF or markdown call that carries a URL); `details.op` names it; wait for it. `hoody browser wait` never holds the tab.
- `AMBIGUOUS_TARGET` 409 — the target matched more than one element; narrow it or use a ref.
- `TAB_NOT_FOUND` 404 — no tab with that id; `details.openTabs` lists the open ones (ids start at 1).
- `HANDOFF_ACTIVE` 409 — a person has the browser (workflow 4); look with `hoody browser handoff get` and retry when it has ended. `TAB_PROTECTED` 409 — the page was used in a private handoff: use snapshots.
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

`P`, `C` and `N` are the project id, the computer id and the server name, from `hoody computers get`.

### 1. Authenticated scrape — set session cookie, browse, extract, clear

**Goal:** read a page behind a login with a session cookie you were given, then clear the cookie jar and stop that browser. Use a slot nothing else uses: the check refuses a slot that already has an instance, but not one started there at the same moment (`--exclusive` refuses that too, unless the browser service is an older one). The cookie value is a login: read it without echo and keep it out of command lines and source (in a shell that exports every assignment, `set -a`, run `set +a` first).

Each cookie needs `name`, `value`, and either an absolute http(s) `url` or both `domain` and `path`, never `url` together with one of them (400 `VALIDATION_ERROR` names the field). Optional: `httpOnly`, `secure` (with `url` leave it out, or it must match the scheme), `sameSite` (`Strict|Lax|None`), `expires` (Unix seconds, -1 = session). `hoody --computer "$C" browser cookies list --browser-id 2 --instance-generation "$GEN"` reads them back with their values: do not print a login. A cookie that is no secret can stand in the command, one flag for each: `--cookies name=theme,value=dark,url=https://example.com`.

```bash
# Only on an empty slot (404): start on a running slot makes no new instance (it hands that one back, or refuses).
case "$(hoody --computer "$C" browser get --browser-id 2 --no-start 2>&1 >/dev/null)" in
*'Error [404'*)
  GEN=$(hoody --computer "$C" browser start --browser-id 2 \
    --no-show-browser --no-stealth --no-use-remote-debugging-port --exclusive -o json | jq -er .instanceGeneration) && [ -n "$GEN" ] &&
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
  [ -n "$GEN" ] && hoody --computer "$C" browser cookies clear -y --browser-id 2 --instance-generation "$GEN" || true
  [ -n "$GEN" ] && hoody --computer "$C" browser stop --browser-id 2 --expected-generation "$GEN" ;;
*) echo 'slot 2 is in use or did not answer 404: use a free slot' ;;
esac
```

### 2. `hoody browser navigate` with explicit viewport, locale, and User-Agent

**Goal:** look like a phone in France to a site that goes by language, time zone, the browser's location or the device. One that goes by the IP address still sees the computer's. These settings apply only when `hoody browser start` creates the instance, so use an empty slot: look first that nothing runs on slot 3, as in workflow 1 (an older browser service ignores the exclusive option below). `hoody browser start` takes `--viewport` and `--geolocation` as JSON strings; `hoody browser launch` takes typed flags instead (`--viewport-width`, `--viewport-height`, `--no-viewport`, `--geolocation-latitude`, `--geolocation-longitude`, `--geolocation-accuracy`); `hoody browser viewport set` resizes a running instance.

```bash
hoody --computer "$C" browser start --browser-id 3 \
  --no-show-browser --stealth --exclusive \
  --viewport '{"width":390,"height":844}' --is-mobile --has-touch \
  --locale fr-FR --timezone-id Europe/Paris \
  --user-agent 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' \
  --geolocation '{"latitude":48.8566,"longitude":2.3522,"accuracy":20}' &&
hoody --computer "$C" browser navigate --browser-id 3 \
  --url https://httpbin.org/headers &&
hoody --computer "$C" browser text get --browser-id 3 | head -c 500 &&
# Resize it without a restart:
hoody --computer "$C" browser viewport set --browser-id 3 \
  --viewport-width 844 --viewport-height 390
```

### 3. Inspect browsing history (filter by domain; delete older entries only on request)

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
hoody --computer "$C" exec scripts write page-shot.js --if-not-exists --content "$(cat page-shot.js)" &&
hoody --computer "$C" exec schedules run --script-path page-shot.js -o json   # status must be "ok"
hoody --computer "$C" files get /home/user/page-shots
```

The CLI waits 30 s, the script may take 120 s. After a timeout do not run it again: read how it ended with `hoody --computer "$C" exec schedules history list --script-path page-shot.js -o json`.

The script's URL can be opened like every other URL of the computer, and each call takes a picture. Deleting the script ends the schedule (see the `exec` skill).

### 5. Work in a window the person shares

- **Every call to the slot needs its key.** hoody-browser writes it to `~/.hoody/browser-share/<number>.json` on the computer and deletes the file when the share ends. `hoody browser ...` commands that run on the computer as the same user read it and send it by themselves. Do not print the key or put it in a file of yours.
- **Only the shared sites open.** Any other one answers `403 SITE_NOT_SHARED`, and the person is asked in their terminal. Tell them which site you need and why, and try again after their yes. After a no, do not ask again. A frame with such a site stays empty, or shows in a picture and is missing among the frames.
- Open your own tabs and close them when you are done. A tab the person opened cannot be closed (`403 NOT_YOUR_TAB`).
- Cookies, downloads that shall be kept, recordings, handoff, a new viewport, a restart and `cdp-X` do not exist there (`501 NOT_ON_SHARED_BROWSER`, the message says why). An upload sends the content of a file of the computer.
- The clipboard is theirs: keys that copy, cut or paste, and a middle click if their machine runs Linux, answer `403 COMMAND_NOT_SHARED`. Read text from the page and type it.
- When the person's machine sleeps, calls wait, then answer `503 BROWSER_AWAY`: nothing was done, send the call again later. A click that was running answers `details.outcome` `unknown`: look at the page before you repeat it.
- The share was tried on Linux and Windows, not yet on macOS.

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody browser` (75) — Browser automation and control

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody browser act` | action | Perform one element action (click, fill, type, press, select, check, hover, scroll, drag) | `browser.page.act` | `hoody browser act --browser-id 1 --tab-id 1 --action hover --target-selector '#menu'` |
| `hoody browser actions run` | action | Run a batch of actions and waits in one tab | `browser.page.actMany` | `hoody browser actions run --browser-id 1 --tab-id 1 --steps @steps.json` |
| `hoody browser artifacts create` | write | Store a file as an artifact | `browser.artifacts.create` | `hoody browser artifacts create --instance-generation <instance-generation> --timeout-ms 10000 --name my-resource --content-base64 JVBERi0xLjQK` |
| `hoody browser artifacts delete` | destructive | Delete an artifact | `browser.artifacts.delete` | `hoody browser artifacts delete art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser artifacts download` | read | Download an artifact's bytes | `browser.artifacts.download` | `hoody browser artifacts download art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation> --out-file <out-file>` |
| `hoody browser artifacts get` | read | Read an artifact's record | `browser.artifacts.get` | `hoody browser artifacts get art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser artifacts list` | read | List the stored artifacts | `browser.artifacts.list` | `hoody browser artifacts list --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser artifacts pdftext read` | read | Read the text of a PDF artifact | `browser.artifacts.readPdfText` | `hoody browser artifacts pdftext read art_0f3c9a1e7b2d4c6f8a0b1c2d3e4f5a6b --browser-id 1 --max-chars 100000` |
| `hoody browser challenges list` | read | List the CAPTCHAs and bot challenges on a tab | `browser.challenges.list` | `hoody browser challenges list --browser-id 1 --tab-id 1` |
| `hoody browser challenges policy set` | write | Watch a tab for CAPTCHAs, or hand them to a person | `browser.challenges.setPolicy` | `hoody browser challenges policy set --browser-id 1 --on-challenge report --tab-id 1` |
| `hoody browser checkpoints delete` | destructive | Delete a stopped checkpoint | `browser.checkpoints.delete` | `hoody browser checkpoints delete cp_0123456789abcdef0123456789abcdef --browser-id 1 --timeout-ms 10000` |
| `hoody browser checkpoints list` | read | List browser checkpoints | `browser.checkpoints.list` | `hoody browser checkpoints list --browser-id 1 --after-checkpoint-id cp_0123456789abcdef0123456789abcdef` |
| `hoody browser contexts create` | write | Create a browser context | `browser.contexts.create` | `hoody browser contexts create --browser-id 1 --timeout-ms 10000` |
| `hoody browser contexts delete` | destructive | Delete a browser context | `browser.contexts.delete` | `hoody browser contexts delete ctx_4a1c9f2b7d3e50819f1c2a7b3e5d4c6a8b0e1f2a3b4c5d6e --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser contexts list` | read | List browser contexts | `browser.contexts.list` | `hoody browser contexts list --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser cookies batch set` | write | Set cookies | `browser.cookies.setMany` | `hoody browser cookies batch set --browser-id 1 --cookies name=session,value=example,url=https://example.com` |
| `hoody browser cookies clear` | destructive | Clear all cookies | `browser.cookies.clear` | `hoody browser cookies clear --browser-id 1 --no-start --instance-generation <instance-generation>` |
| `hoody browser cookies list` | read | Get cookies | `browser.cookies.list` | `hoody browser cookies list --browser-id 1 --no-start` |
| `hoody browser devtoolsurls get` | read | Get DevTools URLs | `browser.instances.getDevtoolsUrls` | `hoody browser devtoolsurls get --browser-id 1` |
| `hoody browser evaluate` | action | Execute JavaScript (POST) | `browser.page.evaluate` | `hoody browser evaluate --browser-id 1 --script document.title` |
| `hoody browser events list` | read | Read or wait for browser events | `browser.events.list` | `hoody browser events list --browser-id 1 --tab-id 1` |
| `hoody browser extract` | read | Extract structured rows from a tab | `browser.page.extract` | `hoody browser extract --browser-id 1 --tab-id 1 --rows-selector li --fields 'key={"read":"text"}'` |
| `hoody browser frames list` | read | List the live frames of a tab | `browser.frames.list` | `hoody browser frames list --browser-id 1 --tab-id 1` |
| `hoody browser get` | read | Get instance metadata | `browser.instances.get` | `hoody browser get --browser-id 1 --no-start` |
| `hoody browser handoff complete` | action | Return control to the agent | `browser.handoff.complete` | `hoody browser handoff complete hof_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --timeout-ms 10000` |
| `hoody browser handoff get` | read | Read the active or latest handoff | `browser.handoff.get` | `hoody browser handoff get --browser-id 1 --timeout-ms 10000` |
| `hoody browser handoff start` | action | Hand a visible browser to a person | `browser.handoff.start` | `hoody browser handoff start --browser-id 1 --timeout-ms 10000` |
| `hoody browser health` | read | Health check | `browser.kit.getHealth` | `hoody browser health` |
| `hoody browser history clear` | destructive | Delete browsing history | `browser.history.clear` | `hoody browser history clear --before 2026-01-01T00:00:00Z --browser-id 1` |
| `hoody browser history list` | read | Query browsing history | `browser.history.list` | `hoody browser history list --since 2026-01-01T00:00:00Z --domain example.com` |
| `hoody browser html get` | read | Get page HTML | `browser.page.getHtml` | `hoody browser html get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser launch` | action | Create or retrieve a browser instance, with the launch options in the request body | `browser.instances.launch` | `hoody browser launch --browser-id 1 --use-remote-debugging-port` |
| `hoody browser logs console list` | read | Get console logs (use `--clear` to also clear) | `browser.logs.listConsole` | `hoody browser logs console list --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser logs network list` | read | Get network logs (use `--clear` to also clear) | `browser.logs.listNetwork` | `hoody browser logs network list --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser look` | action | Open the app running on this machine in a cloud browser, so that a Bot can see and use it (long-running, Ctrl+C to stop) |  | `hoody browser look 3000` |
| `hoody browser markdown get` | read | Get page as Markdown | `browser.page.getMarkdown` | `hoody browser markdown get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser navigate` | action | Navigate to URL (POST) | `browser.page.navigate` | `hoody browser navigate --browser-id 1 --url https://example.com` |
| `hoody browser network conditions get` | read | Read the network conditions | `browser.network.conditions.get` | `hoody browser network conditions get --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser network conditions set` | write | Go offline or slow the network down | `browser.network.conditions.set` | `hoody browser network conditions set --browser-id 1 --timeout-ms 10000 --latency-ms 400` |
| `hoody browser network har export` | read | Export the requests on record as a HAR document | `browser.network.exportHar` | `hoody browser network har export --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser network requests get` | read | Read one request: headers, timing and bodies | `browser.network.requests.get` | `hoody browser network requests get gen_4a1c9f2b7d3e5081:42 --browser-id 1 --instance-generation <instance-generation> --body response` |
| `hoody browser network requests save` | action | Keep the response to a request, or the body it sent, as an artifact | `browser.network.requests.saveBody` | `hoody browser network requests save gen_4a1c9f2b7d3e5081:42 --browser-id 1 --instance-generation <instance-generation> --body response` |
| `hoody browser network rules add` | write | Block, mock or change requests | `browser.network.rules.add` | `hoody browser network rules add --browser-id 1 --block image,font,media` |
| `hoody browser network rules clear` | destructive | Delete all network rules, or those of one tab or context | `browser.network.rules.clear` | `hoody browser network rules clear --browser-id 1 --tab-id 1` |
| `hoody browser network rules delete` | destructive | Delete a network rule | `browser.network.rules.delete` | `hoody browser network rules delete rule_4a1c9f2b7d3e5081_1 --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser network rules list` | read | List the network rules in the order they are tried | `browser.network.rules.list` | `hoody browser network rules list --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser open` | action | Open the Browser kit service (browser automation UI) in your browser |  | `hoody browser open` |
| `hoody browser operations get` | read | Read the result of an operation sent with an operation ID | `browser.operations.get` | `hoody browser operations get abc-123 --browser-id 1 --timeout-ms 10000` |
| `hoody browser pdf export` | read | Export page as PDF | `browser.page.exportPdf` | `hoody browser pdf export --browser-id 1 --tab-id 1 --no-start --out-file <out-file>` |
| `hoody browser performance get` | read | Measure how fast the page in a tab loads and reacts | `browser.performance.get` | `hoody browser performance get --browser-id 1 --tab-id 1` |
| `hoody browser recordings delete` | destructive | Delete a recording | `browser.recordings.delete` | `hoody browser recordings delete rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser recordings get` | read | Read a recording | `browser.recordings.get` | `hoody browser recordings get rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser recordings start` | action | Start a recording (events-only timeline) | `browser.recordings.start` | `hoody browser recordings start --browser-id 1 --instance-generation <instance-generation> --mode events` |
| `hoody browser recordings stop` | action | Stop a recording and store its timeline | `browser.recordings.stop` | `hoody browser recordings stop rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser relaunch` | action | Restart the browser instance, with the launch options in the request body | `browser.instances.relaunch` | `hoody browser relaunch --browser-id 1` |
| `hoody browser restart` | action | Restart browser instance | `browser.instances.restart` | `hoody browser restart --browser-id 1` |
| `hoody browser screenshots capture` | read | Capture browser screenshot | `browser.page.captureScreenshot` | `hoody browser screenshots capture --browser-id 1 --no-start --out-file <out-file>` |
| `hoody browser screenshots save` | action | Capture a browser screenshot and save it to a file in the computer | `browser.page.saveScreenshot` | `hoody browser screenshots save --browser-id 1 -o json` |
| `hoody browser share` | action | Let programs and Bots on a computer use a browser window on this machine, with your sign-ins (long-running, Ctrl+C to stop) |  | `hoody browser share` |
| `hoody browser share stop` | action | End the browser share of this machine, from another terminal |  | `hoody browser share stop` |
| `hoody browser shutdown` | destructive | Shutdown browser instance | `browser.instances.shutdown` | `hoody browser shutdown --browser-id 1` |
| `hoody browser snapshot get` | read | Accessibility snapshot of a tab with element refs | `browser.page.getSnapshot` | `hoody browser snapshot get --browser-id 1 --tab-id 1` |
| `hoody browser snapshot scoped` | read | Accessibility snapshot of the subtree under one root element | `browser.page.getScopedSnapshot` | `hoody browser snapshot scoped --browser-id 1 --tab-id 1 --root-selector <root-selector>` |
| `hoody browser start` | action | Create or retrieve browser instance | `browser.instances.start` | `hoody browser start --browser-id 1 --fingerprint-id default` |
| `hoody browser stats` | read | Server metrics | `browser.kit.getStats` | `hoody browser stats` |
| `hoody browser stop` | action | Stop browser instance | `browser.instances.stop` | `hoody browser stop --browser-id 1` |
| `hoody browser tabs activate` | action | Bring a tab to the front | `browser.tabs.activate` | `hoody browser tabs activate --browser-id 1 --no-start --tab-id 1` |
| `hoody browser tabs close` | write | Close a browser tab | `browser.tabs.close` | `hoody browser tabs close --browser-id 1 --no-start --tab-id <tab-id> --instance-generation <instance-generation>` |
| `hoody browser tabs list` | read | List browser tabs | `browser.tabs.list` | `hoody browser tabs list --browser-id 1 --no-start` |
| `hoody browser tabs open` | action | Open a new tab | `browser.tabs.open` | `hoody browser tabs open --browser-id 1` |
| `hoody browser text get` | read | Get page text | `browser.page.getText` | `hoody browser text get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser traverse` | action | Go back or forward one step in a tab's history, or reload it | `browser.page.traverse` | `hoody browser traverse --browser-id 1 --tab-id 1 --direction back` |
| `hoody browser viewport get` | read | Show the instance's current viewport policy | `browser.viewport.get` | `hoody browser viewport get --browser-id 1` |
| `hoody browser viewport set` | write | Change the viewport of a running instance | `browser.viewport.set` | `hoody browser viewport set --viewport-width 1280 --viewport-height 800 --browser-id 1` |
| `hoody browser wait` | action | Wait for a condition in a tab | `browser.page.wait` | `hoody browser wait --browser-id 1 --tab-id 1 --condition-kind target --condition-target-selector '#submit' --condition-state attached` |

