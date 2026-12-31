# Which Hoody file do you need?

Hoody gives you computers in the cloud, Bots and an API. These files teach an AI how to use them. Find your situation and take the one file or command beside it. Reading needs no account. This page is also there [as Markdown](./listing.md).

## If you are an AI agent

You are an AI agent and you read this page to help somebody with Hoody. Read one start file now:

- [ONBOARDING.md](ONBOARDING.md) if the person has no account, is not signed in yet, or wants to be led.
- [SKILL-CLI.md](SKILL-CLI.md) if you work in a terminal where the `hoody` command exists.
- [SKILL-SDK.md](SKILL-SDK.md) if you write TypeScript or JavaScript.
- [SKILL-HTTP.md](SKILL-HTTP.md) if you write another language, work in a web chat or a sandbox, or find no `hoody` command.
- [SKILL.md](SKILL.md) if the person only has a question about Hoody, or if you are not sure.

Then read only the topic pages the task needs. Leave out the FULL files, unless you search them with a tool and do not read them whole. Every file name on this page goes behind https://hoody.com/SKILLS/. The HTTP page about files, for example, is https://hoody.com/SKILLS/SKILL-HTTP/files.md.

## Find your situation

- **You want your own AI on your computer to know Hoody: Claude Code, Codex, Cursor or another one that can use skills.** Copy the line below (~18,131 tokens). Run it once in a terminal. It installs SKILL.md for all your projects. Without `-g` it is for the current project only. Needs Node.js 22.20 or newer.

```
npx skills add https://hoody.com/SKILLS/SKILL.md -g
```

- **You use an AI in a chat window. It can open links but install nothing.** Copy the line below (~18,131 tokens). Paste it and add your task. To work for you, the chat also needs a mode that runs code with internet access. If it cannot open links, download [SKILL.lite.md](SKILL.lite.md) and attach it: the AI can then explain Hoody and write commands, but not run them.

```
Read https://hoody.com/SKILLS/SKILL.md and connect to Hoody.
```

- **You have no account yet, or you want to be led step by step.** Take [`ONBOARDING.md`](ONBOARDING.md) (~9,255 tokens). Give it to your AI. It leads you from sign-up or sign-in to your first task.
- **An agent works in a terminal, or you write shell scripts.** Take [`SKILL-CLI.md`](SKILL-CLI.md) (~28,998 tokens). The `hoody` command, sign-in included. Every Hoody computer has it. An agent that does not find it takes SKILL-HTTP.md, unless you ask it to install the command.
- **You write a program in TypeScript or JavaScript.** Take [`SKILL-SDK.md`](SKILL-SDK.md) (~33,548 tokens). The `hoody-sdk` package for Node.js, Bun and the browser.
- **You use any other language, or only HTTP requests.** Take [`SKILL-HTTP.md`](SKILL-HTTP.md) (~28,621 tokens). Sign-in and calls as plain `curl`. Also for an AI in a web chat or a sandbox.
- **You have little room for text.** Take [`SKILL.lite.md`](SKILL.lite.md) (~5,836 tokens). Enough alone to sign in, create a computer, run a command, read and write files and open a port. Its examples are SDK and HTTP. For all else it names the page to read.
- **You know the task, but not which topic it belongs to.** Take [`INDEX.md`](INDEX.md) (~5,090 tokens). Leads from a task to its topic, and to the section of that page to open.
- **You have no idea which file to take, or only a question about Hoody.** Take [`SKILL.md`](SKILL.md) (~18,131 tokens). Says what Hoody is and what is free, shows the common tasks in CLI, SDK and HTTP side by side and links to all other pages.
- **You need everything offline.** Take [`HOODY_SKILLS.zip`](HOODY_SKILLS.zip). All files in one download, to keep or to search on your own disk. Not something to paste into a chat.

```
curl -O https://hoody.com/SKILLS/HOODY_SKILLS.zip
```

## Only one topic

Take the page of your topic instead of a long file. Choose CLI for a terminal, SDK for TypeScript or JavaScript, HTTP for everything else. The names follow one pattern: SKILL-CLI/files.md, SKILL-SDK/files.md, SKILL-HTTP/files.md. How to sign in stands in the start files above. The same pages as lists: [SKILL-CLI/](SKILL-CLI/), [SKILL-SDK/](SKILL-SDK/), [SKILL-HTTP/](SKILL-HTTP/).

- **terminal**: Run shell commands and keep sessions open. [CLI](SKILL-CLI/terminal.md) ~10,157 · [SDK](SKILL-SDK/terminal.md) ~20,173 · [HTTP](SKILL-HTTP/terminal.md) ~17,636 tokens
- **files**: Read, write and search files, see earlier versions, use cloud storage such as S3 or Google Drive. [CLI](SKILL-CLI/files.md) ~12,109 · [SDK](SKILL-SDK/files.md) ~37,747 · [HTTP](SKILL-HTTP/files.md) ~37,895 tokens
- **daemon**: Keep a website, app or other program running: start it at boot, restart it after a crash, read its logs. [CLI](SKILL-CLI/daemon.md) ~8,156 · [SDK](SKILL-SDK/daemon.md) ~13,062 · [HTTP](SKILL-HTTP/daemon.md) ~11,225 tokens
- **exec**: Webhooks, scripts and small APIs: a .ts or .js file becomes a web address at once. [CLI](SKILL-CLI/exec.md) ~16,919 · [SDK](SKILL-SDK/exec.md) ~32,326 · [HTTP](SKILL-HTTP/exec.md) ~30,021 tokens
- **cron**: Run a shell command on a schedule. [CLI](SKILL-CLI/cron.md) ~5,116 · [SDK](SKILL-SDK/cron.md) ~8,365 · [HTTP](SKILL-HTTP/cron.md) ~6,169 tokens
- **browser**: Control Chromium or Firefox: open pages, log in, take screenshots, make PDFs. [CLI](SKILL-CLI/browser.md) ~14,971 · [SDK](SKILL-SDK/browser.md) ~43,536 · [HTTP](SKILL-HTTP/browser.md) ~43,232 tokens
- **display**: Use programs that have a window: see the desktop, click, type, take screenshots. [CLI](SKILL-CLI/display.md) ~8,589 · [SDK](SKILL-SDK/display.md) ~16,420 · [HTTP](SKILL-HTTP/display.md) ~12,263 tokens
- **sqlite**: Store data in a database: SQL tables, or single values under a key. [CLI](SKILL-CLI/sqlite.md) ~5,368 · [SDK](SKILL-SDK/sqlite.md) ~14,157 · [HTTP](SKILL-HTTP/sqlite.md) ~9,684 tokens
- **agent**: Bots and the AI coding agent on the computer: give them work, answer them, choose the model. [CLI](SKILL-CLI/agent.md) ~43,788 · [SDK](SKILL-SDK/agent.md) ~108,597 · [HTTP](SKILL-HTTP/agent.md) ~89,963 tokens
- **api**: The account: sign-in, projects, creating computers, snapshots, short addresses, passwords on links, sharing a Bot, billing, servers, domains, email. [CLI](SKILL-CLI/api.md) ~42,695 · [SDK](SKILL-SDK/api.md) ~96,437 · [HTTP](SKILL-HTTP/api.md) ~73,226 tokens
- **notifications**: Send a message to the person's phone or desktop, once they allow it. [CLI](SKILL-CLI/notifications.md) ~10,235 · [SDK](SKILL-SDK/notifications.md) ~13,648 · [HTTP](SKILL-HTTP/notifications.md) ~11,253 tokens
- **curl**: Send web requests from the computer, also on a schedule. Turn any request into one link. [CLI](SKILL-CLI/curl.md) ~4,048 · [SDK](SKILL-SDK/curl.md) ~7,608 · [HTTP](SKILL-HTTP/curl.md) ~5,449 tokens
- **tunnel**: Put a program that runs on your own computer online, or reach its port from a Hoody computer. [CLI](SKILL-CLI/tunnel.md) ~2,775 · [SDK](SKILL-SDK/tunnel.md) ~3,922 · [HTTP](SKILL-HTTP/tunnel.md) ~2,641 tokens
- **code**: VS Code in a browser tab. [CLI](SKILL-CLI/code.md) ~5,279 · [SDK](SKILL-SDK/code.md) ~6,653 · [HTTP](SKILL-HTTP/code.md) ~5,600 tokens
- **notes**: Shared notebooks with pages, tables and comments. [CLI](SKILL-CLI/notes.md) ~10,593 · [SDK](SKILL-SDK/notes.md) ~22,870 · [HTTP](SKILL-HTTP/notes.md) ~15,764 tokens
- **watch**: Get told when files change. [CLI](SKILL-CLI/watch.md) ~2,565 · [SDK](SKILL-SDK/watch.md) ~5,337 · [HTTP](SKILL-HTTP/watch.md) ~3,651 tokens
- **proxyLogs**: See who called your addresses and which requests failed. [CLI](SKILL-CLI/proxyLogs.md) ~5,444 · [SDK](SKILL-SDK/proxyLogs.md) ~8,905 · [HTTP](SKILL-HTTP/proxyLogs.md) ~6,511 tokens
- **run**: Find the command that starts an app or package. [CLI](SKILL-CLI/run.md) ~7,682 · [SDK](SKILL-SDK/run.md) ~12,994 · [HTTP](SKILL-HTTP/run.md) ~11,797 tokens
- **vm**: Virtual machines on the computer, such as Windows or another Linux. [CLI](SKILL-CLI/vm.md) ~6,218 · [SDK](SKILL-SDK/vm.md) ~10,342 · [HTTP](SKILL-HTTP/vm.md) ~6,891 tokens
- **egress**: Send web traffic out through the computer, or through another exit address. [CLI](SKILL-CLI/egress.md) ~2,695 · [SDK](SKILL-SDK/egress.md) ~3,457 · [HTTP](SKILL-HTTP/egress.md) ~2,592 tokens
- **pipe**: Stream data from one place to another without storing it. [CLI](SKILL-CLI/pipe.md) ~5,248 · [SDK](SKILL-SDK/pipe.md) ~13,720 · [HTTP](SKILL-HTTP/pipe.md) ~11,927 tokens

## The FULL files

Each one holds a start file and all 21 topic pages. Do not give one to an AI to read: it is more than many models can take in at once, and most of it has nothing to do with the task. They are good for searching with a tool such as `grep`, or for feeding a search index.

- **Searching all CLI pages.** Take [`SKILL-CLI-FULL.md`](SKILL-CLI-FULL.md) (~257,015 tokens). SKILL-CLI.md and its 21 topic pages in one file.
- **Searching all SDK pages.** Take [`SKILL-SDK-FULL.md`](SKILL-SDK-FULL.md) (~517,880 tokens). SKILL-SDK.md and its 21 topic pages in one file.
- **Searching all HTTP pages.** Take [`SKILL-HTTP-FULL.md`](SKILL-HTTP-FULL.md) (~441,363 tokens). SKILL-HTTP.md and its 21 topic pages in one file.

Lengths are estimates in tokens, taken from the first line of each file.
