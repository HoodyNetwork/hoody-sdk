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

- **You want your own AI on your computer to know Hoody: Claude Code, Codex, Cursor or another one that can use skills.** Copy the line below (~19,136 tokens). Run it once in a terminal. It installs SKILL.md for all your projects. Without `-g` it is for the current project only. Needs Node.js 22.20 or newer.

```
npx skills add https://hoody.com/SKILLS/SKILL.md -g
```

- **You use an AI in a chat window. It can open links but install nothing.** Copy the line below (~19,136 tokens). Paste it and add your task. To work for you, the chat also needs a mode that runs code with internet access. If it cannot open links, download [SKILL.lite.md](SKILL.lite.md) and attach it: the AI can then explain Hoody and write commands, but not run them.

```
Read https://hoody.com/SKILLS/SKILL.md and connect to Hoody.
```

- **You have no account yet, or you want to be led step by step.** Take [`ONBOARDING.md`](ONBOARDING.md) (~9,682 tokens). Give it to your AI. It leads you from sign-up or sign-in to your first task.
- **An agent works in a terminal, or you write shell scripts.** Take [`SKILL-CLI.md`](SKILL-CLI.md) (~30,542 tokens). The `hoody` command, sign-in included. Every Hoody computer has it. An agent that does not find it takes SKILL-HTTP.md, unless you ask it to install the command.
- **You write a program in TypeScript or JavaScript.** Take [`SKILL-SDK.md`](SKILL-SDK.md) (~35,622 tokens). The `hoody-sdk` package for Node.js, Bun and the browser.
- **You use any other language, or only HTTP requests.** Take [`SKILL-HTTP.md`](SKILL-HTTP.md) (~30,628 tokens). Sign-in and calls as plain `curl`. Also for an AI in a web chat or a sandbox.
- **You have little room for text.** Take [`SKILL.lite.md`](SKILL.lite.md) (~6,067 tokens). Enough alone to sign in, create a computer, run a command, read and write files and open a port. Its examples are SDK and HTTP. For all else it names the page to read.
- **You know the task, but not which topic it belongs to.** Take [`INDEX.md`](INDEX.md) (~5,263 tokens). Leads from a task to its topic, and to the section of that page to open.
- **You have no idea which file to take, or only a question about Hoody.** Take [`SKILL.md`](SKILL.md) (~19,136 tokens). Says what Hoody is and what is free, shows the common tasks in CLI, SDK and HTTP side by side and links to all other pages.
- **You need everything offline.** Take [`HOODY_SKILLS.zip`](HOODY_SKILLS.zip). All files in one download, to keep or to search on your own disk. Not something to paste into a chat.

```
curl -O https://hoody.com/SKILLS/HOODY_SKILLS.zip
```

## Only one topic

Take the page of your topic instead of a long file. Choose CLI for a terminal, SDK for TypeScript or JavaScript, HTTP for everything else. The names follow one pattern: SKILL-CLI/files.md, SKILL-SDK/files.md, SKILL-HTTP/files.md. How to sign in stands in the start files above. The same pages as lists: [SKILL-CLI/](SKILL-CLI/), [SKILL-SDK/](SKILL-SDK/), [SKILL-HTTP/](SKILL-HTTP/).

- **terminal**: Run shell commands and keep sessions open. [CLI](SKILL-CLI/terminal.md) ~10,718 · [SDK](SKILL-SDK/terminal.md) ~20,890 · [HTTP](SKILL-HTTP/terminal.md) ~18,116 tokens
- **files**: Read, write and search files, see earlier versions, use cloud storage such as S3 or Google Drive. [CLI](SKILL-CLI/files.md) ~13,695 · [SDK](SKILL-SDK/files.md) ~38,688 · [HTTP](SKILL-HTTP/files.md) ~38,879 tokens
- **daemon**: Keep a website, app or other program running: start it at boot, restart it after a crash, read its logs. [CLI](SKILL-CLI/daemon.md) ~9,381 · [SDK](SKILL-SDK/daemon.md) ~14,351 · [HTTP](SKILL-HTTP/daemon.md) ~12,399 tokens
- **exec**: Webhooks, scripts and small APIs: a .ts or .js file becomes a web address at once. [CLI](SKILL-CLI/exec.md) ~18,214 · [SDK](SKILL-SDK/exec.md) ~33,406 · [HTTP](SKILL-HTTP/exec.md) ~31,179 tokens
- **cron**: Run a shell command on a schedule. [CLI](SKILL-CLI/cron.md) ~5,560 · [SDK](SKILL-SDK/cron.md) ~8,943 · [HTTP](SKILL-HTTP/cron.md) ~6,680 tokens
- **browser**: Control Chromium or Firefox: open pages, log in, take screenshots, make PDFs. [CLI](SKILL-CLI/browser.md) ~16,064 · [SDK](SKILL-SDK/browser.md) ~44,658 · [HTTP](SKILL-HTTP/browser.md) ~44,258 tokens
- **display**: Use programs that have a window: see the desktop, click, type, take screenshots. [CLI](SKILL-CLI/display.md) ~8,785 · [SDK](SKILL-SDK/display.md) ~16,578 · [HTTP](SKILL-HTTP/display.md) ~12,417 tokens
- **sqlite**: Store data in a database: SQL tables, or single values under a key. [CLI](SKILL-CLI/sqlite.md) ~5,739 · [SDK](SKILL-SDK/sqlite.md) ~14,481 · [HTTP](SKILL-HTTP/sqlite.md) ~10,003 tokens
- **agent**: Bots and the AI coding agent on the computer: give them work, answer them, choose the model. [CLI](SKILL-CLI/agent.md) ~47,725 · [SDK](SKILL-SDK/agent.md) ~111,869 · [HTTP](SKILL-HTTP/agent.md) ~93,383 tokens
- **api**: The account: sign-in, projects, creating computers, snapshots, short addresses, passwords on links, sharing a Bot, billing, servers, domains, email. [CLI](SKILL-CLI/api.md) ~49,167 · [SDK](SKILL-SDK/api.md) ~101,491 · [HTTP](SKILL-HTTP/api.md) ~78,509 tokens
- **notifications**: Send a message to the person's phone or desktop, once they allow it. [CLI](SKILL-CLI/notifications.md) ~10,421 · [SDK](SKILL-SDK/notifications.md) ~13,855 · [HTTP](SKILL-HTTP/notifications.md) ~11,418 tokens
- **curl**: Send web requests from the computer, also on a schedule. Turn any request into one link. [CLI](SKILL-CLI/curl.md) ~4,391 · [SDK](SKILL-SDK/curl.md) ~7,888 · [HTTP](SKILL-HTTP/curl.md) ~5,750 tokens
- **tunnel**: Put a program that runs on your own computer online, or reach its port from a Hoody computer. [CLI](SKILL-CLI/tunnel.md) ~4,946 · [SDK](SKILL-SDK/tunnel.md) ~7,053 · [HTTP](SKILL-HTTP/tunnel.md) ~4,532 tokens
- **code**: VS Code in a browser tab. [CLI](SKILL-CLI/code.md) ~5,629 · [SDK](SKILL-SDK/code.md) ~7,001 · [HTTP](SKILL-HTTP/code.md) ~5,923 tokens
- **notes**: Shared notebooks with pages, tables and comments. [CLI](SKILL-CLI/notes.md) ~11,339 · [SDK](SKILL-SDK/notes.md) ~23,373 · [HTTP](SKILL-HTTP/notes.md) ~16,232 tokens
- **watch**: Get told when files change. [CLI](SKILL-CLI/watch.md) ~2,759 · [SDK](SKILL-SDK/watch.md) ~5,553 · [HTTP](SKILL-HTTP/watch.md) ~3,890 tokens
- **proxyLogs**: See who called your addresses and which requests failed. [CLI](SKILL-CLI/proxyLogs.md) ~5,574 · [SDK](SKILL-SDK/proxyLogs.md) ~9,014 · [HTTP](SKILL-HTTP/proxyLogs.md) ~6,640 tokens
- **run**: Find the command that starts an app or package. [CLI](SKILL-CLI/run.md) ~7,830 · [SDK](SKILL-SDK/run.md) ~13,073 · [HTTP](SKILL-HTTP/run.md) ~11,869 tokens
- **vm**: Virtual machines on the computer, such as Windows or another Linux. [CLI](SKILL-CLI/vm.md) ~6,419 · [SDK](SKILL-SDK/vm.md) ~10,500 · [HTTP](SKILL-HTTP/vm.md) ~7,048 tokens
- **egress**: Send web traffic out through the computer, or through another exit address. [CLI](SKILL-CLI/egress.md) ~2,803 · [SDK](SKILL-SDK/egress.md) ~3,549 · [HTTP](SKILL-HTTP/egress.md) ~2,679 tokens
- **pipe**: Stream data from one place to another without storing it. [CLI](SKILL-CLI/pipe.md) ~5,680 · [SDK](SKILL-SDK/pipe.md) ~14,034 · [HTTP](SKILL-HTTP/pipe.md) ~12,152 tokens

## The FULL files

Each one holds a start file and all 21 topic pages. Do not give one to an AI to read: it is more than many models can take in at once, and most of it has nothing to do with the task. They are good for searching with a tool such as `grep`, or for feeding a search index.

- **Searching all CLI pages.** Take [`SKILL-CLI-FULL.md`](SKILL-CLI-FULL.md) (~280,762 tokens). SKILL-CLI.md and its 21 topic pages in one file.
- **Searching all SDK pages.** Take [`SKILL-SDK-FULL.md`](SKILL-SDK-FULL.md) (~539,943 tokens). SKILL-SDK.md and its 21 topic pages in one file.
- **Searching all HTTP pages.** Take [`SKILL-HTTP-FULL.md`](SKILL-HTTP-FULL.md) (~461,947 tokens). SKILL-HTTP.md and its 21 topic pages in one file.

Lengths are estimates in tokens, taken from the first line of each file.
