> _**CLI skill · `vm` namespace** · ~6,419 tokens · hoody-sdk v1.0.13_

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

- A computer with the `hoody-vm` service, on a dedicated server, with `kvm: true`. The service never falls back to software emulation: with `kvm_present: false` in `hoody vm capabilities get` no VM starts (`KvmUnavailable`). On a free server or a paid part of a server KVM can't be switched on. Say only that this computer can't run VMs, and don't offer to switch it on. KVM can only be switched on while the computer is stopped, and stopping it ends everything that runs on it, so ask the person first.
  From another machine, `C` being the computer's id: `hoody computers stop "$C" --timeout 60`, `hoody -c "$C" computers kvm enable`, `hoody computers start "$C"`.
- Every `hoody vm` command acts on the computer named by the global `-c <computerId>`, else `HOODY_COMPUTER` / `HOODY_COMPUTER_ID`, else the computer saved in the CLI config. With no computer resolved the CLI refuses before sending anything.

## Capability URL

`https://{projectId}-{computerId}-vm-{n}.{server}.computers.hoody.com`, with every path under `/api/v1/vm`. One VM service runs per computer, so `n` is normally `1`. Under the default rules everybody who has this URL can use and delete every VM; a password group for the program `vm` closes it. **That does not close a VM's screen** (with keyboard and mouse) at the computer's `display-<n>` address: give `display` the password too. `terminal`, `files` and others open the whole computer with its VMs: to shut all, take every step of "How to gate". → See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`hoody vm <command> --help` lists all flags; the Reference table does not.

### 1. From an installer image to a running VM with a screen

```bash
VM=win; URL="<address of the installer image (.iso)>"
(
hoody vm capabilities get -o json | jq -e .kvm_present || exit 1      # false: see Prerequisites
JOB=$(hoody vm isos downloads start --url "$URL" -o json | jq -er .id) || exit 1      # --sha256 <hex>: the vendor's checksum, if you have it
while J=$(hoody vm isos downloads get "$JOB" -o json) || exit 1; do
  case "$(jq -r .state <<<"$J")" in ready) break;; running|verifying) sleep 10;; *) jq . <<<"$J"; exit 1;; esac
done
hoody vm create --name "$VM" --os windows-11 --source-type iso --source-sha256 "$(jq -r .sha256 <<<"$J")" \
  --source-gib 64 --memory-mib 8192 --vcpus 4 --display-id auto || exit 1
while P=$(hoody vm get "$VM" -o json) || exit 1; do      # the create goes on in the background
  case "$(jq -r '.progress.phase // "committed"' <<<"$P")" in committed) break;; failed) jq .progress.error <<<"$P"; exit 1;; *) sleep 3;; esac
done
S=$(hoody vm start "$VM" -o json) && jq -e '.error == null' <<<"$S" || { jq .error <<<"$S"; exit 1; }      # a refused start exits 1, with the reason in .error
hoody vm display get "$VM"      # the address of its screen, for the browser
)
# hoody vm keys press "$VM" --keys spc      # only when the block above went through and the screen says "Press any key to boot from CD"; repeat in the first seconds
```

- `--os` is `windows-11`, `windows-server` or `linux`. `hoody vm osinfo list` names installer images and their addresses. An image that is already on the computer: `--source-path /absolute/file.iso` in place of `--source-sha256`; the file must still be there at every start. `--source-url` is always refused.
- `--display-id auto` picks a free display and the first start opens it: make no terminal or display for it yourself. Without the flag the VM has no screen.
- Other sources: `--source-type template --source-id <id>` (a ready system, no installer; ids from `hoody vm templates list`), `blank` with `--source-gib`, `vm-disk` with `--source-name` (a copy of another, stopped VM), `offline-file` with `--source-path` (a disk image you put into the folder of an existing, stopped VM, `/hoody/storage/vms/<name>/`; with a path anywhere else the create ends in `failed`), `snapshot-artifact` (workflow 4).
- After the computer restarts, a VM stays off unless it has `--autostart`. With it the VM starts together with the computer, also when you had stopped it on purpose. On a computer with older program settings it waits for the first call to the VM service: if it is not up, run `hoody vm list` once. A VM that exists already: with the person's yes stop it, wait for `Stopped` (workflow 3 shows how), then `hoody vm update <name> --autostart` and `hoody vm start <name>`; while it runs, the change is refused (409 `BadState`).
- Reach a service in the guest with `--ports host=<port>,guest=<port>` (see the first point of Quirks); without it nothing can connect to the VM, not even this computer.

An answer of `hoody vm get` without `progress` (the service restarted since the create) means the VM already exists: read its `state`.

### 2. Start, stop and check

- After an accepted `hoody vm start`, poll `hoody vm get` until `state` is `Running` or `Failed`. A refusal is in the answer's `error`, with the code at `error.error.code` (missing KVM, memory, TPM, audio, display), even while `state` reads `Starting`; a wrong state, an operation in progress, an orphaned VM or a full share quota are 409 / 507 errors. A failure after the start shows as `state: Failed` with a prose `reason` and, when the cause is known, the same nested `error`.
- `hoody vm stop` asks the guest to power down and forces it off after the VM's `stop_grace_seconds`, 30 seconds when not set (`--grace-seconds`, 5 to 900, sets it for this stop); `state` then goes from `Stopping` to `Stopped`. `hoody vm stop --force` does not wait. What a guest that is forced off or reset has not saved is lost. The answer of a pause or resume can still show the state before: read the VM again until it says `Paused` or `Running`.

### 3. Restore point, and back to it

The VM is shut down for it and started again: a build that runs in it ends, and after the grace period unsaved work is lost. If you did not make the VM yourself, wait for the person's yes.

```bash
VM=win; LABEL="before-$(date -u +%Y%m%d-%H%M%S)"; echo "$LABEL"
stopped() { hoody vm stop "$VM" || return 1; until [ "$(hoody vm get "$VM" -o json | jq -r .state)" = Stopped ]; do sleep 2; done; }
started() { S=$(hoody vm start "$VM" -o json) && jq -e '.error == null' <<<"$S" >/dev/null || { jq .error <<<"$S"; return 1; }; }
stopped && hoody vm snapshots create "$VM" --label "$LABEL" && started && hoody vm snapshots list "$VM"
# Later, back to it: say what the VM would lose and wait for the yes. The state it has then is kept first.
# stopped && hoody vm snapshots create "$VM" --label "undo-$LABEL" && hoody vm snapshots restore "$VM" "$LABEL" -y && started
```

- When a step fails the block ends there and the VM stays off: read the error, then start the VM (`hoody vm start`) and tell the person.
- The VM must be stopped for both (`Failed` after a start that left no process counts too; else 409 `BadState`); leave the stop out when it already is. A snapshot holds the disk, the UEFI varstore and the TPM state. Its label is 1 to 63 lowercase letters, digits and `-`.
- A restore replaces all three in one step, with no undo. `hoody vm snapshots list` says whether a snapshot fits this VM (`restorable`, else `blocked_reason`); it does not check that the VM is stopped.

### 4. Move a VM to another computer

1. `hoody vm snapshots create` on the stopped VM, then `hoody vm snapshots export create`: it answers with the artifact's sha256, size and part size. Fetch every part with `hoody vm snapshots export get`.
2. On the other computer `hoody vm imports create`, `hoody vm imports upload` for each part, `hoody vm imports finalize` (same rules as an image upload, workflow 5).
3. `hoody vm create` with a `name`, a `snapshot-artifact` source naming that sha256, plus memory (`memory_mib`), CPUs (`vcpus`) and `bus` (`virtio` or `sata`, the bus the guest was installed on): the artifact records none of them. What the VM had of `display`, `ports`, `autostart`, `disk_bps`, `disk_iops`, `share_quota_bytes` and `stop_grace_seconds` is not in it either: give it again, or it is gone without a warning. `--no-console-input` too: a serial console that only showed text takes input on the new VM otherwise, for good. The files in its `share/` folder and the attached `cdroms` do not come along either: copy the files over before the old VM is deleted, and bring the images to the new computer and attach them again. When it has a sound card it needs a display too, else 400 `SpecInvalid`. With TPM state (every Windows 11 guest, and most VMs created without `os`) it also needs `duplicate_tpm_identity: true` in the source, which clones the TPM identity. As flags: `--name <name> --source-type snapshot-artifact --source-sha256 <sha256> --memory-mib <n> --vcpus <n> --bus <bus>`, `--display-id auto`, `--no-console-input`, `--source-duplicate-tpm-identity`.

### 5. Install from an image you upload

1. `hoody vm isos create` declares the image by its sha256 and total `bytes`. `phase: ready` means it is already published. Otherwise compare the returned `bytes` with the total: equal means go to step 3; fewer means resume at `next_part`. Do not read a missing or present `next_part` as the end of the upload.
2. `hoody vm isos upload` sends the parts in order; every part except the last is exactly `part_size` bytes.
3. `hoody vm isos finalize` hashes the stored bytes and publishes the image when they match. Then create the VM as in workflow 1.

### 6. Follow VM events live

- `hoody vm events stream <name>`: one VM's events. The first is its current `state`; `deleted` ends the stream.
- `hoody vm events stream`: every VM's events, also of VMs created later. There is no opening state: read `hoody vm list` for it, and again after every `resync`.
- Nothing is replayed after a disconnect: open a new stream. The CLI reconnects by itself, looking the name up again each time (so it can follow a VM re-created under that name); `--no-reconnect` exits when the stream closes, as after `deleted`.

## Quirks & gotchas

- `hoody vm update` needs a VM that is not running (409 `BadState` otherwise); changes take effect at the next start. `ports` and `cdroms` replace the whole list: read the VM first and send every entry to keep. The `host` port of a forward opens on every address of the computer, so whoever reaches the computer reaches that service in the guest. A web port is then also public at the computer's `http-<host port>` address, which a password on `vm` does not cover: put one on `http` too.
- `hoody vm delete` removes the VM with its disk, all its snapshots and its `share/` folder, for good: only after the person's yes, also for a VM you made.
- `os` fills the fields you leave out (an explicit value wins): `windows-11` turns on `secure_boot` and `tpm`, `windows-server` turns on `tpm`, `linux` neither. Without `os` and `tpm`, the VM gets a TPM where the computer can give one. A `windows-*` preset also changes the default `bus` from `virtio` to `sata` when the computer has no virtio-win driver ISO (`capabilities.provisioning.virtio_win_iso` is `false`). `bus` and `secure_boot` cannot be changed after create.
- `KvmUnavailable` covers both a missing `/dev/kvm` and one the service cannot open; `kvm_present` is false in both cases.
- A `Failed` VM with no `error` carries only the prose `reason`: a refusal with no typed code, or a guest that reached `Running` and later exited.
- `hoody vm console read` prints the console bytes alone on stdout, then `continue with --cursor <value>` on stderr; pass that value to `--cursor` on the next read. The line starts with `more output is waiting:` when more was already waiting, and a note before it says when output was lost since the previous read (the log reached its size limit, or the VM restarted). With `--out-file <path> -o json` the summary carries `cursor`, `gap` and `more`.
- ISO and import parts are accepted in order only: part n is taken when exactly n × `part_size` bytes are stored, and a replayed part is refused rather than applied twice.
- An unfinished upload keeps its space and is never removed automatically.
- An ISO attached to any VM cannot be deleted (409 `BadState`, naming the VMs).
- A download that ended `failed`, `cancelled` or `interrupted` is never resumed: start a new one. Cancelling is asynchronous: 204 means the request was accepted, not that the transfer has stopped.
- The per-VM stream follows the VM by `vm_id`, not by name: a new VM created under the same name is not reported on it.
- On the all-VMs stream, `resync` carries no `name`; detect it by `scope`, never by a VM name (`all` is a valid VM name).
- The part number of an ISO or import upload and of an export download is the `--part` flag, counted from 0; the bytes of an upload come from `--input <file>` or stdin, and an export part is saved with `--out-file`.
- These `hoody vm` commands ask before sending: `delete`, `reset`, `stop --force`, `force adopt`, `force markdead`, `snapshots delete`, `snapshots restore`, `snapshots export delete`, `imports delete`, `isos delete`, `isos downloads delete` and `unidentifiedruns force markdead`. `-y` (`--yes`) skips the question, only for what the person asked for. Without `-y`, a closed stdin or a timeout before an answer causes an error.

## Common errors

- Errors share one envelope, `{ error: { code, message, retryable, ... } }`; a deferred start failure is the same envelope nested in the VM's `error`.
- `OperationInProgress` (409): another operation on this VM has not finished, or the VM was just created and is not ready yet; read the VM with `hoody vm get` and retry.
- `DisplayInUse` (409, or in the `error` of a start): something else already uses that display number; use `auto`.
- `Orphaned` (409): the service cannot manage the VM and the guest may still be running. If the message says the run cannot be verified, check the process yourself, then take the run over with `hoody vm force adopt` (this cancels a stop or delete that was under way: ask for it again if it is still wanted), or, once you have confirmed the guest is gone, record it as dead with `hoody vm force markdead` (accepted only when the VM's disk is no longer locked). If the message says the service has blocked the VM, both calls are refused: resolve the condition the message names, then restart hoody-vm.
- `InsufficientSpace` (507) on start: the VM's shared folder holds more than its `share_quota_bytes`; `need` and `have` give the sizes.
- `PortForwardConflict` (409): a host port is already declared by another VM, running or not.

## Related namespaces

- `display` — serves the screen of a VM that has a display.
- `files` — move installer images or exported snapshot parts in and out of the computer.
- `api` — computer snapshots and the computer's proxy permissions, which also govern the VM URL.

## Reference

Commands that ask before they act stand here without `-y`. Run like that by a script or an AI, they exit 1 and do nothing: that is wanted. Add `-y` once the person has said yes to exactly this step. Other `destructive` commands run at once from a script: get the yes first.

### `hoody vm` (54) — Virtual machines: create, run and snapshot VMs inside the computer

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody vm capabilities get` | read | Show the host's capabilities for running VMs, KVM included | `vm.kit.getCapabilities` | `hoody vm capabilities get` |
| `hoody vm cdroms change` | write | Change the disc in a running VM's CD-ROM slot | `vm.vms.changeCdrom` | `hoody vm cdroms change my-resource 0 --source <source>` |
| `hoody vm cdroms eject` | write | Eject the disc from a running VM's CD-ROM slot | `vm.vms.ejectCdrom` | `hoody vm cdroms eject my-resource 0` |
| `hoody vm console read` | read | Read a VM's serial console output | `vm.console.read` | `hoody vm console read my-resource` |
| `hoody vm console write` | write | Write to a VM's serial console (bytes from --input or stdin) | `vm.console.write` | `hoody vm console write my-resource --input ./local-file` |
| `hoody vm create` | write | Create a VM. Creation runs in the background (202): poll `hoody vm get <name>` for its progress | `vm.vms.create` | `hoody vm create --name my-resource --source-type blank --source-gib 10 --memory-mib 1024 --vcpus 2 --firmware uefi --bus virtio` |
| `hoody vm delete` | destructive | Delete a VM with its disk, all its snapshots and its share/ folder, for good | `vm.vms.delete` | `hoody vm delete my-resource` |
| `hoody vm display get` | read | Show the browser address of a VM's screen and its display number. A VM without a display is refused with 409 DisplayNotConfigured | `vm.vms.getDisplay` | `hoody vm display get my-resource` |
| `hoody vm events stream` | read | Follow one VM's events live (SSE). The first event is the VM's current state; nothing is replayed on reconnect | `vm.events.stream` | `hoody vm events stream my-resource` |
| `hoody vm events stream` | read | Follow every VM's events live (SSE). There is no opening state: read `hoody vm list` for it | `vm.events.streamAll` | `hoody vm events stream` |
| `hoody vm force adopt` | destructive | Adopt an orphaned VM's run | `vm.vms.forceAdopt` | `hoody vm force adopt my-resource` |
| `hoody vm force markdead` | destructive | Mark an orphaned VM's run as dead | `vm.vms.forceMarkDead` | `hoody vm force markdead my-resource` |
| `hoody vm get` | read | Show one VM: its state, create progress and any start error | `vm.vms.get` | `hoody vm get my-resource` |
| `hoody vm guestagent get` | read | Check a VM's guest agent | `vm.guestAgent.get` | `hoody vm guestagent get my-resource` |
| `hoody vm guestagent inventory get` | read | Show the guest's inventory, as its guest agent reports it | `vm.guestAgent.getInventory` | `hoody vm guestagent inventory get my-resource` |
| `hoody vm health` | read | Check the VM service's health | `vm.kit.getHealth` | `hoody vm health` |
| `hoody vm imports create` | write | Begin or resume a snapshot artifact upload under its sha256 and size | `vm.imports.create` | `hoody vm imports create <sha256> --bytes 10` |
| `hoody vm imports delete` | destructive | Delete a snapshot artifact or discard an unfinished upload | `vm.imports.delete` | `hoody vm imports delete <sha256>` |
| `hoody vm imports finalize` | write | Verify and publish a snapshot artifact once every part is uploaded | `vm.imports.finalize` | `hoody vm imports finalize <sha256>` |
| `hoody vm imports get` | read | Show one snapshot artifact, or how far its upload has got | `vm.imports.get` | `hoody vm imports get <sha256>` |
| `hoody vm imports list` | read | List snapshot artifacts in the import store, both published and still uploading | `vm.imports.list` | `hoody vm imports list` |
| `hoody vm imports upload` | write | Upload one part of a snapshot artifact, in order (bytes from --input or stdin) | `vm.imports.uploadPart` | `hoody vm imports upload <sha256> --part 0 --input ./local-file` |
| `hoody vm isos create` | write | Begin or resume an installer image upload under its sha256 and size | `vm.isos.create` | `hoody vm isos create <sha256> --bytes 10` |
| `hoody vm isos delete` | destructive | Delete an installer image or discard an unfinished upload | `vm.isos.delete` | `hoody vm isos delete <sha256>` |
| `hoody vm isos downloads delete` | destructive | Cancel a running image download, or remove the record of a finished one | `vm.isos.downloads.delete` | `hoody vm isos downloads delete <id>` |
| `hoody vm isos downloads get` | read | Show one installer image download and its progress | `vm.isos.downloads.get` | `hoody vm isos downloads get <id>` |
| `hoody vm isos downloads list` | read | List installer image downloads | `vm.isos.downloads.list` | `hoody vm isos downloads list` |
| `hoody vm isos downloads start` | write | Download an installer image from a URL in the background: poll `hoody vm isos downloads get <id>`. Any file becomes `ready`; only --sha256 checks it | `vm.isos.downloads.start` | `hoody vm isos downloads start --url https://example.com/installer.iso --sha256 <publisher-sha256>` |
| `hoody vm isos finalize` | write | Verify and publish an installer image once every part is uploaded | `vm.isos.finalize` | `hoody vm isos finalize <sha256>` |
| `hoody vm isos get` | read | Show one installer image, or how far its upload has got | `vm.isos.get` | `hoody vm isos get <sha256>` |
| `hoody vm isos list` | read | List installer images (ISO), both published and still uploading | `vm.isos.list` | `hoody vm isos list` |
| `hoody vm isos upload` | write | Upload one part of an installer image, in order (bytes from --input or stdin) | `vm.isos.uploadPart` | `hoody vm isos upload <sha256> --part 0 --input ./local-file` |
| `hoody vm keys press` | write | Press keys together in a running VM (up to 8, for example ctrl alt delete) | `vm.vms.pressKeys` | `hoody vm keys press my-resource --keys a --hold-ms 100` |
| `hoody vm list` | read | List the VMs in this computer, with their state | `vm.vms.list` | `hoody vm list --state running` |
| `hoody vm logs get` | read | Read the end of a VM's log | `vm.vms.getLogs` | `hoody vm logs get my-resource --source console --tail 200` |
| `hoody vm metrics` | read | Show the VM service's metrics in the Prometheus text format | `vm.kit.getMetrics` | `hoody vm metrics` |
| `hoody vm osinfo list` | read | List installable operating systems and the installer images published for them | `vm.osinfo.list` | `hoody vm osinfo list --arch x86_64` |
| `hoody vm pause` | write | Pause a running VM | `vm.vms.pause` | `hoody vm pause my-resource` |
| `hoody vm reset` | destructive | Reset a running VM at once, like pressing its reset button (unsaved work in the guest is lost) | `vm.vms.reset` | `hoody vm reset my-resource` |
| `hoody vm resume` | write | Resume a paused VM | `vm.vms.resume` | `hoody vm resume my-resource` |
| `hoody vm snapshots create` | write | Snapshot a VM that is not running: its disk, UEFI varstore and TPM state under a label | `vm.snapshots.create` | `hoody vm snapshots create my-resource --label my-label` |
| `hoody vm snapshots delete` | destructive | Delete a snapshot | `vm.snapshots.delete` | `hoody vm snapshots delete my-resource my-label` |
| `hoody vm snapshots export create` | write | Prepare a snapshot for download as one artifact, fetched in parts | `vm.snapshots.export.create` | `hoody vm snapshots export create my-resource my-label` |
| `hoody vm snapshots export delete` | destructive | Release a prepared snapshot export | `vm.snapshots.export.delete` | `hoody vm snapshots export delete my-resource my-label` |
| `hoody vm snapshots export get` | read | Download one part of a prepared snapshot export (save it with --out-file) | `vm.snapshots.export.getPart` | `hoody vm snapshots export get my-resource my-label --part 0 --out-file <out-file>` |
| `hoody vm snapshots list` | read | List a VM's snapshots | `vm.snapshots.list` | `hoody vm snapshots list my-resource` |
| `hoody vm snapshots restore` | destructive | Roll a VM that is not running back to a snapshot, replacing its disk, UEFI varstore and TPM state | `vm.snapshots.restore` | `hoody vm snapshots restore my-resource my-label` |
| `hoody vm start` | write | Start a VM. A refused start is reported in the VM's `error`: poll `hoody vm get <name>` until it reads Running or Failed | `vm.vms.start` | `hoody vm start my-resource` |
| `hoody vm stop` | write | Stop a VM gracefully: ask its guest to power down | `vm.vms.stop` | `hoody vm stop my-resource` |
| `hoody vm stop` | destructive | Force a VM to stop without waiting for its guest | `vm.vms.forceStop` | `hoody vm stop my-resource --force` |
| `hoody vm templates list` | read | List the templates VMs can be created from | `vm.templates.list` | `hoody vm templates list` |
| `hoody vm unidentifiedruns force markdead` | destructive | Mark an unidentified run as dead | `vm.unidentifiedRuns.forceMarkDead` | `hoody vm unidentifiedruns force markdead 4f1c9a2e7b3d5a60 --confirm-run 4f1c9a2e7b3d5a60` |
| `hoody vm unidentifiedruns list` | read | List VM runs that hold memory under no VM name | `vm.unidentifiedRuns.list` | `hoody vm unidentifiedruns list` |
| `hoody vm update` | write | Reconfigure a VM that is not running (memory, CPU count, disk size, display, CD-ROMs, port forwards, autostart, disk limits) | `vm.vms.update` | `hoody vm update my-resource --memory-mib 2048 --vcpus 2` |

