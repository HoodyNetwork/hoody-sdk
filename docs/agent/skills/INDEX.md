> _**routing manifest (full INDEX with routing-hints appendix, on-demand)** · ~5,263 tokens · hoody-sdk v1.0.13_

# Hoody — index

This page only decides **which page to open next**. Hoody runs work in Linux computers that belong
to the user's account and are reachable by URL. The **CLI** (`hoody`), the **SDK** (`hoody-sdk`) and
**HTTP** (`https://api.hoody.com`) do the same things.

**The page of a namespace** is linked below for HTTP. For the SDK or the CLI put `SKILL-SDK` or `SKILL-CLI`
in place of `SKILL-HTTP`, everywhere on this page. Each page has `Common workflows`
(finished examples), `Common errors` and `Reference` (every call). Docs explain the why.

**New user?** Follow **<https://hoody.com/SKILLS/ONBOARDING.md>** (sign-up, first computer, a live
website, an app). **Sign a user in:** the user approves on Hoody's own page, you never see a
password: § Login in <https://hoody.com/SKILLS/SKILL-HTTP.md>. **Computers, servers, proxy
rules, domains, mail, billing** have no page of their own: they are on `api`. **SSH** is § SSH access of
`SKILL-HTTP.md`, `SKILL-SDK.md` or `SKILL-CLI.md`. There is no page `ssh`, `open` or `subservers`.

**Can you open one section of a page? Then open one of these** (beginnings of headings, the same for all three):

- `api`: find and buy a domain, a website and email on it `1. A website from A to Z`; a second person `3. Let a second person`; prices, memory `5. More memory`; subserver `6. Buy a paid subserver`; server, wallet, DNS `7. Wallet, rent`; new project or computer `1. Create a project`; backup, copy, delete `4. Stop, delete`; access rules, alias, domain `2. Publish a program`; mail `9. Send mail`; Bot link `10. Give an agent Bot`; firewall, shared folders `11. Outgoing network`; short address `15. Give an app a short`
- `daemon`: `1. Keep a program`, password `2. Put a password on`, crash and logs `5. Find a program` · `cron`: `1. Schedule a job` · `exec`: `1. Write, validate`, every night do it and tell me `2. Run a script on a schedule` · `terminal`: `1. Run a command`
- `files`: `2. Find files`, older versions `4. Bring an old version`, give a stranger one file `6. Give someone else`, cloud drive `8. Remote storage` · `sqlite`: `1. SQL`, `2. Keep a value` · `notes`: `2. Write a page` · `watch`: `1. Follow a folder`
- `browser`: `1. Open a page`, `6. Fill in a form` · `display`: `2. See, act` · `agent`: `1. Make a Bot` · `notifications`: phone `1. Send a message`, `2. Set up a phone` · `proxyLogs`: `1. List recent`
- `curl`: `1. One request`, GET link `5. Any request` · `run`: use GIMP or another app in the browser `1. Open an app` · `egress`: `1. Send a program's` · `pipe`: a big file from computer to computer `1. Send a file` · `tunnel`: a site on their device `1. Show a local`, their database `2. Use a local`, their Android phone over USB `5. Use a USB` · `code`: `1. Open the editor` · `vm`: `1. From an installer`

## When to pick CLI, SDK or HTTP

| You're … | Pick | Entry |
|---|---|---|
| TS/JS service or browser app | **SDK** | <https://hoody.com/SKILLS/SKILL-SDK.md> |
| Calling from Python/Rust/Go/… | **HTTP** | <https://hoody.com/SKILLS/SKILL-HTTP.md> |
| Web chat, web agent or throwaway sandbox (not a Hoody computer or the user's computer) | **HTTP**; never install or use the CLI here | <https://hoody.com/SKILLS/SKILL-HTTP.md> |
| Shell in a Hoody computer or on the user's own computer | **CLI**; if `command -v hoody` fails, use HTTP | <https://hoody.com/SKILLS/SKILL-CLI.md> |
| Need a GET-able URL for YOUR OWN logic/handler | **`exec` kit auto-mount** | `exec` below |
| Drive ANY HTTP / Hoody call from a URL-only client (claude.ai fetch, webhook, `<img src>`) | **`curl` GET-bridge** | `curl` below |

<!-- routing-hints-begin -->
## Routing hints (use these to disambiguate)

- **A user-bound port inside the computer has its own URL** at
  `https://{P}-{C}-http-<port>.{N}.computers.hoody.com` — no namespace call
  needed to "expose" it. Access rules and the computer's own Hoody ports
  still apply. If the user asks "how do I reach my app on port N from the
  internet?", the answer is that URL, checked first (§ Give a checked link in `SKILL-HTTP.md`). To
  protect it (password, IP, JWT) → `api` (`computers.proxy`); for a short public address,
  which protects nothing → `api` (`addresses`), and only where none can be made
  `proxy.aliases`. Use `tunnel` for traffic
  between **their own device** and the computer: EXPOSE an HTTP service there to
  the world through the computer, or PULL a TCP service there, such as a
  local database, onto the computer's loopback. Do not use it for something
  already running **inside** the computer.

- **The person's own machine.** "Put a folder of mine into the computer", "show the
  computer's files here", "let my computer reach my database" → the CLI on **their**
  machine: `hoody share`, `hoody mount`, `hoody tunnel` (`tunnel` page). Their own
  browser → `browser`. It all works only while that command runs. Every line, and
  what is not possible: § Their own device in `SKILL-HTTP.md`.

- **"Look at my phone", "try the app on my phone", `adb`, a USB device** → `tunnel`, `5. Use a USB`:
  an Android phone that its person shares with `hoody usb share` is an `adb` device in the computer.
  Other USB devices can't be shared yet. A message to their phone is `notifications`.

- **"SSH into it"** → each computer has an SSH host, `ssh root@{P}-{C}-ssh.{N}.computers.hoody.com`
  (port 22, key only); the public key is set on the computer through `api` (`computers.update`).

- **On a schedule** → one web request: `curl` (`curl.schedules.*`). One shell command: `cron`; for
  "every night do X and tell me" the job itself ends with `hoody notifications send`. Several steps, or
  somebody must see later why it failed: `exec`, `2. Run a script on a schedule`. Three clocks: `cron`
  5 fields in the computer's time zone, `exec` 5 fields in UTC, `curl` 6 fields (seconds first) in UTC.

- **`exec` vs `daemon` vs `terminal`** —
  - One HTTP-callable script you GET to trigger → `exec`.
  - A long-running supervised process (web server, queue worker, restart on
    crash) → `daemon` (`programs.create` + `programs.start`).
  - A one-off command, run once → `terminal.commands.run` with `ephemeral=true` (over HTTP,
    on the `terminal-0` host) when you only need the output in the response; `daemon.ephemeralPrograms` when the logs
    should be kept after the process exits.
  - An interactive REPL / TUI / multi-command session → `terminal.sessions`.

- **`browser` vs `display`** — `browser` controls an automation-driven
  browser, headful by default or headless (HTTP rendering); `display` controls the X11 GUI
  desktop (any GUI app, including a native browser window). If the task
  is "scrape a web page", use `browser`. If it's "click a window in an
  X session", use `display`.

- **`files` vs `pipe`** — `files` reads and writes the disk of one computer. `pipe`
  hands a stream from a sender to a receiver and stores nothing: a big file from
  computer A to computer B is `pipe` (`1. Send a file`), written to disk by the receiver.

- **Give a stranger one file** → `files`, `6. Give someone else`: a folder of its own behind a
  password, served by `daemon`. Never a link to the files kit: it opens every file of the computer.

- **"Open GIMP so that I can use it in my browser"** → `run`, `1. Open an app`. `display` is for you
  to look at a desktop and click in it.

- **`agent` namespace → slug `agent` (`-agent-{index}`)** — anything about
  the in-computer AI coding agent over HTTP (sessions, prompting,
  models/providers, MCP tool servers, skills, memory, workflows) routes to
  `agent`. (The Hub, `hoody hub` or hub.hoody.com, is the agent's interface
  for a person; this namespace is the API beside it.) Agent Bots (long-lived assistants
  you create, message and follow) are `agent.bots.*` too: see the agent
  namespace notes, Bots section.

- **A wish that a ready-made Bot fulfils** ("tell me when this page changes", "is my
  website up", "price alert", "a brief every morning", "write the minutes", "invoice",
  "back up this folder every night", "make me a website") — `agent`: propose the
  ready-made Bot before you build one from `cron`, `browser` or `curl`. The list, with
  the answers each one needs: `agent` notes, workflow 1.

- **Share a Bot through a public link** ("public bot link", "give my Bot a URL",
  "let someone talk to my Bot", `hoody.bot`, "Bot key", `hbk_`) — a **Bot URL**:
  `api` (`botUrls`, `botUrls.keys`) creates `https://<label>.hoody.bot` for one agent
  Bot and mints named keys; a caller needs only the URL and a key (`BotUrlClient` in
  the SDK, `hoody boturls ask <url> "…"`, or plain HTTPS). It is not `agent` (the
  agent serves the Bot, it does not publish it) and not `proxy.aliases` (those name
  a computer's ports). Worked example: `agent` notes, Example 4; the `## Bot URLs`
  appendix section is the caller reference.

- **Let another person work in a project** ("my colleague should get in too", "give my
  partner access", "take their access away") — `api` (`projects.permissions`): by the
  username of their own Hoody account, with the level `read`, `edit` or `delete`; it covers
  every computer of the project. Adding and taking back: `api` notes, workflow 3.

- **Short public address for an app** ("give my app a nice link", `hoody.link`, "short URL
  for my site") — `api` (`addresses`): `https://<name>.hoody.link/` for one port of the
  user's own app or one exec script, movable to a computer on another server. A name for a
  Hoody program (terminal, files, display) is `proxy.aliases`; a domain bought through
  Hoody is `domains.point`, one bought elsewhere is `proxy.aliases` plus a CNAME to the alias
  hostname. Read `addresses.getLimits` first. `api` notes, "Give an app a short public address".

- **Code-embedded queries (`await box.X.method(...)` or `client.X.method(...)`)
  ALWAYS map to namespace X** — do NOT abstain just because the query has
  no prose. The SDK token is itself the answer.

- **Account/billing/realm/network-config** queries route to **`api`** —
  realms (`api.realms.list`), wallet/billing (`api.wallet.*`), and per-computer
  network config (`api.network.get`) are all real account
  calls. Emit `NONE` (abstain) only for genuinely unsupported tasks (e.g. SSO
  provider setup, external DNS management) with no per-computer kit and no `api` method.

- **`watch` vs `proxyLogs`** — `watch` streams **filesystem** change events
  (inotify on a path); `proxyLogs` streams **HTTP request** events on the
  computer's reverse proxy. Pagination, history, SSE-tail exist in
  both; pick by what the user is watching: files → `watch`, HTTP → `proxyLogs`.

- **`daemon` logs vs `cron`** — `daemon.programs.getLogs` reads a
  registered program's stdout/stderr. `daemon.ephemeralPrograms.getLogs` reads an
  ephemeral program's logs until 10 minutes after it finished; afterwards it
  returns 404, although the log files stay on disk.
  `cron` schedules shell commands and records recent runs of managed jobs
  when run reporting is available (`cron.runs.list` includes status, exit
  code, and start and finish times; `cron.entries.run` starts an eligible
  entry now). It does not capture output, and its runs are not daemon
  programs. "Show me the log of my scheduled job" → read the file the
  job's command redirects its output to through `files`; `daemon` logs only
  when the job starts a daemon-managed program. With no redirect, past output
  is gone.
<!-- routing-hints-end -->


## Auth & kit URLs (read once, applies everywhere)

A bearer token authenticates against `https://api.hoody.com`; for a realm token put `{realmId}.` before that host. Each kit
of a computer has a **kit URL** `https://{P}-{C}-{slug}-{n}.{N}.computers.hoody.com`. Under the default
allow policy that URL is sufficient, for every kit, `agent` included. When proxy permissions protect a
kit, send the credential its rule asks for (SDK: `kitAuth` on `withComputer()`). An `exec` script can
also ask for its own token (`// @token`, or `// @remote-token` for remote operations) and answers `401` without it.
More: § Auth model in `SKILL-HTTP.md` · <https://docs.hoody.com/concepts/security/> · <https://docs.hoody.com/concepts/proxy/>

## api — control plane (identity, projects, computers, billing, vault)

<https://hoody.com/SKILLS/SKILL-HTTP/api.md> · docs <https://docs.hoody.com/foundation/hoody-api/>, <https://docs.hoody.com/concepts/realms-projects/>, <https://docs.hoody.com/foundation/wallet/>

Sign-in, 2FA and tokens, projects and who may enter them, computers, snapshots, servers and subservers, network and firewall, shared folders, proxy permissions, aliases and hooks, domains and DNS, wallet, vault, pools, realms, Bot URLs, short addresses, account inbox. Most calls take a realm; account-wide ones such as `support` do not.

## files — computer filesystem over HTTP, with Git-like change history

<https://hoody.com/SKILLS/SKILL-HTTP/files.md> · docs <https://docs.hoody.com/kit/files/>, <https://docs.hoody.com/foundation/storage/>, <https://docs.hoody.com/foundation/computers/copy-sync/>

Paths are absolute. Cloud drives (`?backend=…`, mounts) work only where the deployment enables them; the journal records local files only.

## terminal — persistent PTY sessions over HTTP/WS

<https://hoody.com/SKILLS/SKILL-HTTP/terminal.md> · docs <https://docs.hoody.com/kit/terminals/>

One-off commands go to the `terminal-0` host with `ephemeral=true`. Use 1–1600 for your own sessions; the numbers above are taken by desktops, agents and programs. Ephemeral terminals strip `DISPLAY`.

## daemon — supervised program lifecycle (default for "spawn a process")

<https://hoody.com/SKILLS/SKILL-HTTP/daemon.md> · docs <https://docs.hoody.com/kit/daemons/>

`programs` survive restarts; `ephemeralPrograms` are one-offs, their status and logs answer 404 from 10 minutes after the end (the files stay on disk). A program's port has a URL that anyone with the link can open until access rules restrict it.

## exec — micro-services: write any .js/.ts script and it auto-becomes a webhook URL

<https://hoody.com/SKILLS/SKILL-HTTP/exec.md> · docs <https://docs.hoody.com/kit/exec/>

Top-level code with `req`/`res` injected, or `module.exports = (req, res) => …`. Anyone who has the address can call it. Write with `ifNotExists`, or a script of that name is replaced.

## display — programmatic GUI desktops (screenshots, input, windows)

<https://hoody.com/SKILLS/SKILL-HTTP/display.md> · docs <https://docs.hoody.com/kit/displays/>, <https://docs.hoody.com/concepts/everything-is-a-url/>

A new computer has no display: `503 DISPLAY_NOT_AVAILABLE` until a terminal session or a `daemon` program with `display: ":N"` has started one. It then keeps running.

## browser — Chromium/Firefox automation with a stealth (anti-fingerprint) mode

<https://hoody.com/SKILLS/SKILL-HTTP/browser.md> · docs <https://docs.hoody.com/kit/browser/>

Each `browser-N` host is its own browser, headful by default. To change `stealth`, stop it and start it again (`409 INSTANCE_BACKEND_MISMATCH` otherwise).

## sqlite — SQL transactions, JSON KV, time-travel history

<https://hoody.com/SKILLS/SKILL-HTTP/sqlite.md> · docs <https://docs.hoody.com/kit/sqlite/>

The `db` parameter names the database: `app` is `/hoody/databases/app.db`; other absolute paths are refused by default.

## cron — managed crontab(1) entries per system user

<https://hoody.com/SKILLS/SKILL-HTTP/cron.md> · docs <https://docs.hoody.com/kit/cron/>

Shell commands only. Hand-written lines in the same crontab stay. `expires_at` removes an entry by itself.

## curl — full HTTP client gateway + REST-as-GET-URL bridge

<https://hoody.com/SKILLS/SKILL-HTTP/curl.md> · docs <https://docs.hoody.com/kit/curl/>

Any call, POST with body and headers too, as one GET link: for whoever can only open links. Also cookie sessions, jobs and schedules. A token in such a link works for whoever gets it: never hand that link out.

## tunnel — reverse tunnels (Hoody-native, ngrok-style, with proxy/auth/logs/MITM glued in)

<https://hoody.com/SKILLS/SKILL-HTTP/tunnel.md> · docs <https://docs.hoody.com/kit/tunnel/>

EXPOSE puts a port of the person's own machine online, open to anyone with the link until access rules restrict it. PULL brings a port of theirs onto the computer's loopback only, past proxy rules, hooks and logs. An alias for an exposed port takes `program: 'http'`, not `'tunnel'`.

## agent — the in-computer AI coding agent over HTTP

<https://hoody.com/SKILLS/SKILL-HTTP/agent.md> · docs <https://docs.hoody.com/kit/agent/>

Sessions and turns, Bots, Feeds (work on one goal, with small questions to the person), models, skills, memory, todos, workflows. A turn changes files and can spend AI credit. The bare `hoody agent` opens the Hub.

## notifications — desktop toasts inside a computer

<https://hoody.com/SKILLS/SKILL-HTTP/notifications.md> · docs <https://docs.hoody.com/api/kit/notification-server/>

Also reaches the person's phone or browser where they enabled alerts. Kit slug is `n`.

## notes — collaborative notebooks (nodes, docs, databases)

<https://hoody.com/SKILLS/SKILL-HTTP/notes.md> · docs <https://docs.hoody.com/api/notes/>

Every page needs a parent (use the `Home` section that is there). To write, prefer append: the server sets the block ids.

## proxyLogs — per-computer reverse-proxy request log (read-only)

<https://hoody.com/SKILLS/SKILL-HTTP/proxyLogs.md> · docs <https://docs.hoody.com/api/proxy-logs/>

Who opened my site. To change requests, use the `computers.proxy` hooks in `api`.

## watch — Linux inotify file-change streams with replay

<https://hoody.com/SKILLS/SKILL-HTTP/watch.md> · docs <https://docs.hoody.com/api/watch/>

The buffer is bounded and in memory: a long disconnect may lose events. Resume with `since_id`.

## egress — outbound HTTP proxy with a switchable exit IP

<https://hoody.com/SKILLS/SKILL-HTTP/egress.md> · docs <https://docs.hoody.com/kit/egress/>

Its URL has no login of its own: unguarded it is an open proxy, so set `computers.proxy` before you share it. A set or disable deletes the upstream that is there: read it first. Only clients that use this proxy go through it.

## run — resolve apps to shell commands (Hoody Run, cross-source package resolver)

<https://hoody.com/SKILLS/SKILL-HTTP/run.md> · docs <https://docs.hoody.com/api/run/>

CLI (`hoody run gimp --open`) and SDK (`client.run.open`) start the app and give its address. HTTP only names the command that starts it; the page shows how `terminal` runs it.

## pipe — zero-storage streaming HTTP rendezvous

<https://hoody.com/SKILLS/SKILL-HTTP/pipe.md> · docs <https://docs.hoody.com/kit/pipe/>

Sender and every receiver use the same name and the same `?n=`. Whoever knows the name can receive or send: use a random one.

## code — VS Code in a browser tab (or one extension alone in an iframe)

<https://hoody.com/SKILLS/SKILL-HTTP/code.md> · docs <https://docs.hoody.com/kit/code/>

Mainly a URL to open. `extensions.install` only stages a .vsix for the next start.

## vm — virtual machines inside a computer (QEMU with KVM)

<https://hoody.com/SKILLS/SKILL-HTTP/vm.md>

A start that is refused after it was accepted (`KvmUnavailable`) still answers 200: read `error.error.code`. A snapshot needs the VM stopped.

## Cross-cutting pitfalls (mode-agnostic)

- **Kit URL IS the credential** under the default allow policy (on every kit) — restart does NOT rotate it; only delete+recreate does, which destroys the computer with all its data, so gate a leaked one instead. To gate access (`computers.proxy` in `api`): a password group with access to the program is enough (for `http` it also closes every port up to 60000 you do not list), but a group that already opens the program, also by `*`, still opens it without the password: read the rules first; token, JWT and IP groups restrict nothing until `default` is `deny` (this closes every other link without a grant of its own, the owner's included).
- **`server_name` is the routable host**, never `subserver_name`.
- **Computer ≠ Docker** — full Linux box (systemd, root, ssh, persistent disk).
- **Retryable**: `408 / 425 / 429 / 500 / 502 / 503 / 504`, but look first whether it was done after a `408` or `5xx` on a create or command, or any of them from a script or `curl.run`, and never with the code `DOMAIN_CHANGE_UNCONFIRMED` or `BROWSER_DISCONNECTED`.

## Long-tail concept search

Not covered above? The public docs assistant answers with cited URLs, no login:
`POST https://chatbot.hoody.com/api/chat` with `{ "message":"..." }` (SSE), or the MCP address
`https://chatbot.hoody.com/mcp` (JSON-RPC, one tool `search_hoody_docs(question)`; a ready `curl` line is in `SKILL.lite.md`).

## Build accuracy over time — remember what worked

If you have a memory, save a call that worked, or the correction of a wrong one, with a tag:
`[Hoody/api]`, `[Hoody/kit:<name>]`, `[Hoody/mcp]`, `[Hoody/gotcha]`. Save only the shape with `{P}`, `{C}` and `{N}`,
never a token, password, key or a computer's real URL.
