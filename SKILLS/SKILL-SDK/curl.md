> _**SDK skill · `curl` namespace** · ~7,888 tokens · hoody-sdk v1.0.13_

# `curl` — full HTTP client gateway + REST-as-GET-URL bridge

## Purpose

HTTP requests that leave from the Hoody computer: with a cookie jar that stays between calls, as background jobs, into storage, or on a schedule that runs without you. It can also pack any request, a POST with body and headers too, into one URL for callers that can only open a link.

## When to use

- A login that several requests share (cookie jar on the computer).
- Requests on a schedule (pings, webhooks), long downloads in the background.
- A caller that can only do GET but must cause a POST (workflow 5).

## When NOT to use

One plain request from a shell on the computer → its own `curl`. JavaScript pages or a login with a captcha → `browser`, a URL into a folder → `files`, shell → `exec`/`terminal`, timers for anything but HTTP → `cron`.

## Prerequisites

- `schedules.*` answers 404 where scheduling is switched off.

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. One request

```typescript
const r = await client.curl.run({
  url: 'https://api.example.com/items', method: 'POST', json: { name: 'x' },
  headers: { 'X-Request-Id': 'evt-1' }, bearer_token: process.env.API_TOKEN, response: 'json',
}, { timeoutMs: 65_000 });
console.log(r.data!.status_code, r.data!.body);
```
`form` (an object) is sent as an encoded form, `data` as written. Basic login: `auth_user`, `auth_password`, `auth_method: 'basic'`.

- **Without `response` `json` the target's status is `r.statusCode` and its body `r.data`; a 4xx or 5xx throws.** With it: `{ success, job_id, status_code, headers, body, is_binary, timing, metadata }`, where `body` is text, or base64 when `is_binary` is true.
- **The client gives up after 30 s, later when the request's own `timeout` (seconds) or retries need longer, or after your `timeoutMs`, but the request can go on to its end:** do not send a POST a second time because of that.

### 2. Log in, then go on with the same login

The session id is a name you choose. The first call makes its cookie jar, and every call with the same id uses it.

```typescript
const sid = `app-${crypto.randomUUID()}`;
await client.curl.run({ url: 'https://app.example.com/login', method: 'POST',
  form: { user: process.env.APP_USER!, pass: process.env.APP_PASS! }, session_id: sid, response: 'json' });
const orders = await client.curl.run({ url: 'https://app.example.com/orders', session_id: sid, response: 'json' });
await client.curl.sessions.delete(sid);      // when done: the jar holds the live login (sessions.listCookies(sid) shows it)
```

The login page again instead of the data means that the login failed. If the form has a hidden field (CSRF token), fetch the page first with the same session id, take the value out of `body` and send it as one more form field. A deleted id answers `404 … (tombstoned)` for about 24 hours: take a new one.

### 3. A long request or download in the background

```typescript
const { job_id: jid } = (await client.curl.run({ url: 'https://example.com/big.iso', mode: 'async', save: true, save_path: 'big.iso', timeout: 7200 })).data;
let code: number | undefined;
for (;;) {
  const job = (await client.curl.jobs.list()).data.items.find((j) => j.id === jid);      // no limit: newer jobs would push it out
  if (job?.status === 'completed') { code = (job as { status_code?: number }).status_code; break; }
  if (!job || job.status === 'failed' || job.status === 'cancelled') throw new Error(`job: ${job?.status}`);
  await new Promise((r) => setTimeout(r, 5000));
}
code ??= (await client.curl.jobs.get(jid)).data.response?.status_code;      // only where the list has no status_code: this reads the whole file
if (code !== 200) throw new Error(`the target answered HTTP ${code}`);      // completed can also be a saved error page
const file = await client.curl.storage.get(`by-job/${jid}/big.iso`);      // file.data is an ArrayBuffer; the stored copy stays until storage.delete or jobs.delete
```
Without `save`, `jobs.getResult(jid)` gives the body in `.data`. `jobs.cancel(jid)` stops a job; `jobs.stream` (SSE) and `jobs.connect` (WebSocket) follow it.

A POST goes the same way, with the method and JSON body of workflow 1. Retries after a transfer error, only for a request that may arrive twice: `retry_count` (at most 5) and `retry_delay` (seconds, at most 60; the nth retry waits n times that, all waits together at most 300 s). A job that ends `completed` can still hold an HTTP error of the target: its status is `status_code` in `jobs.list` or, where that is missing, `response.status_code` in `jobs.get`. Finished jobs are kept 7 days, saved files until you delete them or their job.

### 4. A request on a schedule

**Six fields, seconds first, in UTC:** second, minute, hour, day, month, weekday. The five-field form is refused. A fixed UTC hour moves by one hour for the person when their clocks change: for the same local hour all year use `cron`, Example 1, with the computer's own `curl` as the command. It runs without you, also after a restart; runs missed while the computer was off are not made up, and a copy of the computer runs them too.

```typescript
const { schedule_id: id, message } = (await client.curl.schedules.create({ cron: '0 0 7 * * *',      // every day at 07:00 UTC
  request: { url: 'https://example.com/ping', method: 'GET', job_name: 'morning-ping' } })).data;
if (message !== 'Schedule created') throw new Error(`${id} was there before, leave it alone`);
const runs = (await client.curl.jobs.list({ schedule_id: id })).data.items.filter((j) => j.schedule_id === id);      // what ran
// pause (true goes on): await client.curl.schedules.update(id, { enabled: false });
// for good: await client.curl.schedules.delete(id);
```

The same schedule created twice stays one: the second answer says `Schedule already exists` with the id of the first, so do not pause or delete that one if you did not make it. A run is left out while the one before it is still going.

### 5. Any request as one URL that can be opened

`GET /api/v1/curl/request?url=<target, URL-encoded>&method=<verb>` on the kit URL runs the request and answers the JSON envelope. Body and headers go into the query, each value URL-encoded (a bare `&`, `+` or `#` changes it): `json=`, `data=` or `data_base64=` (URL-safe base64, wins over both), and `header=Name: Value`, repeatable. A body without a `method` makes it a POST: `https://{P}-{C}-curl-1.{N}.computers.hoody.com/api/v1/curl/request?url=https%3A%2F%2Fapi.example.com%2Fevents&json=%7B%22event%22%3A%22X%22%7D&header=X-Request-Id:%20evt-1`

- **Whoever has such a URL can change it and send any request from this computer, and can read the tokens in it.** Use it for your own callers only, never in a chat or an email. Every opening runs the request again, a link preview too.
- To give it to an outside service: only on the person's explicit yes to this exposure, and only after a password group for `curl` is set and a call without the password was refused (`SKILL-SDK.md § Proxy URLs`, "How to gate"). Example 1 pins one request behind an alias.
- These work in the URL: `url`, `method`, `response`, `mode`, `session_id`, `follow_redirects`, `timeout`, `user_agent`, `referer`, `bearer_token`, `save`, `save_path`, `insecure`, `compressed`, `job_name`, `data` (= `body`), `json`, `data_base64` (= `body_base64`), `header`. **Any other field (`form`, `cookie`, `auth_user`, `retry_count`, `range`, …) is dropped without an error:** use workflow 1 for those.

## Quirks & gotchas

- **Defaults:** `mode` is `sync`. `response` is `transparent` (the target's own answer) for `curl run`, `json` for the GET URL. Redirects are followed in the GET URL unless `follow_redirects=false`.
- **Cron:** a seventh field (year) and `@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly` work; `@every 15m` does not. Every 15 minutes is `0 */15 * * * *`. The `cron` namespace uses the usual five fields instead.
- **Schedules:** an update changes `cron`, `request` or `enabled`; what you do not send keeps its value, but `request` is replaced as a whole, so send all of its fields. One created paused has no `next_run` and does not run until enabled. Any other field is `400 INVALID_PARAMETER`.
- **The computer itself is blocked as a target:** `localhost`, loopback and link-local addresses answer `400 destination blocked`. For a program on this computer use its Hoody URL.
- **Not possible:** client certificates, an own CA file, an outbound proxy (use `egress`), multipart uploads, a body from a file on the computer.
- An `Authorization` entry among the headers wins over the bearer token, which is then not sent.
- **`jobs.getResult` answers 200 for every stored answer**, whatever the target said: its status is in the header `X-Curl-Status`.
- **Saved files** lie at `by-job/<job id>/<save_path>` (without a save path: the last part of the URL, or `download`). Links under `by-date/<day>/<job id>` and, for a host name, `by-domain/<host>/<job id>` show the same file, so a list can name it three times, and deleting one deletes the file. For a body over 64 KiB the job's result goes with it: `jobs.getResult` then answers 404 `FILE_NOT_FOUND`. A request that saves without `async` returns no job id: find the file with `storage.list`. The save path is relative, without `..`.
- **Old downloads:** list all pages first, by date (`by-date/<day>/…`), show the person the list, then delete the agreed ones; nothing brings them back. A few files have no date link.
- **Lists return everything when `limit` is left out.** `jobs.list` is newest first; read the status there, because `jobs.get` of a finished job carries the whole body.
- **Cancelling only asks for it:** the job becomes `cancelled` a little later, and one that finished first stays as it is.
- **An event stream (`text/event-stream`) comes through as a stream, also with `response` `json`.** `client.curl.run` reads to the end: read a stream with a streaming HTTP client on the kit URL.
- `client.curl.run` always sends the POST form and shows no response headers of the kit. `storage.get` resolves to an `ArrayBuffer` in `.data`.

## Common errors

- `504` with the code `UPSTREAM_TIMEOUT`: the target took too long; raise `timeout` (seconds, 1 to 7200). It holds for background jobs too. `502` with `DNS_RESOLUTION_FAILED` or `UPSTREAM_ERROR`: the target was not reached or broke off.
- Without such a `code` of this kit, the status of a transparent answer is the target's own (a `408`, `410`, `502` or `504` too).
- `404 JOB_RESULT_NOT_READY`: still running, or finished without an answer of the target; look at the job's `status` and `error`.
- `400 Invalid cron expression`: workflow 4, six fields.
- `503 queue full`: too much at once; wait and try again.
- `404 ALIAS_PATH_PINNED`: the alias serves only its own path.

## Related namespaces

`browser` (JS/DOM), `exec` (shell), `cron` (timers), `files` (general IO), `egress` (another way out), `sqlite` (parsed data).

## Examples

### 1. One fixed request behind a short address

**Goal:** an outside caller can open one address that starts, say, a build. **Whoever may use the alias can send any request from this computer, not only the pinned one.** So give access only to callers you would trust with that, make it only on the person's explicit yes, and set the password group (or an IP group and default `deny`, which closes every other link of the computer without a rule of its own) for `curl` first. Create the alias only after a call from outside was refused. Keep it pinned (`allow_path_override` off): an open alias also serves job results, session cookies and saved files.

`target_path` takes no `%`, space, quote, brace or `#`, so the JSON body goes in as URL-safe base64 (`eyJyZWYiOiJtYWluIn0` is `{"ref":"main"}`), and the target URL must have no `&` or `+` of its own. Pinned keys win over the visitor's; keys you do not pin pass from the visitor, so pin `data_base64` (it beats `data` and `json`) and a `header`.

```typescript
// Only after the rule stands and a call from outside was refused:
// await client.api.proxy.aliases.create({
//   computer_id: C, alias: `build-${crypto.randomUUID().slice(0, 18)}`, program: 'curl', allow_path_override: false,
//   target_path: '/api/v1/curl/request?url=https://ci.example.com/build&method=POST&data_base64=eyJyZWYiOiJtYWluIn0&header=Content-Type:application/json&bearer_token=XYZ',
// });
```

## Reference

**Accessor:** `client.curl`  |  **Import:** `import * as curl from 'hoody-sdk/curl'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays. A `wsOptions` argument (WebSocket methods only) accepts just `reconnect`, `connectTimeoutMs` and `transport`; the other transport options (`timeoutMs`, `signal`, …) stay in the request options the signature shows, never in `wsOptions`.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.curl.jobs.cancel()` returns `Promise<CurlJobsCancelResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper whose Returns says `by page`, `by offset` or `by cursor` reads on from the page, offset or cursor you pass (without one: the first page, offset 0, or where `x` starts with no cursor), while `x` itself fetches one page. `xAll` collects every item; `xIterator` yields the same items one per step and fetches the next page on demand. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Services** (the ones the notes and examples above call most come first):

- `client.curl`: run
- `client.curl.jobs`: cancel, connect, delete, get, getResult, list, listAll, listIterator, stream
- `client.curl.schedules`: create, delete, get, list, listAll, listIterator, update
- `client.curl.sessions`: delete, get, list, listAll, listCookies, listIterator
- `client.curl.storage`: delete, get, list, listAll, listIterator
- `client.curl.channel`: connect
- `client.curl.kit`: getHealth, getMetrics

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section when the name is there, else in the table below: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

| Parameter | In | Description |
|---|---|---|
| `page` | query | 1-based page number (optional) |
| `limit` | query | Items per page (optional; current handler returns all items when omitted) |

### `client.curl` (1) — cURL execution endpoints

#### `run` — Run one HTTP request through the curl service. `mode: 'async'` answers 202 with the job; `response: 'json'` answers the response wrapped in JSON with timing; otherwise `data` is the upstream body, parsed by its Content-Type (JSON to a value, text to a string, binary to an ArrayBuffer).

```typescript
client.curl.run(data: Omit<NonNullable<CurlRunRequest> & Required<Pick<NonNullable<CurlRunRequest>, "mode">>, "mode"> & { mode: "async" }, options?: object)  // → Promise<ApiResponse<AsyncJobAccepted>>
client.curl.run(data: Omit<NonNullable<CurlRunRequest> & Required<Pick<NonNullable<CurlRunRequest>, "response">>, "response"> & { response: "json" }, options?: object)  // → Promise<ApiResponse<JsonResponse>>
client.curl.run(data: NonNullable<CurlRunRequest>, options?: object)  // → Promise<ApiResponse<unknown>>
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `CurlRequest` under Body schemas. |

**Returns:** see each form above  |  **HTTP:** `POST /api/v1/curl/request`
**CLI:** `hoody curl run --url <url>`

---

### `client.curl.jobs` (9) — Job management endpoints

**Shared parameters of `client.curl.jobs`:**

| Parameter | In | Description |
|---|---|---|
| `id` | path | Unique job identifier (UUID format) |

#### `cancel` — Cancel a pending or running job; the record stays. A job that has already finished is left unchanged.

```typescript
client.curl.jobs.cancel(id: string, options?: object)
```

**HTTP:** `DELETE /api/v1/curl/jobs/{id}`
**CLI:** `hoody curl jobs cancel <id>`

---

#### `connect` — Subscribe to job events over WebSocket

```typescript
client.curl.jobs.connect(options?: { job_id?: string; since?: number; incarnation?: string }, _templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string }, wsOptions?: { reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' | 'ws' })
```

| Parameter | In | Description |
|---|---|---|
| `job_id` | query | Optional job ID filter |
| `since` | query | Resume cursor: the last `seq` (or `replay_boundary.max_seq`) received; `0` for everything still kept. The lifecycle events after it are replayed first, then a `replay_boundary` frame |
| `incarnation` | query | The `incarnation` of the last control frame received; a different one means the server restarted since |

**Returns:** `Promise<CurlJobsConnectWebSocket>` — an unconnected wrapper: register handlers, then `await ws.connect()`  |  **HTTP:** `GET /api/v1/curl/ws`

---

#### `delete` — Permanently delete a finished job's record and its saved downloads. A pending or running job is refused with 409 JOB_NOT_FINISHED: cancel it first.

```typescript
client.curl.jobs.delete(id: string, options?: object)
```

**HTTP:** `DELETE /api/v1/curl/jobs/{id}?purge=true`
**CLI:** `hoody curl jobs delete <id>`

---

#### `get` — Get detailed job information

```typescript
client.curl.jobs.get(id: string)
```

**HTTP:** `GET /api/v1/curl/jobs/{id}`
**CLI:** `hoody curl jobs get <id>`

---

#### `getResult` — Get job response body

```typescript
client.curl.jobs.getResult(id: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `GET /api/v1/curl/jobs/{id}/result`
**CLI:** `hoody curl jobs result get <id>`

---

#### `list` — List all async jobs

```typescript
client.curl.jobs.list(options?: { page?: number; limit?: number; schedule_id?: string })
```

| Parameter | In | Description |
|---|---|---|
| `schedule_id` | query | Only the jobs made by this schedule (optional) |

**HTTP:** `GET /api/v1/curl/jobs`
**CLI:** `hoody curl jobs list`

---

#### `listAll` — List all async jobs (collect all pages)

```typescript
client.curl.jobs.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<CurlJobsListResponse>[]>` — every item of `data.items`, by page. Each item is `JobSummary`.  |  **HTTP:** `GET /api/v1/curl/jobs`
**CLI:** `hoody curl jobs list`

---

#### `listIterator` — List all async jobs (async iterator)

```typescript
client.curl.jobs.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<CurlJobsListResponse>, void, unknown>` — one item of `data.items` per step, by page. Each item is `JobSummary`.  |  **HTTP:** `GET /api/v1/curl/jobs`
**CLI:** `hoody curl jobs list`

---

#### `stream` — Subscribe to job events over Server-Sent Events

```typescript
client.curl.jobs.stream(options?: { job_id?: string; since?: number; incarnation?: string; idleTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `job_id` | query | Optional job ID filter |
| `since` | query | Resume cursor: the last `seq` (SSE `id:`) received; `0` for everything still kept. Wins over `Last-Event-ID` |
| `incarnation` | query | The `incarnation` of the last `lagged` event received; a different one means the server restarted since |

**Returns:** `Promise<IEventStream>`  |  **HTTP:** `GET /api/v1/curl/sse`
**CLI:** `hoody curl jobs stream`

---

### `client.curl.schedules` (7) — Schedule management endpoints

#### `create` — Create a recurring scheduled job

```typescript
client.curl.schedules.create(data: CurlSchedulesCreateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `CurlCreateScheduleRequest` under Body schemas. |

**HTTP:** `POST /api/v1/curl/schedule`
**CLI:** `hoody curl schedules create --cron <cron> --request-url <request-url>`

---

#### `delete` — Delete a schedule

```typescript
client.curl.schedules.delete(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Unique schedule identifier |

**HTTP:** `DELETE /api/v1/curl/schedule/{id}`
**CLI:** `hoody curl schedules delete <id>`

---

#### `get` — Get schedule details

```typescript
client.curl.schedules.get(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Unique schedule identifier (UUID format) |

**HTTP:** `GET /api/v1/curl/schedule/{id}`
**CLI:** `hoody curl schedules get <id>`

---

#### `list` — List all scheduled jobs

```typescript
client.curl.schedules.list(options?: { page?: number; limit?: number })
```

**HTTP:** `GET /api/v1/curl/schedule`
**CLI:** `hoody curl schedules list`

---

#### `listAll` — List all scheduled jobs (collect all pages)

```typescript
client.curl.schedules.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<CurlSchedulesListResponse>[]>` — every item of `data.items`, by page. Each item is `ScheduledJob`.  |  **HTTP:** `GET /api/v1/curl/schedule`
**CLI:** `hoody curl schedules list`

---

#### `listIterator` — List all scheduled jobs (async iterator)

```typescript
client.curl.schedules.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<CurlSchedulesListResponse>, void, unknown>` — one item of `data.items` per step, by page. Each item is `ScheduledJob`.  |  **HTTP:** `GET /api/v1/curl/schedule`
**CLI:** `hoody curl schedules list`

---

#### `update` — Update a schedule's cron expression, request or enabled state

```typescript
client.curl.schedules.update(id: string, data: CurlSchedulesUpdateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Unique schedule identifier |
| `data` | body | Shape: `CurlUpdateScheduleRequest` under Body schemas. |

**HTTP:** `PATCH /api/v1/curl/schedule/{id}`
**CLI:** `hoody curl schedules update <id>`

---

### `client.curl.sessions` (6) — Session management endpoints

#### `delete` — Delete a session

```typescript
client.curl.sessions.delete(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Session identifier to delete |

**HTTP:** `DELETE /api/v1/curl/sessions/{id}`
**CLI:** `hoody curl sessions delete <id>`

---

#### `get` — Get session details

```typescript
client.curl.sessions.get(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Session identifier (caller-provided string) |

**HTTP:** `GET /api/v1/curl/sessions/{id}`
**CLI:** `hoody curl sessions get <id>`

---

#### `list` — List all cookie sessions

```typescript
client.curl.sessions.list(options?: { page?: number; limit?: number })
```

**HTTP:** `GET /api/v1/curl/sessions`
**CLI:** `hoody curl sessions list`

---

#### `listAll` — List all cookie sessions (collect all pages)

```typescript
client.curl.sessions.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<CurlSessionsListResponse>[]>` — every item of `data.items`, by page. Each item is `Session`.  |  **HTTP:** `GET /api/v1/curl/sessions`
**CLI:** `hoody curl sessions list`

---

#### `listCookies` — Get session cookies only

```typescript
client.curl.sessions.listCookies(id: string)
```

| Parameter | In | Description |
|---|---|---|
| `id` | path | Session identifier |

**HTTP:** `GET /api/v1/curl/sessions/{id}/cookies`
**CLI:** `hoody curl sessions cookies list <id>`

---

#### `listIterator` — List all cookie sessions (async iterator)

```typescript
client.curl.sessions.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<CurlSessionsListResponse>, void, unknown>` — one item of `data.items` per step, by page. Each item is `Session`.  |  **HTTP:** `GET /api/v1/curl/sessions`
**CLI:** `hoody curl sessions list`

---

### `client.curl.storage` (5) — Storage management endpoints

#### `delete` — Delete a saved file or directory

```typescript
client.curl.storage.delete(path: string, options?: { recursive?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Relative path to a file or directory in storage |
| `recursive` | query | `true` deletes a directory and everything in it (default false) |

**HTTP:** `DELETE /api/v1/curl/storage/{path}`
**CLI:** `hoody curl storage delete <path>`

---

#### `get` — Download a saved file

```typescript
client.curl.storage.get(path: string)
```

| Parameter | In | Description |
|---|---|---|
| `path` | path | Relative path to file in storage (supports nested paths) |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/curl/storage/{path}`
**CLI:** `hoody curl storage get <path>`

---

#### `list` — List all saved downloads

```typescript
client.curl.storage.list(options?: { page?: number; limit?: number })
```

**HTTP:** `GET /api/v1/curl/storage`
**CLI:** `hoody curl storage list`

---

#### `listAll` — List all saved downloads (collect all pages)

```typescript
client.curl.storage.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<CurlStorageListResponse>[]>` — every item of `data.items`, by page. Each item is `StorageEntry`.  |  **HTTP:** `GET /api/v1/curl/storage`
**CLI:** `hoody curl storage list`

---

#### `listIterator` — List all saved downloads (async iterator)

```typescript
client.curl.storage.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<CurlStorageListResponse>, void, unknown>` — one item of `data.items` per step, by page. Each item is `StorageEntry`.  |  **HTTP:** `GET /api/v1/curl/storage`
**CLI:** `hoody curl storage list`

---

### `client.curl.channel` (1) — WebSocket event endpoints

#### `connect` — Open a {@link CurlChannel} against this client's computer kit.

```typescript
client.curl.channel.connect(opts?: CurlChannelHelperOptions)
```

**Returns:** `Promise<CurlChannel>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.curl.kit` (2) — Operational endpoints (health and metrics)

#### `getHealth` — Service health check

```typescript
client.curl.kit.getHealth()
```

**HTTP:** `GET /api/v1/curl/health`
**CLI:** `hoody curl health`

---

#### `getMetrics` — Prometheus metrics

```typescript
client.curl.kit.getMetrics()
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /metrics`
**CLI:** `hoody curl metrics`


### Body schemas

- `CurlCreateScheduleRequest` — `{ cron*: string, enabled: bool|null, request*: CurlRequest }`
- `CurlUpdateScheduleRequest` — `{ cron: string|null, enabled: bool|null, request: CurlRequest|null }`
  - Partial update of a schedule. Every field is optional, at least one is required; absent fields keep their current value.
- `CurlRequest` — `{ auth_method: string|null, auth_password: string|null, auth_user: string|null, bearer_token: string|null, compressed: bool|null, connect_timeout: int|null, cookie: string|null, data: string|null, follow_redirects: bool|null, form: { [key: string]: string }|null, headers: { [key: string]: string }|null, insecure: bool|null, job_name: string|null, json: any, keepalive: bool|null, keepalive_time: int|null, max_filesize: int|null, max_redirects: int|null, method: string|null, mode: CurlExecutionMode|null, range: string|null, referer: string|null, response: ResponseMode|null, retry_count: int|null, retry_delay: int|null, save: bool|null, save_path: string|null, session_id: string|null, speed_limit: int|null, speed_time: int|null, tcp_nodelay: bool|null, timeout: int|null, url*: string, user_agent: string|null }`
  - cURL request parameters A JSON body carrying any field not listed here is rejected with `400`. This protects against silently sending a removed or not-yet-released field that would otherwise slip past validation unnoticed.
  - `max_redirects` — Maximum number of redirects to follow (at most 50).
  - `retry_count` — Number of retries after a failed attempt (at most 5).
  - `retry_delay` — Retry delay, in seconds (at most 60; default 1). The nth retry waits n times this value. Requires `retry_count` greater than 0. The total backoff must not exceed the server's cap, 300 seconds by default.
  - `save_path` — Relative path under this job's download directory (downloads/by-job/{job_id}). Must not be absolute or contain `..`.
- `CurlExecutionMode` — `"sync" | "async"`
- `ResponseMode` — `"transparent" | "json"`

