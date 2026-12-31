# `notes` — 101 methods

**Version:** 1.0.11
**Accessor:** `client.notes`

```typescript
import * as notes from 'hoody-sdk/notes';
```

---

## `client.notes.avatars` (2 methods)

### `download`

**GET** `/api/v1/notes/avatars/{avatarId}`

Download an avatar image

```typescript
client.notes.avatars.download(avatarId: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `avatarId` | `string` | Yes | path |  |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody notes avatars download`

---

### `upload`

**POST** `/api/v1/notes/avatars`

Upload an avatar image

```typescript
client.notes.avatars.upload(data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options?: { idempotencyKey?: string; contentType?: 'image/jpeg' | 'image/png' | 'image/webp' }): Promise<NotesAvatarsUploadResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `Blob \| ArrayBuffer \| Uint8Array \| ReadableStream&lt;Uint8Array&gt; \| string` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per user. Repeating a request that succeeded with the same key, path and body returns the stored response without storing the image again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |
| `contentType` | `'image/jpeg' \| 'image/png' \| 'image/webp'` | No | header | Sent as the `Content-Type` request header: the media type of the request body. Not a query parameter. |

**Returns:** `NotesAvatarsUploadResponse`

**CLI:** `hoody notes avatars upload`

---

## `client.notes.changes` (1 method)

### `stream`

**GET** `/api/v1/notes/notebooks/{notebookId}/changes/events`

Follow the changes of a notebook live

```typescript
client.notes.changes.stream(notebookId: string, options?: { since_id?: string; kinds?: string; lastEventId?: string }): Promise<IEventStream>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `since_id` | `string` | No | query | Send what is new since this event id first. Without it the stream starts with the next change. The `Last-Event-ID` header, which a browser sends when it connects again, does the same; the later of the two counts |
| `kinds` | `string` | No | query | Only these kinds, separated by commas: `node`, `document`, `comment`, `file`, `moved`, `deleted` |
| `lastEventId` | `string` | No | header | The last event id received, as a browser sends it when it connects again. The same as `since_id`; the later of the two counts. |

**Returns:** `IEventStream`

---

## `client.notes.collaborators` (4 methods)

### `add`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators`

Add a collaborator

```typescript
client.notes.collaborators.add(notebookId: string, nodeId: string, data: NotesCollaboratorsAddRequest, options?: { idempotencyKey?: string }): Promise<NotesCollaboratorsAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesCollaboratorsAddRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without adding the collaborator again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `NotesCollaboratorsAddResponse`

**CLI:** `hoody notes collaborators add`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators`

List collaborators

```typescript
client.notes.collaborators.list(notebookId: string, nodeId: string): Promise<NotesCollaboratorsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |

**Returns:** `NotesCollaboratorsListResponse`

**CLI:** `hoody notes collaborators list`

---

### `remove`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators/{collaboratorId}`

Remove a collaborator

```typescript
client.notes.collaborators.remove(notebookId: string, nodeId: string, collaboratorId: string): Promise<NotesCollaboratorsRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `collaboratorId` | `string` | Yes | path |  |

**Returns:** `NotesCollaboratorsRemoveResponse`

**CLI:** `hoody notes collaborators remove`

---

### `setRole`

**PATCH** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators/{collaboratorId}`

Update collaborator role

```typescript
client.notes.collaborators.setRole(notebookId: string, nodeId: string, collaboratorId: string, data: NotesCollaboratorsSetRoleRequest): Promise<NotesCollaboratorsSetRoleResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `collaboratorId` | `string` | Yes | path |  |
| `data` | `NotesCollaboratorsSetRoleRequest` | Yes | body |  |

**Returns:** `NotesCollaboratorsSetRoleResponse`

**CLI:** `hoody notes collaborators role set`

---

## `client.notes.comments` (11 methods)

### `create`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`

Create a comment

```typescript
client.notes.comments.create(notebookId: string, nodeId: string, data: NotesCommentsCreateRequest, options?: { idempotencyKey?: string }): Promise<NotesCommentsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesCommentsCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response instead of creating a second comment. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `NotesCommentsCreateResponse`

**CLI:** `hoody notes comments create`

---

### `delete`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}`

Delete a comment

```typescript
client.notes.comments.delete(notebookId: string, nodeId: string, commentId: string, options?: { expectedVersion?: number }): Promise<NotesCommentsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `commentId` | `string` | Yes | path |  |
| `expectedVersion` | `number` | No | query |  |

**Returns:** `NotesCommentsDeleteResponse`

**CLI:** `hoody notes comments delete`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`

List comments

```typescript
client.notes.comments.list(notebookId: string, nodeId: string, options?: { count?: "open"; limit?: number; offset?: number; cursor?: string }): Promise<NotesCommentsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `count` | `"open"` | No | query | Return only the total number of open top-level threads. The comments array stays empty. |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `cursor` | `string` | No | query | The nextCursor of the previous page. While cursor pagination is turned off (the default), a non-empty cursor returns 409 with code bad_request. While it is on, a non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. |

**Returns:** `NotesCommentsListResponse`

**CLI:** `hoody notes comments list`

---

### `listAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`

List comments (collect all pages)

```typescript
client.notes.comments.listAll(notebookId: string, nodeId: string, options?: { count?: "open"; limit?: number; offset?: number; cursor?: string }): Promise<NotesCommentsListResponse['data']['comments'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `count` | `"open"` | No | query | Return only the total number of open top-level threads. The comments array stays empty. |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `cursor` | `string` | No | query | The nextCursor of the previous page. While cursor pagination is turned off (the default), a non-empty cursor returns 409 with code bad_request. While it is on, a non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. |

**Returns:** `NotesCommentsListResponse['data']['comments'][number][]`

---

### `listAnchors`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors`

List comment anchors

```typescript
client.notes.comments.listAnchors(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; cursor?: string }): Promise<NotesCommentsListAnchorsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `cursor` | `string` | No | query | The nextCursor of the previous page. A non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. While comment anchors are turned off (the default), the endpoint returns 409 with code bad_request whatever the cursor. |

**Returns:** `NotesCommentsListAnchorsResponse`

**CLI:** `hoody notes comments anchors list`

---

### `listAnchorsAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors`

List comment anchors (collect all pages)

```typescript
client.notes.comments.listAnchorsAll(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; cursor?: string }): Promise<NotesCommentsListAnchorsResponse['data']['anchors'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `cursor` | `string` | No | query | The nextCursor of the previous page. A non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. While comment anchors are turned off (the default), the endpoint returns 409 with code bad_request whatever the cursor. |

**Returns:** `NotesCommentsListAnchorsResponse['data']['anchors'][number][]`

---

### `listAnchorsIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors`

List comment anchors (async iterator)

```typescript
client.notes.comments.listAnchorsIterator(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; cursor?: string }): AsyncIterableIterator<NotesCommentsListAnchorsResponse['data']['anchors'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `cursor` | `string` | No | query | The nextCursor of the previous page. A non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. While comment anchors are turned off (the default), the endpoint returns 409 with code bad_request whatever the cursor. |

**Returns:** `AsyncIterableIterator<NotesCommentsListAnchorsResponse['data']['anchors'][number]>`

---

### `listIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`

List comments (async iterator)

```typescript
client.notes.comments.listIterator(notebookId: string, nodeId: string, options?: { count?: "open"; limit?: number; offset?: number; cursor?: string }): AsyncIterableIterator<NotesCommentsListResponse['data']['comments'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `count` | `"open"` | No | query | Return only the total number of open top-level threads. The comments array stays empty. |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `cursor` | `string` | No | query | The nextCursor of the previous page. While cursor pagination is turned off (the default), a non-empty cursor returns 409 with code bad_request. While it is on, a non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. |

**Returns:** `AsyncIterableIterator<NotesCommentsListResponse['data']['comments'][number]>`

---

### `resolve`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}/resolve`

Resolve a comment

```typescript
client.notes.comments.resolve(notebookId: string, nodeId: string, commentId: string, data: NotesCommentsResolveRequest): Promise<NotesCommentsResolveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `commentId` | `string` | Yes | path |  |
| `data` | `NotesCommentsResolveRequest` | Yes | body |  |

**Returns:** `NotesCommentsResolveResponse`

**CLI:** `hoody notes comments resolve`

---

### `setAnchor`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}/reanchor`

Re-anchor a comment thread

```typescript
client.notes.comments.setAnchor(notebookId: string, nodeId: string, commentId: string, data: NotesCommentsSetAnchorRequest): Promise<NotesCommentsSetAnchorResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `commentId` | `string` | Yes | path |  |
| `data` | `NotesCommentsSetAnchorRequest` | Yes | body |  |

**Returns:** `NotesCommentsSetAnchorResponse`

**CLI:** `hoody notes comments anchors set`

---

### `update`

**PATCH** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}`

Edit a comment

```typescript
client.notes.comments.update(notebookId: string, nodeId: string, commentId: string, data: NotesCommentsUpdateRequest): Promise<NotesCommentsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `commentId` | `string` | Yes | path |  |
| `data` | `NotesCommentsUpdateRequest` | Yes | body |  |

**Returns:** `NotesCommentsUpdateResponse`

**CLI:** `hoody notes comments update`

---

## `client.notes.document` (9 methods)

### `append`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/append`

Append blocks to a document

```typescript
client.notes.document.append(notebookId: string, nodeId: string, data: NotesDocumentAppendRequest, options?: { ifMatch?: string; idempotencyKey?: string }): Promise<NotesDocumentAppendResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesDocumentAppendRequest` | Yes | body |  |
| `ifMatch` | `string` | No | header | Optional precondition (RFC 9110): write only if the document is still at one of these ETags, as returned in the `ETag` header of a document read or write (a quoted tag, or a comma-separated list of them), or `*` for "the document exists". Otherwise the write is refused with 412 `version_conflict` and nothing changes: read the document again and retry. Without it the write is unconditional: it merges into, or replaces, whatever is stored (last writer wins). An append that repeats an `X-Idempotency-Key` it already completed is answered from the stored response without checking `If-Match` again. |
| `idempotencyKey` | `string` | No | header | Optional idempotency key (max 256 chars). Reusing the same key with an identical request body and node replays the original response; reusing it with a different body or node returns 409. Stored responses are kept for 7 days. |

**Returns:** `NotesDocumentAppendResponse`

**CLI:** `hoody notes document append`

---

### `createExportTicket`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/export-ticket`

Create secure HTML export ticket

```typescript
client.notes.document.createExportTicket(notebookId: string, nodeId: string, data: NotesDocumentCreateExportTicketRequest): Promise<NotesDocumentCreateExportTicketResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesDocumentCreateExportTicketRequest` | Yes | body |  |

**Returns:** `NotesDocumentCreateExportTicketResponse`

**CLI:** `hoody notes document exporttickets create`

---

### `edit`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/edits`

Make small edits in a document

```typescript
client.notes.document.edit(notebookId: string, nodeId: string, data: NotesDocumentEditRequest, options?: { idempotencyKey?: string }): Promise<NotesDocumentEditResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesDocumentEditRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without editing again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Returns:** `NotesDocumentEditResponse`

**CLI:** `hoody notes document edit`

---

### `exportBlock`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/blocks/{blockId}/svg`

Export drawing block as SVG

```typescript
client.notes.document.exportBlock(notebookId: string, nodeId: string, blockId: string, options?: { bg?: string; scale?: number }): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `blockId` | `string` | Yes | path |  |
| `bg` | `string` | No | query |  |
| `scale` | `number` | No | query |  |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody notes document blocks export`

---

### `get`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document`

Read a notebook node's document. `output: 'md'` or `'html'` answers the rendered text; otherwise the document object.

```typescript
client.notes.document.get(notebookId: string, nodeId: string, options: { blockIds?: string; lines?: string; markers?: "0" | "1" | "true" | "false"; includeComments?: "none" | "appendix"; ticket?: string; ifNoneMatch?: string; output: "md" | "html" }): Promise<ApiResponse<string> & { etag?: string }>
client.notes.document.get(notebookId: string, nodeId: string, options?: { blockIds?: string; lines?: string; output?: "json" | "md" | "html"; markers?: "0" | "1" | "true" | "false"; includeComments?: "none" | "appendix"; ticket?: string; ifNoneMatch?: string }): Promise<NotesDocumentGetResponse & { etag?: string }>
client.notes.document.get(notebookId: string, nodeId: string, options?: { blockIds?: string; lines?: string; output?: "json" | "md" | "html"; markers?: "0" | "1" | "true" | "false"; includeComments?: "none" | "appendix"; ticket?: string; ifNoneMatch?: string }): Promise<ApiResponse<string> & { etag?: string }> | Promise<NotesDocumentGetResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `blockIds` | `string` | No | query |  |
| `lines` | `string` | No | query |  |
| `output` | `string` | No | query |  |
| `markers` | `string` | No | query | With `output=md` only: `1` marks the blocks Markdown cannot carry, so the text can be sent back with `PUT`. Always the whole page: not together with `blockIds`, `lines` or `includeComments=appendix`. |
| `includeComments` | `string` | No | query |  |
| `ticket` | `string` | No | query |  |
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `ifNoneMatch` | `string` | No | header | Optional (RFC 9110): ETags of copies the caller already holds, or `*`. When the document is still at one of them the JSON output answers 304 with no body. Ignored by the Markdown and HTML outputs. |

**Returns:** `ApiResponse<string> & { etag?: string } | NotesDocumentGetResponse & { etag?: string }`

**CLI:** `hoody notes document get`

---

### `repair`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/repair`

Repair a stored document

```typescript
client.notes.document.repair(notebookId: string, nodeId: string, data?: NotesDocumentRepairRequest, options?: { ifMatch?: string }): Promise<NotesDocumentRepairResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesDocumentRepairRequest` | No | body |  |
| `ifMatch` | `string` | No | header | Optional precondition (RFC 9110): write only if the document is still at one of these ETags, as returned in the `ETag` header of a document read or write (a quoted tag, or a comma-separated list of them), or `*` for "the document exists". Otherwise the write is refused with 412 `version_conflict` and nothing changes: read the document again and retry. Without it the write is unconditional: it merges into, or replaces, whatever is stored (last writer wins). An append that repeats an `X-Idempotency-Key` it already completed is answered from the stored response without checking `If-Match` again. |

**Returns:** `NotesDocumentRepairResponse`

**CLI:** `hoody notes document repair`

---

### `set`

**PUT** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document`

Create or replace document

```typescript
client.notes.document.set(notebookId: string, nodeId: string, data: NotesDocumentSetRequest, options?: { removeMissing?: "0" | "1" | "true" | "false"; ifMatch?: string; ifNoneMatch?: "*" }): Promise<NotesDocumentSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesDocumentSetRequest` | Yes | body |  |
| `removeMissing` | `"0" \| "1" \| "true" \| "false"` | No | query | With `markdown` only: `1` removes the blocks whose `&lt;!-- notes:block … --&gt;` line is missing, instead of refusing the request. |
| `ifMatch` | `string` | No | header | Optional precondition (RFC 9110): write only if the document is still at one of these ETags, as returned in the `ETag` header of a document read or write (a quoted tag, or a comma-separated list of them), or `*` for "the document exists". Otherwise the write is refused with 412 `version_conflict` and nothing changes: read the document again and retry. Without it the write is unconditional: it merges into, or replaces, whatever is stored (last writer wins). An append that repeats an `X-Idempotency-Key` it already completed is answered from the stored response without checking `If-Match` again. |
| `ifNoneMatch` | `"*"` | No | header | Optional precondition (RFC 9110). Only `*` is taken: write only if nobody has written this page yet. Send it when the read had no `ETag`. If a document exists by then, the write is refused with 412 `version_conflict` and nothing changes: read it and retry with its `ETag` in `If-Match`. |

**Returns:** `NotesDocumentSetResponse`

**CLI:** `hoody notes document set`

---

### `undoEdit`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/edits/{editId}/undo`

Undo small edits in a document

```typescript
client.notes.document.undoEdit(notebookId: string, nodeId: string, editId: string, options?: { idempotencyKey?: string }): Promise<NotesDocumentUndoEditResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `editId` | `string` | Yes | path |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without undoing again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Returns:** `NotesDocumentUndoEditResponse`

**CLI:** `hoody notes document undo`

---

### `update`

**PATCH** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document`

Merge document content

```typescript
client.notes.document.update(notebookId: string, nodeId: string, data: NotesDocumentUpdateRequest, options?: { ifMatch?: string }): Promise<NotesDocumentUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesDocumentUpdateRequest` | Yes | body |  |
| `ifMatch` | `string` | No | header | Optional precondition (RFC 9110): write only if the document is still at one of these ETags, as returned in the `ETag` header of a document read or write (a quoted tag, or a comma-separated list of them), or `*` for "the document exists". Otherwise the write is refused with 412 `version_conflict` and nothing changes: read the document again and retry. Without it the write is unconditional: it merges into, or replaces, whatever is stored (last writer wins). An append that repeats an `X-Idempotency-Key` it already completed is answered from the stored response without checking `If-Match` again. |

**Returns:** `NotesDocumentUpdateResponse`

**CLI:** `hoody notes document update`

---

## `client.notes.files` (4 methods)

### `download`

**GET** `/api/v1/notes/notebooks/{notebookId}/files/{fileId}`

Download a file

```typescript
client.notes.files.download(notebookId: string, fileId: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `fileId` | `string` | Yes | path |  |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody notes files download`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/files`

List all uploaded files

```typescript
client.notes.files.list(notebookId: string, options?: { limit?: number; offset?: number }): Promise<NotesFilesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `NotesFilesListResponse`

**CLI:** `hoody notes files list`

---

### `listAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/files`

List all uploaded files (collect all pages)

```typescript
client.notes.files.listAll(notebookId: string, options?: { limit?: number; offset?: number }): Promise<NotesFilesListResponse['data']['files'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `NotesFilesListResponse['data']['files'][number][]`

---

### `listIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/files`

List all uploaded files (async iterator)

```typescript
client.notes.files.listIterator(notebookId: string, options?: { limit?: number; offset?: number }): AsyncIterableIterator<NotesFilesListResponse['data']['files'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NotesFilesListResponse['data']['files'][number]>`

---

## `client.notes.files.uploads` (4 methods)

### `cancel`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

Abort a TUS upload

```typescript
client.notes.files.uploads.cancel(notebookId: string, fileId: string, options: { tusResumable: "1.0.0" }): Promise<ApiResponse<unknown>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `fileId` | `string` | Yes | path |  |
| `tusResumable` | `"1.0.0"` | Yes | header | TUS protocol version. Every TUS request must send `1.0.0`: a missing header is refused with 412, any other value with 400. |

**Returns:** `ApiResponse<unknown>`

---

### `create`

**POST** `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

Create a resumable (TUS) upload

```typescript
client.notes.files.uploads.create(notebookId: string, fileId: string, options: { tusResumable: "1.0.0"; uploadLength: number; uploadMetadata?: string }): Promise<NotesFilesUploadsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `fileId` | `string` | Yes | path |  |
| `tusResumable` | `"1.0.0"` | Yes | header | TUS protocol version. Every TUS request must send `1.0.0`: a missing header is refused with 412, any other value with 400. |
| `uploadLength` | `number` | Yes | header | Total size of the file in bytes. Must equal the file node's `size` (set when the node was created), which must not exceed the notebook's maximum file size. Upload-Defer-Length is not supported. |
| `uploadMetadata` | `string` | No | header | Optional TUS metadata: comma-separated `key base64(value)` pairs. |

**Returns:** `NotesFilesUploadsCreateResponse`

---

### `getOffset`

**HEAD** `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

Check a TUS upload's offset (for resuming)

```typescript
client.notes.files.uploads.getOffset(notebookId: string, fileId: string, options: { tusResumable: "1.0.0" }): Promise<ApiResponse<Record<string, string>>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `fileId` | `string` | Yes | path |  |
| `tusResumable` | `"1.0.0"` | Yes | header | TUS protocol version. Every TUS request must send `1.0.0`: a missing header is refused with 412, any other value with 400. |

**Returns:** `ApiResponse<Record<string, string>>`

---

### `writeChunk`

**PATCH** `/api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

Upload a chunk to a TUS upload

```typescript
client.notes.files.uploads.writeChunk(notebookId: string, fileId: string, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options: { tusResumable: "1.0.0"; uploadOffset: number; contentType?: 'application/offset+octet-stream' }): Promise<NotesFilesUploadsWriteChunkResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `fileId` | `string` | Yes | path |  |
| `data` | `Blob \| ArrayBuffer \| Uint8Array \| ReadableStream&lt;Uint8Array&gt; \| string` | Yes | body |  |
| `tusResumable` | `"1.0.0"` | Yes | header | TUS protocol version. Every TUS request must send `1.0.0`: a missing header is refused with 412, any other value with 400. |
| `uploadOffset` | `number` | Yes | header | Offset this chunk starts at: the value the HEAD check (or the previous chunk) returned. |
| `contentType` | `'application/offset+octet-stream'` | No | header | Sent as the `Content-Type` request header: the media type of the request body. Not a query parameter. |

**Returns:** `NotesFilesUploadsWriteChunkResponse`

---

## `client.notes.kit` (2 methods)

### `getCapabilities`

**GET** `/api/v1/notes/capabilities`

Optional features and default notebook status

```typescript
client.notes.kit.getCapabilities(): Promise<NotesKitGetCapabilitiesResponse>
```

**Returns:** `NotesKitGetCapabilitiesResponse`

---

### `getHealth`

**GET** `/api/v1/notes/health`

Service health and runtime info

```typescript
client.notes.kit.getHealth(): Promise<NotesKitGetHealthResponse>
```

**Returns:** `NotesKitGetHealthResponse`

**CLI:** `hoody notes health`

---

## `client.notes.members` (2 methods)

### `invite`

**POST** `/api/v1/notes/notebooks/{notebookId}/users`

Invite users to notebook

```typescript
client.notes.members.invite(notebookId: string, data: NotesMembersInviteRequest): Promise<NotesMembersInviteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `data` | `NotesMembersInviteRequest` | Yes | body |  |

**Returns:** `NotesMembersInviteResponse`

**CLI:** `hoody notes members invite`

---

### `setRole`

**PATCH** `/api/v1/notes/notebooks/{notebookId}/users/{userId}/role`

Update user role

```typescript
client.notes.members.setRole(notebookId: string, userId: string, data: NotesMembersSetRoleRequest): Promise<NotesMembersSetRoleResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `userId` | `string` | Yes | path |  |
| `data` | `NotesMembersSetRoleRequest` | Yes | body |  |

**Returns:** `NotesMembersSetRoleResponse`

**CLI:** `hoody notes members role set`

---

## `client.notes.mutations` (1 method)

### `sync`

**POST** `/api/v1/notes/notebooks/{notebookId}/mutations`

Sync client mutations

```typescript
client.notes.mutations.sync(notebookId: string, data: NotesMutationsSyncRequest): Promise<NotesMutationsSyncResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `data` | `NotesMutationsSyncRequest` | Yes | body |  |

**Returns:** `NotesMutationsSyncResponse`

---

## `client.notes.nodes` (22 methods)

### `create`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes`

Create a node

```typescript
client.notes.nodes.create(notebookId: string, data: NotesNodesCreateRequest, options?: { idempotencyKey?: string }): Promise<NotesNodesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `data` | `NotesNodesCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key (max 256 chars), such as a random UUID per node. Reusing the same key with an identical request body replays the original response instead of creating a second node; reusing it with a different body returns 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `NotesNodesCreateResponse`

**CLI:** `hoody notes nodes create`

---

### `delete`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}`

Delete a node

```typescript
client.notes.nodes.delete(notebookId: string, nodeId: string): Promise<NotesNodesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |

**Returns:** `NotesNodesDeleteResponse`

**CLI:** `hoody notes nodes delete`

---

### `get`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}`

Get a node

```typescript
client.notes.nodes.get(notebookId: string, nodeId: string): Promise<NotesNodesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |

**Returns:** `NotesNodesGetResponse`

**CLI:** `hoody notes nodes get`

---

### `getTree`

**GET** `/api/v1/notes/notebooks/{notebookId}/tree`

List the tree of a notebook

```typescript
client.notes.nodes.getTree(notebookId: string, options?: { depth?: number; parentId?: string; limit?: number }): Promise<NotesNodesGetTreeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `depth` | `number` | No | query |  |
| `parentId` | `string` | No | query | List what is under this node instead of the whole notebook. |
| `limit` | `number` | No | query |  |

**Returns:** `NotesNodesGetTreeResponse`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes`

List nodes

```typescript
client.notes.nodes.list(notebookId: string, options?: { type?: string; parentId?: string; rootId?: string; limit?: number; offset?: number }): Promise<NotesNodesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `type` | `string` | No | query |  |
| `parentId` | `string` | No | query |  |
| `rootId` | `string` | No | query |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `NotesNodesListResponse`

**CLI:** `hoody notes nodes list`

---

### `listAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes`

List nodes (collect all pages)

```typescript
client.notes.nodes.listAll(notebookId: string, options?: { type?: string; parentId?: string; rootId?: string; limit?: number; offset?: number }): Promise<NotesNodesListResponse['data']['nodes'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `type` | `string` | No | query |  |
| `parentId` | `string` | No | query |  |
| `rootId` | `string` | No | query |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `NotesNodesListResponse['data']['nodes'][number][]`

---

### `listChildren`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children`

List child nodes

```typescript
client.notes.nodes.listChildren(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number }): Promise<NotesNodesListChildrenResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `NotesNodesListChildrenResponse`

**CLI:** `hoody notes nodes children list`

---

### `listChildrenAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children`

List child nodes (collect all pages)

```typescript
client.notes.nodes.listChildrenAll(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number }): Promise<NotesNodesListChildrenResponse['data']['nodes'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `NotesNodesListChildrenResponse['data']['nodes'][number][]`

---

### `listChildrenIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children`

List child nodes (async iterator)

```typescript
client.notes.nodes.listChildrenIterator(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number }): AsyncIterableIterator<NotesNodesListChildrenResponse['data']['nodes'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NotesNodesListChildrenResponse['data']['nodes'][number]>`

---

### `listIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes`

List nodes (async iterator)

```typescript
client.notes.nodes.listIterator(notebookId: string, options?: { type?: string; parentId?: string; rootId?: string; limit?: number; offset?: number }): AsyncIterableIterator<NotesNodesListResponse['data']['nodes'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `type` | `string` | No | query |  |
| `parentId` | `string` | No | query |  |
| `rootId` | `string` | No | query |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NotesNodesListResponse['data']['nodes'][number]>`

---

### `listLinks`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links`

List the links of a page

```typescript
client.notes.nodes.listLinks(notebookId: string, nodeId: string, options?: { direction?: "in" | "out"; limit?: number; cursor?: string }): Promise<NotesNodesListLinksResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `direction` | `"in" \| "out"` | No | query | `in`: who links here. `out`: what this page links to. |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | The `nextCursor` of the previous answer. |

**Returns:** `NotesNodesListLinksResponse`

**CLI:** `hoody notes nodes links list`

---

### `listLinksAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links`

List the links of a page (collect all pages)

```typescript
client.notes.nodes.listLinksAll(notebookId: string, nodeId: string, options?: { direction?: "in" | "out"; limit?: number; cursor?: string }): Promise<NotesNodesListLinksResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `direction` | `"in" \| "out"` | No | query | `in`: who links here. `out`: what this page links to. |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | The `nextCursor` of the previous answer. |

**Returns:** `NotesNodesListLinksResponse['data']['items'][number][]`

---

### `listLinksIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links`

List the links of a page (async iterator)

```typescript
client.notes.nodes.listLinksIterator(notebookId: string, nodeId: string, options?: { direction?: "in" | "out"; limit?: number; cursor?: string }): AsyncIterableIterator<NotesNodesListLinksResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `direction` | `"in" \| "out"` | No | query | `in`: who links here. `out`: what this page links to. |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | The `nextCursor` of the previous answer. |

**Returns:** `AsyncIterableIterator<NotesNodesListLinksResponse['data']['items'][number]>`

---

### `listRecent`

**GET** `/api/v1/notes/notebooks/{notebookId}/recent`

List recently changed pages

```typescript
client.notes.nodes.listRecent(notebookId: string, options?: { limit?: number; since?: string }): Promise<NotesNodesListRecentResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `since` | `string` | No | query | Only pages whose `changedAt` is this time or later, for example `2026-12-27T09:00:00Z`. |

**Returns:** `NotesNodesListRecentResponse`

**CLI:** `hoody notes recent`

---

### `markOpened`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/interactions/opened`

Mark node as opened

```typescript
client.notes.nodes.markOpened(notebookId: string, nodeId: string, data: NotesNodesMarkOpenedRequest, options?: { idempotencyKey?: string }): Promise<NotesNodesMarkOpenedResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesNodesMarkOpenedRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without recording the open again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Returns:** `NotesNodesMarkOpenedResponse`

**CLI:** `hoody notes nodes markopened`

---

### `markSeen`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/interactions/seen`

Mark node as seen

```typescript
client.notes.nodes.markSeen(notebookId: string, nodeId: string, data: NotesNodesMarkSeenRequest, options?: { idempotencyKey?: string }): Promise<NotesNodesMarkSeenResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesNodesMarkSeenRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without recording the view again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Returns:** `NotesNodesMarkSeenResponse`

**CLI:** `hoody notes nodes markseen`

---

### `move`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/move`

Move a node

```typescript
client.notes.nodes.move(notebookId: string, nodeId: string, data: NotesNodesMoveRequest, options?: { idempotencyKey?: string }): Promise<NotesNodesMoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesNodesMoveRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without moving the node again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Returns:** `NotesNodesMoveResponse`

---

### `resolve`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/alias/{alias}`

Resolve page by alias

```typescript
client.notes.nodes.resolve(notebookId: string, alias: string): Promise<NotesNodesResolveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `alias` | `string` | Yes | path |  |

**Returns:** `NotesNodesResolveResponse`

**CLI:** `hoody notes nodes resolve`

---

### `search`

**GET** `/api/v1/notes/notebooks/{notebookId}/search`

Search a notebook

```typescript
client.notes.nodes.search(notebookId: string, options: { q: string; type?: "page" | "record" | "comment" | "database" | "folder" | "file" | "channel" | "section"; limit?: number; cursor?: string }): Promise<NotesNodesSearchResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `q` | `string` | Yes | query | What to look for. |
| `type` | `"page" \| "record" \| "comment" \| "database" \| "folder" \| "file" \| "channel" \| "section"` | No | query | Only hits of this type. |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | The `nextCursor` of the previous answer, with the same `q` and `type`. It is good until the server restarts; then the answer is `400 cursor_expired`: start the search again without it. The same goes for one longer than 8,000 characters. |

**Returns:** `NotesNodesSearchResponse`

**CLI:** `hoody notes search`

---

### `searchAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/search`

Search a notebook (collect all pages)

```typescript
client.notes.nodes.searchAll(notebookId: string, options: { q: string; type?: "page" | "record" | "comment" | "database" | "folder" | "file" | "channel" | "section"; limit?: number; cursor?: string }): Promise<NotesNodesSearchResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `q` | `string` | Yes | query | What to look for. |
| `type` | `"page" \| "record" \| "comment" \| "database" \| "folder" \| "file" \| "channel" \| "section"` | No | query | Only hits of this type. |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | The `nextCursor` of the previous answer, with the same `q` and `type`. It is good until the server restarts; then the answer is `400 cursor_expired`: start the search again without it. The same goes for one longer than 8,000 characters. |

**Returns:** `NotesNodesSearchResponse['data']['items'][number][]`

---

### `searchIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/search`

Search a notebook (async iterator)

```typescript
client.notes.nodes.searchIterator(notebookId: string, options: { q: string; type?: "page" | "record" | "comment" | "database" | "folder" | "file" | "channel" | "section"; limit?: number; cursor?: string }): AsyncIterableIterator<NotesNodesSearchResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `q` | `string` | Yes | query | What to look for. |
| `type` | `"page" \| "record" \| "comment" \| "database" \| "folder" \| "file" \| "channel" \| "section"` | No | query | Only hits of this type. |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | The `nextCursor` of the previous answer, with the same `q` and `type`. It is good until the server restarts; then the answer is `400 cursor_expired`: start the search again without it. The same goes for one longer than 8,000 characters. |

**Returns:** `AsyncIterableIterator<NotesNodesSearchResponse['data']['items'][number]>`

---

### `update`

**PATCH** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}`

Update a node

```typescript
client.notes.nodes.update(notebookId: string, nodeId: string, data: NotesNodesUpdateRequest): Promise<NotesNodesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesNodesUpdateRequest` | Yes | body |  |

**Returns:** `NotesNodesUpdateResponse`

**CLI:** `hoody notes nodes update`

---

## `client.notes.notebooks` (6 methods)

### `create`

**POST** `/api/v1/notes/notebooks`

Create a notebook

```typescript
client.notes.notebooks.create(data: NotesNotebooksCreateRequest, options?: { idempotencyKey?: string }): Promise<NotesNotebooksCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `NotesNotebooksCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per user. Repeating a request that succeeded with the same key, path and body returns the stored response instead of creating a second notebook. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Returns:** `NotesNotebooksCreateResponse`

**CLI:** `hoody notes notebooks create`

---

### `delete`

**DELETE** `/api/v1/notes/notebooks/{notebookId}`

Delete a notebook

```typescript
client.notes.notebooks.delete(notebookId: string): Promise<NotesNotebooksDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |

**Returns:** `NotesNotebooksDeleteResponse`

**CLI:** `hoody notes notebooks delete`

---

### `export`

**GET** `/api/v1/notes/notebooks/{notebookId}/export`

Export notes as a ZIP

```typescript
client.notes.notebooks.export(notebookId: string, options?: { nodeId?: string; format?: "md" | "html"; attachments?: "true" | "false"; comments?: "none" | "appendix"; themeMode?: "light" | "dark"; dryRun?: "true" | "false" }): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | No | query |  |
| `format` | `"md" \| "html"` | No | query |  |
| `attachments` | `"true" \| "false"` | No | query |  |
| `comments` | `"none" \| "appendix"` | No | query |  |
| `themeMode` | `"light" \| "dark"` | No | query |  |
| `dryRun` | `"true" \| "false"` | No | query |  |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody notes notebooks export`

---

### `get`

**GET** `/api/v1/notes/notebooks/{notebookId}`

Get notebook details

```typescript
client.notes.notebooks.get(notebookId: string): Promise<NotesNotebooksGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |

**Returns:** `NotesNotebooksGetResponse`

**CLI:** `hoody notes notebooks get`

---

### `list`

**GET** `/api/v1/notes/notebooks`

List notebooks

```typescript
client.notes.notebooks.list(): Promise<NotesNotebooksListResponse>
```

**Returns:** `NotesNotebooksListResponse`

**CLI:** `hoody notes notebooks list`

---

### `update`

**PATCH** `/api/v1/notes/notebooks/{notebookId}`

Update notebook settings

```typescript
client.notes.notebooks.update(notebookId: string, data: NotesNotebooksUpdateRequest): Promise<NotesNotebooksUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `data` | `NotesNotebooksUpdateRequest` | Yes | body |  |

**Returns:** `NotesNotebooksUpdateResponse`

**CLI:** `hoody notes notebooks update`

---

## `client.notes` (1 method)

### `whoami`

**GET** `/api/v1/notes/me`

Get current identity

```typescript
client.notes.whoami(): Promise<NotesWhoamiResponse>
```

**Returns:** `NotesWhoamiResponse`

**CLI:** `hoody notes whoami`

---

## `client.notes.reactions` (3 methods)

### `add`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions`

Add a reaction

```typescript
client.notes.reactions.add(notebookId: string, nodeId: string, data: NotesReactionsAddRequest, options?: { idempotencyKey?: string }): Promise<NotesReactionsAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `data` | `NotesReactionsAddRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without adding the reaction again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `NotesReactionsAddResponse`

**CLI:** `hoody notes reactions add`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions`

List reactions

```typescript
client.notes.reactions.list(notebookId: string, nodeId: string): Promise<NotesReactionsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |

**Returns:** `NotesReactionsListResponse`

**CLI:** `hoody notes reactions list`

---

### `remove`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions/{reaction}`

Remove a reaction

```typescript
client.notes.reactions.remove(notebookId: string, nodeId: string, reaction: string): Promise<NotesReactionsRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `reaction` | `string` | Yes | path |  |

**Returns:** `NotesReactionsRemoveResponse`

**CLI:** `hoody notes reactions remove`

---

## `client.notes.records` (8 methods)

### `create`

**POST** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`

Create a database record

```typescript
client.notes.records.create(notebookId: string, databaseId: string, data?: NotesRecordsCreateRequest, options?: { idempotencyKey?: string }): Promise<NotesRecordsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `data` | `NotesRecordsCreateRequest` | No | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response instead of creating a second record. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `NotesRecordsCreateResponse`

**CLI:** `hoody notes records create`

---

### `delete`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}`

Delete a database record

```typescript
client.notes.records.delete(notebookId: string, databaseId: string, recordId: string): Promise<NotesRecordsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `recordId` | `string` | Yes | path |  |

**Returns:** `NotesRecordsDeleteResponse`

**CLI:** `hoody notes records delete`

---

### `get`

**GET** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}`

Get a database record

```typescript
client.notes.records.get(notebookId: string, databaseId: string, recordId: string): Promise<NotesRecordsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `recordId` | `string` | Yes | path |  |

**Returns:** `NotesRecordsGetResponse`

**CLI:** `hoody notes records get`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`

List database records

```typescript
client.notes.records.list(notebookId: string, databaseId: string, options?: { filters?: string; sorts?: string; page?: number; count?: number }): Promise<NotesRecordsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `filters` | `string` | No | query | JSON-encoded array of filters; left out or empty, every record is found. Each is a field filter { id, type: "field", fieldId, operator, value } or a group { id, type: "group", operator: "and" \| "or", filters }, which holds field filters only, no groups. The fieldId `name` filters on the record name. A filter that cannot be used is refused with 400 `validation_error`, which names it and what would work: a field the database does not have, an operator that the type of the field does not take, a missing or wrong `value`, the name of a choice in place of its id, or a group without filters. A filter that does not have this form, such as a group in a group or a list that holds something else than texts, is refused with 400 `bad_request`, which names only its place in the array. text, phone, url and `name` take is_equal_to, is_not_equal_to, contains, does_not_contain, starts_with, ends_with with a text that is not empty; number takes is_equal_to, is_not_equal_to, is_greater_than, is_less_than, is_greater_than_or_equal_to, is_less_than_or_equal_to with a number; date and created_at take is_equal_to, is_not_equal_to, is_on_or_after, is_on_or_before, is_after, is_before with a date such as "2026-12-28" (created_at is compared by its UTC day); select and multi_select take is_in, is_not_in with a list of choice ids. All of these also take is_empty and is_not_empty. is_not_equal_to, does_not_contain and, on a select field, is_not_in leave out records that have no value in the field; to include them, use a group with `or` and is_empty. A text stored as "" is a value for them, and empty for is_empty. On a multi_select field is_not_in includes records without a value. boolean takes is_true and is_false. Other fields cannot be filtered here. |
| `sorts` | `string` | No | query | JSON-encoded array of sorts, applied in order. Each is { id, fieldId, direction: "asc" \| "desc" }. The fieldId `name` sorts by the record name. A sort on a field the database does not have is ignored. |
| `page` | `number` | No | query |  |
| `count` | `number` | No | query |  |

**Returns:** `NotesRecordsListResponse`

**CLI:** `hoody notes records list`

---

### `listAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`

List database records (collect all pages)

```typescript
client.notes.records.listAll(notebookId: string, databaseId: string, options?: { filters?: string; sorts?: string; page?: number; count?: number }): Promise<NotesRecordsListResponse['data']['records'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `filters` | `string` | No | query | JSON-encoded array of filters; left out or empty, every record is found. Each is a field filter { id, type: "field", fieldId, operator, value } or a group { id, type: "group", operator: "and" \| "or", filters }, which holds field filters only, no groups. The fieldId `name` filters on the record name. A filter that cannot be used is refused with 400 `validation_error`, which names it and what would work: a field the database does not have, an operator that the type of the field does not take, a missing or wrong `value`, the name of a choice in place of its id, or a group without filters. A filter that does not have this form, such as a group in a group or a list that holds something else than texts, is refused with 400 `bad_request`, which names only its place in the array. text, phone, url and `name` take is_equal_to, is_not_equal_to, contains, does_not_contain, starts_with, ends_with with a text that is not empty; number takes is_equal_to, is_not_equal_to, is_greater_than, is_less_than, is_greater_than_or_equal_to, is_less_than_or_equal_to with a number; date and created_at take is_equal_to, is_not_equal_to, is_on_or_after, is_on_or_before, is_after, is_before with a date such as "2026-12-28" (created_at is compared by its UTC day); select and multi_select take is_in, is_not_in with a list of choice ids. All of these also take is_empty and is_not_empty. is_not_equal_to, does_not_contain and, on a select field, is_not_in leave out records that have no value in the field; to include them, use a group with `or` and is_empty. A text stored as "" is a value for them, and empty for is_empty. On a multi_select field is_not_in includes records without a value. boolean takes is_true and is_false. Other fields cannot be filtered here. |
| `sorts` | `string` | No | query | JSON-encoded array of sorts, applied in order. Each is { id, fieldId, direction: "asc" \| "desc" }. The fieldId `name` sorts by the record name. A sort on a field the database does not have is ignored. |
| `page` | `number` | No | query |  |
| `count` | `number` | No | query |  |

**Returns:** `NotesRecordsListResponse['data']['records'][number][]`

---

### `listIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`

List database records (async iterator)

```typescript
client.notes.records.listIterator(notebookId: string, databaseId: string, options?: { filters?: string; sorts?: string; page?: number; count?: number }): AsyncIterableIterator<NotesRecordsListResponse['data']['records'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `filters` | `string` | No | query | JSON-encoded array of filters; left out or empty, every record is found. Each is a field filter { id, type: "field", fieldId, operator, value } or a group { id, type: "group", operator: "and" \| "or", filters }, which holds field filters only, no groups. The fieldId `name` filters on the record name. A filter that cannot be used is refused with 400 `validation_error`, which names it and what would work: a field the database does not have, an operator that the type of the field does not take, a missing or wrong `value`, the name of a choice in place of its id, or a group without filters. A filter that does not have this form, such as a group in a group or a list that holds something else than texts, is refused with 400 `bad_request`, which names only its place in the array. text, phone, url and `name` take is_equal_to, is_not_equal_to, contains, does_not_contain, starts_with, ends_with with a text that is not empty; number takes is_equal_to, is_not_equal_to, is_greater_than, is_less_than, is_greater_than_or_equal_to, is_less_than_or_equal_to with a number; date and created_at take is_equal_to, is_not_equal_to, is_on_or_after, is_on_or_before, is_after, is_before with a date such as "2026-12-28" (created_at is compared by its UTC day); select and multi_select take is_in, is_not_in with a list of choice ids. All of these also take is_empty and is_not_empty. is_not_equal_to, does_not_contain and, on a select field, is_not_in leave out records that have no value in the field; to include them, use a group with `or` and is_empty. A text stored as "" is a value for them, and empty for is_empty. On a multi_select field is_not_in includes records without a value. boolean takes is_true and is_false. Other fields cannot be filtered here. |
| `sorts` | `string` | No | query | JSON-encoded array of sorts, applied in order. Each is { id, fieldId, direction: "asc" \| "desc" }. The fieldId `name` sorts by the record name. A sort on a field the database does not have is ignored. |
| `page` | `number` | No | query |  |
| `count` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NotesRecordsListResponse['data']['records'][number]>`

---

### `search`

**GET** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/search`

Search database records

```typescript
client.notes.records.search(notebookId: string, databaseId: string, options?: { q?: string; exclude?: string }): Promise<NotesRecordsSearchResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `q` | `string` | No | query | Text to find in the record name or in any field value (substring match; ASCII letters match in any case). A field value is matched as its JSON text, such as {"type":"string","value":"Q3"}, so a query can also match a field type name. Empty returns all records except those specified in `exclude`. |
| `exclude` | `string` | No | query |  |

**Returns:** `NotesRecordsSearchResponse`

**CLI:** `hoody notes records search`

---

### `update`

**PATCH** `/api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}`

Update a database record

```typescript
client.notes.records.update(notebookId: string, databaseId: string, recordId: string, data?: NotesRecordsUpdateRequest): Promise<NotesRecordsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `databaseId` | `string` | Yes | path |  |
| `recordId` | `string` | Yes | path |  |
| `data` | `NotesRecordsUpdateRequest` | No | body |  |

**Returns:** `NotesRecordsUpdateResponse`

**CLI:** `hoody notes records update`

---

## `client.notes.sockets` (2 methods)

### `connect`

**GET** `/api/v1/notes/sockets/{socketId}`

Open a WebSocket connection

```typescript
client.notes.sockets.connect(socketId: string, _templateVars?: object, requestOptions?: object, wsOptions?: { reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' | 'ws' }): Promise<NotesSocketsConnectWebSocket>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `socketId` | `string` | Yes | path |  |
| `wsOptions` | `{ reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' \| 'ws' }` | No | transport |  |

**Returns:** `NotesSocketsConnectWebSocket`

---

### `create`

**POST** `/api/v1/notes/sockets`

Initialize a WebSocket session

```typescript
client.notes.sockets.create(): Promise<NotesSocketsCreateResponse>
```

**Returns:** `NotesSocketsCreateResponse`

---

## `client.notes.trash` (6 methods)

### `delete`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/trash/{nodeId}`

Delete a node in the trash for good

```typescript
client.notes.trash.delete(notebookId: string, nodeId: string, options?: { deletionId?: string }): Promise<NotesTrashDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path | The id of the deleted node, as listed. |
| `deletionId` | `string` | No | query | Delete only this deletion for good, as listed. When the node was restored and deleted again since, the answer is `409` with code `trash_deleted_again`. |

**Returns:** `NotesTrashDeleteResponse`

---

### `empty`

**POST** `/api/v1/notes/notebooks/{notebookId}/trash/empty`

Empty the trash

```typescript
client.notes.trash.empty(notebookId: string, data: NotesTrashEmptyRequest): Promise<NotesTrashEmptyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `data` | `NotesTrashEmptyRequest` | Yes | body |  |

**Returns:** `NotesTrashEmptyResponse`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/trash`

List the trash

```typescript
client.notes.trash.list(notebookId: string, options?: { limit?: number; cursor?: string }): Promise<NotesTrashListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | `nextCursor` of the page before. |

**Returns:** `NotesTrashListResponse`

**CLI:** `hoody notes trash list`

---

### `listAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/trash`

List the trash (collect all pages)

```typescript
client.notes.trash.listAll(notebookId: string, options?: { limit?: number; cursor?: string }): Promise<NotesTrashListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | `nextCursor` of the page before. |

**Returns:** `NotesTrashListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/trash`

List the trash (async iterator)

```typescript
client.notes.trash.listIterator(notebookId: string, options?: { limit?: number; cursor?: string }): AsyncIterableIterator<NotesTrashListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query | `nextCursor` of the page before. |

**Returns:** `AsyncIterableIterator<NotesTrashListResponse['data']['items'][number]>`

---

### `restore`

**POST** `/api/v1/notes/notebooks/{notebookId}/trash/{nodeId}/restore`

Restore a node from the trash

```typescript
client.notes.trash.restore(notebookId: string, nodeId: string, data?: NotesTrashRestoreRequest, options?: { idempotencyKey?: string }): Promise<NotesTrashRestoreResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path | The id of the deleted node, as listed. |
| `data` | `NotesTrashRestoreRequest` | No | body |  |
| `idempotencyKey` | `string` | No | header | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response instead of a 404 for a node already restored. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Returns:** `NotesTrashRestoreResponse`

---

## `client.notes.versions` (7 methods)

### `create`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`

Create a document version snapshot

```typescript
client.notes.versions.create(notebookId: string, nodeId: string): Promise<NotesVersionsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |

**Returns:** `NotesVersionsCreateResponse`

**CLI:** `hoody notes versions create`

---

### `delete`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}`

Delete a document version

```typescript
client.notes.versions.delete(notebookId: string, nodeId: string, versionId: string): Promise<NotesVersionsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `versionId` | `string` | Yes | path |  |

**Returns:** `NotesVersionsDeleteResponse`

**CLI:** `hoody notes versions delete`

---

### `get`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}`

Get a specific document version

```typescript
client.notes.versions.get(notebookId: string, nodeId: string, versionId: string): Promise<NotesVersionsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `versionId` | `string` | Yes | path |  |

**Returns:** `NotesVersionsGetResponse`

**CLI:** `hoody notes versions get`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`

List document versions

```typescript
client.notes.versions.list(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; beforeRevision?: number }): Promise<NotesVersionsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `beforeRevision` | `number` | No | query | Only versions with a lower revision. Pass the lowest revision you already have to get the next page: unlike offset it stays correct while versions are added or deleted. Combines with offset (normally 0). |

**Returns:** `NotesVersionsListResponse`

**CLI:** `hoody notes versions list`

---

### `listAll`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`

List document versions (collect all pages)

```typescript
client.notes.versions.listAll(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; beforeRevision?: number }): Promise<NotesVersionsListResponse['data']['versions'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `beforeRevision` | `number` | No | query | Only versions with a lower revision. Pass the lowest revision you already have to get the next page: unlike offset it stays correct while versions are added or deleted. Combines with offset (normally 0). |

**Returns:** `NotesVersionsListResponse['data']['versions'][number][]`

---

### `listIterator`

**GET** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`

List document versions (async iterator)

```typescript
client.notes.versions.listIterator(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; beforeRevision?: number }): AsyncIterableIterator<NotesVersionsListResponse['data']['versions'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `limit` | `number` | No | query |  |
| `offset` | `number` | No | query |  |
| `beforeRevision` | `number` | No | query | Only versions with a lower revision. Pass the lowest revision you already have to get the next page: unlike offset it stays correct while versions are added or deleted. Combines with offset (normally 0). |

**Returns:** `AsyncIterableIterator<NotesVersionsListResponse['data']['versions'][number]>`

---

### `restore`

**POST** `/api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}/restore`

Restore a document version

```typescript
client.notes.versions.restore(notebookId: string, nodeId: string, versionId: string): Promise<NotesVersionsRestoreResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `nodeId` | `string` | Yes | path |  |
| `versionId` | `string` | Yes | path |  |

**Returns:** `NotesVersionsRestoreResponse`

**CLI:** `hoody notes versions restore`

---

## `client.notes.views` (6 methods)

### `close`

**DELETE** `/api/v1/notes/notebooks/{notebookId}/views/{viewId}`

Take a view away

```typescript
client.notes.views.close(notebookId: string, viewId: string, options: { seq: number }): Promise<ApiResponse<unknown>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `viewId` | `string` | Yes | path | Id of the view: 16 to 64 letters, digits, `_` or `-`, random, made by the tab each time it loads |
| `seq` | `number` | Yes | query | The next number after the last report. With an equal or lower one nothing changes |

**Returns:** `ApiResponse<unknown>`

---

### `get`

**GET** `/api/v1/notes/notebooks/{notebookId}/views/{viewId}`

Read one open view

```typescript
client.notes.views.get(notebookId: string, viewId: string, options?: { include?: "text"; waitMs?: number }): Promise<NotesViewsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `viewId` | `string` | Yes | path | Id of the view: 16 to 64 letters, digits, `_` or `-`, random, made by the tab each time it loads |
| `include` | `"text"` | No | query | `text` adds the selected text |
| `waitMs` | `number` | No | query | With `include=text`: how many milliseconds to wait, at most 5000, while the text is `not-saved` or `changed` |

**Returns:** `NotesViewsGetResponse`

**CLI:** `hoody notes views get`

---

### `list`

**GET** `/api/v1/notes/notebooks/{notebookId}/views`

List what is open in Notes

```typescript
client.notes.views.list(notebookId: string, options?: { label?: string }): Promise<NotesViewsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `label` | `string` | No | query | Only views with this label |

**Returns:** `NotesViewsListResponse`

**CLI:** `hoody notes views list`

---

### `report`

**PUT** `/api/v1/notes/notebooks/{notebookId}/views/{viewId}`

Report what a tab shows

```typescript
client.notes.views.report(notebookId: string, viewId: string, data: NotesViewsReportRequest): Promise<NotesViewsReportResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `viewId` | `string` | Yes | path | Id of the view: 16 to 64 letters, digits, `_` or `-`, random, made by the tab each time it loads |
| `data` | `NotesViewsReportRequest` | Yes | body |  |

**Returns:** `NotesViewsReportResponse`

---

### `show`

**POST** `/api/v1/notes/notebooks/{notebookId}/views/{viewId}/show`

Open a page in a tab

```typescript
client.notes.views.show(notebookId: string, viewId: string, data: NotesViewsShowRequest): Promise<NotesViewsShowResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `viewId` | `string` | Yes | path | Id of the view: 16 to 64 letters, digits, `_` or `-`, random, made by the tab each time it loads |
| `data` | `NotesViewsShowRequest` | Yes | body |  |

**Returns:** `NotesViewsShowResponse`

**CLI:** `hoody notes views show`

---

### `stream`

**GET** `/api/v1/notes/notebooks/{notebookId}/views/events`

Follow the open views live

```typescript
client.notes.views.stream(notebookId: string, options?: { label?: string }): Promise<IEventStream>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `notebookId` | `string` | Yes | path |  |
| `label` | `string` | No | query | Only views with this label |

**Returns:** `IEventStream`

---


*Auto-generated by `generate-reference.ts`. Do not edit manually.*
