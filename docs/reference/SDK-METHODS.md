# Hoody SDK — Complete Method Reference

**Version:** 1.0.13
**Total methods:** 1799
**Namespaces:** 21

---

## `agent` (493 methods)

### `client.agent.acp`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `applyCredentialImport` | POST | `/api/v1/agent/acp/agents/{agent}/credential-imports/apply` | Copy a delegated agent's login to another computer, as previewed. |
| `applyFileSync` | POST | `/api/v1/agent/acp/agents/{agent}/file-syncs/apply` | Copy Claude Code files to another computer, as previewed. |
| `disable` | PUT | `/api/v1/agent/acp/agents/{agent}/enabled` | Enable or disable a BYOA ACP backend. |
| `enable` | PUT | `/api/v1/agent/acp/agents/{agent}/enabled` | Enable or disable a BYOA ACP backend. |
| `getDefault` | GET | `/api/v1/agent/acp/default` | Get the realm's default delegated agent. |
| `getStatus` | GET | `/api/v1/agent/acp/agents` | Get BYOA ACP backend status. |
| `previewCredentialImport` | POST | `/api/v1/agent/acp/agents/{agent}/credential-imports` | Preview copying a delegated agent's login to another computer. |
| `previewFileSync` | POST | `/api/v1/agent/acp/agents/{agent}/file-syncs` | Preview copying Claude Code files to another computer. |
| `setDefault` | PUT | `/api/v1/agent/acp/default` | Set the realm's default delegated agent. |
| `setModel` | PUT | `/api/v1/agent/acp/agents/{agent}/model` | Set a BYOA backend's default model and effort. |
| `setSecret` | PUT | `/api/v1/agent/acp/agents/{agent}/secrets/{key}` | Store an ACP per-agent secret value. |

### `client.agent`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getPauseState` | GET | `/api/v1/agent/pause` | Get the pause state. |
| `login` | POST | `/api/v1/agent/hoody/auth/bootstrap` | Sign this computer's agent in to the Hoody platform with a token of the box's owner. Until then the agent's shell and file tools answer "not logged in". |
| `pause` | PUT | `/api/v1/agent/pause` | Pause or resume the agent. |
| `resume` | PUT | `/api/v1/agent/pause` | Pause or resume the agent. |
| `stopAllWork` | POST | `/api/v1/agent/stop` | Stop the work running in the realm that the caller may see (at most 256 items per call; next_cursor continues). |
| `whoami` | GET | `/api/v1/agent/hoody/auth/status` | Hoody platform identity and realm scope. |

### `client.agent.audio`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createSpeech` | POST | `/api/v1/agent/audio/speech` | Turn text into speech. |
| `createTranscription` | POST | `/api/v1/agent/audio/transcriptions` | Turn speech into text. |
| `listModels` | GET | `/api/v1/agent/audio/models` | List the speech models. |
| `listVoices` | GET | `/api/v1/agent/audio/voices` | List the voices of the speech models. |

### `client.agent.bots`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `answerGate` | POST | `/api/v1/agent/bots/{id}/gate` | Answer the approval or question the Bot itself waits on. |
| `cancelTurn` | POST | `/api/v1/agent/bots/{id}/cancel` | Stop the Bot's running turn, and only that turn. |
| `clearArchive` | POST | `/api/v1/agent/bots/{id}/purge` | Delete a Bot's archive. |
| `clearConversation` | POST | `/api/v1/agent/bots/{id}/forget` | Make a Bot forget its conversation. |
| `connectRealtime` | GET | `/api/v1/agent/bots/{id}/realtime` | Talk to a Bot with an OpenAI Realtime client (WebSocket). |
| `connectTwilio` | GET | `/api/v1/agent/bots/{id}/twilio` | Connect a Twilio Media Stream to a Bot (WebSocket). |
| `connectVoice` | GET | `/api/v1/agent/bots/{id}/voice` | Talk to a Bot by voice (WebSocket). |
| `create` | POST | `/api/v1/agent/bots` | Create a Bot. |
| `delete` | DELETE | `/api/v1/agent/bots/{id}` | Delete a Bot. |
| `get` | GET | `/api/v1/agent/bots/{id}` | Get a Bot. |
| `getArchive` | GET | `/api/v1/agent/bots/{id}/archive` | Read a Bot's archive. |
| `getArchiveAll` | GET | `/api/v1/agent/bots/{id}/archive` | Read a Bot's archive. (collect all pages) |
| `getArchiveIterator` | GET | `/api/v1/agent/bots/{id}/archive` | Read a Bot's archive. (async iterator) |
| `getLogs` | GET | `/api/v1/agent/bots/{id}/log` | Read a Bot's log. |
| `getLogsAll` | GET | `/api/v1/agent/bots/{id}/log` | Read a Bot's log. (collect all pages) |
| `getLogsIterator` | GET | `/api/v1/agent/bots/{id}/log` | Read a Bot's log. (async iterator) |
| `getMessaging` | GET | `/api/v1/agent/bots/{id}/messaging` | Read a Bot's messaging switch and public keys. |
| `getVoiceCheck` | GET | `/api/v1/agent/bots/{id}/voice/check` | Check that a Bot can talk by voice. |
| `list` | GET | `/api/v1/agent/bots` | List the Bots. |
| `listAll` | GET | `/api/v1/agent/bots` | List the Bots. (collect all pages) |
| `listDelegates` | GET | `/api/v1/agent/bots/{id}/delegates` | List a Bot's delegates. |
| `listDelegatesAll` | GET | `/api/v1/agent/bots/{id}/delegates` | List a Bot's delegates. (collect all pages) |
| `listDelegatesIterator` | GET | `/api/v1/agent/bots/{id}/delegates` | List a Bot's delegates. (async iterator) |
| `listIterator` | GET | `/api/v1/agent/bots` | List the Bots. (async iterator) |
| `markSeen` | POST | `/api/v1/agent/bots/{id}/seen` | Say that the owner has seen a Bot's log. |
| `reset` | POST | `/api/v1/agent/bots/{id}/reset` | Give a Bot a new session. |
| `resumeAll` | POST | `/api/v1/agent/bots/resume` | Resume suspended Bots. |
| `setGuardrails` | PUT | `/api/v1/agent/bots/{id}/guardrails` | Replace a Bot's guardrails. |
| `setMessaging` | PUT | `/api/v1/agent/bots/{id}/messaging` | Turn a Bot's messaging on or off. |
| `stopDelegate` | POST | `/api/v1/agent/bots/{id}/delegates/{sid}/stop` | Stop one of a Bot's delegates now. |
| `streamLogs` | GET | `/api/v1/agent/bots/{id}/stream` | Follow a Bot's log (SSE). |
| `update` | PATCH | `/api/v1/agent/bots/{id}` | Change a Bot's settings. |

### `client.agent.bots.channels`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `addPrincipal` | POST | `/api/v1/agent/bots/{id}/channels/{cid}/principals` | Pair a person with a channel by their user id in the chat app. |
| `cancelPairing` | DELETE | `/api/v1/agent/bots/{id}/channels/{cid}/pairing` | Cancel a channel's pairing code. |
| `create` | POST | `/api/v1/agent/bots/{id}/channels` | Connect a Bot to a chat app. |
| `createPairing` | POST | `/api/v1/agent/bots/{id}/channels/{cid}/pairing` | Make a pairing code for a channel. |
| `delete` | DELETE | `/api/v1/agent/bots/{id}/channels/{cid}` | Delete one of a Bot's chat channels. |
| `deleteChat` | DELETE | `/api/v1/agent/bots/{id}/channels/{cid}/chats/{chat}` | Forget a chat. |
| `get` | GET | `/api/v1/agent/bots/{id}/channels/{cid}` | Get one of a Bot's chat channels. |
| `getSettings` | GET | `/api/v1/agent/bots/{id}/channel-settings` | Get a Bot's channel-wide settings. |
| `getSetup` | GET | `/api/v1/agent/bots/{id}/channels/setup` | How to get the credentials of a chat app. |
| `list` | GET | `/api/v1/agent/bots/{id}/channels` | List a Bot's chat channels. |
| `listAll` | GET | `/api/v1/agent/bots/{id}/channels` | List a Bot's chat channels. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/bots/{id}/channels` | List a Bot's chat channels. (async iterator) |
| `removePrincipal` | DELETE | `/api/v1/agent/bots/{id}/channels/{cid}/principals/{pid}` | Unpair a person. |
| `setCredentials` | PUT | `/api/v1/agent/bots/{id}/channels/{cid}/credentials` | Replace a channel's credentials. |
| `update` | PATCH | `/api/v1/agent/bots/{id}/channels/{cid}` | Change one of a Bot's chat channels. |
| `updateChat` | PATCH | `/api/v1/agent/bots/{id}/channels/{cid}/chats/{chat}` | Approve, mute or configure a chat. |
| `updatePrincipal` | PATCH | `/api/v1/agent/bots/{id}/channels/{cid}/principals/{pid}` | Change a paired person. |
| `updateSettings` | PATCH | `/api/v1/agent/bots/{id}/channel-settings` | Change a Bot's channel-wide settings. |

### `client.agent.bots.files`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/agent/bots/{id}/files/{file_id}` | Delete a Bot file. |
| `download` | GET | `/api/v1/agent/bots/{id}/files/{file_id}/content` | Download a Bot file. |
| `get` | GET | `/api/v1/agent/bots/{id}/files/{file_id}` | Read a Bot file's metadata. |
| `list` | GET | `/api/v1/agent/bots/{id}/files` | List a Bot's files. |
| `listAll` | GET | `/api/v1/agent/bots/{id}/files` | List a Bot's files. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/bots/{id}/files` | List a Bot's files. (async iterator) |
| `upload` | POST | `/api/v1/agent/bots/{id}/files` | Upload a file to a Bot. |

### `client.agent.bots.messages`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getByKey` | GET | `/api/v1/agent/bots/{id}/messages/by-key/{key}` | Read a Bot message by its idempotency key. |
| `send` | POST | `/api/v1/agent/bots/{id}/messages` | Post a message to a Bot. |
| `sendAudio` | POST | `/api/v1/agent/bots/{id}/messages/audio` | Post a spoken message to a Bot. |

### `client.agent.bots.noticed`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `answer` | POST | `/api/v1/agent/bots/{id}/noticed/{fault}/answer` | Answer a fault a Bot noticed. |
| `list` | GET | `/api/v1/agent/bots/{id}/noticed` | List the faults a Bot noticed by itself. |
| `report` | POST | `/api/v1/agent/bots/{id}/noticed` | Hand in a fault a script noticed. |
| `unsilence` | DELETE | `/api/v1/agent/bots/{id}/noticed/silenced/{fault}` | Hear of a silenced matter again. |

### `client.agent.bots.peers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `activate` | POST | `/api/v1/agent/bots/{id}/peers/{pair_id}/activate` | Activate one of a Bot's peers. |
| `delete` | DELETE | `/api/v1/agent/bots/{id}/peers/{pair_id}` | Remove one of a Bot's peers. |
| `get` | GET | `/api/v1/agent/bots/{id}/peers/{pair_id}` | Read one of a Bot's peers. |
| `list` | GET | `/api/v1/agent/bots/{id}/peers` | List a Bot's peers. |
| `set` | PUT | `/api/v1/agent/bots/{id}/peers/{pair_id}` | Install one of a Bot's peers. |

### `client.agent.bots.watch`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/bots/{id}/watch` | Read what a Bot looks at by itself. |
| `set` | PUT | `/api/v1/agent/bots/{id}/watch` | Set what a Bot looks at by itself. |

### `client.agent.changes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/changes` | Change tokens for the Work lists. |
| `stream` | GET | `/api/v1/agent/changes/stream` | Stream the change tokens (SSE). |

### `client.agent.completions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/completions` | Run one tool-free model completion. |

### `client.agent.computers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/agent/computers` | List computers in a realm (for binding). |
| `listAll` | GET | `/api/v1/agent/computers` | List computers in a realm (for binding). (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/computers` | List computers in a realm (for binding). (async iterator) |

### `client.agent.definitions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `copy` | POST | `/api/v1/agent/agents/{name}/copy` | Copy a chat agent. |
| `create` | POST | `/api/v1/agent/agents` | Create a chat-agent definition. |
| `delete` | DELETE | `/api/v1/agent/agents/{name}` | Delete a custom chat agent. |
| `getSource` | GET | `/api/v1/agent/agents/{name}/source` | Read a chat agent's source. |
| `list` | GET | `/api/v1/agent/agents` | List chat-agent definitions. |
| `listAll` | GET | `/api/v1/agent/agents` | List chat-agent definitions. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/agents` | List chat-agent definitions. (async iterator) |
| `rename` | POST | `/api/v1/agent/agents/{name}/rename` | Rename a chat agent. |
| `reset` | POST | `/api/v1/agent/agents/{name}/reset-to-shipped` | Reset an agent to its shipped default. |
| `setEffort` | PATCH | `/api/v1/agent/agents/{name}/effort` | Set an agent's reasoning effort. |
| `setModel` | PATCH | `/api/v1/agent/agents/{name}/model` | Set an agent's model. |
| `setSource` | PUT | `/api/v1/agent/agents/{name}/source` | Write a chat agent's source. |
| `setTools` | PATCH | `/api/v1/agent/agents/{name}/tools` | Set an agent's tool allow-list. |
| `setTurnLimit` | PATCH | `/api/v1/agent/agents/{name}/turns` | Set an agent's max-turns. |
| `toggleTool` | POST | `/api/v1/agent/agents/{name}/tools/{tool}/toggle` | Toggle a single tool for an agent. |

### `client.agent.feeds`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/feeds` | Create a Feed. |
| `delete` | DELETE | `/api/v1/agent/feeds/{feed}` | Delete a Feed. |
| `get` | GET | `/api/v1/agent/feeds/{feed}` | Read a Feed. |
| `list` | GET | `/api/v1/agent/feeds` | List the Feeds. |
| `pause` | POST | `/api/v1/agent/feeds/{feed}/pause` | Pause a Feed. |
| `sendDecisions` | POST | `/api/v1/agent/feeds/{feed}/send-now` | Send the decisions to the Bot now. |
| `start` | POST | `/api/v1/agent/feeds/{feed}/start` | Start a Feed. |
| `update` | PATCH | `/api/v1/agent/feeds/{feed}` | Change a Feed. |

### `client.agent.feeds.bots`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `update` | PATCH | `/api/v1/agent/feeds/{feed}/bots/{bot}` | Set how many questions a Bot may put in. |

### `client.agent.feeds.cards`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `answer` | POST | `/api/v1/agent/feeds/{feed}/cards/{card}/answer` | Answer a card. |
| `get` | GET | `/api/v1/agent/feeds/{feed}/cards/{card}` | Read a card. |
| `getFile` | GET | `/api/v1/agent/feeds/{feed}/cards/{card}/files/{point}/{number}` | Read a file of a card. |
| `list` | GET | `/api/v1/agent/feeds/{feed}/cards` | Read the cards that wait. |
| `reportMeasurement` | POST | `/api/v1/agent/feeds/{feed}/cards/{card}/files/{point}/{number}/measured` | Say what is wrong with a finished sheet. |
| `undo` | POST | `/api/v1/agent/feeds/{feed}/undo` | Undo the last answer. |

### `client.agent.feeds.costs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/agent/feeds/{feed}/costs` | List the costs. |

### `client.agent.feeds.direction`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `set` | PUT | `/api/v1/agent/feeds/{feed}/direction` | Say what you want to be asked about next. |
| `tell` | POST | `/api/v1/agent/feeds/{feed}/direction/tell` | Tell your Bot the line. |

### `client.agent.feeds.made`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `export` | POST | `/api/v1/agent/feeds/{feed}/made/{made}/put-in` | Put a made thing into the folder. |
| `get` | GET | `/api/v1/agent/feeds/{feed}/made/{made}` | Read a made thing. |
| `list` | GET | `/api/v1/agent/feeds/{feed}/made` | List the made things. |
| `remake` | POST | `/api/v1/agent/feeds/{feed}/made/{made}/again` | Make it again. |
| `withdraw` | POST | `/api/v1/agent/feeds/{feed}/made/{made}/take-out` | Take a made thing out of the folder. |

### `client.agent.feeds.making`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/feeds/{feed}/making/{point}` | Read what the Bot is making. |
| `tell` | POST | `/api/v1/agent/feeds/{feed}/making/words` | Say something about what the Bot is making. |

### `client.agent.feeds.map`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `decide` | PUT | `/api/v1/agent/feeds/{feed}/map/{place}` | Decide a place on the map. |
| `get` | GET | `/api/v1/agent/feeds/{feed}/map` | Read the map. |
| `reopen` | POST | `/api/v1/agent/feeds/{feed}/map/{place}/take-back` | Take back an answer given for you, or something told directly. |

### `client.agent.feeds.models`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/agent/feeds/model-choices` | List the models a Feed can use here. |

### `client.agent.feeds.settings`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/feeds/settings` | Read whether Feeds are on. |
| `set` | PUT | `/api/v1/agent/feeds/settings` | Turn Feeds on or off. |

### `client.agent.feeds.wishes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/agent/feeds/{feed}/wishes` | Add a wish. |
| `remove` | DELETE | `/api/v1/agent/feeds/{feed}/wishes/{wish}` | Remove a wish. |

### `client.agent.files`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/agent/agent-files` | List the files that shape the agents. |
| `listAll` | GET | `/api/v1/agent/agent-files` | List the files that shape the agents. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/agent-files` | List the files that shape the agents. (async iterator) |

### `client.agent.fusions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/agent/settings/fusion/{slug}` | Delete a fusion composite. |
| `deleteInvalid` | POST | `/api/v1/agent/settings/fusion/invalid/{index}/delete` | Remove a broken fusion entry. |
| `list` | GET | `/api/v1/agent/settings/fusion` | List fusion composites. |
| `listAll` | GET | `/api/v1/agent/settings/fusion` | List fusion composites. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/settings/fusion` | List fusion composites. (async iterator) |
| `repairInvalid` | POST | `/api/v1/agent/settings/fusion/invalid/{index}/repair` | Replace a broken fusion entry. |
| `set` | PUT | `/api/v1/agent/settings/fusion/{slug}` | Create or update a fusion composite. |

### `client.agent.gates`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `answer` | POST | `/api/v1/agent/sessions/{id}/answer` | Answer a parked question gate. |
| `approve` | POST | `/api/v1/agent/sessions/{id}/confirm` | Answer a parked confirm gate (on an always-approval session also --gate-id, --generation and the approver lease). |
| `deny` | POST | `/api/v1/agent/sessions/{id}/confirm` | Answer a parked confirm gate (on an always-approval session also --gate-id, --generation and the approver lease). |
| `list` | GET | `/api/v1/agent/gates` | List the gates waiting for a human. |
| `listAll` | GET | `/api/v1/agent/gates` | List the gates waiting for a human. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/gates` | List the gates waiting for a human. (async iterator) |
| `suggest` | POST | `/api/v1/agent/sessions/{id}/answer:assist` | Propose answers for a parked question (helper model). |

### `client.agent.github`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createIssue` | POST | `/api/v1/agent/github/issues` | Open an issue. |
| `getDiff` | GET | `/api/v1/agent/github/diff` | Read the working-tree diff. |
| `getStatus` | GET | `/api/v1/agent/github/status` | GitHub working-tree status. |
| `listIssues` | GET | `/api/v1/agent/github/issues` | List issues. |
| `popStash` | POST | `/api/v1/agent/github/stash/pop` | Restore the most recent stash entry. |
| `pushStash` | POST | `/api/v1/agent/github/stash` | Stash the working tree. |
| `sync` | POST | `/api/v1/agent/github/sync` | Sync (fetch → pull → push). |
| `useAccount` | POST | `/api/v1/agent/github/auth/active` | Switch the active GitHub account. |

### `client.agent.github.auth`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getStatus` | GET | `/api/v1/agent/github/auth/status` | GitHub auth status. |
| `login` | POST | `/api/v1/agent/github/auth/login` | Sign in to GitHub with a personal access token (body token, required); the call ends signed in. |
| `logout` | POST | `/api/v1/agent/github/auth/logout` | Remove a linked GitHub account. |
| `poll` | POST | `/api/v1/agent/github/auth/login/poll` | Poll a GitHub device-flow login to completion. |
| `start` | POST | `/api/v1/agent/github/auth/login` | Start a GitHub device-flow login: answers the user code and verification URL; finish with auth.poll(). |

### `client.agent.github.branches`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/github/branch` | Create a branch. |
| `delete` | POST | `/api/v1/agent/github/branch/delete` | Force-delete a local branch. |
| `getRemote` | GET | `/api/v1/agent/github/remote-branch` | Read a branch's head on GitHub. |
| `list` | GET | `/api/v1/agent/github/branches` | List GitHub branches. |
| `use` | POST | `/api/v1/agent/github/branch/switch` | Switch to an existing branch. |

### `client.agent.github.commits`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/github/commit` | Stage all and commit. |
| `list` | GET | `/api/v1/agent/github/log` | Read recent commit history. |
| `suggestMessage` | POST | `/api/v1/agent/github/commit/suggest-message` | Draft a commit message with a model. |

### `client.agent.github.prs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `checkout` | POST | `/api/v1/agent/github/pr/checkout` | Check out a pull request. |
| `create` | POST | `/api/v1/agent/github/pr` | Open a pull request. |
| `list` | GET | `/api/v1/agent/github/pr` | List pull requests. |
| `merge` | POST | `/api/v1/agent/github/pr/merge` | Merge a pull request. |

### `client.agent.github.repos`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clone` | POST | `/api/v1/agent/github/clone` | Clone a GitHub repository. |
| `list` | GET | `/api/v1/agent/github/repos` | List GitHub repos. |
| `resolve` | GET | `/api/v1/agent/github/identity` | Resolve the bound repository's owner/name. |
| `setCredentials` | POST | `/api/v1/agent/github/repo/reconnect` | Re-write a checkout's GitHub credential. |

### `client.agent.github.worktrees`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/github/worktrees` | Add a linked worktree. |
| `delete` | POST | `/api/v1/agent/github/worktrees/remove` | Remove a linked worktree. |
| `list` | GET | `/api/v1/agent/github/worktrees` | List linked worktrees. |

### `client.agent.headless`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `start` | POST | `/api/v1/agent/headless/runs` | Create a headless one-shot run. |

### `client.agent.hooks`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createWriteIntent` | POST | `/api/v1/agent/hooks/begin-write` | Begin a hook write (nonce). |
| `delete` | DELETE | `/api/v1/agent/hooks` | Delete a hook. |
| `disable` | POST | `/api/v1/agent/hooks/toggle` | Toggle a hook. |
| `disableAll` | POST | `/api/v1/agent/hooks/disable-all` | Disable all hooks. |
| `enable` | POST | `/api/v1/agent/hooks/toggle` | Toggle a hook. |
| `enableAll` | POST | `/api/v1/agent/hooks/disable-all` | Resume hooks: clear the hook suspension in the selected scope. Hooks stay suspended when another settings layer still sets it. |
| `getRules` | GET | `/api/v1/agent/hooks/rules` | Get the tool-call rules. |
| `list` | GET | `/api/v1/agent/hooks` | List hooks. |
| `reload` | POST | `/api/v1/agent/hooks/reload` | Reload hooks from disk. |
| `run` | POST | `/api/v1/agent/hooks/test` | Run hooks now. With `command` it executes that unsaved command inline; without it, it executes the saved hooks matching `event` and `match_value`. This executes commands; use `hooks.test` to dry-run a shipped hook. |
| `setRules` | POST | `/api/v1/agent/hooks/rules` | Set the tool-call rules. |
| `test` | POST | `/api/v1/agent/hooks/test` | Dry-run a shipped hook, chosen by `shipped_id`. Nothing is executed. |
| `trust` | POST | `/api/v1/agent/hooks/trust/ack` | Acknowledge hook trust. |
| `upsert` | PUT | `/api/v1/agent/hooks` | Upsert a hook. |

### `client.agent.jev`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `decide` | POST | `/api/v1/agent/jev/decide` | Ask Jev to decide. |
| `decideForSession` | POST | `/api/v1/agent/sessions/{id}/jev/decide` | Ask Jev to decide on behalf of a session. |
| `getSettings` | GET | `/api/v1/agent/jev/settings` | Read the Jev settings. |
| `listModels` | GET | `/api/v1/agent/jev/models` | List the models Jev can use. |
| `test` | POST | `/api/v1/agent/jev/test` | Test Jev with one tiny decision. |
| `updateSettings` | PUT | `/api/v1/agent/jev/settings` | Change the Jev settings. |

### `client.agent.jobs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/agent/jobs/{id}` | Cancel a pending/running job, or delete a finished record. |
| `get` | GET | `/api/v1/agent/jobs/{id}` | Get an async job's status. |
| `getResult` | GET | `/api/v1/agent/jobs/{id}/result` | Get an async job's result. |

### `client.agent.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `checkPortLink` | POST | `/api/v1/agent/hoody/port-check` | Check one port of this agent's computer through its Hoody link. |
| `getHealth` | GET | `/api/v1/agent/health` | Standardized health check. |
| `getMetrics` | GET | `/api/v1/agent/metrics` | Prometheus metrics. |
| `getVersion` | GET | `/api/v1/agent/version` | Agent API version and capabilities. |
| `restart` | POST | `/api/v1/agent/restart` | Restart the agent. |

### `client.agent.logs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `export` | GET | `/api/v1/agent/logs/export` | Export logs as a downloadable file. |
| `get` | GET | `/api/v1/agent/logs/entries/{ref}` | Read a log entry. |
| `getStats` | GET | `/api/v1/agent/logs/stats` | Log statistics. |
| `list` | GET | `/api/v1/agent/logs` | Query logs. |
| `listSources` | GET | `/api/v1/agent/logs/sources` | Log sources. |
| `stream` | GET | `/api/v1/agent/logs/stream` | Stream the log tail (SSE). |

### `client.agent.loops`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/sessions/{id}/loops` | Create a loop. |
| `delete` | DELETE | `/api/v1/agent/sessions/{id}/loops/{loopId}` | Delete a loop. |
| `list` | GET | `/api/v1/agent/loops` | List loops across all sessions. |
| `listAll` | GET | `/api/v1/agent/loops` | List loops across all sessions. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/loops` | List loops across all sessions. (async iterator) |
| `startRun` | POST | `/api/v1/agent/sessions/{id}/loops/{loopId}/run-now` | Run a loop immediately. |
| `suggestSchedule` | POST | `/api/v1/agent/schedules/suggest` | Suggest a schedule from words. |
| `update` | PATCH | `/api/v1/agent/sessions/{id}/loops/{loopId}` | Update a loop. |

### `client.agent.mcp`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createWriteIntent` | POST | `/api/v1/agent/mcp/write-intents` | Begin an MCP config write. |
| `delete` | DELETE | `/api/v1/agent/mcp/servers` | Delete an MCP server. |
| `disable` | POST | `/api/v1/agent/mcp/servers/enable` | Enable or disable an MCP server. |
| `enable` | POST | `/api/v1/agent/mcp/servers/enable` | Enable or disable an MCP server. |
| `import` | POST | `/api/v1/agent/mcp/import` | Import MCP servers from another tool's config. |
| `list` | GET | `/api/v1/agent/mcp/servers` | List configured MCP servers. |
| `previewImport` | POST | `/api/v1/agent/mcp/parse` | Preview an MCP config import. |
| `reconnect` | POST | `/api/v1/agent/mcp/reconnect` | Reload MCP config and reconnect. |
| `test` `deprecated` | POST | `/api/v1/agent/mcp/probe` | Probe an MCP server without saving it. |
| `upsert` | PUT | `/api/v1/agent/mcp/servers` | Create or update an MCP server. |

### `client.agent.memory`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `claimDataHost` | PUT | `/api/v1/agent/memory/datahost` | Assign this computer as the memory data host. |
| `consolidate` | POST | `/api/v1/agent/memory/consolidate` | Trigger a memory consolidation pass. |
| `createWriteIntent` | POST | `/api/v1/agent/memory/write-intents` | Begin a guarded memory write (intent). |
| `deleteProject` | DELETE | `/api/v1/agent/memory/projects/{project}` | Erase a memory project. |
| `deleteStore` | DELETE | `/api/v1/agent/memory/store` | Erase the whole local memory store. |
| `disable` | PUT | `/api/v1/agent/memory/enabled` | Toggle memory capture. |
| `enable` | PUT | `/api/v1/agent/memory/enabled` | Toggle memory capture. |
| `flush` | POST | `/api/v1/agent/memory/flush` | Flush the memory store. |
| `getDataHost` | GET | `/api/v1/agent/memory/datahost` | Read the realm's memory data host. |
| `getGraph` | GET | `/api/v1/agent/memory/graph` | Read a project's memory relation graph. |
| `getStatus` | GET | `/api/v1/agent/memory/status` | Read memory subsystem status. |
| `listProjects` | GET | `/api/v1/agent/memory/projects` | List memory projects. |
| `listProjectsAll` | GET | `/api/v1/agent/memory/projects` | List memory projects. (collect all pages) |
| `listProjectsIterator` | GET | `/api/v1/agent/memory/projects` | List memory projects. (async iterator) |
| `search` | POST | `/api/v1/agent/memory/search` | Search memory (hybrid recall). |

### `client.agent.memory.items`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/memory/items` | Save a memory item. |
| `delete` | DELETE | `/api/v1/agent/memory/items` | Delete a memory item. |
| `get` | GET | `/api/v1/agent/memory/items/{id}` | Read a memory item. |
| `list` | GET | `/api/v1/agent/memory/items` | List memory items. |
| `listAll` | GET | `/api/v1/agent/memory/items` | List memory items. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/memory/items` | List memory items. (async iterator) |
| `update` | PATCH | `/api/v1/agent/memory/items/{id}` | Edit a memory item. |

### `client.agent.models`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/models/{spec}` | Get a model by spec. |
| `list` | GET | `/api/v1/agent/models` | List models. |
| `listAll` | GET | `/api/v1/agent/models` | List models. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/models` | List models. (async iterator) |

### `client.agent.providers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/providers` | Create a custom provider. |
| `delete` | DELETE | `/api/v1/agent/providers/{id}` | Delete a custom provider. |
| `deleteApiKey` | DELETE | `/api/v1/agent/providers/{id}/auth/api-key` | Delete a provider API key. |
| `get` | GET | `/api/v1/agent/providers/{id}` | Get a provider. |
| `list` | GET | `/api/v1/agent/providers` | List LLM providers. |
| `listAll` | GET | `/api/v1/agent/providers` | List LLM providers. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/providers` | List LLM providers. (async iterator) |
| `setApiKey` | PUT | `/api/v1/agent/providers/{id}/auth/api-key` | Store a provider API key. |
| `update` | PATCH | `/api/v1/agent/providers/{id}` | Change a custom provider. |

### `client.agent.providers.accounts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/agent/providers/{id}/auth/accounts` | Add an OAuth account to a provider's pool. |
| `list` | GET | `/api/v1/agent/providers/{id}/auth/accounts` | List a provider's OAuth account pool. |
| `listAll` | GET | `/api/v1/agent/providers/{id}/auth/accounts` | List a provider's OAuth account pool. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/providers/{id}/auth/accounts` | List a provider's OAuth account pool. (async iterator) |
| `remove` | DELETE | `/api/v1/agent/providers/{id}/auth/accounts/{key}` | Remove a pooled OAuth account. |
| `setOrder` | PUT | `/api/v1/agent/providers/{id}/auth/accounts/order` | Set the rotation order of a provider's accounts. |
| `use` | PUT | `/api/v1/agent/providers/{id}/auth/accounts/{key}/active` | Make a pooled OAuth account active. |

### `client.agent.providers.auth`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getStatus` | GET | `/api/v1/agent/providers/{id}/auth` | Get a provider's auth status. |
| `setDefault` | PUT | `/api/v1/agent/providers/{id}/auth/default` | Set a provider's default credential method. |
| `test` | POST | `/api/v1/agent/providers/{id}/auth/test` | Try a provider's stored API key. |

### `client.agent.providers.oauth`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | DELETE | `/api/v1/agent/providers/{id}/auth/oauth/{job}` | Cancel a provider OAuth login. |
| `logout` | DELETE | `/api/v1/agent/providers/{id}/auth/oauth` | Remove a provider's OAuth login. |
| `poll` | GET | `/api/v1/agent/providers/{id}/auth/oauth/{job}` | Poll a provider OAuth login. |
| `start` | POST | `/api/v1/agent/providers/{id}/auth/oauth` | Start a provider OAuth login. |
| `submitCode` | POST | `/api/v1/agent/providers/{id}/auth/oauth/{job}/code` | Submit a provider OAuth authorization code. |

### `client.agent.realms`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/agent/realms` | List realms (for binding). |
| `listAll` | GET | `/api/v1/agent/realms` | List realms (for binding). (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/realms` | List realms (for binding). (async iterator) |
| `use` | PUT | `/api/v1/agent/hoody/realm` | Switch the agent's active realm. |

### `client.agent.realms.secrets`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `copy` | POST | `/api/v1/agent/realms/{realm_id}/secrets/copy` | Copy named secrets into a realm. |
| `getCopyPlan` | GET | `/api/v1/agent/realms/{realm_id}/secrets/copy-plan` | List the secrets that can be copied into a realm. |

### `client.agent.realms.tokens`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/agent/hoody/realm-tokens` | List the agent's realm tokens. |
| `revoke` | DELETE | `/api/v1/agent/hoody/realm-tokens/{realm_id}` | Revoke the agent's tokens for a realm. |

### `client.agent.scripts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `deleteInstance` | POST | `/api/v1/agent/script-instances/delete` | Delete a managed script. |
| `listInstances` | GET | `/api/v1/agent/script-instances` | List a computer's managed scripts. |
| `moveInstance` | POST | `/api/v1/agent/script-instances/move` | Move or rename a managed script. |

### `client.agent.scripts.templates`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/script-templates/{name}` | Get one script template. |
| `instantiate` | POST | `/api/v1/agent/script-templates/{name}/instantiate` | Make a script from a template. |
| `list` | GET | `/api/v1/agent/script-templates` | List script templates. |

### `client.agent.sessions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `close` | POST | `/api/v1/agent/sessions/{id}/close` | Close this gateway's connection to a session. |
| `connect` | GET | `/api/v1/agent/sessions/{id}/stream` | Attach to a session's event stream (WebSocket / SSE). |
| `create` | POST | `/api/v1/agent/sessions` | Create, fork, or attach a session. |
| `createScriptInstance` | POST | `/api/v1/agent/sessions/{id}/script-instances` | Make a script from any template in a session's realm. |
| `delete` | DELETE | `/api/v1/agent/sessions/{id}` | Close a session and hard-delete it: the persisted record is removed too, not only the live connection. |
| `disableHoodyEnv` | PATCH | `/api/v1/agent/sessions/{id}/hoody-env` | Toggle Hoody shell-env injection. |
| `disableYolo` | PATCH | `/api/v1/agent/sessions/{id}/yolo` | Turn Allow everything on or off for this chat. |
| `enableHoodyEnv` | PATCH | `/api/v1/agent/sessions/{id}/hoody-env` | Toggle Hoody shell-env injection. |
| `enableYolo` | PATCH | `/api/v1/agent/sessions/{id}/yolo` | Turn Allow everything on or off for this chat. |
| `get` | GET | `/api/v1/agent/sessions/{id}` | Get a session summary. |
| `getCreateKey` | GET | `/api/v1/agent/session-create-keys/{key}` | Read what a keyed session create became. |
| `getImage` | GET | `/api/v1/agent/sessions/{id}/images/{image_id}` | Read an image attached to a session message. |
| `getShellOutput` | GET | `/api/v1/agent/sessions/{id}/bash-jobs/{job_id}/output` | Read the end of a background shell's output. |
| `getSnapshot` | GET | `/api/v1/agent/sessions/{id}/state` | Read a session's recoverable state. |
| `getTranscript` | GET | `/api/v1/agent/sessions/{id}/transcript` | Read a session's transcript without attaching. |
| `getUsage` | GET | `/api/v1/agent/sessions/{id}/usage` | Read a session's per-call LLM usage. |
| `getUsageAll` | GET | `/api/v1/agent/sessions/{id}/usage` | Read a session's per-call LLM usage. (collect all pages) |
| `getUsageIterator` | GET | `/api/v1/agent/sessions/{id}/usage` | Read a session's per-call LLM usage. (async iterator) |
| `list` | GET | `/api/v1/agent/sessions` | List sessions. |
| `listAll` | GET | `/api/v1/agent/sessions` | List sessions. (collect all pages) |
| `listApplicableRules` | GET | `/api/v1/agent/sessions/{id}/rules/applies` | Which tool-call rules apply. |
| `listDirectories` | GET | `/api/v1/agent/sessions/cwds` | List distinct session working directories. |
| `listIterator` | GET | `/api/v1/agent/sessions` | List sessions. (async iterator) |
| `listLoops` | GET | `/api/v1/agent/sessions/{id}/loops` | List a session's loops. |
| `listLoopsAll` | GET | `/api/v1/agent/sessions/{id}/loops` | List a session's loops. (collect all pages) |
| `listLoopsIterator` | GET | `/api/v1/agent/sessions/{id}/loops` | List a session's loops. (async iterator) |
| `listShells` | GET | `/api/v1/agent/sessions/{id}/bash-jobs` | List a session's background shells. |
| `listSlashCommands` | GET | `/api/v1/agent/sessions/{id}/slash-commands` | List the slash commands a session's chat offers. |
| `listSlashCommandsAll` | GET | `/api/v1/agent/sessions/{id}/slash-commands` | List the slash commands a session's chat offers. (collect all pages) |
| `listSlashCommandsIterator` | GET | `/api/v1/agent/sessions/{id}/slash-commands` | List the slash commands a session's chat offers. (async iterator) |
| `markSeen` | POST | `/api/v1/agent/sessions/{id}/seen` | Say that the last turn of a session was seen. |
| `rename` | PATCH | `/api/v1/agent/sessions/{id}` | Rename a session. |
| `replay` | GET | `/api/v1/agent/sessions/{id}/replay` | Replay a live session's buffered events. |
| `retireCreateKey` | POST | `/api/v1/agent/session-create-keys/{key}/retire` | Retire a session create key no read found. |
| `review` | POST | `/api/v1/agent/sessions/{id}/review` | Review the session's last turn now. |
| `setAfterCompaction` | PUT | `/api/v1/agent/sessions/{id}/after-compaction` | Set the message re-added after every compaction. |
| `setAgent` | PATCH | `/api/v1/agent/sessions/{id}/agent` | Switch the chat agent. |
| `setEffort` | PATCH | `/api/v1/agent/sessions/{id}/effort` | Set reasoning effort. |
| `setModel` | PATCH | `/api/v1/agent/sessions/{id}/model` | Switch the session model. |
| `setVerbosity` | PATCH | `/api/v1/agent/sessions/{id}/verbosity` | Set response verbosity. |
| `startWorkflow` | POST | `/api/v1/agent/sessions/{id}/workflows/{name}/runs` | Run a workflow onto an existing session. |
| `stopShell` | POST | `/api/v1/agent/sessions/{id}/bash-jobs/{job_id}/stop` | Stop one of a session's background shells. |
| `stream` | GET | `/api/v1/agent/sessions/{id}/stream` | Attach to a session's event stream (WebSocket / SSE). (Server-Sent Events) |
| `streamMany` | GET | `/api/v1/agent/sessions:events` | Watch up to 32 live sessions' events on one stream (SSE). |
| `trim` | POST | `/api/v1/agent/sessions/{id}/trim` | Trim session history to a turn index. |

### `client.agent.sessions.approval`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `deleteRule` | DELETE | `/api/v1/agent/sessions/{id}/approval/rules/{tool}` | Remove one session permission rule. |
| `get` | GET | `/api/v1/agent/sessions/{id}/approval` | Read a session's approval policy. |
| `setRule` | PUT | `/api/v1/agent/sessions/{id}/approval/rules/{tool}` | Set one session permission rule. |
| `update` | PUT | `/api/v1/agent/sessions/{id}/approval` | Set a session's approval mode and lock. |

### `client.agent.sessions.approverLease`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `claim` | POST | `/api/v1/agent/sessions/{id}/approver-lease` | Acquire the right to answer this session's gates. |
| `release` | DELETE | `/api/v1/agent/sessions/{id}/approver-lease` | Release the approver lease. |
| `renew` | PATCH | `/api/v1/agent/sessions/{id}/approver-lease` | Renew the approver lease. |

### `client.agent.sessions.attachments`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `claim` | POST | `/api/v1/agent/sessions/{id}/attachments` | Hold a live session (and its parked gate) alive. |
| `release` | DELETE | `/api/v1/agent/sessions/{id}/attachments/{lease_id}` | Release an attachment lease. |
| `renew` | PATCH | `/api/v1/agent/sessions/{id}/attachments/{lease_id}` | Renew an attachment lease. |

### `client.agent.sessions.autoReply`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `disableWrites` | PATCH | `/api/v1/agent/sessions/{id}/auto-reply/writes` | Flip the auto-reply write opt-in. |
| `enableWrites` | PATCH | `/api/v1/agent/sessions/{id}/auto-reply/writes` | Flip the auto-reply write opt-in. |
| `update` | PATCH | `/api/v1/agent/sessions/{id}/auto-reply` | Arm/disarm the auto-reply loop. |

### `client.agent.sessions.autoReview`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `listReports` | GET | `/api/v1/agent/sessions/{id}/auto-review/reports` | List the reports of a session's automatic reviews. |
| `update` | PUT | `/api/v1/agent/sessions/{id}/auto-review` | Set the session's automatic-review settings. |

### `client.agent.sessions.commands`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/sessions/{id}/commands/{command_id}` | Get a command's receipt. |
| `getByKey` | GET | `/api/v1/agent/sessions/{id}/commands/by-key/{key}` | Read a command by its idempotency key. |
| `retireKey` | POST | `/api/v1/agent/sessions/{id}/commands/by-key/{key}/retire` | Retire a command key no read found. |
| `send` | POST | `/api/v1/agent/sessions/{id}/commands` | Send a message, an interrupt or a stop to a session. |
| `withdraw` | POST | `/api/v1/agent/sessions/{id}/commands/{command_id}/withdraw` | Take back a queued message. |

### `client.agent.sessions.parallelHelpers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `update` | PUT | `/api/v1/agent/sessions/{id}/parallel-helpers` | Set how many of the session's helpers run at once. |

### `client.agent.sessions.tasks`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | POST | `/api/v1/agent/sessions/{id}/tasks/{tid}/cancel` | Cancel a background task. |
| `cancelAll` | POST | `/api/v1/agent/sessions/{id}/tasks/cancel` | Cancel all background tasks. |
| `getTranscript` | GET | `/api/v1/agent/sessions/{id}/tasks/{tid}/transcript` | Read a background task's transcript. |
| `list` | GET | `/api/v1/agent/sessions/{id}/tasks` | List a session's background tasks. |

### `client.agent.sessions.tools`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/agent/sessions/{id}/tools` | List a session's effective tool set. |
| `listAll` | GET | `/api/v1/agent/sessions/{id}/tools` | List a session's effective tool set. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/sessions/{id}/tools` | List a session's effective tool set. (async iterator) |
| `listMcp` | GET | `/api/v1/agent/sessions/{id}/tools/mcp` | List a session's MCP tools. |
| `listMcpAll` | GET | `/api/v1/agent/sessions/{id}/tools/mcp` | List a session's MCP tools. (collect all pages) |
| `listMcpIterator` | GET | `/api/v1/agent/sessions/{id}/tools/mcp` | List a session's MCP tools. (async iterator) |
| `run` | POST | `/api/v1/agent/sessions/{id}/tools/{name}/run` | Run a tool inside a live session (gated). |

### `client.agent.sessions.turns`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | POST | `/api/v1/agent/sessions/{id}/cancel` | Cancel the active turn, or one named turn. |
| `create` | POST | `/api/v1/agent/sessions/{id}/turns` | Dispatch a turn (retry-safe). |
| `get` | GET | `/api/v1/agent/sessions/{id}/turns/{turn_id}` | Get a turn's durable receipt. |
| `getByKey` | GET | `/api/v1/agent/sessions/{id}/turns/by-key/{key}` | Read a turn by its idempotency key. |
| `list` | GET | `/api/v1/agent/sessions/{id}/turns` | List a session's durable turn receipts. |
| `retireKey` | POST | `/api/v1/agent/sessions/{id}/turns/by-key/{key}/retire` | Retire a turn key no read found. |
| `run` | POST | `/api/v1/agent/sessions/{id}/prompt:sync` | Dispatch a turn and block until it ends (no reply text: read it from the transcript) |
| `start` | POST | `/api/v1/agent/sessions/{id}/messages` | Dispatch a turn (fire-and-observe). |

### `client.agent.sessions.waiters`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | DELETE | `/api/v1/agent/sessions/{id}/waiters/{waiter_id}` | Cancel a waiter. |
| `create` | POST | `/api/v1/agent/sessions/{id}/waiters` | Wait for an outcome in another session's work. |
| `get` | GET | `/api/v1/agent/sessions/{id}/waiters/{waiter_id}` | Get a waiter. |
| `list` | GET | `/api/v1/agent/sessions/{id}/waiters` | List a session's waiters. |

### `client.agent.settings`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `disableHooksAgentSelfTrust` | PUT | `/api/v1/agent/settings/features/hooks_agent_self_trust` | Turn agent hook self-trust off. |
| `get` | GET | `/api/v1/agent/settings` | Get settings. |
| `getDefaultAgent` | GET | `/api/v1/agent/settings/default-agent` | Get a realm's default chat agent. |
| `getInstructions` | GET | `/api/v1/agent/settings/agent-instructions` | Get a realm's agent instructions. |
| `getMemory` | GET | `/api/v1/agent/settings/memory` | Get a realm's memory models and context budget. |
| `getSpeech` | GET | `/api/v1/agent/settings/speech` | Get the default speech models. |
| `getSpendCaps` | GET | `/api/v1/agent/settings/spend-caps` | Read the spend caps. |
| `getToolAliases` | GET | `/api/v1/agent/settings/tool-aliases` | Get whether Claude Code sessions are offered Claude's tool names. |
| `getTools` | GET | `/api/v1/agent/settings/tools` | Get the search programs and the review panel switch. |
| `getWhereAgentsWork` | GET | `/api/v1/agent/settings/where-agents-work` | Read where agents may work. |
| `listFeatures` | GET | `/api/v1/agent/settings/features` | List the agent features. |
| `setDefaultAgent` | PUT | `/api/v1/agent/settings/default-agent` | Set a realm's default chat agent. |
| `setInstructions` | PUT | `/api/v1/agent/settings/agent-instructions` | Set a realm's agent instructions. |
| `setSpendCaps` | PUT | `/api/v1/agent/settings/spend-caps` | Set the spend caps. |
| `setToolAliases` | PUT | `/api/v1/agent/settings/tool-aliases` | Turn Claude's tool names on or off for Claude Code sessions. |
| `update` | PATCH | `/api/v1/agent/settings` | Patch settings. |
| `updateFeatures` | PATCH | `/api/v1/agent/settings/features` | Change agent features. |
| `updateMemory` | PATCH | `/api/v1/agent/settings/memory` | Change a realm's memory models and context budget. |
| `updateSpeech` | PATCH | `/api/v1/agent/settings/speech` | Change the default speech models. |
| `updateTools` | PATCH | `/api/v1/agent/settings/tools` | Change the search programs and the review panel switch. |

### `client.agent.skills`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/agent/skills` | Create a skill. |
| `delete` | POST | `/api/v1/agent/skills/delete` | Delete a skill. |
| `disable` | POST | `/api/v1/agent/skills/toggle` | Enable/disable a skill. |
| `enable` | POST | `/api/v1/agent/skills/toggle` | Enable/disable a skill. |
| `getSource` | GET | `/api/v1/agent/skills/source` | Read a skill's source. |
| `import` | POST | `/api/v1/agent/skills/import/apply` | Apply a skill import. |
| `list` | GET | `/api/v1/agent/skills` | List skills. |
| `listAll` | GET | `/api/v1/agent/skills` | List skills. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/skills` | List skills. (async iterator) |
| `rename` | POST | `/api/v1/agent/skills/rename` | Rename a skill. |
| `scan` | GET | `/api/v1/agent/skills/import/scan` | Scan for importable skills. |
| `setSource` | PUT | `/api/v1/agent/skills/source` | Write a skill's source. |
| `trust` | POST | `/api/v1/agent/skills/trust` | Set a skill's trust state. |
| `untrust` | POST | `/api/v1/agent/skills/trust` | Set a skill's trust state. |

### `client.agent.skills.hub`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clearCache` | DELETE | `/api/v1/agent/skills/hub/cache` | Clear the skill hub cache. |
| `getCacheStats` | GET | `/api/v1/agent/skills/hub/cache` | Skill hub cache stats. |
| `install` | POST | `/api/v1/agent/skills/hub/install` | Install a hub skill. |
| `preview` | GET | `/api/v1/agent/skills/hub/preview` | Preview a hub skill. |
| `search` | GET | `/api/v1/agent/skills/hub/search` | Search the skill hub. |

### `client.agent.timers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/agent/timers/{timer_id}` | End a reminder or watch. |
| `get` | GET | `/api/v1/agent/timers/{timer_id}` | Get a reminder, watch or repeating job. |
| `run` | POST | `/api/v1/agent/timers/{timer_id}/run` | Run a timer once, now. |
| `update` | PATCH | `/api/v1/agent/timers/{timer_id}` | Change when a timer rings. |

### `client.agent.todos`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `approveProposal` | POST | `/api/v1/agent/todos/{id}/proposals/{pid}/approve` | Approve a todo proposal. |
| `archive` | POST | `/api/v1/agent/todos/{id}/archive` | Archive a todo. |
| `cancel` | POST | `/api/v1/agent/todos/{id}/cancel-run` | Cancel a todo's run. |
| `claim` | POST | `/api/v1/agent/todos/{id}/claim` | Claim a todo. |
| `create` | POST | `/api/v1/agent/todos` | File a todo. |
| `createComment` | POST | `/api/v1/agent/todos/{id}/messages` | Comment on a todo. |
| `denyProposal` | POST | `/api/v1/agent/todos/{id}/proposals/{pid}/deny` | Deny a todo proposal. |
| `get` | GET | `/api/v1/agent/todos/{id}` | Read a todo. |
| `getRevision` | GET | `/api/v1/agent/todos/revision` | Get the todos store revision. |
| `list` | GET | `/api/v1/agent/todos` | List todos. |
| `listAll` | GET | `/api/v1/agent/todos` | List todos. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/todos` | List todos. (async iterator) |
| `purgeArchived` | POST | `/api/v1/agent/todos/purge` | Purge archived todos. |
| `release` | POST | `/api/v1/agent/todos/{id}/release` | Release a todo. |
| `sendMessage` | POST | `/api/v1/agent/todos/{id}/message` | Comment + run an orchestrator turn. |
| `snooze` | POST | `/api/v1/agent/todos/{id}/snooze` | Snooze a todo. |
| `start` | POST | `/api/v1/agent/todos/{id}/run` | Run a todo's orchestrator. |
| `triage` | POST | `/api/v1/agent/todos/triage` | Run an LLM triage pass. |
| `update` | PATCH | `/api/v1/agent/todos/{id}` | Update a todo (CAS). |

### `client.agent.todos.proposals`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `askAgain` | POST | `/api/v1/agent/todos/{id}/proposals/{pid}/ask-again` | Ask again for a step nobody decided. |

### `client.agent.tools`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/agent/tools/{name}` | Get one tool schema. |
| `list` | GET | `/api/v1/agent/tools` | List the tool catalogue. |
| `listAll` | GET | `/api/v1/agent/tools` | List the tool catalogue. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/tools` | List the tool catalogue. (async iterator) |
| `listReadOnly` | GET | `/api/v1/agent/tools/read-only` | List the read-only tool subset. |
| `listReadOnlyAll` | GET | `/api/v1/agent/tools/read-only` | List the read-only tool subset. (collect all pages) |
| `listReadOnlyIterator` | GET | `/api/v1/agent/tools/read-only` | List the read-only tool subset. (async iterator) |
| `run` | POST | `/api/v1/agent/tools/{name}/run` | Run a tool (sessionless, gated). |
| `start` | POST | `/api/v1/agent/tools/{name}/runAsync` | Run a tool asynchronously (sessionless, gated). |

### `client.agent.usage`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getStats` | GET | `/api/v1/agent/statistics` | Cross-session statistics. |
| `listByAccount` | GET | `/api/v1/agent/usage/by-account` | Usage rollup by account. |
| `listByModel` | GET | `/api/v1/agent/usage/by-model` | Usage rollup by model. |

### `client.agent.workflows`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/agent/workflows/{name}` | Delete a workflow definition. |
| `get` | GET | `/api/v1/agent/workflows/{name}` | Read one workflow definition. |
| `hide` | POST | `/api/v1/agent/workflows/{name}/hide` | Hide or un-hide a workflow. |
| `list` | GET | `/api/v1/agent/workflows` | List workflow definitions. |
| `listAll` | GET | `/api/v1/agent/workflows` | List workflow definitions. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/workflows` | List workflow definitions. (async iterator) |
| `sendMessage` | POST | `/api/v1/agent/sessions/{id}/workflow/messages` | Send a message to a running workflow. |
| `set` | PUT | `/api/v1/agent/workflows/{name}` | Create or replace a workflow definition. |
| `setSummary` | PUT | `/api/v1/agent/workflows/{name}/summary` | Set or clear a workflow's summary. |
| `start` | POST | `/api/v1/agent/workflows/{name}/runs` | Run a workflow in a new session. |
| `unhide` | POST | `/api/v1/agent/workflows/{name}/hide` | Hide or un-hide a workflow. |

### `client.agent.workflows.runs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | POST | `/api/v1/agent/workflows/runs/{run_id}/cancel` | Cancel a workflow run. |
| `get` | GET | `/api/v1/agent/workflows/runs/{run_id}` | Get one workflow run by id. |
| `list` | GET | `/api/v1/agent/workflows/runs` | Snapshot in-flight and recent workflow runs. |
| `listAll` | GET | `/api/v1/agent/workflows/runs` | Snapshot in-flight and recent workflow runs. (collect all pages) |
| `listIterator` | GET | `/api/v1/agent/workflows/runs` | Snapshot in-flight and recent workflow runs. (async iterator) |
| `resume` | POST | `/api/v1/agent/workflows/runs/{run_id}/resume` | Resume a failed or cancelled workflow run. |

## `api` (565 methods)

### `client.api.abuseNotices`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/abuse-notices/{id}` | Read one notice with every message |
| `list` | GET | `/api/v1/abuse-notices` | List notices Hoody sent you about your servers |
| `listAll` | GET | `/api/v1/abuse-notices` | List notices Hoody sent you about your servers (collect all pages) |
| `listIterator` | GET | `/api/v1/abuse-notices` | List notices Hoody sent you about your servers (async iterator) |
| `reply` | POST | `/api/v1/abuse-notices/{id}/messages` | Reply to a notice |

### `client.api.activity`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getStats` | GET | `/api/v1/users/auth/activity/stats` | Get activity stats |
| `list` | GET | `/api/v1/users/auth/activity` | Get activity logs |
| `listAll` | GET | `/api/v1/users/auth/activity` | Get activity logs (collect all pages) |
| `listIterator` | GET | `/api/v1/users/auth/activity` | Get activity logs (async iterator) |

### `client.api.addresses`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancelMove` | POST | `/api/v1/addresses/{id}/cancel-move` | Cancel a move |
| `check` | GET | `/api/v1/addresses/availability` | Check whether a name is free |
| `create` | POST | `/api/v1/addresses` | Create an address |
| `delete` | DELETE | `/api/v1/addresses/{id}` | Delete an address |
| `detach` | PATCH | `/api/v1/addresses/{id}` | Change, move, turn on or off an address |
| `disable` | PATCH | `/api/v1/addresses/{id}` | Change, move, turn on or off an address |
| `enable` | PATCH | `/api/v1/addresses/{id}` | Change, move, turn on or off an address |
| `get` | GET | `/api/v1/addresses/{id}` | Get an address |
| `getLimits` | GET | `/api/v1/addresses/limits` | Get your address limits |
| `list` | GET | `/api/v1/addresses` | List your addresses |
| `listAll` | GET | `/api/v1/addresses` | List your addresses (collect all pages) |
| `listIterator` | GET | `/api/v1/addresses` | List your addresses (async iterator) |
| `suggest` | GET | `/api/v1/addresses/suggest` | Suggest a free name |
| `update` | PATCH | `/api/v1/addresses/{id}` | Change, move, turn on or off an address |

### `client.api.ai`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getFreeUsage` | GET | `/api/v1/users/me/free-ai-usage` | Get free AI usage for your servers |
| `listModels` | GET | `/api/v1/ai/models` | List available AI models (Hoody catalog) |

### `client.api.auth`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createIdentityClaim` | POST | `/api/v1/users/auth/identity-claim` | Issue a fresh audience-bound identity claim |
| `getConfig` | GET | `/api/v1/auth/config` | Get the public sign-in configuration |
| `login` | POST | `/api/v1/users/auth/login` | Login with username and password |
| `logoutAll` | POST | `/api/v1/users/auth/logout` | Log out everywhere |
| `recoverPassword` | POST | `/api/v1/auth/forgot-password` | Request password reset |
| `refresh` | POST | `/api/v1/users/auth/refresh` | Refresh access token |
| `resetPassword` | POST | `/api/v1/auth/reset-password` | Reset password |
| `signup` | POST | `/api/v1/auth/signup` | Sign up with email and password |
| `whoami` | GET | `/api/v1/users/auth/me` | Get current user profile |

### `client.api.auth.device`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `deny` | POST | `/api/v1/auth/device/deny` | Refuse the device ('Don't authorize') |
| `login` | POST | `/api/v1/auth/device/login` | Password sign-in for the device authorize step (cookie + ticket gated) |
| `poll` | POST | `/api/v1/auth/device/token` | Poll for device-flow tokens (RFC-8628-inspired) |
| `start` | POST | `/api/v1/auth/device/code` | Start a device authorization flow (RFC-8628-inspired) |
| `verifyCode` | POST | `/api/v1/auth/device/verify_code` | Confirm a device user_code (verification page) |

### `client.api.auth.email`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancelChange` | DELETE | `/api/v1/users/me/email-change` | Cancel a pending email address change |
| `confirmChange` | POST | `/api/v1/auth/email-change/confirm` | Confirm an email address change |
| `disown` | POST | `/api/v1/auth/verify-email/disown` | Answer a verification email with "I didn't create this account" |
| `sendVerification` | POST | `/api/v1/auth/resend-verification` | Resend verification email |
| `startChange` | POST | `/api/v1/users/me/email-change` | Request an email address change |
| `undoChange` | POST | `/api/v1/auth/email-change/revert` | Undo an email address change |
| `verify` | POST | `/api/v1/auth/verify-email` | Verify email address |

### `client.api.auth.oauth`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `authorize` | POST | `/api/v1/auth/authorize` | Begin a PKCE OAuth authorization |
| `cancelIntent` | POST | `/api/v1/auth/intent/cancel` | Cancel a pending OAuth intent or 2FA temp_token |
| `exchange` | POST | `/api/v1/auth/exchange` | Exchange a PKCE authorization code for tokens |
| `startLaunch` | POST | `/api/v1/auth/launch/initiate` | Initiate OAuth popup-handoff launch |

### `client.api.auth.sessions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/users/auth/sessions` | List your sign-in sessions |
| `listAll` | GET | `/api/v1/users/auth/sessions` | List your sign-in sessions (collect all pages) |
| `listIterator` | GET | `/api/v1/users/auth/sessions` | List your sign-in sessions (async iterator) |
| `revoke` | DELETE | `/api/v1/users/auth/sessions/{id}` | End one of your sign-in sessions |
| `revokeOthers` | POST | `/api/v1/users/auth/sessions/revoke-others` | End all your other sign-in sessions |

### `client.api.auth.tokens`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `addRealm` | POST | `/api/v1/auth/tokens/{id}/add-realm` | Add realm to auth token |
| `copy` | POST | `/api/v1/auth/tokens/{id}/copy` | Copy auth token |
| `create` | POST | `/api/v1/auth/tokens` | Create a new auth token |
| `delete` | DELETE | `/api/v1/auth/tokens/{id}` | Delete auth token |
| `get` | GET | `/api/v1/auth/tokens/{id}` | Get auth token by ID |
| `getCurrent` | GET | `/api/v1/auth/tokens/me` | Get current auth token details |
| `getPublicProfile` | GET | `/api/v1/auth/tokens/public-profiles/{public_key}` | Get auth token public profile by public key |
| `list` | GET | `/api/v1/auth/tokens` | List auth tokens |
| `listAll` `deprecated` | GET | `/api/v1/auth/tokens` | Every token of the account, as list() answers them |
| `listIterator` `deprecated` | GET | `/api/v1/auth/tokens` | The tokens list() answers, one at a time (one request) |
| `listTemplates` | GET | `/api/v1/auth/tokens/templates` | List permission templates |
| `removeRealm` | POST | `/api/v1/auth/tokens/{id}/remove-realm` | Remove realm from auth token |
| `revokeCurrent` | DELETE | `/api/v1/auth/tokens/me` | Revoke current auth token |
| `update` | PUT | `/api/v1/auth/tokens/{id}` | Update auth token |
| `updatePublicProfile` | PUT | `/api/v1/auth/tokens/me/public-profile` | Update current auth token public profile |

### `client.api.auth.twoFactor`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `confirmSetup` | POST | `/api/v1/users/auth/2fa/verify-setup` | Complete 2FA Setup |
| `disable` | DELETE | `/api/v1/users/auth/2fa` | Disable 2FA |
| `disableTokenGate` | PUT | `/api/v1/users/auth/2fa/token-gate` | Set 2FA token gate preference |
| `enableTokenGate` | PUT | `/api/v1/users/auth/2fa/token-gate` | Set 2FA token gate preference |
| `getStatus` | GET | `/api/v1/users/auth/2fa/status` | Get 2FA Status |
| `rotateBackupCodes` | POST | `/api/v1/users/auth/2fa/backup-codes/regenerate` | Regenerate Backup Codes |
| `startSetup` | POST | `/api/v1/users/auth/2fa/setup` | Initialize 2FA Setup |
| `undoEnrollment` | POST | `/api/v1/auth/two-factor/undo` | Undo a two-factor enrollment ("this was not me") |
| `verify` | POST | `/api/v1/users/auth/2fa/verify` | Verify 2FA Code During Login |

### `client.api.botPeers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `activate` | POST | `/api/v1/bot-peers/{id}/activate` | Activate a Bot pair |
| `create` | POST | `/api/v1/bot-peers` | Allow one Bot to ask another |
| `delete` | DELETE | `/api/v1/bot-peers/{id}` | Remove a Bot pair |
| `get` | GET | `/api/v1/bot-peers/{id}` | Get a Bot pair |
| `list` | GET | `/api/v1/bot-peers` | List your Bot pairs |
| `listAll` | GET | `/api/v1/bot-peers` | List your Bot pairs (collect all pages) |
| `listIterator` | GET | `/api/v1/bot-peers` | List your Bot pairs (async iterator) |
| `pause` | POST | `/api/v1/bot-peers/{id}/pause` | Pause a Bot pair |
| `reissueKey` | POST | `/api/v1/bot-peers/{id}/key` | Give a Bot pair a new key |
| `resume` | POST | `/api/v1/bot-peers/{id}/resume` | Resume a Bot pair |

### `client.api.botUrls`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/bot-urls` | Create a Bot URL |
| `delete` | DELETE | `/api/v1/bot-urls/{id}` | Delete a Bot URL |
| `get` | GET | `/api/v1/bot-urls/{id}` | Get a Bot URL |
| `list` | GET | `/api/v1/bot-urls` | List your Bot URLs |
| `listAll` | GET | `/api/v1/bot-urls` | List your Bot URLs (collect all pages) |
| `listIterator` | GET | `/api/v1/bot-urls` | List your Bot URLs (async iterator) |
| `panic` | POST | `/api/v1/bot-urls/{id}/panic` | Panic: turn a Bot URL off and revoke every key |
| `repoint` | POST | `/api/v1/bot-urls/{id}/repoint` | Point a Bot URL at another computer |
| `suggestLabel` | GET | `/api/v1/bot-urls/suggest-label` | Suggest a free Bot name |
| `update` | PATCH | `/api/v1/bot-urls/{id}` | Change Bot URL settings |

### `client.api.botUrls.keys`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/bot-urls/{id}/keys` | Create a key |
| `revoke` | DELETE | `/api/v1/bot-urls/{id}/keys/{keyId}` | Revoke a key |
| `revokeAll` | POST | `/api/v1/bot-urls/{id}/keys/revoke-all` | Revoke every key |
| `rotate` | POST | `/api/v1/bot-urls/{id}/keys/{keyId}/rotate` | Rotate a key |
| `update` | PATCH | `/api/v1/bot-urls/{id}/keys/{keyId}` | Change a key |

### `client.api.computers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `copy` | POST | `/api/v1/computers/{id}/copy` | Copy a computer |
| `create` | POST | `/api/v1/projects/{id}/computers` | Create a new computer |
| `createClaim` | POST | `/api/v1/computers/{id}/authorize` | Authorize Computer Access |
| `delete` | DELETE | `/api/v1/computers/{id}` | Delete a computer |
| `disableKvm` | PUT | `/api/v1/computers/{id}/kvm` | Enable or disable /dev/kvm (run VMs in the computer) |
| `enableKvm` | PUT | `/api/v1/computers/{id}/kvm` | Enable or disable /dev/kvm (run VMs in the computer) |
| `get` | GET | `/api/v1/computers/{id}` | Get a computer by ID |
| `getStats` | GET | `/api/v1/computers/{id}/stats` | Get computer resource statistics |
| `list` | GET | `/api/v1/computers/` | Get all computers |
| `listAll` | GET | `/api/v1/computers/` | Get all computers (collect all pages) |
| `listByProject` | GET | `/api/v1/projects/{id}/computers` | Get all computers for a project |
| `listByProjectAll` | GET | `/api/v1/projects/{id}/computers` | Get all computers for a project (collect all pages) |
| `listByProjectIterator` | GET | `/api/v1/projects/{id}/computers` | Get all computers for a project (async iterator) |
| `listDefaultCandidates` | GET | `/api/v1/computers/default-candidates` | List the computers that can be your default |
| `listIterator` | GET | `/api/v1/computers/` | Get all computers (async iterator) |
| `listStatusHistory` | GET | `/api/v1/computers/{id}/status-logs` | Get status logs for a computer |
| `listStatusHistoryAll` | GET | `/api/v1/computers/{id}/status-logs` | Get status logs for a computer (collect all pages) |
| `listStatusHistoryIterator` | GET | `/api/v1/computers/{id}/status-logs` | Get status logs for a computer (async iterator) |
| `pause` | POST | `/api/v1/computers/{id}/{operation}` | Manage computer |
| `restart` | POST | `/api/v1/computers/{id}/{operation}` | Manage computer |
| `resume` | POST | `/api/v1/computers/{id}/{operation}` | Manage computer |
| `setDefault` | POST | `/api/v1/computers/{id}/make-default` | Make a computer your default |
| `start` | POST | `/api/v1/computers/{id}/{operation}` | Manage computer |
| `stop` | POST | `/api/v1/computers/{id}/{operation}` | Manage computer |
| `sync` | POST | `/api/v1/computers/{id}/sync` | Sync a copied computer with its source |
| `update` | PUT | `/api/v1/computers/{id}` | Update a computer |

### `client.api.computers.env`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/computers/{id}/env/{key}` | Delete a single environment variable |
| `list` | GET | `/api/v1/computers/{id}/env` | List computer environment variables |
| `set` | PUT | `/api/v1/computers/{id}/env/{key}` | Set a single environment variable |
| `update` | PUT | `/api/v1/computers/{id}/env` | Bulk set computer environment variables |

### `client.api.computers.proxy`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `changePermissions` | PATCH | `/api/v1/computers/{id}/proxy/permissions/groups` | Change several computer groups in one write |
| `clearGroupPermissions` | DELETE | `/api/v1/computers/{id}/proxy/permissions/permissions/{groupName}` | Remove all program permissions for a computer group |
| `clearHooks` | DELETE | `/api/v1/computers/{id}/proxy/hooks/{service}` | Clear all hooks for a service |
| `createHook` | POST | `/api/v1/computers/{id}/proxy/hooks/{service}` | Append or insert a new hook |
| `deleteGroup` | DELETE | `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}` | Remove computer authentication group |
| `deleteGroupPermission` | DELETE | `/api/v1/computers/{id}/proxy/permissions/permissions/{groupName}/{program}` | Remove a single program permission for a computer group |
| `deleteHook` | DELETE | `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}` | Remove a hook |
| `deletePermissions` | DELETE | `/api/v1/computers/{id}/proxy/permissions` | Delete computer proxy permissions |
| `disable` | PATCH | `/api/v1/computers/{id}/proxy/permissions/state` | Update computer proxy enable state |
| `enable` | PATCH | `/api/v1/computers/{id}/proxy/permissions/state` | Update computer proxy enable state |
| `getEffectivePermissions` | GET | `/api/v1/computers/{id}/proxy/permissions/effective` | Get the proxy permissions that apply to a computer |
| `getHook` | GET | `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}` | Get a single hook by id |
| `getPermissions` | GET | `/api/v1/computers/{id}/proxy/permissions` | Get computer proxy permissions |
| `getService` | GET | `/api/v1/computers/{id}/proxy/services/{service}` | Get merged proxy view for a service |
| `getSettings` | GET | `/api/v1/computers/{id}/proxy/settings` | Get computer proxy root settings |
| `getUsage` | GET | `/api/v1/computers/{id}/proxy-usage` | Get proxied-usage documents for a computer |
| `listGroups` | GET | `/api/v1/computers/{id}/proxy/groups` | List computer proxy groups |
| `listHooks` | GET | `/api/v1/computers/{id}/proxy/hooks` | List all proxy hooks for a computer |
| `listHooksByService` | GET | `/api/v1/computers/{id}/proxy/hooks/{service}` | List hooks for a specific service |
| `listServices` | GET | `/api/v1/computers/{id}/proxy/services` | List services referenced in proxy config |
| `moveHook` | PATCH | `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}/position` | Move a hook to a new position |
| `setDefault` | PATCH | `/api/v1/computers/{id}/proxy/permissions/default` | Update computer default proxy permission policy |
| `setGroupPermission` | PUT | `/api/v1/computers/{id}/proxy/permissions/permissions/{groupName}` | Set computer group program permission |
| `setHook` | PUT | `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}` | Replace a hook in place |
| `setIpGroup` | PUT | `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/ip` | Set IP authentication group (computer) |
| `setJwtGroup` | PUT | `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/jwt` | Set JWT authentication group (computer) |
| `setPasswordGroup` | PUT | `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/password` | Set password authentication group (computer) |
| `setPermissions` | PUT | `/api/v1/computers/{id}/proxy/permissions` | Replace computer proxy permissions JSON |
| `setTokenGroup` | PUT | `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/token` | Set token authentication group (computer) |
| `updateSettings` | PUT | `/api/v1/computers/{id}/proxy/settings` | Update computer proxy root settings |

### `client.api.domains`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancelTransferCodeRequest` | DELETE | `/api/v1/domains/{domain}/transfer-code-request` | Cancel a transfer code request |
| `check` | GET | `/api/v1/domains/check` | Check whether domain names are available |
| `disableAutoRenew` | PUT | `/api/v1/domains/{domain}/auto-renew` | Turn auto-renew on or off |
| `disableTransferLock` | PUT | `/api/v1/domains/{domain}/transfer-lock` | Turn the transfer lock on or off |
| `disableWhoisPrivacy` | PUT | `/api/v1/domains/{domain}/whois-privacy` | Turn WHOIS privacy on or off |
| `enableAutoRenew` | PUT | `/api/v1/domains/{domain}/auto-renew` | Turn auto-renew on or off |
| `enableTransferLock` | PUT | `/api/v1/domains/{domain}/transfer-lock` | Turn the transfer lock on or off |
| `enableWhoisPrivacy` | PUT | `/api/v1/domains/{domain}/whois-privacy` | Turn WHOIS privacy on or off |
| `get` | GET | `/api/v1/domains/{domain}` | Get one domain |
| `getAuthCode` | POST | `/api/v1/domains/{domain}/auth-code` | Get the transfer code of a domain |
| `getLimits` | GET | `/api/v1/domains/limits` | Get your domain limits |
| `getNameservers` | GET | `/api/v1/domains/{domain}/nameservers` | Get the nameservers of a domain |
| `getRegistrant` | GET | `/api/v1/domains/{domain}/registrant` | Get the owner of a domain |
| `getVerification` | GET | `/api/v1/domains/{domain}/verification` | Get the owner email confirmation of a domain |
| `list` | GET | `/api/v1/domains` | List your domains |
| `listAll` | GET | `/api/v1/domains` | List your domains (collect all pages) |
| `listIterator` | GET | `/api/v1/domains` | List your domains (async iterator) |
| `point` | POST | `/api/v1/domains/{domain}/point` | Point a domain at a computer |
| `quote` | GET | `/api/v1/domains/quote` | Quote a registration or renewal |
| `register` | POST | `/api/v1/domains` | Register a domain |
| `renew` | POST | `/api/v1/domains/{domain}/renew` | Renew a domain |
| `requestTransferCode` | POST | `/api/v1/domains/{domain}/transfer-code-request` | Request the transfer code of a domain |
| `sendVerification` | POST | `/api/v1/domains/{domain}/verification/send` | Send the owner email confirmation again |
| `setNameservers` | PUT | `/api/v1/domains/{domain}/nameservers` | Set the nameservers of a domain |
| `unpoint` | POST | `/api/v1/domains/{domain}/unpoint` | Stop pointing a domain at a computer |
| `updateRegistrant` | PATCH | `/api/v1/domains/{domain}/registrant` | Change the address and phone of a domain's owner |

### `client.api.domains.contacts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/domains/contacts` | Save a contact |
| `delete` | DELETE | `/api/v1/domains/contacts/{id}` | Delete a contact |
| `get` | GET | `/api/v1/domains/contacts/{id}` | Get one contact |
| `list` | GET | `/api/v1/domains/contacts` | List your contacts |
| `setDefault` | POST | `/api/v1/domains/contacts/{id}/make-default` | Make a contact the default |
| `update` | PATCH | `/api/v1/domains/contacts/{id}` | Change a contact |

### `client.api.domains.dns`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/domains/{domain}/dns/records` | Add a DNS record |
| `delete` | DELETE | `/api/v1/domains/{domain}/dns/records/{recordId}` | Delete a DNS record |
| `export` | GET | `/api/v1/domains/{domain}/dns/export` | Export the DNS records as a zone file |
| `get` | GET | `/api/v1/domains/{domain}/dns/records/{recordId}` | Get one DNS record |
| `getStatus` | GET | `/api/v1/domains/{domain}/dns` | Get the DNS status of a domain |
| `list` | GET | `/api/v1/domains/{domain}/dns/records` | List the DNS records of a domain |
| `set` | PUT | `/api/v1/domains/{domain}/dns/records` | Replace all DNS records |
| `update` | PATCH | `/api/v1/domains/{domain}/dns/records/{recordId}` | Change a DNS record |

### `client.api.domains.orders`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/domains/orders/{id}` | Get one domain order |
| `list` | GET | `/api/v1/domains/orders` | List your domain orders |
| `listAll` | GET | `/api/v1/domains/orders` | List your domain orders (collect all pages) |
| `listIterator` | GET | `/api/v1/domains/orders` | List your domain orders (async iterator) |

### `client.api.domains.tlds`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/domains/tlds/{tld}` | Get one TLD |
| `list` | GET | `/api/v1/domains/tlds` | List the TLDs you can register |
| `listPublic` | GET | `/api/v1/meta/domain-tlds` | List the TLDs on sale |

### `client.api.events`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | DELETE | `/api/v1/events` | Bulk delete events |
| `delete` | DELETE | `/api/v1/events/{id}` | Delete a single event |
| `get` | GET | `/api/v1/events/{id}` | Get event details by ID |
| `getStats` | GET | `/api/v1/events/stats` | Get event statistics |
| `list` | GET | `/api/v1/events` | List event history |
| `listAll` | GET | `/api/v1/events` | List event history (collect all pages) |
| `listIterator` | GET | `/api/v1/events` | List event history (async iterator) |
| `purge` | POST | `/api/v1/events/cleanup` | Cleanup old events |

### `client.api.firewall`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `listRules` | GET | `/api/v1/computers/{id}/firewall/rules` | List computer firewall rules |
| `reset` | POST | `/api/v1/computers/{id}/firewall/reset` | Reset computer firewall |

### `client.api.firewall.egress`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/computers/{id}/firewall/egress` | Add Egress Rule |
| `delete` | DELETE | `/api/v1/computers/{id}/firewall/egress` | Remove Egress Rule(s) |
| `disable` | PATCH | `/api/v1/computers/{id}/firewall/egress` | Toggle Egress Rule State |
| `enable` | PATCH | `/api/v1/computers/{id}/firewall/egress` | Toggle Egress Rule State |

### `client.api.firewall.ingress`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/computers/{id}/firewall/ingress` | Add Ingress Rule |
| `delete` | DELETE | `/api/v1/computers/{id}/firewall/ingress` | Remove Ingress Rule(s) |
| `disable` | PATCH | `/api/v1/computers/{id}/firewall/ingress` | Toggle Ingress Rule State |
| `enable` | PATCH | `/api/v1/computers/{id}/firewall/ingress` | Toggle Ingress Rule State |

### `client.api.images`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `buy` | POST | `/api/v1/images/purchase/{id}` | Purchase image |
| `getIcon` | GET | `/api/v1/images/{id}/icon` | Get image icon |
| `getPublic` | GET | `/api/v1/images/public/{id}` | Get public image details |
| `import` | POST | `/api/v1/images/import/{id}` | Import free image |
| `listMine` | GET | `/api/v1/images/user` | List user images |
| `listMineAll` | GET | `/api/v1/images/user` | List user images (collect all pages) |
| `listMineIterator` | GET | `/api/v1/images/user` | List user images (async iterator) |
| `listPublic` | GET | `/api/v1/images/public` | List public images |
| `listPublicAll` | GET | `/api/v1/images/public` | List public images (collect all pages) |
| `listPublicIterator` | GET | `/api/v1/images/public` | List public images (async iterator) |
| `rate` | POST | `/api/v1/images/rate/{id}` | Rate image |

### `client.api.inbox`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `dismissBar` | PUT | `/api/v1/notifications/{id}/bar/dismiss` | Close an announcement bar |
| `getSummary` | GET | `/api/v1/notifications/summary` | Unread notification count and newest position |
| `list` | GET | `/api/v1/notifications/` | List notifications for the authenticated user |
| `listAll` | GET | `/api/v1/notifications/` | List notifications for the authenticated user (collect all pages) |
| `listAnnouncements` | GET | `/api/v1/notifications/public` | Get all public notifications |
| `listAnnouncementsAll` | GET | `/api/v1/notifications/public` | Get all public notifications (collect all pages) |
| `listAnnouncementsIterator` | GET | `/api/v1/notifications/public` | Get all public notifications (async iterator) |
| `listIterator` | GET | `/api/v1/notifications/` | List notifications for the authenticated user (async iterator) |
| `markAllRead` | PUT | `/api/v1/notifications/read-all` | Mark all notifications as read |
| `markBarSeen` | POST | `/api/v1/notifications/{id}/bar/seen` | Record a view of an announcement bar |
| `markRead` | PUT | `/api/v1/notifications/{id}/read` | Mark a notification as read |

### `client.api.ip`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/ip` | Get IP Information |
| `lookup` | GET | `/api/v1/ip/lookup` | Look Up IP Information |

### `client.api.mail`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getSummary` | GET | `/api/v1/mail/summary` | Unread counts and mail state for the Hub |
| `getUsage` | GET | `/api/v1/mail/usage` | Mail limits and usage |
| `send` | POST | `/api/v1/mail/mailboxes/{id}/send` | Send a message |

### `client.api.mail.account`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `activate` | POST | `/api/v1/mail/account/activate` | Turn on Hoody Email for the account |
| `get` | GET | `/api/v1/mail/account` | Get the mail account |
| `update` | PATCH | `/api/v1/mail/account` | Change account mail settings |

### `client.api.mail.addresses`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `check` | GET | `/api/v1/mail/addresses/check` | Check whether an address is available |
| `create` | POST | `/api/v1/mail/addresses` | Add an alias or a throwaway address |
| `delete` | DELETE | `/api/v1/mail/addresses/{id}` | Delete an address for good (it is never issued again) |
| `list` | GET | `/api/v1/mail/addresses` | List addresses |
| `listAll` | GET | `/api/v1/mail/addresses` | List addresses (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/addresses` | List addresses (async iterator) |
| `update` | PATCH | `/api/v1/mail/addresses/{id}` | Change an address |

### `client.api.mail.aiFilter`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/mail/mailboxes/{id}/ai-filter` | Read the AI filter of a mailbox |
| `set` | PUT | `/api/v1/mail/mailboxes/{id}/ai-filter` | Set the AI filter of a mailbox |
| `test` | POST | `/api/v1/mail/mailboxes/{id}/ai-filter/test` | Try the AI filter on one message (uses AI credit) |

### `client.api.mail.autoReply`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `disable` | DELETE | `/api/v1/mail/mailboxes/{id}/auto-reply` | Turn the auto-reply off |
| `get` | GET | `/api/v1/mail/mailboxes/{id}/auto-reply` | Read the auto-reply of a mailbox |
| `set` | PUT | `/api/v1/mail/mailboxes/{id}/auto-reply` | Set the auto-reply of a mailbox |

### `client.api.mail.codes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getLatest` | GET | `/api/v1/mail/mailboxes/{id}/latest-code` | Wait for the latest sign-in code or link |

### `client.api.mail.domains`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/mail/domains` | Add your own email domain |
| `check` | POST | `/api/v1/mail/domains/{id}/check` | Check the DNS records of a domain now |
| `get` | GET | `/api/v1/mail/domains/{id}` | Get one of your email domains |
| `list` | GET | `/api/v1/mail/domains` | List your own email domains |
| `listAll` | GET | `/api/v1/mail/domains` | List your own email domains (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/domains` | List your own email domains (async iterator) |
| `listOffered` | GET | `/api/v1/mail/platform-domains` | Email domains offered to the account |
| `remove` | DELETE | `/api/v1/mail/domains/{id}` | Remove a domain |
| `update` | PATCH | `/api/v1/mail/domains/{id}` | Change a domain (catch-all, realms) |

### `client.api.mail.exports`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/mail/mailboxes/{id}/exports` | Export a mailbox (mbox) |
| `delete` | DELETE | `/api/v1/mail/exports/{id}` | Cancel or remove an export |
| `download` | GET | `/api/v1/mail/exports/{id}/download` | Download an export |
| `get` | GET | `/api/v1/mail/exports/{id}` | Read an export |
| `list` | GET | `/api/v1/mail/mailboxes/{id}/exports` | List exports of a mailbox |

### `client.api.mail.forwarding.destinations`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/mail/forwarding/destinations` | Add a forwarding address |
| `list` | GET | `/api/v1/mail/forwarding/destinations` | List forwarding addresses |
| `remove` | DELETE | `/api/v1/mail/forwarding/destinations/{id}` | Remove a forwarding address |
| `resendConfirmation` | POST | `/api/v1/mail/forwarding/destinations/{id}/resend-confirmation` | Send the confirmation again |
| `resume` | POST | `/api/v1/mail/forwarding/destinations/{id}/resume` | Resume a paused forwarding address |

### `client.api.mail.forwarding.rules`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/mail/forwarding/rules` | Create a forwarding rule |
| `delete` | DELETE | `/api/v1/mail/forwarding/rules/{id}` | Delete a forwarding rule |
| `list` | GET | `/api/v1/mail/forwarding/rules` | List forwarding rules |
| `update` | PATCH | `/api/v1/mail/forwarding/rules/{id}` | Change a forwarding rule |

### `client.api.mail.hooks`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/mail/hooks` | Create a mail webhook (the secret is shown once) |
| `delete` | DELETE | `/api/v1/mail/hooks/{id}` | Delete a mail webhook |
| `get` | GET | `/api/v1/mail/hooks/{id}` | Read a mail webhook |
| `list` | GET | `/api/v1/mail/hooks` | List mail webhooks |
| `listDeliveries` | GET | `/api/v1/mail/hooks/{id}/deliveries` | List webhook deliveries (no bodies) |
| `listDeliveriesAll` | GET | `/api/v1/mail/hooks/{id}/deliveries` | List webhook deliveries (no bodies) (collect all pages) |
| `listDeliveriesIterator` | GET | `/api/v1/mail/hooks/{id}/deliveries` | List webhook deliveries (no bodies) (async iterator) |
| `rotateSecret` | POST | `/api/v1/mail/hooks/{id}/rotate-secret` | Rotate a webhook secret (the old one stays valid 24 h) |
| `test` | POST | `/api/v1/mail/hooks/{id}/test` | Send a test delivery to a webhook |
| `update` | PATCH | `/api/v1/mail/hooks/{id}` | Change a mail webhook |

### `client.api.mail.mailboxes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `checkFrom` | GET | `/api/v1/mail/mailboxes/{id}/from-check` | Check whether this mailbox can send from a name |
| `create` | POST | `/api/v1/mail/mailboxes` | Create a mailbox |
| `delete` | DELETE | `/api/v1/mail/mailboxes/{id}` | Delete a mailbox (restorable for 7 days) |
| `get` | GET | `/api/v1/mail/mailboxes/{id}` | Get a mailbox |
| `list` | GET | `/api/v1/mail/mailboxes` | List mailboxes you own or that are shared with you |
| `listAll` | GET | `/api/v1/mail/mailboxes` | List mailboxes you own or that are shared with you (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/mailboxes` | List mailboxes you own or that are shared with you (async iterator) |
| `restore` | POST | `/api/v1/mail/mailboxes/{id}/restore` | Restore a deleted mailbox |
| `update` | PATCH | `/api/v1/mail/mailboxes/{id}` | Change a mailbox |

### `client.api.mail.messages`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createViewLink` | POST | `/api/v1/mail/mailboxes/{id}/messages/{mid}/view` | Get a one-time link that shows the message safely |
| `delete` | DELETE | `/api/v1/mail/mailboxes/{id}/messages/{mid}` | Move a message to Trash, or delete it forever from Trash |
| `download` | GET | `/api/v1/mail/mailboxes/{id}/messages/{mid}/raw` | Download a message (.eml) |
| `forward` | POST | `/api/v1/mail/mailboxes/{id}/messages/{mid}/forward` | Forward a message once (original attached) |
| `get` | GET | `/api/v1/mail/mailboxes/{id}/messages/{mid}` | Read a message |
| `list` | GET | `/api/v1/mail/messages` | List messages |
| `listAll` | GET | `/api/v1/mail/messages` | List messages (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/messages` | List messages (async iterator) |
| `reply` | POST | `/api/v1/mail/mailboxes/{id}/messages/{mid}/reply` | Reply to a message |
| `report` | POST | `/api/v1/mail/mailboxes/{id}/messages/{mid}/report` | Report a message |
| `restore` | POST | `/api/v1/mail/mailboxes/{id}/messages/{mid}/restore` | Restore a message from Trash |
| `update` | PATCH | `/api/v1/mail/mailboxes/{id}/messages/{mid}` | Mark, flag or move a message |
| `updateMany` | POST | `/api/v1/mail/messages/batch` | Change many messages |

### `client.api.mail.messages.attachments`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `download` | GET | `/api/v1/mail/mailboxes/{id}/messages/{mid}/attachments/{aid}` | Download an attachment |

### `client.api.mail.optouts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/mail/mailboxes/{id}/optouts` | Stop sending to a recipient from this mailbox |
| `check` | POST | `/api/v1/mail/mailboxes/{id}/optouts/check` | Check whether a recipient opted out |
| `list` | GET | `/api/v1/mail/mailboxes/{id}/optouts` | List recipients who opted out of this mailbox |
| `listAll` | GET | `/api/v1/mail/mailboxes/{id}/optouts` | List recipients who opted out of this mailbox (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/mailboxes/{id}/optouts` | List recipients who opted out of this mailbox (async iterator) |
| `remove` | DELETE | `/api/v1/mail/mailboxes/{id}/optouts/{oid}` | Remove an opt-out you added |

### `client.api.mail.pgpKeys`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/mail/pgp-keys` | Add a public PGP key to an address |
| `list` | GET | `/api/v1/mail/pgp-keys` | List public PGP keys of a mailbox |
| `remove` | DELETE | `/api/v1/mail/pgp-keys/{id}` | Remove a public PGP key |
| `update` | PATCH | `/api/v1/mail/pgp-keys/{id}` | Publish or unpublish a key through WKD |

### `client.api.mail.plans`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/mail/plans` | Email limits of each plan |

### `client.api.mail.requests`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/mail/requests` | Look up the result of an earlier create by its Idempotency-Key |

### `client.api.mail.senderRules`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/mail/sender-rules` | Add a sender block or allow rule |
| `list` | GET | `/api/v1/mail/sender-rules` | List sender block and allow rules |
| `listAll` | GET | `/api/v1/mail/sender-rules` | List sender block and allow rules (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/sender-rules` | List sender block and allow rules (async iterator) |
| `remove` | DELETE | `/api/v1/mail/sender-rules/{id}` | Remove a sender rule |

### `client.api.mail.sends`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | POST | `/api/v1/mail/sends/{id}/cancel` | Cancel a queued or deferred send |
| `get` | GET | `/api/v1/mail/sends/{id}` | Read a send and each recipient’s delivery status |
| `getByKey` | GET | `/api/v1/mail/mailboxes/{id}/sends/by-key` | Find a send by its Idempotency-Key |
| `list` | GET | `/api/v1/mail/sends` | List sent messages and their delivery state |
| `listAll` | GET | `/api/v1/mail/sends` | List sent messages and their delivery state (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/sends` | List sent messages and their delivery state (async iterator) |

### `client.api.mail.subdomain`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `check` | GET | `/api/v1/mail/account/subdomain/check` | Check whether a subdomain is available |
| `delete` | DELETE | `/api/v1/mail/account/subdomain` | Delete the account subdomain |
| `set` | PUT | `/api/v1/mail/account/subdomain` | Claim or rename the account subdomain |

### `client.api.mail.tags`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/mail/tags` | List the plus-addressing tags of a mailbox |
| `listAll` | GET | `/api/v1/mail/tags` | List the plus-addressing tags of a mailbox (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/tags` | List the plus-addressing tags of a mailbox (async iterator) |

### `client.api.mail.threads`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/mail/mailboxes/{id}/threads/{tid}` | Read a conversation |
| `getAll` | GET | `/api/v1/mail/mailboxes/{id}/threads/{tid}` | Read a conversation (collect all pages) |
| `getIterator` | GET | `/api/v1/mail/mailboxes/{id}/threads/{tid}` | Read a conversation (async iterator) |
| `list` | GET | `/api/v1/mail/threads` | List conversations |
| `listAll` | GET | `/api/v1/mail/threads` | List conversations (collect all pages) |
| `listIterator` | GET | `/api/v1/mail/threads` | List conversations (async iterator) |

### `client.api.mail.trash`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | POST | `/api/v1/mail/mailboxes/{id}/trash/empty` | Empty Trash |

### `client.api.mail.uploads`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/mail/mailboxes/{id}/attachments` | Stage an attachment for sending |
| `delete` | DELETE | `/api/v1/mail/mailboxes/{id}/attachments/{upload_id}` | Remove a staged attachment |
| `list` | GET | `/api/v1/mail/mailboxes/{id}/attachments` | List the attachments staged on a mailbox |

### `client.api.meta`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getPublicKey` | GET | `/api/v1/meta/public-key` | Get Hoody API Signing Public Key |

### `client.api.network`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/computers/{id}/network` | Remove computer network configuration |
| `get` | GET | `/api/v1/computers/{id}/network` | Get computer network configuration |
| `start` | POST | `/api/v1/computers/{id}/network/start` | Start computer network proxy/blocking |
| `stop` | POST | `/api/v1/computers/{id}/network/stop` | Stop computer network proxy/blocking |
| `update` | PUT | `/api/v1/computers/{id}/network` | Update computer network configuration |

### `client.api.pools`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/pools` | Create pool |
| `delete` | DELETE | `/api/v1/pools/{id}` | Delete pool |
| `get` | GET | `/api/v1/pools/{id}` | Get pool details |
| `list` | GET | `/api/v1/pools` | List user pools |
| `listAll` | GET | `/api/v1/pools` | List user pools (collect all pages) |
| `listIterator` | GET | `/api/v1/pools` | List user pools (async iterator) |
| `update` | PUT | `/api/v1/pools/{id}` | Update pool |

### `client.api.pools.invitations`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `accept` | POST | `/api/v1/pools/{id}/accept` | Accept invitation |
| `list` | GET | `/api/v1/pools/invitations/pending` | List pending invitations |
| `reject` | POST | `/api/v1/pools/{id}/reject` | Reject invitation |

### `client.api.pools.members`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `invite` | POST | `/api/v1/pools/{id}/members` | Invite member |
| `remove` | DELETE | `/api/v1/pools/{id}/members/{userId}` | Remove member |
| `setRole` | PUT | `/api/v1/pools/{id}/members/{userId}` | Update member role |

### `client.api.projects`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/projects/` | Create a new project |
| `delete` | DELETE | `/api/v1/projects/{id}` | Delete project |
| `get` | GET | `/api/v1/projects/{id}` | Get project by ID |
| `getStats` | GET | `/api/v1/projects/{id}/stats` | Get statistics for all computers in a project |
| `list` | GET | `/api/v1/projects/` | List all projects |
| `listAll` | GET | `/api/v1/projects/` | List all projects (collect all pages) |
| `listIterator` | GET | `/api/v1/projects/` | List all projects (async iterator) |
| `update` | PUT | `/api/v1/projects/{id}` | Update project |

### `client.api.projects.permissions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/projects/{id}/permissions` | Grant project access |
| `list` | GET | `/api/v1/projects/{id}/permissions` | List project permissions |
| `listAll` | GET | `/api/v1/projects/{id}/permissions` | List project permissions (collect all pages) |
| `listIterator` | GET | `/api/v1/projects/{id}/permissions` | List project permissions (async iterator) |
| `remove` | DELETE | `/api/v1/projects/{id}/permissions/{permissionId}` | Revoke project access |
| `update` | PUT | `/api/v1/projects/{id}/permissions/{permissionId}` | Update project permission |

### `client.api.projects.proxy`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `changePermissions` | PATCH | `/api/v1/projects/{id}/proxy/permissions/groups` | Change several project groups in one write |
| `clearGroupPermissions` | DELETE | `/api/v1/projects/{id}/proxy/permissions/permissions/{groupName}` | Remove all program permissions for a project group |
| `deleteGroup` | DELETE | `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}` | Remove project authentication group |
| `deleteGroupPermission` | DELETE | `/api/v1/projects/{id}/proxy/permissions/permissions/{groupName}/{program}` | Remove a single program permission for a project group |
| `deletePermissions` | DELETE | `/api/v1/projects/{id}/proxy/permissions` | Delete project proxy permissions |
| `disable` | PATCH | `/api/v1/projects/{id}/proxy/permissions/state` | Update project proxy enable state |
| `enable` | PATCH | `/api/v1/projects/{id}/proxy/permissions/state` | Update project proxy enable state |
| `getPermissions` | GET | `/api/v1/projects/{id}/proxy/permissions` | Get project proxy permissions |
| `getUsage` | GET | `/api/v1/projects/{id}/proxy-usage` | Get proxied-usage documents for every computer in a project |
| `setDefault` | PATCH | `/api/v1/projects/{id}/proxy/permissions/default` | Update project default proxy permission policy |
| `setGroupPermission` | PUT | `/api/v1/projects/{id}/proxy/permissions/permissions/{groupName}` | Set project group program permission |
| `setIpGroup` | PUT | `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/ip` | Set IP authentication group (project) |
| `setJwtGroup` | PUT | `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/jwt` | Set JWT authentication group (project) |
| `setPasswordGroup` | PUT | `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/password` | Set password authentication group (project) |
| `setPermissions` | PUT | `/api/v1/projects/{id}/proxy/permissions` | Replace project proxy permissions JSON |
| `setTokenGroup` | PUT | `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/token` | Set token authentication group (project) |

### `client.api.proxy.aliases`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/proxy/aliases` | Create a new proxy alias |
| `delete` | DELETE | `/api/v1/proxy/aliases/{id}` | Delete proxy alias |
| `disable` | PATCH | `/api/v1/proxy/aliases/{id}/state` | Enable or disable proxy alias |
| `enable` | PATCH | `/api/v1/proxy/aliases/{id}/state` | Enable or disable proxy alias |
| `get` | GET | `/api/v1/proxy/aliases/{id}` | Get proxy alias by ID |
| `list` | GET | `/api/v1/proxy/aliases` | List proxy aliases |
| `listAll` | GET | `/api/v1/proxy/aliases` | List proxy aliases (collect all pages) |
| `listIterator` | GET | `/api/v1/proxy/aliases` | List proxy aliases (async iterator) |
| `update` | PATCH | `/api/v1/proxy/aliases/{id}` | Update proxy alias |

### `client.api.proxy.aliases.customDomains`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `check` | POST | `/api/v1/proxy/aliases/{id}/custom-domains/check` | Check HTTPS of a custom domain again |
| `list` | GET | `/api/v1/proxy/aliases/{id}/custom-domains` | List the HTTPS state of an alias's custom domains |

### `client.api.realms`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/realms/` | List your realm IDs |

### `client.api.referrals`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/referrals/me` | Show your referral program status |
| `join` | POST | `/api/v1/referrals/me` | Join the referral program |

### `client.api.referrals.codes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `check` | GET | `/api/v1/referrals/me/codes/check` | Check a custom referral code |
| `create` | POST | `/api/v1/referrals/me/codes` | Create a custom referral code |
| `release` | DELETE | `/api/v1/referrals/me/codes/{code}` | Release a custom referral code |

### `client.api.servers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `disableAutoRenew` | PUT | `/api/v1/rentals/{id}/auto-renew` | Set auto-renew for a dedicated server rental |
| `enableAutoRenew` | PUT | `/api/v1/rentals/{id}/auto-renew` | Set auto-renew for a dedicated server rental |
| `extend` | POST | `/api/v1/rentals/{id}/extend` | Extend rental |
| `get` | GET | `/api/v1/rentals/{id}` | Get rental details |
| `getJob` | GET | `/api/v1/subserver-operations/{id}` | Status of a paid subserver operation |
| `getReservation` | GET | `/api/v1/reservations/{id}` | One of your reservations |
| `getStats` | GET | `/api/v1/rentals/{id}/runtime` | Get live runtime info for a rented server or subserver |
| `list` | GET | `/api/v1/rentals` | List user rentals |
| `listAll` | GET | `/api/v1/rentals` | List user rentals (collect all pages) |
| `listCommands` | GET | `/api/v1/servers/{serverId}/available-commands` | Get available commands |
| `listCommandsAll` | GET | `/api/v1/servers/{serverId}/available-commands` | Get available commands (collect all pages) |
| `listCommandsIterator` | GET | `/api/v1/servers/{serverId}/available-commands` | Get available commands (async iterator) |
| `listIterator` | GET | `/api/v1/rentals` | List user rentals (async iterator) |
| `listMarketplace` | GET | `/api/v1/servers/available` | Browse rental marketplace |
| `listMarketplaceAll` | GET | `/api/v1/servers/available` | Browse rental marketplace (collect all pages) |
| `listMarketplaceIterator` | GET | `/api/v1/servers/available` | Browse rental marketplace (async iterator) |
| `listOffers` | GET | `/api/v1/offers` | Browse machines available to order |
| `listRegions` | GET | `/api/v1/auth/available-regions` | Get available server regions |
| `listReservations` | GET | `/api/v1/reservations` | Your reservations |
| `listReservationsAll` | GET | `/api/v1/reservations` | Your reservations (collect all pages) |
| `listReservationsIterator` | GET | `/api/v1/reservations` | Your reservations (async iterator) |
| `rebootForced` | POST | `/api/v1/servers/{serverId}/reboot/forced` | Reboot server (forced) |
| `rebootGraceful` | POST | `/api/v1/servers/{serverId}/reboot/graceful` | Reboot server (graceful) |
| `rename` | PATCH | `/api/v1/servers/{id}/display-name` | Rename your server |
| `rent` | POST | `/api/v1/servers/{id}/rent` | Rent server |
| `reserveOffer` | POST | `/api/v1/offers/{id}/reserve` | Reserve an offer (charges immediately) |
| `runCommand` | POST | `/api/v1/servers/{serverId}/execute-command` | Execute server command |

### `client.api.servers.plans`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/subserver-plans` | List subserver plans available to you |
| `listPublic` | GET | `/api/v1/meta/subserver-plans` | List public subserver plans |
| `listRegions` | GET | `/api/v1/subserver-subscriptions/regions` | List the regions a paid subserver plan is sold in |
| `quote` | GET | `/api/v1/subserver-subscriptions/quote` | Quote a paid subserver purchase |

### `client.api.servers.subscriptions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `buy` | POST | `/api/v1/subserver-subscriptions` | Buy a paid subserver (charges immediately) |
| `cancel` | POST | `/api/v1/subserver-subscriptions/{id}/cancel` | Cancel a paid subserver subscription |
| `disableAutoRenew` | PUT | `/api/v1/subserver-subscriptions/{id}/auto-renew` | Turn auto-renew on or off |
| `enableAutoRenew` | PUT | `/api/v1/subserver-subscriptions/{id}/auto-renew` | Turn auto-renew on or off |
| `get` | GET | `/api/v1/subserver-subscriptions/{id}` | One of your paid subserver subscriptions |
| `list` | GET | `/api/v1/subserver-subscriptions` | List your paid subserver subscriptions |
| `listAll` | GET | `/api/v1/subserver-subscriptions` | List your paid subserver subscriptions (collect all pages) |
| `listHistory` | GET | `/api/v1/subserver-subscriptions/{id}/history` | History of one of your paid subserver subscriptions |
| `listHistoryAll` | GET | `/api/v1/subserver-subscriptions/{id}/history` | History of one of your paid subserver subscriptions (collect all pages) |
| `listHistoryIterator` | GET | `/api/v1/subserver-subscriptions/{id}/history` | History of one of your paid subserver subscriptions (async iterator) |
| `listIterator` | GET | `/api/v1/subserver-subscriptions` | List your paid subserver subscriptions (async iterator) |
| `listPeriods` | GET | `/api/v1/subserver-subscriptions/{id}/periods` | Billed periods of one of your paid subserver subscriptions |
| `listPeriodsAll` | GET | `/api/v1/subserver-subscriptions/{id}/periods` | Billed periods of one of your paid subserver subscriptions (collect all pages) |
| `listPeriodsIterator` | GET | `/api/v1/subserver-subscriptions/{id}/periods` | Billed periods of one of your paid subserver subscriptions (async iterator) |
| `pay` | POST | `/api/v1/subserver-subscriptions/{id}/pay` | Pay a held subscription and resume it (charges one billing term, one month by default) |
| `quote` | GET | `/api/v1/subserver-subscriptions/{id}/quote` | Quote an upgrade, a payment or a billing term switch |
| `setBillingTerm` | PUT | `/api/v1/subserver-subscriptions/{id}/billing-term` | Choose the billing term of the next renewal |
| `upgrade` | POST | `/api/v1/subserver-subscriptions/{id}/upgrade` | Upgrade a paid subserver (charges the difference) |

### `client.api.snapshots`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/computers/{id}/snapshots` | Create computer snapshot |
| `delete` | DELETE | `/api/v1/computers/{id}/snapshots/{name}` | Delete computer snapshot |
| `list` | GET | `/api/v1/computers/{id}/snapshots` | Get computer snapshots |
| `listAll` | GET | `/api/v1/computers/{id}/snapshots` | Get computer snapshots (collect all pages) |
| `listIterator` | GET | `/api/v1/computers/{id}/snapshots` | Get computer snapshots (async iterator) |
| `restore` | PUT | `/api/v1/computers/{id}/snapshots/{name}` | Restore computer from snapshot |
| `setAlias` | PUT | `/api/v1/computers/{id}/snapshots/{name}/alias` | Update snapshot alias |

### `client.api.storage.incoming`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/storage/incoming` | Get all incoming shares |
| `listAll` | GET | `/api/v1/storage/incoming` | Get all incoming shares (collect all pages) |
| `listByComputer` | GET | `/api/v1/computers/{id}/storage/incoming` | Get incoming shares |
| `listIterator` | GET | `/api/v1/storage/incoming` | Get all incoming shares (async iterator) |
| `mount` | PATCH | `/api/v1/computers/{id}/storage/incoming/{shareId}/mount` | Toggle incoming share mount |
| `unmount` | PATCH | `/api/v1/computers/{id}/storage/incoming/{shareId}/mount` | Toggle incoming share mount |

### `client.api.storage.shares`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/computers/{id}/storage/shares` | Create storage share |
| `delete` | DELETE | `/api/v1/storage/shares/{shareId}` | Delete storage share |
| `get` | GET | `/api/v1/computers/{id}/storage/shares/{shareId}` | Get storage share |
| `list` | GET | `/api/v1/storage/shares` | List all your storage shares |
| `listAll` | GET | `/api/v1/storage/shares` | List all your storage shares (collect all pages) |
| `listByComputer` | GET | `/api/v1/computers/{id}/storage/shares` | List storage shares |
| `listByComputerAll` | GET | `/api/v1/computers/{id}/storage/shares` | List storage shares (collect all pages) |
| `listByComputerIterator` | GET | `/api/v1/computers/{id}/storage/shares` | List storage shares (async iterator) |
| `listIterator` | GET | `/api/v1/storage/shares` | List all your storage shares (async iterator) |
| `update` | PATCH | `/api/v1/computers/{id}/storage/shares/{shareId}` | Update storage share |

### `client.api.support`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getLimits` | GET | `/api/v1/support/limits` | Your support limits |

### `client.api.support.tickets`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `close` | POST | `/api/v1/support/tickets/{id}/close` | Close a support ticket |
| `create` | POST | `/api/v1/support/tickets` | Open a support ticket |
| `get` | GET | `/api/v1/support/tickets/{id}` | Read a support ticket |
| `getByKey` | GET | `/api/v1/support/tickets/by-key` | Find the ticket a create with a client_key made |
| `getMessageByKey` | GET | `/api/v1/support/tickets/{id}/messages/by-key` | Find the reply a client_key added to a ticket |
| `list` | GET | `/api/v1/support/tickets` | List your support tickets |
| `listAll` | GET | `/api/v1/support/tickets` | List your support tickets (collect all pages) |
| `listChanges` | GET | `/api/v1/support/tickets/changes` | Poll for ticket changes |
| `listIterator` | GET | `/api/v1/support/tickets` | List your support tickets (async iterator) |
| `reply` | POST | `/api/v1/support/tickets/{id}/messages` | Reply to a support ticket |

### `client.api.users`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `completeOnboardingMilestone` | POST | `/api/v1/users/me/onboarding` | Mark an onboarding milestone as completed |
| `get` | GET | `/api/v1/users/{id}` | Get user by ID |
| `getFreeTierStatus` | GET | `/api/v1/users/me/free-tier-status` | Get free-tier claim status |
| `listSecurityHistory` | GET | `/api/v1/users/me/security-history` | Get your account security history |
| `listSecurityHistoryAll` | GET | `/api/v1/users/me/security-history` | Get your account security history (collect all pages) |
| `listSecurityHistoryIterator` | GET | `/api/v1/users/me/security-history` | Get your account security history (async iterator) |
| `redeemInvite` | POST | `/api/v1/users/me/redeem-invite` | Redeem an invite code |
| `retrySetup` | POST | `/api/v1/users/me/retry-setup` | Retry free-tier account setup |
| `update` | PUT | `/api/v1/users/{id}` | Update user profile |

### `client.api.vault`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | DELETE | `/api/v1/vault` | Clear the vault of the current realm |
| `delete` | DELETE | `/api/v1/vault/keys/{key}` | Delete vault key |
| `get` | GET | `/api/v1/vault/keys/{key}` | Get vault key |
| `getStats` | GET | `/api/v1/vault/stats` | Get vault statistics |
| `list` | GET | `/api/v1/vault/keys` | List vault keys |
| `listAll` | GET | `/api/v1/vault/keys` | List vault keys (collect all pages) |
| `listIterator` | GET | `/api/v1/vault/keys` | List vault keys (async iterator) |
| `set` | PUT | `/api/v1/vault/keys/{key}` | Set vault key |

### `client.api.wallet`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getBalances` | GET | `/api/v1/wallet/balances` | Get aggregate balances (general + AI) |
| `getGeneralBalance` | GET | `/api/v1/wallet/balances/general` | Get general balance only |
| `getTransaction` | GET | `/api/v1/wallet/transactions/{id}` | Get transaction by ID |
| `listTransactions` | GET | `/api/v1/wallet/transactions` | List transactions |
| `listTransactionsAll` | GET | `/api/v1/wallet/transactions` | List transactions (collect all pages) |
| `listTransactionsIterator` | GET | `/api/v1/wallet/transactions` | List transactions (async iterator) |

### `client.api.wallet.billingProfile`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/wallet/billing-profile` | Get your billing details |
| `update` | PATCH | `/api/v1/wallet/billing-profile` | Save or clear your billing details |

### `client.api.wallet.credits`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/wallet/balances/ai` | Get AI balance (limit, usage, remaining) |
| `listFees` | GET | `/api/v1/wallet/ai-fee-history` | Get AI credit fee history |
| `listFeesAll` | GET | `/api/v1/wallet/ai-fee-history` | Get AI credit fee history (collect all pages) |
| `listFeesIterator` | GET | `/api/v1/wallet/ai-fee-history` | Get AI credit fee history (async iterator) |
| `transfer` | POST | `/api/v1/wallet/transfers` | Transfer from general balance to AI credits |

### `client.api.wallet.invoices`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/wallet/invoices/generate/{id}` | Create the document for a past transaction |
| `download` | GET | `/api/v1/wallet/invoices/{id}/pdf` | Download a billing document as PDF |
| `get` | GET | `/api/v1/wallet/invoices/{id}` | Get a billing document |
| `list` | GET | `/api/v1/wallet/invoices/` | List billing documents |
| `listAll` | GET | `/api/v1/wallet/invoices/` | List billing documents (collect all pages) |
| `listIterator` | GET | `/api/v1/wallet/invoices/` | List billing documents (async iterator) |
| `reissue` | POST | `/api/v1/wallet/invoices/{id}/reissue` | Replace an invoice with one showing your billing details |

### `client.api.wallet.payments`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createCardCheckout` | POST | `/api/v1/wallet/payments/card/checkout` | Start a card payment (card checkout) |
| `createCryptoInvoice` | POST | `/api/v1/wallet/payments/crypto/invoice` | Start a crypto payment (hosted invoice) |
| `getAvailability` | GET | `/api/v1/wallet/payment-availability` | Get top-up payment availability (providers, bounds, AI transfer fee) |
| `getCardIntent` | GET | `/api/v1/wallet/payments/card/intents/{id}` | Get a card payment intent |
| `getCryptoIntent` | GET | `/api/v1/wallet/payments/crypto/intents/{id}` | Get a crypto payment intent |
| `listCardIntents` | GET | `/api/v1/wallet/payments/card/intents` | List card payment intents |
| `listCardIntentsAll` | GET | `/api/v1/wallet/payments/card/intents` | List card payment intents (collect all pages) |
| `listCardIntentsIterator` | GET | `/api/v1/wallet/payments/card/intents` | List card payment intents (async iterator) |
| `listCryptoIntents` | GET | `/api/v1/wallet/payments/crypto/intents` | List crypto payment intents |
| `listCryptoIntentsAll` | GET | `/api/v1/wallet/payments/crypto/intents` | List crypto payment intents (collect all pages) |
| `listCryptoIntentsIterator` | GET | `/api/v1/wallet/payments/crypto/intents` | List crypto payment intents (async iterator) |

## `browser` (72 methods)

### `client.browser.artifacts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/browser/artifacts` | Store a file as an artifact |
| `delete` | DELETE | `/api/v1/browser/artifacts/{artifactId}` | Delete an artifact |
| `download` | GET | `/api/v1/browser/artifacts/{artifactId}/content` | Download an artifact's bytes |
| `get` | GET | `/api/v1/browser/artifacts/{artifactId}` | Read an artifact's record |
| `list` | GET | `/api/v1/browser/artifacts` | List the stored artifacts |
| `readPdfText` | POST | `/api/v1/browser/pdf-text` | Read the text of a PDF artifact |

### `client.browser.challenges`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/browser/challenges` | List the CAPTCHAs and bot challenges on a tab |
| `setPolicy` | POST | `/api/v1/browser/challenges` | Watch a tab for CAPTCHAs, or hand them to a person |

### `client.browser.checkpoints`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/browser/checkpoints/{checkpointId}` | Delete a stopped checkpoint |
| `list` | GET | `/api/v1/browser/checkpoints` | List browser checkpoints |

### `client.browser.contexts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/browser/contexts` | Create a browser context |
| `delete` | DELETE | `/api/v1/browser/contexts/{contextId}` | Delete a browser context |
| `list` | GET | `/api/v1/browser/contexts` | List browser contexts |

### `client.browser.cookies`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | DELETE | `/api/v1/browser/cookies` | Clear all cookies |
| `list` | GET | `/api/v1/browser/cookies` | Get cookies |
| `setMany` | POST | `/api/v1/browser/cookies` | Set cookies |

### `client.browser.events`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/browser/events` | Read or wait for browser events |

### `client.browser.frames`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/browser/frames` | List live frames of a tab with stable frame IDs |

### `client.browser.handoff`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `complete` | POST | `/api/v1/browser/handoff/complete` | Return control to the agent |
| `get` | GET | `/api/v1/browser/handoff` | Read the active or latest handoff |
| `start` | POST | `/api/v1/browser/handoff` | Hand a visible browser to a person |

### `client.browser.history`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | DELETE | `/api/v1/browser/history` | Delete browsing history |
| `list` | GET | `/api/v1/browser/history` | Query browsing history |
| `listAll` | GET | `/api/v1/browser/history` | Query browsing history (collect all pages) |
| `listIterator` | GET | `/api/v1/browser/history` | Query browsing history (async iterator) |

### `client.browser.instances`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/browser/metadata` | Get instance metadata |
| `getDevtoolsUrls` | GET | `/api/v1/browser/devtools-url` | Get DevTools URLs |
| `launch` | POST | `/api/v1/browser/start` | Create or retrieve browser instance (options in a JSON body) |
| `relaunch` | POST | `/api/v1/browser/restart` | Restart browser instance (options in a JSON body) |
| `restart` | GET | `/api/v1/browser/restart` | Restart browser instance |
| `shutdown` | GET | `/api/v1/browser/shutdown` | Shutdown browser instance |
| `start` | GET | `/api/v1/browser/start` | Create or retrieve browser instance |
| `stop` | GET | `/api/v1/browser/stop` | Stop browser instance |

### `client.browser.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/browser/health` | Health check |
| `getStats` | GET | `/api/v1/browser/metrics` | Server metrics |

### `client.browser.logs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `listConsole` | GET | `/api/v1/browser/console` | Get console logs |
| `listNetwork` | GET | `/api/v1/browser/network` | Get network logs |

### `client.browser.network`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `exportHar` | GET | `/api/v1/browser/network/har` | Export the requests on record as a HAR file |

### `client.browser.network.conditions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/browser/network/conditions` | Read network conditions |
| `set` | POST | `/api/v1/browser/network/conditions` | Go offline or slow the network down |

### `client.browser.network.requests`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/browser/network/{requestId}` | Read one request: headers, timing and bodies |
| `saveBody` | POST | `/api/v1/browser/network/{requestId}/artifact` | Keep the body of a request as an artifact |

### `client.browser.network.rules`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/browser/network/rules` | Block, mock or change requests |
| `clear` | DELETE | `/api/v1/browser/network/rules` | Delete all network rules |
| `delete` | DELETE | `/api/v1/browser/network/rules/{ruleId}` | Delete a network rule |
| `list` | GET | `/api/v1/browser/network/rules` | List network rules |

### `client.browser.operations`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/browser/operations/{operationId}` | Read the result of an operation sent with an operationId |

### `client.browser.page`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `act` | POST | `/api/v1/browser/action` | Perform a native element action |
| `actMany` | POST | `/api/v1/browser/actions` | Run a batch of action and wait steps on one tab |
| `captureScreenshot` | GET | `/api/v1/browser/screenshot` | Capture browser screenshot |
| `evaluate` | POST | `/api/v1/browser/eval` | Execute JavaScript (POST) |
| `exportPdf` | GET | `/api/v1/browser/pdf` | Export page as PDF |
| `extract` | POST | `/api/v1/browser/extract` | Extract structured rows from a tab |
| `getHtml` | GET | `/api/v1/browser/html` | Get page HTML |
| `getMarkdown` | GET | `/api/v1/browser/markdown` | Get page as Markdown |
| `getScopedSnapshot` | POST | `/api/v1/browser/snapshot` | Capture or page a scoped accessibility snapshot |
| `getSnapshot` | GET | `/api/v1/browser/snapshot` | Accessibility snapshot of a tab with element refs |
| `getText` | GET | `/api/v1/browser/text` | Get page text |
| `navigate` | POST | `/api/v1/browser/browse` | Navigate to URL (POST) |
| `traverse` | POST | `/api/v1/browser/navigate` | Navigate tab history (back, forward, reload) |
| `wait` | POST | `/api/v1/browser/wait` | Wait for a condition in a tab |

### `client.browser.performance`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/browser/performance` | Measure how fast the page in a tab loads and reacts |

### `client.browser.recordings`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/browser/recordings/{recordingId}` | Delete a recording |
| `get` | GET | `/api/v1/browser/recordings/{recordingId}` | Read a recording |
| `start` | POST | `/api/v1/browser/recordings` | Start a recording (events-only timeline) |
| `stop` | POST | `/api/v1/browser/recordings/{recordingId}/stop` | Stop a recording and store its timeline |

### `client.browser.tabs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `activate` | POST | `/api/v1/browser/tab/activate` | Make a tab the active one |
| `close` | POST | `/api/v1/browser/tab/close` | Close a browser tab |
| `list` | GET | `/api/v1/browser/tabs` | List browser tabs |
| `open` | POST | `/api/v1/browser/tab/new` | Open a new tab |

### `client.browser.viewport`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/browser/viewport` | Get the current viewport policy |
| `set` | POST | `/api/v1/browser/viewport` | Change the viewport at runtime |

## `code` (10 methods)

### `client.code`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `stop` | DELETE | `/api/v1/code` | Stop an editor instance |

### `client.code.extensions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `install` | POST | `/api/v1/code/extensions/install` | Stage a VS Code extension from a URL |
| `list` | GET | `/api/v1/code/extensions/list` | Staged extensions, and what the instance appears to have installed |

### `client.code.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/code/health` | Service health check |
| `getStatus` | GET | `/status` | Get orchestrator and instance status |
| `getVersion` | GET | `/api/v1/code/version` | Versions of the running orchestrator and its packaged editor |

### `client.code.ui`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getFavicon` | GET | `/favicon.ico` | Site icon |
| `getManifest` | GET | `/api/v1/code/manifest.json` | Web application manifest for installing the editor |
| `getRobots` | GET | `/robots.txt` | Crawler policy |
| `getSecurityPolicy` | GET | `/security.txt` | Security contact information |

## `cron` (23 methods)

### `client.cron.crontabs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/cron/users/{user}/crontab` | Get a user's raw crontab |
| `list` | GET | `/api/v1/cron/crontab` | List users' raw crontabs |
| `listAll` | GET | `/api/v1/cron/crontab` | List users' raw crontabs (collect all pages) |
| `listIterator` | GET | `/api/v1/cron/crontab` | List users' raw crontabs (async iterator) |
| `set` | PUT | `/api/v1/cron/users/{user}/crontab` | Replace a user's raw crontab |

### `client.cron.entries`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/cron/users/{user}/entries` | Create a managed entry |
| `delete` | DELETE | `/api/v1/cron/users/{user}/entries/{id}` | Delete a managed entry |
| `describeSchedule` | POST | `/api/v1/cron/schedule/describe` | Check a schedule and preview its runs |
| `get` | GET | `/api/v1/cron/users/{user}/entries/{id}` | Get a managed entry |
| `list` | GET | `/api/v1/cron/users/{user}/entries` | List a user's crontab entries |
| `listAll` | GET | `/api/v1/cron/users/{user}/entries` | List a user's crontab entries (collect all pages) |
| `listForAllUsers` | GET | `/api/v1/cron/entries` | List entries across users |
| `listForAllUsersAll` | GET | `/api/v1/cron/entries` | List entries across users (collect all pages) |
| `listForAllUsersIterator` | GET | `/api/v1/cron/entries` | List entries across users (async iterator) |
| `listIterator` | GET | `/api/v1/cron/users/{user}/entries` | List a user's crontab entries (async iterator) |
| `run` | POST | `/api/v1/cron/users/{user}/entries/{id}/run` | Run a managed entry now |
| `update` | PATCH | `/api/v1/cron/users/{user}/entries/{id}` | Update a managed entry |

### `client.cron.events`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `connect` | GET | `/api/v1/cron/events/ws` | Stream cron events over WebSocket |
| `stream` | GET | `/api/v1/cron/events/sse` | Stream cron events over SSE |

### `client.cron.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/cron/health` | Check service health |
| `getInfo` | GET | `/api/v1/cron/info` | Get cron service information |

### `client.cron.runs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/cron/runs` | List recent runs of managed jobs |

### `client.cron.timezone`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `set` | PUT | `/api/v1/cron/timezone` | Set the computer's time zone |

## `curl` (31 methods)

### `client.curl.channel`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `connect` | GET | `/api/v1/curl/channel` | Execute cURL requests over a WebSocket channel |

### `client.curl`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `run` | POST | `/api/v1/curl/request` | Run one HTTP request through the curl service. `mode: 'async'` answers 202 with the job; `response: 'json'` answers the response wrapped in JSON with timing; otherwise `data` is the upstream body, parsed by its Content-Type (JSON to a value, text to a string, binary to an ArrayBuffer). |

### `client.curl.jobs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | DELETE | `/api/v1/curl/jobs/{id}` | Cancel a pending or running job; the record stays. A job that has already finished is left unchanged. |
| `connect` | GET | `/api/v1/curl/ws` | Subscribe to job events over WebSocket |
| `delete` | DELETE | `/api/v1/curl/jobs/{id}` | Permanently delete a finished job's record and its saved downloads. A pending or running job is refused with 409 JOB_NOT_FINISHED: cancel it first. |
| `get` | GET | `/api/v1/curl/jobs/{id}` | Get detailed job information |
| `getResult` | GET | `/api/v1/curl/jobs/{id}/result` | Get job response body |
| `list` | GET | `/api/v1/curl/jobs` | List all async jobs |
| `listAll` | GET | `/api/v1/curl/jobs` | List all async jobs (collect all pages) |
| `listIterator` | GET | `/api/v1/curl/jobs` | List all async jobs (async iterator) |
| `stream` | GET | `/api/v1/curl/sse` | Subscribe to job events over Server-Sent Events |

### `client.curl.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/curl/health` | Service health check |
| `getMetrics` | GET | `/metrics` | Prometheus metrics |

### `client.curl.schedules`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/curl/schedule` | Create a recurring scheduled job |
| `delete` | DELETE | `/api/v1/curl/schedule/{id}` | Delete a schedule |
| `get` | GET | `/api/v1/curl/schedule/{id}` | Get schedule details |
| `list` | GET | `/api/v1/curl/schedule` | List all scheduled jobs |
| `listAll` | GET | `/api/v1/curl/schedule` | List all scheduled jobs (collect all pages) |
| `listIterator` | GET | `/api/v1/curl/schedule` | List all scheduled jobs (async iterator) |
| `update` | PATCH | `/api/v1/curl/schedule/{id}` | Update a schedule's cron expression, request or enabled state |

### `client.curl.sessions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/curl/sessions/{id}` | Delete a session |
| `get` | GET | `/api/v1/curl/sessions/{id}` | Get session details |
| `list` | GET | `/api/v1/curl/sessions` | List all cookie sessions |
| `listAll` | GET | `/api/v1/curl/sessions` | List all cookie sessions (collect all pages) |
| `listCookies` | GET | `/api/v1/curl/sessions/{id}/cookies` | Get session cookies only |
| `listIterator` | GET | `/api/v1/curl/sessions` | List all cookie sessions (async iterator) |

### `client.curl.storage`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/curl/storage/{path}` | Delete a saved file or directory |
| `get` | GET | `/api/v1/curl/storage/{path}` | Download a saved file |
| `list` | GET | `/api/v1/curl/storage` | List all saved downloads |
| `listAll` | GET | `/api/v1/curl/storage` | List all saved downloads (collect all pages) |
| `listIterator` | GET | `/api/v1/curl/storage` | List all saved downloads (async iterator) |

## `daemon` (26 methods)

### `client.daemon.ephemeralPrograms`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getLogs` | GET | `/api/v1/daemon/quick-start/{id}/logs` | Get ephemeral program logs |
| `getStatus` | GET | `/api/v1/daemon/quick-start/{id}/status` | Get ephemeral program status |
| `list` | GET | `/api/v1/daemon/quick-start` | List all ephemeral programs |
| `start` | POST | `/api/v1/daemon/quick-start` | Launch ephemeral CUSTOM program |
| `stop` | POST | `/api/v1/daemon/quick-start/{id}/stop` | Stop ephemeral program |

### `client.daemon.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/daemon/health` | Service health check |

### `client.daemon.programs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/daemon/programs/add` | Add a new CUSTOM program |
| `delete` | POST | `/api/v1/daemon/programs/remove/{id}` | Remove a program |
| `disable` | POST | `/api/v1/daemon/programs/{id}/disable` | Disable a program |
| `disableBoot` | POST | `/api/v1/daemon/programs/{id}/boot` | Choose whether a program starts with the computer |
| `enable` | POST | `/api/v1/daemon/programs/{id}/enable` | Enable a program |
| `enableBoot` | POST | `/api/v1/daemon/programs/{id}/boot` | Choose whether a program starts with the computer |
| `get` | GET | `/api/v1/daemon/programs/{id}` | Get a specific program |
| `getLogs` | GET | `/api/v1/daemon/programs/{id}/logs` | Get program logs |
| `getOverview` | GET | `/api/v1/daemon/programs/overview` | Overview of every program and quick-start |
| `getRestartReceipt` | GET | `/api/v1/daemon/programs/{id}/restart` | Read a restart's receipt by its key |
| `getSandbox` | GET | `/api/v1/daemon/programs/{id}/sandbox` | Get sandbox status for a program |
| `getStatus` | GET | `/api/v1/daemon/status/{id}` | Get specific program status |
| `list` | GET | `/api/v1/daemon/programs` | List all programs |
| `listStatuses` | GET | `/api/v1/daemon/status` | Get all program statuses |
| `reset` | POST | `/api/v1/daemon/programs/reset` | Reset programs to default |
| `restart` | POST | `/api/v1/daemon/programs/{id}/restart` | Restart a program or port instance |
| `start` | POST | `/api/v1/daemon/programs/{id}/start` | Start a program or port instance |
| `stop` | POST | `/api/v1/daemon/programs/{id}/stop` | Stop a program or port instance |
| `streamLogs` | GET | `/api/v1/daemon/programs/{id}/logs/stream` | Follow program logs (SSE) |
| `update` | POST | `/api/v1/daemon/programs/edit/{id}` | Edit a program |

## `display` (47 methods)

### `client.display.clipboard`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/display/clipboard` | Read clipboard text |
| `set` | POST | `/api/v1/display/clipboard` | Write clipboard text |

### `client.display`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/display/info` | Get display information and screenshots |
| `getGeometry` | GET | `/api/v1/display/input/display-geometry` | Get display dimensions |

### `client.display.input`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `act` | POST | `/api/v1/display/input/act` | Execute one action with optional screenshot |
| `actMany` | POST | `/api/v1/display/input/batch` | Execute a sequence of actions |
| `click` | POST | `/api/v1/display/input/click-at` | Move cursor and click |
| `drag` | POST | `/api/v1/display/input/drag` | Drag from one position to another |
| `reset` | POST | `/api/v1/display/input/reset` | Emergency release all inputs |
| `select` | POST | `/api/v1/display/input/select` | Select a range via click + shift-click |
| `type` | POST | `/api/v1/display/input/type-at` | Move, click, and type in one operation |
| `wait` | POST | `/api/v1/display/input/wait` | Wait for a duration with optional screenshot |

### `client.display.keyboard`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `down` | POST | `/api/v1/display/keyboard/key-down` | Hold a key down |
| `press` | POST | `/api/v1/display/keyboard/key` | Press key combinations |
| `type` | POST | `/api/v1/display/keyboard/type` | Type a string of text |
| `up` | POST | `/api/v1/display/keyboard/key-up` | Release a held key |

### `client.display.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/display/health` | Service health check |

### `client.display.mouse`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `click` | POST | `/api/v1/display/mouse/click` | Click a mouse button |
| `doubleClick` | POST | `/api/v1/display/mouse/double-click` | Double-click a mouse button |
| `down` | POST | `/api/v1/display/mouse/down` | Press and hold a mouse button |
| `getPosition` | GET | `/api/v1/display/mouse/location` | Get cursor position |
| `move` | POST | `/api/v1/display/mouse/move` | Move cursor to absolute position |
| `moveBy` | POST | `/api/v1/display/mouse/move-relative` | Move cursor by offset |
| `scroll` | POST | `/api/v1/display/mouse/scroll` | Scroll in a direction |
| `up` | POST | `/api/v1/display/mouse/up` | Release a mouse button |

### `client.display.screenshots`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `capture` | GET | `/api/v1/display/screenshot` | Capture a new screenshot |
| `get` | GET | `/api/v1/display/screenshot/{timestamp}` | Retrieve a specific screenshot by timestamp |
| `getLatest` | GET | `/api/v1/display/screenshot/last` | Retrieve the most recent screenshot |
| `list` | GET | `/api/v1/display/screenshots` | List all available screenshots |

### `client.display.thumbnails`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `capture` | GET | `/api/v1/display/thumbnail` | Capture a new screenshot thumbnail |
| `get` | GET | `/api/v1/display/thumbnail/{timestamp}` | Retrieve a specific thumbnail by timestamp |
| `getLatest` | GET | `/api/v1/display/thumbnail/last` | Retrieve the most recent thumbnail |

### `client.display.windows`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `close` | POST | `/api/v1/display/window/close` | Close a window |
| `focus` | POST | `/api/v1/display/window/focus` | Focus/activate a window |
| `get` | GET | `/api/v1/display/window/{windowId}/properties` | Get extended properties for a window |
| `getActive` | GET | `/api/v1/display/window/active` | Get the active window ID |
| `getGeometry` | GET | `/api/v1/display/window/{windowId}/geometry` | Get window position and size |
| `getTitle` | GET | `/api/v1/display/window/{windowId}/name` | Get window title |
| `list` | GET | `/api/v1/display/windows` | List windows on the current display |
| `minimize` | POST | `/api/v1/display/window/minimize` | Minimize a window |
| `move` | POST | `/api/v1/display/window/move` | Move a window |
| `raise` | POST | `/api/v1/display/window/raise` | Raise a window to the top |
| `resize` | POST | `/api/v1/display/window/resize` | Resize a window |
| `restore` | POST | `/api/v1/display/window/restore` | Restore (un-minimize) a window |
| `search` | POST | `/api/v1/display/window/search` | Search for windows by pattern |
| `stream` | GET | `/api/v1/display/events` | Stream window changes on the current display |
| `wait` | POST | `/api/v1/display/input/wait-until` | Wait for a window to appear or disappear |

## `egress` (5 methods)

### `client.egress.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/egress/health` | Service health check |

### `client.egress.upstream`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `disable` | DELETE | `/api/v1/egress/upstream` | Disable upstream |
| `get` | GET | `/api/v1/egress/upstream` | Get upstream status |
| `renewLease` | POST | `/api/v1/egress/upstream/renew` | Renew the upstream lease |
| `set` | PUT | `/api/v1/egress/upstream` | Set upstream |

## `exec` (85 methods)

### `client.exec.cache`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | POST | `/api/v1/exec/cache/clear` | Clear Cache |

### `client.exec.env`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `listKeys` | GET | `/api/v1/exec/env/keys` | List Env Keys |
| `updateKeys` | POST | `/api/v1/exec/env/update` | Update Env Keys |

### `client.exec`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `run` | GET | `/{path}` | Run a user script with any HTTP method (GET by default), a query, a body and headers |

### `client.exec.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/exec/health` | Health Check |
| `getMetrics` | GET | `/api/v1/exec/monitor/metrics` | Prometheus Export |
| `getStats` | GET | `/api/v1/exec/monitor/stats` | Get Stats |
| `getStatus` | GET | `/api/v1/exec/system/restart-status` | Get Restart Status |
| `listRequests` | GET | `/api/v1/exec/monitor/active-requests` | Get Active Requests |
| `restart` | POST | `/api/v1/exec/system/restart` | Restart Server |

### `client.exec.logs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | DELETE | `/api/v1/exec/logs/clear` | Clear Logs |
| `get` | POST | `/api/v1/exec/logs/read` | Read Log |
| `list` | GET | `/api/v1/exec/logs/list` | List Logs |
| `listExecutions` | GET | `/api/v1/exec/logs/executions` | List Script Executions |
| `listExecutionsAll` | GET | `/api/v1/exec/logs/executions` | List Script Executions (collect all pages) |
| `listExecutionsIterator` | GET | `/api/v1/exec/logs/executions` | List Script Executions (async iterator) |
| `search` | POST | `/api/v1/exec/logs/search` | Search Logs |
| `stream` | GET | `/api/v1/exec/logs/stream` | Stream Logs |

### `client.exec.magicComments`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/exec/magic-comments/read` | Read Magic Comments |
| `getSchema` | GET | `/api/v1/exec/magic-comments/schema` | Get Magic Comments Schema |
| `parse` | POST | `/api/v1/exec/magic-comments/parse` | Parse Magic Comments Text |
| `print` | POST | `/api/v1/exec/magic-comments/print` | Print Magic Comments Text |
| `update` | PUT | `/api/v1/exec/magic-comments/update` | Update Magic Comments Handler |
| `updateMany` | POST | `/api/v1/exec/magic-comments/bulk-update` | Bulk Update Magic Comments |
| `validate` | POST | `/api/v1/exec/validate/magic-comments` | Validate Magic Comments |

### `client.exec.modules`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `install` | POST | `/api/v1/exec/dependencies/install` | Install Dependencies |
| `listBundled` | GET | `/api/v1/exec/dependencies/bundled` | List Bundled Dependencies |
| `test` | POST | `/api/v1/exec/dependencies/check` | Check Dependencies |

### `client.exec.namespaces`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/exec/list` | List All Exec Ids |

### `client.exec.openapi`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `generate` | POST | `/api/v1/exec/user-openapi/generate` | Generate User OpenAPI |
| `get` | GET | `/api/v1/exec/user-openapi/spec` | Serve Generated Spec |
| `getSchema` | GET | `/api/v1/exec/user-openapi/schema` | Serve Schema File |
| `listScripts` | GET | `/api/v1/exec/user-openapi/list` | List User Scripts |
| `merge` | POST | `/api/v1/exec/user-openapi/merge` | Merge OpenAPI Specs |
| `validateSchema` | POST | `/api/v1/exec/user-openapi/validate` | Validate User Schema |

### `client.exec.ops`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `settle` | POST | `/api/v1/exec/ops/settle` | Settle Op |

### `client.exec.packages`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `compare` | POST | `/api/v1/exec/package/compare` | Compare Packages |
| `install` | POST | `/api/v1/exec/package/install` | Install Packages |
| `pin` | POST | `/api/v1/exec/package/pin` | Pin Versions |

### `client.exec.packages.manifest`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/exec/package/init` | Init package.json |
| `get` | GET | `/api/v1/exec/package/read` | Read package.json |
| `update` | POST | `/api/v1/exec/package/update` | Update package.json |

### `client.exec.routes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | POST | `/api/v1/exec/route/discover` | Discover Routes |
| `resolve` | POST | `/api/v1/exec/route/resolve` | Resolve Route |
| `test` | POST | `/api/v1/exec/route/test` | Test Route |

### `client.exec.schedules`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/exec/schedules/list` | List Schedules |
| `listHistory` | GET | `/api/v1/exec/schedules/history` | Schedule History |
| `reload` | POST | `/api/v1/exec/schedules/reload` | Reload Schedules |
| `run` | POST | `/api/v1/exec/schedules/trigger` | Trigger Schedule |

### `client.exec.scripts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/exec/scripts/delete` | Delete Script |
| `getStats` | POST | `/api/v1/exec/monitor/script-performance` | Get Script Performance |
| `getSummary` | GET | `/api/v1/exec/monitor/scripts-summary` | Get Scripts Summary |
| `getTree` | POST | `/api/v1/exec/scripts/tree` | Get Script Tree |
| `getUsage` | GET | `/api/v1/exec/monitor/script-usage` | Get Script Usage |
| `list` | GET | `/api/v1/exec/scripts/list` | List Scripts |
| `listDeleted` | GET | `/api/v1/exec/scripts/history/deleted` | Deleted Scripts |
| `listHistory` | GET | `/api/v1/exec/scripts/history` | Script History |
| `listStats` | GET | `/api/v1/exec/monitor/scripts` | List Monitor Scripts |
| `move` | POST | `/api/v1/exec/scripts/move` | Move Script |
| `read` | GET | `/api/v1/exec/scripts/read` | Read Script |
| `readVersion` | GET | `/api/v1/exec/scripts/history/read` | Read Script Version |
| `restore` | POST | `/api/v1/exec/scripts/restore` | Restore Script |
| `validate` | POST | `/api/v1/exec/validate/script` | Validate Script |
| `validateDependencies` | POST | `/api/v1/exec/validate/dependencies` | Validate Dependencies |
| `validateReturnType` | POST | `/api/v1/exec/validate/return-type` | Validate Return Type |
| `validateSyntax` | POST | `/api/v1/exec/validate/syntax` | Validate Syntax |
| `validateTypes` | POST | `/api/v1/exec/validate/typescript` | Validate TypeScript |
| `write` | POST | `/api/v1/exec/scripts/write` | Write Script |

### `client.exec.sdkTypes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/exec/sdk-types` | Get SDK Types |

### `client.exec.sdks`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/exec/sdk/{id}` | Delete SDK |
| `get` | GET | `/api/v1/exec/sdk/{id}` | Get SDK |
| `import` | POST | `/api/v1/exec/sdk/import` | Import SDK |
| `list` | GET | `/api/v1/exec/sdk/list` | List SDKs |

### `client.exec.store`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | POST | `/api/v1/exec/shared-state/clear` | Clear Shared State |
| `get` | POST | `/api/v1/exec/shared-state/get` | Get Shared State |
| `set` | POST | `/api/v1/exec/shared-state/set` | Set Shared State |

### `client.exec.templates`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/exec/templates/create-custom` | Create Custom Template |
| `delete` | DELETE | `/api/v1/exec/templates/delete-custom/{name}` | Delete Custom Template |
| `generate` | POST | `/api/v1/exec/templates/generate` | Generate From Template |
| `list` | GET | `/api/v1/exec/templates/list` | List Templates |
| `preview` | GET | `/api/v1/exec/templates/preview` | Preview Template |
| `update` | PUT | `/api/v1/exec/templates/update-custom/{name}` | Update Custom Template |

### `client.exec.tests`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/exec/tests/delete` | Delete Script Tests |
| `list` | GET | `/api/v1/exec/tests/list` | List Script Tests |
| `set` | PUT | `/api/v1/exec/tests/put` | Put Script Tests |

## `files` (125 methods)

### `client.files.archives`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `extract` | GET | `/{archive}?extract` | Extract archive |
| `extractMember` | GET | `/{archive}?extract_file` | Extract file from archive |
| `preview` | GET | `/{archive}?preview` | Preview archive contents or read file |
| `readMember` | GET | `/{archive}?view_file` | View file from archive |

### `client.files.backends`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `createAzureblob` | POST | `/api/v1/backends/azureblob` | Connect to azureblob backend |
| `createAzurefiles` | POST | `/api/v1/backends/azurefiles` | Connect to azurefiles backend |
| `createB2` | POST | `/api/v1/backends/b2` | Connect to b2 backend |
| `createBox` | POST | `/api/v1/backends/box` | Connect to box backend |
| `createCloudinary` | POST | `/api/v1/backends/cloudinary` | Connect to cloudinary backend |
| `createDrive` | POST | `/api/v1/backends/drive` | Connect to drive backend |
| `createDropbox` | POST | `/api/v1/backends/dropbox` | Connect to dropbox backend |
| `createFichier` | POST | `/api/v1/backends/fichier` | Connect to fichier backend |
| `createFilefabric` | POST | `/api/v1/backends/filefabric` | Connect to filefabric backend |
| `createFilescom` | POST | `/api/v1/backends/filescom` | Connect to filescom backend |
| `createFtp` | POST | `/api/v1/backends/ftp` | Connect to ftp backend |
| `createGofile` | POST | `/api/v1/backends/gofile` | Connect to gofile backend |
| `createGoogleCloudStorage` | POST | `/api/v1/backends/google-cloud-storage` | Connect to google cloud storage backend |
| `createGooglePhotos` | POST | `/api/v1/backends/google-photos` | Connect to google photos backend |
| `createHdfs` | POST | `/api/v1/backends/hdfs` | Connect to hdfs backend |
| `createHidrive` | POST | `/api/v1/backends/hidrive` | Connect to hidrive backend |
| `createHttp` | POST | `/api/v1/backends/http` | Connect to http backend |
| `createIclouddrive` | POST | `/api/v1/backends/iclouddrive` | Connect to iclouddrive backend |
| `createImagekit` | POST | `/api/v1/backends/imagekit` | Connect to imagekit backend |
| `createInternetarchive` | POST | `/api/v1/backends/internetarchive` | Connect to internetarchive backend |
| `createJottacloud` | POST | `/api/v1/backends/jottacloud` | Connect to jottacloud backend |
| `createKoofr` | POST | `/api/v1/backends/koofr` | Connect to koofr backend |
| `createLinkbox` | POST | `/api/v1/backends/linkbox` | Connect to linkbox backend |
| `createMailru` | POST | `/api/v1/backends/mailru` | Connect to mailru backend |
| `createMega` | POST | `/api/v1/backends/mega` | Connect to mega backend |
| `createNetstorage` | POST | `/api/v1/backends/netstorage` | Connect to netstorage backend |
| `createOnedrive` | POST | `/api/v1/backends/onedrive` | Connect to onedrive backend |
| `createOpendrive` | POST | `/api/v1/backends/opendrive` | Connect to opendrive backend |
| `createOracleobjectstorage` | POST | `/api/v1/backends/oracleobjectstorage` | Connect to oracleobjectstorage backend |
| `createPcloud` | POST | `/api/v1/backends/pcloud` | Connect to pcloud backend |
| `createPikpak` | POST | `/api/v1/backends/pikpak` | Connect to pikpak backend |
| `createPixeldrain` | POST | `/api/v1/backends/pixeldrain` | Connect to pixeldrain backend |
| `createPremiumizeme` | POST | `/api/v1/backends/premiumizeme` | Connect to premiumizeme backend |
| `createProtondrive` | POST | `/api/v1/backends/protondrive` | Connect to protondrive backend |
| `createPutio` | POST | `/api/v1/backends/putio` | Connect to putio backend |
| `createQingstor` | POST | `/api/v1/backends/qingstor` | Connect to qingstor backend |
| `createQuatrix` | POST | `/api/v1/backends/quatrix` | Connect to quatrix backend |
| `createS3` | POST | `/api/v1/backends/s3` | Connect to s3 backend |
| `createSeafile` | POST | `/api/v1/backends/seafile` | Connect to seafile backend |
| `createSftp` | POST | `/api/v1/backends/sftp` | Connect to sftp backend |
| `createSharefile` | POST | `/api/v1/backends/sharefile` | Connect to sharefile backend |
| `createSia` | POST | `/api/v1/backends/sia` | Connect to sia backend |
| `createSmb` | POST | `/api/v1/backends/smb` | Connect to smb backend |
| `createSugarsync` | POST | `/api/v1/backends/sugarsync` | Connect to sugarsync backend |
| `createSwift` | POST | `/api/v1/backends/swift` | Connect to swift backend |
| `createUlozto` | POST | `/api/v1/backends/ulozto` | Connect to ulozto backend |
| `createWebdav` | POST | `/api/v1/backends/webdav` | Connect to webdav backend |
| `createYandex` | POST | `/api/v1/backends/yandex` | Connect to yandex backend |
| `createZoho` | POST | `/api/v1/backends/zoho` | Connect to zoho backend |
| `delete` | DELETE | `/api/v1/backends/{id}` | Disconnect backend |
| `get` | GET | `/api/v1/backends/{id}` | Get backend details |
| `list` | GET | `/api/v1/backends` | List all backends |
| `test` | GET | `/api/v1/backends/{id}/test` | Test backend connection |
| `update` | PUT | `/api/v1/backends/{id}` | Update backend credentials |

### `client.files.backends.providers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getSchema` | GET | `/api/v1/backends/providers/{type}/schema` | Get the connection fields for a storage provider |
| `list` | GET | `/api/v1/backends/providers` | List supported storage providers |

### `client.files.downloads`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | DELETE | `/api/v1/downloads/{id}` | Cancel a running download |
| `create` | GET | `/{directory}?download` | Download file from remote URL |
| `get` | GET | `/api/v1/downloads/{id}` | Get one download by id |
| `list` | GET | `/api/v1/downloads` | List active downloads |
| `listByDirectory` | GET | `/{directory}?downloads` | List the downloads running into one directory. |
| `listHistory` | GET | `/?download_history` | Download history |

### `client.files.extractions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | DELETE | `/api/v1/extractions/{id}` | Cancel a running extraction |
| `list` | GET | `/api/v1/extractions` | List active extractions |
| `listByDirectory` `deprecated` | GET | `/?extractions` | List active extractions |
| `listHistory` | GET | `/?extraction_history` | Extraction history |

### `client.files`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `append` | PUT | `/api/v1/files/append/{path}` | Append data to file |
| `chmod` | PATCH | `/api/v1/files/chmod/{path}` | Change file permissions |
| `chown` | PATCH | `/api/v1/files/chown/{path}` | Change file ownership |
| `copy` | POST | `/api/v1/files/copy/{path}` | Copy file or directory |
| `delete` | DELETE | `/api/v1/files/{path}` | Delete file or directory |
| `exists` | HEAD | `/{path}` | Get file metadata |
| `get` | GET | `/api/v1/files/{path}` | List a directory, or read a file: a line range, its hash, base64 or a journal version. |
| `glob` | GET | `/api/v1/files/glob/{path}` | Find files by glob pattern |
| `grep` | GET | `/api/v1/files/grep/{path}` | Search file contents (grep) |
| `logout` | LOGOUT | `/{path}` | Clear authentication |
| `mkdir` | POST | `/api/v1/files/{path}` | File operations (mkdir, extract, download, move, copy) |
| `move` | POST | `/api/v1/files/move/{path}` | Move file or directory |
| `realpath` | GET | `/api/v1/files/realpath/{path}` | Resolve canonical path (realpath) |
| `search` | GET | `/{directory}?q` | Search directory |
| `stat` | GET | `/api/v1/files/stat/{path}` | Get file metadata (stat) |
| `touch` | PUT | `/{path}?touch` | Touch file (create or update mtime) |
| `update` | PATCH | `/api/v1/files/{path}` | Modify file properties or move/rename |
| `upload` | PUT | `/api/v1/files/{path}` | Upload or append file |
| `whoami` | CHECKAUTH | `/{path}` | Check authentication status |
| `writeChunk` | PATCH | `/{path}` | File operations |
| `zip` | GET | `/{directory}?zip` | Download directory as ZIP |

### `client.files.ftp`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/{path}?type=ftp` | Access file via FTP |

### `client.files.images`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `convert` | GET | `/{image}?thumbnail` | Process and convert images |

### `client.files.journal`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `flush` | POST | `/api/v1/journal/flush` | Flush journal to disk |
| `getStats` | GET | `/api/v1/journal/stats` | Get journal statistics |
| `list` | GET | `/api/v1/journal` | Query journal entries |
| `listAll` | GET | `/api/v1/journal` | Query journal entries (collect all pages) |
| `listIterator` | GET | `/api/v1/journal` | Query journal entries (async iterator) |

### `client.files.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/files/health` | Service health check |
| `getVersion` | GET | `/api/v1/version` | Get API version |

### `client.files.mounts`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/mounts` | Create persistent FUSE mount |
| `delete` | DELETE | `/api/v1/mounts/{id}` | Unmount filesystem |
| `get` | GET | `/api/v1/mounts/{id}` | Get mount details |
| `list` | GET | `/api/v1/mounts` | List all mounts |
| `update` | PATCH | `/api/v1/mounts/{id}` | Update mount VFS configuration |

### `client.files.s3`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/{path}?type=s3` | Access file from S3 |

### `client.files.ssh`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/{path}?type=ssh` | Access file via SSH/SFTP |
| `upload` | PUT | `/{path}?type=ssh` | Upload file via SSH/SFTP |

### `client.files.ui`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getPage` | GET | `/{path}` | List directory contents or download file |

### `client.files.uploads`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/pending-uploads/{id}` | Discard a pending upload |
| `deleteUnreadable` | DELETE | `/api/v1/pending-uploads/unreadable/{id}` | Delete an unreadable pending upload |
| `deliver` | POST | `/api/v1/pending-uploads/{id}/deliver` | Deliver a pending upload |
| `download` | GET | `/api/v1/pending-uploads/{id}/file` | Download a held file |
| `list` | GET | `/api/v1/pending-uploads` | List pending uploads |
| `listFiles` | GET | `/api/v1/pending-uploads/{id}/files` | List a pending upload's files |
| `listUnreadable` | GET | `/api/v1/pending-uploads/unreadable` | List unreadable pending uploads |
| `stop` | POST | `/api/v1/pending-uploads/{id}/stop` | Stop a running upload |

### `client.files.webdav`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `copy` | COPY | `/{path}` | Copy a file |
| `get` | GET | `/{path}?type=webdav` | Access file via WebDAV |
| `getOptions` | OPTIONS | `/{path}` | Get allowed methods |
| `getProperties` | PROPFIND | `/{path}` | Get WebDAV properties |
| `lock` | LOCK | `/{path}` | Lock file (WebDAV compatibility) |
| `move` | MOVE | `/{path}` | Move or rename file/directory |
| `unlock` | UNLOCK | `/{path}` | Unlock file (WebDAV compatibility) |
| `updateProperties` | PROPPATCH | `/{path}` | Update WebDAV properties |

## `notes` (101 methods)

### `client.notes.avatars`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `download` | GET | `/api/v1/notes/avatars/{avatarId}` | Download an avatar image |
| `upload` | POST | `/api/v1/notes/avatars` | Upload an avatar image |

### `client.notes.changes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `stream` | GET | `/api/v1/notes/notebooks/{notebookId}/changes/events` | Follow the changes of a notebook live |

### `client.notes.collaborators`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators` | Add a collaborator |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators` | List collaborators |
| `remove` | DELETE | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators/{collaboratorId}` | Remove a collaborator |
| `setRole` | PATCH | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators/{collaboratorId}` | Update collaborator role |

### `client.notes.comments`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments` | Create a comment |
| `delete` | DELETE | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}` | Delete a comment |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments` | List comments |
| `listAll` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments` | List comments (collect all pages) |
| `listAnchors` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors` | List comment anchors |
| `listAnchorsAll` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors` | List comment anchors (collect all pages) |
| `listAnchorsIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors` | List comment anchors (async iterator) |
| `listIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments` | List comments (async iterator) |
| `resolve` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}/resolve` | Resolve a comment |
| `setAnchor` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}/reanchor` | Re-anchor a comment thread |
| `update` | PATCH | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}` | Edit a comment |

### `client.notes.document`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `append` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/append` | Append blocks to a document |
| `createExportTicket` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/export-ticket` | Create secure HTML export ticket |
| `edit` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/edits` | Make small edits in a document |
| `exportBlock` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/blocks/{blockId}/svg` | Export drawing block as SVG |
| `get` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document` | Read a notebook node's document. `output: 'md'` or `'html'` answers the rendered text; otherwise the document object. |
| `repair` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/repair` | Repair a stored document |
| `set` | PUT | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document` | Create or replace document |
| `undoEdit` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/edits/{editId}/undo` | Undo small edits in a document |
| `update` | PATCH | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document` | Merge document content |

### `client.notes.files`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `download` | GET | `/api/v1/notes/notebooks/{notebookId}/files/{fileId}` | Download a file |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/files` | List all uploaded files |
| `listAll` | GET | `/api/v1/notes/notebooks/{notebookId}/files` | List all uploaded files (collect all pages) |
| `listIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/files` | List all uploaded files (async iterator) |

### `client.notes.files.uploads`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | DELETE | `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus` | Abort a TUS upload |
| `create` | POST | `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus` | Create a resumable (TUS) upload |
| `getOffset` | HEAD | `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus` | Check a TUS upload's offset (for resuming) |
| `writeChunk` | PATCH | `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus` | Upload a chunk to a TUS upload |

### `client.notes.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getCapabilities` | GET | `/api/v1/notes/capabilities` | Optional features and default notebook status |
| `getHealth` | GET | `/api/v1/notes/health` | Service health and runtime info |

### `client.notes.members`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `invite` | POST | `/api/v1/notes/notebooks/{notebookId}/users` | Invite users to notebook |
| `setRole` | PATCH | `/api/v1/notes/notebooks/{notebookId}/users/{userId}/role` | Update user role |

### `client.notes.mutations`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `sync` | POST | `/api/v1/notes/notebooks/{notebookId}/mutations` | Sync client mutations |

### `client.notes.nodes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes` | Create a node |
| `delete` | DELETE | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}` | Delete a node |
| `get` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}` | Get a node |
| `getTree` | GET | `/api/v1/notes/notebooks/{notebookId}/tree` | List the tree of a notebook |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes` | List nodes |
| `listAll` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes` | List nodes (collect all pages) |
| `listChildren` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children` | List child nodes |
| `listChildrenAll` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children` | List child nodes (collect all pages) |
| `listChildrenIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children` | List child nodes (async iterator) |
| `listIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes` | List nodes (async iterator) |
| `listLinks` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links` | List the links of a page |
| `listLinksAll` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links` | List the links of a page (collect all pages) |
| `listLinksIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links` | List the links of a page (async iterator) |
| `listRecent` | GET | `/api/v1/notes/notebooks/{notebookId}/recent` | List recently changed pages |
| `markOpened` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/interactions/opened` | Mark node as opened |
| `markSeen` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/interactions/seen` | Mark node as seen |
| `move` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/move` | Move a node |
| `resolve` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/alias/{alias}` | Resolve page by alias |
| `search` | GET | `/api/v1/notes/notebooks/{notebookId}/search` | Search a notebook |
| `searchAll` | GET | `/api/v1/notes/notebooks/{notebookId}/search` | Search a notebook (collect all pages) |
| `searchIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/search` | Search a notebook (async iterator) |
| `update` | PATCH | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}` | Update a node |

### `client.notes.notebooks`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/notes/notebooks` | Create a notebook |
| `delete` | DELETE | `/api/v1/notes/notebooks/{notebookId}` | Delete a notebook |
| `export` | GET | `/api/v1/notes/notebooks/{notebookId}/export` | Export notes as a ZIP |
| `get` | GET | `/api/v1/notes/notebooks/{notebookId}` | Get notebook details |
| `list` | GET | `/api/v1/notes/notebooks` | List notebooks |
| `update` | PATCH | `/api/v1/notes/notebooks/{notebookId}` | Update notebook settings |

### `client.notes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `whoami` | GET | `/api/v1/notes/me` | Get current identity |

### `client.notes.reactions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `add` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions` | Add a reaction |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions` | List reactions |
| `remove` | DELETE | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions/{reaction}` | Remove a reaction |

### `client.notes.records`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records` | Create a database record |
| `delete` | DELETE | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}` | Delete a database record |
| `get` | GET | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}` | Get a database record |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records` | List database records |
| `listAll` | GET | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records` | List database records (collect all pages) |
| `listIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records` | List database records (async iterator) |
| `search` | GET | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/search` | Search database records |
| `update` | PATCH | `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}` | Update a database record |

### `client.notes.sockets`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `connect` | GET | `/api/v1/notes/sockets/{socketId}` | Open a WebSocket connection |
| `create` | POST | `/api/v1/notes/sockets` | Initialize a WebSocket session |

### `client.notes.trash`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/notes/notebooks/{notebookId}/trash/{nodeId}` | Delete a node in the trash for good |
| `empty` | POST | `/api/v1/notes/notebooks/{notebookId}/trash/empty` | Empty the trash |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/trash` | List the trash |
| `listAll` | GET | `/api/v1/notes/notebooks/{notebookId}/trash` | List the trash (collect all pages) |
| `listIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/trash` | List the trash (async iterator) |
| `restore` | POST | `/api/v1/notes/notebooks/{notebookId}/trash/{nodeId}/restore` | Restore a node from the trash |

### `client.notes.versions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions` | Create a document version snapshot |
| `delete` | DELETE | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}` | Delete a document version |
| `get` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}` | Get a specific document version |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions` | List document versions |
| `listAll` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions` | List document versions (collect all pages) |
| `listIterator` | GET | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions` | List document versions (async iterator) |
| `restore` | POST | `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}/restore` | Restore a document version |

### `client.notes.views`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `close` | DELETE | `/api/v1/notes/notebooks/{notebookId}/views/{viewId}` | Take a view away |
| `get` | GET | `/api/v1/notes/notebooks/{notebookId}/views/{viewId}` | Read one open view |
| `list` | GET | `/api/v1/notes/notebooks/{notebookId}/views` | List what is open in Notes |
| `report` | PUT | `/api/v1/notes/notebooks/{notebookId}/views/{viewId}` | Report what a tab shows |
| `show` | POST | `/api/v1/notes/notebooks/{notebookId}/views/{viewId}/show` | Open a page in a tab |
| `stream` | GET | `/api/v1/notes/notebooks/{notebookId}/views/events` | Follow the open views live |

## `notifications` (16 methods)

### `client.notifications.icons`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/notifications/icons/{iconId}` | Get notification icon |

### `client.notifications.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/notifications/health` | Service health check |
| `getMetrics` | GET | `/api/v1/notifications/metrics` | Prometheus-compatible metrics endpoint |

### `client.notifications`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `connect` | GET | `/api/v1/notifications/stream` | Real-time notification stream (WebSocket or SSE) |
| `dismiss` | POST | `/api/v1/notifications/dismiss` | Dismiss notifications |
| `list` | GET | `/api/v1/notifications/{display}` | Get notifications for specified display(s) |
| `listAll` | GET | `/api/v1/notifications/{display}` | Get notifications for specified display(s) (collect all pages) |
| `listIterator` | GET | `/api/v1/notifications/{display}` | Get notifications for specified display(s) (async iterator) |
| `restore` | DELETE | `/api/v1/notifications/dismiss` | Clear dismissed notifications |
| `send` | POST | `/api/v1/notifications/notify` | Trigger a new desktop notification |
| `stream` | GET | `/api/v1/notifications/stream` | Real-time notification stream (WebSocket or SSE) (Server-Sent Events) |

### `client.notifications.push`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getPublicKey` | GET | `/api/v1/notifications/push/vapid-public-key` | Get the push public key |
| `test` | POST | `/api/v1/notifications/push/test` | Send a test push |

### `client.notifications.push.subscriptions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/notifications/push/subscriptions` | Register a push subscription |
| `delete` | DELETE | `/api/v1/notifications/push/subscriptions/{id}` | Delete a push subscription |
| `list` | GET | `/api/v1/notifications/push/subscriptions` | List push subscriptions |

## `pipe` (6 methods)

### `client.pipe.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getCheatsheet` | GET | `/api/v1/pipe/help` | Get help text with curl examples |
| `getHealth` | GET | `/api/v1/pipe/health` | Service health check |
| `getMetrics` | GET | `/api/v1/pipe/metrics` | Service metrics (Prometheus) |

### `client.pipe`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getStatus` | GET | `/api/v1/pipe/{path}` | One snapshot of a pipe name (GET ?status): state, sender, receivers, bytes. Takes no receiver slot. |
| `receive` | GET | `/api/v1/pipe/{path}` | Receive data from a pipe |
| `send` | POST | `/api/v1/pipe/{path}` | Send data to a pipe |

## `proxyLogs` (5 methods)

### `client.proxyLogs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getStats` | GET | `/_logs/stats` | Get log statistics |
| `list` | GET | `/_logs` | Query centralized logs |
| `listAll` | GET | `/_logs` | Query centralized logs (collect all pages) |
| `listIterator` | GET | `/_logs` | Query centralized logs (async iterator) |
| `stream` | GET | `/_logs/stream` | Live-tail logs over Server-Sent Events |

## `run` (33 methods)

### `client.run.catalog`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/run/catalog` | List the starter apps |

### `client.run.jobs`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | POST | `/api/v1/run/jobs/{job_id}/cancel` | Cancel a search job |
| `get` | GET | `/api/v1/run/jobs/{job_id}` | Get job status |
| `list` | GET | `/api/v1/run/jobs` | List background jobs |
| `startSearch` | POST | `/api/v1/run/search/jobs` | Start an async search job |

### `client.run.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getCapabilities` | GET | `/api/v1/run/capabilities` | Resolve features of this service |
| `getConfig` | GET | `/api/v1/run/config` | Get full runtime configuration |
| `getHealth` | GET | `/api/v1/run/health` | Service health check |

### `client.run.profiles`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/run/profiles` | Create a new profile |
| `delete` | DELETE | `/api/v1/run/profiles/{profile}` | Delete a profile |
| `list` | GET | `/api/v1/run/profiles` | List all profiles |
| `update` | PATCH | `/api/v1/run/profiles/{profile}` | Update a profile |
| `use` | POST | `/api/v1/run/profiles/{profile}/select` | Select the active profile |

### `client.run.recipes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/run/recipes` | Create a saved recipe |
| `delete` | DELETE | `/api/v1/run/recipes/{name}` | Delete a saved recipe |
| `get` | GET | `/api/v1/run/recipes/{name}` | Get a saved recipe |
| `list` | GET | `/api/v1/run/recipes` | List saved launch recipes |
| `resolve` | POST | `/api/v1/run/recipes/{name}/run` | Resolve with a saved recipe |
| `search` | POST | `/api/v1/run/recipes/{name}/search` | Search using a saved recipe |
| `update` | PATCH | `/api/v1/run/recipes/{name}` | Update a saved recipe |

### `client.run`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `resolve` | POST | `/api/v1/run/resolve` | Resolve an application via JSON body |
| `resolveMany` | POST | `/api/v1/run/batch` | Execute a batch of search or run requests |
| `search` | POST | `/api/v1/run/search/paged` | Search for app candidates with cursor pagination |
| `searchAll` | POST | `/api/v1/run/search/paged` | Search for app candidates with cursor pagination (collect all pages) |
| `searchIterator` | POST | `/api/v1/run/search/paged` | Search for app candidates with cursor pagination (async iterator) |
| `test` | POST | `/api/v1/run/preflight` | Preflight a run request |

### `client.run.sources`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/run/sources` | Create a new package source |
| `delete` | DELETE | `/api/v1/run/sources/{source_id}` | Delete a package source |
| `getDiagnostics` | GET | `/api/v1/run/sources/{source_id}/diagnostics` | Get runtime diagnostics for a source |
| `list` | GET | `/api/v1/run/sources` | List all package sources |
| `sync` | POST | `/api/v1/run/sources/{source_id}/sync` | Sync a single source |
| `syncAll` | POST | `/api/v1/run/sources/sync` | Sync all sources |
| `update` | PATCH | `/api/v1/run/sources/{source_id}` | Update a package source |

## `sqlite` (42 methods)

### `client.sqlite.databases`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/sqlite/db/create` | Create new SQLite database |
| `delete` | DELETE | `/api/v1/sqlite/db` | Delete SQLite database |
| `list` | GET | `/api/v1/sqlite/db/list` | List databases in a directory |
| `runMaintenance` | POST | `/api/v1/sqlite/maintenance` | Run a database maintenance operation |

### `client.sqlite.history`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clear` | DELETE | `/api/v1/sqlite/history` | Clear query history |
| `delete` | DELETE | `/api/v1/sqlite/history/{index}` | Delete history entry |
| `getStats` | GET | `/api/v1/sqlite/history/stats` | Get history statistics |
| `list` | GET | `/api/v1/sqlite/history` | Get query history |
| `listAll` | GET | `/api/v1/sqlite/history` | Get query history (collect all pages) |
| `listIterator` | GET | `/api/v1/sqlite/history` | Get query history (async iterator) |

### `client.sqlite.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getCacheStats` | GET | `/api/v1/sqlite/health/cache` | Cache health snapshot |
| `getHealth` | GET | `/api/v1/sqlite/health` | Health check |

### `client.sqlite.kv`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `clearTtl` | POST | `/api/v1/sqlite/kv/{key}/persist` | Remove a key's TTL |
| `decrement` | POST | `/api/v1/sqlite/kv/{key}/decr` | Atomic decrement |
| `delete` | DELETE | `/api/v1/sqlite/kv/{key}` | Delete key |
| `deleteMany` | POST | `/api/v1/sqlite/kv/batch/delete` | Batch delete multiple keys |
| `exists` | HEAD | `/api/v1/sqlite/kv/{key}` | Check if key exists |
| `get` | GET | `/api/v1/sqlite/kv/{key}` | Get value by key |
| `getEntry` | GET | `/api/v1/sqlite/kv/{key}/entry` | Get a key's entry |
| `getMany` | POST | `/api/v1/sqlite/kv/batch/get` | Batch get multiple keys |
| `getSnapshot` | GET | `/api/v1/sqlite/kv/{key}/snapshot` | Get key snapshot at operation |
| `increment` | POST | `/api/v1/sqlite/kv/{key}/incr` | Atomic increment |
| `list` | GET | `/api/v1/sqlite/kv` | List keys |
| `listAll` | GET | `/api/v1/sqlite/kv` | List keys (collect all pages) |
| `listChanges` | GET | `/api/v1/sqlite/changes` | List the changes of a KV table |
| `listChangesAll` | GET | `/api/v1/sqlite/changes` | List the changes of a KV table (collect all pages) |
| `listChangesIterator` | GET | `/api/v1/sqlite/changes` | List the changes of a KV table (async iterator) |
| `listHistory` | GET | `/api/v1/sqlite/kv/{key}/history` | Get key operation history |
| `listIterator` | GET | `/api/v1/sqlite/kv` | List keys (async iterator) |
| `rollback` | POST | `/api/v1/sqlite/kv/{key}/rollback` | Rollback key operations |
| `set` | PUT | `/api/v1/sqlite/kv/{key}` | Set value for key |
| `setMany` | POST | `/api/v1/sqlite/kv/batch/set` | Batch set multiple keys |
| `setTtl` | POST | `/api/v1/sqlite/kv/{key}/expire` | Set a key's TTL |
| `streamChanges` | GET | `/api/v1/sqlite/changes/stream` | Stream the changes of a KV table |

### `client.sqlite.kv.arrays`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `pop` | POST | `/api/v1/sqlite/kv/{key}/pop` | Remove from array end |
| `push` | POST | `/api/v1/sqlite/kv/{key}/push` | Append to array |
| `remove` | POST | `/api/v1/sqlite/kv/{key}/remove` | Remove array element |

### `client.sqlite.kv.table`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `compareSnapshots` | GET | `/api/v1/sqlite/kv/diff` | Compare table snapshots |
| `getSnapshot` | GET | `/api/v1/sqlite/kv/snapshot` | Get table snapshot at timestamp |
| `rollback` | POST | `/api/v1/sqlite/kv/rollback` | Rollback entire table |

### `client.sqlite.sql`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `queryReadOnly` | GET | `/api/v1/sqlite/query` | Execute shareable SQL query |
| `runTransaction` | POST | `/api/v1/sqlite/db` | Execute SQL transaction |

## `terminal` (41 methods)

### `client.terminal.commands`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `cancel` | POST | `/api/v1/terminal/execute/{command_id}/abort` | Abort a running command |
| `get` | GET | `/api/v1/terminal/result/{command_id}` | Get command result |
| `list` | GET | `/api/v1/terminal/history/{terminal_id}` | Get terminal command history |
| `run` | POST | `/api/v1/terminal/execute` | Execute command in terminal session |

### `client.terminal.drops`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/terminal/drop-begin` | Begin a drag-and-drop staging transaction |
| `finalize` | POST | `/api/v1/terminal/drop-commit` | Finalize a drop and inject the OSC frame |
| `send` | POST | `/api/v1/terminal/drop` | One-shot drop (begin + stage + commit) |
| `writeChunk` | POST | `/api/v1/terminal/upload` | Upload a raw file slice into a drop |

### `client.terminal.keys`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/terminal/keys` | List supported key names for /press endpoint |

### `client.terminal.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getAutomationStats` | GET | `/api/v1/terminal/automation/metrics` | Get terminal automation metrics |
| `getCapabilities` | GET | `/api/v1/terminal/capabilities` | Get the terminal service's features |
| `getHealth` | GET | `/api/v1/terminal/health` | Service health check |

### `client.terminal.processes`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/system/processes/{pid}` | Get process details by PID |
| `list` | GET | `/api/v1/system/processes` | List all system processes |
| `pause` | POST | `/api/v1/system/processes/freeze` | Freeze (SIGSTOP) a process or process tree |
| `resume` | POST | `/api/v1/system/processes/unfreeze` | Unfreeze (SIGCONT) a process or process tree |
| `signal` | POST | `/api/v1/system/process/signal` | Send signal to process(es) |

### `client.terminal.sessions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `captureScreenshot` | GET | `/api/v1/terminal/screenshot` | Capture terminal screenshot |
| `connect` | GET | `/api/v1/terminal/ws` | WebSocket terminal connection |
| `create` | POST | `/api/v1/terminal/create` | Create a terminal session |
| `delete` | DELETE | `/api/v1/terminal/{terminal_id}` | Delete a terminal session |
| `getAutomationStatus` | GET | `/api/v1/terminal/{terminal_id}/automation` | Get per-session automation state |
| `getSnapshot` | GET | `/api/v1/terminal/snapshot` | Get rendered terminal snapshot |
| `list` | GET | `/api/v1/terminal/sessions` | List all terminal sessions |
| `paste` | POST | `/api/v1/terminal/paste` | Paste text into terminal |
| `pressKeys` | POST | `/api/v1/terminal/press` | Send named key presses to terminal |
| `read` | GET | `/api/v1/terminal/raw` | Get raw terminal output |
| `reportDiagnostics` | POST | `/api/v1/terminal/state` | Client render/connection diagnostics beacon |
| `search` | GET | `/api/v1/terminal/find` | Search terminal screen with regex |
| `sendMouseEvents` | POST | `/api/v1/terminal/mouse` | Send cell-based mouse events to terminal |
| `wait` | POST | `/api/v1/terminal/wait` | Wait for terminal condition |
| `write` | POST | `/api/v1/terminal/write` | Write input to terminal |

### `client.terminal.system`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getStats` | GET | `/api/v1/system/resources` | Get system resources and statistics |
| `listDaemonPrograms` | GET | `/api/v1/system/daemon` | Get daemon programs configuration |
| `listDisplays` | GET | `/api/v1/system/displays` | Get display information |
| `listPorts` | GET | `/api/v1/system/ports` | List all listening network ports |
| `reboot` | POST | `/api/v1/system/reboot` | Reboot the system |
| `shutdown` | POST | `/api/v1/system/shutdown` | Shutdown the system |
| `stopDisplay` | POST | `/api/v1/system/displays/{display}/stop` | Stop a display |

### `client.terminal.workloads`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/terminal/workloads` | List tracked workloads |
| `signal` | POST | `/api/v1/terminal/workloads/{command_id}/signal` | Signal a tracked workload |

## `tunnel` (6 methods)

### `client.tunnel.bindings`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/tunnel/bindings` | List active bindings across all sessions |

### `client.tunnel.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/tunnel/health` | Kit health |
| `getMetrics` | GET | `/api/v1/tunnel/metrics` | Prometheus metrics |

### `client.tunnel.sessions`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `close` | DELETE | `/api/v1/tunnel/sessions/{session_id}` | Terminate an active tunnel session |
| `list` | GET | `/api/v1/tunnel/sessions` | List active tunnel sessions |

### `client.tunnel`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/tunnel/tunnels` | List all active tunnels (combined sessions + bindings) |

## `vm` (54 methods)

### `client.vm.console`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `read` | GET | `/api/v1/vm/vms/{name}/console` | Read a VM's serial console |
| `write` | POST | `/api/v1/vm/vms/{name}/console` | Write to a VM's serial console |

### `client.vm.events`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `stream` | GET | `/api/v1/vm/vms/{name}/events` | Stream one VM's events |
| `streamAll` | GET | `/api/v1/vm/events` | Stream every VM's events |

### `client.vm.guestAgent`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `get` | GET | `/api/v1/vm/vms/{name}/agent` | Check the guest agent |
| `getInventory` | GET | `/api/v1/vm/vms/{name}/agent/inventory` | Get the guest's inventory |

### `client.vm.imports`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/vm/imports/{sha256}` | Begin or resume a snapshot artifact upload |
| `delete` | DELETE | `/api/v1/vm/imports/{sha256}` | Delete a snapshot artifact |
| `finalize` | POST | `/api/v1/vm/imports/{sha256}/finalize` | Verify and publish a snapshot artifact |
| `get` | GET | `/api/v1/vm/imports/{sha256}` | Get a snapshot artifact |
| `list` | GET | `/api/v1/vm/imports` | List snapshot artifacts |
| `uploadPart` | PUT | `/api/v1/vm/imports/{sha256}/parts/{part}` | Upload one part of a snapshot artifact |

### `client.vm.isos`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/vm/isos/{sha256}` | Begin or resume an installer image upload |
| `delete` | DELETE | `/api/v1/vm/isos/{sha256}` | Delete an installer image |
| `finalize` | POST | `/api/v1/vm/isos/{sha256}/finalize` | Verify and publish an installer image |
| `get` | GET | `/api/v1/vm/isos/{sha256}` | Get an installer image |
| `list` | GET | `/api/v1/vm/isos` | List installer images |
| `uploadPart` | PUT | `/api/v1/vm/isos/{sha256}/parts/{part}` | Upload one part of an installer image |

### `client.vm.isos.downloads`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `delete` | DELETE | `/api/v1/vm/isos/downloads/{id}` | Cancel or remove an image download |
| `get` | GET | `/api/v1/vm/isos/downloads/{id}` | Get an image download |
| `list` | GET | `/api/v1/vm/isos/downloads` | List image downloads |
| `start` | POST | `/api/v1/vm/isos/downloads` | Download an installer image from a URL |

### `client.vm.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getCapabilities` | GET | `/api/v1/vm/capabilities` | Get host capabilities |
| `getHealth` | GET | `/api/v1/vm/health` | Check service health |
| `getMetrics` | GET | `/api/v1/vm/metrics` | Get Prometheus metrics |

### `client.vm.osinfo`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/vm/osinfo` | List installable operating systems |

### `client.vm.snapshots`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/vm/vms/{name}/snapshots` | Create a snapshot |
| `delete` | DELETE | `/api/v1/vm/vms/{name}/snapshots/{label}` | Delete a snapshot |
| `list` | GET | `/api/v1/vm/vms/{name}/snapshots` | List snapshots |
| `restore` | POST | `/api/v1/vm/vms/{name}/snapshots/{label}/restore` | Restore a snapshot |

### `client.vm.snapshots.export`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/vm/vms/{name}/snapshots/{label}/export` | Export a snapshot |
| `delete` | DELETE | `/api/v1/vm/vms/{name}/snapshots/{label}/export` | Release a snapshot export |
| `getPart` | GET | `/api/v1/vm/vms/{name}/snapshots/{label}/export/parts/{part}` | Download one part of a snapshot export |

### `client.vm.templates`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `list` | GET | `/api/v1/vm/templates` | List VM templates |

### `client.vm.unidentifiedRuns`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `forceMarkDead` | POST | `/api/v1/vm/unidentified-runs/{run}/force-mark-dead` | Mark an unidentified run as dead |
| `list` | GET | `/api/v1/vm/unidentified-runs` | List runs that hold memory under no VM name |

### `client.vm.vms`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `changeCdrom` | PUT | `/api/v1/vm/vms/{name}/cdroms/{slot}` | Change the disc in a running VM's CD-ROM slot |
| `create` | POST | `/api/v1/vm/vms` | Create a VM |
| `delete` | DELETE | `/api/v1/vm/vms/{name}` | Delete a VM |
| `ejectCdrom` | DELETE | `/api/v1/vm/vms/{name}/cdroms/{slot}` | Eject the disc from a running VM's CD-ROM slot |
| `forceAdopt` | POST | `/api/v1/vm/vms/{name}/force-adopt` | Adopt an orphaned VM's run |
| `forceMarkDead` | POST | `/api/v1/vm/vms/{name}/force-mark-dead` | Mark an orphaned VM's run as dead |
| `forceStop` | POST | `/api/v1/vm/vms/{name}/force-stop` | Force a VM to stop |
| `get` | GET | `/api/v1/vm/vms/{name}` | Get a VM's state and create progress |
| `getDisplay` | GET | `/api/v1/vm/vms/{name}/display` | Get the address of a VM's screen as `{name, display, url}`. Always asks for the JSON form: the route's default answer is a 302 redirect to the display page, which this method never returns. `url` is absent when the request did not arrive through the computer's `vm` URL, and for display 0. |
| `getLogs` | GET | `/api/v1/vm/vms/{name}/log` | Read the end of a VM's log |
| `list` | GET | `/api/v1/vm/vms` | List VMs |
| `pause` | POST | `/api/v1/vm/vms/{name}/pause` | Pause a VM |
| `pressKeys` | POST | `/api/v1/vm/vms/{name}/keys` | Press keys in a running VM |
| `reset` | POST | `/api/v1/vm/vms/{name}/reset` | Reset a running VM |
| `resume` | POST | `/api/v1/vm/vms/{name}/resume` | Resume a paused VM |
| `start` | POST | `/api/v1/vm/vms/{name}/start` | Start a VM |
| `stop` | POST | `/api/v1/vm/vms/{name}/stop` | Stop a VM gracefully |
| `update` | PATCH | `/api/v1/vm/vms/{name}` | Reconfigure a stopped VM |

## `watch` (13 methods)

### `client.watch.events`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `connect` | GET | `/api/v1/watch/watchers/{id}/events/ws` | Stream a watcher's events over WebSocket |
| `list` | GET | `/api/v1/watch/watchers/{id}/events` | List a watcher's past events |
| `listAll` | GET | `/api/v1/watch/watchers/{id}/events` | List a watcher's past events (collect all pages) |
| `listIterator` | GET | `/api/v1/watch/watchers/{id}/events` | List a watcher's past events (async iterator) |
| `stream` | GET | `/api/v1/watch/watchers/{id}/events/sse` | Stream a watcher's events over SSE |

### `client.watch.kit`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `getHealth` | GET | `/api/v1/watch/health` | Check service health |

### `client.watch.watchers`

| Method | HTTP | Path | Summary |
|--------|------|------|---------|
| `create` | POST | `/api/v1/watch/watchers` | Create a file watcher |
| `delete` | DELETE | `/api/v1/watch/watchers/{id}` | Delete a watcher |
| `get` | GET | `/api/v1/watch/watchers/{id}` | Get a watcher |
| `list` | GET | `/api/v1/watch/watchers` | List watchers |
| `listAll` | GET | `/api/v1/watch/watchers` | List watchers (collect all pages) |
| `listIterator` | GET | `/api/v1/watch/watchers` | List watchers (async iterator) |
| `update` | PATCH | `/api/v1/watch/watchers/{id}` | Change a watcher's paths or options |

## Hand-written client helpers

These methods live on `HoodyClient` directly (not under a namespace).
They exist because they wrap auth flows, build kit URLs, or expose
static catalog data that has no OpenAPI operation.

| Method | Kind | Summary |
|--------|------|---------|
| `HoodyClient.login(baseURL, credentials)` | static | Login helper: logs in with credentials and returns an authenticated HoodyClient. An account with 2FA rejects with `TwoFactorRequiredError`: `await error.complete(code)` finishes the login (the underlying call is `client.api.auth.twoFactor.verify()`). |
| `HoodyClient.listKits(options?)` | static | Static catalog of all Hoody kit services (terminal, files, code, …) with metadata. |
| `HoodyClient.listDesktopEnvironments()` | static | List of known desktop environment identifiers acceptable to getDesktopUrl(). |
| `client.listKits(options?)` | instance | Instance form of HoodyClient.listKits — convenience accessor. |
| `client.listDesktopEnvironments()` | instance | Instance form of HoodyClient.listDesktopEnvironments. |
| `client.getDesktopUrl(computer, options?)` | instance | Build a desktop-{N} URL for a computer; the public alias 302s to display once X is ready. |
| `client.withComputer(computerOrId, options?)` | instance | Scope a client to a specific computer (applies templateVars + kit routing). |
| `client.withRealm(realmId?)` | instance | Scope a client to a specific realm subdomain. |


---

*Auto-generated by `generate-reference.ts`. Do not edit manually.*
