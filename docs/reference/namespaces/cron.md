# `cron` — 23 methods

**Version:** 1.0.13
**Accessor:** `client.cron`

```typescript
import * as cron from 'hoody-sdk/cron';
```

---

## `client.cron.crontabs` (5 methods)

### `get`

**GET** `/api/v1/cron/users/{user}/crontab`

Get a user's raw crontab

```typescript
client.cron.crontabs.get(user: string): Promise<CronCrontabsGetResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |

**Returns:** `CronCrontabsGetResponse & { etag?: string }`

**CLI:** `hoody cron crontabs get`

---

### `list`

**GET** `/api/v1/cron/crontab`

List users' raw crontabs

```typescript
client.cron.crontabs.list(options?: { page?: number; limit?: number }): Promise<CronCrontabsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `CronCrontabsListResponse`

**CLI:** `hoody cron crontabs list`

---

### `listAll`

**GET** `/api/v1/cron/crontab`

List users' raw crontabs (collect all pages)

```typescript
client.cron.crontabs.listAll(options?: { page?: number; limit?: number }): Promise<RawCrontabResponse[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `RawCrontabResponse[]`

---

### `listIterator`

**GET** `/api/v1/cron/crontab`

List users' raw crontabs (async iterator)

```typescript
client.cron.crontabs.listIterator(options?: { page?: number; limit?: number }): AsyncIterableIterator<RawCrontabResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `AsyncIterableIterator<RawCrontabResponse>`

---

### `set`

**PUT** `/api/v1/cron/users/{user}/crontab`

Replace a user's raw crontab

```typescript
client.cron.crontabs.set(user: string, data: CronCrontabsSetRequest, options?: { ifMatch?: string }): Promise<CronCrontabsSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `data` | `CronCrontabsSetRequest` | Yes | body |  |
| `ifMatch` | `string` | No | header | Optional precondition (RFC 9110): replace the crontab only if it is still at one of these ETags, as returned by a read of it (the ETag header or the etag field of a crontab or entries read, or of the previous replace): a quoted tag, a comma-separated list of them, or `*` for any. A weak tag never matches. Otherwise 412 PRECONDITION_FAILED and nothing is written. Without it the replace is unconditional and removes entries another client added since your read. |

**Returns:** `CronCrontabsSetResponse`

**CLI:** `hoody cron crontabs set`

---

## `client.cron.entries` (12 methods)

### `create`

**POST** `/api/v1/cron/users/{user}/entries`

Create a managed entry

```typescript
client.cron.entries.create(user: string, data: CronEntriesCreateRequest): Promise<CronEntriesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `data` | `CronEntriesCreateRequest` | Yes | body |  |

**Returns:** `CronEntriesCreateResponse`

**CLI:** `hoody cron entries create`

---

### `delete`

**DELETE** `/api/v1/cron/users/{user}/entries/{id}`

Delete a managed entry

```typescript
client.cron.entries.delete(user: string, id: string, options?: { expected_revision?: string }): Promise<CronEntriesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `id` | `string` | Yes | path | Managed entry id (UUID) |
| `expected_revision` | `string` | No | query | The entry's revision as last read: the entry is deleted only if it is still at it (412 otherwise) |

**Returns:** `CronEntriesDeleteResponse`

**CLI:** `hoody cron entries delete`

---

### `describeSchedule`

**POST** `/api/v1/cron/schedule/describe`

Check a schedule and preview its runs

```typescript
client.cron.entries.describeSchedule(data: CronEntriesDescribeScheduleRequest): Promise<CronEntriesDescribeScheduleResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `CronEntriesDescribeScheduleRequest` | Yes | body |  |

**Returns:** `CronEntriesDescribeScheduleResponse`

---

### `get`

**GET** `/api/v1/cron/users/{user}/entries/{id}`

Get a managed entry

```typescript
client.cron.entries.get(user: string, id: string): Promise<CronEntriesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `id` | `string` | Yes | path | Managed entry id (UUID) |

**Returns:** `CronEntriesGetResponse`

**CLI:** `hoody cron entries get`

---

### `list`

**GET** `/api/v1/cron/users/{user}/entries`

List a user's crontab entries

```typescript
client.cron.entries.list(user: string, options?: { page?: number; limit?: number }): Promise<CronEntriesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `CronEntriesListResponse`

**CLI:** `hoody cron entries list`

---

### `listAll`

**GET** `/api/v1/cron/users/{user}/entries`

List a user's crontab entries (collect all pages)

```typescript
client.cron.entries.listAll(user: string, options?: { page?: number; limit?: number }): Promise<CrontabEntryView[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `CrontabEntryView[]`

---

### `listForAllUsers`

**GET** `/api/v1/cron/entries`

List entries across users

```typescript
client.cron.entries.listForAllUsers(options?: { user?: string; page?: number; limit?: number }): Promise<CronEntriesListForAllUsersResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | No | query | Only this user's entries |
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `CronEntriesListForAllUsersResponse`

---

### `listForAllUsersAll`

**GET** `/api/v1/cron/entries`

List entries across users (collect all pages)

```typescript
client.cron.entries.listForAllUsersAll(options?: { user?: string; page?: number; limit?: number }): Promise<AllEntriesItem[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | No | query | Only this user's entries |
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `AllEntriesItem[]`

---

### `listForAllUsersIterator`

**GET** `/api/v1/cron/entries`

List entries across users (async iterator)

```typescript
client.cron.entries.listForAllUsersIterator(options?: { user?: string; page?: number; limit?: number }): AsyncIterableIterator<AllEntriesItem>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | No | query | Only this user's entries |
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `AsyncIterableIterator<AllEntriesItem>`

---

### `listIterator`

**GET** `/api/v1/cron/users/{user}/entries`

List a user's crontab entries (async iterator)

```typescript
client.cron.entries.listIterator(user: string, options?: { page?: number; limit?: number }): AsyncIterableIterator<CrontabEntryView>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `page` | `number` | No | query | Page number (1-based, default 1) |
| `limit` | `number` | No | query | Items per page (default 50, max 200) |

**Returns:** `AsyncIterableIterator<CrontabEntryView>`

---

### `run`

**POST** `/api/v1/cron/users/{user}/entries/{id}/run`

Run a managed entry now

```typescript
client.cron.entries.run(user: string, id: string, data: CronEntriesRunRequest, options?: { idempotencyKey?: string }): Promise<CronEntriesRunResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `id` | `string` | Yes | path | Managed entry id (UUID) |
| `data` | `CronEntriesRunRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | A key new for this operation (1 to 255 visible ASCII characters). It is saved before the command starts: the same key and body answer the receipt of that request (200, or the same 500 when the command could not start; `state` follows the run) and never run the command again for 24 hours, and the receipt is read at GET /api/v1/cron/runs?key=. Without it, every accepted request runs the command again, so a retry cannot be told from a new request Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `CronEntriesRunResponse`

**CLI:** `hoody cron entries run`

---

### `update`

**PATCH** `/api/v1/cron/users/{user}/entries/{id}`

Update a managed entry

```typescript
client.cron.entries.update(user: string, id: string, data: CronEntriesUpdateRequest): Promise<CronEntriesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | Yes | path | System username |
| `id` | `string` | Yes | path | Managed entry id (UUID) |
| `data` | `CronEntriesUpdateRequest` | Yes | body |  |

**Returns:** `CronEntriesUpdateResponse`

**CLI:** `hoody cron entries update`

---

## `client.cron.events` (2 methods)

### `connect`

**GET** `/api/v1/cron/events/ws`

Stream cron events over WebSocket

```typescript
client.cron.events.connect(options?: { since_id?: number; user?: string; entry_id?: string; types?: string }, _templateVars?: object, wsOptions?: { reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' | 'ws' }): Promise<CronEventsConnectWebSocket>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `wsOptions` | `{ reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' \| 'ws' }` | No | transport |  |
| `since_id` | `number` | No | query | Replay the retained events after this event id, then go live. Without it the stream starts with the next event |
| `user` | `string` | No | query | Only events about this user's crontab and jobs |
| `entry_id` | `string` | No | query | Only events about this managed entry (crontab_changed when it lists the entry) |
| `types` | `string` | No | query | Only these event types, comma-separated: entry_created, entry_updated, entry_deleted, crontab_changed, job_started, job_finished. lag and end always arrive |

**Returns:** `CronEventsConnectWebSocket`

---

### `stream`

**GET** `/api/v1/cron/events/sse`

Stream cron events over SSE

```typescript
client.cron.events.stream(options?: { since_id?: number; user?: string; entry_id?: string; types?: string; idleTimeoutMs?: number }): Promise<IEventStream<Record<never, string>, ITypedStreamEvent<CronEventsStreamFrames>>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `since_id` | `number` | No | query | Replay the retained events after this event id, then go live. Without it the stream starts with the next event. A browser EventSource reconnecting with its Last-Event-ID header resumes the same way |
| `user` | `string` | No | query | Only events about this user's crontab and jobs |
| `entry_id` | `string` | No | query | Only events about this managed entry (crontab_changed when it lists the entry) |
| `types` | `string` | No | query | Only these event types, comma-separated: entry_created, entry_updated, entry_deleted, crontab_changed, job_started, job_finished. lag and end always arrive |
| `idleTimeoutMs` | `number` | No | query |  |

**Returns:** `IEventStream<Record<never, string>, ITypedStreamEvent<CronEventsStreamFrames>>`

**CLI:** `hoody cron events stream`

---

## `client.cron.kit` (2 methods)

### `getHealth`

**GET** `/api/v1/cron/health`

Check service health

```typescript
client.cron.kit.getHealth(): Promise<CronKitGetHealthResponse>
```

**Returns:** `CronKitGetHealthResponse`

**CLI:** `hoody cron health`

---

### `getInfo`

**GET** `/api/v1/cron/info`

Get cron service information

```typescript
client.cron.kit.getInfo(): Promise<CronKitGetInfoResponse>
```

**Returns:** `CronKitGetInfoResponse`

---

## `client.cron.runs` (1 method)

### `list`

**GET** `/api/v1/cron/runs`

List recent runs of managed jobs

```typescript
client.cron.runs.list(options?: { user?: string; entry_id?: string; run_id?: string; key?: string; before?: string; limit?: number }): Promise<CronRunsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `user` | `string` | No | query | Only runs of this user's jobs |
| `entry_id` | `string` | No | query | Only runs of this managed entry |
| `run_id` | `string` | No | query | Only the run with this id |
| `key` | `string` | No | query | Only the run started by the Run now request with this Idempotency-Key, and that request's receipt (`receipt`) |
| `before` | `string` | No | query | Only runs that started before this RFC 3339 time: pass the started_at of the last run received for the next page |
| `limit` | `number` | No | query | Runs to return, newest first (default 50, max 200) |

**Returns:** `CronRunsListResponse`

**CLI:** `hoody cron runs list`

---

## `client.cron.timezone` (1 method)

### `set`

**PUT** `/api/v1/cron/timezone`

Set the computer's time zone

```typescript
client.cron.timezone.set(data: CronTimezoneSetRequest): Promise<CronTimezoneSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `CronTimezoneSetRequest` | Yes | body |  |

**Returns:** `CronTimezoneSetResponse`

**CLI:** `hoody cron timezone set`

---


*Auto-generated by `generate-reference.ts`. Do not edit manually.*
