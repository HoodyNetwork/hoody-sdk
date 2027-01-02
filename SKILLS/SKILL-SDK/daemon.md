> _**SDK skill · `daemon` namespace** · ~14,351 tokens · hoody-sdk v1.0.13_

# `daemon` — supervised programs: start, restart, logs

## Purpose

The default way to start a process that needs no interactive screen. It is supervised, its stdout and stderr are logged, and it keeps running after your session ends.

- **Registered program** (`programs.create`): stored in the program list, survives restarts of the computer, can start at boot, restart after a crash, or run one instance per port.
- **Quick-start** (`ephemeralPrograms.start`): runs a command once, without adding it to the list. You get its exit code and output for 10 minutes after it ends.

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

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

These workflows are complete. "Quirks & gotchas" is only for sandbox rules, webhooks, own log files, and `%`, `;`, `#` or `$NAME` in a command.

**A webhook, a small JSON API or a script on a schedule needs no server of yours**: a script file in `exec` has an address at once, with the Hoody SDK, an AI and a database already there. Read "Common workflows" of `exec`.

### 1. Keep a program or web server running

**Who can open it:** anyone who has the port's URL, with no password, unless an access rule says otherwise. **A page or an app that people use:** first read `SKILL-SDK.md § User-hosted services`, "An app that people use": how it works, how it looks, and the login for the owner's page before the first start. If somebody else gets this URL and it is not meant for everyone with the link, do workflow 2 first.

Serve only a folder that holds nothing but what visitors may see, never `~`, `/home/user`, `/` or a folder with keys or `.env` files. Otherwise make one with plain `mkdir /home/user/site`, copy the files in, and copy them again after each change. If `mkdir` says that the folder exists, take a new name in every line below.

**A repository, or an app with a server of its own:** get it with `git clone` into a new folder, install its dependencies and build it there, all as `user` in a terminal (`terminal`, workflow 1; create it with `user: 'user', cwd: '/home/user'`, else it can be root). Then put its own start command, with full paths, and its port in place of the ones below, and its folder as the working directory. Never serve the checkout itself with `http.server`: visitors could then read `.git` and `.env`.

The program gets the next free number. To choose it yourself, add `id: 420` to the create: a number in use is refused.

```typescript
// client = await hoody.withComputer(computerId), as in the basic skill
const made = await client.daemon.programs.create({
  name: 'web', user: 'user', boot: true, directory: '/home/user/site', ready_port: 3000,
  command: 'python3 -m http.server 3000 --directory /home/user/site',
});
const id = made.data!.program.id;
await client.daemon.programs.start(id, { if_not_running: true, wait: true, timeout: 20 });
// check the address before you give it: look for a text that only this page has
const computer = (await client.api.computers.get(computerId)).data!;
const url = client.embeds.http.content(computer, { port: 3000 });
const page = await fetch(url);
if (!page.ok || !(await page.text()).includes('<title of the page>')) throw new Error(`not this page: ${url}`);
// if it does not start or answer:
const st = await client.daemon.programs.getStatus(id, { include_stats: true });
const lg = await client.daemon.programs.getLogs(id, { type: 'stderr', lines: 200 });
```

- **Leave `port_range` and `port_param` out** for an ordinary server: the port stands in the command. They are for example 3 only.

- `boot` starts the program at once and at every start of the computer. `ready_port` lets the waiting start succeed only when that port accepts connections: leave it out for a program without a port.
- **Which exit restarts it:** `autorestart` `unexpected` (default) restarts after an exit code other than 0 and after a signal (`kill`, a crash), not after exit code 0; `true` always; `false` never. After the stop call (workflow 3) it stays down. After several failures right at the start it stays `fatal`.
- **Write full paths.** The program gets no `HOME` or `USER`: `~` and `$HOME` are not the user's home. Set `HOME` in the environment if the program needs it. Without a working directory it starts in the user's home.
- **No shell reads the command.** Pipes, `&&` and redirects need `sh -c '...'`.
- `is already in use by ID 7`: the name is taken. If program 7 is yours, change it (workflow 3), else take another name. `Address already in use` in the stderr log: another program has the port, take another port.
- The URL needs no alias and no firewall change. Bind `0.0.0.0` (on default computers a loopback-only listener is reached too) and take a port that none of the computer's own Hoody programs uses. `running` means that the process is up, not that it answers.

### 2. Put a password on the port first

Access rules belong to the computer, not to the program: show first which other sites this closes, and wait for the yes. **From then on every `http` port of the computer up to 60000 asks for a password, and this one opens only the ports you list**: list all that these visitors need, e.g. `[3000,3001]`. Look first what else runs (`client.terminal.system.listPorts`). Must another site stay open to everybody? Before the block below, give an IP group with the range `0.0.0.0/0` access to that site's `http` port: the two `site-open-8080` calls in `api`, workflow 2, step a, after a look in the effective read that the name is free. List every such port: while that group stands, an `http` port that neither it nor a password group names answers 403 over IPv4, also when the password is gone again. That works for IPv4 visitors only; over IPv6 they get the login. Terminal, files and the agent stay open to whoever has their address, and the port's own link gives it away: to anyone but the owner give only a proxy alias or a `hoody.link` address of the port. The same group name would replace a group that is there: the block stops then, before it writes anything, so take another `site-<1-5 digits>-login` in every line: apart from `site-open-<1-10 digits>`, the effective read hides any other name that only the project uses. A group in that read that already opens the port, also through `*`, keeps opening it without the new password, and your own 401 does not show that: ask first who should keep access. Read rules only with the effective read, as below: the ordinary read and the answer of every change hold stored credentials, so never print those. Rules by address or token: `api`.

```typescript
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
const password = randomBytes(16).toString('hex');
const proxy = client.api.computers.proxy;
const rules = (await proxy.getEffectivePermissions(computerId)).data!;
if (rules.groups.some((x) => x.name === 'site-3000-login')) throw new Error('site-3000-login is in use');
await writeFile(`${homedir()}/site-3000.login`, `guest:${password}\n`, { mode: 0o600, flag: 'wx' });      // the login goes into this file, which must be new
const g = await proxy.setPasswordGroup(computerId, 'site-3000-login',
  { username: 'guest', password, salt: randomBytes(8).toString('hex') }, { ifMatch: `file:v${rules.file_version}` });
await proxy.setGroupPermission(computerId, 'site-3000-login',
  { program: 'http', access: [3000] }, { ifMatch: `file:v${g.data!.file_version}` });
// the old rules can still count for up to 90 seconds: wait for the 401
const site = client.embeds.http.content((await client.api.computers.get(computerId)).data!, { port: 3000 });
let status = 0;
for (let i = 0; i < 45 && status !== 401; i++) {
  await new Promise((done) => setTimeout(done, 2000));
  status = await fetch(site, { redirect: 'manual', signal: AbortSignal.timeout(10_000) }).then((r) => r.status, () => 0);
}
if (status !== 401) throw new Error(`no 401 but ${status}: the password is not confirmed. Do not start or share the site; read the effective rules again`);
```

- **Start the program only after you saw the 401** (workflow 1; its address check then needs the login). Until then the port is open. The login goes into a private file, not into the chat: name the file.
- A program that serves TLS itself (`https-8443`) needs the same rule for `https`.
- `412`: the rules changed after you read them, and this call wrote nothing. Do not just send it again with the new version. Read the effective rules again, look at the group name and at who would now gain or lose access, and go on only if the change the person agreed to still fits. If the password call was refused, delete the login file that this run wrote and start again from the top. A file that was there before belongs to an older login: leave it, and take another file name. If only the last call was refused, the port is not protected yet, and the read does not show whether somebody has replaced the group's password since: start again from the top with a new unused group name and login file. Delete the half-made group only when the person knows of nobody else who made or changed it.

### 3. Restart, change, stop, remove

`id` is the program's number (workflow 5 finds it).

```typescript
// restart: waits until the process runs again; done is state 'completed' with outcome 'restarted'
await client.daemon.programs.restart(id, { timeout: 20 });

// change one variable: environment is replaced whole, so read it, add yours, send it back
const { program } = (await client.daemon.programs.get(id)).data!;
await client.daemon.programs.update(id, { environment: { ...program.environment, LOG_LEVEL: 'debug' } });

// change the command; every field you leave out keeps its stored value
await client.daemon.programs.update(id, { command: 'python3 -m http.server 3000 --bind 0.0.0.0 --directory /home/user/site' });
```

- **A change restarts the program by itself** when it starts at boot, has a port range or a sandbox (also when the change takes one of these away), or starts on first request (this kind at its next request). Any other program keeps the old settings until you restart it, with one exception: a new name stops it, if it is running, and starts it again under that name at once. When in doubt, restart it.
- **Another port:** change the command and the ready port in one change (`command` and `ready_port: 3001`), else a waiting start still asks the old port and times out. Access rules that name the old port (a password, workflow 2) do not cover the new one: set them for it first; a sandbox with `bind_ports` needs the new port too. Then do the start and the address check of workflow 1 with the new port. **Every address shared before still leads to the old port and stops working:** the old port's own link always belongs to that port (it opens whatever you serve there later), an alias or a `hoody.link` address until you point it at the new port (`client.api.proxy.aliases.list()`, then `client.api.proxy.aliases.update(aliasId, { port: 3001 })`; an alias with `managed_by_domain` only through `client.api.domains.point`; a `hoody.link` address: `api`, workflow 15). The change can take a little while to count. To stay reachable, start a second program on the new port first, move the addresses, and stop the old one when they show the new one from outside.
- `saved but NOT applied`, `configuration was NOT applied` or `it did not start again`: the change is stored, the program may be down. Read the status, fix the cause (port taken: a free one, or the old one), send the change again, then start it: a program that was down can stay down.
- Stop until the next start: `client.daemon.programs.stop(id, {})`. A program that starts at boot comes back with the computer.
- Switch off and keep the definition: `client.daemon.programs.disable(id)`; back on: `client.daemon.programs.enable(id)`, then `client.daemon.programs.start(id, { if_not_running: true })`. A disabled program refuses to start.
- Start at boot, on or off: `client.daemon.programs.update(id, { boot: true })` or `false`.
- Limit its memory: `client.daemon.programs.update(id, { sandbox: { process: { max_memory: '512M' } } })`. It replaces the whole stored sandbox: read `client.daemon.programs.getSandbox(id)` first and send every restriction in `configured` again. Not for a program that runs as root or has a screen (workflow 6). More limits: "Sandbox" in Quirks.
- **"Take it offline", "pause", "turn off", "stop"** mean switch off, not delete, and at once: switch the public address off (`client.api.addresses.disable`; an alias: `client.api.proxy.aliases.disable`) and disable the program as above. The address, its name, the settings, the files, the data and a Bot stay. Say the words that switch it on again, and whether that has to wait (`api`, workflow 15: the number of changes).
- **"Fix it", "Update it", "Deploy it":** find the cause or read the release notes, make a copy to go back to, test beside the live version where you can, then change it. If the new version doesn't answer, go back by yourself and say so. The proof is the thing that failed, tried again. Would something break or have to stop? Keep the old version running beside the new one, and say so.
- **A big new part of something that is online** ends as a trial with a link: "Put it live" is the next wish. A small change ("We're closed on Sundays") is done at once; entries that are there stay, and you name those it touches. Going back to the last version of a site needs no yes when both versions stay.
- **"Delete my app"** means its program, its public address, its data and its schedules. Show them as a list, the data with its size and what exists nowhere else (commits that aren't on GitHub, drafts), ask about a Bot that was made for it, and wait for the yes. The computer, other programs and everything on GitHub or in a cloud storage stay. Afterwards show that it is gone.
- **Remove for good**, after the yes to that list: `client.daemon.programs.delete(id)`. It stops the program and deletes its definition with environment, sandbox and webhooks; the log files stay, normally in `/hoody/storage/hoody-daemon/logs/<name>/`. Must they go too? Look that the folder is this program's, then delete only that one (`files`, workflow 3).
- **Never stop, change or delete a program with `hoody_kit` true**: these are the computer's own Hoody programs, terminal, files and this daemon's tools depend on them, and a Bot's daemon tool refuses it (`kit_protected`).

### 4. Run a command once and read its output

**Never start a long job twice.** Look in the list below first whether it runs already, also when the answer to your start got lost.

```typescript
const q = await client.daemon.ephemeralPrograms.start({
  name: 'job', user: 'user', command: 'sh -c "echo start; sleep 5; echo done"',
});
const qid = q.data!.temporary_id;
if (!qid) throw new Error(q.data!.error ?? 'no temporary_id');
let run = (await client.daemon.ephemeralPrograms.getStatus(qid)).data!;
// two minutes at most; for a longer job note the id and ask again later
for (let i = 0; i < 60 && !['exited', 'stopped', 'fatal', 'failed'].includes(run.status ?? ''); i++) {
  await new Promise((r) => setTimeout(r, 2000));
  run = (await client.daemon.ephemeralPrograms.getStatus(qid)).data!;
}
const out = (await client.daemon.ephemeralPrograms.getLogs(qid, { type: 'stdout', lines: 200 })).data!.logs;
console.log(run.status, run.last_run?.exit_code, out);
```
Stop it early: `client.daemon.ephemeralPrograms.stop(qid)`. All that are listed: `client.daemon.ephemeralPrograms.list()`, in `data.ephemeral_programs`.

**A job of minutes or hours** (build, training, backup): the same start, with `directory: '/home/user/app'` for its folder. It needs no open connection, so ask once a minute and let a lost answer pass:

```typescript
for (;;) {
  try {
    run = (await client.daemon.ephemeralPrograms.getStatus(qid)).data!;
    if (['exited', 'stopped', 'fatal', 'failed'].includes(run.status ?? '')) break;
  } catch (err) {      // isApiError comes from 'hoody-sdk'
    // 404: more than 10 minutes ago it ended or a restart cut it off: read its log file
    if (!isApiError(err) || [401, 403, 404].includes(err.status)) throw err;
  }
  await new Promise((r) => setTimeout(r, 60_000));
}      // then exit code and logs as above
```

- It runs once, even when it fails (unless you set `autorestart`), until it ends or you stop it, also after your session ends; a restart of the computer or of the daemon ends it. To cap its time: `ttl: 600` (seconds; the stop comes up to 10 s late, and a program that ignores it is killed 10 s after that).
- **Read the exit code within 10 minutes of its end**: after that the id answers 404. The output stays on the computer: `/hoody/storage/hoody-daemon/logs/<temporary_id>/stdout.log` and `stderr.log`. For a long job let the command `echo` its result as well. **"Tell me when it is finished":** let the command send it, without any single quote inside: `command: 'sh -c "if python3 /home/user/job.py; then hoody --computer <computerId> notifications send --display-id 1 --summary job-ok; else hoody --computer <computerId> notifications send --display-id 1 --summary job-failed; exit 1; fi"'`. Put this computer's real id in: once somebody is signed in there, the command does not take its own computer by itself. Without the `exit 1` a failed job would end with exit code 0. Page `notifications` says how it reaches a phone.
- `wait` answers as soon as the command runs or has ended: for a longer command you still poll.

### 5. Find a program, its state and its logs

```typescript
const own = (await client.daemon.programs.list({ hoody_kit: false, include_status: true })).data!.programs;   // the person's programs
const found = (await client.daemon.programs.list({ name: 'web' })).data!.programs[0];
if (!found) throw new Error('no program named web');
const def = (await client.daemon.programs.get(found.id)).data!.program;   // the whole definition, environment values included
const state = await client.daemon.programs.getStatus(found.id, { include_stats: true });
const err = (await client.daemon.programs.getLogs(found.id, { type: 'stderr', lines: 200 })).data!.logs;
for await (const e of await client.daemon.programs.streamLogs(found.id, { type: 'stderr', lines: 50 })) console.log(e);   // follows that log live
```

- One program answers with `status.status` (`running`, `starting`, `backoff`, `fatal`, `exited`, `stopped`, …), `pid` and `uptime` only while it runs, and the figures in `stats`. `pid` can be a Hoody process that started yours: before you signal your program itself, find it with `pgrep -a -P <pid>`. A port-range program answers with `instances`, `running_count` and `total_count`, or with one `instance` when you name the port.
- `backoff` or `fatal`: it ends right after its start. `exited`: it ended and is not restarted. The reason is in the stderr log. `status.last_run` (`exit_code`, `signal`, `ended_at`) tells how the last run ended, also when the program runs again after a crash.

### 6. A supervised program with a screen

Give it an unused `terminal_id` from 1 to 1600 (`terminal_id: 200` in `programs.create`): it then runs on that terminal, and no sandbox is possible. **Attach once after each start**: until something attaches, only about 19 KB of output is kept, and a program that writes more stops there.

- Attach: `const { terminalId, ws } = await client.daemon.programs.connectTerminal(id)`; `ws.sendInput('ls\n')` types, `ws.disconnect()` leaves the program running.
- Without a WebSocket: the snapshot, press, paste, write and wait calls of `terminal` on that id. Execute and session create answer `409 DAEMON_TERMINAL`.

## Quirks & gotchas

### Command and environment

- A `$NAME` in the command can be replaced by the daemon's own value before the command runs, also inside `sh -c '...'`. To be sure, write the value, or start the command with `sh -c '...'` and set the variable in the program's own environment. Without `sh -c` setting it there is not enough: the program can get the daemon's value or the bare text `$NAME`.
- A space followed by `;` or `#` is refused in the command, also inside quotes, and in environment values: write `a; b`. Only a note at the very end (` # note`) is allowed, and it is dropped. No line breaks in the command.
- `%` is passed as written (`date +%s` works); `%%` becomes one `%`; `%(name)s` is filled in: `%(ENV_X)s`, `%(program_name)s`, `%(group_name)s`, `%(host_node_name)s`, `%(process_num)s`, `%(numprocs)s`, `%(here)s`. Any other name is refused (`is expansion syntax`). For the literal text write `%%(name)s`.
- **The computer's own environment variables are not passed on, except those that the command names (`$KEY`, `${KEY}`, `%(ENV_KEY)s`): put a value the program needs into its own environment** (workflow 3 changes one variable). Only a program created, updated or quick-started with `inject_computer_env: true` gets them all, with the values from the computer's last start: one set later arrives after the computer restarts, not after the program does.
- **Environment values are readable in clear** by everyone who can open this computer's daemon URL (`programs.get`, `programs.list`). Treat that URL as a secret.

### Ids and ports

- A registered program is addressed by its number, never by its name. Only `programs.connectTerminal` and `programs.getTerminalId` also take `{ name: 'web' }`.
- A quick-start is addressed by its whole `temporary_id`, e.g. `quick_1700000000000_1`; cut to `quick_1700000000000` it is a 404.
- Nothing is appended for the port when the command already contains `--port` or `-p` with a port: keep fixed ports out of the command of a port-range program. At most 4096 ports; ranges of two programs must not overlap.
- A start with `if_not_running: true` is the safe "make sure it runs": a running program is left alone and the answer says `already_running`, but a change that still waits for a restart (workflow 3) is applied and restarts it. Waiting lasts 30 s by default, as long as the client's own limit: give `timeout: 20`, as above.

### Logs

- Files on the computer, under `/hoody/storage/hoody-daemon/logs/`: `<name>/stdout.log` and `<name>/stderr.log`; for a port instance `<name>/stdout_18800.log`; for a quick-start `<temporary_id>/stdout.log`. The logs answer names the file as `log_file`.
- A log file of your own (`stdout_logfile`, `stderr_logfile`) must lie under that folder. For a port range end it in `.log`: each instance then gets its own file, else all write into one.
- A log file is rotated at 5 MB and 2 older ones are kept. Default logs older than 30 days can be deleted, those of quick-starts included: copy what must stay.

### Webhooks (Example 1)

- Calls are sent only if event delivery is switched on for this computer's daemon, and no request can switch it on. A saved block proves nothing: cause an event and see whether the call arrives before you promise it.
- A change must send the on/off switch and the full list of URLs, also when you switch it off (`missing field urls`); events, headers, timeout and retry keep their stored values when left out.
- URLs: 1 to 5, HTTPS, public, without user or password. Events: `STARTING`, `RUNNING`, `BACKOFF`, `STOPPING`, `STOPPED`, `EXITED`, `FATAL`, `UNKNOWN`, `all` or `*`, never `PROCESS_STATE_FATAL`. Redirects are not followed.

### Sandbox (registered programs only)

- Limits (memory alone: workflow 3): `client.daemon.programs.update(id, { sandbox: { process: { max_memory: '512M', max_pids: 100 } } })`. Not for a program that runs as root, has a `terminal_id`, or is a quick-start. With a sandbox, an environment value that holds `%`, a quote or a backslash is a 400.
- **A change replaces the whole sandbox**: what you do not send again is lifted. Read `programs.getSandbox` first (`configured` is the stored block) and send every restriction to keep. `sandbox: null` removes it. The program is stopped by the change and started again if it ran; for a moment traffic can still meet the old rules (`firewall` is `draining`).
- **A saved sandbox is not proof that it is in force.** After a failed change the old process may still run unconfined. Firewall rules that someone else removed are not put back until the next start, enable or change. Read `programs.getSandbox`: `problems` must be empty and `firewall` `ok`, or `none` when you set no incoming rules; `live` shows the rules in the kernel, `effective` is only computed.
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
| `Program with ID 7 is disabled` | It is switched off | `programs.enable` first |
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

```typescript
await client.daemon.programs.update(id, {
  webhooks: {
    enabled: true,
    urls: ['https://hooks.example.com/daemon-events'],
    events: ['FATAL', 'BACKOFF'],
    headers: { 'X-Source': 'hoody-daemon' },
    timeout: 10, retry: 2,
  },
});
// off again: { webhooks: { enabled: false, urls: ['https://hooks.example.com/daemon-events'] } }
```

### 2. Reset the program list to the defaults, with a copy first

**It stops every program and deletes every one that was added or changed,** with its environment, sandbox and webhooks. Hoody's own programs stop and start again too: open terminals and running work of the agent end, and running VMs can shut down and stay off, also with autostart. Show the person that list, say this and wait for the yes, also when they asked for a reset. It can take longer than the call waits: after a timeout do not send it again, it goes on by itself. Only the copy brings them back: `programs.create` for each one you had added, `programs.update` for one of Hoody's own that had been changed, only if the person wants that change back (the one exception to "Never stop, change or delete" in workflow 3). The copy holds the environment values: keep it private. A success answer does not mean that every default program started, and the plain list does not show it: read it with `include_status: true`.

```typescript
import { writeFile } from 'node:fs/promises';

const backup = (await client.daemon.programs.list()).data!;
await writeFile(`programs-backup-${Date.now()}.json`, JSON.stringify(backup), { mode: 0o600, flag: 'wx' });
// The reset: only after the yes to that list, and when the copy above was written.
// await client.daemon.programs.reset();
```

### 3. One program on several ports, started on first request

Only when one definition must serve several ports. The daemon runs one instance per port and appends `--port=18800` to the command. `http.server` wants a bare number, so `sh -c` takes it out of the switch. Make the folder first, as in workflow 1; everything in it is open to whoever has the URL, unless you did workflow 2 for these ports.

```typescript
const range = await client.daemon.programs.create({
  name: 'web-range', user: 'user',
  command: 'sh -c "exec python3 -m http.server --directory /home/user/site ${1##*=}" sh',
  port_range: { start: 18800, end: 18802 }, port_param: '--port', lazy_load: true,
});
const rid = range.data!.program.id;
await client.daemon.programs.start(rid, { port: 18800 });   // or let the first request start it
const listed = await client.daemon.programs.list({ port: 18800, include_status: true });
const log = await client.daemon.programs.getLogs(rid, { port: 18800, type: 'stderr', lines: 200 });
```
Stop one port: `client.daemon.programs.stop(rid, { port: 18800 })`. Stop every port: `client.daemon.programs.stop(rid, { all: true })`. `programs.restart` takes the same two; `all` takes every running instance down together.

- There is no "start all": start each port, or let the first request to its URL do it.
- Start on first request and start at boot cannot both be on.
- `Invalid port_param format`: it must be a switch name such as `--port` or `-p`, never empty.

## Reference

**Accessor:** `client.daemon`  |  **Import:** `import * as daemon from 'hoody-sdk/daemon'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.daemon.ephemeralPrograms.getLogs()` returns `Promise<DaemonEphemeralProgramsGetLogsResponse>`.

**Services** (the ones the notes and examples above call most come first):

- `client.daemon.programs`: create, delete, disable, disableBoot, enable, enableBoot, get, getLogs, getOverview, getRestartReceipt, getSandbox, getStatus, list, listStatuses, reset, restart, start, stop, streamLogs, update, getTerminalId, connectTerminal
- `client.daemon.ephemeralPrograms`: getLogs, getStatus, list, start, stop
- `client.daemon.kit`: getHealth

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

### `client.daemon.programs` (22) — Long-running daemon programs (CRUD + lifecycle)

**Shared parameters of `client.daemon.programs`:**

| Parameter | In | Description |
|---|---|---|
| `id` | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |

#### `create` — Add a new CUSTOM program

```typescript
client.daemon.programs.create(data: DaemonProgramsCreateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `ProgramInput` under Body schemas. |

**HTTP:** `POST /api/v1/daemon/programs/add`
**CLI:** `hoody daemon programs create --name <name> --command <command> --user <user>`

---

#### `delete` — Remove a program

```typescript
client.daemon.programs.delete(id: number)
```

**HTTP:** `POST /api/v1/daemon/programs/remove/{id}`
**CLI:** `hoody daemon programs delete <id>`

---

#### `disable` — Disable a program

```typescript
client.daemon.programs.disable(id: number)
```

**HTTP:** `POST /api/v1/daemon/programs/{id}/disable`
**CLI:** `hoody daemon programs disable <id>`

---

#### `disableBoot` — Choose whether a program starts with the computer

```typescript
client.daemon.programs.disableBoot(id: number, data?: Omit<DaemonProgramsDisableBootRequest, "boot">, options?: object)
```

**Fixed by the method:** the method sets `boot: false`; do not pass `boot`.

**HTTP:** `POST /api/v1/daemon/programs/{id}/boot`

---

#### `enable` — Enable a program

```typescript
client.daemon.programs.enable(id: number)
```

**HTTP:** `POST /api/v1/daemon/programs/{id}/enable`
**CLI:** `hoody daemon programs enable <id>`

---

#### `enableBoot` — Choose whether a program starts with the computer

```typescript
client.daemon.programs.enableBoot(id: number, data?: Omit<DaemonProgramsEnableBootRequest, "boot">, options?: object)
```

**Fixed by the method:** the method sets `boot: true`; do not pass `boot`.

**HTTP:** `POST /api/v1/daemon/programs/{id}/boot`

---

#### `get` — Get a specific program

```typescript
client.daemon.programs.get(id: number)
```

**HTTP:** `GET /api/v1/daemon/programs/{id}`
**CLI:** `hoody daemon programs get <id>`

---

#### `getLogs` — Get program logs

```typescript
client.daemon.programs.getLogs(id: number, options?: { type?: "stdout" | "stderr"; lines?: number; port?: number })
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Program ID |
| `type` | query | Log stream: stdout or stderr |
| `lines` | query | Number of lines to return from the end of the file (default 100). A non-negative integer: `0` returns empty content, and the server clamps values above 10000 to 10000. |
| `port` | query | Port number (required for port-range programs) |

**HTTP:** `GET /api/v1/daemon/programs/{id}/logs`
**CLI:** `hoody daemon programs logs get <id>`

---

#### `getOverview` — Overview of every program and quick-start

```typescript
client.daemon.programs.getOverview()
```

**HTTP:** `GET /api/v1/daemon/programs/overview`

---

#### `getRestartReceipt` — Read a restart's receipt by its key

```typescript
client.daemon.programs.getRestartReceipt(id: number, options: { key: string })
```

| Parameter | In | Description |
|---|---|---|
| `key` | query | The restart's Idempotency-Key. |

**HTTP:** `GET /api/v1/daemon/programs/{id}/restart`

---

#### `getSandbox` — Get sandbox status for a program

```typescript
client.daemon.programs.getSandbox(id: number)
```

**HTTP:** `GET /api/v1/daemon/programs/{id}/sandbox`
**CLI:** `hoody daemon programs sandbox get <id>`

---

#### `getStatus` — Get specific program status

```typescript
client.daemon.programs.getStatus(id: number, options?: { port?: number; include_stats?: boolean | "true" | "false" })
```

| Parameter | In | Description |
|---|---|---|
| `port` | query | Filter to specific port instance (for port-range programs only) |
| `include_stats` | query | Include resource stats (CPU, memory, process tree) for running programs. WHERE the stats land depends on the program: a standard program gets a top-level `stats`; a port-range program gets one `stats` per instance, on the instance itself (`instance.stats`, or `instances[].stats`), never at the top level. Each carries pid, started_at, cpu_percent, memory_rss_bytes, process_count and a per-process breakdown. |

**HTTP:** `GET /api/v1/daemon/status/{id}`
**CLI:** `hoody daemon programs status <id>`

---

#### `list` — List all programs

```typescript
client.daemon.programs.list(options?: { hoody_kit?: boolean | "true" | "false"; lazy_load?: boolean | "true" | "false"; enabled?: boolean | "true" | "false"; boot?: boolean | "true" | "false"; name?: string; port?: number; port_from?: number; port_to?: number; include_status?: boolean | "true" | "false"; include_stats?: boolean | "true" | "false" })
```

| Parameter | In | Description |
|---|---|---|
| `hoody_kit` | query | Filter by hoody_kit status. Use "true" for Hoody Kit programs only, "false" for user (non-kit) programs only. |
| `lazy_load` | query | Filter by the lazy_load field. Use "true" for lazy-loaded programs only (started on-demand), "false" for programs whose lazy_load is false. This does not tell whether a program auto-starts: filter on `boot` for that. |
| `enabled` | query | Filter by enabled status. Use "true" for enabled programs only, "false" for disabled programs only. |
| `boot` | query | Filter by boot status. Use "true" for programs that auto-start on system boot, "false" for manual-start programs. |
| `name` | query | Filter by exact program name (e.g. "hoody-agent"). Lazy mode: the proxy resolves the agent BY NAME because program ids are positional. Invalid names return 400. |
| `port` | query | Filter programs by single port number. Returns the programs whose port_range includes this port; when no enabled one is among the programs that the other filters leave, also those without a port_range whose ready_port it is. Example: ?port=8042 returns programs with ranges containing 8042. |
| `port_from` | query | Filter by port range start (must be used with port_to). Returns programs whose port ranges overlap with the specified range. Uses overlap logic: program.start <= port_to AND program.end >= port_from. |
| `port_to` | query | Filter by port range end (must be used with port_from). Returns programs whose port ranges overlap with the specified range. Multiple programs may be returned if their ranges overlap. |
| `include_status` | query | Include runtime status for each program. When true, adds a "status" field to each program showing current running state, instances, and process details. |
| `include_stats` | query | Include resource stats (CPU, memory, process tree) for each running program. Turns status on only when `include_status` is omitted: an explicit `include_status=false` suppresses both status and stats. Where the stats land depends on the program: a standard program gets a top-level `stats`; a port-range program gets one `stats` per running instance, on `status.instances[]`, never at the top level. Each carries pid, started_at, cpu_percent, memory_rss_bytes, process_count and a per-process breakdown. |

**HTTP:** `GET /api/v1/daemon/programs`
**CLI:** `hoody daemon programs list`

---

#### `listStatuses` — Get all program statuses

```typescript
client.daemon.programs.listStatuses()
```

**HTTP:** `GET /api/v1/daemon/status`
**CLI:** `hoody daemon programs status`

---

#### `reset` — Reset programs to default

```typescript
client.daemon.programs.reset()
```

**HTTP:** `POST /api/v1/daemon/programs/reset`
**CLI:** `hoody daemon programs reset`

---

#### `restart` — Restart a program or port instance

```typescript
client.daemon.programs.restart(id: number, data: DaemonProgramsRestartRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `Idempotency-Key` | 1 to 255 printable ASCII characters. After the request passes validation the daemon holds the key, bound to this program and body, before it restarts anything. The same key with the same program and body answers the receipt as it stands (200) and never restarts again, while the program exists; the same key with another program or body is refused (422). Receipts are kept for 24 hours, until the daemon restarts. Without a key the restart still runs, but a retry cannot be told apart from a new restart. |

**Body:** `{ port: int, all: bool, wait: bool=true, timeout: int=30 }`

- `port` — The instance to restart, for a port-range program. Refused for a standard program.
- `all` — For a port-range program: restart every instance that is starting or running now, all at the same time. Give `port` or `all: true`, not both.
- `timeout` — How long each start may wait to see its process running, in seconds: 1 to 300, default 30. For a new restart of an existing program, 0 or a value above 300 is refused with 400 `INVALID_REQUEST` (`timeout must be 1 to 300 seconds`).

**HTTP:** `POST /api/v1/daemon/programs/{id}/restart`
**CLI:** `hoody daemon programs restart <id>`

---

#### `start` — Start a program or port instance

```typescript
client.daemon.programs.start(id: number, data: DaemonProgramsStartRequest)
```

**Body:** `{ port: int, wait: bool=false, timeout: int=30, if_not_running: bool=false }`

- `port` — Port number to start (required for port-range programs)

**HTTP:** `POST /api/v1/daemon/programs/{id}/start`
**CLI:** `hoody daemon programs start <id>`

---

#### `stop` — Stop a program or port instance

```typescript
client.daemon.programs.stop(id: number, data: DaemonProgramsStopRequest)
```

**Body:** `{ port: int, all: bool }`

- `port` — Specific port to stop, only for a program with a port range

**HTTP:** `POST /api/v1/daemon/programs/{id}/stop`
**CLI:** `hoody daemon programs stop <id>`

---

#### `streamLogs` — Follow program logs (SSE)

```typescript
client.daemon.programs.streamLogs(id: number, options?: { type?: "stdout" | "stderr"; lines?: number; port?: number; offset?: number; idleTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Program ID |
| `type` | query | Log stream: stdout or stderr |
| `lines` | query | Number of complete lines replayed from the end of the file before following (default 100). `0` replays nothing and only follows; values above 10000 are clamped to 10000. The replay is found in the last 10 MiB of the file. Ignored when resuming with `offset` or `Last-Event-ID`. |
| `port` | query | Port number (required for port-range programs) |
| `offset` | query | Resume cursor: the `id` of the last `line` event received (a byte offset just past that line). Streaming restarts at the next line and no backlog is replayed. An offset beyond the end of the current file means it was truncated or replaced since: the stream sends a `reset` event and starts from the top of the file. The cursor is a byte position, not a file identity, so a file replaced by one at least as long is not detected across a reconnect. Takes precedence over `Last-Event-ID`. |

**Returns:** `Promise<IEventStream<{ CacheControl?: string; }>>`  |  **HTTP:** `GET /api/v1/daemon/programs/{id}/logs/stream`
**CLI:** `hoody daemon programs logs stream <id>`

---

#### `update` — Edit a program

```typescript
client.daemon.programs.update(id: number, data: DaemonProgramsUpdateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `ProgramUpdate` under Body schemas. |

**HTTP:** `POST /api/v1/daemon/programs/edit/{id}`
**CLI:** `hoody daemon programs update <id>`

---

#### `getTerminalId` — The terminal id of a daemon program (`terminal_id`), read from the computer's daemon (the one this service talks to).

```typescript
client.daemon.programs.getTerminalId(program: DaemonProgramRef)
```

**Returns:** `Promise<number>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `connectTerminal` — Connect to a daemon program's terminal: the program's screen, its input, its size.

```typescript
client.daemon.programs.connectTerminal(program: DaemonProgramRef, options?: ProgramTerminalConnectOptions)
```

**Returns:** `Promise<ProgramTerminalConnection>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.daemon.ephemeralPrograms` (5) — Ephemeral programs - Create temporary programs that auto-cleanup when stopped or on reboot

#### `getLogs` — Get ephemeral program logs

```typescript
client.daemon.ephemeralPrograms.getLogs(id: string, options?: { type?: "stdout" | "stderr"; lines?: number })
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Ephemeral program temporary ID |
| `type` | query | Log stream: stdout or stderr |
| `lines` | query | Number of lines to return from the end of the file (default 100). A non-negative integer: `0` returns empty content, and the server clamps values above 10000 to 10000. |

**HTTP:** `GET /api/v1/daemon/quick-start/{id}/logs`
**CLI:** `hoody daemon ephemeralprograms logs get <id>`

---

#### `getStatus` — Get ephemeral program status

```typescript
client.daemon.ephemeralPrograms.getStatus(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Temporary ID of the ephemeral program, as returned in `temporary_id` (`quick_<unix-ms>_<sequence>`). |

**HTTP:** `GET /api/v1/daemon/quick-start/{id}/status`
**CLI:** `hoody daemon ephemeralprograms status <id>`

---

#### `list` — List all ephemeral programs

```typescript
client.daemon.ephemeralPrograms.list()
```

**HTTP:** `GET /api/v1/daemon/quick-start`
**CLI:** `hoody daemon ephemeralprograms list`

---

#### `start` — Launch ephemeral CUSTOM program

```typescript
client.daemon.ephemeralPrograms.start(data: DaemonEphemeralProgramsStartRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `EphemeralProgramInput` under Body schemas. |

**HTTP:** `POST /api/v1/daemon/quick-start`
**CLI:** `hoody daemon ephemeralprograms start --command <command> --user <user>`

---

#### `stop` — Stop ephemeral program

```typescript
client.daemon.ephemeralPrograms.stop(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Temporary ID of the ephemeral program, as returned in `temporary_id` (`quick_<unix-ms>_<sequence>`). |

**HTTP:** `POST /api/v1/daemon/quick-start/{id}/stop`
**CLI:** `hoody daemon ephemeralprograms stop <id>`

---

### `client.daemon.kit` (1) — Service health check endpoint - returns the standardized health response for monitoring and readiness probes

#### `getHealth` — Service health check

```typescript
client.daemon.kit.getHealth()
```

**HTTP:** `GET /api/v1/daemon/health`
**CLI:** `hoody daemon health`


### Body schemas

- `ProgramInput` — `{ id: int, name*: string, description: string, command*: string, user*: string, enabled: bool=true, boot: bool=false, delay_seconds: int=0, autorestart: "true" | "false" | "unexpected" | bool="unexpected", directory: string, priority: int=999, stdout_logfile: string, stderr_logfile: string, logs_enabled: bool=true, log_max_bytes: int=5242880, log_backups: int=2, environment: { [key: string]: string }, hoody_kit: bool=false, inject_computer_env: bool, boot_if_exists: string, port_range: { start*: int, end*: int }, port_param: string, lazy_load: bool=false, ready_port: int|null, stop_wait_seconds: int, display: string|null | int, terminal_id: int, terminal_shell: string|null, terminal_interactive: bool|null, webhooks: { enabled*: bool, urls*: string[], events: string | string[], headers: object, timeout: int, retry: int }|null, sandbox: SandboxConfig|null }`
- `ProgramUpdate` — `{ id: int|null, name: string|null, description: string|null, command: string|null, user: string|null, enabled: bool|null, boot: bool|null, delay_seconds: int|null, autorestart: "true" | "false" | "unexpected" | bool|null, directory: string|null, priority: int|null, stdout_logfile: string|null, stderr_logfile: string|null, logs_enabled: bool|null, log_max_bytes: int|null, log_backups: int|null, environment: { [key: string]: string }|null, hoody_kit: bool, inject_computer_env: bool|null, boot_if_exists: string, port_range: { start*: int, end*: int }|null, port_param: string|null, lazy_load: bool|null, ready_port: int|null, stop_wait_seconds: int, display: string|null | int, terminal_id: int|null, terminal_shell: string|null, terminal_interactive: bool|null, webhooks: { enabled*: bool, urls*: string[], events: string|null | string[], headers: object|null, timeout: int|null, retry: int|null }|null, sandbox: SandboxConfig|null }`
- `EphemeralProgramInput` — `{ command*: string, user*: string, name: string, autorestart: "true" | "false" | "unexpected" | bool="false", directory: string, environment: { [key: string]: string }, inject_computer_env: bool, priority: int=999, delay_seconds: int=0, stdout_logfile: string, stderr_logfile: string, logs_enabled: bool=true, log_max_bytes: int=5242880, log_backups: int=2, ttl: int, wait: bool=false, timeout: int=30, display: string|null | int, terminal_id: int, terminal_shell: string|null, terminal_interactive: bool|null }`
- `SandboxConfig` — `{ filesystem: SandboxFilesystem|null, network: SandboxNetwork|null, process: SandboxProcess|null }`
  - … Consequences that callers must expect: the reported pid belongs to the sandbox around the program, not to the program itself; a signal death is reported as exit code `128+n` rather than as a signal; and any edit that changes the RESOLVED policy replaces the loaded definition, stopping the …
- `SandboxFilesystem` — `{ read_only_root: bool|null=false, writable: string[]|null, hidden: string[]|null }`
  - … Independently of these fields, every sandboxed program sees an empty `/run/user` in place of the real one, so it cannot reach its account's per-user service manager or session bus; a sandboxed program whose `directory` is under `/run/user` is rejected with 400. Unknown keys are rejected with 400. …
  - `read_only_root` — Make the whole filesystem read-only for the program. … `/sys` is read-only for every sandboxed program regardless of this flag, so the program cannot raise its own resource limits.
  - `writable` — … Each must already exist and is canonicalized. `read_only_root` must be true: `writable` on its own is a 400, not a restriction. … `/hoody` and `/hoody/storage` are therefore refused because they contain the daemon's own tree; `/hoody/storage/apps/<name>` is accepted. At launch each path is canonicalized and its identity (device and inode) recorded, then checked again immediately before the sandbox starts; a path that changed identity, or is no longer a directory, is refused, and what is mounted writable is that approved directory itself. …
- `SandboxNetwork` — `{ mode: "full" | "restricted" | "none"|null="full", bind_ports: (int | string)[]|null, connect_ports: (int | string)[]|null, ingress_allow_from: string[]|null, ingress_allow_platform: bool|null=true, ingress_rate_limit: string|null, udp: "allow" | "deny"|null="allow" }`
  - Network confinement. … Unknown keys are rejected with 400. …
- `SandboxProcess` — `{ max_memory: string|null, max_pids: int|null, max_open_files: int|null, max_cpu: string|null, max_file_size: string|null, tmp_size: string|null, private_tmp: bool|null=false, keep_docker_group: bool|null=false }`
  - Process limits, applied three ways: `max_memory`, `max_pids` and `max_cpu` to the program and everything it starts, taken together (each is read back before the program runs; a limit that did not land refuses the launch); `max_open_files` and `max_file_size` per process, set just before the program starts; and `private_tmp` and `tmp_size` as the program's own temporary directories. … The program sees `/sys` read-only and cannot raise these limits. Unknown keys are rejected with 400. …

