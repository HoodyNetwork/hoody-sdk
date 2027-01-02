# `curl` — 31 methods

**Version:** 1.0.13
**Accessor:** `client.curl`

```typescript
import * as curl from 'hoody-sdk/curl';
```

---

## `client.curl.channel` (1 method)

### `connect`

**GET** `/api/v1/curl/channel`

Execute cURL requests over a WebSocket channel

```typescript
client.curl.channel.connect(opts?: CurlChannelHelperOptions): Promise<CurlChannel>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `max_concurrent` | `number` | No | query | Alias for max concurrent streams on this channel connection |
| `max_concurrent_streams` | `number` | No | query | Maximum concurrently executing streams on this channel connection |
| `max_pool` | `number` | No | query | Alias for max_concurrent; does not configure outbound libcurl connection pooling |
| `max_queue` | `number` | No | query | Maximum queued streams waiting for a per-connection execution slot |
| `max_frame_bytes` | `number` | No | query | Maximum inbound WebSocket text frame size in bytes |
| `max_request_bytes` | `number` | No | query | Maximum assembled request JSON size in bytes |
| `chunk_bytes` | `number` | No | query | Maximum upstream response bytes encoded into one channel body frame |
| `stream_timeout_secs` | `number` | No | query | Per-stream execution timeout in seconds |
| `idle_timeout_secs` | `number` | No | query | Idle channel timeout in seconds |
| `max_outbound_messages` | `number` | No | query | Maximum queued outbound channel messages |
| `binary` | `boolean` | No | query | `true` negotiates binary frames: response bodies arrive as binary BODY frames and `request.start` may set `binary_body` to send its body as binary REQUEST_BODY frames. Every binary frame starts with a 16-byte little-endian header: version, kind, flags (bit 0 marks the last chunk) and the stream id. Default false |

**Returns:** `CurlChannel`

---

## `client.curl` (1 method)

### `run`

**POST** `/api/v1/curl/request`

Run one HTTP request through the curl service. `mode: 'async'` answers 202 with the job; `response: 'json'` answers the response wrapped in JSON with timing; otherwise `data` is the upstream body, parsed by its Content-Type (JSON to a value, text to a string, binary to an ArrayBuffer).

```typescript
client.curl.run(data: Omit<CurlRunRequest & Required<Pick<CurlRunRequest, "mode">>, "mode"> & { mode: "async" }): Promise<ApiResponse<AsyncJobAccepted>>
client.curl.run(data: Omit<CurlRunRequest & Required<Pick<CurlRunRequest, "response">>, "response"> & { response: "json" }): Promise<ApiResponse<JsonResponse>>
client.curl.run(data: CurlRunRequest): Promise<ApiResponse<unknown>>
client.curl.run(data: CurlRunRequest): Promise<ApiResponse<AsyncJobAccepted>> | Promise<ApiResponse<JsonResponse>> | Promise<ApiResponse<unknown>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `curl_CurlRequest` | Yes | body |  |

**Returns:** `ApiResponse<AsyncJobAccepted> | ApiResponse<JsonResponse> | ApiResponse<unknown>`

**CLI:** `hoody curl run`

---

## `client.curl.jobs` (9 methods)

### `cancel`

**DELETE** `/api/v1/curl/jobs/{id}`

Cancel a pending or running job; the record stays. A job that has already finished is left unchanged.

```typescript
client.curl.jobs.cancel(id: string): Promise<CurlJobsCancelResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique job identifier (UUID format) |

**Returns:** `CurlJobsCancelResponse`

**CLI:** `hoody curl jobs cancel`

---

### `connect`

**GET** `/api/v1/curl/ws`

Subscribe to job events over WebSocket

```typescript
client.curl.jobs.connect(options?: { job_id?: string; since?: number; incarnation?: string }, _templateVars?: object, wsOptions?: { reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' | 'ws' }): Promise<CurlJobsConnectWebSocket>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `wsOptions` | `{ reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' \| 'ws' }` | No | transport |  |
| `job_id` | `string` | No | query | Optional job ID filter |
| `since` | `number` | No | query | Resume cursor: the last `seq` (or `replay_boundary.max_seq`) received; `0` for everything still kept. The lifecycle events after it are replayed first, then a `replay_boundary` frame |
| `incarnation` | `string` | No | query | The `incarnation` of the last control frame received; a different one means the server restarted since |

**Returns:** `CurlJobsConnectWebSocket`

---

### `delete`

**DELETE** `/api/v1/curl/jobs/{id}`

Permanently delete a finished job's record and its saved downloads. A pending or running job is refused with 409 JOB_NOT_FINISHED: cancel it first.

```typescript
client.curl.jobs.delete(id: string): Promise<CurlJobsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique job identifier (UUID format) |

**Returns:** `CurlJobsDeleteResponse`

**CLI:** `hoody curl jobs delete`

---

### `get`

**GET** `/api/v1/curl/jobs/{id}`

Get detailed job information

```typescript
client.curl.jobs.get(id: string): Promise<CurlJobsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique job identifier (UUID format) |

**Returns:** `CurlJobsGetResponse`

**CLI:** `hoody curl jobs get`

---

### `getResult`

**GET** `/api/v1/curl/jobs/{id}/result`

Get job response body

```typescript
client.curl.jobs.getResult(id: string): Promise<ApiResponse<unknown>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique job identifier (UUID format) |

**Returns:** `ApiResponse<unknown>`

**CLI:** `hoody curl jobs result get`

---

### `list`

**GET** `/api/v1/curl/jobs`

List all async jobs

```typescript
client.curl.jobs.list(options?: { page?: number; limit?: number; schedule_id?: string }): Promise<CurlJobsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |
| `schedule_id` | `string` | No | query | Only the jobs made by this schedule (optional) |

**Returns:** `CurlJobsListResponse`

**CLI:** `hoody curl jobs list`

---

### `listAll`

**GET** `/api/v1/curl/jobs`

List all async jobs (collect all pages)

```typescript
client.curl.jobs.listAll(options?: { page?: number; limit?: number; schedule_id?: string }): Promise<JobSummary[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |
| `schedule_id` | `string` | No | query | Only the jobs made by this schedule (optional) |

**Returns:** `JobSummary[]`

---

### `listIterator`

**GET** `/api/v1/curl/jobs`

List all async jobs (async iterator)

```typescript
client.curl.jobs.listIterator(options?: { page?: number; limit?: number; schedule_id?: string }): AsyncIterableIterator<JobSummary>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |
| `schedule_id` | `string` | No | query | Only the jobs made by this schedule (optional) |

**Returns:** `AsyncIterableIterator<JobSummary>`

---

### `stream`

**GET** `/api/v1/curl/sse`

Subscribe to job events over Server-Sent Events

```typescript
client.curl.jobs.stream(options?: { job_id?: string; since?: number; incarnation?: string; idleTimeoutMs?: number }): Promise<IEventStream>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `job_id` | `string` | No | query | Optional job ID filter |
| `since` | `number` | No | query | Resume cursor: the last `seq` (SSE `id:`) received; `0` for everything still kept. Wins over `Last-Event-ID` |
| `incarnation` | `string` | No | query | The `incarnation` of the last `lagged` event received; a different one means the server restarted since |
| `idleTimeoutMs` | `number` | No | query |  |

**Returns:** `IEventStream`

**CLI:** `hoody curl jobs stream`

---

## `client.curl.kit` (2 methods)

### `getHealth`

**GET** `/api/v1/curl/health`

Service health check

```typescript
client.curl.kit.getHealth(): Promise<CurlKitGetHealthResponse>
```

**Returns:** `CurlKitGetHealthResponse`

**CLI:** `hoody curl health`

---

### `getMetrics`

**GET** `/metrics`

Prometheus metrics

```typescript
client.curl.kit.getMetrics(): Promise<ApiResponse<string>>
```

**Returns:** `ApiResponse<string>`

**CLI:** `hoody curl metrics`

---

## `client.curl.schedules` (7 methods)

### `create`

**POST** `/api/v1/curl/schedule`

Create a recurring scheduled job

```typescript
client.curl.schedules.create(data: CurlSchedulesCreateRequest): Promise<CurlSchedulesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `CurlSchedulesCreateRequest` | Yes | body |  |

**Returns:** `CurlSchedulesCreateResponse`

**CLI:** `hoody curl schedules create`

---

### `delete`

**DELETE** `/api/v1/curl/schedule/{id}`

Delete a schedule

```typescript
client.curl.schedules.delete(id: string): Promise<CurlSchedulesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique schedule identifier |

**Returns:** `CurlSchedulesDeleteResponse`

**CLI:** `hoody curl schedules delete`

---

### `get`

**GET** `/api/v1/curl/schedule/{id}`

Get schedule details

```typescript
client.curl.schedules.get(id: string): Promise<CurlSchedulesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique schedule identifier (UUID format) |

**Returns:** `CurlSchedulesGetResponse`

**CLI:** `hoody curl schedules get`

---

### `list`

**GET** `/api/v1/curl/schedule`

List all scheduled jobs

```typescript
client.curl.schedules.list(options?: { page?: number; limit?: number }): Promise<CurlSchedulesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `CurlSchedulesListResponse`

**CLI:** `hoody curl schedules list`

---

### `listAll`

**GET** `/api/v1/curl/schedule`

List all scheduled jobs (collect all pages)

```typescript
client.curl.schedules.listAll(options?: { page?: number; limit?: number }): Promise<ScheduledJob[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `ScheduledJob[]`

---

### `listIterator`

**GET** `/api/v1/curl/schedule`

List all scheduled jobs (async iterator)

```typescript
client.curl.schedules.listIterator(options?: { page?: number; limit?: number }): AsyncIterableIterator<ScheduledJob>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `AsyncIterableIterator<ScheduledJob>`

---

### `update`

**PATCH** `/api/v1/curl/schedule/{id}`

Update a schedule's cron expression, request or enabled state

```typescript
client.curl.schedules.update(id: string, data: CurlSchedulesUpdateRequest): Promise<CurlSchedulesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique schedule identifier |
| `data` | `CurlSchedulesUpdateRequest` | Yes | body |  |

**Returns:** `CurlSchedulesUpdateResponse`

**CLI:** `hoody curl schedules update`

---

## `client.curl.sessions` (6 methods)

### `delete`

**DELETE** `/api/v1/curl/sessions/{id}`

Delete a session

```typescript
client.curl.sessions.delete(id: string): Promise<CurlSessionsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Session identifier to delete |

**Returns:** `CurlSessionsDeleteResponse`

**CLI:** `hoody curl sessions delete`

---

### `get`

**GET** `/api/v1/curl/sessions/{id}`

Get session details

```typescript
client.curl.sessions.get(id: string): Promise<CurlSessionsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Session identifier (caller-provided string) |

**Returns:** `CurlSessionsGetResponse`

**CLI:** `hoody curl sessions get`

---

### `list`

**GET** `/api/v1/curl/sessions`

List all cookie sessions

```typescript
client.curl.sessions.list(options?: { page?: number; limit?: number }): Promise<CurlSessionsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `CurlSessionsListResponse`

**CLI:** `hoody curl sessions list`

---

### `listAll`

**GET** `/api/v1/curl/sessions`

List all cookie sessions (collect all pages)

```typescript
client.curl.sessions.listAll(options?: { page?: number; limit?: number }): Promise<Session[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `Session[]`

---

### `listCookies`

**GET** `/api/v1/curl/sessions/{id}/cookies`

Get session cookies only

```typescript
client.curl.sessions.listCookies(id: string): Promise<CurlSessionsListCookiesResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Session identifier |

**Returns:** `CurlSessionsListCookiesResponse`

**CLI:** `hoody curl sessions cookies list`

---

### `listIterator`

**GET** `/api/v1/curl/sessions`

List all cookie sessions (async iterator)

```typescript
client.curl.sessions.listIterator(options?: { page?: number; limit?: number }): AsyncIterableIterator<Session>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `AsyncIterableIterator<Session>`

---

## `client.curl.storage` (5 methods)

### `delete`

**DELETE** `/api/v1/curl/storage/{path}`

Delete a saved file or directory

```typescript
client.curl.storage.delete(path: string, options?: { recursive?: boolean }): Promise<CurlStorageDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `path` | `string` | Yes | path | Relative path to a file or directory in storage |
| `recursive` | `boolean` | No | query | `true` deletes a directory and everything in it (default false) |

**Returns:** `CurlStorageDeleteResponse`

**CLI:** `hoody curl storage delete`

---

### `get`

**GET** `/api/v1/curl/storage/{path}`

Download a saved file

```typescript
client.curl.storage.get(path: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `path` | `string` | Yes | path | Relative path to file in storage (supports nested paths) |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody curl storage get`

---

### `list`

**GET** `/api/v1/curl/storage`

List all saved downloads

```typescript
client.curl.storage.list(options?: { page?: number; limit?: number }): Promise<CurlStorageListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `CurlStorageListResponse`

**CLI:** `hoody curl storage list`

---

### `listAll`

**GET** `/api/v1/curl/storage`

List all saved downloads (collect all pages)

```typescript
client.curl.storage.listAll(options?: { page?: number; limit?: number }): Promise<StorageEntry[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `StorageEntry[]`

---

### `listIterator`

**GET** `/api/v1/curl/storage`

List all saved downloads (async iterator)

```typescript
client.curl.storage.listIterator(options?: { page?: number; limit?: number }): AsyncIterableIterator<StorageEntry>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | 1-based page number (optional) |
| `limit` | `number` | No | query | Items per page (optional; current handler returns all items when omitted) |

**Returns:** `AsyncIterableIterator<StorageEntry>`

---


*Auto-generated by `generate-reference.ts`. Do not edit manually.*
