# Hoody CLI — Complete Command Reference

**Version:** 1.0.13
**Total commands:** 1508
**Command groups:** 49
**Top-level utility commands:** 24

> **Note:** the streaming `hoody pipe` group (`send`, `receive`, `status`, `metrics`, `health`, `cheatsheet get`, `share`, `url get`, `progress stream`, `connect`, `forward`, `open`) is hand-written and not
> in the generated tables below; it is listed under "Hand-written commands" — see the [`pipe` namespace](namespaces/pipe.md).

---

## Top-level utility commands (24)

These are top-level `hoody` commands (a few, like `desktop open`, nest
one level under a top-level group), implemented hand-written in
the CLI runtime rather than generated from the OpenAPI spec. They are the
entrypoints to chat, account management, shells, and update flow.

| Command | Summary | Example |
|---------|---------|---------|
| `hoody chat` | Ask the Hoody documentation assistant; no key, no agentic tools. | `hoody chat` |
| `hoody completion` | Generate shell completion scripts (bash/zsh/fish). | `hoody completion bash` |
| `hoody config` | Manage the CLI configuration file (~/.hoody/config.json). | `hoody config set baseUrl https://api.hoody.com` |
| `hoody hub` | Open the Hub full screen in this terminal (standalone Linux binary; `--demo` opens a sample account). | `hoody hub` |
| `hoody local` | Local-only client tooling — defaults, password-protected lock. | `hoody local defaults set computer <id>` |
| `hoody login` | Sign in with a password, in the browser (`--web`) or with an access key (`--token`); on a terminal it asks for the 2FA code. | `hoody login --email u@example.com` |
| `hoody logout` | Log out and clear the stored session. | `hoody logout` |
| `hoody open` | Open (or print) a kit service web UI for a computer. Takes a SERVICE SLUG (`terminal`, `files`, `code`, `http-8080`, …), not a computer id. | `hoody open files` |
| `hoody run` | Resolve an app to its exact shell command (Hoody Run). | `hoody run firefox -c <computer-id>` |
| `hoody setup` | Finish setting up your account: resume email verification, claim your free server. | `hoody setup` |
| `hoody share` | Share a folder on this machine into a computer, under /hoody/mounts/permanent/&lt;name&gt;. | `hoody share ./photos` |
| `hoody signup` | Create a new Hoody account (interactive or via flags). | `hoody signup --email u@example.com` |
| `hoody update` | Check for a newer Hoody release (minisign-verified); prints install options when one is available. | `hoody update` |
| `hoody use` | Choose where commands act: the realm and computer they run in. | `hoody use` |
| `hoody version` | Print the CLI version. | `hoody version` |
| `hoody welcome` | Sign in or create an account from a menu, or see your next steps. | `hoody welcome` |
| `hoody shell` | Open an interactive shell in a computer, or run a one-shot command; use `--ssh-host`/`--ssh-user` to bridge to a remote SSH server. | `hoody shell -c <computer-id>` |
| `hoody mount` | Mount a remote Hoody computer filesystem locally via rclone + WebDAV. | `hoody mount <computerId>:/data ./data` |
| `hoody unmount` | Unmount a Hoody mount and remove its state. | `hoody unmount <idOrPath>` |
| `hoody desktop` | Desktop environment launcher (public desktop-{N} alias). | `hoody desktop open --desktop-env xfce` |
| `hoody desktop open` | Open a desktop (xfce/mate) in the browser via the public desktop-{N} alias. | `hoody desktop open --desktop-env xfce` |
| `hoody desktop list` | List known desktop environment identifiers. | `hoody desktop list` |
| `hoody kits` | Hoody Kit slug catalog — URL patterns and descriptions for every kit service. | `hoody kits list` |
| `hoody kits list` | List available Hoody Kit slugs with URL samples and descriptions. | `hoody kits list --named-only` |

---

## Hand-written commands (116)

Commands inside a group that the CLI implements by hand rather than from the OpenAPI spec
(streams, sessions, local state and helpers over several requests). `hoody <command> --help`
shows their flags.

- `hoody agent bots templates add` — write, computer scope
- `hoody agent bots templates list` — read, account scope
- `hoody agent bots templates remove` — destructive, computer scope
- `hoody agent bots templates show` — read, account scope
- `hoody agent bots templates status` — read, computer scope
- `hoody agent bots voice connect` — action, computer scope
- `hoody agent login` — write, computer scope
- `hoody agent prompt` — action, computer scope
- `hoody auth accesstoken get` — read, account scope
- `hoody botpeers create` — write, account scope
- `hoody botpeers delete` — destructive, account scope
- `hoody botpeers fingerprints list` — read, account scope
- `hoody botpeers finish` — write, account scope
- `hoody botpeers get` — read, account scope
- `hoody botpeers list` — read, account scope
- `hoody botpeers messaging disable` — write, computer scope
- `hoody botpeers messaging enable` — write, computer scope
- `hoody botpeers messaging get` — read, computer scope
- `hoody botpeers pause` — write, account scope
- `hoody botpeers resume` — write, account scope
- `hoody boturls answer` — action, computer scope
- `hoody boturls ask` — action, computer scope
- `hoody boturls chat` — action, computer scope
- `hoody boturls events stream` — read, computer scope
- `hoody boturls models list` — read, computer scope
- `hoody boturls status` — read, computer scope
- `hoody boturls updates list` — read, computer scope
- `hoody browser look` — action, computer scope
- `hoody browser open` — action, computer scope
- `hoody browser screenshots save` — action, computer scope
- `hoody browser share` — action, computer scope
- `hoody browser share stop` — action, account scope
- `hoody chat sessions delete` — destructive, account scope
- `hoody chat sessions get` — read, account scope
- `hoody chat sessions list` — read, account scope
- `hoody code embed` — read, computer scope
- `hoody code open` — read, computer scope
- `hoody computers urls list` — read, computer scope
- `hoody computers wait` — read, computer scope
- `hoody config clear` — write, account scope
- `hoody config get` — read, account scope
- `hoody config path get` — read, account scope
- `hoody config reset` — destructive, account scope
- `hoody config set` — write, account scope
- `hoody config validate` — read, account scope
- `hoody cron open` — read, computer scope
- `hoody daemon programs terminal connect` — action, computer scope
- `hoody db open` — read, computer scope
- `hoody display open` — read, computer scope
- `hoody display screenshots save` — action, computer scope
- `hoody egress local start` — action, computer scope
- `hoody events stream` — read, realm scope
- `hoody exec open` — read, computer scope
- `hoody exec remote call` — action, computer scope
- `hoody exec remote capabilities get` — read, computer scope
- `hoody exec remote connect` — action, computer scope
- `hoody exec remote evaluate` — action, computer scope
- `hoody exec remote events stream` — read, computer scope
- `hoody exec remote send` — action, computer scope
- `hoody files open` — read, computer scope
- `hoody kv open` — read, computer scope
- `hoody local defaults clear` — write, account scope
- `hoody local defaults get` — read, account scope
- `hoody local defaults set` — write, account scope
- `hoody local lock delete` — destructive, account scope
- `hoody local lock disable` — destructive, account scope
- `hoody local lock doctor` — read, account scope
- `hoody local lock enable` — action, account scope
- `hoody local lock ephemeral disable` — write, account scope
- `hoody local lock ephemeral enable` — write, account scope
- `hoody local lock password set` — write, account scope
- `hoody local lock recover` — action, account scope
- `hoody local lock reveal` — read, account scope
- `hoody local lock status` — read, account scope
- `hoody notes append` — write, computer scope
- `hoody notes delete` — destructive, computer scope
- `hoody notes edit` — write, computer scope
- `hoody notes links` — read, computer scope
- `hoody notes move` — write, computer scope
- `hoody notes open` — read, computer scope
- `hoody notes read` — read, computer scope
- `hoody notes trash delete` — destructive, computer scope
- `hoody notes trash empty` — destructive, computer scope
- `hoody notes trash restore` — write, computer scope
- `hoody notes tree` — read, computer scope
- `hoody notes undo` — write, computer scope
- `hoody notes write` — write, computer scope
- `hoody notifications open` — read, computer scope
- `hoody pipe cheatsheet get` — read, computer scope
- `hoody pipe connect` — action, computer scope
- `hoody pipe forward` — action, computer scope
- `hoody pipe health` — read, computer scope
- `hoody pipe metrics` — read, computer scope
- `hoody pipe open` — read, computer scope
- `hoody pipe progress stream` — read, computer scope
- `hoody pipe receive` — action, computer scope
- `hoody pipe send` — action, computer scope
- `hoody pipe share` — action, computer scope
- `hoody pipe status` — read, computer scope
- `hoody pipe url get` — read, computer scope
- `hoody run close` — action, computer scope
- `hoody run open` — read, computer scope
- `hoody run status` — read, computer scope
- `hoody share list` — read, account scope
- `hoody share stop` — action, computer scope
- `hoody support create` — write, account scope
- `hoody support reply` — write, account scope
- `hoody terminal open` — read, computer scope
- `hoody terminal sessions screenshots save` — action, computer scope
- `hoody tunnel expose` — action, computer scope
- `hoody tunnel pull` — action, computer scope
- `hoody usb devices list` — read, account scope
- `hoody usb list` — read, computer scope
- `hoody usb share` — action, computer scope
- `hoody usb stop` — action, computer scope
- `hoody watch open` — read, computer scope

---

## `hoody abusenotices` — 3 commands

Abuse notices: read the notices Hoody sent you about your servers and reply to an open one (list, get, reply)

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody abusenotices get` |  | read | Show one notice with every message in order | `api.abuseNotices.get` | `hoody abusenotices get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody abusenotices list` |  | read | List the notices Hoody sent you about servers you own, newest first | `api.abuseNotices.list` | `hoody abusenotices list --page 1 --limit 20` |
| `hoody abusenotices reply` |  | write | Reply to an open notice (plain text, up to 4,000 characters) | `api.abuseNotices.reply` | `hoody abusenotices reply 64f1a2b3c4d5e6f7a8b9c0d1 --body 'Details go here'` |

## `hoody activity` — 2 commands

HTTP activity logs and access statistics

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody activity list` |  | read | Get activity logs | `api.activity.list` | `hoody activity list --page 1 --limit 50` |
| `hoody activity stats` |  | read | Get activity stats | `api.activity.getStats` | `hoody activity stats` |

## `hoody addresses` — 13 commands

Addresses: give your app or an exec script in a computer a short public address on a shared Hoody domain, change what it opens, switch it on or off, move it to another computer

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody addresses attach` |  | write | Point an address at a computer: move it to another one, or give a detached address a computer again | `api.addresses.update` | `hoody addresses attach <id> --computer-id <computer-id>` |
| `hoody addresses check` |  | read | Check whether a name is free (this does not reserve it) | `api.addresses.check` | `hoody addresses check my-shop --domain hoody.link` |
| `hoody addresses create` |  | write | Create an address for your app or an exec script in a computer; without a name it gets a random one | `api.addresses.create` | `hoody addresses create my-shop --computer-id <computer-id> --protocol http --port 3000 --domain hoody.link --enabled` |
| `hoody addresses delete` |  | destructive | Delete an address; nobody else can get its name, and you can create it again | `api.addresses.delete` | `hoody addresses delete <id> -y` |
| `hoody addresses detach` |  | destructive | Take an address off its computer; it opens nothing until you attach it again, and its name stays yours | `api.addresses.detach` | `hoody addresses detach <id> -y` |
| `hoody addresses disable` |  | write | Switch an address off for new visits; open connections go on until they close, and its name stays yours | `api.addresses.disable` | `hoody addresses disable <id>` |
| `hoody addresses enable` |  | write | Switch an address on | `api.addresses.enable` | `hoody addresses enable <id>` |
| `hoody addresses get` |  | read | Show an address: its state, what it opens, and a move that is running | `api.addresses.get` | `hoody addresses get <id>` |
| `hoody addresses limits get` |  | read | Show how many addresses, changes and new names you have left, and the domains you can use | `api.addresses.getLimits` | `hoody addresses limits get` |
| `hoody addresses list` |  | read | List your addresses, newest first | `api.addresses.list` | `hoody addresses list --domain example.com --limit 50` |
| `hoody addresses move cancel` |  | write | Cancel the move of an address while it is still being prepared; the address stays on its old computer | `api.addresses.cancelMove` | `hoody addresses move cancel <id>` |
| `hoody addresses suggest` |  | read | Suggest a free random name (this does not reserve it) | `api.addresses.suggest` | `hoody addresses suggest --domain hoody.link` |
| `hoody addresses update` |  | write | Change what an address opens: another port, or an exec script | `api.addresses.update` | `hoody addresses update <id> --protocol http --port 3000` |

## `hoody agent` — 380 commands

AI agent — sessions, prompting, models, skills, memory, todos, workflows

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody agent bots templates add` |  | write | Add a ready-made Bot to the computer: puts its programs there, creates the Bot and sends the first message | `client.agent.bots.createFromTemplate` | `hoody agent bots templates add site-guard --address https://example.com` |
| `hoody agent bots templates list` |  | read | List the ready-made Bots: what each one does and asks (needs no computer) |  | `hoody agent bots templates list` |
| `hoody agent bots templates remove` |  | destructive | Remove a Bot made with `templates add`, with its log, archive, timer and programs. Its chats stay in `hoody agent sessions list` until you delete them there | `client.agent.bots.removeFromTemplate` | `hoody agent bots templates remove site-guard -y` |
| `hoody agent bots templates show` |  | read | Show a ready-made Bot: its questions, what it may do, and the command that adds it (needs no computer) |  | `hoody agent bots templates show page-watch` |
| `hoody agent bots templates status` |  | read | Whether a Bot made with `templates add`, its files and its timer are there | `client.agent.bots.templateStatus` | `hoody agent bots templates status site-guard` |
| `hoody agent bots voice connect` |  | action | Talk to a Bot by voice from this terminal: microphone in, spoken reply out, live transcript (long-running, Ctrl+C to stop) | `client.agent.bots.connectVoice` | `hoody agent bots voice connect --id chief` |
| `hoody agent login` |  | write | Sign the computer's agent in to Hoody with an API token read from stdin | `client.agent.login` | `hoody agent login -c COMPUTER_ID < token.txt` |
| `hoody agent acp credentialimports apply` |  | destructive | Apply a Claude Code credential import preview by its token (an Antigravity one too) | `agent.acp.applyCredentialImport` | `hoody agent acp credentialimports apply --agent claude --preview-token <preview_token>` |
| `hoody agent acp credentialimports preview` |  | write | Preview importing Claude Code credentials into a computer; returns a preview token. Antigravity credentials too | `agent.acp.previewCredentialImport` | `hoody agent acp credentialimports preview --agent claude --source-kind host --target-computer <target_computer>` |
| `hoody agent acp disable` |  | write | Disable a delegated ACP agent | `agent.acp.disable` | `hoody agent acp disable --agent claude` |
| `hoody agent acp enable` |  | write | Enable a delegated ACP agent; Hoody may then also pick it itself, e.g. for automatic reviews | `agent.acp.enable` | `hoody agent acp enable --agent claude` |
| `hoody agent acp filesyncs apply` |  | destructive | Apply a Claude Code file sync preview by its token | `agent.acp.applyFileSync` | `hoody agent acp filesyncs apply --agent claude --preview-token <preview_token>` |
| `hoody agent acp filesyncs preview` |  | write | Preview syncing Claude Code files into a computer; returns a preview token | `agent.acp.previewFileSync` | `hoody agent acp filesyncs preview --agent claude --mode file --path .claude/settings.json --source-kind host --target-computer <target_computer>` |
| `hoody agent acp model set` |  | write | Set the delegated ACP agent's model | `agent.acp.setModel` | `hoody agent acp model set --agent claude --model sonnet` |
| `hoody agent acp secrets set` |  | write | Store an ACP per-agent secret value | `agent.acp.setSecret` | `hoody agent acp secrets set --agent claude --secret <key> --value hello` |
| `hoody agent acp status` |  | read | Get BYOA ACP backend status | `agent.acp.getStatus` | `hoody agent acp status` |
| `hoody agent audio models list` |  | read | List the speech models (text-to-speech and speech-to-text) | `agent.audio.listModels` | `hoody agent audio models list --capability tts` |
| `hoody agent audio speech create` |  | write | Turn text into speech (audio bytes). The default model refuses --speed | `agent.audio.createSpeech` | `hoody agent audio speech create --input <input> --response-format mp3 --out-file <out-file>` |
| `hoody agent audio voices list` |  | read | List the voices a speech model offers | `agent.audio.listVoices` | `hoody agent audio voices list` |
| `hoody agent bots archive clear` |  | destructive | Delete a Bot's archive | `agent.bots.clearArchive` | `hoody agent bots archive clear --id abc-123 -y` |
| `hoody agent bots archive get` |  | read | Read a Bot's archive | `agent.bots.getArchive` | `hoody agent bots archive get --id abc-123 --since 0 --limit 10` |
| `hoody agent bots channels chats delete` |  | destructive | Forget a chat | `agent.bots.channels.deleteChat` | `hoody agent bots channels chats delete --id abc-123 --channel-id <cid> --chat-id <chat> -y` |
| `hoody agent bots channels chats update` |  | write | Approve, mute or configure a chat | `agent.bots.channels.updateChat` | `hoody agent bots channels chats update --id abc-123 --channel-id <cid> --chat-id <chat> --state muted` |
| `hoody agent bots channels create` |  | write | Connect a Bot to a chat app (Discord, Slack or Telegram) | `agent.bots.channels.create` | `hoody agent bots channels create --id abc-123 --kind discord --label my-label --bot-token <token> --settings-channel-lease` |
| `hoody agent bots channels credentials set` |  | write | Replace a channel's chat app credentials | `agent.bots.channels.setCredentials` | `hoody agent bots channels credentials set --id abc-123 --channel-id <cid> --bot-token <token>` |
| `hoody agent bots channels delete` |  | destructive | Delete one of a Bot's chat channels | `agent.bots.channels.delete` | `hoody agent bots channels delete --id abc-123 --channel-id <cid> -y` |
| `hoody agent bots channels get` |  | read | Get one of a Bot's chat channels | `agent.bots.channels.get` | `hoody agent bots channels get --id abc-123 --channel-id <cid>` |
| `hoody agent bots channels list` |  | read | List a Bot's chat channels | `agent.bots.channels.list` | `hoody agent bots channels list --id abc-123 --page 1 --limit 10` |
| `hoody agent bots channels pairing cancel` |  | write | Cancel a channel's pairing code | `agent.bots.channels.cancelPairing` | `hoody agent bots channels pairing cancel --id abc-123 --channel-id <cid>` |
| `hoody agent bots channels pairing create` |  | write | Make a pairing code for a channel. With --rights it works only while `dm_policy` is `pairing`; the default policy takes only --owner codes (every right) | `agent.bots.channels.createPairing` | `hoody agent bots channels pairing create --id abc-123 --channel-id <cid> --rights chat` |
| `hoody agent bots channels principals add` |  | write | Pair a person with a channel by their chat app user id | `agent.bots.channels.addPrincipal` | `hoody agent bots channels principals add --id abc-123 --channel-id <cid> --platform-user <platform_user> --name my-resource --rights chat` |
| `hoody agent bots channels principals remove` |  | destructive | Unpair a person from a channel | `agent.bots.channels.removePrincipal` | `hoody agent bots channels principals remove --id abc-123 --channel-id <cid> --principal-id <principal-id> -y` |
| `hoody agent bots channels principals update` |  | write | Change a paired person's rights, name or language | `agent.bots.channels.updatePrincipal` | `hoody agent bots channels principals update --id abc-123 --channel-id <cid> --principal-id <principal-id> --rights chat --lang en` |
| `hoody agent bots channels settings get` |  | read | Read the settings shared by all of a Bot's chat channels | `agent.bots.channels.getSettings` | `hoody agent bots channels settings get --id abc-123` |
| `hoody agent bots channels settings update` |  | write | Change the settings shared by all of a Bot's chat channels | `agent.bots.channels.updateSettings` | `hoody agent bots channels settings update --id abc-123 --hide-secrets` |
| `hoody agent bots channels setup get` |  | read | Show how to get a chat app's credentials | `agent.bots.channels.getSetup` | `hoody agent bots channels setup get --id abc-123 --kind discord --name my-resource` |
| `hoody agent bots channels update` |  | write | Change one of a Bot's chat channels | `agent.bots.channels.update` | `hoody agent bots channels update --id abc-123 --channel-id <cid> --label my-label` |
| `hoody agent bots conversation clear` |  | destructive | Make a Bot forget its conversation | `agent.bots.clearConversation` | `hoody agent bots conversation clear --id abc-123 -y` |
| `hoody agent bots create` |  | write | Create a Bot (routing is SDK-only) | `agent.bots.create` | `hoody agent bots create --name my-resource --role admin` |
| `hoody agent bots delegates list` |  | read | List the sessions a Bot opened | `agent.bots.listDelegates` | `hoody agent bots delegates list --id abc-123 --state open --page 1` |
| `hoody agent bots delegates stop` |  | write | Stop one of a Bot's delegates now (--close also closes its session) | `agent.bots.stopDelegate` | `hoody agent bots delegates stop --id abc-123 --delegate-id <sid> --close` |
| `hoody agent bots delete` |  | destructive | Delete a Bot with its log and archive | `agent.bots.delete` | `hoody agent bots delete --id abc-123 -y` |
| `hoody agent bots files delete` |  | destructive | Delete a Bot file (its record stays as a tombstone) | `agent.bots.files.delete` | `hoody agent bots files delete --id abc-123 --file-id bf_7KQ2M9T4XW1HB3ZD -y` |
| `hoody agent bots files download` |  | read | Download a Bot file (--out-file names where; --variant preview gives an image's preview) | `agent.bots.files.download` | `hoody agent bots files download --id abc-123 --file-id bf_7KQ2M9T4XW1HB3ZD --variant original --out-file <new-file>` |
| `hoody agent bots files get` |  | read | Read a Bot file's details (name, kind, size, state) | `agent.bots.files.get` | `hoody agent bots files get --id abc-123 --file-id bf_7KQ2M9T4XW1HB3ZD` |
| `hoody agent bots files list` |  | read | List a Bot's files | `agent.bots.files.list` | `hoody agent bots files list --id abc-123` |
| `hoody agent bots files upload` |  | write | Upload a file to a Bot (the bytes from --input or standard input; --name names it) | `agent.bots.files.upload` | `hoody agent bots files upload --id abc-123 --name my-resource --input ./local-file` |
| `hoody agent bots get` |  | read | Get a Bot: settings, pending gate, open delegates | `agent.bots.get` | `hoody agent bots get --id abc-123` |
| `hoody agent bots guardrails set` |  | write | Replace a Bot's guardrails | `agent.bots.setGuardrails` | `hoody agent bots guardrails set --id abc-123 --expected-revision <expected-revision> --guardrails <guardrails>` |
| `hoody agent bots list` |  | read | List the Bots | `agent.bots.list` | `hoody agent bots list --page 1 --limit 10` |
| `hoody agent bots logs get` |  | read | Read a Bot's log | `agent.bots.getLogs` | `hoody agent bots logs get --id abc-123 --since 0 --limit 10` |
| `hoody agent bots logs stream` |  | read | Follow a Bot's log (SSE) | `agent.bots.streamLogs` | `hoody agent bots logs stream --id abc-123` |
| `hoody agent bots messages keys get` |  | read | Read a Bot message by the idempotency key it was sent with | `agent.bots.messages.getByKey` | `hoody agent bots messages keys get --id abc-123 --idempotency-key <key>` |
| `hoody agent bots messages send` |  | write | Post a message to a Bot | `agent.bots.messages.send` | `hoody agent bots messages send --id abc-123 --text Hello --files id=bf_7KQ2M9T4XW1HB3ZD --attachments 'type=image,media_type=<media_type>,name=my-resource,data=<data>'` |
| `hoody agent bots noticed answer` |  | write | Answer a fault a Bot noticed (with --kind repair the Bot starts to work on it, which may cost) | `agent.bots.noticed.answer` | `hoody agent bots noticed answer --id abc-123 --fault-id <fault> --idempotency-key <idempotency_key> --kind repair` |
| `hoody agent bots noticed list` |  | read | List the faults a Bot noticed by itself | `agent.bots.noticed.list` | `hoody agent bots noticed list --id abc-123` |
| `hoody agent bots noticed report` |  | write | Hand in a fault a script noticed (the Bot is sent nothing; you are told only with --notify). Needs --title unless --over; without --plan no repair is offered | `agent.bots.noticed.report` | `hoody agent bots noticed report --id abc-123 --type <type> --key <key> --title 'My Title' --body 'Details go here' --plan <plan> --notify` |
| `hoody agent bots noticed unsilence` |  | write | Hear of a silenced matter again | `agent.bots.noticed.unsilence` | `hoody agent bots noticed unsilence --id abc-123 --fault-id <fault>` |
| `hoody agent bots reset` |  | destructive | Give a Bot a new session | `agent.bots.reset` | `hoody agent bots reset --id abc-123 -y` |
| `hoody agent bots resume` |  | write | Resume the suspended Bots of a realm | `agent.bots.resumeAll` | `hoody agent bots resume` |
| `hoody agent bots update` |  | write | Change a Bot's settings (routing is SDK-only) | `agent.bots.update` | `hoody agent bots update --id abc-123 --expected-revision <expected-revision> --name my-resource` |
| `hoody agent bots watch get` |  | read | Read what a Bot looks at by itself | `agent.bots.watch.get` | `hoody agent bots watch get --id abc-123` |
| `hoody agent bots watch set` |  | write | Set what a Bot looks at by itself (replaces all settings of the watch; switching it on with nothing to look at is refused) | `agent.bots.watch.set` | `hoody agent bots watch set --id abc-123 --enabled --sites https://example.com` |
| `hoody agent changes get` |  | read | Change tokens for the Work lists | `agent.changes.get` | `hoody agent changes get` |
| `hoody agent completions create` |  | write | Run one tool-free model completion; Stream the completion as it is produced | `agent.completions.create` | `hoody agent completions create --model hoody-ai/hoody-free --messages role=user,content=Hello` |
| `hoody agent computers list` |  | read | List computers in a realm (for binding) | `agent.computers.list` | `hoody agent computers list --page 1 --limit 10` |
| `hoody agent definitions copy` |  | write | Copy a chat agent | `agent.definitions.copy` | `hoody agent definitions copy --name my-resource --new-name <new_name>` |
| `hoody agent definitions create` |  | write | Create a chat-agent definition | `agent.definitions.create` | `hoody agent definitions create --name my-resource --frontmatter-description 'My description'` |
| `hoody agent definitions delete` |  | destructive | Delete a custom chat agent | `agent.definitions.delete` | `hoody agent definitions delete --name my-resource` |
| `hoody agent definitions effort set` |  | write | Set an agent's reasoning effort | `agent.definitions.setEffort` | `hoody agent definitions effort set --name my-resource --effort adaptive` |
| `hoody agent definitions list` |  | read | List chat-agent definitions | `agent.definitions.list` | `hoody agent definitions list --page 1 --limit 10` |
| `hoody agent definitions model set` |  | write | Set an agent's model | `agent.definitions.setModel` | `hoody agent definitions model set --name my-resource --model anthropic/claude-opus-4-8` |
| `hoody agent definitions rename` |  | write | Rename a chat agent | `agent.definitions.rename` | `hoody agent definitions rename --name my-resource --new-name <new_name>` |
| `hoody agent definitions reset` |  | write | Reset an agent to its shipped default | `agent.definitions.reset` | `hoody agent definitions reset --name general` |
| `hoody agent definitions source get` |  | read | Read a chat agent's source | `agent.definitions.getSource` | `hoody agent definitions source get --name my-resource` |
| `hoody agent definitions source set` |  | write | Write a chat agent's source | `agent.definitions.setSource` | `hoody agent definitions source set --name my-resource --content <whole-source> --expected-revision <expected-revision>` |
| `hoody agent definitions tools set` |  | write | Set an agent's tool allow-list | `agent.definitions.setTools` | `hoody agent definitions tools set --name my-resource --tools <tools>` |
| `hoody agent definitions tools toggle` |  | write | Toggle a single tool for an agent | `agent.definitions.toggleTool` | `hoody agent definitions tools toggle --name my-resource --tool <tool>` |
| `hoody agent definitions turnlimit set` |  | write | Set an agent's max-turns | `agent.definitions.setTurnLimit` | `hoody agent definitions turnlimit set --name my-resource --turns 10` |
| `hoody agent feeds bots update` |  | write | Set how many questions a day a Bot may put into a Feed | `agent.feeds.bots.update` | `hoody agent feeds bots update --id <feed> --bot-id <bot> --cards-day 10` |
| `hoody agent feeds cards answer` |  | write | Answer a card of a Feed (in a running Feed this may start new work, which may cost) | `agent.feeds.cards.answer` | `hoody agent feeds cards answer --id <feed> --card-id <card> --kind choice --choice <choice> --revision 10` |
| `hoody agent feeds cards get` |  | read | Read a card of a Feed | `agent.feeds.cards.get` | `hoody agent feeds cards get --id <feed> --card-id <card>` |
| `hoody agent feeds cards list` |  | read | List the cards that wait in a Feed | `agent.feeds.cards.list` | `hoody agent feeds cards list --id <feed>` |
| `hoody agent feeds cards undo` |  | write | Undo the last answer, map decision or change of direction in a Feed; the drafts it started are gone too, and the files the answer added unless they were changed since (in a running Feed this may cost) | `agent.feeds.cards.undo` | `hoody agent feeds cards undo --id <feed>` |
| `hoody agent feeds costs list` |  | read | List every question a Feed put to a model and what it used | `agent.feeds.costs.list` | `hoody agent feeds costs list --id <feed>` |
| `hoody agent feeds create` |  | write | Create a Feed (free until it is started). Take each model with its `via` from `hoody agent feeds models list`: with a wrong pair it never asks anything | `agent.feeds.create` | `hoody agent feeds create --name my-resource --goal <goal> --tone lively --suggestions when_asked --models-setup auto --models-questions-model hoody-ai/hoody-free --models-questions-via hoody-ai --models-work-model hoody-ai/hoody-free --models-work-via hoody-ai` |
| `hoody agent feeds delete` |  | destructive | Delete a Feed with its cards, map and drafts (exported files stay) | `agent.feeds.delete` | `hoody agent feeds delete --id <feed> -y` |
| `hoody agent feeds get` |  | read | Read a Feed | `agent.feeds.get` | `hoody agent feeds get --id <feed>` |
| `hoody agent feeds list` |  | read | List the Feeds | `agent.feeds.list` | `hoody agent feeds list` |
| `hoody agent feeds made export` |  | write | Copy a finished draft into the Feed's folder on the computer (never over a file that is there) | `agent.feeds.made.export` | `hoody agent feeds made export --id <feed> --made-id <made>` |
| `hoody agent feeds made get` |  | read | Read a draft of a Feed and mark it as seen | `agent.feeds.made.get` | `hoody agent feeds made get --id <feed> --made-id <made>` |
| `hoody agent feeds made list` |  | read | List the drafts a Feed made | `agent.feeds.made.list` | `hoody agent feeds made list --id <feed>` |
| `hoody agent feeds made remake` |  | write | Make a draft again with what is decided now (asks a model, which may cost) | `agent.feeds.made.remake` | `hoody agent feeds made remake --id <feed> --made-id <made>` |
| `hoody agent feeds made withdraw` |  | write | Remove an exported draft from the Feed's folder, while its file is unchanged (the draft stays in the Feed) | `agent.feeds.made.withdraw` | `hoody agent feeds made withdraw --id <feed> --made-id <made>` |
| `hoody agent feeds map decide` |  | write | Decide a question on the map of a Feed, or decide it anew (in a running Feed this may cost) | `agent.feeds.map.decide` | `hoody agent feeds map decide --id <feed> --place-id <place> --value hello` |
| `hoody agent feeds map get` |  | read | Read what is decided in a Feed and what is open | `agent.feeds.map.get` | `hoody agent feeds map get --id <feed>` |
| `hoody agent feeds map reopen` |  | write | Take back an answer that was given for you: its question comes again as a card (in a running Feed this may cost) | `agent.feeds.map.reopen` | `hoody agent feeds map reopen --id <feed> --place-id <place>` |
| `hoody agent feeds models list` |  | read | List the models a Feed can use here, and who pays | `agent.feeds.models.list` | `hoody agent feeds models list` |
| `hoody agent feeds pause` |  | write | Pause a Feed: it asks no model any more (a call under way is still finished and counted) | `agent.feeds.pause` | `hoody agent feeds pause --id <feed>` |
| `hoody agent feeds settings get` |  | read | Read whether Feeds are on for this computer | `agent.feeds.settings.get` | `hoody agent feeds settings get` |
| `hoody agent feeds settings set` |  | write | Turn Feeds on or off for this computer | `agent.feeds.settings.set` | `hoody agent feeds settings set --enabled` |
| `hoody agent feeds start` |  | write | Start a Feed, or go on: from now on it asks models, which may cost | `agent.feeds.start` | `hoody agent feeds start --id <feed>` |
| `hoody agent feeds update` |  | write | Change a Feed (this may cost when it had stopped because of its model or daily limit) | `agent.feeds.update` | `hoody agent feeds update --id <feed> --name my-resource --tone lively` |
| `hoody agent feeds wishes add` |  | write | Say what you want different in a Feed (in a running Feed this may cost) | `agent.feeds.wishes.add` | `hoody agent feeds wishes add --id <feed> --text Hello` |
| `hoody agent feeds wishes remove` |  | destructive | Remove a wish from a Feed | `agent.feeds.wishes.remove` | `hoody agent feeds wishes remove --id <feed> --wish-id <wish> -y` |
| `hoody agent files list` |  | read | List the files that shape the agents (paths to open in an editor) | `agent.files.list` | `hoody agent files list --page 1 --limit 10` |
| `hoody agent fusions delete` |  | destructive | Delete a fusion composite | `agent.fusions.delete` | `hoody agent fusions delete --slug <slug>` |
| `hoody agent fusions list` |  | read | List fusion composites | `agent.fusions.list` | `hoody agent fusions list --include-invalid --page 1` |
| `hoody agent fusions set` |  | write | Create or update a fusion composite | `agent.fusions.set` | `hoody agent fusions set --slug my-resource --spec-name my-resource --spec-method synthesize --spec-members 'spec=<spec>'` |
| `hoody agent gates answer` |  | write | Answer a parked question gate | `agent.gates.answer` | `hoody agent gates answer --session-id abc-123 --gate-id <gate-id> --answer <answer>` |
| `hoody agent gates approve` |  | write | Approve a pending gate. A yes to a file change also covers later changes to that file in this chat, unless you add --no-remember. A yes to a folder opens it for the rest of the chat either way; --persist-dirs, without --no-remember, can keep it open for later chats too | `agent.gates.approve` | `hoody agent gates approve --session-id abc-123 --gate-id <gate-id> --generation <generation> --no-remember` |
| `hoody agent gates deny` |  | write | Deny a pending gate | `agent.gates.deny` | `hoody agent gates deny --session-id abc-123 --gate-id <gate-id> --generation <generation>` |
| `hoody agent gates list` |  | read | List the gates waiting for a human | `agent.gates.list` | `hoody agent gates list --include-system --page 1` |
| `hoody agent gates suggest` |  | write | Propose answers for a parked question (helper model) | `agent.gates.suggest` | `hoody agent gates suggest --session-id abc-123 --mode suggest --model openai/gpt-5.4-nano` |
| `hoody agent github accounts use` |  | write | Select the active GitHub account | `agent.github.useAccount` | `hoody agent github accounts use --account github.com/octocat` |
| `hoody agent github auth login` |  | write | Sign in to GitHub with a personal access token | `agent.github.auth.login` | `hoody agent github auth login --github-token <token> --host github.com` |
| `hoody agent github auth logout` |  | write | Log out of GitHub | `agent.github.auth.logout` | `hoody agent github auth logout --account github.com/octocat` |
| `hoody agent github auth poll` |  | write | Poll a GitHub device-flow login to completion | `agent.github.auth.poll` | `hoody agent github auth poll --host github.com --device-code <device_code> --interval 10` |
| `hoody agent github auth start` |  | write | Start a GitHub device-flow login (finish with `agent github auth poll`) | `agent.github.auth.start` | `hoody agent github auth start --host github.com` |
| `hoody agent github auth status` |  | read | GitHub auth status | `agent.github.auth.getStatus` | `hoody agent github auth status` |
| `hoody agent github branches create` |  | write | Create a branch at HEAD and switch to it | `agent.github.branches.create` | `hoody agent github branches create --cwd <checkout-folder> --branch <branch>` |
| `hoody agent github branches delete` |  | destructive | Force-delete a local branch | `agent.github.branches.delete` | `hoody agent github branches delete --cwd <checkout-folder> --branch <branch> -y` |
| `hoody agent github branches list` |  | read | List GitHub branches | `agent.github.branches.list` | `hoody agent github branches list --cwd <checkout-folder>` |
| `hoody agent github branches remote get` |  | read | Read which commit a branch points at on GitHub | `agent.github.branches.getRemote` | `hoody agent github branches remote get --owner octocat --repo Hello-World --branch feature/login` |
| `hoody agent github branches use` |  | write | Switch to an existing branch | `agent.github.branches.use` | `hoody agent github branches use --cwd <checkout-folder> --branch <branch>` |
| `hoody agent github commits create` |  | write | Stage all and commit; Stage all, commit, and push (on a clean tree it pushes without a new commit) | `agent.github.commits.create` | `hoody agent github commits create --cwd <checkout-folder> --message Hello` |
| `hoody agent github commits list` |  | read | Read the 100 most recent commits | `agent.github.commits.list` | `hoody agent github commits list --cwd <checkout-folder>` |
| `hoody agent github commits message suggest` |  | write | Draft a commit message: sends the pending changes, new files too, to the model (billed) | `agent.github.commits.suggestMessage` | `hoody agent github commits message suggest --cwd <checkout-folder> --model anthropic/claude-sonnet-4-6` |
| `hoody agent github diff get` |  | read | Read the working-tree or staged diff | `agent.github.getDiff` | `hoody agent github diff get --staged --cwd <checkout-folder>` |
| `hoody agent github issues create` |  | write | Open an issue on the bound repository | `agent.github.createIssue` | `hoody agent github issues create --cwd <checkout-folder> --title 'My Title' --body 'Details go here'` |
| `hoody agent github issues list` |  | read | List issues of a repository | `agent.github.listIssues` | `hoody agent github issues list --owner <owner> --repo my-repo --state open` |
| `hoody agent github prs checkout` |  | write | Check out a pull request's head (detached) | `agent.github.prs.checkout` | `hoody agent github prs checkout --cwd <checkout-folder> --number <number>` |
| `hoody agent github prs create` |  | write | Open a pull request | `agent.github.prs.create` | `hoody agent github prs create --cwd <checkout-folder> --title 'My Title' --body 'Details go here'` |
| `hoody agent github prs list` |  | read | List pull requests of a repository | `agent.github.prs.list` | `hoody agent github prs list --owner octocat --repo Hello-World --state open` |
| `hoody agent github prs merge` |  | destructive | Merge a pull request on GitHub | `agent.github.prs.merge` | `hoody agent github prs merge --cwd <checkout-folder> --number <number> --method merge -y` |
| `hoody agent github repos clone` |  | write | Clone a GitHub repository | `agent.github.repos.clone` | `hoody agent github repos clone --repo octocat/Hello-World --shallow` |
| `hoody agent github repos credentials set` |  | write | Re-write a checkout's GitHub credential | `agent.github.repos.setCredentials` | `hoody agent github repos credentials set --cwd <checkout-folder>` |
| `hoody agent github repos list` |  | read | List GitHub repos | `agent.github.repos.list` | `hoody agent github repos list` |
| `hoody agent github repos resolve` |  | read | Resolve the checkout's GitHub owner and repository | `agent.github.repos.resolve` | `hoody agent github repos resolve --cwd <checkout-folder>` |
| `hoody agent github stash pop` |  | write | Apply and drop the most recent stash entry | `agent.github.popStash` | `hoody agent github stash pop --cwd <checkout-folder>` |
| `hoody agent github stash push` |  | write | Stash the working tree, untracked files included | `agent.github.pushStash` | `hoody agent github stash push --cwd <checkout-folder>` |
| `hoody agent github status` |  | read | GitHub working-tree status | `agent.github.getStatus` | `hoody agent github status --cwd <checkout-folder>` |
| `hoody agent github sync` |  | write | Sync (fetch → pull → push) | `agent.github.sync` | `hoody agent github sync --cwd <checkout-folder>` |
| `hoody agent github worktrees create` |  | write | Add a linked worktree | `agent.github.worktrees.create` | `hoody agent github worktrees create --cwd <checkout-folder> --path /home/user/file.txt` |
| `hoody agent github worktrees delete` |  | destructive | Remove a linked worktree | `agent.github.worktrees.delete` | `hoody agent github worktrees delete --cwd <checkout-folder> --path /home/user/file.txt -y` |
| `hoody agent github worktrees list` |  | read | List linked worktrees | `agent.github.worktrees.list` | `hoody agent github worktrees list --cwd <checkout-folder>` |
| `hoody agent health` |  | read | Standardized health check | `agent.kit.getHealth` | `hoody agent health` |
| `hoody agent hooks delete` |  | destructive | Delete a hook | `agent.hooks.delete` | `hoody agent hooks delete --session-id abc-123 --nonce <nonce> --scope user --event Notification --command 'ls -la'` |
| `hoody agent hooks disable` |  | write | Turn off all hooks of a settings scope until enabled again (user scope: every hook, in all sessions); Disable a hook (a shipped hook by --shipped-id, an ordinary hook by event, matcher and command) | `agent.hooks.disableAll`, `agent.hooks.disable` | `hoody agent hooks disable --all --session-id abc-123 --nonce <nonce> --scope user` |
| `hoody agent hooks enable` |  | write | Resume hooks (clears the hook suspension in the selected scope; another settings layer can still suspend them); Enable a hook (a shipped hook by --shipped-id, an ordinary hook by event, matcher and command) | `agent.hooks.enableAll`, `agent.hooks.enable` | `hoody agent hooks enable --all --session-id abc-123 --nonce <nonce> --scope user` |
| `hoody agent hooks list` |  | read | List hooks | `agent.hooks.list` | `hoody agent hooks list --session-id abc-123` |
| `hoody agent hooks reload` |  | write | Reload hooks from disk, without --session-id in every live session this sign-in serves | `agent.hooks.reload` | `hoody agent hooks reload` |
| `hoody agent hooks rules get` |  | read | Get the tool-call rules of the settings scopes | `agent.hooks.getRules` | `hoody agent hooks rules get` |
| `hoody agent hooks rules set` |  | write | Set the tool-call rules of a settings scope | `agent.hooks.setRules` | `hoody agent hooks rules set --session-id abc-123 --nonce <nonce> --scope user --rules @rules.json` |
| `hoody agent hooks run` |  | write | Run a hook command now (this EXECUTES the command; use `agent hooks test` for the shipped-hook dry run) | `agent.hooks.run` | `hoody agent hooks run --session-id abc-123 --event Notification --command 'ls -la'` |
| `hoody agent hooks test` |  | write | Dry-run a shipped hook against a sample command (nothing is executed) | `agent.hooks.test` | `hoody agent hooks test --session-id abc-123 --shipped-id hoody-cli-autofix --event Notification --command 'ls -la'` |
| `hoody agent hooks trust` |  | write | Acknowledge hook trust | `agent.hooks.trust` | `hoody agent hooks trust --session-id abc-123 --hash <hash>` |
| `hoody agent hooks upsert` |  | write | Upsert a hook | `agent.hooks.upsert` | `hoody agent hooks upsert --session-id abc-123 --nonce <nonce> --scope user --event Notification --command 'ls -la' --name my-resource --description 'My description'` |
| `hoody agent hooks writeintents create` |  | write | Get the one-time nonce for a hook write. Session, --op and --scope must be those of that write (--op set_disabled for enable or disable with --all) | `agent.hooks.createWriteIntent` | `hoody agent hooks writeintents create --session-id abc-123 --op upsert --scope user` |
| `hoody agent jev models list` |  | read | List the models Jev can use | `agent.jev.listModels` | `hoody agent jev models list` |
| `hoody agent jev settings get` |  | read | Read the Jev settings and usage | `agent.jev.getSettings` | `hoody agent jev settings get` |
| `hoody agent jev settings update` |  | write | Change the Jev settings | `agent.jev.updateSettings` | `hoody agent jev settings update --model hoody-ai/hoody-decide` |
| `hoody agent jev test` |  | write | Test Jev with one tiny decision | `agent.jev.test` | `hoody agent jev test` |
| `hoody agent jobs delete` |  | destructive | Cancel a pending/running job, or delete a finished record | `agent.jobs.delete` | `hoody agent jobs delete --id abc-123` |
| `hoody agent jobs get` |  | read | Get an async job's status | `agent.jobs.get` | `hoody agent jobs get --id abc-123` |
| `hoody agent jobs result get` |  | read | Get an async job's result | `agent.jobs.getResult` | `hoody agent jobs result get --id abc-123` |
| `hoody agent logs export` |  | read | Download a log export: the rows go to stdout (JSON lines, or text with --format txt); redirect them to a file | `agent.logs.export` | `hoody agent logs export` |
| `hoody agent logs get` |  | read | Read the model call behind a log row (its `llm:` ref from the log list) | `agent.logs.get` | `hoody agent logs get --ref <ref>` |
| `hoody agent logs list` |  | read | Query logs | `agent.logs.list` | `hoody agent logs list --source activity --level debug` |
| `hoody agent logs sources list` |  | read | Log sources | `agent.logs.listSources` | `hoody agent logs sources list` |
| `hoody agent logs stats` |  | read | Log statistics | `agent.logs.getStats` | `hoody agent logs stats --source daemon --level debug` |
| `hoody agent loops create` |  | write | Create a loop | `agent.loops.create` | `hoody agent loops create --session-id abc-123 --prompt <prompt> --interval <interval> --max-runs 10 --max-cost-usd 10` |
| `hoody agent loops delete` |  | destructive | Delete a loop | `agent.loops.delete` | `hoody agent loops delete --session-id abc-123 --loop-id abc-123` |
| `hoody agent loops list` |  | read | List loops across all sessions | `agent.loops.list` | `hoody agent loops list --page 1 --limit 10` |
| `hoody agent loops runs start` |  | write | Run a loop immediately | `agent.loops.startRun` | `hoody agent loops runs start --session-id abc-123 --loop-id abc-123` |
| `hoody agent loops schedule suggest` |  | write | Turn words into a cron schedule with one billed model call; it creates nothing | `agent.loops.suggestSchedule` | `hoody agent loops schedule suggest --model anthropic/claude-sonnet-5-6 --text Hello` |
| `hoody agent loops update` |  | write | Update a loop | `agent.loops.update` | `hoody agent loops update --session-id abc-123 --loop-id abc-123 --paused` |
| `hoody agent mcp delete` |  | destructive | Delete an MCP server (needs a begin-write nonce + expect-hash) | `agent.mcp.delete` | `hoody agent mcp delete --session-id abc-123 --nonce <nonce> --scope user --name my-resource --expect-hash <expect_hash>` |
| `hoody agent mcp disable` |  | write | Disable an MCP server | `agent.mcp.disable` | `hoody agent mcp disable --session-id abc-123 --nonce <nonce> --scope user --name my-resource --expect-hash <expect_hash>` |
| `hoody agent mcp enable` |  | write | Enable an MCP server | `agent.mcp.enable` | `hoody agent mcp enable --session-id abc-123 --nonce <nonce> --scope user --name my-resource --expect-hash <expect_hash>` |
| `hoody agent mcp import` |  | write | Preview what a config document would import (writes nothing); Import MCP servers from a Claude/Cursor/VS Code config (needs a begin-write nonce + expect-hash) | `agent.mcp.previewImport`, `agent.mcp.import` | `hoody agent mcp import --preview --session-id abc-123 --document <document>` |
| `hoody agent mcp list` |  | read | List configured MCP servers with live connection state | `agent.mcp.list` | `hoody agent mcp list --session-id abc-123` |
| `hoody agent mcp reconnect` |  | write | Reload MCP config from disk and reconnect live sessions | `agent.mcp.reconnect` | `hoody agent mcp reconnect --session-id abc-123` |
| `hoody agent mcp test` |  | write | Try a candidate MCP server config without saving it (human-only) | `agent.mcp.test` | `hoody agent mcp test --session-id abc-123 --name my-resource --server-command my-mcp-server --server-env key=hello` |
| `hoody agent mcp upsert` |  | write | Create or update an MCP server (needs a begin-write nonce + expect-hash) | `agent.mcp.upsert` | `hoody agent mcp upsert --session-id abc-123 --nonce <nonce> --scope user --expect-hash <expect_hash> --name my-resource --server-command my-mcp-server --server-env key=hello` |
| `hoody agent mcp writeintents create` |  | write | Mint the single-use nonce every MCP write requires | `agent.mcp.createWriteIntent` | `hoody agent mcp writeintents create --session-id abc-123 --op upsert --scope user` |
| `hoody agent memory consolidate` |  | write | Trigger a memory consolidation pass (needs a consolidate write intent) | `agent.memory.consolidate` | `hoody agent memory consolidate --project proj-abc --nonce <nonce> --min-observations 10` |
| `hoody agent memory datahost claim` |  | write | Recovery only: this computer takes over the realm's memory, with an older copy or empty. If the old host is only off, start that instead | `agent.memory.claimDataHost` | `hoody agent memory datahost claim --use-self --expect-realm <realm-id>` |
| `hoody agent memory datahost get` |  | read | Read the realm's memory data host | `agent.memory.getDataHost` | `hoody agent memory datahost get` |
| `hoody agent memory disable` |  | write | Disable agent memory | `agent.memory.disable` | `hoody agent memory disable` |
| `hoody agent memory enable` |  | write | Enable agent memory | `agent.memory.enable` | `hoody agent memory enable` |
| `hoody agent memory flush` |  | write | Flush the memory store | `agent.memory.flush` | `hoody agent memory flush` |
| `hoody agent memory graph get` |  | read | Read a project's memory relation graph | `agent.memory.getGraph` | `hoody agent memory graph get --project <project-key>` |
| `hoody agent memory items create` |  | write | Save a memory item | `agent.memory.items.create` | `hoody agent memory items create --project proj-abc --content Hello` |
| `hoody agent memory items delete` |  | destructive | Delete a memory item for good (there is no undo) | `agent.memory.items.delete` | `hoody agent memory items delete --ids abc-123 --project proj-abc --kind memory` |
| `hoody agent memory items get` |  | read | Read a memory item | `agent.memory.items.get` | `hoody agent memory items get --id abc-123 --project <folder-or-key> --kind memory` |
| `hoody agent memory items list` |  | read | List memory items | `agent.memory.items.list` | `hoody agent memory items list --project <folder-or-key> --kind memory --page 1` |
| `hoody agent memory items update` |  | write | Edit a memory item | `agent.memory.items.update` | `hoody agent memory items update --id abc-123 --project proj-abc --kind memory --content Hello` |
| `hoody agent memory projects delete` |  | destructive | Erase a memory project and everything it owns | `agent.memory.deleteProject` | `hoody agent memory projects delete --project proj-abc --nonce <nonce> -y` |
| `hoody agent memory projects list` |  | read | List memory projects | `agent.memory.listProjects` | `hoody agent memory projects list --page 1 --limit 10` |
| `hoody agent memory search` |  | write | Search memory (hybrid recall) | `agent.memory.search` | `hoody agent memory search --query 'my search' --limit 10` |
| `hoody agent memory status` |  | read | Read memory subsystem status | `agent.memory.getStatus` | `hoody agent memory status` |
| `hoody agent memory store delete` |  | destructive | Erase a realm's whole memory store, or repair one that no longer opens | `agent.memory.deleteStore` | `hoody agent memory store delete --nonce <nonce> -y` |
| `hoody agent memory writeintents create` |  | write | Mint the single-use intent a guarded memory write requires | `agent.memory.createWriteIntent` | `hoody agent memory writeintents create --op consolidate --project proj-abc` |
| `hoody agent metrics` |  | read | Prometheus metrics | `agent.kit.getMetrics` | `hoody agent metrics` |
| `hoody agent models get` |  | read | Get a model by spec | `agent.models.get` | `hoody agent models get --model <spec>` |
| `hoody agent models list` |  | read | List models | `agent.models.list` | `hoody agent models list --page 1 --limit 10` |
| `hoody agent pause` |  | write | Pause work at agent-controlled boundaries | `agent.pause` | `hoody agent pause` |
| `hoody agent pausestate get` |  | read | Show whether the agent is paused | `agent.getPauseState` | `hoody agent pausestate get` |
| `hoody agent providers accounts add` |  | write | Add an OAuth account to a provider's pool | `agent.providers.accounts.add` | `hoody agent providers accounts add --id abc-123` |
| `hoody agent providers accounts list` |  | read | List a provider's OAuth account pool | `agent.providers.accounts.list` | `hoody agent providers accounts list --id abc-123 --page 1 --limit 10` |
| `hoody agent providers accounts order set` |  | write | Set the order in which a provider's accounts take over when one reaches its limit | `agent.providers.accounts.setOrder` | `hoody agent providers accounts order set --id abc-123 --accounts <keys>` |
| `hoody agent providers accounts remove` |  | write | Remove a pooled OAuth account | `agent.providers.accounts.remove` | `hoody agent providers accounts remove --id abc-123 --account <key>` |
| `hoody agent providers accounts use` |  | write | Make a pooled OAuth account active | `agent.providers.accounts.use` | `hoody agent providers accounts use --id abc-123 --account <key>` |
| `hoody agent providers apikey delete` |  | destructive | Delete a provider API key | `agent.providers.deleteApiKey` | `hoody agent providers apikey delete --id abc-123` |
| `hoody agent providers apikey set` |  | write | Store a provider API key | `agent.providers.setApiKey` | `hoody agent providers apikey set --id abc-123 --api-key <api_key>` |
| `hoody agent providers auth default set` |  | write | Set a provider's default credential method | `agent.providers.auth.setDefault` | `hoody agent providers auth default set --id abc-123 --default <default>` |
| `hoody agent providers auth status` |  | read | Get a provider's auth status | `agent.providers.auth.getStatus` | `hoody agent providers auth status --id abc-123` |
| `hoody agent providers create` |  | write | Add a custom AI provider | `agent.providers.create` | `hoody agent providers create --id abc-123 --wire-format chat_completions --endpoint https://api.acme.example/v1 --auth-scheme bearer --models model=llama-3.3-70b` |
| `hoody agent providers delete` |  | destructive | Remove a custom AI provider and its stored key | `agent.providers.delete` | `hoody agent providers delete --id abc-123 -y` |
| `hoody agent providers get` |  | read | Get a provider | `agent.providers.get` | `hoody agent providers get --id abc-123` |
| `hoody agent providers list` |  | read | List LLM providers | `agent.providers.list` | `hoody agent providers list --page 1 --limit 10` |
| `hoody agent providers oauth code submit` |  | write | Submit a provider OAuth authorization code | `agent.providers.oauth.submitCode` | `hoody agent providers oauth code submit --id abc-123 --job-id <job> --code <code>` |
| `hoody agent providers oauth logout` |  | write | Sign out every account of a provider (one of several: agent providers accounts remove) | `agent.providers.oauth.logout` | `hoody agent providers oauth logout --id abc-123` |
| `hoody agent providers oauth poll` |  | read | Poll a provider OAuth login | `agent.providers.oauth.poll` | `hoody agent providers oauth poll --id abc-123 --job-id <job>` |
| `hoody agent providers oauth start` |  | write | Start a provider OAuth login | `agent.providers.oauth.start` | `hoody agent providers oauth start --id abc-123 --add-account` |
| `hoody agent providers update` |  | write | Change a custom AI provider | `agent.providers.update` | `hoody agent providers update --id abc-123 --wire-format chat_completions --endpoint https://api.acme.example/v1` |
| `hoody agent realms list` |  | read | List realms (for binding) | `agent.realms.list` | `hoody agent realms list --page 1 --limit 10` |
| `hoody agent realms secrets copy` |  | write | Copy named secrets into a realm; a name the realm already has is never overwritten | `agent.realms.secrets.copy` | `hoody agent realms secrets copy --id 64f1a2b3c4d5e6f7a8b9c0d1 --from <from> --vars <vars>` |
| `hoody agent realms secrets copyplan get` |  | read | List the names of the secrets that can be copied into a realm (never a value) | `agent.realms.secrets.getCopyPlan` | `hoody agent realms secrets copyplan get --id 64f1a2b3c4d5e6f7a8b9c0d1 --from <from>` |
| `hoody agent realms tokens list` |  | read | List the platform tokens the agent made for itself in its realms (never a token itself) | `agent.realms.tokens.list` | `hoody agent realms tokens list` |
| `hoody agent realms tokens revoke` |  | destructive | Revoke the agent's own tokens for a realm; it gets no new ones until the realm is selected again | `agent.realms.tokens.revoke` | `hoody agent realms tokens revoke --id 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody agent realms use` |  | write | Switch the agent's active realm | `agent.realms.use` | `hoody agent realms use --id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody agent restart` |  | write | Restart the agent of a computer with the same settings | `agent.kit.restart` | `hoody agent restart --start-id abc-123 -y` |
| `hoody agent resume` |  | write | Resume work at agent-controlled boundaries | `agent.resume` | `hoody agent resume` |
| `hoody agent sessions aftercompaction set` |  | write | Set the message a session re-adds after every compaction | `agent.sessions.setAfterCompaction` | `hoody agent sessions aftercompaction set --id abc-123 --text Hello` |
| `hoody agent sessions agent set` |  | write | Switch the chat agent | `agent.sessions.setAgent` | `hoody agent sessions agent set --id abc-123 --agent my-agent` |
| `hoody agent sessions approval get` |  | read | Read a session's approval policy | `agent.sessions.approval.get` | `hoody agent sessions approval get --id abc-123` |
| `hoody agent sessions approval rules delete` |  | destructive | Remove one session permission rule | `agent.sessions.approval.deleteRule` | `hoody agent sessions approval rules delete --id abc-123 --tool <tool>` |
| `hoody agent sessions approval rules set` |  | write | Set one session permission rule | `agent.sessions.approval.setRule` | `hoody agent sessions approval rules set --id abc-123 --tool <tool> --decision deny` |
| `hoody agent sessions approval update` |  | write | Set a session's approval mode and lock. Switching to always removes the session's allow rules and turns YOLO and auto-reply off; every later decision then needs an approver lease (agent sessions approverlease claim), and work that cannot wait for a yes, such as subagents, is refused. A lock stays for the whole session | `agent.sessions.approval.update` | `hoody agent sessions approval update --id abc-123 --mode always` |
| `hoody agent sessions approverlease claim` |  | write | Acquire the right to answer this session's gates | `agent.sessions.approverLease.claim` | `hoody agent sessions approverlease claim --id abc-123 --holder <holder>` |
| `hoody agent sessions approverlease release` |  | write | Release the approver lease | `agent.sessions.approverLease.release` | `hoody agent sessions approverlease release --id abc-123 --approver-lease <lease>` |
| `hoody agent sessions approverlease renew` |  | write | Renew the approver lease | `agent.sessions.approverLease.renew` | `hoody agent sessions approverlease renew --id abc-123 --approver-lease <lease>` |
| `hoody agent sessions attachments claim` |  | write | Hold a live session and its parked gate alive | `agent.sessions.attachments.claim` | `hoody agent sessions attachments claim --id abc-123` |
| `hoody agent sessions attachments release` |  | write | Release an attachment lease | `agent.sessions.attachments.release` | `hoody agent sessions attachments release --id abc-123 --lease-id abc-123` |
| `hoody agent sessions attachments renew` |  | write | Renew an attachment lease | `agent.sessions.attachments.renew` | `hoody agent sessions attachments renew --id abc-123 --lease-id abc-123` |
| `hoody agent sessions autoreply update` |  | write | Arm/disarm the auto-reply loop | `agent.sessions.autoReply.update` | `hoody agent sessions autoreply update --id abc-123 --armed --rounds 10` |
| `hoody agent sessions autoreply writes disable` |  | write | Flip the auto-reply write opt-in | `agent.sessions.autoReply.disableWrites` | `hoody agent sessions autoreply writes disable --id abc-123` |
| `hoody agent sessions autoreply writes enable` |  | write | Flip the auto-reply write opt-in | `agent.sessions.autoReply.enableWrites` | `hoody agent sessions autoreply writes enable --id abc-123` |
| `hoody agent sessions close` |  | write | Close the session (teardown) | `agent.sessions.close` | `hoody agent sessions close --id abc-123` |
| `hoody agent sessions commands get` |  | read | Get a command's receipt | `agent.sessions.commands.get` | `hoody agent sessions commands get --id abc-123 --command-id abc-123` |
| `hoody agent sessions commands keys get` |  | read | Read a command by the idempotency key it was sent with | `agent.sessions.commands.getByKey` | `hoody agent sessions commands keys get --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions commands keys retire` |  | write | Retire a command key no read found, so a lost command can never be admitted later | `agent.sessions.commands.retireKey` | `hoody agent sessions commands keys retire --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions commands send` |  | write | Send a message, an interrupt or a stop to a session (a message can decline a waiting approval or question by default; --on-gate wait leaves it pending) | `agent.sessions.commands.send` | `hoody agent sessions commands send --id abc-123 --idempotency-key <idempotency_key> --kind message --text Hello` |
| `hoody agent sessions commands withdraw` |  | write | Take back a queued message the session has not taken yet | `agent.sessions.commands.withdraw` | `hoody agent sessions commands withdraw --id abc-123 --command-id abc-123` |
| `hoody agent sessions create` |  | write | Create, fork, or attach a session | `agent.sessions.create` | `hoody agent sessions create --model openai/gpt-5.4-nano --tool-mode standard` |
| `hoody agent sessions createkeys get` |  | read | Read what a keyed session create became | `agent.sessions.getCreateKey` | `hoody agent sessions createkeys get --idempotency-key <key>` |
| `hoody agent sessions createkeys retire` |  | write | Retire a session create key no read found, so a lost create can never land later | `agent.sessions.retireCreateKey` | `hoody agent sessions createkeys retire --idempotency-key <key>` |
| `hoody agent sessions delete` |  | destructive | Delete a session and its stored record (`agent sessions close` only tears the live session down) | `agent.sessions.delete` | `hoody agent sessions delete --id abc-123` |
| `hoody agent sessions directories list` |  | read | List distinct session working directories | `agent.sessions.listDirectories` | `hoody agent sessions directories list` |
| `hoody agent sessions effort set` |  | write | Set reasoning effort | `agent.sessions.setEffort` | `hoody agent sessions effort set --id abc-123 --effort low` |
| `hoody agent sessions get` |  | read | Get a session summary | `agent.sessions.get` | `hoody agent sessions get --id abc-123` |
| `hoody agent sessions hoodyenv disable` |  | write | Toggle Hoody shell-env injection | `agent.sessions.disableHoodyEnv` | `hoody agent sessions hoodyenv disable --id abc-123` |
| `hoody agent sessions hoodyenv enable` |  | write | Toggle Hoody shell-env injection | `agent.sessions.enableHoodyEnv` | `hoody agent sessions hoodyenv enable --id abc-123` |
| `hoody agent sessions images get` |  | read | Read an image attached to a session message | `agent.sessions.getImage` | `hoody agent sessions images get --id abc-123 --image-id abc-123 --out-file <out-file>` |
| `hoody agent sessions list` |  | read | List sessions | `agent.sessions.list` | `hoody agent sessions list --include-system --order started` |
| `hoody agent sessions loops list` |  | read | List a session's loops | `agent.sessions.listLoops` | `hoody agent sessions loops list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions model set` |  | write | Switch the session model | `agent.sessions.setModel` | `hoody agent sessions model set --id abc-123 --model anthropic/claude-opus-4-8 --scope session` |
| `hoody agent sessions rename` |  | write | Rename a session | `agent.sessions.rename` | `hoody agent sessions rename --id abc-123 --name my-resource` |
| `hoody agent sessions replay` |  | read | Replay a live session's buffered events | `agent.sessions.replay` | `hoody agent sessions replay --id abc-123` |
| `hoody agent sessions rules applicable list` |  | read | Show which tool-call rules apply to a session's calls | `agent.sessions.listApplicableRules` | `hoody agent sessions rules applicable list --id abc-123 --agent my-agent` |
| `hoody agent sessions shells list` |  | read | List a session's background shells | `agent.sessions.listShells` | `hoody agent sessions shells list --id abc-123` |
| `hoody agent sessions shells output get` |  | read | Read the end of what a session's background shell has written | `agent.sessions.getShellOutput` | `hoody agent sessions shells output get --id abc-123 --shell-id abc-123 --tail-bytes 16384` |
| `hoody agent sessions shells stop` |  | write | Stop one of a session's background shells | `agent.sessions.stopShell` | `hoody agent sessions shells stop --id abc-123 --shell-id abc-123 --idempotency-key <idempotency_key>` |
| `hoody agent sessions slashcommands list` |  | read | List the slash commands a session's chat offers | `agent.sessions.listSlashCommands` | `hoody agent sessions slashcommands list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions snapshot get` |  | read | Read a session's recoverable state | `agent.sessions.getSnapshot` | `hoody agent sessions snapshot get --id abc-123` |
| `hoody agent sessions tasks cancel` |  | write | Cancel all background tasks; Cancel a background task | `agent.sessions.tasks.cancelAll`, `agent.sessions.tasks.cancel` | `hoody agent sessions tasks cancel --all --id abc-123` |
| `hoody agent sessions tasks list` |  | read | List a session's background tasks | `agent.sessions.tasks.list` | `hoody agent sessions tasks list --id abc-123` |
| `hoody agent sessions tasks transcript get` |  | read | Read a background task's transcript | `agent.sessions.tasks.getTranscript` | `hoody agent sessions tasks transcript get --id abc-123 --task-id <tid>` |
| `hoody agent sessions tools list` |  | read | List a session's effective tool set | `agent.sessions.tools.list` | `hoody agent sessions tools list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions tools mcp list` |  | read | List a session's MCP tools | `agent.sessions.tools.listMcp` | `hoody agent sessions tools mcp list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions tools run` |  | write | Run a tool inside a live session (gated) | `agent.sessions.tools.run` | `hoody agent sessions tools run --id abc-123 --tool my-resource --params @params.json` |
| `hoody agent sessions transcript get` |  | read | Read a session's transcript without attaching | `agent.sessions.getTranscript` | `hoody agent sessions transcript get --id abc-123` |
| `hoody agent sessions trim` |  | write | Trim session history to a turn index | `agent.sessions.trim` | `hoody agent sessions trim --id abc-123 --turn-idx 10` |
| `hoody agent sessions turns cancel` |  | write | Cancel the active turn (Esc) | `agent.sessions.turns.cancel` | `hoody agent sessions turns cancel --id abc-123` |
| `hoody agent sessions turns create` |  | write | Dispatch a turn (retry-safe with an idempotency key) | `agent.sessions.turns.create` | `hoody agent sessions turns create --id abc-123 --text Hello` |
| `hoody agent sessions turns get` |  | read | Get a turn's durable receipt | `agent.sessions.turns.get` | `hoody agent sessions turns get --id abc-123 --turn-id abc-123` |
| `hoody agent sessions turns keys get` |  | read | Read a turn by the idempotency key it was sent with | `agent.sessions.turns.getByKey` | `hoody agent sessions turns keys get --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions turns keys retire` |  | write | Retire a turn key no read found, so a lost turn can never be admitted later | `agent.sessions.turns.retireKey` | `hoody agent sessions turns keys retire --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions turns list` |  | read | List a session's durable turn receipts | `agent.sessions.turns.list` | `hoody agent sessions turns list --id abc-123 --limit 10` |
| `hoody agent sessions turns run` |  | write | Dispatch a turn and block to completion | `agent.sessions.turns.run` | `hoody agent sessions turns run --id abc-123 --text Hello` |
| `hoody agent sessions usage get` |  | read | Read a session's per-call LLM usage and totals | `agent.sessions.getUsage` | `hoody agent sessions usage get --id abc-123` |
| `hoody agent sessions verbosity set` |  | write | Set response verbosity | `agent.sessions.setVerbosity` | `hoody agent sessions verbosity set --id abc-123 --level normal` |
| `hoody agent sessions waiters cancel` |  | write | Cancel a waiter | `agent.sessions.waiters.cancel` | `hoody agent sessions waiters cancel --id abc-123 --waiter-id abc-123` |
| `hoody agent sessions waiters create` |  | write | Wait for an outcome in another session's work | `agent.sessions.waiters.create` | `hoody agent sessions waiters create --id abc-123 --target-session-id <target-session-id> --outcomes @outcomes.json` |
| `hoody agent sessions waiters get` |  | read | Get a waiter | `agent.sessions.waiters.get` | `hoody agent sessions waiters get --id abc-123 --waiter-id abc-123` |
| `hoody agent sessions waiters list` |  | read | List a session's waiters | `agent.sessions.waiters.list` | `hoody agent sessions waiters list --id abc-123 --state waiting` |
| `hoody agent sessions workflows start` |  | write | Run a workflow onto an existing session | `agent.sessions.startWorkflow` | `hoody agent sessions workflows start --id abc-123 --workflow my-resource` |
| `hoody agent sessions yolo disable` |  | write | Arm or disarm YOLO auto-approve | `agent.sessions.disableYolo` | `hoody agent sessions yolo disable --id abc-123` |
| `hoody agent sessions yolo enable` |  | write | Arm or disarm YOLO auto-approve | `agent.sessions.enableYolo` | `hoody agent sessions yolo enable --id abc-123` |
| `hoody agent settings defaultagent get` |  | read | Read the chat agent new sessions of a realm start on | `agent.settings.getDefaultAgent` | `hoody agent settings defaultagent get` |
| `hoody agent settings defaultagent set` |  | write | Set the chat agent new sessions of a realm start on, if the last read one still applies | `agent.settings.setDefaultAgent` | `hoody agent settings defaultagent set --agent my-agent --expected-agent <expected_agent>` |
| `hoody agent settings features list` |  | read | Read the agent features | `agent.settings.listFeatures` | `hoody agent settings features list` |
| `hoody agent settings features update` |  | write | Turn agent features on or off | `agent.settings.updateFeatures` | `hoody agent settings features update --features session_titles=false` |
| `hoody agent settings get` |  | read | Get settings | `agent.settings.get` | `hoody agent settings get` |
| `hoody agent settings hookselftrust disable` |  | write | Make every hook change wait for a person's own review (off only: it cannot be turned on from here) | `agent.settings.disableHooksAgentSelfTrust` | `hoody agent settings hookselftrust disable` |
| `hoody agent settings instructions get` |  | read | Read the agent instructions and their revision | `agent.settings.getInstructions` | `hoody agent settings instructions get` |
| `hoody agent settings instructions set` |  | write | Replace the agent instructions if their revision still matches | `agent.settings.setInstructions` | `hoody agent settings instructions set --text Hello --enabled --expected-revision <expected_revision>` |
| `hoody agent settings memory get` |  | read | Read a realm's memory models and context budget | `agent.settings.getMemory` | `hoody agent settings memory get` |
| `hoody agent settings memory update` |  | write | Change a realm's memory models and context budget if their revision still matches | `agent.settings.updateMemory` | `hoody agent settings memory update --budget-tokens 500 --expected-revision <expected_revision>` |
| `hoody agent settings speech get` |  | read | Read the default speech models | `agent.settings.getSpeech` | `hoody agent settings speech get` |
| `hoody agent settings speech update` |  | write | Change the default speech models | `agent.settings.updateSpeech` | `hoody agent settings speech update --tts-model <tts-model>` |
| `hoody agent settings spendcaps get` |  | read | Read the spend caps chats are held to | `agent.settings.getSpendCaps` | `hoody agent settings spendcaps get` |
| `hoody agent settings spendcaps set` |  | write | Replace the spend caps if their revision still matches | `agent.settings.setSpendCaps` | `hoody agent settings spendcaps set --max-session-usd 10 --max-turn-usd 10 --action stop --expected-revision <expected_revision>` |
| `hoody agent settings toolaliases get` |  | read | Read whether Claude Code sessions are also offered Claude's own tool names | `agent.settings.getToolAliases` | `hoody agent settings toolaliases get` |
| `hoody agent settings toolaliases set` |  | write | Turn Claude's own tool names on or off for Claude Code sessions | `agent.settings.setToolAliases` | `hoody agent settings toolaliases set --enabled` |
| `hoody agent settings tools get` |  | read | Read the search programs and the review panel switch | `agent.settings.getTools` | `hoody agent settings tools get` |
| `hoody agent settings tools update` |  | write | Change the search programs and the review panel switch (they apply after a restart of the agent) | `agent.settings.updateTools` | `hoody agent settings tools update --grep-backend grep --glob-backend builtin` |
| `hoody agent settings update` |  | write | Patch settings | `agent.settings.update` | `hoody agent settings update --patch @patch.json` |
| `hoody agent settings whereagentswork get` |  | read | Read where agents may work | `agent.settings.getWhereAgentsWork` | `hoody agent settings whereagentswork get` |
| `hoody agent skills create` |  | write | Create a skill | `agent.skills.create` | `hoody agent skills create --name my-resource` |
| `hoody agent skills delete` |  | destructive | Delete a skill for good. It also goes from the person's other computers of the same realm when they next sync (a project's own skill only here) | `agent.skills.delete` | `hoody agent skills delete --root-dir <root_dir> --rel-dir <rel_dir>` |
| `hoody agent skills disable` |  | write | Disable a skill | `agent.skills.disable` | `hoody agent skills disable --name my-resource` |
| `hoody agent skills enable` |  | write | Enable a skill | `agent.skills.enable` | `hoody agent skills enable --name my-resource` |
| `hoody agent skills hub cache clear` |  | write | Clear the skill hub cache | `agent.skills.hub.clearCache` | `hoody agent skills hub cache clear` |
| `hoody agent skills hub cache stats` |  | read | Skill hub cache stats | `agent.skills.hub.getCacheStats` | `hoody agent skills hub cache stats` |
| `hoody agent skills hub install` |  | write | Install a hub skill | `agent.skills.hub.install` | `hoody agent skills hub install --package-digest <package_digest>` |
| `hoody agent skills hub preview` |  | read | Preview a hub skill | `agent.skills.hub.preview` | `hoody agent skills hub preview --provider <provider> --source <source> --skill-id abc-123` |
| `hoody agent skills hub search` |  | read | Search the skill hub | `agent.skills.hub.search` | `hoody agent skills hub search --query 'my search'` |
| `hoody agent skills import` |  | write | Apply a skill import | `agent.skills.import` | `hoody agent skills import --source claude --items 'rel_dir=<rel_dir>'` |
| `hoody agent skills list` |  | read | List skills | `agent.skills.list` | `hoody agent skills list --page 1 --limit 10` |
| `hoody agent skills rename` |  | write | Rename a skill | `agent.skills.rename` | `hoody agent skills rename --root-dir <root_dir> --rel-dir <rel_dir> --new-name <new_name>` |
| `hoody agent skills scan` |  | read | Scan for importable skills | `agent.skills.scan` | `hoody agent skills scan --source claude` |
| `hoody agent skills source get` |  | read | Read a skill's source | `agent.skills.getSource` | `hoody agent skills source get --root-dir /srv/team-config/skills --rel-dir my-skill` |
| `hoody agent skills source set` |  | write | Write a skill's source | `agent.skills.setSource` | `hoody agent skills source set --root-dir <root_dir> --rel-dir <rel_dir> --content <whole-source> --base-gen <gen>` |
| `hoody agent skills trust` |  | write | Let a skill that was installed, imported, written by the agent or comes with a project run its code. One you wrote yourself outside a project needs none (404) | `agent.skills.trust` | `hoody agent skills trust --root-dir <root_dir> --rel-dir <rel_dir>` |
| `hoody agent skills untrust` |  | write | Take back a skill's right to run its code. One you wrote yourself outside a project is always trusted (404): switch it off with `hoody agent skills disable` | `agent.skills.untrust` | `hoody agent skills untrust --root-dir <root_dir> --rel-dir <rel_dir>` |
| `hoody agent todos archive` |  | write | Archive a todo | `agent.todos.archive` | `hoody agent todos archive --id abc-123 --revision 10` |
| `hoody agent todos archived purge` |  | write | Delete for good the todos archived more than 90 days ago, or whose archive time cannot be read | `agent.todos.purgeArchived` | `hoody agent todos archived purge` |
| `hoody agent todos cancel` |  | write | Cancel a todo's run | `agent.todos.cancel` | `hoody agent todos cancel --id abc-123` |
| `hoody agent todos claim` |  | write | Claim a todo | `agent.todos.claim` | `hoody agent todos claim --id abc-123 --session-id abc-123 --revision 10` |
| `hoody agent todos comments create` |  | write | Comment on a todo | `agent.todos.createComment` | `hoody agent todos comments create --id abc-123 --text Hello` |
| `hoody agent todos create` |  | write | File a todo | `agent.todos.create` | `hoody agent todos create --title-auto --body 'Details go here' --cwd <cwd>` |
| `hoody agent todos get` |  | read | Read a todo | `agent.todos.get` | `hoody agent todos get --id abc-123` |
| `hoody agent todos list` |  | read | List todos | `agent.todos.list` | `hoody agent todos list` |
| `hoody agent todos messages send` |  | write | Comment + run an orchestrator turn | `agent.todos.sendMessage` | `hoody agent todos messages send --id abc-123 --text Hello` |
| `hoody agent todos proposals approve` |  | write | Approve a todo proposal | `agent.todos.approveProposal` | `hoody agent todos proposals approve --id abc-123 --proposal-id <proposal-id>` |
| `hoody agent todos proposals askagain` |  | write | Ask again for a step of a todo nobody decided in time | `agent.todos.proposals.askAgain` | `hoody agent todos proposals askagain --id abc-123 --proposal-id <proposal-id>` |
| `hoody agent todos proposals deny` |  | write | Deny a todo proposal | `agent.todos.denyProposal` | `hoody agent todos proposals deny --id abc-123 --proposal-id <proposal-id>` |
| `hoody agent todos release` |  | write | Release a todo | `agent.todos.release` | `hoody agent todos release --id abc-123 --session-id abc-123 --outcome done` |
| `hoody agent todos revision get` |  | read | Get the todos store revision | `agent.todos.getRevision` | `hoody agent todos revision get` |
| `hoody agent todos snooze` |  | write | Snooze a todo | `agent.todos.snooze` | `hoody agent todos snooze --id abc-123 --wake-at 2099-01-01T00:00:00Z --revision 10` |
| `hoody agent todos start` |  | write | Start a background agent that works on a todo. This counts as the approval and may cost money | `agent.todos.start` | `hoody agent todos start --id abc-123 --agent my-agent` |
| `hoody agent todos triage` |  | write | Run an LLM triage pass | `agent.todos.triage` | `hoody agent todos triage` |
| `hoody agent todos update` |  | write | Update a todo (CAS) | `agent.todos.update` | `hoody agent todos update --id abc-123 --revision 10 --title 'My Title' --body 'Details go here'` |
| `hoody agent tools get` |  | read | Get one tool schema | `agent.tools.get` | `hoody agent tools get --name my-resource` |
| `hoody agent tools list` |  | read | List the tool catalogue | `agent.tools.list` | `hoody agent tools list --page 1 --limit 10` |
| `hoody agent tools readonly list` |  | read | List the read-only tool subset | `agent.tools.listReadOnly` | `hoody agent tools readonly list --page 1 --limit 10` |
| `hoody agent tools run` |  | write | Run a tool (sessionless, gated); Run the tool with a streamed result | `agent.tools.run` | `hoody agent tools run --name my-resource --params @params.json` |
| `hoody agent tools start` |  | write | Run a tool asynchronously (sessionless, gated) | `agent.tools.start` | `hoody agent tools start --name my-resource --params @params.json` |
| `hoody agent usage accounts list` |  | read | Usage rollup by account | `agent.usage.listByAccount` | `hoody agent usage accounts list --since 1750000000` |
| `hoody agent usage models list` |  | read | Usage rollup by model | `agent.usage.listByModel` | `hoody agent usage models list --since 1750000000` |
| `hoody agent usage stats` |  | read | Cross-session statistics | `agent.usage.getStats` | `hoody agent usage stats --scope all` |
| `hoody agent version` |  | read | Agent API version and capabilities | `agent.kit.getVersion` | `hoody agent version` |
| `hoody agent whoami` |  | read | Hoody platform identity and realm scope | `agent.whoami` | `hoody agent whoami` |
| `hoody agent work stop` |  | write | Stop the work running in the realm that the caller may see, up to 256 items per call (loops are paused); repeat with --after &lt;next_cursor&gt; while the answer has one | `agent.stopAllWork` | `hoody agent work stop --all` |
| `hoody agent workflows delete` |  | destructive | Delete a workflow definition | `agent.workflows.delete` | `hoody agent workflows delete --name my-resource` |
| `hoody agent workflows get` |  | read | Read one workflow definition | `agent.workflows.get` | `hoody agent workflows get --name my-resource --include-revision` |
| `hoody agent workflows hide` |  | write | Hide a workflow | `agent.workflows.hide` | `hoody agent workflows hide --name my-resource` |
| `hoody agent workflows list` |  | read | List workflow definitions | `agent.workflows.list` | `hoody agent workflows list --page 1 --limit 10` |
| `hoody agent workflows messages send` |  | write | Send a message to a running workflow | `agent.workflows.sendMessage` | `hoody agent workflows messages send --session-id abc-123 --text Hello` |
| `hoody agent workflows runs cancel` |  | write | Cancel a workflow run | `agent.workflows.runs.cancel` | `hoody agent workflows runs cancel --run-id abc-123` |
| `hoody agent workflows runs get` |  | read | Get one workflow run by id | `agent.workflows.runs.get` | `hoody agent workflows runs get --run-id abc-123` |
| `hoody agent workflows runs list` |  | read | Snapshot in-flight and recent workflow runs | `agent.workflows.runs.list` | `hoody agent workflows runs list --page 1 --limit 10` |
| `hoody agent workflows runs resume` |  | write | Resume a failed or cancelled workflow run | `agent.workflows.runs.resume` | `hoody agent workflows runs resume --run-id abc-123 --session-id abc-123` |
| `hoody agent workflows set` |  | write | Create or replace a workflow definition | `agent.workflows.set` | `hoody agent workflows set --name my-resource --definition @workflow.json` |
| `hoody agent workflows start` |  | write | Run a workflow in a new session | `agent.workflows.start` | `hoody agent workflows start --name my-resource` |
| `hoody agent workflows summary set` |  | write | Set or clear a workflow's summary | `agent.workflows.setSummary` | `hoody agent workflows summary set --name my-resource --summary <summary>` |
| `hoody agent workflows unhide` |  | write | Unhide a workflow | `agent.workflows.unhide` | `hoody agent workflows unhide --name my-resource` |

## `hoody ai` — 2 commands

Hoody AI catalog and models

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody ai freeusage get` |  | read | Show how much of each of your servers' free AI allowance is used | `api.ai.getFreeUsage` | `hoody ai freeusage get` |
| `hoody ai models list` |  | read | List available AI models (Hoody catalog) | `api.ai.listModels` | `hoody ai models list` |

## `hoody auth` — 43 commands

Authentication, tokens, and 2FA

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody auth 2fa backupcodes rotate` |  | action | Regenerate Backup Codes | `api.auth.twoFactor.rotateBackupCodes` | `hoody auth 2fa backupcodes rotate --password <password> --code <code> -y` |
| `hoody auth 2fa disable` |  | destructive | Disable 2FA | `api.auth.twoFactor.disable` | `hoody auth 2fa disable --password <password> --code <code> -y` |
| `hoody auth 2fa enrollment undo` |  | destructive | Undo a two-factor enrollment from the alert email link. Ends every session, clears password and GitHub/Google sign-in, revokes all auth tokens and Bot keys | `api.auth.twoFactor.undoEnrollment` | `hoody auth 2fa enrollment undo --link-token <token> -y` |
| `hoody auth 2fa setup confirm` |  | action | Complete 2FA Setup | `api.auth.twoFactor.confirmSetup` | `hoody auth 2fa setup confirm --code <code>` |
| `hoody auth 2fa setup start` |  | action | Initialize 2FA Setup | `api.auth.twoFactor.startSetup` | `hoody auth 2fa setup start --password <password>` |
| `hoody auth 2fa status` |  | read | Get 2FA Status | `api.auth.twoFactor.getStatus` | `hoody auth 2fa status` |
| `hoody auth 2fa tokengate disable` |  | write | Stop requiring a two-factor code from a login session to create or copy auth tokens, create or rotate Bot URL keys, repoint a Bot URL, pair Bots, and for some changes to these and to email (webhooks, forwarding, shared mailboxes) | `api.auth.twoFactor.disableTokenGate` | `hoody auth 2fa tokengate disable --password <password> --otp-code <otp_code>` |
| `hoody auth 2fa tokengate enable` |  | write | Require a two-factor code from a login session to create or copy auth tokens, create or rotate Bot URL keys, repoint a Bot URL, pair Bots, and for some changes to these and to email (webhooks, forwarding, shared mailboxes) | `api.auth.twoFactor.enableTokenGate` | `hoody auth 2fa tokengate enable` |
| `hoody auth 2fa verify` |  | action | Verify 2FA Code During Login | `api.auth.twoFactor.verify` | `hoody auth 2fa verify --temp-token <temp_token> --code <code> --response-mode tokens` |
| `hoody auth config get` |  | read | Show the public sign-in configuration | `api.auth.getConfig` | `hoody auth config get` |
| `hoody auth device poll` |  | action | Poll for device sign-in tokens and save the session | `api.auth.device.poll` | `hoody auth device poll --device-code <device_code> --code-verifier dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk` |
| `hoody auth device start` |  | action | Start a device sign-in and print the code to enter in a browser | `api.auth.device.start` | `hoody auth device start --code-challenge E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM` |
| `hoody auth email change cancel` |  | action | Cancel a pending email change | `api.auth.email.cancelChange` | `hoody auth email change cancel` |
| `hoody auth email change confirm` |  | write | Confirm an email change with the link token | `api.auth.email.confirmChange` | `hoody auth email change confirm --link-token <token>` |
| `hoody auth email change start` |  | write | Start changing the account email (needs the password, and a 2FA code when 2FA is on) | `api.auth.email.startChange` | `hoody auth email change start --new-email new.name@example.com --current-password <current_password>` |
| `hoody auth email change undo` |  | destructive | Undo an email change from the old address. Ends every session, clears password and GitHub/Google sign-in, revokes all auth tokens and Bot keys | `api.auth.email.undoChange` | `hoody auth email change undo --link-token <token> -y` |
| `hoody auth email disown` |  | write | Answer a verification email with "I didn't create this account" | `api.auth.email.disown` | `hoody auth email disown --link-token <token>` |
| `hoody auth email verification send` |  | write | Resend verification email | `api.auth.email.sendVerification` | `hoody auth email verification send --email user@example.com` |
| `hoody auth email verify` |  | write | Verify email address | `api.auth.email.verify` | `hoody auth email verify --link-token <token> --response-mode tokens` |
| `hoody auth identityclaims create` |  | action | Issue a signed identity claim bound to an audience | `api.auth.createIdentityClaim` | `hoody auth identityclaims create --audience myapp.example.com --expires-in 3600` |
| `hoody auth oauth authorize` |  | action | Begin a PKCE authorization with a sign-in intent token | `api.auth.oauth.authorize` | `hoody auth oauth authorize --code-challenge <code_challenge> --redirect-uri <redirect_uri> --token "$AUTH_INTENT_TOKEN"` |
| `hoody auth oauth exchange` |  | action | Exchange a PKCE authorization code for a session | `api.auth.oauth.exchange` | `hoody auth oauth exchange --code <code> --code-verifier <code_verifier> --redirect-uri <redirect_uri>` |
| `hoody auth oauth intents cancel` |  | action | Cancel a pending sign-in intent or 2FA temporary token | `api.auth.oauth.cancelIntent` | `hoody auth oauth intents cancel --token "$AUTH_INTENT_TOKEN"` |
| `hoody auth password recover` |  | write | Request password reset | `api.auth.recoverPassword` | `hoody auth password recover --email user@example.com` |
| `hoody auth password reset` |  | write | Reset password | `api.auth.resetPassword` | `hoody auth password reset --link-token <token> --password <password>` |
| `hoody auth refresh` |  | action | Refresh access token | `api.auth.refresh` | `hoody auth refresh --refresh-token <refresh_token>` |
| `hoody auth sessions list` |  | read | List your sign-in sessions | `api.auth.sessions.list` | `hoody auth sessions list --state active --limit 50` |
| `hoody auth sessions revoke` |  | destructive | End one sign-in session (use 'current' for this one); End every other sign-in session; this one stays signed in | `api.auth.sessions.revoke`, `api.auth.sessions.revokeOthers` | `hoody auth sessions revoke 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody auth tokens copy` |  | write | Copy auth token | `api.auth.tokens.copy` | `hoody auth tokens copy 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |
| `hoody auth tokens create` |  | write | Create a new auth token | `api.auth.tokens.create` | `hoody auth tokens create --alias clever-dolphin --permission-template read_only` |
| `hoody auth tokens delete` |  | destructive | Delete auth token; every token made using it stops working too, a copy you made of it while signed in stays | `api.auth.tokens.delete` | `hoody auth tokens delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody auth tokens get` |  | read | Get the calling auth token (no id) or an auth token by id; Get auth token by id | `api.auth.tokens.getCurrent`, `api.auth.tokens.get` | `hoody auth tokens get` |
| `hoody auth tokens list` |  | read | List auth tokens | `api.auth.tokens.list` | `hoody auth tokens list` |
| `hoody auth tokens publicprofiles get` |  | read | Get auth token public profile by public key | `api.auth.tokens.getPublicProfile` | `hoody auth tokens publicprofiles get 4a1f8c2d3e5b6079a1c2d3e4f50617283940a1b2c3d4e5f60718293a4b5c6d7e` |
| `hoody auth tokens publicprofiles update` |  | write | Update current auth token public profile | `api.auth.tokens.updatePublicProfile` | `hoody auth tokens publicprofiles update --public-key <public-key>` |
| `hoody auth tokens realms add` |  | write | Add realm to auth token. A token without realms reaches all; from the first one on, only those added, for good | `api.auth.tokens.addRealm` | `hoody auth tokens realms add 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody auth tokens realms remove` |  | destructive | Remove realm from auth token | `api.auth.tokens.removeRealm` | `hoody auth tokens realms remove 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody auth tokens revoke` |  | destructive | Revoke the auth token this CLI is calling with: it and every token made using it stop working at once; a copy you made of it while signed in stays | `api.auth.tokens.revokeCurrent` | `hoody auth tokens revoke -y` |
| `hoody auth tokens templates list` |  | read | List auth token permission templates | `api.auth.tokens.listTemplates` | `hoody auth tokens templates list` |
| `hoody auth tokens update` |  | write | Update auth token; the permission flags you give replace all its scopes | `api.auth.tokens.update` | `hoody auth tokens update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |
| `hoody auth waitlist join` |  | write | Join the Hoody waitlist |  | `hoody auth waitlist join --email user@example.com` |
| `hoody auth waitlist update` |  | write | Add interest and role answers to an existing waitlist signup |  | `hoody auth waitlist update --email user@example.com --interest dev --context individual` |
| `hoody auth whoami` |  | read | Get current user profile | `api.auth.whoami` | `hoody auth whoami` |

## `hoody botpeers` — 11 commands

Bot-to-Bot pairs: let one of your Bots ask another one (messaging, create, list, get, fingerprints, pause, resume, finish, delete)

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody botpeers create` |  | write | Allow one Bot to ask another (both need messaging on, on two computers) |  | `hoody botpeers create --asker-computer ASKER_COMPUTER_ID --asker-bot-id sales --answerer-computer ANSWERER_COMPUTER_ID --answerer-bot-id support` |
| `hoody botpeers delete` |  | destructive | Delete a pair (asks first); --cleanup retries removing its contacts |  | `hoody botpeers delete PAIR_ID` |
| `hoody botpeers fingerprints list` |  | read | Both Bots' fingerprints of a pair, to compare with the Hub |  | `hoody botpeers fingerprints list PAIR_ID` |
| `hoody botpeers finish` |  | write | Finish a pair that stopped half-way (a fresh key, then the remaining steps) |  | `hoody botpeers finish PAIR_ID` |
| `hoody botpeers get` |  | read | One pair, with both Bots' state and what to do next |  | `hoody botpeers get PAIR_ID` |
| `hoody botpeers list` |  | read | Your Bot pairs, with both Bots' state |  | `hoody botpeers list` |
| `hoody botpeers messaging disable` |  | write | Turn messaging off for a Bot, at once |  | `hoody botpeers messaging disable sales --computer COMPUTER_ID` |
| `hoody botpeers messaging enable` |  | write | Turn messaging on for a Bot (its conversation restarts; asks first) |  | `hoody botpeers messaging enable sales --computer COMPUTER_ID` |
| `hoody botpeers messaging get` |  | read | Whether messaging is on for a Bot, and the Bot's fingerprint |  | `hoody botpeers messaging get sales --computer COMPUTER_ID` |
| `hoody botpeers pause` |  | write | Pause a pair |  | `hoody botpeers pause PAIR_ID` |
| `hoody botpeers resume` |  | write | Resume a paused pair |  | `hoody botpeers resume PAIR_ID` |

## `hoody boturls` — 19 commands

Bot URLs: give one of your agent's Bots a public URL with named keys (manage by bu_ id), or call a Bot URL with a key (ask, chat, status, answer, models list, updates list, events stream <url>).

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody boturls answer` |  | action | Answer a pending gate of one of the Bot's delegates; prints the Bot's reply | `BotUrlClient.answer` | `hoody boturls answer https://alice-bot.hoody.bot --gate-id g_... --decision deny` |
| `hoody boturls ask` |  | action | Send the Bot a message (MCP ask) and wait for its reply, however long it takes | `BotUrlClient.ask` | `hoody boturls ask https://alice-bot.hoody.bot "Status of the release?"` |
| `hoody boturls chat` |  | action | Send the Bot a message through the OpenAI chat door and stream its reply | `BotUrlClient.chat` | `hoody boturls chat https://alice-bot.hoody.bot "Write the summary"` |
| `hoody boturls events stream` |  | read | Follow the Bot live: its status and each new log row, one JSON line per event (NDJSON) | `BotUrlClient.streamEvents` | `hoody boturls events stream https://alice-bot.hoody.bot` |
| `hoody boturls models list` |  | read | List the Bot's model (its id is the label): a quick key check | `BotUrlClient.listModels` | `hoody boturls models list https://alice-bot.hoody.bot` |
| `hoody boturls status` |  | read | Whether the Bot is working on a turn, and its open delegates with their pending gates | `BotUrlClient.getStatus` | `hoody boturls status https://alice-bot.hoody.bot` |
| `hoody boturls updates list` |  | read | What the Bot logged after a cursor (its replies, delegate reports, gates), oldest first | `BotUrlClient.listUpdates` | `hoody boturls updates list https://alice-bot.hoody.bot` |
| `hoody boturls create` |  | write | Give one of your agent's Bots a public URL (one per Bot) | `api.botUrls.create` | `hoody boturls create --computer-id <computer-id> --bot-realm <bot.realm> --bot-id <bot-id> --bot-uid 3fa85f64-5717-4562-b3fc-2c963f66afa6 --label my-label --cors` |
| `hoody boturls delete` |  | destructive | Remove a Bot URL, the Bot-to-Bot pairs answered through it and those its Bot asks; its label is never given out again | `api.botUrls.delete` | `hoody boturls delete <id> -y` |
| `hoody boturls get` |  | read | Show a Bot URL, its keys and where its last change stands on the hosts | `api.botUrls.get` | `hoody boturls get <id>` |
| `hoody boturls keys create` |  | write | Create a named key; the secret is shown once. Whoever has it can read the Bot's whole conversation, start and stop work, answer its questions and refuse a step (with an older agent also approve one) | `api.botUrls.keys.create` | `hoody boturls keys create <id> --name my-resource --ipv4-allow 192.0.2.10` |
| `hoody boturls keys revoke` |  | destructive | Revoke a key for good; Revoke every key of a Bot URL | `api.botUrls.keys.revoke`, `api.botUrls.keys.revokeAll` | `hoody boturls keys revoke <id> <key_id> -y` |
| `hoody boturls keys rotate` |  | write | Replace a key's secret (same id); the new secret is shown once | `api.botUrls.keys.rotate` | `hoody boturls keys rotate <id> <key_id> -y` |
| `hoody boturls keys update` |  | write | Change a key's name, pause it, or set its IPv4 allowlist, expiry or notes | `api.botUrls.keys.update` | `hoody boturls keys update <id> <key_id> --name my-resource` |
| `hoody boturls label suggest` |  | read | Suggest a free label for a new Bot URL (not reserved) | `api.botUrls.suggestLabel` | `hoody boturls label suggest` |
| `hoody boturls list` |  | read | List your Bot URLs | `api.botUrls.list` | `hoody boturls list --limit 50` |
| `hoody boturls panic` |  | destructive | Turn a Bot URL off and revoke all its keys at once | `api.botUrls.panic` | `hoody boturls panic <id> -y` |
| `hoody boturls repoint` |  | write | Point a Bot URL at another Bot, keeping its label and keys; the old Bot's Bot-to-Bot pairs end | `api.botUrls.repoint` | `hoody boturls repoint <id> --computer-id <computer-id> --bot-realm <bot.realm> --bot-id <bot-id> --bot-uid <bot.uid>` |
| `hoody boturls update` |  | write | Change a Bot URL's browser access, limits or on/off switch | `api.botUrls.update` | `hoody boturls update <id> --no-visitors-enabled` |

## `hoody browser` — 75 commands

Browser automation and control

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody browser look` |  | action | Open the app running on this machine in a cloud browser, so that a Bot can see and use it (long-running, Ctrl+C to stop) |  | `hoody browser look 3000` |
| `hoody browser open` |  | action | Open the Browser kit service (browser automation UI) in your browser |  | `hoody browser open` |
| `hoody browser screenshots save` |  | action | Capture a browser screenshot and save it to a file in the computer | `client.browser.page.saveScreenshot` | `hoody browser screenshots save --browser-id 1 -o json` |
| `hoody browser share` |  | action | Let programs and Bots on a computer use a browser window on this machine, with your sign-ins (long-running, Ctrl+C to stop) |  | `hoody browser share` |
| `hoody browser share stop` |  | action | End the browser share of this machine, from another terminal |  | `hoody browser share stop` |
| `hoody browser act` |  | action | Perform one element action (click, fill, type, press, select, check, hover, scroll, drag) | `browser.page.act` | `hoody browser act --browser-id 1 --tab-id 1 --action hover --target-selector '#menu'` |
| `hoody browser actions run` |  | action | Run a batch of actions and waits in one tab | `browser.page.actMany` | `hoody browser actions run --browser-id 1 --tab-id 1 --steps @steps.json` |
| `hoody browser artifacts create` |  | write | Store a file as an artifact | `browser.artifacts.create` | `hoody browser artifacts create --instance-generation <instance-generation> --timeout-ms 10000 --name my-resource --content-base64 JVBERi0xLjQK` |
| `hoody browser artifacts delete` |  | destructive | Delete an artifact | `browser.artifacts.delete` | `hoody browser artifacts delete art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation> -y` |
| `hoody browser artifacts download` |  | read | Download an artifact's bytes | `browser.artifacts.download` | `hoody browser artifacts download art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation> --out-file <out-file>` |
| `hoody browser artifacts get` |  | read | Read an artifact's record | `browser.artifacts.get` | `hoody browser artifacts get art_0123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser artifacts list` |  | read | List the stored artifacts | `browser.artifacts.list` | `hoody browser artifacts list --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser artifacts pdftext read` |  | read | Read the text of a PDF artifact | `browser.artifacts.readPdfText` | `hoody browser artifacts pdftext read art_0f3c9a1e7b2d4c6f8a0b1c2d3e4f5a6b --browser-id 1 --max-chars 100000` |
| `hoody browser challenges list` |  | read | List the CAPTCHAs and bot challenges on a tab | `browser.challenges.list` | `hoody browser challenges list --browser-id 1 --tab-id 1` |
| `hoody browser challenges policy set` |  | write | Watch a tab for CAPTCHAs, or hand them to a person | `browser.challenges.setPolicy` | `hoody browser challenges policy set --browser-id 1 --on-challenge report --tab-id 1` |
| `hoody browser checkpoints delete` |  | destructive | Delete a stopped checkpoint | `browser.checkpoints.delete` | `hoody browser checkpoints delete cp_0123456789abcdef0123456789abcdef --browser-id 1 --timeout-ms 10000 -y` |
| `hoody browser checkpoints list` |  | read | List browser checkpoints | `browser.checkpoints.list` | `hoody browser checkpoints list --browser-id 1 --after-checkpoint-id cp_0123456789abcdef0123456789abcdef` |
| `hoody browser contexts create` |  | write | Create a browser context | `browser.contexts.create` | `hoody browser contexts create --browser-id 1 --timeout-ms 10000` |
| `hoody browser contexts delete` |  | destructive | Delete a browser context | `browser.contexts.delete` | `hoody browser contexts delete ctx_4a1c9f2b7d3e50819f1c2a7b3e5d4c6a8b0e1f2a3b4c5d6e --browser-id 1 --instance-generation <instance-generation> -y` |
| `hoody browser contexts list` |  | read | List browser contexts | `browser.contexts.list` | `hoody browser contexts list --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser cookies batch set` |  | write | Set cookies | `browser.cookies.setMany` | `hoody browser cookies batch set --browser-id 1 --cookies name=session,value=example,url=https://example.com` |
| `hoody browser cookies clear` |  | destructive | Clear all cookies | `browser.cookies.clear` | `hoody browser cookies clear --browser-id 1 --no-start --instance-generation <instance-generation>` |
| `hoody browser cookies list` |  | read | Get cookies | `browser.cookies.list` | `hoody browser cookies list --browser-id 1 --no-start` |
| `hoody browser devtoolsurls get` |  | read | Get DevTools URLs | `browser.instances.getDevtoolsUrls` | `hoody browser devtoolsurls get --browser-id 1` |
| `hoody browser evaluate` |  | action | Execute JavaScript (POST) | `browser.page.evaluate` | `hoody browser evaluate --browser-id 1 --script document.title` |
| `hoody browser events list` |  | read | Read or wait for browser events | `browser.events.list` | `hoody browser events list --browser-id 1 --tab-id 1` |
| `hoody browser extract` |  | read | Extract structured rows from a tab | `browser.page.extract` | `hoody browser extract --browser-id 1 --tab-id 1 --rows-selector li --fields 'key={"read":"text"}'` |
| `hoody browser frames list` |  | read | List the live frames of a tab | `browser.frames.list` | `hoody browser frames list --browser-id 1 --tab-id 1` |
| `hoody browser get` |  | read | Get instance metadata | `browser.instances.get` | `hoody browser get --browser-id 1 --no-start` |
| `hoody browser handoff complete` |  | action | Return control to the agent | `browser.handoff.complete` | `hoody browser handoff complete hof_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --timeout-ms 10000` |
| `hoody browser handoff get` |  | read | Read the active or latest handoff | `browser.handoff.get` | `hoody browser handoff get --browser-id 1 --timeout-ms 10000` |
| `hoody browser handoff start` |  | action | Hand a visible browser to a person | `browser.handoff.start` | `hoody browser handoff start --browser-id 1 --timeout-ms 10000` |
| `hoody browser health` |  | read | Health check | `browser.kit.getHealth` | `hoody browser health` |
| `hoody browser history clear` |  | destructive | Delete browsing history | `browser.history.clear` | `hoody browser history clear --before 2026-01-01T00:00:00Z --browser-id 1 -y` |
| `hoody browser history list` |  | read | Query browsing history | `browser.history.list` | `hoody browser history list --since 2026-01-01T00:00:00Z --domain example.com` |
| `hoody browser html get` |  | read | Get page HTML | `browser.page.getHtml` | `hoody browser html get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser launch` |  | action | Create or retrieve a browser instance, with the launch options in the request body | `browser.instances.launch` | `hoody browser launch --browser-id 1 --use-remote-debugging-port` |
| `hoody browser logs console list` |  | read | Get console logs (use `--clear` to also clear) | `browser.logs.listConsole` | `hoody browser logs console list --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser logs network list` |  | read | Get network logs (use `--clear` to also clear) | `browser.logs.listNetwork` | `hoody browser logs network list --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser markdown get` |  | read | Get page as Markdown | `browser.page.getMarkdown` | `hoody browser markdown get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser navigate` |  | action | Navigate to URL (POST) | `browser.page.navigate` | `hoody browser navigate --browser-id 1 --url https://example.com` |
| `hoody browser network conditions get` |  | read | Read the network conditions | `browser.network.conditions.get` | `hoody browser network conditions get --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser network conditions set` |  | write | Go offline or slow the network down | `browser.network.conditions.set` | `hoody browser network conditions set --browser-id 1 --timeout-ms 10000 --latency-ms 400` |
| `hoody browser network har export` |  | read | Export the requests on record as a HAR document | `browser.network.exportHar` | `hoody browser network har export --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser network requests get` |  | read | Read one request: headers, timing and bodies | `browser.network.requests.get` | `hoody browser network requests get gen_4a1c9f2b7d3e5081:42 --browser-id 1 --instance-generation <instance-generation> --body response` |
| `hoody browser network requests save` |  | action | Keep the response to a request, or the body it sent, as an artifact | `browser.network.requests.saveBody` | `hoody browser network requests save gen_4a1c9f2b7d3e5081:42 --browser-id 1 --instance-generation <instance-generation> --body response` |
| `hoody browser network rules add` |  | write | Block, mock or change requests | `browser.network.rules.add` | `hoody browser network rules add --browser-id 1 --block image,font,media` |
| `hoody browser network rules clear` |  | destructive | Delete all network rules, or those of one tab or context | `browser.network.rules.clear` | `hoody browser network rules clear --browser-id 1 --tab-id 1 -y` |
| `hoody browser network rules delete` |  | destructive | Delete a network rule | `browser.network.rules.delete` | `hoody browser network rules delete rule_4a1c9f2b7d3e5081_1 --browser-id 1 --instance-generation <instance-generation> -y` |
| `hoody browser network rules list` |  | read | List the network rules in the order they are tried | `browser.network.rules.list` | `hoody browser network rules list --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser operations get` |  | read | Read the result of an operation sent with an operation ID | `browser.operations.get` | `hoody browser operations get abc-123 --browser-id 1 --timeout-ms 10000` |
| `hoody browser pdf export` |  | read | Export page as PDF | `browser.page.exportPdf` | `hoody browser pdf export --browser-id 1 --tab-id 1 --no-start --out-file <out-file>` |
| `hoody browser performance get` |  | read | Measure how fast the page in a tab loads and reacts | `browser.performance.get` | `hoody browser performance get --browser-id 1 --tab-id 1` |
| `hoody browser recordings delete` |  | destructive | Delete a recording | `browser.recordings.delete` | `hoody browser recordings delete rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation> -y` |
| `hoody browser recordings get` |  | read | Read a recording | `browser.recordings.get` | `hoody browser recordings get rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser recordings start` |  | action | Start a recording (events-only timeline) | `browser.recordings.start` | `hoody browser recordings start --browser-id 1 --instance-generation <instance-generation> --mode events` |
| `hoody browser recordings stop` |  | action | Stop a recording and store its timeline | `browser.recordings.stop` | `hoody browser recordings stop rec_4a1c9f2b7d3e50810123456789abcdef0123456789abcdef --browser-id 1 --instance-generation <instance-generation>` |
| `hoody browser relaunch` |  | action | Restart the browser instance, with the launch options in the request body | `browser.instances.relaunch` | `hoody browser relaunch --browser-id 1` |
| `hoody browser restart` |  | action | Restart browser instance | `browser.instances.restart` | `hoody browser restart --browser-id 1` |
| `hoody browser screenshots capture` |  | read | Capture browser screenshot | `browser.page.captureScreenshot` | `hoody browser screenshots capture --browser-id 1 --no-start --out-file <out-file>` |
| `hoody browser shutdown` |  | destructive | Shutdown browser instance | `browser.instances.shutdown` | `hoody browser shutdown --browser-id 1` |
| `hoody browser snapshot get` |  | read | Accessibility snapshot of a tab with element refs | `browser.page.getSnapshot` | `hoody browser snapshot get --browser-id 1 --tab-id 1` |
| `hoody browser snapshot scoped` |  | read | Accessibility snapshot of the subtree under one root element | `browser.page.getScopedSnapshot` | `hoody browser snapshot scoped --browser-id 1 --tab-id 1 --root-selector <root-selector>` |
| `hoody browser start` |  | action | Create or retrieve browser instance | `browser.instances.start` | `hoody browser start --browser-id 1 --fingerprint-id default` |
| `hoody browser stats` |  | read | Server metrics | `browser.kit.getStats` | `hoody browser stats` |
| `hoody browser stop` |  | action | Stop browser instance | `browser.instances.stop` | `hoody browser stop --browser-id 1` |
| `hoody browser tabs activate` |  | action | Bring a tab to the front | `browser.tabs.activate` | `hoody browser tabs activate --browser-id 1 --no-start --tab-id 1` |
| `hoody browser tabs close` |  | write | Close a browser tab | `browser.tabs.close` | `hoody browser tabs close --browser-id 1 --no-start --tab-id <tab-id> --instance-generation <instance-generation>` |
| `hoody browser tabs list` |  | read | List browser tabs | `browser.tabs.list` | `hoody browser tabs list --browser-id 1 --no-start` |
| `hoody browser tabs open` |  | action | Open a new tab | `browser.tabs.open` | `hoody browser tabs open --browser-id 1` |
| `hoody browser text get` |  | read | Get page text | `browser.page.getText` | `hoody browser text get --browser-id 1 --tab-id 1 --no-start` |
| `hoody browser traverse` |  | action | Go back or forward one step in a tab's history, or reload it | `browser.page.traverse` | `hoody browser traverse --browser-id 1 --tab-id 1 --direction back` |
| `hoody browser viewport get` |  | read | Show the instance's current viewport policy | `browser.viewport.get` | `hoody browser viewport get --browser-id 1` |
| `hoody browser viewport set` |  | write | Change the viewport of a running instance | `browser.viewport.set` | `hoody browser viewport set --viewport-width 1280 --viewport-height 800 --browser-id 1` |
| `hoody browser wait` |  | action | Wait for a condition in a tab | `browser.page.wait` | `hoody browser wait --browser-id 1 --tab-id 1 --condition-kind target --condition-target-selector '#submit' --condition-state attached` |

## `hoody code` — 8 commands

VS Code server

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody code embed` |  | read | Build an iframeable URL for a VS Code extension (extension-only mode) | `client.embeds.code.extension` | `hoody code embed rooveterinaryinc.roo-cline --folder /home/user/project` |
| `hoody code open` |  | action | Open the Code kit editor on a folder in your browser |  | `hoody code open --folder /home/user/project` |
| `hoody code extensions install` |  | write | Stage a VS Code extension (.vsix) from a URL; it is installed at the instance's next start | `code.extensions.install` | `hoody code extensions install --url https://example.com/publisher.name-1.2.3.vsix` |
| `hoody code extensions list` |  | read | List staged extensions and the extensions the instance reports as installed | `code.extensions.list` | `hoody code extensions list` |
| `hoody code health` |  | read | Service health check | `code.kit.getHealth` | `hoody code health` |
| `hoody code status` |  | read | Orchestrator configuration and running editor instances | `code.kit.getStatus` | `hoody code status` |
| `hoody code stop` |  | action | Stop an editor instance; its settings, extensions and workspace state are kept | `code.stop` | `hoody code stop 1` |
| `hoody code version` |  | read | Versions of the running orchestrator and its packaged editor | `code.kit.getVersion` | `hoody code version` |

## `hoody computers` — 53 commands

Computer lifecycle, stats, and proxy permissions. Proxy subcommands (`hoody computers proxy ...`) cover per-computer hooks, permissions, groups, settings, service discovery, and proxied-usage reporting. For global proxy routing/aliases/logs, see `hoody proxy`.

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody computers urls list` |  | read | List the default URLs of a computer's named Hoody Kits | `client.listKitUrls` | `hoody computers urls list COMPUTER_ID -o json` |
| `hoody computers wait` |  | read | Wait until a computer reaches a runtime state (running, stopped, paused, failed); prints the result as JSON |  | `hoody computers wait COMPUTER_ID --state running --timeout 120s` |
| `hoody computers claims create` |  | write | Make a signed proof, valid for a short time, that you may use a computer. Keep it secret | `api.computers.createClaim` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers claims create` |
| `hoody computers copy` |  | write | Copy a computer | `api.computers.copy` | `hoody computers copy 64f1a2b3c4d5e6f7a8b9c0d1 --target-project 64f1a2b3c4d5e6f7a8b9c0d1 --target-server-id 64f1a2b3c4d5e6f7a8b9c0d1 --name my-resource` |
| `hoody computers create` |  | write | Create a new computer | `api.computers.create` | `hoody computers create --project <project> --server-id <server-id> --name my-resource --color '#ff0000'` |
| `hoody computers default candidates list` |  | read | List your computers and whether each can become your default computer, with the reason when it cannot (sign-in session only) | `api.computers.listDefaultCandidates` | `hoody computers default candidates list` |
| `hoody computers default set` |  | write | Make a computer your default computer, the one `hoody login` selects for you (sign-in session only; nothing on any server changes) | `api.computers.setDefault` | `hoody computers default set 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody computers delete` |  | destructive | Delete a computer | `api.computers.delete` | `hoody computers delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody computers env delete` |  | destructive | Delete a single environment variable | `api.computers.env.delete` | `hoody --computer <computer> computers env delete <key> -y` |
| `hoody computers env list` |  | read | List computer environment variables | `api.computers.env.list` | `hoody --computer <computer> computers env list` |
| `hoody computers env set` |  | write | Set a single environment variable | `api.computers.env.set` | `hoody computers env set <key> --value hello` |
| `hoody computers env update` |  | write | Bulk set computer environment variables | `api.computers.env.update` | `hoody computers env update --env APP_MODE=hello` |
| `hoody computers get` |  | read | Get a computer by ID or name | `api.computers.get` | `hoody computers get 64f1a2b3c4d5e6f7a8b9c0d1 --include-proxy-domains` |
| `hoody computers kvm disable` |  | write | Disable /dev/kvm passthrough. Rented dedicated servers only (never free-tier servers or paid subservers); the computer must be stopped. | `api.computers.disableKvm` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers kvm disable` |
| `hoody computers kvm enable` |  | write | Enable /dev/kvm passthrough (run full VMs inside the computer). Rented dedicated servers only (never free-tier servers or paid subservers); the computer must be stopped. | `api.computers.enableKvm` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers kvm enable` |
| `hoody computers list` |  | read | Get all computers | `api.computers.list` | `hoody computers list --page 1 --limit 50` |
| `hoody computers pause` |  | action | Pause a computer | `api.computers.pause` | `hoody computers pause 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers proxy default set` |  | write | Set who gets in where no rule of a computer decides: allow lets everyone in; deny shuts everyone out, the owner and you too, also from terminal, files and agent; inherit does as its project does | `api.computers.proxy.setDefault` | `hoody computers proxy default set --if-match file:v42 --default deny` |
| `hoody computers proxy disable` |  | write | Switch off all web addresses of a computer: nobody can open them. Its access rules stay | `api.computers.proxy.disable` | `hoody computers proxy disable --if-match file:v42` |
| `hoody computers proxy enable` |  | write | Switch the web addresses of a computer on, also when its project's are off. Its access rules stay as they were | `api.computers.proxy.enable` | `hoody computers proxy enable --if-match file:v42` |
| `hoody computers proxy groups delete` |  | destructive | Remove a login group and its rules from a computer. Under default `allow`, without the last password rule everybody with the address can get in | `api.computers.proxy.deleteGroup` | `hoody computers proxy groups delete <group_name> --if-match file:v42 -y` |
| `hoody computers proxy groups ip set` |  | write | Set a group of a computer by IP address. Under default `allow` it keeps nobody out by itself | `api.computers.proxy.setIpGroup` | `hoody computers proxy groups ip set <group_name> --if-match file:v42 --range 192.0.2.0/24` |
| `hoody computers proxy groups jwt set` |  | write | Set a group of a computer that signs in with a JWT. Under default `allow` it keeps nobody out by itself | `api.computers.proxy.setJwtGroup` | `hoody computers proxy groups jwt set <group_name> --if-match file:v42 --secret '<32+ character key>' --algorithm HS256 --sources header:Authorization --claims key=hello --header-authoritative` |
| `hoody computers proxy groups list` |  | read | List computer proxy groups | `api.computers.proxy.listGroups` | `hoody computers proxy groups list` |
| `hoody computers proxy groups password set` |  | write | Set password authentication group (computer) | `api.computers.proxy.setPasswordGroup` | `hoody computers proxy groups password set <group_name> --if-match file:v42 --auth-username alice --auth-password <password> --algorithm sha256 --salt <salt>` |
| `hoody computers proxy groups permissions clear` |  | destructive | Remove all rules of a computer's group. Under default `allow`, without the last password rule everybody with the address can get in | `api.computers.proxy.clearGroupPermissions` | `hoody computers proxy groups permissions clear <group_name> --if-match file:v42 -y` |
| `hoody computers proxy groups permissions delete` |  | destructive | Remove the rule of a computer's group for one program. Under default `allow`, without its last password rule everybody with the address can get in | `api.computers.proxy.deleteGroupPermission` | `hoody computers proxy groups permissions delete <group_name> http --if-match file:v42 -y` |
| `hoody computers proxy groups permissions set` |  | write | Let a computer's group into a program. A password group's rule for some `http` ports closes the others too, unless another group opens them | `api.computers.proxy.setGroupPermission` | `hoody computers proxy groups permissions set <group_name> http --if-match file:v42 --access 8080` |
| `hoody computers proxy groups token set` |  | write | Set a group of a computer that signs in with a token. Under default `allow` it keeps nobody out by itself | `api.computers.proxy.setTokenGroup` | `hoody computers proxy groups token set <group_name> --if-match file:v42 --header X-Api-Key --value <token>` |
| `hoody computers proxy hooks clear` |  | destructive | Clear all hooks for a service | `api.computers.proxy.clearHooks` | `hoody computers proxy hooks clear <service> --if-match file:v42 -y` |
| `hoody computers proxy hooks create` |  | write | Append or insert a new hook: a script for requests to a Hoody program such as `notes`, not `http`. --match-path is a URL path. The script must exist; one written at the exec-1 address needs --script-exec-id 1, else a match answers 404 or runs another script | `api.computers.proxy.createHook` | `hoody computers proxy hooks create notes --if-match file:v42 --match-path '/api/*' --script-exec-id 1 --script-path /hooks/auth.js` |
| `hoody computers proxy hooks delete` |  | destructive | Remove a hook | `api.computers.proxy.deleteHook` | `hoody computers proxy hooks delete <service> <hook_id> --if-match file:v42 -y` |
| `hoody computers proxy hooks get` |  | read | Get a single hook by id | `api.computers.proxy.getHook` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy hooks get <service> <hook_id>` |
| `hoody computers proxy hooks list` |  | read | List all proxy hooks for a computer; List hooks for a specific service | `api.computers.proxy.listHooks`, `api.computers.proxy.listHooksByService` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy hooks list` |
| `hoody computers proxy hooks move` |  | write | Move a hook to a new position | `api.computers.proxy.moveHook` | `hoody computers proxy hooks move <service> <hook_id> --if-match file:v42 --position 10` |
| `hoody computers proxy hooks set` |  | write | Replace a hook in place. --match-path is a URL path, not a file. The script must exist; one written at the exec-1 address needs --script-exec-id 1, else a match answers 404 or runs another script | `api.computers.proxy.setHook` | `hoody computers proxy hooks set notes <hook_id> --if-match file:v42 --match-path '/api/*' --script-exec-id 1 --script-path /hooks/auth.js` |
| `hoody computers proxy permissions delete` |  | destructive | Remove all access rules, hooks and the on/off setting of a computer: its project's rules apply then, and without any, everyone with its address gets in, also if its addresses were off | `api.computers.proxy.deletePermissions` | `hoody computers proxy permissions delete --if-match file:v42 -y` |
| `hoody computers proxy permissions effective get` |  | read | Get the proxy permissions that apply to a computer, its project's included | `api.computers.proxy.getEffectivePermissions` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy permissions effective get` |
| `hoody computers proxy permissions get` |  | read | Get computer proxy permissions (the answer can hold keys: keep it private) | `api.computers.proxy.getPermissions` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy permissions get` |
| `hoody computers proxy permissions set` |  | write | Replace all access rules of a computer: rules and hooks you do not send are gone, and without --no-enable-proxy or --enable-proxy its addresses are on or off as the project says. Rules of its project that it does not replace by the same name still apply. Take group names that neither uses yet: under a name its project uses, the new login also gets what the project gives that group. With --default allow, everyone whom no rule stops gets in; with deny, or without --default, only those a rule lets in: the owner and you are shut out too, also from terminal, files and agent | `api.computers.proxy.setPermissions` | `hoody computers proxy permissions set --if-match file:v42 --project 64f1a2b3c4d5e6f7a8b9c0d1 --groups '<new-group>={"type":"jwt","algorithm":"HS256","secret":"<32+ character key>","sources":["header:Authorization"]}' --permissions '<new-group>={"http":[3000]}' --default deny` |
| `hoody computers proxy services get` |  | read | Get merged proxy view for a service | `api.computers.proxy.getService` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy services get <service>` |
| `hoody computers proxy services list` |  | read | List services referenced in proxy config | `api.computers.proxy.listServices` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy services list` |
| `hoody computers proxy settings get` |  | read | Get computer proxy root settings | `api.computers.proxy.getSettings` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 computers proxy settings get` |
| `hoody computers proxy settings update` |  | write | Change the on/off switch of a computer's addresses, or its default: with --default deny whoever no rule lets in is shut out, the owner and you too, also from terminal, files and agent | `api.computers.proxy.updateSettings` | `hoody computers proxy settings update --if-match file:v42 --default deny` |
| `hoody computers proxy usage get` |  | read | Get proxied-usage documents for a computer | `api.computers.proxy.getUsage` | `hoody computers proxy usage get --from <from> --to <to>` |
| `hoody computers restart` |  | action | Restart a computer | `api.computers.restart` | `hoody computers restart 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers resume` |  | action | Resume a computer | `api.computers.resume` | `hoody computers resume 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers start` |  | action | Start a computer | `api.computers.start` | `hoody computers start 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers stats` |  | read | Get computer resource statistics | `api.computers.getStats` | `hoody computers stats 507f1f77bcf86cd799439011` |
| `hoody computers statushistory list` |  | read | Get status logs for a computer | `api.computers.listStatusHistory` | `hoody computers statushistory list --page 1 --limit 10` |
| `hoody computers stop` |  | action | Stop a computer; Force-stop a computer immediately, without waiting for a clean shutdown | `api.computers.stop` | `hoody computers stop 64f1a2b3c4d5e6f7a8b9c0d1 --timeout 120` |
| `hoody computers sync` |  | action | Sync a copied computer with its source | `api.computers.sync` | `hoody computers sync 64f1a2b3c4d5e6f7a8b9c0d1 --until-done --timeout 10m` |
| `hoody computers update` |  | write | Update a computer | `api.computers.update` | `hoody computers update 64f1a2b3c4d5e6f7a8b9c0d1 --name my-resource --color '#ff0000'` |

## `hoody cron` — 14 commands

Cron scheduling

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody cron open` |  | action | Open the Cron kit job manager in your browser |  | `hoody cron open` |
| `hoody cron crontabs get` |  | read | get crontab | `cron.crontabs.get` | `hoody cron crontabs get alice` |
| `hoody cron crontabs list` |  | read | list all crontabs | `cron.crontabs.list` | `hoody cron crontabs list --page 1 --limit 10` |
| `hoody cron crontabs set` |  | write | Replace a user's whole crontab: every line and entry that is not in the new text is deleted (to add one: hoody cron entries create) | `cron.crontabs.set` | `hoody cron crontabs set alice --crontab <crontab> -y` |
| `hoody cron entries create` |  | write | create entry | `cron.entries.create` | `hoody cron entries create alice --command 'ls -la' --comment Hello --enabled --schedule '0 * * * *'` |
| `hoody cron entries delete` |  | destructive | delete entry | `cron.entries.delete` | `hoody cron entries delete alice 3fa85f64-5717-4562-b3fc-2c963f66afa6 -y` |
| `hoody cron entries get` |  | read | get entry | `cron.entries.get` | `hoody cron entries get alice 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron entries list` |  | read | list entries | `cron.entries.list` | `hoody cron entries list alice --page 1 --limit 10` |
| `hoody cron entries run` |  | write | Start an entry now, as cron would, and print the ID of the run; it does not wait for the end | `cron.entries.run` | `hoody cron entries run alice 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron entries update` |  | write | update entry | `cron.entries.update` | `hoody cron entries update alice 3fa85f64-5717-4562-b3fc-2c963f66afa6 --command 'ls -la'` |
| `hoody cron events stream` |  | read | Live-tail cron events over Server-Sent Events: entries created, updated or deleted, crontabs changed, jobs started and finished. Filter with `--user`, `--entry-id` and `--types`; resumes from `--since-id` on reconnect. | `cron.events.stream` | `hoody cron events stream --user alice --entry-id 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron health` |  | read | health check | `cron.kit.getHealth` | `hoody cron health` |
| `hoody cron runs list` |  | read | List the latest runs of managed jobs, newest first (kept on disk when it can be used, so a restart keeps them) | `cron.runs.list` | `hoody cron runs list --user alice --entry-id 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody cron timezone set` |  | write | Set the time zone of the whole computer. Scheduled jobs without a time zone of their own follow it at once; programs that are running may keep the old one until they start again | `cron.timezone.set` | `hoody cron timezone set Europe/Paris` |

## `hoody curl` — 21 commands

cURL jobs and schedules

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody curl health` |  | read | Service health check | `curl.kit.getHealth` | `hoody curl health` |
| `hoody curl jobs cancel` |  | destructive | Cancel a pending or running job; the record stays | `curl.jobs.cancel` | `hoody curl jobs cancel 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs delete` |  | destructive | Permanently delete a finished job's record and its saved downloads (a running job must be cancelled first) | `curl.jobs.delete` | `hoody curl jobs delete 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs get` |  | read | Get detailed job information | `curl.jobs.get` | `hoody curl jobs get 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs list` |  | read | List all async jobs | `curl.jobs.list` | `hoody curl jobs list --page 1 --limit 50` |
| `hoody curl jobs result get` |  | read | Get job response body | `curl.jobs.getResult` | `hoody curl jobs result get 550e8400-e29b-41d4-a716-446655440000` |
| `hoody curl jobs stream` |  | read | Stream job lifecycle events live | `curl.jobs.stream` | `hoody curl jobs stream --job-id 550e8400-e29b-41d4-a716-446655440000 --since 0` |
| `hoody curl metrics` |  | read | Prometheus metrics | `curl.kit.getMetrics` | `hoody curl metrics` |
| `hoody curl run` |  | action | Execute HTTP request with full cURL capabilities | `curl.run` | `hoody curl run --compressed --connect-timeout 10 --url https://example.com` |
| `hoody curl schedules create` |  | write | Create a recurring scheduled job | `curl.schedules.create` | `hoody curl schedules create --cron '0 0 * * * *' --enabled --request-compressed --request-url https://example.com` |
| `hoody curl schedules delete` |  | destructive | Delete a schedule | `curl.schedules.delete` | `hoody curl schedules delete 770e8400-e29b-41d4-a716-446655440000 -y` |
| `hoody curl schedules get` |  | read | Get schedule details | `curl.schedules.get` | `hoody curl schedules get 770e8400-e29b-41d4-a716-446655440000` |
| `hoody curl schedules list` |  | read | List all scheduled jobs | `curl.schedules.list` | `hoody curl schedules list --page 1 --limit 50` |
| `hoody curl schedules update` |  | write | Change a schedule's cron expression, enabled state or request. Omitted fields keep their stored value; passing any request flag, such as --request-url, replaces the whole stored request | `curl.schedules.update` | `hoody curl schedules update 770e8400-e29b-41d4-a716-446655440000 --cron '0 */5 * * * *'` |
| `hoody curl sessions cookies list` |  | read | Get session cookies only | `curl.sessions.listCookies` | `hoody curl sessions cookies list user-session-123` |
| `hoody curl sessions delete` |  | destructive | Delete a session | `curl.sessions.delete` | `hoody curl sessions delete user-session-123 -y` |
| `hoody curl sessions get` |  | read | Get session details | `curl.sessions.get` | `hoody curl sessions get user-session-123` |
| `hoody curl sessions list` |  | read | List all cookie sessions | `curl.sessions.list` | `hoody curl sessions list --page 1 --limit 50` |
| `hoody curl storage delete` |  | destructive | Delete a saved file | `curl.storage.delete` | `hoody curl storage delete by-job/550e8400-e29b-41d4-a716-446655440000/report.pdf -y` |
| `hoody curl storage get` |  | read | Download a saved file | `curl.storage.get` | `hoody curl storage get by-job/550e8400-e29b-41d4-a716-446655440000/report.pdf --out-file <out-file>` |
| `hoody curl storage list` |  | read | List all saved downloads | `curl.storage.list` | `hoody curl storage list --page 1 --limit 50` |

## `hoody daemon` — 21 commands

Daemon and ephemeral programs

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody daemon ephemeralprograms list` |  | read | List all ephemeral programs | `daemon.ephemeralPrograms.list` | `hoody daemon ephemeralprograms list` |
| `hoody daemon ephemeralprograms logs get` |  | read | Get ephemeral program logs | `daemon.ephemeralPrograms.getLogs` | `hoody daemon ephemeralprograms logs get <id> --type stdout --lines 100` |
| `hoody daemon ephemeralprograms start` |  | write | Launch ephemeral CUSTOM program | `daemon.ephemeralPrograms.start` | `hoody daemon ephemeralprograms start --command 'python my_batch_job.py' --user worker --cwd /opt/app` |
| `hoody daemon ephemeralprograms status` |  | read | Get ephemeral program status | `daemon.ephemeralPrograms.getStatus` | `hoody daemon ephemeralprograms status quick_1731605123456_0` |
| `hoody daemon ephemeralprograms stop` |  | write | Stop ephemeral program | `daemon.ephemeralPrograms.stop` | `hoody daemon ephemeralprograms stop quick_1731605123456_0` |
| `hoody daemon health` |  | read | Service health check | `daemon.kit.getHealth` | `hoody daemon health` |
| `hoody daemon programs create` |  | write | Add a new CUSTOM program | `daemon.programs.create` | `hoody daemon programs create --id 100 --name my-app --description 'My Node.js application' --command 'node app.js' --user nodejs` |
| `hoody daemon programs delete` |  | destructive | Remove a program | `daemon.programs.delete` | `hoody daemon programs delete 100 -y` |
| `hoody daemon programs disable` |  | write | Disable a program | `daemon.programs.disable` | `hoody daemon programs disable 100` |
| `hoody daemon programs enable` |  | write | Enable a program | `daemon.programs.enable` | `hoody daemon programs enable 100` |
| `hoody daemon programs get` |  | read | Get a specific program | `daemon.programs.get` | `hoody daemon programs get 100` |
| `hoody daemon programs list` |  | read | List all programs | `daemon.programs.list` | `hoody daemon programs list` |
| `hoody daemon programs logs get` |  | read | Get program logs | `daemon.programs.getLogs` | `hoody daemon programs logs get 100 --type stdout --lines 100` |
| `hoody daemon programs logs stream` |  | read | Follow a program's log live: replays the last --lines complete lines (found in the last 10 MiB of the file), then prints every new line. A reconnect resumes after the last line received (--offset); a log replaced by a longer file while disconnected is not detected | `daemon.programs.streamLogs` | `hoody daemon programs logs stream 100 --type stdout` |
| `hoody daemon programs reset` |  | destructive | Reset programs to default: deletes those you added or changed, and restarts Hoody's own | `daemon.programs.reset` | `hoody daemon programs reset -y` |
| `hoody daemon programs restart` |  | write | Restart a program or port instance | `daemon.programs.restart` | `hoody daemon programs restart 100 --wait` |
| `hoody daemon programs sandbox get` |  | read | Show a program's sandbox: the stored block, the policy revision, what it resolves to, and what the firewall is holding | `daemon.programs.getSandbox` | `hoody daemon programs sandbox get 100` |
| `hoody daemon programs start` |  | write | Start a program or port instance | `daemon.programs.start` | `hoody daemon programs start 100 --wait` |
| `hoody daemon programs status` |  | read | Get the status of every program (no id); Get the status of one program | `daemon.programs.listStatuses`, `daemon.programs.getStatus` | `hoody daemon programs status` |
| `hoody daemon programs stop` |  | write | Stop a program. --port is only for a program with a port range: on any other it is refused (a daemon service from before January 2, 2027 stops the whole program) | `daemon.programs.stop` | `hoody daemon programs stop 100` |
| `hoody daemon programs update` |  | write | Edit a program | `daemon.programs.update` | `hoody daemon programs update 100 --name my-app --description 'My Node.js application'` |

## `hoody db` — 13 commands

SQLite database operations

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody db open` |  | action | Open the SQLite kit studio in your browser |  | `hoody db open` |
| `hoody db cache stats` |  | read | Database connection cache snapshot | `sqlite.kit.getCacheStats` | `hoody db cache stats` |
| `hoody db create` |  | write | Create new SQLite database | `sqlite.databases.create` | `hoody db create --db /hoody/databases/app.db` |
| `hoody db delete` |  | destructive | Permanently delete a SQLite database and its -wal, -shm and -journal files | `sqlite.databases.delete` | `hoody db delete --db /hoody/databases/app.db --timeout 30 -y` |
| `hoody db health` |  | read | Service health check | `sqlite.kit.getHealth` | `hoody db health --full` |
| `hoody db history clear` |  | destructive | Clear query history | `sqlite.history.clear` | `hoody db history clear --db <db> --timeout 30` |
| `hoody db history delete` |  | destructive | Delete history entry | `sqlite.history.delete` | `hoody db history delete 10 --db <db> --timeout 30 -y` |
| `hoody db history list` |  | read | Get query history | `sqlite.history.list` | `hoody db history list --db <db> --limit 100 --offset 0` |
| `hoody db history stats` |  | read | Get history statistics | `sqlite.history.getStats` | `hoody db history stats --db <db> --timeout 30` |
| `hoody db list` |  | read | List the databases in a directory | `sqlite.databases.list` | `hoody db list --dir /hoody/databases --timeout 30` |
| `hoody db maintenance run` |  | write | Run a maintenance operation on a database | `sqlite.databases.runMaintenance` | `hoody db maintenance run --db /hoody/databases/app.db --timeout 30 --dest-path /hoody/databases/backup.db --op vacuum_into` |
| `hoody db readonly query` |  | read | Execute shareable SQL query | `sqlite.sql.queryReadOnly` | `hoody db readonly query --db <db> --sql 'SELECT 1' --timeout 30` |
| `hoody db transactions run` |  | action | Execute SQL transaction | `sqlite.sql.runTransaction` | `hoody db transactions run --db /hoody/databases/app.db --create-db-if-missing --timeout 30 --transaction @transaction.json` |

## `hoody display` — 47 commands

Display control — screenshots, input, windows, clipboard

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody display open` |  | action | Open the Display kit service in your browser |  | `hoody display open` |
| `hoody display screenshots save` |  | action | Capture a display screenshot and save it to a file in the computer | `client.display.screenshots.save` | `hoody display screenshots save --display-id 10 -o json` |
| `hoody display clipboard get` |  | read | Read clipboard text | `display.clipboard.get` | `hoody display clipboard get --display-id 10 --selection clipboard` |
| `hoody display clipboard set` |  | write | Write clipboard text | `display.clipboard.set` | `hoody display clipboard set --display-id 10 --text Hello --selection clipboard` |
| `hoody display geometry get` |  | read | Get display dimensions | `display.getGeometry` | `hoody display geometry get --display-id 10` |
| `hoody display get` |  | read | Get display information and screenshots | `display.get` | `hoody display get --display-id 10` |
| `hoody display health` |  | read | Service health check | `display.kit.getHealth` | `hoody display health` |
| `hoody display input act` |  | write | Do one mouse or keyboard action and take a screenshot. The picture is only in -o json (`screenshot.image.data`) | `display.input.act` | `hoody display input act --display-id 10 --action mouse/click --screenshot-delay 100` |
| `hoody display input batch act` |  | write | Execute a sequence of actions | `display.input.actMany` | `hoody display input batch act --display-id 10 --actions @actions.json` |
| `hoody display input click` |  | write | Move cursor and click | `display.input.click` | `hoody display input click --display-id 10 --x 10 --y 10 --button 1` |
| `hoody display input drag` |  | write | Drag from one position to another | `display.input.drag` | `hoody display input drag --display-id 10 --start-x 100 --start-y 100 --end-x 400 --end-y 100 --button 1` |
| `hoody display input reset` |  | write | Emergency release all inputs | `display.input.reset` | `hoody display input reset --display-id 10` |
| `hoody display input select` |  | write | Select a range via click + shift-click | `display.input.select` | `hoody display input select --display-id 10 --x 100 --y 100 --end-x 400 --end-y 100` |
| `hoody display input type` |  | write | Move, click, and type in one operation | `display.input.type` | `hoody display input type --display-id 10 --x 10 --y 10 --text Hello` |
| `hoody display input wait` |  | write | Wait for a duration. With --screenshot the picture is only in -o json (`screenshot.image.data`) | `display.input.wait` | `hoody display input wait --display-id 10 --ms 100 --screenshot` |
| `hoody display keyboard down` |  | write | Hold a key down | `display.keyboard.down` | `hoody display keyboard down --display-id 10 --key Shift_L --hold-ms 100` |
| `hoody display keyboard press` |  | write | Press key combinations | `display.keyboard.press` | `hoody display keyboard press --display-id 10 --keys ctrl+l --clear-modifiers` |
| `hoody display keyboard type` |  | write | Type a string of text | `display.keyboard.type` | `hoody display keyboard type --display-id 10 --text Hello --clear-modifiers` |
| `hoody display keyboard up` |  | write | Release a held key | `display.keyboard.up` | `hoody display keyboard up --display-id 10 --key Shift_L` |
| `hoody display mouse click` |  | write | Click a mouse button; Double-click a mouse button | `display.mouse.click`, `display.mouse.doubleClick` | `hoody display mouse click --display-id 10 --button 1` |
| `hoody display mouse down` |  | write | Press and hold a mouse button | `display.mouse.down` | `hoody display mouse down --display-id 10 --button 1` |
| `hoody display mouse move` |  | write | Move the cursor to an absolute position; Move the cursor by an offset from its current position | `display.mouse.move`, `display.mouse.moveBy` | `hoody display mouse move --display-id 10 --x 10 --y 10 --sync` |
| `hoody display mouse position get` |  | read | Get cursor position | `display.mouse.getPosition` | `hoody display mouse position get --display-id 10` |
| `hoody display mouse scroll` |  | write | Scroll in a direction | `display.mouse.scroll` | `hoody display mouse scroll --display-id 10 --direction up --clicks 5` |
| `hoody display mouse up` |  | write | Release a mouse button | `display.mouse.up` | `hoody display mouse up --display-id 10 --button 1` |
| `hoody display screenshots capture` |  | read | Capture a new screenshot; Capture a screenshot and return only its metadata | `display.screenshots.capture` | `hoody display screenshots capture --base64 --display-id 10` |
| `hoody display screenshots get` |  | read | Retrieve a specific screenshot by timestamp | `display.screenshots.get` | `hoody display screenshots get 1749541160 --base64 --display-id 10` |
| `hoody display screenshots latest get` |  | read | Retrieve the most recent screenshot; Get only the metadata of the most recent screenshot | `display.screenshots.getLatest` | `hoody display screenshots latest get --base64 --display-id 10` |
| `hoody display screenshots list` |  | read | List all available screenshots | `display.screenshots.list` | `hoody display screenshots list --display-id 10` |
| `hoody display thumbnails capture` |  | read | Capture a new screenshot thumbnail | `display.thumbnails.capture` | `hoody display thumbnails capture --base64 --display-id 10` |
| `hoody display thumbnails get` |  | read | Retrieve a specific thumbnail by timestamp | `display.thumbnails.get` | `hoody display thumbnails get 1749541160 --base64 --display-id 10` |
| `hoody display thumbnails latest get` |  | read | Retrieve the most recent thumbnail | `display.thumbnails.getLatest` | `hoody display thumbnails latest get --base64 --display-id 10` |
| `hoody display windows active get` |  | read | Get the active window ID | `display.windows.getActive` | `hoody display windows active get --display-id 10` |
| `hoody display windows close` |  | write | Close a window | `display.windows.close` | `hoody display windows close 100 --display-id 10` |
| `hoody display windows focus` |  | write | Focus/activate a window | `display.windows.focus` | `hoody display windows focus 100 --display-id 10 --sync` |
| `hoody display windows geometry get` |  | read | Get window position and size | `display.windows.getGeometry` | `hoody display windows geometry get 1 --display-id 10` |
| `hoody display windows get` |  | read | Get extended properties for a window | `display.windows.get` | `hoody display windows get 1 --display-id 10` |
| `hoody display windows list` |  | read | List windows on the current display | `display.windows.list` | `hoody display windows list --display-id 10 --only-visible` |
| `hoody display windows minimize` |  | write | Minimize a window | `display.windows.minimize` | `hoody display windows minimize 100 --display-id 10 --sync` |
| `hoody display windows move` |  | write | Move a window | `display.windows.move` | `hoody display windows move 100 --display-id 10 --x 10 --y 10 --sync` |
| `hoody display windows raise` |  | write | Raise a window to the top | `display.windows.raise` | `hoody display windows raise 100 --display-id 10 --sync` |
| `hoody display windows resize` |  | write | Resize a window | `display.windows.resize` | `hoody display windows resize 100 --display-id 10 --width 800 --height 600 --sync` |
| `hoody display windows restore` |  | write | Restore (un-minimize) a window | `display.windows.restore` | `hoody display windows restore 100 --display-id 10 --sync` |
| `hoody display windows search` |  | read | Search for windows by pattern | `display.windows.search` | `hoody display windows search --display-id 10 --pattern Firefox --name` |
| `hoody display windows stream` |  | read | Follow window changes as they happen (Server-Sent Events) | `display.windows.stream` | `hoody display windows stream --display-id 10` |
| `hoody display windows title get` |  | read | Get window title | `display.windows.getTitle` | `hoody display windows title get 1 --display-id 10` |
| `hoody display windows wait` |  | read | Wait for a window to appear or disappear | `display.windows.wait` | `hoody display windows wait --display-id 10 --condition window-present --pattern Firefox` |

## `hoody domains` — 44 commands

Domains: check, price and register names, renew them, read your domains and orders, edit DNS records and nameservers, point a domain at a computer, manage contacts, the owner, the owner email confirmation, WHOIS privacy, the transfer lock and the transfer code

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody domains authcode get` |  | read | Show the transfer code (auth code) that moves a domain to another registrar (shown once; sends you a security email) | `api.domains.getAuthCode` | `hoody domains authcode get example.com --current-password <current-password> --otp-code <otp-code> --with-secret -y` |
| `hoody domains autorenew disable` |  | destructive | Turn off automatic renewal for a domain (it expires at the end of its term unless you renew it) | `api.domains.disableAutoRenew` | `hoody domains autorenew disable example.com -y` |
| `hoody domains autorenew enable` |  | destructive | Turn on automatic renewal for a domain (charged from your wallet before it expires) | `api.domains.enableAutoRenew` | `hoody domains autorenew enable example.com -y` |
| `hoody domains check` |  | read | Check whether names can be registered (up to 10, separated by commas) | `api.domains.check` | `hoody domains check example.com,example.dev` |
| `hoody domains contacts create` |  | write | Save a contact to register domains with | `api.domains.contacts.create` | `hoody domains contacts create --label Me --first-name Ada --last-name Byron --email ada@example.com --phone +1.4165550123 --address1 '1 Example Street' --city Toronto --state ON --postal-code 'M5V 2T6' --country CA` |
| `hoody domains contacts default set` |  | write | Make a contact the one registrations use by default | `api.domains.contacts.setDefault` | `hoody domains contacts default set 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains contacts delete` |  | destructive | Delete a saved contact | `api.domains.contacts.delete` | `hoody domains contacts delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody domains contacts get` |  | read | Show one saved contact | `api.domains.contacts.get` | `hoody domains contacts get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains contacts list` |  | read | List your saved contacts | `api.domains.contacts.list` | `hoody domains contacts list` |
| `hoody domains contacts update` |  | write | Change a saved contact | `api.domains.contacts.update` | `hoody domains contacts update 64f1a2b3c4d5e6f7a8b9c0d1 --label Me` |
| `hoody domains dns create` |  | write | Add a DNS record | `api.domains.dns.create` | `hoody domains dns create example.com --type A --name www --value 192.0.2.10 --ttl 3600` |
| `hoody domains dns delete` |  | destructive | Delete a DNS record | `api.domains.dns.delete` | `hoody domains dns delete example.com 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody domains dns export` |  | read | Export the DNS records as a zone file | `api.domains.dns.export` | `hoody domains dns export example.com` |
| `hoody domains dns get` |  | read | Show one DNS record | `api.domains.dns.get` | `hoody domains dns get example.com 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains dns list` |  | read | List the DNS records of a domain | `api.domains.dns.list` | `hoody domains dns list example.com` |
| `hoody domains dns set` |  | write | Replace all your DNS records of a domain with a given list (needs --if-match) | `api.domains.dns.set` | `hoody domains dns set example.com --if-match zone:v7 --records type=A,name=www,value=192.0.2.10 -y` |
| `hoody domains dns status` |  | read | Show the DNS version of a domain and whether it is live | `api.domains.dns.getStatus` | `hoody domains dns status example.com` |
| `hoody domains dns types` |  | read | List the DNS record types a domain's DNS serves (some domains' DNS serves A, CNAME, MX and TXT only) | `api.domains.get` | `hoody domains dns types example.com` |
| `hoody domains dns update` |  | write | Change a DNS record | `api.domains.dns.update` | `hoody domains dns update example.com 64f1a2b3c4d5e6f7a8b9c0d1 --value 192.0.2.10` |
| `hoody domains get` |  | read | Show one of your domains | `api.domains.get` | `hoody domains get example.com` |
| `hoody domains limits get` |  | read | Show your domain limits and what is used now | `api.domains.getLimits` | `hoody domains limits get` |
| `hoody domains list` |  | read | List your domains | `api.domains.list` | `hoody domains list` |
| `hoody domains nameservers get` |  | read | Show whether Hoody DNS or your own nameservers serve a domain | `api.domains.getNameservers` | `hoody domains nameservers get example.com` |
| `hoody domains nameservers set` |  | write | Move the DNS of a domain to your own nameservers (--nameserver, 2 to 13; some domains take at most 6), or back to Hoody DNS (--hoody); Move the DNS of a domain back to Hoody DNS | `api.domains.setNameservers` | `hoody domains nameservers set example.com --nameserver ns1.example.net,ns2.example.net -y` |
| `hoody domains orders get` |  | read | Show one domain order | `api.domains.orders.get` | `hoody domains orders get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody domains orders list` |  | read | List your domain orders | `api.domains.orders.list` | `hoody domains orders list --limit 50 --domain example.com` |
| `hoody domains point` |  | write | Point a domain at a port of a computer (www serves it; where offered, the domain itself redirects to www) | `api.domains.point` | `hoody domains point example.com --computer-id 64f1a2b3c4d5e6f7a8b9c0d1 --port 3000 --program http -y` |
| `hoody domains quote` |  | read | Price a registration or renewal before buying | `api.domains.quote` | `hoody domains quote example.com --action register --years 1` |
| `hoody domains register` |  | write | Register a domain name and charge your wallet. It renews from your wallet by itself unless you add --no-auto-renew | `api.domains.register` | `hoody domains register example.com --years 1 --registration-mode own_name --contact-id <contact-id> --accept-registration-agreement --idempotency-key order-example-com-0001 --max-charge-cents 9500 -y` |
| `hoody domains registrant get` |  | read | Show the owner (registrant) of a domain | `api.domains.getRegistrant` | `hoody domains registrant get example.com` |
| `hoody domains registrant update` |  | write | Change the address and phone of a domain's owner (changing the legal owner is not available yet) | `api.domains.updateRegistrant` | `hoody domains registrant update example.com --contact-phone +1.4165550123` |
| `hoody domains renew` |  | write | Renew a domain now and charge your wallet | `api.domains.renew` | `hoody domains renew example.com --years 1 --expected-expires-at <expires_at> --idempotency-key order-example-com-0001 --max-charge-cents 9500 --until-done -y` |
| `hoody domains tlds get` |  | read | Show one TLD: prices, terms and registration modes | `api.domains.tlds.get` | `hoody domains tlds get com` |
| `hoody domains tlds list` |  | read | List the TLDs you can register, with prices | `api.domains.tlds.list` | `hoody domains tlds list` |
| `hoody domains transfercode cancel` |  | destructive | Cancel the open transfer code request of a domain (while it can still be cancelled) | `api.domains.cancelTransferCodeRequest` | `hoody domains transfercode cancel example.com -y` |
| `hoody domains transfercode request` |  | write | Request the transfer code of a domain whose code is sent on request: Hoody emails it to the owner's address (usually within 1-2 business days, always within 5 days; sends you a security email) | `api.domains.requestTransferCode` | `hoody domains transfercode request example.com --current-password <current-password> --otp-code <otp-code> -y` |
| `hoody domains transfercode status` |  | read | Show the newest transfer code request of a domain whose code is sent on request (`hoody domains get &lt;domain&gt;` shows how its code is released) | `api.domains.get` | `hoody domains transfercode status example.com` |
| `hoody domains transferlock disable` |  | destructive | Turn off the transfer lock of a domain, so it can be moved to another registrar (sends you a security email) | `api.domains.disableTransferLock` | `hoody domains transferlock disable example.com -y` |
| `hoody domains transferlock enable` |  | write | Turn on the transfer lock of a domain (it cannot be moved to another registrar while it is on) | `api.domains.enableTransferLock` | `hoody domains transferlock enable example.com` |
| `hoody domains unpoint` |  | destructive | Stop pointing a domain at a computer | `api.domains.unpoint` | `hoody domains unpoint example.com -y` |
| `hoody domains verification get` |  | read | Show whether the owner email of a domain is confirmed | `api.domains.getVerification` | `hoody domains verification get example.com` |
| `hoody domains verification send` |  | action | Send the owner email confirmation of a domain again | `api.domains.sendVerification` | `hoody domains verification send example.com` |
| `hoody domains whoisprivacy disable` |  | destructive | Turn off WHOIS privacy for a domain (the owner's contact details may then be shown in public WHOIS; sends you a security email) | `api.domains.disableWhoisPrivacy` | `hoody domains whoisprivacy disable example.com -y` |
| `hoody domains whoisprivacy enable` |  | write | Turn on WHOIS privacy for a domain (the owner's contact details are kept private) | `api.domains.enableWhoisPrivacy` | `hoody domains whoisprivacy enable example.com` |

## `hoody egress` — 6 commands

Computer egress proxy — outbound HTTP/CONNECT with an optional upstream

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody egress local start` |  | action | Publish this machine's IP as the computer's HTTPS proxy exit (long-running, Ctrl+C to stop) | `startLocalExit` | `hoody egress local start` |
| `hoody egress health` |  | read | Egress service health | `egress.kit.getHealth` | `hoody egress health` |
| `hoody egress upstream disable` |  | destructive | Stop chaining through an upstream; egress goes direct | `egress.upstream.disable` | `hoody egress upstream disable` |
| `hoody egress upstream get` |  | read | Show the upstream proxy the computer chains through | `egress.upstream.get` | `hoody egress upstream get` |
| `hoody egress upstream lease renew` |  | action | Renew the upstream lease, pushing its deadline out by its ttl from now | `egress.upstream.renewLease` | `hoody egress upstream lease renew 3f7c9a21b04e6d58` |
| `hoody egress upstream set` |  | action | Pass what goes through the computer's egress proxy on to another proxy. Other programs still go out directly: for all traffic use `hoody network update` | `egress.upstream.set` | `hoody egress upstream set socks5h://user:pass@host:1080` |

## `hoody events` — 7 commands

Account and computer events

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody events stream` |  | read | Stream events as NDJSON, one event per line, until interrupted (--once exits after the first match) | `client.events.stream` | `hoody events stream --event-type 'computer.*' --project-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody events clear` |  | destructive | Bulk delete events | `api.events.clear` | `hoody events clear --event-type computer.creating --resource-type computer -y` |
| `hoody events delete` |  | destructive | Delete a single event | `api.events.delete` | `hoody events delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody events get` |  | read | Get event details by ID | `api.events.get` | `hoody events get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody events list` |  | read | List event history | `api.events.list` | `hoody events list --limit 100 --offset 0` |
| `hoody events purge` |  | destructive | Cleanup old events | `api.events.purge` | `hoody events purge --retention-days 30 -y` |
| `hoody events stats` |  | read | Get event statistics | `api.events.getStats` | `hoody events stats` |

## `hoody exec` — 71 commands

Script execution and templates

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody exec open` |  | action | Open the page a script serves (runs the script) in your browser |  | `hoody exec open --path /my-script` |
| `hoody exec cache clear` |  | destructive | Clear Cache | `exec.cache.clear` | `hoody exec cache clear --hostname default --clear-vm` |
| `hoody exec health` |  | read | Health Check | `exec.kit.getHealth` | `hoody exec health` |
| `hoody exec logs clear` |  | destructive | Clear Logs | `exec.logs.clear` | `hoody exec logs clear --file access/access.log -y` |
| `hoody exec logs get` |  | read | Read Log | `exec.logs.get` | `hoody exec logs get --file execution.log --execution-id <execution-id> --lines 100 --tail` |
| `hoody exec logs list` |  | read | List Logs | `exec.logs.list` | `hoody exec logs list --type all --limit 10` |
| `hoody exec logs search` |  | read | Search Logs | `exec.logs.search` | `hoody exec logs search --query 'my search' --files access/access.log` |
| `hoody exec logs stream` |  | read | Stream Logs | `exec.logs.stream` | `hoody exec logs stream --file access/access.log --follow` |
| `hoody exec magiccomments batch update` |  | write | Bulk Update Magic Comments | `exec.magicComments.updateMany` | `hoody exec magiccomments batch update --dir api --comments-description 'My description' --dry-run` |
| `hoody exec magiccomments get` |  | read | Read Magic Comments | `exec.magicComments.get` | `hoody exec magiccomments get api/users.ts --exec-id 1` |
| `hoody exec magiccomments schema get` |  | read | Get Magic Comments Schema | `exec.magicComments.getSchema` | `hoody exec magiccomments schema get` |
| `hoody exec magiccomments update` |  | write | Update Magic Comments Handler | `exec.magicComments.update` | `hoody exec magiccomments update api/users.ts --comments-description 'My description'` |
| `hoody exec magiccomments validate` |  | read | Validate Magic Comments | `exec.magicComments.validate` | `hoody exec magiccomments validate --code <code>` |
| `hoody exec metrics` |  | read | Prometheus Export | `exec.kit.getMetrics` | `hoody exec metrics` |
| `hoody exec modules bundled list` |  | read | List Bundled Dependencies | `exec.modules.listBundled` | `hoody exec modules bundled list` |
| `hoody exec modules install` |  | write | Install Dependencies | `exec.modules.install` | `hoody exec modules install --modules <modules>` |
| `hoody exec modules test` |  | read | Check Dependencies | `exec.modules.test` | `hoody exec modules test --code <code>` |
| `hoody exec namespaces list` |  | read | List All Exec Ids | `exec.namespaces.list` | `hoody exec namespaces list` |
| `hoody exec openapi generate` |  | action | Generate an OpenAPI document from the scripts | `exec.openapi.generate` | `hoody exec openapi generate --dir scripts --subdomain my-app` |
| `hoody exec openapi get` |  | read | Serve Generated Spec | `exec.openapi.get` | `hoody exec openapi get --dir scripts --format json` |
| `hoody exec openapi merge` |  | write | Merge OpenAPI documents into one. Check every `servers` in the result: with --dirs it can name `http://localhost:8081` | `exec.openapi.merge` | `hoody exec openapi merge --dirs scripts --specs @specs.json` |
| `hoody exec openapi schema get` |  | read | Serve Schema File | `exec.openapi.getSchema` | `hoody exec openapi schema get --file api/users.ts --subdomain my-app` |
| `hoody exec openapi schema validate` |  | read | Validate User Schema | `exec.openapi.validateSchema` | `hoody exec openapi schema validate --file api/users.ts --subdomain my-app --exec-id 1` |
| `hoody exec openapi scripts list` |  | read | List User Scripts | `exec.openapi.listScripts` | `hoody exec openapi scripts list --subdomain my-app --exec-id 1` |
| `hoody exec packages compare` |  | read | Compare Packages | `exec.packages.compare` | `hoody exec packages compare` |
| `hoody exec packages install` |  | write | Install Packages | `exec.packages.install` | `hoody exec packages install --packages axios` |
| `hoody exec packages manifest create` |  | write | Create package.json. Refused (409) where there is one, and Exec often made it already: then use `hoody exec packages manifest update` | `exec.packages.manifest.create` | `hoody exec packages manifest create --name hoody-exec-project --version 1.0.0` |
| `hoody exec packages manifest get` |  | read | Read package.json | `exec.packages.manifest.get` | `hoody exec packages manifest get` |
| `hoody exec packages manifest update` |  | write | Update package.json | `exec.packages.manifest.update` | `hoody exec packages manifest update --dependencies 'lodash=^4.17.21' --scripts 'my-task=node scripts/my-task.js'` |
| `hoody exec packages pin` |  | write | Pin Versions | `exec.packages.pin` | `hoody exec packages pin --packages axios` |
| `hoody exec requests list` |  | read | Get Active Requests | `exec.kit.listRequests` | `hoody exec requests list` |
| `hoody exec restart` |  | destructive | Restart Server | `exec.kit.restart` | `hoody exec restart --graceful --drain-timeout-ms 5000 -y` |
| `hoody exec routes list` |  | read | Discover Routes | `exec.routes.list` | `hoody exec routes list --include-metadata --hostname example.com` |
| `hoody exec routes resolve` |  | read | Resolve Route | `exec.routes.resolve` | `hoody exec routes resolve --path /api/users/42 --hostname default` |
| `hoody exec routes test` |  | read | Test Route | `exec.routes.test` | `hoody exec routes test --paths /api/users --hostname default` |
| `hoody exec schedules history list` |  | read | Schedule History | `exec.schedules.listHistory` | `hoody exec schedules history list --script-path tick.js --since 2026-01-01T00:00:00Z` |
| `hoody exec schedules list` |  | read | List Schedules | `exec.schedules.list` | `hoody exec schedules list` |
| `hoody exec schedules reload` |  | action | Read the schedules of all scripts again. With --dry-run nothing is reloaded: it only says what would change | `exec.schedules.reload` | `hoody exec schedules reload` |
| `hoody exec schedules run` |  | action | Trigger Schedule | `exec.schedules.run` | `hoody exec schedules run --script-path tick.js` |
| `hoody exec scripts delete` |  | destructive | Delete a script. --keep-copy keeps a copy for 30 days and prints the command that brings it back | `exec.scripts.delete` | `hoody exec scripts delete api/users.js --keep-copy -y` |
| `hoody exec scripts dependencies validate` |  | read | Validate Dependencies | `exec.scripts.validateDependencies` | `hoody exec scripts dependencies validate --code <code>` |
| `hoody exec scripts history list` |  | read | List the earlier versions of a script, newest first | `exec.scripts.listHistory` | `hoody exec scripts history list api/users.js --limit 20 --exec-id 1` |
| `hoody exec scripts history read` |  | read | Read an earlier version of a script | `exec.scripts.readVersion` | `hoody exec scripts history read api/users.js <version> --exec-id 1` |
| `hoody exec scripts list` |  | read | List scripts in the caller's scripts directory (one level; --recursive true descends) | `exec.scripts.list` | `hoody exec scripts list --dir api --metadata true` |
| `hoody exec scripts move` |  | write | Move Script | `exec.scripts.move` | `hoody exec scripts move --exec-id 1 --from api/users.js --to <to> --companions move` |
| `hoody exec scripts read` |  | read | Read Script | `exec.scripts.read` | `hoody exec scripts read api/users.js --exec-id 1` |
| `hoody exec scripts restore` |  | write | Put an earlier version of a script back. The version it replaces is not always kept in the history: copy it first if you need it | `exec.scripts.restore` | `hoody exec scripts restore api/users.js <version> --if-revision <if_revision>` |
| `hoody exec scripts returntype validate` |  | read | Validate Return Type | `exec.scripts.validateReturnType` | `hoody exec scripts returntype validate --type-definition <type_definition> --value @value.json` |
| `hoody exec scripts stats get` |  | read | Get Script Performance | `exec.scripts.getStats` | `hoody exec scripts stats get --script-path default/1/api/users.js` |
| `hoody exec scripts stats list` |  | read | List tracked scripts with their request, error and latency counters | `exec.scripts.listStats` | `hoody exec scripts stats list --limit 100 --sort lastActivity` |
| `hoody exec scripts syntax validate` |  | read | Validate Syntax | `exec.scripts.validateSyntax` | `hoody exec scripts syntax validate --code <code>` |
| `hoody exec scripts tree get` |  | read | Get Script Tree | `exec.scripts.getTree` | `hoody exec scripts tree get --exec-id 1 --max-depth 10` |
| `hoody exec scripts types validate` |  | read | Validate TypeScript | `exec.scripts.validateTypes` | `hoody exec scripts types validate --code <code>` |
| `hoody exec scripts validate` |  | read | Validate Script | `exec.scripts.validate` | `hoody exec scripts validate --code <code>` |
| `hoody exec scripts write` |  | write | Write Script | `exec.scripts.write` | `hoody exec scripts write api/users.js --exec-id 1 --content Hello --create-dirs` |
| `hoody exec sdks delete` |  | destructive | Delete an imported SDK. Your own files in its folder and files you changed stay. An exec service from before January 2, 2027 deletes the whole folder: never delete 1 there, it holds your normal scripts | `exec.sdks.delete` | `hoody exec sdks delete petstore -y` |
| `hoody exec sdks get` |  | read | Get an imported SDK | `exec.sdks.get` | `hoody exec sdks get petstore` |
| `hoody exec sdks import` |  | write | Import an SDK from an OpenAPI document URL into a folder of its own: always give an unused --exec-id, never 1, the folder of all your normal scripts | `exec.sdks.import` | `hoody exec sdks import --exec-id petstore --source-url https://example.com/openapi.json --source-auth-type bearer --source-auth-token <source_auth.token>` |
| `hoody exec sdks list` |  | read | List imported SDKs | `exec.sdks.list` | `hoody exec sdks list` |
| `hoody exec sdktypes list` |  | read | List SDK methods | `exec.sdkTypes.list` | `hoody exec sdktypes list --limit 20` |
| `hoody exec stats` |  | read | Get Stats | `exec.kit.getStats` | `hoody exec stats` |
| `hoody exec status` |  | read | Get Restart Status | `exec.kit.getStatus` | `hoody exec status` |
| `hoody exec store clear` |  | destructive | Clear the shared state of scripts, all of it without --path. Scripts on the normal address use hostname `default` with exec ID 1 | `exec.store.clear` | `hoody exec store clear --hostname default --exec-id 1 --path settings -y` |
| `hoody exec store get` |  | read | Get Shared State | `exec.store.get` | `hoody exec store get --hostname default --exec-id 1 --path settings` |
| `hoody exec store set` |  | write | Set the shared state of scripts. Scripts on the normal address read only hostname `default` with exec ID 1 | `exec.store.set` | `hoody exec store set --hostname default --exec-id 1 --path settings --value @value.json --merge` |
| `hoody exec templates create` |  | write | Create Custom Template | `exec.templates.create` | `hoody exec templates create --name my-resource --code <code> --metadata-category custom --metadata-description 'Custom template'` |
| `hoody exec templates delete` |  | destructive | Delete Custom Template | `exec.templates.delete` | `hoody exec templates delete my-resource -y` |
| `hoody exec templates generate` |  | action | Generate From Template | `exec.templates.generate` | `hoody exec templates generate my-resource --exec-id 1 --variables @variables.json` |
| `hoody exec templates list` |  | read | List Templates | `exec.templates.list` | `hoody exec templates list --category api --include-builtin` |
| `hoody exec templates preview` |  | read | Preview Template | `exec.templates.preview` | `hoody exec templates preview my-resource` |
| `hoody exec templates update` |  | write | Update Custom Template | `exec.templates.update` | `hoody exec templates update my-resource --code <code>` |

## `hoody files` — 110 commands

File operations and remote backends

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody files open` |  | action | Open the Files kit file explorer at a folder in your browser |  | `hoody files open --path /home/user` |
| `hoody files append` |  | write | Append data to file | `files.append` | `hoody files append /home/user/file.txt --input ./local-file` |
| `hoody files archives extract` |  | write | Extract an archive; Extract an archive with an owner for the new files (answers success and message only) | `files.archives.extract` | `hoody files archives extract /home/user/archive.zip --dest pack-new` |
| `hoody files archives members extract` |  | write | Extract file from archive | `files.archives.extractMember` | `hoody files archives members extract /home/user/archive.zip src/main.rs` |
| `hoody files archives members read` |  | read | View file from archive | `files.archives.readMember` | `hoody files archives members read /home/user/archive.zip src/main.rs` |
| `hoody files archives preview` |  | read | Preview archive contents (lists its entries) | `files.archives.preview` | `hoody files archives preview /home/user/archive.zip` |
| `hoody files backends azureblob create` |  | write | Connect to azureblob backend | `files.backends.createAzureblob` | `hoody files backends azureblob create --sas-url 'https://<account>.blob.core.windows.net/<container>?<sas-token>'` |
| `hoody files backends azurefiles create` |  | write | Connect to azurefiles backend | `files.backends.createAzurefiles` | `hoody files backends azurefiles create --account <account> --key <key> --share-name <share-name>` |
| `hoody files backends b2 create` |  | write | Connect to b2 backend | `files.backends.createB2` | `hoody files backends b2 create --account acc-abc --chunk-size 100663296 --copy-cutoff 4294967296 --key <key>` |
| `hoody files backends box create` |  | write | Connect to box backend | `files.backends.createBox` | `hoody files backends box create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends cloudinary create` |  | write | Connect to cloudinary backend | `files.backends.createCloudinary` | `hoody files backends cloudinary create --adjust-media-files-extensions --api-key <api_key> --api-secret <api_secret> --cloud-name <cloud_name> --description 'My description'` |
| `hoody files backends delete` |  | destructive | Disconnect backend | `files.backends.delete` | `hoody files backends delete abc-123` |
| `hoody files backends drive create` |  | write | Connect to drive backend | `files.backends.createDrive` | `hoody files backends drive create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends dropbox create` |  | write | Connect to dropbox backend | `files.backends.createDropbox` | `hoody files backends dropbox create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends fichier create` |  | write | Connect to fichier backend | `files.backends.createFichier` | `hoody files backends fichier create --api-key <api-key>` |
| `hoody files backends filefabric create` |  | write | Connect to filefabric backend | `files.backends.createFilefabric` | `hoody files backends filefabric create --permanent-token <permanent-token> --url https://example.com` |
| `hoody files backends filescom create` |  | write | Connect to filescom backend | `files.backends.createFilescom` | `hoody files backends filescom create --api-key <api-key>` |
| `hoody files backends ftp create` |  | write | Connect to ftp backend | `files.backends.createFtp` | `hoody files backends ftp create --close-timeout 60 --concurrency 0 --host ftp.example.com` |
| `hoody files backends get` |  | read | Get backend details | `files.backends.get` | `hoody files backends get abc-123` |
| `hoody files backends gofile create` |  | write | Connect to gofile backend | `files.backends.createGofile` | `hoody files backends gofile create --access-token <access-token>` |
| `hoody files backends googlecloudstorage create` |  | write | Connect to google cloud storage backend | `files.backends.createGoogleCloudStorage` | `hoody files backends googlecloudstorage create --project-number <project-number> --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends googlephotos create` |  | write | Connect to google photos backend | `files.backends.createGooglePhotos` | `hoody files backends googlephotos create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends hdfs create` |  | write | Connect to hdfs backend | `files.backends.createHdfs` | `hoody files backends hdfs create --description 'My description' --encoding 50430082 --namenode namenode-1:8020,namenode-2:8020` |
| `hoody files backends hidrive create` |  | write | Connect to hidrive backend | `files.backends.createHidrive` | `hoody files backends hidrive create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends http create` |  | write | Connect to http backend | `files.backends.createHttp` | `hoody files backends http create --description 'My description' --headers Cookie,name=value --url https://example.com` |
| `hoody files backends iclouddrive create` |  | write | Connect to iclouddrive backend | `files.backends.createIclouddrive` | `hoody files backends iclouddrive create --apple-id abc-123 --client-id d39ba9916b7251055b22c7f910e2ea796ee65e98b2ddecea8f5dde8d9d1a815d --description 'My description' --password <password>` |
| `hoody files backends imagekit create` |  | write | Connect to imagekit backend | `files.backends.createImagekit` | `hoody files backends imagekit create --description 'My description' --encoding 117553486 --endpoint https://example.com --private-key <private_key> --public-key pk_abc123` |
| `hoody files backends internetarchive create` |  | write | Connect to internetarchive backend | `files.backends.createInternetarchive` | `hoody files backends internetarchive create --description 'My description' --disable-checksum` |
| `hoody files backends jottacloud create` |  | write | Connect to jottacloud backend | `files.backends.createJottacloud` | `hoody files backends jottacloud create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends koofr create` |  | write | Connect to koofr backend | `files.backends.createKoofr` | `hoody files backends koofr create --description 'My description' --encoding 50438146 --endpoint https://example.com --password <password> --user alice` |
| `hoody files backends linkbox create` |  | write | Connect to linkbox backend | `files.backends.createLinkbox` | `hoody files backends linkbox create --description 'My description' --email user@example.com --password <password> --backend-token <token>` |
| `hoody files backends list` |  | read | List all backends | `files.backends.list` | `hoody files backends list` |
| `hoody files backends mailru create` |  | write | Connect to mailru backend | `files.backends.createMailru` | `hoody files backends mailru create --auth-url https://example.com/auth --check-hash --pass <pass> --user alice` |
| `hoody files backends mega create` |  | write | Connect to mega backend | `files.backends.createMega` | `hoody files backends mega create --debug --description 'My description' --pass <pass> --user alice` |
| `hoody files backends netstorage create` |  | write | Connect to netstorage backend | `files.backends.createNetstorage` | `hoody files backends netstorage create --account acc-abc --description 'My description' --host example.com --protocol https --secret <secret>` |
| `hoody files backends onedrive create` |  | write | Connect to onedrive backend | `files.backends.createOnedrive` | `hoody files backends onedrive create --drive-id <drive-id> --drive-type personal --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends opendrive create` |  | write | Connect to opendrive backend | `files.backends.createOpendrive` | `hoody files backends opendrive create --access private --chunk-size 10485760 --password <password> --username alice` |
| `hoody files backends oracleobjectstorage create` |  | write | Connect to oracleobjectstorage backend | `files.backends.createOracleobjectstorage` | `hoody files backends oracleobjectstorage create --attempt-resume-upload --chunk-size 5242880 --namespace <namespace> --provider no_auth --region eu-west-1` |
| `hoody files backends pcloud create` |  | write | Connect to pcloud backend | `files.backends.createPcloud` | `hoody files backends pcloud create --hostname api.pcloud.com --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends pikpak create` |  | write | Connect to pikpak backend | `files.backends.createPikpak` | `hoody files backends pikpak create --pass <pass> --user alice` |
| `hoody files backends pixeldrain create` |  | write | Connect to pixeldrain backend | `files.backends.createPixeldrain` | `hoody files backends pixeldrain create --api-key <api-key>` |
| `hoody files backends premiumizeme create` |  | write | Connect to premiumizeme backend | `files.backends.createPremiumizeme` | `hoody files backends premiumizeme create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends protondrive create` |  | write | Connect to protondrive backend | `files.backends.createProtondrive` | `hoody files backends protondrive create --password <password> --username alice` |
| `hoody files backends putio create` |  | write | Connect to putio backend | `files.backends.createPutio` | `hoody files backends putio create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends qingstor create` |  | write | Connect to qingstor backend | `files.backends.createQingstor` | `hoody files backends qingstor create --chunk-size 4194304 --connection-retries 3` |
| `hoody files backends quatrix create` |  | write | Connect to quatrix backend | `files.backends.createQuatrix` | `hoody files backends quatrix create --api-key <api_key> --description 'My description' --effective-upload-time 4s --host example.com` |
| `hoody files backends s3 create` |  | write | Connect to s3 backend | `files.backends.createS3` | `hoody files backends s3 create --access-key-id abc-123 --secret-access-key <secret_access_key>` |
| `hoody files backends seafile create` |  | write | Connect to seafile backend | `files.backends.createSeafile` | `hoody files backends seafile create --pass <pass> --url https://example.com --user alice` |
| `hoody files backends sftp create` |  | write | Connect to sftp backend | `files.backends.createSftp` | `hoody files backends sftp create --chunk-size 32768 --concurrency 64 --host example.com --pass <pass> --user alice` |
| `hoody files backends sharefile create` |  | write | Connect to sharefile backend | `files.backends.createSharefile` | `hoody files backends sharefile create --endpoint 'https://<subdomain>.sharefile.com' --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends sia create` |  | write | Connect to sia backend | `files.backends.createSia` | `hoody files backends sia create --api-url https://example.com --description 'My description' --encoding 50436354` |
| `hoody files backends smb create` |  | write | Connect to smb backend | `files.backends.createSmb` | `hoody files backends smb create --case-insensitive --description 'My description' --host example.com` |
| `hoody files backends sugarsync create` |  | write | Connect to sugarsync backend | `files.backends.createSugarsync` | `hoody files backends sugarsync create --description 'My description' --encoding 50397186` |
| `hoody files backends swift create` |  | write | Connect to swift backend | `files.backends.createSwift` | `hoody files backends swift create --auth https://example.com/auth --key <key> --tenant <tenant> --user alice` |
| `hoody files backends test` |  | read | Test backend connection | `files.backends.test` | `hoody files backends test abc-123` |
| `hoody files backends ulozto create` |  | write | Connect to ulozto backend | `files.backends.createUlozto` | `hoody files backends ulozto create --app-token <app-token> --password <password> --username alice` |
| `hoody files backends update` |  | write | Update backend credentials | `files.backends.update` | `hoody files backends update abc-123 --credential pass=s3cret` |
| `hoody files backends webdav create` |  | write | Connect to webdav backend | `files.backends.createWebdav` | `hoody files backends webdav create --url https://example.com` |
| `hoody files backends yandex create` |  | write | Connect to yandex backend | `files.backends.createYandex` | `hoody files backends yandex create --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files backends zoho create` |  | write | Connect to zoho backend | `files.backends.createZoho` | `hoody files backends zoho create --region com --root-folder-id <root-folder-id> --backend-token '{"access_token":"<access_token>","token_type":"Bearer","refresh_token":"<refresh_token>","expiry":"<expiry>"}'` |
| `hoody files chmod` |  | write | Change file permissions | `files.chmod` | `hoody files chmod /home/user/file.txt --chmod 755` |
| `hoody files chown` |  | write | Change file ownership | `files.chown` | `hoody files chown /home/user/file.txt --chown user:group` |
| `hoody files chunks write` |  | write | Append bytes to an existing file (no creation, no offsets); `files upload --append` creates a missing file | `files.writeChunk` | `hoody files chunks write /home/user/file.txt --input ./local-file` |
| `hoody files copy` |  | write | Copy file or directory | `files.copy` | `hoody files copy /home/user/file.txt --copy-to <copy_to>` |
| `hoody files delete` |  | destructive | Delete file or directory | `files.delete` | `hoody files delete /home/user/file.txt -y` |
| `hoody files downloads cancel` |  | action | Cancel a running download | `files.downloads.cancel` | `hoody files downloads cancel 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody files downloads create` |  | write | Download a file from a URL into a directory; Download a file from a URL with an owner for the new file or a client-chosen id (with an id it answers at once and the download runs on) | `files.downloads.create` | `hoody files downloads create /home/user/src --download <download_from> --timeout 10` |
| `hoody files downloads history list` |  | read | Download history | `files.downloads.listHistory` | `hoody files downloads history list` |
| `hoody files downloads list` |  | read | List all active downloads; List active downloads of a directory | `files.downloads.list`, `files.downloads.listByDirectory` | `hoody files downloads list` |
| `hoody files exists` |  | read | Check that a path exists and print its size, type, ETag and modification time (the HEAD response headers); exits 1 when it does not exist. Revisions of a file: files get PATH --history | `files.exists` | `hoody files exists /home/user/file.txt` |
| `hoody files extractions cancel` |  | action | Cancel a running extraction | `files.extractions.cancel` | `hoody files extractions cancel 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody files extractions history list` |  | read | Extraction history | `files.extractions.listHistory` | `hoody files extractions history list` |
| `hoody files extractions list` |  | read | List active extractions | `files.extractions.list` | `hoody files extractions list` |
| `hoody files ftp get` |  | read | Access file via FTP | `files.ftp.get` | `hoody files ftp get /home/user/file.txt --server ftp.example.com:21 --user anonymous --pass <base64-email> --ftp-secure` |
| `hoody files get` |  | read | List directory or download file | `files.get` | `hoody files get /home/user/file.txt` |
| `hoody files glob` |  | read | Find files by glob pattern | `files.glob` | `hoody files glob /home/user/src --pattern '**/*.ts' --max-results 1000 --max-depth 50` |
| `hoody files grep` |  | read | Search file contents (grep) | `files.grep` | `hoody files grep /home/user/file.txt --pattern TODO --ignore-case --fixed-string` |
| `hoody files health` |  | read | Service health check | `files.kit.getHealth` | `hoody files health` |
| `hoody files images convert` |  | read | Process and convert images | `files.images.convert` | `hoody files images convert /home/user/photo.png --format jpeg --size 800x600 --out-file <out-file>` |
| `hoody files journal flush` |  | write | Flush journal to disk | `files.journal.flush` | `hoody files journal flush` |
| `hoody files journal list` |  | read | Query journal entries | `files.journal.list` | `hoody files journal list --path /home/user/file.txt --op write,delete` |
| `hoody files journal stats` |  | read | Get journal statistics | `files.journal.getStats` | `hoody files journal stats` |
| `hoody files mkdir` |  | write | Create a directory (--backend-id creates it on a remote backend, --owner sets its owner) | `files.mkdir` | `hoody files mkdir /home/user/new-folder` |
| `hoody files mounts create` |  | write | Create persistent FUSE mount | `files.mounts.create` | `hoody files mounts create --auto-deliver --backend-id a1b2c3d4e5f60718 --label my-label` |
| `hoody files mounts delete` |  | destructive | Unmount a filesystem. While files are still uploading it can take half a minute or longer; what is left then is in `hoody files uploads list` | `files.mounts.delete` | `hoody files mounts delete abc-123 --uploads keep` |
| `hoody files mounts get` |  | read | Get mount details | `files.mounts.get` | `hoody files mounts get abc-123` |
| `hoody files mounts list` |  | read | List all mounts | `files.mounts.list` | `hoody files mounts list --label my-label` |
| `hoody files mounts update` |  | write | Change a mount's VFS settings or its saved auto-deliver flag (currently has no effect) | `files.mounts.update` | `hoody files mounts update abc-123 --switch wait --auto-deliver` |
| `hoody files move` |  | write | Move file or directory | `files.move` | `hoody files move /home/user/file.txt --move-to <move_to>` |
| `hoody files realpath` |  | read | Resolve canonical path (realpath) | `files.realpath` | `hoody files realpath /home/user/file.txt` |
| `hoody files s3 get` |  | read | Access file from S3 | `files.s3.get` | `hoody files s3 get /home/user/file.txt --server s3.amazonaws.com --s3-bucket <s3_bucket> --s3-region us-east-1` |
| `hoody files search` |  | read | Search directory | `files.search` | `hoody files search /home/user/src --query <q> --color-scheme light --font ibm-plex-mono` |
| `hoody files ssh get` |  | read | Access file via SSH/SFTP | `files.ssh.get` | `hoody files ssh get /home/user/file.txt --server nas.local:22 --user alice --pass <base64-password>` |
| `hoody files ssh upload` |  | write | Upload file via SSH/SFTP | `files.ssh.upload` | `hoody files ssh upload /home/user/file.txt --server nas.local:22 --user alice --pass <base64-password> --input ./local-file` |
| `hoody files stat` |  | read | Get file metadata (stat) | `files.stat` | `hoody files stat /home/user/file.txt` |
| `hoody files touch` |  | write | Touch file (create or update mtime) | `files.touch` | `hoody files touch /home/user/file.txt` |
| `hoody files update` |  | write | Modify file properties or move/rename | `files.update` | `hoody files update /home/user/file.txt --move-to /new/dir/file.txt` |
| `hoody files upload` |  | write | Upload or append file | `files.upload` | `hoody files upload /home/user/file.txt --append --input ./local-file` |
| `hoody files uploads delete` |  | destructive | Delete every held file of a pending upload. They are the only copy of those changes; the backend is not touched | `files.uploads.delete` | `hoody files uploads delete 550e8400e29b41d4a716446655440000 -y` |
| `hoody files uploads deliver` |  | write | Upload held files of a pending upload to a backend, overwriting newer versions there. Without --paths or --paths-b64, every complete file is delivered. Sending runs on in the background, and while the storage cannot be reached it keeps trying for up to 24 hours: `hoody files uploads list` shows how it stands, and `hoody files uploads stop` ends it and keeps the unsent files | `files.uploads.deliver` | `hoody files uploads deliver 550e8400e29b41d4a716446655440000 --paths photos/cat.jpg -y` |
| `hoody files uploads download` |  | read | Write the held copy of one file of a pending upload, byte for byte; save it with --out-file &lt;path&gt;. Name it with exactly one of --path or --path-b64, as listed | `files.uploads.download` | `hoody files uploads download 550e8400e29b41d4a716446655440000 --path photos/cat.jpg --out-file <out-file>` |
| `hoody files uploads files list` |  | read | List the files of a pending upload, one page at a time. When more follow, -o json shows next_cursor; pass it to --cursor | `files.uploads.listFiles` | `hoody files uploads files list 550e8400e29b41d4a716446655440000 --limit 1000` |
| `hoody files uploads list` |  | read | List pending uploads: unsent upload data held after a crash or stop, or still uploading | `files.uploads.list` | `hoody files uploads list` |
| `hoody files uploads stop` |  | action | Stop the uploads or the delivery of a pending upload and keep its unsent files. Nothing is lost | `files.uploads.stop` | `hoody files uploads stop 550e8400e29b41d4a716446655440000` |
| `hoody files uploads unreadable delete` |  | destructive | Delete an unreadable pending-upload record and every file it kept on the server. What it held cannot be known; the backend is not touched | `files.uploads.deleteUnreadable` | `hoody files uploads unreadable delete 550e8400e29b41d4a716446655440000 -y` |
| `hoody files uploads unreadable list` |  | read | List the stored records of unsent files that cannot be read. While one exists, a mount or backend delete cannot confirm that nothing was left unsent | `files.uploads.listUnreadable` | `hoody files uploads unreadable list` |
| `hoody files version` |  | read | Get API version | `files.kit.getVersion` | `hoody files version` |
| `hoody files webdav get` |  | read | Access file via WebDAV | `files.webdav.get` | `hoody files webdav get /home/user/file.txt --server cloud.nextcloud.com --user alice --webdav-path /` |
| `hoody files whoami` |  | read | Show the user your credentials authenticate as | `files.whoami` | `hoody files whoami /home/user/file.txt` |
| `hoody files zip` |  | read | Download directory as ZIP | `files.zip` | `hoody files zip /home/user/src --out-file <out-file>` |

## `hoody firewall` — 10 commands

Computer firewall rules — ingress (inbound) and egress (outbound)

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody firewall egress create` |  | write | Add an egress rule. tcp and udp need --destination-port | `api.firewall.egress.create` | `hoody firewall egress create --action allow --protocol tcp --description 'My description' --destination-port 443 --destination 192.0.2.0/24 --state enabled` |
| `hoody firewall egress delete` |  | destructive | Remove the first egress rule that matches, or every one with --all. When none matched it says so and still ends with exit code 0 | `api.firewall.egress.delete` | `hoody firewall egress delete --protocol tcp --destination-port <destination-port> --destination <destination> -y` |
| `hoody firewall egress disable` |  | action | Disable an egress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.egress.disable` | `hoody firewall egress disable --protocol tcp --destination-port <destination-port> --destination <destination>` |
| `hoody firewall egress enable` |  | action | Enable an egress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.egress.enable` | `hoody firewall egress enable --protocol tcp --destination-port <destination-port> --destination <destination>` |
| `hoody firewall ingress create` |  | write | Add an ingress rule. tcp and udp need --destination-port | `api.firewall.ingress.create` | `hoody firewall ingress create --action allow --protocol tcp --description 'My description' --destination-port 443 --source 192.0.2.0/24 --state enabled` |
| `hoody firewall ingress delete` |  | destructive | Remove the first ingress rule that matches, or every one with --all. When none matched it says so and still ends with exit code 0 | `api.firewall.ingress.delete` | `hoody firewall ingress delete --protocol tcp --destination-port <destination-port> --source <source> -y` |
| `hoody firewall ingress disable` |  | action | Disable an ingress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.ingress.disable` | `hoody firewall ingress disable --protocol tcp --destination-port <destination-port> --source <source>` |
| `hoody firewall ingress enable` |  | action | Enable an ingress firewall rule. When none matched it says so and ends with exit code 13 | `api.firewall.ingress.enable` | `hoody firewall ingress enable --protocol tcp --destination-port <destination-port> --source <source>` |
| `hoody firewall reset` |  | destructive | Reset computer firewall | `api.firewall.reset` | `hoody --computer <computer> firewall reset -y` |
| `hoody firewall rules list` |  | read | List computer firewall rules | `api.firewall.listRules` | `hoody firewall rules list` |

## `hoody images` — 6 commands

Computer image marketplace (list, buy, rate, import, icon)

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody images buy` |  | write | Purchase image | `api.images.buy` | `hoody images buy 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody images get` |  | read | Get public image details | `api.images.getPublic` | `hoody images get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody images icon get` |  | read | Get image icon | `api.images.getIcon` | `hoody images icon get 64f1a2b3c4d5e6f7a8b9c0d1 --out-file <out-file>` |
| `hoody images import` |  | write | Import free image | `api.images.import` | `hoody images import 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody images list` |  | read | List public images; List your own images | `api.images.listPublic`, `api.images.listMine` | `hoody images list --os debian --architecture amd64` |
| `hoody images rate` |  | write | Rate image | `api.images.rate` | `hoody images rate 64f1a2b3c4d5e6f7a8b9c0d1 --rating 5` |

## `hoody inbox` — 5 commands

Platform account notification inbox

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody inbox announcements list` |  | read | Get all public notifications | `api.inbox.listAnnouncements` | `hoody inbox announcements list --display inbox` |
| `hoody inbox bar dismiss` |  | write | Close an announcement bar | `api.inbox.dismissBar` | `hoody inbox bar dismiss 64f1a2b3c4d5e6f7a8b9c0d1 --rev 10` |
| `hoody inbox list` |  | read | Get all notifications for the authenticated user | `api.inbox.list` | `hoody inbox list --limit 20 --unread` |
| `hoody inbox markread` |  | write | Mark a notification as read; Mark every notification as read | `api.inbox.markRead`, `api.inbox.markAllRead` | `hoody inbox markread 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody inbox summary get` |  | read | Show the unread notification count and newest position | `api.inbox.getSummary` | `hoody inbox summary get` |

## `hoody ip` — 2 commands

IP address management

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody ip get` |  | read | Get IP Information | `api.ip.get` | `hoody ip get` |
| `hoody ip lookup` |  | read | Look up the country and network of public IPv4 addresses | `api.ip.lookup` | `hoody ip lookup 8.8.8.8,1.1.1.1` |

## `hoody kv` — 25 commands

Key-value store

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody kv open` |  | action | Open the SQLite kit studio in your browser (key-value store: --view kvStore) |  | `hoody kv open` |
| `hoody kv arrays pop` |  | write | Remove from array end | `sqlite.kv.arrays.pop` | `hoody kv arrays pop <key> --db <db> --table kv_store --path .items` |
| `hoody kv arrays push` |  | write | Append to array | `sqlite.kv.arrays.push` | `hoody kv arrays push tags --db /hoody/databases/app.db --table kv_store --path .user.achievements --value @value.json` |
| `hoody kv arrays remove` |  | destructive | Remove array element | `sqlite.kv.arrays.remove` | `hoody kv arrays remove <key> --db <db> --table kv_store --path .items --index 10 -y` |
| `hoody kv batch delete` |  | destructive | Batch delete multiple keys | `sqlite.kv.deleteMany` | `hoody kv batch delete --db <db> --table kv_store --history --keys <keys>` |
| `hoody kv batch get` |  | read | Batch get multiple keys | `sqlite.kv.getMany` | `hoody kv batch get --db /hoody/databases/app.db --table kv_store --timeout 30 --keys <keys>` |
| `hoody kv batch set` |  | write | Set several keys, one --items for each. An item needs `key` and `value`: without `value` it is refused (a service from before January 2, 2027 empties the key) | `sqlite.kv.setMany` | `hoody kv batch set --db <db> --table kv_store --history --items 'key=<key>,value=<value>'` |
| `hoody kv changes list` |  | read | List the changes made to a KV table since a cursor; the first call, without --since, gives only the cursor | `sqlite.kv.listChanges` | `hoody kv changes list --db <db> --table kv_store --limit 10` |
| `hoody kv changes stream` |  | read | Stream the changes made to a KV table live | `sqlite.kv.streamChanges` | `hoody kv changes stream --db <db> --table kv_store --include-values` |
| `hoody kv decrement` |  | write | Atomic decrement | `sqlite.kv.decrement` | `hoody kv decrement <key> --db <db> --table kv_store --delta 1` |
| `hoody kv delete` |  | destructive | Delete key | `sqlite.kv.delete` | `hoody kv delete <key> --db <db> --table kv_store --history -y` |
| `hoody kv entry get` |  | read | Show a key's value with its metadata (content type, ETag, timestamps, expiry) | `sqlite.kv.getEntry` | `hoody kv entry get user:123 --db /hoody/databases/app.db --table kv_store --timeout 30` |
| `hoody kv exists` |  | read | Check if key exists | `sqlite.kv.exists` | `hoody kv exists <key> --db <db> --table kv_store --timeout 30` |
| `hoody kv get` |  | read | Get value by key | `sqlite.kv.get` | `hoody kv get user:123 --db /hoody/databases/app.db` |
| `hoody kv history list` |  | read | Get key operation history | `sqlite.kv.listHistory` | `hoody kv history list <key> --db <db> --table kv_store --limit 50` |
| `hoody kv increment` |  | write | Atomic increment | `sqlite.kv.increment` | `hoody kv increment counter --db /hoody/databases/app.db --table kv_store --delta 1` |
| `hoody kv list` |  | read | List keys | `sqlite.kv.list` | `hoody kv list --db /hoody/databases/app.db --table kv_store --prefix user:` |
| `hoody kv rollback` |  | write | Rollback key operations | `sqlite.kv.rollback` | `hoody kv rollback <key> --db <db> --table kv_store --steps 1 --preview-token <preview_token>` |
| `hoody kv set` |  | write | Set value for key | `sqlite.kv.set` | `hoody kv set user:123 --db /hoody/databases/app.db --table kv_store --path .profile.theme --body '"dark"'` |
| `hoody kv snapshots get` |  | read | Get key snapshot at operation | `sqlite.kv.getSnapshot` | `hoody kv snapshots get <key> --db <db> --table kv_store --op-number 10 --timeout 30` |
| `hoody kv table rollback` |  | write | Rollback entire table; Preview a table rollback: the changes it would make, applied to nothing | `sqlite.kv.table.rollback` | `hoody kv table rollback --db <db> --table kv_store --to-timestamp 1750000000 --preview-token <preview_token> -y` |
| `hoody kv table snapshots compare` |  | read | Compare table snapshots | `sqlite.kv.table.compareSnapshots` | `hoody kv table snapshots compare --db <db> --table kv_store --from 1750000000 --to 1750003600 --timeout 30` |
| `hoody kv table snapshots get` |  | read | Get table snapshot at timestamp | `sqlite.kv.table.getSnapshot` | `hoody kv table snapshots get --db <db> --table kv_store --timestamp 1750000000 --limit 100` |
| `hoody kv ttl clear` |  | write | Remove a key's time to live so it never expires | `sqlite.kv.clearTtl` | `hoody kv ttl clear session:abc --db /hoody/databases/app.db --table kv_store --history` |
| `hoody kv ttl set` |  | write | Set a key's time to live | `sqlite.kv.setTtl` | `hoody kv ttl set session:abc --db /hoody/databases/app.db --table kv_store --ttl 3600 --history` |

## `hoody mail` — 93 commands

Hoody Email: mailboxes, addresses, messages, sending, webhooks, forwarding and more

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody mail account activate` |  | action | Turn on Hoody Email for the account | `api.mail.account.activate` | `hoody mail account activate --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail account get` |  | read | Get the mail account | `api.mail.account.get` | `hoody mail account get` |
| `hoody mail account update` |  | write | Change account mail settings | `api.mail.account.update` | `hoody mail account update --default-mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail addresses check` |  | read | Check whether an address is available | `api.mail.addresses.check` | `hoody mail addresses check --local-part <local_part> --domain-kind base --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail addresses create` |  | write | Add an alias or a throwaway address | `api.mail.addresses.create` | `hoody mail addresses create --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --kind alias --local-part <local_part> --domain-kind base --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail addresses delete` |  | destructive | Delete an address for good (it is never issued again) | `api.mail.addresses.delete` | `hoody mail addresses delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail addresses list` |  | read | List addresses | `api.mail.addresses.list` | `hoody mail addresses list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --kind primary` |
| `hoody mail addresses update` |  | write | Change an address | `api.mail.addresses.update` | `hoody mail addresses update 64f1a2b3c4d5e6f7a8b9c0d1 --note <note>` |
| `hoody mail aifilter get` |  | read | Read the AI filter of a mailbox | `api.mail.aiFilter.get` | `hoody mail aifilter get --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail aifilter set` |  | write | Set the AI filter of a mailbox; for each direction switched on, its mail is read by an AI and paid from the owner's AI credit. Both directions use the same model | `api.mail.aiFilter.set` | `hoody mail aifilter set --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --enabled-in --model <model-id>` |
| `hoody mail aifilter test` |  | action | Try the AI filter on one message (uses AI credit) | `api.mail.aiFilter.test` | `hoody mail aifilter test --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id 1` |
| `hoody mail autoreply disable` |  | write | Turn the auto-reply off | `api.mail.autoReply.disable` | `hoody mail autoreply disable --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail autoreply get` |  | read | Read the auto-reply of a mailbox | `api.mail.autoReply.get` | `hoody mail autoreply get --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail autoreply set` |  | write | Set the auto-reply of a mailbox | `api.mail.autoReply.set` | `hoody mail autoreply set --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --enabled --subject <subject> --body-text <body_text> --starts-at <start-iso-time> --ends-at <end-iso-time>` |
| `hoody mail codes latest get` |  | read | Wait for the latest sign-in code or link | `api.mail.codes.getLatest` | `hoody mail codes latest get --since <unix-seconds-before-the-sign-up> --wait-seconds 10 --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail domains add` |  | write | Add your own email domain | `api.mail.domains.add` | `hoody mail domains add --name example.com` |
| `hoody mail domains check` |  | action | Check the DNS records of a domain now | `api.mail.domains.check` | `hoody mail domains check 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail domains get` |  | read | Get one of your email domains | `api.mail.domains.get` | `hoody mail domains get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail domains list` |  | read | List your own email domains | `api.mail.domains.list` | `hoody mail domains list` |
| `hoody mail domains offered list` |  | read | Email domains offered to the account | `api.mail.domains.listOffered` | `hoody mail domains offered list` |
| `hoody mail domains remove` |  | destructive | Remove a domain; its email addresses are gone for good, also if you add it again | `api.mail.domains.remove` | `hoody mail domains remove 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail domains update` |  | write | Change a domain (catch-all, realms) | `api.mail.domains.update` | `hoody mail domains update 64f1a2b3c4d5e6f7a8b9c0d1 --catch-all-enabled --catch-all-mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail exports create` |  | write | Export a mailbox (mbox) | `api.mail.exports.create` | `hoody mail exports create --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail exports delete` |  | destructive | Cancel or remove an export | `api.mail.exports.delete` | `hoody mail exports delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail exports download` |  | read | Download an export | `api.mail.exports.download` | `hoody mail exports download 64f1a2b3c4d5e6f7a8b9c0d1 --out-file <new-file>` |
| `hoody mail exports get` |  | read | Read an export | `api.mail.exports.get` | `hoody mail exports get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail exports list` |  | read | List exports of a mailbox | `api.mail.exports.list` | `hoody mail exports list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding destinations add` |  | write | Add a forwarding address (a confirmation is sent to it) | `api.mail.forwarding.destinations.add` | `hoody mail forwarding destinations add --address <address>` |
| `hoody mail forwarding destinations confirmation resend` |  | action | Send the confirmation again | `api.mail.forwarding.destinations.resendConfirmation` | `hoody mail forwarding destinations confirmation resend 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding destinations list` |  | read | List forwarding addresses | `api.mail.forwarding.destinations.list` | `hoody mail forwarding destinations list` |
| `hoody mail forwarding destinations remove` |  | destructive | Remove a forwarding address | `api.mail.forwarding.destinations.remove` | `hoody mail forwarding destinations remove 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail forwarding destinations resume` |  | action | Resume a paused forwarding address | `api.mail.forwarding.destinations.resume` | `hoody mail forwarding destinations resume 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding rules create` |  | write | Create a forwarding rule | `api.mail.forwarding.rules.create` | `hoody mail forwarding rules create --source-kind mailbox --source-id 64f1a2b3c4d5e6f7a8b9c0d1 --destination-ids <destination_ids> --mode keep_copy --filter passed_checks` |
| `hoody mail forwarding rules delete` |  | destructive | Delete a forwarding rule | `api.mail.forwarding.rules.delete` | `hoody mail forwarding rules delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail forwarding rules list` |  | read | List forwarding rules | `api.mail.forwarding.rules.list` | `hoody mail forwarding rules list --source-kind mailbox --source-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail forwarding rules update` |  | write | Change a forwarding rule | `api.mail.forwarding.rules.update` | `hoody mail forwarding rules update 64f1a2b3c4d5e6f7a8b9c0d1 --mode keep_copy` |
| `hoody mail hooks create` |  | write | Create a mail webhook (the secret is shown once) | `api.mail.hooks.create` | `hoody mail hooks create --kind incoming --target-kind external --url https://example.com --mailbox-ids <mailbox-ids> --timeout-ms 5000 --with-secret` |
| `hoody mail hooks delete` |  | destructive | Delete a mail webhook | `api.mail.hooks.delete` | `hoody mail hooks delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail hooks deliveries list` |  | read | List webhook deliveries (no bodies) | `api.mail.hooks.listDeliveries` | `hoody mail hooks deliveries list 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail hooks get` |  | read | Read a mail webhook | `api.mail.hooks.get` | `hoody mail hooks get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail hooks list` |  | read | List mail webhooks | `api.mail.hooks.list` | `hoody mail hooks list` |
| `hoody mail hooks secret rotate` |  | action | Rotate a webhook secret (the old one stays valid 24 h) | `api.mail.hooks.rotateSecret` | `hoody mail hooks secret rotate 64f1a2b3c4d5e6f7a8b9c0d1 --with-secret -y` |
| `hoody mail hooks test` |  | action | Send a test delivery to a webhook | `api.mail.hooks.test` | `hoody mail hooks test 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail hooks update` |  | write | Change a mail webhook | `api.mail.hooks.update` | `hoody mail hooks update 64f1a2b3c4d5e6f7a8b9c0d1 --timeout-ms 5000` |
| `hoody mail mailboxes checkfrom` |  | read | Check whether this mailbox can send from a name | `api.mail.mailboxes.checkFrom` | `hoody mail mailboxes checkfrom 64f1a2b3c4d5e6f7a8b9c0d1 --local-part <local_part> --domain-kind subdomain` |
| `hoody mail mailboxes create` |  | write | Create a mailbox | `api.mail.mailboxes.create` | `hoody mail mailboxes create --local-part <local_part> --domain-kind base --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail mailboxes delete` |  | destructive | Delete a mailbox (restorable for 7 days) | `api.mail.mailboxes.delete` | `hoody mail mailboxes delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail mailboxes get` |  | read | Get a mailbox | `api.mail.mailboxes.get` | `hoody mail mailboxes get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail mailboxes list` |  | read | List mailboxes you own or that are shared with you | `api.mail.mailboxes.list` | `hoody mail mailboxes list` |
| `hoody mail mailboxes restore` |  | action | Restore a deleted mailbox | `api.mail.mailboxes.restore` | `hoody mail mailboxes restore 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail mailboxes update` |  | write | Change a mailbox | `api.mail.mailboxes.update` | `hoody mail mailboxes update 64f1a2b3c4d5e6f7a8b9c0d1 --display-name <display-name>` |
| `hoody mail messages attachments download` |  | read | Download an attachment | `api.mail.messages.attachments.download` | `hoody mail messages attachments download --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --attachment-id <aid> --out-file <new-file>` |
| `hoody mail messages batch update` |  | write | Change many messages | `api.mail.messages.updateMany` | `hoody mail messages batch update --action read --items mailbox_id=64f1a2b3c4d5e6f7a8b9c0d1,message_id=1` |
| `hoody mail messages delete` |  | destructive | Move a message to Trash, or delete it forever from Trash | `api.mail.messages.delete` | `hoody mail messages delete --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> -y` |
| `hoody mail messages download` |  | read | Download a message (.eml) | `api.mail.messages.download` | `hoody mail messages download --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --out-file <new-file>` |
| `hoody mail messages forward` |  | action | Forward a message once (original attached) | `api.mail.messages.forward` | `hoody mail messages forward --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --idempotency-key <idempotency_key> --to user@example.com -y` |
| `hoody mail messages get` |  | read | Read a message | `api.mail.messages.get` | `hoody mail messages get --include headers --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --with-body` |
| `hoody mail messages list` |  | read | List messages | `api.mail.messages.list` | `hoody mail messages list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --folder inbox` |
| `hoody mail messages reply` |  | action | Reply to a message | `api.mail.messages.reply` | `hoody mail messages reply --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --idempotency-key <idempotency_key> --text Hello -y` |
| `hoody mail messages report` |  | action | Report a message | `api.mail.messages.report` | `hoody mail messages report --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --kind spam` |
| `hoody mail messages restore` |  | action | Restore a message from Trash | `api.mail.messages.restore` | `hoody mail messages restore --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid>` |
| `hoody mail messages update` |  | write | Mark, flag or move a message | `api.mail.messages.update` | `hoody mail messages update --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --read --flagged` |
| `hoody mail messages viewlink create` |  | action | Get a one-time link that shows the message safely | `api.mail.messages.createViewLink` | `hoody mail messages viewlink create --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --message-id <mid> --images none --with-link` |
| `hoody mail optouts add` |  | write | Stop sending to a recipient from this mailbox | `api.mail.optouts.add` | `hoody mail optouts add --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --address <address>` |
| `hoody mail optouts check` |  | read | Check whether a recipient opted out | `api.mail.optouts.check` | `hoody mail optouts check --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --address <address>` |
| `hoody mail optouts list` |  | read | List recipients who opted out of this mailbox | `api.mail.optouts.list` | `hoody mail optouts list --limit 10 --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail optouts remove` |  | destructive | Remove an opt-out you added | `api.mail.optouts.remove` | `hoody mail optouts remove --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --optout-id <oid> -y` |
| `hoody mail pgpkeys add` |  | write | Add a public PGP key to an address | `api.mail.pgpKeys.add` | `hoody mail pgpkeys add --address-id 64f1a2b3c4d5e6f7a8b9c0d1 --armored <armored>` |
| `hoody mail pgpkeys list` |  | read | List public PGP keys of a mailbox | `api.mail.pgpKeys.list` | `hoody mail pgpkeys list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail pgpkeys remove` |  | destructive | Remove a public PGP key | `api.mail.pgpKeys.remove` | `hoody mail pgpkeys remove 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail pgpkeys update` |  | write | Publish or unpublish a key through WKD | `api.mail.pgpKeys.update` | `hoody mail pgpkeys update 64f1a2b3c4d5e6f7a8b9c0d1 --wkd-published` |
| `hoody mail plans list` |  | read | Email limits of each plan (mailboxes, addresses, custom domains, sending, storage, how long mail is kept) and which kind of purchase gets which plan | `api.mail.plans.list` | `hoody mail plans list` |
| `hoody mail requests get` |  | read | Look up the result of an earlier create by its Idempotency-Key | `api.mail.requests.get` | `hoody mail requests get --route <route> --key <key>` |
| `hoody mail send` |  | action | Send a message | `api.mail.send` | `hoody mail send --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --idempotency-key <idempotency_key> --to user@example.com --subject <subject> --text Hello -y` |
| `hoody mail senderrules add` |  | write | Add a sender block or allow rule | `api.mail.senderRules.add` | `hoody mail senderrules add --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --list block --match address --value spam@example.com` |
| `hoody mail senderrules list` |  | read | List sender block and allow rules | `api.mail.senderRules.list` | `hoody mail senderrules list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --list block` |
| `hoody mail senderrules remove` |  | destructive | Remove a sender rule | `api.mail.senderRules.remove` | `hoody mail senderrules remove 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail sends cancel` |  | action | Cancel a queued or deferred send | `api.mail.sends.cancel` | `hoody mail sends cancel 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail sends get` |  | read | Read a send and each recipient’s delivery status | `api.mail.sends.get` | `hoody mail sends get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail sends keys get` |  | read | Find a send by its Idempotency-Key | `api.mail.sends.getByKey` | `hoody mail sends keys get --key <key> --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail sends list` |  | read | List sent messages and their delivery state | `api.mail.sends.list` | `hoody mail sends list` |
| `hoody mail subdomain check` |  | read | Check whether a subdomain is available | `api.mail.subdomain.check` | `hoody mail subdomain check --label my-label --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail subdomain delete` |  | destructive | Delete the account subdomain, with its aliases and throwaway addresses, for good | `api.mail.subdomain.delete` | `hoody mail subdomain delete -y` |
| `hoody mail subdomain set` |  | write | Claim or rename the account subdomain. Renaming deletes the aliases and throwaway addresses on the old name for good | `api.mail.subdomain.set` | `hoody mail subdomain set --label my-label --platform-domain-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail summary get` |  | read | Unread counts and mail state for the Hub | `api.mail.getSummary` | `hoody mail summary get` |
| `hoody mail tags list` |  | read | List the plus-addressing tags of a mailbox | `api.mail.tags.list` | `hoody mail tags list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --limit 200` |
| `hoody mail threads get` |  | read | Read a conversation | `api.mail.threads.get` | `hoody mail threads get --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --thread-id <tid> --with-body` |
| `hoody mail threads list` |  | read | List conversations | `api.mail.threads.list` | `hoody mail threads list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --folder inbox` |
| `hoody mail trash clear` |  | destructive | Empty Trash: delete every message in it for good | `api.mail.trash.clear` | `hoody mail trash clear --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail uploads create` |  | write | Stage an attachment for sending | `api.mail.uploads.create` | `hoody mail uploads create --filename <filename> --content-type application/octet-stream --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --input ./local-file` |
| `hoody mail uploads delete` |  | destructive | Remove a staged attachment | `api.mail.uploads.delete` | `hoody mail uploads delete --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1 --upload-id 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody mail uploads list` |  | read | List the attachments staged on a mailbox | `api.mail.uploads.list` | `hoody mail uploads list --mailbox-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody mail usage get` |  | read | Mail limits and usage | `api.mail.getUsage` | `hoody mail usage get` |

## `hoody meta` — 4 commands

API metadata and signing keys

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody meta config get` |  | read | Get the Hoody public configuration map |  | `hoody meta config get` |
| `hoody meta config values get` |  | read | Get one public configuration value |  | `hoody meta config values get <key>` |
| `hoody meta publickey get` |  | read | Get Hoody API Signing Public Key | `api.meta.getPublicKey` | `hoody meta publickey get` |
| `hoody meta social stats` |  | read | Show public Hoody social channel counters |  | `hoody meta social stats` |

## `hoody network` — 5 commands

Computer network configuration

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody network delete` |  | destructive | Remove computer network configuration | `api.network.delete` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network delete -y` |
| `hoody network get` |  | read | Get computer network configuration | `api.network.get` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network get` |
| `hoody network start` |  | action | Start computer network proxy/blocking | `api.network.start` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network start` |
| `hoody network stop` |  | action | Stop computer network proxy/blocking | `api.network.stop` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 network stop -y` |
| `hoody network update` |  | write | Send a computer's outgoing traffic through a proxy, or block it, at once. A proxy that does not answer cuts it off. `hoody network stop` ends it: traffic goes out directly, an earlier proxy or block does not come back | `api.network.update` | `hoody network update --type socks5 --proxy-url socks5://proxy.example.com:1080 --region eu-west-1` |

## `hoody notes` — 77 commands

Hoody Notes — notebooks, nodes, documents, comments, versions, and databases

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody notes append` |  | write | Add Markdown at the end of a page | `client.notes.pages.append` | `hoody notes append "Work/Roadmap" --file notes.md` |
| `hoody notes delete` |  | destructive | Move a page, folder, database, database entry or file to the trash, with everything in it | `client.notes.nodes.delete` | `hoody notes delete "Work/Draft"` |
| `hoody notes edit` |  | write | Change words or block settings on a page. Wait up to 30 seconds while somebody is typing or an answer is lost | `client.notes.pages.edit` | `hoody notes edit "Work/Roadmap" --find Monday --replace Tuesday` |
| `hoody notes links` |  | read | List the pages that link to a page, or what the page links to | `client.notes.nodes.listLinks` | `hoody notes links "Work/Roadmap" --direction out` |
| `hoody notes move` |  | write | Move a page, folder, database or file into another place, with everything in it | `client.notes.pages.move` | `hoody notes move "Inbox/Roadmap" --to "Work/Plans"` |
| `hoody notes open` |  | action | Open the Notes kit in your browser |  | `hoody notes open` |
| `hoody notes read` |  | read | Print a page as Markdown. With --edit it can be changed and sent back with `notes write` | `client.notes.pages.read` | `hoody notes read "Work/Roadmap" --edit > roadmap.md` |
| `hoody notes trash delete` |  | destructive | Delete something in the trash for good. It asks first; a script needs --yes, only after the person agreed | `client.notes.trash.delete` | `hoody notes trash delete "Work/Draft"` |
| `hoody notes trash empty` |  | destructive | Delete for good what you may erase in a notebook's trash; after an error some may be gone. A script needs --yes, only after the person agreed | `client.notes.trash.empty` | `hoody notes trash empty --notebook-id <id>` |
| `hoody notes trash restore` |  | write | Bring something back from the trash, to where it was or to another place | `client.notes.trash.restore` | `hoody notes trash restore "Work/Draft"` |
| `hoody notes tree` |  | read | Show what is where in the notebook: sections, pages, folders, databases, files and channels | `client.notes.nodes.getTree` | `hoody notes tree "Work" --depth 2` |
| `hoody notes undo` |  | write | Take back the latest edit. Give --edit-id to undo an undo | `client.notes.pages.undo` | `hoody notes undo "Work/Roadmap"` |
| `hoody notes write` |  | write | Set the whole text of a page from Markdown, or create it. To change text it needs the version you read (`hoody notes read --edit`, --if-match); --replace overwrites whatever is there | `client.notes.pages.write` | `hoody notes write "Work/Roadmap" --file roadmap.md` |
| `hoody notes avatars download` |  | read | Download an avatar image by id | `notes.avatars.download` | `hoody notes avatars download --avatar-id abc-123 --out-file <out-file>` |
| `hoody notes avatars upload` |  | write | Upload an avatar image and get its id (JPEG, PNG or WebP; scaled down to fit within 500x500, keeping its aspect ratio and never enlarged) | `notes.avatars.upload` | `hoody notes avatars upload --input ./local-file` |
| `hoody notes collaborators add` |  | write | Add a collaborator to a node | `notes.collaborators.add` | `hoody notes collaborators add --notebook-id abc-123 --node-id abc-123 --collaborator-id abc-123 --role viewer` |
| `hoody notes collaborators list` |  | read | List collaborators on a node | `notes.collaborators.list` | `hoody notes collaborators list --notebook-id abc-123 --node-id abc-123` |
| `hoody notes collaborators remove` |  | destructive | Remove a collaborator from a node | `notes.collaborators.remove` | `hoody notes collaborators remove --notebook-id abc-123 --node-id abc-123 --collaborator-id abc-123` |
| `hoody notes collaborators role set` |  | write | Update a collaborator's role on a node | `notes.collaborators.setRole` | `hoody notes collaborators role set --notebook-id abc-123 --node-id abc-123 --collaborator-id abc-123 --role viewer` |
| `hoody notes comments anchors list` |  | read | List comment anchors (the inline document positions threads are pinned to) | `notes.comments.listAnchors` | `hoody notes comments anchors list --limit 500 --offset 0 --notebook-id abc-123 --node-id abc-123` |
| `hoody notes comments anchors set` |  | write | Move a comment thread to a new anchor in the document. Re-anchoring is off by default and then answers 409 | `notes.comments.setAnchor` | `hoody notes comments anchors set --notebook-id abc-123 --node-id abc-123 --comment-id abc-123 --anchor-type document --expected-version 10` |
| `hoody notes comments create` |  | write | Create a new comment (optionally anchored to a document location) | `notes.comments.create` | `hoody notes comments create --notebook-id abc-123 --node-id abc-123 --content Hello` |
| `hoody notes comments delete` |  | destructive | Delete a comment | `notes.comments.delete` | `hoody notes comments delete --expected-version 10 --notebook-id abc-123 --node-id abc-123 --comment-id abc-123` |
| `hoody notes comments list` |  | read | List comments on a node | `notes.comments.list` | `hoody notes comments list --limit 100 --offset 0 --notebook-id abc-123 --node-id abc-123` |
| `hoody notes comments resolve` |  | action | Mark a comment thread resolved | `notes.comments.resolve` | `hoody notes comments resolve --notebook-id abc-123 --node-id abc-123 --comment-id abc-123 --expected-version 10` |
| `hoody notes comments update` |  | write | Edit a comment's body | `notes.comments.update` | `hoody notes comments update --notebook-id abc-123 --node-id abc-123 --comment-id abc-123 --content Hello --expected-version 10` |
| `hoody notes document append` |  | write | Append blocks to the end of a node's document (creates the document if absent) | `notes.document.append` | `hoody notes document append --notebook-id abc-123 --node-id abc-123 --text Hello` |
| `hoody notes document blocks export` |  | read | Render a drawing block from a node's document as SVG | `notes.document.exportBlock` | `hoody notes document blocks export --scale 10 --notebook-id abc-123 --node-id abc-123 --block-id abc-123` |
| `hoody notes document edit` |  | write | Change words or block settings on a page by ID in one request. `hoody notes edit` also takes a path and waits while somebody is typing | `notes.document.edit` | `hoody notes document edit --notebook-id abc-123 --node-id abc-123 --label my-label --edits @edits.json` |
| `hoody notes document exporttickets create` |  | action | Mint a ticket for an HTML export of a node's document, valid for three uses within two minutes | `notes.document.createExportTicket` | `hoody notes document exporttickets create --notebook-id abc-123 --node-id abc-123 --include-comments none --include-background` |
| `hoody notes document get` |  | read | Get document content for a node (rich-text body) | `notes.document.get` | `hoody notes document get --lines 1-100 --format json --notebook-id abc-123 --node-id abc-123` |
| `hoody notes document repair` |  | write | Repair a page whose blocks do not fit together. --dry-run only says what is wrong | `notes.document.repair` | `hoody notes document repair --notebook-id abc-123 --node-id abc-123 --dry-run` |
| `hoody notes document set` |  | write | Create or replace a node's document content (full overwrite) | `notes.document.set` | `hoody notes document set --notebook-id abc-123 --node-id abc-123 --content @doc.json` |
| `hoody notes document undo` |  | write | Take back a page edit or undo the last undo by ID in one request. `hoody notes undo` also takes a path and waits while somebody is typing | `notes.document.undoEdit` | `hoody notes document undo --notebook-id abc-123 --node-id abc-123 --edit-id abc-123` |
| `hoody notes document update` |  | write | Merge changes into a node's document content | `notes.document.update` | `hoody notes document update --notebook-id abc-123 --node-id abc-123 --content @doc.json` |
| `hoody notes files download` |  | read | Download a file attachment by id | `notes.files.download` | `hoody notes files download --notebook-id abc-123 --file-id abc-123 --out-file <out-file>` |
| `hoody notes files list` |  | read | List file attachments in a notebook | `notes.files.list` | `hoody notes files list --limit 50 --offset 0 --notebook-id abc-123` |
| `hoody notes health` |  | read | Show Notes service health and runtime info | `notes.kit.getHealth` | `hoody notes health` |
| `hoody notes members invite` |  | write | Invite users to a notebook by username and assign their role | `notes.members.invite` | `hoody notes members invite --notebook-id abc-123 --users username=alice,role=guest` |
| `hoody notes members role set` |  | write | Update a user's role on a notebook (owner/admin/collaborator/guest/none) | `notes.members.setRole` | `hoody notes members role set --notebook-id abc-123 --user-id abc-123 --role guest` |
| `hoody notes nodes children list` |  | read | List immediate child nodes of a node | `notes.nodes.listChildren` | `hoody notes nodes children list --limit 50 --offset 0 --notebook-id abc-123 --node-id abc-123` |
| `hoody notes nodes create` |  | write | Create a node inside a notebook (type: page/folder/database/etc.) | `notes.nodes.create` | `hoody notes nodes create --notebook-id abc-123 --type page --parent-id abc-123 --attributes name=Runbook` |
| `hoody notes nodes delete` |  | destructive | Delete a node and all in it: a page, folder, database, record or finished file to the trash, any other (a section with its pages) for good. A script gets no question | `notes.nodes.delete` | `hoody notes nodes delete --notebook-id abc-123 --node-id abc-123` |
| `hoody notes nodes get` |  | read | Get a node by id | `notes.nodes.get` | `hoody notes nodes get --notebook-id abc-123 --node-id abc-123` |
| `hoody notes nodes links list` |  | read | List the links to a node, or from a page, by node id. `hoody notes links` does the same by path | `notes.nodes.listLinks` | `hoody notes nodes links list --direction in --limit 20 --notebook-id abc-123 --node-id abc-123` |
| `hoody notes nodes list` |  | read | List nodes in a notebook (pages, folders, databases) | `notes.nodes.list` | `hoody notes nodes list --limit 50 --offset 0 --notebook-id abc-123` |
| `hoody notes nodes markopened` |  | action | Record that the current user has opened a node | `notes.nodes.markOpened` | `hoody notes nodes markopened --notebook-id abc-123 --node-id abc-123` |
| `hoody notes nodes markseen` |  | action | Record that the current user has seen a node | `notes.nodes.markSeen` | `hoody notes nodes markseen --notebook-id abc-123 --node-id abc-123` |
| `hoody notes nodes resolve` |  | read | Resolve a page-style node by its URL alias (slug) | `notes.nodes.resolve` | `hoody notes nodes resolve --notebook-id abc-123 --alias my-resource` |
| `hoody notes nodes update` |  | write | Update a node (rename, change attributes). An attribute the node type does not know is dropped without an error | `notes.nodes.update` | `hoody notes nodes update --notebook-id abc-123 --node-id abc-123 --attributes name=Runbook` |
| `hoody notes notebooks create` |  | write | Create a new notebook | `notes.notebooks.create` | `hoody notes notebooks create --name my-resource --description 'My description' --avatar 019d3a7c5e2b4f81a0c3d716` |
| `hoody notes notebooks delete` |  | destructive | Delete a notebook (irreversible — deletes all nodes/documents/comments inside) | `notes.notebooks.delete` | `hoody notes notebooks delete --notebook-id abc-123` |
| `hoody notes notebooks export` |  | read | Download a ZIP of a notebook, section, folder, page or database as Markdown or HTML | `notes.notebooks.export` | `hoody notes notebooks export --node-id 64f1a2b3c4d5e6f7a8b9c0d1 --format md --notebook-id abc-123 --out-file <out-file>` |
| `hoody notes notebooks get` |  | read | Get notebook details | `notes.notebooks.get` | `hoody notes notebooks get --notebook-id abc-123` |
| `hoody notes notebooks list` |  | read | List notebooks the current user has access to | `notes.notebooks.list` | `hoody notes notebooks list` |
| `hoody notes notebooks update` |  | write | Update notebook settings (name, description, avatar) | `notes.notebooks.update` | `hoody notes notebooks update --notebook-id abc-123 --name my-resource --description 'My description' --avatar 019d3a7c5e2b4f81a0c3d716` |
| `hoody notes reactions add` |  | write | Add an emoji reaction to a message node (other node types refuse reactions) | `notes.reactions.add` | `hoody notes reactions add --notebook-id abc-123 --node-id abc-123 --reaction '👍'` |
| `hoody notes reactions list` |  | read | List reactions on a node | `notes.reactions.list` | `hoody notes reactions list --notebook-id abc-123 --node-id abc-123` |
| `hoody notes reactions remove` |  | destructive | Remove an emoji reaction from a node | `notes.reactions.remove` | `hoody notes reactions remove --notebook-id abc-123 --node-id abc-123 --reaction <reaction>` |
| `hoody notes recent` |  | read | List the pages changed last | `notes.nodes.listRecent` | `hoody notes recent --limit 10 --since 2026-01-01T00:00:00Z --notebook-id abc-123` |
| `hoody notes records create` |  | write | Create a new record in a database node | `notes.records.create` | `hoody notes records create --notebook-id abc-123 --database-id abc-123 --name Untitled --avatar 019d3a7c5e2b4f81a0c3d716` |
| `hoody notes records delete` |  | destructive | Delete a database record | `notes.records.delete` | `hoody notes records delete --notebook-id abc-123 --database-id abc-123 --record-id abc-123` |
| `hoody notes records get` |  | read | Get a database record by id | `notes.records.get` | `hoody notes records get --notebook-id abc-123 --database-id abc-123 --record-id abc-123` |
| `hoody notes records list` |  | read | List records in a database node | `notes.records.list` | `hoody notes records list --filters @filters.json --sorts @sorts.json --notebook-id abc-123 --database-id abc-123` |
| `hoody notes records search` |  | read | Search records in a database node | `notes.records.search` | `hoody notes records search --query Roadmap --notebook-id abc-123 --database-id abc-123` |
| `hoody notes records update` |  | write | Update a database record's fields | `notes.records.update` | `hoody notes records update --notebook-id abc-123 --database-id abc-123 --record-id abc-123 --fields 'priority={"type":"number","value":3}'` |
| `hoody notes search` |  | read | Find pages, database entries and comments by their text, and everything else by its name | `notes.nodes.search` | `hoody notes search <q> --type page --limit 20 --notebook-id abc-123` |
| `hoody notes trash list` |  | read | List what is in the trash, the last deleted first | `notes.trash.list` | `hoody notes trash list --limit 50 --notebook-id abc-123` |
| `hoody notes versions create` |  | write | Create a new document version snapshot (point-in-time backup) | `notes.versions.create` | `hoody notes versions create --notebook-id abc-123 --node-id abc-123` |
| `hoody notes versions delete` |  | destructive | Delete a document version snapshot | `notes.versions.delete` | `hoody notes versions delete --notebook-id abc-123 --node-id abc-123 --version-id abc-123 -y` |
| `hoody notes versions get` |  | read | Get a specific document version's content | `notes.versions.get` | `hoody notes versions get --notebook-id abc-123 --node-id abc-123 --version-id abc-123` |
| `hoody notes versions list` |  | read | List document version snapshots for a node | `notes.versions.list` | `hoody notes versions list --limit 20 --offset 0 --notebook-id abc-123 --node-id abc-123` |
| `hoody notes versions restore` |  | action | Restore a document to a previous version (replaces current content) | `notes.versions.restore` | `hoody notes versions restore --notebook-id abc-123 --node-id abc-123 --version-id abc-123` |
| `hoody notes views get` |  | read | Show one open Notes tab: its page and what is selected there. --include text adds the selected text | `notes.views.get` | `hoody notes views get --include text --wait-ms 0 --notebook-id abc-123 --view-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody notes views list` |  | read | List the open Notes tabs, the last used first, with the page and the selection of each | `notes.views.list` | `hoody notes views list --label my-label --notebook-id abc-123` |
| `hoody notes views show` |  | action | Ask an open Notes tab to show a page, and to scroll to a block of it. It waits while somebody types there, and gives up after 10 seconds | `notes.views.show` | `hoody notes views show --notebook-id abc-123 --view-id 64f1a2b3c4d5e6f7a8b9c0d1 --node-id abc-123` |
| `hoody notes whoami` |  | read | Get current Notes identity (user id, username, role, default notebook id) | `notes.whoami` | `hoody notes whoami` |

## `hoody notifications` — 13 commands

Notifications

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody notifications open` |  | action | Open the Notifications kit service in your browser |  | `hoody notifications open` |
| `hoody notifications dismiss` |  | write | Dismiss notifications | `notifications.dismiss` | `hoody notifications dismiss --display-id 1 --notification-ids 10` |
| `hoody notifications health` |  | read | Service health check | `notifications.kit.getHealth` | `hoody notifications health` |
| `hoody notifications icons get` |  | read | Get notification icon | `notifications.icons.get` | `hoody notifications icons get 6_10_1749024932903.png --if-none-match 'W/"1a2b-5f3c"' --out-file <out-file>` |
| `hoody notifications list` |  | read | Get notifications for specified display(s) | `notifications.list` | `hoody notifications list 1 --limit 100 --since 1672531200000` |
| `hoody notifications metrics` |  | read | Prometheus-compatible metrics endpoint | `notifications.kit.getMetrics` | `hoody notifications metrics` |
| `hoody notifications push publickey get` |  | read | Show the push public key (VAPID) a page subscribes with | `notifications.push.getPublicKey` | `hoody notifications push publickey get` |
| `hoody notifications push subscriptions delete` |  | destructive | Stop push alerts to one subscribed device | `notifications.push.subscriptions.delete` | `hoody notifications push subscriptions delete q3F0b2tVc2VyQWdlbnQxMg -y` |
| `hoody notifications push subscriptions list` |  | read | List the devices subscribed to push alerts | `notifications.push.subscriptions.list` | `hoody notifications push subscriptions list` |
| `hoody notifications push test` |  | action | Send a test push alert to one subscribed device, or to all | `notifications.push.test` | `hoody notifications push test --subscription-id q3F0b2tVc2VyQWdlbnQxMg` |
| `hoody notifications restore` |  | destructive | Show dismissed notifications again: those of one display, or without --display-id every dismissed one | `notifications.restore` | `hoody notifications restore --display-id 1` |
| `hoody notifications send` |  | write | Trigger a new desktop notification | `notifications.send` | `hoody notifications send --body 'This is a test message from the API.' --category test-api --display-id 1 --summary 'Test Notification'` |
| `hoody notifications stream` |  | read | Follow new notifications as they arrive (Server-Sent Events) | `notifications.stream` | `hoody notifications stream` |

## `hoody pools` — 11 commands

Pool management and invitations

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody pools create` |  | write | Create pool | `api.pools.create` | `hoody pools create --name my-resource --description 'My description' --settings key=hello` |
| `hoody pools delete` |  | destructive | Delete pool | `api.pools.delete` | `hoody pools delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody pools get` |  | read | Get pool details | `api.pools.get` | `hoody pools get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools invitations accept` |  | action | Accept invitation | `api.pools.invitations.accept` | `hoody pools invitations accept 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools invitations list` |  | read | List pending invitations | `api.pools.invitations.list` | `hoody pools invitations list` |
| `hoody pools invitations reject` |  | action | Reject invitation | `api.pools.invitations.reject` | `hoody pools invitations reject 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody pools list` |  | read | List user pools | `api.pools.list` | `hoody pools list` |
| `hoody pools members invite` |  | write | Invite member | `api.pools.members.invite` | `hoody pools members invite 64f1a2b3c4d5e6f7a8b9c0d1 --username alice --role user` |
| `hoody pools members remove` |  | destructive | Remove member | `api.pools.members.remove` | `hoody pools members remove 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody pools members role set` |  | write | Update member role | `api.pools.members.setRole` | `hoody pools members role set 64f1a2b3c4d5e6f7a8b9c0d1 64f1a2b3c4d5e6f7a8b9c0d1 --role user` |
| `hoody pools update` |  | write | Update pool | `api.pools.update` | `hoody pools update 64f1a2b3c4d5e6f7a8b9c0d1 --name my-resource --description 'My description'` |

## `hoody projects` — 26 commands

Manage projects

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody projects computers list` |  | read | List the computers of a project, also of one that is shared with you | `api.computers.listByProject` | `hoody projects computers list <id> --page 1 --limit 50` |
| `hoody projects create` |  | write | Create a new project | `api.projects.create` | `hoody projects create --alias Production --color '#ff0000' --max-computers 10` |
| `hoody projects delete` |  | destructive | Delete a project. One that still has computers is refused, unless you add --delete-computers, which deletes them too | `api.projects.delete` | `hoody projects delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody projects get` |  | read | Get project by ID | `api.projects.get` | `hoody projects get 64f1a2b3c4d5e6f7a8b9c0d1 --include-permissions` |
| `hoody projects list` |  | read | List all projects | `api.projects.list` | `hoody projects list --page 1 --limit 10` |
| `hoody projects permissions add` |  | write | Grant project access | `api.projects.permissions.add` | `hoody projects permissions add --project 64f1a2b3c4d5e6f7a8b9c0d1 --user-id 64f1a2b3c4d5e6f7a8b9c0d1 --permission-level read` |
| `hoody projects permissions list` |  | read | List project permissions | `api.projects.permissions.list` | `hoody projects permissions list --page 1 --limit 10 --project 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects permissions remove` |  | destructive | Revoke project access | `api.projects.permissions.remove` | `hoody projects permissions remove 64f1a2b3c4d5e6f7a8b9c0d1 --project 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody projects permissions update` |  | write | Update project permission | `api.projects.permissions.update` | `hoody projects permissions update 64f1a2b3c4d5e6f7a8b9c0d1 --project 64f1a2b3c4d5e6f7a8b9c0d1 --permission-level read` |
| `hoody projects proxy default set` |  | write | Set who gets in where no rule of a project decides, for each of its computers without a default of its own: allow lets everyone in; deny shuts everyone out, the owner and you too, also from terminal, files and agent | `api.projects.proxy.setDefault` | `hoody projects proxy default set --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --default deny` |
| `hoody projects proxy disable` |  | write | Switch off all web addresses of a project's computers, except where a computer has its own on/off setting. The access rules stay | `api.projects.proxy.disable` | `hoody projects proxy disable --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy enable` |  | write | Switch the web addresses of a project's computers on again, except where a computer has its own on/off setting | `api.projects.proxy.enable` | `hoody projects proxy enable --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42` |
| `hoody projects proxy groups delete` |  | destructive | Remove a login group and its rules from a project. Under default `allow`, without the last password rule everybody with the address can get in | `api.projects.proxy.deleteGroup` | `hoody projects proxy groups delete <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 -y` |
| `hoody projects proxy groups ip set` |  | write | Set a group of a project by IP address. Under default `allow` it keeps nobody out by itself | `api.projects.proxy.setIpGroup` | `hoody projects proxy groups ip set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --range 192.0.2.0/24` |
| `hoody projects proxy groups jwt set` |  | write | Set a group of a project that signs in with a JWT. Under default `allow` it keeps nobody out by itself | `api.projects.proxy.setJwtGroup` | `hoody projects proxy groups jwt set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --secret '<32+ character key>' --algorithm HS256 --sources header:Authorization --claims key=hello --header-authoritative` |
| `hoody projects proxy groups password set` |  | write | Set password authentication group (project) | `api.projects.proxy.setPasswordGroup` | `hoody projects proxy groups password set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --auth-username alice --auth-password <password> --algorithm sha256 --salt <salt>` |
| `hoody projects proxy groups permissions clear` |  | destructive | Remove all rules of a project's group. Under default `allow`, without the last password rule everybody with the address can get in | `api.projects.proxy.clearGroupPermissions` | `hoody projects proxy groups permissions clear <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 -y` |
| `hoody projects proxy groups permissions delete` |  | destructive | Remove the rule of a project's group for one program. Under default `allow`, without its last password rule everybody with the address can get in | `api.projects.proxy.deleteGroupPermission` | `hoody projects proxy groups permissions delete <group_name> http --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 -y` |
| `hoody projects proxy groups permissions set` |  | write | Let a project's group into a program. A password group's rule for some `http` ports closes the others too, unless another group opens them | `api.projects.proxy.setGroupPermission` | `hoody projects proxy groups permissions set <group_name> http --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --access 8080` |
| `hoody projects proxy groups token set` |  | write | Set a group of a project that signs in with a token. Under default `allow` it keeps nobody out by itself | `api.projects.proxy.setTokenGroup` | `hoody projects proxy groups token set <group_name> --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --header X-Api-Key --value <token>` |
| `hoody projects proxy permissions delete` |  | destructive | Remove all access rules of a project, its on/off setting too: every computer in it opens to everyone with its address, unless the computer's own default is deny or its own addresses are off | `api.projects.proxy.deletePermissions` | `hoody projects proxy permissions delete --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 -y` |
| `hoody projects proxy permissions get` |  | read | Get project proxy permissions (the answer can hold keys: keep it private) | `api.projects.proxy.getPermissions` | `hoody projects proxy permissions get --project 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects proxy permissions set` |  | write | Replace all access rules of a project: rules you do not send are gone, and addresses that were switched off go on again unless you add --no-enable-proxy. With --default allow, everyone whom no rule stops gets in; with deny, or without --default, only those a rule lets in: the owner and you are shut out too, also from terminal, files and agent. A computer's own rules and settings go before the project's | `api.projects.proxy.setPermissions` | `hoody projects proxy permissions set --project 64f1a2b3c4d5e6f7a8b9c0d1 --if-match file:v42 --groups '<new-group>={"type":"jwt","algorithm":"HS256","secret":"<32+ character key>","sources":["header:Authorization"]}' --permissions '<new-group>={"http":[3000]}' --default deny` |
| `hoody projects proxy usage get` |  | read | Get proxied-usage documents for every computer in a project | `api.projects.proxy.getUsage` | `hoody projects proxy usage get --from <from> --to <to> --project 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody projects stats` |  | read | Get statistics for all computers in a project | `api.projects.getStats` | `hoody projects stats 507f1f77bcf86cd799439033` |
| `hoody projects update` |  | write | Update project | `api.projects.update` | `hoody projects update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |

## `hoody proxy` — 12 commands

Global proxy routing, aliases, and logs. For per-computer request hooks, permissions, and authentication groups, see `hoody computers proxy`.

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody proxy aliases create` |  | write | Create a new proxy alias | `api.proxy.aliases.create` | `hoody proxy aliases create --computer-id 64f1a2b3c4d5e6f7a8b9c0d1 --program http --port 3000` |
| `hoody proxy aliases customdomains check` |  | action | Check HTTPS of a custom domain again | `api.proxy.aliases.customDomains.check` | `hoody proxy aliases customdomains check 64f1a2b3c4d5e6f7a8b9c0d1 --domain example.com` |
| `hoody proxy aliases customdomains list` |  | read | List the HTTPS state of an alias's custom domains | `api.proxy.aliases.customDomains.list` | `hoody proxy aliases customdomains list 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases delete` |  | destructive | Delete proxy alias | `api.proxy.aliases.delete` | `hoody proxy aliases delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody proxy aliases disable` |  | write | Disable a proxy alias | `api.proxy.aliases.disable` | `hoody proxy aliases disable 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases enable` |  | write | Enable a proxy alias | `api.proxy.aliases.enable` | `hoody proxy aliases enable 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases get` |  | read | Get proxy alias by ID | `api.proxy.aliases.get` | `hoody proxy aliases get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases list` |  | read | List proxy aliases | `api.proxy.aliases.list` | `hoody proxy aliases list --project-id 64f1a2b3c4d5e6f7a8b9c0d1 --computer-id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody proxy aliases update` |  | write | Update proxy alias | `api.proxy.aliases.update` | `hoody proxy aliases update 64f1a2b3c4d5e6f7a8b9c0d1 --target-path /docs` |
| `hoody proxy logs list` |  | read | Query centralized logs | `proxyLogs.list` | `hoody proxy logs list --limit 200 --path /api/v1/` |
| `hoody proxy logs stats` |  | read | Get log statistics | `proxyLogs.getStats` | `hoody proxy logs stats --path /api/v1/ --status 502` |
| `hoody proxy logs stream` |  | read | Live-tail logs over Server-Sent Events | `proxyLogs.stream` | `hoody proxy logs stream --kind request --source backend` |

## `hoody realms` — 1 command

Platform realms

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody realms list` |  | read | List your realm IDs | `api.realms.list` | `hoody realms list --include-usage` |

## `hoody referrals` — 5 commands

Referral program: your link, codes and Referral credit

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody referrals codes check` |  | read | Check whether a custom referral code follows the rules and is still free (reserves nothing) | `api.referrals.codes.check` | `hoody referrals codes check <code>` |
| `hoody referrals codes create` |  | write | Create a custom referral code (at most 3 at a time, 10 in total) | `api.referrals.codes.create` | `hoody referrals codes create my-code` |
| `hoody referrals codes release` |  | destructive | Release a custom referral code for good: its links stop working and it is never given out again | `api.referrals.codes.release` | `hoody referrals codes release <code> -y` |
| `hoody referrals get` |  | read | Show your referral program status: codes, links, level, banded counts and Referral credit | `api.referrals.get` | `hoody referrals get` |
| `hoody referrals join` |  | write | Join the referral program and get your first code (accounts that paid for a server plan) | `api.referrals.join` | `hoody referrals join -y` |

## `hoody run` — 30 commands

Application resolution across multiple package sources (Hoody Run)

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody run close` |  | destructive | Stop an app opened with `hoody run &lt;app&gt; --open` and close its terminal | `client.run.close` | `hoody run close 8001` |
| `hoody run open` |  | action | Open the Run kit results page for an app in your browser |  | `hoody run open --app APP` |
| `hoody run status` |  | read | Show whether an app opened with `hoody run &lt;app&gt; --open` is starting, running, ready or gone | `client.run.getStatus` | `hoody run status 8001` |
| `hoody run config get` |  | read | Show the stored configuration: sources, profiles and the active profile | `run.kit.getConfig` | `hoody run config get` |
| `hoody run health` |  | read | Check hoody-run service health | `run.kit.getHealth` | `hoody run health` |
| `hoody run jobs cancel` |  | action | Cancel a queued or running search job | `run.jobs.cancel` | `hoody run jobs cancel abc-123` |
| `hoody run jobs get` |  | read | Get the status of a job | `run.jobs.get` | `hoody run jobs get abc-123 --timeout-ms 0` |
| `hoody run jobs list` |  | read | List the background jobs the service still holds, newest first | `run.jobs.list` | `hoody run jobs list --kind search-resolve --status queued` |
| `hoody run jobs search start` |  | action | Start a background search job and return its handle | `run.jobs.startSearch` | `hoody run jobs search start --app firefox --os linux --kind gui` |
| `hoody run profiles create` |  | write | Create a profile | `run.profiles.create` | `hoody run profiles create --name demo-profile --description 'Default profile (inherits global sources)' --defaults-os linux` |
| `hoody run profiles delete` |  | destructive | Delete a profile | `run.profiles.delete` | `hoody run profiles delete demo-profile -y` |
| `hoody run profiles list` |  | read | List profiles | `run.profiles.list` | `hoody run profiles list` |
| `hoody run profiles update` |  | write | Update a profile | `run.profiles.update` | `hoody run profiles update demo-profile --description 'Default profile (inherits global sources)' --defaults-os linux` |
| `hoody run profiles use` |  | write | Make a profile the active one | `run.profiles.use` | `hoody run profiles use demo-profile` |
| `hoody run recipes create` |  | write | Save a launch recipe | `run.recipes.create` | `hoody run recipes create --name my-resource --description 'My description' --app firefox` |
| `hoody run recipes delete` |  | destructive | Delete a saved recipe | `run.recipes.delete` | `hoody run recipes delete my-resource -y` |
| `hoody run recipes get` |  | read | Show a saved recipe | `run.recipes.get` | `hoody run recipes get my-resource` |
| `hoody run recipes list` |  | read | List saved launch recipes | `run.recipes.list` | `hoody run recipes list` |
| `hoody run recipes resolve` |  | action | Resolve a saved recipe to a shell command | `run.recipes.resolve` | `hoody run recipes resolve my-resource` |
| `hoody run recipes search` |  | read | Search candidates using a saved recipe | `run.recipes.search` | `hoody run recipes search my-resource` |
| `hoody run recipes update` |  | write | Update a saved recipe | `run.recipes.update` | `hoody run recipes update my-resource --description 'My description' --app firefox` |
| `hoody run resolve` |  | action | Resolve an app to an exact shell command; Resolve an app by path to an exact shell command | `run.resolve` | `hoody run resolve --app firefox --os linux --kind gui` |
| `hoody run search` |  | read | Search candidates page by page with a cursor | `run.search` | `hoody run search --app firefox --os linux --kind gui` |
| `hoody run sources create` |  | write | Add a package source | `run.sources.create` | `hoody run sources create --source-id demo-nix --enabled --priority 100 --provider nix --source-type nix-pkgs --pin-url https://example.com --source-config flake=nixpkgs` |
| `hoody run sources delete` |  | destructive | Remove a package source | `run.sources.delete` | `hoody run sources delete abc-123 -y` |
| `hoody run sources diagnostics get` |  | read | Show runtime health for a source: last error, last search latency, last sync job | `run.sources.getDiagnostics` | `hoody run sources diagnostics get abc-123` |
| `hoody run sources list` |  | read | List configured package sources | `run.sources.list` | `hoody run sources list` |
| `hoody run sources sync` |  | action | Sync one source and return the job; Sync every source and return the job | `run.sources.sync`, `run.sources.syncAll` | `hoody run sources sync abc-123` |
| `hoody run sources update` |  | write | Update a package source | `run.sources.update` | `hoody run sources update abc-123 --priority 100` |
| `hoody run test` |  | read | Plan a run and show the command, missing requirements and effective policy | `run.test` | `hoody run test --app firefox --os linux --kind gui` |

## `hoody servers` — 31 commands

Server rental marketplace, rentals, and remote commands

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody servers autorenew disable` |  | destructive | Turn off auto-renew for a dedicated server rental | `api.servers.disableAutoRenew` | `hoody servers autorenew disable 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody servers autorenew enable` |  | write | Turn on auto-renew for a dedicated server rental | `api.servers.enableAutoRenew` | `hoody servers autorenew enable 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody servers commands list` |  | read | Get available commands | `api.servers.listCommands` | `hoody servers commands list 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers commands run` |  | action | Execute server command | `api.servers.runCommand` | `hoody servers commands run 64f1a2b3c4d5e6f7a8b9c0d1 --command-id 64f1a2b3c4d5e6f7a8b9c0d1 --parameters @parameters.json --wait` |
| `hoody servers extend` |  | write | Extend a rental and charge your wallet immediately | `api.servers.extend` | `hoody servers extend 64f1a2b3c4d5e6f7a8b9c0d1 --expected-rental-end <expected_rental_end> --additional-days 10 --max-charge-cents 9500 -y` |
| `hoody servers get` |  | read | Get server details | `api.servers.get` | `hoody servers get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers jobs get` |  | read | Show the status of a paid subserver operation | `api.servers.getJob` | `hoody servers jobs get <id>` |
| `hoody servers list` |  | read | List user servers | `api.servers.list` | `hoody servers list` |
| `hoody servers marketplace list` |  | read | Browse rental marketplace | `api.servers.listMarketplace` | `hoody servers marketplace list --country US --region us-east` |
| `hoody servers offers list` |  | read | List machines available to order | `api.servers.listOffers` | `hoody servers offers list` |
| `hoody servers offers reserve` |  | write | Reserve an offer and charge your wallet immediately | `api.servers.reserveOffer` | `hoody servers offers reserve <id> --days 10 --max-charge-cents 9500 --idempotency-key <idempotency_key> -y` |
| `hoody servers plans list` |  | read | List the paid subserver plans you can buy | `api.servers.plans.list` | `hoody servers plans list` |
| `hoody servers plans quote` |  | read | Quote the price of a paid subserver plan | `api.servers.plans.quote` | `hoody servers plans quote <plan-id> --region eu-west-1 --term-months 1` |
| `hoody servers plans regions list` |  | read | List the regions a paid subserver plan is sold in | `api.servers.plans.listRegions` | `hoody servers plans regions list <plan-id>` |
| `hoody servers reboot` |  | action | Stop your running computers cleanly, then restart the server; Restart the server now, without stopping its computers first | `api.servers.rebootGraceful`, `api.servers.rebootForced` | `hoody servers reboot 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody servers regions list` |  | read | Get available server regions | `api.servers.listRegions` | `hoody servers regions list` |
| `hoody servers rename` |  | write | Rename your server | `api.servers.rename` | `hoody servers rename 64f1a2b3c4d5e6f7a8b9c0d1 --display-name 'Denver Lab' --expected-version 102030405060708090a0b0c0` |
| `hoody servers rent` |  | write | Rent server | `api.servers.rent` | `hoody servers rent 64f1a2b3c4d5e6f7a8b9c0d1 --rental-days 10 --max-charge-cents 9500 -y` |
| `hoody servers reservations get` |  | read | Show one of your reservations | `api.servers.getReservation` | `hoody servers reservations get <id>` |
| `hoody servers reservations list` |  | read | List your reservations | `api.servers.listReservations` | `hoody servers reservations list --limit 50 --offset 0` |
| `hoody servers stats` |  | read | Live CPU, memory and disk usage of a rental | `api.servers.getStats` | `hoody servers stats 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody servers subscriptions autorenew disable` |  | destructive | Turn off auto-renew for a server subscription | `api.servers.subscriptions.disableAutoRenew` | `hoody servers subscriptions autorenew disable <id> -y` |
| `hoody servers subscriptions autorenew enable` |  | write | Turn on auto-renew for a server subscription | `api.servers.subscriptions.enableAutoRenew` | `hoody servers subscriptions autorenew enable <id> -y` |
| `hoody servers subscriptions billingterm set` |  | write | Choose the billing term the next renewal of a paid subserver bills (nothing is charged now) | `api.servers.subscriptions.setBillingTerm` | `hoody servers subscriptions billingterm set <id> --term-months 1 -y` |
| `hoody servers subscriptions buy` |  | write | Buy a paid subserver and charge your wallet immediately. It renews from your wallet by itself until you switch that off (servers subscriptions autorenew disable) | `api.servers.subscriptions.buy` | `hoody servers subscriptions buy --plan-id 64f1a2b3c4d5e6f7a8b9c0d1 --term-months 1 --idempotency-key <idempotency_key> --max-charge-cents 9500 -y` |
| `hoody servers subscriptions cancel` |  | destructive | Cancel a paid subserver subscription (no refund; held after the paid period) | `api.servers.subscriptions.cancel` | `hoody servers subscriptions cancel <id> -y` |
| `hoody servers subscriptions get` |  | read | Show one of your paid subserver subscriptions | `api.servers.subscriptions.get` | `hoody servers subscriptions get <id>` |
| `hoody servers subscriptions list` |  | read | List your paid subserver subscriptions | `api.servers.subscriptions.list` | `hoody servers subscriptions list --limit 50 --offset 0` |
| `hoody servers subscriptions pay` |  | write | Pay a held subscription and resume it (charges one billing term, one month by default) | `api.servers.subscriptions.pay` | `hoody servers subscriptions pay <id> --term-months 1 --idempotency-key <idempotency_key> --max-charge-cents 9500 -y` |
| `hoody servers subscriptions quote` |  | read | Quote an upgrade, a payment or a billing term switch of a subscription | `api.servers.subscriptions.quote` | `hoody servers subscriptions quote <id> --action upgrade --plan-id <plan-id>` |
| `hoody servers subscriptions upgrade` |  | write | Upgrade a paid subserver and charge the difference | `api.servers.subscriptions.upgrade` | `hoody servers subscriptions upgrade <id> --plan-id 64f1a2b3c4d5e6f7a8b9c0d1 --idempotency-key <idempotency_key> --max-charge-cents 9500 -y` |

## `hoody snapshots` — 5 commands

Computer snapshots

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody snapshots alias set` |  | write | Update snapshot alias | `api.snapshots.setAlias` | `hoody snapshots alias set my-resource --expected-created-at 2025-01-15T10:30:00.000Z --alias my-resource` |
| `hoody snapshots create` |  | write | Create computer snapshot | `api.snapshots.create` | `hoody snapshots create --alias my-resource` |
| `hoody snapshots delete` |  | destructive | Delete computer snapshot | `api.snapshots.delete` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 snapshots delete my-resource -y` |
| `hoody snapshots list` |  | read | Get computer snapshots | `api.snapshots.list` | `hoody snapshots list` |
| `hoody snapshots restore` |  | action | Restore computer from snapshot | `api.snapshots.restore` | `hoody snapshots restore my-resource --expected-created-at 2025-01-15T10:30:00.000Z -y` |

## `hoody storage` — 10 commands

Storage shares

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody storage computers incoming list` |  | read | Get incoming shares | `api.storage.incoming.listByComputer` | `hoody storage computers incoming list` |
| `hoody storage computers shares list` |  | read | List storage shares | `api.storage.shares.listByComputer` | `hoody storage computers shares list --target-type computer --label my-label` |
| `hoody storage incoming list` |  | read | Get all incoming shares | `api.storage.incoming.list` | `hoody storage incoming list` |
| `hoody storage incoming mount` |  | action | Mount an incoming share into the computer | `api.storage.incoming.mount` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 storage incoming mount 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody storage incoming unmount` |  | action | Unmount an incoming share from the computer. Can restart that computer if it is running | `api.storage.incoming.unmount` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 storage incoming unmount 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody storage shares create` |  | write | Create storage share | `api.storage.shares.create` | `hoody storage shares create --source-path /home/user/data --target-computer 64f1a2b3c4d5e6f7a8b9c0d1 --mode readonly --alias my-resource` |
| `hoody storage shares delete` |  | destructive | Delete storage share. Can restart the running computers that have it mounted | `api.storage.shares.delete` | `hoody storage shares delete 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody storage shares get` |  | read | Get storage share | `api.storage.shares.get` | `hoody --computer 64f1a2b3c4d5e6f7a8b9c0d1 storage shares get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody storage shares list` |  | read | List all storage shares you have created, across all your computers | `api.storage.shares.list` | `hoody storage shares list` |
| `hoody storage shares update` |  | write | Update storage share. --no-enabled and --mode readonly can restart the running computers that have it mounted | `api.storage.shares.update` | `hoody storage shares update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |

## `hoody support` — 9 commands

Support tickets: report a problem to Hoody support and read the replies (create, list, changes, get, reply, close, limits, keys)

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody support create` |  | write | Open a support ticket; the message comes from --body or a UTF-8 text file (--body-file) | `client.api.support.tickets.create` | `hoody support create --subject "Computer will not start after resize" --category computers --body-file report.txt` |
| `hoody support reply` |  | write | Add a message to one of your tickets (reopens it when closed less than 30 days ago); --body or --body-file | `client.api.support.tickets.reply` | `hoody support reply TICKET_ID --body-file more.txt` |
| `hoody support changes list` |  | read | Tickets changed since --since (start without it, then poll every 60 seconds with the returned next_since) | `api.support.tickets.listChanges` | `hoody support changes list --limit 50` |
| `hoody support close` |  | write | Close one of your tickets (a reply within 30 days reopens it) | `api.support.tickets.close` | `hoody support close 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody support get` |  | read | Show one of your tickets with its messages: oldest first in a terminal; piped, in agent mode or with -o, newest first as the API returns them (reading the latest page marks it read) | `api.support.tickets.get` | `hoody support get 64f1a2b3c4d5e6f7a8b9c0d1 --limit 50` |
| `hoody support keys get` |  | read | Check whether a create that sent this client_key was saved: shows the ticket and its first message (marks nothing read; not found means unknown, not refused) | `api.support.tickets.getByKey` | `hoody support keys get <client_key>` |
| `hoody support limits get` |  | read | Show your support limits and what is used now | `api.support.getLimits` | `hoody support limits get` |
| `hoody support list` |  | read | List your support tickets, every status by default (--status open for the open ones) | `api.support.tickets.list` | `hoody support list --status open --limit 20` |
| `hoody support messages keys get` |  | read | Check whether a reply that sent this client_key to the ticket was saved: shows the message and the ticket (marks nothing read; not found means unknown, not refused) | `api.support.tickets.getMessageByKey` | `hoody support messages keys get 64f1a2b3c4d5e6f7a8b9c0d1 <client_key>` |

## `hoody terminal` — 34 commands

Terminal sessions and execution

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody terminal open` |  | action | Open the Terminal kit service (web terminal) in your browser |  | `hoody terminal open` |
| `hoody terminal sessions screenshots save` |  | action | Capture a terminal screenshot and save it to a file in the computer | `client.terminal.sessions.saveScreenshot` | `hoody terminal sessions screenshots save 1 -o json` |
| `hoody terminal automation stats` |  | read | Get terminal automation metrics | `terminal.kit.getAutomationStats` | `hoody terminal automation stats` |
| `hoody terminal commands cancel` |  | write | Abort a running command | `terminal.commands.cancel` | `hoody terminal commands cancel 45678 --terminal-id 1` |
| `hoody terminal commands get` |  | read | Get command result | `terminal.commands.get` | `hoody terminal commands get 45678 --terminal-id 1 --include-output` |
| `hoody terminal commands list` |  | read | Get terminal command history | `terminal.commands.list` | `hoody terminal commands list 1` |
| `hoody terminal commands run` |  | action | Execute command in terminal session | `terminal.commands.run` | `hoody terminal commands run --ephemeral --skip-display-wait --command 'ls -la'` |
| `hoody terminal health` |  | read | Service health check | `terminal.kit.getHealth` | `hoody terminal health` |
| `hoody terminal keys list` |  | read | List supported key names for /press endpoint | `terminal.keys.list` | `hoody terminal keys list` |
| `hoody terminal processes get` |  | read | Get process details by PID | `terminal.processes.get` | `hoody terminal processes get 1234` |
| `hoody terminal processes list` |  | read | List all system processes | `terminal.processes.list` | `hoody terminal processes list --sort cpu --limit 10` |
| `hoody terminal processes pause` |  | write | Suspend a process or process tree (SIGSTOP) | `terminal.processes.pause` | `hoody terminal processes pause --pid <pid> --include-descendants` |
| `hoody terminal processes resume` |  | write | Resume a suspended process or process tree (SIGCONT) | `terminal.processes.resume` | `hoody terminal processes resume --pid <pid> --include-descendants` |
| `hoody terminal processes signal` |  | write | Send a signal to a process, or with --name to every process of that name. Without --signal it is SIGTERM, which asks it to end; --force always sends SIGKILL | `terminal.processes.signal` | `hoody terminal processes signal --pid <pid> --signal SIGTERM` |
| `hoody terminal sessions automation status` |  | read | Get per-session automation state | `terminal.sessions.getAutomationStatus` | `hoody terminal sessions automation status 1` |
| `hoody terminal sessions create` |  | write | Create a terminal session | `terminal.sessions.create` | `hoody terminal sessions create --terminal-id 100 --exclusive` |
| `hoody terminal sessions delete` |  | destructive | Delete a terminal session | `terminal.sessions.delete` | `hoody terminal sessions delete 1 --incarnation <incarnation> -y` |
| `hoody terminal sessions keys press` |  | write | Send named key presses to terminal | `terminal.sessions.pressKeys` | `hoody terminal sessions keys press 1 --keys ctrl+c` |
| `hoody terminal sessions list` |  | read | List all terminal sessions | `terminal.sessions.list` | `hoody terminal sessions list --history-limit 50` |
| `hoody terminal sessions mouseevents send` |  | write | Send a cell-based mouse event to a terminal session | `terminal.sessions.sendMouseEvents` | `hoody terminal sessions mouseevents send 1 --event-type move --event-row 10 --event-col 10 --event-button 1` |
| `hoody terminal sessions paste` |  | write | Paste text into terminal | `terminal.sessions.paste` | `hoody terminal sessions paste 1 --text Hello --bracketed` |
| `hoody terminal sessions read` |  | read | Get raw terminal output | `terminal.sessions.read` | `hoody terminal sessions read 1 --format download --tail 100` |
| `hoody terminal sessions screenshots capture` |  | read | Capture terminal screenshot | `terminal.sessions.captureScreenshot` | `hoody terminal sessions screenshots capture 1 --format png --foreground white --no-save --out-file <out-file>` |
| `hoody terminal sessions search` |  | read | Search terminal screen with regex | `terminal.sessions.search` | `hoody terminal sessions search 1 --pattern error --scope all --limit 100` |
| `hoody terminal sessions snapshot get` |  | read | Get rendered terminal snapshot | `terminal.sessions.getSnapshot` | `hoody terminal sessions snapshot get 1 --include-colors --include-highlights` |
| `hoody terminal sessions wait` |  | write | Wait for terminal condition | `terminal.sessions.wait` | `hoody terminal sessions wait 1 --mode stable --debounce-ms 100` |
| `hoody terminal sessions write` |  | write | Write input to terminal | `terminal.sessions.write` | `hoody terminal sessions write 1 --input <input> --enter` |
| `hoody terminal system daemonprograms list` |  | read | Get daemon programs configuration | `terminal.system.listDaemonPrograms` | `hoody terminal system daemonprograms list` |
| `hoody terminal system displays list` |  | read | Get display information | `terminal.system.listDisplays` | `hoody terminal system displays list` |
| `hoody terminal system displays stop` |  | destructive | Stop an X display and everything drawing on it, including a display a deleted terminal session left running | `terminal.system.stopDisplay` | `hoody terminal system displays stop 1 -y` |
| `hoody terminal system ports list` |  | read | List listening network ports, without servers on loopback only | `terminal.system.listPorts` | `hoody terminal system ports list --protocol tcp --user root` |
| `hoody terminal system reboot` |  | write | Reboot the system | `terminal.system.reboot` | `hoody terminal system reboot --delay 60 -y` |
| `hoody terminal system shutdown` |  | write | Shutdown the system | `terminal.system.shutdown` | `hoody terminal system shutdown --delay 60 -y` |
| `hoody terminal system stats` |  | read | Get system resources and statistics | `terminal.system.getStats` | `hoody terminal system stats` |

## `hoody tunnel` — 8 commands

Reverse tunnels — expose HTTP/WS/TCP services online via computer relay

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody tunnel expose` |  | action | Expose a local service to the internet through the computer (long-running, Ctrl+C to stop) | `client.tunnel.expose` | `hoody tunnel expose 3000` |
| `hoody tunnel pull` |  | action | Pull a TCP service from local machine into the computer loopback (long-running, Ctrl+C to stop) | `client.tunnel.pull` | `hoody tunnel pull 5432 --port 5432` |
| `hoody tunnel bindings list` |  | read | List active bindings across all sessions | `tunnel.bindings.list` | `hoody tunnel bindings list` |
| `hoody tunnel health` |  | read | Tunnel kit health | `tunnel.kit.getHealth` | `hoody tunnel health` |
| `hoody tunnel list` |  | read | List all active tunnels (combined sessions + bindings) | `tunnel.list` | `hoody tunnel list` |
| `hoody tunnel metrics` |  | read | Prometheus metrics for the tunnel kit | `tunnel.kit.getMetrics` | `hoody tunnel metrics` |
| `hoody tunnel sessions close` |  | destructive | Terminate an active tunnel session | `tunnel.sessions.close` | `hoody tunnel sessions close S-3f7a91c2-e8b4-4d6f-9a1b-2c3d4e5f6a7b --grace-ms 100 -y` |
| `hoody tunnel sessions list` |  | read | List active tunnel sessions | `tunnel.sessions.list` | `hoody tunnel sessions list` |

## `hoody usb` — 4 commands

Share USB devices on this machine with a computer (Android phones work)

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody usb devices list` |  | read | USB devices on this machine that can be shared: Android phones | `client.usb.devices.list` | `hoody usb devices list` |
| `hoody usb list` |  | read | USB devices shared with a computer, whoever shares them | `client.usb.list` | `hoody usb list --computer COMPUTER_ID` |
| `hoody usb share` |  | action | Share a USB device on this machine with a computer; an Android phone is an adb address there (long-running, Ctrl+C to stop) | `client.usb.share` | `hoody usb share --computer COMPUTER_ID` |
| `hoody usb stop` |  | action | End the share of a USB device with a computer | `client.usb.stop` | `hoody usb stop 5600 --computer COMPUTER_ID` |

## `hoody users` — 7 commands

User management

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody users freetier status` |  | read | Show whether this account can claim a free server | `api.users.getFreeTierStatus` | `hoody users freetier status --eligibility full` |
| `hoody users get` |  | read | Get your own user profile by ID (no other user's) | `api.users.get` | `hoody users get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody users invites redeem` |  | write | Redeem a free-tier invite code to claim your free server | `api.users.redeemInvite` | `hoody users invites redeem --eligibility full --code HOODY-7Q4K-9F2M-3B8T-XR5W-2HKD-1` |
| `hoody users onboardingmilestones complete` |  | write | Mark an onboarding milestone as completed | `api.users.completeOnboardingMilestone` | `hoody users onboardingmilestones complete --milestone hub_tour_v1` |
| `hoody users securityhistory list` |  | read | List your account sign-ins and security events | `api.users.listSecurityHistory` | `hoody users securityhistory list --page 1 --limit 50 --include-failed --include-security` |
| `hoody users setup retry` |  | write | Retry free-tier account setup | `api.users.retrySetup` | `hoody users setup retry --region eu-west-1` |
| `hoody users update` |  | write | Update user profile | `api.users.update` | `hoody users update 64f1a2b3c4d5e6f7a8b9c0d1 --alias my-resource` |

## `hoody vault` — 6 commands

Secure key-value vault

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody vault clear` |  | destructive | Clear the vault of the current realm | `api.vault.clear` | `hoody vault clear -y` |
| `hoody vault delete` |  | destructive | Delete vault key | `api.vault.delete` | `hoody vault delete <key> -y` |
| `hoody vault get` |  | read | Get vault key | `api.vault.get` | `hoody vault get <key> --if-missing empty` |
| `hoody vault list` |  | read | List vault keys | `api.vault.list` | `hoody vault list --limit 1000` |
| `hoody vault set` |  | write | Set vault key | `api.vault.set` | `hoody vault set <key> --value <value>` |
| `hoody vault stats` |  | read | Get vault statistics | `api.vault.getStats` | `hoody vault stats` |

## `hoody vm` — 52 commands

Virtual machines: create, run and snapshot VMs inside the computer

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody vm capabilities get` |  | read | Show the host's capabilities for running VMs, KVM included | `vm.kit.getCapabilities` | `hoody vm capabilities get` |
| `hoody vm cdroms change` |  | write | Change the disc in a running VM's CD-ROM slot | `vm.vms.changeCdrom` | `hoody vm cdroms change my-resource 0 --source <source>` |
| `hoody vm cdroms eject` |  | write | Eject the disc from a running VM's CD-ROM slot | `vm.vms.ejectCdrom` | `hoody vm cdroms eject my-resource 0` |
| `hoody vm console read` |  | read | Read a VM's serial console output | `vm.console.read` | `hoody vm console read my-resource` |
| `hoody vm console write` |  | write | Write to a VM's serial console (bytes from --input or stdin) | `vm.console.write` | `hoody vm console write my-resource --input ./local-file` |
| `hoody vm create` |  | write | Create a VM. Creation runs in the background (202): poll `hoody vm get &lt;name&gt;` for its progress | `vm.vms.create` | `hoody vm create --name my-resource --source-type blank --source-gib 10 --memory-mib 1024 --vcpus 2 --firmware uefi --bus virtio` |
| `hoody vm delete` |  | destructive | Delete a VM with its disk, all its snapshots and its share/ folder, for good | `vm.vms.delete` | `hoody vm delete my-resource -y` |
| `hoody vm display get` |  | read | Show the browser address of a VM's screen and its display number. A VM without a display is refused with 409 DisplayNotConfigured | `vm.vms.getDisplay` | `hoody vm display get my-resource` |
| `hoody vm events stream` |  | read | Follow one VM's events live (SSE). The first event is the VM's current state; nothing is replayed on reconnect; Follow every VM's events live (SSE). There is no opening state: read `hoody vm list` for it | `vm.events.stream`, `vm.events.streamAll` | `hoody vm events stream my-resource` |
| `hoody vm force adopt` |  | destructive | Adopt an orphaned VM's run | `vm.vms.forceAdopt` | `hoody vm force adopt my-resource -y` |
| `hoody vm force markdead` |  | destructive | Mark an orphaned VM's run as dead | `vm.vms.forceMarkDead` | `hoody vm force markdead my-resource -y` |
| `hoody vm get` |  | read | Show one VM: its state, create progress and any start error | `vm.vms.get` | `hoody vm get my-resource` |
| `hoody vm guestagent get` |  | read | Check a VM's guest agent | `vm.guestAgent.get` | `hoody vm guestagent get my-resource` |
| `hoody vm guestagent inventory get` |  | read | Show the guest's inventory, as its guest agent reports it | `vm.guestAgent.getInventory` | `hoody vm guestagent inventory get my-resource` |
| `hoody vm health` |  | read | Check the VM service's health | `vm.kit.getHealth` | `hoody vm health` |
| `hoody vm imports create` |  | write | Begin or resume a snapshot artifact upload under its sha256 and size | `vm.imports.create` | `hoody vm imports create <sha256> --bytes 10` |
| `hoody vm imports delete` |  | destructive | Delete a snapshot artifact or discard an unfinished upload | `vm.imports.delete` | `hoody vm imports delete <sha256> -y` |
| `hoody vm imports finalize` |  | write | Verify and publish a snapshot artifact once every part is uploaded | `vm.imports.finalize` | `hoody vm imports finalize <sha256>` |
| `hoody vm imports get` |  | read | Show one snapshot artifact, or how far its upload has got | `vm.imports.get` | `hoody vm imports get <sha256>` |
| `hoody vm imports list` |  | read | List snapshot artifacts in the import store, both published and still uploading | `vm.imports.list` | `hoody vm imports list` |
| `hoody vm imports upload` |  | write | Upload one part of a snapshot artifact, in order (bytes from --input or stdin) | `vm.imports.uploadPart` | `hoody vm imports upload <sha256> --part 0 --input ./local-file` |
| `hoody vm isos create` |  | write | Begin or resume an installer image upload under its sha256 and size | `vm.isos.create` | `hoody vm isos create <sha256> --bytes 10` |
| `hoody vm isos delete` |  | destructive | Delete an installer image or discard an unfinished upload | `vm.isos.delete` | `hoody vm isos delete <sha256> -y` |
| `hoody vm isos downloads delete` |  | destructive | Cancel a running image download, or remove the record of a finished one | `vm.isos.downloads.delete` | `hoody vm isos downloads delete <id> -y` |
| `hoody vm isos downloads get` |  | read | Show one installer image download and its progress | `vm.isos.downloads.get` | `hoody vm isos downloads get <id>` |
| `hoody vm isos downloads list` |  | read | List installer image downloads | `vm.isos.downloads.list` | `hoody vm isos downloads list` |
| `hoody vm isos downloads start` |  | write | Download an installer image from a URL in the background: poll `hoody vm isos downloads get &lt;id&gt;`. Any file becomes `ready`; only --sha256 checks it | `vm.isos.downloads.start` | `hoody vm isos downloads start --url https://example.com/installer.iso --sha256 <publisher-sha256>` |
| `hoody vm isos finalize` |  | write | Verify and publish an installer image once every part is uploaded | `vm.isos.finalize` | `hoody vm isos finalize <sha256>` |
| `hoody vm isos get` |  | read | Show one installer image, or how far its upload has got | `vm.isos.get` | `hoody vm isos get <sha256>` |
| `hoody vm isos list` |  | read | List installer images (ISO), both published and still uploading | `vm.isos.list` | `hoody vm isos list` |
| `hoody vm isos upload` |  | write | Upload one part of an installer image, in order (bytes from --input or stdin) | `vm.isos.uploadPart` | `hoody vm isos upload <sha256> --part 0 --input ./local-file` |
| `hoody vm keys press` |  | write | Press keys together in a running VM (up to 8, for example ctrl alt delete) | `vm.vms.pressKeys` | `hoody vm keys press my-resource --keys a --hold-ms 100` |
| `hoody vm list` |  | read | List the VMs in this computer, with their state | `vm.vms.list` | `hoody vm list --state running` |
| `hoody vm logs get` |  | read | Read the end of a VM's log | `vm.vms.getLogs` | `hoody vm logs get my-resource --source console --tail 200` |
| `hoody vm metrics` |  | read | Show the VM service's metrics in the Prometheus text format | `vm.kit.getMetrics` | `hoody vm metrics` |
| `hoody vm osinfo list` |  | read | List installable operating systems and the installer images published for them | `vm.osinfo.list` | `hoody vm osinfo list --arch x86_64` |
| `hoody vm pause` |  | write | Pause a running VM | `vm.vms.pause` | `hoody vm pause my-resource` |
| `hoody vm reset` |  | destructive | Reset a running VM at once, like pressing its reset button (unsaved work in the guest is lost) | `vm.vms.reset` | `hoody vm reset my-resource -y` |
| `hoody vm resume` |  | write | Resume a paused VM | `vm.vms.resume` | `hoody vm resume my-resource` |
| `hoody vm snapshots create` |  | write | Snapshot a VM that is not running: its disk, UEFI varstore and TPM state under a label | `vm.snapshots.create` | `hoody vm snapshots create my-resource --label my-label` |
| `hoody vm snapshots delete` |  | destructive | Delete a snapshot | `vm.snapshots.delete` | `hoody vm snapshots delete my-resource my-label -y` |
| `hoody vm snapshots export create` |  | write | Prepare a snapshot for download as one artifact, fetched in parts | `vm.snapshots.export.create` | `hoody vm snapshots export create my-resource my-label` |
| `hoody vm snapshots export delete` |  | destructive | Release a prepared snapshot export | `vm.snapshots.export.delete` | `hoody vm snapshots export delete my-resource my-label -y` |
| `hoody vm snapshots export get` |  | read | Download one part of a prepared snapshot export (save it with --out-file) | `vm.snapshots.export.getPart` | `hoody vm snapshots export get my-resource my-label --part 0 --out-file <out-file>` |
| `hoody vm snapshots list` |  | read | List a VM's snapshots | `vm.snapshots.list` | `hoody vm snapshots list my-resource` |
| `hoody vm snapshots restore` |  | destructive | Roll a VM that is not running back to a snapshot, replacing its disk, UEFI varstore and TPM state | `vm.snapshots.restore` | `hoody vm snapshots restore my-resource my-label -y` |
| `hoody vm start` |  | write | Start a VM. A refused start is reported in the VM's `error`: poll `hoody vm get &lt;name&gt;` until it reads Running or Failed | `vm.vms.start` | `hoody vm start my-resource` |
| `hoody vm stop` |  | write | Stop a VM gracefully: ask its guest to power down; Force a VM to stop without waiting for its guest | `vm.vms.stop`, `vm.vms.forceStop` | `hoody vm stop my-resource` |
| `hoody vm templates list` |  | read | List the templates VMs can be created from | `vm.templates.list` | `hoody vm templates list` |
| `hoody vm unidentifiedruns force markdead` |  | destructive | Mark an unidentified run as dead | `vm.unidentifiedRuns.forceMarkDead` | `hoody vm unidentifiedruns force markdead 4f1c9a2e7b3d5a60 --confirm-run 4f1c9a2e7b3d5a60 -y` |
| `hoody vm unidentifiedruns list` |  | read | List VM runs that hold memory under no VM name | `vm.unidentifiedRuns.list` | `hoody vm unidentifiedruns list` |
| `hoody vm update` |  | write | Reconfigure a VM that is not running (memory, CPU count, disk size, display, CD-ROMs, port forwards, autostart, disk limits) | `vm.vms.update` | `hoody vm update my-resource --memory-mib 2048 --vcpus 2` |

## `hoody wallet` — 21 commands

Balances, transactions, payments, and invoices

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody wallet balances general get` |  | read | Get general balance only | `api.wallet.getGeneralBalance` | `hoody wallet balances general get` |
| `hoody wallet balances get` |  | read | Get aggregate balances (general + AI) | `api.wallet.getBalances` | `hoody wallet balances get` |
| `hoody wallet billingprofile get` |  | read | Get your billing details | `api.wallet.billingProfile.get` | `hoody wallet billingprofile get` |
| `hoody wallet billingprofile update` |  | write | Save or clear your billing details | `api.wallet.billingProfile.update` | `hoody wallet billingprofile update --expected-version <version> --buyer-type individual --legal-name <name> --address-line1 <address> --city <city> --country-code <country-code>` |
| `hoody wallet credits fees list` |  | read | List AI credit fee history (platform fees charged on AI transfers) | `api.wallet.credits.listFees` | `hoody wallet credits fees list --page 1 --limit 20` |
| `hoody wallet credits get` |  | read | Get AI balance (limit, usage, remaining) | `api.wallet.credits.get` | `hoody wallet credits get` |
| `hoody wallet credits transfer` |  | write | Adding Hoody AI credits is not available yet; it is coming soon. | `api.wallet.credits.transfer` | `hoody wallet credits transfer --help` |
| `hoody wallet invoices create` |  | action | Generate invoice for transaction | `api.wallet.invoices.create` | `hoody wallet invoices create 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody wallet invoices download` |  | read | Download invoice PDF | `api.wallet.invoices.download` | `hoody wallet invoices download 64f1a2b3c4d5e6f7a8b9c0d1 --out-file <out-file>` |
| `hoody wallet invoices get` |  | read | Get invoice by ID | `api.wallet.invoices.get` | `hoody wallet invoices get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody wallet invoices list` |  | read | Get all invoices | `api.wallet.invoices.list` | `hoody wallet invoices list --page 1 --limit 20` |
| `hoody wallet invoices reissue` |  | write | Replace an invoice with one showing your billing details | `api.wallet.invoices.reissue` | `hoody wallet invoices reissue 64f1a2b3c4d5e6f7a8b9c0d1 --expected-profile-version <version>` |
| `hoody wallet payments availability get` |  | read | Which payment rails are available to this account right now | `api.wallet.payments.getAvailability` | `hoody wallet payments availability get` |
| `hoody wallet payments card checkout create` |  | write | Start a card checkout to add funds (returns the checkout URL) | `api.wallet.payments.createCardCheckout` | `hoody wallet payments card checkout create --amount 25.00 -y` |
| `hoody wallet payments card intents get` |  | read | Get one card payment intent | `api.wallet.payments.getCardIntent` | `hoody wallet payments card intents get 665f1f77bcf86cd799439011` |
| `hoody wallet payments card intents list` |  | read | List your card payment intents | `api.wallet.payments.listCardIntents` | `hoody wallet payments card intents list --limit 20 --offset 0` |
| `hoody wallet payments crypto intents get` |  | read | Get one crypto payment intent | `api.wallet.payments.getCryptoIntent` | `hoody wallet payments crypto intents get 665f1f77bcf86cd799439012` |
| `hoody wallet payments crypto intents list` |  | read | List your crypto payment intents | `api.wallet.payments.listCryptoIntents` | `hoody wallet payments crypto intents list --limit 20 --offset 0` |
| `hoody wallet payments crypto invoices create` |  | write | Create a crypto payment invoice to add funds | `api.wallet.payments.createCryptoInvoice` | `hoody wallet payments crypto invoices create --amount 25.00 -y` |
| `hoody wallet transactions get` |  | read | Get transaction by ID | `api.wallet.getTransaction` | `hoody wallet transactions get 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody wallet transactions list` |  | read | List transactions | `api.wallet.listTransactions` | `hoody wallet transactions list --page 1 --limit 20` |

## `hoody watch` — 9 commands

File system watchers — observe file changes and tail live events

| Command | Aliases | Category | Summary | SDK Link | Example |
|---------|---------|----------|---------|----------|---------|
| `hoody watch open` |  | action | Open the Watch kit info page in your browser |  | `hoody watch open` |
| `hoody watch create` |  | write | Create a new file system watcher. `--paths` is repeatable; `--include`/`--exclude`/`--ignore-dirs`/`--kinds` are optional repeatable filters. | `watch.watchers.create` | `hoody watch create --coalesce-ms 100 --exclude '*.ts' --paths /home/user/src` |
| `hoody watch delete` |  | write | Delete a watcher and tear down its inotify subscriptions | `watch.watchers.delete` | `hoody watch delete 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody watch events list` |  | read | List historical events for a watcher (paged). Supports cursor resume via `--since-id` or `--since-timestamp`. | `watch.events.list` | `hoody watch events list 3fa85f64-5717-4562-b3fc-2c963f66afa6 --since-id 10 --page 1` |
| `hoody watch events stream` |  | read | Live-tail watcher events over Server-Sent Events. Resumes from `--since-id` on reconnect. | `watch.events.stream` | `hoody watch events stream 3fa85f64-5717-4562-b3fc-2c963f66afa6 --since-id 10` |
| `hoody watch get` |  | read | Get a single watcher by id, including its config and stats | `watch.watchers.get` | `hoody watch get 3fa85f64-5717-4562-b3fc-2c963f66afa6` |
| `hoody watch health` |  | read | Health check for the watch service (status, build, start time, memory, open file descriptors, pid) | `watch.kit.getHealth` | `hoody watch health` |
| `hoody watch list` |  | read | List all file system watchers (paged) | `watch.watchers.list` | `hoody watch list --page 1 --limit 10` |
| `hoody watch update` |  | write | Reconfigure a watcher in place. Omitted fields keep their current value; a repeatable filter flag replaces that whole list. The watcher keeps its id, history and connected clients | `watch.watchers.update` | `hoody watch update 3fa85f64-5717-4562-b3fc-2c963f66afa6 --coalesce-ms 100 --exclude '*.ts'` |


---

*Auto-generated by `generate-reference.ts`. Do not edit manually.*
