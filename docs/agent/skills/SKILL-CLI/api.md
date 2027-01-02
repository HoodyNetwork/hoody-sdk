> _**CLI skill · `api` namespace** · ~49,167 tokens · hoody-sdk v1.0.13_

# `api` — Platform control plane: identity, projects, computers, billing, vault

## Purpose

Everything outside the computers themselves: sign-in and auth tokens, projects and computers, short addresses (proxy aliases) and who can open them, network, firewall and folder shares, wallet, servers and rentals, pools, domains, Hoody Email, the user key-value vault, Bot URLs, and the account's notifications, events and activity. The other namespaces work on the ids and tokens made here.

## When to use

- Create, list, change or delete projects, computers, snapshots and proxy aliases.
- Publish a program at an address, and decide who can open it (password, token, JWT, IP).
- Give another person access to a project, and take it back.
- Prices, more memory, wallet, rentals, paid subservers.
- A website under the person's own name, from finding and buying the domain to https and email on it: Example 1, the whole job in one place.
- Share an agent Bot through a public link: create a Bot URL (`https://<label>.hoody.bot`) and named keys for the people you share it with, or shut it off (`hoody boturls panic`).
- Hoody Email: mailboxes, reading and sending mail, waiting for a sign-in code (`hoody mail codes latest get`), webhooks, forwarding.

## When NOT to use

- File I/O, shell/program, SQLite, GUI/browser, background processes, agent runtime — use `files`, `terminal`/`exec`, `sqlite`, `display`/`browser`, `daemon`, `agent` respectively.

## Prerequisites

- Control plane at `https://api.hoody.com`.
- Bearer token in `Authorization`, from browser sign-in (workflow 8; 1d JWT / 7d refresh). `hoody auth tokens create` (long-lived, scopable) is for unattended automation only. Starting and polling a browser sign-in needs no bearer token.
- Project/computer writes: project owner or matching permission row. Creating a computer is narrower: the project owner only (a permission row alone does not authorize it), and an auth token must also have `permissions.computers.create` set to true.
- Adding funds, and reading those payments, needs a login session: auth tokens are refused 403.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

The jobs below are complete: open Quirks or the Reference only for something that is not here.
`-y` only skips the CLI's own question: use it after the person's yes. Without `-y` and without a terminal, a command that asks reads the answer from stdin, so a piped `y` is a yes too; when none comes, it stops with exit code 1.

### 1. Create a project and a computer

1. `hoody servers list` — take the row's `server_id`, not its `id` (on a rented server that is the rental). The free server's row has `is_free_tier: true`. A paid subserver is not in these rows (only the table drawn on a terminal adds it): take the `server_id` of its `active` row in `hoody servers subscriptions list` with `-o json` (the plain table has no server id).
2. `hoody projects create --alias <name> -o json` — there is no `name` field; 409 `DUPLICATE_ALIAS`: one of your projects has that name.
3. `hoody computers create --project <projectId> --server-id <serverId> --name <name> -o json` — `name` is optional. Another image: `--computer-image` with a name from `hoody images list`.
4. `hoody computers get <computerId>` until `status` is `running`; `hoody computers start <computerId>` if it is stopped. **`failed` never becomes `running`:** stop waiting and read `failure_reason`. Delete this failed computer (`hoody computers delete <computerId> -y`) after the person's yes, then create it again. A delete that answers 409 `COMPUTER_OPERATION_IN_PROGRESS` or 503 `COMPUTER_DELETE_NO_ANSWER` deleted nothing: repeat it after `Retry-After`.

- 503 `PROJECT_ACCESS_RULES_NOT_IN_PLACE`: nothing was created, because the project's access rules were not in place on the server yet. Send the same request again after `Retry-After`; never remove the rules to get through. If the message says that the rules cannot be read, they must be set again first: tell the person. 503 `SERVER_NETWORK_LIMITS_PENDING`: the new computer stays as `failed`; create it again after `Retry-After`.
- 409 `COMPUTER_NAME_IN_USE`: take another name (`data.computer_id` is the computer that has it). 400 `NAME_NOT_ALLOWED`: it looks like a brand or an authority; write a plain name.
- 400 `SERVER_COMPUTER_LIMIT`: the server is full, stopped computers count. `data.upgrade` says how to get more (workflow 5 or 6). Never delete a computer to make room unless the person says which.
- **Code from other people** (a pull request, a repository the person doesn't know) runs on a computer without passwords, keys, a signed-in agent or the owner's Hoody AI, in a project without shared folders, never on the person's own device. Is the computer not clean? Take a new one.

### 2. Publish a program, and decide who can open it

**Without access rules, anyone who has an address of a computer can open it, without signing in.** A web server on port 3000 already has one: `https://<projectId>-<computerId>-http-3000.<server>.computers.hoody.com`. Treat it as a secret: whoever has its ids can open the terminal and the files the same way. An alias or a domain hides the ids, but others can guess it; it is not an access rule, and the long address keeps working.

- "Put it online": workflow 15. Any other share, and every change of the rules below, needs a yes of its own (`SKILL-CLI.md § Proxy URLs`, "How to gate"), any restriction first. YOLO mode, trust grants and a yes to building the site are not that yes. Tell them who can open it: everybody, or who has the password.
- An address is public: never put a key or a password into an alias name or a target path. A key for an app is not an alias; a key for a Bot is workflow 10.
- An alias to `terminal`, `files`, `display`, `desktop` or `code` hands out the whole computer: never without a password.

**Who can open it now?** `hoody -c <computerId> computers proxy permissions effective get -o json` gives the rules of the computer and its project together, without passwords or keys (`hoody computers proxy permissions get` shows the stored ones). `default` `allow` without groups: everybody who has an address. `computer_rules` and `project_rules` say whether these rules count already: at `on_the_way` or `not_in_force` older ones can still let people in, so don't call it closed yet. Its aliases: `hoody computers get <computerId> --include-proxy-domains -o json`, in `proxy_domains`, each with its `url`; only the owner gets that list, and the built-in kit URLs are not in it. The rules hold at every address for people in the project too (workflow 3): their account opens none. Not covered by these rules: Bot URLs (`hoody boturls list`) and an SSH key set on the computer. If you cannot read the rules, say openly that you do not know who can open it.

**a) Not for everybody? First the password, then the address.** Take no password of exactly 64 hex characters (what `openssl rand -hex 32` makes): it is taken for a ready-made hash, and the login fails. Read the rules as above: `file_version` is the `N` below, and each write raises it by one. A `set` replaces an existing group: take a new name like `site-3000-login` (at most 5 digits) or `site-open-8080` (others of the project are hidden here, and your group would get their rights). A group that already opens your port, also by `*`, still opens it without your password: ask who keeps access. **The password closes every other `http` port of the computer up to 60000 too**, also public sites and webhooks: the first point below the example keeps those open.

```bash
hoody -c <computerId> computers proxy permissions effective get -o json
hoody -c <computerId> computers proxy groups password set site-3000-login --auth-username <user> --auth-password <password> --salt <random> --if-match file:v<N>
hoody -c <computerId> computers proxy groups permissions set site-3000-login http --access '[3000]' --if-match file:v<N+1>
```

- **Now every `http` port of the computer up to 60000 asks for this password, and only 3000 opens with it.** If other sites must stay open to everybody, add an IP group `0.0.0.0/0` whose `http` list names all their ports (take an unused name, and read `file_version` again first: the two writes above raised it by two): `hoody -c <computerId> computers proxy groups ip set site-open-8080 --range 0.0.0.0/0 --if-match file:v<N>`, then `hoody -c <computerId> computers proxy groups permissions set site-open-8080 http --access '[8080]' --if-match file:v<N+1>`. This opens exactly those ports to everybody who connects over IPv4 (over IPv6 they still get the login), also where the default is `deny`: there, name only ports the person wants public. An `http` port that neither it nor a password group names then answers 403 over IPv4, also under `allow`.
- **One more port for the same login:** set the group's rule again with all its ports, such as `[3000,8080]`. The new list replaces the old one for that program: a port you leave out no longer opens with this login.
- **A second login for the same site:** the two calls of the password example with a new user name and group, such as `site-03000-login`. Take back only that login: `hoody -c <computerId> computers proxy groups delete <group> --if-match file:v<N> -y`. Keep one: without any password group the site is open again under `allow`, or, while a `0.0.0.0/0` group stands that lacks its port, open over IPv6 and 403 over IPv4. Test each login, and a visit without, after up to 90 seconds.
- A server that speaks TLS itself stands under `https`, not `http`. Terminal, files, agent and every other program stay as open as before.
- To close everything no group opens, set the default to `deny`: `hoody -c <computerId> computers proxy default set --default deny --if-match file:v<N>`. Ask first: it shuts out the owner and your own calls to the computer too, unless a password group opens the programs ("Make the login and work with it", below), and visitors with an IPv6 address, because IP groups know IPv4 only. Back: the same call with `allow`, or `inherit` if the project's default applied before.
- **The computer's rules off for now, and back later.** Ask first: until they are back, everybody who has an address can open the terminal and the files too, unless the project has rules of its own, which then apply. Save them before you remove them; the saved rules hold credentials, so keep them private. (`computers proxy disable` does the opposite: it closes every address.)

```bash
F="rules-<computerId>.json"   # exists already? It may be the only copy: nothing is overwritten or deleted then
(umask 077; set -C; hoody -c <computerId> computers proxy permissions get -o json > "$F") && N=$(jq -er .file_version "$F") &&
hoody -c <computerId> computers proxy permissions delete --if-match "file:v$N" -y
# Failed? A file it left empty can go, then start again. Delete refused (412 too) or no clear answer: read the rules, they may be gone all the same, and ask the person before "back"; N+1 alone proves nothing
```
```bash
# back, only after a delete that worked, with N+1. 412: somebody changed the rules since; do not overwrite them, ask the person
# Add --enable-proxy or --no-enable-proxy only if the file has enable_proxy
F="rules-<computerId>.json"; N=$(jq -er .file_version "$F") &&
jq -c .groups "$F" | hoody -c <computerId> computers proxy permissions set --project <projectId> --groups @- --permissions "$(jq -c .permissions "$F")" --hooks "$(jq -c '.hooks // {}' "$F")" --default "$(jq -r .default "$F")" --if-match "file:v$((N+1))"
```

After the delete read the effective rules once: `enable_proxy` `false` means that every link is off now: the project is switched off, or its rules have not reached the server yet. Then put the computer's rules back.

- 428: the version (`If-Match`) is missing. 412: malformed, or the rules changed: read them again, and retry only if your change still fits (not for "back" above).
- A change usually counts within 20 seconds, but the old rules can apply for up to 90 seconds after the write, and for a moment every address can answer 403. While `computer_rules` or `project_rules` of the effective rules says `on_the_way`, wait once until `on_the_way_until` (`null` there: read again after 5 seconds). At `not_in_force` waiting alone may not help. Check from outside before you give the address away.
- Other groups: `hoody computers proxy groups token set`, `hoody computers proxy groups jwt set`. Alone they keep nobody out under the default `allow`: only `deny` does. `deny` closes every link that no group opens, for the owner and you too: ask first. Take a name that neither the computer nor its project uses: an existing group gets the new login, but keeps the access it had. The rules of the whole project are under `hoody projects proxy permissions *` and `hoody projects proxy groups *`; where computer and project set the same thing, the computer's wins.
- In a Hoody Agent session the tools `hoody_proxy_permissions_get` and `hoody_proxy_permissions_set` do the same; the second, once a person approves, also makes a new password and shows it once: `site_password: {"port": 3000, "on": true}` for one website, a group `{"type": "password", "generate": true}` for anything else. They refuse token and JWT groups. For a token the person adds a key link in the Hub: the computer, then **Access**, **People or keys I pick**, **Add a key link**. The Hub cannot make a JWT group: that takes the call above, outside the Agent session.

**Make the login and work with it** (the whole computer closed, group `site-1-login`; steps 1 to 3 are those of `SKILL-CLI.md § Proxy URLs`, "How to gate", step 2 with the program `*`). First read and note the computer's own default, which the effective rules don't show: `hoody -c <computerId> computers proxy settings get -o json`, `default` (`inherit` if nothing was set). The password stands only in a file that nobody else can read: never in the chat, the shell's history or the process list. If the file is there already (the block stops) or the group, it belongs to an older login: take another number for the file and the group, wherever they stand below. Only if the call itself was just refused (such as 412), delete the new file and run the block again. Is the file on the computer you are closing? Then let the owner copy the login out of it (Files in the Hub) before step 2, and wait until they have it: step 2 already closes the computer, and the file then lies behind its own password. The way back works with the account sign-in, which these rules never close: first set the default back to what you noted, then delete the group `site-1-login` and every other group you made for this, such as the one for a public port: left alone, it keeps the other `http` ports shut (the calls stand above; read the version afresh before each). The owner can undo it too, in the Hub: the computer, then Access.

```bash
# in place of step 1; then steps 2 and 3 with the version it prints
L="$HOME/site-1.login"; S=$(openssl rand -hex 8)
(umask 077; set -C; printf 'owner:%s\n' "$(openssl rand -hex 16)" > "$L") &&
H=$(printf '%s%s' "$S" "$(cut -d: -f2- "$L")" | sha256sum | cut -d' ' -f1) &&      # only the hash goes into the command
hoody -c <computerId> computers proxy groups password set site-1-login --auth-username owner --auth-password "$H" --salt "$S" --if-match file:v<N> -o json | jq -er .file_version
```
```bash
# from then on: hk instead of hoody -c <computerId>; define it again in every new shell
hk() (IFS=: read -r HOODY_KIT_USER HOODY_KIT_PASSWORD < "$HOME/site-1.login" && export HOODY_KIT_AUTH=password HOODY_KIT_USER HOODY_KIT_PASSWORD && hoody -c <computerId> "$@")
hoody -c <computerId> terminal system stats      # must be refused now (401; ignore the advice about the token); the old rules can count for up to 90 seconds
hk terminal system stats                         # must answer
```
A shell on the computer: `hk shell <computerId> -- <command>`. A `curl` to this computer needs the login too: `curl -K <(printf 'user = "%s"\n' "$(cat "$HOME/site-1.login")") <address>` (bash). Don't `export` these variables for the whole session: `hoody` would send the login to every computer you name.

**One site for some addresses only** (here port 3000), the rest as it is: leave the default at `allow` and set two IP groups. `office` holds their addresses and opens 3000; `everyone` (`0.0.0.0/0`) lists every OTHER `http` port that must stay open (what listens now: `hoody -c <computerId> terminal system ports list`). `office` alone restricts nobody. Stop and ask if the default is `deny` (these groups would then OPEN the ports they list), or if the effective rules list any group already, also one of the project: it can go on letting others in to 3000, and a group of one of these names would be replaced. IP groups match IPv4 only: a caller with an IPv6 address still gets in.

```bash
hoody -c <computerId> computers proxy groups ip set office --range 203.0.113.7/32 --if-match file:v<N>
hoody -c <computerId> computers proxy groups permissions set office http --access '[3000]' --if-match file:v<N+1>
hoody -c <computerId> computers proxy groups ip set everyone --range 0.0.0.0/0 --if-match file:v<N+2>
hoody -c <computerId> computers proxy groups permissions set everyone http --access '[3001]' --if-match file:v<N+3>
```

**b) An alias.** For an app that stays online take an address on `hoody.link` instead (workflow 15). An alias opens one program of this computer, whichever you name except `agent`; when to take one: `SKILL-CLI.md § Friendly aliases`, "When to make one". The answer has its `url`:

```bash
hoody proxy aliases create --computer-id <computerId> --program http --port 3000 --alias my-app
```

- 409 `ALIAS_IN_USE`: take another name. Never take over, change or delete the alias that has it. `Alias limit reached`: the server's limit; ask before you delete one.
- An alias to `exec` or `curl` serves only its target path. `--allow-path-override` opens every path of that program: only when the person asked for it.
- A domain registered elsewhere, such as `api.example.com`: create an alias as above. At their DNS provider they add a CNAME `api` that points to the hostname in the alias's `url` (no `https://`, no path; at Cloudflare with "DNS only"). Then open the new address once: HTTPS is set up by itself. Before you delete that alias, have the CNAME removed: 90 days later somebody else can take the alias's name, and the domain would then lead to them.
- A domain the person has at Hoody: `hoody domains point <domain> --computer-id <computerId> --port 3000 -y` is all it takes: `www.<domain>` shows the app, and `<domain>` redirects there where that is offered. It can take a few minutes; the first HTTPS visit can answer 503 until the certificate is made. Status `waiting_dns`: the domain uses other nameservers, so the person creates the `manual_records` there. If the domain pointed to another computer before, keep the app there running at least until `previous_route_until` of the answer, longer when its `publish_status` was `pending`: some visitors still land on it. With other nameservers the old route is gone after that, so the person changes the `www` CNAME before then (7 days). `DOMAIN_POINT_CONFLICT` lists DNS records in the way. With `data.replaceable` `false` another Hoody feature keeps them: stop and tell the person. Else, after the person's yes to deleting them, send it again with their `data.record_ids` in `--replace-record-ids <id,id>` and its `data.records_etag` in `--records-etag` (412: a record changed since; send the first request again and ask anew). Off: `hoody domains unpoint <domain> -y`; with other nameservers the person then deletes the `www` CNAME there too.
- Off again: the id from `hoody proxy aliases list`, then `hoody proxy aliases disable <aliasId>` (back: `hoody proxy aliases enable <aliasId>`). Normally it is closed within seconds, but success is reported also while the address still opens: always check from outside. **The long address stays open in any case**: to close the app itself, set a password (a) or stop it. Every address of the computer at once: `SKILL-CLI.md`, "How to gate", "Switching the proxy off": note the computer's own setting first, that is what you go back to.

### 3. Let a second person work here, and take it back

With their own Hoody account. It takes effect at once, without an invitation, and covers every computer of the project:

- Add: `hoody projects permissions add --project <projectId> --username <name> --permission-level read`. Levels: `read` (view), `edit` (also start, stop, restore, make and delete snapshots, and let others in up to `edit`), `delete` (also delete the whole project with its computers, and change who can open the addresses). Only the owner renames or deletes a single computer. Give the lowest that does the job. **A level limits only what they do with the account's calls:** also with `read` they see each computer's address, and without access rules that opens its terminal and files with every right. Access rules (workflow 2) hold for them too, and only `delete` lets them change the rules. For "only look", first close terminal, files and the other programs with such rules (`deny` closes all), or tell the person so before you add anyone. **Mailboxes shared with the project are open to them too:** every level reads all mail there, sign-in codes included; `edit` and `delete` also send from them, and `delete` can delete mail for good. Look at `project_id` in `hoody mail mailboxes list -o json` first, and tell the person. With such a mailbox, adding somebody or raising their level also needs the permissions `mail.read, mail.manage, mail.send` on a token, or with 2FA the person's current code (`--otp-code`). A live picture that nobody can click in does not exist (a `display` address is never read-only): if a look is enough, send a screenshot (`display`, workflow 2).
- Change the level: `hoody projects permissions update <permissionId> --project <projectId> --permission-level <level>`.
- Take it back: `hoody projects permissions list --project <projectId>`, then `hoody projects permissions remove <permissionId> --project <projectId> -y` with the id of that person's row. That needs `edit`, and nobody can remove a person whose level is higher than their own: then the owner does it, or somebody with `delete`; with one's own row anybody can leave, also with `read` (not the owner). Addresses they already know stay open to them: close those with a password (workflow 2). **That is not all:** open terminals and shared folders can stay open until a restart of the computer: say so and ask before it. Name what they, or a lost device, could read (keys and passwords to replace) and look for what they set up: SSH keys, programs, users, schedules, keys made with their key. Each of these has to go too.
- A 403 on adding, changing or removing a person, or on a rule of the whole project: if the message speaks of a level higher than your own, the owner or somebody with `delete` has to do it. Otherwise: these need the base API host and a credential that is not limited to realms (the list works on a realm host too, but a token limited to realms gets 403 there as well).

Without an account, through the terminal: this hands over the whole computer, a terminal can do anything in it. Make a password group of its own as in workflow 2 (in a website's group, its users would get the terminal too), with the program `terminal` and access `true`: `hoody -c <computerId> computers proxy groups permissions set site-03-login terminal --access true --if-match file:v<N>`. The terminal then asks for the user name and the password, except where another group already opens it. Its address goes into a file for the person, never into the chat; they pass it on. To take it back, set a new password on that group; do not delete the group: with the default `allow` the terminal is then open to everyone who has its address. They know the computer's ids now: with the default `allow`, files, agent and the rest stay open to them (only `deny` closes those), and what they started inside keeps running.

### 4. Stop, delete, snapshot, restore, copy, env, KVM

Give `-c <computerId>` every time: left out, the command acts on `$HOODY_COMPUTER`, else `$HOODY_COMPUTER_ID`, `$HOODY_CONTAINER`, `$HOODY_CONTAINER_ID`, else the saved default.

Before you change or delete a copy, prove that it is the copy. "Wrong computer": stop, list what you changed there, and undo it only when the person says so.

**"Copy it" never deletes the original.** "Move it": when the copy runs, open every public name you moved (step 6) and see the copy there. Only then ask about the original, as in step 5.

1. **Before anything risky (an upgrade, a big change) take a snapshot**: `hoody -c <computerId> snapshots create --alias before-update -o json`. Take a new alias each time, for example with the date: 400 when a snapshot has it already; never delete the old one for that. The other calls take this `name` (`snapshot.name` in the answer), not the alias: tell it to the person. All of them: `hoody -c <computerId> snapshots list -o json`. 400 `COMPUTER_SNAPSHOT_LIMIT` is no reason to delete one on your own: ask which.
2. Go back to it: `hoody -c <computerId> snapshots restore <name> --expected-created-at <created_at> --request-id <new-uuid> -y`, with the `created_at` from the list: 412 `SNAPSHOT_REPLACED` means that the name now belongs to another snapshot, and nothing was done. **It replaces the whole disk: every file and change made since that snapshot is lost.** First show the snapshots with their dates and let the person choose if there are several. Say what came since then, above all work that is nowhere else, such as commits that aren't on GitHub, and wait for the yes. Take a snapshot of the present state before it. After a lost answer repeat it with the same request id within 24 hours; later, or without one, each call rolls back again. 409 `SNAPSHOT_RESTORE_OUTCOME_UNKNOWN`: look at the computer first, its `last_restore_request_id` is your id if the restore was recorded. 409 `COMPUTER_SHARES_FOLDERS`: the computer shares a folder, and what others wrote there would be lost; `data.ways` lists what you can do.
3. Only look into it: open it as a new computer with `hoody computers copy <computerId> --target-project <projectId> --source-snapshot <name> -o json`.
4. Delete a snapshot, gone for good: `hoody -c <computerId> snapshots delete <name> -y`.
5. Delete a computer: `hoody computers delete <computerId> -y`. **Its data, its snapshots and the folders it shares are gone for good**, so a snapshot saves nothing: copy the computer or download the files first. **Its public names stop too:** its aliases are deleted, and domains, hoody.link addresses and Bot URLs that lead to it lead nowhere. First find every computer of exactly that name, in all projects; several: ask which. Look whether it can go at all: 403 `COMPUTER_IS_DEFAULT` (another one must be the default first), 409 `LAST_COMPUTER_ON_FREE_SERVER` (the free server keeps one). Show what is on it (programs, data with its size, work that is nowhere else), which addresses end and what stays, wait for the yes, delete it by its id, and check that it is gone. A project with computers is refused (422 `PROJECT_HAS_COMPUTERS`) unless you tell it to delete them all.
6. Copy: `hoody computers copy <computerId> --target-project <projectId> [--name <name>] -o json`. It starts by itself and takes over the access rules (a copy of a snapshot too); firewall and network rules only if you ask for them (`--copy-firewall-rules`, `--copy-network-rules`): left out, what they block may be open on the copy.
   - **It lands on the same server.** Another one: `--target-server-id <serverId>`, but only on the same physical machine, else 400. To move to another machine, such as a newly rented server, make a new computer there and copy the files over: say so before the person pays for a server.
   - **It has no KVM, also when the original has it:** for VMs add `--kvm` (dedicated servers only) and read `kvm` and `kvm_note` in the answer; still off: step 9.
   - **The copy has the whole disk, with every job on it:** schedules (`cron`, Hoody Exec, `curl`) and programs that start with the computer then run on BOTH, so mails, orders and calls happen twice. Tell the person before you copy. What must never run twice, pause before the copy, which starts at once, and resume it afterwards only where it should run. A copy of a snapshot has the jobs as they were in that snapshot: pausing them now does not help there, so take a new snapshot after the pause. Timers of a Bot or chat (`hoody-timer-…`) normally stay quiet on the copy. A copy cannot be brought up to date (`hoody computers sync`: always 409 `COMPUTER_SYNC_UNAVAILABLE`): copy again.
   - Do not call a copy protected before you read `proxy_permissions_copy` in the answer. `result` `copied`: it has the source's rules. `project`: the project's rules apply, as to the source. `nothing_to_copy` or `off`: it follows its project; without project rules anyone who has its address can open it. `closed`: its links are switched off; `message` names the reason and the next step. Settle who may open it before you switch them on.
   - Leave the rules out (`--no-copy-proxy-permissions`) only when the person asked for that.
   - **The copy gets no public name of the original.** To move a computer, first list what leads to the original, then settle each one with the person, before the delete: `hoody proxy aliases list --computer-id <old> -o json` (make them anew on the copy, except `managed_by_domain` `true`: those move with their domain), `hoody domains list` (`hoody domains point`), `hoody addresses list` (`hoody addresses attach <id> --computer-id <new>`), `hoody boturls list` (`hoody boturls repoint`). An alias name is free only after its old one is deleted.
   - The answer comes before the copy is finished: read the NEW computer (the `id` in the answer) until its `status` is `running`; a protected copy can start one to two minutes later. `failed`: ask before you delete the failed copy, then copy again. 503 `COPY_ACCESS_RULES_NOT_IN_PLACE`: nothing was created; send it again after `Retry-After`. 500 `COMPUTER_COPY_CLEANUP_FAILED`: a computer with the status `failed` is left (`data.computer_id`): the same. Any other 500, or no answer: the copy may have started, so look in the target project before you copy again.
7. Stop: `hoody computers stop <computerId> --timeout 60` gives it 60 s to shut down cleanly, then forces it. At once, without a clean shutdown: `hoody computers stop <computerId> --force`. Also `hoody computers start`, `hoody computers restart`, `hoody computers pause`, `hoody computers resume`. 429 `COMPUTER_START_COOLDOWN`: wait `Retry-After` seconds before one more try, never loop. 409 `COMPUTER_OPERATION_IN_PROGRESS`: nothing was done; retry when the other operation is over.
8. Environment: `hoody -c <computerId> computers env list`, `hoody -c <computerId> computers env set <KEY> --value <value>`, `hoody -c <computerId> computers env update --env KEY=VALUE` (repeatable), `hoody -c <computerId> computers env delete <KEY> -y`. The list shows the values in clear text, keys and passwords too: pass on only the names. Values that are all `null` with `values_redacted: true` are hidden from this token, not empty. The other variables keep their values; an old value is not kept. A new terminal and the next run of an Exec script see the change; what runs already keeps the old values. A 200 can also mean saved but not yet on the computer: with `-o json`, `env_sync.pending` is then `true`. Hoody tries again by itself: read the list again until it is `false` before you start what needs the new values. Still `true` after 15 minutes: tell the person, with `env_sync.last_error`. A program of your own in the `daemon` (not one of Hoody's own tools: those get only `HOODY_*`) gets those that its command names as `$KEY`, and all of them only with `--inject-computer-env`, both as they were when the computer last started: a later change needs a restart of the computer. Or put the value into the program's own environment, which wins (page `daemon`, "Command and environment").
9. KVM (full VMs inside the computer): `hoody -c <computerId> computers kvm enable`, `hoody -c <computerId> computers kvm disable`, on a stopped computer (else 409 `OPERATION_STATE_CONFLICT`) of a dedicated (bare-metal) server; elsewhere 403. Also at creation: `--kvm`; then read `kvm` and `kvm_note` in the answer. Still off: stop the computer and switch it on as above.

### 5. More memory, what Hoody costs, removing the account

- **Prices**, never from memory: `hoody servers plans list` (paid subservers), `hoody servers marketplace list` (whole servers), and `https://hoody.com/pricing/`.
- **A computer has no memory setting**: it uses what its server has. How much it uses now: `hoody computers stats <computerId>`. Its `hoody_programs.update_ready` `true` means that a restart brings newer Hoody programs (`null`: not known). **Disk full?** The same answer has `disk.root.usage` in bytes (`total` 0: no limit of its own, it shares its server's disk); in the computer, `sudo du -xh -d 2 / | sort -h | tail` shows what fills it. It can take minutes: run it as in `terminal`, workflow 1. The two totals can differ, and `df -h /` can show the server's shared disk. Show the person the biggest with size and age, and delete after their yes. On a free or a rented server, more memory means another server: buy a paid subserver (workflow 6) or rent a bigger server (workflow 7), make a new computer there and move the files. A copy only reaches a server on the same physical machine.
- **A paid subserver can be upgraded** to a plan where no resource is smaller. Quote, tell the person `charge_cents` (due now: the difference for the rest of the paid period) and `renewal_charge_cents` (the next renewal). Then get the yes, on the card or in the chat (workflow 7). The subserver and all its computers stop and start again (stopped ones stay stopped): what runs there ends and what is not saved is lost, in paused ones too. Say that with the price:

```bash
hoody servers subscriptions list -o json
hoody servers plans list
hoody servers subscriptions quote <subscriptionId> --action upgrade --plan-id <planId>
# after the yes above:
hoody servers subscriptions upgrade <subscriptionId> --plan-id <plan_id-of-the-quote> --idempotency-key <new-key> --max-charge-cents <charge_cents> -y
hoody servers jobs get <operationId>
```

  It is done when the operation's `result` is `succeeded`; on `failed` or `superseded` stop and tell the person. A lost answer: send the same request again with the SAME key. 409 `PLAN_CHANGE_NOT_UPGRADE`: `data.lower_fields` is smaller on that plan. `NO_PAID_CAPACITY`: its machine has no room, nothing charged. `SUBSCRIPTION_PERIOD_ENDED`: renew first. The region never changes.
- **Removing the account**: only Hoody support does it. If the person wants it: `hoody support create --category account --subject "Delete my account" --body "…"`.
- 403 `REALM_TOKEN_ACCOUNT_MONEY` (`restricted_login_unsupported` in the Hoody Agent's own tools): this sign-in is limited to realms and cannot see the account's money: the owner has to do it.

### 6. Buy a paid subserver in a chosen region

1. `hoody servers plans list` — the plans on sale, with `price_cents_per_month`; each `id` is a plan version
2. `hoody servers plans regions list <planId>` — each with `region` (the code), `country`, `city` and `available` (the plan can be bought there now). Ask the person which one: a subserver never changes region.
3. `hoody servers plans quote <planId> --region <code>` — read `available` and `charge_cents`; its `region` is where the subserver would go (an object: the code is `region.region`). A longer billing term: `--term-months`, the same on the purchase.
4. Tell the person the price, that it renews by itself, and that a cancel gives no refund. Is `sale` set on that plan in the plan list (`hoody servers plans list -o json`; the table leaves it out)? Then this purchase can use up one of the account's discount codes, each good for one purchase: say that too. Then get the yes, on the card or in the chat (workflow 7), and send: `hoody servers subscriptions buy --plan-id <planId> --region <code> --idempotency-key <new-key> --max-charge-cents <charge_cents> -y`. It charges the first term (one month unless you chose a longer one) at once, answers 202 with an `operation`, and renews from the wallet by itself.
5. `hoody servers jobs get <operationId>` — poll until `result` is set; only `succeeded` is a purchase (stop and tell the user on `failed` or `superseded`)
6. `hoody servers subscriptions list` with `-o json` — wait for `state` `active`; then its `server_id` is the server to create computers on (it can be set earlier, while `provisioning`, and is null again after a failed delivery)

- Leave `region` out and Hoody picks one that has room. With `region`, the subserver is placed there or the purchase is refused with 409 `NO_PAID_CAPACITY_IN_REGION` and nothing is charged. After such a refusal use a new key, but never after 409 `IDEMPOTENCY_INTENT_MISMATCH`: send the first request again, unchanged and under its own key.
- After a lost answer send the same request with the SAME key, from the same host: a new key buys again.
- Stop paying: `hoody servers subscriptions cancel <subscriptionId> -y`, only when the person asked for it. It runs to the end of the paid period, without a refund. It then runs one more day, also when the wallet cannot pay a renewal (with the renewal on, Hoody tries again all that day and charges as soon as the wallet covers it). After that day it is put on hold and later deleted for good with its computers. That can be at the moment it stops: `delete_at` of `hoody servers subscriptions get <subscriptionId>` names the day once the period is over, so never promise time after the stop. Before the stop, and only with the person's yes, turn the renewal on again: `hoody servers subscriptions autorenew enable <subscriptionId> -y`. The wallet can be charged from 15 minutes before the paid period ends. If at the end of the period it covers at least one month but not the whole longer term, or if that term is no longer sold, one month at the monthly price is charged instead, and it goes on monthly until the person chooses the longer term again. Once it is on hold, until it is deleted, `hoody servers subscriptions pay <subscriptionId> --idempotency-key <new-key> --max-charge-cents <cents> -y` brings it back and charges a term: quote it first with the action `pay`, say what it costs, and get the yes, on the card or in the chat (workflow 7).

### 7. Wallet, rent and extend a server, domain names and DNS

Money left: `hoody wallet balances get` (`general_balance`, and `referral_credit` apart from it; `ai_remaining` is AI credit, valid only when `ai_usage_status` is `live`, else unknown).

**Before you buy, rent, extend or upgrade anything,** say what they get, the price now, the price and day of each renewal, whether the wallet covers it, and what can't be undone. Pay no more than that. No answer came? Look whether it went through before you try again. "What does it cost?" buys nothing.

**In the Hoody Agent's chat** send the order: it shows a card, and nothing is paid before the person allows it there, so don't ask for a yes in the chat as well.

Only an order sent as a command of its own in the chat shows the card. From a program, a script file or a scheduled job none appears: ask for the yes in the chat first.

**Any other AI, or not sure:** no card appears, the money is taken at once. Ask in the chat, and send the order only when the person has said yes.

Renting, extending and reserving charge at once, Referral credit first, then the general balance.

1. Add funds: `hoody wallet payments card checkout create --amount 25.00 -y` or `hoody wallet payments crypto invoices create --amount 25.00 -y` — the person pays at the `checkout_url` or `invoice_url`. Was it paid: `hoody wallet payments card intents get <intentId>` or `hoody wallet payments crypto intents get <intentId>`, with the `intent.id` of the answer: the money is in the wallet when `credited_at` is set. Until then start no second payment unless the status is `failed`, `expired` or `cancelled`.
2. What was paid: `hoody wallet transactions list` with `-o json` (the table has no status), since a date with `--filter '{"created_at":{"gte":"<date>"}}'`; count only the `completed` rows with `transaction_type` `debit` (a top-up is `payment`, a gift `credit`), and subtract the `completed` ones with `refund`, their `amount` is positive too
3. `hoody servers marketplace list`
4. `hoody servers rent <serverId> --rental-days <days> --max-charge-cents <total> -y` — the total is the server's `pricing.price_tiers[<days>].total_first_payment` in cents ("95.00" is 9500), with any one-time setup fee. Is `sale` set on that server in the marketplace list (`hoody servers marketplace list -o json`; the table leaves out `sale` and the prices)? Then the rental can use up one of the account's discount codes, by itself and also when the listing's own `discount` makes the first payment cheaper. A code works once, for a plan or for a rental: tell the person before the yes. An auth token sees `sale`, but not the code (`sale.code` is null). **It does not renew by itself:** say when it ends. Then the server is held for `hold_days` of its tier (at least one day), and after that it is taken back and wiped, with everything on it. The same number of days again costs at most the tier's `list_price`, or its `price` without one, in dollars, and no setup fee. Renewal from the wallet only when the person wants it. First say `auto_renew_term_days` and `auto_renew_price_cents` of `hoody servers get`. It charges 24 hours before the end (6 hours with a one-day term), and almost at once when it is switched on later than that: `hoody servers autorenew enable <rentalId> -y`
5. `hoody servers list` — the rental, also after a lost answer, before you try again
6. Extend: read `rental_end` and the price (`renewal_pricing_frozen`: days to cents, it costs that or less; if it is null or missing, a ceiling of 1 cent gets 409 `CHARGE_EXCEEDS_MAX` with the price) with `hoody servers get <rentalId> -o json`, then `hoody servers extend <rentalId> --additional-days <days> --expected-rental-end <rental_end> --max-charge-cents <total> -y`. That date is the only guard against paying twice: read it once and send the same one on every try, also after adding funds. After a lost answer read the rental again: if `rental_end` has moved, it was applied; if not, retry with the original date (409 `EXTENSION_ALREADY_APPLIED`: already extended, by you or by auto-renew; nothing charged now). Never resend with the new `rental_end`: that charges again. A rental that ran out normally stops its computers after a day; a start then answers 409 `RENTAL_ON_HOLD` until it is extended. That works only until the hold ends: then the server is gone (step 4). The extension starts those again that ran before: say so first.
7. Reserve a server from an offer: `hoody servers offers list`, then `hoody servers offers reserve <offerId> --days <days> --max-charge-cents <total> --idempotency-key <new-key> -y`. The total in cents: `pricing_rules[<days>]` plus `setup_fee_rules[<days>]`, or plus `setup_fee_cents` when that key is missing (a 0 there counts). It is not ready at once: allow `delivery_hours` plus `setup_time_minutes`; `ready_by` in the answer is the promised time. It can get later: then the order stays valid, so do not order again. After a lost answer send the same request again, unchanged and with the same key. 409 `IDEMPOTENCY_INTENT_MISMATCH` means that something in it is different: send the first request again as it was, also when the answer says "Use a new key". Take a new key only for another order; with a new key the same order is paid twice.
8. On your own rented server: `hoody servers commands list <serverId>`, then `hoody servers commands run <serverId> --command-slug <slug>`. It needs a login session or Basic auth (a token gets 403). Only `check-uptime` and `check-memory` run this way; the reboots in the list have a call of their own (`hoody servers reboot <serverId> -y`, from a login session only), after the person's yes: every computer on it stops, what is in `/ramdisk` there is lost, the server is away for several minutes, and computers with automatic start off stay stopped. The forced reboot also loses unsaved work.
9. Buy a domain name: all calls are in Example 1, "A website from A to Z". Say the price and name the agreement first. Renew one: read its expiry (`hoody domains get <domain>`), get the price with `hoody domains quote <domain> --action renew` (without the action it prices a purchase), say it, get the yes, on the card or in the chat (workflow 7), then `hoody domains renew <domain> --expected-expires-at <expiry> --max-charge-cents <total_cents> --idempotency-key <new-key> --until-done -y`. All domain calls go to the base host; a realm host or a token limited to realms gets 403.
10. Add or change a DNS record, the others stay as they are: `hoody domains dns list <domain>`, then `hoody domains dns create <domain> --type TXT --name @ --value "<text>"` (`@` is the domain itself, else the part before it; the TXT text itself has no quotation marks). Usually live within a few minutes: `hoody domains dns status` says when. Change one by its id from the list, its other fields stay: `hoody domains dns update <domain> <recordId> --value "<new text>"`. `hoody domains dns set` replaces ALL records of the person: never for one record.

- Always send the ceiling: an extension without it can charge at once. Every other paid call, except buying a computer image (`hoody images buy` takes no ceiling and charges at once: say the image's price first), is refused without it with 409 `CHARGE_CONFIRMATION_REQUIRED` (`SETUP_FEE_CONFIRMATION_REQUIRED` with a setup fee), above it with 409 `CHARGE_EXCEEDS_MAX`; `total_cents` in the error's data is the price, and nothing is charged.
- Adding Hoody AI credits is not available yet; it is coming soon. `hoody wallet credits transfer` is unavailable.
- `hoody wallet invoices create` and `hoody wallet invoices reissue` print the saved billing details on the invoice, and then it cannot be replaced again: show the person these details (`hoody wallet billingprofile get`) and wait for the yes.
- With an auth token limited to realms, balances, transactions and invoices are refused with 403 `REALM_TOKEN_ACCOUNT_MONEY`. Rent directly (a shared server included) and handle `INSUFFICIENT_BALANCE`, whose `data` then carries no `available_cents`.

### 8. Sign in through the user's browser

1. New user: they sign up and verify their email at `https://api.hoody.com/auth/signup` in their own browser.
2. `hoody login --web --no-browser` prints the link and the code for the user, waits for them and saves the session. By hand: `hoody auth device start` (keep the `device_code` private; give the user `verification_uri_complete` and `user_code`), then `hoody auth device poll --device-code <device_code>` every `interval` seconds until it has the session. Details: `SKILL-CLI.md` § Login.
3. `hoody auth whoami`

Existing account: always browser sign-in first; if it fails, stalls or is refused, have them create a token at `https://api.hoody.com/auth/home#/keys` (side menu → Keys and tokens → API keys) and put it into a private file, not into the chat. Never ask for a password (use one only if offered). Never repeat or store a secret. Password path (an offered password, or the user's own code): `hoody signup`, or `hoody login --username <name> --password-stdin` (with 2FA on, then `hoody auth 2fa verify --temp-token <temp_token> --code <code>`).

### 9. Send mail, wait for a code, forward, auto-reply

Use Hoody Email before any third-party service.

**What goes out in the person's name** (a mail, an auto-reply, a form): If you wrote the message or chose the recipient, show both and wait for yes. If they supplied both and asked to send, send. A ticket or a pull request they asked for needs no second question.

1. `hoody mail mailboxes list` — the mailbox id. A mailbox on the person's own domain, wherever they bought it: Example 1, "Email on the name"
2. `hoody mail send --mailbox-id <mailboxId> --to <address> --subject "…" --text "…" --idempotency-key <new-key> -y` — needs an address in `to`, `cc` or `bcc`. The answer is 202: delivery goes on afterwards.
3. `hoody mail sends get <sendId>` — the send's state and each recipient's status: report them as they are, and do not call `queued` or `deferred` delivered
4. A throwaway address for a sign-up (its name is chosen for you): `hoody mail addresses create --mailbox-id <mailboxId> --kind throwaway`
5. A sign-in code that arrives: `hoody mail codes latest get --mailbox-id <mailboxId> --since <unix-seconds> --wait-seconds 30` — it looks in the whole mailbox, so `since` is the time just before the sign-up; 30 seconds is the longest wait, call again if none came

- **Retry a send, reply or forward only with the first try's Idempotency-Key**, or it goes out twice (another message under the same key: 422 `IDEMPOTENCY_KEY_REUSED`). Each run mints a new key unless you pass `--idempotency-key`. After a lost answer, `hoody mail sends keys get --mailbox-id <mailboxId> --key <key>` finds the send (404 `NOT_FOUND`: none was accepted under this key; one under another key may be out). A send answered `unconfirmed: true` may have gone out: do not send it again under a new key.
- Sender: `--from-address-id`, else `--from-local-part` on your mail subdomain (on your own domain with `--from-domain-id`), else the mailbox's primary address; a reply takes the address that the message reached, if that one may send (`reply_from` of the message shows it). A reply goes to the message's `reply_to` if there is one, else to its `from`; a reply to all goes to its other To and Cc addresses too. Show them all when you ask. A reply to all can also go out from another sender address: give `reply_from.address` as `--expect-from`, then nothing is sent from a different one. The domain alone is not read.
- Attachment: `hoody mail uploads create --mailbox-id <mailboxId> --filename <name> --input <file>`, then `--upload-ids <uploadId>` on the send or reply. An upload lasts 24 hours.

- Forward a mailbox: `hoody mail forwarding destinations add --address <address>`. The person opens the link that address gets; nothing is forwarded before. Then `hoody mail forwarding rules create --source-kind mailbox --source-id <mailboxId> --destination-ids <destinationId> --mode keep_copy --filter passed_checks`. `forward_only` keeps no copy here: ask first. Forwarding calls work only on the base host. From a login session of an account with 2FA, each of the two calls also needs its own unused code (`--otp-code <code>`) while the account's token gate is on, which it is by default: else `400 OTP_REQUIRED`.
- Answer while away: `hoody mail autoreply set --mailbox-id <mailboxId> --enabled --subject "…" --body-text "…" --starts-at <ISO time> --ends-at <ISO time>`. A mailbox has one such reply and this replaces it at once: read it first (`hoody mail autoreply get --mailbox-id <mailboxId>`), show it if there is one, and agree the new text and dates with the person. Send its `once_per_sender_days` along (`--once-per-sender-days`): left out it becomes 7. Only the mailbox's owner can set the reply.

### 10. Give an agent Bot a public URL (Bot URL)

Whoever holds a key can use the Bot, and the Bot acts on your computer. **All holders share one conversation with it, the owner's too: each can read what the others wrote and under which key name.** Say that first, create the URL and hand out keys only when the person asked for it, and for strangers use a Bot of its own.

1. `hoody -c <computerId> agent bots get --id <botId> -o json` — read the Bot's `realm`, `id` and `uid` (see `agent` Example 1); it looks in the agent's current realm only, so for a Bot of another realm name that one (`--agent-realm <realm>`), and check that the answer is the Bot the person means
2. `hoody boturls label suggest` (optional: a free label, not reserved until you create with it).
3. `hoody boturls create --computer-id <computerId> --bot-realm <realm> --bot-id <id> --bot-uid <uid> [--label <label>]` — no keys yet
4. `hoody boturls get <id>` — poll until `propagation.state` is `applied` (callers see a change about 11 seconds later); poll again after each key you mint, rotate or revoke
5. `hoody boturls keys create <id> --name <person>` — one named key per person; the secret is in this answer only. A login-session caller whose account has 2FA (with its API-key requirement on, the default) must send an unused `--otp-code <code>` here, on a key rotate, on a repoint, on a Bot URL update that turns it, its visitors, web pages or embedding on or sends limits, and on a key update that resumes the key, allows files or sends an allowlist or expiry (limits, allowlist and expiry also when they get tighter), else `400 OTP_REQUIRED`; a caller with an `hdy_` auth token needs none
6. One key: `hoody boturls keys update <id> <key_id> --no-enabled` pauses it (`--enabled` resumes; also name, IPv4 allowlist, expiry, notes); `hoody boturls keys rotate <id> <key_id> -y` replaces its secret; `hoody boturls keys revoke <id> <key_id> -y` ends it for good (`hoody boturls keys revoke <id> --all -y`: every key). `--files` on `keys create` or `keys update` (`--no-files` on `keys update` takes it back) lets the holder send files to the Bot; off by default, turn it on only when the person asked for it
7. The whole URL, each only when the person asked for it (the emergency stop, the delete and revoking every key at once also remove every Bot-to-Bot pair answered through this URL):
   - off: `hoody boturls update <id> --no-enabled` (on: `--enabled`; also browser access, limits)
   - another Bot behind the same label (every key holder then talks to that one; the Bot-to-Bot pairs of the Bot it served before end, also those in which that Bot asks): `hoody boturls repoint <id> --computer-id <computerId> --bot-realm <realm> --bot-id <botId> --bot-uid <uid>`
   - emergency stop, off and every key revoked for good (what the Bot already started keeps running): `hoody boturls panic <id> -y`
   - URL and keys gone for good, and every Bot-to-Bot pair in which its Bot asks: `hoody boturls delete <id> -y`

- 409 `BOT_URL_EXISTS`: that Bot has a URL already. Use it and add a key if its `computer_id` is the Bot's computer; else a key opens the Bot on that other one: ask before you repoint it. If its `visitors_enabled` is `false` (so after a Bot-to-Bot pair made it), no key works: ask before you turn it on (`hoody boturls update <id> --visitors-enabled`), because its earlier keys then work too.
- A caller needs no Hoody login: it sends a key to the Bot URL (`BotUrlClient` in the SDK, `hoody boturls ask <url> "…"` in the CLI, or plain HTTPS). End to end: page `agent`, Example 4. For callers: the `## Bot URLs` appendix section.

### 11. Outgoing network, firewall, shared folders

These change what the computer can reach and who can reach it: read the present state first (`hoody -c <computerId> network get`, `hoody -c <computerId> firewall rules list`), and change only what the person asked for.

1. Send all outgoing traffic through a proxy: `hoody -c <computerId> network update --type socks5 --proxy-url socks5://<user>:<password>@<host>:1080` (`block` as the type cuts off all of it). It works at once, without a start. Switch it off: `hoody -c <computerId> network stop -y` (on again: `hoody -c <computerId> network start`); the computer then goes out directly, with the server's own address. One such change every 10 seconds, else 429 with `Retry-After`.
   - Is another route set already? Say so and wait.
   - The proxy's address holds a password: read it from a variable or a file, never show it.
   - Try the proxy before you set it, with one request: `curl -sSf -x "$PROXY" https://ip.hoody.com | jq -er .data.ip` prints the address others will see. No answer: do not set it.
   - Set it from another machine, not from this computer: with a proxy that fails, the computer has no connection.
   - Afterwards run `curl -sSf https://ip.hoody.com | jq -er .data.ip` on the computer (`hoody shell <computerId> -- …`) and tell the person the address. If it is still the old one, say that too.
2. Firewall: `hoody -c <computerId> firewall egress create --action drop --protocol tcp --destination <ip> --destination-port 443 --description "…"`; incoming: `hoody -c <computerId> firewall ingress create --action drop --protocol tcp --source <ip> --destination-port 443 --description "…"`. `drop` and `reject` win over `allow`, traffic no rule names is allowed, and such a rule can also cut off a tunnel. Remove your rule by naming the same fields: `hoody -c <computerId> firewall egress delete --action drop --protocol tcp --destination <ip> --destination-port 443 --description "…" -y` (`firewall ingress delete` with `--source`). With fewer fields the first rule that matches goes, perhaps not yours; `--all` without fields removes every rule of that direction. `hoody firewall reset` is no safe default: it deletes every rule of both directions, and all they blocked is open again. Write the rules down first, say what opens, and wait for the yes.
3. Share a folder with another computer: `hoody -c <sourceComputerId> storage shares create --source-path /home/user/data --target-computer <computerId> --mode readonly -o json`. With `readwrite` the others can change and delete your files. A project as the target means every present and future computer of it, except the source itself and those that unmounted it; a share of the same folder made for one computer goes before it there, with its own mode. New files made through a `readwrite` share belong to the user id 95000 on the source computer: `user` there may need `sudo` to change them. The answer's `mount_path` (`/hoody/shares/…`) is where it appears.
   - Share a folder that exists: a file or a missing folder also answers success, and the other side then sees nothing of it. Sharing starts by itself when a folder of that name appears, so delete a share made by mistake, after the yes of the next point. Look at `status_message` of the share and at the contents on the receiving computer.
   - **Pausing or deleting a share, or making it read-only again, can restart every running computer that has it mounted (unmounting: the one that unmounts), at once and without a clean shutdown:** programs, terminals and VMs there end, and unsaved work is lost. Name those computers to the person and wait for the yes. A success answer can come before the folder is gone, and another share of the same folder (to the whole project, for one) still gives access, perhaps to write: list the shares and look on the receiving computer before you call it closed.
4. On the receiving computer: `hoody -c <computerId> storage computers incoming list`, `hoody -c <computerId> storage incoming mount <shareId>`, `hoody -c <computerId> storage incoming unmount <shareId>`. Every share your whole account receives: `hoody storage incoming list`.
5. Pause a share: `hoody -c <sourceComputerId> storage shares update <shareId> --no-enabled` (`--enabled false` is refused as an extra argument). End it: `hoody storage shares delete <shareId> -y`. Read one: `hoody -c <sourceComputerId> storage shares get <shareId>`.

### 12. Mint a long-lived auth token (unattended automation only); a lost device or leaked token

**A key for a program or an AI is small:** what the job needs, no money, no deleting, and an end 90 days from today if nothing else is said. It can be limited to a project that has a realm of its own, not to one computer; that limit alone doesn't stop it from spending. Save it where only the person can read it, or straight into the secrets of the repository, and name the place, not the key. To replace one: make the new one, test it, then end the old one. An account for an AI on a Git server may read and open pull requests, not change the main branch. Did you sign in only to make a key? End that sign-in afterwards, and only that one: `hoody auth sessions revoke current -y`. Did the sign-in exist before you came? Leave it.

1. `hoody auth tokens create --alias <name> --permission-template read_only --expires-at "$(date -u -d '+90 days' +%FT%TZ)"`. Templates: `read_only`, `dev_team`, `finance_team`, `external_customer`, `full_access`; what each may do: `hoody auth tokens templates list` (from a login session). Take the one with the least the job needs, or send single permissions instead (a template overrides them): what you do not name is refused. Only list and read computers, nothing else: `hoody auth tokens create --alias <name> --permissions-computers-read` with the same expiry. The list has each computer's address: without access rules, whoever holds such a token can open the computers. For one realm only, add `--realm-ids <realmId>` to this call: added later (step 3), the token is not limited until then. It then works only at `https://<realmId>.api.hoody.com`. **Made from a sign-in without a template or permissions it gets `full_access`, without an expiry it never ends (unless `deny_reauthorization` is set).** Made by another token it gets at most that token's rights and always ends, no later than that token and after 90 days at most. A later end is refused: leave it out there, and it gets the latest date allowed. The answer shows the token once: store it at once.
2. `hoody auth tokens list`
3. Realms: `hoody auth tokens realms add <id> <realmId>` / `hoody auth tokens realms remove <id> <realmId> -y`. A token without realms reaches all of them; from the first one you add it reaches only those added, for good
4. `hoody auth tokens copy <id>` — a copy with its own secret: same permissions, realms and IP whitelist. From a login session it also keeps the expiry (an expired one is refused until you give `expires_at`); made with an auth token, the copy gets the latest expiry that token may give, which can be later than the original's: send `--expires-at`
5. `hoody auth tokens delete <id> -y` — whatever uses that token stops working, and so does every token made using it. A copy made from a login session has its own secret and keeps working
6. A lost or stolen device: sign out every other device with `hoody auth sessions revoke --others -y` (one only: `hoody auth sessions list`, then `hoody auth sessions revoke <sessionId> -y`). It ends no auth token: delete each one that was on the device (steps 2 and 5), the others keep working. Works only from a login session. If the password was saved there, a new password too: that ends every sign-in, this one as well, so say it first.
7. A leaked token, from a login session: find it by `alias` (step 2; `prefix` is the same on all of them) or by the `token.id` that `hoody auth tokens get`, called with that token, answers. Several fit: ask. Then copy it (step 4), then at once delete the old one (step 5). Put the new one wherever the old one was.

From a login session of an account with 2FA, steps 1, 3 and 4 also need a code (`--otp-code <code>`) while its token gate is on, which it is by default: else `400 OTP_REQUIRED`.

### 13. Set up 2FA

Only when the person asked for it: steps 1 to 3 set it up, each of 4 to 6 needs its own request. All of this takes a login session (or account-password HTTP Basic auth); an auth token is refused with 403.

1. `hoody auth 2fa setup start` — needs the password (`--password-stdin -o json`, without `-o json` you see none of this; or the person runs it without the flag in their own terminal and types it at the masked prompt). It returns `qr_code`, `manual_entry_key` and `backup_codes`. The person adds the QR code or the key to the authenticator app on their phone and saves the backup codes now: they are shown only once. Then ask for the app's 6-digit code
2. `hoody auth 2fa setup confirm` — needs the OTP code (`--code <code>`). It signs out the other sessions and replaces your own token pair, so the old pair stops working. The CLI saves the new pair in your saved sign-in. Signed out at the next command? Sign in again.
3. `hoody auth 2fa status`
4. `hoody auth 2fa backupcodes rotate` — needs password + a **6-digit TOTP only** (a backup code fails with 422): `--password-stdin --code <code> -y -o json` (without `-o json` you see no codes); the old codes stop working, so give the person the new `backup_codes` at once
5. `hoody auth 2fa tokengate enable` / `hoody auth 2fa tokengate disable` — turning it off from a login session needs the password and a code: `--password <password> --otp-code <code>`
6. `hoody auth 2fa disable` — needs password + OTP **or** backup code (the switches of step 4); it signs out the other sessions and replaces your token pair as in step 2

### 14. Vault, pools, inbox

**Vault**: small values of the account, readable from every computer that is signed in.

- Store: `hoody vault set <key> --value "$VALUE" --if-none-match '*'`. With that condition an existing key is refused (412) and stays; without it, the old value is replaced. Values are stored as sent: encrypt a password or an API key yourself first, or tell the person that it is stored readable. A secret typed into a command stays in the shell history: `read -rs VALUE` first.
- Read: `VALUE=$(hoody vault get <key> -o json | jq -er .value)`. All names: `hoody vault list`. Each realm has its own keys: read where you stored. An auth token needs `vault_access: true` and `resources.vault`, else 403.
- Delete one: `hoody vault delete <key> -y`, gone for good. `hoody vault clear` deletes every key of the realm: show the names and wait for the yes.

**Pools**: `hoody pools members remove`, also to leave a pool yourself, stops that member's computers on servers they can no longer use, at once and without a clean shutdown. They cannot be started there again; their proxy aliases there are deleted and their shares switched off. A server that the member rents leaves the pool with them, and the others' computers on it stop in the same way. Name all this to the person and wait for the yes. `hoody pools invitations accept` and `hoody pools invitations reject` take the `pool_id` of the invitation, not its `id`.

Pools, events and activity: see the Reference. The notification inbox is not: `hoody inbox list` needs `resources.read_account` on the token (403 without it; every template but `full_access` denies it) and refuses a token restricted to realms even with it (a login session reads it), and `hoody inbox markread` / `hoody inbox markread --all` refuse EVERY auth token. `hoody inbox summary get` (unread count and newest position, no bodies) is gated like `hoody inbox list`. `hoody inbox announcements list` needs no auth, but returns only public announcements.

**Which program was that?** Each row of the account's activity (`hoody activity list -o json`) has the `user_agent` of the request, `null` for a token without `resources.read_account`. To tell programs apart, give each its own `User-Agent` header, with curl `-A 'nightly-backup/1.0'`. Show the change to a person's script before you save it, and do not run the script for it.

### 15. Give an app a short public address

**The yes.** "Put it online" is the explicit yes, for the name too. Has the app an address already? Use that one. "Give me a link to my app" is no such yes: `SKILL-CLI.md § User-hosted services`, "Give a checked link".

**Look first at what a visitor gets.** For a site of files go through the list of them; for an app open each page and data address. Point out the files visitors shouldn't see, and leave them out of the served folder. Stop and ask only if something would become public that no visitor should read; judge that by what the thing is. Afterwards open the public address, and check that the owner's page asks for its login. Does it take entries? First "An app that people use", 7 (`SKILL-CLI.md § User-hosted services`).

**The name** is one a person would choose: what the thing is, with the project's name if you know it, such as `acme-status` or `acme-docs`, never random characters. Taken or reserved: the nearest fitting one, don't ask.

**Then say** the address, that everyone who has it can open it, and what they can do there. Say "call it …" for another name. A name cannot be changed: make a second address with the new name, when it is `live` switch the old one off, and say that links to the old one stop working.

The access rules of the computer apply to the address: set those first when the app is not for everyone (workflow 2). A Vite development server refuses the new name with `403` until it stands in its allowed hosts (`SKILL-CLI.md § User-hosted services`, "Serve it reliably"). Other customers' addresses are on the same domain, which browsers treat as one site: use `__Host-` cookie names and CSRF tokens, and the user's own domain for sign-ins or payments.

1. `hoody addresses limits get` — while `enabled` is `false`, addresses are not available: do not create one, take a proxy alias instead (workflow 2, b), saying so (disable, detach and delete still work). `403`: read its `message`. If this token may not manage addresses, try a proxy alias in the same way and say so; a `403` there: tell the person what its `message` says. `total`, `used`, `changes_left` and `domains` say what is possible (a domain with `usable: false` takes no new address from this account now; its `reason` is `plan`, `full` or `unavailable`). Take every number from here
2. `hoody addresses create` — `hoody addresses create acme-status -c <computerId> --port 3000 --domain hoody.link` (add `--protocol https` when the app itself speaks TLS), or `--path /hello` instead of `--port` for one script. Without the domain the first usable one is taken; the answer's `url` is the address
3. `hoody addresses get` — read every few seconds while `state` is `getting_ready` (normally about 3 minutes); open the address at `live`, at any other state stop and tell the person
4. `hoody addresses update` — another `--port` or `--path`; `hoody addresses attach <address> -c <computerId>` moves it to another computer (on another server, follow `move` until it is `null` and keep the old computer running until then; at the phase `cancelled` stop waiting, but keep the old computer running: the move did not happen, and `reason` says why); `hoody addresses move cancel` while `move.can_cancel` is `true`
5. `hoody addresses disable` / `hoody addresses enable` / `hoody addresses detach` / `hoody addresses delete`

Every call that changes an address counts as a change. Switching off, detaching and deleting always work, but with `changes_left` at 0 they cannot be undone before `next_change_at`, and with 1 left the wait can be up to 24 hours: tell the user first. These three and a move act on new visits, within a few minutes. A WebSocket or download that is already open goes on (after a move on the old computer) until one side closes it or the app has sent nothing for 24 hours: to end it at once, stop the app. Deleting a project ends its addresses; the names stay the user's. A token limited to realms cannot bring back a deleted or detached address: switch it off instead.

A create can work although its answer gets lost. In a script, make the key yourself and pass it: `KEY=$(uuidgen)`, then `hoody addresses create -c <computerId> --port 3000 --idempotency-key "$KEY"`. Without it the CLI makes one, and prints it only on stderr when the outcome is unclear. After such a failure, run the same command with the same key. A new key can make a second address.

## Quirks & gotchas

- `hoody logout` clears the sign-in saved on this machine, which stays valid until you end it (workflow 12), and tries to take back the sign-in keys that the terminal Hub made for agents (stderr says when it could not; with `--token` or a token in the environment it does not try); with `--no-save` both stay as they are; `hoody logout --all` (it ends with 1, before 1.0.13 with 0, when the others may still be open: stderr says why) ends every login session of the account, not just this one: only when the person asked for it. Called with an auth token it ends none. Long-lived auth tokens keep working (`hoody auth tokens delete` ends one).
- `hoody auth refresh`: a refresh token works once, and each refresh replaces both tokens. Never use the old one again: that is a 401, and more than 30 seconds after its first use it also ends that login session (the account's other sessions stay). It uses the saved refresh token, or the one given with `--refresh-token`.
- `hoody computers proxy services list` names only programs in the computer's rules or hooks: `[]` means that none is named there, not that no kit runs or that everybody gets in.
- A second signup answers `200` and cannot fix a mistyped password. For a new password: `hoody auth password recover` → `hoody auth password reset`. Do NOT sign up again, also not to probe; `hoody auth password recover` and `hoody auth email verification send` too answer 200 whether or not the account exists.
- The `timeout` (seconds, at most 600) of `hoody computers stop` and `hoody computers restart` is the time for a clean shutdown before the forced one, so the operation may run up to 420 s longer; on start, pause and resume it caps the operation itself.
- Which computer: `hoody computers get`, `update`, `copy`, `sync`, `stats`, `start`, `stop`, `restart`, `pause` and `resume` take its id as the first argument, else from `-c`, `$HOODY_COMPUTER`, `$HOODY_COMPUTER_ID` (then the older `$HOODY_CONTAINER`, `$HOODY_CONTAINER_ID`), else the saved computer (`hoody use`). `hoody computers delete <computerId>` always needs it typed. Commands whose help says `Requires: --computer (-c)` go the same way, without the argument.
- With exactly one usable server, `hoody computers create` fills `--server-id` itself.
- `hoody computers default set` makes a computer the account's default computer, the one `hoody login` selects; `hoody computers default candidates list` says which of your computers can become it, and why not (both only from a sign-in session on the base host). `hoody local defaults set computer <id>` is another thing: only this CLI profile's target when neither `-c` nor the variable is given.
- A snapshot's `name` is made from its `alias`: only letters, digits, `_` and `-` stay, none of `-` and `_` at the ends, at most 64 characters. Exactly 1 character left, or a control or invisible character in the alias, is a 400; with no alias, or nothing left of it, the name is `snap-YYYYMMDD-HHMMSS` (UTC). `hoody snapshots alias set` takes the `name` too.
- `hoody snapshots create` needs the computer `running` or `stopped` (else 400). `hoody snapshots list` returns the cap as `max_snapshots`: by default 2 on a free server, the plan's number on a paid subserver, 1000 on others.
- `hoody auth email verify` takes the `--link-token` of the mail, no email address. With `response_mode` `intent` it needs a PKCE `code_challenge` and returns `auth_intent_token`. If 2FA is on, it returns `requires_2fa: true` and a `temp_token` for `hoody auth 2fa verify`, which needs that token and the code, no session.
- Bot URLs are owner-only: the project owner manages them, a project member gets `403 BOT_URL_OWNER_ONLY`, and a Bot URL that is not yours is `404 BOT_URL_NOT_FOUND`. An auth token needs the `resources.bot_urls` permission, and on a realm URL (`https://{realmId}.api.hoody.com`) the Bot's `realm` on create or `hoody boturls repoint` must be that realm (`BOT_REALM_INVALID` otherwise), and a Bot URL created in another realm answers `404 BOT_URL_NOT_FOUND` there; a `global` Bot is managed from the base host.
- Limits: one Bot URL per Bot, 20 keys per Bot URL, paused and expired ones included, until they are revoked (`400 BOT_KEY_LIMIT`), 40 new keys per Bot URL and 200 per account in 24 hours, revoked ones included (`429 BOT_KEY_CREATE_THROTTLED`), 10 new Bot URLs an hour per account (`429 BOT_LABEL_THROTTLED`), one move to a computer on another server a minute per Bot URL and 30 an hour per account (`429 BOT_URL_REPOINT_COOLDOWN`), a number per server that its plan sets (`400 SERVER_BOT_URL_LIMIT` with `data.max` and `data.used`), and 30 Bot URL writes a minute (`429` with `Retry-After`).
- A Bot URL label is 8 to 48 characters of `a-z`, `0-9` and single hyphens, starting with a letter and ending with a letter or digit, checked exactly as sent. `409 BOT_LABEL_RESERVED`: a reserved word. `409 BOT_LABEL_TAKEN`: used before, even by a deleted Bot URL.
- A key's secret (`hbk_…`) is returned only by `hoody boturls keys create` and `hoody boturls keys rotate` (as `data.secret`, with ready calls: `curl`, `curl_chat`, `curl_mcp`) and can never be read again; every Bot URL view also has `connect`, the address for each kind of client (`chat_page`, `guide`, `openai_base_url`, `anthropic_base_url`, `mcp_url`) and the `key_header` that carries a key; `get` and `list` show only the key's 12-character `prefix`. A rotate keeps the id and settings; a revoked key answers `404 BOT_KEY_NOT_FOUND`. Key names are 1 to 32 characters, unique per Bot URL ignoring case (`409 BOT_KEY_NAME_TAKEN`); `ipv4_allow` takes at most 32 IPv4 addresses or canonical CIDRs, never IPv6 (`400 BOT_IPV4_INVALID`).
- To reopen after `hoody boturls panic`, turn the URL on again and mint new keys. `status` is `active`, `disabled`, `detached` or `frozen` (cannot be turned on or re-pointed: `409 BOT_URL_FROZEN`). A caller with a valid key on a URL that is not `active` gets `403 bot_disabled`; a missing, unknown or revoked key gets `401 key_invalid` first. With Visitors off (a paired Bot excepted) or Bot URLs off on the platform, every call gets `403 bot_disabled`, whatever its key, also on an `active` URL. `GET /` (the Bot's page) and `GET /SKILL.md` need no key and keep answering on a switched-off URL, unless its Visitors switch (`visitors_enabled`) is off too or Bot URLs are off on the platform. A delete answers `{ data: { id, state: 'removed' }, propagation }`: only that answer tells how far the removal is, the 404 of `hoody boturls get` afterwards proves nothing. `applied` covers publication only: the address of a new or re-pointed Bot URL can take a little longer to resolve, so check that `GET /v1/models` with the first key answers before you hand it out.
- Deleting a computer does not delete its Bot URL: it is detached (label, URL and keys kept, callers refused) until you `hoody boturls repoint` it at a Bot in another computer you own, and the Bot-to-Bot pairs of its Bots are gone for good; deleting the project or the account removes it. While Bot URLs are off on the platform, creating, suggesting a label, turning on and re-pointing answer `503 BOTS_DISABLED` (`url`, `connect` and the ready calls can be `null`); reads, settings, delete, keys and panic keep working.
- Calls to a Bot URL, refused ones included, are in the computer's proxy logs under `serviceName=bots`: path, result code, and the key's id and name once a key matched; no bodies or keys. Read them with `proxyLogs`; the `X-Request-Id` of a call is the row's `traceId`. A detached URL leaves no row, and a missing row does not prove that no call was made.
- Paid subservers: 409 `IDEMPOTENCY_INTENT_MISMATCH` means that the request under this key changed (also `region` added or removed), or that it was first sent from another host (the base domain or a realm): resend it unchanged from there. A `500` saying the result is not known yet counts as a lost answer: same key. `available` in `hoody servers plans regions list` does not count the account's paid subserver limit; the quote does.
- Automatic renewal of a domain: it charges the wallet 35 days before the expiry, unless another lead time is set. Turned on later than that, it charges within the hour (`renews_within_hour` in the answer). Say the renewal price and the day of the charge first, and ask.
- Moving a domain to another registrar: when it has moved, Hoody stops serving its DNS, so its website and email stop too. Before the transfer code is used, make the records of `hoody domains dns list` at another DNS provider and move the nameservers there (not if the domain already uses other nameservers: then leave them as they are). Whoever has the code can take the domain: ask before you request it, and show it to nobody but the person.
- Nameservers of a domain: ask before you change them, a missing record takes down the website or the email. To another DNS provider: first make every record of `hoody domains dns list` there, then switch. Back to Hoody: only the records kept at Hoody count, none is copied from the other provider. Write those down first. No TXT over 255 bytes fits here, such as a long DKIM key; some domains also take fewer kinds (`dns.record_types` of `hoody domains get`) and only 20 records in all: if one would not fit, tell the person before the switch. Then switch, and add the missing ones at once: before the switch Hoody takes no changes.
- Hoody Email, AI filter: switched on with `hoody mail aifilter set`, an AI reads each mail of that direction and the owner's AI credit pays for it, every time. Say so and ask first.
- Hoody Email, gone for good: `hoody mail subdomain set` (a rename), `hoody mail subdomain delete` and `hoody mail domains remove` end every address on the old name for good, also if you add the same domain again. A subdomain's old name can never be taken again, not by you either. Show the person these addresses and ask first. A mailbox with its main address there blocks the call. Deleted along with it, that mailbox cannot be restored, not even within 7 days: export its mail first. After setting or deleting the subdomain, the next one can be set only 30 days later.
- Hoody Email, addresses: on `hoody mail addresses create` an `alias` needs `local_part`; only a `throwaway` gets a generated name. `expires_at` must be in the future (also on `hoody mail addresses update`), and a primary address takes none. An expired address is gone for good, no later date brings it back: to stop one for a while, set its `state` to `paused`; an `expires_at` it already has still runs, so remove that or move it later. Each refusal is 400 `MAIL_INVALID`; an expired address answers 404.
- Hoody Email, CLI output: `hoody mail messages get`, `hoody mail messages list` and `hoody mail threads get` print no message text (the `snippet`; on `hoody mail messages get` also `text`, `codes` and `links`) without `--with-body`, and `hoody mail messages viewlink create` no link without `--with-link`. `hoody mail hooks create` and `hoody mail hooks secret rotate` exit 1, nothing sent, without `--with-secret` (unless a person is at a terminal). `hoody mail messages download`, `hoody mail messages attachments download` and `hoody mail exports download` exit 1 without `--out-file <file>` (`--out-file -` for standard output); an existing file is replaced without asking, so take a new name.

## Common errors

- 400 `filter must be valid JSON` / `filter must be a JSON object` — a list's `filter` is no JSON object. On lists that allow only some columns, such as `hoody wallet transactions list` and `hoody wallet invoices list`, an unknown column or operator is also 400.
- 403 — missing permission row or `resources.*` flag. Inside a Hoody Agent chat, if this command ran beside others, run only this one once more, alone in its call: beside others it gets no login of its own. Refused alone: this chat may not do it. Stop and say so. 404 — missing resource, or one you may not see.
- 428: a write to access rules, proxy settings or proxy hooks without its version (`If-Match`). 412: the version is malformed, or somebody changed it since: read again, and send your change with the current version only if it still fits. Never send an old whole set of rules over newer ones: ask the person. `hoody computers update` and a vault write answer 412 `PRECONDITION_FAILED` when a condition you sent no longer holds. `hoody computers update` answers 412 `REALM_IDS_CHANGED` when you sent `--expected-realm-ids` and the computer's realms have changed since. A failed vault `If-None-Match: *` means the key already exists; a failed vault `If-Match` can mean the key was deleted.
- 429 — too many sign-ups or session refreshes, or a sign-in after many failed attempts. Wait `Retry-After` when it is present.
- `NAME_NOT_ALLOWED` (a name that disguises a brand or authority word, like `adm1n-box`) also comes from `hoody computers copy` and a rename with `hoody computers update`. `hoody computers update` answers 429 `SSH_KEY_CHANGE_COOLDOWN` or `RAMDISK_CHANGE_COOLDOWN` after several SSH key changes or ramdisk switches: wait `Retry-After` seconds. Removing the key, turning the ramdisk off and changing other settings are never held.
- 400 `Polling transport is not supported; use the websocket transport` — the `events` socket: connect with `transports: ['websocket']`.
- Bot URL writes, besides the names in Quirks: 400 `BOT_FIELD_INVALID` (`data.field` names it; as a 409, the computer's state cannot hold a Bot URL or it is not on a server yet), `BOT_LABEL_INVALID`; 404 `COMPUTER_NOT_FOUND` (missing and not yours look the same); 409 `SUBSERVER_DORMANT`; any 429: wait `Retry-After`, for keys it can be hours (`BOT_LABEL_THROTTLED` has none: wait an hour); 503 `BOT_LABEL_GENERATION_FAILED` (retry).
- Address writes: 400 `ADDRESS_NAME_INVALID`, `ADDRESS_PORT_RESERVED` (a built-in program of the computer uses that port, 4000, 5601 and 8501 among them: run the app on another port, for example 3000; for a Hoody program itself use a proxy alias), `ADDRESS_FIELD_INVALID` (`data.field` names it; a script path takes no `%`); 409 `ADDRESS_NAME_TAKEN` and `ADDRESS_NAME_RESERVED` (take the nearest fitting name), `ADDRESS_LIMIT_REACHED` (take an alias, workflow 2, b), `ADDRESS_MOVE_IN_PROGRESS` (wait until `move` is `null` or its phase is `cancelled`), `ADDRESS_FROZEN` (Hoody switched it off: the user contacts support); 429 `ADDRESS_CHANGE_LIMIT` (`data.retry_at` says when; do not retry before); 503 `ADDRESSES_DISABLED` (switched off on the platform) and `ADDRESS_DOMAIN_FULL` (no new addresses for now: take an alias, workflow 2, b, and say so; existing ones keep working).
- Paid subserver region: 400 `PAID_REGION_UNKNOWN` (`region` is not a code from `hoody servers plans regions list`); 409 `SUBSCRIPTION_REGION_FIXED` (an upgrade named another region: leave `region` out).

## Related namespaces

- `agent` Bots — a Bot URL (`botUrls`) gives one of the agent's Bots a public address; `agent` Example 4 runs the flow, and the appendix `## Bot URLs` section is the caller reference.
- `proxyLogs` — who called a computer's addresses.
- `tunnel` — its URLs are gated by proxy permissions and given friendly names by proxy aliases (an exposed application: `program: 'http'` plus `port`); proxy hooks apply to the kit's admin/connect URL. A computer firewall rule that drops or rejects traffic can block it too.
- `notifications` — alerts from a computer; the account's inbox is here.

## Examples

### 1. A website from A to Z: find and buy a name, build it, https, email on it

The parts work alone too: for a name the person has at Hoody already, start at "Build it" or "Email".

**A login or token limited to realms (one realm too) cannot do this alone.** Every `domains` call, and adding an email domain or an address on it, is refused there with 403. It can build and serve the site and, once Hoody Email is on for the account (404 `Mail account`: the owner switches it on), make a mailbox on a domain of Hoody. Do that part. A free address meanwhile (`https://<name>.hoody.link`, workflow 15) is not what they asked for: only after their yes to it. Tell the person that the account owner has to do the rest with a login or token for the whole account: check the wallet (balances are refused to you too), buy the name, point it, add the email domain. Filling the wallet needs a login, not a token. An auth token also needs the permissions `domains.read`, `domains.purchase`, `domains.manage` and `resources.proxy_aliases`, `resources.read_account` to save a contact, and the `mail` ones for the email part.

**Find a name and its price.** This buys nothing. Prices are in US cents.

```bash
# Replace these placeholders with the names you want (.example cannot be registered).
hoody domains check my-app.example,myapp.example,my-app-hq.example -o json   # up to 10 names; prices per year
hoody domains check my-app.example -o json      # the chosen one alone: available, and price_checked true
hoody domains quote my-app.example -o json      # total_cents, renewal_charge_cents, agreement_url, wallet_coverage
hoody domains contacts list -o json             # the owner's details, if some are saved
```

**Say what it is and what it costs.** In one message: the name, the price now (`total_cents`), the price of each later year (`renewal_charge_cents`), that it renews from the wallet by itself unless they do not want that, the link to the registration agreement (`agreement_url`), which the owner accepts, and whose name, address, email and phone the domain gets. Never make up these details: ask for what is missing. `wallet_coverage: covers_nothing`: the wallet has to be filled first (workflow 7, step 1).

**Then buy.** The highest price goes with the order, in cents: above it nothing is bought. It does not hold for later renewals: if the person named a limit and one renewal is above it (`renewal_charge_cents`, times the ending's shortest term in years, `min_years` in `hoody domains tlds get`: .ai renews for 2 at once), ask whether to buy without renewal. Such an ending is also sold only for at least that many years: give the term with the quote and the same one with the order (`--years 2`), else it is refused.

**In the Hoody Agent's chat the card is the yes, to price and agreement.** Nothing is bought before the person allows it there, so don't ask for a yes in the chat as well.

Only an order sent as a command of its own in the chat shows the card. From a program, a script file or a scheduled job none appears: ask for the yes in the chat first.

**Any other AI, or not sure:** ask in the chat, and order only when the person has said yes.

```bash
# only if no contact is saved: the owner's real details, from the person
hoody domains contacts create --label Me --first-name "<first>" --last-name "<last>" --email <email> \
  --phone +1.4165550123 --address1 "<street and number>" --city "<city>" --postal-code "<code>" --country <CA> -o json
hoody domains register my-app.example --contact-id <contactId> --accept-registration-agreement \
  --max-charge-cents <total_cents> --idempotency-key buy-my-app-example-1 --until-done --timeout 90s -y -o json   # no renewal: --no-auto-renew
hoody domains verification get my-app.example -o json
```

- Lost answer: send the same order again, unchanged and with the same key. If the first one arrived, you get that order back and nothing more is charged.
- `outcome_pending: true` or `waiting_registry`: it may be paid already. Read the order again (`hoody domains orders list`) and never order with a new key. A `failed` order is refunded in full.
- Verification `pending`: the owner has to open the link in the email that went to `email_masked`. Without that the domain stops working after `deadline_at`. Send it again: `hoody domains verification send <domain>`, at most once in 15 minutes and 5 times in 24 hours.
- `REGISTRATION_AGREEMENT_REQUIRED` with the field `accept_public_whois`: with this ending the owner's details can be seen by everyone. Ask before you send `--accept-public-whois`, with a new key (this order was refused, nothing was charged), or offer another ending.

**Build it, then put it on the name.** The pages go into `/home/user/site` on the computer, a folder with nothing private in it. Make it new and put the finished pages there first (page `files`). If it is there already, take a new name in every line below: everything in the folder becomes public. The computer's access rules hold for the domain too: a site for everyone must not have a password on that port. Point the name only at a finished page the person wants everyone to see; anything else: workflow 2 first. Does the name show a site already (`point` of `hoody domains get` is not null)? That one is replaced without a question: tell the person and get the yes first.

```bash
ID=$(hoody -c "$C" daemon programs create --name web --user user --boot --cwd /home/user/site --ready-port 8080 \
  --command 'python3 -m http.server 8080 --directory /home/user/site' -o json | jq -er .program.id) &&
hoody -c "$C" daemon programs start "$ID" --if-not-running --wait --timeout 20 &&
curl -fsSL "$(hoody -c "$C" open http 8080 --url)" | grep -F '<title of the page>'
```

Only when that printed the title:

```bash
hoody domains point my-app.example --computer-id <computerId> --port 8080 -y -o json
```

Inside a Hoody Agent chat this command can be refused: then the person points the domain in the Hub, or runs it in a terminal of their own.

Only when that worked:

```bash
for i in $(seq 10); do curl -fsS https://www.my-app.example/ | grep -F '<title of the page>' && break; sleep 10; done | grep .   # prints the title, or fails
```

- The site is at `https://www.<domain>/`; the DNS records and the certificate are made for you. The first minutes can bring no answer or 503: run the last check again, change nothing. The bare `<domain>` leads there only if the answer's `point.apex` is `redirect`; if not, give the person the address with `www`.
- `waiting_dns`, or records in the way: workflow 2.

**Email on the name.** Does the domain already get email somewhere else? Then its MX records move that here, for every address of the domain: ask first. After the yes add the other records, make a mailbox for each address in use (state `verified` is enough), and only then add Hoody's MX records and right after that list the records again and delete the old MX records of the domain itself (`@`) that the person agreed to, if they are unchanged, each with `hoody domains dns delete <domain> <recordId> --if-match <etag> -y` (the `etag` of that list; each deletion makes a new one, and 412 means read again): with both, mail arrives at either place and the state never becomes `active`. Adding the domain answers its `id`, its `state` and the DNS records it needs.

```bash
hoody mail account get -o json                            # state none: first hoody mail account activate
hoody mail domains add --name my-app.example -o json      # id, state, dns_records
hoody domains dns list my-app.example -o json             # which of these records are there already?
# once for each record that is missing; --priority only for MX. The domain already gets email: MX last, see above
hoody domains dns create my-app.example --type <type> --name <name> --value '<value>' --priority <priority>
hoody mail domains check <mailDomainId> -o json           # at most once a minute per domain and 30 times an hour in all, until state is active (verified is enough for the mailbox, not for mail to outside). At review stop and tell the person review.reason: no check approves it. The domain already gets email: go on at verified, and check for active after the MX change
hoody mail mailboxes create --local-part hello --domain-kind custom --domain-id <mailDomainId> --display-name "My App" -o json
# A test mail: you wrote it, so show text and recipient and wait for yes. Then:
# hoody mail send --mailbox-id <mailboxId> --to <address> --subject "It works" --text "First mail from hello@my-app.example" --idempotency-key first-mail-1 -y
hoody mail messages list --mailbox-id <mailboxId> --folder inbox -o json   # read: message_id of each mail
hoody mail messages get --mailbox-id <mailboxId> --message-id <messageId> --with-body   # without --with-body no text
```

- **The domain's DNS is not at Hoody?** Adding, checking and the mailbox work the same, but the `domains dns` calls do not: give the person the `dns_records` of the answer to enter where their DNS is kept (if the domain already gets email, the MX records last, as above), and check when they have done it.
- The `name` in `dns_records` is the full one; the `domains dns` calls list and take only the part before the domain: `_hoody` for `_hoody.my-app.example`, `@` for the domain itself. Records with `managed_by` are kept by Hoody: leave them.
- `MAIL_DOMAIN_NOT_VERIFIED`: the records are not seen yet, check again later. `MAIL_FEATURE_NOT_INCLUDED`: the plan has no email of this kind; `hoody mail plans list` shows what each plan has.
- State `review`: Hoody looks at the domain first. Tell the person; there is nothing to repair.

At the end tell the person: the address, what was paid, when it renews and for how much, the email address, and what they still have to do (the link in the email to the owner).

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody abusenotices` (3) — Abuse notices: read the notices Hoody sent you about your servers and reply to an open one (list, get, reply)

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody abusenotices get` | read | Show one notice with every message in order | `api.abuseNotices.get` | `hoody abusenotices get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody abusenotices list` | read | List the notices Hoody sent you about servers you own, newest first | `api.abuseNotices.list` | `hoody abusenotices list --page 1 --limit 20` |
| `hoody abusenotices reply` | write | Reply to an open notice (plain text, up to 4,000 characters) | `api.abuseNotices.reply` | `hoody abusenotices reply 64f1a2b3c4d5e6f7a8b9c0d1 --body 'Details go here'` |

### `hoody activity` (2) — HTTP activity logs and access statistics

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody activity list` | read | Get activity logs | `api.activity.list` | `hoody activity list --page 1 --limit 50` |
| `hoody activity stats` | read | Get activity stats | `api.activity.getStats` | `hoody activity stats` |

### `hoody addresses` (13) — Addresses: give your app or an exec script in a computer a short public address on a shared Hoody domain, change what it opens, switch it on or off, move it to another computer

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody addresses attach` | write | Point an address at a computer: move it to another one, or give a detached address a computer again | `api.addresses.update` | `hoody addresses attach <id> --computer-id <computer-id>` |
| `hoody addresses check` | read | Check whether a name is free (this does not reserve it) | `api.addresses.check` | `hoody addresses check my-shop --domain hoody.link` |
| `hoody addresses create` | write | Create an address for your app or an exec script in a computer; without a name it gets a random one | `api.addresses.create` | `hoody addresses create my-shop --computer-id <computer-id> --protocol http --port 3000 --domain hoody.link --enabled` |
| `hoody addresses delete` | destructive | Delete an address; nobody else can get its name, and you can create it again | `api.addresses.delete` | `hoody addresses delete <id>` |
| `hoody addresses detach` | destructive | Take an address off its computer; it opens nothing until you attach it again, and its name stays yours | `api.addresses.detach` | `hoody addresses detach <id>` |
| `hoody addresses disable` | write | Switch an address off for new visits; open connections go on until they close, and its name stays yours | `api.addresses.disable` | `hoody addresses disable <id>` |
| `hoody addresses enable` | write | Switch an address on | `api.addresses.enable` | `hoody addresses enable <id>` |
| `hoody addresses get` | read | Show an address: its state, what it opens, and a move that is running | `api.addresses.get` | `hoody addresses get <id>` |
| `hoody addresses limits get` | read | Show how many addresses, changes and new names you have left, and the domains you can use | `api.addresses.getLimits` | `hoody addresses limits get` |
| `hoody addresses list` | read | List your addresses, newest first | `api.addresses.list` | `hoody addresses list --domain example.com --limit 50` |
| `hoody addresses move cancel` | write | Cancel the move of an address while it is still being prepared; the address stays on its old computer | `api.addresses.cancelMove` | `hoody addresses move cancel <id>` |
| `hoody addresses suggest` | read | Suggest a free random name (this does not reserve it) | `api.addresses.suggest` | `hoody addresses suggest --domain hoody.link` |
| `hoody addresses update` | write | Change what an address opens: another port, or an exec script | `api.addresses.update` | `hoody addresses update <id> --protocol http --port 3000` |

### `hoody ai` (2) — Hoody AI catalog and models

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody ai freeusage get` | read | Show how much of each of your servers' free AI allowance is used | `api.ai.getFreeUsage` | `hoody ai freeusage get` |
| `hoody ai models list` | read | List available AI models (Hoody catalog) | `api.ai.listModels` | `hoody ai models list` |

### `hoody auth` (45) — Authentication, tokens, and 2FA

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody auth 2fa backupcodes rotate` | action | Regenerate Backup Codes | `api.auth.twoFactor.rotateBackupCodes` | `hoody auth 2fa backupcodes rotate --password <password> --code <code>` |
| `hoody auth 2fa disable` | destructive | Disable 2FA | `api.auth.twoFactor.disable` | `hoody auth 2fa disable --password <password> --code <code>` |
| `hoody auth 2fa enrollment undo` | destructive | Undo a two-factor enrollment from the alert email link. Ends every session, clears password and GitHub/Google sign-in, revokes all auth tokens and Bot keys | `api.auth.twoFactor.undoEnrollment` | `hoody auth 2fa enrollment undo --link-token <token>` |
| `hoody auth 2fa setup confirm` | action | Complete 2FA Setup | `api.auth.twoFactor.confirmSetup` | `hoody auth 2fa setup confirm --code <code>` |
| `hoody auth 2fa setup start` | action | Initialize 2FA Setup | `api.auth.twoFactor.startSetup` | `hoody auth 2fa setup start --password <password>` |
| `hoody auth 2fa status` | read | Get 2FA Status | `api.auth.twoFactor.getStatus` | `hoody auth 2fa status` |
| `hoody auth 2fa tokengate disable` | write | Stop requiring a two-factor code from a login session to create or copy auth tokens, create or rotate Bot URL keys, repoint a Bot URL, pair Bots, and for some changes to these and to email (webhooks, forwarding, shared mailboxes) | `api.auth.twoFactor.disableTokenGate` | `hoody auth 2fa tokengate disable --password <password> --otp-code <otp_code>` |
| `hoody auth 2fa tokengate enable` | write | Require a two-factor code from a login session to create or copy auth tokens, create or rotate Bot URL keys, repoint a Bot URL, pair Bots, and for some changes to these and to email (webhooks, forwarding, shared mailboxes) | `api.auth.twoFactor.enableTokenGate` | `hoody auth 2fa tokengate enable` |
| `hoody auth 2fa verify` | action | Verify 2FA Code During Login | `api.auth.twoFactor.verify` | `hoody auth 2fa verify --temp-token <temp_token> --code <code> --response-mode tokens` |
| `hoody auth config get` | read | Show the public sign-in configuration | `api.auth.getConfig` | `hoody auth config get` |
| `hoody auth device poll` | action | Poll for device sign-in tokens and save the session | `api.auth.device.poll` | `hoody auth device poll --device-code <device_code> --code-verifier dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk` |
| `hoody auth device start` | action | Start a device sign-in and print the code to enter in a browser | `api.auth.device.start` | `hoody auth device start --code-challenge E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM` |
| `hoody auth email change cancel` | action | Cancel a pending email change | `api.auth.email.cancelChange` | `hoody auth email change cancel` |
| `hoody auth email change confirm` | write | Confirm an email change with the link token | `api.auth.email.confirmChange` | `hoody auth email change confirm --link-token <token>` |
| `hoody auth email change start` | write | Start changing the account email (needs the password, and a 2FA code when 2FA is on) | `api.auth.email.startChange` | `hoody auth email change start --new-email new.name@example.com --current-password <current_password>` |
| `hoody auth email change undo` | destructive | Undo an email change from the old address. Ends every session, clears password and GitHub/Google sign-in, revokes all auth tokens and Bot keys | `api.auth.email.undoChange` | `hoody auth email change undo --link-token <token>` |
| `hoody auth email disown` | write | Answer a verification email with "I didn't create this account" | `api.auth.email.disown` | `hoody auth email disown --link-token <token>` |
| `hoody auth email verification send` | write | Resend verification email | `api.auth.email.sendVerification` | `hoody auth email verification send --email user@example.com` |
| `hoody auth email verify` | write | Verify email address | `api.auth.email.verify` | `hoody auth email verify --link-token <token> --response-mode tokens` |
| `hoody auth identityclaims create` | action | Issue a signed identity claim bound to an audience | `api.auth.createIdentityClaim` | `hoody auth identityclaims create --audience myapp.example.com --expires-in 3600` |
| `hoody auth oauth authorize` | action | Begin a PKCE authorization with a sign-in intent token | `api.auth.oauth.authorize` | `hoody auth oauth authorize --code-challenge <code_challenge> --redirect-uri <redirect_uri> --token "$AUTH_INTENT_TOKEN"` |
| `hoody auth oauth exchange` | action | Exchange a PKCE authorization code for a session | `api.auth.oauth.exchange` | `hoody auth oauth exchange --code <code> --code-verifier <code_verifier> --redirect-uri <redirect_uri>` |
| `hoody auth oauth intents cancel` | action | Cancel a pending sign-in intent or 2FA temporary token | `api.auth.oauth.cancelIntent` | `hoody auth oauth intents cancel --token "$AUTH_INTENT_TOKEN"` |
| `hoody auth password recover` | write | Request password reset | `api.auth.recoverPassword` | `hoody auth password recover --email user@example.com` |
| `hoody auth password reset` | write | Reset password | `api.auth.resetPassword` | `hoody auth password reset --link-token <token> --password <password>` |
| `hoody auth refresh` | action | Refresh access token | `api.auth.refresh` | `hoody auth refresh --refresh-token <refresh_token>` |
| `hoody auth sessions list` | read | List your sign-in sessions | `api.auth.sessions.list` | `hoody auth sessions list --state active --limit 50` |
| `hoody auth sessions revoke` | destructive | End one sign-in session (use 'current' for this one) | `api.auth.sessions.revoke` | `hoody auth sessions revoke 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody auth sessions revoke` | destructive | End every other sign-in session; this one stays signed in | `api.auth.sessions.revokeOthers` | `hoody auth sessions revoke --others` |
| `hoody auth tokens copy` | write | Copy auth token | `api.auth.tokens.copy` | `hoody auth tokens copy 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |
| `hoody auth tokens create` | write | Create a new auth token | `api.auth.tokens.create` | `hoody auth tokens create --alias clever-dolphin --permission-template read_only` |
| `hoody auth tokens delete` | destructive | Delete auth token; every token made using it stops working too, a copy you made of it while signed in stays | `api.auth.tokens.delete` | `hoody auth tokens delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody auth tokens get` | read | Get the calling auth token (no id) or an auth token by id | `api.auth.tokens.getCurrent` | `hoody auth tokens get` |
| `hoody auth tokens get` | read | Get auth token by id | `api.auth.tokens.get` | `hoody auth tokens get <id>` |
| `hoody auth tokens list` | read | List auth tokens | `api.auth.tokens.list` | `hoody auth tokens list` |
| `hoody auth tokens publicprofiles get` | read | Get auth token public profile by public key | `api.auth.tokens.getPublicProfile` | `hoody auth tokens publicprofiles get 4a1f8c2d3e5b6079a1c2d3e4f50617283940a1b2c3d4e5f60718293a4b5c6d7e` |
| `hoody auth tokens publicprofiles update` | write | Update current auth token public profile | `api.auth.tokens.updatePublicProfile` | `hoody auth tokens publicprofiles update --public-key <public-key>` |
| `hoody auth tokens realms add` | write | Add realm to auth token. A token without realms reaches all; from the first one on, only those added, for good | `api.auth.tokens.addRealm` | `hoody auth tokens realms add 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody auth tokens realms remove` | destructive | Remove realm from auth token | `api.auth.tokens.removeRealm` | `hoody auth tokens realms remove 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody auth tokens revoke` | destructive | Revoke the auth token this CLI is calling with: it and every token made using it stop working at once; a copy you made of it while signed in stays | `api.auth.tokens.revokeCurrent` | `hoody auth tokens revoke` |
| `hoody auth tokens templates list` | read | List auth token permission templates | `api.auth.tokens.listTemplates` | `hoody auth tokens templates list` |
| `hoody auth tokens update` | write | Update auth token; the permission flags you give replace all its scopes | `api.auth.tokens.update` | `hoody auth tokens update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |
| `hoody auth waitlist join` | write | Join the Hoody waitlist |  | `hoody auth waitlist join --email user@example.com` |
| `hoody auth waitlist update` | write | Add interest and role answers to an existing waitlist signup |  | `hoody auth waitlist update --email user@example.com --interest dev --context individual` |
| `hoody auth whoami` | read | Get current user profile | `api.auth.whoami` | `hoody auth whoami` |

### `hoody botpeers` (11) — Bot-to-Bot pairs: let one of your Bots ask another one (messaging, create, list, get, fingerprints, pause, resume, finish, delete)

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody botpeers create` | write | Allow one Bot to ask another (both need messaging on, on two computers) |  | `hoody botpeers create --asker-computer ASKER_COMPUTER_ID --asker-bot-id sales --answerer-computer ANSWERER_COMPUTER_ID --answerer-bot-id support` |
| `hoody botpeers delete` | destructive | Delete a pair (asks first); --cleanup retries removing its contacts |  | `hoody botpeers delete PAIR_ID` |
| `hoody botpeers fingerprints list` | read | Both Bots' fingerprints of a pair, to compare with the Hub |  | `hoody botpeers fingerprints list PAIR_ID` |
| `hoody botpeers finish` | write | Finish a pair that stopped half-way (a fresh key, then the remaining steps) |  | `hoody botpeers finish PAIR_ID` |
| `hoody botpeers get` | read | One pair, with both Bots' state and what to do next |  | `hoody botpeers get PAIR_ID` |
| `hoody botpeers list` | read | Your Bot pairs, with both Bots' state |  | `hoody botpeers list` |
| `hoody botpeers messaging disable` | write | Turn messaging off for a Bot, at once |  | `hoody botpeers messaging disable sales --computer COMPUTER_ID` |
| `hoody botpeers messaging enable` | write | Turn messaging on for a Bot (its conversation restarts; asks first) |  | `hoody botpeers messaging enable sales --computer COMPUTER_ID` |
| `hoody botpeers messaging get` | read | Whether messaging is on for a Bot, and the Bot's fingerprint |  | `hoody botpeers messaging get sales --computer COMPUTER_ID` |
| `hoody botpeers pause` | write | Pause a pair |  | `hoody botpeers pause PAIR_ID` |
| `hoody botpeers resume` | write | Resume a paused pair |  | `hoody botpeers resume PAIR_ID` |

### `hoody boturls` (20) — Bot URLs: give one of your agent's Bots a public URL with named keys (manage by bu_ id), or call a Bot URL with a key (ask, chat, status, answer, models list, updates list, events stream <url>)

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody boturls answer` | action | Answer a pending gate of one of the Bot's delegates; prints the Bot's reply | `BotUrlClient.answer` | `hoody boturls answer https://alice-bot.hoody.bot --gate-id g_... --decision deny` |
| `hoody boturls ask` | action | Send the Bot a message (MCP ask) and wait for its reply, however long it takes | `BotUrlClient.ask` | `hoody boturls ask https://alice-bot.hoody.bot "Status of the release?"` |
| `hoody boturls chat` | action | Send the Bot a message through the OpenAI chat door and stream its reply | `BotUrlClient.chat` | `hoody boturls chat https://alice-bot.hoody.bot "Write the summary"` |
| `hoody boturls create` | write | Give one of your agent's Bots a public URL (one per Bot) | `api.botUrls.create` | `hoody boturls create --computer-id <computer-id> --bot-realm <bot.realm> --bot-id <bot-id> --bot-uid 3fa85f64-5717-4562-b3fc-2c963f66afa6 --label my-label --cors` |
| `hoody boturls delete` | destructive | Remove a Bot URL, the Bot-to-Bot pairs answered through it and those its Bot asks; its label is never given out again | `api.botUrls.delete` | `hoody boturls delete <id>` |
| `hoody boturls events stream` | read | Follow the Bot live: its status and each new log row, one JSON line per event (NDJSON) | `BotUrlClient.streamEvents` | `hoody boturls events stream https://alice-bot.hoody.bot` |
| `hoody boturls get` | read | Show a Bot URL, its keys and where its last change stands on the hosts | `api.botUrls.get` | `hoody boturls get <id>` |
| `hoody boturls keys create` | write | Create a named key; the secret is shown once. Whoever has it can read the Bot's whole conversation, start and stop work, answer its questions and refuse a step (with an older agent also approve one) | `api.botUrls.keys.create` | `hoody boturls keys create <id> --name my-resource --ipv4-allow 192.0.2.10` |
| `hoody boturls keys revoke` | destructive | Revoke a key for good | `api.botUrls.keys.revoke` | `hoody boturls keys revoke <id> <key_id>` |
| `hoody boturls keys revoke` | destructive | Revoke every key of a Bot URL | `api.botUrls.keys.revokeAll` | `hoody boturls keys revoke <id> --all` |
| `hoody boturls keys rotate` | write | Replace a key's secret (same id); the new secret is shown once | `api.botUrls.keys.rotate` | `hoody boturls keys rotate <id> <key_id>` |
| `hoody boturls keys update` | write | Change a key's name, pause it, or set its IPv4 allowlist, expiry or notes | `api.botUrls.keys.update` | `hoody boturls keys update <id> <key_id> --name my-resource` |
| `hoody boturls label suggest` | read | Suggest a free label for a new Bot URL (not reserved) | `api.botUrls.suggestLabel` | `hoody boturls label suggest` |
| `hoody boturls list` | read | List your Bot URLs | `api.botUrls.list` | `hoody boturls list --limit 50` |
| `hoody boturls models list` | read | List the Bot's model (its id is the label): a quick key check | `BotUrlClient.listModels` | `hoody boturls models list https://alice-bot.hoody.bot` |
| `hoody boturls panic` | destructive | Turn a Bot URL off and revoke all its keys at once | `api.botUrls.panic` | `hoody boturls panic <id>` |
| `hoody boturls repoint` | write | Point a Bot URL at another Bot, keeping its label and keys; the old Bot's Bot-to-Bot pairs end | `api.botUrls.repoint` | `hoody boturls repoint <id> --computer-id <computer-id> --bot-realm <bot.realm> --bot-id <bot-id> --bot-uid <bot.uid>` |
| `hoody boturls status` | read | Whether the Bot is working on a turn, and its open delegates with their pending gates | `BotUrlClient.getStatus` | `hoody boturls status https://alice-bot.hoody.bot` |
| `hoody boturls update` | write | Change a Bot URL's browser access, limits or on/off switch | `api.botUrls.update` | `hoody boturls update <id> --no-visitors-enabled` |
| `hoody boturls updates list` | read | What the Bot logged after a cursor (its replies, delegate reports, gates), oldest first | `BotUrlClient.listUpdates` | `hoody boturls updates list https://alice-bot.hoody.bot` |

### `hoody computers` (55) — Computer lifecycle, stats, and proxy permissions

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody computers claims create` | write | Make a signed proof, valid for a short time, that you may use a computer. Keep it secret | `api.computers.createClaim` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers claims create` |
| `hoody computers copy` | write | Copy a computer | `api.computers.copy` | `hoody computers copy 64f1a2b3c4d5e6f7a8b9c0d1 --target-project 64f1a2b3c4d5e6f7a8b9c0d1 --target-server-id 64f1a2b3c4d5e6f7a8b9c0d1 --name my-resource` |
| `hoody computers create` | write | Create a new computer | `api.computers.create` | `hoody computers create --project <project> --server-id <server-id> --name my-resource --color '#ff0000'` |
| `hoody computers default candidates list` | read | List your computers and whether each can become your default computer, with the reason when it cannot (sign-in session only) | `api.computers.listDefaultCandidates` | `hoody computers default candidates list` |
| `hoody computers default set` | write | Make a computer your default computer, the one `hoody login` selects for you (sign-in session only; nothing on any server changes) | `api.computers.setDefault` | `hoody computers default set 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody computers delete` | destructive | Delete a computer | `api.computers.delete` | `hoody computers delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody computers env delete` | destructive | Delete a single environment variable | `api.computers.env.delete` | `hoody --computer <computer> computers env delete <key>` |
| `hoody computers env list` | read | List computer environment variables | `api.computers.env.list` | `hoody --computer <computer> computers env list` |
| `hoody computers env set` | write | Set a single environment variable | `api.computers.env.set` | `hoody computers env set <key> --value hello` |
| `hoody computers env update` | write | Bulk set computer environment variables | `api.computers.env.update` | `hoody computers env update --env APP_MODE=hello` |
| `hoody computers get` | read | Get a computer by ID or name | `api.computers.get` | `hoody computers get 64f1a2b3c4d5e6f7a8b9c0d1 --include-proxy-domains` |
| `hoody computers kvm disable` | write | Disable /dev/kvm passthrough. Rented dedicated servers only (never free-tier servers or paid subservers); the computer must be stopped. | `api.computers.disableKvm` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers kvm disable` |
| `hoody computers kvm enable` | write | Enable /dev/kvm passthrough (run full VMs inside the computer). Rented dedicated servers only (never free-tier servers or paid subservers); the computer must be stopped. | `api.computers.enableKvm` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers kvm enable` |
| `hoody computers list` | read | Get all computers | `api.computers.list` | `hoody computers list --page 1 --limit 50` |
| `hoody computers pause` | action | Pause a computer | `api.computers.pause` | `hoody computers pause 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers proxy default set` | write | Set who gets in where no rule of a computer decides: allow lets everyone in; deny shuts everyone out, the owner and you too, also from terminal, files and agent; inherit does as its project does | `api.computers.proxy.setDefault` | `hoody computers proxy default set --if-match file:v42 --default deny` |
| `hoody computers proxy disable` | write | Switch off all web addresses of a computer: nobody can open them. Its access rules stay | `api.computers.proxy.disable` | `hoody computers proxy disable --if-match file:v42` |
| `hoody computers proxy enable` | write | Switch the web addresses of a computer on, also when its project's are off. Its access rules stay as they were | `api.computers.proxy.enable` | `hoody computers proxy enable --if-match file:v42` |
| `hoody computers proxy groups delete` | destructive | Remove a login group and its rules from a computer. Under default `allow`, without the last password rule everybody with the address can get in | `api.computers.proxy.deleteGroup` | `hoody computers proxy groups delete <group_name> --if-match file:v42` |
| `hoody computers proxy groups ip set` | write | Set a group of a computer by IP address. Under default `allow` it keeps nobody out by itself | `api.computers.proxy.setIpGroup` | `hoody computers proxy groups ip set <group_name> --if-match file:v42 --range 192.0.2.0/24` |
| `hoody computers proxy groups jwt set` | write | Set a group of a computer that signs in with a JWT. Under default `allow` it keeps nobody out by itself | `api.computers.proxy.setJwtGroup` | `hoody computers proxy groups jwt set <group_name> --if-match file:v42 --secret '<32+ character key>' --algorithm HS256 --sources header:Authorization --claims key=hello --header-authoritative` |
| `hoody computers proxy groups list` | read | List computer proxy groups | `api.computers.proxy.listGroups` | `hoody computers proxy groups list` |
| `hoody computers proxy groups password set` | write | Set password authentication group (computer) | `api.computers.proxy.setPasswordGroup` | `hoody computers proxy groups password set <group_name> --if-match file:v42 --auth-username alice --auth-password <password> --algorithm sha256 --salt <salt>` |
| `hoody computers proxy groups permissions clear` | destructive | Remove all rules of a computer's group. Under default `allow`, without the last password rule everybody with the address can get in | `api.computers.proxy.clearGroupPermissions` | `hoody computers proxy groups permissions clear <group_name> --if-match file:v42` |
| `hoody computers proxy groups permissions delete` | destructive | Remove the rule of a computer's group for one program. Under default `allow`, without its last password rule everybody with the address can get in | `api.computers.proxy.deleteGroupPermission` | `hoody computers proxy groups permissions delete <group_name> http --if-match file:v42` |
| `hoody computers proxy groups permissions set` | write | Let a computer's group into a program. A password group's rule for some `http` ports closes the others too, unless another group opens them | `api.computers.proxy.setGroupPermission` | `hoody computers proxy groups permissions set <group_name> http --if-match file:v42 --access 8080` |
| `hoody computers proxy groups token set` | write | Set a group of a computer that signs in with a token. Under default `allow` it keeps nobody out by itself | `api.computers.proxy.setTokenGroup` | `hoody computers proxy groups token set <group_name> --if-match file:v42 --header X-Api-Key --value <token>` |
| `hoody computers proxy hooks clear` | destructive | Clear all hooks for a service | `api.computers.proxy.clearHooks` | `hoody computers proxy hooks clear <service> --if-match file:v42` |
| `hoody computers proxy hooks create` | write | Append or insert a new hook: a script for requests to a Hoody program such as `notes`, not `http`. --match-path is a URL path. The script must exist; one written at the exec-1 address needs --script-exec-id 1, else a match answers 404 or runs another script | `api.computers.proxy.createHook` | `hoody computers proxy hooks create notes --if-match file:v42 --match-path '/api/*' --script-exec-id 1 --script-path /hooks/auth.js` |
| `hoody computers proxy hooks delete` | destructive | Remove a hook | `api.computers.proxy.deleteHook` | `hoody computers proxy hooks delete <service> <hook_id> --if-match file:v42` |
| `hoody computers proxy hooks get` | read | Get a single hook by id | `api.computers.proxy.getHook` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy hooks get <service> <hook_id>` |
| `hoody computers proxy hooks list` | read | List all proxy hooks for a computer | `api.computers.proxy.listHooks` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy hooks list` |
| `hoody computers proxy hooks list` | read | List hooks for a specific service | `api.computers.proxy.listHooksByService` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy hooks list <service>` |
| `hoody computers proxy hooks move` | write | Move a hook to a new position | `api.computers.proxy.moveHook` | `hoody computers proxy hooks move <service> <hook_id> --if-match file:v42 --position 10` |
| `hoody computers proxy hooks set` | write | Replace a hook in place. --match-path is a URL path, not a file. The script must exist; one written at the exec-1 address needs --script-exec-id 1, else a match answers 404 or runs another script | `api.computers.proxy.setHook` | `hoody computers proxy hooks set notes <hook_id> --if-match file:v42 --match-path '/api/*' --script-exec-id 1 --script-path /hooks/auth.js` |
| `hoody computers proxy permissions delete` | destructive | Remove all access rules, hooks and the on/off setting of a computer: its project's rules apply then, and without any, everyone with its address gets in, also if its addresses were off | `api.computers.proxy.deletePermissions` | `hoody computers proxy permissions delete --if-match file:v42` |
| `hoody computers proxy permissions effective get` | read | Get the proxy permissions that apply to a computer, its project's included | `api.computers.proxy.getEffectivePermissions` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy permissions effective get` |
| `hoody computers proxy permissions get` | read | Get computer proxy permissions (the answer can hold keys: keep it private) | `api.computers.proxy.getPermissions` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy permissions get` |
| `hoody computers proxy permissions set` | write | Replace all access rules of a computer: rules and hooks you do not send are gone, and without --no-enable-proxy or --enable-proxy its addresses are on or off as the project says. Rules of its project that it does not replace by the same name still apply. Take group names that neither uses yet: under a name its project uses, the new login also gets what the project gives that group. With --default allow, everyone whom no rule stops gets in; with deny, or without --default, only those a rule lets in: the owner and you are shut out too, also from terminal, files and agent | `api.computers.proxy.setPermissions` | `hoody computers proxy permissions set --if-match file:v42 --project 64f1a2b3c4d5e6f7a8b9c0d1 --groups '<new-group>={"type":"jwt","algorithm":"HS256","secret":"<32+ character key>","sources":["header:Authorization"]}' --permissions '<new-group>={"http":[3000]}' --default deny` |
| `hoody computers proxy services get` | read | Get merged proxy view for a service | `api.computers.proxy.getService` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy services get <service>` |
| `hoody computers proxy services list` | read | List services referenced in proxy config | `api.computers.proxy.listServices` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy services list` |
| `hoody computers proxy settings get` | read | Get computer proxy root settings | `api.computers.proxy.getSettings` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy settings get` |
| `hoody computers proxy settings update` | write | Change the on/off switch of a computer's addresses, or its default: with --default deny whoever no rule lets in is shut out, the owner and you too, also from terminal, files and agent | `api.computers.proxy.updateSettings` | `hoody computers proxy settings update --if-match file:v42 --default deny` |
| `hoody computers proxy usage get` | read | Get proxied-usage documents for a computer | `api.computers.proxy.getUsage` | `hoody computers proxy usage get --from <from> --to <to>` |
| `hoody computers restart` | action | Restart a computer | `api.computers.restart` | `hoody computers restart 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers resume` | action | Resume a computer | `api.computers.resume` | `hoody computers resume 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers start` | action | Start a computer | `api.computers.start` | `hoody computers start 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers stats` | read | Get computer resource statistics | `api.computers.getStats` | `hoody computers stats 507f1f77bcf86cd799439011` |
| `hoody computers statushistory list` | read | Get status logs for a computer | `api.computers.listStatusHistory` | `hoody computers statushistory list --page 1 --limit 10` |
| `hoody computers stop` | action | Stop a computer | `api.computers.stop` | `hoody computers stop 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers stop` | action | Force-stop a computer immediately, without waiting for a clean shutdown | `api.computers.stop` | `hoody computers stop 64f1a2b3c4d5e6f7a8b9c0d1 --force` |
| `hoody computers sync` | action | Sync a copied computer with its source | `api.computers.sync` | `hoody computers sync 64f1a2b3c4d5e6f7a8b9c0d1 --until-done --timeout 10m` |
| `hoody computers update` | write | Update a computer | `api.computers.update` | `hoody computers update 64f1a2b3c4d5e6f7a8b9c0d1 --name my-resource --color '#ff0000'` |
| `hoody computers urls list` | read | List the default URLs of a computer's named Hoody Kits | `listKitUrls` | `hoody computers urls list COMPUTER_ID -o json` |
| `hoody computers wait` | read | Wait until a computer reaches a runtime state (running, stopped, paused, failed); prints the result as JSON |  | `hoody computers wait COMPUTER_ID --state running --timeout 120s` |

### `hoody domains` (45) — Domains: check, price and register names, renew them, read your domains and orders, edit DNS records and nameservers, point a domain at a computer, manage contacts, the owner, the owner email confirmation, WHOIS privacy, the transfer lock and the transfer code

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody domains authcode get` | read | Show the transfer code (auth code) that moves a domain to another registrar (shown once; sends you a security email) | `api.domains.getAuthCode` | `hoody domains authcode get example.com --current-password <current-password> --otp-code <otp-code> --with-secret` |
| `hoody domains autorenew disable` | destructive | Turn off automatic renewal for a domain (it expires at the end of its term unless you renew it) | `api.domains.disableAutoRenew` | `hoody domains autorenew disable example.com` |
| `hoody domains autorenew enable` | destructive | Turn on automatic renewal for a domain (charged from your wallet before it expires) | `api.domains.enableAutoRenew` | `hoody domains autorenew enable example.com` |
| `hoody domains check` | read | Check whether names can be registered (up to 10, separated by commas) | `api.domains.check` | `hoody domains check example.com,example.dev` |
| `hoody domains contacts create` | write | Save a contact to register domains with | `api.domains.contacts.create` | `hoody domains contacts create --label Me --first-name Ada --last-name Byron --email ada@example.com --phone +1.4165550123 --address1 '1 Example Street' --city Toronto --state ON --postal-code 'M5V 2T6' --country CA` |
| `hoody domains contacts default set` | write | Make a contact the one registrations use by default | `api.domains.contacts.setDefault` | `hoody domains contacts default set 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains contacts delete` | destructive | Delete a saved contact | `api.domains.contacts.delete` | `hoody domains contacts delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains contacts get` | read | Show one saved contact | `api.domains.contacts.get` | `hoody domains contacts get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains contacts list` | read | List your saved contacts | `api.domains.contacts.list` | `hoody domains contacts list` |
| `hoody domains contacts update` | write | Change a saved contact | `api.domains.contacts.update` | `hoody domains contacts update 64f1a2b3c4d5e6f7a8b9c0d1 --label Me` |
| `hoody domains dns create` | write | Add a DNS record | `api.domains.dns.create` | `hoody domains dns create example.com --type A --name www --value 192.0.2.10 --ttl 3600` |
| `hoody domains dns delete` | destructive | Delete a DNS record | `api.domains.dns.delete` | `hoody domains dns delete example.com 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains dns export` | read | Export the DNS records as a zone file | `api.domains.dns.export` | `hoody domains dns export example.com` |
| `hoody domains dns get` | read | Show one DNS record | `api.domains.dns.get` | `hoody domains dns get example.com 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains dns list` | read | List the DNS records of a domain | `api.domains.dns.list` | `hoody domains dns list example.com` |
| `hoody domains dns set` | write | Replace all your DNS records of a domain with a given list (needs --if-match) | `api.domains.dns.set` | `hoody domains dns set example.com --if-match zone:v7 --records type=A,name=www,value=192.0.2.10` |
| `hoody domains dns status` | read | Show the DNS version of a domain and whether it is live | `api.domains.dns.getStatus` | `hoody domains dns status example.com` |
| `hoody domains dns types` | read | List the DNS record types a domain's DNS serves (some domains' DNS serves A, CNAME, MX and TXT only) | `api.domains.get` | `hoody domains dns types example.com` |
| `hoody domains dns update` | write | Change a DNS record | `api.domains.dns.update` | `hoody domains dns update example.com 64f1a2b3c4d5e6f7a8b9c0d1 --value 192.0.2.10` |
| `hoody domains get` | read | Show one of your domains | `api.domains.get` | `hoody domains get example.com` |
| `hoody domains limits get` | read | Show your domain limits and what is used now | `api.domains.getLimits` | `hoody domains limits get` |
| `hoody domains list` | read | List your domains | `api.domains.list` | `hoody domains list` |
| `hoody domains nameservers get` | read | Show whether Hoody DNS or your own nameservers serve a domain | `api.domains.getNameservers` | `hoody domains nameservers get example.com` |
| `hoody domains nameservers set` | write | Move the DNS of a domain to your own nameservers (--nameserver, 2 to 13; some domains take at most 6), or back to Hoody DNS (--hoody) | `api.domains.setNameservers` | `hoody domains nameservers set example.com --nameserver ns1.example.net,ns2.example.net` |
| `hoody domains nameservers set` | write | Move the DNS of a domain back to Hoody DNS | `api.domains.setNameservers` | `hoody domains nameservers set example.com --hoody` |
| `hoody domains orders get` | read | Show one domain order | `api.domains.orders.get` | `hoody domains orders get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains orders list` | read | List your domain orders | `api.domains.orders.list` | `hoody domains orders list --limit 50 --domain example.com` |
| `hoody domains point` | write | Point a domain at a port of a computer (www serves it; where offered, the domain itself redirects to www) | `api.domains.point` | `hoody domains point example.com --computer-id 64f1a2b3c4d5e6f7a8b9c0d1 --port 3000 --program http` |
| `hoody domains quote` | read | Price a registration or renewal before buying | `api.domains.quote` | `hoody domains quote example.com --action register --years 1` |
| `hoody domains register` | write | Register a domain name and charge your wallet. It renews from your wallet by itself unless you add --no-auto-renew | `api.domains.register` | `hoody domains register example.com --years 1 --registration-mode own_name --contact-id <contact-id> --accept-registration-agreement --idempotency-key order-example-com-0001 --max-charge-cents 9500` |
| `hoody domains registrant get` | read | Show the owner (registrant) of a domain | `api.domains.getRegistrant` | `hoody domains registrant get example.com` |
| `hoody domains registrant update` | write | Change the address and phone of a domain's owner (changing the legal owner is not available yet) | `api.domains.updateRegistrant` | `hoody domains registrant update example.com --contact-phone +1.4165550123` |
| `hoody domains renew` | write | Renew a domain now and charge your wallet | `api.domains.renew` | `hoody domains renew example.com --years 1 --expected-expires-at <expires_at> --idempotency-key order-example-com-0001 --max-charge-cents 9500 --until-done` |
| `hoody domains tlds get` | read | Show one TLD: prices, terms and registration modes | `api.domains.tlds.get` | `hoody domains tlds get com` |
| `hoody domains tlds list` | read | List the TLDs you can register, with prices | `api.domains.tlds.list` | `hoody domains tlds list` |
| `hoody domains transfercode cancel` | destructive | Cancel the open transfer code request of a domain (while it can still be cancelled) | `api.domains.cancelTransferCodeRequest` | `hoody domains transfercode cancel example.com` |
| `hoody domains transfercode request` | write | Request the transfer code of a domain whose code is sent on request: Hoody emails it to the owner's address (usually within 1-2 business days, always within 5 days; sends you a security email) | `api.domains.requestTransferCode` | `hoody domains transfercode request example.com --current-password <current-password> --otp-code <otp-code>` |
| `hoody domains transfercode status` | read | Show the newest transfer code request of a domain whose code is sent on request (`hoody domains get <domain>` shows how its code is released) | `api.domains.get` | `hoody domains transfercode status example.com` |
| `hoody domains transferlock disable` | destructive | Turn off the transfer lock of a domain, so it can be moved to another registrar (sends you a security email) | `api.domains.disableTransferLock` | `hoody domains transferlock disable example.com` |
| `hoody domains transferlock enable` | write | Turn on the transfer lock of a domain (it cannot be moved to another registrar while it is on) | `api.domains.enableTransferLock` | `hoody domains transferlock enable example.com` |
| `hoody domains unpoint` | destructive | Stop pointing a domain at a computer | `api.domains.unpoint` | `hoody domains unpoint example.com` |
| `hoody domains verification get` | read | Show whether the owner email of a domain is confirmed | `api.domains.getVerification` | `hoody domains verification get example.com` |
| `hoody domains verification send` | action | Send the owner email confirmation of a domain again | `api.domains.sendVerification` | `hoody domains verification send example.com` |
| `hoody domains whoisprivacy disable` | destructive | Turn off WHOIS privacy for a domain (the owner's contact details may then be shown in public WHOIS; sends you a security email) | `api.domains.disableWhoisPrivacy` | `hoody domains whoisprivacy disable example.com` |
| `hoody domains whoisprivacy enable` | write | Turn on WHOIS privacy for a domain (the owner's contact details are kept private) | `api.domains.enableWhoisPrivacy` | `hoody domains whoisprivacy enable example.com` |

### `hoody events` (7) — Account and computer events

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody events clear` | destructive | Bulk delete events | `api.events.clear` | `hoody events clear --event-type computer.creating --resource-type computer` |
| `hoody events delete` | destructive | Delete a single event | `api.events.delete` | `hoody events delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody events get` | read | Get event details by ID | `api.events.get` | `hoody events get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody events list` | read | List event history | `api.events.list` | `hoody events list --limit 100 --offset 0` |
| `hoody events purge` | destructive | Cleanup old events | `api.events.purge` | `hoody events purge --retention-days 30` |
| `hoody events stats` | read | Get event statistics | `api.events.getStats` | `hoody events stats` |
| `hoody events stream` | read | Stream events as NDJSON, one event per line, until interrupted (--once exits after the first match) | `events.stream` | `hoody events stream --event-type 'computer.*' --project-id 64f1a2b3c4d5e6f7a8b9c0d1` |

### `hoody firewall` (10) — Computer firewall rules — ingress (inbound) and egress (outbound)

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody firewall egress create` | write | Add an egress rule. tcp and udp need --destination-port | `api.firewall.egress.create` | `hoody firewall egress create --action allow --protocol tcp --description 'My description' --destination-port 443 --destination 192.0.2.0/24 --state enabled` |
| `hoody firewall egress delete` | destructive | Remove the first egress rule that matches, or every one with --all. When none matched it says so and still ends with exit code 0 | `api.firewall.egress.delete` | `hoody firewall egress delete --protocol tcp --destination-port <destination-port> --destination <destination>` |
| `hoody firewall egress disable` | action | Disable an egress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.egress.disable` | `hoody firewall egress disable --protocol tcp --destination-port <destination-port> --destination <destination>` |
| `hoody firewall egress enable` | action | Enable an egress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.egress.enable` | `hoody firewall egress enable --protocol tcp --destination-port <destination-port> --destination <destination>` |
| `hoody firewall ingress create` | write | Add an ingress rule. tcp and udp need --destination-port | `api.firewall.ingress.create` | `hoody firewall ingress create --action allow --protocol tcp --description 'My description' --destination-port 443 --source 192.0.2.0/24 --state enabled` |
| `hoody firewall ingress delete` | destructive | Remove the first ingress rule that matches, or every one with --all. When none matched it says so and still ends with exit code 0 | `api.firewall.ingress.delete` | `hoody firewall ingress delete --protocol tcp --destination-port <destination-port> --source <source>` |
| `hoody firewall ingress disable` | action | Disable an ingress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.ingress.disable` | `hoody firewall ingress disable --protocol tcp --destination-port <destination-port> --source <source>` |
| `hoody firewall ingress enable` | action | Enable an ingress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.ingress.enable` | `hoody firewall ingress enable --protocol tcp --destination-port <destination-port> --source <source>` |
| `hoody firewall reset` | destructive | Reset computer firewall | `api.firewall.reset` | `hoody --computer <computer> firewall reset` |
| `hoody firewall rules list` | read | List computer firewall rules | `api.firewall.listRules` | `hoody firewall rules list` |

### `hoody images` (7) — Computer image marketplace (list, buy, rate, import, icon)

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody images buy` | write | Purchase image | `api.images.buy` | `hoody images buy 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody images get` | read | Get public image details | `api.images.getPublic` | `hoody images get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody images icon get` | read | Get image icon | `api.images.getIcon` | `hoody images icon get 64f1a2b3c4d5e6f7a8b9c0d1 --out-file <out-file>` |
| `hoody images import` | write | Import free image | `api.images.import` | `hoody images import 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody images list` | read | List public images | `api.images.listPublic` | `hoody images list --os debian --architecture amd64` |
| `hoody images list` | read | List your own images | `api.images.listMine` | `hoody images list --mine` |
| `hoody images rate` | write | Rate image | `api.images.rate` | `hoody images rate 64f1a2b3c4d5e6f7a8b9c0d1 --rating 5` |

### `hoody inbox` (6) — Platform account notification inbox

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody inbox announcements list` | read | Get all public notifications | `api.inbox.listAnnouncements` | `hoody inbox announcements list --display inbox` |
| `hoody inbox bar dismiss` | write | Close an announcement bar | `api.inbox.dismissBar` | `hoody inbox bar dismiss 64f1a2b3c4d5e6f7a8b9c0d1 --rev 10` |
| `hoody inbox list` | read | Get all notifications for the authenticated user | `api.inbox.list` | `hoody inbox list --limit 20 --unread` |
| `hoody inbox markread` | write | Mark a notification as read | `api.inbox.markRead` | `hoody inbox markread 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody inbox markread` | write | Mark every notification as read | `api.inbox.markAllRead` | `hoody inbox markread --all` |
| `hoody inbox summary get` | read | Show the unread notification count and newest position | `api.inbox.getSummary` | `hoody inbox summary get` |

### `hoody ip` (2) — IP address management

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody ip get` | read | Get IP Information | `api.ip.get` | `hoody ip get` |
| `hoody ip lookup` | read | Look up the country and network of public IPv4 addresses | `api.ip.lookup` | `hoody ip lookup 8.8.8.8,1.1.1.1` |

### `hoody mail` (93) — Hoody Email: mailboxes, addresses, messages, sending, webhooks, forwarding and more

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody mail account activate` | action | Turn on Hoody Email for the account | `api.mail.account.activate` | `hoody mail account activate --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail account get` | read | Get the mail account | `api.mail.account.get` | `hoody mail account get` |
| `hoody mail account update` | write | Change account mail settings | `api.mail.account.update` | `hoody mail account update --default-mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail addresses check` | read | Check whether an address is available | `api.mail.addresses.check` | `hoody mail addresses check --local-part <local_part> --domain-kind base --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail addresses create` | write | Add an alias or a throwaway address | `api.mail.addresses.create` | `hoody mail addresses create --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --kind alias --local-part <local_part> --domain-kind base --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail addresses delete` | destructive | Delete an address for good (it is never issued again) | `api.mail.addresses.delete` | `hoody mail addresses delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail addresses list` | read | List addresses | `api.mail.addresses.list` | `hoody mail addresses list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --kind primary` |
| `hoody mail addresses update` | write | Change an address | `api.mail.addresses.update` | `hoody mail addresses update 64f1a2b3c4d5e6f7a8b9c0d1 --note <note>` |
| `hoody mail aifilter get` | read | Read the AI filter of a mailbox | `api.mail.aiFilter.get` | `hoody mail aifilter get --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail aifilter set` | write | Set the AI filter of a mailbox; for each direction switched on, its mail is read by an AI and paid from the owner's AI credit. Both directions use the same model | `api.mail.aiFilter.set` | `hoody mail aifilter set --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --enabled-in --model <model-id>` |
| `hoody mail aifilter test` | action | Try the AI filter on one message (uses AI credit) | `api.mail.aiFilter.test` | `hoody mail aifilter test --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id 1` |
| `hoody mail autoreply disable` | write | Turn the auto-reply off | `api.mail.autoReply.disable` | `hoody mail autoreply disable --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail autoreply get` | read | Read the auto-reply of a mailbox | `api.mail.autoReply.get` | `hoody mail autoreply get --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail autoreply set` | write | Set the auto-reply of a mailbox | `api.mail.autoReply.set` | `hoody mail autoreply set --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --enabled --subject <subject> --body-text <body_text> --starts-at <start-iso-time> --ends-at <end-iso-time>` |
| `hoody mail codes latest get` | read | Wait for the latest sign-in code or link | `api.mail.codes.getLatest` | `hoody mail codes latest get --since <unix-seconds-before-the-sign-up> --wait-seconds 10 --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail domains add` | write | Add your own email domain | `api.mail.domains.add` | `hoody mail domains add --name example.com` |
| `hoody mail domains check` | action | Check the DNS records of a domain now | `api.mail.domains.check` | `hoody mail domains check 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail domains get` | read | Get one of your email domains | `api.mail.domains.get` | `hoody mail domains get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail domains list` | read | List your own email domains | `api.mail.domains.list` | `hoody mail domains list` |
| `hoody mail domains offered list` | read | Email domains offered to the account | `api.mail.domains.listOffered` | `hoody mail domains offered list` |
| `hoody mail domains remove` | destructive | Remove a domain; its email addresses are gone for good, also if you add it again | `api.mail.domains.remove` | `hoody mail domains remove 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail domains update` | write | Change a domain (catch-all, realms) | `api.mail.domains.update` | `hoody mail domains update 64f1a2b3c4d5e6f7a8b9c0d1 --catch-all-enabled --catch-all-mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail exports create` | write | Export a mailbox (mbox) | `api.mail.exports.create` | `hoody mail exports create --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail exports delete` | destructive | Cancel or remove an export | `api.mail.exports.delete` | `hoody mail exports delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail exports download` | read | Download an export | `api.mail.exports.download` | `hoody mail exports download 64f1a2b3c4d5e6f7a8b9c0d1 --out-file <new-file>` |
| `hoody mail exports get` | read | Read an export | `api.mail.exports.get` | `hoody mail exports get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail exports list` | read | List exports of a mailbox | `api.mail.exports.list` | `hoody mail exports list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding destinations add` | write | Add a forwarding address (a confirmation is sent to it) | `api.mail.forwarding.destinations.add` | `hoody mail forwarding destinations add --address <address>` |
| `hoody mail forwarding destinations confirmation resend` | action | Send the confirmation again | `api.mail.forwarding.destinations.resendConfirmation` | `hoody mail forwarding destinations confirmation resend 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding destinations list` | read | List forwarding addresses | `api.mail.forwarding.destinations.list` | `hoody mail forwarding destinations list` |
| `hoody mail forwarding destinations remove` | destructive | Remove a forwarding address | `api.mail.forwarding.destinations.remove` | `hoody mail forwarding destinations remove 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding destinations resume` | action | Resume a paused forwarding address | `api.mail.forwarding.destinations.resume` | `hoody mail forwarding destinations resume 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding rules create` | write | Create a forwarding rule | `api.mail.forwarding.rules.create` | `hoody mail forwarding rules create --source-kind mailbox --source-id 64f1a2b3c4d5e6f7a8b9c0d1 --destination-ids <destination_ids> --mode keep_copy --filter passed_checks` |
| `hoody mail forwarding rules delete` | destructive | Delete a forwarding rule | `api.mail.forwarding.rules.delete` | `hoody mail forwarding rules delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding rules list` | read | List forwarding rules | `api.mail.forwarding.rules.list` | `hoody mail forwarding rules list --source-kind mailbox --source-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding rules update` | write | Change a forwarding rule | `api.mail.forwarding.rules.update` | `hoody mail forwarding rules update 64f1a2b3c4d5e6f7a8b9c0d1 --mode keep_copy` |
| `hoody mail hooks create` | write | Create a mail webhook (the secret is shown once) | `api.mail.hooks.create` | `hoody mail hooks create --kind incoming --target-kind external --url https://example.com --mailbox-ids <mailbox-ids> --timeout-ms 5000 --with-secret` |
| `hoody mail hooks delete` | destructive | Delete a mail webhook | `api.mail.hooks.delete` | `hoody mail hooks delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail hooks deliveries list` | read | List webhook deliveries (no bodies) | `api.mail.hooks.listDeliveries` | `hoody mail hooks deliveries list 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail hooks get` | read | Read a mail webhook | `api.mail.hooks.get` | `hoody mail hooks get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail hooks list` | read | List mail webhooks | `api.mail.hooks.list` | `hoody mail hooks list` |
| `hoody mail hooks secret rotate` | action | Rotate a webhook secret (the old one stays valid 24 h) | `api.mail.hooks.rotateSecret` | `hoody mail hooks secret rotate 64f1a2b3c4d5e6f7a8b9c0d1 --with-secret` |
| `hoody mail hooks test` | action | Send a test delivery to a webhook | `api.mail.hooks.test` | `hoody mail hooks test 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail hooks update` | write | Change a mail webhook | `api.mail.hooks.update` | `hoody mail hooks update 64f1a2b3c4d5e6f7a8b9c0d1 --timeout-ms 5000` |
| `hoody mail mailboxes checkfrom` | read | Check whether this mailbox can send from a name | `api.mail.mailboxes.checkFrom` | `hoody mail mailboxes checkfrom 64f1a2b3c4d5e6f7a8b9c0d1 --local-part <local_part> --domain-kind subdomain` |
| `hoody mail mailboxes create` | write | Create a mailbox | `api.mail.mailboxes.create` | `hoody mail mailboxes create --local-part <local_part> --domain-kind base --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail mailboxes delete` | destructive | Delete a mailbox (restorable for 7 days) | `api.mail.mailboxes.delete` | `hoody mail mailboxes delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail mailboxes get` | read | Get a mailbox | `api.mail.mailboxes.get` | `hoody mail mailboxes get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail mailboxes list` | read | List mailboxes you own or that are shared with you | `api.mail.mailboxes.list` | `hoody mail mailboxes list` |
| `hoody mail mailboxes restore` | action | Restore a deleted mailbox | `api.mail.mailboxes.restore` | `hoody mail mailboxes restore 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail mailboxes update` | write | Change a mailbox | `api.mail.mailboxes.update` | `hoody mail mailboxes update 64f1a2b3c4d5e6f7a8b9c0d1 --display-name <display-name>` |
| `hoody mail messages attachments download` | read | Download an attachment | `api.mail.messages.attachments.download` | `hoody mail messages attachments download --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --attachment-id <aid> --out-file <new-file>` |
| `hoody mail messages batch update` | write | Change many messages | `api.mail.messages.updateMany` | `hoody mail messages batch update --action read --items mailbox_id=64f1a2b3c4d5e6f7a8b9c0d1,message_id=1` |
| `hoody mail messages delete` | destructive | Move a message to Trash, or delete it forever from Trash | `api.mail.messages.delete` | `hoody mail messages delete --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid>` |
| `hoody mail messages download` | read | Download a message (.eml) | `api.mail.messages.download` | `hoody mail messages download --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --out-file <new-file>` |
| `hoody mail messages forward` | action | Forward a message once (original attached) | `api.mail.messages.forward` | `hoody mail messages forward --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --idempotency-key <idempotency_key> --to user@example.com` |
| `hoody mail messages get` | read | Read a message | `api.mail.messages.get` | `hoody mail messages get --include headers --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --with-body` |
| `hoody mail messages list` | read | List messages | `api.mail.messages.list` | `hoody mail messages list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --folder inbox` |
| `hoody mail messages reply` | action | Reply to a message | `api.mail.messages.reply` | `hoody mail messages reply --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --idempotency-key <idempotency_key> --text Hello` |
| `hoody mail messages report` | action | Report a message | `api.mail.messages.report` | `hoody mail messages report --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --kind spam` |
| `hoody mail messages restore` | action | Restore a message from Trash | `api.mail.messages.restore` | `hoody mail messages restore --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid>` |
| `hoody mail messages update` | write | Mark, flag or move a message | `api.mail.messages.update` | `hoody mail messages update --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --read --flagged` |
| `hoody mail messages viewlink create` | action | Get a one-time link that shows the message safely | `api.mail.messages.createViewLink` | `hoody mail messages viewlink create --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --images none --with-link` |
| `hoody mail optouts add` | write | Stop sending to a recipient from this mailbox | `api.mail.optouts.add` | `hoody mail optouts add --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --address <address>` |
| `hoody mail optouts check` | read | Check whether a recipient opted out | `api.mail.optouts.check` | `hoody mail optouts check --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --address <address>` |
| `hoody mail optouts list` | read | List recipients who opted out of this mailbox | `api.mail.optouts.list` | `hoody mail optouts list --limit 10 --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail optouts remove` | destructive | Remove an opt-out you added | `api.mail.optouts.remove` | `hoody mail optouts remove --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --optout-id <oid>` |
| `hoody mail pgpkeys add` | write | Add a public PGP key to an address | `api.mail.pgpKeys.add` | `hoody mail pgpkeys add --address-id 64f1a2b3c4d5e6f7a8b9c0d1 --armored <armored>` |
| `hoody mail pgpkeys list` | read | List public PGP keys of a mailbox | `api.mail.pgpKeys.list` | `hoody mail pgpkeys list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail pgpkeys remove` | destructive | Remove a public PGP key | `api.mail.pgpKeys.remove` | `hoody mail pgpkeys remove 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail pgpkeys update` | write | Publish or unpublish a key through WKD | `api.mail.pgpKeys.update` | `hoody mail pgpkeys update 64f1a2b3c4d5e6f7a8b9c0d1 --wkd-published` |
| `hoody mail plans list` | read | Email limits of each plan (mailboxes, addresses, custom domains, sending, storage, how long mail is kept) and which kind of purchase gets which plan | `api.mail.plans.list` | `hoody mail plans list` |
| `hoody mail requests get` | read | Look up the result of an earlier create by its Idempotency-Key | `api.mail.requests.get` | `hoody mail requests get --route <route> --key <key>` |
| `hoody mail send` | action | Send a message | `api.mail.send` | `hoody mail send --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --idempotency-key <idempotency_key> --to user@example.com --subject <subject> --text Hello` |
| `hoody mail senderrules add` | write | Add a sender block or allow rule | `api.mail.senderRules.add` | `hoody mail senderrules add --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --list block --match address --value spam@example.com` |
| `hoody mail senderrules list` | read | List sender block and allow rules | `api.mail.senderRules.list` | `hoody mail senderrules list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --list block` |
| `hoody mail senderrules remove` | destructive | Remove a sender rule | `api.mail.senderRules.remove` | `hoody mail senderrules remove 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail sends cancel` | action | Cancel a queued or deferred send | `api.mail.sends.cancel` | `hoody mail sends cancel 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail sends get` | read | Read a send and each recipient’s delivery status | `api.mail.sends.get` | `hoody mail sends get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail sends keys get` | read | Find a send by its Idempotency-Key | `api.mail.sends.getByKey` | `hoody mail sends keys get --key <key> --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail sends list` | read | List sent messages and their delivery state | `api.mail.sends.list` | `hoody mail sends list` |
| `hoody mail subdomain check` | read | Check whether a subdomain is available | `api.mail.subdomain.check` | `hoody mail subdomain check --label my-label --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail subdomain delete` | destructive | Delete the account subdomain, with its aliases and throwaway addresses, for good | `api.mail.subdomain.delete` | `hoody mail subdomain delete` |
| `hoody mail subdomain set` | write | Claim or rename the account subdomain. Renaming deletes the aliases and throwaway addresses on the old name for good | `api.mail.subdomain.set` | `hoody mail subdomain set --label my-label --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail summary get` | read | Unread counts and mail state for the Hub | `api.mail.getSummary` | `hoody mail summary get` |
| `hoody mail tags list` | read | List the plus-addressing tags of a mailbox | `api.mail.tags.list` | `hoody mail tags list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --limit 200` |
| `hoody mail threads get` | read | Read a conversation | `api.mail.threads.get` | `hoody mail threads get --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --thread-id <tid> --with-body` |
| `hoody mail threads list` | read | List conversations | `api.mail.threads.list` | `hoody mail threads list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --folder inbox` |
| `hoody mail trash clear` | destructive | Empty Trash: delete every message in it for good | `api.mail.trash.clear` | `hoody mail trash clear --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail uploads create` | write | Stage an attachment for sending | `api.mail.uploads.create` | `hoody mail uploads create --filename <filename> --content-type application/octet-stream --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --input ./local-file` |
| `hoody mail uploads delete` | destructive | Remove a staged attachment | `api.mail.uploads.delete` | `hoody mail uploads delete --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --upload-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail uploads list` | read | List the attachments staged on a mailbox | `api.mail.uploads.list` | `hoody mail uploads list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail usage get` | read | Mail limits and usage | `api.mail.getUsage` | `hoody mail usage get` |

### `hoody meta` (4) — API metadata and signing keys

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody meta config get` | read | Get the Hoody public configuration map |  | `hoody meta config get` |
| `hoody meta config values get` | read | Get one public configuration value |  | `hoody meta config values get <key>` |
| `hoody meta publickey get` | read | Get Hoody API Signing Public Key | `api.meta.getPublicKey` | `hoody meta publickey get` |
| `hoody meta social stats` | read | Show public Hoody social channel counters |  | `hoody meta social stats` |

### `hoody network` (5) — Computer network configuration

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody network delete` | destructive | Remove computer network configuration | `api.network.delete` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network delete` |
| `hoody network get` | read | Get computer network configuration | `api.network.get` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network get` |
| `hoody network start` | action | Start computer network proxy/blocking | `api.network.start` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network start` |
| `hoody network stop` | action | Stop computer network proxy/blocking | `api.network.stop` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network stop` |
| `hoody network update` | write | Send a computer's outgoing traffic through a proxy, or block it, at once. A proxy that does not answer cuts it off. `hoody network stop` ends it: traffic goes out directly, an earlier proxy or block does not come back | `api.network.update` | `hoody network update --type socks5 --proxy-url socks5://proxy.example.com:1080 --region eu-west-1` |

### `hoody pools` (11) — Pool management and invitations

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody pools create` | write | Create pool | `api.pools.create` | `hoody pools create --name my-resource --description 'My description' --settings key=hello` |
| `hoody pools delete` | destructive | Delete pool | `api.pools.delete` | `hoody pools delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools get` | read | Get pool details | `api.pools.get` | `hoody pools get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools invitations accept` | action | Accept invitation | `api.pools.invitations.accept` | `hoody pools invitations accept 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools invitations list` | read | List pending invitations | `api.pools.invitations.list` | `hoody pools invitations list` |
| `hoody pools invitations reject` | action | Reject invitation | `api.pools.invitations.reject` | `hoody pools invitations reject 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools list` | read | List user pools | `api.pools.list` | `hoody pools list` |
| `hoody pools members invite` | write | Invite member | `api.pools.members.invite` | `hoody pools members invite 64f1a2b3c4d5e6f7a8b9c0d1 --username alice --role user` |
| `hoody pools members remove` | destructive | Remove member | `api.pools.members.remove` | `hoody pools members remove 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools members role set` | write | Update member role | `api.pools.members.setRole` | `hoody pools members role set 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1 --role user` |
| `hoody pools update` | write | Update pool | `api.pools.update` | `hoody pools update 64f1a2b3c4d5e6f7a8b9c0d1 --name my-resource --description 'My description'` |

### `hoody projects` (26) — Manage projects

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody projects computers list` | read | List the computers of a project, also of one that is shared with you | `api.computers.listByProject` | `hoody projects computers list <id> --page 1 --limit 50` |
| `hoody projects create` | write | Create a new project | `api.projects.create` | `hoody projects create --alias Production --color '#ff0000' --max-computers 10` |
| `hoody projects delete` | destructive | Delete a project. One that still has computers is refused, unless you add --delete-computers, which deletes them too | `api.projects.delete` | `hoody projects delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects get` | read | Get project by ID | `api.projects.get` | `hoody projects get 64f1a2b3c4d5e6f7a8b9c0d1 --include-permissions` |
| `hoody projects list` | read | List all projects | `api.projects.list` | `hoody projects list --page 1 --limit 10` |
| `hoody projects permissions add` | write | Grant project access | `api.projects.permissions.add` | `hoody projects permissions add --project 64f1a2b3c4d5e6f7a8b9c0d1 --user-id 64f1a2b3c4d5e6f7a8b9c0d1 --permission-level read` |
| `hoody projects permissions list` | read | List project permissions | `api.projects.permissions.list` | `hoody projects permissions list --page 1 --limit 10 --project 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects permissions remove` | destructive | Revoke project access | `api.projects.permissions.remove` | `hoody projects permissions remove 64f1a2b3c4d5e6f7a8b9c0d1 --project 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects permissions update` | write | Update project permission | `api.projects.permissions.update` | `hoody projects permissions update 64f1a2b3c4d5e6f7a8b9c0d1 --project 64f1a2b3c4d5e6f7a8b9c0d1 --permission-level read` |
| `hoody projects proxy default set` | write | Set who gets in where no rule of a project decides, for each of its computers without a default of its own: allow lets everyone in; deny shuts everyone out, the owner and you too, also from terminal, files and agent | `api.projects.proxy.setDefault` | `hoody projects proxy default set --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --default deny` |
| `hoody projects proxy disable` | write | Switch off all web addresses of a project's computers, except where a computer has its own on/off setting. The access rules stay | `api.projects.proxy.disable` | `hoody projects proxy disable --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy enable` | write | Switch the web addresses of a project's computers on again, except where a computer has its own on/off setting | `api.projects.proxy.enable` | `hoody projects proxy enable --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy groups delete` | destructive | Remove a login group and its rules from a project. Under default `allow`, without the last password rule everybody with the address can get in | `api.projects.proxy.deleteGroup` | `hoody projects proxy groups delete <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy groups ip set` | write | Set a group of a project by IP address. Under default `allow` it keeps nobody out by itself | `api.projects.proxy.setIpGroup` | `hoody projects proxy groups ip set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --range 192.0.2.0/24` |
| `hoody projects proxy groups jwt set` | write | Set a group of a project that signs in with a JWT. Under default `allow` it keeps nobody out by itself | `api.projects.proxy.setJwtGroup` | `hoody projects proxy groups jwt set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --secret '<32+ character key>' --algorithm HS256 --sources header:Authorization --claims key=hello --header-authoritative` |
| `hoody projects proxy groups password set` | write | Set password authentication group (project) | `api.projects.proxy.setPasswordGroup` | `hoody projects proxy groups password set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --auth-username alice --auth-password <password> --algorithm sha256 --salt <salt>` |
| `hoody projects proxy groups permissions clear` | destructive | Remove all rules of a project's group. Under default `allow`, without the last password rule everybody with the address can get in | `api.projects.proxy.clearGroupPermissions` | `hoody projects proxy groups permissions clear <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy groups permissions delete` | destructive | Remove the rule of a project's group for one program. Under default `allow`, without its last password rule everybody with the address can get in | `api.projects.proxy.deleteGroupPermission` | `hoody projects proxy groups permissions delete <group_name> http --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy groups permissions set` | write | Let a project's group into a program. A password group's rule for some `http` ports closes the others too, unless another group opens them | `api.projects.proxy.setGroupPermission` | `hoody projects proxy groups permissions set <group_name> http --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --access 8080` |
| `hoody projects proxy groups token set` | write | Set a group of a project that signs in with a token. Under default `allow` it keeps nobody out by itself | `api.projects.proxy.setTokenGroup` | `hoody projects proxy groups token set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --header X-Api-Key --value <token>` |
| `hoody projects proxy permissions delete` | destructive | Remove all access rules of a project, its on/off setting too: every computer in it opens to everyone with its address, unless the computer's own default is deny or its own addresses are off | `api.projects.proxy.deletePermissions` | `hoody projects proxy permissions delete --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy permissions get` | read | Get project proxy permissions (the answer can hold keys: keep it private) | `api.projects.proxy.getPermissions` | `hoody projects proxy permissions get --project 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects proxy permissions set` | write | Replace all access rules of a project: rules you do not send are gone, and addresses that were switched off go on again unless you add --no-enable-proxy. With --default allow, everyone whom no rule stops gets in; with deny, or without --default, only those a rule lets in: the owner and you are shut out too, also from terminal, files and agent. A computer's own rules and settings go before the project's | `api.projects.proxy.setPermissions` | `hoody projects proxy permissions set --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --groups '<new-group>={"type":"jwt","algorithm":"HS256","secret":"<32+ character key>","sources":["header:Authorization"]}' --permissions '<new-group>={"http":[3000]}' --default deny` |
| `hoody projects proxy usage get` | read | Get proxied-usage documents for every computer in a project | `api.projects.proxy.getUsage` | `hoody projects proxy usage get --from <from> --to <to> --project 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects stats` | read | Get statistics for all computers in a project | `api.projects.getStats` | `hoody projects stats 507f1f77bcf86cd799439033` |
| `hoody projects update` | write | Update project | `api.projects.update` | `hoody projects update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |

### `hoody proxy` (9) — Global proxy routing, aliases, and logs

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody proxy aliases create` | write | Create a new proxy alias | `api.proxy.aliases.create` | `hoody proxy aliases create --computer-id 64f1a2b3c4d5e6f7a8b9c0d1 --program http --port 3000` |
| `hoody proxy aliases customdomains check` | action | Check HTTPS of a custom domain again | `api.proxy.aliases.customDomains.check` | `hoody proxy aliases customdomains check 64f1a2b3c4d5e6f7a8b9c0d1 --domain example.com` |
| `hoody proxy aliases customdomains list` | read | List the HTTPS state of an alias's custom domains | `api.proxy.aliases.customDomains.list` | `hoody proxy aliases customdomains list 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases delete` | destructive | Delete proxy alias | `api.proxy.aliases.delete` | `hoody proxy aliases delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases disable` | write | Disable a proxy alias | `api.proxy.aliases.disable` | `hoody proxy aliases disable 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases enable` | write | Enable a proxy alias | `api.proxy.aliases.enable` | `hoody proxy aliases enable 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases get` | read | Get proxy alias by ID | `api.proxy.aliases.get` | `hoody proxy aliases get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases list` | read | List proxy aliases | `api.proxy.aliases.list` | `hoody proxy aliases list --project-id 64f1a2b3c4d5e6f7a8b9c0d1 --computer-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases update` | write | Update proxy alias | `api.proxy.aliases.update` | `hoody proxy aliases update 64f1a2b3c4d5e6f7a8b9c0d1 --target-path /docs` |

### `hoody realms` (1) — Platform realms

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody realms list` | read | List your realm IDs | `api.realms.list` | `hoody realms list --include-usage` |

### `hoody referrals` (5) — Referral program: your link, codes and Referral credit

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody referrals codes check` | read | Check whether a custom referral code follows the rules and is still free (reserves nothing) | `api.referrals.codes.check` | `hoody referrals codes check <code>` |
| `hoody referrals codes create` | write | Create a custom referral code (at most 3 at a time, 10 in total) | `api.referrals.codes.create` | `hoody referrals codes create my-code` |
| `hoody referrals codes release` | destructive | Release a custom referral code for good: its links stop working and it is never given out again | `api.referrals.codes.release` | `hoody referrals codes release <code>` |
| `hoody referrals get` | read | Show your referral program status: codes, links, level, banded counts and Referral credit | `api.referrals.get` | `hoody referrals get` |
| `hoody referrals join` | write | Join the referral program and get your first code (accounts that paid for a server plan) | `api.referrals.join` | `hoody referrals join` |

### `hoody servers` (32) — Server rental marketplace, rentals, and remote commands

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody servers autorenew disable` | destructive | Turn off auto-renew for a dedicated server rental | `api.servers.disableAutoRenew` | `hoody servers autorenew disable 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers autorenew enable` | write | Turn on auto-renew for a dedicated server rental | `api.servers.enableAutoRenew` | `hoody servers autorenew enable 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers commands list` | read | Get available commands | `api.servers.listCommands` | `hoody servers commands list 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers commands run` | action | Execute server command | `api.servers.runCommand` | `hoody servers commands run 64f1a2b3c4d5e6f7a8b9c0d1 --command-id 64f1a2b3c4d5e6f7a8b9c0d1 --parameters @parameters.json --wait` |
| `hoody servers extend` | write | Extend a rental and charge your wallet immediately | `api.servers.extend` | `hoody servers extend 64f1a2b3c4d5e6f7a8b9c0d1 --expected-rental-end <expected_rental_end> --additional-days 10 --max-charge-cents 9500` |
| `hoody servers get` | read | Get server details | `api.servers.get` | `hoody servers get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers jobs get` | read | Show the status of a paid subserver operation | `api.servers.getJob` | `hoody servers jobs get <id>` |
| `hoody servers list` | read | List user servers | `api.servers.list` | `hoody servers list` |
| `hoody servers marketplace list` | read | Browse rental marketplace | `api.servers.listMarketplace` | `hoody servers marketplace list --country US --region us-east` |
| `hoody servers offers list` | read | List machines available to order | `api.servers.listOffers` | `hoody servers offers list` |
| `hoody servers offers reserve` | write | Reserve an offer and charge your wallet immediately | `api.servers.reserveOffer` | `hoody servers offers reserve <id> --days 10 --max-charge-cents 9500 --idempotency-key <idempotency_key>` |
| `hoody servers plans list` | read | List the paid subserver plans you can buy | `api.servers.plans.list` | `hoody servers plans list` |
| `hoody servers plans quote` | read | Quote the price of a paid subserver plan | `api.servers.plans.quote` | `hoody servers plans quote <plan-id> --region eu-west-1 --term-months 1` |
| `hoody servers plans regions list` | read | List the regions a paid subserver plan is sold in | `api.servers.plans.listRegions` | `hoody servers plans regions list <plan-id>` |
| `hoody servers reboot` | action | Stop your running computers cleanly, then restart the server | `api.servers.rebootGraceful` | `hoody servers reboot 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers reboot` | destructive | Restart the server now, without stopping its computers first | `api.servers.rebootForced` | `hoody servers reboot 64f1a2b3c4d5e6f7a8b9c0d1 --force` |
| `hoody servers regions list` | read | Get available server regions | `api.servers.listRegions` | `hoody servers regions list` |
| `hoody servers rename` | write | Rename your server | `api.servers.rename` | `hoody servers rename 64f1a2b3c4d5e6f7a8b9c0d1 --display-name 'Denver Lab' --expected-version 102030405060708090a0b0c0` |
| `hoody servers rent` | write | Rent server | `api.servers.rent` | `hoody servers rent 64f1a2b3c4d5e6f7a8b9c0d1 --rental-days 10 --max-charge-cents 9500` |
| `hoody servers reservations get` | read | Show one of your reservations | `api.servers.getReservation` | `hoody servers reservations get <id>` |
| `hoody servers reservations list` | read | List your reservations | `api.servers.listReservations` | `hoody servers reservations list --limit 50 --offset 0` |
| `hoody servers stats` | read | Live CPU, memory and disk usage of a rental | `api.servers.getStats` | `hoody servers stats 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers subscriptions autorenew disable` | destructive | Turn off auto-renew for a server subscription | `api.servers.subscriptions.disableAutoRenew` | `hoody servers subscriptions autorenew disable <id>` |
| `hoody servers subscriptions autorenew enable` | write | Turn on auto-renew for a server subscription | `api.servers.subscriptions.enableAutoRenew` | `hoody servers subscriptions autorenew enable <id>` |
| `hoody servers subscriptions billingterm set` | write | Choose the billing term the next renewal of a paid subserver bills (nothing is charged now) | `api.servers.subscriptions.setBillingTerm` | `hoody servers subscriptions billingterm set <id> --term-months 1` |
| `hoody servers subscriptions buy` | write | Buy a paid subserver and charge your wallet immediately. It renews from your wallet by itself until you switch that off (servers subscriptions autorenew disable) | `api.servers.subscriptions.buy` | `hoody servers subscriptions buy --plan-id 64f1a2b3c4d5e6f7a8b9c0d1 --term-months 1 --idempotency-key <idempotency_key> --max-charge-cents 9500` |
| `hoody servers subscriptions cancel` | destructive | Cancel a paid subserver subscription (no refund; held after the paid period) | `api.servers.subscriptions.cancel` | `hoody servers subscriptions cancel <id>` |
| `hoody servers subscriptions get` | read | Show one of your paid subserver subscriptions | `api.servers.subscriptions.get` | `hoody servers subscriptions get <id>` |
| `hoody servers subscriptions list` | read | List your paid subserver subscriptions | `api.servers.subscriptions.list` | `hoody servers subscriptions list --limit 50 --offset 0` |
| `hoody servers subscriptions pay` | write | Pay a held subscription and resume it (charges one billing term, one month by default) | `api.servers.subscriptions.pay` | `hoody servers subscriptions pay <id> --term-months 1 --idempotency-key <idempotency_key> --max-charge-cents 9500` |
| `hoody servers subscriptions quote` | read | Quote an upgrade, a payment or a billing term switch of a subscription | `api.servers.subscriptions.quote` | `hoody servers subscriptions quote <id> --action upgrade --plan-id <plan-id>` |
| `hoody servers subscriptions upgrade` | write | Upgrade a paid subserver and charge the difference | `api.servers.subscriptions.upgrade` | `hoody servers subscriptions upgrade <id> --plan-id 64f1a2b3c4d5e6f7a8b9c0d1 --idempotency-key <idempotency_key> --max-charge-cents 9500` |

### `hoody snapshots` (5) — Computer snapshots

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody snapshots alias set` | write | Update snapshot alias | `api.snapshots.setAlias` | `hoody snapshots alias set my-resource --expected-created-at 2025-01-15T10:30:00.000Z --alias my-resource` |
| `hoody snapshots create` | write | Create computer snapshot | `api.snapshots.create` | `hoody snapshots create --alias my-resource` |
| `hoody snapshots delete` | destructive | Delete computer snapshot | `api.snapshots.delete` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 snapshots delete my-resource` |
| `hoody snapshots list` | read | Get computer snapshots | `api.snapshots.list` | `hoody snapshots list` |
| `hoody snapshots restore` | action | Restore computer from snapshot | `api.snapshots.restore` | `hoody snapshots restore my-resource --expected-created-at 2025-01-15T10:30:00.000Z` |

### `hoody storage` (10) — Storage shares

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody storage computers incoming list` | read | Get incoming shares | `api.storage.incoming.listByComputer` | `hoody storage computers incoming list` |
| `hoody storage computers shares list` | read | List storage shares | `api.storage.shares.listByComputer` | `hoody storage computers shares list --target-type computer --label my-label` |
| `hoody storage incoming list` | read | Get all incoming shares | `api.storage.incoming.list` | `hoody storage incoming list` |
| `hoody storage incoming mount` | action | Mount an incoming share into the computer | `api.storage.incoming.mount` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 storage incoming mount 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody storage incoming unmount` | action | Unmount an incoming share from the computer. Can restart that computer if it is running | `api.storage.incoming.unmount` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 storage incoming unmount 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody storage shares create` | write | Create storage share | `api.storage.shares.create` | `hoody storage shares create --source-path /home/user/data --target-computer 64f1a2b3c4d5e6f7a8b9c0d1 --mode readonly --alias my-resource` |
| `hoody storage shares delete` | destructive | Delete storage share. Can restart the running computers that have it mounted | `api.storage.shares.delete` | `hoody storage shares delete 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody storage shares get` | read | Get storage share | `api.storage.shares.get` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 storage shares get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody storage shares list` | read | List all storage shares you have created, across all your computers | `api.storage.shares.list` | `hoody storage shares list` |
| `hoody storage shares update` | write | Update storage share. --no-enabled and --mode readonly can restart the running computers that have it mounted | `api.storage.shares.update` | `hoody storage shares update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |

### `hoody support` (9) — Support tickets: report a problem to Hoody support and read the replies (create, list, changes, get, reply, close, limits, keys)

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody support changes list` | read | Tickets changed since --since (start without it, then poll every 60 seconds with the returned next_since) | `api.support.tickets.listChanges` | `hoody support changes list --limit 50` |
| `hoody support close` | write | Close one of your tickets (a reply within 30 days reopens it) | `api.support.tickets.close` | `hoody support close 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody support create` | write | Open a support ticket; the message comes from --body or a UTF-8 text file (--body-file) | `api.support.tickets.create` | `hoody support create --subject "Computer will not start after resize" --category computers --body-file report.txt` |
| `hoody support get` | read | Show one of your tickets with its messages: oldest first in a terminal; piped, in agent mode or with -o, newest first as the API returns them (reading the latest page marks it read) | `api.support.tickets.get` | `hoody support get 64f1a2b3c4d5e6f7a8b9c0d1 --limit 50` |
| `hoody support keys get` | read | Check whether a create that sent this client_key was saved: shows the ticket and its first message (marks nothing read; not found means unknown, not refused) | `api.support.tickets.getByKey` | `hoody support keys get <client_key>` |
| `hoody support limits get` | read | Show your support limits and what is used now | `api.support.getLimits` | `hoody support limits get` |
| `hoody support list` | read | List your support tickets, every status by default (--status open for the open ones) | `api.support.tickets.list` | `hoody support list --status open --limit 20` |
| `hoody support messages keys get` | read | Check whether a reply that sent this client_key to the ticket was saved: shows the message and the ticket (marks nothing read; not found means unknown, not refused) | `api.support.tickets.getMessageByKey` | `hoody support messages keys get 64f1a2b3c4d5e6f7a8b9c0d1 <client_key>` |
| `hoody support reply` | write | Add a message to one of your tickets (reopens it when closed less than 30 days ago); --body or --body-file | `api.support.tickets.reply` | `hoody support reply TICKET_ID --body-file more.txt` |

### `hoody users` (7) — User management

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody users freetier status` | read | Show whether this account can claim a free server | `api.users.getFreeTierStatus` | `hoody users freetier status --eligibility full` |
| `hoody users get` | read | Get your own user profile by ID (no other user's) | `api.users.get` | `hoody users get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody users invites redeem` | write | Redeem a free-tier invite code to claim your free server | `api.users.redeemInvite` | `hoody users invites redeem --eligibility full --code HOODY-7Q4K-9F2M-3B8T-XR5W-2HKD-1` |
| `hoody users onboardingmilestones complete` | write | Mark an onboarding milestone as completed | `api.users.completeOnboardingMilestone` | `hoody users onboardingmilestones complete --milestone hub_tour_v1` |
| `hoody users securityhistory list` | read | List your account sign-ins and security events | `api.users.listSecurityHistory` | `hoody users securityhistory list --page 1 --limit 50 --include-failed --include-security` |
| `hoody users setup retry` | write | Retry free-tier account setup | `api.users.retrySetup` | `hoody users setup retry --region eu-west-1` |
| `hoody users update` | write | Update user profile | `api.users.update` | `hoody users update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |

### `hoody vault` (6) — Secure key-value vault

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody vault clear` | destructive | Clear the vault of the current realm | `api.vault.clear` | `hoody vault clear` |
| `hoody vault delete` | destructive | Delete vault key | `api.vault.delete` | `hoody vault delete <key>` |
| `hoody vault get` | read | Get vault key | `api.vault.get` | `hoody vault get <key> --if-missing empty` |
| `hoody vault list` | read | List vault keys | `api.vault.list` | `hoody vault list --limit 1000` |
| `hoody vault set` | write | Set vault key | `api.vault.set` | `hoody vault set <key> --value <value>` |
| `hoody vault stats` | read | Get vault statistics | `api.vault.getStats` | `hoody vault stats` |

### `hoody wallet` (21) — Balances, transactions, payments, and invoices

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody wallet balances general get` | read | Get general balance only | `api.wallet.getGeneralBalance` | `hoody wallet balances general get` |
| `hoody wallet balances get` | read | Get aggregate balances (general + AI) | `api.wallet.getBalances` | `hoody wallet balances get` |
| `hoody wallet billingprofile get` | read | Get your billing details | `api.wallet.billingProfile.get` | `hoody wallet billingprofile get` |
| `hoody wallet billingprofile update` | write | Save or clear your billing details | `api.wallet.billingProfile.update` | `hoody wallet billingprofile update --expected-version <version> --buyer-type individual --legal-name <name> --address-line1 <address> --city <city> --country-code <country-code>` |
| `hoody wallet credits fees list` | read | List AI credit fee history (platform fees charged on AI transfers) | `api.wallet.credits.listFees` | `hoody wallet credits fees list --page 1 --limit 20` |
| `hoody wallet credits get` | read | Get AI balance (limit, usage, remaining) | `api.wallet.credits.get` | `hoody wallet credits get` |
| `hoody wallet credits transfer` | write | Adding Hoody AI credits is not available yet; it is coming soon. | `api.wallet.credits.transfer` | `hoody wallet credits transfer --help` |
| `hoody wallet invoices create` | action | Generate invoice for transaction | `api.wallet.invoices.create` | `hoody wallet invoices create 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody wallet invoices download` | read | Download invoice PDF | `api.wallet.invoices.download` | `hoody wallet invoices download 64f1a2b3c4d5e6f7a8b9c0d1 --out-file <out-file>` |
| `hoody wallet invoices get` | read | Get invoice by ID | `api.wallet.invoices.get` | `hoody wallet invoices get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody wallet invoices list` | read | Get all invoices | `api.wallet.invoices.list` | `hoody wallet invoices list --page 1 --limit 20` |
| `hoody wallet invoices reissue` | write | Replace an invoice with one showing your billing details | `api.wallet.invoices.reissue` | `hoody wallet invoices reissue 64f1a2b3c4d5e6f7a8b9c0d1 --expected-profile-version <version>` |
| `hoody wallet payments availability get` | read | Which payment rails are available to this account right now | `api.wallet.payments.getAvailability` | `hoody wallet payments availability get` |
| `hoody wallet payments card checkout create` | write | Start a card checkout to add funds (returns the checkout URL) | `api.wallet.payments.createCardCheckout` | `hoody wallet payments card checkout create --amount 25.00` |
| `hoody wallet payments card intents get` | read | Get one card payment intent | `api.wallet.payments.getCardIntent` | `hoody wallet payments card intents get 665f1f77bcf86cd799439011` |
| `hoody wallet payments card intents list` | read | List your card payment intents | `api.wallet.payments.listCardIntents` | `hoody wallet payments card intents list --limit 20 --offset 0` |
| `hoody wallet payments crypto intents get` | read | Get one crypto payment intent | `api.wallet.payments.getCryptoIntent` | `hoody wallet payments crypto intents get 665f1f77bcf86cd799439012` |
| `hoody wallet payments crypto intents list` | read | List your crypto payment intents | `api.wallet.payments.listCryptoIntents` | `hoody wallet payments crypto intents list --limit 20 --offset 0` |
| `hoody wallet payments crypto invoices create` | write | Create a crypto payment invoice to add funds | `api.wallet.payments.createCryptoInvoice` | `hoody wallet payments crypto invoices create --amount 25.00` |
| `hoody wallet transactions get` | read | Get transaction by ID | `api.wallet.getTransaction` | `hoody wallet transactions get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody wallet transactions list` | read | List transactions | `api.wallet.listTransactions` | `hoody wallet transactions list --page 1 --limit 20` |

