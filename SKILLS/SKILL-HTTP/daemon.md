> _**HTTP skill · `daemon` namespace** · ~12,399 tokens · hoody-sdk v1.0.13_

# `daemon` — supervised programs: start, restart, logs

## Purpose

The default way to start a process that needs no interactive screen. It is supervised, its stdout and stderr are logged, and it keeps running after your session ends.

- **Registered program** (`POST /api/v1/daemon/programs/add`): stored in the program list, survives restarts of the computer, can start at boot, restart after a crash, or run one instance per port.
- **Quick-start** (`POST /api/v1/daemon/quick-start`): runs a command once, without adding it to the list. You get its exit code and output for 10 minutes after it ends.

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

→ See `SKILL-HTTP.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

These workflows are complete. "Quirks & gotchas" is only for sandbox rules, webhooks, own log files, and `%`, `;`, `#` or `$NAME` in a command.

**A webhook, a small JSON API or a script on a schedule needs no server of yours**: a script file in `exec` has an address at once, with the Hoody SDK, an AI and a database already there. Read "Common workflows" of `exec`.

### 1. Keep a program or web server running

**Who can open it:** anyone who has the port's URL, with no password, unless an access rule says otherwise. **A page or an app that people use:** first read `SKILL-HTTP.md § User-hosted services`, "An app that people use": how it works, how it looks, and the login for the owner's page before the first start. If somebody else gets this URL and it is not meant for everyone with the link, do workflow 2 first.

Serve only a folder that holds nothing but what visitors may see, never `~`, `/home/user`, `/` or a folder with keys or `.env` files. Otherwise make one with plain `mkdir /home/user/site`, copy the files in, and copy them again after each change. If `mkdir` says that the folder exists, take a new name in every line below.

**A repository, or an app with a server of its own:** get it with `git clone` into a new folder, install its dependencies and build it there, all as `user` in a terminal (`terminal`, workflow 1; create it with `"user":"user","cwd":"/home/user"`, else it can be root). Then put its own start command, with full paths, and its port in place of the ones below, and its folder as the working directory. Never serve the checkout itself with `http.server`: visitors could then read `.git` and `.env`.

The program gets the next free number. To choose it yourself, add `"id":420` to the body of the add: a number in use is refused.

```bash
KIT="https://${P}-${C}-daemon-1.${N}.computers.hoody.com"   # project id, computer id, server name
ID=$(curl -sS "$KIT/api/v1/daemon/programs/add" -H 'Content-Type: application/json' -d '{
  "name":"web","user":"user","boot":true,"directory":"/home/user/site","ready_port":3000,
  "command":"python3 -m http.server 3000 --directory /home/user/site"
}' | jq -r '.program.id // error(.error)') &&
curl -sS --fail-with-body -X POST "$KIT/api/v1/daemon/programs/$ID/start" \
  -H 'Content-Type: application/json' -d '{"if_not_running":true,"wait":true,"timeout":20}'
# check the address before you give it: look for a text that only this page has
URL="https://${P}-${C}-http-3000.${N}.computers.hoody.com"   # -https-8443 when the program itself serves TLS on 8443
curl -fsSL -o /tmp/check.html "$URL" && grep -F '<title of the page>' /tmp/check.html && echo "$URL"
# if it does not start or answer:
curl -sS "$KIT/api/v1/daemon/status/$ID?include_stats=true" | jq .
curl -sS "$KIT/api/v1/daemon/programs/$ID/logs?type=stderr&lines=200" | jq -r .logs
```

- **Leave `port_range` and `port_param` out** for an ordinary server: the port stands in the command. They are for example 3 only.

- `boot` starts the program at once and at every start of the computer. `ready_port` lets the waiting start succeed only when that port accepts connections: leave it out for a program without a port.
- **Which exit restarts it:** `autorestart` `unexpected` (default) restarts after an exit code other than 0 and after a signal (`kill`, a crash), not after exit code 0; `true` always; `false` never. After the stop call (workflow 3) it stays down. After several failures right at the start it stays `fatal`.
- **Write full paths.** The program gets no `HOME` or `USER`: `~` and `$HOME` are not the user's home. Set `HOME` in the environment if the program needs it. Without a working directory it starts in the user's home.
- **No shell reads the command.** Pipes, `&&` and redirects need `sh -c '...'`.
- `is already in use by ID 7`: the name is taken. If program 7 is yours, change it (workflow 3), else take another name. `Address already in use` in the stderr log: another program has the port, take another port.
- The URL needs no alias and no firewall change. Bind `0.0.0.0` (on default computers a loopback-only listener is reached too) and take a port that none of the computer's own Hoody programs uses. `running` means that the process is up, not that it answers.

### 2. Put a password on the port first

Access rules belong to the computer, not to the program: show first which other sites this closes, and wait for the yes. **From then on every `http` port of the computer up to 60000 asks for a password, and this one opens only the ports you list**: list all that these visitors need, e.g. `[3000,3001]`. Look first what else runs (`GET /api/v1/system/ports`). Must another site stay open to everybody? Before the block below, give an IP group with the range `0.0.0.0/0` access to that site's `http` port: the two `site-open-8080` calls in `api`, workflow 2, step a, after a look in the effective read that the name is free. List every such port: while that group stands, an `http` port that neither it nor a password group names answers 403 over IPv4, also when the password is gone again. That works for IPv4 visitors only; over IPv6 they get the login. Terminal, files and the agent stay open to whoever has their address, and the port's own link gives it away: to anyone but the owner give only a proxy alias or a `hoody.link` address of the port. The same group name would replace a group that is there: the block stops then, before it writes anything, so take another `site-<1-5 digits>-login` in every line: apart from `site-open-<1-10 digits>`, the effective read hides any other name that only the project uses. A group in that read that already opens the port, also through `*`, keeps opening it without the new password, and your own 401 does not show that: ask first who should keep access. Read rules only with the effective read, as below: the ordinary read and the answer of every change hold stored credentials, so never print those. Rules by address or token: `api`.

```bash
PERM="https://api.hoody.com/api/v1/computers/$C/proxy/permissions"; AUTH="Authorization: Bearer $TOKEN"
PW=$(openssl rand -hex 16); L="$HOME/site-3000.login"
V=$(curl -sS "$PERM/effective" -H "$AUTH" |
  jq -er '.data | if any(.groups[]; .name == "site-3000-login") then error("site-3000-login is in use") else .file_version end') &&
(umask 077; set -C; echo "guest:$PW" > "$L") &&      # the login goes into this file, which must be new
V=$(curl -sS -X PUT "$PERM/groups/site-3000-login/password" -H "$AUTH" -H "If-Match: file:v$V" -H 'Content-Type: application/json' \
  -d "{\"username\":\"guest\",\"password\":\"$PW\",\"salt\":\"$(openssl rand -hex 8)\"}" | jq -er .data.file_version) &&
curl -sS --fail-with-body -o /dev/null -X PUT "$PERM/permissions/site-3000-login" -H "$AUTH" -H "If-Match: file:v$V" \
  -H 'Content-Type: application/json' -d '{"program":"http","access":[3000]}' &&
echo "the login is in $L" || exit 1      # run this block as a script: it ends here when a step was refused
URL="https://${P}-${C}-http-3000.${N}.computers.hoody.com"   # the old rules can still count for up to 90 seconds: wait for the 401
for i in $(seq 45); do sleep 2; S=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$URL"); [ "$S" = 401 ] && break; done
[ "$S" = 401 ] || { echo "no 401 but $S: the password is not confirmed. Do not start or share the site; read the effective rules again" >&2; exit 1; }
echo "$S"
```

- **Start the program only after you saw the 401** (workflow 1; its address check then needs the login: `curl -K <(printf 'user = "%s"\n' "$(cat "$HOME/site-3000.login")") …`). Until then the port is open. The login goes into a private file, not into the chat: name the file.
- A program that serves TLS itself (`https-8443`) needs the same rule for `https`.
- `412`: the rules changed after you read them, and this call wrote nothing. Do not just send it again with the new version. Read the effective rules again, look at the group name and at who would now gain or lose access, and go on only if the change the person agreed to still fits. If the password call was refused, delete the login file that this run wrote and start again from the top. A file that was there before belongs to an older login: leave it, and take another file name. If only the last call was refused, the port is not protected yet, and the read does not show whether somebody has replaced the group's password since: start again from the top with a new unused group name and login file. Delete the half-made group only when the person knows of nobody else who made or changed it.

### 3. Restart, change, stop, remove

`KIT` and `ID`, the program's number, come from the first lines of workflow 5.

```bash
# restart: waits until the process runs again; done is "state":"completed" with "outcome":"restarted"
curl -sS --fail-with-body -X POST "$KIT/api/v1/daemon/programs/$ID/restart" -H 'Content-Type: application/json' -d '{"timeout":20}'
```
```bash
# change one variable: environment is replaced whole, so read it, add yours, send it back
curl -sS "$KIT/api/v1/daemon/programs/$ID" |
  jq 'if .success then {environment: ((.program.environment // {}) + {"LOG_LEVEL":"debug"})} else error(.error) end' |
  curl -sS "$KIT/api/v1/daemon/programs/edit/$ID" -H 'Content-Type: application/json' -d @- | jq -r '.program.id // error(.error)'
```
```bash
# change the command; every field you leave out keeps its stored value
curl -sS "$KIT/api/v1/daemon/programs/edit/$ID" -H 'Content-Type: application/json' \
  -d '{"command":"python3 -m http.server 3000 --bind 0.0.0.0 --directory /home/user/site"}' | jq -r '.program.id // error(.error)'
```

- **A change restarts the program by itself** when it starts at boot, has a port range or a sandbox (also when the change takes one of these away), or starts on first request (this kind at its next request). Any other program keeps the old settings until you restart it, with one exception: a new name stops it, if it is running, and starts it again under that name at once. When in doubt, restart it.
- **Another port:** change the command and the ready port in one change (`"command"` and `"ready_port":3001`), else a waiting start still asks the old port and times out. Access rules that name the old port (a password, workflow 2) do not cover the new one: set them for it first; a sandbox with `bind_ports` needs the new port too. Then do the start and the address check of workflow 1 with the new port. **Every address shared before still leads to the old port and stops working:** the old port's own link always belongs to that port (it opens whatever you serve there later), an alias or a `hoody.link` address until you point it at the new port (`GET https://api.hoody.com/api/v1/proxy/aliases`, then `PATCH …/proxy/aliases/{aliasId}` with `{"port":3001}`; an alias with `managed_by_domain` only through `POST /api/v1/domains/{domain}/point`; a `hoody.link` address: `api`, workflow 15). The change can take a little while to count. To stay reachable, start a second program on the new port first, move the addresses, and stop the old one when they show the new one from outside.
- `saved but NOT applied`, `configuration was NOT applied` or `it did not start again`: the change is stored, the program may be down. Read the status, fix the cause (port taken: a free one, or the old one), send the change again, then start it: a program that was down can stay down.
- Stop until the next start: `POST $KIT/api/v1/daemon/programs/$ID/stop` with the JSON body `{}`. A program that starts at boot comes back with the computer.
- Switch off and keep the definition: `POST $KIT/api/v1/daemon/programs/$ID/disable`; back on: `POST $KIT/api/v1/daemon/programs/$ID/enable`, then the start of workflow 1. A disabled program refuses to start.
- Start at boot, on or off: `{"boot":true}` or `{"boot":false}` to the edit address above.
- Limit its memory: `{"sandbox":{"process":{"max_memory":"512M"}}}` to the edit address above. It replaces the whole stored sandbox: read `GET $KIT/api/v1/daemon/programs/$ID/sandbox` first and send every restriction in `configured` again. Not for a program that runs as root or has a screen (workflow 6). More limits: "Sandbox" in Quirks.
- **"Take it offline", "pause", "turn off", "stop"** mean switch off, not delete, and at once: switch the public address off (`PATCH /api/v1/addresses/{id}` with `{"enabled":false}`; an alias: `PATCH /api/v1/proxy/aliases/{id}/state` with `{"enabled":false}`) and disable the program as above. The address, its name, the settings, the files, the data and a Bot stay. Say the words that switch it on again, and whether that has to wait (`api`, workflow 15: the number of changes).
- **"Fix it", "Update it", "Deploy it":** find the cause or read the release notes, make a copy to go back to, test beside the live version where you can, then change it. If the new version doesn't answer, go back by yourself and say so. The proof is the thing that failed, tried again. Would something break or have to stop? Keep the old version running beside the new one, and say so.
- **A big new part of something that is online** ends as a trial with a link: "Put it live" is the next wish. A small change ("We're closed on Sundays") is done at once; entries that are there stay, and you name those it touches. Going back to the last version of a site needs no yes when both versions stay.
- **"Delete my app"** means its program, its public address, its data and its schedules. Show them as a list, the data with its size and what exists nowhere else (commits that aren't on GitHub, drafts), ask about a Bot that was made for it, and wait for the yes. The computer, other programs and everything on GitHub or in a cloud storage stay. Afterwards show that it is gone.
- **Remove for good**, after the yes to that list: `POST $KIT/api/v1/daemon/programs/remove/$ID`. It stops the program and deletes its definition with environment, sandbox and webhooks; the log files stay, normally in `/hoody/storage/hoody-daemon/logs/<name>/`. Must they go too? Look that the folder is this program's, then delete only that one (`files`, workflow 3).
- **Never stop, change or delete a program with `hoody_kit` true**: these are the computer's own Hoody programs, terminal, files and this daemon's tools depend on them, and a Bot's daemon tool refuses it (`kit_protected`).

### 4. Run a command once and read its output

**Never start a long job twice.** Look in the list below first whether it runs already, also when the answer to your start got lost.

```bash
KIT="https://${P}-${C}-daemon-1.${N}.computers.hoody.com"
QID=$(curl -sS "$KIT/api/v1/daemon/quick-start" -H 'Content-Type: application/json' -d '{
  "name":"job","user":"user","command":"sh -c \"echo start; sleep 5; echo done\""
}' | jq -r 'if .success then .temporary_id else error(.error) end') && echo "$QID" &&
for i in $(seq 60); do   # two minutes at most; for a longer job note the id and ask again later
  S=$(curl -sS "$KIT/api/v1/daemon/quick-start/$QID/status" | jq -r .status)
  case "$S" in exited|stopped|fatal|failed) break;; esac; sleep 2
done
curl -sS "$KIT/api/v1/daemon/quick-start/$QID/status" | jq '{status, last_run}'                 # last_run.exit_code
curl -sS "$KIT/api/v1/daemon/quick-start/$QID/logs?type=stdout&lines=200" | jq -r .logs          # or type=stderr
```
Stop it early: `POST $KIT/api/v1/daemon/quick-start/$QID/stop`. All that are listed: `GET $KIT/api/v1/daemon/quick-start`.

**A job of minutes or hours** (build, training, backup): the same start, with `"directory":"/home/user/app"` for its folder. It needs no open connection, so ask once a minute and let a lost answer pass:

```bash
while :; do
  A=$(curl -sS --max-time 20 -w '\n%{http_code}' "$KIT/api/v1/daemon/quick-start/$QID/status"); CODE=${A##*$'\n'}
  case "$CODE" in
    200) S=$(jq -r .status <<<"${A%$'\n'*}"); case "$S" in exited|stopped|fatal|failed) break ;; esac ;;
    401|403) echo "not allowed"; break ;;
    404) echo "no result kept: more than 10 minutes ago it ended or a restart cut it off; read its log file"; break ;;
  esac; sleep 60
done      # ended without a message: status and logs as above
```

- It runs once, even when it fails (unless you set `autorestart`), until it ends or you stop it, also after your session ends; a restart of the computer or of the daemon ends it. To cap its time: `"ttl":600` (seconds; the stop comes up to 10 s late, and a program that ignores it is killed 10 s after that).
- **Read the exit code within 10 minutes of its end**: after that the id answers 404. The output stays on the computer: `/hoody/storage/hoody-daemon/logs/<temporary_id>/stdout.log` and `stderr.log`. For a long job let the command `echo` its result as well. **"Tell me when it is finished":** let the command send it, without any single quote inside: `"command":"sh -c \"if python3 /home/user/job.py; then hoody --computer <computerId> notifications send --display-id 1 --summary job-ok; else hoody --computer <computerId> notifications send --display-id 1 --summary job-failed; exit 1; fi\""`. Put this computer's real id in: once somebody is signed in there, the command does not take its own computer by itself. Without the `exit 1` a failed job would end with exit code 0. Page `notifications` says how it reaches a phone.
- `wait` answers as soon as the command runs or has ended: for a longer command you still poll.

### 5. Find a program, its state and its logs

```bash
KIT="https://${P}-${C}-daemon-1.${N}.computers.hoody.com"
curl -sS "$KIT/api/v1/daemon/programs?hoody_kit=false&include_status=true" | jq '.programs[]|{id,name,status}'   # the person's programs
ID=$(curl -sS "$KIT/api/v1/daemon/programs?name=web" | jq -er '.programs[0].id')
curl -sS "$KIT/api/v1/daemon/programs/$ID" | jq .program      # the whole definition, environment values included
curl -sS "$KIT/api/v1/daemon/status/$ID?include_stats=true" | jq .
curl -sS "$KIT/api/v1/daemon/programs/$ID/logs?type=stderr&lines=200" | jq -r .logs
```

- One program answers with `status.status` (`running`, `starting`, `backoff`, `fatal`, `exited`, `stopped`, …), `pid` and `uptime` only while it runs, and the figures in `stats`. `pid` can be a Hoody process that started yours: before you signal your program itself, find it with `pgrep -a -P <pid>`. A port-range program answers with `instances`, `running_count` and `total_count`, or with one `instance` when you name the port.
- `backoff` or `fatal`: it ends right after its start. `exited`: it ended and is not restarted. The reason is in the stderr log. `status.last_run` (`exit_code`, `signal`, `ended_at`) tells how the last run ended, also when the program runs again after a crash.

### 6. A supervised program with a screen

Give it an unused `terminal_id` from 1 to 1600 (`"terminal_id":200` in the add body): it then runs on that terminal, and no sandbox is possible. **Attach once after each start**: until something attaches, only about 19 KB of output is kept, and a program that writes more stops there.

- Attach: the WebSocket `wss://{projectId}-{computerId}-terminal-200.{server}.computers.hoody.com/api/v1/terminal/ws` with the `tty` subprotocol and no spawn parameters; send `{"columns":120,"rows":30}` first.
- Without a WebSocket: the snapshot, press, paste, write and wait calls of `terminal` on that id. Execute and session create answer `409 DAEMON_TERMINAL`.

## Quirks & gotchas

### Command and environment

- A `$NAME` in the command can be replaced by the daemon's own value before the command runs, also inside `sh -c '...'`. To be sure, write the value, or start the command with `sh -c '...'` and set the variable in the program's own environment. Without `sh -c` setting it there is not enough: the program can get the daemon's value or the bare text `$NAME`.
- A space followed by `;` or `#` is refused in the command, also inside quotes, and in environment values: write `a; b`. Only a note at the very end (` # note`) is allowed, and it is dropped. No line breaks in the command.
- `%` is passed as written (`date +%s` works); `%%` becomes one `%`; `%(name)s` is filled in: `%(ENV_X)s`, `%(program_name)s`, `%(group_name)s`, `%(host_node_name)s`, `%(process_num)s`, `%(numprocs)s`, `%(here)s`. Any other name is refused (`is expansion syntax`). For the literal text write `%%(name)s`.
- **The computer's own environment variables are not passed on, except those that the command names (`$KEY`, `${KEY}`, `%(ENV_KEY)s`): put a value the program needs into its own environment** (workflow 3 changes one variable). Only a program created, updated or quick-started with `"inject_computer_env":true` gets them all, with the values from the computer's last start: one set later arrives after the computer restarts, not after the program does.
- **Environment values are readable in clear** by everyone who can open this computer's daemon URL (`GET /api/v1/daemon/programs/{id}`, `GET /api/v1/daemon/programs`). Treat that URL as a secret.

### Ids and ports

- A registered program is addressed by its number, never by its name; anything else in the path is a 404.
- A quick-start is addressed by its whole `temporary_id`, e.g. `quick_1700000000000_1`; cut to `quick_1700000000000` it is a 404.
- Nothing is appended for the port when the command already contains `--port` or `-p` with a port: keep fixed ports out of the command of a port-range program. At most 4096 ports; ranges of two programs must not overlap.
- A start with `"if_not_running":true` is the safe "make sure it runs": a running program is left alone and the answer says `already_running`, but a change that still waits for a restart (workflow 3) is applied and restarts it. Waiting lasts 30 s by default.

### Logs

- Files on the computer, under `/hoody/storage/hoody-daemon/logs/`: `<name>/stdout.log` and `<name>/stderr.log`; for a port instance `<name>/stdout_18800.log`; for a quick-start `<temporary_id>/stdout.log`. The logs answer names the file as `log_file`.
- A log file of your own (`stdout_logfile`, `stderr_logfile`) must lie under that folder. For a port range end it in `.log`: each instance then gets its own file, else all write into one.
- A log file is rotated at 5 MB and 2 older ones are kept. Default logs older than 30 days can be deleted, those of quick-starts included: copy what must stay.

### Webhooks (Example 1)

- Calls are sent only if event delivery is switched on for this computer's daemon, and no request can switch it on. A saved block proves nothing: cause an event and see whether the call arrives before you promise it.
- A change must send the on/off switch and the full list of URLs, also when you switch it off (`missing field urls`); events, headers, timeout and retry keep their stored values when left out.
- URLs: 1 to 5, HTTPS, public, without user or password. Events: `STARTING`, `RUNNING`, `BACKOFF`, `STOPPING`, `STOPPED`, `EXITED`, `FATAL`, `UNKNOWN`, `all` or `*`, never `PROCESS_STATE_FATAL`. Redirects are not followed.

### Sandbox (registered programs only)

- Limits (memory alone: workflow 3): `{"sandbox":{"process":{"max_memory":"512M","max_pids":100}}}` to `POST $KIT/api/v1/daemon/programs/edit/$ID`. Not for a program that runs as root, has a `terminal_id`, or is a quick-start. With a sandbox, an environment value that holds `%`, a quote or a backslash is a 400.
- **A change replaces the whole sandbox**: what you do not send again is lifted. Read `GET /api/v1/daemon/programs/{id}/sandbox` first (`configured` is the stored block) and send every restriction to keep. `"sandbox":null` removes it. The program is stopped by the change and started again if it ran; for a moment traffic can still meet the old rules (`firewall` is `draining`).
- **A saved sandbox is not proof that it is in force.** After a failed change the old process may still run unconfined. Firewall rules that someone else removed are not put back until the next start, enable or change. Read `GET /api/v1/daemon/programs/{id}/sandbox`: `problems` must be empty and `firewall` `ok`, or `none` when you set no incoming rules; `live` shows the rules in the kernel, `effective` is only computed.
- If the computer cannot enforce the policy, the program does not start at all. The reason is in its stderr log as `sandbox: <reason>`, or in the answer to the request.
- Files: it is confinement, not a private computer. The program still reads what its account may read. `filesystem.read_only_root` stops writes, not reads; `/tmp` and `/var/tmp` are shared unless `process.private_tmp` is on; `/run/user` is always empty; `filesystem.hidden` is no secrecy against someone who can rename the folder or its parents.
- The program loses the group `docker` and the other groups that control containers, so it cannot use Docker. `"keep_docker_group":true` under `process` leaves it `docker`, and with it full control of the computer: the sandbox then protects nothing.
- `network.mode` `restricted` limits TCP **ports**, not destinations, and loopback counts too: it cannot allow one host and refuse another. It needs at least one port in `network.bind_ports` (default: the program's port range and ready port): for a program that listens on none, such as a bot, name a free port from 10000 up, but not 23333 (that one and low ones can be reserved for Hoody and are refused); without `network.connect_ports` no outgoing TCP is possible. `none` takes away all IP networking and accepts no ports. Unix sockets follow file permissions in every mode. A socket that listens without an explicit bind escapes the port limit and the incoming rules.
- `restricted` leaves UDP and ICMP open. `network.udp` `deny` closes them in every mode (`EACCES`), and also SCTP and io_uring (`ENOSYS`); a 32-bit program may then get no sockets at all. Names are then looked up over TCP: with `restricted`, add port 53 to `network.connect_ports`. musl programs need a TCP resolver setup of their own.
- Incoming rules (`network.ingress_allow_from`, `network.ingress_rate_limit`) need `network.bind_ports`, a port range or a ready port (`requires a listening set`). They filter new IPv4 TCP connections from outside to those ports, whichever program listens there. An empty list restricts nothing. Connections from the computer itself always pass, those from its gateway unless `network.ingress_allow_platform` is off; visitors through the public URL keep their own address and are filtered. Test from outside, through the public URL: a direct connection on the computer proves nothing.
- Limits under `process`: `max_memory` `16M` to `64G`; `max_pids` 4 to 65536, threads and 2 helpers included; `max_open_files` 8 to 1048576; `max_cpu` `1%` to `102400%` (`100%` is one CPU); `max_file_size` `1K` to `1024G` per file; `tmp_size` `1M` to `64G`, only with `private_tmp`. Units are capital `K`, `M`, `G`. There is no limit for the disk space in total.

## Common errors

| Error | Meaning | What to do |
|---|---|---|
| `Program with ID 7 is disabled` | It is switched off | `POST /api/v1/daemon/programs/{id}/enable` first |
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

- `400` on start, stop, restart, quick-start, add or edit without a JSON body, and on the first four also without `Content-Type: application/json`: nothing was done. For stop and start `{}` is enough. Bodies are limited to 1 MB.
- `400` on a query switch: only `true` or `false`, not `1` or `yes`.

## Related namespaces

- `exec` — request and response scripts.
- `cron` — schedules.
- `terminal` — interactive sessions.
- `proxyLogs` — who called your server.
- `display` — a virtual display for a graphical program.

## Examples

`ID` is the program of workflow 1, `KIT` is set as there.

### 1. Call a URL of yours when the program fails

```bash
curl -sS --fail-with-body -o /dev/null "$KIT/api/v1/daemon/programs/edit/$ID" -H 'Content-Type: application/json' -d '{
  "webhooks":{"enabled":true,"urls":["https://hooks.example.com/daemon-events"],
    "events":["FATAL","BACKOFF"],"headers":{"X-Source":"hoody-daemon"},"timeout":10,"retry":2}
}'
# off again: the switch and the URLs together
# -d '{"webhooks":{"enabled":false,"urls":["https://hooks.example.com/daemon-events"]}}'
```

### 2. Reset the program list to the defaults, with a copy first

**It stops every program and deletes every one that was added or changed,** with its environment, sandbox and webhooks. Hoody's own programs stop and start again too: open terminals and running work of the agent end, and running VMs can shut down and stay off, also with autostart. Show the person that list, say this and wait for the yes, also when they asked for a reset. It can take longer than the call waits: after a timeout do not send it again, it goes on by itself. Only the copy brings them back: `POST /api/v1/daemon/programs/add` for each one you had added, `POST /api/v1/daemon/programs/edit/{id}` for one of Hoody's own that had been changed, only if the person wants that change back (the one exception to "Never stop, change or delete" in workflow 3). The copy holds the environment values: keep it private. A success answer does not mean that every default program started, and the plain list does not show it: read it with `?include_status=true`.

```bash
B=/home/user/programs-backup-$(date +%s).json
(umask 077; curl -sSf "$KIT/api/v1/daemon/programs" > "$B") && jq -e '.programs | length' "$B" && echo "copy in $B"
# The reset: only after the yes to that list, and when the line above printed the copy's name.
# curl -sS -X POST "$KIT/api/v1/daemon/programs/reset"
```

### 3. One program on several ports, started on first request

Only when one definition must serve several ports. The daemon runs one instance per port and appends `--port=18800` to the command. `http.server` wants a bare number, so `sh -c` takes it out of the switch. Make the folder first, as in workflow 1; everything in it is open to whoever has the URL, unless you did workflow 2 for these ports.

```bash
KIT="https://${P}-${C}-daemon-1.${N}.computers.hoody.com"
RID=$(curl -sS "$KIT/api/v1/daemon/programs/add" -H 'Content-Type: application/json' -d '{
  "name":"web-range","user":"user",
  "command":"sh -c \"exec python3 -m http.server --directory /home/user/site ${1##*=}\" sh",
  "port_range":{"start":18800,"end":18802},"port_param":"--port","lazy_load":true
}' | jq -r '.program.id // error(.error)') &&
curl -sS --fail-with-body -X POST "$KIT/api/v1/daemon/programs/$RID/start" \
  -H 'Content-Type: application/json' -d '{"port":18800}'              # or let the first request start it
curl -sS "$KIT/api/v1/daemon/programs?port=18800&include_status=true" | jq '.programs[].status'
curl -sS "$KIT/api/v1/daemon/programs/$RID/logs?port=18800&type=stderr&lines=200" | jq -r .logs
```
Stop one port: `POST $KIT/api/v1/daemon/programs/$RID/stop` with `{"port":18800}`. Stop every port: the same with `{"all":true}`. Restart takes the same two bodies; `all` takes every running instance down together.

- There is no "start all": start each port, or let the first request to its URL do it.
- Start on first request and start at boot cannot both be on.
- `Invalid port_param format`: it must be a switch name such as `--port` or `-p`, never empty.

## Reference

### `ephemeralPrograms` (5) — Ephemeral programs - Create temporary programs that auto-cleanup when stopped or on reboot

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/daemon/quick-start/{id}/logs` | Get ephemeral program logs | `?type` `?lines` |
| `GET /api/v1/daemon/quick-start/{id}/status` | Get ephemeral program status |  |
| `GET /api/v1/daemon/quick-start` | List all ephemeral programs |  |
| `POST /api/v1/daemon/quick-start` | Launch ephemeral CUSTOM program | `body*:daemon_EphemeralProgramInput` |
| `POST /api/v1/daemon/quick-start/{id}/stop` | Stop ephemeral program |  |

**Param notes:**

- `type` — Log stream: stdout or stderr
- `lines` — Number of lines to return from the end of the file (default 100). A non-negative integer: `0` returns empty content, and the server clamps values above 10000 to 10000.

### `kit` (1) — Service health check endpoint - returns the standardized health response for monitoring and readiness probes

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/daemon/health` | Service health check |  |

### `programs` (19) — Program management endpoints - create, read, update, and delete daemon programs

| Method | Summary | Params |
|--------|---------|--------|
| `POST /api/v1/daemon/programs/add` | Add a new CUSTOM program | `body*:daemon_ProgramInput` |
| `POST /api/v1/daemon/programs/remove/{id}` | Remove a program |  |
| `POST /api/v1/daemon/programs/{id}/disable` | Disable a program |  |
| `POST /api/v1/daemon/programs/{id}/boot` | Choose whether a program starts with the computer | `body*` |
| `POST /api/v1/daemon/programs/{id}/enable` | Enable a program |  |
| `GET /api/v1/daemon/programs/{id}` | Get a specific program |  |
| `GET /api/v1/daemon/programs/{id}/logs` | Get program logs | `?type` `?lines` `?port` |
| `GET /api/v1/daemon/programs/overview` | Overview of every program and quick-start |  |
| `GET /api/v1/daemon/programs/{id}/restart` | Read a restart's receipt by its key | `?key*` |
| `GET /api/v1/daemon/programs/{id}/sandbox` | Get sandbox status for a program |  |
| `GET /api/v1/daemon/status/{id}` | Get specific program status | `?port` `?include_stats` |
| `GET /api/v1/daemon/programs` | List all programs | `?hoody_kit` `?lazy_load` `?enabled` `?boot` `?name` `?port` `?port_from` `?port_to` `?include_status` `?include_stats` |
| `GET /api/v1/daemon/status` | Get all program statuses |  |
| `POST /api/v1/daemon/programs/reset` | Reset programs to default |  |
| `POST /api/v1/daemon/programs/{id}/restart` | Restart a program or port instance | `H:Idempotency-Key` `body*` |
| `POST /api/v1/daemon/programs/{id}/start` | Start a program or port instance | `body*` |
| `POST /api/v1/daemon/programs/{id}/stop` | Stop a program or port instance | `body*` |
| `GET /api/v1/daemon/programs/{id}/logs/stream` | Follow program logs (SSE) | `?type` `?lines` `?port` `?offset` `H:Last-Event-ID` |
| `POST /api/v1/daemon/programs/edit/{id}` | Edit a program | `body*:daemon_ProgramUpdate` |

**Param notes:**

- `type` — Log stream: stdout or stderr
- `lines` — Number of lines to return from the end of the file (default 100). A non-negative integer: `0` returns empty content, and the server clamps values above 10000 to 10000. _(on `GET /api/v1/daemon/programs/{id}/logs`)_
- `port` — Port number (required for port-range programs) _(on `GET /api/v1/daemon/programs/{id}/logs`, `GET /api/v1/daemon/programs/{id}/logs/stream`)_
- `key` — The restart's Idempotency-Key.
- `port` — Filter to specific port instance (for port-range programs only) _(on `GET /api/v1/daemon/status/{id}`)_
- `include_stats` — Include resource stats (CPU, memory, process tree) for running programs. WHERE the stats land depends on the program: a standard program gets a top-level `stats`; a port-range program gets one `stats` per instance, on the instance itself (`instance.stats`, or `instances[].stats`), never at the top level. Each carries pid, started_at, cpu_percent, memory_rss_bytes, process_count and a per-process breakdown. _(on `GET /api/v1/daemon/status/{id}`)_
- `hoody_kit` — Filter by hoody_kit status. Use "true" for Hoody Kit programs only, "false" for user (non-kit) programs only.
- `lazy_load` — Filter by the lazy_load field. Use "true" for lazy-loaded programs only (started on-demand), "false" for programs whose lazy_load is false. This does not tell whether a program auto-starts: filter on `boot` for that.
- `enabled` — Filter by enabled status. Use "true" for enabled programs only, "false" for disabled programs only.
- `boot` — Filter by boot status. Use "true" for programs that auto-start on system boot, "false" for manual-start programs.
- `name` — Filter by exact program name (e.g. "hoody-agent"). Lazy mode: the proxy resolves the agent BY NAME because program ids are positional. Invalid names return 400.
- `port` — Filter programs by single port number. Returns the programs whose port_range includes this port; when no enabled one is among the programs that the other filters leave, also those without a port_range whose ready_port it is. Example: ?port=8042 returns programs with ranges containing 8042. _(on `GET /api/v1/daemon/programs`)_
- `port_from` — Filter by port range start (must be used with port_to). Returns programs whose port ranges overlap with the specified range. Uses overlap logic: program.start <= port_to AND program.end >= port_from.
- `port_to` — Filter by port range end (must be used with port_from). Returns programs whose port ranges overlap with the specified range. Multiple programs may be returned if their ranges overlap.
- `include_status` — Include runtime status for each program. When true, adds a "status" field to each program showing current running state, instances, and process details.
- `include_stats` — Include resource stats (CPU, memory, process tree) for each running program. Turns status on only when `include_status` is omitted: an explicit `include_status=false` suppresses both status and stats. Where the stats land depends on the program: a standard program gets a top-level `stats`; a port-range program gets one `stats` per running instance, on `status.instances[]`, never at the top level. Each carries pid, started_at, cpu_percent, memory_rss_bytes, process_count and a per-process breakdown. _(on `GET /api/v1/daemon/programs`)_
- `Idempotency-Key` — 1 to 255 printable ASCII characters. After the request passes validation the daemon holds the key, bound to this program and body, before it restarts anything. The same key with the same program and body answers the receipt as it stands (200) and never restarts again, while the program exists; the same key with another program or body is refused (422). Receipts are kept for 24 hours, until the daemon restarts. Without a key the restart still runs, but a retry cannot be told apart from a new restart.
- `lines` — Number of complete lines replayed from the end of the file before following (default 100). `0` replays nothing and only follows; values above 10000 are clamped to 10000. The replay is found in the last 10 MiB of the file. Ignored when resuming with `offset` or `Last-Event-ID`. _(on `GET /api/v1/daemon/programs/{id}/logs/stream`)_
- `offset` — Resume cursor: the `id` of the last `line` event received (a byte offset just past that line). Streaming restarts at the next line and no backlog is replayed. An offset beyond the end of the current file means it was truncated or replaced since: the stream sends a `reset` event and starts from the top of the file. The cursor is a byte position, not a file identity, so a file replaced by one at least as long is not detected across a reconnect. Takes precedence over `Last-Event-ID`.
- `Last-Event-ID` — Same cursor as `offset`, as sent automatically by an EventSource when it reconnects. Must be a non-negative integer.

**Body shapes:**

- `POST /api/v1/daemon/programs/{id}/boot` body — `{ boot*: bool }`
- `POST /api/v1/daemon/programs/{id}/restart` body — `{ port: int, all: bool, wait: bool=true, timeout: int=30 }` — Send `{}` for a standard program.
  - `port` — The instance to restart, for a port-range program. Refused for a standard program.
  - `all` — For a port-range program: restart every instance that is starting or running now, all at the same time. Give `port` or `all: true`, not both.
  - `wait` — Wait for each restarted process to be running before answering.
  - `timeout` — How long each start may wait to see its process running, in seconds: 1 to 300, default 30. For a new restart of an existing program, 0 or a value above 300 is refused with 400 `INVALID_REQUEST` (`timeout must be 1 to 300 seconds`).
- `POST /api/v1/daemon/programs/{id}/start` body — `{ port: int, wait: bool=false, timeout: int=30, if_not_running: bool=false }` — Port to start: required for a port-range program, refused for a standard program
  - `port` — Port number to start (required for port-range programs)
  - `wait` — Poll until the program is running (and, if it declares `ready_port`, until the program accepts the TCP connection the daemon opens to that port from inside the computer) before returning. With `if_not_running`, an already-running or shared result can come back without polling.
  - `timeout` — Readiness polling budget in seconds when `wait=true` (default 30). Not a total request deadline: configuration and the start itself come first.
  - `if_not_running` — Only start if not already running (idempotent mode). If true, checks if instance is running first. Returns already_running field in response. Use this when the same start may be requested more than once.
- `POST /api/v1/daemon/programs/{id}/stop` body — `{ port: int, all: bool }` — Optional parameters for port-range programs
  - `port` — Specific port to stop, only for a program with a port range
  - `all` — Stop all instances (for port-range programs)


### Body schemas

- `daemon_ProgramInput` — `{ id: int, name*: string, description: string, command*: string, user*: string, enabled: bool=true, boot: bool=false, delay_seconds: int=0, autorestart: "true" | "false" | "unexpected" | bool="unexpected", directory: string, priority: int=999, stdout_logfile: string, stderr_logfile: string, logs_enabled: bool=true, log_max_bytes: int=5242880, log_backups: int=2, environment: { [key: string]: string }, hoody_kit: bool=false, inject_computer_env: bool, boot_if_exists: string, port_range: { start*: int, end*: int }, port_param: string, lazy_load: bool=false, ready_port: int|null, stop_wait_seconds: int, display: string|null | int, terminal_id: int, terminal_shell: string|null, terminal_interactive: bool|null, webhooks: { enabled*: bool, urls*: string[], events: string | string[], headers: object, timeout: int, retry: int }|null, sandbox: daemon_SandboxConfig|null }`
- `daemon_ProgramUpdate` — `{ id: int|null, name: string|null, description: string|null, command: string|null, user: string|null, enabled: bool|null, boot: bool|null, delay_seconds: int|null, autorestart: "true" | "false" | "unexpected" | bool|null, directory: string|null, priority: int|null, stdout_logfile: string|null, stderr_logfile: string|null, logs_enabled: bool|null, log_max_bytes: int|null, log_backups: int|null, environment: { [key: string]: string }|null, hoody_kit: bool, inject_computer_env: bool|null, boot_if_exists: string, port_range: { start*: int, end*: int }|null, port_param: string|null, lazy_load: bool|null, ready_port: int|null, stop_wait_seconds: int, display: string|null | int, terminal_id: int|null, terminal_shell: string|null, terminal_interactive: bool|null, webhooks: { enabled*: bool, urls*: string[], events: string|null | string[], headers: object|null, timeout: int|null, retry: int|null }|null, sandbox: daemon_SandboxConfig|null }`
- `daemon_EphemeralProgramInput` — `{ command*: string, user*: string, name: string, autorestart: "true" | "false" | "unexpected" | bool="false", directory: string, environment: { [key: string]: string }, inject_computer_env: bool, priority: int=999, delay_seconds: int=0, stdout_logfile: string, stderr_logfile: string, logs_enabled: bool=true, log_max_bytes: int=5242880, log_backups: int=2, ttl: int, wait: bool=false, timeout: int=30, display: string|null | int, terminal_id: int, terminal_shell: string|null, terminal_interactive: bool|null }`
- `daemon_SandboxConfig` — `{ filesystem: daemon_SandboxFilesystem|null, network: daemon_SandboxNetwork|null, process: daemon_SandboxProcess|null }`
  - … Consequences that callers must expect: the reported pid belongs to the sandbox around the program, not to the program itself; a signal death is reported as exit code `128+n` rather than as a signal; and any edit that changes the RESOLVED policy replaces the loaded definition, stopping the …
- `daemon_SandboxFilesystem` — `{ read_only_root: bool|null=false, writable: string[]|null, hidden: string[]|null }`
  - … Independently of these fields, every sandboxed program sees an empty `/run/user` in place of the real one, so it cannot reach its account's per-user service manager or session bus; a sandboxed program whose `directory` is under `/run/user` is rejected with 400. Unknown keys are rejected with 400. …
  - `read_only_root` — Make the whole filesystem read-only for the program. … `/sys` is read-only for every sandboxed program regardless of this flag, so the program cannot raise its own resource limits.
  - `writable` — … Each must already exist and is canonicalized. `read_only_root` must be true: `writable` on its own is a 400, not a restriction. … `/hoody` and `/hoody/storage` are therefore refused because they contain the daemon's own tree; `/hoody/storage/apps/<name>` is accepted. At launch each path is canonicalized and its identity (device and inode) recorded, then checked again immediately before the sandbox starts; a path that changed identity, or is no longer a directory, is refused, and what is mounted writable is that approved directory itself. …
- `daemon_SandboxNetwork` — `{ mode: "full" | "restricted" | "none"|null="full", bind_ports: (int | string)[]|null, connect_ports: (int | string)[]|null, ingress_allow_from: string[]|null, ingress_allow_platform: bool|null=true, ingress_rate_limit: string|null, udp: "allow" | "deny"|null="allow" }`
  - Network confinement. … Unknown keys are rejected with 400. …
- `daemon_SandboxProcess` — `{ max_memory: string|null, max_pids: int|null, max_open_files: int|null, max_cpu: string|null, max_file_size: string|null, tmp_size: string|null, private_tmp: bool|null=false, keep_docker_group: bool|null=false }`
  - Process limits, applied three ways: `max_memory`, `max_pids` and `max_cpu` to the program and everything it starts, taken together (each is read back before the program runs; a limit that did not land refuses the launch); `max_open_files` and `max_file_size` per process, set just before the program starts; and `private_tmp` and `tmp_size` as the program's own temporary directories. … The program sees `/sys` read-only and cannot raise these limits. Unknown keys are rejected with 400. …
