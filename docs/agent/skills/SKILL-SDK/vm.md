> _**SDK skill · `vm` namespace** · ~10,500 tokens · hoody-sdk v1.0.13_

# `vm` — virtual machines inside a computer: lifecycle, media, snapshots

## Purpose

Runs full virtual machines (QEMU with KVM) inside one computer: create one from an installer image, a template, a disk or an imported snapshot, start and stop it, see its screen in the browser, keep restore points, and move it to another computer.

## When to use

- Run an operating system that is not the computer's own, such as Windows or another Linux distribution
- Keep restore points of a stopped VM and roll back to one
- Move a VM between computers

## When NOT to use

- Running a program or a shell inside the computer itself → see `terminal`, `exec`
- Snapshots of the whole computer's filesystem → see `api` (computer snapshots)

## Prerequisites

- A computer with the `hoody-vm` service, on a dedicated server, with `kvm: true`. The service never falls back to software emulation: with `kvm_present: false` in `client.vm.kit.getCapabilities` no VM starts (`KvmUnavailable`). On a free server or a paid part of a server KVM can't be switched on. Say only that this computer can't run VMs, and don't offer to switch it on. KVM can only be switched on while the computer is stopped, and stopping it ends everything that runs on it, so ask the person first.

## Capability URL

`https://{projectId}-{computerId}-vm-{n}.{server}.computers.hoody.com`, with every path under `/api/v1/vm`. One VM service runs per computer, so `n` is normally `1`. Under the default rules everybody who has this URL can use and delete every VM; a password group for the program `vm` closes it. **That does not close a VM's screen** (with keyboard and mouse) at the computer's `display-<n>` address: give `display` the password too. `terminal`, `files` and others open the whole computer with its VMs: to shut all, take every step of "How to gate". → See `SKILL-SDK.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

### 1. From an installer image to a running VM with a screen

```typescript
// client = await hoody.withComputer(computer)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const name = 'win', url = '<address of the installer image (.iso)>';
if (!(await client.vm.kit.getCapabilities()).data.kvm_present) throw new Error('no KVM: see Prerequisites');
let job = (await client.vm.isos.downloads.start({ url })).data;
while (job.state === 'running' || job.state === 'verifying') { await sleep(10_000); job = (await client.vm.isos.downloads.get(job.id)).data; }
if (job.state !== 'ready') throw new Error(`download ${job.state}: ${JSON.stringify(job.error)}`);
await client.vm.vms.create({
  name, os: 'windows-11', source: { type: 'iso', sha256: job.sha256!, gib: 64 }, memory_mib: 8192, vcpus: 4, display: 'auto',
});
for (;;) {      // the create goes on in the background
  const vm = (await client.vm.vms.get(name)).data;
  if (vm.progress?.phase === 'failed') throw new Error(JSON.stringify(vm.progress.error));
  if (!vm.progress || vm.progress.phase === 'committed') break;
  await sleep(3000);
}
const started = (await client.vm.vms.start(name)).data;
if (started.error) throw new Error(JSON.stringify(started.error));      // a refused start does not throw by itself
console.log((await client.vm.vms.getDisplay(name)).data.url);      // the address of its screen, for the browser
```

If the screen says "Press any key to boot from CD", call `client.vm.vms.pressKeys(name, { keys: ['spc'] })` in the first seconds.
- `client.vm.osinfo.list` names installer images and their addresses. An image already on the computer: `path` (absolute) in place of `sha256`; the file must still be there at every start. A `url` in `source` is always refused.
- `display: 'auto'` picks a free display and the first start opens it. Without `display` the VM has no screen.
- Other `source` types: `template` with `id` (a ready system, no installer; ids from `client.vm.templates.list`), `blank` with `gib`, `vm-disk` with `name` (a copy of another, stopped VM), `offline-file` with `path` (a disk image you put into the folder of an existing, stopped VM, `/hoody/storage/vms/<name>/`; with a path anywhere else the create ends in `failed`), `snapshot-artifact` (workflow 4).
- After the computer restarts, a VM stays off unless `autostart` is `true`. With it the VM starts together with the computer, also when you had stopped it on purpose. On a computer with older program settings it waits for the first call to the VM service: if it is not up, call `client.vm.vms.list` once. A VM that exists already: with the person's yes stop it, wait for `Stopped` (workflow 3 shows how), then `client.vm.vms.update(name, { autostart: true })`, and start it; while it runs, the change is refused (409 `BadState`).
- Without a forward in `ports` nothing can connect to the VM, not even this computer (see Quirks).

An answer of `client.vm.vms.get` without `progress` (the service restarted since the create) means the VM already exists: read its `state`.

### 2. Start, stop and check

- After an accepted `client.vm.vms.start`, poll `client.vm.vms.get` until `state` is `Running` or `Failed`. A refusal is in the answer's `error`, with the code at `error.error.code` (missing KVM, memory, TPM, audio, display), even while `state` reads `Starting`; a wrong state, an operation in progress, an orphaned VM or a full share quota are 409 / 507 errors. A failure after the start shows as `state: Failed` with a prose `reason` and, when the cause is known, the same nested `error`.
- `client.vm.vms.stop` asks the guest to power down and forces it off after the VM's `stop_grace_seconds`, 30 seconds when not set (`grace_seconds`, 5 to 900, sets it for this stop); `state` then goes from `Stopping` to `Stopped`. `client.vm.vms.forceStop` does not wait. What a guest that is forced off or reset has not saved is lost. The answer of a pause or resume can still show the state before: read the VM again until it says `Paused` or `Running`.

### 3. Restore point, and back to it

The VM is shut down for it and started again: a build that runs in it ends, and after the grace period unsaved work is lost. If you did not make the VM yourself, wait for the person's yes.

```typescript
const label = `before-${Date.now()}`;
await client.vm.vms.stop(name);
while ((await client.vm.vms.get(name)).data.state !== 'Stopped') await new Promise((r) => setTimeout(r, 2000));
await client.vm.snapshots.create(name, { label });
const again = (await client.vm.vms.start(name)).data;
if (again.error) throw new Error(JSON.stringify(again.error));
// Later, back to it: say what the VM would lose and wait for the yes. Stop it as above, keep its present state as another snapshot, then
// await client.vm.snapshots.restore(name, label);
```

- When a step fails the block ends there and the VM stays off: read the error, then start the VM (`client.vm.vms.start`) and tell the person.
- The VM must be stopped for both (`Failed` after a start that left no process counts too; else 409 `BadState`); leave the stop out when it already is. A snapshot holds the disk, the UEFI varstore and the TPM state. Its label is 1 to 63 lowercase letters, digits and `-`.
- A restore replaces all three in one step, with no undo. `client.vm.snapshots.list` says whether a snapshot fits this VM (`restorable`, else `blocked_reason`); it does not check that the VM is stopped.

### 4. Move a VM to another computer

1. `client.vm.snapshots.create` on the stopped VM, then `client.vm.snapshots.export.create`: it answers with the artifact's sha256, size and part size. Fetch every part with `client.vm.snapshots.export.getPart`.
2. On the other computer `client.vm.imports.create`, `client.vm.imports.uploadPart` for each part, `client.vm.imports.finalize` (same rules as an image upload, workflow 5).
3. `client.vm.vms.create` with a `name`, a `snapshot-artifact` source naming that sha256, plus memory (`memory_mib`), CPUs (`vcpus`) and `bus` (`virtio` or `sata`, the bus the guest was installed on): the artifact records none of them. What the VM had of `display`, `ports`, `autostart`, `disk_bps`, `disk_iops`, `share_quota_bytes` and `stop_grace_seconds` is not in it either: give it again, or it is gone without a warning. `console_input: false` too: a serial console that only showed text takes input on the new VM otherwise, for good. The files in its `share/` folder and the attached `cdroms` do not come along either: copy the files over before the old VM is deleted, and bring the images to the new computer and attach them again. When it has a sound card it needs a display too, else 400 `SpecInvalid`. With TPM state (every Windows 11 guest, and most VMs created without `os`) it also needs `duplicate_tpm_identity: true` in the source, which clones the TPM identity.

### 5. Install from an image you upload

1. `client.vm.isos.create` declares the image by its sha256 and total `bytes`. `phase: ready` means it is already published. Otherwise compare the returned `bytes` with the total: equal means go to step 3; fewer means resume at `next_part`. Do not read a missing or present `next_part` as the end of the upload.
2. `client.vm.isos.uploadPart` sends the parts in order; every part except the last is exactly `part_size` bytes.
3. `client.vm.isos.finalize` hashes the stored bytes and publishes the image when they match. Then create the VM as in workflow 1.

### 6. Follow VM events live

- `client.vm.events.stream(name)`: one VM's events. The first is its current `state`; `deleted` ends the stream.
- `client.vm.events.streamAll`: every VM's events, also of VMs created later. There is no opening state: read `client.vm.vms.list` for it, and again after every `resync`.
- Nothing is replayed after a disconnect: open a new stream.

## Quirks & gotchas

- `client.vm.vms.update` needs a VM that is not running (409 `BadState` otherwise); changes take effect at the next start. `ports` and `cdroms` replace the whole list: read the VM first and send every entry to keep. The `host` port of a forward opens on every address of the computer, so whoever reaches the computer reaches that service in the guest. A web port is then also public at the computer's `http-<host port>` address, which a password on `vm` does not cover: put one on `http` too.
- `client.vm.vms.delete` removes the VM with its disk, all its snapshots and its `share/` folder, for good: only after the person's yes, also for a VM you made.
- `os` fills the fields you leave out (an explicit value wins): `windows-11` turns on `secure_boot` and `tpm`, `windows-server` turns on `tpm`, `linux` neither. Without `os` and `tpm`, the VM gets a TPM where the computer can give one. A `windows-*` preset also changes the default `bus` from `virtio` to `sata` when the computer has no virtio-win driver ISO (`capabilities.provisioning.virtio_win_iso` is `false`). `bus` and `secure_boot` cannot be changed after create.
- `KvmUnavailable` covers both a missing `/dev/kvm` and one the service cannot open; `kvm_present` is false in both cases.
- A `Failed` VM with no `error` carries only the prose `reason`: a refusal with no typed code, or a guest that reached `Running` and later exited.
- `client.vm.console.read` resolves to the envelope with the console bytes in `data` (an `ArrayBuffer`): the next `cursor` and the gap indicator (`x-hoody-console-gap`: `none`, `truncated` or `run-changed`) are response headers. Read them in a client middleware (`middlewares: [{ onResponse: (ctx) => { cursor = ctx.response.headers.get('x-hoody-console-cursor'); gap = ctx.response.headers.get('x-hoody-console-gap'); return ctx; } }]` in the client config) and pass `cursor` on the next read.
- ISO and import parts are accepted in order only: part n is taken when exactly n × `part_size` bytes are stored, and a replayed part is refused rather than applied twice.
- An unfinished upload keeps its space and is never removed automatically.
- An ISO attached to any VM cannot be deleted (409 `BadState`, naming the VMs).
- A download that ended `failed`, `cancelled` or `interrupted` is never resumed: start a new one. Cancelling is asynchronous: 204 means the request was accepted, not that the transfer has stopped.
- The per-VM stream follows the VM by `vm_id`, not by name: a new VM created under the same name is not reported on it.
- On the all-VMs stream, `resync` carries no `name`; detect it by `scope`, never by a VM name (`all` is a valid VM name).

## Common errors

- Errors share one envelope, `{ error: { code, message, retryable, ... } }`; a deferred start failure is the same envelope nested in the VM's `error`.
- `OperationInProgress` (409): another operation on this VM has not finished, or the VM was just created and is not ready yet; read the VM with `client.vm.vms.get` and retry.
- `DisplayInUse` (409, or in the `error` of a start): something else already uses that display number; use `auto`.
- `Orphaned` (409): the service cannot manage the VM and the guest may still be running. If the message says the run cannot be verified, check the process yourself, then take the run over with `client.vm.vms.forceAdopt` (this cancels a stop or delete that was under way: ask for it again if it is still wanted), or, once you have confirmed the guest is gone, record it as dead with `client.vm.vms.forceMarkDead` (accepted only when the VM's disk is no longer locked). If the message says the service has blocked the VM, both calls are refused: resolve the condition the message names, then restart hoody-vm.
- `InsufficientSpace` (507) on start: the VM's shared folder holds more than its `share_quota_bytes`; `need` and `have` give the sizes.
- `PortForwardConflict` (409): a host port is already declared by another VM, running or not.

## Related namespaces

- `display` — serves the screen of a VM that has a display.
- `files` — move installer images or exported snapshot parts in and out of the computer.
- `api` — computer snapshots and the computer's proxy permissions, which also govern the VM URL.

## Reference

**Accessor:** `client.vm`  |  **Import:** `import * as vm from 'hoody-sdk/vm'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.vm.guestAgent.get()` returns `Promise<VmGuestAgentGetResponse>`.

**Services** (the ones the notes and examples above call most come first):

- `client.vm.vms`: changeCdrom, create, delete, ejectCdrom, forceAdopt, forceMarkDead, forceStop, get, getDisplay, getLogs, list, pause, pressKeys, reset, resume, start, stop, update
- `client.vm.snapshots`: create, delete, list, restore
- `client.vm.imports`: create, delete, finalize, get, list, uploadPart
- `client.vm.isos`: create, delete, finalize, get, list, uploadPart
- `client.vm.events`: stream, streamAll
- `client.vm.isos.downloads`: delete, get, list, start
- `client.vm.kit`: getCapabilities, getHealth, getMetrics
- `client.vm.snapshots.export`: create, delete, getPart
- `client.vm.console`: read, write
- `client.vm.osinfo`: list
- `client.vm.templates`: list
- `client.vm.guestAgent`: get, getInventory
- `client.vm.unidentifiedRuns`: forceMarkDead, list

**Shared parameters.** A parameter row that repeats is printed once. When a signature shows a parameter with a row that the method's own table does not list, its row is in the table below: same wire location and description. A row in a method's own table always describes that method. An SDK helper (marked as one) has no table and takes nothing from these lists.

| Parameter | In | Description |
|---|---|---|
| `name` | path | The VM name: lowercase letters, digits and `-`, starting with a letter or digit, at most 63 characters. |

### `client.vm.vms` (18) — List, create, inspect, reconfigure and delete VMs, and stream their events

#### `changeCdrom` — Change the disc in a running VM's CD-ROM slot

```typescript
client.vm.vms.changeCdrom(name: string, slot: number, data: VmVmsChangeCdromRequest)
```

| Parameter | In | Description |
|---|---|---|
| `slot` | path | The CD-ROM slot, counted from 0 in the order of the VM's `cdroms`. Slot 0 is the one the VM boots from. |
| `data` | body | Shape: `ChangeCdromRequest` under Body schemas. |

**HTTP:** `PUT /api/v1/vm/vms/{name}/cdroms/{slot}`
**CLI:** `hoody vm cdroms change <name> <slot> --source <source>`

---

#### `create` — Create a VM

```typescript
client.vm.vms.create(data: VmVmsCreateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `CreateVmRequest` under Body schemas. |

**HTTP:** `POST /api/v1/vm/vms`
**CLI:** `hoody vm create --name <name> --memory-mib <memory-mib> --vcpus <vcpus> --source-type <source-type> --source-gib <source-gib>`

---

#### `delete` — Delete a VM

```typescript
client.vm.vms.delete(name: string, options?: { force?: boolean })
```

| Parameter | In | Description |
|---|---|---|
| `force` | query | `force`, `force=true` or `force=1`: delete the VM even if it is running, stopping it first without asking the guest to shut down. Absent, `false` or `0`: a running VM is refused with 409 `BadState`. Any other value is refused with 400 `SpecInvalid`. |

**HTTP:** `DELETE /api/v1/vm/vms/{name}`
**CLI:** `hoody vm delete <name>`

---

#### `ejectCdrom` — Eject the disc from a running VM's CD-ROM slot

```typescript
client.vm.vms.ejectCdrom(name: string, slot: number)
```

| Parameter | In | Description |
|---|---|---|
| `slot` | path | The CD-ROM slot, counted from 0 in the order of the VM's `cdroms`. Slot 0 is the one the VM boots from. |

**HTTP:** `DELETE /api/v1/vm/vms/{name}/cdroms/{slot}`
**CLI:** `hoody vm cdroms eject <name> <slot>`

---

#### `forceAdopt` — Adopt an orphaned VM's run

```typescript
client.vm.vms.forceAdopt(name: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/force-adopt`
**CLI:** `hoody vm force adopt <name>`

---

#### `forceMarkDead` — Mark an orphaned VM's run as dead

```typescript
client.vm.vms.forceMarkDead(name: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/force-mark-dead`
**CLI:** `hoody vm force markdead <name>`

---

#### `forceStop` — Force a VM to stop

```typescript
client.vm.vms.forceStop(name: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/force-stop`
**CLI:** `hoody vm stop <name> --force`

---

#### `get` — Get a VM's state and create progress

```typescript
client.vm.vms.get(name: string)
```

**HTTP:** `GET /api/v1/vm/vms/{name}`
**CLI:** `hoody vm get <name>`

---

#### `getDisplay` — Get the address of a VM's screen as `{name, display, url}`. Always asks for the JSON form: the route's default answer is a 302 redirect to the display page, which this method never returns. `url` is absent when the request did not arrive through the computer's `vm` URL, and for display 0.

```typescript
client.vm.vms.getDisplay(name: string, options?: object)
```

**HTTP:** `GET /api/v1/vm/vms/{name}/display?format=json`
**CLI:** `hoody vm display get <name>`

---

#### `getLogs` — Read the end of a VM's log

```typescript
client.vm.vms.getLogs(name: string, options?: { source?: "console" | "qemu" | "passt" | "swtpm" | "virtiofsd"; tail?: number })
```

| Parameter | In | Description |
|---|---|---|
| `source` | query | Which log to read. `console` is the guest's serial console output, sanitised per line. `qemu` is the hypervisor's error output. `passt` (networking), `swtpm` (virtual TPM) and `virtiofsd` (shared folder) are the helper processes; read one when `sidecars` in the VM's detail reports it as `degraded`. |
| `tail` | query | Number of lines to return, counted from the end of the log. Values from 10001 through 18446744073709551615 are treated as 10000; a larger value is refused with 400 `SpecInvalid`. |

**HTTP:** `GET /api/v1/vm/vms/{name}/log`
**CLI:** `hoody vm logs get <name>`

---

#### `list` — List VMs

```typescript
client.vm.vms.list(options?: { state?: string; phase?: string })
```

| Parameter | In | Description |
|---|---|---|
| `state` | query | Comma-separated lifecycle states to keep, case-insensitive, for example `state=running` or `state=Failed,Orphaned`. An unrecognised value is refused with 400 `SpecInvalid` rather than returning an empty list. A VM that has no state yet counts as `Creating`. |
| `phase` | query | Comma-separated storage phases to keep: `committed`, `creating`. An unrecognised value is refused with 400 `SpecInvalid`. |

**HTTP:** `GET /api/v1/vm/vms`
**CLI:** `hoody vm list`

---

#### `pause` — Pause a VM

```typescript
client.vm.vms.pause(name: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/pause`
**CLI:** `hoody vm pause <name>`

---

#### `pressKeys` — Press keys in a running VM

```typescript
client.vm.vms.pressKeys(name: string, data: VmVmsPressKeysRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `SendKeysRequest` under Body schemas. |

**HTTP:** `POST /api/v1/vm/vms/{name}/keys`
**CLI:** `hoody vm keys press <name> --keys <keys>`

---

#### `reset` — Reset a running VM

```typescript
client.vm.vms.reset(name: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/reset`
**CLI:** `hoody vm reset <name>`

---

#### `resume` — Resume a paused VM

```typescript
client.vm.vms.resume(name: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/resume`
**CLI:** `hoody vm resume <name>`

---

#### `start` — Start a VM

```typescript
client.vm.vms.start(name: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/start`
**CLI:** `hoody vm start <name>`

---

#### `stop` — Stop a VM gracefully

```typescript
client.vm.vms.stop(name: string, data?: VmVmsStopRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `StopVmRequest` under Body schemas. |

**HTTP:** `POST /api/v1/vm/vms/{name}/stop`
**CLI:** `hoody vm stop <name>`

---

#### `update` — Reconfigure a stopped VM

```typescript
client.vm.vms.update(name: string, data: VmVmsUpdateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `UpdateVmRequest` under Body schemas. |

**HTTP:** `PATCH /api/v1/vm/vms/{name}`
**CLI:** `hoody vm update <name>`

---

### `client.vm.snapshots` (4) — Capture, list, restore and delete a VM's snapshots, and export them for download

#### `create` — Create a snapshot

```typescript
client.vm.snapshots.create(name: string, data: VmSnapshotsCreateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `CreateSnapshotRequest` under Body schemas. |

**HTTP:** `POST /api/v1/vm/vms/{name}/snapshots`
**CLI:** `hoody vm snapshots create <name> --label <label>`

---

#### `delete` — Delete a snapshot

```typescript
client.vm.snapshots.delete(name: string, label: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/vm/vms/{name}/snapshots/{label}`
**CLI:** `hoody vm snapshots delete <name> <label>`

---

#### `list` — List snapshots

```typescript
client.vm.snapshots.list(name: string)
```

**HTTP:** `GET /api/v1/vm/vms/{name}/snapshots`
**CLI:** `hoody vm snapshots list <name>`

---

#### `restore` — Restore a snapshot

```typescript
client.vm.snapshots.restore(name: string, label: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/snapshots/{label}/restore`
**CLI:** `hoody vm snapshots restore <name> <label>`

---

### `client.vm.imports` (6) — The snapshot import store, addressed by SHA-256: upload an exported snapshot, then create a VM from it

#### `create` — Begin or resume a snapshot artifact upload

```typescript
client.vm.imports.create(sha256: string, data: VmImportsCreateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `BeginSnapshotImportRequest` under Body schemas. |

**HTTP:** `POST /api/v1/vm/imports/{sha256}`
**CLI:** `hoody vm imports create <sha256> --bytes <bytes>`

---

#### `delete` — Delete a snapshot artifact

```typescript
client.vm.imports.delete(sha256: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/vm/imports/{sha256}`
**CLI:** `hoody vm imports delete <sha256>`

---

#### `finalize` — Verify and publish a snapshot artifact

```typescript
client.vm.imports.finalize(sha256: string)
```

**HTTP:** `POST /api/v1/vm/imports/{sha256}/finalize`
**CLI:** `hoody vm imports finalize <sha256>`

---

#### `get` — Get a snapshot artifact

```typescript
client.vm.imports.get(sha256: string)
```

**HTTP:** `GET /api/v1/vm/imports/{sha256}`
**CLI:** `hoody vm imports get <sha256>`

---

#### `list` — List snapshot artifacts

```typescript
client.vm.imports.list()
```

**HTTP:** `GET /api/v1/vm/imports`
**CLI:** `hoody vm imports list`

---

#### `uploadPart` — Upload one part of a snapshot artifact

```typescript
client.vm.imports.uploadPart(sha256: string, part: number, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, _templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string }, requestOptions?: { contentType?: 'application/octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `part` | path | Zero-based part index. Part n covers bytes [n*part_size, (n+1)*part_size). |

**HTTP:** `PUT /api/v1/vm/imports/{sha256}/parts/{part}`
**CLI:** `hoody vm imports upload <sha256> --part <part>`

---

### `client.vm.isos` (6) — The installer image store, addressed by SHA-256, with chunked resumable upload

#### `create` — Begin or resume an installer image upload

```typescript
client.vm.isos.create(sha256: string, data: VmIsosCreateRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `BeginIsoUploadRequest` under Body schemas. |

**HTTP:** `POST /api/v1/vm/isos/{sha256}`
**CLI:** `hoody vm isos create <sha256> --bytes <bytes>`

---

#### `delete` — Delete an installer image

```typescript
client.vm.isos.delete(sha256: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/vm/isos/{sha256}`
**CLI:** `hoody vm isos delete <sha256>`

---

#### `finalize` — Verify and publish an installer image

```typescript
client.vm.isos.finalize(sha256: string)
```

**HTTP:** `POST /api/v1/vm/isos/{sha256}/finalize`
**CLI:** `hoody vm isos finalize <sha256>`

---

#### `get` — Get an installer image

```typescript
client.vm.isos.get(sha256: string)
```

**HTTP:** `GET /api/v1/vm/isos/{sha256}`
**CLI:** `hoody vm isos get <sha256>`

---

#### `list` — List installer images

```typescript
client.vm.isos.list()
```

**HTTP:** `GET /api/v1/vm/isos`
**CLI:** `hoody vm isos list`

---

#### `uploadPart` — Upload one part of an installer image

```typescript
client.vm.isos.uploadPart(sha256: string, part: number, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, _templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string }, requestOptions?: { contentType?: 'application/octet-stream' })
```

| Parameter | In | Description |
|---|---|---|
| `part` | path | Zero-based part index. Part n covers bytes [n*part_size, (n+1)*part_size). |

**HTTP:** `PUT /api/v1/vm/isos/{sha256}/parts/{part}`
**CLI:** `hoody vm isos upload <sha256> --part <part>`

---

### `client.vm.events` (2) — Live VM events (SSE)

#### `stream` — Stream one VM's events

```typescript
client.vm.events.stream(name: string, options?: { events?: string; idleTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `events` | query | Comma-separated event kinds to receive: state, progress, sidecar, qmp-error, snapshot, share-quota, monitor-stalled. Omit the parameter to receive all of them; an empty value (`events=` with no kinds) is refused with 400, as is an unknown kind. `deleted` and `resync` are sent whatever this parameter says, and cannot be named here. The opening `state` snapshot is sent regardless; the filter applies to the events after it. |

**Returns:** `Promise<IEventStream<Record<never, string>, ITypedStreamEvent<VmEventsStreamFrames>>>`  |  **HTTP:** `GET /api/v1/vm/vms/{name}/events`
**CLI:** `hoody vm events stream <name>`

---

#### `streamAll` — Stream every VM's events

```typescript
client.vm.events.streamAll(options?: { events?: string; idleTimeoutMs?: number })
```

| Parameter | In | Description |
|---|---|---|
| `events` | query | Comma-separated event kinds to receive: state, progress, sidecar, qmp-error, snapshot, share-quota, monitor-stalled. Omit the parameter to receive all of them; an empty value (`events=` with no kinds) is refused with 400, as is an unknown kind. `deleted` and `resync` are sent whatever this parameter says, and cannot be named here. |

**Returns:** `Promise<IEventStream<Record<never, string>, ITypedStreamEvent<VmEventsStreamAllFrames>>>`  |  **HTTP:** `GET /api/v1/vm/events`
**CLI:** `hoody vm events stream`

---

### `client.vm.isos.downloads` (4) — Download an installer image from a URL into the image store

#### `delete` — Cancel or remove an image download

```typescript
client.vm.isos.downloads.delete(id: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/vm/isos/downloads/{id}`
**CLI:** `hoody vm isos downloads delete <download>`

---

#### `get` — Get an image download

```typescript
client.vm.isos.downloads.get(id: string)
```

**HTTP:** `GET /api/v1/vm/isos/downloads/{id}`
**CLI:** `hoody vm isos downloads get <download>`

---

#### `list` — List image downloads

```typescript
client.vm.isos.downloads.list()
```

**HTTP:** `GET /api/v1/vm/isos/downloads`
**CLI:** `hoody vm isos downloads list`

---

#### `start` — Download an installer image from a URL

```typescript
client.vm.isos.downloads.start(data: VmIsosDownloadsStartRequest)
```

| Parameter | In | Description |
|---|---|---|
| `data` | body | Shape: `StartDownloadRequest` under Body schemas. |

**HTTP:** `POST /api/v1/vm/isos/downloads`
**CLI:** `hoody vm isos downloads start --url <url>`

---

### `client.vm.kit` (3) — Health and metrics

#### `getCapabilities` — Get host capabilities

```typescript
client.vm.kit.getCapabilities()
```

**HTTP:** `GET /api/v1/vm/capabilities`
**CLI:** `hoody vm capabilities get`

---

#### `getHealth` — Check service health

```typescript
client.vm.kit.getHealth()
```

**HTTP:** `GET /api/v1/vm/health`
**CLI:** `hoody vm health`

---

#### `getMetrics` — Get Prometheus metrics

```typescript
client.vm.kit.getMetrics()
```

**Returns:** `Promise<ApiResponse<string>>`  |  **HTTP:** `GET /api/v1/vm/metrics`
**CLI:** `hoody vm metrics`

---

### `client.vm.snapshots.export` (3) — Snapshot exports, downloaded in parts

#### `create` — Export a snapshot

```typescript
client.vm.snapshots.export.create(name: string, label: string)
```

**HTTP:** `POST /api/v1/vm/vms/{name}/snapshots/{label}/export`
**CLI:** `hoody vm snapshots export create <name> <label>`

---

#### `delete` — Release a snapshot export

```typescript
client.vm.snapshots.export.delete(name: string, label: string)
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `DELETE /api/v1/vm/vms/{name}/snapshots/{label}/export`
**CLI:** `hoody vm snapshots export delete <name> <label>`

---

#### `getPart` — Download one part of a snapshot export

```typescript
client.vm.snapshots.export.getPart(name: string, label: string, part: number)
```

| Parameter | In | Description |
|---|---|---|
| `part` | path | Zero-based part index. The part starts at byte offset `part * part_size`. |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/vm/vms/{name}/snapshots/{label}/export/parts/{part}`
**CLI:** `hoody vm snapshots export get <name> <label> --part <part>`

---

### `client.vm.console` (2) — Read from and write to the guest's serial console

#### `read` — Read a VM's serial console

```typescript
client.vm.console.read(name: string, options?: { cursor?: string })
```

| Parameter | In | Description |
|---|---|---|
| `cursor` | query | The `x-hoody-console-cursor` value from a previous read, to continue where it stopped. Omit it (or send it empty) to start at the beginning of the current run's output. The value is opaque: do not build or edit one. |

**Returns:** `Promise<ApiResponse<ArrayBuffer>>`  |  **HTTP:** `GET /api/v1/vm/vms/{name}/console`
**CLI:** `hoody vm console read <name>`

---

#### `write` — Write to a VM's serial console

```typescript
client.vm.console.write(name: string, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, _templateVars?: { projectId?: string; computerId?: string; serviceIndex?: string | number; serverName?: string; server?: string }, requestOptions?: { contentType?: 'application/octet-stream' })
```

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `POST /api/v1/vm/vms/{name}/console`
**CLI:** `hoody vm console write <name>`

---

### `client.vm.osinfo` (1) — The host's operating system database: which install media exist, to choose from before uploading or downloading one

#### `list` — List installable operating systems

```typescript
client.vm.osinfo.list(options?: { arch?: string })
```

| Parameter | In | Description |
|---|---|---|
| `arch` | query | Architecture to list. Defaults to `x86_64`. `all` lists every architecture, including media this host cannot boot. |

**HTTP:** `GET /api/v1/vm/osinfo`
**CLI:** `hoody vm osinfo list`

---

### `client.vm.templates` (1) — VM templates

#### `list` — List VM templates

```typescript
client.vm.templates.list()
```

**HTTP:** `GET /api/v1/vm/templates`
**CLI:** `hoody vm templates list`

---

### `client.vm.guestAgent` (2) — What the guest agent inside the VM reports about the guest

#### `get` — Check the guest agent

```typescript
client.vm.guestAgent.get(name: string)
```

**HTTP:** `GET /api/v1/vm/vms/{name}/agent`
**CLI:** `hoody vm guestagent get <name>`

---

#### `getInventory` — Get the guest's inventory

```typescript
client.vm.guestAgent.getInventory(name: string)
```

**HTTP:** `GET /api/v1/vm/vms/{name}/agent/inventory`
**CLI:** `hoody vm guestagent inventory get <name>`

---

### `client.vm.unidentifiedRuns` (2) — Runs that still hold capacity (RAM, KVM limits) but cannot be matched to any VM name because their launch record cannot be read

#### `forceMarkDead` — Mark an unidentified run as dead

```typescript
client.vm.unidentifiedRuns.forceMarkDead(run: string, data: VmUnidentifiedRunsForceMarkDeadRequest)
```

| Parameter | In | Description |
|---|---|---|
| `run` | path | The run ID from `GET /api/v1/vm/unidentified-runs`: 16 lowercase hexadecimal digits, never all zeros. |
| `data` | body | Shape: `ClearUnidentifiedRunRequest` under Body schemas. |

**Returns:** `Promise<ApiResponse<unknown>>`  |  **HTTP:** `POST /api/v1/vm/unidentified-runs/{run}/force-mark-dead`
**CLI:** `hoody vm unidentifiedruns force markdead <run> --confirm-run <confirm-run>`

---

#### `list` — List runs that hold memory under no VM name

```typescript
client.vm.unidentifiedRuns.list()
```

**HTTP:** `GET /api/v1/vm/unidentified-runs`
**CLI:** `hoody vm unidentifiedruns list`


### Body schemas

- `CreateVmRequest` — `{ name*: string, source*: DiskSource, memory_mib*: int, vcpus*: int, firmware: "uefi" | "bios"="uefi", bus: "virtio" | "sata"="virtio", display: int | string | "auto", display_id: int | string | "auto", cpu: "portable" | "host"="portable", agent: bool=true, console: bool=true, console_input: bool, audio: "none" | "output"="none", share: bool=false, os: "windows-11" | "windows-server" | "linux", secure_boot: bool=false, disk_bps: int, disk_iops: int, share_quota_bytes: int, ports: PortForward[], autostart: bool=false, tpm: bool, stop_grace_seconds: int }`
- `UpdateVmRequest` — `{ memory_mib: int, vcpus: int, disk_gib: int, display: int | string | "auto" | null, display_id: int | string | "auto" | null, cdroms: (string|null)[], autostart: bool, disk_bps: int|null, disk_iops: int|null, share_quota_bytes: int|null, ports: PortForward[], stop_grace_seconds: int|null }`
  - Every field is optional and an omitted field is left unchanged. At least one field is required: an empty object is refused with 400 `SpecInvalid`. `disk_gib` cannot be combined with any other field; send it in a separate request.
- `StopVmRequest` — `{ grace_seconds: int }`
- `SendKeysRequest` — `{ keys*: ("a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m" | "n" | "o" | "p" | "q" | "r" | "s" | "t" | "u" | "v" | "w" | "x" | "y" | "z" | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "f1" | "f2" | "f3" | "f4" | "f5" | "f6" | "f7" | "f8" | "f9" | "f10" | "f11" | "f12" | "shift" | "shift_r" | "ctrl" | "ctrl_r" | "alt" | "alt_r" | "meta_l" | "meta_r" | "esc" | "tab" | "ret" | "spc" | "backspace" | "delete" | "insert" | "home" | "end" | "pgup" | "pgdn" | "up" | "down" | "left" | "right" | "caps_lock" | "num_lock" | "scroll_lock" | "sysrq" | "pause" | "menu" | "minus" | "equal" | "bracket_left" | "bracket_right" | "semicolon" | "apostrophe" | "grave_accent" | "backslash" | "comma" | "dot" | "slash" | "less" | "kp_0" | "kp_1" | "kp_2" | "kp_3" | "kp_4" | "kp_5" | "kp_6" | "kp_7" | "kp_8" | "kp_9" | "kp_add" | "kp_subtract" | "kp_multiply" | "kp_divide" | "kp_enter" | "kp_decimal")[], hold_ms: int }`
- `ChangeCdromRequest` — `{ source*: string }`
  - `source` — Absolute path of the disc image to put in the slot, as one entry of `cdroms` in `PATCH /api/v1/vm/vms/{name}`: it must exist, be a regular file, and not be part of another VM's storage. A file in this VM's shared folder (`share/`) is allowed. Opened as a raw image, never probed for a format.
- `CreateSnapshotRequest` — `{ label*: string }`
- `BeginIsoUploadRequest` — `{ bytes*: int }`
- `StartDownloadRequest` — `{ url*: string, sha256: string }`
  - `sha256` — The vendor's SHA-256 checksum, lowercase hex, if you have one. When present, the fetched bytes must hash to it or nothing is published. When absent, the bytes are published under whatever they hash to and the job reports `verification: "tofu"`.
- `BeginSnapshotImportRequest` — `{ bytes*: int }`
- `ClearUnidentifiedRunRequest` — `{ confirm_run*: string }`
  - `confirm_run` — Must equal `{run}` in the path. Naming the run twice guards against clearing the wrong one
- `DiskSource` — `{ type*: "template", id*: string } | { type*: "blank", gib*: int } | { type*: "iso", gib*: int, sha256: string, path: string } (exactly one of: sha256 | path required) | { type*: "offline-file", path*: string } | { type*: "vm-disk", name*: string } | { type*: "snapshot-artifact", sha256*: string, duplicate_tpm_identity: bool=false }`
  - The disk to create the VM from. A tagged union on `type`: each variant has its own required fields and rejects the others.
- `PortForward` — `{ proto: "tcp" | "udp"="tcp", host*: int, guest*: int }`
  - `host` — … Host ports are shared by every VM in the computer: a port already declared by another VM, even a stopped one, is refused with 409 `PortForwardConflict`. Must be at or above `capabilities.unprivileged_port_start` (1024 when that is `null`): a lower port is refused with 400 `SpecInvalid` by create and `PATCH`, and each start re-checks it against the current value, refusing the start with `SpecInvalid` in the VM's `error`.

