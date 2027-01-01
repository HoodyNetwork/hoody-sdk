> _**SDK skill · `tunnel` namespace** · ~3,930 tokens · hoody-sdk v1.0.12_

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

- The SDK on the machine that has the service: Bun 1.3+ or Node 22.19+ (`serve` is Bun-only).

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

## Common workflows

### 1. Show a local website to somebody (EXPOSE)

**Anyone who has the link can open the site: only on the person's explicit yes to this service.** It ends when the command ends.

```typescript
const box = await client.withComputer(computerId);      // in a process on the machine where the site runs
const t = await box.tunnel.expose({ computerPort: 0, to: { host: 'localhost', port: 3000 } });      // 0 = any free computer port
console.log(t.publicUrl, t.bind.computerPort);
const alias = await client.api.proxy.aliases.create({ computer_id: computerId, program: 'http', port: t.bind.computerPort,
  expires_at: new Date(Date.now() + 3_600_000).toISOString() });      // one hour; the alias outlives the tunnel and opens whatever listens on that port
console.log(alias.data.url);      // the address to give away
// later: await t.close(); await client.api.proxy.aliases.disable(alias.data.id!);
```
`publicUrl` holds the computer's id, and whoever knows that address can open the computer's terminal and files unless access rules forbid it: give anyone but the owner only the alias URL. `box.tunnel.serve({ computerPort: 0, fetch })` publishes a handler without a local server.

Open the link once yourself before you hand it over; a dev server may refuse unknown host names (Vite: `server.allowedHosts`). Never make an alias with program `tunnel` for others: it controls all tunnels of the computer. **With a password:** set it before you start, see `SKILL-SDK.md § Proxy URLs` ("How to gate"); it closes the computer's other `http` ports too.

### 2. Use a local service inside the computer (PULL)

```typescript
const p = await box.tunnel.pull({ computerPort: 5432, to: { host: 'localhost', port: 5432 } });      // 127.0.0.1:5432 in the computer
// later: await p.close();
```

Every program in the computer can use it. From outside it does not answer, also not at the computer's `-http-<port>` URL (use EXPOSE for that), but whoever can open the computer's terminal reaches it from there. `PORT_IN_USE`: something in the computer already listens there, so take another port and set the program to it.

### 3. See the tunnels of a computer, close one

**Closing cuts off whoever uses it: only a session you opened or one the person named.**

```typescript
const { bindings } = (await box.tunnel.bindings.list()).data!;      // sessionId, mode, bindAddr, port
const { sessions } = (await box.tunnel.sessions.list()).data!;      // sessionId, peerAddr, activeStreams, maxStreams, bindings
// sid: the one you chose from these lists
// await box.tunnel.sessions.close(sid);
```

The answer to a close is `202`: it has begun. List again before you use the port. A session whose machine dropped off stands only in the bindings list, for up to 60 seconds, and can be closed the same way. `peerAddr` does not tell you the machine: it can be a proxy's address, and several sessions can share it. Choose by session id and port.

### 4. Health and numbers

`tunnel.kit.getHealth` (is the kit there), `tunnel.list` (sessions, bindings, `orphanedSessions`, `totalStreams`, `fdPermitsAvailable`), `tunnel.kit.getMetrics` (Prometheus text: `hoody_tunnel_sessions_active`, `hoody_tunnel_bindings_active` per kind and mode, `hoody_tunnel_fd_permits_available`). No tunnel is an empty list; an HTML page or a `502` means the kit itself does not answer. For a scraper make an alias pinned to the metrics path, because an open one hands out control of all tunnels: `client.api.proxy.aliases.create({ computer_id: C, program: 'tunnel', target_path: '/api/v1/tunnel/metrics', allow_path_override: false })`.

## Quirks & gotchas

- **A dropped connection is not picked up by itself**: `keepTunnelAlive` does it, for up to 60 seconds (`resumeWindowMs`); by hand: `resumeTunnelExpose` / `resumeTunnelPull` with `sessionId`. Meanwhile visitors get `503` with `Retry-After: 5`; new connections to a PULL port are refused. A clean end frees the port at once.
- **Ports.** `0` takes a free one (`computerPort` must be there); 1–79 are refused; 80–1023 work on Hoody computers.
- **Taking over a port** (`takeover: true`) cuts off the visitors of the tunnel that has it, and exists for EXPOSE only. The driver that lost it gets `{ bindId, reason }` in `TunnelSession.onBindRevoked`; `reason` is free text, and the notice can be lost.
- **HTTP/1.1, WebSocket and TCP only, no UDP.**
- **At the stream limit** (`activeStreams` = `maxStreams`) a visitor gets `503`, `Retry-After: 1` and `max streams exceeded`; a PULL connection is just dropped.
- **Rules of the computer's proxy count for an exposed port too.** It has no service name, so its access is decided by the `http`/`https` cell, then `*`. A password group with access is enough to close it to others; a token, JWT or IP group closes nothing while the default policy is `allow`, and `deny` closes every other link, the owner's too: only when the person asked for it.
- **Proxy hooks run on the kit's own address (service `tunnel`), never on visitors of an exposed port.** A hook that matches `/api/v1/tunnel/connect`, or has no path at all, stops every tunnel with a 403 (`WebSocket upgrades are not supported on a path covered by a proxy hook`): give it a path such as `/api/v1/tunnel/sessions*`. To create a rule, read the computer's hooks for their current ETag, then call `client.api.computers.proxy.createHook(computerId, 'tunnel', { match, script, timeout?, applies_to?, position? }, { ifMatch: 'file:v<N>' })` with that ETag (without `ifMatch` it throws a `ValidationError`): `position` controls where it is inserted, and `applies_to.groups` runs the rule only for requests from those permission groups. For a script saved with `scripts.write` under a plain name also give `execId: '1'` in `script`: without it every matched request answers 404 `hook target not found`.
- **Logs:** `proxyLogs` with service name `tunnel` shows the kit's own traffic; visitors of an exposed port are logged without that name.
- **No public URL in the answer?** It is built from the tunnel address `<project>-<computer>-tunnel-<n>.<server>.<domain>`: the exposed port is `https://<project>-<computer>-http-<port>.<server>.<domain>`. On another kind of address it is missing, and the tunnel works all the same.
- `box.tunnel.*` uses the client's address and `kitAuth`. The package-root `exposeTunnel` / `pullTunnel` / `serveTunnel` have no client: pass `url` or `computer` (the tunnel kit's host name or URL), and `kitAuth` when the kit is gated. There is no generated method for `GET /api/v1/tunnel/connect`; `TunnelSession` is the low-level form (`resumeSessionId`).
- On Node versions with CVE-2026-12151 (before 22.23.0, all of 23 and 25, 24 before 24.17.0, 26 before 26.3.1) and where there is no global `WebSocket`, the bundled `ws` package is used.
- **For somebody who writes their own client:** `/connect` speaks `hoody-tunnel.v1` (one socket) and `hoody-tunnel.v2` (1–16 sockets; losing the first ends the session, losing another ends only its streams); `isV2` tells which. Both resume with `resume.sessionId` in HELLO. HELLO must come within 5 s, and at most 32 connections may wait for it. A session with no streams and no bindings is closed when idle. A lost port is told by frame `0x40` and by `RESET` with the number `13`, both best effort; when the control queue is full the session ends with GOAWAY `14` (`control lane saturated on stream RESET`).

## Common errors

- `ALREADY_BOUND`: another tunnel has the port. Take another port, or wait 60 s if it is your own dropped one. Take it over only when it is yours or the person named it.
- `PORT_IN_USE`: a program in the computer listens there, or another tunnel, also your own broken one (60 s, longer when the kit notices the break late); take another port. `RESERVED_PORT`, `PRIVILEGED_PORT`, `INVALID_PORT` (not 0–65535): the same.
- `INVALID_KIND`: a takeover asked for on PULL, or a kind and mode that do not go together. `INVALID_HOST`: PULL binds to loopback only. `BIND_CAP_EXCEEDED`: too many ports. `RESOURCE_EXHAUSTED`: open a new session. `UPGRADE_REQUIRED`: the driver is too old. `INVALID_BIND_REF`, `INTERNAL`: a fault in the driver or the kit.
- `404 SESSION_NOT_FOUND` on a close: it is gone already, do not repeat. `400 INVALID_GRACE_MS`: `grace_ms` is a whole number from 0 to 5000 (default 50), the time to say goodbye, not a drain.
- A bare `403`: the kit is reached only through its URL, not from inside by address.
- On connect: `400` = missing or unknown subprotocol; close `1002` = HELLO refused; closed without a word = HELLO too late, or too many waiting. `GOAWAY` with `code` `10`: `session idle timeout` (open a new one) or `pong timeout` (resume while the port is still held). Compare with the exported `TunnelResetCode` (`IdleTimeout`, `BindTakeover`).

## Related namespaces

- `proxyLogs` — who called.
- `api` — access rules, hooks and `proxy.aliases.*`.
- `exec` — HTTP handlers inside the computer. `curl` — outbound HTTP. `browser` — Chromium. `daemon` — keep a process running.

## Reference

**Accessor:** `client.tunnel`  |  **Import:** `import * as tunnel from 'hoody-sdk/tunnel'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.tunnel.bindings.list()` returns `Promise<TunnelBindingsListResponse>`.

### `client.tunnel` (4) — Tunnel control plane (WebSocket + health + management)

#### `list` — List all active tunnels (combined sessions + bindings)

```typescript
client.tunnel.list()
```

**HTTP:** `GET /api/v1/tunnel/tunnels`
**CLI:** `hoody tunnel list`

---

#### `expose` — Expose a local HTTP / WebSocket service on a computer port.

```typescript
client.tunnel.expose(opts: ScopedTunnelExposeOptions)
```

**Returns:** `Promise<TunnelHandle>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.
**Needs a computer-scoped client:** call it on `await client.withComputer(computer)`; on a client that is not computer-scoped it throws.

---

#### `pull` — Bind a computer-loopback port to a local TCP service.

```typescript
client.tunnel.pull(opts: ScopedTunnelPullOptions)
```

**Returns:** `Promise<TunnelHandle>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.
**Needs a computer-scoped client:** call it on `await client.withComputer(computer)`; on a client that is not computer-scoped it throws.

---

#### `serve` — Run a `fetch` handler locally (Bun only) and expose it on a computer port.

```typescript
client.tunnel.serve(opts: ScopedTunnelServeOptions)
```

**Returns:** `Promise<TunnelHandle & { url: string }>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.
**Needs a computer-scoped client:** call it on `await client.withComputer(computer)`; on a client that is not computer-scoped it throws.

---

### `client.tunnel.kit` (2) — Tunnel control plane (WebSocket + health + management)

#### `getHealth` — Kit health

```typescript
client.tunnel.kit.getHealth()
```

**HTTP:** `GET /api/v1/tunnel/health`
**CLI:** `hoody tunnel health`

---

#### `getMetrics` — Prometheus metrics

```typescript
client.tunnel.kit.getMetrics()
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/tunnel/metrics`
**CLI:** `hoody tunnel metrics`

---

### `client.tunnel.sessions` (2) — Active tunnel sessions (control plane)

#### `close` — Terminate an active tunnel session

```typescript
client.tunnel.sessions.close(session_id: string, options?: { grace_ms?: number })
```

| Parameter | In | Description |
|---|---|---|
| `session_id` | path | Session ID as returned by GET /api/v1/tunnel/sessions |
| `grace_ms` | query | Time in ms the kit spends sending a best-effort GOAWAY before it closes the session (0-5000, default 50); streams are not drained. |

**HTTP:** `DELETE /api/v1/tunnel/sessions/{session_id}`
**CLI:** `hoody tunnel sessions close <session-id>`

---

#### `list` — List active tunnel sessions

```typescript
client.tunnel.sessions.list()
```

**HTTP:** `GET /api/v1/tunnel/sessions`
**CLI:** `hoody tunnel sessions list`

---

### `client.tunnel.bindings` (1) — Active URL/port bindings exposed by sessions

#### `list` — List active bindings across all sessions

```typescript
client.tunnel.bindings.list()
```

**HTTP:** `GET /api/v1/tunnel/bindings`
**CLI:** `hoody tunnel bindings list`

