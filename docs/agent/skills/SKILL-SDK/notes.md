> _**SDK skill · `notes` namespace** · ~28,831 tokens · hoody-sdk v1.0.10_

# `notes` — Collaborative notebooks, hierarchical nodes, documents, databases

## Purpose

Per-computer notebooks of hierarchical nodes (sections, pages, channels, messages, databases, records) with rich-text bodies, comments, reactions, versions, collaborators, TUS attachments, WS mutation feed.

## When to use

Section→page wikis; typed `database`/`record` nodes; comments/reactions/versions/collaborators; TUS attachments; WS-driven UI.

## When NOT to use

SQL/KV → `sqlite`, computer fs → `files`, desktop notifs → `notifications`, cross-computer identity → `api`, scheduled writes → `cron`.

## Prerequisites

- **To add a note, create a page in a notebook you already have; do not create a notebook for it.** Your default notebook (the `notebookId` from `notes.whoami`) and every new notebook start with a `Home` section; in an older notebook it may have been renamed or deleted, so then use any section you can edit. The commands are in workflow 1.
- **Answer with the command or call the request asks for.** `notes.whoami`, `notebooks.list` and `nodes.list` are lookups, not required first steps: run one only when an id is missing, when this page asks for it, or to see whether a create, update or delete with an unknown outcome went through (for example, a list before you retry a create).
- `notebookId` on every notebook-scoped call (identity and notebook list/create take none), as the first argument. A request that names no notebook means your default notebook; its id is `data.notebookId` from `client.notes.whoami()`, so call that only when you do not already have the id. Without a Bearer token or export ticket, identity comes from the `?username=` / `?role=` query parameters on each request (default username `user`, default role `owner`). The first request for a username adds that user to the computer's single shared default notebook (`Hoody Notes`); every query-identity user joins that same notebook, so it is not private. A readonly default notebook takes no new usernames: they get role `none` (see Quirks).
- `notebooks.delete` removes a whole notebook with all its pages, comments, files and members, for good: show what is in it and wait for the yes (workflow 7).
- The HTTP API honours `X-Idempotency-Key` on notebook create, node create, record create, document append, collaborator add, reactions and interactions. Comment create and version create ignore it, so retrying those can create duplicates. Node create takes the key in its third argument, `nodes.create(nbId, body, { idempotencyKey: key })`; without one the SDK sends a fresh key per call, so its own retries are safe but a rerun of your code is not. Record create takes it in its fourth argument, the options: `records.create(nbId, dbId, body, { idempotencyKey: key })`. `document.append` takes it as `options.idempotencyKey`, but the SDK does not create one for you: pass a stable key of your own and reuse it when you repeat the same append (a call without a key adds the content again if you rerun it). Export `ticket` is HTML-export-only.
- **Writing a document needs editor-or-admin role on the node** — `document.set`/`document.update`/`document.append` reject viewers and read-only collaborators with `403`. Documents attach only to `page` and `record` nodes; `message`/`channel`/`database` nodes do not support documents.

## Capability URL

→ See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

Every block below uses this line. For a notebook other than the default one, take its id from `client.notes.notebooks.list()`.

```typescript
const nbId = (await client.notes.whoami()).data!.notebookId;
```

### 1. Add text to a page, or make a new page

Find the page by its name. Names are not unique: with no match or several, ask the person; do not make a page they did not ask for.

```typescript
const pages = (await client.notes.nodes.listAll(nbId, { type: 'page' }) as any[]).filter(n => n.name === 'Groceries');
if (pages.length !== 1) throw new Error(`${pages.length} pages have that name`);
const pageId = pages[0].id as string;
await client.notes.document.append(nbId, pageId, { type: 'paragraph', text: 'Milk' }, { idempotencyKey: `milk-${pageId}-1` });
```

`type` is `paragraph`, `heading1` to `heading3` or `codeBlock`. Several blocks at once: `{ blocks: [{ type: 'paragraph', content: [{ type: 'text', text: 'Milk' }] }] }`.

**A new page** goes into the `Home` section:

```typescript
const home = (await client.notes.nodes.listAll(nbId, { type: 'section' }) as any[]).find(n => n.name === 'Home');
const page = await client.notes.nodes.create(nbId, { type: 'page', parentId: home.id, attributes: { name: 'Runbook' } });
await client.notes.document.append(nbId, page.data!.id as string, { type: 'paragraph', text: 'First line' });
```

Append writes at the end of the page, sets each block's `id`, `parentId` and `index` for you and makes the document if the page has none. It cannot add to a list or a table (workflow 2). Use the same idempotency key only in a retry. Every other append needs a new key, also for the same text: with an old key nothing is added.

### 2. Change a list, or take something off a page

Find the page as in workflow 1, then read its document. If the page has a bulleted, numbered or task list, a new entry belongs in that list, not in a paragraph under it.

- **Add a list item:** `client.notes.document.update(nbId, pageId, { content: { type: 'rich_text', blocks: newBlocks } })` with only the two new blocks; it keeps all others. A list item is `{ id, type: 'listItem', parentId: listId, index: lastIndex + 'V' }` (in a `taskList`: `type: 'taskItem', attrs: { checked: false }`), and its text is a `paragraph` block whose `parentId` is the item's id, with `index: 'a0'`. A new id is 24 hex characters.
- **Take one item off:** `update` cannot remove a block. `document.set` OVERWRITES the whole page and keeps no copy: read it afresh, save a version, and send every other block back unchanged.

```typescript
const doc = await client.notes.document.get(nbId, pageId);
const blocks = (doc.data as any).content.blocks as Record<string, any>;   // a map by block id
const textOf = (b: any) => (b.content ?? []).map((c: any) => c.text ?? '').join('');
const hits = Object.values(blocks).filter(b => b.type === 'paragraph' && textOf(b) === 'eggs' && ['listItem', 'taskItem'].includes(blocks[b.parentId]?.type));
if (hits.length !== 1) throw new Error(`${hits.length} list items say that`);
const item = hits[0].parentId;
if (Object.values(blocks).filter(b => b.parentId === item).length !== 1) throw new Error('that item has more under it');
delete blocks[item]; delete blocks[hits[0].id];
await client.notes.versions.create(nbId, pageId);
await client.notes.document.set(nbId, pageId, { content: { type: 'rich_text', blocks } });
```

When the only item goes, the empty list stays. **Tick a task:** `document.update` with its whole `taskItem` block and `"checked":true` in `attrs`.

Other lists, tables, quotes, bold text and links: the block model is Example 0, a whole page built with `document.set` is Example 2.

### 3. A table with columns and records

A table is a node of type `database`; its rows are records. Each column needs `id`, `type`, `name` and `index`, and each value is `{"type":…,"value":…}` under the column's id. Every record also has a `name` of its own, so a column for the name is needed only when the person wants a second one. Keep phone numbers as `text`. A column with choices has type `select` and also `"options":{"open":{"id":"open","name":"open","color":"gray","index":"a0"}}`, one entry per choice, each with all four keys; an id has only letters, digits, `_` and `-`. Set it in a record with `{"type":"string","value":"open"}`. For an existing table, find it by name and take each column's id and type from `fields` of `nodes.get`. To add a column, put it into that `fields` map and send the whole map with `nodes.update`: an older Notes deletes the columns you leave out. To set a value in every row, list all records and update them one by one; no call changes all rows.

```typescript
const sec = (await client.notes.nodes.listAll(nbId, { type: 'section' }) as any[]).find(n => n.name === 'Home');
const db = await client.notes.nodes.create(nbId, { type: 'database', parentId: sec.id, attributes: { name: 'Members', fields: {
  f_city: { id: 'f_city', type: 'text', name: 'City', index: 'a0' },
  f_age: { id: 'f_age', type: 'number', name: 'Age', index: 'a1' },
} } });
const dbId = db.data!.id as string;
await client.notes.records.create(nbId, dbId, { name: 'Kim', fields: { f_city: { type: 'text', value: 'Lyon' }, f_age: { type: 'number', value: 41 } } });
```

- Read: `client.notes.records.listAll(nbId, dbId)` walks all pages (`records.list` takes `page` and `count`, at most 100), or `client.notes.records.search(nbId, dbId, { q: 'Lyon' })`. Filter and sort: Example 6.
- Change some values of one record: `client.notes.records.update(nbId, dbId, recordId, { fields: { f_age: { type: 'number', value: 42 } } })`. Remove it, after a yes (workflow 7): `client.notes.records.delete(nbId, dbId, recordId)`.

### 4. Bring back an older version of a page

```typescript
const v = await client.notes.versions.listAll(nbId, pageId);         // every version: id, revision, createdAt
await client.notes.versions.get(nbId, pageId, versionId);            // is this the text the person wants?
await client.notes.versions.restore(nbId, pageId, versionId);
```

The list starts with the newest revision. Overwriting a page saves no copy, so the list can be empty or lack the day the person means: then say so, and do not restore another version without asking. A restore REPLACES the current text; what it replaced is saved as a new version and returned as `backup`, so you can go back.

### 5. Share a section with a person

Only a section (or a channel with its own member list) can be shared, not a page or a table: share the section that holds it. The person then sees everything in that section. To share one page only, make a new section with a copy of the page in it (a page cannot be moved). To take a share away: `collaborators.remove` with the section's id and the person's user id (in `collaborators.list`). Someone who is not in the notebook yet is invited first, as `guest`; that needs the notebook's owner or an admin.

```typescript
const secs = (await client.notes.nodes.listAll(nbId, { type: 'section' }) as any[]).filter(n => n.name === 'Projects');
if (secs.length !== 1) throw new Error(`${secs.length} sections have that name`);
const inv = await client.notes.members.invite(nbId, { users: [{ username: 'kim', role: 'guest' }] });
if (inv.data!.errors.length) throw new Error(inv.data!.errors[0]!.error);
await client.notes.collaborators.add(nbId, secs[0].id as string, { collaboratorId: inv.data!.users[0]!.id, role: 'editor' });
```

The role is `viewer` (reads), `collaborator`, `editor` (writes) or `admin`. An invited member who was there already keeps the old notebook role. The invite only creates the user under the name you send: tell the person yourself. Take a plain name of up to 32 letters, digits, `_` and `-` (for `kim@example.com`: `kim`), because Notes accepts no other as `?username=`. The name counts only in API requests that send it: in the browser everybody is `user`, normally an owner. Notes does not check who uses a name. So a role is no lock against people who can open Notes on this computer; say so to the person who asks you to share.

### 6. Upload and download a file

`await client.notes.files.upload(nbId, data, { parentId: pageId, name: 'photo.jpg' })` does the whole upload and resolves when the file is ready. Download: `client.notes.files.download(nbId, fileId)`. Resuming a broken upload: "Upload a file" in Quirks.

### 7. Delete a page, a table or a notebook

Deleting takes everything underneath with it. A page, folder, database, record or file goes to the trash for 30 days: the answer says `trashed: true`, and until `expiresAt` `client.notes.trash.restore(nbId, nodeId)` brings it back. Its ID stays taken there: a new node with the same ID gets `409 node_in_trash`. Sections, channels, messages, database views and a whole notebook are deleted for good. A computer that was not restarted since the update still has an older Notes without a trash: everything is deleted for good there, and the answer has no `trashed`. Promise the trash only after `GET /api/v1/notes/capabilities` lists `trash` in `features`. Look first with `nodes.get`, say which node it is and what goes with it, and wait for the yes, also when the person gave its id. Several fit their description: ask which ones. Never the `Home` section of the default notebook by mistake: say so if it is that one or you cannot tell.

```typescript
await client.notes.nodes.delete(nbId, pageId);
```

**A notebook:** never the default notebook or its `Home` section, unless the person confirms exactly that.

```typescript
const old = (await client.notes.notebooks.list()).data!.notebooks.filter(n => n.name === 'Old plans');
if (old.length !== 1) throw new Error(`${old.length} notebooks have that name`);
if (old[0]!.id === (await client.notes.whoami()).data!.notebookId) throw new Error('that is the default notebook');
await client.notes.notebooks.delete(old[0]!.id);
```

Several notebooks with that name: ask which one.

## Quirks & gotchas

- **Who you are, and which notebook.** `notes.whoami` → `{userId,username,role,notebookId}`. With a Notes Bearer token the `notebookId` is the token's notebook. Otherwise it is the computer's shared default notebook (`Hoody Notes`, with a `Home` section and starter pages). `notebooks.create` does not check the caller's role and makes the caller the new notebook's owner. `notebooks.list` needs a membership row matching the identity (else `403`) and returns the active or readonly notebooks where that username's role is not `none`. `notebooks.get` needs a non-`none` membership; `update`/`delete` are owner-gated.
- **Columns of a table.** To add or change a column with `nodes.update`, send the full `fields` map, each column whole. Notes merges the map by column id: a column you leave out stays, and one sent as `null` is removed. A computer with an older Notes deletes the columns you leave out and answers `null` with 400. Rename a page, a table or a section: `nodes.update(nbId, id, { attributes: { name } })`. `nodes.update` cannot move a node: a `parentId` you send is ignored, and the answer is a success all the same. Page with `page`/`count` on `records.list` (count max 100). `records.listIterator` and `records.listAll` walk those pages for you (they advance `page` and size pages with `count`).
- **Sharing, comments and versions.** The steps to share are in workflow 5. Managing node collaborators needs admin permission. A collaborator who is not yet a member of that notebook is refused with `404 user_not_found`. Inviting users needs the notebook owner or an admin (anyone else gets `403 user_invite_no_access`), so a node admin without that notebook role asks one of them to invite the person first. `collaborators.add` on a page, database or other node answers `400 bad_request` (`This node type does not support collaborators.`). A `guest` added only to a channel still gets `403` there: add them to the section that holds the channel first. `comments.create` (top-level, anchored, or reply); `comments.update` / `comments.delete` / `comments.resolve` accept optional `expectedVersion` for optimistic concurrency (`comments.resolve` needs its 4th argument all the same: pass `{}` without a version). Re-anchoring a thread (`comments.setAnchor`) is off by default and answers `409` (`Comment re-anchor is disabled.`): leave the comment there. Deleting a comment deletes every reply under it, other people's too, so delete it and create it again on another block only when it has no replies or the person asks for it. `versions.restore` saves the document it replaces as a new version.
- **Upload a file (TUS).** The `fileId` is an input, not something the upload returns. First create the file node yourself: `nodes.create` with `type: 'file'` (without an `id`, the kit gives the node a file id, which ends in `18`, the only shape the upload routes accept; an `id` you pass yourself must be 22 lowercase hex chars + `'18'`), `parentId` (a node where you have editor rights), and `attributes: { subtype: 'image'|'video'|'audio'|'pdf'|'other', name, originalName, mimeType, extension: '' or '.ext', size, version: <22 lowercase hex chars> + '03', status: 0 }`. Only that node's creator can upload to it. Then run the TUS calls on that id. Send `Tus-Resumable: 1.0.0` on every one of them (POST, PATCH, HEAD and DELETE). Once the request reaches TUS validation, a missing or empty header is refused with `412`, and any other value with `400` (`file_upload_invalid_request` where a body is returned). On `…/files/{fileId}/tus`: create the upload with `POST` and an `Upload-Length` equal to the file node's `size` in bytes (a different or deferred length is refused with `400 file_size_mismatch`), send chunks with `PATCH` plus `Upload-Offset` and `Content-Type: application/offset+octet-stream`, check the resume offset with `HEAD`, or cancel with `DELETE`. Download with `files.download`. `files.upload(notebookId, data, { parentId, name })` does the whole sequence: it creates the file node with a valid `…18` id, sends the bytes over TUS and resolves once the file is ready. If it rejects after the node exists, `files.resumeUpload(notebookId, fileId, data)` continues from the offset the server holds (the id comes from the `onFileId` option or `err.fileId`), and `files.uploads.cancel(notebookId, fileId, { tusResumable: '1.0.0' })` abandons the upload (the options argument is required). A result with `alreadyUploaded: true` means the file was already recorded: the final response was lost, or another caller finished it. The helpers reject with `code` `NOTES_UPLOAD_LENGTH_MISMATCH`, `NOTES_UPLOAD_SIZE_MISMATCH`, `NOTES_UPLOAD_NOT_READY` or `NOTES_UPLOAD_NOT_A_FILE`; server refusals surface as `ApiError` with the notes code. `files.download` takes `(notebookId, fileId)`, notebook id first.
- **Use the real block `type` strings and the `attrs` key — the kit repairs what has one clear meaning and refuses the rest.** The valid block types are: `paragraph`, `heading1`/`heading2`/`heading3`, `blockquote`, `bulletList`, `listItem`, `orderedList`, `taskList`, `taskItem`, `codeBlock`, `horizontalRule`, `table`/`tableRow`/`tableHeader`/`tableCell`, `page`, `file`, `folder`, `tempFile`, `drawing`, `grid`, plus the editor-extension blocks `embed` and `database` (an embedded database view) and inline `mention`/`hardBreak`. There is NO `code`, `bullet_list_item`, or `quote` type, and block attributes live under `attrs` (NOT `props`); code language is `attrs.language`, a task's done-state is `attrs.checked`. `document.set` and `document.update` repair the unambiguous mistakes before validating: known type aliases (`code`, `quote`, `bullet_list_item`, `numbered_list_item`, `h1`, …) become the real type, with flat list items wrapped in a list, and `props` becomes `attrs` when the block has no `attrs`. The answer names what was changed in `repairs`, and in `unsure` a text, address or ticked task that was not found again: look at the result then. Anything without one clear meaning, such as an unknown type or a `parentId` that is not in the document, is refused with `400`: nothing is stored, and `problems` names each block and what to send instead. `document.append` checks the same way. An older Notes stored such a block with `200`, and it shows blank there. `client.notes.document.repair(nbId, nodeId, { dryRun: true })` looks at a stored page.
- **Container blocks hold NO direct text — their text lives in a CHILD `paragraph` block.** This holds for `listItem`, `taskItem`, `blockquote`, `tableCell` and `tableHeader`. `document.set`/`document.update` move text found directly on a container block with no children into a new child paragraph, and text on a container that already has children is repaired or refused like any other mistake: read `repairs` or `problems` in the answer. The nesting is in Example 0.
- **Prefer `document.append` for adding content; it does NOT create the node.** It creates a missing document, but answers `404` if the node is absent and `400` for node types that do not support documents (only `page`/`record` do). It rejects client-supplied `id`/`parentId`/`index` and reserved `attrs` keys (`id`,`parentId`,`index`,`type`,`__proto__`,`constructor`,`prototype`), accepts only `{type:'text'}` leaves (no inline `mention`/image), the `{text}` form does NOT split newlines (one literal block), and it caps at 100 blocks / 512 KiB per call. Appendable types: `paragraph`, `heading1-3`, `codeBlock`, `horizontalRule` (containers and `file` are rejected); `horizontalRule` only in the `blocks` form, since the `{text}` form takes `paragraph`, `heading1-3` and `codeBlock` only.
- **`document.set` has no block/byte cap** (only the Fastify 10 MB body limit) and requires the node to exist, creating the document if it has none; the 100-block / 512 KiB caps are append-only.
- **A page needs a parent and a `name`** (workflow 1). The parent is a section or another page you can edit. With no `parentId` the kit answers `400 parent_required`: add the parent rather than creating a notebook. A `403 forbidden` is a real permission refusal (your role on the parent does not allow the create). The label is `name`; there is no `title` attribute, and a page without `name` is refused with `400 validation_error`, its `details` naming `/attributes/name`.
- **`nodes.create` checks `attributes` against the type's schema and answers `400 validation_error` when they do not fit.** `details` lists each failing field as a JSON Pointer `path` (such as `/attributes/name` or `/attributes/fields`) with a `message`, the message names the same fields, and nothing is written. The check runs after the permission check, so a parent you cannot edit gives `403` whatever the attributes hold. An unknown type or a `parentId` that does not exist gives `400`; no `parentId` for a node that needs one gives `400 parent_required`. A section is root-only (a `parentId` gives `400 section_must_be_root`). When you create a section without `attributes.collaborators`, the server adds you as `admin`; a section collaborator map you send yourself must be a map of user ids to roles, or the create is a `400 validation_error` naming `/attributes/collaborators` (this shape is checked before the permission check), and it must name you as `admin`, or the create is a `403`.
- **`notebooks.create` always makes a new, separate notebook; it is not how you add a note.** It takes only `name` (plus optional `description`/`avatar`) and no parent: a notebook is top-level. Names are not unique, so a second call with the same name makes a second notebook. To repeat a create after a lost answer, send the same idempotency key again. Run `notebooks.list` first and reuse a notebook that has the name.
- Authentication re-anchors identity to the `notebookId` in the URL, so one bearer token reaches any notebook the username has joined.
- Cross-client convergence is **mutation-stream-driven** via the `mutations.sync` route + WS feed: each mutation type (`type: 'document.update'`, `type: 'node.create'`, etc.) is dispatched server-side to a SQL-backed lib function. The document PUT (full overwrite) is a last-writer-wins overwrite of the same store. The document PATCH re-applies its merge to the current document when a concurrent write lands first, so two PATCHes that send different blocks both survive; two that send the same block id are last-writer-wins for that block, and a document PUT racing a PATCH still overwrites whatever it omits.
- `notes.whoami` with `?username=&role=` (HTTP only: `notes.whoami()` takes no such options) does NOT create a per-user notebook: the first request for a username adds that user to the computer's single shared default notebook (`Hoody Notes`, seeded with starting content) with the role from that request (default `owner`), and notebook routes then use that stored role (role `none` is refused `403 notebook_no_access` on notebook-scoped routes, while `notes.whoami` itself still answers with role `none`). Query identity does not authenticate usernames, so a separate notebook alone does not keep content private from callers who can reach the kit. When that default notebook is readonly, a username it does not hold yet is not added: `notes.whoami` answers with role `none` and the default notebook's routes answer `403 notebook_no_access`; a username that is already a member keeps its stored role and can still read and export. The `username` and `role` query parameters are read by the identity hook on every route except `/health` and `/capabilities` but are not listed in the generated Reference; `ticket` is listed for the document export. The spec also declares all three as query security schemes (`notesIdentityUsername`, `notesIdentityRole`, `notesExportTicket`). Priority Bearer → `ticket` → `?username=&role=`. Only a notes Bearer token (base64url JSON with `userId`, `notebookId`, `username`, `role`) is read: one that decodes to a JSON object but is malformed returns `401` with no fallback, while a JWT, an opaque token or another scheme is ignored and resolution continues with `ticket` or the query identity. An export `ticket` is accepted only on the HTML document export (`GET …/document?output=html`); on any other route behind the hook, a non-empty `ticket` sent without a valid notes Bearer token is a `400`. **Without a notes Bearer token, requests default to username `user` (NOT to a previously seen `?username=alex` query)** — re-pass `?username=<name>` on every unauthenticated call, or attach a valid notes Bearer identity. Username lowercased `/^[a-zA-Z0-9_-]+$/` 1–32. `role` ∈ `owner|admin|collaborator|guest|none`; `none` → `notebook_no_access`.
- **`Readonly` notebook gates writes** — content reads still serve through; write routes (mutations, document.put/patch, record-create, etc.) are rejected with `403 notebook_readonly`. The TUS upload route refuses every method on a readonly notebook, the `HEAD` offset check included.
- `X-Idempotency-Key` replay returns saved response; same key+different payload → 409. Only some routes honour the header (see Prerequisites).
- `records.update` merges `fields`. Database access uses the shared node-access check: it starts from your collaboration on the notebook **root** node (or your notebook role when there is none), returns `403` if an ancestor is a private `section` or a `channel` whose `collaborators` map omits you, and then applies the deepest explicit collaboration on the database's ancestor chain, so a role granted lower in the tree overrides the root one. Notebook owners/admins skip the privacy checks and keep their root-level role (their explicit collaboration on the root section when they have one, otherwise their notebook role). A root collaboration alone is therefore NOT sufficient under such an ancestor, and a write refusal can come from a deeper collaboration. A guest gets no role from the notebook, so without a collaboration on the root section the check answers `403` before deeper collaborations count. An unknown `notebookId` is `404 notebook_not_found` from the notebook check, before the TUS route runs.
- `document.get` with `output: 'html'` needs a short-lived export `ticket` (3 uses, 2 minutes). `document.set` overwrites; `document.update` merges: top-level keys replace the stored ones, and `content.blocks` (a map by block id, or a list of blocks with distinct ids) merges by block id — a sent block replaces the stored block with that id, every other block is kept, and removing blocks takes a `document.set`. Any other `blocks` shape is a `400`.
- **`notebooks.export` downloads a ZIP of the whole notebook, or of one section, folder, page or database (`nodeId`), as Markdown (`format=md`, the default) or HTML (`format=html`).** Pages and records become documents, databases become CSV files, attachments are included unless `attachments=false`, and an `index.md` (or `index.html`) at the top lists what the archive holds and what it leaves out. Only what the caller can read is exported, and channels and messages never are. `dryRun=true` runs the scope checks and the planning limits and answers `204` with no body, or the error the download would get at planning; it does not render, so a later cut is still possible. A record, file, channel or message as `nodeId`, or a node inside a channel or message, is `400 export_unsupported_scope`; an export over a planning limit (items, sizes, nesting, planning time) is `422 export_too_large`; `nodeId` must be 24 lowercase hex characters (else `400 validation_error`); a second export of yours while one runs, or a third on the server, is `429 export_busy` with `Retry-After: 10`. The route takes no export `ticket`: without a Bearer token a non-empty one is a `400`. After the first byte a failure can only cut the connection, so a short read means an incomplete ZIP. An attachment with a browser-active extension (`html`, `htm`, `xhtml`, `shtml`, `svg`, `svgz`, `xml`, `xsl`, `xslt`, `js`, `mjs`, `mht`, `mhtml`, `hta`) is stored with `.txt` appended (`report.html` becomes `report.html.txt`, bytes unchanged), because opened from the unzipped folder it would run outside the export's CSP; rename it to open it as a page. In CSV list cells and relation/file labels, a display name longer than about 256 characters is cut and ends with an ellipsis; user display names in mentions and comment authors are capped the same way. A link to an attachment that the index lists as not included may not open. Names that match a sibling's (ignoring case) get ` (2)`, ` (3)`…, but when the numbered names are used up (case variants, long names cut to the same stem), the item is named `<name> ~<last 12 hex of its id>`, or the whole id if that is taken. `notebooks.exportStream(notebookId, { nodeId, format, attachments, dryRun })` returns the raw `Response` (body unread) so the archive can be piped to a file; give it `true`/`false` as booleans (the text `'false'` counts as true), while `notebooks.export` takes the texts `'true'`/`'false'`.
- **There is no search over page text; `records.search` covers database records only.** To find a page by a word, list the pages and read each one as markdown: `nodes.listAll(nbId, { type: 'page' })` (walks every batch; `nodes.list` returns one), then `document.get(nbId, id, { output: 'md' })`, whose `data` is the text. A page nobody has written yet answers an empty document, not an error.
- `records.search` matches `q` as a substring against the record name and each field's stored JSON (`{"type":…,"value":…}`), type and `value` key included. So `text` can match a text field whatever its value, and `type` or `value` matches any record with a field. Use `records.list` filters for an exact field match.
- Text filter operators in `records.list?filters=`: `is_equal_to` / `is_not_equal_to` / `contains` / `does_not_contain` / `starts_with` / `ends_with` / `is_empty` / `is_not_empty`. The bare `is` and `not_contains` are not supported operators; use `is_equal_to` and `does_not_contain`. A field filter that passes the schema but cannot be applied (an operator the field type does not support, an unknown field id, a value of an unsuitable type) is silently ignored; if no filters remain, the list comes back unfiltered. Malformed JSON, a non-array `filters` value and an entry that fails the filter schema return `400`.
- The generated `files.uploads.writeChunk` sends one TUS chunk, but its response envelope hides the `Upload-Offset` header the next chunk needs, so use `files.upload` / `files.resumeUpload`, which track the offset.
- `nodes.listRecent` (recently changed pages) is for every member of the notebook, who gets the pages they can open; `since` (a date with a time) leaves out older changes. An older Notes answers members who are not owners or admins with `403 forbidden` and ignores `since`.

## Common errors

- `400 validation_error` for request-schema failures, for `nodes.create` attributes that do not fit the node type, and for record field values that do not match the database definition (the only 400 that carries `details[]`); `400 bad_request` for checks inside a handler (no `details`); `400 file_not_found` for a TUS file id that is not a generated file id; `409` PK dupe or idempotency-key reused w/ different payload.
- `403 notebook_no_access`/`notebook_readonly`/`forbidden` (a database write needs a node role that allows it: notebook owners and admins get a node role from their notebook role unless they have an explicit collaboration on the root section, and notebook collaborators get an editor role, without any explicit collaboration; guests need an explicit collaboration on the root section, which deeper collaborations then refine).
- `404 not_found` — node/comment/version missing, or it does not belong to the `notebookId` given in the path. File routes use their own codes: `files.download` answers `400 file_not_found` for a missing file node or one outside the notebook, `400 file_not_ready` / `400 file_upload_not_found` for an upload that has not finished, and `404 file_not_found` when the stored bytes are missing; the TUS route answers `404 file_not_found` for a missing file node. `500 unknown` — an operation failed or an unexpected error occurred.

## Related namespaces

`files`, `sqlite`, `notifications`, `api`, `exec`

## Examples

Set `P`, `C`, `N` (project id, computer id, server name) from `computers.get` (`client.api.computers.get(computerId)`) first. Except for the HTML export requests, which use an export ticket and run as the ticket creator's identity, the examples send no `?username=`, Bearer token or ticket, so every call runs as the default username `user`; the notes methods take no `username` or `role` option, so without a token they run as `user`; to run them as a Notes bearer token's user, set that token as the computer client's `kitAuth` (`{ type: 'token', value: '<token>' }`), since a per-call `Authorization` header is refused with a `TypeError`; and to pick a user by name, send the HTTP requests with the same `?username=<name>` on every request.

### 0. Block model cheat-sheet — types, the `attrs` key, and container nesting

**Read this before hand-building any `document.set` body.** A document is
`{ "content": { "type": "rich_text", "blocks": { "<blockId>": <block> } } }`. Each
block is `{ id, type, parentId, index, content?, attrs? }`:

- `type` is one of the block types listed above. There is **no** `code`,
  `bullet_list_item`, `quote`, or `numbered_list_item`. Block attributes live under
  `attrs` (**never** `props`).
- **Leaf blocks** carry text directly in `content`: `paragraph`, `heading1`,
  `heading2`, `heading3`, `codeBlock` (language in `attrs.language`). `horizontalRule`
  is a leaf with no text/content.
- **Container blocks carry NO direct text** — each holds a child `paragraph`:
  `bulletList`/`orderedList` → `listItem` → `paragraph`; `taskList` → `taskItem`
  (`attrs.checked`) → `paragraph`; `blockquote` → `paragraph`; `table` → `tableRow` →
  `tableHeader`/`tableCell` → `paragraph`. The child's `parentId` is the container block's id.
- `index` is a fractional-index key per sibling group (server uses
  fractional indexing), and keys compare as plain strings. For a brand-new document,
  `a0` to `a9` sort in order; do not continue with `a10`, which sorts between `a1` and
  `a2`. For more blocks, or to INSERT between two existing blocks, make the keys with a
  fractional-indexing library, or prefer append, which assigns keys for you.
- Inline `content` leaves are `{ "type":"text", "text":"…", "marks":[…] }` (`marks` is optional). Marks:
  `bold`, `italic`, `strike`, `underline`, `code` (no attrs); `link`
  (`attrs:{href,target,rel}`); `color` (`attrs:{color}`); `highlight`
  (`attrs:{highlight}`). Do not write `comment` marks: the editor treats them as legacy
  and strips them from an editable document; anchor a comment with `comments.create`
  instead. `mention` is an inline NODE
  (`{type:'mention',attrs:{id,target}}`), not a mark; `hardBreak`
  (`{type:'hardBreak'}`) forces a line break inside a paragraph.

Leaf blocks (text/code carry `content` directly):

```json
{ "h":  {"id":"h","type":"heading1","parentId":"PAGE","index":"a0","content":[{"type":"text","text":"Runbook"}]},
  "p":  {"id":"p","type":"paragraph","parentId":"PAGE","index":"a1","content":[{"type":"text","text":"Intro with ","marks":[]},{"type":"text","text":"bold","marks":[{"type":"bold"}]}]},
  "c":  {"id":"c","type":"codeBlock","parentId":"PAGE","index":"a2","attrs":{"language":"bash"},"content":[{"type":"text","text":"./deploy.sh prod"}]},
  "hr": {"id":"hr","type":"horizontalRule","parentId":"PAGE","index":"a3"} }
```

Bulleted list — `bulletList → listItem → paragraph` (use `orderedList` for numbered):

```json
{ "bl":  {"id":"bl","type":"bulletList","parentId":"PAGE","index":"a0"},
  "li1": {"id":"li1","type":"listItem","parentId":"bl","index":"a0"},
  "li1p":{"id":"li1p","type":"paragraph","parentId":"li1","index":"a0","content":[{"type":"text","text":"First item"}]},
  "li2": {"id":"li2","type":"listItem","parentId":"bl","index":"a1"},
  "li2p":{"id":"li2p","type":"paragraph","parentId":"li2","index":"a0","content":[{"type":"text","text":"Second item"}]} }
```

Task list (`attrs.checked` on the item) and blockquote:

```json
{ "tl":  {"id":"tl","type":"taskList","parentId":"PAGE","index":"a0"},
  "ti1": {"id":"ti1","type":"taskItem","parentId":"tl","index":"a0","attrs":{"checked":false}},
  "ti1p":{"id":"ti1p","type":"paragraph","parentId":"ti1","index":"a0","content":[{"type":"text","text":"Open task"}]},
  "bq":  {"id":"bq","type":"blockquote","parentId":"PAGE","index":"a1"},
  "bqp": {"id":"bqp","type":"paragraph","parentId":"bq","index":"a0","content":[{"type":"text","text":"Quoted line"}]} }
```

Table — `table → tableRow → tableHeader/tableCell → paragraph`:

```json
{ "tbl": {"id":"tbl","type":"table","parentId":"PAGE","index":"a0"},
  "r1":  {"id":"r1","type":"tableRow","parentId":"tbl","index":"a0"},
  "h1":  {"id":"h1","type":"tableHeader","parentId":"r1","index":"a0"},
  "h1p": {"id":"h1p","type":"paragraph","parentId":"h1","index":"a0","content":[{"type":"text","text":"Col A"}]},
  "r2":  {"id":"r2","type":"tableRow","parentId":"tbl","index":"a1"},
  "c1":  {"id":"c1","type":"tableCell","parentId":"r2","index":"a0"},
  "c1p": {"id":"c1p","type":"paragraph","parentId":"c1","index":"a0","content":[{"type":"text","text":"Val 1"}]} }
```

### 1. Start a new notebook with a page and its first content (recommended)

**Goal:** stand up a fresh notebook from scratch, attach a page under the auto-created Home section, give it a one-block document.

**Step 1 — check identity & create notebook.** `notes.whoami` returns the caller (`user` here) and the shared default notebook. Then `notebooks.create` makes a separate, named notebook owned by that user. To write into the default notebook instead, skip `notebooks.create` and use the `notebookId` that `notes.whoami` returns.

```typescript
// client.notes.whoami() needs no arguments. Without a Bearer identity, SDK calls send no ?username=,
// so they resolve as the default username "user" (as do the HTTP and CLI forms here).
const me = await client.notes.whoami();
const nb = await client.notes.notebooks.create({ name: 'team-wiki', description: 'engineering docs' });
const nbId = nb.data!.id;
```

**Step 2 — find the auto-created Home section and add a page under it.** Every fresh notebook ships with a `section` named `Home`; `nodes.create` with `type:"page"` needs that section as `parentId`. Filter on the type too: the Home splash page is also named `Home`. If no Home section is found (renamed, deleted or not visible to you), pick any section you can edit, or create one, as the parent. POST returns `201` (NOT 200 — generic retry helpers that only accept 200 will treat success as failure).

```typescript
const list = await client.notes.nodes.list(nbId, { type: 'section', limit: 100 });
const sec = (list.data!.nodes as any[]).find(n => n.type === 'section' && n.name === 'Home')!.id as string;   // the node union has no common `name`; cast to read it
const page = await client.notes.nodes.create(nbId, {
  type: 'page',
  parentId: sec,
  attributes: { name: 'Runbook' },
});
const pageId = page.data!.id as string;
```

**Step 3 — append the first content (recommended).** `document.append` takes one text
(`type` defaults to `paragraph`) or a batch of flat blocks; the types and limits are in Quirks.
`X-Idempotency-Key` makes retries safe; within a notebook and user a key identifies one request, so reusing it with another page or another body answers `409`: use a fresh key for each distinct append and reuse it only to retry that same request.

```typescript
// One block from plain text. The idempotency key is passed via options.idempotencyKey
// (document.append exposes the X-Idempotency-Key header as an option).
await client.notes.document.append(
  nbId, pageId,
  { type: 'heading1', text: 'Runbook' },
  { idempotencyKey: `runbook-${pageId}-1` },
);
// A batch of flat blocks:
await client.notes.document.append(nbId, pageId, {
  blocks: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Run the deploy script:' }] },
    { type: 'codeBlock', attrs: { language: 'bash' },
      content: [{ type: 'text', text: './deploy.sh prod' }] },
  ],
});
```

### 2. Build a structured document with `document.set` — leaf blocks + a bulleted list

**Goal:** lay out a page with a header, prose, a fenced code block, and a 2-item
bulleted list, in one full-document write. Use PUT (not append) when you need
container blocks or precise ordering. Warning: `document.set` OVERWRITES the whole document
and keeps no copy: on a page that already has content, save a version first (workflow 2).
Use the block types and nesting of Example 0: a type that the kit cannot map is refused
with `400`, and `problems` says what to send instead.

```typescript
import { randomBytes } from 'crypto';
const mk = () => randomBytes(12).toString('hex');
const b1 = mk(), b2 = mk(), b3 = mk(), bl = mk();
const li1 = mk(), li1p = mk(), li2 = mk(), li2p = mk();
await client.notes.document.set(nbId, pageId, {
  content: { type: 'rich_text', blocks: {
    [b1]: { id: b1, parentId: pageId, index: 'a0', type: 'heading1',
            content: [{ type: 'text', text: 'Deploy Steps' }] },
    [b2]: { id: b2, parentId: pageId, index: 'a1', type: 'paragraph',
            content: [{ type: 'text', text: 'Run the script below, then verify.' }] },
    [b3]: { id: b3, parentId: pageId, index: 'a2', type: 'codeBlock',
            attrs: { language: 'bash' },
            content: [{ type: 'text', text: './deploy.sh prod' }] },
    // bulleted list: bulletList -> listItem -> paragraph (text lives in the paragraph)
    [bl]:   { id: bl,   parentId: pageId, index: 'a3', type: 'bulletList' },
    [li1]:  { id: li1,  parentId: bl,  index: 'a0', type: 'listItem' },
    [li1p]: { id: li1p, parentId: li1, index: 'a0', type: 'paragraph',
              content: [{ type: 'text', text: 'Smoke-test /healthz' }] },
    [li2]:  { id: li2,  parentId: bl,  index: 'a1', type: 'listItem' },
    [li2p]: { id: li2p, parentId: li2, index: 'a0', type: 'paragraph',
              content: [{ type: 'text', text: 'Tag the release' }] },
  }},
});
```

### 3. Update one block's content + reorder by changing `index`

**Goal:** rewrite a paragraph and move it to the top of the page. `document.set` OVERWRITES the whole page and keeps no copy: on a page of the person save a version first (workflow 2). So read the current doc, change the target block, and write the full map back.

**Step 1 — read current blocks.**

```typescript
const doc = await client.notes.document.get(nbId, pageId);
const blocks = (doc.data!.content as any).blocks;
```

**Step 2 — mutate locally + PUT back.** Select the target block by its id (`B2` / `b2` from example 2) and leave every other block as it is; matching on `type` would also rewrite the paragraphs inside the list items. `index` orders a block among the children of the same parent only, by plain code-unit string comparison. The editor treats it as a fractional index, so give the block a key that sorts before its first sibling and is still a valid key: before `a0` that is `Zz`. An invalid or missing key is not stored as sent: the kit gives the block a place, or a new key to all siblings, and says so in `repairs`. Leave `index` out to put a block at the end, and read the document back before you use its `index` values again.

```typescript
blocks[b2].index = 'Zz';   // sorts before the first sibling, a0
blocks[b2].content = [{ type: 'text', text: 'Updated intro paragraph (now first).' }];
await client.notes.document.set(nbId, pageId, { content: { type: 'rich_text', blocks } });
```

### 4. Delete a block + verify ordering survives

**Goal:** drop a single block from the doc. Again the whole page is overwritten and no copy kept, so on a page of the person save a version first (workflow 2). `delete blocks[b3]` locally, PUT remaining map back, then GET to verify the survivors keep their `index` order.

```typescript
delete blocks[b3];
await client.notes.document.set(nbId, pageId, { content: { type: 'rich_text', blocks } });
const after = await client.notes.document.get(nbId, pageId);
// Order siblings (here: the page's top-level blocks) by plain string comparison,
// as the editor does; localeCompare orders `Zz` and `a0` the other way round.
const order = (Object.values((after.data!.content as any).blocks) as any[])
  .filter((b) => b.parentId === pageId)
  .sort((a, b) => (a.index < b.index ? -1 : a.index > b.index ? 1 : 0))
  .map((b) => b.type);
```

### 5. Create a database (Tasks) with typed columns + add records

**Goal:** make a database node with `text`, `number`, `boolean` fields, then create a few records. Warning: `nodes.create` for `type:"database"` requires an `attributes.fields` map (`{}` is valid while the database has no columns yet). Without the map the kit answers `400 validation_error`, its `details` naming `/attributes/fields`; a permission failure is a `403`. Each field needs `id` (matching `^[a-zA-Z0-9_-]+$`), `type`, `name`, `index`.

```typescript
const db = await client.notes.nodes.create(nbId, {
  type: 'database', parentId: sec,
  attributes: {
    name: 'Tasks',
    fields: {
      f_status:   { id: 'f_status',   type: 'text',    name: 'Status',   index: 'a0' },
      f_priority: { id: 'f_priority', type: 'number',  name: 'Priority', index: 'a1' },
      f_done:     { id: 'f_done',     type: 'boolean', name: 'Done',     index: 'a2' },
    },
  },
});
const dbId = db.data!.id as string;
for (let i = 1; i <= 3; i++) {
  await client.notes.records.create(nbId, dbId, {
    name: `Task ${i}`,
    fields: {
      f_status:   { type: 'text',    value: 'todo' },
      f_priority: { type: 'number',  value: i },
      f_done:     { type: 'boolean', value: false },
    },
  });
}
```

### 6. Query records — filter + sort

**Goal:** find records with `priority > 1` sorted descending. Both `filters` and `sorts` are JSON-encoded query strings. Warning: `filters` MUST be a **JSON array** (not an object) of filter entries: a field filter `{ id, type:"field", fieldId, operator, value }`, or a group `{ id, type:"group", operator:"and"|"or", filters:[…field filters] }`; sending an object returns `400 "filters" query parameter must be a JSON array.` Operators are field-type-specific: numbers use `is_equal_to`/`is_not_equal_to`/`is_greater_than`/`is_less_than`/`is_greater_than_or_equal_to`/`is_less_than_or_equal_to`, text uses `is_equal_to`/`is_not_equal_to`/`contains`/`does_not_contain`/`starts_with`/`ends_with`/`is_empty`/`is_not_empty`, booleans use `is_true`/`is_false`, `select` and `multi_select` use `is_in`/`is_not_in` (each with a list of strings as `value`), dates use `is_equal_to`/`is_not_equal_to`/`is_after`/`is_before`/`is_on_or_after`/`is_on_or_before`. Sort entries are `{ id, fieldId, direction:"asc"|"desc" }` (also array). A schema-valid field filter that cannot be applied is ignored, so check that the result is actually filtered.

```typescript
const r = await client.notes.records.list(nbId, dbId, {
  filters: JSON.stringify([
    { id: 'f1', type: 'field', fieldId: 'f_priority', operator: 'is_greater_than', value: 1 },
  ]),
  sorts: JSON.stringify([
    { id: 's1', fieldId: 'f_priority', direction: 'desc' },
  ]),
  count: 50,
});
```

A simpler full-text alternative is `client.notes.records.search(nbId, dbId, { q: 'Task' })` — no array shape, just a query string; matches the record `name` and each field's stored JSON, including type names and keys.

### 7. Update a record by id — partial-merge fields

**Goal:** mark Task 1 as done. `records.update` PATCH MERGES `fields` (sending only `f_status` + `f_done` left `f_priority` untouched). Each field value must be the typed wrapper `{ type: <type>, value: <v> }` with a `type` the column accepts: `text`, `select`, `date`, `phone` and `url` columns take `text` or `string`, `number` takes `number`, `boolean` takes `boolean`, and `multi_select`, `collaborator`, `file` and `relation` take `string_array`. Computed columns (`created_at`, `created_by`, `updated_at`, `updated_by`, `rollup`) cannot be set.

```typescript
const list = await client.notes.records.list(nbId, dbId, { count: 50 });
const hits = (list.data as any).records.filter((r: any) => r.name === 'Task 1');
if (hits.length !== 1) throw new Error('not exactly one record has that name');   // names are not unique
await client.notes.records.update(nbId, dbId, hits[0].id, {
  fields: {
    f_status: { type: 'text',    value: 'done' },
    f_done:   { type: 'boolean', value: true },
  },
});
```

### 8. Bulk import records from a CSV

**Goal:** load a list of imports into the Tasks database in a loop. There is no single-call bulk-create endpoint; loop `records.create` per row. The loops below split each line on commas, so they handle simple rows only, with no quoted values and no commas or newlines inside a value; for a real CSV file, use a CSV parser and check that each priority is a number. Warning: Records DO NOT auto-deduplicate by `name` — re-running the same import doubles your data. If you need idempotency over HTTP/raw fetch, set the request header `X-Idempotency-Key` to a deterministic per-row key that includes the database id and the row number (a key made from the name alone collides across databases and between rows with the same name; replay returns the saved response; same key + different payload returns `409`). From the SDK, pass it as `records.create`'s fourth argument: `{ idempotencyKey: key }`.

```typescript
import { createHash } from 'crypto';
// The rows to import: a header line, then name,priority,status per task
// (or read your own file with fs.readFileSync).
const csv = `name,priority,status
Migrate DB,2,todo
Update docs,3,todo
Wire CI,1,in-progress`;
const rows = csv.trim().split('\n').slice(1);
for (const [i, row] of rows.entries()) {
  const [name, pri, stat] = row.split(',');
  if (name === undefined || pri === undefined || stat === undefined) {
    throw new Error(`Expected name,priority,status: ${row}`);
  }
  const key = createHash('sha256').update(`import-2026-05-07:${dbId}:${i}:${name}`).digest('hex');
  // A rerun replays the saved response for the same key instead of adding a duplicate.
  await client.notes.records.create(nbId, dbId, {
    name,
    fields: {
      f_priority: { type: 'number',  value: Number(pri) },
      f_status:   { type: 'text',    value: stat },
      f_done:     { type: 'boolean', value: false },
    },
  }, { idempotencyKey: key });
}
```

### 9. Export a page to HTML — short-lived ticket flow

**Goal:** publish a static HTML snapshot of a page. `document.get` with `output: 'html'` requires a short-lived export `ticket` (markdown via `output: 'md'` does NOT — it returns text directly with no ticket). Each ticket allows 3 uses and expires after 2 minutes. Anyone with the kit URL and the ticket can download until the uses are spent or it expires, as long as the person who created it still has access to the page.

**Step 1 — create a ticket.**

```typescript
const t = await client.notes.document.createExportTicket(nbId, pageId, {
  output: 'html', themeMode: 'light', includeComments: 'appendix',
});
const ticket = t.data!.ticket;
```

**Step 2 — fetch the HTML.** Same kit URL; pass `ticket=` in the query. The server reads the ticket only from the query (no header carries it), so it is a download credential in plain sight until it is spent or expires: fetch at once, and keep that URL out of logs and anything you share (in a shell that exports every assignment, `set -a`, run `set +a` before Step 1).

```typescript
const html = await client.notes.document.get(nbId, pageId, { output: 'html', ticket });
// Markdown needs no ticket; `data` is the page as markdown text, not a document object.
const md = await client.notes.document.get(nbId, pageId, { output: 'md' });
console.log(md.data);
```

### 10. Tear down — delete the database, then the section (cascade), then the notebook

**Goal:** clean up everything you created. The section and notebook steps are only for the separate notebook Example 1 created. If you wrote into the default notebook from `notes.whoami` (Example 1's alternative) or any other notebook you did not create here, delete only the records, the database and the page these examples created, and stop: deleting that notebook's `Home` section or the notebook itself removes content that was there before, including the shared default notebook's starter pages. Order matters: deleting a `section` cascades to every descendant page/database/record under it; other sections and their descendants remain. Then `notebooks.delete` removes the notebook itself.

`notebooks.delete` returns `200` once the notebook's `status` is `Inactive`; the caller must be `owner`. After the 200 the notebook no longer appears in `notebooks.list` (the list leaves out `Inactive` notebooks), and its contents (pages, documents, comments, uploaded files, members) are removed in the background; re-list via `notebooks.list` to confirm.

```typescript
const recs = await client.notes.records.list(nbId, dbId, { count: 100 });
for (const r of recs.data!.records) {
  await client.notes.records.delete(nbId, dbId, r.id as string);
}
await client.notes.nodes.delete(nbId, dbId);
```

Then, in the default notebook or any notebook you did not create here, delete the page and stop:

```typescript
await client.notes.nodes.delete(nbId, pageId);
```

Or, only in the separate notebook Example 1 created, delete the section and the notebook:

```typescript
const who = await client.notes.whoami();      // never your default notebook
if (who.data!.notebookId === nbId) throw new Error('nbId is your default notebook: delete only what you created');
await client.notes.nodes.delete(nbId, sec);   // a failure throws, so the notebook delete never runs
await client.notes.notebooks.delete(nbId);     // no fallback: if it fails, stop and report it
```

## Reference

**Accessor:** `client.notes`  |  **Import:** `import * as notes from 'hoody-sdk/notes'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays. A `wsOptions` argument (WebSocket methods only) accepts just `reconnect`, `connectTimeoutMs` and `transport`; the other transport options (`timeoutMs`, `signal`, …) stay in the request options the signature shows, never in `wsOptions`.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.notes.avatars.upload()` returns `Promise<NotesAvatarsUploadResponse>`. `Item<R>` in a pagination helper's Returns is shorthand on this page, not an exported type: the element type of the item array the helper reads from response `R`, at the path the same line names. A pagination helper whose Returns says `by page`, `by offset` or `by cursor` reads on from the page, offset or cursor you pass (without one: the first page, offset 0, or where `x` starts with no cursor), while `x` itself fetches one page. `xAll` collects every item; `xIterator` yields the same items one per step and fetches the next page on demand. A pagination helper written `xAll(/* the arguments of x */)` takes exactly the arguments of `x`, described under `x`.

**Services** (the ones the notes and examples above call most come first):

- `client.notes`: whoami
- `client.notes.document`: append, createExportTicket, exportBlock, get, repair, set, update
- `client.notes.nodes`: create, delete, get, getTree, list, listAll, listChildren, listChildrenAll, listChildrenIterator, listIterator, listLinks, listLinksAll, listLinksIterator, listRecent, markOpened, markSeen, move, resolve, search, searchAll, searchIterator, update
- `client.notes.records`: create, delete, get, list, listAll, listIterator, search, update
- `client.notes.notebooks`: create, delete, export, get, list, update, exportStream
- `client.notes.versions`: create, delete, get, list, listAll, listIterator, restore
- `client.notes.files`: download, list, listAll, listIterator, classify, upload, resumeUpload
- `client.notes.collaborators`: add, list, remove, setRole
- `client.notes.members`: invite, setRole
- `client.notes.trash`: delete, empty, list, listAll, listIterator, restore
- `client.notes.avatars`: download, upload
- `client.notes.changes`: stream
- `client.notes.comments`: create, delete, list, listAll, listAnchors, listAnchorsAll, listAnchorsIterator, listIterator, resolve, setAnchor, update
- `client.notes.files.uploads`: cancel, create, getOffset, writeChunk
- `client.notes.kit`: getCapabilities, getHealth
- `client.notes.mutations`: sync
- `client.notes.reactions`: add, list, remove
- `client.notes.sockets`: connect, create
- `client.notes.views`: close, get, list, report, show, stream

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the "Shared parameters" table of the method's service section: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

### `client.notes` (1) — Hoody Notes — notebooks, nodes, documents, comments, versions, and databases

#### `whoami` — Get current identity

```typescript
client.notes.whoami()
```

**HTTP:** `GET /api/v1/notes/me`
**CLI:** `hoody notes whoami`

---

### `client.notes.document` (7) — Document content of a node

**Shared parameters of `client.notes.document`:**

| Parameter | In | Description |
|---|---|---|
| `ifMatch` | header `If-Match` | Optional precondition (RFC 9110): write only if the document is still at one of these ETags, as returned in the `ETag` header of a document read or write (a quoted tag, or a comma-separated list of them), or `*` for "the document exists". Otherwise the write is refused with 412 `version_conflict` and nothing changes: read the document again and retry. Without it the write is unconditional: it merges into, or replaces, whatever is stored (last writer wins). An append that repeats an `X-Idempotency-Key` it already completed is answered from the stored response without checking `If-Match` again. |

#### `append` — Append blocks to a document

```typescript
client.notes.document.append(notebookId: string, nodeId: string, data: NotesDocumentAppendRequest, options?: { ifMatch?: string; idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key (max 256 chars). Reusing the same key with an identical request body and node replays the original response; reusing it with a different body or node returns 409. Stored responses are kept for 7 days. |

**Body:** `{ text*: string, type: "paragraph" | "heading1" | "heading2" | "heading3" | "codeBlock"="paragraph", attrs: object|null } | { blocks*: object[] }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/append`
**CLI:** `hoody notes document append --notebook-id <notebook-id> --node-id <node-id> --text <text>` (or `--blocks <blocks>` instead of `--text`: one of them is required)

---

#### `createExportTicket` — Create secure HTML export ticket

```typescript
client.notes.document.createExportTicket(notebookId: string, nodeId: string, data: NotesDocumentCreateExportTicketRequest)
```

**Body:** `{ output: "html"="html", includeComments: "none" | "appendix"="none", includeBackground: bool=true, themeMode: "light" | "dark"="dark", themeId: string|null, themeVariables: { [key: string]: string }, fileName: string }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/export-ticket`
**CLI:** `hoody notes document exporttickets create --notebook-id <notebook-id> --node-id <node-id>`

---

#### `exportBlock` — Export drawing block as SVG

```typescript
client.notes.document.exportBlock(notebookId: string, nodeId: string, blockId: string, options?: { bg?: string; scale?: number })
```

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/blocks/{blockId}/svg`
**CLI:** `hoody notes document blocks export --notebook-id <notebook-id> --node-id <node-id> --block-id <block-id>`

---

#### `get` — Read a notebook node's document. `output: 'md'` or `'html'` answers the rendered text; otherwise the document object.

```typescript
client.notes.document.get(notebookId: string, nodeId: string, options: { blockIds?: string; lines?: string; includeComments?: "none" | "appendix"; ticket?: string; ifNoneMatch?: string; output: "md" | "html" })  // → Promise<ApiResponse<string> & { etag?: string }>
client.notes.document.get(notebookId: string, nodeId: string, options?: { blockIds?: string; lines?: string; output?: "json" | "md" | "html"; includeComments?: "none" | "appendix"; ticket?: string; ifNoneMatch?: string })  // → Promise<NotesDocumentGetResponse & { etag?: string }>
```

| Parameter | In | Description |
|---|---|---|
| `output` | query | Required: form 1: Yes; form 2: No. |
| `ifNoneMatch` | header `If-None-Match` | Optional (RFC 9110): ETags of copies the caller already holds, or `*`. When the document is still at one of them the JSON output answers 304 with no body. Ignored by the Markdown and HTML outputs. |

**Returns:** see each form above  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document`
**CLI:** `hoody notes document get --notebook-id <notebook-id> --node-id <node-id>`

---

#### `repair` — Repair a stored document

```typescript
client.notes.document.repair(notebookId: string, nodeId: string, data?: NotesDocumentRepairRequest, options?: { ifMatch?: string })
```

**Body:** `{ dryRun: bool }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document/repair`

---

#### `set` — Create or replace document

```typescript
client.notes.document.set(notebookId: string, nodeId: string, data: NotesDocumentSetRequest, options?: { ifMatch?: string })
```

**Body:** `{ content*: { [key: string]: any } }`

**HTTP:** `PUT /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document`
**CLI:** `hoody notes document set --notebook-id <notebook-id> --node-id <node-id> --content <content>`

---

#### `update` — Merge document content

```typescript
client.notes.document.update(notebookId: string, nodeId: string, data: NotesDocumentUpdateRequest, options?: { ifMatch?: string })
```

**Body:** `{ content*: { [key: string]: any } }`

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/document`
**CLI:** `hoody notes document update --notebook-id <notebook-id> --node-id <node-id> --content <content>`

---

### `client.notes.nodes` (22) — Nodes: pages, folders and databases

#### `create` — Create a node

```typescript
client.notes.nodes.create(notebookId: string, data: NotesNodesCreateRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key (max 256 chars), such as a random UUID per node. Reusing the same key with an identical request body replays the original response instead of creating a second node; reusing it with a different body returns 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Body:** `{ id: string, type*: string, parentId: string, attributes*: { [key: string]: any } }`

- `attributes` — … Attributes that do not fit the type answer `400` with code `validation_error`, and `details` names each field.

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes`
**CLI:** `hoody notes nodes create --notebook-id <notebook-id> --type <type> --attributes <attributes> --parent-id <parent-id>`

---

#### `delete` — Delete a node

```typescript
client.notes.nodes.delete(notebookId: string, nodeId: string)
```

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}`
**CLI:** `hoody notes nodes delete --notebook-id <notebook-id> --node-id <node-id>`

---

#### `get` — Get a node

```typescript
client.notes.nodes.get(notebookId: string, nodeId: string)
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}`
**CLI:** `hoody notes nodes get --notebook-id <notebook-id> --node-id <node-id>`

---

#### `getTree` — List the tree of a notebook

```typescript
client.notes.nodes.getTree(notebookId: string, options?: { depth?: number; parentId?: string; limit?: number })
```

| Parameter | In | Description |
|---|---|---|
| `parentId` | query | List what is under this node instead of the whole notebook. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/tree`

---

#### `list` — List nodes

```typescript
client.notes.nodes.list(notebookId: string, options?: { type?: string; parentId?: string; rootId?: string; limit?: number; offset?: number })
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes`
**CLI:** `hoody notes nodes list --notebook-id <notebook-id>`

---

#### `listAll` — List nodes (collect all pages)

```typescript
client.notes.nodes.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<NotesNodesListResponse>[]>` — every item of `data.nodes`, by offset.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes`
**CLI:** `hoody notes nodes list --notebook-id <notebook-id>`

---

#### `listChildren` — List child nodes

```typescript
client.notes.nodes.listChildren(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number })
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children`
**CLI:** `hoody notes nodes children list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listChildrenAll` — List child nodes (collect all pages)

```typescript
client.notes.nodes.listChildrenAll(/* the arguments of listChildren */)
```

**Returns:** `Promise<Item<NotesNodesListChildrenResponse>[]>` — every item of `data.nodes`, by offset. Each item is `{ [key: string]: any }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children`
**CLI:** `hoody notes nodes children list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listChildrenIterator` — List child nodes (async iterator)

```typescript
client.notes.nodes.listChildrenIterator(/* the arguments of listChildren */)
```

**Returns:** `AsyncGenerator<Item<NotesNodesListChildrenResponse>, void, unknown>` — one item of `data.nodes` per step, by offset. Each item is `{ [key: string]: any }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/children`
**CLI:** `hoody notes nodes children list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listIterator` — List nodes (async iterator)

```typescript
client.notes.nodes.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<NotesNodesListResponse>, void, unknown>` — one item of `data.nodes` per step, by offset.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes`
**CLI:** `hoody notes nodes list --notebook-id <notebook-id>`

---

#### `listLinks` — List the links of a page

```typescript
client.notes.nodes.listLinks(notebookId: string, nodeId: string, options?: { direction?: "in" | "out"; limit?: number; cursor?: string })
```

| Parameter | In | Description |
|---|---|---|
| `direction` | query | `in`: who links here. `out`: what this page links to. |
| `cursor` | query | The `nextCursor` of the previous answer. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links`

---

#### `listLinksAll` — List the links of a page (collect all pages)

```typescript
client.notes.nodes.listLinksAll(/* the arguments of listLinks */)
```

**Returns:** `Promise<Item<NotesNodesListLinksResponse>[]>` — every item of `data.items`, by cursor.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links`

---

#### `listLinksIterator` — List the links of a page (async iterator)

```typescript
client.notes.nodes.listLinksIterator(/* the arguments of listLinks */)
```

**Returns:** `AsyncGenerator<Item<NotesNodesListLinksResponse>, void, unknown>` — one item of `data.items` per step, by cursor.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/links`

---

#### `listRecent` — List recently changed pages

```typescript
client.notes.nodes.listRecent(notebookId: string, options?: { limit?: number; since?: string })
```

| Parameter | In | Description |
|---|---|---|
| `since` | query | Only pages whose `changedAt` is this time or later, for example `2026-12-27T09:00:00Z`. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/recent`

---

#### `markOpened` — Mark node as opened

```typescript
client.notes.nodes.markOpened(notebookId: string, nodeId: string, data: NotesNodesMarkOpenedRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without recording the open again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Body:** `{ openedAt: string }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/interactions/opened`
**CLI:** `hoody notes nodes markopened --notebook-id <notebook-id> --node-id <node-id>`

---

#### `markSeen` — Mark node as seen

```typescript
client.notes.nodes.markSeen(notebookId: string, nodeId: string, data: NotesNodesMarkSeenRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without recording the view again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Body:** `{ seenAt: string }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/interactions/seen`
**CLI:** `hoody notes nodes markseen --notebook-id <notebook-id> --node-id <node-id>`

---

#### `move` — Move a node

```typescript
client.notes.nodes.move(notebookId: string, nodeId: string, data: NotesNodesMoveRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without moving the node again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Body:** `{ parentId*: string, before: string, after: string, fromParentId: string, dryRun: bool }`

- `fromParentId` — Move it only if it is still in this place; otherwise the answer is `409` with code `node_moved`.

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/move`

---

#### `resolve` — Resolve page by alias

```typescript
client.notes.nodes.resolve(notebookId: string, alias: string)
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/alias/{alias}`
**CLI:** `hoody notes nodes resolve --notebook-id <notebook-id> --alias <alias>`

---

#### `search` — Search a notebook

```typescript
client.notes.nodes.search(notebookId: string, options: { q: string; type?: "page" | "record" | "comment" | "database" | "folder" | "file" | "channel" | "section"; limit?: number; cursor?: string })
```

| Parameter | In | Description |
|---|---|---|
| `q` | query | What to look for. |
| `type` | query | Only hits of this type. |
| `cursor` | query | The `nextCursor` of the previous answer, with the same `q` and `type`. It is good until the server restarts; then the answer is `400 cursor_expired`: start the search again without it. The same goes for one longer than 8,000 characters. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/search`

---

#### `searchAll` — Search a notebook (collect all pages)

```typescript
client.notes.nodes.searchAll(/* the arguments of search */)
```

**Returns:** `Promise<Item<NotesNodesSearchResponse>[]>` — every item of `data.items`, by cursor.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/search`

---

#### `searchIterator` — Search a notebook (async iterator)

```typescript
client.notes.nodes.searchIterator(/* the arguments of search */)
```

**Returns:** `AsyncGenerator<Item<NotesNodesSearchResponse>, void, unknown>` — one item of `data.items` per step, by cursor.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/search`

---

#### `update` — Update a node

```typescript
client.notes.nodes.update(notebookId: string, nodeId: string, data: NotesNodesUpdateRequest)
```

**Body:** `{ attributes*: { [key: string]: any } }`

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}`
**CLI:** `hoody notes nodes update --notebook-id <notebook-id> --node-id <node-id> --attributes <attributes>`

---

### `client.notes.records` (8) — Records of a database node

#### `create` — Create a database record

```typescript
client.notes.records.create(notebookId: string, databaseId: string, data?: NotesRecordsCreateRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response instead of creating a second record. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Body:** `{ id: string, name: string="Untitled", avatar: string|null, fields: { [key: string]: object } }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`
**CLI:** `hoody notes records create --notebook-id <notebook-id> --database-id <database-id>`

---

#### `delete` — Delete a database record

```typescript
client.notes.records.delete(notebookId: string, databaseId: string, recordId: string)
```

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}`
**CLI:** `hoody notes records delete --notebook-id <notebook-id> --database-id <database-id> --record-id <record-id>`

---

#### `get` — Get a database record

```typescript
client.notes.records.get(notebookId: string, databaseId: string, recordId: string)
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}`
**CLI:** `hoody notes records get --notebook-id <notebook-id> --database-id <database-id> --record-id <record-id>`

---

#### `list` — List database records

```typescript
client.notes.records.list(notebookId: string, databaseId: string, options?: { filters?: string; sorts?: string; page?: number; count?: number })
```

| Parameter | In | Description |
|---|---|---|
| `filters` | query | JSON-encoded array of filters. Each is a field filter { id, type: "field", fieldId, operator, value } or a group { id, type: "group", operator: "and" \| "or", filters }. The fieldId `name` filters on the record name. A filter on a field the database does not have is ignored. |
| `sorts` | query | JSON-encoded array of sorts, applied in order. Each is { id, fieldId, direction: "asc" \| "desc" }. The fieldId `name` sorts by the record name. A sort on a field the database does not have is ignored. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`
**CLI:** `hoody notes records list --notebook-id <notebook-id> --database-id <database-id>`

---

#### `listAll` — List database records (collect all pages)

```typescript
client.notes.records.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<NotesRecordsListResponse>[]>` — every item of `data.records`, by page. Each item is `{ [key: string]: any }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`
**CLI:** `hoody notes records list --notebook-id <notebook-id> --database-id <database-id>`

---

#### `listIterator` — List database records (async iterator)

```typescript
client.notes.records.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<NotesRecordsListResponse>, void, unknown>` — one item of `data.records` per step, by page. Each item is `{ [key: string]: any }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records`
**CLI:** `hoody notes records list --notebook-id <notebook-id> --database-id <database-id>`

---

#### `search` — Search database records

```typescript
client.notes.records.search(notebookId: string, databaseId: string, options?: { q?: string; exclude?: string })
```

| Parameter | In | Description |
|---|---|---|
| `q` | query | Text to find in the record name or in any field value (substring match; ASCII letters match in any case). A field value is matched as its JSON text, such as {"type":"string","value":"Q3"}, so a query can also match a field type name. Empty returns all records except those specified in `exclude`. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/search`
**CLI:** `hoody notes records search --notebook-id <notebook-id> --database-id <database-id>`

---

#### `update` — Update a database record

```typescript
client.notes.records.update(notebookId: string, databaseId: string, recordId: string, data?: NotesRecordsUpdateRequest)
```

**Body:** `{ name: string, avatar: string|null, fields: { [key: string]: object } }`

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}/databases/{databaseId}/records/{recordId}`
**CLI:** `hoody notes records update --notebook-id <notebook-id> --database-id <database-id> --record-id <record-id>`

---

### `client.notes.notebooks` (7) — Notebooks

#### `create` — Create a notebook

```typescript
client.notes.notebooks.create(data: NotesNotebooksCreateRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per user. Repeating a request that succeeded with the same key, path and body returns the stored response instead of creating a second notebook. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Body:** `{ name*: string, description: string|null, avatar: string|null }`

**HTTP:** `POST /api/v1/notes/notebooks`
**CLI:** `hoody notes notebooks create --name <name>`

---

#### `delete` — Delete a notebook

```typescript
client.notes.notebooks.delete(notebookId: string)
```

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}`
**CLI:** `hoody notes notebooks delete --notebook-id <notebook-id>`

---

#### `export` — Export notes as a ZIP

```typescript
client.notes.notebooks.export(notebookId: string, options?: { nodeId?: string; format?: "md" | "html"; attachments?: "true" | "false"; comments?: "none" | "appendix"; themeMode?: "light" | "dark"; dryRun?: "true" | "false" })
```

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/export`
**CLI:** `hoody notes notebooks export --notebook-id <notebook-id>`

---

#### `get` — Get notebook details

```typescript
client.notes.notebooks.get(notebookId: string)
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}`
**CLI:** `hoody notes notebooks get --notebook-id <notebook-id>`

---

#### `list` — List notebooks

```typescript
client.notes.notebooks.list()
```

**HTTP:** `GET /api/v1/notes/notebooks`
**CLI:** `hoody notes notebooks list`

---

#### `update` — Update notebook settings

```typescript
client.notes.notebooks.update(notebookId: string, data: NotesNotebooksUpdateRequest)
```

**Body:** `{ name*: string, description: string|null, avatar: string|null }`

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}`
**CLI:** `hoody notes notebooks update --notebook-id <notebook-id> --name <name>`

---

#### `exportStream` — Start a ZIP export and return the raw Response (body unread).

```typescript
client.notes.notebooks.exportStream(notebookId: string, query?: NotesExportQuery, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; server?: string }, options?: NotesExportOptions)
```

**Returns:** `Promise<Response>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.notes.versions` (7) — Document version snapshots

#### `create` — Create a document version snapshot

```typescript
client.notes.versions.create(notebookId: string, nodeId: string)
```

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`
**CLI:** `hoody notes versions create --notebook-id <notebook-id> --node-id <node-id>`

---

#### `delete` — Delete a document version

```typescript
client.notes.versions.delete(notebookId: string, nodeId: string, versionId: string)
```

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}`
**CLI:** `hoody notes versions delete --notebook-id <notebook-id> --node-id <node-id> --version-id <version-id>`

---

#### `get` — Get a specific document version

```typescript
client.notes.versions.get(notebookId: string, nodeId: string, versionId: string)
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}`
**CLI:** `hoody notes versions get --notebook-id <notebook-id> --node-id <node-id> --version-id <version-id>`

---

#### `list` — List document versions

```typescript
client.notes.versions.list(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; beforeRevision?: number })
```

| Parameter | In | Description |
|---|---|---|
| `beforeRevision` | query | Only versions with a lower revision. Pass the lowest revision you already have to get the next page: unlike offset it stays correct while versions are added or deleted. Combines with offset (normally 0). |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`
**CLI:** `hoody notes versions list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listAll` — List document versions (collect all pages)

```typescript
client.notes.versions.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<NotesVersionsListResponse>[]>` — every item of `data.versions`, by offset. Each item is `{ id*: string, documentId*: string, revision*: number, createdAt*: string, createdBy*: string }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`
**CLI:** `hoody notes versions list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listIterator` — List document versions (async iterator)

```typescript
client.notes.versions.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<NotesVersionsListResponse>, void, unknown>` — one item of `data.versions` per step, by offset. Each item is `{ id*: string, documentId*: string, revision*: number, createdAt*: string, createdBy*: string }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions`
**CLI:** `hoody notes versions list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `restore` — Restore a document version

```typescript
client.notes.versions.restore(notebookId: string, nodeId: string, versionId: string)
```

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/versions/{versionId}/restore`
**CLI:** `hoody notes versions restore --notebook-id <notebook-id> --node-id <node-id> --version-id <version-id>`

---

### `client.notes.files` (7) — File attachments

#### `download` — Download a file

```typescript
client.notes.files.download(notebookId: string, fileId: string)
```

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/files/{fileId}`
**CLI:** `hoody notes files download --notebook-id <notebook-id> --file-id <file-id>`

---

#### `list` — List all uploaded files

```typescript
client.notes.files.list(notebookId: string, options?: { limit?: number; offset?: number })
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/files`
**CLI:** `hoody notes files list --notebook-id <notebook-id>`

---

#### `listAll` — List all uploaded files (collect all pages)

```typescript
client.notes.files.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<NotesFilesListResponse>[]>` — every item of `data.files`, by offset. Each item is `{ id*: string, name*: string, mimeType*: string, size*: number, createdAt*: string, createdBy*: string, documentId*: string, documentName*: string|null }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/files`
**CLI:** `hoody notes files list --notebook-id <notebook-id>`

---

#### `listIterator` — List all uploaded files (async iterator)

```typescript
client.notes.files.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<NotesFilesListResponse>, void, unknown>` — one item of `data.files` per step, by offset. Each item is `{ id*: string, name*: string, mimeType*: string, size*: number, createdAt*: string, createdBy*: string, documentId*: string, documentName*: string|null }`.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/files`
**CLI:** `hoody notes files list --notebook-id <notebook-id>`

---

#### `classify` — SDK helper

```typescript
client.notes.files.classify(filepath: string)
```

**Returns:** `'renderable' | 'binary' | 'text'`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `upload` — Create a file node under `parentId` and upload its bytes over TUS.

```typescript
client.notes.files.upload(notebookId: string, data: NotesUploadData, options: NotesUploadFileOptions, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; server?: string })
```

**Returns:** `Promise<NotesUploadFileResult>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

#### `resumeUpload` — Continue an interrupted upload with the same bytes, from the offset the server reports (`uploads.getOffset`).

```typescript
client.notes.files.resumeUpload(notebookId: string, fileId: string, data: NotesUploadData, options?: NotesChunkOptions & { metadata?: Record<string, string> }, templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; server?: string })
```

**Returns:** `Promise<NotesUploadResult>`  |  **SDK helper:** added by the SDK library, not generated from an HTTP operation.

---

### `client.notes.collaborators` (4) — Collaborators on a node

#### `add` — Add a collaborator

```typescript
client.notes.collaborators.add(notebookId: string, nodeId: string, data: NotesCollaboratorsAddRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without adding the collaborator again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Body:** `{ collaboratorId*: string, role*: "admin" | "editor" | "collaborator" | "viewer" }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators`
**CLI:** `hoody notes collaborators add --notebook-id <notebook-id> --node-id <node-id> --collaborator-id <collaborator-id> --role <role>`

---

#### `list` — List collaborators

```typescript
client.notes.collaborators.list(notebookId: string, nodeId: string)
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators`
**CLI:** `hoody notes collaborators list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `remove` — Remove a collaborator

```typescript
client.notes.collaborators.remove(notebookId: string, nodeId: string, collaboratorId: string)
```

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators/{collaboratorId}`
**CLI:** `hoody notes collaborators remove --notebook-id <notebook-id> --node-id <node-id> --collaborator-id <collaborator-id>`

---

#### `setRole` — Update collaborator role

```typescript
client.notes.collaborators.setRole(notebookId: string, nodeId: string, collaboratorId: string, data: NotesCollaboratorsSetRoleRequest)
```

**Body:** `{ role*: "admin" | "editor" | "collaborator" | "viewer" }`

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/collaborators/{collaboratorId}`
**CLI:** `hoody notes collaborators role set --notebook-id <notebook-id> --node-id <node-id> --collaborator-id <collaborator-id> --role <role>`

---

### `client.notes.members` (2) — Notebook members

#### `invite` — Invite users to notebook

```typescript
client.notes.members.invite(notebookId: string, data: NotesMembersInviteRequest)
```

**Body:** `{ users*: { username*: string, role*: "owner" | "admin" | "collaborator" | "guest" | "none" }[] }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/users`
**CLI:** `hoody notes members invite --notebook-id <notebook-id> --users <users>`

---

#### `setRole` — Update user role

```typescript
client.notes.members.setRole(notebookId: string, userId: string, data: NotesMembersSetRoleRequest)
```

**Body:** `{ role*: "owner" | "admin" | "collaborator" | "guest" | "none" }`

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}/users/{userId}/role`
**CLI:** `hoody notes members role set --notebook-id <notebook-id> --user-id <user-id> --role <role>`

---

### `client.notes.trash` (6) — trash

#### `delete` — Delete a node in the trash for good

```typescript
client.notes.trash.delete(notebookId: string, nodeId: string, options?: { deletionId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `deletionId` | query | Delete only this deletion for good, as listed. When the node was restored and deleted again since, the answer is `409` with code `trash_deleted_again`. |
| `nodeId` | path | The id of the deleted node, as listed. |

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/trash/{nodeId}`

---

#### `empty` — Empty the trash

```typescript
client.notes.trash.empty(notebookId: string, data: NotesTrashEmptyRequest)
```

**Body:** `{ deletionIds*: string[] }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/trash/empty`

---

#### `list` — List the trash

```typescript
client.notes.trash.list(notebookId: string, options?: { limit?: number; cursor?: string })
```

| Parameter | In | Description |
|---|---|---|
| `cursor` | query | `nextCursor` of the page before. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/trash`

---

#### `listAll` — List the trash (collect all pages)

```typescript
client.notes.trash.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<NotesTrashListResponse>[]>` — every item of `data.items`, by cursor.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/trash`

---

#### `listIterator` — List the trash (async iterator)

```typescript
client.notes.trash.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<NotesTrashListResponse>, void, unknown>` — one item of `data.items` per step, by cursor.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/trash`

---

#### `restore` — Restore a node from the trash

```typescript
client.notes.trash.restore(notebookId: string, nodeId: string, data?: NotesTrashRestoreRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `nodeId` | path | The id of the deleted node, as listed. |
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response instead of a 404 for a node already restored. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**Body:** `{ parentId: string, deletionId: string }`

- `deletionId` — Restore only this deletion, as listed. When the node was restored and deleted again since, the answer is `409` with code `trash_deleted_again`.

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/trash/{nodeId}/restore`

---

### `client.notes.avatars` (2) — Avatar images

#### `download` — Download an avatar image

```typescript
client.notes.avatars.download(avatarId: string)
```

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/notes/avatars/{avatarId}`
**CLI:** `hoody notes avatars download --avatar-id <avatar-id>`

---

#### `upload` — Upload an avatar image

```typescript
client.notes.avatars.upload(data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options?: { idempotencyKey?: string; contentType?: 'image/jpeg' | 'image/png' | 'image/webp' })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per user. Repeating a request that succeeded with the same key, path and body returns the stored response without storing the image again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. |

**HTTP:** `POST /api/v1/notes/avatars`
**CLI:** `hoody notes avatars upload`

---

### `client.notes.changes` (1) — changes

#### `stream` — Follow the changes of a notebook live

```typescript
client.notes.changes.stream(notebookId: string, options?: { since_id?: string; kinds?: string; lastEventId?: string })
```

| Parameter | In | Description |
|---|---|---|
| `since_id` | query | Send what is new since this event id first. Without it the stream starts with the next change. The `Last-Event-ID` header, which a browser sends when it connects again, does the same; the later of the two counts |
| `kinds` | query | Only these kinds, separated by commas: `node`, `document`, `comment`, `file`, `moved`, `deleted` |
| `lastEventId` | header `Last-Event-ID` | The last event id received, as a browser sends it when it connects again. The same as `since_id`; the later of the two counts. |

**Returns:** `Promise<IEventStream>`  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/changes/events`

---

### `client.notes.comments` (11) — Comments on a node

#### `create` — Create a comment

```typescript
client.notes.comments.create(notebookId: string, nodeId: string, data: NotesCommentsCreateRequest)
```

**Body:** `{ content*: string, parentId: string, anchorBlockId: string, anchor: object }`

- `parentId` — ID of the root comment to reply to. Replies go one level deep: a reply to a reply, or to a resolved thread, returns 409 with code bad_request. A reply takes its thread's anchor; an anchor sent with it is ignored by default.

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`
**CLI:** `hoody notes comments create --notebook-id <notebook-id> --node-id <node-id> --content <content>`

---

#### `delete` — Delete a comment

```typescript
client.notes.comments.delete(notebookId: string, nodeId: string, commentId: string, options?: { expectedVersion?: number })
```

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}`
**CLI:** `hoody notes comments delete --notebook-id <notebook-id> --node-id <node-id> --comment-id <comment-id>`

---

#### `list` — List comments

```typescript
client.notes.comments.list(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; cursor?: string })
```

| Parameter | In | Description |
|---|---|---|
| `cursor` | query | The nextCursor of the previous page. While cursor pagination is turned off (the default), a non-empty cursor returns 409 with code bad_request. While it is on, a non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`
**CLI:** `hoody notes comments list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listAll` — List comments (collect all pages)

```typescript
client.notes.comments.listAll(/* the arguments of list */)
```

**Returns:** `Promise<Item<NotesCommentsListResponse>[]>` — every item of `data.comments`, by offset.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`
**CLI:** `hoody notes comments list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listAnchors` — List comment anchors

```typescript
client.notes.comments.listAnchors(notebookId: string, nodeId: string, options?: { limit?: number; offset?: number; cursor?: string })
```

| Parameter | In | Description |
|---|---|---|
| `cursor` | query | The nextCursor of the previous page. A non-empty cursor cannot be combined with an offset above 0; that combination or an invalid cursor returns 400 with code bad_request. While comment anchors are turned off (the default), the endpoint returns 409 with code bad_request whatever the cursor. |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors`
**CLI:** `hoody notes comments anchors list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listAnchorsAll` — List comment anchors (collect all pages)

```typescript
client.notes.comments.listAnchorsAll(/* the arguments of listAnchors */)
```

**Returns:** `Promise<Item<NotesCommentsListAnchorsResponse>[]>` — every item of `data.anchors`, by offset.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors`
**CLI:** `hoody notes comments anchors list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listAnchorsIterator` — List comment anchors (async iterator)

```typescript
client.notes.comments.listAnchorsIterator(/* the arguments of listAnchors */)
```

**Returns:** `AsyncGenerator<Item<NotesCommentsListAnchorsResponse>, void, unknown>` — one item of `data.anchors` per step, by offset.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comment-anchors`
**CLI:** `hoody notes comments anchors list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `listIterator` — List comments (async iterator)

```typescript
client.notes.comments.listIterator(/* the arguments of list */)
```

**Returns:** `AsyncGenerator<Item<NotesCommentsListResponse>, void, unknown>` — one item of `data.comments` per step, by offset.  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments`
**CLI:** `hoody notes comments list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `resolve` — Resolve a comment

```typescript
client.notes.comments.resolve(notebookId: string, nodeId: string, commentId: string, data: NotesCommentsResolveRequest)
```

**Body:** `{ expectedVersion: int }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}/resolve`
**CLI:** `hoody notes comments resolve --notebook-id <notebook-id> --node-id <node-id> --comment-id <comment-id>`

---

#### `setAnchor` — Re-anchor a comment thread

```typescript
client.notes.comments.setAnchor(notebookId: string, nodeId: string, commentId: string, data: NotesCommentsSetAnchorRequest)
```

**Body:** `{ anchor*: object, expectedVersion: int }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}/reanchor`
**CLI:** `hoody notes comments anchors set --notebook-id <notebook-id> --node-id <node-id> --comment-id <comment-id> --anchor-type <anchor-type>`

---

#### `update` — Edit a comment

```typescript
client.notes.comments.update(notebookId: string, nodeId: string, commentId: string, data: NotesCommentsUpdateRequest)
```

**Body:** `{ content*: string, expectedVersion: int }`

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/comments/{commentId}`
**CLI:** `hoody notes comments update --notebook-id <notebook-id> --node-id <node-id> --comment-id <comment-id> --content <content>`

---

### `client.notes.files.uploads` (4) — files

**Shared parameters of `client.notes.files.uploads`:**

| Parameter | In | Description |
|---|---|---|
| `tusResumable` | header `Tus-Resumable` | TUS protocol version. Every TUS request must send `1.0.0`: a missing header is refused with 412, any other value with 400. |

#### `cancel` — Abort a TUS upload

```typescript
client.notes.files.uploads.cancel(notebookId: string, fileId: string, options: { tusResumable: "1.0.0" })
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

---

#### `create` — Create a resumable (TUS) upload

```typescript
client.notes.files.uploads.create(notebookId: string, fileId: string, options: { tusResumable: "1.0.0"; uploadLength: number; uploadMetadata?: string })
```

| Parameter | In | Description |
|---|---|---|
| `uploadLength` | header `Upload-Length` | Total size of the file in bytes. Must equal the file node's `size` (set when the node was created), which must not exceed the notebook's maximum file size. Upload-Defer-Length is not supported. |
| `uploadMetadata` | header `Upload-Metadata` | Optional TUS metadata: comma-separated `key base64(value)` pairs. |

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

---

#### `getOffset` — Check a TUS upload's offset (for resuming)

```typescript
client.notes.files.uploads.getOffset(notebookId: string, fileId: string, options: { tusResumable: "1.0.0" })
```

**Returns:** `Promise<ApiResponse<Record<string, string>>>`  |  **HTTP:** `HEAD /api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

---

#### `writeChunk` — Upload a chunk to a TUS upload

```typescript
client.notes.files.uploads.writeChunk(notebookId: string, fileId: string, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options: { tusResumable: "1.0.0"; uploadOffset: number; contentType?: 'application/offset+octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `uploadOffset` | header `Upload-Offset` | Offset this chunk starts at: the value the HEAD check (or the previous chunk) returned. |

**HTTP:** `PATCH /api/v1/notes/notebooks/{notebookId}/files/{fileId}/tus`

---

### `client.notes.kit` (2) — health

#### `getCapabilities` — Optional features of this server

```typescript
client.notes.kit.getCapabilities()
```

**HTTP:** `GET /api/v1/notes/capabilities`

---

#### `getHealth` — Service health and runtime info

```typescript
client.notes.kit.getHealth()
```

**HTTP:** `GET /api/v1/notes/health`
**CLI:** `hoody notes health`

---

### `client.notes.mutations` (1) — mutations

#### `sync` — Sync client mutations

```typescript
client.notes.mutations.sync(notebookId: string, data: NotesMutationsSyncRequest)
```

**Body:** `{ mutations*: object[] }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/mutations`

---

### `client.notes.reactions` (3) — Emoji reactions on a node

#### `add` — Add a reaction

```typescript
client.notes.reactions.add(notebookId: string, nodeId: string, data: NotesReactionsAddRequest, options?: { idempotencyKey?: string })
```

| Parameter | In | Description |
|---|---|---|
| `idempotencyKey` | header `X-Idempotency-Key` | Optional idempotency key, at most 256 characters, such as a random UUID per request. Keys are kept per notebook and user. Repeating a request that succeeded with the same key, path and body returns the stored response without adding the reaction again. The same key with a different method, path or body returns 409. A request that failed stores nothing, so repeating it runs it again. A repeat sent while the first request is still running waits for it, up to 60 seconds, and is then handled the same way; if the first is still running then, the answer is 409. A longer key is refused with 409. Stored responses are kept for 7 days. Omitted: a fresh key is sent, the same on every retry. |

**Body:** `{ reaction*: string }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions`
**CLI:** `hoody notes reactions add --notebook-id <notebook-id> --node-id <node-id> --reaction <reaction>`

---

#### `list` — List reactions

```typescript
client.notes.reactions.list(notebookId: string, nodeId: string)
```

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions`
**CLI:** `hoody notes reactions list --notebook-id <notebook-id> --node-id <node-id>`

---

#### `remove` — Remove a reaction

```typescript
client.notes.reactions.remove(notebookId: string, nodeId: string, reaction: string)
```

**HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/nodes/{nodeId}/reactions/{reaction}`
**CLI:** `hoody notes reactions remove --notebook-id <notebook-id> --node-id <node-id> --reaction <reaction>`

---

### `client.notes.sockets` (2) — sockets

#### `connect` — Open a WebSocket connection

```typescript
client.notes.sockets.connect(socketId: string, _templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string }, requestOptions?: object, wsOptions?: { reconnect?: boolean; connectTimeoutMs?: number; transport?: 'auto' | 'ws' })
```

**Returns:** `Promise<NotesSocketsConnectWebSocket>` — an unconnected wrapper: register handlers, then `await ws.connect()`  |  **HTTP:** `GET /api/v1/notes/sockets/{socketId}`

---

#### `create` — Initialize a WebSocket session

```typescript
client.notes.sockets.create()
```

**HTTP:** `POST /api/v1/notes/sockets`

---

### `client.notes.views` (6) — views

**Shared parameters of `client.notes.views`:**

| Parameter | In | Description |
|---|---|---|
| `viewId` | path | Id of the view: 16 to 64 letters, digits, `_` or `-`, random, made by the tab each time it loads |

#### `close` — Take a view away

```typescript
client.notes.views.close(notebookId: string, viewId: string, options: { seq: number })
```

| Parameter | In | Description |
|---|---|---|
| `seq` | query | The next number after the last report. With an equal or lower one nothing changes |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/notes/notebooks/{notebookId}/views/{viewId}`

---

#### `get` — Read one open view

```typescript
client.notes.views.get(notebookId: string, viewId: string, options?: { include?: "text"; waitMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `include` | query | `text` adds the selected text |
| `waitMs` | query | With `include=text`: how many milliseconds to wait, at most 5000, while the text is `not-saved` or `changed` |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/views/{viewId}`

---

#### `list` — List what is open in Notes

```typescript
client.notes.views.list(notebookId: string, options?: { label?: string })
```

| Parameter | In | Description |
|---|---|---|
| `label` | query | Only views with this label |

**HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/views`

---

#### `report` — Report what a tab shows

```typescript
client.notes.views.report(notebookId: string, viewId: string, data: NotesViewsReportRequest)
```

**Body:** `{ label*: string|null, nodeId*: string|null, hostNodeId*: string|null, selection*: object|null, revision*: string|null, saved*: bool, visible*: bool, focused*: bool, seq*: int }`

**HTTP:** `PUT /api/v1/notes/notebooks/{notebookId}/views/{viewId}`

---

#### `show` — Open a page in a tab

```typescript
client.notes.views.show(notebookId: string, viewId: string, data: NotesViewsShowRequest)
```

**Body:** `{ nodeId*: string, blockId: string }`

**HTTP:** `POST /api/v1/notes/notebooks/{notebookId}/views/{viewId}/show`

---

#### `stream` — Follow the open views live

```typescript
client.notes.views.stream(notebookId: string, options?: { label?: string })
```

| Parameter | In | Description |
|---|---|---|
| `label` | query | Only views with this label |

**Returns:** `Promise<IEventStream>`  |  **HTTP:** `GET /api/v1/notes/notebooks/{notebookId}/views/events`

