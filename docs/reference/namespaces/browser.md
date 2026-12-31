# `browser` — 72 methods

**Version:** 1.0.11
**Accessor:** `client.browser`

```typescript
import * as browser from 'hoody-sdk/browser';
```

---

## `client.browser.artifacts` (6 methods)

### `create`

**POST** `/api/v1/browser/artifacts`

Store a file as an artifact

```typescript
client.browser.artifacts.create(data: BrowserArtifactsCreateRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserArtifactsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserArtifactsCreateRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000); the server bounds the request by `timeoutMs` plus 5 s. A plain integer. Repeating this key in the query string is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserArtifactsCreateResponse`

**CLI:** `hoody browser artifacts create`

---

### `delete`

**DELETE** `/api/v1/browser/artifacts/{artifactId}`

Delete an artifact

```typescript
client.browser.artifacts.delete(artifactId: string, data?: BrowserArtifactsDeleteRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserArtifactsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `artifactId` | `string` | Yes | path | The artifact's id (`art_` and 32 lowercase hex digits), from `POST /artifacts`, `GET /artifacts` or a collected download. Any other form is `400 VALIDATION_ERROR` (`details.field` `artifactId`). |
| `data` | `BrowserArtifactsDeleteRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000); the server bounds the request by `timeoutMs` plus 5 s. A plain integer. Repeating this key in the query string is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserArtifactsDeleteResponse`

**CLI:** `hoody browser artifacts delete`

---

### `download`

**GET** `/api/v1/browser/artifacts/{artifactId}/content`

Download an artifact's bytes

```typescript
client.browser.artifacts.download(artifactId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<ApiResponse<unknown>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `artifactId` | `string` | Yes | path | The artifact's id (`art_` and 32 lowercase hex digits), from `POST /artifacts`, `GET /artifacts` or a collected download. Any other form is `400 VALIDATION_ERROR` (`details.field` `artifactId`). |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000); the server bounds the request by `timeoutMs` plus 5 s. A plain integer. Repeating this key in the query string is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `ApiResponse<unknown>`

**CLI:** `hoody browser artifacts download`

---

### `get`

**GET** `/api/v1/browser/artifacts/{artifactId}`

Read an artifact's record

```typescript
client.browser.artifacts.get(artifactId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserArtifactsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `artifactId` | `string` | Yes | path | The artifact's id (`art_` and 32 lowercase hex digits), from `POST /artifacts`, `GET /artifacts` or a collected download. Any other form is `400 VALIDATION_ERROR` (`details.field` `artifactId`). |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000); the server bounds the request by `timeoutMs` plus 5 s. A plain integer. Repeating this key in the query string is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserArtifactsGetResponse`

**CLI:** `hoody browser artifacts get`

---

### `list`

**GET** `/api/v1/browser/artifacts`

List the stored artifacts

```typescript
client.browser.artifacts.list(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; kind?: "upload" | "download" | "recording" | "network"; shareKey?: string }): Promise<BrowserArtifactsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000); the server bounds the request by `timeoutMs` plus 5 s. A plain integer. Repeating this key in the query string is `400 VALIDATION_ERROR`. |
| `kind` | `"upload" \| "download" \| "recording" \| "network"` | No | query | List only artifacts of this kind. Any other value, or repeating this key, is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserArtifactsListResponse`

**CLI:** `hoody browser artifacts list`

---

### `readPdfText`

**POST** `/api/v1/browser/pdf-text`

Read the text of a PDF artifact

```typescript
client.browser.artifacts.readPdfText(data: BrowserArtifactsReadPdfTextRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserArtifactsReadPdfTextResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserArtifactsReadPdfTextRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserArtifactsReadPdfTextResponse`

**CLI:** `hoody browser artifacts pdftext read`

---

## `client.browser.challenges` (2 methods)

### `list`

**GET** `/api/v1/browser/challenges`

List the CAPTCHAs and bot challenges on a tab

```typescript
client.browser.challenges.list(options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserChallengesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value, or in a JSON body a value that is not a string, is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`); JSON null means no guard. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `operationTimeoutMs` | `number` | No | query | Budget in milliseconds (1 to 30000, default 10000). A value over 30000 is `400 VALIDATION_ERROR` with `details.limit` `timeoutMs`, `details.value` and `details.max` 30000, whether or not an instance runs. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserChallengesListResponse`

**CLI:** `hoody browser challenges list`

---

### `setPolicy`

**POST** `/api/v1/browser/challenges`

Watch a tab for CAPTCHAs, or hand them to a person

```typescript
client.browser.challenges.setPolicy(data: BrowserChallengesSetPolicyRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserChallengesSetPolicyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserChallengesSetPolicyRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserChallengesSetPolicyResponse`

**CLI:** `hoody browser challenges policy set`

---

## `client.browser.checkpoints` (2 methods)

### `delete`

**DELETE** `/api/v1/browser/checkpoints/{checkpointId}`

Delete a stopped checkpoint

```typescript
client.browser.checkpoints.delete(checkpointId: string, data?: BrowserCheckpointsDeleteRequest, options?: { browser_id?: string; operationTimeoutMs?: number }): Promise<BrowserCheckpointsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `checkpointId` | `string` | Yes | path | The checkpoint to delete: `cp_` followed by 32 lowercase hexadecimal digits. |
| `data` | `BrowserCheckpointsDeleteRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `operationTimeoutMs` | `number` | No | query | Time budget for this request in milliseconds, 1 to 30000 (default 10000). When it runs out the answer is `504 TIMEOUT`. |

**Returns:** `BrowserCheckpointsDeleteResponse`

**CLI:** `hoody browser checkpoints delete`

---

### `list`

**GET** `/api/v1/browser/checkpoints`

List browser checkpoints

```typescript
client.browser.checkpoints.list(options?: { browser_id?: string; afterCheckpointId?: string; operationTimeoutMs?: number }): Promise<BrowserCheckpointsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `afterCheckpointId` | `string` | No | query | Paging cursor: list only checkpoints whose ID sorts after this one. Send the previous page's `nextAfterCheckpointId`; omit it for the first page. |
| `operationTimeoutMs` | `number` | No | query | Time budget for this request in milliseconds, 1 to 30000 (default 10000). When it runs out the answer is `504 TIMEOUT`. |

**Returns:** `BrowserCheckpointsListResponse`

**CLI:** `hoody browser checkpoints list`

---

## `client.browser.contexts` (3 methods)

### `create`

**POST** `/api/v1/browser/contexts`

Create a browser context

```typescript
client.browser.contexts.create(data?: BrowserContextsCreateRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserContextsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserContextsCreateRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserContextsCreateResponse`

**CLI:** `hoody browser contexts create`

---

### `delete`

**DELETE** `/api/v1/browser/contexts/{contextId}`

Delete a browser context

```typescript
client.browser.contexts.delete(contextId: string, data?: BrowserContextsDeleteRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserContextsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `contextId` | `string` | Yes | path | The id `POST /contexts` returned. A malformed id is `400 VALIDATION_ERROR`; `ctx_default` is `400 VALIDATION_ERROR` (it cannot be deleted). |
| `data` | `BrowserContextsDeleteRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). A value outside the range, not a whole number, or a repeated query key is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserContextsDeleteResponse`

**CLI:** `hoody browser contexts delete`

---

### `list`

**GET** `/api/v1/browser/contexts`

List browser contexts

```typescript
client.browser.contexts.list(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserContextsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). A value outside the range, not a whole number, or a repeated query key is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserContextsListResponse`

**CLI:** `hoody browser contexts list`

---

## `client.browser.cookies` (3 methods)

### `clear`

**DELETE** `/api/v1/browser/cookies`

Clear all cookies

```typescript
client.browser.cookies.clear(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; contextId?: string; shareKey?: string }): Promise<BrowserCookiesClearResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional guard: the instance generation from /metadata (query or JSON body). A mismatch is `409 INSTANCE_CHANGED` and no cookie is removed (also when no instance exists: `details.expected` is null), so a clear meant for an instance that was since replaced does not sign its replacement out. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `contextId` | `string` | No | query | The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). (query or JSON body; the body value wins) |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserCookiesClearResponse`

**CLI:** `hoody browser cookies clear`

---

### `list`

**GET** `/api/v1/browser/cookies`

Get cookies

```typescript
client.browser.cookies.list(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; url?: string; allowedOrigins?: string[]; contextId?: string; shareKey?: string }): Promise<BrowserCookiesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `url` | `string` | No | query | Filter cookies by URL: only the cookies a browser would send to it (host-only cookies match their exact host, a path matches at a `/` boundary; a `wss` URL gets what the `https` URL gets, Secure cookies included, and `ws` what `http` gets). An empty or relative value, or a scheme other than `http`, `https`, `ws` and `wss`, is a `400 VALIDATION_ERROR`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`): the server's rule is on the key, not on the operation, so it applies here too even though this parameter is declared inline rather than shared. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `contextId` | `string` | No | query | The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserCookiesListResponse`

**CLI:** `hoody browser cookies list`

---

### `setMany`

**POST** `/api/v1/browser/cookies`

Set cookies

```typescript
client.browser.cookies.setMany(data: BrowserCookiesSetManyRequest, options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserCookiesSetManyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserCookiesSetManyRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserCookiesSetManyResponse`

**CLI:** `hoody browser cookies batch set`

---

## `client.browser.events` (1 method)

### `list`

**GET** `/api/v1/browser/events`

Read or wait for browser events

```typescript
client.browser.events.list(options?: { browser_id?: string; instanceGeneration?: string; after?: string; tabId?: number; type?: "tab.opened" | "tab.closed" | "tab.crashed" | "tab.navigated" | "dialog.dismissed" | "network.request" | "network.response" | "network.finished" | "network.failed" | "action.settled" | "upload.chooser_cancelled" | "challenge.detected" | "challenge.cleared" | "context.created" | "context.closed" | "recording.started" | "recording.paused" | "recording.resumed" | "recording.stopped"; limit?: number; operationTimeoutMs?: number; waitMs?: number; shareKey?: string }): Promise<BrowserEventsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The `instanceGeneration` from /metadata or /start. When given, the read runs only on that instance (`409 INSTANCE_CHANGED` otherwise), in addition to the check of `after`. An empty value is `400 VALIDATION_ERROR`. |
| `after` | `string` | No | query | Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance and inherits the running instance's navigation scope: `allowedOrigins` with a cursor is a `400 VALIDATION_ERROR` naming `allowedOrigins`. |
| `tabId` | `number` | No | query | Return only events of this tab. Tab ids start at 1. A closed tab's events stay readable while they are kept; 0 or an id that never existed returns no events. Empty means every tab. |
| `type` | `"tab.opened" \| "tab.closed" \| "tab.crashed" \| "tab.navigated" \| "dialog.dismissed" \| "network.request" \| "network.response" \| "network.finished" \| "network.failed" \| "action.settled" \| "upload.chooser_cancelled" \| "challenge.detected" \| "challenge.cleared" \| "context.created" \| "context.closed" \| "recording.started" \| "recording.paused" \| "recording.resumed" \| "recording.stopped"` | No | query | Return only events of this type. |
| `limit` | `number` | No | query | The most events to return. `0` returns none and answers at once, with the current position in `nextCursor` and `dropped` up to it. |
| `operationTimeoutMs` | `number` | No | query | Time limit for the whole read, in milliseconds. |
| `waitMs` | `number` | No | query | How long to wait for a matching event when there is none yet, in milliseconds. `0` answers at once. At most `timeoutMs`. With no match in time the answer is a `200` with no events. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserEventsListResponse`

**CLI:** `hoody browser events list`

---

## `client.browser.frames` (1 method)

### `list`

**GET** `/api/v1/browser/frames`

List live frames of a tab with stable frame IDs

```typescript
client.browser.frames.list(options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserFramesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole browser operation, starting at handler entry (instance provisioning is never inside it). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserFramesListResponse`

**CLI:** `hoody browser frames list`

---

## `client.browser.handoff` (3 methods)

### `complete`

**POST** `/api/v1/browser/handoff/complete`

Return control to the agent

```typescript
client.browser.handoff.complete(data: BrowserHandoffCompleteRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserHandoffCompleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserHandoffCompleteRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserHandoffCompleteResponse`

**CLI:** `hoody browser handoff complete`

---

### `get`

**GET** `/api/v1/browser/handoff`

Read the active or latest handoff

```typescript
client.browser.handoff.get(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserHandoffGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation guard: a value that is not the running instance's generation is 409 INSTANCE_CHANGED. Empty is invalid. JSON null omits the guard. |
| `operationTimeoutMs` | `number` | No | query | Milliseconds this call may take (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserHandoffGetResponse`

**CLI:** `hoody browser handoff get`

---

### `start`

**POST** `/api/v1/browser/handoff`

Hand a visible browser to a person

```typescript
client.browser.handoff.start(data?: BrowserHandoffStartRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserHandoffStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserHandoffStartRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserHandoffStartResponse`

**CLI:** `hoody browser handoff start`

---

## `client.browser.history` (4 methods)

### `clear`

**DELETE** `/api/v1/browser/history`

Delete browsing history

```typescript
client.browser.history.clear(data?: BrowserHistoryClearRequest, options?: { before?: string; browser_id?: string }): Promise<BrowserHistoryClearResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserHistoryClearRequest` | No | body |  |
| `before` | `string` | No | query | Delete entries before this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up. |
| `browser_id` | `string` | No | query | Delete entries for specific browser ID only: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p&lt;port&gt;` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). |

**Returns:** `BrowserHistoryClearResponse`

**CLI:** `hoody browser history clear`

---

### `list`

**GET** `/api/v1/browser/history`

Query browsing history

```typescript
client.browser.history.list(options?: { since?: string; domain?: string; browser_id?: string; limit?: number; offset?: number }): Promise<BrowserHistoryListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `since` | `string` | No | query | Return entries at or after this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up. |
| `domain` | `string` | No | query | Filter by domain (exact match) |
| `browser_id` | `string` | No | query | Filter by browser ID: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p&lt;port&gt;` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). |
| `limit` | `number` | No | query | Maximum entries to return (1-500, a whole number) |
| `offset` | `number` | No | query | Number of entries to skip for pagination (a whole number) |

**Returns:** `BrowserHistoryListResponse`

**CLI:** `hoody browser history list`

---

### `listAll`

**GET** `/api/v1/browser/history`

Query browsing history (collect all pages)

```typescript
client.browser.history.listAll(options?: { since?: string; domain?: string; browser_id?: string; limit?: number; offset?: number }): Promise<NavigationRecord[]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `since` | `string` | No | query | Return entries at or after this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up. |
| `domain` | `string` | No | query | Filter by domain (exact match) |
| `browser_id` | `string` | No | query | Filter by browser ID: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p&lt;port&gt;` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). |
| `limit` | `number` | No | query | Maximum entries to return (1-500, a whole number) |
| `offset` | `number` | No | query | Number of entries to skip for pagination (a whole number) |

**Returns:** `NavigationRecord[]`

---

### `listIterator`

**GET** `/api/v1/browser/history`

Query browsing history (async iterator)

```typescript
client.browser.history.listIterator(options?: { since?: string; domain?: string; browser_id?: string; limit?: number; offset?: number }): AsyncIterableIterator<NavigationRecord>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `since` | `string` | No | query | Return entries at or after this time: an ISO 8601 date or date-time (`2026-10-05`, `2026-10-05T12:00:00Z`). Any other form (`2099`, an epoch number), or a day the calendar does not have (`2026-02-30`), is a `400 VALIDATION_ERROR`. Digits past the millisecond round the cutoff up. |
| `domain` | `string` | No | query | Filter by domain (exact match) |
| `browser_id` | `string` | No | query | Filter by browser ID: the instance's `browser_port` minus the server's starting port (`0`, `1`, …), or `p&lt;port&gt;` for an instance on a port below the starting port. Any other value is refused with `400 VALIDATION_ERROR`. Through a `browser-{N}` service hostname it may only be `N` (the default there). |
| `limit` | `number` | No | query | Maximum entries to return (1-500, a whole number) |
| `offset` | `number` | No | query | Number of entries to skip for pagination (a whole number) |

**Returns:** `AsyncIterableIterator<NavigationRecord>`

---

## `client.browser.instances` (8 methods)

### `get`

**GET** `/api/v1/browser/metadata`

Get instance metadata

```typescript
client.browser.instances.get(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserInstancesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesGetResponse`

**CLI:** `hoody browser get`

---

### `getDevtoolsUrls`

**GET** `/api/v1/browser/devtools-url`

Get DevTools URLs

```typescript
client.browser.instances.getDevtoolsUrls(options?: { browser_id?: string; start?: boolean; shareKey?: string }): Promise<BrowserInstancesGetDevtoolsUrlsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesGetDevtoolsUrlsResponse`

**CLI:** `hoody browser devtoolsurls get`

---

### `launch`

**POST** `/api/v1/browser/start`

Create or retrieve browser instance (options in a JSON body)

```typescript
client.browser.instances.launch(data?: BrowserInstancesLaunchRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserInstancesLaunchResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserInstancesLaunchRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesLaunchResponse`

**CLI:** `hoody browser launch`

---

### `relaunch`

**POST** `/api/v1/browser/restart`

Restart browser instance (options in a JSON body)

```typescript
client.browser.instances.relaunch(data?: BrowserInstancesRelaunchRequest, options?: { browser_id?: string; start?: boolean; shareKey?: string }): Promise<BrowserInstancesRelaunchResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserInstancesRelaunchRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesRelaunchResponse`

**CLI:** `hoody browser relaunch`

---

### `restart`

**GET** `/api/v1/browser/restart`

Restart browser instance

```typescript
client.browser.instances.restart(options?: { browser_id?: string; start?: boolean; chromiumVersion?: string; fingerprintId?: string; useRemoteDebuggingPort?: boolean; remoteDebuggingPort?: number; remoteDebuggingAddress?: string; extensions?: string; extensionsDir?: string; extensionsStoreIds?: string; proxyServer?: string; proxyUsername?: string; proxyPassword?: string; proxyBypass?: string; enableQuic?: boolean; enableDnsOverHttps?: boolean; dnsOverHttpsUrl?: string; display?: number | string; showBrowser?: boolean; sessionName?: string; timezoneId?: string; locale?: string; userAgent?: string; viewport?: string; noViewport?: boolean; geolocation?: string; launchArguments?: string[]; browser?: "chromium" | "firefox"; firefoxVersion?: string; firefoxExecutablePath?: string; showDevtools?: boolean; userProfile?: Record<string, unknown>; isMobile?: boolean; hasTouch?: boolean; colorScheme?: "light" | "dark" | "no-preference"; reducedMotion?: "reduce" | "no-preference"; forcedColors?: "active" | "none"; permissions?: string[]; webrtcPolicy?: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp"; expectedGeneration?: string; unset?: string; stealth?: boolean; iframe?: boolean; iframe_url?: string; maximize_new_windows?: boolean; allowedOrigins?: string[]; checkpointId?: string; defaultMotion?: "instant" | "smooth"; shareKey?: string }): Promise<BrowserInstancesRestartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `chromiumVersion` | `string` | No | query | Chromium/Chrome version selection for the instance. This option applies only when `browser=chromium`. Supported formats: - Full version: `136.0.7103.113` - Major version: `136` (the build supplied with the computer when it has that major, else a known stable patch for the current OS) - Channel tag: `stable`, `beta`, `dev`, `canary` Any other value is a `400 VALIDATION_ERROR` naming `chromiumVersion`. A full version that no download source has is a `400 VALIDATION_ERROR` too, answered once the download is refused. A major version with no known build is treated as if omitted. Omitted, the server uses the Chrome major of a `userAgent` you pass, and otherwise the Chrome build supplied with the computer: the stable build from its last successful update, so it starts without a download. It may lag the newest stable, and `browserFullVersion` in the metadata reports the version that started. If the computer has no supplied build, the server resolves the current `stable` build. Pass `stable` (or a version) to resolve it when the instance starts; a build the computer does not have is downloaded on first use. The request **blocks** until the requested browser build is available on the server. |
| `fingerprintId` | `string` | No | query | Base fingerprint profile id. The server uses the `context` and `launch` defaults of the configured fingerprint profile with this id, then applies any request overrides over them (top-level options and `userProfile` values both win over the profile). An unknown id starts with an empty profile. The id is 1-64 letters, digits, `-` or `_`; any other value is `400 VALIDATION_ERROR`. |
| `useRemoteDebuggingPort` | `boolean` | No | query | If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. When omitted, the instance keeps its setting. |
| `remoteDebuggingPort` | `number` | No | query | Ignored. The kit always assigns the DevTools port itself (a caller-supplied value is never honoured, for isolation); read the assigned URLs from `/devtools-url` or the instance metadata. Kept only so older clients do not fail validation. |
| `remoteDebuggingAddress` | `string` | No | query | Interface address to ask of the browser for the DevTools port: a host name or IPv4 address (`400 VALIDATION_ERROR` naming `remoteDebuggingAddress` otherwise). Empty means not set. Current Chrome ignores it and listens on `127.0.0.1` only; the metadata's `remoteDebuggingAddress` is the address really in use. Connect through the URLs `/devtools-url` returns. |
| `extensions` | `string` | No | query | Comma-separated list (or JSON array string) of absolute extension directory paths to load. A path that contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile. |
| `extensionsDir` | `string` | No | query | Directory containing extension subfolders to load (each subfolder is treated as an extension). A subfolder whose name contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile. |
| `extensionsStoreIds` | `string` | No | query | Chrome Web Store extension IDs to download and load (Chromium only). Requires `showBrowser=true` and works only with `browser=chromium`. Each ID is 32 letters from `a` to `p`; anything else, or an ID the store does not offer, is a `400 VALIDATION_ERROR`. Downloads of the same extension are serialized across instances; an instance that waits more than 5 minutes for another instance's download fails with a "try again later" error. |
| `proxyServer` | `string` | No | query | Proxy server URL (http, https, socks4, socks5, socks5h) with a host (on Firefox a SOCKS URL with its port); anything else, or credentials in the URL itself (`user:pass@`, send them as `proxyUsername` and `proxyPassword`), is `400 VALIDATION_ERROR` |
| `proxyUsername` | `string` | No | query | Proxy username (if required). Only with an `http://` or `https://` `proxyServer`: the browser cannot authenticate to a SOCKS proxy, so `proxyUsername` or `proxyPassword` with a `socks://`, `socks4://`, `socks5://` or `socks5h://` proxy is a `400 VALIDATION_ERROR`. |
| `proxyPassword` | `string` | No | query | Proxy password (if required) |
| `proxyBypass` | `string` | No | query | Comma-separated list of hosts that should bypass the proxy. A NUL character is `400 VALIDATION_ERROR`. |
| `enableQuic` | `boolean` | No | query | Enable QUIC/HTTP3 transport (`false` blocks QUIC). When omitted, the instance keeps its setting. |
| `enableDnsOverHttps` | `boolean` | No | query | Enable DNS-over-HTTPS for browser DNS resolution. When omitted, the instance keeps its setting. |
| `dnsOverHttpsUrl` | `string` | No | query | DoH resolver URL (HTTPS only, without a user name or password). When omitted, the instance keeps its setting. |
| `display` | `number \| string` | No | query | X display number or identifier for headful mode. Required when `showBrowser=true` and no `DISPLAY` environment variable is set on the server. The number must be from 1 to 65535 (`400 VALIDATION_ERROR` otherwise). |
| `showBrowser` | `boolean` | No | query | Whether to run the browser headful (visible). When omitted, the instance keeps its setting. |
| `sessionName` | `string` | No | query | Custom session name for identifying this browser instance |
| `timezoneId` | `string` | No | query | IANA timezone identifier for browser geolocation. Matched in any letter case and passed to the browser in its canonical spelling (`europe/paris` becomes `Europe/Paris`). |
| `locale` | `string` | No | query | BCP 47 language tag for browser locale |
| `userAgent` | `string` | No | query | User agent string to apply to the browser context. |
| `viewport` | `string` | No | query | Viewport configuration as JSON string. Example: {"width":1920,"height":1080,"deviceScaleFactor":1} Pass `null` to disable fixed-viewport emulation entirely: the page then follows the real browser window size (responsive; most useful in headful mode). |
| `noViewport` | `boolean` | No | query | Set to `true` to disable fixed-viewport emulation (alias for `viewport=null`). The page then resizes with the browser window instead of being pinned to an emulated resolution. Cannot be combined with a fixed `viewport` object. On a restart, `false` turns off a `noViewport=true` the instance was started with, and the default viewport comes back. When omitted, the instance keeps its setting. |
| `geolocation` | `string` | No | query | Geolocation configuration as JSON string. Example: {"latitude":40.7128,"longitude":-74.0060,"accuracy":100} Anything other than a JSON object (`null`, an array, a number) is a `400 VALIDATION_ERROR`, and so is an object without both `latitude` and `longitude` or with a negative `accuracy` (meters). |
| `launchArguments` | `string[]` | No | query | Additional Chromium/Firefox command-line arguments. Pass the query key repeatedly (`launchArguments=--a&launchArguments=--b`) or a single JSON array string (`launchArguments=["--a","--b"]`); every value is kept. Entries must be strings without a NUL character (400 otherwise). On Chromium, every entry must be a switch (`--name` or `--name=value`) that does not open a page: a positional URL or path and `--app` are refused, because a startup page loads before the browser's local-file block is in place. A kit started with local-file access enabled accepts `--app`. On every engine an entry that is not a switch is refused, and so are `--user-data-dir` and `--remote-debugging-pipe` on Chromium and `-profile` and `-juggler` on Firefox, which the kit manages itself (`400 VALIDATION_ERROR`). Chromium switches that name a program, library or file for the browser to run, load or write are refused whatever the kit's settings (`400 VALIDATION_ERROR`): every `--*-cmd-prefix`, `--*-launcher`, `--*-path`, `--*-dir`, `--*-file` and `--*-file-name`, `--load-apps`, `--load-and-launch-app`, `--pack-extension`, `--pack-extension-key`, `--webrtc-event-logging`, `--csd-debug-feature-directory`, `--browser-subprocess-path`, `--load-extension` and `--disable-extensions-except` (use `extensions`), `--register-pepper-plugins`, `--ppapi-flash-path`, `--log-file`, `--log-net-log`, `--trace-startup-file`, `--crash-dumps-dir`, `--trace-to-file`, `--trace-to-file-name`, `--disk-cache-dir`, `--ssl-key-log-file`, `--trace-config-file`, `--screenshot`, `--print-to-pdf`, `--custom-devtools-frontend`, `--export-uma-logs-to-file`, `--export-ukm-logs-to-file`, `--dump-browser-histograms`, `--enable-tracing-output`, `--local-sync-backend-dir`, and a `--js-flags` that passes V8 a flag that writes files (`--logfile`, `--log` and `--log-*`, `--prof*`, `--perf-*`, `--trace-turbo*`, `--redirect-code-traces*`, `--ll-prof`, `--gc-fake-mmap`, any `--*-file`, `--*-file-name`, `--*-filename`, `--*-path` or `--*-dir`); other V8 flags such as `--expose-gc` are accepted. On Firefox, flags that open a remote-control listener are refused the same way: `-marionette`, `--remote-debugging-port`, `--remote-allow-*`, `--start-debugger-server`, `--jsdebugger`, `--wait-for-jsdebugger` (one or two dashes, any case). |
| `browser` | `"chromium" \| "firefox"` | No | query | Browser engine (`chromium` or `firefox`). The raw HTTP query also accepts `chrome` as an alias of `chromium`; the SDK and the CLI accept only `chromium` and `firefox`. Fixed for the life of the instance: when omitted, the instance keeps its engine. |
| `firefoxVersion` | `string` | No | query | Firefox version label (informational only). Playwright-managed Firefox builds are used by default. If omitted, a Playwright Firefox build is downloaded on demand. A value that is not a label (letters, digits, `.`, `-` or `_`, at most 64 characters) is ignored. |
| `firefoxExecutablePath` | `string` | No | query | Absolute path to a Firefox executable already on the computer (overrides download). It must be a file the browser's user may execute, and its real path (links resolved) must be a Firefox executable in a location this browser service accepts, such as its own Firefox folder. Anything else is `400 VALIDATION_ERROR`. It must also be the Firefox build this browser service downloads itself: another build is not refused, but it may fail to start, or start with requests on its tabs failing. |
| `showDevtools` | `boolean` | No | query | Whether to open DevTools for every tab on launch (headful Chromium only). When omitted, the instance keeps its setting. |
| `userProfile` | `Record&lt;string, unknown&gt;` | No | query | Optional user profile object (JSON string): `locale`, `timezoneId`, `userAgentString`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `deviceProfile.viewport`, `deviceProfile.isMobile` and `deviceProfile.hasTouch`. Precedence for each field: the top-level request option (`locale`, `timezoneId`, `userAgent`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `viewport`, `isMobile`, `hasTouch`) &gt; `userProfile` &gt; the fingerprint profile (`fingerprintId`, `default` when omitted) &gt; the engine default. A value set here always replaces the fingerprint profile's value. `geolocation` and `deviceProfile.viewport` must be objects and get the same checks as the top-level `geolocation` and `viewport`; `deviceProfile.isMobile` and `deviceProfile.hasTouch` must be booleans, and the three media features take the top-level values; a bad value is a `400 VALIDATION_ERROR` naming the field. `deviceProfile.isMobile: true` with Firefox is refused as `isMobile=true` is. An empty value (`null`, `false`, `0`, `""`) is treated as not set; any other value that is not an object is `400 VALIDATION_ERROR`. |
| `isMobile` | `boolean` | No | query | Emulate a mobile device: the page's `&lt;meta name="viewport"&gt;` is honoured and touch events are enabled, as on a phone. `true` or `false` (also `1`/`0`, `yes`/`no`, `on`/`off`; a bare `?isMobile` is `true`); any other value is `400 VALIDATION_ERROR`. Chromium only: `isMobile=true` with `browser=firefox` is `400 VALIDATION_ERROR`, answered before anything starts. Needs a fixed viewport: `isMobile=true` (or `userProfile.deviceProfile.isMobile`) with `noViewport=true` or `viewport=null`, or with no viewport of the caller's own on a fingerprint profile whose `context.viewport` is null, is `400 VALIDATION_ERROR`. Combine it with `viewport` (and its `deviceScaleFactor`), `userAgent` and `hasTouch` for a consistent phone profile. Overrides `userProfile.deviceProfile.isMobile` and a fingerprint profile's `context.isMobile`. |
| `hasTouch` | `boolean` | No | query | Emulate a touch screen: touch events on both engines, and `navigator.maxTouchPoints` above 0 on Chromium (Firefox leaves it at 0). Same value forms as `isMobile`; any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.deviceProfile.hasTouch` and a fingerprint profile's `context.hasTouch`. |
| `colorScheme` | `"light" \| "dark" \| "no-preference"` | No | query | The `prefers-color-scheme` media feature pages see: `light`, `dark` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.colorScheme` and a fingerprint profile's `context.colorScheme`; omitted everywhere, the engine's default (`light`). |
| `reducedMotion` | `"reduce" \| "no-preference"` | No | query | The `prefers-reduced-motion` media feature pages see: `reduce` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.reducedMotion` and a fingerprint profile's `context.reducedMotion`. |
| `forcedColors` | `"active" \| "none"` | No | query | The `forced-colors` media feature pages see: `active` or `none`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.forcedColors` and a fingerprint profile's `context.forcedColors`. |
| `permissions` | `string[]` | No | query | Browser permissions granted to every site from the start, so pages never show the prompt: a comma-separated list, a JSON array string, or the query key repeated. Chromium: `geolocation`, `midi`, `midi-sysex`, `notifications`, `camera`, `microphone`, `background-sync`, `ambient-light-sensor`, `accelerometer`, `gyroscope`, `magnetometer`, `clipboard-read`, `clipboard-write`, `payment-handler`, `storage-access`, `local-fonts`, `local-network-access`, `screen-wake-lock`. Firefox: `geolocation`, `persistent-storage`, `push`, `notifications`, `screen-wake-lock`, `local-network-access`. Any other name, or a name the engine does not grant, is `400 VALIDATION_ERROR` (at most 32 names). The list replaces a fingerprint profile's `context.permissions`; an empty list grants none. A `geolocation` in effect always adds the `geolocation` permission. |
| `webrtcPolicy` | `"default" \| "default_public_interface_only" \| "default_public_and_private_interfaces" \| "disable_non_proxied_udp"` | No | query | Which network addresses WebRTC may use, so a page cannot read the computer's local or real address through it: `default` (the browser's own behaviour), `default_public_and_private_interfaces` (only the default route's interfaces), `default_public_interface_only` (only the default route's public address; no local addresses), `disable_non_proxied_udp` (no UDP that does not go through the proxy; WebRTC then needs a proxy to connect). Any other value is `400 VALIDATION_ERROR`. Chromium gets the `--webrtc-ip-handling-policy` switch, and its older name `--force-webrtc-ip-handling-policy`, added to your `launchArguments` (an entry of your own with either name next to `webrtcPolicy` is `400 VALIDATION_ERROR`; one from a fingerprint profile is replaced). Firefox gets the closest `media.peerconnection.ice.*` preferences (`default_address_only`, `no_host`, `proxy_only_if_behind_proxy`, `proxy_only`). Omitted, nothing is changed. |
| `expectedGeneration` | `string` | No | query | Act only on the instance you last saw: the `instanceGeneration` from `/metadata` or `/start`. When another instance runs at the address (it was restarted or replaced), or none does, the answer is `409 INSTANCE_CHANGED` with `details.expected` set to the current generation (or `null`), and nothing is stopped, started or changed. An empty value, a repeated query key (whatever a JSON body sends), a JSON `null` or a value that is not a string is `400 VALIDATION_ERROR`. |
| `unset` | `string` | No | query | Launch options to clear on this restart instead of inheriting them: a comma-separated list of option names (`unset=proxyServer,userAgent`; in a JSON body, an array of names). A cleared option takes the value it has when never set (the fingerprint profile's, else the default a fresh `/start` sends: `unset=stealth` is stealth again). Every launch option can be cleared, by its name or an alias (`noViewport` clears `viewport`, `quic` and `disableQuic` clear `enableQuic`, `doh` and `disableDnsOverHttps` clear `enableDnsOverHttps`, `dohUrl` clears `dnsOverHttpsUrl`). Clearing any Chrome version spelling (`chromiumVersion`, `chromeVersion`, `chromiumChannel`, `chromiumBuildId`) clears all four, and clearing `proxyServer` also clears `proxyUsername`, `proxyPassword` and `proxyBypass`. A name that is not a launch option (routing keys such as `browser_host`, `browser_port`, request controls such as `start`), an option this request also sets, or a JSON `null`, is `400 VALIDATION_ERROR` before anything stops. The cleared options are removed before the merge, and the merged result gets the usual checks before the running instance is stopped. Only on `/restart` (on `/start` it is `400 VALIDATION_ERROR`). Clearing `allowedOrigins` returns to the server's own origin list, or to no scope when the server has none. Clearing `checkpointId` starts with temporary storage and keeps the old checkpoint. Clearing `defaultMotion` returns to `instant`. |
| `stealth` | `boolean` | No | query | Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. When omitted, the instance keeps its setting. Bare `?stealth` is treated as `true`. |
| `iframe` | `boolean` | No | query | The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. When omitted, the instance keeps its setting. |
| `iframe_url` | `string` | No | query | Explicit URL for the display iframe. |
| `maximize_new_windows` | `boolean` | No | query | Control the `maximize_new_windows` flag stamped onto the generated display URL (always explicit `true`/`false`); when true the hoody-display client opens new top-level app windows maximized. When omitted, the instance keeps its setting. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `checkpointId` | `string` | No | query | Saved browser state to launch with, named by the caller: `cp_` followed by 32 lowercase hexadecimal digits. Only /start, /restart and /launch-preview accept it. Needs checkpoint storage on the server: `GET /checkpoints` answers `enabled: false` when there is none, and a `checkpointId` is then `400 VALIDATION_ERROR`. The first launch with a new name creates the checkpoint. Omit it to keep the running instance's choice on reuse or restart. A checkpoint holds one browser family and belongs to at most one instance at a time (`409 CHECKPOINT_IN_USE`). |
| `defaultMotion` | `"instant" \| "smooth"` | No | query | How `/action` and `/actions` pace input on this instance when a request does not say: `instant` (the default: input goes out at once) or `smooth` (natural pointer paths and varied typing and key timing; see `motion` on `POST /action`). A request's own `motion` wins. Launch option of `/start`, `/restart` and `/launch-preview` only (on any other route that addresses an instance it is `400 VALIDATION_ERROR`; `/stop`, `/shutdown`, `/devtools-url` and the server-wide routes ignore it); not taken from a fingerprint profile or `userProfile`. On a running instance, omit it to keep the current setting; a different explicit value on `/start` is `409 REQUIRES_RESTART` (an instance that never set it counts as `instant`). On `/restart`, omitted keeps the current setting and `unset=defaultMotion` returns to `instant`. Repeating it in the query is `400 VALIDATION_ERROR`, even when a JSON body sets it. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesRestartResponse`

**CLI:** `hoody browser restart`

---

### `shutdown`

**GET** `/api/v1/browser/shutdown`

Shutdown browser instance

```typescript
client.browser.instances.shutdown(options?: { browser_id?: string; shareKey?: string }): Promise<BrowserInstancesShutdownResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesShutdownResponse`

**CLI:** `hoody browser shutdown`

---

### `start`

**GET** `/api/v1/browser/start`

Create or retrieve browser instance

```typescript
client.browser.instances.start(options?: { browser_id?: string; chromiumVersion?: string; fingerprintId?: string; useRemoteDebuggingPort?: boolean; remoteDebuggingPort?: number; remoteDebuggingAddress?: string; extensions?: string; extensionsDir?: string; extensionsStoreIds?: string; proxyServer?: string; proxyUsername?: string; proxyPassword?: string; proxyBypass?: string; enableQuic?: boolean; enableDnsOverHttps?: boolean; dnsOverHttpsUrl?: string; display?: number | string; showBrowser?: boolean; sessionName?: string; timezoneId?: string; locale?: string; userAgent?: string; viewport?: string; noViewport?: boolean; geolocation?: string; launchArguments?: string[]; browser?: "chromium" | "firefox"; firefoxVersion?: string; firefoxExecutablePath?: string; showDevtools?: boolean; userProfile?: Record<string, unknown>; isMobile?: boolean; hasTouch?: boolean; colorScheme?: "light" | "dark" | "no-preference"; reducedMotion?: "reduce" | "no-preference"; forcedColors?: "active" | "none"; permissions?: string[]; webrtcPolicy?: "default" | "default_public_interface_only" | "default_public_and_private_interfaces" | "disable_non_proxied_udp"; expectedGeneration?: string; exclusive?: boolean; stealth?: boolean; iframe?: boolean; iframe_url?: string; maximize_new_windows?: boolean; allowedOrigins?: string[]; checkpointId?: string; defaultMotion?: "instant" | "smooth"; shareKey?: string }): Promise<BrowserInstancesStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `chromiumVersion` | `string` | No | query | Chromium/Chrome version selection for the instance. This option applies only when `browser=chromium`. Supported formats: - Full version: `136.0.7103.113` - Major version: `136` (the build supplied with the computer when it has that major, else a known stable patch for the current OS) - Channel tag: `stable`, `beta`, `dev`, `canary` Any other value is a `400 VALIDATION_ERROR` naming `chromiumVersion`. A full version that no download source has is a `400 VALIDATION_ERROR` too, answered once the download is refused. A major version with no known build is treated as if omitted. Omitted, the server uses the Chrome major of a `userAgent` you pass, and otherwise the Chrome build supplied with the computer: the stable build from its last successful update, so it starts without a download. It may lag the newest stable, and `browserFullVersion` in the metadata reports the version that started. If the computer has no supplied build, the server resolves the current `stable` build. Pass `stable` (or a version) to resolve it when the instance starts; a build the computer does not have is downloaded on first use. The request **blocks** until the requested browser build is available on the server. |
| `fingerprintId` | `string` | No | query | Base fingerprint profile id. The server uses the `context` and `launch` defaults of the configured fingerprint profile with this id, then applies any request overrides over them (top-level options and `userProfile` values both win over the profile). An unknown id starts with an empty profile. The id is 1-64 letters, digits, `-` or `_`; any other value is `400 VALIDATION_ERROR`. |
| `useRemoteDebuggingPort` | `boolean` | No | query | If `true`, the instance will launch Chromium with `--remote-debugging-port` and will populate `webSocketDebuggerUrl` in metadata responses. |
| `remoteDebuggingPort` | `number` | No | query | Ignored. The kit always assigns the DevTools port itself (a caller-supplied value is never honoured, for isolation); read the assigned URLs from `/devtools-url` or the instance metadata. Kept only so older clients do not fail validation. |
| `remoteDebuggingAddress` | `string` | No | query | Interface address to ask of the browser for the DevTools port: a host name or IPv4 address (`400 VALIDATION_ERROR` naming `remoteDebuggingAddress` otherwise). Empty means not set. Current Chrome ignores it and listens on `127.0.0.1` only; the metadata's `remoteDebuggingAddress` is the address really in use. Connect through the URLs `/devtools-url` returns. |
| `extensions` | `string` | No | query | Comma-separated list (or JSON array string) of absolute extension directory paths to load. A path that contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile. |
| `extensionsDir` | `string` | No | query | Directory containing extension subfolders to load (each subfolder is treated as an extension). A subfolder whose name contains a comma is `400 VALIDATION_ERROR`. Extensions are Chromium only (`browser=chromium`, the default; with Firefox `extensions`, `extensionsDir` and `extensionsStoreIds` are `400 VALIDATION_ERROR`) and require `showBrowser=true` (headful mode); they launch a persistent profile. |
| `extensionsStoreIds` | `string` | No | query | Comma-separated list (or JSON array string) of Chrome Web Store extension IDs to download and load. Requires `showBrowser=true` and works only with `browser=chromium`. Each ID is 32 letters from `a` to `p`; anything else, or an ID the store does not offer, is a `400 VALIDATION_ERROR`. Downloads of the same extension are serialized across instances; an instance that waits more than 5 minutes for another instance's download fails with a "try again later" error. |
| `proxyServer` | `string` | No | query | Proxy server for browser traffic: an `http://`, `https://`, `socks4://`, `socks5://` or `socks5h://` URL with a host, or `socks://` on Chromium only; anything else is `400 VALIDATION_ERROR`. On Firefox a SOCKS URL needs its port (Firefox has no default SOCKS port). `socks5h://` is passed to the browser as `socks5://`, which resolves hostnames through the proxy too. Credentials in the URL itself (`user:pass@`) are `400 VALIDATION_ERROR`: send them as `proxyUsername` and `proxyPassword`. It replaces a proxy set in the fingerprint profile. Example: `socks5://127.0.0.1:9050` |
| `proxyUsername` | `string` | No | query | Proxy username (if required). Only with an `http://` or `https://` `proxyServer`: the browser cannot authenticate to a SOCKS proxy, so `proxyUsername` or `proxyPassword` with a `socks://`, `socks4://`, `socks5://` or `socks5h://` proxy is a `400 VALIDATION_ERROR`. |
| `proxyPassword` | `string` | No | query | Proxy password (if required) |
| `proxyBypass` | `string` | No | query | Comma-separated list of hosts that should bypass the proxy. A NUL character is `400 VALIDATION_ERROR`. |
| `enableQuic` | `boolean` | No | query | Enable QUIC/HTTP3 transport. Defaults to `false` (QUIC blocked). Use `enableQuic=true` to re-enable QUIC. |
| `enableDnsOverHttps` | `boolean` | No | query | Enable DNS-over-HTTPS for browser DNS resolution. Defaults to `true`. The browser then asks the resolver of `dnsOverHttpsUrl` and no other: `localhost` and names in the computer's `/etc/hosts` still open, but names only the computer's own DNS knows do not, and nothing resolves while the resolver cannot be reached. `false` uses the computer's own DNS. With a proxy, the proxy resolves the names of pages. |
| `dnsOverHttpsUrl` | `string` | No | query | DoH resolver URL (HTTPS only, without a user name or password: `400 VALIDATION_ERROR`). Chromium keeps it in the browser's profile, so a checkpoint holds it too. Defaults to Cloudflare: `https://cloudflare-dns.com/dns-query`. |
| `display` | `number \| string` | No | query | X display number or identifier for headful mode. Required when `showBrowser=true` and no `DISPLAY` environment variable is set on the server. The number must be from 1 to 65535 (`400 VALIDATION_ERROR` otherwise). |
| `showBrowser` | `boolean` | No | query | Whether to run the browser headful (visible). Defaults to `true`. |
| `sessionName` | `string` | No | query | Custom session name for identifying this browser instance |
| `timezoneId` | `string` | No | query | IANA timezone identifier for browser geolocation. Matched in any letter case and passed to the browser in its canonical spelling (`europe/paris` becomes `Europe/Paris`). |
| `locale` | `string` | No | query | BCP 47 language tag for browser locale |
| `userAgent` | `string` | No | query | User agent string to apply to the browser context. |
| `viewport` | `string` | No | query | Viewport configuration as JSON string. Example: {"width":1920,"height":1080,"deviceScaleFactor":1} Pass `null` to disable fixed-viewport emulation entirely: the page then follows the real browser window size (responsive; most useful in headful mode). |
| `noViewport` | `boolean` | No | query | Set to `true` to disable fixed-viewport emulation (alias for `viewport=null`). The page then resizes with the browser window instead of being pinned to an emulated resolution. Cannot be combined with a fixed `viewport` object. |
| `geolocation` | `string` | No | query | Geolocation configuration as JSON string. Example: {"latitude":40.7128,"longitude":-74.0060,"accuracy":100} Anything other than a JSON object (`null`, an array, a number) is a `400 VALIDATION_ERROR`, and so is an object without both `latitude` and `longitude` or with a negative `accuracy` (meters). |
| `launchArguments` | `string[]` | No | query | Additional Chromium/Firefox command-line arguments. Pass the query key repeatedly (`launchArguments=--a&launchArguments=--b`) or a single JSON array string (`launchArguments=["--a","--b"]`); every value is kept. Entries must be strings without a NUL character (400 otherwise). On Chromium, every entry must be a switch (`--name` or `--name=value`) that does not open a page: a positional URL or path and `--app` are refused, because a startup page loads before the browser's local-file block is in place. A kit started with local-file access enabled accepts `--app`. On every engine an entry that is not a switch is refused, and so are `--user-data-dir` and `--remote-debugging-pipe` on Chromium and `-profile` and `-juggler` on Firefox, which the kit manages itself (`400 VALIDATION_ERROR`). Chromium switches that name a program, library or file for the browser to run, load or write are refused whatever the kit's settings (`400 VALIDATION_ERROR`): every `--*-cmd-prefix`, `--*-launcher`, `--*-path`, `--*-dir`, `--*-file` and `--*-file-name`, `--load-apps`, `--load-and-launch-app`, `--pack-extension`, `--pack-extension-key`, `--webrtc-event-logging`, `--csd-debug-feature-directory`, `--browser-subprocess-path`, `--load-extension` and `--disable-extensions-except` (use `extensions`), `--register-pepper-plugins`, `--ppapi-flash-path`, `--log-file`, `--log-net-log`, `--trace-startup-file`, `--crash-dumps-dir`, `--trace-to-file`, `--trace-to-file-name`, `--disk-cache-dir`, `--ssl-key-log-file`, `--trace-config-file`, `--screenshot`, `--print-to-pdf`, `--custom-devtools-frontend`, `--export-uma-logs-to-file`, `--export-ukm-logs-to-file`, `--dump-browser-histograms`, `--enable-tracing-output`, `--local-sync-backend-dir`, and a `--js-flags` that passes V8 a flag that writes files (`--logfile`, `--log` and `--log-*`, `--prof*`, `--perf-*`, `--trace-turbo*`, `--redirect-code-traces*`, `--ll-prof`, `--gc-fake-mmap`, any `--*-file`, `--*-file-name`, `--*-filename`, `--*-path` or `--*-dir`); other V8 flags such as `--expose-gc` are accepted. On Firefox, flags that open a remote-control listener are refused the same way: `-marionette`, `--remote-debugging-port`, `--remote-allow-*`, `--start-debugger-server`, `--jsdebugger`, `--wait-for-jsdebugger` (one or two dashes, any case). |
| `browser` | `"chromium" \| "firefox"` | No | query | Browser engine to use (`chromium` or `firefox`). The raw HTTP query also accepts `chrome` as an alias of `chromium`; the SDK and the CLI accept only `chromium` and `firefox`. Fixed for the life of the instance. |
| `firefoxVersion` | `string` | No | query | Firefox version label (informational only). Playwright-managed Firefox builds are used by default. If omitted, a Playwright Firefox build is downloaded on demand. A value that is not a label (letters, digits, `.`, `-` or `_`, at most 64 characters) is ignored. |
| `firefoxExecutablePath` | `string` | No | query | Absolute path to a Firefox executable already on the computer (overrides download). It must be a file the browser's user may execute, and its real path (links resolved) must be a Firefox executable in a location this browser service accepts, such as its own Firefox folder. Anything else is `400 VALIDATION_ERROR`. It must also be the Firefox build this browser service downloads itself: another build is not refused, but it may fail to start, or start with requests on its tabs failing. |
| `showDevtools` | `boolean` | No | query | Whether to open DevTools for every tab on launch (headful Chromium only) |
| `userProfile` | `Record&lt;string, unknown&gt;` | No | query | Optional user profile object (JSON string): `locale`, `timezoneId`, `userAgentString`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `deviceProfile.viewport`, `deviceProfile.isMobile` and `deviceProfile.hasTouch`. Precedence for each field: the top-level request option (`locale`, `timezoneId`, `userAgent`, `geolocation`, `colorScheme`, `reducedMotion`, `forcedColors`, `viewport`, `isMobile`, `hasTouch`) &gt; `userProfile` &gt; the fingerprint profile (`fingerprintId`, `default` when omitted) &gt; the engine default. A value set here always replaces the fingerprint profile's value. `geolocation` and `deviceProfile.viewport` must be objects and get the same checks as the top-level `geolocation` and `viewport`; `deviceProfile.isMobile` and `deviceProfile.hasTouch` must be booleans, and the three media features take the top-level values; a bad value is a `400 VALIDATION_ERROR` naming the field. `deviceProfile.isMobile: true` with Firefox is refused as `isMobile=true` is. An empty value (`null`, `false`, `0`, `""`) is treated as not set; any other value that is not an object is `400 VALIDATION_ERROR`. |
| `isMobile` | `boolean` | No | query | Emulate a mobile device: the page's `&lt;meta name="viewport"&gt;` is honoured and touch events are enabled, as on a phone. `true` or `false` (also `1`/`0`, `yes`/`no`, `on`/`off`; a bare `?isMobile` is `true`); any other value is `400 VALIDATION_ERROR`. Chromium only: `isMobile=true` with `browser=firefox` is `400 VALIDATION_ERROR`, answered before anything starts. Needs a fixed viewport: `isMobile=true` (or `userProfile.deviceProfile.isMobile`) with `noViewport=true` or `viewport=null`, or with no viewport of the caller's own on a fingerprint profile whose `context.viewport` is null, is `400 VALIDATION_ERROR`. Combine it with `viewport` (and its `deviceScaleFactor`), `userAgent` and `hasTouch` for a consistent phone profile. Overrides `userProfile.deviceProfile.isMobile` and a fingerprint profile's `context.isMobile`. |
| `hasTouch` | `boolean` | No | query | Emulate a touch screen: touch events on both engines, and `navigator.maxTouchPoints` above 0 on Chromium (Firefox leaves it at 0). Same value forms as `isMobile`; any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.deviceProfile.hasTouch` and a fingerprint profile's `context.hasTouch`. |
| `colorScheme` | `"light" \| "dark" \| "no-preference"` | No | query | The `prefers-color-scheme` media feature pages see: `light`, `dark` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.colorScheme` and a fingerprint profile's `context.colorScheme`; omitted everywhere, the engine's default (`light`). |
| `reducedMotion` | `"reduce" \| "no-preference"` | No | query | The `prefers-reduced-motion` media feature pages see: `reduce` or `no-preference`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.reducedMotion` and a fingerprint profile's `context.reducedMotion`. |
| `forcedColors` | `"active" \| "none"` | No | query | The `forced-colors` media feature pages see: `active` or `none`. Any other value is `400 VALIDATION_ERROR`. Overrides `userProfile.forcedColors` and a fingerprint profile's `context.forcedColors`. |
| `permissions` | `string[]` | No | query | Browser permissions granted to every site from the start, so pages never show the prompt: a comma-separated list, a JSON array string, or the query key repeated. Chromium: `geolocation`, `midi`, `midi-sysex`, `notifications`, `camera`, `microphone`, `background-sync`, `ambient-light-sensor`, `accelerometer`, `gyroscope`, `magnetometer`, `clipboard-read`, `clipboard-write`, `payment-handler`, `storage-access`, `local-fonts`, `local-network-access`, `screen-wake-lock`. Firefox: `geolocation`, `persistent-storage`, `push`, `notifications`, `screen-wake-lock`, `local-network-access`. Any other name, or a name the engine does not grant, is `400 VALIDATION_ERROR` (at most 32 names). The list replaces a fingerprint profile's `context.permissions`; an empty list grants none. A `geolocation` in effect always adds the `geolocation` permission. |
| `webrtcPolicy` | `"default" \| "default_public_interface_only" \| "default_public_and_private_interfaces" \| "disable_non_proxied_udp"` | No | query | Which network addresses WebRTC may use, so a page cannot read the computer's local or real address through it: `default` (the browser's own behaviour), `default_public_and_private_interfaces` (only the default route's interfaces), `default_public_interface_only` (only the default route's public address; no local addresses), `disable_non_proxied_udp` (no UDP that does not go through the proxy; WebRTC then needs a proxy to connect). Any other value is `400 VALIDATION_ERROR`. Chromium gets the `--webrtc-ip-handling-policy` switch, and its older name `--force-webrtc-ip-handling-policy`, added to your `launchArguments` (an entry of your own with either name next to `webrtcPolicy` is `400 VALIDATION_ERROR`; one from a fingerprint profile is replaced). Firefox gets the closest `media.peerconnection.ice.*` preferences (`default_address_only`, `no_host`, `proxy_only_if_behind_proxy`, `proxy_only`). Omitted, nothing is changed. |
| `expectedGeneration` | `string` | No | query | Act only on the instance you last saw: the `instanceGeneration` from `/metadata` or `/start`. When another instance runs at the address (it was restarted or replaced), or none does, the answer is `409 INSTANCE_CHANGED` with `details.expected` set to the current generation (or `null`), and nothing is stopped, started or changed. An empty value, a repeated query key (whatever a JSON body sends), a JSON `null` or a value that is not a string is `400 VALIDATION_ERROR`. |
| `exclusive` | `boolean` | No | query | Only start a new browser. When one already runs, starts or restarts at the address, whoever started it, the answer is `409 INSTANCE_EXISTS` and nothing is started or changed; one that is stopping is waited for. Of several such starts sent at the same moment only one succeeds, so a `200` means that this request started the browser. Default `false`: a running browser is returned. Any value but `true` or `false`, a repeated query key, or `expectedGeneration` beside `true` is `400 VALIDATION_ERROR`. |
| `stealth` | `boolean` | No | query | Launch Chromium in stealth mode using Patchright (anti-detection patches). Only applies to `browser=chromium`. Ignored for Firefox. Defaults to `true`. Bare `?stealth` is treated as `true`. |
| `iframe` | `boolean` | No | query | The bare `/` URL serves the instance status page. Open `/?view=display` for the full-page display; if no display address can be resolved, the status page is returned. |
| `iframe_url` | `string` | No | query | Explicit URL for the display iframe. If not provided, the URL is auto-detected from the Host header subdomain pattern. |
| `maximize_new_windows` | `boolean` | No | query | Control the `maximize_new_windows` flag stamped onto generated display URLs (iframe pages, status pages, `iframe_url` metadata). The flag is always explicit (`true` or `false`); when true the hoody-display client opens new top-level app windows maximized. Enabled by default; set to `false` to keep the display client's centered default-size placement (the explicit `false` also overrides a display-side `default-settings.txt` enable). Explicit `iframe_url` values are never modified. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `checkpointId` | `string` | No | query | Saved browser state to launch with, named by the caller: `cp_` followed by 32 lowercase hexadecimal digits. Only /start, /restart and /launch-preview accept it. Needs checkpoint storage on the server: `GET /checkpoints` answers `enabled: false` when there is none, and a `checkpointId` is then `400 VALIDATION_ERROR`. The first launch with a new name creates the checkpoint. Omit it to keep the running instance's choice on reuse or restart. A checkpoint holds one browser family and belongs to at most one instance at a time (`409 CHECKPOINT_IN_USE`). |
| `defaultMotion` | `"instant" \| "smooth"` | No | query | How `/action` and `/actions` pace input on this instance when a request does not say: `instant` (the default: input goes out at once) or `smooth` (natural pointer paths and varied typing and key timing; see `motion` on `POST /action`). A request's own `motion` wins. Launch option of `/start`, `/restart` and `/launch-preview` only (on any other route that addresses an instance it is `400 VALIDATION_ERROR`; `/stop`, `/shutdown`, `/devtools-url` and the server-wide routes ignore it); not taken from a fingerprint profile or `userProfile`. On a running instance, omit it to keep the current setting; a different explicit value on `/start` is `409 REQUIRES_RESTART` (an instance that never set it counts as `instant`). On `/restart`, omitted keeps the current setting and `unset=defaultMotion` returns to `instant`. Repeating it in the query is `400 VALIDATION_ERROR`, even when a JSON body sets it. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesStartResponse`

**CLI:** `hoody browser start`

---

### `stop`

**GET** `/api/v1/browser/stop`

Stop browser instance

```typescript
client.browser.instances.stop(options?: { browser_id?: string; expectedGeneration?: string; shareKey?: string }): Promise<BrowserInstancesStopResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `expectedGeneration` | `string` | No | query | Act only on the instance you last saw: the `instanceGeneration` from `/metadata` or `/start`. When another instance runs at the address (it was restarted or replaced), or none does, the answer is `409 INSTANCE_CHANGED` with `details.expected` set to the current generation (or `null`), and nothing is stopped, started or changed. An empty value, a repeated query key (whatever a JSON body sends), a JSON `null` or a value that is not a string is `400 VALIDATION_ERROR`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserInstancesStopResponse`

**CLI:** `hoody browser stop`

---

## `client.browser.kit` (2 methods)

### `getHealth`

**GET** `/api/v1/browser/health`

Health check

```typescript
client.browser.kit.getHealth(): Promise<BrowserKitGetHealthResponse>
```

**Returns:** `BrowserKitGetHealthResponse`

**CLI:** `hoody browser health`

---

### `getStats`

**GET** `/api/v1/browser/metrics`

Server metrics

```typescript
client.browser.kit.getStats(): Promise<BrowserKitGetStatsResponse>
```

**Returns:** `BrowserKitGetStatsResponse`

**CLI:** `hoody browser stats`

---

## `client.browser.logs` (2 methods)

### `listConsole`

**GET** `/api/v1/browser/console`

Get console logs

```typescript
client.browser.logs.listConsole(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; type?: string; since?: string; clear?: boolean; allowedOrigins?: string[]; after?: string; limit?: number; shareKey?: string }): Promise<BrowserLogsListConsoleResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional guard: the instance generation from /metadata. A mismatch is `409 INSTANCE_CHANGED` and nothing is read or cleared (also when no instance exists: `details.expected` is null), so a `clear=true` meant for an instance that was since replaced does not empty its replacement's buffer. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |
| `type` | `string` | No | query | Filter by message type (log, error, warning, info, etc.). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`type must not be repeated`). |
| `since` | `string` | No | query | Only return entries at or after this time: an ISO 8601 date or date-time, like `2026-10-05T12:00:00Z`. Omitted or empty means no time filter. Any other value (an epoch number, a word like `yesterday`) is a `400 VALIDATION_ERROR` naming `since`, never an unfiltered list. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`since must not be repeated`). |
| `clear` | `boolean` | No | query | Clear the buffer after reading. `true` clears it; `false`, an empty value or omitting it leaves it. Any other value is a `400 VALIDATION_ERROR` naming `clear`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clear must not be repeated`). With a limit, clear only through nextCursor. Without a limit, clear all rows including staged observations. The returned page precedes clearing. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `after` | `string` | No | query | Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance and inherits the running instance's navigation scope: `allowedOrigins` with a cursor is a `400 VALIDATION_ERROR` naming `allowedOrigins`. |
| `limit` | `number` | No | query | Limit matching rows. Empty means the default. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserLogsListConsoleResponse`

**CLI:** `hoody browser logs console list`

---

### `listNetwork`

**GET** `/api/v1/browser/network`

Get network logs

```typescript
client.browser.logs.listNetwork(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; since?: string; clear?: boolean; allowedOrigins?: string[]; after?: string; limit?: number; urlPrefix?: string; method?: string; resourceType?: string; status?: string; state?: "request" | "response" | "finished" | "failed"; shareKey?: string }): Promise<BrowserLogsListNetworkResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional guard: the instance generation from /metadata. A mismatch is `409 INSTANCE_CHANGED` and nothing is read or cleared (also when no instance exists: `details.expected` is null), so a `clear=true` meant for an instance that was since replaced does not empty its replacement's buffer. An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |
| `since` | `string` | No | query | Only return entries at or after this time: an ISO 8601 date or date-time, like `2026-10-05T12:00:00Z`. Omitted or empty means no time filter. Any other value (an epoch number, a word like `yesterday`) is a `400 VALIDATION_ERROR` naming `since`, never an unfiltered list. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`since must not be repeated`). |
| `clear` | `boolean` | No | query | Clear the buffer after reading. `true` clears it; `false`, an empty value or omitting it leaves it. Any other value is a `400 VALIDATION_ERROR` naming `clear`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clear must not be repeated`). With a limit, clear only through nextCursor. Without a limit, clear all rows including staged observations. The returned page precedes clearing. A full clear advances past its own staged losses. A limited clear can report these losses on the next read. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `after` | `string` | No | query | Return only entries after this cursor: a `nextCursor` (or an entry's `cursor`) from an earlier read of this same route. An empty or malformed cursor, one from another route, or one ahead of the newest position is `400 VALIDATION_ERROR`. A cursor of an instance that was replaced or no longer runs is `409 INSTANCE_CHANGED`. A request with a cursor never starts an instance and inherits the running instance's navigation scope: `allowedOrigins` with a cursor is a `400 VALIDATION_ERROR` naming `allowedOrigins`. |
| `limit` | `number` | No | query | Limit matching rows. Empty means the default. |
| `urlPrefix` | `string` | No | query | Only requests whose address starts with this text. Capitals count; `#` is `400 VALIDATION_ERROR`, because a request address has no fragment. Not together with `clear=true` (`400 VALIDATION_ERROR`). |
| `method` | `string` | No | query | Only requests with this HTTP method, in capital letters. Not together with `clear=true` (`400 VALIDATION_ERROR`). |
| `resourceType` | `string` | No | query | Only requests of these types, separated by commas: `document`, `stylesheet`, `image`, `media`, `font`, `script`, `texttrack`, `xhr`, `fetch`, `eventsource`, `websocket`, `manifest`, `other`, `ping`, `beacon`, `cspreport`. `xhr,fetch` are the calls a page makes for data. Not together with `clear=true` (`400 VALIDATION_ERROR`). |
| `status` | `string` | No | query | Only requests answered with this HTTP status (`404`) or class (`4xx`). A request without an answer never matches. Not together with `clear=true` (`400 VALIDATION_ERROR`). |
| `state` | `"request" \| "response" \| "finished" \| "failed"` | No | query | Only requests in this state. Not together with `clear=true` (`400 VALIDATION_ERROR`). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserLogsListNetworkResponse`

**CLI:** `hoody browser logs network list`

---

## `client.browser.network` (1 method)

### `exportHar`

**GET** `/api/v1/browser/network/har`

Export the requests on record as a HAR file

```typescript
client.browser.network.exportHar(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; tabId?: number; urlPrefix?: string; method?: string; resourceType?: string; status?: string; state?: "request" | "response" | "finished" | "failed"; body?: "none" | "response" | "request" | "both"; includeSecrets?: boolean; shareKey?: string }): Promise<BrowserNetworkExportHarResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000). |
| `tabId` | `number` | No | query | Only requests of this open tab (tab ids start at 1). Omitted: every tab, closed ones too. |
| `urlPrefix` | `string` | No | query | Only requests whose address starts with this text. Capitals count; `#` is `400 VALIDATION_ERROR`, because a request address has no fragment. |
| `method` | `string` | No | query | Only requests with this HTTP method, in capital letters. |
| `resourceType` | `string` | No | query | Only requests of these types, separated by commas: `document`, `stylesheet`, `image`, `media`, `font`, `script`, `texttrack`, `xhr`, `fetch`, `eventsource`, `websocket`, `manifest`, `other`, `ping`, `beacon`, `cspreport`. `xhr,fetch` are the calls a page makes for data. |
| `status` | `string` | No | query | Only requests answered with this HTTP status (`404`) or class (`4xx`). A request without an answer never matches. |
| `state` | `"request" \| "response" \| "finished" \| "failed"` | No | query | Only requests in this state. |
| `body` | `"none" \| "response" \| "request" \| "both"` | No | query | Which bodies to include. |
| `includeSecrets` | `boolean` | No | query | Show addresses, headers, cookies and sent bodies as they are. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkExportHarResponse`

**CLI:** `hoody browser network har export`

---

## `client.browser.network.conditions` (2 methods)

### `get`

**GET** `/api/v1/browser/network/conditions`

Read network conditions

```typescript
client.browser.network.conditions.get(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserNetworkConditionsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkConditionsGetResponse`

**CLI:** `hoody browser network conditions get`

---

### `set`

**POST** `/api/v1/browser/network/conditions`

Go offline or slow the network down

```typescript
client.browser.network.conditions.set(data: BrowserNetworkConditionsSetRequest, options?: { browser_id?: string; contextId?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserNetworkConditionsSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserNetworkConditionsSetRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `contextId` | `string` | No | query | The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkConditionsSetResponse`

**CLI:** `hoody browser network conditions set`

---

## `client.browser.network.requests` (2 methods)

### `get`

**GET** `/api/v1/browser/network/{requestId}`

Read one request: headers, timing and bodies

```typescript
client.browser.network.requests.get(requestId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; body?: "none" | "response" | "request" | "both"; maxChars?: number; includeSecrets?: boolean; waitMs?: number; shareKey?: string }): Promise<BrowserNetworkRequestsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `requestId` | `string` | Yes | path | The `requestId` of a row of GET /network, of a network event in GET /events, or of a `response` condition or expectation that matched. |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000). |
| `body` | `"none" \| "response" \| "request" \| "both"` | No | query | Which bodies to read. |
| `maxChars` | `number` | No | query | The most characters of each body: of its text, or of its base64. |
| `includeSecrets` | `boolean` | No | query | Show the address and all headers as they are. |
| `waitMs` | `number` | No | query | How long to wait for the response to be complete when it is not yet, in milliseconds. `0` answers at once. At most `timeoutMs`. Used with `body=response` or `both`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkRequestsGetResponse`

**CLI:** `hoody browser network requests get`

---

### `saveBody`

**POST** `/api/v1/browser/network/{requestId}/artifact`

Keep the body of a request as an artifact

```typescript
client.browser.network.requests.saveBody(requestId: string, data?: BrowserNetworkRequestsSaveBodyRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserNetworkRequestsSaveBodyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `requestId` | `string` | Yes | path | The `requestId` of a row of GET /network, of a network event in GET /events, or of a `response` condition or expectation that matched. |
| `data` | `BrowserNetworkRequestsSaveBodyRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole operation in milliseconds (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkRequestsSaveBodyResponse`

**CLI:** `hoody browser network requests save`

---

## `client.browser.network.rules` (4 methods)

### `add`

**POST** `/api/v1/browser/network/rules`

Block, mock or change requests

```typescript
client.browser.network.rules.add(data?: BrowserNetworkRulesAddRequest, options?: { browser_id?: string; block?: string; position?: "first" | "last"; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserNetworkRulesAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserNetworkRulesAddRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `block` | `string` | No | query | Short form: resource types to block for the whole instance, separated by commas. A `block` in the body wins. |
| `position` | `"first" \| "last"` | No | query | Where the new rules go in the list. A `position` in the body wins. |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkRulesAddResponse`

**CLI:** `hoody browser network rules add`

---

### `clear`

**DELETE** `/api/v1/browser/network/rules`

Delete all network rules

```typescript
client.browser.network.rules.clear(data?: BrowserNetworkRulesClearRequest, options?: { browser_id?: string; tabId?: number; contextId?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserNetworkRulesClearResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserNetworkRulesClearRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `tabId` | `number` | No | query | Only the rules scoped to this tab. Not together with `contextId`. |
| `contextId` | `string` | No | query | The browser context to use: `ctx_default` (the same as omitting it) or an id from `POST /api/v1/browser/contexts`. An empty value, a repeated query key or a malformed id is `400 VALIDATION_ERROR`. An id of an earlier instance is `409 INSTANCE_CHANGED` (`details.expected`: the current generation, or `null` when no instance runs, answered before any start). An id of this instance whose context is gone or being deleted is `404 CONTEXT_NOT_FOUND` (`details.openContexts`). |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkRulesClearResponse`

**CLI:** `hoody browser network rules clear`

---

### `delete`

**DELETE** `/api/v1/browser/network/rules/{ruleId}`

Delete a network rule

```typescript
client.browser.network.rules.delete(ruleId: string, data?: BrowserNetworkRulesDeleteRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserNetworkRulesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `ruleId` | `string` | Yes | path | The id `POST /network/rules` returned. |
| `data` | `BrowserNetworkRulesDeleteRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkRulesDeleteResponse`

**CLI:** `hoody browser network rules delete`

---

### `list`

**GET** `/api/v1/browser/network/rules`

List network rules

```typescript
client.browser.network.rules.list(options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserNetworkRulesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `operationTimeoutMs` | `number` | No | query | The operation's budget in milliseconds (1 to 30000, default 10000). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserNetworkRulesListResponse`

**CLI:** `hoody browser network rules list`

---

## `client.browser.operations` (1 method)

### `get`

**GET** `/api/v1/browser/operations/{operationId}`

Read the result of an operation sent with an operationId

```typescript
client.browser.operations.get(operationId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserOperationsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `operationId` | `string` | Yes | path | The `operationId` sent with POST /action or POST /actions. |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The generation that ran the operation. If it no longer matches the running instance → 409 INSTANCE_CHANGED, unless the server still keeps that generation's records (then it answers them, `source` `server`). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). |
| `operationTimeoutMs` | `number` | No | query | Budget for the read, in milliseconds. Default 10000. Outside 1 to 30000 → 400. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserOperationsGetResponse`

**CLI:** `hoody browser operations get`

---

## `client.browser.page` (14 methods)

### `act`

**POST** `/api/v1/browser/action`

Perform a native element action

```typescript
client.browser.page.act(data: BrowserPageActRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserPageActResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageActRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageActResponse`

**CLI:** `hoody browser act`

---

### `actMany`

**POST** `/api/v1/browser/actions`

Run a batch of action and wait steps on one tab

```typescript
client.browser.page.actMany(data: BrowserPageActManyRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserPageActManyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageActManyRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageActManyResponse`

**CLI:** `hoody browser actions run`

---

### `captureScreenshot`

**GET** `/api/v1/browser/screenshot`

Capture browser screenshot

```typescript
client.browser.page.captureScreenshot(options?: { browser_id?: string; start?: boolean; url?: string; tabId?: number; instanceGeneration?: string; format?: "png" | "jpeg" | "webp" | "base64"; quality?: number; fullPage?: boolean; selector?: string; clip?: string; mask?: string; maskColor?: string; hide?: string; scale?: "device" | "css"; marks?: "interactive"; annotate?: boolean; operationTimeoutMs?: number; allowedOrigins?: string[]; shareKey?: string }): Promise<ApiResponse<ArrayBuffer> | BrowserPageCaptureScreenshotResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `url` | `string` | No | query | The URL to navigate to. Repeating this key IN THE QUERY STRING is a `400 VALIDATION_ERROR` (`url must not be repeated`), on GET and on POST alike: a request naming two destinations is answered rather than silently resolved to one of them. The rule is about the query string only: a JSON body property named `url` is governed by the body schema. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR` (`url must be an http, https or data URL, about:blank, or a chrome URL on Chromium; file and other local schemes are refused`), and a value that is not an absolute URL (such as `/etc/hostname`) is a `400 VALIDATION_ERROR` (`url must be an absolute URL, like https://example.com/`). Every other `about:` page is refused (Firefox's `about:reader?url=file:…` loads a local file), and `chrome:` is refused on Firefox, where it is the browser's own privileged UI. A value that is not a string is `url must be a string`. The `url` is checked before an instance is started, a tab is looked up, created or reused, or anything is navigated, and before `/pdf`'s `501 NOT_SUPPORTED`. On `/screenshot` and `/pdf` a supplied but empty `url=` is a `400 VALIDATION_ERROR` too (omit `url` to capture the current tab). The browser itself blocks local files as well (see "Local files" in the API overview). |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `format` | `"png" \| "jpeg" \| "webp" \| "base64"` | No | query | Output format: `png` (default), `jpeg` and `webp` answer the image bytes; a WebP image can be at most 16383 pixels wide and high (`422 PAGE_TOO_LARGE`). `base64` answers JSON with the PNG bytes base64-encoded. Any other value is a `400 VALIDATION_ERROR` naming `format`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`format must not be repeated`). |
| `quality` | `number` | No | query | Image quality for `jpeg` and `webp` (0-100); not used for `png` or `base64`. Without it a JPEG has quality 80 and a WebP quality 100, which on Chromium loses nothing; a lower value makes a smaller file. A value that is not an integer from 0 to 100 is a `400 VALIDATION_ERROR` naming `quality`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`quality must not be repeated`). |
| `fullPage` | `boolean` | No | query | Capture the entire scrollable page. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `fullPage`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`fullPage must not be repeated`). |
| `selector` | `string` | No | query | Capture only the first element matching this CSS selector, at its own size; the page is scrolled to bring it into view. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `&gt;&gt;` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`selector=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `selector`. No match is `404 ELEMENT_NOT_FOUND`, and a match that is not visible (hidden, or with no size) or that `hide` covers (itself or anything it is rendered inside: an ancestor, a slot, a shadow host) is `422 ELEMENT_NOT_VISIBLE`, both at once rather than after the capture timeout. Cannot be combined with `clip` or `fullPage=true` (`400 VALIDATION_ERROR`). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`selector must not be repeated`). |
| `clip` | `string` | No | query | Capture one area: `x,y,width,height` in CSS pixels from the page's top-left corner, for example `0,0,800,600`. `x` and `y` from 0 to 1000000, `width` and `height` above 0 and at most 16384; an empty `clip=` is refused too. With `fullPage=true` the area is measured on the whole page, otherwise on the viewport, and it is cut to what is there; an area entirely outside is a `400 VALIDATION_ERROR` naming `clip`, and so is a malformed value. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`clip must not be repeated`). |
| `mask` | `string` | No | query | Paint over every element matching this CSS selector with an opaque box in `maskColor`: in the top page and its open shadow roots, not inside iframes. A selector list such as `.cookie-banner, .ad` covers several. This is the option for keeping private data out of an image. Each box covers the match's own border box (content that overflows it or is positioned outside it is not covered); a match with `display: contents` has no box, so its rendered descendants are covered instead, and one with text directly inside it is `422 ELEMENT_NOT_VISIBLE` naming `mask` (mask an element that has a box). A selector that matches nothing covers nothing and the capture still succeeds, so check it against the page first (for example with /snapshot) when the cover matters. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `&gt;&gt;` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`mask=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `mask`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`mask must not be repeated`). |
| `maskColor` | `string` | No | query | The colour of the `mask` boxes, as an opaque hex colour: `#RGB` or `#RRGGBB` (a colour with alpha, which would let the covered content show through, is refused). Default `#FF00FF` (pink). Any other value, an empty one, or `maskColor` without `mask`, is a `400 VALIDATION_ERROR` naming `maskColor`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maskColor must not be repeated`). |
| `hide` | `string` | No | query | Leave out every element matching this CSS selector: a style rule (`visibility: hidden; opacity: 0`, both `!important`) is added to the page, every iframe and every open shadow root for the capture only and removed after it, so matches keep their space and are not painted, children included (except a child that sets `visibility: visible` inside a `display: contents` match, which has no box of its own to fade). It is a style rule, not a cover: a declaration the page itself marks `!important` in an element's `style` attribute wins over it, and a selector that matches nothing hides nothing while the capture still succeeds. To keep private data out of an image, use `mask`. One CSS selector, at most 4096 characters (a selector list such as `.a, .b` is one). `&gt;&gt;` chaining, braces, comments, Playwright's own pseudo-classes (`:visible`, `:has-text()`, `:text()` and the like, also escaped; the same text inside a quoted value or an escaped name is fine), an empty value (`hide=`; omit the key instead), and a selector that the page's CSS parser or the engine's selector parser does not accept are each a `400 VALIDATION_ERROR` naming `hide`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`hide must not be repeated`). |
| `scale` | `"device" \| "css"` | No | query | `device` (default, also when `scale` is empty): one image pixel per device pixel, so a page with `devicePixelRatio` 2 gives an image twice its CSS size. `css`: one image pixel per CSS pixel. Any other non-empty value is a `400 VALIDATION_ERROR` naming `scale`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`scale must not be repeated`). |
| `marks` | `"interactive"` | No | query | `interactive`: answer the marks JSON (see the description) instead of an image. Needs `format=base64`. The key's presence alone makes this a marks request: an empty or other value is a `400 VALIDATION_ERROR` naming `marks`, never a plain screenshot. With `marks`, `url`, `selector`, `clip`, `mask`, `hide` and `maskColor` are each a `400 VALIDATION_ERROR` naming the parameter (`mask` and `hide` are applied inside the page; take a plain screenshot with `mask` to keep private data out of an image), and so are `fullPage=true` and a `scale` other than `css`. A marks request never starts an instance (`404 NOT_FOUND` when none runs) and takes the tab gate (`409 TAB_BUSY`). It inherits the running instance's navigation scope, so `allowedOrigins` with `marks` is a `400 VALIDATION_ERROR` naming `allowedOrigins`, whatever its value. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`marks must not be repeated`). |
| `annotate` | `boolean` | No | query | Read only with `marks`: `true` adds `annotatedData`, a copy of the image with each mark's outline and number drawn off the page (never a second capture). `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `annotate`. Ignored without `marks`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`annotate must not be repeated`). |
| `operationTimeoutMs` | `number` | No | query | Read only with `marks`: the marks request's whole budget, its wait for the instance's other screenshots included (default 10000). A value outside 1–30000 is a `400 VALIDATION_ERROR`; the server bounds the request by `timeoutMs` + 5 s. Ignored without `marks` (a plain screenshot keeps its own 30 s bounds). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`). |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `ApiResponse<ArrayBuffer> | BrowserPageCaptureScreenshotResponse`

**CLI:** `hoody browser screenshots capture`

---

### `evaluate`

**POST** `/api/v1/browser/eval`

Execute JavaScript (POST)

```typescript
client.browser.page.evaluate(data: BrowserPageEvaluateRequest, options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserPageEvaluateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageEvaluateRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional guard: the instance generation from /metadata (query, or a JSON body's key on POST). A mismatch is `409 INSTANCE_CHANGED` and the script does not run (also when no instance exists: `details.expected` is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`). A JSON `null` is no guard, as if omitted (SDKs send unset fields as null). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`). |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageEvaluateResponse`

**CLI:** `hoody browser evaluate`

---

### `exportPdf`

**GET** `/api/v1/browser/pdf`

Export page as PDF

```typescript
client.browser.page.exportPdf(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; url?: string; format?: string; landscape?: boolean; printBackground?: boolean; margin?: string; allowedOrigins?: string[]; shareKey?: string }): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `url` | `string` | No | query | Optional URL to navigate to before generating the PDF. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR` (`url must be an http, https or data URL, about:blank, or a chrome URL on Chromium; file and other local schemes are refused`), and a value that is not an absolute URL (such as `/etc/hostname`) is a `400 VALIDATION_ERROR` (`url must be an absolute URL, like https://example.com/`). Every other `about:` page is refused (Firefox's `about:reader?url=file:…` loads a local file), and `chrome:` is refused on Firefox, where it is the browser's own privileged UI. A value that is not a string is `url must be a string`. The `url` is checked before an instance is started, a tab is looked up, created or reused, or anything is navigated, and before `/pdf`'s `501 NOT_SUPPORTED`. On `/screenshot` and `/pdf` a supplied but empty `url=` is a `400 VALIDATION_ERROR` too (omit `url` to capture the current tab). The browser itself blocks local files as well (see "Local files" in the API overview). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`): the server's rule is on the key, not on the operation, so it applies here too even though this parameter is declared inline rather than shared. |
| `format` | `string` | No | query | Paper format: one of Letter, Legal, Tabloid, Ledger, A0, A1, A2, A3, A4, A5 or A6 (any letter case). Any other value is a `400 VALIDATION_ERROR` naming `format`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`format must not be repeated`). |
| `landscape` | `boolean` | No | query | Use landscape orientation. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `landscape`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`landscape must not be repeated`). |
| `printBackground` | `boolean` | No | query | Include background graphics. `true` or `false`; any other value is a `400 VALIDATION_ERROR` naming `printBackground`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`printBackground must not be repeated`). |
| `margin` | `string` | No | query | Uniform margin: a non-negative number of pixels, or a number followed by `px`, `in`, `cm` or `mm` (e.g. '1cm', '0.5in'). Any other value, or a margin that leaves no printable area (twice the margin at least the paper's shorter side, such as `5in` on Letter), is a `400 VALIDATION_ERROR` naming `margin`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`margin must not be repeated`). |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody browser pdf export`

---

### `extract`

**POST** `/api/v1/browser/extract`

Extract structured rows from a tab

```typescript
client.browser.page.extract(data: BrowserPageExtractRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserPageExtractResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageExtractRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageExtractResponse`

**CLI:** `hoody browser extract`

---

### `getHtml`

**GET** `/api/v1/browser/html`

Get page HTML

```typescript
client.browser.page.getHtml(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; shareKey?: string }): Promise<ApiResponse<string>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `ApiResponse<string>`

**CLI:** `hoody browser html get`

---

### `getMarkdown`

**GET** `/api/v1/browser/markdown`

Get page as Markdown

```typescript
client.browser.page.getMarkdown(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; url?: string; onlyMainContent?: boolean; includeImages?: boolean; includeLinks?: boolean; frontmatter?: boolean; maxChars?: number; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserPageGetMarkdownResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `url` | `string` | No | query | Optional URL to navigate the tab to before reading it. Only an absolute `http`, `https` or `data` URL, `about:blank`, or (on Chromium engines only) a `chrome:` URL is accepted. Any other scheme (`file:` in any spelling unless the kit was started with local-file access enabled, `view-source:`, `javascript:`, `blob:` and the rest) is a `400 VALIDATION_ERROR`, and so is a value that is not an absolute URL or an empty `url=` (omit `url` to read the current page). The `url` is checked before an instance is started, a tab is looked up, or anything is navigated. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`url must not be repeated`). |
| `onlyMainContent` | `boolean` | No | query | `true`: only the main content (Defuddle's extraction). `false`: the whole page body, after the same cleanup. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `onlyMainContent`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`onlyMainContent must not be repeated`). |
| `includeImages` | `boolean` | No | query | `false` removes images from the Markdown (embeds such as YouTube videos stay). `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `includeImages`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeImages must not be repeated`). |
| `includeLinks` | `boolean` | No | query | `true` adds `links`: every `http`/`https` link on the page, resolved, without fragments, published like the Markdown's links, sorted and deduplicated, at most 10 000. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `includeLinks`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeLinks must not be repeated`). |
| `frontmatter` | `boolean` | No | query | `true` puts a YAML frontmatter block (`title`, `author`, `site`, `published`, `language`, `description`, `source`; empty keys left out) on top of the Markdown. The block is not counted against `maxChars`. `true` or `false`; omitted or empty uses the default. Any other value is a `400 VALIDATION_ERROR` naming `frontmatter`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`frontmatter must not be repeated`). |
| `maxChars` | `number` | No | query | Longest Markdown body returned, in characters. A longer one is cut at the last line break within the limit when there is one after the first character, otherwise at the limit without splitting a surrogate pair; `truncated` is then true. Any value outside 1 to 2000000 is a `400 VALIDATION_ERROR` naming `maxChars`. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maxChars must not be repeated`). |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageGetMarkdownResponse`

**CLI:** `hoody browser markdown get`

---

### `getScopedSnapshot`

**POST** `/api/v1/browser/snapshot`

Capture or page a scoped accessibility snapshot

```typescript
client.browser.page.getScopedSnapshot(data?: BrowserPageGetScopedSnapshotRequest, options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number; maxChars?: number; includeValues?: boolean; mode?: "full" | "interactive"; maxDepth?: number; cursor?: string; sinceSnapshotId?: string; shareKey?: string }): Promise<BrowserPageGetScopedSnapshotResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageGetScopedSnapshotRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole browser operation, starting at handler entry (instance provisioning is never inside it). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code. |
| `maxChars` | `number` | No | query | Hard cut on a line boundary; `truncated` reports it. A truncated excerpt may not parse as standalone YAML. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maxChars must not be repeated`). |
| `includeValues` | `boolean` | No | query | Include the CONTENTS of form controls in the snapshot. Off by default: the accessibility tree serialises `input.value`, so a snapshot taken after the agent typed a password, card number or token would hand those back on every subsequent loop iteration. With the default, the value of a non-empty textbox, searchbox, spinbutton, slider or editable combobox (an input with a `&lt;datalist&gt;`, or `role=combobox`) renders as `&lt;value hidden&gt;`, whatever its label contains, and every node enclosing such a hidden value keeps its role and ref but loses its name (the browser puts a field's value into the name of a cell, row, button or link holding it; a native `&lt;select&gt;`'s choice does not count) (a text input or textarea given another role is treated as an editable region; a button-type input keeps its label); only a native `&lt;select&gt;` keeps its option names, when it holds nothing but `&lt;option&gt;`, `&lt;optgroup&gt;` and `&lt;hr&gt;` elements and none of them uses `aria-owns` or `aria-labelledby` or is editable (every other node in it keeps its role and ref but not its name or text), and the content of every other combobox, ARIA autocomplete popups and customizable selects with rich option content included, is hidden whole (an empty one renders with no value at all, so the caller can still tell them apart). Content inside an editable region (a `contenteditable` element, or a whole page in `designMode`) is hidden too: the region keeps its role and ref, its contents become `&lt;value hidden&gt;`, and its name is shown only when it is authored (`aria-label`, or `aria-labelledby` pointing at non-editable content); a whole page in `designMode` is one `&lt;value hidden&gt;` with no refs; text the snapshot folds from an editor into an enclosing element is hidden there too, as is the name of an element labelled (`aria-labelledby` or `&lt;label&gt;`) by an editor or by content holding a text field, or owning one (`aria-owns`), or named by a `&lt;legend&gt;`, `&lt;caption&gt;` or `&lt;figcaption&gt;` (hidden or not) holding one, shadow roots and slots included, and of an editor whose `aria-labelledby` names no visible text. If privacy checks time out or the evidence changes, text, computed names and link targets are hidden. Returned refs remain usable if the document and root are still verified. Navigation or an unverified root invalidates them. Neither fallback is retained, paged or compared. The filter guards against accidental exposure, not against a page that copies typed text into ordinary content. Set to `true` only when the values are known not to be sensitive. Omitted or empty uses the default (false); any other value than `true` or `false` is a `400 VALIDATION_ERROR`, and repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeValues must not be repeated`). |
| `mode` | `"full" \| "interactive"` | No | query | Interactive flattens ref-bearing controls and pointer targets, preserving filtered inline text. |
| `maxDepth` | `number` | No | query | Zero is the first node. Applied before flattening. Omit for unlimited depth. |
| `cursor` | `string` | No | query | A `nextCursor` from an earlier answer, passed back verbatim: reads the next page of that capture, on the tab it came from. Not with `root`, `mode`, `maxDepth`, `sinceSnapshotId` or `includeValues=true`. |
| `sinceSnapshotId` | `string` | No | query | A `snapshotId` this tab returned earlier, passed back verbatim: the answer holds only the changes since that capture when it can (see CHANGES in the description). Not with `includeValues=true`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageGetScopedSnapshotResponse`

**CLI:** `hoody browser snapshot scoped`

---

### `getSnapshot`

**GET** `/api/v1/browser/snapshot`

Accessibility snapshot of a tab with element refs

```typescript
client.browser.page.getSnapshot(options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; operationTimeoutMs?: number; maxChars?: number; includeValues?: boolean; mode?: "full" | "interactive"; maxDepth?: number; cursor?: string; sinceSnapshotId?: string; shareKey?: string }): Promise<BrowserPageGetSnapshotResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a `400 VALIDATION_ERROR` (`details.field`: `instanceGeneration`), never read as omitted. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`instanceGeneration must not be repeated`); a body property of the same name is governed by the body schema. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `operationTimeoutMs` | `number` | No | query | Budget for the whole browser operation, starting at handler entry (instance provisioning is never inside it). Repeating this key in the query string is a `400 VALIDATION_ERROR` (`timeoutMs must not be repeated`); a body property of the same name does not suppress that: it is governed by the body schema instead. A body that is not a JSON object at all, or that fails the operation's own validation, is rejected first, with its own message and the same status and code. |
| `maxChars` | `number` | No | query | Hard cut on a line boundary; `truncated` reports it. A truncated excerpt may not parse as standalone YAML. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`maxChars must not be repeated`). |
| `includeValues` | `boolean` | No | query | Include the CONTENTS of form controls in the snapshot. Off by default: the accessibility tree serialises `input.value`, so a snapshot taken after the agent typed a password, card number or token would hand those back on every subsequent loop iteration. With the default, the value of a non-empty textbox, searchbox, spinbutton, slider or editable combobox (an input with a `&lt;datalist&gt;`, or `role=combobox`) renders as `&lt;value hidden&gt;`, whatever its label contains, and every node enclosing such a hidden value keeps its role and ref but loses its name (the browser puts a field's value into the name of a cell, row, button or link holding it; a native `&lt;select&gt;`'s choice does not count) (a text input or textarea given another role is treated as an editable region; a button-type input keeps its label); only a native `&lt;select&gt;` keeps its option names, when it holds nothing but `&lt;option&gt;`, `&lt;optgroup&gt;` and `&lt;hr&gt;` elements and none of them uses `aria-owns` or `aria-labelledby` or is editable (every other node in it keeps its role and ref but not its name or text), and the content of every other combobox, ARIA autocomplete popups and customizable selects with rich option content included, is hidden whole (an empty one renders with no value at all, so the caller can still tell them apart). Content inside an editable region (a `contenteditable` element, or a whole page in `designMode`) is hidden too: the region keeps its role and ref, its contents become `&lt;value hidden&gt;`, and its name is shown only when it is authored (`aria-label`, or `aria-labelledby` pointing at non-editable content); a whole page in `designMode` is one `&lt;value hidden&gt;` with no refs; text the snapshot folds from an editor into an enclosing element is hidden there too, as is the name of an element labelled (`aria-labelledby` or `&lt;label&gt;`) by an editor or by content holding a text field, or owning one (`aria-owns`), or named by a `&lt;legend&gt;`, `&lt;caption&gt;` or `&lt;figcaption&gt;` (hidden or not) holding one, shadow roots and slots included, and of an editor whose `aria-labelledby` names no visible text. If privacy checks time out or the evidence changes, text, computed names and link targets are hidden. Returned refs remain usable if the document and root are still verified. Navigation or an unverified root invalidates them. Neither fallback is retained, paged or compared. The filter guards against accidental exposure, not against a page that copies typed text into ordinary content. Set to `true` only when the values are known not to be sensitive. Omitted or empty uses the default (false); any other value than `true` or `false` is a `400 VALIDATION_ERROR`, and repeating this key in the query string is a `400 VALIDATION_ERROR` (`includeValues must not be repeated`). |
| `mode` | `"full" \| "interactive"` | No | query | Interactive flattens ref-bearing controls and pointer targets, preserving filtered inline text. |
| `maxDepth` | `number` | No | query | Zero is the first node. Applied before flattening. Omit for unlimited depth. |
| `cursor` | `string` | No | query | A `nextCursor` from an earlier answer, passed back verbatim: reads the next page of that capture, on the tab it came from. Not with `root`, `mode`, `maxDepth`, `sinceSnapshotId` or `includeValues=true`. |
| `sinceSnapshotId` | `string` | No | query | A `snapshotId` this tab returned earlier, passed back verbatim: the answer holds only the changes since that capture when it can (see CHANGES in the description). Not with `includeValues=true`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageGetSnapshotResponse`

**CLI:** `hoody browser snapshot get`

---

### `getText`

**GET** `/api/v1/browser/text`

Get page text

```typescript
client.browser.page.getText(options?: { browser_id?: string; tabId?: number; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; shareKey?: string }): Promise<ApiResponse<string>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `ApiResponse<string>`

**CLI:** `hoody browser text get`

---

### `navigate`

**POST** `/api/v1/browser/browse`

Navigate to URL (POST)

```typescript
client.browser.page.navigate(data: BrowserPageNavigateRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserPageNavigateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageNavigateRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageNavigateResponse`

**CLI:** `hoody browser navigate`

---

### `traverse`

**POST** `/api/v1/browser/navigate`

Navigate tab history (back, forward, reload)

```typescript
client.browser.page.traverse(data: BrowserPageTraverseRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserPageTraverseResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageTraverseRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageTraverseResponse`

**CLI:** `hoody browser traverse`

---

### `wait`

**POST** `/api/v1/browser/wait`

Wait for a condition in a tab

```typescript
client.browser.page.wait(data: BrowserPageWaitRequest, options?: { browser_id?: string; shareKey?: string }): Promise<BrowserPageWaitResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserPageWaitRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPageWaitResponse`

**CLI:** `hoody browser wait`

---

## `client.browser.performance` (1 method)

### `get`

**GET** `/api/v1/browser/performance`

Measure how fast the page in a tab loads and reacts

```typescript
client.browser.performance.get(options?: { browser_id?: string; instanceGeneration?: string; tabId?: number; reload?: boolean; cpuSlowdown?: number; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserPerformanceGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance, the answer is `409 INSTANCE_CHANGED`. An empty value is `400 VALIDATION_ERROR`. |
| `tabId` | `number` | No | query | The ID of an open tab, from `/tabs`; tab ids start at 1. Omitted: all tabs for `/console` and `/network`; a new tab for `/browse`, unless `onlyIfNotExists=true` finds a tab of the default context (`ctx_default`) already showing the URL; the active tab for other tab operations. Supplied: exactly that tab. An unknown id returns `404 TAB_NOT_FOUND` (with `details.openTabs`) and a malformed id `400 VALIDATION_ERROR` (in a JSON body `null`, `""` and an array are malformed too; an empty query value counts as omitted); the request never falls back to another tab. Repeating this key in the query string is a `400 VALIDATION_ERROR` (`tabId must not be repeated`); a body property of the same name is governed by the body schema. |
| `reload` | `boolean` | No | query | Load the page again and measure that load from its start. A page that is the result of a form is refused with `409 RELOAD_SENDS_FORM`. |
| `cpuSlowdown` | `number` | No | query | How many times slower the device is, from 1 to 20. 4 is a common choice for a phone. Only with `reload=true`, for that one load. Chromium only. |
| `operationTimeoutMs` | `number` | No | query | Budget in milliseconds (1 to 30000). Omitted: 10000, or 30000 with `reload=true`. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserPerformanceGetResponse`

**CLI:** `hoody browser performance get`

---

## `client.browser.recordings` (4 methods)

### `delete`

**DELETE** `/api/v1/browser/recordings/{recordingId}`

Delete a recording

```typescript
client.browser.recordings.delete(recordingId: string, data?: BrowserRecordingsDeleteRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserRecordingsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `recordingId` | `string` | Yes | path | Opaque generation-scoped recording identifier returned by POST /recordings (rec_ + 16 generation hex + 32 random hex). Malformed → 400 VALIDATION_ERROR; another generation's id → 409 INSTANCE_CHANGED; missing or being deleted in the current generation → 404 RECORDING_NOT_FOUND. |
| `data` | `BrowserRecordingsDeleteRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated); a JSON body property of the same name overrides the query. |
| `operationTimeoutMs` | `number` | No | query | Request deadline in ms (1 to 30000, default 10000; a JSON body property overrides the query). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserRecordingsDeleteResponse`

**CLI:** `hoody browser recordings delete`

---

### `get`

**GET** `/api/v1/browser/recordings/{recordingId}`

Read a recording

```typescript
client.browser.recordings.get(recordingId: string, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserRecordingsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `recordingId` | `string` | Yes | path | Opaque generation-scoped recording identifier returned by POST /recordings (rec_ + 16 generation hex + 32 random hex). Malformed → 400 VALIDATION_ERROR; another generation's id → 409 INSTANCE_CHANGED; missing or being deleted in the current generation → 404 RECORDING_NOT_FOUND. |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated). |
| `operationTimeoutMs` | `number` | No | query | Request deadline in ms (1 to 30000, default 10000). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserRecordingsGetResponse`

**CLI:** `hoody browser recordings get`

---

### `start`

**POST** `/api/v1/browser/recordings`

Start a recording (events-only timeline)

```typescript
client.browser.recordings.start(data: BrowserRecordingsStartRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserRecordingsStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserRecordingsStartRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated); a JSON body property of the same name overrides the query. |
| `operationTimeoutMs` | `number` | No | query | Request deadline in ms (1 to 30000, default 10000; a JSON body property overrides the query). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserRecordingsStartResponse`

**CLI:** `hoody browser recordings start`

---

### `stop`

**POST** `/api/v1/browser/recordings/{recordingId}/stop`

Stop a recording and store its timeline

```typescript
client.browser.recordings.stop(recordingId: string, data?: BrowserRecordingsStopRequest, options?: { browser_id?: string; instanceGeneration?: string; operationTimeoutMs?: number; shareKey?: string }): Promise<BrowserRecordingsStopResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `recordingId` | `string` | Yes | path | Opaque generation-scoped recording identifier returned by POST /recordings (rec_ + 16 generation hex + 32 random hex). Malformed → 400 VALIDATION_ERROR; another generation's id → 409 INSTANCE_CHANGED; missing or being deleted in the current generation → 404 RECORDING_NOT_FOUND. |
| `data` | `BrowserRecordingsStopRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `instanceGeneration` | `string` | No | query | The instance generation from /metadata. If it no longer matches the running instance → 409 INSTANCE_CHANGED (also when no instance exists: details.expected is null). An empty value is a 400 VALIDATION_ERROR (details.field: instanceGeneration), never read as omitted. Repeating this key in the query string is a 400 VALIDATION_ERROR (instanceGeneration must not be repeated); a JSON body property of the same name overrides the query. |
| `operationTimeoutMs` | `number` | No | query | Request deadline in ms (1 to 30000, default 10000; a JSON body property overrides the query). Repeating this key in the query string is a 400 VALIDATION_ERROR (timeoutMs must not be repeated). |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserRecordingsStopResponse`

**CLI:** `hoody browser recordings stop`

---

## `client.browser.tabs` (4 methods)

### `activate`

**POST** `/api/v1/browser/tab/activate`

Make a tab the active one

```typescript
client.browser.tabs.activate(data: BrowserTabsActivateRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserTabsActivateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserTabsActivateRequest` | Yes | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserTabsActivateResponse`

**CLI:** `hoody browser tabs activate`

---

### `close`

**POST** `/api/v1/browser/tab/close`

Close a browser tab

```typescript
client.browser.tabs.close(data?: BrowserTabsCloseRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserTabsCloseResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserTabsCloseRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserTabsCloseResponse`

**CLI:** `hoody browser tabs close`

---

### `list`

**GET** `/api/v1/browser/tabs`

List browser tabs

```typescript
client.browser.tabs.list(options?: { browser_id?: string; start?: boolean; instanceGeneration?: string; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserTabsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `instanceGeneration` | `string` | No | query | Optional generation from /metadata or /start. An empty effective value or repeated query key is 400 VALIDATION_ERROR. A different generation or no running instance is 409 INSTANCE_CHANGED. A guarded request never starts an instance. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserTabsListResponse`

**CLI:** `hoody browser tabs list`

---

### `open`

**POST** `/api/v1/browser/tab/new`

Open a new tab

```typescript
client.browser.tabs.open(data?: BrowserTabsOpenRequest, options?: { browser_id?: string; start?: boolean; allowedOrigins?: string[]; shareKey?: string }): Promise<BrowserTabsOpenResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserTabsOpenRequest` | No | body |  |
| `browser_id` | `string` | No | query | Selects the instance: SDK and CLI clients send the request to the `browser-&lt;N&gt;` service host. A value that conflicts with the host's instance is refused with 400 INSTANCE_SELECTOR_CONFLICT. On `/history` it also filters. Called without a `browser-&lt;N&gt;` hostname it selects nothing; there `browser_host` + `browser_port` name the instance. |
| `start` | `boolean` | No | query | Controls instance creation behavior. - Default mode: instances are created automatically. Set to `false` to prevent creation. - When auto-start is disabled globally: set to `true` to create an instance. Three states, all distinct: omitted means "create one if this deployment creates instances automatically", `false` means "never create one", and `true` means "create one even where automatic creation is turned off". Because omitting it is NOT equivalent to sending `true`, this parameter deliberately declares no schema default: do not add one, and do not let a client materialise schema defaults into the request, or every call silently becomes an explicit `true`. `GET /api/v1/browser/devtools-url` is the exception: it answers 404 when no instance is running and never consults this value. |
| `allowedOrigins` | `string[]` | No | query | Navigation scope for the browser this call starts: the only origins its documents may come from. Chromium only: a Firefox launch with `allowedOrigins` answers `501 NOT_SUPPORTED`. Give 1 to 64 entries of at most 512 UTF-8 bytes each (a JSON array, or the query key once per entry), with at least one exact HTTP or HTTPS origin such as `https://example.com`. `data:` and `chrome:` are optional extra grants. If the server enforces its own origin list, every entry must be in it (`400 VALIDATION_ERROR` otherwise), and a launch without `allowedOrigins` gets that list's HTTP and HTTPS origins. On a running browser, omit it to keep the current scope; a different list is `409 REQUIRES_RESTART`. Chromium checks API destinations and the documents it loads, including redirects, frames and popups. Subresources, and documents the browser creates itself (such as a `data:` frame), can still load from elsewhere. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserTabsOpenResponse`

**CLI:** `hoody browser tabs open`

---

## `client.browser.viewport` (2 methods)

### `get`

**GET** `/api/v1/browser/viewport`

Get the current viewport policy

```typescript
client.browser.viewport.get(options?: { browser_host?: string; browser_port?: number; shareKey?: string }): Promise<BrowserViewportGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `browser_host` | `string` | No | query | Instance host. Optional. Must be paired with browser_port; when both are omitted the single running instance is selected (400 AMBIGUOUS_INSTANCE with more than one). |
| `browser_port` | `number` | No | query | Instance port. Optional. Must be paired with browser_host. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserViewportGetResponse`

**CLI:** `hoody browser viewport get`

---

### `set`

**POST** `/api/v1/browser/viewport`

Change the viewport at runtime

```typescript
client.browser.viewport.set(data: BrowserViewportSetRequest, options?: { browser_host?: string; browser_port?: number; shareKey?: string }): Promise<BrowserViewportSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `BrowserViewportSetRequest` | Yes | body |  |
| `browser_host` | `string` | No | query | Instance host. Optional. Must be paired with browser_port; when both are omitted the single running instance is selected (400 AMBIGUOUS_INSTANCE with more than one). |
| `browser_port` | `number` | No | query | Instance port. Optional. Must be paired with browser_host. |
| `shareKey` | `string` | No | header | Only for an attached browser (one shared from a person's computer, see "Attached browsers"): the key of the share. Every request to its number needs it. Other browsers ignore it. |

**Returns:** `BrowserViewportSetResponse`

**CLI:** `hoody browser viewport set`

---


*Auto-generated by `generate-reference.ts`. Do not edit manually.*
