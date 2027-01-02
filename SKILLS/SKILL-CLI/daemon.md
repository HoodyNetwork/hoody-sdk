> _**CLI skill · `daemon` namespace** · ~9,381 tokens · hoody-sdk v1.0.13_

# `daemon` — supervised programs: start, restart, logs

## Purpose

The default way to start a process that needs no interactive screen. It is supervised, its stdout and stderr are logged, and it keeps running after your session ends.

- **Registered program** (`hoody daemon programs create`): stored in the program list, survives restarts of the computer, can start at boot, restart after a crash, or run one instance per port.
- **Quick-start** (`hoody daemon ephemeralprograms start`): runs a command once, without adding it to the list. You get its exit code and output for 10 minutes after it ends.

## When to use

- Keep a web server, worker, bot or script running → workflow 1.
- Run a command once, with a time limit if wanted, and read its output → workflow 4.
- One server per port, each started on its first request → example 3.

## When NOT to use

- A packaged service with its own systemd unit (nginx, apache2, postgresql, mysql, redis, sshd, …) → `sudo apt install nginx && sudo systemctl enable --now nginx`. The computer runs systemd with root, and both can be used side by side.
- A screen you drive by hand (an AI CLI, vim, htop) → see `terminal`. If it must also be supervised, see workflow 6: without a `terminal_id` a daemon program has no TTY.
- A webhook, a small JSON API or a script at fixed times → see `exec`. A plain command in the crontab → see `cron`. File changes → see `watch`.

## Prerequisites

- `user` is an existing account on the computer. Use `user` unless the program needs root.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

These workflows are complete. "Quirks & gotchas" is only for sandbox rules, webhooks, own log files, and `%`, `;`, `#` or `$NAME` in a command.

**A webhook, a small JSON API or a script on a schedule needs no server of yours**: a script file in `exec` has an address at once, with the Hoody SDK, an AI and a database already there. Read "Common workflows" of `exec`.

### 1. Keep a program or web server running

**Who can open it:** anyone who has the port's URL, with no password, unless an access rule says otherwise. **A page or an app that people use:** first read `SKILL-CLI.md § User-hosted services`, "An app that people use": how it works, how it looks, and the login for the owner's page before the first start. If somebody else gets this URL and it is not meant for everyone with the link, do workflow 2 first.

Serve only a folder that holds nothing but what visitors may see, never `~`, `/home/user`, `/` or a folder with keys or `.env` files. Otherwise make one with plain `mkdir /home/user/site`, copy the files in, and copy them again after each change. If `mkdir` says that the folder exists, take a new name in every line below.

**A repository, or an app with a server of its own:** get it with `git clone` into a new folder, install its dependencies and build it there, all as `user` in a terminal (`terminal`, workflow 1; create it with `--user user --cwd /home/user`, else it can be root). Then put its own start command, with full paths, and its port in place of the ones below, and its folder as the working directory. Never serve the checkout itself with `http.server`: visitors could then read `.git` and `.env`.

The program gets the next free number. To choose it yourself, add `--id 420` to the create: a number in use is refused.

```bash
ID=$(hoody --computer "$C" daemon programs create --name web --user user --boot \
  --cwd /home/user/site --ready-port 3000 \
  --command 'python3 -m http.server 3000 --directory /home/user/site' \
  -o json | jq -er .program.id) &&
hoody --computer "$C" daemon programs start "$ID" --if-not-running --wait --timeout 20
# check the address before you give it: look for a text that only this page has
URL=$(hoody --computer "$C" open http 3000 --url)      # prints the URL, opens nothing; needs a sign-in, also inside the computer, where kit commands can work without one
curl -fsSL -o /tmp/check.html "$URL" && grep -F '<title of the page>' /tmp/check.html && echo "$URL"
# if it does not start or answer:
hoody --computer "$C" daemon programs status "$ID" --include-stats
hoody --computer "$C" daemon programs logs get "$ID" --type stderr --lines 200
```

- **Leave `--port-range-start`, `--port-range-end` and `--port-param` out** for an ordinary server: the port stands in the command. They are for example 3 only.
- `--boot`, `--no-boot`, `--wait`, `--if-not-running` and `--enabled` (already on) take no value. `--autorestart true` and `--env KEY=VALUE` (repeat it) need theirs. `--include-stats`, on `status`, stands alone from version 1.0.13 on; older ones need `--include-stats true`, which goes on working.

- `boot` starts the program at once and at every start of the computer. `ready_port` lets the waiting start succeed only when that port accepts connections: leave it out for a program without a port.
- **Which exit restarts it:** `autorestart` `unexpected` (default) restarts after an exit code other than 0 and after a signal (`kill`, a crash), not after exit code 0; `true` always; `false` never. After the stop call (workflow 3) it stays down. After several failures right at the start it stays `fatal`.
- **Write full paths.** The program gets no `HOME` or `USER`: `~` and `$HOME` are not the user's home. Set `HOME` in the environment if the program needs it. Without a working directory it starts in the user's home.
- **No shell reads the command.** Pipes, `&&` and redirects need `sh -c '...'`.
- `is already in use by ID 7`: the name is taken. If program 7 is yours, change it (workflow 3), else take another name. `Address already in use` in the stderr log: another program has the port, take another port.
- The URL needs no alias and no firewall change. Bind `0.0.0.0` (on default computers a loopback-only listener is reached too) and take a port that none of the computer's own Hoody programs uses. `running` means that the process is up, not that it answers.

### 2. Put a password on the port first

Access rules belong to the computer, not to the program: show first which other sites this closes, and wait for the yes. **From then on every `http` port of the computer up to 60000 asks for a password, and this one opens only the ports you list**: list all that these visitors need, e.g. `[3000,3001]`. Look first what else runs (`hoody terminal system ports list`). Must another site stay open to everybody? Before the block below, give an IP group with the range `0.0.0.0/0` access to that site's `http` port: the two `site-open-8080` calls in `api`, workflow 2, step a, after a look in the effective read that the name is free. List every such port: while that group stands, an `http` port that neither it nor a password group names answers 403 over IPv4, also when the password is gone again. That works for IPv4 visitors only; over IPv6 they get the login. Terminal, files and the agent stay open to whoever has their address, and the port's own link gives it away: to anyone but the owner give only a proxy alias or a `hoody.link` address of the port. The same group name would replace a group that is there: the block stops then, before it writes anything, so take another `site-<1-5 digits>-login` in every line: apart from `site-open-<1-10 digits>`, the effective read hides any other name that only the project uses. A group in that read that already opens the port, also through `*`, keeps opening it without the new password, and your own 401 does not show that: ask first who should keep access. Read rules only with the effective read, as below: the ordinary read and the answer of every change hold stored credentials, so never print those. Rules by address or token: `api`.

```bash
PW=$(openssl rand -hex 16); L="$HOME/site-3000.login"
V=$(hoody --computer "$C" computers proxy permissions effective get -o json |
  jq -er 'if any(.groups[]; .name == "site-3000-login") then error("site-3000-login is in use") else .file_version end') &&
(umask 077; set -C; echo "guest:$PW" > "$L") &&      # the login goes into this file, which must be new
V=$(hoody --computer "$C" computers proxy groups password set site-3000-login --auth-username guest \
  --auth-password "$PW" --salt "$(openssl rand -hex 8)" --if-match "file:v$V" -o json | jq -er .file_version) &&
hoody --computer "$C" computers proxy groups permissions set site-3000-login http --access '[3000]' --if-match "file:v$V" >/dev/null &&
echo "the login is in $L" || exit 1      # run this block as a script: it ends here when a step was refused
URL=$(hoody --computer "$C" open http 3000 --url)   # the old rules can still count for up to 90 seconds: wait for the 401
for i in $(seq 45); do sleep 2; S=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$URL"); [ "$S" = 401 ] && break; done
[ "$S" = 401 ] || { echo "no 401 but $S: the password is not confirmed. Do not start or share the site; read the effective rules again" >&2; exit 1; }
echo "$S"
```

- **Start the program only after you saw the 401** (workflow 1; its address check then needs the login: `curl -K <(printf 'user = "%s"\n' "$(cat "$HOME/site-3000.login")") …`). Until then the port is open. The login goes into a private file, not into the chat: name the file.
- A program that serves TLS itself (`https-8443`) needs the same rule for `https`.
- `412`: the rules changed after you read them, and this call wrote nothing. Do not just send it again with the new version. Read the effective rules again, look at the group name and at who would now gain or lose access, and go on only if the change the person agreed to still fits. If the password call was refused, delete the login file that this run wrote and start again from the top. A file that was there before belongs to an older login: leave it, and take another file name. If only the last call was refused, the port is not protected yet, and the read does not show whether somebody has replaced the group's password since: start again from the top with a new unused group name and login file. Delete the half-made group only when the person knows of nobody else who made or changed it.

### 3. Restart, change, stop, remove

`ID` is the program's number or its exact name (`ID=web`; a name of digits only is read as a number).

```bash
# restart: waits until the process runs again; done is "state":"completed" with "outcome":"restarted"
hoody --computer "$C" daemon programs restart "$ID" --timeout 20 -o json
```
```bash
# change a setting; every switch you leave out keeps its stored value
hoody --computer "$C" daemon programs update "$ID" --command 'python3 -m http.server 3000 --bind 0.0.0.0 --directory /home/user/site'
```
```bash
# change one variable: --env replaces ALL variables, so read them, add yours, send them back
E=$(hoody --computer "$C" daemon programs get "$ID" -o json | jq -e '(.program.environment // {}) + {"LOG_LEVEL":"debug"}') &&
hoody --computer "$C" daemon programs update "$ID" --env @- -o json <<<"$E" | jq -er .program.id
```

- **A change restarts the program by itself** when it starts at boot, has a port range or a sandbox (also when the change takes one of these away), or starts on first request (this kind at its next request). Any other program keeps the old settings until you restart it, with one exception: a new name stops it, if it is running, and starts it again under that name at once. When in doubt, restart it.
- **Another port:** change the command and the ready port in one change (`--command '…' --ready-port 3001`), else a waiting start still asks the old port and times out. Access rules that name the old port (a password, workflow 2) do not cover the new one: set them for it first; a sandbox with `bind_ports` needs the new port too. Then do the start and the address check of workflow 1 with the new port. **Every address shared before still leads to the old port and stops working:** the old port's own link always belongs to that port (it opens whatever you serve there later), an alias or a `hoody.link` address until you point it at the new port (`hoody proxy aliases list`, then `hoody proxy aliases update <aliasId> --port 3001`; an alias with `managed_by_domain` only through `hoody domains point`; a `hoody.link` address: `api`, workflow 15). The change can take a little while to count. To stay reachable, start a second program on the new port first, move the addresses, and stop the old one when they show the new one from outside.
- `saved but NOT applied`, `configuration was NOT applied` or `it did not start again`: the change is stored, the program may be down. Read the status, fix the cause (port taken: a free one, or the old one), send the change again, then start it: a program that was down can stay down.
- Stop until the next start: `hoody --computer "$C" daemon programs stop "$ID"`. A program that starts at boot comes back with the computer.
- Switch off and keep the definition: `hoody --computer "$C" daemon programs disable "$ID"`; back on: `hoody --computer "$C" daemon programs enable "$ID" && hoody --computer "$C" daemon programs start "$ID" --if-not-running`. A disabled program refuses to start.
- Start at boot, on or off: `hoody --computer "$C" daemon programs update "$ID" --boot` or `--no-boot`.
- Limit its memory: `hoody --computer "$C" daemon programs update "$ID" --sandbox-process-max-memory 512M`. If the program already has restrictions, the CLI changes nothing and prints the switches that keep them, so you need not look them up: add those and send it again. `hoody --computer "$C" daemon programs sandbox get "$ID"` shows what is stored and in force. Not for a program that runs as root or has a screen (workflow 6). More limits: "Sandbox" in Quirks.
- **"Take it offline", "pause", "turn off", "stop"** mean switch off, not delete, and at once: switch the public address off (`hoody addresses disable`; an alias: `hoody proxy aliases disable`) and disable the program as above. The address, its name, the settings, the files, the data and a Bot stay. Say the words that switch it on again, and whether that has to wait (`api`, workflow 15: the number of changes).
- **"Fix it", "Update it", "Deploy it":** find the cause or read the release notes, make a copy to go back to, test beside the live version where you can, then change it. If the new version doesn't answer, go back by yourself and say so. The proof is the thing that failed, tried again. Would something break or have to stop? Keep the old version running beside the new one, and say so.
- **A big new part of something that is online** ends as a trial with a link: "Put it live" is the next wish. A small change ("We're closed on Sundays") is done at once; entries that are there stay, and you name those it touches. Going back to the last version of a site needs no yes when both versions stay.
- **"Delete my app"** means its program, its public address, its data and its schedules. Show them as a list, the data with its size and what exists nowhere else (commits that aren't on GitHub, drafts), ask about a Bot that was made for it, and wait for the yes. The computer, other programs and everything on GitHub or in a cloud storage stay. Afterwards show that it is gone.
- **Remove for good**, after the yes to that list: `hoody --computer "$C" daemon programs delete "$ID" -y`. It stops the program and deletes its definition with environment, sandbox and webhooks; the log files stay, normally in `/hoody/storage/hoody-daemon/logs/<name>/`. Must they go too? Look that the folder is this program's, then delete only that one (`files`, workflow 3). `-y` only skips the CLI's question.
- **Never stop, change or delete a program with `hoody_kit` true**: these are the computer's own Hoody programs, terminal, files and this daemon's tools depend on them, and a Bot's daemon tool refuses it (`kit_protected`).

### 4. Run a command once and read its output

**Never start a long job twice.** Look in the list below first whether it runs already, also when the answer to your start got lost.

```bash
QID=$(hoody --computer "$C" daemon ephemeralprograms start --name job --user user \
  --command 'sh -c "echo start; sleep 5; echo done"' -o json | jq -er .temporary_id) && echo "$QID" &&
for i in $(seq 60); do   # two minutes at most; for a longer job note the id and ask again later
  S=$(hoody --computer "$C" daemon ephemeralprograms status "$QID" -o json | jq -r .status)
  case "$S" in exited|stopped|fatal|failed) break;; esac; sleep 2
done
hoody --computer "$C" daemon ephemeralprograms status "$QID" -o json | jq '{status, last_run}'   # last_run.exit_code
hoody --computer "$C" daemon ephemeralprograms logs get "$QID" --type stdout --lines 200         # or --type stderr
```
Stop it early: `hoody --computer "$C" daemon ephemeralprograms stop "$QID"`. All that are listed: `hoody --computer "$C" daemon ephemeralprograms list`.

- It runs once, even when it fails (unless you set `autorestart`), until it ends or you stop it, also after your session ends; a restart of the computer or of the daemon ends it. To cap its time: `--ttl 600` (seconds; the stop comes up to 10 s late, and a program that ignores it is killed 10 s after that).
- **Read the exit code within 10 minutes of its end**: after that the id answers 404. The output stays on the computer: `/hoody/storage/hoody-daemon/logs/<temporary_id>/stdout.log` and `stderr.log`. For a long job let the command `echo` its result as well. **"Tell me when it is finished":** let the command send it, without any single quote inside: `--command 'sh -c "if python3 /home/user/job.py; then hoody --computer <computerId> notifications send --display-id 1 --summary job-ok; else hoody --computer <computerId> notifications send --display-id 1 --summary job-failed; exit 1; fi"'`. Put this computer's real id in: once somebody is signed in there, the command does not take its own computer by itself. Without the `exit 1` a failed job would end with exit code 0. Page `notifications` says how it reaches a phone.
- `wait` answers as soon as the command runs or has ended: for a longer command you still poll.

### 5. Find a program, its state and its logs

```bash
hoody --computer "$C" daemon programs list --hoody-kit false --include-status true   # the person's programs
ID=$(hoody --computer "$C" daemon programs list --name web -o json | jq -er '.programs[0].id')
hoody --computer "$C" daemon programs get "$ID"             # the whole definition, environment values included
hoody --computer "$C" daemon programs status "$ID" --include-stats
hoody --computer "$C" daemon programs logs get "$ID" --type stderr --lines 200
hoody --computer "$C" daemon programs logs stream "$ID" --type stderr   # follows that log until Ctrl-C; without --type: stdout
```

- One program answers with `status.status` (`running`, `starting`, `backoff`, `fatal`, `exited`, `stopped`, …), `pid` and `uptime` only while it runs, and the figures in `stats`. `pid` can be a Hoody process that started yours: before you signal your program itself, find it with `pgrep -a -P <pid>`. A port-range program answers with `instances`, `running_count` and `total_count`, or with one `instance` when you name the port.
- `backoff` or `fatal`: it ends right after its start. `exited`: it ended and is not restarted. The reason is in the stderr log. `status.last_run` (`exit_code`, `signal`, `ended_at`) tells how the last run ended, also when the program runs again after a crash.

### 6. A supervised program with a screen

Give it an unused `terminal_id` from 1 to 1600 (`--terminal-id 200` on create): it then runs on that terminal, and no sandbox is possible. **Attach once after each start**: until something attaches, only about 19 KB of output is kept, and a program that writes more stops there.

- Attach: `hoody --computer "$C" daemon programs terminal connect "$ID"` (Ctrl-] detaches and leaves the program running; `--read-only` only watches; `--name` when the name is only digits).
- Without a WebSocket: the snapshot, press, paste, write and wait calls of `terminal` on that id. Execute and session create answer `409 DAEMON_TERMINAL`.

## Quirks & gotchas

### Command and environment

- A `$NAME` in the command can be replaced by the daemon's own value before the command runs, also inside `sh -c '...'`. To be sure, write the value, or start the command with `sh -c '...'` and set the variable in the program's own environment. Without `sh -c` setting it there is not enough: the program can get the daemon's value or the bare text `$NAME`.
- A space followed by `;` or `#` is refused in the command, also inside quotes, and in environment values: write `a; b`. Only a note at the very end (` # note`) is allowed, and it is dropped. No line breaks in the command.
- `%` is passed as written (`date +%s` works); `%%` becomes one `%`; `%(name)s` is filled in: `%(ENV_X)s`, `%(program_name)s`, `%(group_name)s`, `%(host_node_name)s`, `%(process_num)s`, `%(numprocs)s`, `%(here)s`. Any other name is refused (`is expansion syntax`). For the literal text write `%%(name)s`.
- **The computer's own environment variables are not passed on, except those that the command names (`$KEY`, `${KEY}`, `%(ENV_KEY)s`): put a value the program needs into its own environment** (workflow 3 changes one variable). Only a program created, updated or quick-started with `--inject-computer-env` gets them all, with the values from the computer's last start: one set later arrives after the computer restarts, not after the program does.
- **Environment values are readable in clear** by everyone who can open this computer's daemon URL (`hoody daemon programs get`, `hoody daemon programs list`). Treat that URL as a secret.

### Ids and ports

- A quick-start is addressed by its whole `temporary_id`, e.g. `quick_1700000000000_1`; cut to `quick_1700000000000` it is a 404. The CLI also takes its exact name, unless that name itself starts with `quick_`.
- Nothing is appended for the port when the command already contains `--port` or `-p` with a port: keep fixed ports out of the command of a port-range program. At most 4096 ports; ranges of two programs must not overlap.
- A start with `--if-not-running` is the safe "make sure it runs": a running program is left alone and the answer says `already_running`, but a change that still waits for a restart (workflow 3) is applied and restarts it. Waiting lasts 30 s by default, as long as the CLI's own limit: give `--timeout 20`, as above.

### Logs

- Files on the computer, under `/hoody/storage/hoody-daemon/logs/`: `<name>/stdout.log` and `<name>/stderr.log`; for a port instance `<name>/stdout_18800.log`; for a quick-start `<temporary_id>/stdout.log`. The logs answer names the file as `log_file`.
- A log file of your own (`--stdout-logfile`, `--stderr-logfile`) must lie under that folder. For a port range end it in `.log`: each instance then gets its own file, else all write into one.
- A log file is rotated at 5 MB and 2 older ones are kept. Default logs older than 30 days can be deleted, those of quick-starts included: copy what must stay.

### Webhooks (Example 1)

- Calls are sent only if event delivery is switched on for this computer's daemon, and no request can switch it on. A saved block proves nothing: cause an event and see whether the call arrives before you promise it.
- A change must send the on/off switch and the full list of URLs, also when you switch it off (`missing field urls`); events, headers, timeout and retry keep their stored values when left out.
- URLs: 1 to 5, HTTPS, public, without user or password. Events: `STARTING`, `RUNNING`, `BACKOFF`, `STOPPING`, `STOPPED`, `EXITED`, `FATAL`, `UNKNOWN`, `all` or `*`, never `PROCESS_STATE_FATAL`. Redirects are not followed.

### Sandbox (registered programs only)

- Limits (memory alone: workflow 3): `hoody daemon programs update --help` lists every `--sandbox-…` switch, e.g. `--sandbox-process-max-pids 100`; `network.udp` below is `--sandbox-network-udp`, and so on. Not for a program that runs as root, has a `terminal_id`, or is a quick-start. With a sandbox, an environment value that holds `%`, a quote or a backslash is a 400.
- **A change replaces the whole sandbox**: what you do not send again is lifted. Read `hoody daemon programs sandbox get` first (`configured` is the stored block) and send every restriction to keep. The CLI refuses a change that leaves one out and lists the switches to add, but a list you send replaces the stored list without a warning: send all its entries; `--sandbox-replace` sends it anyway. `--sandbox null` removes the sandbox. The program is stopped by the change and started again if it ran; for a moment traffic can still meet the old rules (`firewall` is `draining`).
- **A saved sandbox is not proof that it is in force.** After a failed change the old process may still run unconfined. Firewall rules that someone else removed are not put back until the next start, enable or change. Read `hoody daemon programs sandbox get`: `problems` must be empty and `firewall` `ok`, or `none` when you set no incoming rules; `live` shows the rules in the kernel, `effective` is only computed.
- If the computer cannot enforce the policy, the program does not start at all. The reason is in its stderr log as `sandbox: <reason>`, or in the answer to the request.
- Files: it is confinement, not a private computer. The program still reads what its account may read. `filesystem.read_only_root` stops writes, not reads; `/tmp` and `/var/tmp` are shared unless `process.private_tmp` is on; `/run/user` is always empty; `filesystem.hidden` is no secrecy against someone who can rename the folder or its parents.
- The program loses the group `docker` and the other groups that control containers, so it cannot use Docker.
- `network.mode` `restricted` limits TCP **ports**, not destinations, and loopback counts too: it cannot allow one host and refuse another. It needs at least one port in `network.bind_ports` (default: the program's port range and ready port): for a program that listens on none, such as a bot, name a free port from 10000 up, but not 23333 (that one and low ones can be reserved for Hoody and are refused); without `network.connect_ports` no outgoing TCP is possible. `none` takes away all IP networking and accepts no ports. Unix sockets follow file permissions in every mode. A socket that listens without an explicit bind escapes the port limit and the incoming rules.
- `restricted` leaves UDP and ICMP open. `network.udp` `deny` closes them in every mode (`EACCES`), and also SCTP and io_uring (`ENOSYS`); a 32-bit program may then get no sockets at all. Names are then looked up over TCP: with `restricted`, add port 53 to `network.connect_ports`. musl programs need a TCP resolver setup of their own.
- Incoming rules (`network.ingress_allow_from`, `network.ingress_rate_limit`) need `network.bind_ports`, a port range or a ready port (`requires a listening set`). They filter new IPv4 TCP connections from outside to those ports, whichever program listens there. An empty list restricts nothing. Connections from the computer itself always pass, those from its gateway unless `network.ingress_allow_platform` is off; visitors through the public URL keep their own address and are filtered. Test from outside, through the public URL: a direct connection on the computer proves nothing.
- Limits under `process`: `max_memory` `16M` to `64G`; `max_pids` 4 to 65536, threads and 2 helpers included; `max_open_files` 8 to 1048576; `max_cpu` `1%` to `102400%` (`100%` is one CPU); `max_file_size` `1K` to `1024G` per file; `tmp_size` `1M` to `64G`, only with `private_tmp`. Units are capital `K`, `M`, `G`. There is no limit for the disk space in total.

## Common errors

| Error | Meaning | What to do |
|---|---|---|
| `Program with ID 7 is disabled` | It is switched off | `hoody daemon programs enable` first |
| `Port parameter required for port-range programs` | Start needs one port | Give a port of its range |
| `required to stop port-range program instances` | Stop needs one port or all | Example 3 |
| `Timeout waiting for program to start` | Not running, or its ready port does not accept yet | Read the status and the stderr log; a slow program may still come up |
| `program exited before accepting connections` | It ended before its ready port opened | Read the stderr log |
| `saved but NOT applied`, `configuration was NOT applied` | Stored, but the program may be down or on the old settings | Read the status, fix the cause, send the change again |
| `502` on start, stop or restart | The result is unknown | Read the status before you try again |
| `the log directory … could not be created` | A folder above it is not root's, or others can write to it | Use the default log files |
| `409 DAEMON_TERMINAL` | Execute or session create on a daemon program's terminal | Attach, or use snapshot and write (workflow 6) |
| `409 DAEMON_PROGRAM_NOT_RUNNING`, WebSocket close `4404` | The terminal's program is not running | Start it, then attach again |
| `403 forbidden` | Source IP Guard | Hoody Kit programs are reached through their URLs only |

## Related namespaces

- `exec` — request and response scripts.
- `cron` — schedules.
- `terminal` — interactive sessions.
- `proxyLogs` — who called your server.
- `display` — a virtual display for a graphical program.

## Examples

`ID` is the program of workflow 1.

### 1. Call a URL of yours when the program fails

```bash
hoody --computer "$C" daemon programs update "$ID" \
  --webhooks-enabled \
  --webhooks-urls https://hooks.example.com/daemon-events \
  --webhooks-events FATAL --webhooks-events BACKOFF \
  --webhooks-headers X-Source=hoody-daemon \
  --webhooks-timeout 10 --webhooks-retry 2
# off again: the switch and the URLs together
# hoody --computer "$C" daemon programs update "$ID" --no-webhooks-enabled --webhooks-urls https://hooks.example.com/daemon-events
```

### 2. Reset the program list to the defaults, with a copy first

**It stops every program and deletes every one that was added or changed,** with its environment, sandbox and webhooks. Hoody's own programs stop and start again too: open terminals and running work of the agent end, and running VMs can shut down and stay off, also with autostart. Show the person that list, say this and wait for the yes, also when they asked for a reset. It can take longer than the call waits: after a timeout do not send it again, it goes on by itself. Only the copy brings them back: `hoody daemon programs create` for each one you had added, `hoody daemon programs update` for one of Hoody's own that had been changed, only if the person wants that change back (the one exception to "Never stop, change or delete" in workflow 3). The copy holds the environment values: keep it private. A success answer does not mean that every default program started, and the plain list does not show it: read it with `--include-status true`.

```bash
B=/home/user/programs-backup-$(date +%s).json
(umask 077; hoody --computer "$C" daemon programs list -o json > "$B") && jq -e '.programs | length' "$B" && echo "copy in $B"
# The reset: only after the yes to that list, and when the line above printed the copy's name.
# hoody --computer "$C" daemon programs reset -y
```

### 3. One program on several ports, started on first request

Only when one definition must serve several ports. The daemon runs one instance per port and appends `--port=18800` to the command. `http.server` wants a bare number, so `sh -c` takes it out of the switch. Make the folder first, as in workflow 1; everything in it is open to whoever has the URL, unless you did workflow 2 for these ports.

```bash
RID=$(hoody --computer "$C" daemon programs create --name web-range --user user \
  --command 'sh -c "exec python3 -m http.server --directory /home/user/site ${1##*=}" sh' \
  --port-range-start 18800 --port-range-end 18802 --port-param=--port --lazy-load \
  -o json | jq -er .program.id) &&
hoody --computer "$C" daemon programs start "$RID" --port 18800      # or let the first request start it
hoody --computer "$C" daemon programs list --port 18800 --include-status true -o json | jq '.programs[].status'
hoody --computer "$C" daemon programs logs get "$RID" --port 18800 --type stderr --lines 200
```
Stop one port: `hoody --computer "$C" daemon programs stop "$RID" --port 18800`. Stop every port: `hoody --computer "$C" daemon programs stop "$RID" --all`.

- There is no "start all": start each port, or let the first request to its URL do it.
- Start on first request and start at boot cannot both be on.
- `Invalid port_param format`: it must be a switch name such as `--port` or `-p`, never empty.

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody daemon` (22) — Daemon and ephemeral programs

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody daemon ephemeralprograms list` | read | List all ephemeral programs | `daemon.ephemeralPrograms.list` | `hoody daemon ephemeralprograms list` |
| `hoody daemon ephemeralprograms logs get` | read | Get ephemeral program logs | `daemon.ephemeralPrograms.getLogs` | `hoody daemon ephemeralprograms logs get <id> --type stdout --lines 100` |
| `hoody daemon ephemeralprograms start` | write | Launch ephemeral CUSTOM program | `daemon.ephemeralPrograms.start` | `hoody daemon ephemeralprograms start --command 'python my_batch_job.py' --user worker --cwd /opt/app` |
| `hoody daemon ephemeralprograms status` | read | Get ephemeral program status | `daemon.ephemeralPrograms.getStatus` | `hoody daemon ephemeralprograms status quick_1731605123456_0` |
| `hoody daemon ephemeralprograms stop` | write | Stop ephemeral program | `daemon.ephemeralPrograms.stop` | `hoody daemon ephemeralprograms stop quick_1731605123456_0` |
| `hoody daemon health` | read | Service health check | `daemon.kit.getHealth` | `hoody daemon health` |
| `hoody daemon programs create` | write | Add a new CUSTOM program | `daemon.programs.create` | `hoody daemon programs create --id 100 --name my-app --description 'My Node.js application' --command 'node app.js' --user nodejs` |
| `hoody daemon programs delete` | destructive | Remove a program | `daemon.programs.delete` | `hoody daemon programs delete 100` |
| `hoody daemon programs disable` | write | Disable a program | `daemon.programs.disable` | `hoody daemon programs disable 100` |
| `hoody daemon programs enable` | write | Enable a program | `daemon.programs.enable` | `hoody daemon programs enable 100` |
| `hoody daemon programs get` | read | Get a specific program | `daemon.programs.get` | `hoody daemon programs get 100` |
| `hoody daemon programs list` | read | List all programs | `daemon.programs.list` | `hoody daemon programs list` |
| `hoody daemon programs logs get` | read | Get program logs | `daemon.programs.getLogs` | `hoody daemon programs logs get 100 --type stdout --lines 100` |
| `hoody daemon programs logs stream` | read | Follow a program's log live: replays the last --lines complete lines (found in the last 10 MiB of the file), then prints every new line. A reconnect resumes after the last line received (--offset); a log replaced by a longer file while disconnected is not detected | `daemon.programs.streamLogs` | `hoody daemon programs logs stream 100 --type stdout` |
| `hoody daemon programs reset` | destructive | Reset programs to default: deletes those you added or changed, and restarts Hoody's own | `daemon.programs.reset` | `hoody daemon programs reset` |
| `hoody daemon programs restart` | write | Restart a program or port instance | `daemon.programs.restart` | `hoody daemon programs restart 100 --wait` |
| `hoody daemon programs sandbox get` | read | Show a program's sandbox: the stored block, the policy revision, what it resolves to, and what the firewall is holding | `daemon.programs.getSandbox` | `hoody daemon programs sandbox get 100` |
| `hoody daemon programs start` | write | Start a program or port instance | `daemon.programs.start` | `hoody daemon programs start 100 --wait` |
| `hoody daemon programs status` | read | Get the status of every program (no id) | `daemon.programs.listStatuses` | `hoody daemon programs status` |
| `hoody daemon programs status` | read | Get the status of one program | `daemon.programs.getStatus` | `hoody daemon programs status <id>` |
| `hoody daemon programs stop` | write | Stop a program. --port is only for a program with a port range: on any other it is refused (a daemon service from before January 2, 2027 stops the whole program) | `daemon.programs.stop` | `hoody daemon programs stop 100` |
| `hoody daemon programs update` | write | Edit a program | `daemon.programs.update` | `hoody daemon programs update 100 --name my-app --description 'My Node.js application'` |

