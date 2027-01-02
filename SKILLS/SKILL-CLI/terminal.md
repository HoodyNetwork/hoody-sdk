> _**CLI skill · `terminal` namespace** · ~10,718 tokens · hoody-sdk v1.0.13_

# `terminal` — Persistent multiplayer PTY sessions over HTTP and WebSocket

## Purpose

Real PTY per computer, numeric `terminal_id` (1–9999). REST + WebSocket. Multiplayer; sessions persist.

## When to use

- A command, also one that runs for a long time (workflow 1).
- **Interactive TUIs** that paint the screen (Claude Code, Codex, vim, htop, less, fzf, ssh, etc.) — these need a real PTY; only `terminal` provides one.
- **Durable / long-lived programs that you may need to interact with later** (the agent you spawned, a chat REPL; workflow 6). When it must be supervised (restarted on exit, started at boot), run it as a `daemon` program with `terminal_id` instead (workflow 8).
- Sequenced commands sharing shell state, keystroke automation, screen capture, regex-search the rendered buffer.
- SSH / SOCKS5 sessions (`ssh_*` / `socks5_*`).
- Host introspection (`hoody terminal system *`).

**One `terminal_id` for each program:** two programs in one terminal write over each other.

## When NOT to use

- Headless background process you don't need to interact with → `daemon` (supervised, log-captured, auto-restart).
- A script that should be callable over HTTP → `exec`. (A one-off shell command fits `terminal` itself: ephemeral, workflow 2. When its logs must outlive the response, use `hoody daemon ephemeralprograms start`.)
- File I/O → `files`. GUI rendering → `display`. Schedule → `cron`.

## Prerequisites

- Computer with `terminal` kit running; capability URL.
- SSH needs reachable `ssh_host:ssh_port`; automation needs existing `terminal_id`.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`C` is the computer id. The commands below are complete: look into the Reference only for a job that is not here.

### 1. Run a command, also a long one

In a terminal of its own (a free number from 1 to 1600), where the shell keeps its state and a person can watch:

```bash
hoody --computer "$C" terminal sessions create --terminal-id 100 --exclusive --cwd /home/user/app &&   # 409 SESSION_EXISTS: taken, use another number everywhere
CID=$(hoody --computer "$C" terminal commands run --terminal-id 100 --timeout 1800 --command 'make test' --no-wait -o json | jq -er .command_id) &&
hoody --computer "$C" terminal commands get "$CID" --terminal-id 100 -o json | jq '{status, completion, exit_code, stdout}'   # ask again while status is "running" or "queued"
```

- **Always give `hoody terminal commands run` a `timeout` (seconds):** without one a command that prints nothing for 10 s reads as `completed` (`completion: "output_quiet"`, no exit code) while it may still be running. After the timeout the result is `timed_out` with exit code 124. A command that was running runs on (a one-off without a terminal of its own, workflow 2, is ended); one that was still waiting behind an earlier command (`started: false`) is never run. `exit_code` is the command's own only when `completion` is `marker`.
- **No answer, or the connection dropped? Do not send the command again: it may be running.** Ask with its `command_id`. Without one, list the terminal's commands: `hoody --computer "$C" terminal commands list 100 -o json`. Old results drop off that list, so a missing command or a `404` does not prove that it never ran.
- **Still `running` and `stdout` does not grow? It may wait for an answer** ("Proceed? [Y/n]", a password). Look at the end of `stdout`, then type the answer into the terminal: `hoody --computer "$C" terminal sessions write 100 --input 'y' --enter`. Say yes only to what the person asked for; a password they type themselves in that terminal's page. Do not send a second command for it: that one waits for the first. Once something was typed, a command that has already timed out can no longer be cancelled by its id (409). Better: start the command so that it does not ask (`apt-get -y`).
- `stdout_truncated: true` in the result: the output was longer than the server keeps. `stdout` holds stderr as well. For a long log write it into a file (`make test > /home/user/app/test.log 2>&1`) and read that.
- `--wait` in place of `--no-wait` waits for the end in the same call, as long as its `--timeout`. Without `--timeout` the CLI gives up after 30 s while the command runs on. For a build or an install `--no-wait` stays the better way: you have the `command_id` even when the connection drops.
- A command belongs to its terminal: without `--terminal-id`, `hoody terminal commands get` and `hoody terminal commands cancel` ask terminal 1, which answers 404.
- Without `--exclusive`, `hoody terminal sessions create` on a number in use hands you the terminal somebody else works in.
- Stop the command: `hoody --computer "$C" terminal commands cancel "$CID" --terminal-id 100` sends Ctrl+C, and the shell survives. Only the first cancel acts (a second answers 409). For a hard stop make that first one forced (`--force`): it kills the shell too. A program that survives: Example 5.
- When you are done, end the terminal you made: `hoody --computer "$C" terminal sessions delete 100 -y`. By itself a kept terminal does not end while its shell runs, also when nobody is attached; once the shell has ended it is cleared away, normally 5 minutes after the last activity, and its results go with it.

### 2. One short command, no terminal kept

```bash
hoody --computer "$C" terminal commands run --ephemeral --wait --command 'date -u; uname -m' -o json | jq '{status, exit_code, stdout}'
```

Without `--timeout` only for a command under 30 s; a longer one goes into a terminal of its own (workflow 1). Leave `--terminal-id` out: with one, the command turns that terminal into a throwaway one (Quirks).

### 3. Drive a program on the screen (vim, htop, a menu)

```bash
hoody --computer "$C" terminal sessions create --terminal-id 101 --exclusive &&   # 409 SESSION_EXISTS: taken, use another number everywhere
hoody --computer "$C" terminal sessions write 101 --input 'cat' --enter &&   # starts it; cat stands for your program
hoody --computer "$C" terminal sessions wait 101 --mode stable --debounce-ms 500 --timeout-ms 5000 -o json | jq -e '.status == "stable"' &&   # stops here on "timeout"
hoody --computer "$C" terminal sessions snapshot get 101 -o json | jq -er '.lines[]' &&   # the screen as text
hoody --computer "$C" terminal sessions keys press 101 --key enter &&   # all names: hoody terminal keys list
hoody --computer "$C" terminal sessions paste 101 --text 'some text'   # without Enter
```

`hoody terminal sessions wait` also waits for a text on the screen: `--mode regex --pattern 'text'`. A text that is already there matches at once. Read `status` in the answer: `matched` and `stable` are what you want, and a `timeout` is a `200` too. Key names: `enter`, `escape`, `arrow_down`, `ctrl+c`, `f2`, or one letter; with one unknown name no key is sent. `hoody terminal sessions search` finds a `--pattern` in `--scope screen` (default), `scrollback` (the lines scrolled off it) or `all`. `hoody terminal sessions screenshots capture` makes a picture. End the terminal as in workflow 1.

### 4. Live stream — WebSocket

The terminal WebSocket at `/api/v1/terminal/ws?terminal_id=…` on the session's `terminal-N` host. After the socket opens, the client must send the initial JSON dimensions message (`{"columns":…,"rows":…}`) before the server sends output. Multiple WS clients attach simultaneously; writes broadcast to PTY. The CLI has no command for this stream: attach an interactive PTY with `hoody shell --terminal-id N`. Inject from REST via `hoody terminal sessions write` or `hoody terminal sessions keys press`. `hoody terminal commands cancel` interrupts by `command_id`.

### 5. Computer introspection

`hoody terminal processes list`, `hoody terminal processes get`, `hoody terminal processes signal`, `hoody terminal system ports list`, `hoody terminal system stats`, `hoody terminal system displays list`, `hoody terminal system daemonprograms list`, `hoody terminal system reboot`/`hoody terminal system shutdown`. `hoody terminal processes list` and `hoody terminal system ports list` answer in a single response with no pages (`hoody terminal processes list` takes `limit`, `sort` and `filter`; `hoody terminal system ports list` takes `--protocol tcp|udp`, one value, omitted for both). Add `-o json` to get the full response bodies.

- **What uses the memory?** `hoody terminal processes list` with `--sort memory --limit 3` gives the three biggest, biggest first; the size in bytes is `rss` (only with `-o json`). `sort` takes `cpu`, `memory`, `pid` or `name`.
- `hoody terminal system stats` counts memory inside the computer: total minus available. `hoody computers stats` measures from outside and can show another figure: say which one you report. `free` and `/proc/meminfo` show the computer's own memory too.
- **Processor load:** `cpu.usage_percent` of `hoody --computer "$C" terminal system stats -o json`. Ask twice, 2 seconds apart, and take the second answer: it is the mean since the call before, and 0 on the first. 100 means all the processors the computer may use. Do not work it out from `user`, `system` and `idle` there, from `/proc/stat` or from the first lines of `top`: they count other computers of the server too.

### 6. Spawn a durable agent CLI (Claude Code, Codex, …) and reattach later

For a program that stays open and that the person or you come back to:

```bash
hoody --computer "$C" terminal sessions create --terminal-id 21 --exclusive --no-ephemeral --cwd /home/user/app &&   # 409 SESSION_EXISTS: taken, use another number everywhere
hoody --computer "$C" terminal commands run --terminal-id 21 --command claude --no-wait -o json
```

The person attaches in a terminal window of their own, any time, with `hoody --computer "$C" shell --terminal-id 21` (it needs a real terminal; several can at once). You read and drive it with `hoody terminal sessions snapshot get`, `write`, `keys press` and `paste` (workflow 3).

- **Never with `--ephemeral`:** once such a terminal is idle with nobody attached, its program is killed, after 60 s, or 300 s when it holds results.
- Every program its own number, and not 1: that is the terminal everybody shares who names none.
- The folder must exist. To have it made, leave `hoody terminal sessions create` out and give `hoody terminal commands run` the `cwd` and `--cwd-auto-create true`; look first that the number is free, or the line is typed into somebody's terminal: `hoody --computer "$C" terminal sessions list -o json | jq -e 'all(.[]; .terminal_id != "21")'`.
- A restart of the computer ends every terminal, `hoody terminal sessions delete` this one. Say what ends with it and wait for the yes; only a terminal with nothing but your own test in it goes without.

### 7. Launch a GUI app

```bash
hoody --computer "$C" terminal sessions create --terminal-id 10 --display-id 10 --exclusive &&   # 409 SESSION_EXISTS: taken, use another number everywhere
hoody --computer "$C" terminal commands run --terminal-id 10 --command 'gimp &' --wait -o json &&
hoody --computer "$C" display open 10 --url   # prints the link and opens nothing; give it once the window is there
```

The number of the terminal does not set the display: name it. The `&` gives the shell back. Whoever has the link sees, clicks and types: give it only to people the person named. The `display` skill, workflow 1, has the whole job: is the display free, has the window opened, a picture, clicks, and how to end it (deleting the terminal alone can leave the program running). One program, one number. For a whole desktop open the `desktop-N` URL (§ Desktop alias in `SKILL-CLI.md`).

### 8. Daemon program terminals

A daemon program configured with `terminal_id: N` runs on terminal N's PTY, and terminal N belongs to it while the program is configured. Nothing spawns there: shell, cwd, user, env, display, `cmd` and `pid` parameters on that id are ignored.

1. Attach: `hoody --computer "$C" daemon programs terminal connect "$PROGRAM"`, where `$PROGRAM` holds the program's id or exact name (add `--name` when the name is only digits; Ctrl-] detaches and leaves the program running; `--read-only` watches only; `hoody shell --terminal-id N` also reaches the program). Every client sees the same screen, writable clients type into it (Ctrl-C goes to the program), and the program gets the smallest size among the writable clients (read-only clients count only when none is writable).
2. Drive without a WebSocket: snapshot, find, press, mouse, paste, write, wait, raw and screenshot connect to the program on demand. Execute and session create on the id answer `409 DAEMON_TERMINAL`: there is no shell to run a command in.
3. Program not running: the WebSocket closes `4404` `daemon program not running`; REST answers `409 DAEMON_PROGRAM_NOT_RUNNING`. Start it with the daemon, then attach again.
4. Program ends while attached: clients close with `4404` `daemon program ended`, and a pending wait answers `exited`. The next attach reaches the restarted instance on a clean screen.
5. `hoody terminal sessions list` shows every program terminal, opened or not: `daemon_program: true`, `shell: null`, and a `daemon` object (`program_id`, `program_name`, `user`, `enabled`, `running`, `connected`, `ended`); `running` means its launcher is listening; `pid` is the terminal's session leader (the program runs under it) while connected, 0 otherwise, and `cols`/`rows` the terminal's current size (`null` until sized). A local shell already on the id stays listed as that shell (`daemon_program: false`, the program in `daemon`); delete it to reach the program.
6. `hoody terminal sessions delete <terminal-id>` drops the terminal's connection to the program, not the program. A program that starts before anything attaches sees a 0x0 terminal size until the first attach or REST call.

## Quirks & gotchas

- **Sharing a terminal URL = handing out a shell.** A `terminal-N` kit URL (or any alias pointed at it) lets anyone who can render it run arbitrary commands as any user of the computer, root included, whatever user the terminal was made with: read env / tokens / vault, exfiltrate files, install backdoors, mutate state. Capability-token semantics treat the URL itself as the credential — there is no per-recipient gate beyond what's configured in `computers.proxy`. Share only with people you'd trust with root on this computer. For wider audiences, gate the computer (§ How to gate: an auth group via `hoody computers proxy groups password set`, `hoody computers proxy groups token set` or `hoody computers proxy groups ip set`, and that group's access to `terminal`; a password group is then enough for `terminal` (401 without the password), except for those whom another group already lets in, also by `*`: read the rules first; a token or IP group restricts nothing until `default: 'deny'`, which closes every other link of the computer without a grant of its own too), set an alias `expires_at`, watch `proxyLogs`, and prefer a constrained `exec` script over a live PTY (a `display` URL is no read-only alternative: its readonly setting is client-side only, and its holder can still send input).
- **A command is not typed into a program somebody has open in that terminal** (an editor, a Python prompt, a y/n question): the answer is `409 PROGRAM_IN_FRONT` and nothing runs. Three cases are not refused and still take the command as input: a session over SSH, a question of `sh` or `dash`, and a program the terminal itself was started with, while nobody has typed there yet. An entry that waits for more after Enter (an open quote) swallows the command, which then does not run. For a script use `hoody shell "$C" -- <command>`, or `terminal commands run --ephemeral` without `--terminal-id`. Without `--ephemeral` and without a number, `terminal commands run` takes terminal 1, the one the Hub opens. Leave the number out: `--ephemeral` with `--terminal-id` is refused with `409`, and nothing runs, when somebody has opened that terminal or it has a display; any other terminal is turned into a throwaway session that runs the command. A throwaway session's result can be read for 5 minutes (`hoody --computer "$C" terminal commands get "$CID" --terminal-id 0`), and its commands get 600 s unless you give a `timeout`. Commands on one terminal run one after the other, and the time in the queue counts against each `timeout`: behind a command that hangs, later ones can time out without ever running.
- `terminal_id` is numeric, **1–9999**. By default, **1601–4500 backs `desktop-N` (terminal 1600+N), 4501–5000 backs `agent-N` (4500+N, refused on a `terminal-N` host), 5001–7999 is the ephemeral band and 8001–9999 holds the program terminals that hoody-run and the Hub open**; the desktop and agent bands are defaults. Pin manual ids in 1–1600.
- `terminal_id=0` (the `terminal-0` host) only starts a new ephemeral session. A WebSocket connection naming zero without `ephemeral=true` is refused rather than attached to terminal 1, and `hoody terminal sessions read` on terminal zero answers `400 TERMINAL_ID_ZERO`: use the terminal id returned for the session and its `terminal-N` host.
- **Display pairing.** `hoody terminal sessions create` builds the session's `DISPLAY` from its `display` field and ignores any `display` in the request URL, so it has no automatic `terminal_id=N ⇒ DISPLAY=:N` mapping — pass `display` explicitly (either `"N"` or `":N"` — the kit normalises a bare number to `:N`). `hoody terminal commands run` differs: a session it has to create on a `terminal-N` host always gets `DISPLAY=:N`, whatever display you send: for another display use `hoody terminal sessions create` first. `ephemeral=true` still strips it, and an already-running session keeps the `DISPLAY` it spawned with. The `display-N` kit URL surface is independent of session id.
- `ephemeral=true` strips `DISPLAY`, skips display/dbus init — X11 won't render.
- `defer_pid` does not wait for the command to finish even with `wait=true` (session setup and display readiness can still delay the response, see the `wait=false` note below); queues until the named PID exits and is reaped by its parent (TUI-safe), for at most `defer_timeout_ms` (60000 ms default) — on expiry the command never runs (an exited but unreaped process counts as still running).
- **`/execute` body field is `command` (NOT `cmd`); request fails `400 Missing 'command' field` if you send `cmd`. The value is plain UTF-8, not base64; only the URL-form `?cmd=<base64>` is base64-decoded.** Local PTY commands normally run from staged files through a short shell line, so `stdout` holds only what the command printed. SSH commands, and eligible local commands when staging is unavailable, use typed framing; commands requiring staging fail if it is unavailable.
- Input by intent: to type a line at a shell prompt (text + LF), `hoody terminal sessions write N --input '…' --enter`; to insert text with no newline (bracketed paste), `hoody terminal sessions paste`; named keys (Enter, arrows), `hoody terminal sessions keys press`. A TUI may not take LF as Enter: there, paste the text, then press `enter`. For a command's output and exit status, run it as a command (workflow 1).
- **PTY-mode `/execute` REQUIRES `?terminal_id=<n>` as a query parameter** unless `?ephemeral=true`; missing/non-numeric returns `400`. A `terminal_id` in the body is ignored; with no `?terminal_id` the request is `400 terminal_id parameter required`. With body `mode: "raw"` (the default is `pty`) the command runs as a one-shot process with no terminal session, and `terminal_id` is ignored; body `stdin_b64` and `user` apply in raw mode only.
- Completion normally comes from the wrapper's completion marker: an invisible OSC 7771 sequence for staged commands, or a printable `COMMAND_COMPLETED_MARKER_{id}` echo for typed framing. The marker is removed from the result. A command is also marked completed when the session's process has died (`completion: "ended"`, `exit_code` the process's own exit status, which can be `0`; `1` when the process was already gone before the command was set up), or — on a non-ephemeral session with no explicit `timeout` — after 10 s (the default quiet timeout) without output (`completion: "output_quiet"`, `exit_code: null`: the exit status is unknown; the program may still be running, or may not have started yet). A command that is then still waiting in the queue behind an earlier one never runs: `completion: "ended"`, `exit_code: null`, `started: false`, the reason in `stderr`. A `completed` result therefore does not prove the command ran or exited; check `completion` and `started` (`started: false` alone does not exclude a typed command starting later); a program that swallows the marker and never falls silent keeps `wait=true` waiting.
- **`wait=false` returns `status:"queued"` or `"running"` without waiting for completion** (NOT `"completed"`; when the session has a display configured, the response can still wait up to 10 s for display readiness, and `skip_display_wait=true` skips that check, though the request still queues behind earlier display-waiting requests on the same terminal) — the kit tracks the command through its marker and output, not the underlying PID. Get its output and exit code with `hoody terminal commands get`; `hoody terminal sessions read` / `hoody terminal sessions snapshot get` show the terminal.
- **Screenshot `?format=` accepts `png | jpeg | jpg | gif`** at the kit level; any other value (`json`, `webp`) is not refused there: the kit ignores it and answers a PNG with `200`. Raw HTTP can send `jpg`. The SDK type lists `png | jpeg | gif`, and its runtime validation throws a `ValidationError` for any other non-null supplied value. The CLI `--format` refuses `jpg` before sending; use `jpeg` with either client.
- **`hoody terminal processes signal` with `{name}` targets EVERY process matching that name** (returns `affected_pids`); use `{pid}` for surgical kills.
- `hoody terminal processes pause` / `hoody terminal processes resume` send SIGSTOP / SIGCONT to `{pid}` or `{name}`, never both. `name` matches the kernel `comm`, which Linux cuts to 15 characters, so a longer name matches nothing. PIDs 1 and 2 and the terminal server's own and parent PIDs are guarded: a `{pid}` naming one is refused with 403, while by `name` or through `include_descendants` a guarded PID is skipped and listed in `skipped` with error `GUARDED`, and when every match is guarded the answer is 200 with a zero count (exit code 1, before 1.0.13 `0`). `include_descendants: true` also signals every child process (best-effort, not atomic). A frozen process keeps its memory until `hoody terminal processes resume`.
- `hoody terminal processes signal` by name matches the same way: the kernel `comm`, case-insensitive, so a name longer than 15 characters matches nothing (`404 PROCESS_NOT_FOUND`), and a server whose `/proc` shows another PID namespace refuses a name with `409 PID_NAMESPACE_MISMATCH`: there the pids `hoody terminal processes list` shows are not the kit's own, so do not signal a pid taken from that list. Unlike pause and resume, `hoody terminal processes signal` guards only SIGSTOP and SIGCONT: it attempts any other signal (SIGTERM, SIGKILL) to PID 1 or to the terminal server's own PID, subject only to the kernel's own protections, and stopping the terminal server ends the kit you are working through.
- `hoody terminal sessions mouseevents send` takes 0-based text cells (row, col), not pixels; a cell off the screen is a 400. The program sees the event only when it has turned on terminal mouse reporting (htop, vim with `mouse=a`, tmux with `mouse on`); otherwise the call still answers 200, with `bytes_written: 0`.
- Idle reaping: `terminal-idle-timeout` **300s** (a kept terminal only once its shell has ended); `ephemeral-result-timeout` 300s (min 10s).
- `hoody shell` is an interactive PTY, or a one-shot via a POSITIONAL command: `hoody --computer "$C" shell -- sh -c 'date -u; uname -m'`, quoted so that `;` runs on the computer. The one-shot has no terminal and gives the exact stdout and stderr bytes, up to 16 MiB each by default (then it reports the cut and exits nonzero). There is no `--command` flag and no `--ephemeral` flag on `shell`.

## Common errors

- `400 Invalid terminal_id (must be numeric 1-65535)` on a non-numeric or out-of-range id.
- `400 terminal_id above 9999 cannot start a new session (new sessions use 1-9999)` (code `INVALID_TERMINAL_ID`) when a create or execute would start a session above 9999.
- `404 SERVICE_INDEX_OUT_OF_RANGE` through a kit URL: the proxy refuses a terminal index above 9999, and an agent session's id on a `terminal-N` host.
- `400` config-error on `hoody terminal sessions create` — SSH/SOCKS5 partial validation (e.g. `ssh_user` without `ssh_host`, `socks5_port` out of range). The kit does NOT enforce mutual exclusion of `ssh_password` + `ssh_key`; both can coexist on a single session.
- `409 EPHEMERAL_SESSION` on `hoody terminal sessions create` — the `terminal_id` names a running ephemeral session, usually left by an `ephemeral=true` command sent to that id's own `terminal-N` host (the proxy pins it to N). That session has no `DISPLAY` and is reaped when idle, so it is not handed back as the session you asked for: if it is your own, `hoody terminal sessions delete` it and create it again, else take another id (the delete ends somebody's command), and send one-off ephemeral commands to the `terminal-0` host.
- `409 PROGRAM_IN_FRONT` on `hoody terminal commands run`: somebody has a program open in that terminal, and the message names it. Nothing was typed or run. Use another terminal, or `--ephemeral` without a terminal number. Do not retry with `--into-program` to give the program input: what it types is the terminal's own shell line around the command, which only a shell in that program understands. Input goes through `write`, `press` and `paste`, which are never refused.
- `409 PERSISTENT_SESSION` on `hoody terminal commands run` with `--ephemeral` — the `terminal_id` names a running session that has a display; turning it ephemeral would strip its display and reap it, so nothing runs. Drop it, or send the command to the `terminal-0` host.
- `404` on `hoody terminal commands get` once the result is gone: its session was removed (an ephemeral session holding results goes after `ephemeral-result-timeout` of inactivity with no attached client), or the session's result buffer filled and evicted it.
- `404 COMMAND_NOT_FOUND` on `hoody terminal commands get` or `hoody terminal commands cancel`: the command id does not exist, or the request went to another terminal than the command's own. Pass `--terminal-id N`, the terminal it ran on (`0` for an ephemeral command): without it the CLI asks terminal 1.
- `409` on `hoody terminal commands cancel` (body: the command's result and a `message`, e.g. `Command already completed`; no error code): nothing was sent; the command had finished or was already cancelled, timed out before reaching the shell, or its wait ended and its shell can no longer be confirmed the same and untouched. A forced cancel after a plain one gets this too; a survivor: Example 5.
- `409 SHELL_UNSUPPORTED` on `hoody terminal commands run`: the shell is not a POSIX shell (fish, csh, nu, pwsh, …) or the terminal runs tmux; nothing ran.
- `409 SESSION_EXISTS` on a session create with `--exclusive`: the id already has a session or belongs to a daemon program; nothing changed, pick another id. Without it, a create on a daemon program's id answers `409 DAEMON_TERMINAL` (workflow 8).
- `Unknown program name "<name>"` (400) on `hoody proxy aliases create` → the `program` is not in the platform's program catalog. For a terminal alias use `program=terminal` (not `hoody-terminal` or `terminal-N`); pick the instance with `index`.

## Related namespaces

`exec`, `display`, `files`, `daemon`, `notifications`.

## Examples

`P`, `C` and `N` are the project id, the computer id and the server name, from `hoody computers get`. **The `terminal-N` hostname selects the terminal:** `terminal_id` is set from `N`, whatever you send. The CLI takes the host from `--terminal-id`.

### 1. WebSocket attach for live streaming

**Goal:** subscribe to a PTY for live output while still driving it from REST. Multiple clients can attach; writes broadcast.

**Step 1 — create or reuse a session, then connect WS.** `wss://` URL on the session's `terminal-N` host, `terminal_id` in query, subprotocol `tty`. Right after the socket opens, send the initial JSON dimensions message; the server starts sending output after it. Server frames start with a type byte: ASCII `'0'` (`0x30`) marks PTY output, followed by the raw PTY bytes, ANSI escape sequences included, not a rendered screen (read that with the snapshot, workflow 3). Inject input via REST `/write` or `/press`.

```bash
hoody --computer "$C" terminal sessions create --terminal-id 102 --exclusive &&   # 409 SESSION_EXISTS: taken, use another id here and below
# The CLI has no streaming WebSocket reader. Attach interactively with:
#   hoody --computer "$C" shell --terminal-id 102
# or drive and read the session over REST:
hoody --computer "$C" terminal sessions write 102 --input 'echo VIA_WRITE' --enter &&
hoody --computer "$C" terminal sessions snapshot get 102
```

`readonly=true` blocks input from this client only; other attached clients keep their write rights. Cleanup, only for a terminal that you created: `hoody terminal sessions delete <terminal-id>`.

### 2. Computer introspection — processes, ports, resources, displays, daemon-config

**Goal:** one-call situational awareness.

```bash
hoody --computer "$C" terminal system stats
hoody --computer "$C" terminal processes list --limit 5 -o json | jq '.processes[] | {pid, name, cpu_percent}'
hoody --computer "$C" terminal system ports list -o json | jq '.[] | {port, pid, program, user, hoody_kit}'   # hoody_kit true: a program of Hoody, do not end it
hoody --computer "$C" terminal system displays list
hoody --computer "$C" terminal system daemonprograms list
hoody --computer "$C" terminal processes get 1 -o json | jq '{pid, name, cmdline}'
```

The port list leaves out a server that listens only on `127.0.0.1` or `::1`. A port that is missing there may still be in use; on a default computer a server on `127.0.0.1` also answers at the port's public address.

Warning: `hoody terminal system reboot` and `hoody terminal system shutdown` exist on the same surface — call them only when the person asks for exactly that: they stop every process, every session and all unsaved work on the computer. With a delay the answer comes at once and the computer goes off later; its status can still say `running` for several minutes after that, and after a shutdown it stays off until somebody starts it.

### 3. SSH session through the terminal kit

**Goal:** open an SSH PTY to a remote host through the computer's network. The kit's `/create` accepts `ssh_*` fields and the resulting session looks like any other PTY (paste/press/snapshot/WS all work the same). The kit accepts both `ssh_password` and `ssh_key` together (the underlying `ssh` client picks key first, then password) — there is no mutual-exclusion error.

```bash
hoody --computer "$C" terminal sessions create --terminal-id 11 --exclusive \
  --shell ssh --ssh-host ssh.example.com --ssh-user deploy --ssh-port 22 --ssh-password "$SSH_PASSWORD" &&   # 409 SESSION_EXISTS: taken, use another id here and below
hoody --computer "$C" terminal commands run --terminal-id 11 --command 'hostname; whoami' --wait -o json
```

An SSH session always answers `hoody terminal commands run` asynchronously, even with `wait: true`: read `command_id` from the response and poll `hoody terminal commands get`. For an SSH session on another terminal, pass its number: `hoody --computer "$C" terminal commands get "$COMMAND_ID" --terminal-id 11`, with `$COMMAND_ID` holding the returned `command_id` (without `--terminal-id` the CLI asks terminal 1).

**With the keys the person already has on the computer** (`/home/user/.ssh`), no password: leave the password out and add `--user user` to the create. ssh then runs as that account, with its keys, its SSH config and its known hosts. Left out, it runs as `root`, which doesn't find them.

**Without that user, the identity of the other host is not checked** unless you give its key as `--ssh-host-key` (base64 of `ssh-ed25519 AAAA…` without the comment and the line end). With that user and no key, a host seen for the first time is accepted and remembered, and one that shows another key later is refused. With the key, only that key is accepted, with or without the user. Give the key before you send a password over a network you do not trust.

To route the SSH connection through a SOCKS5 proxy, keep `ssh_host` and `ssh_user` and add `socks5_host` / `socks5_port` (in a JSON body the port is a string, `"1081"`: a number is ignored and 1080 is used; plus `socks5_user` / `socks5_pass` if the proxy needs credentials); SOCKS5 fields without `ssh_host` and `ssh_user` are rejected. Common 400 config-error triggers: `ssh_user` without `ssh_host`, `socks5_port` out of range; `ssh_password` and `ssh_key` may be sent together (no mutual-exclusion error).

### 4. `defer_pid` — schedule a command to run after a parent process exits

**Goal:** queue command B so it only fires after pid `<PID>` has exited and been reaped by its parent. Useful when you want to chain "after this build finishes, run tests" without watching the process from outside.

```bash
PARENT_PID=      # the pid of the running build; for one that does not exist the command runs at once
: "${PARENT_PID:?}"   # stops here while it is empty
hoody --computer "$C" terminal sessions create --terminal-id 60 --exclusive &&   # 409 SESSION_EXISTS: taken, use another id here and below
# waits up to 30 minutes for the build, then gives the tests up to 30 minutes:
hoody --computer "$C" terminal commands run --terminal-id 60 --defer-pid "$PARENT_PID" --defer-timeout-ms 1800000 \
  --timeout 1800 --command 'echo build-finished; ./run-tests.sh' --no-wait -o json
# later: hoody --computer "$C" terminal commands get <command_id> --terminal-id 60
```

`defer_pid` does not wait for the command to finish even with `wait=true` (TUI-safe — see Quirks); it queues the body and runs it once the named PID exits (its `/proc/<pid>` entry is gone: a process that has exited but whose parent has not reaped it still counts as running until `defer_timeout_ms` passes). The wait is bounded by `defer_timeout_ms` (60000 ms default): set it explicitly for longer builds, because on expiry the command is marked timed out (exit code 124) and never runs. A PID that is already gone, or a `defer_start_time_ticks` that does not match the running process, runs the command immediately; pair `defer_start_time_ticks` to disambiguate PID reuse.

### 5. End a program that survived the cancel

**Goal:** a program ignored the Ctrl+C of `hoody terminal commands cancel` (workflow 1), or a job in a process group of its own survived the forced one. List the candidates with `hoody terminal processes list`, work out which pid is the command you started (its `user`, `ppid` and `cmdline`), and signal that pid only. If you cannot tell which process it is, stop without signalling. Signalling by name would hit every process with that name on the computer, whoever started it.

```bash
hoody --computer "$C" terminal processes list --filter sleep -o json | jq '.processes[] | {pid, ppid, user, cmdline}'
PID=''   # replace '' only with the pid verified above as your command
[[ $PID =~ ^[1-9][0-9]*$ ]] && hoody --computer "$C" terminal processes signal --pid "$PID" --signal SIGTERM
```

Never call `hoody terminal system shutdown` / `hoody terminal system reboot` to recover from a hung command — they stop every process in the computer and wipe in-memory state.

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody terminal` (34) — Terminal sessions and execution

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody terminal automation stats` | read | Get terminal automation metrics | `terminal.kit.getAutomationStats` | `hoody terminal automation stats` |
| `hoody terminal commands cancel` | write | Abort a running command | `terminal.commands.cancel` | `hoody terminal commands cancel 45678 --terminal-id 1` |
| `hoody terminal commands get` | read | Get command result | `terminal.commands.get` | `hoody terminal commands get 45678 --terminal-id 1 --include-output` |
| `hoody terminal commands list` | read | Get terminal command history | `terminal.commands.list` | `hoody terminal commands list 1` |
| `hoody terminal commands run` | action | Execute command in terminal session | `terminal.commands.run` | `hoody terminal commands run --ephemeral --skip-display-wait --command 'ls -la'` |
| `hoody terminal health` | read | Service health check | `terminal.kit.getHealth` | `hoody terminal health` |
| `hoody terminal keys list` | read | List supported key names for /press endpoint | `terminal.keys.list` | `hoody terminal keys list` |
| `hoody terminal open` | action | Open the Terminal kit service (web terminal) in your browser |  | `hoody terminal open` |
| `hoody terminal processes get` | read | Get process details by PID | `terminal.processes.get` | `hoody terminal processes get 1234` |
| `hoody terminal processes list` | read | List all system processes | `terminal.processes.list` | `hoody terminal processes list --sort cpu --limit 10` |
| `hoody terminal processes pause` | write | Suspend a process or process tree (SIGSTOP) | `terminal.processes.pause` | `hoody terminal processes pause --pid <pid> --include-descendants` |
| `hoody terminal processes resume` | write | Resume a suspended process or process tree (SIGCONT) | `terminal.processes.resume` | `hoody terminal processes resume --pid <pid> --include-descendants` |
| `hoody terminal processes signal` | write | Send a signal to a process, or with --name to every process of that name. Without --signal it is SIGTERM, which asks it to end; --force always sends SIGKILL | `terminal.processes.signal` | `hoody terminal processes signal --pid <pid> --signal SIGTERM` |
| `hoody terminal sessions automation status` | read | Get per-session automation state | `terminal.sessions.getAutomationStatus` | `hoody terminal sessions automation status 1` |
| `hoody terminal sessions create` | write | Create a terminal session | `terminal.sessions.create` | `hoody terminal sessions create --terminal-id 100 --exclusive` |
| `hoody terminal sessions delete` | destructive | Delete a terminal session | `terminal.sessions.delete` | `hoody terminal sessions delete 1 --incarnation <incarnation>` |
| `hoody terminal sessions keys press` | write | Send named key presses to terminal | `terminal.sessions.pressKeys` | `hoody terminal sessions keys press 1 --keys ctrl+c` |
| `hoody terminal sessions list` | read | List all terminal sessions | `terminal.sessions.list` | `hoody terminal sessions list --history-limit 50` |
| `hoody terminal sessions mouseevents send` | write | Send a cell-based mouse event to a terminal session | `terminal.sessions.sendMouseEvents` | `hoody terminal sessions mouseevents send 1 --event-type move --event-row 10 --event-col 10 --event-button 1` |
| `hoody terminal sessions paste` | write | Paste text into terminal | `terminal.sessions.paste` | `hoody terminal sessions paste 1 --text Hello --bracketed` |
| `hoody terminal sessions read` | read | Get raw terminal output | `terminal.sessions.read` | `hoody terminal sessions read 1 --format download --tail 100` |
| `hoody terminal sessions screenshots capture` | read | Capture terminal screenshot | `terminal.sessions.captureScreenshot` | `hoody terminal sessions screenshots capture 1 --format png --foreground white --no-save --out-file <out-file>` |
| `hoody terminal sessions screenshots save` | action | Capture a terminal screenshot and save it to a file in the computer | `terminal.sessions.saveScreenshot` | `hoody terminal sessions screenshots save 1 -o json` |
| `hoody terminal sessions search` | read | Search terminal screen with regex | `terminal.sessions.search` | `hoody terminal sessions search 1 --pattern error --scope all --limit 100` |
| `hoody terminal sessions snapshot get` | read | Get rendered terminal snapshot | `terminal.sessions.getSnapshot` | `hoody terminal sessions snapshot get 1 --include-colors --include-highlights` |
| `hoody terminal sessions wait` | write | Wait for terminal condition | `terminal.sessions.wait` | `hoody terminal sessions wait 1 --mode stable --debounce-ms 100` |
| `hoody terminal sessions write` | write | Write input to terminal | `terminal.sessions.write` | `hoody terminal sessions write 1 --input <input> --enter` |
| `hoody terminal system daemonprograms list` | read | Get daemon programs configuration | `terminal.system.listDaemonPrograms` | `hoody terminal system daemonprograms list` |
| `hoody terminal system displays list` | read | Get display information | `terminal.system.listDisplays` | `hoody terminal system displays list` |
| `hoody terminal system displays stop` | destructive | Stop an X display and everything drawing on it, including a display a deleted terminal session left running | `terminal.system.stopDisplay` | `hoody terminal system displays stop 1` |
| `hoody terminal system ports list` | read | List listening network ports, without servers on loopback only | `terminal.system.listPorts` | `hoody terminal system ports list --protocol tcp --user root` |
| `hoody terminal system reboot` | write | Reboot the system | `terminal.system.reboot` | `hoody terminal system reboot --delay 60` |
| `hoody terminal system shutdown` | write | Shutdown the system | `terminal.system.shutdown` | `hoody terminal system shutdown --delay 60` |
| `hoody terminal system stats` | read | Get system resources and statistics | `terminal.system.getStats` | `hoody terminal system stats` |

