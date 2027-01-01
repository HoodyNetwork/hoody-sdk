> _**HTTP skill · `tunnel` namespace** · ~2,648 tokens · hoody-sdk v1.0.12_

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

- Opening a tunnel has no HTTP form: use the CLI (`hoody tunnel expose` / `hoody tunnel pull`) or the SDK on the machine that has the service. The HTTP routes here look at tunnels that exist and close them.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

## Common workflows

### 1. Show a local website to somebody (EXPOSE)

**Anyone who has the link can open the site: only on the person's explicit yes to this service.** It ends when the command ends.

Opened with the CLI or the SDK (Prerequisites). The address it prints holds the computer's id, and whoever knows it can open the computer's terminal and files unless access rules forbid it. For anyone but the owner make a short address and give only that: `POST /api/v1/proxy/aliases` with `{"computer_id":"<computer-id>","program":"http","port":<computer port>,"expires_at":"<end, in UTC, like 2026-12-25T18:00:00Z>"}`; the address is `.data.url` of the answer. It outlives the tunnel: until its end time it opens whatever listens on that computer port. Off before that: `PATCH /api/v1/proxy/aliases/{id}/state` with `{"enabled":false}`, normally within seconds; when `message` says that the server has not confirmed the change yet, the address still opens. Check from outside.

Open the link once yourself before you hand it over; a dev server may refuse unknown host names (Vite: `server.allowedHosts`). Never make an alias with program `tunnel` for others: it controls all tunnels of the computer. **With a password:** set it before you start, see `SKILL-HTTP.md § Proxy URLs` ("How to gate"); it closes the computer's other `http` ports too.

### 2. Use a local service inside the computer (PULL)

Opened with the CLI or the SDK (Prerequisites).

Every program in the computer can use it. From outside it does not answer, also not at the computer's `-http-<port>` URL (use EXPOSE for that), but whoever can open the computer's terminal reaches it from there. `PORT_IN_USE`: something in the computer already listens there, so take another port and set the program to it.

### 3. See the tunnels of a computer, close one

**Closing cuts off whoever uses it: only a session you opened or one the person named.**

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com/api/v1/tunnel"      # P, C, N: project id, computer id, server name (GET /api/v1/computers/{id})
curl -sf "$KIT/bindings" | jq -c '.bindings[] | {sessionId, mode, bindAddr, port}'      # which ports, whose session
curl -sf "$KIT/sessions" | jq -c '.sessions[] | {sessionId, peerAddr, activeStreams, maxStreams, bindings}'
# SID: the one you chose from these lists
# curl -sf -X DELETE "$KIT/sessions/$SID"
```

The answer to a close is `202`: it has begun. List again before you use the port. A session whose machine dropped off stands only in the bindings list, for up to 60 seconds, and can be closed the same way. `peerAddr` does not tell you the machine: it can be a proxy's address, and several sessions can share it. Choose by session id and port.

### 4. Health and numbers

`GET /api/v1/tunnel/health` (is the kit there), `GET /api/v1/tunnel/tunnels` (sessions, bindings, `orphanedSessions`, `totalStreams`, `fdPermitsAvailable`), `GET /api/v1/tunnel/metrics` (Prometheus text: `hoody_tunnel_sessions_active`, `hoody_tunnel_bindings_active` per kind and mode, `hoody_tunnel_fd_permits_available`). No tunnel is an empty list; an HTML page or a `502` means the kit itself does not answer. For a scraper make an alias pinned to the metrics path, because an open one hands out control of all tunnels: `POST /api/v1/proxy/aliases` with `{"computer_id":"<computer-id>","program":"tunnel","target_path":"/api/v1/tunnel/metrics","allow_path_override":false}`.

## Quirks & gotchas

- **A dropped connection is picked up again by the CLI** for up to 60 seconds; after that the tunnel is over. Meanwhile visitors get `503` with `Retry-After: 5`; new connections to a PULL port are refused. A clean end frees the port at once.
- **Ports.** `0` or none takes a free one; 1–79 are refused; 80–1023 work on Hoody computers.
- **Taking over a port** (`takeover:true`) cuts off the visitors of the tunnel that has it, and exists for EXPOSE only.
- **HTTP/1.1, WebSocket and TCP only, no UDP.**
- **At the stream limit** (`activeStreams` = `maxStreams`) a visitor gets `503`, `Retry-After: 1` and `max streams exceeded`; a PULL connection is just dropped.
- **Rules of the computer's proxy count for an exposed port too.** It has no service name, so its access is decided by the `http`/`https` cell, then `*`. A password group with access is enough to close it to others; a token, JWT or IP group closes nothing while the default policy is `allow`, and `deny` closes every other link, the owner's too: only when the person asked for it.
- **Proxy hooks run on the kit's own address (service `tunnel`), never on visitors of an exposed port.** A hook that matches `/api/v1/tunnel/connect`, or has no path at all, stops every tunnel with a 403 (`WebSocket upgrades are not supported on a path covered by a proxy hook`): give it a path such as `/api/v1/tunnel/sessions*`. To create a rule, read the computer's hooks for their current ETag, then add the rule with that ETag in an `If-Match: file:v<N>` header (without it the answer is `428`) and the body `{ match, script, timeout?, applies_to?, position? }`: `position` controls where it is inserted, and `applies_to.groups` runs the rule only for requests from those permission groups. For a script saved with `POST /api/v1/exec/scripts/write` under a plain name also give `"execId":"1"` in `script`: without it every matched request answers 404 `hook target not found`.
- **Logs:** `proxyLogs` with service name `tunnel` shows the kit's own traffic; visitors of an exposed port are logged without that name.
- **No public URL in the answer?** It is built from the tunnel address `<project>-<computer>-tunnel-<n>.<server>.<domain>`: the exposed port is `https://<project>-<computer>-http-<port>.<server>.<domain>`. On another kind of address it is missing, and the tunnel works all the same.
- **For somebody who writes their own client:** `/connect` speaks `hoody-tunnel.v1` (one socket) and `hoody-tunnel.v2` (1–16 sockets; losing the first ends the session, losing another ends only its streams); `isV2` tells which. Both resume with `resume.sessionId` in HELLO. HELLO must come within 5 s, and at most 32 connections may wait for it. A session with no streams and no bindings is closed when idle. A lost port is told by frame `0x40` and by `RESET` with the number `13`, both best effort; when the control queue is full the session ends with GOAWAY `14` (`control lane saturated on stream RESET`).

## Common errors

- `ALREADY_BOUND`: another tunnel has the port. Take another port, or wait 60 s if it is your own dropped one. Take it over only when it is yours or the person named it.
- `PORT_IN_USE`: a program in the computer listens there, or another tunnel, also your own broken one (60 s, longer when the kit notices the break late); take another port. `RESERVED_PORT`, `PRIVILEGED_PORT`, `INVALID_PORT` (not 0–65535): the same.
- `INVALID_KIND`: a takeover asked for on PULL, or a kind and mode that do not go together. `INVALID_HOST`: PULL binds to loopback only. `BIND_CAP_EXCEEDED`: too many ports. `RESOURCE_EXHAUSTED`: open a new session. `UPGRADE_REQUIRED`: the driver is too old. `INVALID_BIND_REF`, `INTERNAL`: a fault in the driver or the kit.
- `404 SESSION_NOT_FOUND` on a close: it is gone already, do not repeat. `400 INVALID_GRACE_MS`: `grace_ms` is a whole number from 0 to 5000 (default 50), the time to say goodbye, not a drain.
- A bare `403`: the kit is reached only through its URL, not from inside by address.
- On connect: `400` = missing or unknown subprotocol; close `1002` = HELLO refused; closed without a word = HELLO too late, or too many waiting. `GOAWAY` with `code` `10`: `session idle timeout` (open a new one) or `pong timeout` (resume while the port is still held).

## Related namespaces

- `proxyLogs` — who called.
- `api` — access rules, hooks and `* /api/v1/proxy/aliases*`.
- `exec` — HTTP handlers inside the computer. `curl` — outbound HTTP. `browser` — Chromium. `daemon` — keep a process running.

## Reference

### `bindings` (1) — Active URL/port bindings exposed by sessions

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/tunnel/bindings` | List active bindings across all sessions |  |

### `kit` (3) — Tunnel control plane (WebSocket + health + management)

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/tunnel/health` | Kit health |  |
| `GET /api/v1/tunnel/metrics` | Prometheus metrics |  |
| `GET /api/v1/tunnel/connect` | Tunnel WebSocket control plane | `H:Sec-WebSocket-Protocol*` |

**Param notes:**

- `Sec-WebSocket-Protocol` — Required. Comma-separated subprotocols to offer, in preference order: `hoody-tunnel.v2`, `hoody-tunnel.v1`, or `hoody-tunnel.v2, hoody-tunnel.v1`.

### `sessions` (2) — Active tunnel sessions (control plane)

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/tunnel/sessions/{session_id}` | Terminate an active tunnel session | `?grace_ms` |
| `GET /api/v1/tunnel/sessions` | List active tunnel sessions |  |

**Param notes:**

- `grace_ms` — Time in ms the kit spends sending a best-effort GOAWAY before it closes the session (0-5000, default 50); streams are not drained.

### `tunnel` (1) — Tunnel control plane (WebSocket + health + management)

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/tunnel/tunnels` | List all active tunnels (combined sessions + bindings) |  |

