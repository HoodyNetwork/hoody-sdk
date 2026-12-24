> _**CLI skill · `agent` namespace** · ~35,043 tokens · hoody-sdk v1.0.8_

# `agent` — In-computer AI coding agent over HTTP

## Purpose

The `agent` kit is the computer's AI coding agent as a typed namespace. You create a session, send a prompt, follow the turn (output, tool calls, gates) and approve, answer or cancel. A **Bot** is the agent's long-lived assistant: you give it a task, it opens delegate sessions on computers, follows them and reports back. The kit also manages models and providers, skills, memory, to-dos, workflows, hooks, MCP servers and speech.

## When to use

- **Make a Bot and give it work** — workflow 1; end to end in Example 1; from a webhook, a schedule or another program in Example 5.
- **Drive the agent from code or a shell** — sessions, turns and gates (workflows 2 to 4).
- **Choose or add a model** — `models`, `providers`, `hoody agent sessions model set` (workflow 5). Jev's decision models are a separate list (`hoody agent jev models list`).
- **Manage what the agent has** — `skills`, `memory`, `todos`, `workflows`, `definitions` (named agent profiles), `loops` (workflow 6), `mcp` (workflow 7), `hooks` and `settings` (Quirks). Also `logs` (with `hoody agent logs export`), `jobs`, `changes`, `usage` and `whoami`.
- **Speak and listen** — text to speech, transcription, spoken messages, live voice (workflow 8, Example 3). **Give a Bot a public URL** — Example 4.
- **Run one tool without a session** — `hoody agent tools list`, `hoody agent tools readonly list` and `hoody agent tools get` describe the tools; `hoody agent tools run` returns the result (`hoody agent tools run --stream` delivers that one result over SSE frames, not token by token), `hoody agent tools start` returns `{ job_id }`. It is read-only unless you send `--allow-mutations`; a tool that needs a confirmation answers `409 tool_needs_confirmation` with a `confirm_token`: send the same call again with `--confirm --confirm-token <token>`.
- **Run a tool inside a session** — `hoody agent sessions tools list` is the set that session really has, `hoody agent sessions tools mcp list` its MCP tools, `hoody agent sessions tools run` runs one in the session's own realm, computer, directory and tool mode. It takes the session's one turn slot: `409 turn_in_flight` while a turn runs, `409 gate_parked` while a gate is open, `404 tool_not_found` for a tool the session does not have. The switch that allows mutations does not exist there: the session's tool mode and confirmation settings decide.
- **GitHub from inside the agent** — sign in with `hoody agent github auth start` (a device flow, then `hoody agent github auth poll`) or `hoody agent github auth login` (a personal access token, stored on the computer), confirm with `hoody agent github auth status`, then `hoody agent github status`, `hoody agent github repos list`, `hoody agent github repos clone`, `hoody agent github branches list`, `hoody agent github commits create` (stages ALL changes of the checkout), `hoody agent github prs create`, `hoody agent github sync`. These write to the checkout and to GitHub: push, open a pull request, merge or delete only when the person asked for it. `--force` on a sync overwrites the remote branch's history, with no confirmation.

## When NOT to use

- A person wants a screen, not an API: the Hub is the agent's interface (`hoody hub` opens it in a terminal).
- A command or a file without an LLM → `terminal` (PTY), `exec` (one-shot), `files`.
- Account resources (computers, billing, realms) → `api`.

## Prerequisites

- A computer with the `agent` kit running. Every `hoody agent` command takes the computer from `-c <id-or-name>`, else `HOODY_COMPUTER` or the saved default.
- The agent signed in to Hoody. On a new computer it is not, and until it is, the shell and file tools of its sessions answer "not logged in". Check with `hoody agent whoami` (`connected`); sign in with `hoody agent login -c <id> < token.txt` (which tokens it takes: Quirks).
- A usable model provider. `hoody agent providers list` and `hoody agent models list` show the whole CATALOGUE, set up or not; `hoody agent providers auth status` says whether one is `ready` (a stored API key, a stored OAuth login or passwordless access). The shipped default agent is pinned to a passwordless model.
- For every prompt, gate and cancel call, a session id from `hoody agent sessions create`. There is no default session. A session nobody has prompted yet is a draft: with no client attached it is discarded after 5 minutes and then answers 404.

## Capability URL

`https://{projectId}-{computerId}-agent-{index}.{server}.computers.hoody.com`, with every route under `/api/v1/agent`: see `SKILL-CLI.md § Proxy URLs`. The CLI resolves it from `-c` / `--computer`; `hoody open agent --url` prints it. The kit checks no credential of its own: whoever the computer's proxy permissions admit can do everything on this page, running commands included. Give nobody this URL; for other people a Bot has its own public URL (Example 4), and for your own programs see Example 5.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. Make a Bot and give it a task

Create the Bot, post the task to it, wait until its work is done, read its log. Post to the Bot; do not prompt its session yourself (a busy Bot queues the message). On a new computer sign the agent in first (Prerequisites): until then its delegates' shell and file tools answer "not logged in".

**The first reply is not the result**, except to a plain question. The Bot does no work itself: it opens a delegate, says what it started and ends its turn. What came out is a later log row, role `bot` with `trigger: "wake"`, written when the delegate reports.

```bash
hoody agent bots create --id release-bot --name 'Release bot' --role 'Ships the weekly release.' &&
hoody agent bots messages send --id release-bot --text 'Check the staging build and tell me if it is green.' &&
for i in $(seq 1 60); do sleep 10   # at most 10 minutes: until nothing runs any more, or the Bot itself waits for a decision
  hoody agent bots get --id release-bot -o json |
    jq -e '.pending_gate != null or (.turn_running or .queued > 0 or (.working_delegates // 0) > 0 | not)' >/dev/null && break
done
hoody agent bots logs get --id release-bot --tail -o json |
  jq -r '.items[] | select(.role == "bot" or .role == "system") | "\(.role) \(.trigger // "-"): \(.text)"'
```

- **`409 bot_exists`: the Bot is already there.** Unless you made it, it is the person's: take another id and do not post to it. `chief` exists on every agent. Without an id one is generated; it is in the answer.
- **No result yet:** wait again, never send the task a second time. A delegate that waits for an approval counts as working, and the Bot's last row says so: decide it in workflow 4. A `system` row says why a turn failed (`[error]`, `[provider]`, `[limit]`). To follow live instead: `hoody agent bots logs stream`.
- **Settings on create**, also on `hoody agent bots update`: `--instructions` (tone and format), `--model <provider/model>`, `--allowed-computers <id>` and `--allowed-agents <name>` (repeatable; empty means any; they apply to delegates opened next), `--worker-backend acp --worker-delegated-agent claude` (delegates run on Claude Code), `--yolo`. A changed model applies after a reset.
- **`--yolo` makes the delegates approve their own tool calls** (default false). It reaches open delegates too: `yolo_unapplied` in `hoody agent bots get` lists those that do not match yet as `{ session_id, state }`: `pending` is sent again; `refused` means the delegate's approval policy does not allow it, so it keeps asking.
- **Limits: `guardrails`** (such as "Never push to main.") bind the Bot and every delegate it opens. They need the guardrail checker (Jev): with the default strict check and no usable checker model, the Bot refuses EVERY dispatch and says which key is missing. `hoody agent jev settings get` shows `effective.usable`. If it is false, store the key of that provider, or choose the model that needs no key with `hoody agent jev settings update --model hoody-ai/hoody-decide` (it applies to every Bot of the realm). `hoody agent bots guardrails set --id <id> --guardrails "<text>"` replaces the limits later (an empty text clears them); open delegates keep the ones they got. The other check modes are in Example 1.
- **Watch it work:** the log carries finished rows only. For live text, thinking and tool calls follow the Bot's `session_id` (from `hoody agent bots get`; it changes after a reset) with `hoody agent sessions stream`, and do not answer questions there whose `frame_request.kind` starts with `bot.`: the Bot's runtime answers them.
- **A gate on the Bot's own session** is `pending_gate` in `hoody agent bots get`. Decide it with `POST /api/v1/agent/bots/{id}/gate` over HTTP (there is no CLI command for it; `hoody open agent --url` prints the host) with `{"gate_id":"…","generation":1,"confirm":{"approved":true}}`, or `"answer":{"answer":"…"}` for a question. A message sent while it waits DECLINES it. The gates of its delegates are decided on the delegates' own sessions (workflow 4).
- **Stop only its running turn:** `hoody agent sessions turns cancel --id <session_id> --turn-id <turn_id>` with the Bot's `session_id` (there is no `bots` command for it), naming the `turn_id` that `hoody agent bots get` shows while `turn_running` is true. A late stop never stops a newer turn, and its delegates keep running: `hoody agent bots delegates stop --id <bot> --delegate-id <sid>` stops one.
- Lost the answer to a message: workflow 2, "Lost answer". Forget, reset, delete: Example 1.

### 2. Prompt a session and stream the turn

Create a session → send the text with a streamed call → resolve each gate as it arrives (workflow 4) → the turn ends at its `agent_done`.

```bash
hoody agent prompt 'fix the failing test' -c "$C"                         # creates a session and streams the turn
hoody agent prompt 'now add a test for it' -c "$C" --session-id "$SID"   # the same conversation
```

`--model`, `--agent` and `--cwd` apply to a session the command creates; `--gate-policy auto_approve` is workflow 3. Ctrl+C cancels the turn. Through a pipe it prints every frame as one JSON line. `--continue` takes the most recent session, which may be the person's own conversation: name the session instead.

**Fire and observe.** `hoody agent sessions turns start --id <id> --text "<task>"` dispatches the turn and answers 202 `{ job_id, session_id, turn_id }` at once (`409 turn_in_flight` while a turn runs, `409 gate_parked` while a gate is open). Wait for the `agent_done` with that `turn_id` on the session's stream; another client's turn ends with its own. With `--stream` it then follows the session's stream until this turn ends.

**Observe or re-attach.** `hoody agent sessions stream --id <sessionId>` follows the live session's full `event.*` stream over SSE (a WebSocket attach is SDK or HTTP only). A session that is stored but not live answers `404 not_found`: attach it first with `hoody agent sessions create --attach-session-id <id>`.

- Resume with `--since <seq> --incarnation <incarnation>`, both from the last frame seen: a session attached again restarts `seq` at 1 under a new incarnation. The ring holds 1024 events; `lagged {code:replay_gap}` means events were lost or the incarnation changed, and the whole ring follows.
- A frame is `{seq, incarnation, event}`; its turn is `event.data.turn_id` or the envelope's `turn_id`. Over SSE the `event:` line drops the `event.` prefix (`agent_done`) while the JSON keeps it in `event.type` (`event.agent_done`). The control frames `lagged`, `end` and `replay_boundary` have no `event` key.
- `hoody agent sessions replay` returns the buffered tail of a live session once, with `min_seq` and `max_seq`.

**Lost answer to a request sent with an `Idempotency-Key`: read the key, never send again under a new one.** Read it with `hoody agent sessions createkeys get --idempotency-key <key>`, `hoody agent sessions turns keys get --id <id> --idempotency-key <key>`, `hoody agent sessions commands keys get --id <id> --idempotency-key <key>`, `hoody agent bots messages keys get --id <bot> --idempotency-key <key>`. A hit is what the key admitted. A miss proves nothing: the request may still be on its way. For a create, a turn or a command, retire the key then: `hoody agent sessions createkeys retire --idempotency-key <key>`, `hoody agent sessions turns keys retire --id <id> --idempotency-key <key>`, `hoody agent sessions commands keys retire --id <id> --idempotency-key <key>`.

- `admitted: "false"`: nothing ran and nothing ever will, so a new key is safe (the late request is refused `409 create_key_retired`, `turn_key_retired` or `command_key_retired`).
- `"true"` returns what the key admitted. `"unknown"`, or a `503`, means it may have run: check before sending again.
- A create sent with a config dir keeps its key in that install: read and retire it with the same `X-Hoody-Config-Dir`. A Bot message has no retire: read the Bot's log.

### 3. Blocking, unattended and headless runs

**One blocking turn.** `hoody agent prompt "<task>" --wait` creates a session, waits and prints the reply; `--session-id <id>` uses a session you have, `-o json` prints the outcome below with a `reply` field. It exits 1 when the turn did not finish (a turn ended by `quit` exits 0). `hoody agent sessions turns run --id <id> --text "<task>"` is the bare call: it gives up after 30 s while the turn keeps running (find it with `hoody agent sessions turns list --id <id>`; do not prompt again), and the reply is in `hoody agent sessions transcript get --id <id>`. The answer carries no reply text:

- `status: "done"`: the turn finished. `"error"` (with the error `event`), `"canceled"` and `"quit"`: it did not.
- `pending_gate`: the turn waits for a decision (workflow 4).
- `503 service_unavailable` with `details.turn_running: true`: still running after 290 seconds and NOT cancelled. Follow `details.turn_id` with `hoody agent sessions turns get`; do not prompt again.

**Unattended turns: the gate policy `auto_approve`** (off by default) answers the lead's confirm gates for you: `hoody agent prompt "<task>" --gate-policy auto_approve`, with `--wait` for the blocking form (also `--gate-policy auto_approve` on `hoody agent sessions turns run`).

- It approves ordinary confirms. It DENIES gates raised by a tool-call rule and destructive ones (cause `static_stakes`: a recursive force delete, curl piped to a shell, `sudo`, a force push, reading a `.env` file, any command with `--yes`).
- It never answers a question, a `human_only` gate (on the blocking form it comes back as `pending_gate`) or a helper's gate: those wait for a person. A session whose approval policy is `always` refuses it with `409 approval_policy_active` before the turn starts.
- Blocking form: it lasts until that turn ends, even after the request is gone (at most 24 hours).
- **Streamed form: it lasts as long as the stream is open and also answers gates of LATER turns**, so close the stream at your turn's `agent_done`; closing it earlier ends the policy.

**Questions while nobody is there:** `hoody agent sessions autoreply update --id <id> --armed --rounds <n>` arms a loop that drives the session and answers the questions of its own rounds. It does not answer a question that is already open, and it holds back actions that write unless you add `--allow-writes` (or call `hoody agent sessions autoreply writes enable` later).

**A headless run is arbitrary code execution.** It runs the full agent loop once over a throwaway session, approves every plan and every ordinary confirm, and answers every question itself (the first option, else an empty answer). It denies only a `human_only` confirm, a helper's confirm and one raised by a tool-call rule. It spends model budget: only for a task the person asked for.

- `hoody agent headless start --prompt "<task>"` prints `{ job_id }` (`--format` is `text` or `json`). Then `hoody agent jobs get --id <job_id>` and `hoody agent jobs result get --id <job_id>`. Add `--stream` to print the SSE frames as they arrive instead.
- A failure after the acknowledgement (a timeout, `admin_unauthorized`) shows only in the job's result or the `error` frame, never as the HTTP status.

### 4. Answer gates, stop, close

A turn that needs a decision parks a gate and waits. Open gates are in `hoody agent gates list` and in `pending_gate` of `hoody agent sessions get`; on the stream a confirm is `event.confirm_request` and a question `event.user_question`.

- **Name the gate by the ENVELOPE's `gate {id, generation, type}`** (beside `seq` and `event` of the frame that parked it). The number `gate_id` inside the `event.confirm_request` payload and the `question_id` of a question are other numbers and are never the value to send.
- **Confirm:** `hoody agent gates approve --session-id <id> --gate-id <gate.id> --generation <n>` or `hoody agent gates deny --session-id <id> --gate-id <gate.id> --generation <n> --reason "<why>"`. Approving a file change is REMEMBERED for the rest of the session; send `--no-remember` to approve this one only.
- **Question:** `hoody agent gates answer --session-id <id> --gate-id <gate.id> --answer "<text>"`; several questions in one gate: `--answers <question id>=<answer>`, repeated. An answer with no text at all is `400 bad_request` and the question stays open. Sending the same answer again after a lost 200 is safe (`replayed: true`).
- **A gate with `human_only: true` is the person's decision:** show it to them and send what they say, never your own choice.
- `hoody agent gates suggest` only DRAFTS an answer to the lead's open question with a helper model (202; read it with `hoody agent jobs result get` or as `event.question_suggestion`; one at a time per session, `409 no_pending_gate` when no question is open). You still send the answer yourself.

What a refused decision means:

- `no_pending_gate`, `stale_gate`, `gate_type_mismatch`: read the open gate again.
- `gate_already_answered`, `gate_already_resolved`: it is settled; `details` has the outcome. Do not send again.
- `gate_decision_pending`: send the same decision again, naming the gate, to learn the outcome.
- `decision_incomplete`: several confirm gates are open, name one. `gate_cancelled`: its turn was cancelled, nothing was applied.

**A session with the approval policy `always`** whose approver lease was ever minted (`hoody agent sessions approverlease claim`, or the lease handed back by the create or attach that asked for `always`): every approve, deny and confirmed `hoody agent sessions tools run` must carry the lease in the `X-Hoody-Approver-Lease` header (`--approver-lease`), and a confirm decision needs both the gate id and its generation (else `400 bad_request`). Refusals: `409 approver_lease_required`, `409 approver_lease_invalid`, `410 approver_lease_expired` (claim again).

**Stop and tear down.** Close, delete and trim only sessions you created.

- Stop a turn: `hoody agent sessions turns cancel --id <id> --turn-id <turn_id>`. Without the turn id it stops whatever runs, another client's turn included. Background tasks go on (Common errors).
- Close: `hoody agent sessions close --id <id>` ends the live session and keeps the saved conversation (attach it again later). Running work is cancelled when no other client is connected.
- Delete: `hoody agent sessions delete --id <id>` ALWAYS erases the saved conversation too, for good; to keep it, close instead.
- Roll back: `hoody agent sessions trim --id <id> --turn-idx <n>` keeps the history up to and including that turn (counted from 0) and drops every later turn for good.
- **Stop everything:** `hoody agent work stop --all` stops ALL running work of the realm (the person's own sessions, Bots, tasks, workflow runs and shells included) and pauses its loops: only when the person asks to stop everything. It takes at most 256 items a call: while the answer says `complete: false`, send its `next_cursor` as `--after`, and with no `next_cursor` call again without it. Open synchronous and streaming tool and headless requests are not covered; they end when their request closes.
- `hoody agent pause` holds EVERY session and loop of the agent, in every realm, at its next step, until `hoody agent resume` or a restart of the agent; nothing is cancelled.

### 5. Pick a model or add a provider

`hoody agent models list` (`hoody agent models get` for one) → `hoody agent providers auth status` (is its provider `ready`? `api_key_stored`, `oauth_stored` and `no_auth_ready` say why) → name the model when you create the session, or switch a session:

- **At create** (`hoody agent sessions create --model <provider/model>`): for that session only, over the agent profile's own `model` line, which is the default. Together with an attach it is `400`: an attached session keeps its model.
- **Switch a session**: `hoody agent sessions model set --id <id> --model <provider/model> --scope session`. **Without the scope the default is `agent`: it also rewrites the `model:` line of the chat agent's file** (project before home), so later sessions that use that file get the new model. `persisted: true` confirms that save; `false` means only this session switched. A busy session or a model that cannot start is refused `409` / `422`.
- **Claude Code or Antigravity** (create with `--backend acp --delegated-agent claude`, or `antigravity`): the model is that program's own (Claude Code: `opus`, `sonnet`, `haiku` or a Claude model id), always for that session only, from its next turn. Another one is `422 model_unavailable` with `details.reason` `not_claude` or `not_antigravity`.

**A provider's key:** `hoody agent providers apikey set --id <provider> --api-key "$KEY" --check` tries the key first (`422 api_key_refused`) and stores it. An OAuth sign-in is `hoody agent providers oauth start`; `hoody agent providers auth default set` chooses between the two. Each replaces what EVERY session uses for that provider, and the old key cannot be read back: look at the status first, and replace a key only when the person asked.

**Other settings of one session:** `hoody agent sessions effort set --id <id> --effort <level>` (`low|medium|high|xhigh|max`, `""` for the model's default), `hoody agent sessions verbosity set --id <id> --level <level>` (`normal|concise|terse|minimal`), `hoody agent sessions agent set --id <id> --agent <profile>`, `hoody agent sessions hoodyenv enable --id <id>` / `hoody agent sessions hoodyenv disable --id <id>`.

- The Hoody environment puts `HOODY_*` variables into the session's bash, among them `HOODY_TOKEN`, the person's platform token: every command of that session can read it, so switch it on only when the task needs the platform.
- An agent profile is a name from `hoody agent definitions list`; one that pins a model moves the session to it. `bot`, `orchestrator`, `freehand`, `script-writer` and `github-installer` are `400 bad_request`.
- **While a gate is open, an effort or agent change answers 200 with `deferred: true` and is LOST**, not queued: send it again after the turn.

**A model that is not in the catalogue** (your own model server or a company gateway that speaks OpenAI Chat Completions, OpenAI Responses or Anthropic Messages on a public HTTPS address): add a custom provider, then store its key, then use `<id>/<model>` wherever a model is chosen. Example 2 is the full run.

- `hoody agent providers create` takes `--id`, `--endpoint` (the base URL) and one `--models model=<name>` per model. A key never goes in the create command. The id is 1-40 lowercase letters, digits or inner hyphens and cannot change later; `--model-prefix` must equal it (leave it out).
- `--wire-format` is `chat_completions` (default), `responses` or `messages`; `--auth-scheme` follows it (`bearer`, or `x-api-key` for `messages`).
- A change applies at once, without a restart; an open session on one of its models picks it up before its next turn. Built-in providers cannot be changed or deleted (`409 provider_builtin`), nor one from a project's providers file (`409 provider_not_managed`).

### 6. Skills, memory, to-dos, workflows, profiles, loops

**Skills.** `hoody agent skills list` shows each skill's enabled and trust state. From the hub: `hoody agent skills hub search` → `hoody agent skills hub preview` (read what it contains) → `hoody agent skills hub install` with the preview's `--package-digest`.

- **An install writes third-party code to disk and trusting it lets that code run; both take effect at once, with no confirmation:** ask the person first.
- The code of a skill that was installed, written by the agent or comes with a project runs only after `hoody agent skills trust --root-dir <root_dir> --rel-dir <rel_dir>`; `hoody agent skills untrust --root-dir <root_dir> --rel-dir <rel_dir>` takes it back. One you put into the agent's own skills folder by hand counts as trusted: both calls answer 404 `skill not found` for it.
- Switch one on or off by name: `hoody agent skills enable --name <name>`, `hoody agent skills disable --name <name>`.

**Memory** belongs to a project; name it in every call. `hoody agent memory search --project <project> --query "<text>"` (hybrid recall), `hoody agent memory items list --project <project>`, `hoody agent memory items get --id <id>`, `hoody agent memory items create --project <project> --content "<text>"`, `hoody agent memory items update --id <id> --content "<text>"`.

- **A delete (`hoody agent memory items delete --ids <id>`) is for good and is NOT limited to the project:** it removes every id you give, in any project. Delete only records you listed and the person wants gone.
- `503` (`store_unavailable` while the store warms up, `service_unavailable` when the realm's memory is not connected) means not ready: retry, do not read it as "nothing found". It stays so on an agent that is not signed in to Hoody (Prerequisites). More in Quirks.

**To-dos.** File one with `hoody agent todos create --title "<title>" --cwd <dir>` (the directory is required), then `hoody agent todos list`, `hoody agent todos get`, `hoody agent todos archive` (it needs the to-do's revision). Filing one also starts a short model pass over the inbox: some seconds later priority and labels are set and the revision is higher, so read it just before you change the to-do.

- **These start an autonomous run that spends model budget, with no confirmation:** `hoody agent todos start` (one worker), `hoody agent todos triage` (an LLM pass over up to 10 inbox to-dos), `hoody agent todos proposals approve` (starts the proposed worker) and `hoody agent todos messages send` (a message that wakes the worker). Only for work the person asked for. For a plain note use `hoody agent todos comments create`; `hoody agent todos proposals deny` starts nothing.
- Their job says `succeeded` as soon as the work is dispatched. The outcome is on the to-do itself (`hoody agent todos get`: state and timeline). `hoody agent todos cancel` aborts a run.
- Change fields or the state with `hoody agent todos update --id <id> --revision <n> --state ready`: the states are `inbox`, `ready`, `blocked`, `review`, `done`, `dropped` (`in_progress` only through a claim or a start). `done` is reached only from `review`; put away one that nobody will work on with `dropped`. A move that is not allowed is 400 `invalid transition`. The revision is the to-do's own, from `hoody agent todos get`; a stale one is `409 todo_conflict`.
- **`hoody agent todos archived purge` deletes for good**, with no confirmation, every to-do of the realm archived more than 90 days ago (or with no readable archive time); `read_only: true` ones stay. Only when the person asked for it.

**Workflows** (saved step graphs). Save one, then run it:

```bash
hoody agent workflows set --name check-host --expected-absent \
  --definition '{"entry_point":{"id":"check"},"steps":{"check":{"type":"bash","command":"echo hello"}}}' &&
hoody agent workflows start --name check-host     # opens a session and runs it; prints session_id and job_id
```

- **Without `--expected-absent` a save REPLACES a workflow of the same name.** To change one, read it with `hoody agent workflows get --name <name> --include-revision` and send `--expected-revision`. `hoody agent workflows delete` removes your workflow for good: only one you made or were asked to remove.
- Steps are an object keyed by step id; a step names what follows in `next_steps`, and one without it ends the run.
- A run started this way that parks a gate while nobody is attached is cancelled after 5 minutes: attach to its session, or start it with `--headless` (gates are then decided without a person). A start is never deduplicated: after a lost answer look in `hoody agent workflows runs list` before you start it again.
- On a live session: `hoody agent sessions workflows start --id <id> --workflow <name> --prompt "<input>"` returns a JOB. Poll `hoody agent jobs get` for `status` and `run_id`, then follow the run with `hoody agent workflows runs get`; `hoody agent workflows runs cancel` stops it and `hoody agent workflows messages send` (it takes the SESSION id) feeds it text. A job that fails with `run_id` null never started a run (a missing input, a blocking hook, no model): read its result. The session's stream also shows the run's events.

**Profiles** (named agents). `hoody agent definitions list`; read the source with `hoody agent definitions source get`, edit it, write it back with `hoody agent definitions source set --name <name> --content "<text>" --expected-revision <rev>`. The revision is the read's: a stale one is `409 revision_conflict` and nothing is written; without it the save overwrites whatever is there. To make a session USE a profile see workflow 5.

- **Empty means "everything", not "nothing":** `hoody agent definitions tools set --name <name> --tools ""` allows ALL tools. For no tools at all add `--none`. An empty model in `hoody agent definitions model set` returns to the default model.
- A tools list is only the base list; to allow exactly the listed tools, set `strict_tools: true` in the profile's frontmatter through its source (there an empty list grants only the harmless special tools).
- `hoody agent definitions delete` removes your profile and `hoody agent definitions reset` discards every local change of a shipped one, both for good: read the source first and keep it. More in Quirks.

**Loops** (a prompt that fires again and again on a live session, spending budget each time). Always set a limit: `hoody agent loops create --session-id <id> --prompt "<text>" --interval 10m --max-runs 12`; stop it with `hoody agent loops delete --session-id <id> --loop-id <loop_id>`.

- The interval is at least 60 seconds, and at most 8 loops are active per agent. Without a run limit a loop stops after 50 runs; without `--max-cost-usd` its cost is not limited. A stop condition is `--stop-when-kind` with its `--stop-when-…` flags, a time limit `--max-wall-ms`, an expiry `--expires-in 2h`. A cost limit never stops a loop on a Claude Code session: use the run limit there.
- A loop is gone when its session closes or the agent restarts.
- **A later change of the budget replaces BOTH limits** (cost and time): send both, an omitted one becomes unlimited. One `hoody agent loops update` carries one thing only: paused, the expiry, or the budget (else 400). `hoody agent sessions loops list` lists them, `hoody agent loops runs start` fires one now.

### 7. MCP servers

`hoody agent mcp list --session-id <id>` shows the merged config, the settings files behind it and each server's live state (connected, tool count, recent stderr). Add only servers the person asked for: a `stdio` server is a program the agent starts. Every write takes two steps:

1. **Mint an intent:** `hoody agent mcp writeintents create --session-id <id> --op upsert --scope project`. The op is `upsert`, `delete`, `set_enabled` or `import`; the scope `user`, `project` or `local` (omitted: `user`, or `project` when the session has no user layer, which is usual on a computer: read the target path in the answer). It returns a single-use `nonce` and the hash of the current `mcp_servers`.
2. **Write with both:** `hoody agent mcp upsert --session-id <id> --nonce <nonce> --expect-hash <hash> --scope project --name docs --server-type http --server-url https://mcp.example.com/mcp`; for a program `--server-type stdio --server-command <program> --server-args <arg>`. The same two values go with `hoody agent mcp delete`, `hoody agent mcp enable`, `hoody agent mcp disable` and `hoody agent mcp import`. A settings file that does not exist yet takes the hash of the empty list, which step 1 returns.

- Then read `servers[].connected` in the answer: a server that failed to connect still answers 200.
- A hash that no longer matches means someone else changed the file: read, mint a new intent and try again. A nonce is good for one write, of that op and scope only.
- Delete and disable cut the server off in EVERY live session at once, in the middle of a turn too; disabling keeps its credentials.
- **Someone else's config:** `hoody agent mcp import --preview` (with `session_id` and `document`) writes nothing and needs no nonce; then `hoody agent mcp import` with a nonce for `import`. Imported servers arrive DISABLED: enable each one.
- After editing a settings file by hand, or to revive a dead server: `hoody agent mcp reconnect`. Healthy unchanged servers are not restarted.

### 8. Speech and voice

**Every speech call is billed**, a repeated or streamed one again, so do not replay one automatically. Example 3 runs the first three.

- **Models:** `hoody agent audio models list` (`--capability tts` or `--capability stt`) with formats, rates, languages and `available`; `hoody agent audio voices list` for one model's voices. Without a model a call uses the agent's audio setting, else the Hoody AI voice model (on by default).
- **Text to speech:** `hoody agent audio speech create --input "<text>" --response-format mp3 --out-file hello.mp3`: at most 4096 characters.
- **Transcribe** a wav or mp3 (at most 16 MiB and 600 seconds): `curl -sS -X POST "${K%/}/api/v1/agent/audio/transcriptions" -F file=@recording.wav` with `K=$(hoody open agent --url)` (an upload has no CLI command) answers `{ text }`.
- **Spoken message to a Bot:** `curl -sS -X POST "${K%/}/api/v1/agent/bots/<bot>/messages/audio" -H 'Idempotency-Key: <key>' -F file=@recording.wav` transcribes it and queues the text like a typed message.
- **Talk to a Bot live:** `hoody agent bots voice connect --id <bot>` records the microphone and plays the reply with the audio programs already installed (push-to-talk by default, `--mode vad` for hands-free, `--audio-output none` for text replies). `--in-file question.wav --once` sends one 16-bit PCM mono WAV (8000, 16000, 24000 or 48000 Hz) and exits 0 when the answer arrived and neither its turn nor its speech failed, else 1 with the reason (2 when flags conflict or no computer is selected). `--doctor` checks the Bot's speech settings and the local audio. One connection controls a Bot's voice at a time: `409 voice_busy` unless you ask to take over, which cuts the other one off. An OpenAI Realtime client or a Twilio phone call can be that connection too. The frames and close codes of all three are under Quirks.

## Quirks & gotchas

- **Access is decided by the computer's proxy permissions, not by the kit.** It asks for no bearer header. 403 `forbidden` — Refused by the Source IP Guard: Hoody Kit programs are reached through their URLs only.
- **The agent's shell has the computer user's own sudo.** Its bash tool can use sudo exactly as `user` can without a password: with the default passwordless sudo it can `sudo apt-get install`, `sudo systemctl enable --now` a unit and so on; where a password is required it has none. While it can sudo, a session's directory scope `--dir-scope home` limits the file tools but NOT bash. To take sudo away from the agent, take passwordless sudo away from `user` (`SKILL-CLI.md` § Default user); it keeps everything else `user` has, such as Docker through the `docker` group.
- **Signing the agent in** (`hoody agent login`): the token must be an API token of this computer's owner, created from a signed-in session (not a session login, not a token made by another token), with the full login grant and valid for more than 15 minutes; otherwise 403 (`login_not_for_this_box`, `login_grant_insufficient`, `login_expiring`). 201 `installed` on an agent with no login (it adopts local sessions and to-dos without an owner); 200 `renewed` replaces the stored token of the SAME account. Another account is `409 agent_login_conflict`; `"replace_dead_login":true` in the body of `POST /api/v1/agent/hoody/auth/bootstrap` replaces it only when the platform no longer accepts it. A login from the environment is never replaced (`409 credential_present`). Over HTTP the body must be `application/json`; a deployment may require a `capability` or turn the route off (both 404).
- **Settings take a JSON patch.** `hoody agent settings update --patch '{"model":null}'` (or `--patch @patch.json`, or `--patch @-` from standard input) merges the top-level keys of the patch into the home `settings.json`: a key you send replaces its WHOLE stored value, nested objects included; `null` deletes the key while the string `"null"` is stored as text; `"a.b"` is one key, not a path. These answer `403 settings_key_protected`: `deny_list`, `deny_urls`, `features`, `allowed_directories`, `hooks`, `disableAllHooks`, `disable_all_hooks`, `mcp_servers`, `tools`, `rules`, `rules_timeout_ms`, `shipped_hooks`, `exec_trust`, `audio`, `hoody`, `hoody_skills_source`. The default speech models are not set this way. A `model` other than `null` is 400: pin a model with `hoody agent definitions model set` or `hoody agent sessions model set`.
- **A chat nobody has named gets its title from the agent** after its first finished exchange (`event.session_renamed`). A name set with `hoody agent sessions rename --id <id> --name "<title>"` is never replaced; an empty name asks for a new title. Turn titles off with `hoody agent settings features update --features session_titles=false`. The setting `session_title_model` (`provider/model`) picks the model; without it each chat uses its own (a Claude Code session uses Hoody's helper model, a fusion chat gets no title). Daemon-managed sessions and a Bot's own sessions are not titled.
- **`--definition` (`workflows set`), `--patch` (`settings update`), `--params` and `--payload` take one JSON document**: inline (`--definition '{"entry_point":…}'`), from a file (`--definition @workflow.json`) or from standard input (`--definition @-`, for one flag of a command). `fusions set` takes typed flags instead: `--spec-name`, `--spec-method`, one `--spec-members spec=<model>,role=<role>` per member (or the whole list as one JSON array), and settings such as `--spec-params-rounds`. `models get --model` takes a plain model spec such as `acme/llama-3.3-70b`.
- **Bare `hoody agent` is `hoody hub`**: it opens the Hub on the page the last run ended on (else Home). A computer given (an id or a name, as the argument or with `-c`) is checked first, but the Hub does not open on it. The former `open` subcommand of `hoody agent` is refused (exit 2, naming `hoody hub`).
- **Two realm flags.** `--agent-realm <id|global>` picks the agent's realm. The global `--realm` picks the platform API host that resolves `-c`; on the realm-scoped agent commands (Bots, sessions, gates, loops, to-dos, workflow runs, changes, stop) an explicit `--realm global` or `--realm <24-hex-id>` also scopes the request, and `--realm all` lists every served realm on their list commands. The two disagreeing is refused before anything is sent. A saved or environment realm is not forwarded this way, except by `hoody agent bots voice connect` (its `--doctor` included), which has no `--agent-realm`: use `--realm` there. A route that serves only the active realm answers 400 `realm_scope_unsupported`.
- **Memory, the rest.** `hoody agent memory graph get` reads the relation graph. `hoody agent memory enable` / `hoody agent memory disable` turn capture on or off for the realm you name (none named: the global one and the agent's current one, not the others), and `hoody agent memory flush` writes pending captures so that later reads include them. The realm is `X-Hoody-Realm` or `?realm=` (`--agent-realm`), `global` or a realm id, by default the agent's current one; a realm this login does not serve is `404 not_found`, and an agent pinned to one realm refuses another with `400 realm_scope_unsupported`.
- **To-dos, the rest.** `hoody agent todos snooze` hides one until a time; `hoody agent todos claim` and `hoody agent todos release` hand one to a session and back. `hoody agent todos revision get` is a cursor for "did anything change", NOT the revision that an update needs.
- **Profiles, the rest.** `hoody agent definitions create`, `hoody agent definitions copy`, `hoody agent definitions rename`, `hoody agent definitions tools toggle`, `hoody agent definitions turnlimit set`. The `bot` profile (the one every Bot runs) takes only a model pin through `hoody agent definitions model set` (empty clears it), and a Bot's own model wins; every other write to it is `400 bad_request`. The default chat agent, and a shipped profile without an override of your own, cannot be deleted (`is_error: true`: reset it or write its source instead). In a realm with its own override of a shipped profile, a delete brings the shipped version back. A reset needs a shipped version to go back to.
- **Hooks are shell commands that fire on the agent's events.** Every hook call needs a live session. `hoody agent hooks upsert` saves a command; a saved one fires only after `hoody agent hooks trust`. `hoody agent hooks run` runs a command AT ONCE, and an inline command skips the trust check. Nothing asks for confirmation: do these only when the person asked. On a session with the approval policy `always` command runs are refused (`approval_policy_unsatisfiable`); `hoody agent hooks test` of a shipped hook runs nothing.
- **Hook writes need a nonce** from `hoody agent hooks writeintents create --session-id <id> --op <op> --scope <scope>`, single use, for that session, op and scope: `upsert` for `hoody agent hooks upsert`, `delete` for `hoody agent hooks delete`, `toggle` for `hoody agent hooks enable` / `hoody agent hooks disable`, `set_disabled` for `hoody agent hooks enable --all` / `hoody agent hooks disable --all`, `rules_set` for `hoody agent hooks rules set`. **Three of them reach further than they look:** a delete without the command removes EVERY command of that event and matcher; setting rules replaces ALL rules of that scope; disabling all in the user scope turns every hook off. Rules and hooks are limits the person set: lift them only on request. `hoody agent hooks reload` without a session reloads every live one.
- **MCP listings hide only the values of `env` and `headers`** (`env_keys`, `header_keys` give the names). `url`, `command` and `args` come back as written, so keep a token out of them and treat a listing as sensitive. A write that carries the redaction placeholder is refused.
- **An MCP upsert merges field by field** over the entry of the same name: an omitted field, a secret included, keeps its value; a key of `env` / `headers` set to `null` is deleted and `{}` clears the map. Changing `type`, `command`, `args` or `url` clears `env` and `headers` unless the same request sends them again. Other live sessions reconnect in the background, and one in the middle of a turn gets new tools at its next turn.
- **An MCP import is all or nothing:** one bad entry aborts it, and so does a document that mixes the formats it knows (hoody `mcp_servers`, Claude/Cursor `mcpServers`, VS Code `servers`). The preview shows each entry as it would be stored: a missing `type` becomes `http` when there is a `url`, `${env:VAR}` is translated in `env` and `headers` only, an env-file setting is dropped with a warning.
- **A Bot URL follows the Bot's `uid`, not its id:** after a delete and a new create under the same id, callers get 403 `bot_disabled` until the owner points the URL at the new Bot with `repoint`. Bot URLs belong to `api`, and only the project owner can manage them.
- **Audio formats.** `--response-format` of speech is `mp3`, `wav` or `pcm` (16-bit little-endian mono, no header); omitted: `wav`, or `mp3` when the model gives neither wav nor pcm. A format, a voice instruction or a speed the model lacks is refused `400` before any paid call. Some models also transcribe webm, ogg, m4a or flac on the plain call (`opaque_formats`): their length is not checked, and without a reported duration the model's MAXIMUM is billed. Omit `--model` in `hoody agent audio voices list` for the voices of every available model except the Hoody AI ones, which are listed only when named. The realm header names the realm that is billed; the cwd, config-dir and computer headers are `400 realm_scope_unsupported`.
- **Transcription options.** Form fields: `file`, `model`, `language`, `prompt`, `response_format` (`json` by default; `text` is the plain transcript; `verbose_json` adds `language`, `duration` and `segments` when the model gives them).
- **Streamed speech and transcription (SSE).** `POST /api/v1/agent/audio/speech/stream` and `POST /api/v1/agent/audio/transcriptions/stream` on the kit URL (no CLI command), for models that stream. Speech: `speech.audio.delta` frames with base64 audio, then `speech.audio.done` with `usage`; `pcm` or `mp3` only (`wav` is `400`; default `pcm` where the model gives it). Transcription: `transcript.text.delta`, then `transcript.text.done` with the whole text; wav and mp3 only. A failure before the first frame is an ordinary JSON error, after it an `error` frame; a `: ping` comment comes every 25 s.
- **Spoken Bot messages.** 202 `{ message_id, state, turn_id?, transcript }`, with `state` `posted`, `queued` or `dropped`. `dropped` (`reason` says why) will never be posted and that key keeps answering so: send the recording again under a NEW key. No speech in it: 200 `{ no_speech: true }`, nothing queued or billed. The same key with the same audio, language and speech-to-text settings of the Bot (model and prompt) returns the same message without a second transcription; with any of them changed it is `422`. A failed transcription stores nothing, so a retry transcribes (and bills) again. At most 4 recordings per Bot are transcribed at once (`503 speech_busy`; `429 speech_busy` when too many wait on one key); `409 bot_deleted` or `bot_reset`: the Bot went away first. The Bot's speech settings (`tts_model`, `stt_model`, `voice`, `language`, `speed`, `speak_wakes`, `speak_gates`) choose the models and the voice.
- **Voice readiness check** (`hoody agent bots voice connect --id <bot> --doctor`, or `GET /api/v1/agent/bots/{id}/voice/check`) answers 200 either way with `{ ready, speak, stt, tts, max_utterance_secs, diag_id? }`; a part that is not `ok` carries `code`, `reason`, `message`, `retryable` and, when known, `retry_after_secs`. It looks at the Bot's own model, else the agent's audio settings, else the Hoody AI voice model; it runs no inference, bills nothing, takes at most 6 s, and is no promise that the provider will answer. The agent has it when `GET /api/v1/agent/version` lists `bot_voice_check` as `supported` and `available`. `require=stt`, `require=tts` or `require=stt,tts` on the voice URL runs the same check before the upgrade: `400 bad_request` for a voice or language the model does not offer, else `503 speech_unavailable`, the result in `details`; a refused check takes nothing over.
- **Voice socket, audio frames** (`GET /api/v1/agent/bots/{id}/voice`, subprotocol `hoody.voice.v1`). From the client: one byte `0x00`, a big-endian unsigned 32-bit sequence number, then 20 to 200 ms of audio in `in_format` (`pcm16` default, `pcmu`, `pcma`) at `in_rate` (8000, 16000 default, 24000 or 48000). From the agent: one byte `0x01`, a big-endian unsigned 32-bit output number, a big-endian unsigned 32-bit sample offset, then 16-bit little-endian PCM at `out_rate` (default 24000). An utterance is at most 60 seconds, or the model's limit when lower. A `pcm16` frame of an odd byte length, a gap in the sequence, or audio faster than 1.5 times real time over 2 s counts as lost: the utterance ends `rejected: frame_loss` and the connection stays open.
- **Voice socket, JSON frames** (a `type` each). On your own socket `mode` is `vad` by default (the agent hears when the user starts and stops), while the CLI command defaults to `ptt`; in `ptt` only audio between `ptt.down` and `ptt.up` counts. The client sends `input.commit`, `ptt.down` / `ptt.up`, `output.cancel`, `playback.mark` (with `play_lead=true`, at least every 500 ms while playing), `own_gate.decide` / `own_gate.answer`, `text`, `ping`. The agent sends `session` first, then `vad.start` / `vad.end`, `transcript.partial` / `transcript.final`, `reply.provisional` / `reply.invalidate` / `reply.final` / `reply.diverged`, `output.start` / `output.end` / `output.stop`, `cancel.result`, `gate.announced`, `own_gate.pending` / `own_gate.resolved`, `busy`, `error`, `takeover`, `pong`.
- **Voice socket, replies.** A spoken message counts once the Bot's log shows it. Only replies to this connection's own messages are spoken (with `speak_wakes` also the Bot's own ones); every reply's text arrives in `reply.final` (cut at 64 KiB with `truncated: true`; the log has it whole). `own` there is `true` or `false` for "answers a message of this connection" (so `false` for one sent before a reconnect) and absent when the connection cannot tell: match `turn_id` and your `message_id` in the log in both cases. `speak=false` gives text-only replies (`spoken: false`): no synthesis is billed, speech-to-text still is; with `require=tts` it is `400`. Voice never answers a delegate's approval or question: decide it on screen or by typing. The Bot's OWN gates report in `own_gate.resolved`: `applied`, `resolved`, `stale`, `unavailable`, `not_offered`, `no_pending_gate`, `stale_gate`, `gate_cancelled` or `decision_unconfirmed`.
- **Voice socket, failures and close codes.** A speech failure is `error { code, reason?, message, diag_id?, retryable, retry_after_secs? }` on `transcript.final` (`failed`, or `rejected` `stt_suspect`), on `reply.final` (`reason` `tts_failed` or `tts_incomplete`) or, for a spoken gate announcement, on an `error` frame `service_unavailable`; the connection stays open. Close 1000: closed by the client, 10 minutes without a frame from the client (send `ping`), a takeover, or the Bot deleted or suspended. 1001: the Bot stopped. 1002: no subprotocol. 1008: a malformed frame, more than 50 text frames a second after a burst of 100, an audio frame outside 20 to 200 ms, a `playback.mark` past the audio sent. 1009: a frame over 64 KiB. 1011: a write failed, no voice memory left, or an internal error.
- **OpenAI Realtime client as the Bot's voice:** `GET /api/v1/agent/bots/{id}/realtime` upgrades to a WebSocket with the OpenAI Realtime protocol (GA event names) (no CLI command). A client that takes only a base URL uses the `urls.openai` of `hoody agent bots get`, plus `/realtime` (`…/api/v1/agent/bots/<realm>/<bot>/v1/realtime`). Client events: `session.update`, `input_audio_buffer.append` / `.commit` / `.clear`, `conversation.item.create` / `.delete` / `.retrieve` / `.truncate`, `response.create`, `response.cancel`; `session.created` comes first. Input is `audio/pcm` (24000 Hz, 16-bit little-endian, the default) or `audio/pcmu` / `audio/pcma` (8000 Hz). With `server_vad` the agent answers by itself; without turn detection the client commits and sends `response.create`. A user item reaches the Bot once, by its id, for ever, so a history replayed on reconnect is not sent again; at the Bot's limit (`realtime_items`) a new item is refused and the connection closed. Close 1008: changing an item already sent, a binary or non-JSON frame, a frame over 1 MiB, more than 50 control events a second after a burst of 100, audio faster than 1.5 times real time. `409 voice_busy` unless `?takeover=true`.
- **A phone call as the Bot's voice:** `GET /api/v1/agent/bots/{id}/twilio` is the WebSocket URL for Twilio's `<Connect><Stream>` (one Media Stream, μ-law 8000 Hz mono) (no CLI command; follow the call's effect with `hoody agent bots logs stream --id <bot>`). **Set a proxy permission rule on the agent before you give Twilio this URL.** What the caller says is cut into utterances and posted to the Bot; the reply comes back as 20 ms media frames with one `mark` per spoken segment, and speaking over it stops it (`clear`). A `stop` event or the end of the call drops the utterance still being spoken. DTMF digits are ignored; gates are never announced or answered by voice. A second controller is closed with `1008` unless the `start` event's custom parameter, or the URL, says `takeover=true`. Live Twilio accounts are not supported in this release.

## Common errors

- **A turn that never ends** usually waits at an open gate or question (workflow 4). `auto_approve` answers only confirm gates, and auto-reply only the questions of its own rounds; a `human_only` gate waits for a person.
- **`quota_wait_too_long` or `rate_limit`** ends a turn (`event.error.code`, and `agent_done.error_code`). For the first, wait `retry_after_secs`, then send the message again. That field may come with other failed model requests too: honor it when it is there, do not count on it for `rate_limit`.
- **The turn fails at once without a usable model.** `hoody agent providers list` lists every provider, set up or not; ask `hoody agent providers auth status` for `ready` before you prompt (`no_auth_ready` is a passwordless one).
- **Not found after a close:** the session is no longer live; attach it again (workflow 2). After its saved conversation was erased only a new session works.
- **Custom provider refused:** a base URL that is not a public `https` address, or carries a user name, password, query or fragment, is `422 provider_invalid` (`details.field` `base_url`). It is checked again at every connection: a name that later resolves to an internal address fails the model request (`502 upstream_error`). Repeating a create without an `Idempotency-Key` is `409 provider_exists`; the same key with another body is `422 idempotency_key_reused`. After a delete, open sessions on its models fail with `session_unconfigured` until you switch them, and profiles and Jev settings that name one fail too.
- **`hoody agent mcp test` (`POST /api/v1/agent/mcp/probe`) is always refused here** (`403 human_only`), because it would start a program or call a URL. Save the server with `hoody agent mcp upsert` and read `servers[].connected` instead.
- **An MCP write without a nonce or hash, or with one for another op or scope, is refused**; a stale hash is a conflict, never a silent overwrite. Every retry needs a new nonce.
- **`hoody agent workflows delete` of a built-in workflow you never changed is refused** (`is_error: true`); `hoody agent workflows hide` takes it out of the list and `hoody agent workflows unhide` brings it back. Deleting your changed copy of a built-in one brings the shipped version back (at once in a scoped realm, else at the next restart of the agent).
- **`hoody agent memory consolidate` (`POST /api/v1/agent/memory/consolidate`) spends model budget and cannot be undone: ask the person first.** It needs a nonce from `hoody agent memory writeintents create --op consolidate --project <project>`, then `hoody agent memory consolidate --project <project> --nonce <nonce>`; without a valid one it is `409 write_intent_invalid`, and every try spends it (it also expires after a few minutes). 200 means queued, not finished. `503 consolidate_unavailable`: the queue is full or memory is off; try later with a new nonce.
- **Background tasks of a session** outlive `hoody agent sessions turns cancel`. `hoody agent sessions tasks list` and `hoody agent sessions tasks transcript get` also work on a closed session and after a restart (`source` is `live` or `store`, `complete` says whether the saved result is final; omit `--after-seq` for the whole transcript; a value returns later entries and again every entry still open, so replace by `seq`, do not append). `hoody agent sessions tasks cancel` and `hoody agent sessions tasks cancel --all` need a live session and stop tasks for good. A task never resumes after a restart; one that ran when the agent was killed left no transcript (404).
- **Speech calls:** `413` a recording over 600 seconds (`audio_too_long`) or 16 MiB; `415` an audio type the model does not take; `422` the model is unavailable or the input refused, `422 speech_not_configured` when no model is named or set and the Hoody AI voice model is switched off; `502` / `504` the provider failed; `503 speech_unavailable` with `details.reason` (`no_credentials`: the provider has no key; `relay_*`: the Hoody AI voice model could not serve it, another model may); `503 speech_busy` or `429` (`rate_limited`, `speech_busy`, `idempotency_keys_exhausted`): wait `Retry-After`; `429 speech_quota_exceeded`: the speech budget is spent for now. A retry is a new, billed call, except a spoken Bot message sent again with its `Idempotency-Key`.

## Related namespaces

- `terminal`, `exec` — run commands and scripts without an LLM; `cron` — run something on a schedule.
- `files` — read and write files directly. `notes` — shared documents.
- `api` — computers and billing, and `botUrls`, which gives a Bot a public URL.

## Examples

`-y` / `--yes` only skips the CLI's question: use it on what you made here or what the person asked for. Name the computer once with `export HOODY_COMPUTER=<id>`, or with `-c` on every command.

### 1. Create a Bot, message it, follow its replies, forget, delete

**Goal:** run a Bot end to end. `guardrails` are limits on the work (for the Bot and every delegate it opens), not instructions. A Bot lives in one realm, chosen with `X-Hoody-Realm` (`--agent-realm`), by default the agent's current one.

This Bot has guardrails, so its `--guardrail-check` (`strict` by default) needs the guardrail checker, Jev. Jev uses the model `jev.model` names, else the default model of a provider whose key is set; without either every dispatch is refused and the Bot says which key is missing (`hoody-ai/hoody-decide` needs no key, but is used only when you name it: workflow 1). `lenient` also refuses work that may break a guardrail, and lets work through unchecked only when the check cannot be made; `off` skips the check.

**Step 1 — create.** `409 bot_exists` means `release-bot` is already there: unless you made it, stop and take another id, because the steps below change and delete it. The first line stops when the guardrail checker is not ready: then the Bot would start nothing, and step 3 would wait for a result that never comes.

```bash
hoody agent jev settings get -o json | jq -e '.effective.usable' >/dev/null || { echo 'guardrail checker not ready: see above' >&2; exit 1; }
hoody agent bots create --id release-bot --name 'Release bot' \
  --role 'Ships the weekly release.' --guardrails 'Never push to main.' || exit 1
```

**Step 2 — message it.** The answer is 202 `{ message_id, state }`: `posted` (with `turn_id`) once the Bot took it, or `queued`: it goes out when the Bot is free. The key makes a retry safe: the same key and text never queue it twice.

```bash
hoody agent bots messages send --id release-bot --idempotency-key staging-check-1 \
  --text 'Check the staging build and tell me if it is green.'
```

**Step 3 — follow the replies.** The stream carries finished log rows only: first a `state` frame (the Bot), then `row` frames, also `lagged`, `archived` and `end`; it stays open, so stop it yourself. A reply is one row with role `bot`, written when the turn ends; a turn without reply text writes none. The reply to your message has `trigger: "human"` and mostly says what was started; the result follows in a `bot` row with `trigger: "wake"`. Resume with `since`. To read without streaming, page the log: pass `next_since` back as `since` while `has_more` is true. The Bot's `session_id` is empty until its first message and changes on a reset.

```bash
hoody agent bots logs get --id release-bot --since 0
hoody agent bots logs stream --id release-bot
```

**Step 4 — forget or reset, when you need it.** Clearing the conversation moves the log to the archive; the Bot keeps its settings and delegates. A reset does that and starts a new session, which is how a changed model takes effect; the old session is not closed. Neither deletes the archive; `hoody agent bots archive clear` does, for good. The lines are commented out: run one only on a Bot you made, or when the person asked for it.

```bash
# hoody agent bots conversation clear --id release-bot --yes
# hoody agent bots reset --id release-bot --yes
```

**Step 5 — delete.** This cannot be undone: the Bot goes with its log and archive, its working delegates are stopped (best effort), and a public URL on it stops answering. Its session and its delegates stay listed under the sessions: a delegate can be continued directly, the Bot's own session only as a fork. Skip this step if you go on with Example 3, 4 or 5.

```bash
hoody agent bots delete --id release-bot --yes
```

### 2. Add a custom provider, store its key, use its model

**Goal:** connect an OpenAI-compatible endpoint and run a session on one of its models. The provider id is `acme`; its model is chosen as `acme/llama-3.3-70b`. Replace `https://api.acme.example/v1` with your provider's real https base URL: create resolves the host and refuses one that does not resolve (`422 provider_invalid`).

**Step 1 — create it.** The id, the base URL and the models are required; the reply carries each model's `spec`. `409 provider_exists` means `acme` is already there: stop or take another id, because the next steps replace its key and delete it. The `Idempotency-Key` makes your own retry answer with the provider the first try created.

```bash
hoody agent providers create --id acme --endpoint https://api.acme.example/v1 \
  --models model=llama-3.3-70b,context_window=131072 --idempotency-key acme-create-1 || exit 1
```

**Step 2 — store its key.** The key has its own route and is never returned.

```bash
# acme-key.txt holds the key (a Bot's shell has no keyboard); while this runs, other programs of this machine can read it
hoody agent providers apikey set --id acme --api-key "$(cat acme-key.txt)"
```

**Step 3 — use its model.** Create a session with the model `acme/llama-3.3-70b` or switch an open one to it (workflow 5 has both calls); `hoody agent definitions model set` pins an agent profile.

**Step 4 — change or remove it.** An update names only what changes (models and headers replace the whole list or map; the id is fixed). **The stored key stays and is sent to the new address**, so name only a host you trust with it. A delete also removes the stored key when it was stored for this provider (`api_key_removed` in the result), and sessions, profiles and Jev settings on its models fail until you switch them: delete only a provider you added here.

```bash
hoody agent providers update --id acme --endpoint https://eu.api.acme.example/v1
hoody agent providers delete --id acme --yes
```

### 3. Speak a sentence, transcribe a recording, post a spoken message to a Bot

**Goal:** turn text into an mp3, turn `question.wav` into text, then send that recording to the Bot of Example 1 (run its step 1 first; step 5 deletes the Bot). Each call is billed.

**Step 1 — list the speech models and one model's voices.** Pick one that is `available` and whose `formats` include `mp3`. Hoody AI models list empty `formats` (resolved when the call is made) and can be tried anyway.

```bash
hoody agent audio models list --capability tts
TTS_MODEL='<an id from that list>'
hoody agent audio voices list --model "$TTS_MODEL"
```

**Step 2 — speak a sentence.** The whole audio comes back in one answer.

```bash
hoody agent audio speech create --model "$TTS_MODEL" --input "The staging build is green." --response-format mp3 --out-file hello.mp3
```

**Step 3 — transcribe a recording.** One wav or mp3 file, at most 16 MiB and 600 seconds; the language helps when you know it.

```bash
# A recording is an upload, which has no CLI command: post it over HTTP to the kit URL.
K=$(hoody open agent --url)
K=${K%/}  # the printed URL ends in /
hoody agent audio models list --capability stt
STT_MODEL='<an id from that list>'
curl -sS -X POST "$K/api/v1/agent/audio/transcriptions" -F file=@question.wav -F "model=$STT_MODEL" -F language=en
```

**Step 4 — give the Bot a speech-to-text model** (skip it to use the agent's own setting or the Hoody AI voice model). This REPLACES all speech settings of the Bot: send every field you want to keep. A model that cannot transcribe is `422 model_unavailable` (`details.reason: "not_stt"`) and nothing changes.

```bash
# `hoody agent bots update` has no flag for the speech settings: send them over HTTP.
curl -sS -X PATCH "$K/api/v1/agent/bots/release-bot" -H 'Content-Type: application/json' \
  -d "{\"speech\":{\"stt_model\":\"$STT_MODEL\"}}"
```

**Step 5 — post the recording to the Bot.** It is queued like a typed message (202 with `state` and `transcript`). The form takes `file` and `language` only; another field is `400`. Use a new key for each new recording. Follow the reply as in Example 1, step 3.

```bash
curl -sS -X POST "$K/api/v1/agent/bots/release-bot/messages/audio" -H 'Idempotency-Key: question-1' \
  -F file=@question.wav -F language=en
```

### 4. Give a Bot a public URL, hand out a key, call it, rotate, panic

**Goal:** let someone without a Hoody account talk to the Bot of Example 1 (run its step 1 first; use a Bot you made for this, not another one of the person). A **Bot URL** is a public address, `https://<label>.hoody.bot`, plus named keys (`hbk_…`) you hand out. **Whoever holds a key can make this Bot work on the person's computers, at the person's cost:** the person must have asked for the URL and for each key (one yes can cover the keys they named). Everyone holding a key shares ONE conversation with the Bot, which sees each caller under the key's name.

The URL belongs to the account: you manage it through `api` with a Hoody login, as the project owner (a member gets `403 BOT_URL_OWNER_ONLY`). A Bot has one Bot URL at most. `C` is the id of the computer whose agent runs the Bot. All doors a caller can use, the SDK caller client and the error codes are in the `## Bot URLs` section of the appendix.

**Step 1 — read the Bot's reference.** The URL is bound to the `realm`, `id` and `uid` the agent reports.

```bash
hoody --computer "$C" agent bots get --id release-bot -o json | jq '{realm, id, uid}'
REALM='<the realm it printed>'; BUID='<the uid it printed>'
```

**Step 2 — create the Bot URL.** It starts with no keys, so nobody can call it yet; web pages may call it too unless you create it with `--no-cors`. Choose your own label: 8 to 48 characters of `a-z`, `0-9` and single hyphens, starting with a letter and ending with a letter or digit. **A label stays taken for ever, even after its URL is deleted.** Without one you get a generated label (`hoody boturls label suggest` shows a free one). The Bot's realm must be `global` or one the computer belongs to. The answer carries the id (`bu_…`) and the `url`; without a usable Bot zone on the platform the create is refused.

```bash
hoody boturls create --computer-id "$C" --bot-realm "$REALM" --bot-id release-bot --bot-uid "$BUID" --label release-bot-team || exit 1
BU='<the bu_… id it printed>'; URL='<the url it printed>'
```

**Step 3 — wait until the change is applied.** Every write returns `propagation`; callers see the change about 11 seconds after its state is `applied`. Poll while it is `pending`, with a limit; `failed` needs a look at `propagation.failed_count`, not more waiting. Do this again after a new key, a rotate, a revoke and a panic. A new address can need a little longer to resolve: test it with the first key (`hoody boturls models list "$URL"`) before you hand it out.

```bash
hoody boturls get "$BU" -o json | jq '.propagation.state, .data.status'
```

**Step 4 — mint a key for one person.** The name (1 to 32 characters) is what the Bot sees; the expiry, an IPv4 allowlist and notes are optional; at most 20 live keys per URL. **The secret is in this answer only:** give it to its holder over a private channel, never in a chat log or an issue. With a login session on an account that has 2FA (and its API-key requirement on, the default), creating and rotating a key, a `repoint`, an update that turns the URL on, opens it to visitors, web pages or embedding, or changes its limits, and a key update that resumes the key or changes its expiry or allowlist also need a current code, else `400 OTP_REQUIRED`: pass `--otp-code <code>`. A code works once; an `hdy_` auth token needs none.

```bash
hoody boturls keys create "$BU" --name Dana --expires-at 2027-03-31T23:59:59Z   # prints the secret once
KID='<the key id it printed, bk_…>'
```

**Step 5 — call it as the person you shared it with.** No Hoody login. Use the URL the create returned: if the create failed, `release-bot-team.hoody.bot` is someone else's address and must not get your key. Over HTTP the key goes to `/v1/chat/completions` (any model name works), `/v1/responses`, `/v1/messages` or `/mcp`; `GET /` and `GET /SKILL.md` need no key and describe them. `ask` waits for a long answer.

```bash
# bot-key.txt: a file with the secret of step 4. On a terminal, without a file: read -rs HOODY_BOT_KEY && export HOODY_BOT_KEY
hoody boturls ask "$URL" "Is the staging build green?" --key-file bot-key.txt
```

**Step 6 — rotate, revoke, panic, delete.** Four separate tools, not a sequence; run the one you need.

- Rotate: a new secret for the same key; the old one stops working about 11 seconds after the change is applied.
- Revoke: ends ONE key for good, only the one the person names. To pause a key, disable it: `hoody boturls keys update "$BU" "$KID" --no-enabled`.
- Panic: turns the URL off and revokes EVERY key of every person, when they ask for it or a key has leaked. Work the Bot already started goes on (stop it in the agent). To open the URL again, enable it with an update and mint new keys.
- Delete: removes the URL; its label stays taken for ever. A later read is 404 `BOT_URL_NOT_FOUND` at once, which does not yet mean the removal is applied. Deleting the computer only detaches the URL (callers are refused) until you `repoint` it.

```bash
hoody boturls keys rotate "$BU" "$KID" -y    # prints the new secret once
# hoody boturls keys revoke "$BU" "$KID" -y  # revoke this key for good
# hoody boturls panic "$BU" -y               # emergency: ends every key
# hoody boturls delete "$BU" -y              # remove the URL
```

### 5. Let another program give the Bot work (a Hoody Exec script)

**Goal:** a webhook, a `cron` entry or an app sends one line of text and gets the Bot's reply and its result, without ever seeing the agent's URL. The script runs on the same computer, where the SDK is ready as the global `hoody`: no install, no login, no key in the code. `bots.ask` sends the message under the caller's key and waits for the first reply, which only says what the Bot started; the loop then waits for the report. The same key and text sent again never start the work twice. Needs the Bot of Example 1 (step 1).

**Step 1 — write the script.** The `// @token` line is its password: without it everyone who can reach the script's URL can make the Bot work. A name that is already taken is refused, not overwritten.

```bash
ASK_TOKEN=$(openssl rand -hex 24); echo "$ASK_TOKEN"   # note it now: callers send it, and later reads show [REDACTED]
SCRIPT=$(cat <<'JS'
module.exports = async (req, res) => {
  const { key, text } = req.body ?? {};
  if (!key || !text) return res.status(400).json({ error: 'send key and text' });
  const { bots } = hoody.agent, id = 'release-bot';
  const answer = await bots.ask(id, text, { idempotencyKey: key });   // the first reply: what the Bot started
  let report;
  for (const until = Date.now() + 600000; ;) {   // at most 10 minutes
    const { data: bot } = await bots.get(id);
    const { data: log } = await bots.getLogs(id, { since: answer.since });
    report = log.items.find((row) => row.role === 'bot' && row.trigger === 'wake');
    if (report || Date.now() > until || !(bot.turn_running || bot.queued || bot.working_delegates)) break;
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  res.json({ reply: answer.reply?.text ?? null, result: report?.text ?? null, turnState: answer.turnState ?? null });
};
JS
)
hoody exec scripts write ask-release-bot.js --if-not-exists --content "// @token $ASK_TOKEN
$SCRIPT" || exit 1
```

**Step 2 — call it.** Use one key per piece of work (a build number, a ticket id). The answer is `{ reply, result, turnState }`. `result` is the Bot's first report after your message: null when the reply was already the whole answer, or when the work took longer than 10 minutes. Then, and when the connection breaks, send the same key and text again to collect it. The report can also say that a delegate waits for an approval (workflow 4). `reply` is null when the Bot's turn ended without text (`turnState` says how). While a gate on the Bot's own session is open the call waits until the gate is answered. Give the Bot one piece of work at a time through this script, or the first report may belong to another one.

```bash
URL=$(hoody exec open --path /ask-release-bot --url)
printf 'Authorization: Bearer %s\n' "$ASK_TOKEN" | curl -sS -X POST "$URL" \
  -H @- -H 'Content-Type: application/json' \
  -d '{"key":"build-1042","text":"Build 1042 failed. Find out why and tell me."}'
```

## Reference

### `hoody agent` (357) — AI agent — sessions, prompting, models, skills, memory, todos, workflows

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody agent acp credentialimports apply` | destructive | Apply a Claude Code credential import preview by its token (an Antigravity one too) | `agent.acp.applyCredentialImport` | `hoody agent acp credentialimports apply --agent claude --preview-token <preview_token>` |
| `hoody agent acp credentialimports preview` | write | Preview importing Claude Code credentials into a computer; returns a preview token. Antigravity credentials too | `agent.acp.previewCredentialImport` | `hoody agent acp credentialimports preview --agent claude --source-kind host --target-computer <target_computer>` |
| `hoody agent acp disable` | write | Disable a delegated ACP agent | `agent.acp.disable` | `hoody agent acp disable --agent claude` |
| `hoody agent acp enable` | write | Enable a delegated ACP agent | `agent.acp.enable` | `hoody agent acp enable --agent claude` |
| `hoody agent acp filesyncs apply` | destructive | Apply a Claude Code file sync preview by its token | `agent.acp.applyFileSync` | `hoody agent acp filesyncs apply --agent claude --preview-token <preview_token>` |
| `hoody agent acp filesyncs preview` | write | Preview syncing Claude Code files into a computer; returns a preview token | `agent.acp.previewFileSync` | `hoody agent acp filesyncs preview --agent claude --mode file --path .claude/settings.json --source-kind host --target-computer <target_computer>` |
| `hoody agent acp model set` | write | Set the delegated ACP agent's model | `agent.acp.setModel` | `hoody agent acp model set --agent claude --model sonnet` |
| `hoody agent acp secrets set` | write | Store an ACP per-agent secret value | `agent.acp.setSecret` | `hoody agent acp secrets set --agent claude --secret <key> --value hello` |
| `hoody agent acp status` | read | Get BYOA ACP backend status | `agent.acp.getStatus` | `hoody agent acp status` |
| `hoody agent audio models list` | read | List the speech models (text-to-speech and speech-to-text) | `agent.audio.listModels` | `hoody agent audio models list --capability tts` |
| `hoody agent audio speech create` | write | Turn text into speech (audio bytes) | `agent.audio.createSpeech` | `hoody agent audio speech create --input <input> --response-format mp3 --speed 1` |
| `hoody agent audio voices list` | read | List the voices a speech model offers | `agent.audio.listVoices` | `hoody agent audio voices list` |
| `hoody agent bots archive clear` | destructive | Delete a Bot's archive | `agent.bots.clearArchive` | `hoody agent bots archive clear --id abc-123 -y` |
| `hoody agent bots archive get` | read | Read a Bot's archive | `agent.bots.getArchive` | `hoody agent bots archive get --id abc-123 --since 0 --limit 10` |
| `hoody agent bots channels chats delete` | destructive | Forget a chat | `agent.bots.channels.deleteChat` | `hoody agent bots channels chats delete --id abc-123 --channel-id <cid> --chat-id <chat> -y` |
| `hoody agent bots channels chats update` | write | Approve, mute or configure a chat | `agent.bots.channels.updateChat` | `hoody agent bots channels chats update --id abc-123 --channel-id <cid> --chat-id <chat> --state approved --acknowledge-group-readers` |
| `hoody agent bots channels create` | write | Connect a Bot to a chat app (Discord, Slack or Telegram) | `agent.bots.channels.create` | `hoody agent bots channels create --id abc-123 --kind discord --label my-label --bot-token <token> --settings-channel-lease` |
| `hoody agent bots channels credentials set` | write | Replace a channel's chat app credentials | `agent.bots.channels.setCredentials` | `hoody agent bots channels credentials set --id abc-123 --channel-id <cid> --bot-token <token>` |
| `hoody agent bots channels delete` | destructive | Delete one of a Bot's chat channels | `agent.bots.channels.delete` | `hoody agent bots channels delete --id abc-123 --channel-id <cid> -y` |
| `hoody agent bots channels get` | read | Get one of a Bot's chat channels | `agent.bots.channels.get` | `hoody agent bots channels get --id abc-123 --channel-id <cid>` |
| `hoody agent bots channels list` | read | List a Bot's chat channels | `agent.bots.channels.list` | `hoody agent bots channels list --id abc-123 --page 1 --limit 10` |
| `hoody agent bots channels pairing cancel` | write | Cancel a channel's pairing code | `agent.bots.channels.cancelPairing` | `hoody agent bots channels pairing cancel --id abc-123 --channel-id <cid>` |
| `hoody agent bots channels pairing create` | write | Make a pairing code for a channel | `agent.bots.channels.createPairing` | `hoody agent bots channels pairing create --id abc-123 --channel-id <cid> --make-home --owner` |
| `hoody agent bots channels principals add` | write | Pair a person with a channel by their chat app user id | `agent.bots.channels.addPrincipal` | `hoody agent bots channels principals add --id abc-123 --channel-id <cid> --platform-user <platform_user> --name my-resource --rights chat` |
| `hoody agent bots channels principals remove` | destructive | Unpair a person from a channel | `agent.bots.channels.removePrincipal` | `hoody agent bots channels principals remove --id abc-123 --channel-id <cid> --principal-id <principal-id> -y` |
| `hoody agent bots channels principals update` | write | Change a paired person's rights, name or language | `agent.bots.channels.updatePrincipal` | `hoody agent bots channels principals update --id abc-123 --channel-id <cid> --principal-id <principal-id> --rights chat --lang en` |
| `hoody agent bots channels settings get` | read | Read the settings shared by all of a Bot's chat channels | `agent.bots.channels.getSettings` | `hoody agent bots channels settings get --id abc-123` |
| `hoody agent bots channels settings update` | write | Change the settings shared by all of a Bot's chat channels | `agent.bots.channels.updateSettings` | `hoody agent bots channels settings update --id abc-123 --channels-paused --hide-secrets` |
| `hoody agent bots channels setup get` | read | Show how to get a chat app's credentials | `agent.bots.channels.getSetup` | `hoody agent bots channels setup get --id abc-123 --kind discord --name my-resource` |
| `hoody agent bots channels update` | write | Change one of a Bot's chat channels | `agent.bots.channels.update` | `hoody agent bots channels update --id abc-123 --channel-id <cid> --label my-label --enabled` |
| `hoody agent bots conversation clear` | destructive | Make a Bot forget its conversation | `agent.bots.clearConversation` | `hoody agent bots conversation clear --id abc-123 -y` |
| `hoody agent bots create` | write | Create a Bot (routing is SDK-only) | `agent.bots.create` | `hoody agent bots create --name my-resource --role admin` |
| `hoody agent bots delegates list` | read | List the sessions a Bot opened | `agent.bots.listDelegates` | `hoody agent bots delegates list --id abc-123 --state open --page 1` |
| `hoody agent bots delegates stop` | write | Stop one of a Bot's delegates now (--close also closes its session) | `agent.bots.stopDelegate` | `hoody agent bots delegates stop --id abc-123 --delegate-id <sid> --close` |
| `hoody agent bots delete` | destructive | Delete a Bot with its log and archive | `agent.bots.delete` | `hoody agent bots delete --id abc-123 -y` |
| `hoody agent bots files delete` | destructive | Delete a Bot file (its record stays as a tombstone) | `agent.bots.files.delete` | `hoody agent bots files delete --id abc-123 --file-id bf_7KQ2M9T4XW1HB3ZD -y` |
| `hoody agent bots files download` | read | Download a Bot file (--out-file names where; --variant preview gives an image's preview) | `agent.bots.files.download` | `hoody agent bots files download --id abc-123 --file-id bf_7KQ2M9T4XW1HB3ZD --variant original --out-file ./report.pdf` |
| `hoody agent bots files get` | read | Read a Bot file's details (name, kind, size, state) | `agent.bots.files.get` | `hoody agent bots files get --id abc-123 --file-id bf_7KQ2M9T4XW1HB3ZD` |
| `hoody agent bots files list` | read | List a Bot's files | `agent.bots.files.list` | `hoody agent bots files list --id abc-123 --limit 10 --state staged` |
| `hoody agent bots files upload` | write | Upload a file to a Bot (the bytes from --input or standard input; --name names it) | `agent.bots.files.upload` | `hoody agent bots files upload --id abc-123 --name my-resource --input ./local-file` |
| `hoody agent bots get` | read | Get a Bot: settings, pending gate, open delegates | `agent.bots.get` | `hoody agent bots get --id abc-123` |
| `hoody agent bots guardrails set` | write | Replace a Bot's guardrails | `agent.bots.setGuardrails` | `hoody agent bots guardrails set --id abc-123 --expected-revision 10 --guardrails <guardrails>` |
| `hoody agent bots list` | read | List the Bots | `agent.bots.list` | `hoody agent bots list --page 1 --limit 10` |
| `hoody agent bots logs get` | read | Read a Bot's log | `agent.bots.getLogs` | `hoody agent bots logs get --id abc-123 --since 0 --limit 10` |
| `hoody agent bots logs stream` | read | Follow a Bot's log (SSE) | `agent.bots.streamLogs` | `hoody agent bots logs stream --id abc-123 --since 0 --agent-realm global` |
| `hoody agent bots messages keys get` | read | Read a Bot message by the idempotency key it was sent with | `agent.bots.messages.getByKey` | `hoody agent bots messages keys get --id abc-123 --idempotency-key <key>` |
| `hoody agent bots messages send` | write | Post a message to a Bot | `agent.bots.messages.send` | `hoody agent bots messages send --id abc-123 --text Hello --files id=bf_7KQ2M9T4XW1HB3ZD --attachments 'type=image,media_type=<media_type>,name=my-resource,data=<data>'` |
| `hoody agent bots reset` | destructive | Give a Bot a new session | `agent.bots.reset` | `hoody agent bots reset --id abc-123 -y` |
| `hoody agent bots resume` | write | Resume the suspended Bots of a realm | `agent.bots.resumeAll` | `hoody agent bots resume` |
| `hoody agent bots update` | write | Change a Bot's settings (routing is SDK-only) | `agent.bots.update` | `hoody agent bots update --id abc-123 --expected-revision 10 --name my-resource` |
| `hoody agent bots voice connect` | action | Talk to a Bot by voice from this terminal: microphone in, spoken reply out, live transcript (long-running, Ctrl+C to stop) | `agent.bots.connectVoice` | `hoody agent bots voice connect --id chief` |
| `hoody agent changes get` | read | Change tokens for the Work lists | `agent.changes.get` | `hoody agent changes get` |
| `hoody agent changes stream` | read | Stream the change tokens (SSE) _(not listed in `--help`)_ | `agent.changes.stream` |  |
| `hoody agent completions create` | write | Run one tool-free model completion | `agent.completions.create` | `hoody agent completions create --model hoody-ai/hoody-free --system linux --messages role=user,content=Hello --settings-max-tokens 10` |
| `hoody agent completions create` | write | Stream the completion as it is produced | `agent.completions.create` | `hoody agent completions create --stream --model hoody-ai/hoody-free --system linux --messages role=user,content=Hello --settings-max-tokens 10` |
| `hoody agent computers list` | read | List computers in a realm (for binding) | `agent.computers.list` | `hoody agent computers list --page 1 --limit 10` |
| `hoody agent definitions copy` | write | Copy a chat agent | `agent.definitions.copy` | `hoody agent definitions copy --name my-resource --new-name <new_name>` |
| `hoody agent definitions create` | write | Create a chat-agent definition | `agent.definitions.create` | `hoody agent definitions create --name my-resource --frontmatter-description 'My description' --frontmatter-model openai/gpt-5.4-nano` |
| `hoody agent definitions delete` | destructive | Delete a custom chat agent | `agent.definitions.delete` | `hoody agent definitions delete --name my-resource` |
| `hoody agent definitions effort set` | write | Set an agent's reasoning effort | `agent.definitions.setEffort` | `hoody agent definitions effort set --name my-resource --effort adaptive` |
| `hoody agent definitions list` | read | List chat-agent definitions | `agent.definitions.list` | `hoody agent definitions list --page 1 --limit 10` |
| `hoody agent definitions model set` | write | Set an agent's model | `agent.definitions.setModel` | `hoody agent definitions model set --name my-resource --model anthropic/claude-opus-4-8` |
| `hoody agent definitions rename` | write | Rename a chat agent | `agent.definitions.rename` | `hoody agent definitions rename --name my-resource --new-name <new_name>` |
| `hoody agent definitions reset` | write | Reset an agent to its shipped default | `agent.definitions.reset` | `hoody agent definitions reset --name general` |
| `hoody agent definitions source get` | read | Read a chat agent's source | `agent.definitions.getSource` | `hoody agent definitions source get --name my-resource` |
| `hoody agent definitions source set` | write | Write a chat agent's source | `agent.definitions.setSource` | `hoody agent definitions source set --name my-resource --content Hello` |
| `hoody agent definitions tools set` | write | Set an agent's tool allow-list | `agent.definitions.setTools` | `hoody agent definitions tools set --name my-resource --tools <tools>` |
| `hoody agent definitions tools toggle` | write | Toggle a single tool for an agent | `agent.definitions.toggleTool` | `hoody agent definitions tools toggle --name my-resource --tool <tool>` |
| `hoody agent definitions turnlimit set` | write | Set an agent's max-turns | `agent.definitions.setTurnLimit` | `hoody agent definitions turnlimit set --name my-resource --turns 10` |
| `hoody agent files list` | read | List the files that shape the agents (paths to open in an editor) | `agent.files.list` | `hoody agent files list --page 1 --limit 10` |
| `hoody agent fusions delete` | destructive | Delete a fusion composite | `agent.fusions.delete` | `hoody agent fusions delete --slug <slug>` |
| `hoody agent fusions list` | read | List fusion composites | `agent.fusions.list` | `hoody agent fusions list --include-invalid --page 1` |
| `hoody agent fusions set` | write | Create or update a fusion composite | `agent.fusions.set` | `hoody agent fusions set --slug <slug> --spec-name my-resource --spec-method synthesize --spec-members 'spec=<spec>' --spec-params-member-deadline-ms 100 --spec-params-max-parallel 10` |
| `hoody agent gates answer` | write | Answer a parked question gate | `agent.gates.answer` | `hoody agent gates answer --session-id abc-123 --generation 10 --answers key=hello` |
| `hoody agent gates approve` | write | Approve a pending gate | `agent.gates.approve` | `hoody agent gates approve --session-id abc-123 --generation 10 --persist-dirs` |
| `hoody agent gates deny` | write | Deny a pending gate | `agent.gates.deny` | `hoody agent gates deny --session-id abc-123 --generation 10` |
| `hoody agent gates list` | read | List the gates waiting for a human | `agent.gates.list` | `hoody agent gates list --include-system --page 1` |
| `hoody agent gates suggest` | write | Propose answers for a parked question (helper model) | `agent.gates.suggest` | `hoody agent gates suggest --session-id abc-123 --mode suggest --model openai/gpt-5.4-nano` |
| `hoody agent github accounts use` | write | Select the active GitHub account | `agent.github.useAccount` | `hoody agent github accounts use --account github.com/octocat` |
| `hoody agent github auth login` | write | Sign in to GitHub with a personal access token | `agent.github.auth.login` | `hoody agent github auth login --github-token <token> --host github.com` |
| `hoody agent github auth logout` | write | Log out of GitHub | `agent.github.auth.logout` | `hoody agent github auth logout --account github.com/octocat` |
| `hoody agent github auth poll` | write | Poll a GitHub device-flow login to completion | `agent.github.auth.poll` | `hoody agent github auth poll --host github.com --device-code <device_code> --interval 10` |
| `hoody agent github auth start` | write | Start a GitHub device-flow login (finish with `agent github auth poll`) | `agent.github.auth.start` | `hoody agent github auth start --host github.com` |
| `hoody agent github auth status` | read | GitHub auth status | `agent.github.auth.getStatus` | `hoody agent github auth status` |
| `hoody agent github branches create` | write | Create a branch at HEAD and switch to it | `agent.github.branches.create` | `hoody agent github branches create --branch <branch>` |
| `hoody agent github branches delete` | destructive | Force-delete a local branch | `agent.github.branches.delete` | `hoody agent github branches delete --branch <branch> -y` |
| `hoody agent github branches list` | read | List GitHub branches | `agent.github.branches.list` | `hoody agent github branches list` |
| `hoody agent github branches remote get` | read | Read which commit a branch points at on GitHub | `agent.github.branches.getRemote` | `hoody agent github branches remote get --owner octocat --repo Hello-World --branch feature/login` |
| `hoody agent github branches use` | write | Switch to an existing branch | `agent.github.branches.use` | `hoody agent github branches use --branch <branch>` |
| `hoody agent github commits create` | write | Stage all and commit | `agent.github.commits.create` | `hoody agent github commits create --message Hello` |
| `hoody agent github commits create` | write | Stage all, commit, and push (on a clean tree it pushes without a new commit) | `agent.github.commits.create` | `hoody agent github commits create --push --message Hello` |
| `hoody agent github commits list` | read | Read the 100 most recent commits | `agent.github.commits.list` | `hoody agent github commits list` |
| `hoody agent github commits message suggest` | write | Draft a commit message with a model | `agent.github.commits.suggestMessage` | `hoody agent github commits message suggest --model anthropic/claude-sonnet-4-6` |
| `hoody agent github diff get` | read | Read the working-tree or staged diff | `agent.github.getDiff` | `hoody agent github diff get --staged` |
| `hoody agent github issues create` | write | Open an issue on the bound repository | `agent.github.createIssue` | `hoody agent github issues create --title 'My Title' --body 'Details go here'` |
| `hoody agent github issues list` | read | List issues of a repository | `agent.github.listIssues` | `hoody agent github issues list --owner <owner> --repo my-repo --state open` |
| `hoody agent github prs checkout` | write | Check out a pull request's head (detached) | `agent.github.prs.checkout` | `hoody agent github prs checkout --number <number>` |
| `hoody agent github prs create` | write | Open a pull request | `agent.github.prs.create` | `hoody agent github prs create --title 'My Title' --body 'Details go here'` |
| `hoody agent github prs list` | read | List pull requests of a repository | `agent.github.prs.list` | `hoody agent github prs list --owner octocat --repo Hello-World --state open` |
| `hoody agent github prs merge` | destructive | Merge a pull request on GitHub | `agent.github.prs.merge` | `hoody agent github prs merge --number <number> --method merge -y` |
| `hoody agent github repos clone` | write | Clone a GitHub repository | `agent.github.repos.clone` | `hoody agent github repos clone --repo octocat/Hello-World --shallow` |
| `hoody agent github repos credentials set` | write | Re-write a checkout's GitHub credential | `agent.github.repos.setCredentials` | `hoody agent github repos credentials set` |
| `hoody agent github repos list` | read | List GitHub repos | `agent.github.repos.list` | `hoody agent github repos list` |
| `hoody agent github repos resolve` | read | Resolve the checkout's GitHub owner and repository | `agent.github.repos.resolve` | `hoody agent github repos resolve` |
| `hoody agent github stash pop` | write | Apply and drop the most recent stash entry | `agent.github.popStash` | `hoody agent github stash pop` |
| `hoody agent github stash push` | write | Stash the working tree, untracked files included | `agent.github.pushStash` | `hoody agent github stash push` |
| `hoody agent github status` | read | GitHub working-tree status | `agent.github.getStatus` | `hoody agent github status` |
| `hoody agent github sync` | write | Sync (fetch → pull → push) | `agent.github.sync` | `hoody agent github sync --set-upstream` |
| `hoody agent github worktrees create` | write | Add a linked worktree | `agent.github.worktrees.create` | `hoody agent github worktrees create --path /home/user/file.txt` |
| `hoody agent github worktrees delete` | destructive | Remove a linked worktree | `agent.github.worktrees.delete` | `hoody agent github worktrees delete --path /home/user/file.txt --force -y` |
| `hoody agent github worktrees list` | read | List linked worktrees | `agent.github.worktrees.list` | `hoody agent github worktrees list` |
| `hoody agent headless start` | write | Start a headless run and follow its result as a stream _(not listed in `--help`)_ | `agent.headless.start` | `hoody agent headless start --stream --prompt "summarize the repo" -o json` |
| `hoody agent headless start` | write | Start a headless run and return its job id _(not listed in `--help`)_ | `agent.headless.start` | `hoody agent headless start --prompt "summarize the repo" -o json` |
| `hoody agent health` | read | Standardized health check | `agent.kit.getHealth` | `hoody agent health` |
| `hoody agent hooks delete` | destructive | Delete a hook | `agent.hooks.delete` | `hoody agent hooks delete --session-id abc-123 --nonce <nonce> --scope user --event Notification --command 'ls -la'` |
| `hoody agent hooks disable` | write | Suspend every hook of the session | `agent.hooks.disableAll` | `hoody agent hooks disable --all --session-id abc-123 --nonce <nonce> --scope user` |
| `hoody agent hooks disable` | write | Disable a hook (a shipped hook by --shipped-id, an ordinary hook by event, matcher and command) | `agent.hooks.disable` | `hoody agent hooks disable --nonce <nonce> --scope user --session-id <session_id> --shipped-id hoody-cli-autofix -o json` |
| `hoody agent hooks enable` | write | Resume hooks (clears the hook suspension in the selected scope; another settings layer can still suspend them) | `agent.hooks.enableAll` | `hoody agent hooks enable --all --session-id abc-123 --nonce <nonce> --scope user` |
| `hoody agent hooks enable` | write | Enable a hook (a shipped hook by --shipped-id, an ordinary hook by event, matcher and command) | `agent.hooks.enable` | `hoody agent hooks enable --nonce <nonce> --scope user --session-id <session_id> --shipped-id hoody-cli-autofix -o json` |
| `hoody agent hooks list` | read | List hooks | `agent.hooks.list` | `hoody agent hooks list --session-id abc-123` |
| `hoody agent hooks reload` | write | Reload hooks from disk | `agent.hooks.reload` | `hoody agent hooks reload` |
| `hoody agent hooks rules get` | read | Get the tool-call rules of the settings scopes | `agent.hooks.getRules` | `hoody agent hooks rules get` |
| `hoody agent hooks rules set` | write | Set the tool-call rules of a settings scope | `agent.hooks.setRules` | `hoody agent hooks rules set --session-id abc-123 --nonce <nonce> --scope user --rules @rules.json --timeout-ms 100` |
| `hoody agent hooks run` | write | Run a hook command now (this EXECUTES the command; use `agent hooks test` for the shipped-hook dry run) | `agent.hooks.run` | `hoody agent hooks run --session-id abc-123 --event Notification --command 'ls -la'` |
| `hoody agent hooks test` | write | Dry-run a shipped hook against a sample command (nothing is executed) | `agent.hooks.test` | `hoody agent hooks test --session-id abc-123 --shipped-id hoody-cli-autofix --event Notification --command 'ls -la'` |
| `hoody agent hooks trust` | write | Acknowledge hook trust | `agent.hooks.trust` | `hoody agent hooks trust --session-id abc-123 --hash <hash> --high-risk` |
| `hoody agent hooks upsert` | write | Upsert a hook | `agent.hooks.upsert` | `hoody agent hooks upsert --session-id abc-123 --nonce <nonce> --scope user --event Notification --command 'ls -la' --name my-resource --description 'My description'` |
| `hoody agent hooks writeintents create` | write | Begin a hook write (nonce) | `agent.hooks.createWriteIntent` | `hoody agent hooks writeintents create --session-id abc-123 --op upsert --scope project` |
| `hoody agent jev models list` | read | List the models Jev can use | `agent.jev.listModels` | `hoody agent jev models list` |
| `hoody agent jev settings get` | read | Read the Jev settings and usage | `agent.jev.getSettings` | `hoody agent jev settings get` |
| `hoody agent jev settings update` | write | Change the Jev settings | `agent.jev.updateSettings` | `hoody agent jev settings update --enabled --model hoody-ai/hoody-decide` |
| `hoody agent jev test` | write | Test Jev with one tiny decision | `agent.jev.test` | `hoody agent jev test --model typesafe/jev-latest` |
| `hoody agent jobs delete` | destructive | Cancel a pending/running job, or delete a finished record | `agent.jobs.delete` | `hoody agent jobs delete --id abc-123` |
| `hoody agent jobs get` | read | Get an async job's status | `agent.jobs.get` | `hoody agent jobs get --id abc-123` |
| `hoody agent jobs result get` | read | Get an async job's result | `agent.jobs.getResult` | `hoody agent jobs result get --id abc-123` |
| `hoody agent login` | write | Sign the computer's agent in to Hoody with an API token read from stdin | `agent.login` | `hoody agent login -c COMPUTER_ID < token.txt` |
| `hoody agent logs export` | read | Download a log export: the rows go to stdout (JSON lines, or text with --format txt); redirect them to a file | `agent.logs.export` | `hoody agent logs export --min-level debug --text Hello` |
| `hoody agent logs get` | read | Read a log entry | `agent.logs.get` | `hoody agent logs get --ref <ref>` |
| `hoody agent logs list` | read | Query logs | `agent.logs.list` | `hoody agent logs list --source activity --level debug` |
| `hoody agent logs sources list` | read | Log sources | `agent.logs.listSources` | `hoody agent logs sources list` |
| `hoody agent logs stats` | read | Log statistics | `agent.logs.getStats` | `hoody agent logs stats --source daemon --level debug` |
| `hoody agent logs stream` | read | Stream the log tail (SSE) _(not listed in `--help`)_ | `agent.logs.stream` | `hoody agent logs stream --source <source> --level <level> -o json` |
| `hoody agent loops create` | write | Create a loop | `agent.loops.create` | `hoody agent loops create --session-id abc-123 --prompt <prompt> --interval <interval> --max-runs 10 --max-cost-usd 10` |
| `hoody agent loops delete` | destructive | Delete a loop | `agent.loops.delete` | `hoody agent loops delete --session-id abc-123 --loop-id abc-123` |
| `hoody agent loops list` | read | List loops across all sessions | `agent.loops.list` | `hoody agent loops list --page 1 --limit 10` |
| `hoody agent loops runs start` | write | Run a loop immediately | `agent.loops.startRun` | `hoody agent loops runs start --session-id abc-123 --loop-id abc-123` |
| `hoody agent loops schedule suggest` | write | Turn words into a cron schedule with one billed model call; it creates nothing | `agent.loops.suggestSchedule` | `hoody agent loops schedule suggest --model anthropic/claude-sonnet-5-6 --text Hello` |
| `hoody agent loops update` | write | Update a loop | `agent.loops.update` | `hoody agent loops update --session-id abc-123 --loop-id abc-123 --paused --if-max-cost-usd 10` |
| `hoody agent mcp delete` | destructive | Delete an MCP server (needs a begin-write nonce + expect-hash) | `agent.mcp.delete` | `hoody agent mcp delete --session-id abc-123 --nonce <nonce> --scope user --name my-resource --expect-hash <expect_hash>` |
| `hoody agent mcp disable` | write | Disable an MCP server | `agent.mcp.disable` | `hoody agent mcp disable --session-id abc-123 --nonce <nonce> --scope user --name my-resource --expect-hash <expect_hash>` |
| `hoody agent mcp enable` | write | Enable an MCP server | `agent.mcp.enable` | `hoody agent mcp enable --session-id abc-123 --nonce <nonce> --scope user --name my-resource --expect-hash <expect_hash>` |
| `hoody agent mcp import` | read | Preview what a config document would import (writes nothing) | `agent.mcp.previewImport` | `hoody agent mcp import --preview --session-id abc-123 --document <document>` |
| `hoody agent mcp import` | write | Import MCP servers from a Claude/Cursor/VS Code config (needs a begin-write nonce + expect-hash) | `agent.mcp.import` | `hoody agent mcp import --session-id abc-123 --document <document> --nonce <nonce> --expect-hash <expect-hash>` |
| `hoody agent mcp list` | read | List configured MCP servers with live connection state | `agent.mcp.list` | `hoody agent mcp list --session-id abc-123` |
| `hoody agent mcp reconnect` | write | Reload MCP config from disk and reconnect live sessions | `agent.mcp.reconnect` | `hoody agent mcp reconnect --session-id abc-123` |
| Deprecated: `hoody agent mcp test` | write | Try a candidate MCP server config without saving it (human-only) | `agent.mcp.test` | `hoody agent mcp test --session-id abc-123 --name my-resource --server-command my-mcp-server --server-env key=hello` |
| `hoody agent mcp upsert` | write | Create or update an MCP server (needs a begin-write nonce + expect-hash) | `agent.mcp.upsert` | `hoody agent mcp upsert --session-id abc-123 --nonce <nonce> --scope user --expect-hash <expect_hash> --name my-resource --server-command my-mcp-server --server-env key=hello` |
| `hoody agent mcp writeintents create` | write | Mint the single-use nonce every MCP write requires | `agent.mcp.createWriteIntent` | `hoody agent mcp writeintents create --session-id abc-123 --op upsert --scope user` |
| `hoody agent memory consolidate` | write | Trigger a memory consolidation pass (needs a consolidate write intent) | `agent.memory.consolidate` | `hoody agent memory consolidate --project proj-abc --nonce <nonce> --min-observations 10` |
| `hoody agent memory datahost claim` | write | Assign this computer as the memory data host | `agent.memory.claimDataHost` | `hoody agent memory datahost claim --use-self --expect-realm <realm-id>` |
| `hoody agent memory datahost get` | read | Read the realm's memory data host | `agent.memory.getDataHost` | `hoody agent memory datahost get` |
| `hoody agent memory disable` | write | Disable agent memory | `agent.memory.disable` | `hoody agent memory disable` |
| `hoody agent memory enable` | write | Enable agent memory | `agent.memory.enable` | `hoody agent memory enable` |
| `hoody agent memory flush` | write | Flush the memory store | `agent.memory.flush` | `hoody agent memory flush` |
| `hoody agent memory graph get` | read | Read a project's memory relation graph | `agent.memory.getGraph` | `hoody agent memory graph get --limit 10 --offset 10` |
| `hoody agent memory items create` | write | Save a memory item | `agent.memory.items.create` | `hoody agent memory items create --project proj-abc --content Hello --ttl-days 10 --strength 10` |
| `hoody agent memory items delete` | destructive | Delete a memory item | `agent.memory.items.delete` | `hoody agent memory items delete --ids abc-123 --kind memory` |
| `hoody agent memory items get` | read | Read a memory item | `agent.memory.items.get` | `hoody agent memory items get --id abc-123 --kind memory` |
| `hoody agent memory items list` | read | List memory items | `agent.memory.items.list` | `hoody agent memory items list --kind memory --page 1` |
| `hoody agent memory items update` | write | Edit a memory item | `agent.memory.items.update` | `hoody agent memory items update --id abc-123 --project proj-abc --kind memory --content Hello` |
| `hoody agent memory projects delete` | destructive | Erase a memory project and everything it owns | `agent.memory.deleteProject` | `hoody agent memory projects delete --project proj-abc --nonce <nonce> -y` |
| `hoody agent memory projects list` | read | List memory projects | `agent.memory.listProjects` | `hoody agent memory projects list --page 1 --limit 10` |
| `hoody agent memory search` | write | Search memory (hybrid recall) | `agent.memory.search` | `hoody agent memory search --query 'my search' --limit 10` |
| `hoody agent memory status` | read | Read memory subsystem status | `agent.memory.getStatus` | `hoody agent memory status` |
| `hoody agent memory store delete` | destructive | Erase a realm's whole memory store, or repair one that no longer opens | `agent.memory.deleteStore` | `hoody agent memory store delete --nonce <nonce> -y` |
| `hoody agent memory writeintents create` | write | Mint the single-use intent a guarded memory write requires | `agent.memory.createWriteIntent` | `hoody agent memory writeintents create --op wipe_project` |
| `hoody agent metrics` | read | Prometheus metrics | `agent.kit.getMetrics` | `hoody agent metrics` |
| `hoody agent models get` | read | Get a model by spec | `agent.models.get` | `hoody agent models get --model <spec>` |
| `hoody agent models list` | read | List models | `agent.models.list` | `hoody agent models list --page 1 --limit 10` |
| `hoody agent pause` | write | Pause work at agent-controlled boundaries | `agent.pause` | `hoody agent pause` |
| `hoody agent pausestate get` | read | Show whether the agent is paused | `agent.getPauseState` | `hoody agent pausestate get` |
| `hoody agent providers accounts add` | write | Add an OAuth account to a provider's pool | `agent.providers.accounts.add` | `hoody agent providers accounts add --id abc-123` |
| `hoody agent providers accounts list` | read | List a provider's OAuth account pool | `agent.providers.accounts.list` | `hoody agent providers accounts list --id abc-123 --page 1 --limit 10` |
| `hoody agent providers accounts order set` | write | Set the order in which a provider's accounts take over when one reaches its limit | `agent.providers.accounts.setOrder` | `hoody agent providers accounts order set --id abc-123 --accounts <keys>` |
| `hoody agent providers accounts remove` | write | Remove a pooled OAuth account | `agent.providers.accounts.remove` | `hoody agent providers accounts remove --id abc-123 --account <key>` |
| `hoody agent providers accounts use` | write | Make a pooled OAuth account active | `agent.providers.accounts.use` | `hoody agent providers accounts use --id abc-123 --account <key>` |
| `hoody agent providers apikey delete` | destructive | Delete a provider API key | `agent.providers.deleteApiKey` | `hoody agent providers apikey delete --id abc-123` |
| `hoody agent providers apikey set` | write | Store a provider API key | `agent.providers.setApiKey` | `hoody agent providers apikey set --id abc-123 --api-key <api_key> --check` |
| `hoody agent providers auth default set` | write | Set a provider's default credential method | `agent.providers.auth.setDefault` | `hoody agent providers auth default set --id abc-123 --default <default>` |
| `hoody agent providers auth status` | read | Get a provider's auth status | `agent.providers.auth.getStatus` | `hoody agent providers auth status --id abc-123` |
| `hoody agent providers create` | write | Add a custom AI provider | `agent.providers.create` | `hoody agent providers create --id abc-123 --wire-format chat_completions --endpoint https://api.acme.example/v1 --auth-scheme bearer --models model=llama-3.3-70b` |
| `hoody agent providers delete` | destructive | Remove a custom AI provider and its stored key | `agent.providers.delete` | `hoody agent providers delete --id abc-123 -y` |
| `hoody agent providers get` | read | Get a provider | `agent.providers.get` | `hoody agent providers get --id abc-123` |
| `hoody agent providers list` | read | List LLM providers | `agent.providers.list` | `hoody agent providers list --page 1 --limit 10` |
| `hoody agent providers oauth code submit` | write | Submit a provider OAuth authorization code | `agent.providers.oauth.submitCode` | `hoody agent providers oauth code submit --id abc-123 --job-id <job> --code <code>` |
| `hoody agent providers oauth logout` | write | Remove a provider's OAuth login | `agent.providers.oauth.logout` | `hoody agent providers oauth logout --id abc-123` |
| `hoody agent providers oauth poll` | read | Poll a provider OAuth login | `agent.providers.oauth.poll` | `hoody agent providers oauth poll --id abc-123 --job-id <job>` |
| `hoody agent providers oauth start` | write | Start a provider OAuth login | `agent.providers.oauth.start` | `hoody agent providers oauth start --id abc-123 --add-account` |
| `hoody agent providers update` | write | Change a custom AI provider | `agent.providers.update` | `hoody agent providers update --id abc-123 --wire-format chat_completions --endpoint https://api.acme.example/v1` |
| `hoody agent realms list` | read | List realms (for binding) | `agent.realms.list` | `hoody agent realms list --page 1 --limit 10` |
| `hoody agent realms secrets copy` | write | Copy named secrets into a realm; a name the realm already has is never overwritten | `agent.realms.secrets.copy` | `hoody agent realms secrets copy --id 64f1a2b3c4d5e6f7a8b9c0d1 --from <from> --vars <vars>` |
| `hoody agent realms secrets copyplan get` | read | List the names of the secrets that can be copied into a realm (never a value) | `agent.realms.secrets.getCopyPlan` | `hoody agent realms secrets copyplan get --id 64f1a2b3c4d5e6f7a8b9c0d1 --from <from>` |
| `hoody agent realms tokens list` | read | List the platform tokens the agent made for itself in its realms (never a token itself) | `agent.realms.tokens.list` | `hoody agent realms tokens list` |
| `hoody agent realms tokens revoke` | destructive | Revoke the agent's own tokens for a realm | `agent.realms.tokens.revoke` | `hoody agent realms tokens revoke --id 64f1a2b3c4d5e6f7a8b9c0d1 -y` |
| `hoody agent realms use` | write | Switch the agent's active realm | `agent.realms.use` | `hoody agent realms use --id 64f1a2b3c4d5e6f7a8b9c0d1` |
| `hoody agent restart` | write | Restart the agent of a computer with the same settings | `agent.kit.restart` | `hoody agent restart --start-id abc-123 --force -y` |
| `hoody agent resume` | write | Resume work at agent-controlled boundaries | `agent.resume` | `hoody agent resume` |
| `hoody agent sessions aftercompaction set` | write | Set the message a session re-adds after every compaction | `agent.sessions.setAfterCompaction` | `hoody agent sessions aftercompaction set --id abc-123 --text Hello` |
| `hoody agent sessions agent set` | write | Switch the chat agent | `agent.sessions.setAgent` | `hoody agent sessions agent set --id abc-123 --agent my-agent` |
| `hoody agent sessions approval get` | read | Read a session's approval policy | `agent.sessions.approval.get` | `hoody agent sessions approval get --id abc-123` |
| `hoody agent sessions approval rules delete` | destructive | Remove one session permission rule | `agent.sessions.approval.deleteRule` | `hoody agent sessions approval rules delete --id abc-123 --tool <tool>` |
| `hoody agent sessions approval rules set` | write | Set one session permission rule | `agent.sessions.approval.setRule` | `hoody agent sessions approval rules set --id abc-123 --tool <tool> --decision allow` |
| `hoody agent sessions approval update` | write | Set a session's approval mode and lock | `agent.sessions.approval.update` | `hoody agent sessions approval update --id abc-123 --mode default --locked` |
| `hoody agent sessions approverlease claim` | write | Acquire the right to answer this session's gates | `agent.sessions.approverLease.claim` | `hoody agent sessions approverlease claim --id abc-123 --holder <holder> --ttl-ms 100 --replace` |
| `hoody agent sessions approverlease release` | write | Release the approver lease | `agent.sessions.approverLease.release` | `hoody agent sessions approverlease release --id abc-123 --approver-lease <lease>` |
| `hoody agent sessions approverlease renew` | write | Renew the approver lease | `agent.sessions.approverLease.renew` | `hoody agent sessions approverlease renew --id abc-123 --approver-lease <lease> --ttl-ms 100` |
| `hoody agent sessions attachments claim` | write | Hold a live session and its parked gate alive | `agent.sessions.attachments.claim` | `hoody agent sessions attachments claim --id abc-123 --ttl-ms 100` |
| `hoody agent sessions attachments release` | write | Release an attachment lease | `agent.sessions.attachments.release` | `hoody agent sessions attachments release --id abc-123 --lease-id abc-123` |
| `hoody agent sessions attachments renew` | write | Renew an attachment lease | `agent.sessions.attachments.renew` | `hoody agent sessions attachments renew --id abc-123 --lease-id abc-123 --ttl-ms 100` |
| `hoody agent sessions autoreply update` | write | Arm/disarm the auto-reply loop | `agent.sessions.autoReply.update` | `hoody agent sessions autoreply update --id abc-123 --armed --rounds 10` |
| `hoody agent sessions autoreply writes disable` | write | Flip the auto-reply write opt-in | `agent.sessions.autoReply.disableWrites` | `hoody agent sessions autoreply writes disable --id abc-123` |
| `hoody agent sessions autoreply writes enable` | write | Flip the auto-reply write opt-in | `agent.sessions.autoReply.enableWrites` | `hoody agent sessions autoreply writes enable --id abc-123` |
| `hoody agent sessions batch stream` | read | Follow several sessions' event streams on one connection (SSE) _(not listed in `--help`)_ | `agent.sessions.streamMany` | `hoody agent sessions batch stream --ids <ids> -o json` |
| `hoody agent sessions close` | write | Close the session (teardown) | `agent.sessions.close` | `hoody agent sessions close --id abc-123` |
| `hoody agent sessions commands get` | read | Get a command's receipt | `agent.sessions.commands.get` | `hoody agent sessions commands get --id abc-123 --command-id abc-123` |
| `hoody agent sessions commands keys get` | read | Read a command by the idempotency key it was sent with | `agent.sessions.commands.getByKey` | `hoody agent sessions commands keys get --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions commands keys retire` | write | Retire a command key no read found, so a lost command can never be admitted later | `agent.sessions.commands.retireKey` | `hoody agent sessions commands keys retire --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions commands send` | write | Send a message, an interrupt or a stop to a session | `agent.sessions.commands.send` | `hoody agent sessions commands send --id abc-123 --idempotency-key <idempotency_key> --kind message --text Hello --order 10` |
| `hoody agent sessions commands withdraw` | write | Take back a queued message the session has not taken yet | `agent.sessions.commands.withdraw` | `hoody agent sessions commands withdraw --id abc-123 --command-id abc-123` |
| `hoody agent sessions create` | write | Create, fork, or attach a session | `agent.sessions.create` | `hoody agent sessions create --model openai/gpt-5.4-nano --tool-mode standard` |
| `hoody agent sessions createkeys get` | read | Read what a keyed session create became | `agent.sessions.getCreateKey` | `hoody agent sessions createkeys get --idempotency-key <key>` |
| `hoody agent sessions createkeys retire` | write | Retire a session create key no read found, so a lost create can never land later | `agent.sessions.retireCreateKey` | `hoody agent sessions createkeys retire --idempotency-key <key>` |
| `hoody agent sessions delete` | destructive | Delete a session and its stored record (`agent sessions close` only tears the live session down) | `agent.sessions.delete` | `hoody agent sessions delete --id abc-123` |
| `hoody agent sessions directories list` | read | List distinct session working directories | `agent.sessions.listDirectories` | `hoody agent sessions directories list` |
| `hoody agent sessions effort set` | write | Set reasoning effort | `agent.sessions.setEffort` | `hoody agent sessions effort set --id abc-123 --effort low` |
| `hoody agent sessions get` | read | Get a session summary | `agent.sessions.get` | `hoody agent sessions get --id abc-123` |
| `hoody agent sessions hoodyenv disable` | write | Toggle Hoody shell-env injection | `agent.sessions.disableHoodyEnv` | `hoody agent sessions hoodyenv disable --id abc-123` |
| `hoody agent sessions hoodyenv enable` | write | Toggle Hoody shell-env injection | `agent.sessions.enableHoodyEnv` | `hoody agent sessions hoodyenv enable --id abc-123` |
| `hoody agent sessions images get` | read | Read an image attached to a session message | `agent.sessions.getImage` | `hoody agent sessions images get --id abc-123 --image-id abc-123` |
| `hoody agent sessions list` | read | List sessions | `agent.sessions.list` | `hoody agent sessions list --include-system --order started` |
| `hoody agent sessions loops list` | read | List a session's loops | `agent.sessions.listLoops` | `hoody agent sessions loops list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions model set` | write | Switch the session model | `agent.sessions.setModel` | `hoody agent sessions model set --id abc-123 --model anthropic/claude-opus-4-8 --scope agent` |
| `hoody agent sessions rename` | write | Rename a session | `agent.sessions.rename` | `hoody agent sessions rename --id abc-123 --name my-resource` |
| `hoody agent sessions replay` | read | Replay a live session's buffered events | `agent.sessions.replay` | `hoody agent sessions replay --id abc-123` |
| `hoody agent sessions rules applicable list` | read | Show which tool-call rules apply to a session's calls | `agent.sessions.listApplicableRules` | `hoody agent sessions rules applicable list --id abc-123 --agent my-agent` |
| `hoody agent sessions shells list` | read | List a session's background shells | `agent.sessions.listShells` | `hoody agent sessions shells list --id abc-123` |
| `hoody agent sessions shells output get` | read | Read the end of what a session's background shell has written | `agent.sessions.getShellOutput` | `hoody agent sessions shells output get --id abc-123 --shell-id abc-123 --tail-bytes 16384` |
| `hoody agent sessions shells stop` | write | Stop one of a session's background shells | `agent.sessions.stopShell` | `hoody agent sessions shells stop --id abc-123 --shell-id abc-123 --idempotency-key <idempotency_key>` |
| `hoody agent sessions slashcommands list` | read | List the slash commands a session's chat offers | `agent.sessions.listSlashCommands` | `hoody agent sessions slashcommands list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions snapshot get` | read | Read a session's recoverable state | `agent.sessions.getSnapshot` | `hoody agent sessions snapshot get --id abc-123` |
| `hoody agent sessions stream` | read | Attach to a session's event stream (WebSocket / SSE) _(not listed in `--help`)_ | `agent.sessions.stream` | `hoody agent sessions stream --id <sessionId> -o json` |
| `hoody agent sessions tasks cancel` | write | Cancel all background tasks | `agent.sessions.tasks.cancelAll` | `hoody agent sessions tasks cancel --all --id abc-123` |
| `hoody agent sessions tasks cancel` | write | Cancel a background task | `agent.sessions.tasks.cancel` | `hoody agent sessions tasks cancel --id abc-123 --task-id <task-id>` |
| `hoody agent sessions tasks list` | read | List a session's background tasks | `agent.sessions.tasks.list` | `hoody agent sessions tasks list --id abc-123` |
| `hoody agent sessions tasks transcript get` | read | Read a background task's transcript | `agent.sessions.tasks.getTranscript` | `hoody agent sessions tasks transcript get --id abc-123 --task-id <tid> --after-seq 10` |
| `hoody agent sessions tools list` | read | List a session's effective tool set | `agent.sessions.tools.list` | `hoody agent sessions tools list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions tools mcp list` | read | List a session's MCP tools | `agent.sessions.tools.listMcp` | `hoody agent sessions tools mcp list --id abc-123 --page 1 --limit 10` |
| `hoody agent sessions tools run` | write | Run a tool inside a live session (gated) | `agent.sessions.tools.run` | `hoody agent sessions tools run --id abc-123 --tool my-resource --params @params.json` |
| `hoody agent sessions transcript get` | read | Read a session's transcript without attaching | `agent.sessions.getTranscript` | `hoody agent sessions transcript get --id abc-123 --after-turn 10` |
| `hoody agent sessions trim` | write | Trim session history to a turn index | `agent.sessions.trim` | `hoody agent sessions trim --id abc-123 --turn-idx 10` |
| `hoody agent sessions turns cancel` | write | Cancel the active turn (Esc) | `agent.sessions.turns.cancel` | `hoody agent sessions turns cancel --id abc-123` |
| `hoody agent sessions turns create` | write | Dispatch a turn (retry-safe with an idempotency key) | `agent.sessions.turns.create` | `hoody agent sessions turns create --id abc-123 --text Hello --tool-mode standard --dir-scope home` |
| `hoody agent sessions turns get` | read | Get a turn's durable receipt | `agent.sessions.turns.get` | `hoody agent sessions turns get --id abc-123 --turn-id abc-123` |
| `hoody agent sessions turns keys get` | read | Read a turn by the idempotency key it was sent with | `agent.sessions.turns.getByKey` | `hoody agent sessions turns keys get --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions turns keys retire` | write | Retire a turn key no read found, so a lost turn can never be admitted later | `agent.sessions.turns.retireKey` | `hoody agent sessions turns keys retire --id abc-123 --idempotency-key <key>` |
| `hoody agent sessions turns list` | read | List a session's durable turn receipts | `agent.sessions.turns.list` | `hoody agent sessions turns list --id abc-123 --limit 10` |
| `hoody agent sessions turns run` | write | Dispatch a turn and block to completion | `agent.sessions.turns.run` | `hoody agent sessions turns run --id abc-123 --text Hello --tool-mode standard --dir-scope home` |
| `hoody agent sessions turns start` | write | Dispatch a turn (fire-and-observe) _(not listed in `--help`)_ | `agent.sessions.turns.start` | `hoody agent sessions turns start --id <sessionId> --text 'Summarize the open todos' -o json` |
| `hoody agent sessions turns start` | write | Dispatch the turn and follow the session stream from the dispatch cursor until this turn ends _(not listed in `--help`)_ | `agent.sessions.turns.start` | `hoody agent sessions turns start --stream --id <sessionId> --text 'Summarize the open todos' -o json` |
| `hoody agent sessions usage get` | read | Read a session's per-call LLM usage and totals | `agent.sessions.getUsage` | `hoody agent sessions usage get --id abc-123 --after-id 10 --limit 10` |
| `hoody agent sessions verbosity set` | write | Set response verbosity | `agent.sessions.setVerbosity` | `hoody agent sessions verbosity set --id abc-123 --level normal` |
| `hoody agent sessions waiters cancel` | write | Cancel a waiter | `agent.sessions.waiters.cancel` | `hoody agent sessions waiters cancel --id abc-123 --waiter-id abc-123` |
| `hoody agent sessions waiters create` | write | Wait for an outcome in another session's work | `agent.sessions.waiters.create` | `hoody agent sessions waiters create --id abc-123 --target-session-id <target-session-id> --outcomes @outcomes.json --max-s 10 --max-checks 10` |
| `hoody agent sessions waiters get` | read | Get a waiter | `agent.sessions.waiters.get` | `hoody agent sessions waiters get --id abc-123 --waiter-id abc-123` |
| `hoody agent sessions waiters list` | read | List a session's waiters | `agent.sessions.waiters.list` | `hoody agent sessions waiters list --id abc-123 --state waiting` |
| `hoody agent sessions workflows start` | write | Run a workflow onto an existing session | `agent.sessions.startWorkflow` | `hoody agent sessions workflows start --id abc-123 --workflow my-resource` |
| `hoody agent sessions yolo disable` | write | Arm or disarm YOLO auto-approve | `agent.sessions.disableYolo` | `hoody agent sessions yolo disable --id abc-123` |
| `hoody agent sessions yolo enable` | write | Arm or disarm YOLO auto-approve | `agent.sessions.enableYolo` | `hoody agent sessions yolo enable --id abc-123` |
| `hoody agent settings defaultagent get` | read | Read the chat agent new sessions of a realm start on | `agent.settings.getDefaultAgent` | `hoody agent settings defaultagent get` |
| `hoody agent settings defaultagent set` | write | Set the chat agent new sessions of a realm start on, if the last read one still applies | `agent.settings.setDefaultAgent` | `hoody agent settings defaultagent set --agent my-agent --expected-agent <expected_agent>` |
| `hoody agent settings features list` | read | Read the agent features | `agent.settings.listFeatures` | `hoody agent settings features list` |
| `hoody agent settings features update` | write | Turn agent features on or off | `agent.settings.updateFeatures` | `hoody agent settings features update --features key=true` |
| `hoody agent settings get` | read | Get settings | `agent.settings.get` | `hoody agent settings get` |
| `hoody agent settings hookselftrust disable` | write | Make every hook change wait for a person's own review (off only: it cannot be turned on from here) | `agent.settings.disableHooksAgentSelfTrust` | `hoody agent settings hookselftrust disable` |
| `hoody agent settings instructions get` | read | Read the agent instructions and their revision | `agent.settings.getInstructions` | `hoody agent settings instructions get` |
| `hoody agent settings instructions set` | write | Replace the agent instructions if their revision still matches | `agent.settings.setInstructions` | `hoody agent settings instructions set --text Hello --enabled --expected-revision <expected_revision>` |
| `hoody agent settings memory get` | read | Read a realm's memory models and context budget | `agent.settings.getMemory` | `hoody agent settings memory get` |
| `hoody agent settings memory update` | write | Change a realm's memory models and context budget if their revision still matches | `agent.settings.updateMemory` | `hoody agent settings memory update --budget-tokens 500 --expected-revision <expected_revision>` |
| `hoody agent settings speech get` | read | Read the default speech models | `agent.settings.getSpeech` | `hoody agent settings speech get` |
| `hoody agent settings speech update` | write | Change the default speech models | `agent.settings.updateSpeech` | `hoody agent settings speech update --relay-default` |
| `hoody agent settings spendcaps get` | read | Read the spend caps chats are held to | `agent.settings.getSpendCaps` | `hoody agent settings spendcaps get` |
| `hoody agent settings spendcaps set` | write | Replace the spend caps if their revision still matches | `agent.settings.setSpendCaps` | `hoody agent settings spendcaps set --max-session-usd 10 --max-turn-usd 10 --action stop --expected-revision <expected_revision>` |
| `hoody agent settings toolaliases get` | read | Read whether Claude Code sessions are also offered Claude's own tool names | `agent.settings.getToolAliases` | `hoody agent settings toolaliases get` |
| `hoody agent settings toolaliases set` | write | Turn Claude's own tool names on or off for Claude Code sessions | `agent.settings.setToolAliases` | `hoody agent settings toolaliases set --enabled` |
| `hoody agent settings tools get` | read | Read the search programs and the review panel switch | `agent.settings.getTools` | `hoody agent settings tools get` |
| `hoody agent settings tools update` | write | Change the search programs and the review panel switch (they apply after a restart of the agent) | `agent.settings.updateTools` | `hoody agent settings tools update --grep-backend grep --glob-backend builtin` |
| `hoody agent settings update` | write | Patch settings | `agent.settings.update` | `hoody agent settings update --patch @patch.json` |
| `hoody agent settings whereagentswork get` | read | Read where agents may work | `agent.settings.getWhereAgentsWork` | `hoody agent settings whereagentswork get` |
| `hoody agent skills create` | write | Create a skill | `agent.skills.create` | `hoody agent skills create --name my-resource` |
| `hoody agent skills delete` | destructive | Delete a skill | `agent.skills.delete` | `hoody agent skills delete --root-dir <root_dir> --rel-dir <rel_dir>` |
| `hoody agent skills disable` | write | Disable a skill | `agent.skills.disable` | `hoody agent skills disable --name my-resource` |
| `hoody agent skills enable` | write | Enable a skill | `agent.skills.enable` | `hoody agent skills enable --name my-resource` |
| `hoody agent skills hub cache clear` | write | Clear the skill hub cache | `agent.skills.hub.clearCache` | `hoody agent skills hub cache clear` |
| `hoody agent skills hub cache stats` | read | Skill hub cache stats | `agent.skills.hub.getCacheStats` | `hoody agent skills hub cache stats` |
| `hoody agent skills hub install` | write | Install a hub skill | `agent.skills.hub.install` | `hoody agent skills hub install --package-digest <package_digest>` |
| `hoody agent skills hub preview` | read | Preview a hub skill | `agent.skills.hub.preview` | `hoody agent skills hub preview --provider <provider> --source <source> --skill-id abc-123` |
| `hoody agent skills hub search` | read | Search the skill hub | `agent.skills.hub.search` | `hoody agent skills hub search --query 'my search'` |
| `hoody agent skills import` | write | Apply a skill import | `agent.skills.import` | `hoody agent skills import --source claude --items 'rel_dir=<rel_dir>'` |
| `hoody agent skills list` | read | List skills | `agent.skills.list` | `hoody agent skills list --page 1 --limit 10` |
| `hoody agent skills rename` | write | Rename a skill | `agent.skills.rename` | `hoody agent skills rename --root-dir <root_dir> --rel-dir <rel_dir> --new-name <new_name>` |
| `hoody agent skills scan` | read | Scan for importable skills | `agent.skills.scan` | `hoody agent skills scan --source claude` |
| `hoody agent skills source get` | read | Read a skill's source | `agent.skills.getSource` | `hoody agent skills source get --root-dir /srv/team-config/skills --rel-dir my-skill` |
| `hoody agent skills source set` | write | Write a skill's source | `agent.skills.setSource` | `hoody agent skills source set --root-dir <root_dir> --rel-dir <rel_dir> --content Hello --base-gen 10` |
| `hoody agent skills trust` | write | Set a skill's trust state | `agent.skills.trust` | `hoody agent skills trust --root-dir <root_dir> --rel-dir <rel_dir>` |
| `hoody agent skills untrust` | write | Revoke execution trust of a skill | `agent.skills.untrust` | `hoody agent skills untrust --root-dir <root_dir> --rel-dir <rel_dir>` |
| `hoody agent todos archive` | write | Archive a todo | `agent.todos.archive` | `hoody agent todos archive --id abc-123 --revision 10` |
| `hoody agent todos archived purge` | write | Purge archived todos | `agent.todos.purgeArchived` | `hoody agent todos archived purge` |
| `hoody agent todos cancel` | write | Cancel a todo's run | `agent.todos.cancel` | `hoody agent todos cancel --id abc-123` |
| `hoody agent todos claim` | write | Claim a todo | `agent.todos.claim` | `hoody agent todos claim --id abc-123 --session-id abc-123 --revision 10` |
| `hoody agent todos comments create` | write | Comment on a todo | `agent.todos.createComment` | `hoody agent todos comments create --id abc-123 --text Hello` |
| `hoody agent todos create` | write | File a todo | `agent.todos.create` | `hoody agent todos create --title-auto --body 'Details go here' --cwd <cwd>` |
| `hoody agent todos get` | read | Read a todo | `agent.todos.get` | `hoody agent todos get --id abc-123` |
| `hoody agent todos list` | read | List todos | `agent.todos.list` | `hoody agent todos list --states inbox --tags tag1,tag2` |
| `hoody agent todos messages send` | write | Comment + run an orchestrator turn | `agent.todos.sendMessage` | `hoody agent todos messages send --id abc-123 --text Hello` |
| `hoody agent todos proposals approve` | write | Approve a todo proposal | `agent.todos.approveProposal` | `hoody agent todos proposals approve --id abc-123 --proposal-id <proposal-id>` |
| `hoody agent todos proposals deny` | write | Deny a todo proposal | `agent.todos.denyProposal` | `hoody agent todos proposals deny --id abc-123 --proposal-id <proposal-id>` |
| `hoody agent todos release` | write | Release a todo | `agent.todos.release` | `hoody agent todos release --id abc-123 --session-id abc-123 --outcome done` |
| `hoody agent todos revision get` | read | Get the todos store revision | `agent.todos.getRevision` | `hoody agent todos revision get` |
| `hoody agent todos snooze` | write | Snooze a todo | `agent.todos.snooze` | `hoody agent todos snooze --id abc-123 --wake-at 2099-01-01T00:00:00Z --revision 10` |
| `hoody agent todos start` | write | Run a todo's orchestrator | `agent.todos.start` | `hoody agent todos start --id abc-123` |
| `hoody agent todos triage` | write | Run an LLM triage pass | `agent.todos.triage` | `hoody agent todos triage` |
| `hoody agent todos update` | write | Update a todo (CAS) | `agent.todos.update` | `hoody agent todos update --id abc-123 --revision 10 --title 'My Title' --body 'Details go here'` |
| `hoody agent tools get` | read | Get one tool schema | `agent.tools.get` | `hoody agent tools get --name my-resource` |
| `hoody agent tools list` | read | List the tool catalogue | `agent.tools.list` | `hoody agent tools list --page 1 --limit 10` |
| `hoody agent tools readonly list` | read | List the read-only tool subset | `agent.tools.listReadOnly` | `hoody agent tools readonly list --page 1 --limit 10` |
| `hoody agent tools run` | write | Run a tool (sessionless, gated) | `agent.tools.run` | `hoody agent tools run --name my-resource --params @params.json --allow-mutations` |
| `hoody agent tools run` | write | Run the tool with a streamed result | `agent.tools.run` | `hoody agent tools run --stream --name my-resource --params @params.json --allow-mutations` |
| `hoody agent tools start` | write | Run a tool asynchronously (sessionless, gated) | `agent.tools.start` | `hoody agent tools start --name my-resource --params @params.json --allow-mutations` |
| `hoody agent usage accounts list` | read | Usage rollup by account | `agent.usage.listByAccount` | `hoody agent usage accounts list --since 1750000000` |
| `hoody agent usage models list` | read | Usage rollup by model | `agent.usage.listByModel` | `hoody agent usage models list --since 1750000000` |
| `hoody agent usage stats` | read | Cross-session statistics | `agent.usage.getStats` | `hoody agent usage stats --scope cwd` |
| `hoody agent version` | read | Agent API version and capabilities | `agent.kit.getVersion` | `hoody agent version` |
| `hoody agent whoami` | read | Hoody platform identity and realm scope | `agent.whoami` | `hoody agent whoami` |
| `hoody agent work stop` | write | Stop the work running in the realm that the caller may see, up to 256 items per call (loops are paused); repeat with --after <next_cursor> while the answer has one | `agent.stopAllWork` | `hoody agent work stop --all` |
| `hoody agent workflows delete` | destructive | Delete a workflow definition | `agent.workflows.delete` | `hoody agent workflows delete --name my-resource` |
| `hoody agent workflows get` | read | Read one workflow definition | `agent.workflows.get` | `hoody agent workflows get --name my-resource --include-revision` |
| `hoody agent workflows hide` | write | Hide a workflow | `agent.workflows.hide` | `hoody agent workflows hide --name my-resource` |
| `hoody agent workflows list` | read | List workflow definitions | `agent.workflows.list` | `hoody agent workflows list --page 1 --limit 10` |
| `hoody agent workflows messages send` | write | Send a message to a running workflow | `agent.workflows.sendMessage` | `hoody agent workflows messages send --session-id abc-123 --text Hello` |
| `hoody agent workflows runs cancel` | write | Cancel a workflow run | `agent.workflows.runs.cancel` | `hoody agent workflows runs cancel --run-id abc-123` |
| `hoody agent workflows runs get` | read | Get one workflow run by id | `agent.workflows.runs.get` | `hoody agent workflows runs get --run-id abc-123` |
| `hoody agent workflows runs list` | read | Snapshot in-flight and recent workflow runs | `agent.workflows.runs.list` | `hoody agent workflows runs list --page 1 --limit 10` |
| `hoody agent workflows runs resume` | write | Resume a failed or cancelled workflow run | `agent.workflows.runs.resume` | `hoody agent workflows runs resume --run-id abc-123 --session-id abc-123` |
| `hoody agent workflows set` | write | Create or replace a workflow definition | `agent.workflows.set` | `hoody agent workflows set --name my-resource --definition @workflow.json` |
| `hoody agent workflows start` | write | Run a workflow in a new session | `agent.workflows.start` | `hoody agent workflows start --name my-resource --model openai/gpt-5.4-nano --agent my-agent` |
| `hoody agent workflows summary set` | write | Set or clear a workflow's summary | `agent.workflows.setSummary` | `hoody agent workflows summary set --name my-resource --summary <summary>` |
| `hoody agent workflows unhide` | write | Unhide a workflow | `agent.workflows.unhide` | `hoody agent workflows unhide --name my-resource` |

