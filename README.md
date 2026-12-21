<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/hero-narrow-dark.gif">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/hero-narrow-light.gif">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/hero-dark.gif">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/hero-light.gif">
    <img alt="Hoody: Linux computers with service links, Bots that run agents and report back, and a shared API, SDK and CLI." src="https://cdn.hoody.com/assets/readme/hero-light.gif" width="100%">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/connect-narrow-dark.gif">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/connect-narrow-light.gif">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/connect-dark.gif">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/connect-light.gif">
    <img alt="Your AI connects in to Hoody: Claude, ChatGPT, Gemini and more than 200 other models. Bots reply on your channels: Telegram, Slack, Discord, a browser tab, a terminal and the web." src="https://cdn.hoody.com/assets/readme/connect-light.gif" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://hoody.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/est-2021-dark.svg">
      <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/est-2021-light.svg">
      <img alt="Hoody, established 2021" src="https://cdn.hoody.com/assets/readme/est-2021-light.svg" height="40">
    </picture>
  </a>
</p>

<p align="center">
  <b>The foundation to run your software on.</b><br>
  Linux computers in the cloud, where every service and web app gets its own HTTPS link.<br>
  A new account can get a free server and a first computer.
</p>

<p align="center">
  <a href="https://hoody.com/signup?source=github"><b>Start free, with a free server</b></a>
  &nbsp;&middot;&nbsp;
  <a href="#quick-start">Quick start</a>
  &nbsp;&middot;&nbsp;
  <a href="#examples">Examples</a>
  &nbsp;&middot;&nbsp;
  <a href="https://hoody.com">Website</a>
  &nbsp;&middot;&nbsp;
  <a href="https://docs.hoody.com">Docs</a>
  &nbsp;&middot;&nbsp;
  <a href="#hoody-for-ai-agents">For AI agents</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/hoody-sdk"><img src="https://img.shields.io/npm/v/hoody-sdk.svg" alt="npm version"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="license Apache-2.0"></a>
  <img src="https://img.shields.io/badge/TypeScript-types_included-3178c6.svg" alt="TypeScript types included">
  <img src="https://img.shields.io/badge/runtime-Node.js_%7C_Bun_%7C_Browser-green.svg" alt="Node.js | Bun | Browser">
</p>

<p>
  <a name="what-hoody-is"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-what-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-what-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-what-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-what-light.svg">
    <img alt="What Hoody is" src="https://cdn.hoody.com/assets/readme/title-what-light.svg" width="100%" height="104">
  </picture>
</p>

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-narrow-dark.gif">
  <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/kit-narrow-light.gif">
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-dark.gif">
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-light.gif">
  <img align="right" width="220" alt="The Hoody Kit: 20 services built by Hoody, each one a link: agent-1, terminal-1, display-1, browser-1, files-1, code-1 (VS Code), sqlite-1, notes-1, exec-1, curl-1, run-1, daemon-1, cron-1, n-1 (notifications), watch-1, pipe-1, tunnel-1, logs-1 (proxy logs), egress and vm-1. The services light up, then requests reach them one by one and answer 200 OK." src="https://cdn.hoody.com/assets/readme/kit-light.gif">
</picture>

Each computer hosts your sites, APIs, databases, scheduled jobs, desktop apps and AI agents without the usual setup and upkeep. Software installed with `apt` or Docker stays. Restore from snapshots or make a copy of a computer.

Each new computer comes with the 20-service Kit by default. Every service and HTTP port has an HTTPS link to open on any device or call from code. [Bots](#bots) coordinate agents across computers.

GUI apps run on a desktop in a browser tab, with no client to install. Desktops, terminals, the editor, files and database tables also embed in your own page as an iframe ([embed guide](https://docs.hoody.com/guides/embed-urls/)).

Files follow you: open a computer's folders on your own machine, share them between computers, or add cloud storage.

Hoody is 100% HTTP. Accounts, computers, Kit services and Bots answer over HTTPS, so anything that sends an HTTP request can use them, even a small IoT device. Live streams such as terminals and voice also run over WebSockets. Use the Hub, terminals, SDK, CLI, AI chats, coding agents, Telegram, Slack, Discord, voice or URLs.

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/bots-lane-narrow-dark.gif">
  <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/bots-lane-narrow-light.gif">
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/bots-lane-dark.gif">
  <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/bots-lane-light.gif">
  <img alt="Hoody Bots at work: a Bot runs along your computers and handles what comes in. A failing test on the shop gets an agent session with subagents, a Discord request ships a menu, a nightly backup is scheduled, another AI app asks it, Telegram, Slack and voice get replies, and it reports back." src="https://cdn.hoody.com/assets/readme/bots-lane-light.gif" width="70%">
</picture>

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/how-surfaces-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/how-surfaces-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/how-surfaces-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/how-surfaces-light.svg">
    <img alt="The Hub, terminals, SDK, CLI, AI chats, coding agents, Telegram, Slack, Discord, voice, URLs and IoT devices reach the Hoody HTTPS API." src="https://cdn.hoody.com/assets/readme/how-surfaces-light.svg" width="100%">
  </picture>
</p>

Start free: `ssh hoody.com` signs you up, with nothing installed, and an eligible account gets a free server and a first computer. For more, rent a whole bare-metal server from 1 day at a flat price, not per minute per sandbox. Hoody manages it, and it can hold hundreds of computers at no extra cost each.

<details>
<summary><b>Free, Plus, Pro or bare metal</b></summary>
<br>

A server hosts your computers. Free, Plus and Pro are a share of a machine. Bare metal is a whole machine.

| | Free | Plus | Pro | Bare metal |
|---|---|---|---|---|
| **Price** | $0, no card | $10 a month | $25 a month | From $30 a month, rented from 1 day |
| **Hardware** | Shared | Shared | Shared | A whole machine, only yours, run by Hoody |
| **Computers** | 3 | 12 | 30 | As many as the machine can run |
| **Cores** | 2 | 3 | 6 | 4 to 64 |
| **Memory** | 3 GB | 6 GB | 16 GB | 32 to 768 GB |
| **Storage** | 20 GB | 75 GB | 200 GB | 0.5 to 4 TB |
| **Region** | Preferred, if it has room | 8 to pick from | 8 to pick from | Per machine |
| **Virtual machines** | No | No | No | Yes |

Your computers share their server's cores, memory and storage. These are the default limits and can change: [pricing](https://hoody.com/pricing/) has the current ones.

See the [servers guide](https://docs.hoody.com/foundation/servers/).

</details>

Each block below calls a Kit service at its own link. Open that link in a browser tab to see the same service:

```typescript
import { HoodyClient } from 'hoody-sdk';

const hoody = new HoodyClient({ baseURL: 'https://api.hoody.com', token: process.env.HOODY_TOKEN! });
const box = await hoody.withComputer(process.env.HOODY_COMPUTER_ID!);   // one of your computers

// Every service is a link: https://<project>-<computer>-<service>-<n>.<server>.computers.hoody.com

// terminal-1: run a command in terminal 1. Open its link in a tab to watch it run
const { stdout } = await box.terminal.run('df -h / && uptime', { terminalId: 1 });

// browser-1: a stealth Chromium inside the computer, built to pass as a regular browser, reads a page as Markdown
const { data: page } = await box.browser.page.getMarkdown({ url: 'https://news.ycombinator.com' });

// sqlite-1: a database that answers over HTTP, created on first use
const db = { db: 'watch', create_db_if_missing: true };
await box.sqlite.sql.run({ ...db, sql: 'CREATE TABLE IF NOT EXISTS visits (title TEXT, at TEXT)' });
await box.sqlite.sql.run({ ...db, sql: "INSERT INTO visits VALUES (?, datetime('now'))",
  params: [page!.title] });

// display-1: with an app open on display 1, click a text field at x, y, type, press Enter, then take a screenshot
await box.display.input.type({ x: 640, y: 63, text: 'hoody.com' }, { displayId: 1 });
await box.display.keyboard.press({ keys: ['Return'] }, { displayId: 1 });
const screen = await box.display.screenshots.capture({ base64: true, displayId: 1 });

// agent-1: the Hoody Agent splits one task across subagents that work in the background
const { data: session } = await box.agent.sessions.create({ tool_mode: 'orchestrator' });
const id = session!.session_id!;
await box.agent.sessions.turns.run(id, {
  text: 'Check ~/shop: run the tests, audit the dependencies, read the logs. One subagent each.',
}, { gatePolicy: 'auto_approve' });
const { data: subagents } = await box.agent.sessions.tasks.list(id);

// Bots: ask in plain words. The same Bot answers in Telegram, Slack, Discord and at its own URL
const { reply } = await box.agent.bots.ask('chief', 'Is the shop up? Tell me what fails.');
console.log(stdout, subagents!.items, reply?.text);
```

### Run anything

By default a computer runs full Debian 13 Linux with systemd and `apt`.

| To run | What you do |
|---|---|
| **A site or API** | Start it on a port. Use its HTTPS link or your domain. |
| **Containers** | Docker Engine, Compose and Buildx come with the dev kit, on by default. The daemon starts the first time a command uses it. Kind, Minikube, K3s and Podman also run. |
| **A database** | Use built-in SQLite or install another with `apt` or Docker. |
| **A scheduled job** | Use the built-in cron, set from code. |
| **A program that must stay up** | Register it, and it restarts on failure. |
| **A desktop app** | Open it in a browser tab or an iframe. Click and type from code. |
| **A virtual machine** | Run Linux, Windows or BSD inside a computer on rented bare metal. See [Virtual machines](https://docs.hoody.com/foundation/servers/virtual-machines/). |
| **A bare-metal server** | Rent a whole physical server from 1 day and fill it with computers. Hoody manages it. See [Servers](https://docs.hoody.com/foundation/servers/). |
| **An AI agent** | Use the built-in agent and [Bot](#bots). Both keep working after you disconnect, and a Bot reports to Telegram, Slack or Discord. |
| **Your choice of AI** | Hoody Free is included. Or connect a ChatGPT plan, Claude via Claude Code, a provider API key or your own endpoint. |
| **Computers for customers or AI** | Give each a token that reaches only their computers. See [Realms](#realms-and-tokens). |

### The friction Hoody removes

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/friction-narrow-dark.gif">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/friction-narrow-light.gif">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/friction-dark.gif">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/friction-light.gif">
    <img alt="The friction Hoody removes, crossed out one by one: exposing a port with DNS, a reverse proxy, certificates and a firewall becomes an HTTPS link for every service and HTTP port; reaching a desktop app through VNC, RDP or a tunnel becomes a browser tab on any device; writing an MCP server and pasting keys becomes pasting @https://hoody.com Connect to Hoody in ChatGPT, Claude or Gemini; babysitting agent sessions becomes a Bot that runs the agents and reports in Telegram, Slack or Discord; rationing environments and paying per minute becomes computers with no per-unit cost; glue code becomes one API; rebuilding a setup becomes copying the computer; VPNs, accounts and SSH keys become a link with permissions or a realm token." src="https://cdn.hoody.com/assets/readme/friction-light.gif" width="100%">
  </picture>
</p>

<details>
<summary><b>Text comparison</b></summary>
<br>

| The friction | On Hoody |
|---|---|
| DNS, a reverse proxy, certificates and a firewall for a port | Every service and HTTP port has an HTTPS link as soon as it runs |
| A VNC or RDP client, or a tunnel, to reach a desktop | Desktops and apps open in a browser tab on any device |
| Writing an MCP server, pasting keys | Paste `@https://hoody.com Connect to Hoody` into ChatGPT, Claude or Gemini |
| Babysitting agent sessions as their context fills | A [Bot](#bots) runs the agents and reports in chat |
| Paying per minute for each sandbox | No per-unit cost: a computer per task, agent or customer |
| Glue code for every tool | One API for your account, computers, terminal, browser, desktop and agent |
| Rebuilding a setup to try something | Copy the computer and try it there |
| A VPN, accounts and SSH keys to share access | A link with permissions, or a [realm token](#realms-and-tokens) |

</details>

### One API for all of it

`api.hoody.com` manages your account. The SDK and HTTP expose the same operations to scripts and AI, and the CLI covers most of them. In the SDK, `hoody.api.*` is your account and `box.*` a computer.

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/map-narrow-dark.gif">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/map-narrow-light.gif">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/map-wide-dark.gif">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/map-wide-light.gif">
    <img alt="How Hoody fits together: you, the Hub, the SDK, CLI and HTTP, or an AI chat such as Claude, ChatGPT or Gemini manage your account through api.hoody.com, which creates computers. Every service in a computer, such as terminal-1, desktop-1, agent-1 or http-8080, has its own HTTPS link that you use directly." src="https://cdn.hoody.com/assets/readme/map-wide-light.gif" width="100%">
  </picture>
</p>

> [!WARNING]
> New computer links are open unless their project restricts access. Anyone with an open link can use it, including terminals and files. Treat links like passwords. Set permissions before sharing. See [Access control](https://docs.hoody.com/foundation/proxy/permissions/).

<p>
  <a name="quick-start"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-quick-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-quick-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-quick-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-quick-light.svg">
    <img alt="Quick start" src="https://cdn.hoody.com/assets/readme/title-quick-light.svg" width="100%" height="104">
  </picture>
</p>

**1. Create an account:**

| From | Do this |
|---|---|
| Browser | Open [hoody.com/signup](https://hoody.com/signup?source=github) |
| Terminal | Run `ssh hoody.com`. No installation needed. |
| Node.js | Run `npx hoody-sdk signup` |
| AI chat | Paste `@https://hoody.com Connect to Hoody` into ChatGPT, Claude or Gemini for a signup link. |

**2. Choose how you work.** Mix these ways to access the same account and computers.

| From | Use | Start with |
|---|---|---|
| Browser | [Hub](#hub) | [hub.hoody.com](https://hub.hoody.com), [api.hoody.com/auth/home](https://api.hoody.com/auth/home), or `hoody-hub.html`, the whole Hub in one file in this package (usually saved as `hoody-hub-<version>.html` when you download it from the web Hub) |
| ChatGPT, Claude, Gemini | [Hoody Skill](#hoody-for-ai-agents) | Paste `@https://hoody.com Connect to Hoody` |
| Terminal without installation | SSH | `ssh hoody.com` |
| Terminal | `hoody` CLI | `npm install -g hoody-sdk` |
| TypeScript or JavaScript | SDK | `npm install hoody-sdk` |
| Any language | HTTP | `curl -H "Authorization: Bearer $HOODY_TOKEN" https://api.hoody.com/api/v1/computers` |
| Coding agent | Hoody Skill | `npx skills add https://hoody.com/SKILLS/SKILL.md` |
| Chat app | [Bot](#bots) | Telegram, Slack or Discord |

**3. Run your first command:**

<details>
<summary><b><code>hoody</code> CLI</b></summary>
<br>

```bash
hoody login                              # sign in, in the browser or with a token
hoody computers list                     # your computers, with their IDs
hoody shell <computerId> -- uname -a     # run a command on one
```

| Install the CLI on | Run |
|---|---|
| <img alt="" src="https://cdn.hoody.com/assets/readme/icon-linux.svg" width="16" height="16"> <img alt="" src="https://cdn.hoody.com/assets/readme/icon-apple.svg" width="16" height="16"> Linux or macOS | `curl -fsSL https://install.hoody.com \| sh` |
| <img alt="" src="https://cdn.hoody.com/assets/readme/icon-windows.svg" width="16" height="16"> Windows | `irm https://install.hoody.com/install.ps1 \| iex` |
| <img alt="" src="https://cdn.hoody.com/assets/readme/icon-npm.svg" width="16" height="16"> Any system with Node.js 22.19 or later | `npm install -g hoody-sdk` |
| <img alt="" src="https://cdn.hoody.com/assets/readme/icon-npm.svg" width="16" height="16"> No installation | Replace `hoody` with `npx hoody-sdk` |

</details>

<details>
<summary><b>SDK</b></summary>
<br>

```bash
npm install hoody-sdk        # or: bun add hoody-sdk
```

Requires Node.js 22.19 or later, or Bun (ESM only). This sample signs in with an email and password. If you signed up with GitHub or Google, or your account uses two-factor authentication, create an API token in the [Hub](https://hub.hoody.com) and use `new HoodyClient({ baseURL: 'https://api.hoody.com', token: process.env.HOODY_TOKEN! })` instead. Save as `quickstart.mts`:

```typescript
import { HoodyClient } from 'hoody-sdk';

// Sign in to your account
const hoody = await HoodyClient.login('https://api.hoody.com', {
  email: process.env.HOODY_EMAIL!,
  password: process.env.HOODY_PASSWORD!,
});

// Take your first computer
const { data } = await hoody.api.computers.list();
const computer = data?.computers?.[0];
if (!computer) throw new Error('No computer found. Create one in the Hub or with `hoody computers create`.');
if (computer.status !== 'running') throw new Error(`The computer is ${computer.status}. Wait until it is running.`);

// Get a client for it, and run a command
const box = await hoody.withComputer(computer);
const { stdout } = await box.terminal.run('uname -a');
console.log(stdout);
```

```bash
HOODY_EMAIL=you@example.com HOODY_PASSWORD=... npx tsx quickstart.mts
```

</details>

<details>
<summary><b>HTTP</b></summary>
<br>

Create an API token in the [Hub](https://hub.hoody.com), then call:

```bash
curl -H "Authorization: Bearer $HOODY_TOKEN" https://api.hoody.com/api/v1/computers
```

See [Links](https://docs.hoody.com/concepts/everything-is-a-url/) for computer services.

</details>

<p>
  <a name="examples"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-examples-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-examples-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-examples-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-examples-light.svg">
    <img alt="Examples" src="https://cdn.hoody.com/assets/readme/title-examples-light.svg" width="100%" height="104">
  </picture>
</p>

Ask an AI [connected to Hoody](#hoody-for-ai-agents), or use code. Examples continue the SDK quick start: `hoody` is your account, `computer` the computer and `box` its client.

<details>
<summary><b>A desktop in a browser tab</b></summary>
<br>

> **Ask your AI:** "Give me a link to my computer's desktop."

**In code:**

```typescript
console.log(hoody.getDesktopUrl(computer));
```

```bash
hoody desktop open -c <computerId>
```

The link opens a full Linux desktop on any device, with mouse, keyboard and clipboard. No client installation needed.

</details>

<details>
<summary><b>Files and scheduled jobs</b></summary>
<br>

> **Ask your AI:** "On my computer, write ~/hello.txt, then add an hourly cron job that appends the date to ~/hours.log."

**In code:**

```typescript
await box.files.upload('/home/user/hello.txt', 'Hello from Hoody');
console.log(await box.files.readText('/home/user/hello.txt'));

// Run a job every hour
await box.cron.entries.create('user', { schedule: '0 * * * *', command: 'date >> ~/hours.log' });
```

</details>

<details>
<summary><b>A web server at a link, on your own domain</b></summary>
<br>

> **Ask your AI:** "Serve ~/site on port 8080 on my computer, give it a short link, and tell me which DNS record to add for shop.example.com."

**In code:**

Get the web server's port link:

```typescript
console.log(hoody.getKitUrl('http', computer, { port: 8080 }));
```

The link contains 2 long IDs. Give it a short name with an alias:

```typescript
const { data: link } = await hoody.api.proxy.aliases.create({
  computer_id: computer.id, program: 'http', port: 8080,
  alias: 'ada-shop',                  // 3 to 61 lowercase letters, digits or hyphens, starting and ending with a letter or digit
});
console.log(link?.url);
```

If the name is taken, the call fails with 409 `ALIAS_IN_USE`. Pick another.

Point your domain's DNS `CNAME` at the alias. Hoody issues the certificate.

</details>

<details>
<summary><b>An AI agent on a computer, and a Bot that reports back</b></summary>
<br>

> **Ask your AI:** "Ask the chief Bot on my computer whether the shop is up, and have it run the tests and report what fails."

**In code:**

Sign the agent into your account once with an API token from the [Hub](https://hub.hoody.com):

```bash
hoody agent login -c <computerId>
```

Give it a task:

```bash
hoody agent prompt "fix the failing build" -c <computerId>
```

Or ask a [Bot](#bots):

```typescript
const { reply } = await box.agent.bots.ask('chief', 'Is the shop up? Run its tests and report what fails.');
console.log(reply?.text);
```

The reply is the Bot's first answer. Work it hands to agents continues, and their reports arrive later in the Bot's log (`box.agent.bots.followLogs('chief')`).

</details>

<details>
<summary><b>A script as an API endpoint</b></summary>
<br>

> **Ask your AI:** "On my computer, make an endpoint at api/hello that answers { hello: name } from the query string, and give me its link."

**In code:**

A script you write into the computer answers at a link right away, with no build or deploy.

```typescript
await box.exec.scripts.write({
  path: 'api/hello.ts',
  content: 'return { hello: metadata.query.name ?? "world" };',
});
// GET https://{projectId}-{computerId}-exec-1.{server}.computers.hoody.com/api/hello?name=Ada
// -> { "hello": "Ada" }
```

Run it from the CLI: `hoody -c <computerId> exec api-hello --query-param name=Ada` (add `--refresh-scripts` if the CLI does not know the new script yet). Schedule it with an `@schedule` comment and cron expression.

</details>

<details>
<summary><b>A desktop app driven from code</b></summary>
<br>

> **Ask your AI:** "On my computer, open Firefox in a new terminal, go to github.com, and send me a screenshot of its display."

**In code:**

Start Firefox, then click, type and capture screenshots:

```typescript
// A generated kit method takes the wire name terminal_id; the hand-written box.terminal.run() takes terminalId.
await box.terminal.commands.run(
  { command: 'firefox https://hoody.com &', wait: false },
  { terminal_id: '100' },                                   // a new terminal: terminal 100 draws on display 100
);
console.log(hoody.getKitUrl('display', computer, 100));     // watch it in a browser tab

await new Promise((r) => setTimeout(r, 5000));              // give the window time to open
await box.display.input.type({ x: 640, y: 63, text: 'github.com' }, { displayId: 100 });
await box.display.keyboard.press({ keys: ['Return'] }, { displayId: 100 });
const shot = await box.display.screenshots.capture({ base64: true, displayId: 100 });
```

Use a terminal number that is not open yet: a new terminal draws on the display with the same number, and an open terminal keeps the display it started with. Coordinates depend on display size. Screenshots let vision models operate apps without APIs.

</details>

<p>
  <a name="bots"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-bots-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-bots-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-bots-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-bots-light.svg">
    <img alt="Bots" src="https://cdn.hoody.com/assets/readme/title-bots-light.svg" width="100%" height="104">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/bots-narrow-dark.gif">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/bots-narrow-light.gif">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/bots-dark.gif">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/bots-light.gif">
    <img alt="A Telegram request asks chief to upgrade staging to Node 26. Agents on 3 computers delegate to subagents within guardrails. A chat card requests approval and is approved. chief compacts its conversation, keeps the full log and reports Node 26 and passing tests." src="https://cdn.hoody.com/assets/readme/bots-light.gif" width="100%">
  </picture>
</p>

Tell a Bot what you want. It starts agents on your computers, brings you their questions and reports results. Agents can delegate to subagents.

Assistants such as Grok Bot, Muse and Manus also give you an always-on agent with a cloud computer, but that computer belongs to the vendor. A Hoody Bot does the same job with one big difference: it is hosted on your own servers, managed by Hoody. The Bot, its agents, the files they work on and the full conversation live on your computers. What leaves them is what you send out: requests to the AI you choose, and messages to the chat apps you connect.

Bring the subscriptions you already pay for: sign in with your ChatGPT plan, or use Claude Pro or Max through Claude Code. A provider API key works too. Every computer includes `chief`, the default Bot, and Bots and agents use Hoody Free, the included model, by default, without setup or an API key.

| A Bot | How |
|---|---|
| **Runs agents** | Starts an agent on any computer you allow, follows it to the end and reports the result. |
| **Routes models** | Enable routing: light tasks use fast models such as Hoody Free, heavy tasks use stronger models. Automatic routing needs an OpenRouter API key on the computer; without one, tasks go to the heavy model. A Bot can also run agents on Claude Code. |
| **Keeps a conversation** | No new chat or manual compaction needed. Agents use fresh contexts to keep the Bot's conversation small. The Bot compacts automatically, preserving its identity, guardrails and full log. |
| **Follows guardrails** | Set limits such as "Only touch ~/shop. Ask before deploying." The Bot gives them to its agents and checks each task it hands out and each message it sends to an agent against them, before it goes out. The check runs on a model you configure, usually with a TypeSafe or OpenRouter API key on the computer. When no check can run, the Bot refuses the work, unless `guardrail_check` is `lenient` or `off`. |
| **Requests approval** | Agent approval cards arrive in chat with **Approve** and **Deny**. |
| **Reports automatically** | Choose a home chat and the updates to send it, such as completed work, approval requests and errors. |

| From | How |
|---|---|
| **Telegram, Slack or Discord** | Up to 8 chat apps per Bot. Only you can chat by default. Set the app's `dm_policy` to `pairing` or `allowlist` to let others in. |
| **Voice** | `hoody agent bots voice connect --id chief -c <computerId>` or an OpenAI Realtime client. |
| **The Hub** | The Bots tab, in a terminal (`hoody hub`) or a browser. |
| **Code** | SDK: `box.agent.bots.ask()`. CLI: `hoody agent bots`. |
| **Other AI apps and trusted people** | A Bot URL such as `https://<label>.hoody.bot`, which works as an OpenAI, Anthropic or MCP endpoint. |

<details>
<summary><b>Create a Bot</b></summary>
<br>

> **Ask your AI:** "Create a Bot called shop on my computer. It may only touch ~/shop on staging and the database, and must ask before deploying. Then ask it to upgrade staging to Node 26."

**In code:**

```typescript
const box = await hoody.withComputer(process.env.HOODY_COMPUTER_ID!);   // where the Bot lives

// A Bot with guardrails for every agent it starts
await box.agent.bots.create({
  id: 'shop',
  role: 'Keep the shop running and tell me what breaks.',
  guardrails: 'Only touch ~/shop. Ask before deploying.',
  allowed_computers: [process.env.STAGING_ID!, process.env.DB_ID!],
  routing: { mode: 'auto', light: { model: 'hoody-ai/hoody-free' }, heavy: { model: process.env.HEAVY_MODEL! } },
});

// Ask in plain words. The Bot starts the agents and replies; their reports arrive later in its log.
// The guardrail check needs a checker model, usually with a key on the computer (see "Follows guardrails" above).
const { reply } = await box.agent.bots.ask('shop',
  'Upgrade the shop to Node 26 on staging, run the tests, and tell me what changed.');
console.log(reply?.text);

// The agents it started, and the computer each one runs on
const { data } = await box.agent.bots.listDelegates('shop');
```

See [Bots](https://docs.hoody.com/api/agent/bots/) and [chat apps](https://docs.hoody.com/kit/agent/chat-apps/).

</details>

<details>
<summary><b>Bot URLs: share a Bot or use it in other AI apps</b></summary>
<br>

A Bot URL, such as `https://<label>.hoody.bot`, is a public address for one Bot. Create the Bot URL and its keys in the [Hub](https://hub.hoody.com), or with `hoody boturls create` and `hoody boturls keys create`. Key holders need no Hoody account.

```typescript
import { BotUrlClient } from 'hoody-sdk';

const bot = new BotUrlClient({
  url: 'https://amber-falcon-river-k7m2q.hoody.bot',
  key: process.env.HOODY_BOT_KEY!,
});
await bot.chat('Is the nightly build green?', {
  onText: (piece) => process.stdout.write(piece),
});
```

AI apps use the Bot as a model or MCP server, with the Bot URL key as their API key. All key holders share one conversation. Give keys only to people trusted to read and steer it. See [Bots](https://docs.hoody.com/api/agent/bots/) and [Bot URLs](https://docs.hoody.com/kit/agent/bot-urls/).

| Client | Base URL |
|---|---|
| OpenAI-compatible | `https://<label>.hoody.bot/v1` |
| Anthropic-compatible | `https://<label>.hoody.bot` |
| MCP | `https://<label>.hoody.bot/mcp` |

</details>

<p>
  <a name="hoody-for-ai-agents"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-ai-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-ai-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-ai-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-ai-light.svg">
    <img alt="Hoody for AI agents" src="https://cdn.hoody.com/assets/readme/title-ai-light.svg" width="100%" height="104">
  </picture>
</p>

External AI tools call Hoody directly over HTTP, while built-in agents run inside your computers:

| Setup | Role | Entry point |
|---|---|---|
| **[Hoody Skill](#hoody-skill)** | HTTP access for external AI | [hoody.com/SKILLS/SKILL.md](https://hoody.com/SKILLS/SKILL.md) |
| **[Hoody Agent](#hoody-agent)** | Persistent agent beside your files | [Hub](https://hub.hoody.com) · `hoody hub` |
| **[Bots](#bots)** | Assistant in chat apps or at `*.hoody.bot` | `box.agent.bots.*` · `BotUrlClient` |
| **[Realms and tokens](#realms-and-tokens)** | Limit token access to a realm | `hoody.withRealm(id)` |

### Hoody Skill

The [Skill](https://hoody.com/SKILLS/SKILL.md) teaches external AI the Hoody endpoints without a hosted server or plugin. Paste this into ChatGPT, Claude, Gemini or another AI chat with code execution and network access:

```text
@https://hoody.com Connect to Hoody
```

- **Browser approval:** The AI reads the Skill and sends a sign-in link with an approval code, or a signup link for new users. Approval grants the same account operations as the API, SDK and CLI.
- **Scoped tokens:** Use a [realm token](#realms-and-tokens) to limit access to specific computers.

<details>
<summary><b>Install the Skill in a coding agent</b></summary>
<br>

Install once to avoid reteaching endpoints. Skill files also ship in [`docs/agent/skills/`](./docs/agent/skills/).

```bash
npx skills add https://hoody.com/SKILLS/SKILL.md   # the Skill; more pages are fetched when needed
npx skills add HoodyNetwork/hoody-sdk              # the Skill and all its pages, on disk
```

</details>

### Hoody Agent

The built-in agent works beside your files and keeps running after you disconnect.

- **Account sign-in:** For account access, run `hoody agent login -c <computerId>` once with an API token from the [Hub](https://hub.hoody.com).
- **HTTP and SDK API:** Control sessions, turns, models and Bots with `box.agent.*` (<!-- ref:agent-sdk-methods -->422<!-- /ref:agent-sdk-methods --> methods, plus a few SDK helpers).

<details>
<summary><b>Open an agent session</b></summary>
<br>

```bash
hoody hub                                              # open the Hub in your terminal (Linux)
hoody agent prompt "fix the failing build" -c <computerId>   # or give it one task
```

Reach the agent from 3 places ([agent docs](https://docs.hoody.com/kit/agent/)):

| Entry | Access |
|---|---|
| `hoody hub` | Terminal, through the Hub (Linux) |
| [hub.hoody.com](https://hub.hoody.com) | Browser, through the Hub |
| `ssh hoody.com` | Sign in from the welcome menu: the Hub opens when the account has a computer; without one, follow the action the welcome screen offers, which ends with **Open the Hub** |

</details>

<details>
<summary><b>Model providers</b></summary>
<br>

| Model source | Connection |
|---|---|
| **Hoody Free** (`hoody-ai/hoody-free`) | Default |
| **ChatGPT plan** | `hoody agent providers oauth start --id openai --method device_code -c <computerId>`, open the verification link it returns and enter its `user_code`, then `hoody agent providers oauth poll --id openai --job-id <jobId> -c <computerId>` until the state is `complete`. Or connect it in the [Hub](https://hub.hoody.com), under **Settings**, **Models & keys** |
| **Claude plan** | Connect Claude Code in the [Hub](https://hub.hoody.com), under **Settings**, **Models & keys** |
| **API key** | `hoody agent providers apikey set --id <provider> --api-key <key> -c <computerId>` for Anthropic, OpenAI, Google Gemini, Xiaomi MiMo or any key-based provider |
| **Your endpoint** | Add an OpenAI-compatible or Anthropic-compatible endpoint in the [Hub](https://hub.hoody.com), under **Settings**, **Models & keys** |

</details>

### Realms and tokens

Realm tokens limit an AI agent, teammate or customer to a group of projects and computers. Lists leave out projects and computers outside that realm, and direct requests for them are refused. Each computer can belong to several realms.

<details>
<summary><b>Realm access and examples</b></summary>
<br>

| Realm use | Effect |
|---|---|
| **AI agents** | Operate and create computers inside the realm. Cannot see projects or computers outside it, or move computers out. |
| **Production and staging** | Staging CI deploys without API responses revealing production. |
| **Customers** | Tokens reach only their computers. |
| **External collaborators** | Share selected computers with freelancers, auditors or support engineers. Optional IP allowlist and expiry. Deleting tokens revokes access immediately. |

> [!IMPORTANT]
> Realms limit the account API, not computer links or networks. Secure links with [access control](https://docs.hoody.com/foundation/proxy/permissions/). Realm tokens cannot read your wallet but can spend if permitted. Give agent tokens no spending permissions.

<details>
<summary><b>Realm and token setup</b></summary>
<br>

No separate realm creation call is needed:

1. **Choose an ID:** Use any 24-character lowercase hex string, for example from `openssl rand -hex 12`.
2. **Add computers:** Add the ID to each computer's `realm_ids`, preserving other realms. Add it to the project's `realm_ids` too, so the token can see the project and create computers in it. Creating resources through `https://{realmId}.api.hoody.com` attaches the realm automatically.
3. **Create a token:** Set permissions, expiry and allowed IPs. Share it with the realm address.

> **Ask your AI:** "List the computers in realm 507f1f77bcf86cd799439011, then create an external_customer token for that realm."

**In code:**

Scope the SDK or CLI to a realm:

```typescript
const staging = hoody.withRealm('507f1f77bcf86cd799439011');
const { data } = await staging.api.computers.list();   // only the computers in this realm
```

```bash
hoody --realm 507f1f77bcf86cd799439011 computers list
```

Create a realm-only token. Use a client signed in with `HoodyClient.login()`, or a token that has the `resources.create_tokens` permission (no template grants it). With two-factor sign-in on, a signed-in client also passes `otp_code`, unless you turned that check off for tokens:

```typescript
const created = await hoody.api.auth.tokens.create({
  alias: 'Customer Acme',
  permission_template: 'external_customer',
  realm_ids: ['507f1f77bcf86cd799439011'],
  allow_no_realm: false,
});
console.log(created.data?.token);   // shown once
```

Templates: `full_access`, `external_customer`, `dev_team`, `finance_team`, `read_only`. Sign in with `hoody login --token <token> --realm <realmId>`. See the [SDK guide](./docs/reference/guides/sdk.md#realms-and-tokens-for-your-own-users).

</details>

<details>
<summary><b>Small startup</b></summary>
<br>

Names stand for 24-character hex realm IDs:

| Realm | Computers | Token holders |
|---|---|---|
| `product` | `web`, `api`, `db` | 2 founders |
| `staging` | `web-staging`, `api-staging` | CI and the AI agent fixing builds |
| `ops` | `metrics`, `logs`, `db` | On-call AI agent |
| `design` | `web-staging` | Freelance designer, 2 weeks, restricted to their IP |

`db` belongs to `product` and `ops`. The on-call agent accesses it but sees no other production computer. `web-staging` belongs to `staging` and `design`. The designer shares CI's staging site without seeing the API or database.

</details>

<details>
<summary><b>Personal computers</b></summary>
<br>

Names stand for 24-character hex realm IDs:

| Realm | Computers | Token holders |
|---|---|---|
| `home` | `photos`, `media`, `smart-home` | You |
| `family` | `photos`, `media` | Your partner |
| `blog` | `blog`, `blog-staging` | AI agent writing and publishing posts |
| `taxes` | `paperwork` | Accountant, until filing deadline |

`photos` and `media` belong to `home` and `family`. Your partner accesses both, but not `smart-home`. The blog agent works overnight without seeing photos or paperwork.

</details>

</details>

<p>
  <a name="hub"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-hub-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-hub-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-hub-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-hub-light.svg">
    <img alt="Hub" src="https://cdn.hoody.com/assets/readme/title-hub-light.svg" width="100%" height="104">
  </picture>
</p>

The Hub is the app for your account: computers, Bots, apps, programs, files, schedules, logs, billing and settings. It comes in three forms that draw the same pages.

| Hub | Open it | Notes |
|---|---|---|
| **Web** | [hub.hoody.com](https://hub.hoody.com) | Any browser. Also at `/auth/home` on the API host. |
| **One file** | `hoody-hub.html`, at the root of this package. Downloaded from the web Hub, it is usually saved as `hoody-hub-<version>.html`; its checksum line gives the exact name. | Open it from disk, `localhost` or any `https` address. Sign in with a password, on your Hoody's page, or with an access key. Payments open the web Hub. |
| **Terminal** | `hoody hub` | Linux on x86-64 and arm64: in the standard standalone `hoody` binary (`curl -fsSL https://install.hoody.com \| sh`), or in the npm package with Node.js 26 or later. `hoody hub --demo` opens a sample account and sends nothing. |

The Hub's source is in [`hub/`](./hub/). You can fork it, change it and build your own one-file Hub. [`hub/README.md`](./hub/README.md) shows how.

On Linux x86-64 and arm64, from the npm package with an older Node.js or with Bun, `hoody hub` says it needs Node.js 26 or later and shows how to install the binary. On other systems it points to the web Hub. The [Hub guide](./docs/reference/guides/hub.md) has the terminal keys, sign-in and troubleshooting.

<p>
  <a name="sdk-and-cli"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-sdk-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-sdk-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-sdk-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-sdk-light.svg">
    <img alt="SDK and CLI" src="https://cdn.hoody.com/assets/readme/title-sdk-light.svg" width="100%" height="104">
  </picture>
</p>

`hoody-sdk` includes the TypeScript/browser SDK, `hoody` CLI, single-file Hub, OpenAPI specs and agent skills.

### Namespaces

The SDK has <!-- ref:sdk-namespaces -->21<!-- /ref:sdk-namespaces --> namespaces and <!-- ref:sdk-methods -->1678<!-- /ref:sdk-methods --> typed methods. The CLI covers most of them through <!-- ref:cli-commands -->1391<!-- /ref:cli-commands --> commands.

| Group | Namespaces |
|---|---|
| **Account** | <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-api.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-api-light.svg"><img alt="api" src="https://cdn.hoody.com/assets/readme/kit-api-light.svg" width="71" height="28"></picture> |
| **System and compute** | <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-terminal.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-terminal-light.svg"><img alt="terminal" src="https://cdn.hoody.com/assets/readme/kit-terminal-light.svg" width="110" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-files.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-files-light.svg"><img alt="files" src="https://cdn.hoody.com/assets/readme/kit-files-light.svg" width="87" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-code.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-code-light.svg"><img alt="code" src="https://cdn.hoody.com/assets/readme/kit-code-light.svg" width="79" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-exec.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-exec-light.svg"><img alt="exec" src="https://cdn.hoody.com/assets/readme/kit-exec-light.svg" width="79" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-daemon.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-daemon-light.svg"><img alt="daemon" src="https://cdn.hoody.com/assets/readme/kit-daemon-light.svg" width="95" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-cron.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-cron-light.svg"><img alt="cron" src="https://cdn.hoody.com/assets/readme/kit-cron-light.svg" width="79" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-run.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-run-light.svg"><img alt="run" src="https://cdn.hoody.com/assets/readme/kit-run-light.svg" width="71" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-vm.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-vm-light.svg"><img alt="vm" src="https://cdn.hoody.com/assets/readme/kit-vm-light.svg" width="64" height="28"></picture> |
| **Screens and browser** | <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-display.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-display-light.svg"><img alt="display" src="https://cdn.hoody.com/assets/readme/kit-display-light.svg" width="103" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-browser.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-browser-light.svg"><img alt="browser" src="https://cdn.hoody.com/assets/readme/kit-browser-light.svg" width="103" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-notifications.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-notifications-light.svg"><img alt="notifications" src="https://cdn.hoody.com/assets/readme/kit-notifications-light.svg" width="149" height="28"></picture> |
| **Data** | <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-sqlite.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-sqlite-light.svg"><img alt="sqlite" src="https://cdn.hoody.com/assets/readme/kit-sqlite-light.svg" width="95" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-notes.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-notes-light.svg"><img alt="notes" src="https://cdn.hoody.com/assets/readme/kit-notes-light.svg" width="87" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-watch.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-watch-light.svg"><img alt="watch" src="https://cdn.hoody.com/assets/readme/kit-watch-light.svg" width="87" height="28"></picture> |
| **Networking** | <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-curl.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-curl-light.svg"><img alt="curl" src="https://cdn.hoody.com/assets/readme/kit-curl-light.svg" width="79" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-pipe.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-pipe-light.svg"><img alt="pipe" src="https://cdn.hoody.com/assets/readme/kit-pipe-light.svg" width="79" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-tunnel.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-tunnel-light.svg"><img alt="tunnel" src="https://cdn.hoody.com/assets/readme/kit-tunnel-light.svg" width="95" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-egress.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-egress-light.svg"><img alt="egress" src="https://cdn.hoody.com/assets/readme/kit-egress-light.svg" width="95" height="28"></picture> <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-proxylogs.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-proxylogs-light.svg"><img alt="proxyLogs" src="https://cdn.hoody.com/assets/readme/kit-proxylogs-light.svg" width="118" height="28"></picture> |
| **AI** | <picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/kit-agent.svg"><source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/kit-agent-light.svg"><img alt="agent" src="https://cdn.hoody.com/assets/readme/kit-agent-light.svg" width="87" height="28"></picture> |

<details>
<summary><b>21 namespaces and examples</b></summary>
<br>

| Namespace | Purpose | Example |
|---|---|---|
| `api` | Sign-in, tokens, computers, projects, servers, realms, permissions, billing | `hoody.api.computers.list()` |
| `terminal` | Commands and shell sessions | `box.terminal.run('uname -a')` |
| `files` | Read, write, search, cloud storage | `box.files.readText('/etc/hostname')` |
| `display` | Screen control: mouse, keyboard, windows, screenshots | `box.display.input.click({ x: 100, y: 200 }, { displayId: 1 })` |
| `browser` | Chromium or Firefox control inside the computer | `box.browser.page.captureScreenshot({ browser_id: '1' })` |
| `code` | Browser VS Code | `box.code.extensions.install({ url: 'https://example.com/gitlens.vsix' })` |
| `exec` | Scripts as API endpoints | `box.exec.run('build')` |
| `daemon` | Persistent programs with restart policies, and one-off jobs | `box.daemon.ephemeralPrograms.start({ user, command })` |
| `cron` | Scheduled jobs | `box.cron.entries.create('user', { schedule, command })` |
| `watch` | File and folder changes | `box.watch.watchers.create({ paths: ['/home/user'] })` |
| `sqlite` | SQL databases and key-value storage | `box.sqlite.sql.queryReadOnly({ db: 'app', sql })` |
| `notes` | Shared documents and notebooks | `box.notes.notebooks.create({ name: 'plans' })` |
| `curl` | HTTP requests from the computer | `box.curl.run({ url, method: 'GET' })` |
| `egress` | Outbound traffic through your chosen proxy | `box.egress.upstream.set('socks5h://user:pass@host:1080')` |
| `pipe` | Streaming between 2 HTTP clients | `box.pipe.send(path, body)` |
| `tunnel` | Device-to-computer tunnels | `box.tunnel.sessions.list()` |
| `run` | Find and start apps by name | `box.run.open({ app: 'firefox' })` |
| `notifications` | Desktop notifications | `box.notifications.send({ summary, body, display: '1' })` |
| `proxyLogs` | Computer link access logs | `box.proxyLogs.list()` |
| `vm` | Virtual machines | `box.vm.vms.list()` |
| `agent` | Sessions, Bots, models, skills, memory | `box.agent.sessions.turns.run(id, { text })` |

References: [SDK methods](./docs/reference/SDK-METHODS.md) · [namespaces](./docs/reference/namespaces/_INDEX.md) · [HTTP endpoints](./docs/reference/HTTP-METHODS.md) · [CLI commands](./docs/reference/CLI-COMMANDS.md). OpenAPI: `hoody-sdk/openapi.json` and `hoody-sdk/openapi.yaml` (package exports of `generated/openapi.public.json` and `.yaml`).

</details>

### TypeScript SDK

ESM only, for Node.js 22.19 or later, Bun and browsers (see the [SDK guide](./docs/reference/guides/sdk.md)).

```typescript
import { HoodyClient } from 'hoody-sdk';

const hoody = new HoodyClient({ baseURL: 'https://api.hoody.com', token });
const { data } = await hoody.api.computers.list();        // the account: hoody.api.*

const box = await hoody.withComputer(computerId);         // one computer, by object or ID
const name = await box.files.readText('/etc/hostname');   // its Kit services: box.files.*, box.terminal.* ...
```

<details>
<summary><b>Conventions, sign-in, types and browser builds</b></summary>
<br>

- **Sign-in:** Pass a `token` as above, or sign in with `await HoodyClient.login('https://api.hoody.com', { email, password })`.
- **Responses:** Most methods return `{ statusCode, message, data }`, with the result in `data`. For a kit, `data` is the body exactly as the kit sent it. Helpers such as `files.readText()` and `terminal.run()` return the value directly.
- **Call options:** An options object for query parameters, `timeoutMs`, `retries` and `signal`. Its position depends on the method; follow the method's signature.
- **Lists:** Some paginated `list()` methods also have `listAll()` and `listIterator()`; check the method's signature.
- **2-factor auth:** `HoodyClient.login()` throws `TwoFactorRequiredError`. Complete sign-in with `await err.complete(code)`.
- **Token refresh:** Pass `onTokenExpired` to refresh self-managed tokens after a `401`.
- **Types:** Import the exported request and response types: `import type { DaemonProgramsCreateRequest } from 'hoody-sdk'`.
- **Browser bundles:** `dist/hoody-sdk.browser.min.js` (`window.HoodySDK`) and `dist/hoody-sdk.browser.esm.js` omit some Node.js helpers.

</details>

<details>
<summary><b>Errors and retries</b></summary>
<br>

Calls that fail over HTTP, the network or a timeout throw `ApiError`. Invalid parameters throw `ValidationError`, or `TypeError` for some options and helpers, and a few operations answer 200 and report the failure in their data. `isRetryableApiError` returns true for `408`, `425`, `429`, `500`, `502`, `503`, `504`, and `409` for busy file paths:

```typescript
import { isApiError, isRetryableApiError } from 'hoody-sdk';

try {
  await box.files.get('/nonexistent');
} catch (err) {
  if (isApiError(err)) {
    console.error(err.status);    // the HTTP status, or 0 for a network, timeout or parse failure
    console.error(err.code);      // the error code
    console.error(err.request);   // what was sent, with recognized secrets removed
    if (isRetryableApiError(err)) { /* may work if sent again; a change may already have run */ }
  }
}
```

The URL in `err.request` keeps its host, and an open computer needs nothing more than its address to be used. Keep logs that hold one private.

```typescript
await box.files.get('/bigfile', { retryOnStatuses: [502, 503, 504] });
```

See the [SDK guide](./docs/reference/guides/sdk.md) and [Errors, retries, middleware and token refresh](./docs/reference/guides/sdk.md#errors-retries-middleware-and-token-refresh).

</details>

### Command line

Run account and Kit operations from interactive shells or scripts.

```bash
hoody login                                   # sign in
hoody computers list                          # list your computers
hoody shell <computerId>                      # open a shell in one
hoody -c <computerId> files get /etc/hostname # read a file
hoody hub                                     # open the Hub (Linux)
hoody chat "what is a realm?"                 # ask a question about Hoody
```

<details>
<summary><b>Flags, streaming and credentials</b></summary>
<br>

- **Sign in:** `hoody login --web` (browser) or `hoody login --token <token>`.
- **Computer:** `-c <computerId>` for one command, or `hoody use -c <computerId>` to save a default.
- **Output:** `--output json` (also `table`, `yaml`, `wide`, `raw`).
- **Realms and scripts:** `--realm <realmId>` and `--non-interactive`.
- **Help and docs:** `hoody <command> --help`. Ask `hoody chat` without an account.

Event-stream commands with `--output json` print one JSON object per line; byte-stream commands such as `pipe receive` write the raw bytes. With `--non-interactive`, most commands fail instead of prompting. A few can still prompt on a terminal, such as `hoody agent login` (pipe the token in for scripts), `hoody chat` and `hoody local lock delete` without `--yes`. Sessions live in `~/.hoody/config.json`, created readable only by your user on Linux and macOS. `hoody local lock enable` encrypts credentials with a password. See [CLI authentication](./cli/CLI_AUTHENTICATION.md) and [CLI docs](https://docs.hoody.com/foundation/cli/).

</details>

<p>
  <a name="docs-and-support"></a>
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-docs-narrow-dark.svg">
    <source media="(max-width: 600px)" srcset="https://cdn.hoody.com/assets/readme/title-docs-narrow-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.hoody.com/assets/readme/title-docs-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.hoody.com/assets/readme/title-docs-light.svg">
    <img alt="Docs and support" src="https://cdn.hoody.com/assets/readme/title-docs-light.svg" width="100%" height="104">
  </picture>
</p>

Read the [changelog](./CHANGELOG.md)'s Breaking section before upgrading.

| Resource | Where |
|---|---|
| **Website** | [hoody.com](https://hoody.com), with [pricing](https://hoody.com/pricing/) |
| **Documentation** | [docs.hoody.com](https://docs.hoody.com): [quick start](https://docs.hoody.com/getting-started/quickstart/), [the Kit](https://docs.hoody.com/kit/), [the agent](https://docs.hoody.com/kit/agent/), [Bots](https://docs.hoody.com/api/agent/bots/), [servers](https://docs.hoody.com/foundation/servers/), [virtual machines](https://docs.hoody.com/foundation/servers/virtual-machines/), [links](https://docs.hoody.com/concepts/everything-is-a-url/), [permissions](https://docs.hoody.com/foundation/proxy/permissions/), [realms](https://docs.hoody.com/concepts/realms-projects/), [security](https://docs.hoody.com/concepts/security/) |
| **In this package** | [SDK guide](./docs/reference/guides/sdk.md) · [Hub guide](./docs/reference/guides/hub.md) · [Chat guide](./docs/reference/guides/chat.md) · [Troubleshooting](./docs/reference/guides/troubleshooting.md) · [Changelog](./CHANGELOG.md) · [Contributing](./CONTRIBUTING.md) · [Support](./SUPPORT.md) |
| **Account or billing help** | [hoody.com/contact](https://hoody.com/contact) |
| **Bugs** | [GitHub Issues](https://github.com/HoodyNetwork/hoody-sdk/issues) |
| **Security reports** | Privately via [GitHub security advisories](https://github.com/HoodyNetwork/hoody-sdk/security/advisories/new) ([policy](./SECURITY.md)) |
| **License** | Apache-2.0 ([LICENSE](./LICENSE)) |
