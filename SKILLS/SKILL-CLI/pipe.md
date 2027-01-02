> _**CLI skill · `pipe` namespace** · ~5,680 tokens · hoody-sdk v1.0.13_

# `pipe` — Zero-storage streaming HTTP transfers

## Purpose

A meeting point for two programs: a sender POSTs to a name, receivers GET the same name, and the bytes run through memory from one to the other. Nothing is stored, so there is no replay, no queue and no resume. A name exists only while somebody waits or sends on it.

## When to use

- Send a file or a stream from one computer to another without a third copy.
- Give the same bytes to up to 256 receivers at once.
- Get a file from a person or hand them one through a page in the browser (send page `/`: file, text or pasted image; receive link and QR).
- Show live video, a screen or a camera in a browser.

## When NOT to use

- Keep a file or give it by a lasting link → see `files`
- Ask an HTTP server for something → see `curl`
- Reach a server on another machine for longer → see `tunnel`

## Prerequisites

- Both sides use the same pipe URL and the same name. The other side has to come within 5 minutes, or within `wait` (1 to 3600 seconds).

## Capability URL

`https://{projectId}-{computerId}-pipe-{n}.{server}.computers.hoody.com`; one service runs per computer, so `n` is normally `1`. → See `SKILL-CLI.md § Proxy URLs`.

A service you host on a computer port (from any namespace, on a port the computer's own Hoody programs do not use) has the URL `https://{projectId}-{computerId}-http-<port>.{server}.computers.hoody.com`, or `-https-<port>` when the service itself serves TLS: no alias, firewall edit or proxy registration needed; access rules and capability-token gates still apply. Bind `0.0.0.0:<port>`; a loopback-only listener is also reached on default computers. Check the URL before you give it to anyone ("Give a checked link" under User-hosted services).

## Common workflows

`hoody pipe <command> --help` lists all flags; the Reference table does not.

### 1. Send a file from one computer to another

**Whoever can reach the pipe URL and knows the name can take the data, send in your place or watch.** Use a new random name for every transfer, never a word like `backup`. For private data put a password on the pipe URL first (`SKILL-CLI.md § Proxy URLs`, "How to gate").

**With a password on the pipe URL,** every process that contacts the pipe needs `HOODY_KIT_AUTH=password`, `HOODY_KIT_USER` and `HOODY_KIT_PASSWORD` in its environment, on both sides, the commands in the two terminals below too. Read the password from a private file on each machine, never write it into `--command`. A printed link does not sign anybody in: the person who opens it is asked for the password.

```bash
# 1. Where you are signed in; B is the id of the receiving computer
NAME="transfer-$(openssl rand -hex 8)"; KIT=$(hoody --computer "$B" pipe url get "$NAME" | cut -d/ -f1-3); echo "NAME=$NAME KIT=$KIT"
# 2. On the receiving computer, with those two values (no account sign-in needed; a pipe with a password needs that). It waits for the sender.
OUT=/data/big.img; [ ! -e "$OUT" ] && [ ! -e "$OUT.part" ] && hoody pipe receive "$NAME" --pipe-url "$KIT" --wait 600 --sha256 --out-file "$OUT.part" && mv -n "$OUT.part" "$OUT"
# 3. On the sending computer, within those 10 minutes
hoody pipe send "$NAME" /data/big.img --pipe-url "$KIT" --wait 600 --sha256
```

- `--sha256` on the receiver checks the data: `sha256 OK <hex>`, or exit 1 (the bad file is kept, so give it its real name only after that, as above). `send` exits 0 only when the transfer was confirmed as complete. A transfer that breaks starts again from the beginning, with a new name.
- `send` also takes `--text <s>`, stdin (`-`), `--from-cmd "<cmd>"`, `--from-tcp <host:port>` and `--from-unix <path>`; `receive` writes to stdout without `--out-file`, or to `--to-cmd "<cmd>"`, `--to-tcp`, `--to-unix`. The commands run without a shell: `sh -c "..."` for pipes. A failing `--from-cmd` command fails both sides. A failing `--to-cmd` command makes `receive` exit 1, but `send` can still exit 0: look at the receiver.
- Instead of `--pipe-url "$KIT"`: `hoody --computer "$B" pipe …` where you are signed in, or `HOODY_PIPE_URL` in the environment (it wins over `--computer`: unset it before you name a computer). On a computer itself its own pipe is `https://$HOODY_COMPUTER_PROJECT_ID-$HOODY_COMPUTER_ID-pipe-1.$HOODY_COMPUTER_PROXY_DOMAIN`.

From a third machine, with both computers' ids in `A` (has the file) and `B`:

```bash
(
F=/data/big.img; T=1400; NAME="transfer-$(openssl rand -hex 8)"      # T: a terminal number that is free on both
KIT=$(hoody --computer "$B" pipe url get "$NAME" | cut -d/ -f1-3); [ -n "$KIT" ] || exit 1
for X in "$B" "$A"; do hoody --computer "$X" terminal sessions create --terminal-id $T --exclusive --user root --shell /bin/bash || exit 1; done
run() { hoody --computer "$1" terminal commands run --terminal-id $T --timeout 86400 --no-wait --command "$2" -o json | jq -er .command_id; }
RB=$(run "$B" "mkdir -p $(dirname "$F") && [ ! -e $F ] && [ ! -e $F.part ] && hoody pipe receive $NAME --pipe-url $KIT --wait 600 --sha256 --out-file $F.part && mv -n $F.part $F") || exit 1
RA=$(run "$A" "hoody pipe send $NAME $F --pipe-url $KIT --wait 600 --sha256") || exit 1
result() { until R=$(hoody --computer "$1" terminal commands get "$2" --terminal-id $T -o json) && ! jq -e '.status == "queued" or .status == "running"' <<<"$R" >/dev/null; do sleep 10; done; jq '{status, exit_code, stdout}' <<<"$R"; [ "$(jq .exit_code <<<"$R")" = 0 ]; }
result "$A" "$RA"; result "$B" "$RB" && echo "INTACT on B: $F"      # B is the one that counts: it checked the sum
for X in "$A" "$B"; do hoody --computer "$X" terminal sessions delete $T -y; done      # the two terminals made above
)
```
Look first that B has the room (`hoody shell "$B" -- df -h /data`) and no `.part` file of that name (`hoody shell "$B" -- ls /data`): one that is there already is not yours to delete, take another name. After a later failure delete the `.part` file on B and start again. If the block stops before its last line, a terminal it made can be left over: `hoody --computer "$B" terminal sessions delete 1400 -y`, on A the same, but only one this block made (`SESSION_EXISTS` means it was there before).

### 2. One sender, many receivers

Everybody, the sender too, gives the same number of receivers (`-n 3`, at most 256); a different number is refused with 400. The transfer starts when all are there, and the slowest one sets the speed. One that drops out does not fail the transfer for the sender (only a status line `A receiver disconnected.`): check the copy on every receiver. On each of the three receiving machines `hoody pipe receive "$NAME" -n 3 --pipe-url "$KIT" --out-file copy.bin`, then `hoody pipe send "$NAME" data.bin -n 3 --pipe-url "$KIT"` (`NAME` and `KIT` as in workflow 1). Take a file name that is free on each receiver: a file that is there already is emptied before the sender arrives. For people who come and go use a live broadcast (workflow 6).

### 3. A page for a person

The person opens one link in the browser and clicks. Whoever opens a link first can use it, and a chat's link preview can already take the data of a receive, share or viewer link, so for private data set a password first (workflow 1). **The link holds the computer's ids:** by default whoever has it can open the terminal and the files too, and a password on `pipe` alone does not change that. Give it only to someone the person trusts with the whole computer, or close the tools first, after their yes (`SKILL-CLI.md § Proxy URLs`, "Close the tools"). A viewer link shows the screen, the camera together with the microphone, or the microphone alone of the person who shares: use a random name and tell them before they start. Never put a secret in `text`: it is part of the URL.

```bash
NAME="for-anna-$(openssl rand -hex 8)"
hoody --computer "$C" pipe url get "$NAME" --send      # they pick a file and click Send; you: hoody --computer "$C" pipe receive "$NAME" --wait 3600 --out-file from-anna.bin
hoody --computer "$C" pipe url get "$NAME" --receive --filename report.pdf      # they save what you send with: hoody --computer "$C" pipe send "$NAME" report.pdf --wait 3600
```

`pipe url get` only prints; it takes `-n`, `--filename`, `--text`, `--mode`, `--autostart`, `--wait`, `--sha256`, `--source`, `--audio`/`--no-audio`, `--surface`, `--quality`, `--fps`, `--live`, each only for the page that has it (tables below), and refuses a wrong value, except in `-n` and `--wait` of the plain link and of `--video`, and in `--wait` of `--ws`: check those yourself. To open the page in a browser here: `hoody pipe share [name]` (also prints the viewer link and its QR code; `--no-open` only prints; `-o json` gives `name`, `shareUrl`, `viewerUrl`), `hoody pipe receive <name> --browser`, `hoody pipe send [name] --browser`. With no browser to open, the link is printed and the command exits 0. A browser that opens a page sends none of the CLI's kit credentials: on a protected pipe use `send` and `receive` without `--browser`.

`<kit>` is the pipe URL; values are percent-encoded, a name part by part between its `/`.

| Page | Link | Parameters |
|---|---|---|
| Send | `<kit>/api/v1/pipe/?name=<name>&…` | `name` (absent: random), `n`, `text` (at most 100000 characters, selects text mode), `mode=file` or `text`, `filename` (at most 255 characters), `autostart=1` (sends on open; only with `text`) |
| Receive | `<kit>/api/v1/pipe/<name>?receive&…` | `n` (the sender's), `filename`, `autostart=1` (download starts on open), `wait` |
| Share | `<kit>/api/v1/pipe/<name>?share&…` | `source=screen`, `camera` or `audio`; `audio=1` or `0` (the screen's sound); `surface=monitor`, `window` or `browser` (offered first); `quality=low`, `medium` or `high` (480p, 720p, 1080p; default `medium`); `fps` (1–60, default 30); `n` viewers; `live=1` (starts at once, viewers come and go, `n` does not apply) |
| Video (the viewer of a share) | `<kit>/api/v1/pipe/<name>?video&…` | `n` (only above 1), `live=1`, `wait` |
| Progress | `<kit>/api/v1/pipe/<name>?progress` | none; takes no receiver slot |
| Send without JavaScript | `<kit>/api/v1/pipe/noscript?path=<name>&…` | `mode`, `wait`, `sha256=1` |

An invalid value falls back to the page's default, but on the receive, share and video pages an `n` above 256 becomes 256: both sides must name the same `n`, and a direct request above 256 is refused. Capture and picking a file always need the person's click. The receive page hands the download to the browser and cannot see whether it finished; the send page says Delivered only when it did.

### 4. Look at a transfer

```bash
hoody --computer "$C" pipe status "$NAME" -o json      # one answer
hoody --computer "$C" pipe progress stream "$NAME" -o ndjson --until complete,failed      # live, 30 minutes at most; exits 0 for a state you named
```

- Neither takes a receiver slot. Status fields: `state` (`idle`, `waiting`, `streaming`, `complete`, `failed`), `kind` (`pipe`, `ws`, `live` or null), `peers`, `transferId`, `hasSender`, `activeReceivers`, `totalReceivers`, `bytesTransferred`, `totalBytes`, `speed`, `eta`, `elapsed`, `reason`, `sha256`.
- Progress events are `state` (`idle`, `waiting`, `streaming`), `progress` (`bytesTransferred`, `totalBytes`) and at the end `done`, the only one that says how it ended: `state` is `complete`, or `failed` with a `reason`. A watcher who comes after the end gets no events (`204`) for up to 30 seconds and then those of an unused name. A sender that leaves before the pairing gives no `done`. A watch is closed after 30 minutes without one, also while the transfer goes on: look at the status and watch again.
- To look a transfer up after it ended, choose its id when you send: `send --transfer-id <id>`, then `pipe status "$NAME" --transfer-id <id>` (16 to 64 of `A-Z a-z 0-9 _ -`). It is kept for up to 10 minutes, less on a busy pipe. A receiver finds the id in the header `X-Hoody-Pipe-Transfer-Id`. An id in use is refused with 409, an unknown or expired one is 404.

### 5. Video in the browser

```bash
NAME="screencast-$(openssl rand -hex 8)"
hoody --computer "$C" pipe url get "$NAME" --video      # the player, for the browser; open it first
# On the machine whose screen it is. It sends the display until you stop it, to whoever has the name. :10 is display 10.
ffmpeg -f x11grab -video_size 1280x800 -i :10 -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -f webm - \
  | hoody --computer "$C" pipe send "$NAME" -
```

- WebM (VP8, VP9, AV1) and fragmented MP4 play while they arrive; an ordinary MP4 only once it has all arrived, at most 256 MB; MPEG-TS plays in VLC or mpv, not in the browser. With sound use `-c:a libvorbis`: Chromium does not play ffmpeg's default Opus sound while it streams.
- A video file, live for several viewers: `ffmpeg -re -i film.mp4 -c:v libvpx -deadline realtime -cpu-used 8 -b:v 2M -c:a libvorbis -f webm -` in place of the screen (`-re` sends at playing speed), into `hoody --computer "$C" pipe send "$NAME" - --live`. Give the person the viewer link `<kit>/api/v1/pipe/<name>?video&live=1` under the computer's full address, never one with `localhost`.
- The desktop of a person's own Linux machine is mostly display `:0`. When ffmpeg fails at once (a wrong display number), the empty transfer still counts as complete: read what ffmpeg says.
- A media player (`mpv "<the same URL>"`) gets the raw stream; start it before the sender. For a browser and a player together use 2 receivers everywhere (workflow 2).

### 6. Live broadcast

It starts at once with nobody watching; up to 256 viewers join and leave while it runs, and each gets the stream from then on. What is sent while nobody watches is lost. Anybody with the name can watch, and logs often hold secrets, so use a random name.

```bash
NAME="log-$(openssl rand -hex 8)"; echo "$NAME"
tail -f app.log | hoody --computer "$C" pipe send "$NAME" - --live
hoody --computer "$C" pipe receive "$NAME" --live      # a viewer; in a browser, for video: hoody --computer "$C" pipe url get "$NAME" --video --live
```

- Not together with `n` above 1, `sha256`, `ws` or a form upload (400).
- A viewer more than 8 MiB behind, or taking nothing for 60 s, is cut: its body ends with an error. When the sender ends cleanly, viewers get up to 60 s to finish; when it drops or is silent for 5 minutes, all are cut.
- WebM viewers join at the next keyframe, so players can decode it. Viewers get the header `X-Hoody-Pipe-Live: 1`, but not the sender's file name, `X-Piping` or `X-Hoody-Pipe`.
- The sender can hold the name with the header `X-Hoody-Pipe-Sender-Key` (16 to 128 of `A-Z a-z 0-9 _ -`): while it streams and for one hour after, a send without that key gets 403. Viewers never need it. `-H "X-Hoody-Pipe-Sender-Key: $KEY"`.

### 7. Two-way: messages, or one TCP connection

**Whoever joins the name first gets what the other side offers (a database, a shell):** use a random name, and put a password on the pipe URL first (workflow 1). To reach a server for more than one connection use `tunnel`.

```bash
# On the machine that has the server
hoody pipe forward "$NAME" --ws --connect 127.0.0.1:5432 --pipe-url "$KIT"
# On the machine that wants it; a client must connect to port 15432 within 5 minutes of the start of the first command
hoody pipe forward "$NAME" --ws --listen 127.0.0.1:15432 --pipe-url "$KIT"
```

- `hoody pipe connect "$NAME" --pipe-url "$KIT"` on both sides passes stdin of one to stdout of the other as messages; `--text` makes each line one message, `--keep-open` stays after stdin ends. Exit codes: 0 on a normal close, **and also when the other side just vanished** (stderr then says `closed 1001`: the messages can be incomplete); 130 on Ctrl-C, 143 on SIGTERM, 1 otherwise.
- `forward` without `--ws` takes two names (send path, then receive path; the other side the other way round) and keeps an idle tunnel open by itself (`--keepalive-ms`, default 240000, below 300000; `0` turns it off, and the tunnel then closes after 5 idle minutes). If a pipe ends in any other way, the local connection is closed.

Messages pass both ways, at most 1 MiB each. What the first peer sends is held (4096 messages, 2 MiB) until the second arrives (`wait`, default 300 s, then close `4408`). A reader more than 2 MiB behind closes the pair with `1013`; a dropped peer arrives as `1001`.

## Quirks & gotchas

- Names: at most 1024 characters as sent (percent-encoded), else 414. Not usable: `help`, `noscript`, `favicon.ico`, `robots.txt`, `health`, `metrics` and an empty name; the SDK and the CLI refuse them before sending. Control characters, backslashes, encoded slashes (`%2F`, `%5C`) and a lone `%` are refused with 400; send a literal `%` as `%25`. A name is not decoded: `%41` is not `A`.
- Health and metrics are at `/api/v1/pipe/health` and `/api/v1/pipe/metrics` only.
- An active transfer that is idle for 5 minutes is ended. A waiting sender gets `[INFO] Still waiting for receivers to connect.` every 5 s; one that leaves while it waits frees the name within about 5 s. At most 1000 pending and 1000 active transfers.
- The sender's `Content-Type`, `X-Piping` and `X-Hoody-Pipe` (at most 8 KiB each) reach the receivers, for example to pass a build number along: `send … -H 'X-Hoody-Pipe: build-id=42'`, read with `receive … --headers` (on stderr). HTML, SVG and JavaScript types arrive as `text/plain`. There is normally no `Content-Length`, so a download shows no total size.
- Each receiver chooses how a browser treats the data: `--filename <name>` or `--download` makes it a saved file (and overrides the sender's name), `--inline` removes `Content-Disposition` even when the sender set it. `--filename` together with `--inline` is refused.
- `?video`, `?receive` and `?share` give a page only to a browser (`Accept: text/html`); any other program, a link preview too, is a receiver and gets the data. The player takes one receiver slot.
- The player never skips without `live`: it buffers at most 45 s ahead plus 256 MB, so a long recording sent much faster than it plays can be cut off by the 5 minute idle limit. With `live` it may jump to the newest part. The next stream sent to the same name replaces the one in the player at once.
- The share page needs a Chromium-based browser over HTTPS. Without `live` the stream starts when all `n` viewers have opened the link, and ends when they do not come within 5 minutes or all have left. Stop, or the browser's own stop-sharing control, ends it; starting again uses the same name.
- A form upload (`multipart/form-data`): the first file part is sent on with its name and type; other fields and further files are dropped without an error. With no file part, the first field named `input_text` is sent as text.
- Two transfers cannot share a name: while one runs, a second sender or receiver is refused. A name holds either a transfer, a live broadcast or a WebSocket pair.
- `send` in detail: without a confirmed end it prints `Error: <the reason>` and exits 1, for example `Timed out waiting for receivers.`; with `-o json`, stderr gets `{"kind":"complete","status":200}` or `{"kind":"failed","status":…,"message":…}`. `--no-progress` hides the status lines. When a `--from-cmd` command fails, the upload is cut and the receiver fails too.
- `receive` in detail: a write error such as a full disk exits 1, and an output that cannot be opened exits 1 at once. An existing file given to `--out-file` is emptied at once, before a sender comes: give a new name. When the reader of its stdout leaves early (`| head -c 1`) the download stops, and with `--sha256` that exits 1 as not checked.
- A `--from-unix` socket that sends and closes right after accepting can be lost (connection reset): read it with `--from-cmd "socat - UNIX-CONNECT:<path>"` instead.

## Common errors

- 400 — a running transfer or another sender already has the name, a different `n`, all receiver slots taken, `n` above 256, a reserved name, forbidden characters, a request header `Service-Worker` (receiver) or `Content-Range` (sender).
- 403 — a send on a name that a live sender holds with its key.
- 405 — transfer names accept GET, POST, PUT and OPTIONS. `HEAD` works on health, metrics, the send page, `noscript` and `help`; on a name only with `?status` (without `?video`), so the receive, share, video and progress pages answer it with 405.
- 408 — a receiver whose `wait` passed. `Timed out waiting for sender.`: nobody sends. `Timed out waiting for receivers.`: some of the `n` receivers never came. A sender has already had its 200 and learns of a timeout only from the `[ERROR]` line in its body.
- 409 — the name is used in another way: `This name is in use by a live stream.` (add `live` to watch it), `This name is in use by a normal transfer.`, a WebSocket pair is on it (or already has two peers, or another subprotocol); or `Transfer id already in use.`
- 414 — the name is over 1024 characters.
- 426 — `?ws` without a WebSocket upgrade.
- 429 — a limit is reached: pending or active transfers, 50 watchers of `?progress` on one name (500 watched names), 100 live streams, 256 viewers of one, 4096 viewers in all, 500 WebSocket pairs, 1000 held names. An ordinary sender reads it as `[ERROR] Server at maximum active transfer capacity. Try again later.` in its body.

## Related namespaces

- `files` — keep a file, or give it by a lasting link.
- `tunnel` — reach a server on another machine for longer.
- `curl` — ask an HTTP server.
- `terminal`, `exec` — run the commands on the other computer.

## Reference

### `hoody pipe` (7) — Named pipes for streaming data between clients

| Command | Category | Summary | SDK Link | Example |
|---|---|---|---|---|
| `hoody pipe cheatsheet get` | read | Print the server-rendered curl cheatsheet for sending and receiving | `pipe.kit.getCheatsheet` | `hoody pipe cheatsheet get -c <computerId>` |
| `hoody pipe health` | read | Service health check | `pipe.kit.getHealth` | `hoody pipe health -c <computerId>` |
| `hoody pipe metrics` | read | Prometheus metrics for the pipe kit | `pipe.kit.getMetrics` | `hoody pipe metrics -c <computerId>` |
| `hoody pipe open` | action | Open the Pipe kit page in your browser |  | `hoody pipe open [index] [--view progress --path NAME] [--url]` |
| `hoody pipe receive` | read | Receive the data a sender is streaming to a pipe path | `pipe.receive` | `hoody pipe receive myfile -c <computerId>` |
| `hoody pipe send` | action | Stream data to a pipe path for the receiver(s) to pull | `pipe.send` | `hoody pipe send myfile report.pdf -c <computerId>` |
| `hoody pipe status` | read | One snapshot of a pipe name (?status, takes no receiver slot): state, sender, receivers, bytes | `pipe.getStatus` | `hoody pipe status myfile -c <computerId>` |

