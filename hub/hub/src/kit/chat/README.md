# src/kit/chat: the one chat library

A Bot and an agent are drawn by the same parts from one shape, `Chat` (shape.ts). What differs is data.

- `shape.ts`: `Chat`, `ChatCan`, `TalkItem`, `has` / `may` / `whyNot`.
- `agent.ts`: `agentChat({ source, snapshot, who, model, why, page, do ... })`. Reads kit/agent's `ConversationSource`; abilities come from its `can`.
- `bot.ts`: `botChat({ rows, tail, tasks, asks, words, can, doing, do ... })`. Takes the Bots page's `LogRow`, `Delegate`, `GateEntry` as they are; the page passes its words as functions. `botCan({ no, without, page })`.

Rules
1. A part never asks `kind` what to offer, it asks `can`. Missing: not drawn. `ok: false`: drawn, not pressable, with `why`.
2. No part reads, sends or decides. It calls `chat.do.*`. Guards of approvals and sends stay where they are (kit/agent, ask/, pages/bots).
3. The page passes abilities the source cannot know (folder, changes, branch, files, schedule, share, pause) in `page`.
4. A part of a chat stands here once; no page keeps a second copy.

Parts

- `Talk.tsx`, `TaskRow.tsx`: messages, steps, answer, code, table, result, working line and the place of a request. `<Talk chat size ...>`: for an agent also `source` (its live source; requests are answered through it), for a Bot also `gate` (the Bots page's own guarded card). The column itself is `kit/agent/SessionView.tsx`; what a host may put into it is `kit/agent/talkParts.ts`. Not yet: files a Bot handed over (`made`) and the length of a spoken message (`spoken`) are in the shape but not drawn.
  Without `size` it follows its own width. `atBox`: a MessageBox stands right under it; a request and the working line then stand on the box's upper edge.
- `MessageBox.tsx`: kit/agent `Composer` in its `deck` form, all its props stay (files, "/", "@", queue, Talk, hold). Added slots: `model`, `think`, `permissions(quiet)`, `folder`, `more`. Its own width decides: from 640 px one row, below it the words over the controls; under 420 px Claude's short model name. Model and thinking stand side by side at every width. A narrow box does not draw `folder`: ChatHead names it. It needs no `Chat` (pages/ai/new uses it before there is one). `model` is ModelControl's props or a ready element (ask/panel ModelBox); `limit` is the agent's own reading, drawn as the ring; `shortPlaceholder` is the hint while words and controls share the row.
- `PlainBox.tsx`: the same box with words, one control in front (`lead`) and Send alone, for a page that stands on it at once (Home); `flush` in a card. It does not load the Composer; a change to the look of the deck's own row goes into both.
- `ModelControl.tsx`: MessageBox's `model`. `pick` opens kit/pick ModelPick in place, `onOpen` the page's own window. `left` (percent of the limit) is the ring, `resets` its time once nothing is left.
- `ChatHead.tsx`: from 840 px of its own width one row (face, name, state with its reason, folder, computer); below it the 56 px head of `kit/agent/slim/SlimHead.tsx` with the card behind the title. Props: `onChats` + `waiting` (back), `onPanel(part)`, `doors`, `onModel`, `card`, `main` (Fix, Stop), `about` (a Bot's job, wide only), `menu`, `end` (Open in full, Close; with it no panel button). A host that draws the talk itself passes a `HeadChat` (a few fields of `Chat`) and its own `size`. Jumps: `place.computerHref`, `who.startedBy` or `owner`. Title 24 px, 82 px from the top, like PageLead. In use: pages/bots/one/AgentTalk (agent, panel, phone), pages/bots/one/BotHead (Bot), pages/ai/parts/Main (while a chat opens). `kit/agent/slim/SlimHead` alone only where there is no chat yet (the panel's "New chat" and "Opening").
- State and reason of an agent: `agentState`, `failedWhy` (agent.ts), the same reading as StateNote's (`stopped.pure.ts`), so head and note never disagree.
- Approval: `kit/agent/GateCard.tsx` with one row and "More". "Applies to this call only." is the hover of Allow once. With `atBox` its frame is the dock's.
- The person's own message is light blue in `SessionView.module.css`; a host sets no colour of its own.
- `Outline.tsx`, `outline.pure.ts`: the person's own requests, from three on, with "Full" and "Results". Off until the host passes `outline` to Talk or SessionView. From 1040 px of the talk's width a column in the free margin; below it the chat's menu opens it: `outlineHides()` says whether to offer it, `window.dispatchEvent(new Event(OUTLINE_SHOW))` opens it.
- Result card: `kit/agent/ResultRow.tsx`, with "n more" and the way into Files.
- `StateNote.tsx`: why a chat stands still, right above the message box (failed, limit, free, off, starting, unreachable, paused), one main button at most. `EmptyChat.tsx`: nothing said yet, up to three starts that fill the box. `stopped.pure.ts`: the failed turn an agent's chat ends on. All three are used by AgentTalk.
- `side/` (SidePanel): used by AgentTalk.
  `side/SidePanel.tsx` + `side/useSidePanel.ts`: `useSidePanel({ chat, room, open, onOpen, asked })` holds the tab, width and following; `<SidePanel chat side host about onRemark>` draws it. Tabs show only where `can` and `host` allow. Panel from 360 px, the talk keeps 440 px, under 840 px of room the panel takes the talk's place. A changed file or a new address comes forward by itself, a command only marks its tab, a tab the person pressed stays until the next run. The computer comes in through `host` (pages/ai/beside/sideHost.tsx); the kit imports no page.
- Queue (in MessageBox): while a turn runs the box offers `later` ("Queue", Alt+Enter) and Send with its word (`sendWord`, "Send now"). A queued message is a strip on the box's upper edge (a note with `mark`) with "Don't send". Under 420 px Send is its arrow alone, and permissions, `more` and the ring make room for "Queue"; under 380 px the model is its mark there, under 340 px always. The box never folds to one row on a phone: model and thinking need the second row.
- Step lists open by themselves with the last five steps: `stepsOpen` in `kit/agent/talkParts.ts` (TalkPartsContext).

- `Face.tsx`: the face of a Bot or an agent, 20 and 32 px, with rest, working, needs, failed and `off`.
- `Lamp.tsx`: the one sign for a state in the whole Hub, also alone in rows and, with `count`, in the strip.
