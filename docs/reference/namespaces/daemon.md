# `daemon` — 26 methods

**Version:** 1.0.12
**Accessor:** `client.daemon`

```typescript
import * as daemon from 'hoody-sdk/daemon';
```

---

## `client.daemon.ephemeralPrograms` (5 methods)

### `getLogs`

**GET** `/api/v1/daemon/quick-start/{id}/logs`

Get ephemeral program logs

```typescript
client.daemon.ephemeralPrograms.getLogs(id: string, options?: { type?: "stdout" | "stderr"; lines?: number }): Promise<DaemonEphemeralProgramsGetLogsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Ephemeral program temporary ID |
| `type` | `"stdout" \| "stderr"` | No | query | Log stream: stdout or stderr |
| `lines` | `number` | No | query | Number of lines to return from the end of the file (default 100). A non-negative integer: `0` returns empty content, and the server clamps values above 10000 to 10000. |

**Returns:** `DaemonEphemeralProgramsGetLogsResponse`

**CLI:** `hoody daemon ephemeralprograms logs get`

---

### `getStatus`

**GET** `/api/v1/daemon/quick-start/{id}/status`

Get ephemeral program status

```typescript
client.daemon.ephemeralPrograms.getStatus(id: string): Promise<DaemonEphemeralProgramsGetStatusResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Temporary ID of the ephemeral program, as returned in `temporary_id` (`quick_&lt;unix-ms&gt;_&lt;sequence&gt;`). |

**Returns:** `DaemonEphemeralProgramsGetStatusResponse`

**CLI:** `hoody daemon ephemeralprograms status`

---

### `list`

**GET** `/api/v1/daemon/quick-start`

List all ephemeral programs

```typescript
client.daemon.ephemeralPrograms.list(): Promise<DaemonEphemeralProgramsListResponse>
```

**Returns:** `DaemonEphemeralProgramsListResponse`

**CLI:** `hoody daemon ephemeralprograms list`

---

### `start`

**POST** `/api/v1/daemon/quick-start`

Launch ephemeral CUSTOM program

```typescript
client.daemon.ephemeralPrograms.start(data: DaemonEphemeralProgramsStartRequest): Promise<DaemonEphemeralProgramsStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `DaemonEphemeralProgramsStartRequest` | Yes | body |  |

**Returns:** `DaemonEphemeralProgramsStartResponse`

**CLI:** `hoody daemon ephemeralprograms start`

---

### `stop`

**POST** `/api/v1/daemon/quick-start/{id}/stop`

Stop ephemeral program

```typescript
client.daemon.ephemeralPrograms.stop(id: string): Promise<DaemonEphemeralProgramsStopResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Temporary ID of the ephemeral program, as returned in `temporary_id` (`quick_&lt;unix-ms&gt;_&lt;sequence&gt;`). |

**Returns:** `DaemonEphemeralProgramsStopResponse`

**CLI:** `hoody daemon ephemeralprograms stop`

---

## `client.daemon.kit` (1 method)

### `getHealth`

**GET** `/api/v1/daemon/health`

Service health check

```typescript
client.daemon.kit.getHealth(): Promise<DaemonKitGetHealthResponse>
```

**Returns:** `DaemonKitGetHealthResponse`

**CLI:** `hoody daemon health`

---

## `client.daemon.programs` (20 methods)

### `create`

**POST** `/api/v1/daemon/programs/add`

Add a new CUSTOM program

```typescript
client.daemon.programs.create(data: DaemonProgramsCreateRequest): Promise<DaemonProgramsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `DaemonProgramsCreateRequest` | Yes | body |  |

**Returns:** `DaemonProgramsCreateResponse`

**CLI:** `hoody daemon programs create`

---

### `delete`

**POST** `/api/v1/daemon/programs/remove/{id}`

Remove a program

```typescript
client.daemon.programs.delete(id: number): Promise<DaemonProgramsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |

**Returns:** `DaemonProgramsDeleteResponse`

**CLI:** `hoody daemon programs delete`

---

### `disable`

**POST** `/api/v1/daemon/programs/{id}/disable`

Disable a program

```typescript
client.daemon.programs.disable(id: number): Promise<DaemonProgramsDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |

**Returns:** `DaemonProgramsDisableResponse`

**CLI:** `hoody daemon programs disable`

---

### `disableBoot`

**POST** `/api/v1/daemon/programs/{id}/boot`

Choose whether a program starts with the computer

```typescript
client.daemon.programs.disableBoot(id: number, data?: Omit<DaemonProgramsDisableBootRequest, "boot">): Promise<DaemonProgramsDisableBootResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `data` | `object` | No | body |  |

**Returns:** `DaemonProgramsDisableBootResponse`

---

### `enable`

**POST** `/api/v1/daemon/programs/{id}/enable`

Enable a program

```typescript
client.daemon.programs.enable(id: number): Promise<DaemonProgramsEnableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |

**Returns:** `DaemonProgramsEnableResponse`

**CLI:** `hoody daemon programs enable`

---

### `enableBoot`

**POST** `/api/v1/daemon/programs/{id}/boot`

Choose whether a program starts with the computer

```typescript
client.daemon.programs.enableBoot(id: number, data?: Omit<DaemonProgramsEnableBootRequest, "boot">): Promise<DaemonProgramsEnableBootResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `data` | `object` | No | body |  |

**Returns:** `DaemonProgramsEnableBootResponse`

---

### `get`

**GET** `/api/v1/daemon/programs/{id}`

Get a specific program

```typescript
client.daemon.programs.get(id: number): Promise<DaemonProgramsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |

**Returns:** `DaemonProgramsGetResponse`

**CLI:** `hoody daemon programs get`

---

### `getLogs`

**GET** `/api/v1/daemon/programs/{id}/logs`

Get program logs

```typescript
client.daemon.programs.getLogs(id: number, options?: { type?: "stdout" | "stderr"; lines?: number; port?: number }): Promise<DaemonProgramsGetLogsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Program ID |
| `type` | `"stdout" \| "stderr"` | No | query | Log stream: stdout or stderr |
| `lines` | `number` | No | query | Number of lines to return from the end of the file (default 100). A non-negative integer: `0` returns empty content, and the server clamps values above 10000 to 10000. |
| `port` | `number` | No | query | Port number (required for port-range programs) |

**Returns:** `DaemonProgramsGetLogsResponse`

**CLI:** `hoody daemon programs logs get`

---

### `getOverview`

**GET** `/api/v1/daemon/programs/overview`

Overview of every program and quick-start

```typescript
client.daemon.programs.getOverview(): Promise<DaemonProgramsGetOverviewResponse>
```

**Returns:** `DaemonProgramsGetOverviewResponse`

---

### `getRestartReceipt`

**GET** `/api/v1/daemon/programs/{id}/restart`

Read a restart's receipt by its key

```typescript
client.daemon.programs.getRestartReceipt(id: number, options: { key: string }): Promise<DaemonProgramsGetRestartReceiptResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `key` | `string` | Yes | query | The restart's Idempotency-Key. |

**Returns:** `DaemonProgramsGetRestartReceiptResponse`

---

### `getSandbox`

**GET** `/api/v1/daemon/programs/{id}/sandbox`

Get sandbox status for a program

```typescript
client.daemon.programs.getSandbox(id: number): Promise<DaemonProgramsGetSandboxResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |

**Returns:** `DaemonProgramsGetSandboxResponse`

**CLI:** `hoody daemon programs sandbox get`

---

### `getStatus`

**GET** `/api/v1/daemon/status/{id}`

Get specific program status

```typescript
client.daemon.programs.getStatus(id: number, options?: { port?: number; include_stats?: boolean | "true" | "false" }): Promise<DaemonProgramsGetStatusResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `port` | `number` | No | query | Filter to specific port instance (for port-range programs only) |
| `include_stats` | `boolean \| "true" \| "false"` | No | query | Include resource stats (CPU, memory, process tree) for running programs. WHERE the stats land depends on the program: a standard program gets a top-level `stats`; a port-range program gets one `stats` per instance, on the instance itself (`instance.stats`, or `instances[].stats`), never at the top level. Each carries pid, started_at, cpu_percent, memory_rss_bytes, process_count and a per-process breakdown. |

**Returns:** `DaemonProgramsGetStatusResponse`

**CLI:** `hoody daemon programs status <id>`

---

### `list`

**GET** `/api/v1/daemon/programs`

List all programs

```typescript
client.daemon.programs.list(options?: { hoody_kit?: boolean | "true" | "false"; lazy_load?: boolean | "true" | "false"; enabled?: boolean | "true" | "false"; boot?: boolean | "true" | "false"; name?: string; port?: number; port_from?: number; port_to?: number; include_status?: boolean | "true" | "false"; include_stats?: boolean | "true" | "false" }): Promise<DaemonProgramsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `hoody_kit` | `boolean \| "true" \| "false"` | No | query | Filter by hoody_kit status. Use "true" for Hoody Kit programs only, "false" for user (non-kit) programs only. |
| `lazy_load` | `boolean \| "true" \| "false"` | No | query | Filter by the lazy_load field. Use "true" for lazy-loaded programs only (started on-demand), "false" for programs whose lazy_load is false. This does not tell whether a program auto-starts: filter on `boot` for that. |
| `enabled` | `boolean \| "true" \| "false"` | No | query | Filter by enabled status. Use "true" for enabled programs only, "false" for disabled programs only. |
| `boot` | `boolean \| "true" \| "false"` | No | query | Filter by boot status. Use "true" for programs that auto-start on system boot, "false" for manual-start programs. |
| `name` | `string` | No | query | Filter by exact program name (e.g. "hoody-agent"). Lazy mode: the proxy resolves the agent BY NAME because program ids are positional. Invalid names return 400. |
| `port` | `number` | No | query | Filter programs by single port number. Returns the programs whose port_range includes this port; when no enabled one is among the programs that the other filters leave, also those without a port_range whose ready_port it is. Example: ?port=8042 returns programs with ranges containing 8042. |
| `port_from` | `number` | No | query | Filter by port range start (must be used with port_to). Returns programs whose port ranges overlap with the specified range. Uses overlap logic: program.start &lt;= port_to AND program.end &gt;= port_from. |
| `port_to` | `number` | No | query | Filter by port range end (must be used with port_from). Returns programs whose port ranges overlap with the specified range. Multiple programs may be returned if their ranges overlap. |
| `include_status` | `boolean \| "true" \| "false"` | No | query | Include runtime status for each program. When true, adds a "status" field to each program showing current running state, instances, and process details. |
| `include_stats` | `boolean \| "true" \| "false"` | No | query | Include resource stats (CPU, memory, process tree) for each running program. Turns status on only when `include_status` is omitted: an explicit `include_status=false` suppresses both status and stats. Where the stats land depends on the program: a standard program gets a top-level `stats`; a port-range program gets one `stats` per running instance, on `status.instances[]`, never at the top level. Each carries pid, started_at, cpu_percent, memory_rss_bytes, process_count and a per-process breakdown. |

**Returns:** `DaemonProgramsListResponse`

**CLI:** `hoody daemon programs list`

---

### `listStatuses`

**GET** `/api/v1/daemon/status`

Get all program statuses

```typescript
client.daemon.programs.listStatuses(): Promise<DaemonProgramsListStatusesResponse>
```

**Returns:** `DaemonProgramsListStatusesResponse`

**CLI:** `hoody daemon programs status`

---

### `reset`

**POST** `/api/v1/daemon/programs/reset`

Reset programs to default

```typescript
client.daemon.programs.reset(): Promise<DaemonProgramsResetResponse>
```

**Returns:** `DaemonProgramsResetResponse`

**CLI:** `hoody daemon programs reset`

---

### `restart`

**POST** `/api/v1/daemon/programs/{id}/restart`

Restart a program or port instance

```typescript
client.daemon.programs.restart(id: number, data: DaemonProgramsRestartRequest, options?: { idempotencyKey?: string }): Promise<DaemonProgramsRestartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `data` | `DaemonProgramsRestartRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | 1 to 255 printable ASCII characters. After the request passes validation the daemon holds the key, bound to this program and body, before it restarts anything. The same key with the same program and body answers the receipt as it stands (200) and never restarts again, while the program exists; the same key with another program or body is refused (422). Receipts are kept for 24 hours, until the daemon restarts. Without a key the restart still runs, but a retry cannot be told apart from a new restart. |

**Returns:** `DaemonProgramsRestartResponse`

**CLI:** `hoody daemon programs restart`

---

### `start`

**POST** `/api/v1/daemon/programs/{id}/start`

Start a program or port instance

```typescript
client.daemon.programs.start(id: number, data: DaemonProgramsStartRequest): Promise<DaemonProgramsStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `data` | `DaemonProgramsStartRequest` | Yes | body |  |

**Returns:** `DaemonProgramsStartResponse`

**CLI:** `hoody daemon programs start`

---

### `stop`

**POST** `/api/v1/daemon/programs/{id}/stop`

Stop a program or port instance

```typescript
client.daemon.programs.stop(id: number, data: DaemonProgramsStopRequest): Promise<DaemonProgramsStopResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `data` | `DaemonProgramsStopRequest` | Yes | body |  |

**Returns:** `DaemonProgramsStopResponse`

**CLI:** `hoody daemon programs stop`

---

### `streamLogs`

**GET** `/api/v1/daemon/programs/{id}/logs/stream`

Follow program logs (SSE)

```typescript
client.daemon.programs.streamLogs(id: number, options?: { type?: "stdout" | "stderr"; lines?: number; port?: number; offset?: number; idleTimeoutMs?: number }): Promise<IEventStream<{ CacheControl?: string; }>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Program ID |
| `type` | `"stdout" \| "stderr"` | No | query | Log stream: stdout or stderr |
| `lines` | `number` | No | query | Number of complete lines replayed from the end of the file before following (default 100). `0` replays nothing and only follows; values above 10000 are clamped to 10000. The replay is found in the last 10 MiB of the file. Ignored when resuming with `offset` or `Last-Event-ID`. |
| `port` | `number` | No | query | Port number (required for port-range programs) |
| `offset` | `number` | No | query | Resume cursor: the `id` of the last `line` event received (a byte offset just past that line). Streaming restarts at the next line and no backlog is replayed. An offset beyond the end of the current file means it was truncated or replaced since: the stream sends a `reset` event and starts from the top of the file. The cursor is a byte position, not a file identity, so a file replaced by one at least as long is not detected across a reconnect. Takes precedence over `Last-Event-ID`. |
| `idleTimeoutMs` | `number` | No | query |  |

**Returns:** `IEventStream<{ CacheControl?: string; }>`

**CLI:** `hoody daemon programs logs stream`

---

### `update`

**POST** `/api/v1/daemon/programs/edit/{id}`

Edit a program

```typescript
client.daemon.programs.update(id: number, data: DaemonProgramsUpdateRequest): Promise<DaemonProgramsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `number` | Yes | path | Unique numeric identifier of the program. An id that is not a valid `i32` (a word, an empty segment, a number too large) is refused with a plain-text 404, on every route that takes an id, which is NOT the documented JSON 404 of the routes that have one. An id that parses but names no program is the handler's own answer, a 400 carrying the `{success: false, error: ...}` envelope, except on the routes that document a 404. The Hoody Kit programs take the lowest ids on a new computer (the terminal kit is usually 1), so the examples use 100: add your program with `id: 100` (the `complete` add example does), or use the `program.id` the add call returns. Never point a write at a Hoody Kit program's id. |
| `data` | `DaemonProgramsUpdateRequest` | Yes | body |  |

**Returns:** `DaemonProgramsUpdateResponse`

**CLI:** `hoody daemon programs update`

---


*Auto-generated by `generate-reference.ts`. Do not edit manually.*
