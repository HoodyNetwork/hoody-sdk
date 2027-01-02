> _**HTTP skill · `egress` namespace** · ~2,679 tokens · hoody-sdk v1.0.13_

# `egress` — the computer's outbound HTTP proxy

## Purpose

An HTTP proxy that every standard computer already runs. A program that uses the computer's egress address as its proxy goes out to the internet from the computer. Set an *upstream* (a rented proxy, or the person's own machine) and the same address goes out from there. **Only programs that use the egress address are affected; everything else on the computer still goes out directly.**

## When to use

- Give a scraper or another program a certain public address, through a rented SOCKS5 or HTTP proxy.
- Go online with the address of the person's own machine (a local exit).

## When NOT to use

Showing a local service to the internet → `tunnel`. Blocking traffic → firewall rules (`api`). It is no way in: a request for a path of its own answers 404 and is never passed on.

## Prerequisites

- A running computer; nothing to install or start. `GET /api/v1/egress/health` answers when it is there; a failure can also mean that it is overloaded.
- **A local exit** also needs the computer's `tunnel` kit and an account login on the person's machine. Where access rules guard `tunnel` or `egress`, pass the credential to `hoody egress local start` (`--kit-auth password --kit-user <name>`, or `--kit-auth token` or `jwt` with `--kit-token <value>`). The command sends it as a header: a rule that reads a query parameter refuses it, also with `--no-verify`. The SDK's `startLocalExit` can send one. Programs that use the proxy cannot send a query parameter either: where such a rule guards `egress`, they need a password or IP group with access to it.

## Capability URL

`https://{projectId}-{computerId}-egress-1.{server}.computers.hoody.com`, used as proxy address with `:443` at the end. **Whoever has it can go online through the computer, or through your upstream, and can change or remove that upstream.** Before you share it or set an upstream while others can reach the computer, put a password group on `egress` (`SKILL-HTTP.md § Proxy URLs`, "How to gate"); that leaves the computer's other addresses as they are. Clients then send it as a header to the proxy: `curl --proxy-header 'Authorization: Basic …'`; `--proxy-user` does not work. A program that only reads `https_proxy` (workflow 1) cannot send that header and is refused with `401`: do not take the password away for it, ask the person. An IP group for its machine's public address, with access to `egress`, lets it in beside the password.

## Common workflows

### 1. Send a program's requests through a rented proxy

A new upstream replaces the one that is there, and its password cannot be read back: look first, and if one is set that is not yours, ask the person.

```bash
EGRESS="https://${P}-${C}-egress-1.${N}.computers.hoody.com"      # P, C, N: project id, computer id, server name (GET /api/v1/computers/{id})
curl -sSf "$EGRESS/api/v1/egress/upstream" | jq -e '.enabled == false' &&      # not true: somebody's upstream is there, ask
# upstream.txt (mode 0600) holds one line: socks5h://user:pass@proxy.example.com:1080
curl -sSf -X PUT --data-binary @upstream.txt "$EGRESS/api/v1/egress/upstream" | jq -e '.state == "active"' &&      # not active: no request gets through, see Quirks
curl -sSf https://ip.hoody.com | jq -er .data.ip &&                   # this machine's own address
curl -sSf -x "$EGRESS:443" https://ip.hoody.com | jq -er .data.ip &&      # must now be the proxy's address
https_proxy="$EGRESS:443" http_proxy="$EGRESS:443" ./scraper.sh      # curl, pip, npm, git and most tools read these
# Undo (deletes the upstream): GET it first, it must still be yours
# curl -sSf --noproxy '*' -X DELETE "$EGRESS/api/v1/egress/upstream"
```

- `socks5h` lets the proxy look up names; `socks5` looks them up on the computer; `http` and `https` are HTTP proxies.
- Without an upstream the same address goes out with the computer's own IP.
- **In a browser on the person's own device the proxy fields do not work with it:** use a PAC file that returns `HTTPS <host>:443`. Hoody's own browser takes the address as its proxy setting (`browser`, workflow 5, step 1).

### 2. Go online with the address of the person's own machine

Run it on that machine (their own device). **While it runs, anyone who has the computer's egress address uses that internet connection:** only when the person asked for it, and with a password group on `egress` if others can reach the computer.

It cannot be started over HTTP: use the CLI (`hoody egress local start`) or the SDK (`startLocalExit`) on that machine. `GET /api/v1/egress/upstream` then shows scheme `socks5h`, host `127.0.0.1`.

- **Only the ports 80 and 443 and public addresses are reached.** More ports: `hoody egress local start --allow-ports 80,443,22` (the list replaces the default). Never open private addresses or all ports (`--allow-private`, `--allow-ports "*"`) without access rules on `egress`: private addresses are the home network and the services on that machine, and others would get in.
- **It refuses to start when an upstream is there** (`local exit: this computer already has an upstream`). Taking over (`--replace-upstream`) deletes that one with its password, and afterwards the computer goes back to its own address, not to the old proxy: only when the person says so.
- **If it died without clearing up, every request through egress fails.** Read the upstream; only if it is `socks5h` on `127.0.0.1` and no other exit runs, disable it (workflow 1, Undo).

### 3. An upstream that ends by itself

```bash
curl -sSf "$EGRESS/api/v1/egress/upstream" | jq -e '.enabled == false' &&      # not true: somebody's upstream is there, ask
LEASE_ID=$(curl -sSf -X PUT --data-binary @upstream.txt "$EGRESS/api/v1/egress/upstream?lease=60" | jq -er .lease.id) &&
curl -sSf -X POST "$EGRESS/api/v1/egress/upstream/renew?lease_id=$LEASE_ID"      # another 60 seconds; repeat before the time is up
```

5 to 3600 whole seconds. Without a renewal in time the computer goes back to its own address, also after a restart. A leased upstream replaces a lasting one for good.

## Quirks & gotchas

- **When the upstream fails, requests fail; they never go out directly instead.** `state: "active"` only says that the address was accepted, not that the proxy answers. `unavailable` (with `enabled: true`): the address is refused, cannot be resolved or read, and every request gets a 502 until it is fixed or disabled; a DNS failure heals by itself. `direct` (with `enabled: false`): none set. An old kit answers without `state`: then go by `enabled`.
- **A set that is refused with 400 changes nothing.** A set that is accepted works within about a second and stays after a restart.
- **The password never comes back,** only `auth: true`. An upstream without a password can be set again from what you read before.
- **Without an upstream only public IPv4 addresses are reached** (`403 destination not permitted`), and nothing turns that off. An IPv6 address as target is refused always. The upstream itself must be a public address too; only a SOCKS upstream on `127.0.0.1` is allowed, which is what a local exit sets up.
- **`egress-1`, `egress-2`, … are the same proxy with the same upstream;** only the access rules are separate per number. No number means 1.
- HTTPS goes through as a `CONNECT` tunnel: the kit does not see inside. Request hooks do not apply to egress.
- **The setting is kept in the file named by `config_path`.** A line written there that cannot be read is ignored while an upstream works; one that is only refused for now takes over as soon as it is accepted.
- The body of a set is plain text, one URL (`#` lines are left out), at most 4096 bytes, with `Content-Length`. `POST` does the same as `PUT`; an empty body disables. A raw `DELETE` clears whatever is set, whoever set it.

## Common errors

- `400 Invalid upstream URL` (or another scheme), `Upstream destination not permitted` (not a public address), `Upstream unresolvable` (name not found in time, try again), `Invalid lease: give whole seconds from 5 to 3600`, `A lease needs an upstream URL`, `Missing or invalid lease_id`, `Failed to read body`, `Body must be UTF-8`.
- `502 configured upstream proxy is unavailable`: see the first quirk. A 502 without a body while `state` is `active`: the upstream does not answer (wrong password, down, or a local exit that died), or the target cannot be reached.
- `403 destination not permitted`: the target is not a public IPv4 address. Another client or a retry does not help.
- `409 No upstream lease with this id is in force`: it ran out or was replaced. Look first which upstream is set now (`GET /api/v1/egress/upstream`): another one is somebody else's, and setting yours would replace it, so ask. Set yours again only when none is there and it is still wanted.
- `404 {"error":"not found"}`: the request went to the proxy as if it were a website; use the address as a proxy. A `400` without text: an `https://` URL sent without `CONNECT`, a plain-text connection to the TLS port, or a broken request.
- `405` wrong method (the health route: `Allow: GET, HEAD`), `411 Missing Content-Length`, `413 Body too large`, `408` headers too slow, `503` too many connections, `500 Failed to write config` or `Failed to read config` (the old setting stays).

## Related namespaces

`tunnel` for the other direction (a local service through the computer). `computers.proxy` for access rules on this address. `proxy.aliases` for an address without the computer id: one more public way in, so only with rules on `egress` already set. `api` for firewall rules; its `firewall/egress` routes filter packets and have nothing to do with this proxy.

## Reference

### `kit` (1) — egress

| Method | Summary | Params |
|--------|---------|--------|
| `GET /api/v1/egress/health` | Service health check |  |

### `upstream` (5) — Upstream proxy the computer's egress chains through

| Method | Summary | Params |
|--------|---------|--------|
| `DELETE /api/v1/egress/upstream` | Disable upstream |  |
| `GET /api/v1/egress/upstream` | Get upstream status |  |
| `POST /api/v1/egress/upstream/renew` | Renew the upstream lease | `?lease_id*` |
| `PUT /api/v1/egress/upstream` | Set upstream | `?lease` `body*:text/plain` |
| `POST /api/v1/egress/upstream` | Set upstream | `?lease` `body*:text/plain` |

**Param notes:**

- `lease_id` — The `lease.id` returned when the upstream was set
- `lease` — Lease the upstream for this many seconds. The service disables the upstream (as `DELETE` does) unless the lease is renewed before then with `POST /api/v1/egress/upstream/renew`. For an upstream that only works while its client is alive, such as the loopback exit `hoody egress local start` installs.

