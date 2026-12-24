> _**HTTP skill · `tunnel` namespace** · ~6,688 tokens · hoody-sdk v1.0.8_

# `tunnel` — reverse tunnels for HTTP/WS/TCP via computer relay

## Purpose

**Mental model: ngrok, but built into every computer, with the rest of the platform glued in for free.** Same job — reverse tunnel laptop ↔ computer — but the public URL lives on the computer's own `*.computers.hoody.com` host, so it inherits everything the proxy already does:

- **Capability gates** (`* /api/v1/computers/{id}/proxy/permissions*`) — Password / Token / JWT / IP groups can gate the tunnel URLs like any other computer URL: a password group as soon as it is granted access, a Token / JWT / IP group only once the computer's default policy denies everyone else, too (see Workflow 3).
- **Request hooks (MITM)** — hook rules (`POST /api/v1/computers/{id}/proxy/hooks/{service}`, `GET /api/v1/computers/{id}/proxy/hooks`, …) apply to the kit's own admin URL (service key `tunnel`); a hook whose match covers `/api/v1/tunnel/connect` makes the proxy refuse the tunnel's WebSocket upgrade with a 403 (WebSocket upgrades are not supported on a hooked path), so exclude that path. An exposed application is reached on its own port, which has no service name, so hooks do not run on that visitor traffic.
- **Proxy logs** — requests through the proxy, including tunnel traffic, can appear in `* /_logs*` (status, latency, source IP), subject to the computer's logging configuration and exclusions.
- **Friendly aliases** — for an exposed application, create an alias with `program: 'http'` and `port` set to the computer port the EXPOSE bind was given, so the public URL hides `computerId`. Do not make an alias with `program: 'tunnel'` for others: that address controls all tunnels of the computer.

Two surfaces:
- **EXPOSE**: publish laptop HTTP/1.1 (+WS) on computer's public domain. (ngrok `http`) The URL is open to anyone who has it unless a rule says otherwise: expose a service only on the person's explicit yes to this exposure and its scope.
- **PULL**: project laptop TCP onto computer loopback. (ngrok `tcp` reverse) Every program in the computer can then use it, and a pulled HTTP service also answers at the computer's public `-http-<port>` URL unless a rule stands against it.

Each surface has:
- **Data plane** (open the tunnel) — long-running WebSocket process. Lives in a separate driver (see Quirks).
- **Control plane** (inspect / kill) — short request/response: `GET /api/v1/tunnel/tunnels`, `GET /api/v1/tunnel/sessions`, `GET /api/v1/tunnel/bindings`, `GET /api/v1/tunnel/metrics`, `GET /api/v1/tunnel/health`, `DELETE /api/v1/tunnel/sessions/{session_id}`.

## When to use

- Publish laptop HTTP/WS on `*.computers.hoody.com`.
- Project laptop TCP onto computer `127.0.0.1:<port>`.
- Inspect, scrape metrics, kill sessions.

## When NOT to use

Computer-hosted HTTP → `exec`, browser → `browser`, one-shot HTTP → `curl`, edge logs → `proxyLogs`.

## Prerequisites

- `hoody-tunnel` kit running; base port reserved.
- The kit returns a `BIND_OK.publicUrl` only when the deployment sets a public URL pattern. When it is absent and the tunnel URL has the expected `<project>-<computer>-tunnel-<n>.<server>.<domain>` host shape, the SDK and CLI derive the exposed port URL as `https://<project>-<computer>-http-<port>.<server>.<domain>`.

## Capability URL

→ See `SKILL-HTTP.md § Proxy URLs`.

## Common workflows

### 1. Inspect

`GET /api/v1/tunnel/tunnels` → sessions, bindings, streams, orphans, FD budget. Drill via `GET /api/v1/tunnel/sessions` / `GET /api/v1/tunnel/bindings`. `GET /api/v1/tunnel/health`; `GET /api/v1/tunnel/metrics` → Prometheus.

### 2. Kill stuck session

1. Live session: `GET /api/v1/tunnel/sessions` → `sessionId`. A parked orphan (counted in `GET /api/v1/tunnel/tunnels` `orphanedSessions`) is never in `GET /api/v1/tunnel/sessions`: take its `sessionId` from the `GET /api/v1/tunnel/bindings` rows you mean to drop. An id absent from `GET /api/v1/tunnel/sessions` is a candidate, but both lists can change between requests.
2. `DELETE /api/v1/tunnel/sessions/{session_id}` with `grace_ms` 0–5000 (default 50). Returns `202`. Live → GOAWAY then close; orphans drop now (parking skipped).
3. Re-list before re-binding: `GET /api/v1/tunnel/sessions` for a live session, `GET /api/v1/tunnel/bindings` for an orphan (teardown is asynchronous, so its rows can linger briefly).

### 3. MITM / log / gate the tunnel

Tunnel traffic flows through the same proxy as every other kit URL, so:

- **Logs** (subject to the computer's logging configuration and exclusions; entries for the kit's admin/connect URL carry `serviceName` `tunnel`, while visitor traffic on an exposed port is reached through that port and does not carry the `tunnel` service name): the proxy-logs kit (`https://{P}-{C}-logs-1.{N}.computers.hoody.com`, a separate `-logs-` host) serves `GET /_logs` (one page of the logged requests that hit the computer: status, latency, source IP; 200 per call by default, at most 1000) and `GET /_logs/stream` (live SSE tail). Both `GET /_logs` and `GET /_logs/stream` honour `serviceName` server-side, before paging: use `?serviceName=tunnel` to select the kit's admin/connect traffic. (proxyLogs `list` filters include `serviceName`, `excludeService`, `path`, `status` / `minStatus` / `maxStatus`, `method`, `kind`, `source`, `traceId`, `sinceMs` / `untilMs`, with `limit` / `offset` / `afterId` / `beforeId` paging; there is no `program` filter.) No agent on the laptop needed.
- **Hooks (MITM)**: proxy hook rules registered under the `tunnel` service key (hooks are keyed by service name, per computer) inspect / rewrite / inject / block ordinary HTTP requests to the kit's admin endpoints. A rule matching `/api/v1/tunnel/connect` does not hook the tunnel: the proxy refuses a WebSocket upgrade on a hooked path with a 403 whose body says `WebSocket upgrades are not supported on a path covered by a proxy hook`, so exclude that path from hook matches or no tunnel can connect. A rule without a path matches every path, the connect path included, so always give it one, such as `/api/v1/tunnel/sessions*`. They do **not** run on visitor traffic to an exposed application: that traffic arrives on the exposed port, which carries no service name, and the proxy only hook-routes requests that have one. To create a rule, read the computer's hooks for their current ETag, then add the rule with that ETag in an `If-Match: file:v<N>` header (without it the answer is `428`) and the body `{ match, script, timeout?, applies_to?, position? }`: `position` controls where it is inserted, and `applies_to.groups` runs the rule only for requests from those permission groups. For a script saved with `POST /api/v1/exec/scripts/write` under a plain name also give `"execId":"1"` in `script`: without it every matched request answers 404 `hook target not found`. `match` can test only `method`, `path` and `headers`: there is no `program` field and no alias-hostname match.
- **Gates**: defining an authentication group (the computer proxy-permissions group endpoints of the Hoody API) does not gate anything by itself: the group starts with no access grants. A password group that is granted access is enough: everybody without the password then gets 401. A token, JWT or IP group with access still lets every other caller through while the computer's default policy is `allow`: that needs the default set to `deny`, which closes every other link without a grant of its own, the owner's included, so only when the person asked for it. An exposed port has no service name, so its route checks the matching protocol cell (`http`/`https`) first, where a grant or an explicit `false` decides, and only falls back to the `*` cell when there is no protocol cell; the laptop never has to handle the credential.

## Quirks & gotchas

- The data plane (expose / pull) is a long-running driver process, not a request/response call. Runtime: Bun 1.3+ or Node 22.19+ (the listening-server form is Bun-only). Where the runtime has no global `WebSocket`, the driver uses the bundled `ws` client. On Node releases whose built-in WebSocket is affected by CVE-2026-12151 (before 22.23.0, all of 23 and 25, 24 before 24.17.0, 26 before 26.3.1) the tunnel socket is opened with the `ws` package instead. The generated `tunnel` namespace covers only the read/observability + admin surface (`GET /api/v1/tunnel/health`, `GET /api/v1/tunnel/tunnels`, `GET /api/v1/tunnel/sessions`, `GET /api/v1/tunnel/bindings`, `GET /api/v1/tunnel/metrics`, `DELETE /api/v1/tunnel/sessions/{session_id}`) — the driver itself ships alongside it. It has no HTTP form: run it from the SDK (`exposeTunnel` / `pullTunnel`) or the CLI (`hoody tunnel expose` / `hoody tunnel pull`).
- `BIND_OK.publicUrl` is `null` when the deployment sets no public URL pattern; the bind still works. The SDK and CLI derive `handle.publicUrl` from the tunnel URL when its host has the expected `<project>-<computer>-tunnel-<n>.<server>.<domain>` shape; otherwise the derived URL is undefined. An alias with `program: 'http'` and `port` set to the exposed computer port can hide the computer ID.
- `grace_ms` capped at 5000ms; over → `400`.
- `computerPort: 0` requests an automatically allocated port; ports 1–79 are rejected; `80..=1023` work on Hoody computers, which allow privileged ports for expose and for pull.
- PULL loopback-only. EXPOSE has atomic takeover (`takeover:true`); the displaced owner gets a `RESET` frame on each stream of the old binding carrying the **numeric** code `13`, then a takeover notice: frame type `0x40`, whose JSON body is `{bindId, reason}` — `reason` is free text, so branch on the frame type, never on its wording. The takeover notice is best effort and can be dropped when the displaced owner's control queue is full. A `RESET` first tries the stream's own lane; if it must use the control queue and that queue is full, the `RESET` is not queued and the kit ends the displaced owner's whole session, attempting a GOAWAY with code `14` (`RESOURCE_EXHAUSTED`) and message `control lane saturated on stream RESET`. Do not rely on receiving either frame or the GOAWAY. Only a client that decodes the frames itself sees that notice. PULL takeover → `BIND_ERR` with `code:"INVALID_KIND"`.
- Idle reaping needs zero streams AND zero bindings. Orphans with parked bindings wait out the configured takeover grace (default 60 s; zero disables parking).
- v1 vs v2 subprotocols share `/connect` (`hoody-tunnel.v1` for single-WS sessions, `hoody-tunnel.v2` for multi-WS shard pools); `isV2` on `GET /api/v1/tunnel/sessions` reports the shape. Both subprotocols support graceful resume via `resume.sessionId` in HELLO; `isV2:false` does NOT mean "no resume".
- Multi-WS (v2) drop semantics: dropping the **primary** socket closes the whole session; dropping a **secondary** shard makes the driver close streams pinned to that shard while the kit detaches the shard and the session continues.
- Pre-auth connection cap defaults to 32; exceeding it closes the socket before HELLO (no explicit close code). HELLO timeout defaults to 5 s.
- **No UDP support.** EXPOSE is HTTP/1.1+WS only; PULL is TCP only.
- `GET /api/v1/tunnel/connect` is the WS-upgrade endpoint of the data plane. Opening a tunnel needs a WebSocket client that speaks the tunnel protocol (subprotocol, HELLO frame, resume); the HTTP recipes here manage tunnels that already exist.

## Common errors

- `404` on kill — session gone; no retry.
- `403` — Refused by the Source IP Guard: Hoody Kit programs are reached through their URLs only. The response is a bare 403.
- Upgrade `400` — missing/unsupported subprotocol; WS `1002` — HELLO rejected after upgrade; plain socket close — HELLO timeout or pre-auth cap reached.
- `BIND_ERR` codes: `ALREADY_BOUND` (EXPOSE: retry with `takeover:true`) — only against a tunnel of your own or one the person named, since it cuts that tunnel's visitors off; else take another port, or wait 60 s for a dropped session to let go; `PORT_IN_USE` (pick another port), `RESERVED_PORT`, `INVALID_HOST`, `PRIVILEGED_PORT`, `BIND_CAP_EXCEEDED`, `INVALID_KIND` (unsupported `(kind, mode)` combo, or `takeover:true` on PULL), `INTERNAL` (server-side, e.g. random-port exhaustion), `INVALID_PORT` (`computerPort` not an integer 0–65535), `UPGRADE_REQUIRED` (the BIND used the retired `containerPort` key: update the driver), `INVALID_BIND_REF`, `RESOURCE_EXHAUSTED` (bind ids spent: open a new session).
- `GOAWAY` on an idle or unanswered-PING session: the body is a JSON object whose `code` is a **number**, `10`, and whose `message` reads `session idle timeout` or `pong timeout`; its two other fields are always `0`. The takeover RESET below carries `13` (`0x000d`). Treat `message` as human-readable only. After an idle timeout open a fresh session (an idle-reaped session had no bindings, so nothing is parked for resume). After a pong timeout, resume via `resume.sessionId` only while the kit still holds the session's bindings in takeover grace; otherwise open a fresh session.
- `503`+`Retry-After:5` at visitor URL — orphan takeover-grace window. A session that ends without a deliberate client close parks its bindings (a killed driver, a lost network, a close code other than 1000, or the kit ending it after missed PONGs), provided it holds bindings, takeover grace is above zero and the parked-session cap has room; a client `GOAWAY`, a close frame with no code or code 1000 (what a clean driver close sends), or admin `DELETE /api/v1/tunnel/sessions/{session_id}` ends the session without parking.

## Related namespaces

- `proxyLogs` — tunnel traffic through the proxy can appear here, subject to the logging configuration; list and stream both honour `serviceName` (there is no `program` filter), and only the kit's admin/connect traffic carries `serviceName` `tunnel`.
- `api` — the hook routes (`POST /api/v1/computers/{id}/proxy/hooks/{service}`, `GET /api/v1/computers/{id}/proxy/hooks`, …: MITM rules for the kit's admin/connect URL), its permission methods (capability gates), `* /api/v1/proxy/aliases*` (friendly hostnames hiding `computerId`: `program: 'http'` plus `port` for an exposed application).
- `exec` — for one-off HTTP handlers hosted directly inside the computer (no laptop). `curl` — outbound HTTP from the computer. `browser` — full headless Chromium. `daemon` — supervise long-running processes.

## Examples

The `tunnel` namespace's REST operations cover the **observability + admin** surface — `GET /api/v1/tunnel/health`, `GET /api/v1/tunnel/tunnels`, `GET /api/v1/tunnel/sessions`, `GET /api/v1/tunnel/bindings`, `GET /api/v1/tunnel/metrics`, `DELETE /api/v1/tunnel/sessions/{session_id}`. The data plane (expose / pull) is a long-running WebSocket driver: it ships with this package (driver-only, no HTTP form) but is out of scope for these 7 examples, which assume *somebody else* (a teammate's tunnel session, your CI machine's session, a test rig) is currently holding the tunnel. You're the operator: inspecting it, scraping metrics, killing it. Set `P`, `C`, `N` (project id, computer id, server name) from `GET /api/v1/computers/{id}` first.

The admin endpoints serve independently of any session.

### 1. Health probe — kit alive

**Goal:** before any other call, confirm the tunnel kit is reachable and read its process statistics. It always reports `status: "ok"` when it answers and does not check tunnel capacity: for that, read `fdPermitsAvailable` from `GET /api/v1/tunnel/tunnels` (example #2) or the FD-permits metric (example #5). Response includes `pid`, `started`, `userAgent`, `fds` (Unix-only file-descriptor count when available), and `memory.rss`.

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com"
curl -sf "$KIT/api/v1/tunnel/health" | jq '{status, service, started, pid, fds, rss: .memory.rss}'
# {"status":"ok","service":"hoody-tunnel","started":"2026-05-05T22:00:11Z","pid":42,"fds":128,"rss":52428800}
```

If the response is HTML / `Error 502` instead of JSON, the kit base listener isn't reachable through the proxy (kit crashed / not installed / proxy mis-route) — the admin endpoints are designed to stay live independent of any active session. Lack of an active session shows up as `sessions: []`, not 502.

### 2. List every active tunnel — combined sessions + bindings + FD budget

**Goal:** "what's currently tunneling on this computer?" One call returns `sessions[]` (each with `peerAddr`, `protocol`, `connectionsGranted`, `activeStreams`, `exposeBindings[]`, `pullBindings[]`), `orphanedSessions` count, `totalStreams`, `totalBindings`, and `fdPermitsAvailable`.

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com"
curl -sf "$KIT/api/v1/tunnel/tunnels" | jq '{
  active: (.sessions | length),
  orphans: .orphanedSessions,
  streams: .totalStreams,
  binds: .totalBindings,
  fdBudget: .fdPermitsAvailable,
  ids: [.sessions[].sessionId]
}'
```

`GET /api/v1/tunnel/tunnels` is the one-shot overview. For per-session detail (peer addr, max-stream cap, v2 flag) drill in via `GET /api/v1/tunnel/sessions` (example #3). Note: `protocol` is per-session and reflects the negotiated control-plane protocol, NOT the upstream — for the "is this an EXPOSE or PULL" answer, look at which of `exposeBindings` / `pullBindings` is non-empty.

### 3. Drill into one session — peer addr, stream load, capacity

**Goal:** you got a `sessionId` from #2; now you want the session detail (who's connected, how loaded). Returns `peerAddr` (`<ip>:<port>` of the WebSocket peer as the kit sees it: the computers proxy forwards the client IP transparently, so the IP is the connecting machine's public address; several sessions can share that IP, so identify a session by its `sessionId` and bindings), `connectionsGranted` (the negotiated WebSocket pool size: 1 for v1, 1–16 for v2), `activeStreams` (right now), `maxStreams` (the kit's per-session stream cap), `isV2` (control-plane protocol), and `bindings[]`.

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com"
: "${SID:?Set SID to a sessionId returned by example 2}"
curl -sf "$KIT/api/v1/tunnel/sessions" \
  | jq --arg s "$SID" '.sessions[] | select(.sessionId==$s) | {
      peer: .peerAddr,
      v2: .isV2,
      load: "\(.activeStreams)/\(.maxStreams)",
      webSocketPoolSize: .connectionsGranted,
      binds: [.bindings[] | "\(.kind)/\(.mode):\(.computerPort)#\(.bindId)"]
    }'
```

`activeStreams / maxStreams` is the headroom number — a session sitting at `48/50` has two stream slots left. At the cap there is no error code to match on: an EXPOSE visitor request is answered `503` with `Retry-After: 1` and the plain-text body `max streams exceeded`, while a PULL connection is dropped with nothing sent at all. `isV2:false` means the session negotiated the single-WebSocket v1 control plane; resume is still supported via `resume.sessionId` while the orphan is in takeover grace.

### 4. List bindings — which ports are exposed across every session

**Goal:** answer "what computer ports are tunnels eating right now?". `GET /api/v1/tunnel/bindings` flattens across one row per active binding — `port`, `kind` (`http` / `tcp`), `mode` (`expose` / `pull`), plus the owning `sessionId`/`bindId` on every row. PULL rows also carry `bindAddr`: the same port can be bound on two loopback addresses at once, so a PULL listener is identified by `bindAddr` + `port`, not by the port alone. EXPOSE rows omit `bindAddr`.

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com"
curl -sf "$KIT/api/v1/tunnel/bindings" | jq '
  .bindings | group_by(.mode)
  | map({mode: .[0].mode, count: length,
         listeners: map(if .bindAddr then "\(.bindAddr):\(.port)" else "\(.port)" end)})
'
```

Useful pre-flight check before someone tries to bind another port — `BIND_ERR(PORT_IN_USE)` is one of the most common BIND failures. Also: the wire field is `port` here but `computerPort` inside the per-session `bindings[]` array of #3: same value, different name.

### 5. Scrape Prometheus metrics — sessions, bindings, FD permits

**Goal:** wire the tunnel kit into your scrape job. Endpoint emits Prometheus text (one of the few endpoints that's not JSON). Three gauges: `hoody_tunnel_sessions_active`, `hoody_tunnel_bindings_active` (two labelled series, `{kind="http",mode="expose"}` and `{kind="tcp",mode="pull"}`; sum them for the total) and `hoody_tunnel_fd_permits_available`.

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com"
curl -sf "$KIT/api/v1/tunnel/metrics" \
  | grep -E '^hoody_tunnel_(sessions_active|bindings_active|fd_permits_available)\b'
# hoody_tunnel_sessions_active{kit="hoody-tunnel"} 1
# hoody_tunnel_bindings_active{kind="http",mode="expose"} 2
# hoody_tunnel_bindings_active{kind="tcp",mode="pull"} 1
# hoody_tunnel_fd_permits_available 1022
```

For a dashboard, register the kit URL as a Prometheus scrape target through an alias so the scrape config doesn't carry `computerId`, pinned to the metrics path, because an open alias would hand out the control of all tunnels: `POST /api/v1/proxy/aliases` with `{"computer_id":"<computer-id>","program":"tunnel","target_path":"/api/v1/tunnel/metrics","allow_path_override":false}`. To restrict it to your monitoring network, define an IP group, grant it the `tunnel` service, and set the computer's default policy to `deny` — an IP group alone restricts nothing, and `deny` closes every other link without a grant of its own (see Workflow 3).

### 6. Kill a stuck session (recipe — needs a real session)

**Goal:** a teammate's tunnel expose session is wedged; you want it gone without restarting the kit. `DELETE /api/v1/tunnel/sessions/{session_id}` returns `202` with `{sessionId, status}`. `grace_ms` is a whole number from 0 to 5000 (default 50; anything else, a fraction included, → `400 INVALID_GRACE_MS`); it bounds how long the kit spends sending a best-effort GOAWAY before teardown. It is not a drain period: in-flight streams can be cut off. Orphan sessions skip the parking grace window and drop immediately. An orphan is not in `GET /api/v1/tunnel/sessions`: find its id in `GET /api/v1/tunnel/bindings`, so each variant below accepts a `SID` found in either list, and confirms an orphan's teardown by re-reading `GET /api/v1/tunnel/bindings`.

Warning: Closing a session cuts off whoever is connected to it, including its in-flight streams. Close only a session you opened or one the person named. Pick the intended session by its `sessionId` and bindings (recipe #2 / #3) before running this recipe: `peerAddr` holds the connecting machine's public IP, which several sessions can share, so it cannot select a session.

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com"
: "${SID:?Set SID to the intended sessionId after inspecting its bindings}"
curl -sf "$KIT/api/v1/tunnel/sessions" | jq -e --arg s "$SID" '.sessions[] | select(.sessionId==$s)' >/dev/null \
  || curl -sf "$KIT/api/v1/tunnel/bindings" | jq -e --arg s "$SID" '.bindings[] | select(.sessionId==$s)' >/dev/null \
  || { echo "no matching session"; exit 1; }   # an orphan appears only in bindings

# Allow up to 1000 ms to send GOAWAY before teardown.
curl -sX DELETE "$KIT/api/v1/tunnel/sessions/$SID?grace_ms=1000" | jq .
# {"sessionId":"S-466ab70d-...","status":"closing"}

# Re-list to confirm it's gone (404 on a second kill is expected — see Common errors).
# Teardown is asynchronous: an orphan's bindings can linger briefly.
curl -sf "$KIT/api/v1/tunnel/sessions" | jq --arg s "$SID" '.sessions[] | select(.sessionId==$s) | "still here"'
curl -sf "$KIT/api/v1/tunnel/bindings" | jq --arg s "$SID" '.bindings[] | select(.sessionId==$s) | "binding still here"'
```

After an unclean end of the session (the socket drops without a close frame, closes with a code other than 1000, or the kit ends it after missed PONGs), visitors of an orphaned `expose` URL see `503 Retry-After:5` during takeover grace (default 60 s); a clean close (`GOAWAY`, or close code 1000) releases the bindings at once. PULL listeners also stay bound during that grace, but drop each new connection while no live session holds them. `DELETE /api/v1/tunnel/sessions/{session_id}` (admin) skips orphan parking and starts teardown, so do **not** expect that 503 window from an admin kill; its `202` means teardown was initiated, not that it has finished, so re-list to confirm.

### 7. Auto-discover orphans + low-FD alert (monitoring recipe)

**Goal:** one cron-able script that watches both the orphan count (parked bindings whose laptop dropped) and the FD permits remaining; pages on either. `GET /api/v1/tunnel/tunnels` carries both numbers.

```bash
KIT="https://${P}-${C}-tunnel-1.${N}.computers.hoody.com"
J=$(curl -sf "$KIT/api/v1/tunnel/tunnels")
ORPH=$(echo "$J" | jq '.orphanedSessions')
FDS=$(echo "$J" | jq '.fdPermitsAvailable')

# Threshold: alert if FDs < 64 OR orphans > 0 (orphans hold takeover-grace; can wedge BIND).
if [ "$FDS" -lt 64 ] || [ "$ORPH" -gt 0 ]; then
  echo "ALERT tunnel kit ${C}: orphans=${ORPH} fds=${FDS}"
  # …route to PagerDuty / Slack here…
fi
```

Only the process that owns a tunnel sees its `GOAWAY` and `RESET` frames: opening another connection to `/api/v1/tunnel/connect` starts a new session (or resumes an orphaned one) and does not observe a live session held by someone else.  As an operator, poll the admin endpoints as above.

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

