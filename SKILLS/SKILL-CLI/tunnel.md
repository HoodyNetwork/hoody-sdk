> _**CLI skill · `tunnel` namespace** · ~2,782 tokens · hoody-sdk v1.0.12_

# `tunnel` — reverse tunnels for HTTP/WS/TCP via computer relay

## Purpose

Connects a service on the person's own machine with a Hoody computer. **EXPOSE** gives a local website a public URL on the computer's address (like ngrok). **PULL** makes a local TCP service, such as a database, answer on `127.0.0.1:<port>` inside the computer. Both work only while the process that opened them runs.

## When to use

- Show a website that runs on the person's own device to somebody (HTTP/1.1 and WebSocket).
- Let programs in the computer reach a database or another TCP service on that device.
- See which tunnels a computer has, and close one.

## When NOT to use

Computer-hosted HTTP → `exec`, browser → `browser`, one-shot HTTP → `curl`, edge logs → `proxyLogs`, a whole folder of their device in the computer → `files` (`hoody share`), their device's internet address for the computer → `egress`.

## Prerequisites

- `hoody` installed and logged in on the machine that has the service.

## Capability URL

→ See `SKILL-CLI.md § Proxy URLs`.

## Common workflows

### 1. Show a local website to somebody (EXPOSE)

**Anyone who has the link can open the site: only on the person's explicit yes to this service.** It ends when the command ends.

```bash
# On the machine where the site runs (here on port 3000). --port is the computer port; without it a free one is taken and printed.
hoody -c <computerId> tunnel expose 3000 --port 3000      # prints the public URL; runs until Ctrl+C (on Linux `timeout 1h` in front ends it after an hour)
```
The printed URL holds the computer's id, and whoever knows that address can open the computer's terminal and files unless access rules forbid it. For anyone but the owner make a short address, in a second shell while the tunnel runs, and give only that:

```bash
hoody proxy aliases create --computer-id <computerId> --program http --port 3000 --expires-at "<end, in UTC, like 2026-12-25T18:00:00Z>" -o json   # the address is `url` in the answer
```
The short address outlives the tunnel: until its end time it opens whatever listens on that computer port. Off before that: `hoody proxy aliases disable <aliasId>`, normally within seconds; check from outside that it no longer opens.

Open the link once yourself before you hand it over; a dev server may refuse unknown host names (Vite: `server.allowedHosts`). Never make an alias with program `tunnel` for others: it controls all tunnels of the computer. **With a password:** set it before you start, see `SKILL-CLI.md § Proxy URLs` ("How to gate"); it closes the computer's other `http` ports too.

### 2. Use a local service inside the computer (PULL)

```bash
# On the machine where Postgres runs; it answers in the computer on 127.0.0.1:5432 while this runs
hoody -c <computerId> tunnel pull 5432 --port 5432
```
Without `--port` a free computer port is taken and printed.

Every program in the computer can use it. From outside it does not answer, also not at the computer's `-http-<port>` URL (use EXPOSE for that), but whoever can open the computer's terminal reaches it from there. `PORT_IN_USE`: something in the computer already listens there, so take another port and set the program to it.

### 3. See the tunnels of a computer, close one

**Closing cuts off whoever uses it: only a session you opened or one the person named.**

```bash
hoody -c <computerId> tunnel bindings list -o json | jq -c '.bindings[] | {sessionId, mode, bindAddr, port}'      # which ports, whose session
hoody -c <computerId> tunnel sessions list -o json | jq -c '.sessions[] | {sessionId, peerAddr, activeStreams, maxStreams, bindings}'
# SID: the one you chose from these lists
# hoody -c <computerId> tunnel sessions close "$SID" -y
```

The answer to a close is `202`: it has begun. List again before you use the port. A session whose machine dropped off stands only in the bindings list, for up to 60 seconds, and can be closed the same way. `peerAddr` does not tell you the machine: it can be a proxy's address, and several sessions can share it. Choose by session id and port.

### 4. Health and numbers

`hoody tunnel health` (is the kit there), `hoody tunnel list` (sessions, bindings, `orphanedSessions`, `totalStreams`, `fdPermitsAvailable`), `hoody tunnel metrics` (Prometheus text: `hoody_tunnel_sessions_active`, `hoody_tunnel_bindings_active` per kind and mode, `hoody_tunnel_fd_permits_available`). No tunnel is an empty list; an HTML page or a `502` means the kit itself does not answer. For a scraper make an alias pinned to the metrics path, because an open one hands out control of all tunnels: `hoody proxy aliases create --computer-id "$C" --program tunnel --target-path /api/v1/tunnel/metrics --no-allow-path-override`.

## Quirks & gotchas

- **A dropped connection is picked up again by itself** for up to 60 seconds; after that the command exits with code 1: start it again. Meanwhile visitors get `503` with `Retry-After: 5`; new connections to a PULL port are refused. A clean end frees the port at once.
- **Ports.** `0` or none takes a free one; 1–79 are refused; 80–1023 work on Hoody computers.
- **Taking over a port** (`hoody tunnel expose` with `--takeover`) cuts off the visitors of the tunnel that has it, and exists for EXPOSE only. The other side's `hoody tunnel expose` then exits with code 1 and says so.
- **HTTP/1.1, WebSocket and TCP only, no UDP.**
- **At the stream limit** (`activeStreams` = `maxStreams`) a visitor gets `503`, `Retry-After: 1` and `max streams exceeded`; a PULL connection is just dropped.
- **Rules of the computer's proxy count for an exposed port too.** It has no service name, so its access is decided by the `http`/`https` cell, then `*`. A password group with access is enough to close it to others; a token, JWT or IP group closes nothing while the default policy is `allow`, and `deny` closes every other link, the owner's too: only when the person asked for it.
- **Proxy hooks run on the kit's own address (service `tunnel`), never on visitors of an exposed port.** A hook that matches `/api/v1/tunnel/connect`, or has no path at all, stops every tunnel with a 403 (`WebSocket upgrades are not supported on a path covered by a proxy hook`): give it a path such as `/api/v1/tunnel/sessions*`. To create a rule, read the current ETag with `hoody -c "$C" computers proxy hooks list tunnel -o json`, then run `hoody -c "$C" computers proxy hooks create tunnel --match-path '/api/v1/tunnel/sessions*' --if-match file:v<N> --script-path <path>` with any of `--match-method`, `--match-headers`, `--timeout`, `--applies-to-groups` (runs the rule only for requests from those permission groups) and `--position` (where it is inserted). For a script saved with `hoody exec scripts write` under a plain name also give `--script-exec-id 1`: without it every matched request answers 404 `hook target not found`.
- **Logs:** `proxyLogs` with service name `tunnel` shows the kit's own traffic; visitors of an exposed port are logged without that name.
- **No public URL in the answer?** It is built from the tunnel address `<project>-<computer>-tunnel-<n>.<server>.<domain>`: the exposed port is `https://<project>-<computer>-http-<port>.<server>.<domain>`. On another kind of address it is missing, and the tunnel works all the same.
- **For somebody who writes their own client:** `/connect` speaks `hoody-tunnel.v1` (one socket) and `hoody-tunnel.v2` (1–16 sockets; losing the first ends the session, losing another ends only its streams); `isV2` tells which. Both resume with `resume.sessionId` in HELLO. HELLO must come within 5 s, and at most 32 connections may wait for it. A session with no streams and no bindings is closed when idle. A lost port is told by frame `0x40` and by `RESET` with the number `13`, both best effort; when the control queue is full the session ends with GOAWAY `14` (`control lane saturated on stream RESET`).

## Common errors

- `ALREADY_BOUND`: another tunnel has the port. Take another port, or wait 60 s if it is your own dropped one. Take it over only when it is yours or the person named it.
- `PORT_IN_USE`: a program in the computer listens there, or another tunnel, also your own broken one (60 s, longer when the kit notices the break late); take another port. `RESERVED_PORT`, `PRIVILEGED_PORT`, `INVALID_PORT` (not 0–65535): the same.
- `INVALID_KIND`: a takeover asked for on PULL, or a kind and mode that do not go together. `INVALID_HOST`: PULL binds to loopback only. `BIND_CAP_EXCEEDED`: too many ports. `RESOURCE_EXHAUSTED`: open a new session. `UPGRADE_REQUIRED`: the driver is too old. `INVALID_BIND_REF`, `INTERNAL`: a fault in the driver or the kit.
- `404 SESSION_NOT_FOUND` on a close: it is gone already, do not repeat. `400 INVALID_GRACE_MS`: `--grace-ms` is a whole number from 0 to 5000 (default 50), the time to say goodbye, not a drain.
- A bare `403`: the kit is reached only through its URL, not from inside by address.
- On connect: `400` = missing or unknown subprotocol; close `1002` = HELLO refused; closed without a word = HELLO too late, or too many waiting. `GOAWAY` with `code` `10`: `session idle timeout` (open a new one) or `pong timeout` (resume while the port is still held).

## Related namespaces

- `proxyLogs` — who called.
- `api` — access rules, hooks and `hoody proxy aliases create|list|get|update|delete|enable|disable *`.
- `exec` — HTTP handlers inside the computer. `curl` — outbound HTTP. `browser` — Chromium. `daemon` — keep a process running.

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody tunnel` (8) — Reverse tunnels — expose HTTP/WS/TCP services online via computer relay

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody tunnel bindings list` | read | List active bindings across all sessions | `tunnel.bindings.list` | `hoody tunnel bindings list` |
| `hoody tunnel expose` | action | Expose a local service to the internet through the computer (long-running, Ctrl+C to stop) | `tunnel.expose` | `hoody tunnel expose 3000` |
| `hoody tunnel health` | read | Tunnel kit health | `tunnel.kit.getHealth` | `hoody tunnel health` |
| `hoody tunnel list` | read | List all active tunnels (combined sessions + bindings) | `tunnel.list` | `hoody tunnel list` |
| `hoody tunnel metrics` | read | Prometheus metrics for the tunnel kit | `tunnel.kit.getMetrics` | `hoody tunnel metrics` |
| `hoody tunnel pull` | action | Pull a TCP service from local machine into the computer loopback (long-running, Ctrl+C to stop) | `tunnel.pull` | `hoody tunnel pull 5432 --port 5432` |
| `hoody tunnel sessions close` | destructive | Terminate an active tunnel session | `tunnel.sessions.close` | `hoody tunnel sessions close S-3f7a91c2-e8b4-4d6f-9a1b-2c3d4e5f6a7b --grace-ms 100` |
| `hoody tunnel sessions list` | read | List active tunnel sessions | `tunnel.sessions.list` | `hoody tunnel sessions list` |

