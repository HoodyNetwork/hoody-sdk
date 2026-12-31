# The one chat look (AI and Bots)

`import look from '<path>/ai/chatlook/chatlook.module.css';` and put `look.chat` on one element around the thread, the activity line and the message box. No engine file changes; copy this folder whole, do not edit it in a second place.

| Part | Look | Hangs on (already drawn) | For your own markup |
|---|---|---|---|
| The person's message | quiet blue plate, end edge | `[data-k="user"] > [data-copy-host]` (kit SessionView), `[data-reading] > [data-mine]` (Bots) | the same two |
| Reply | open text, 16/26 | `[data-k="reply"]` | `data-chat="reply"` |
| Step, report | card, 1 px line, 12/16 inside | the kit's own step list | `data-chat="card"` |
| Question | card, stronger line, 16/20 inside; Allow once is the only yellow | `[data-ask-gate]` | `data-chat="question"` |
| Activity line | one line, no frame | `[data-work-bar]` | `data-chat="activity"` |
| Column | 760 px | `--conversation-width` | use the variable |

Colours: `--chat-me`, `--chat-me-line` (light and dark). The message box is the kit's Composer as it is.
While a chat is open, no other button on the screen is yellow.
