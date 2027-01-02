> _**SDK skill · `egress` namespace** · ~3,549 tokens · hoody-sdk v1.0.13_

# `egress` — the computer's outbound HTTP proxy

## Purpose

An HTTP proxy that every standard computer already runs. A program that uses the computer's egress address as its proxy goes out to the internet from the computer. Set an *upstream* (a rented proxy, or the person's own machine) and the same address goes out from there. **Only programs that use the egress address are affected; everything else on the computer still goes out directly.**

## When to use

- Give a scraper or another program a certain public address, through a rented SOCKS5 or HTTP proxy.
- Go online with the address of the person's own machine (a local exit).

## When NOT to use

Showing a local service to the internet → `tunnel`. Blocking traffic → firewall rules (`api`). It is no way in: a request for a path of its own answers 404 and is never passed on.

## Prerequisites

- A running computer; nothing to install or start. `client.egress.kit.getHealth()` answers when it is there; a failure can also mean that it is overloaded.
- **A local exit** also needs the computer's `tunnel` kit and an account login on the person's machine. Where access rules guard `tunnel` or `egress`, pass the credential as `kitAuth`. For a rule that reads a query parameter give `{ type: 'token', value, param: '<name>' }` and turn the exit check off (`verify: false`), which can send only headers. Programs that use the proxy cannot send a query parameter either: where such a rule guards `egress`, they need a password or IP group with access to it.

## Capability URL

`https://{projectId}-{computerId}-egress-1.{server}.computers.hoody.com`, used as proxy address with `:443` at the end. **Whoever has it can go online through the computer, or through your upstream, and can change or remove that upstream.** Before you share it or set an upstream while others can reach the computer, put a password group on `egress` (`SKILL-SDK.md § Proxy URLs`, "How to gate"); that leaves the computer's other addresses as they are. Clients then send it as a header to the proxy: `curl --proxy-header 'Authorization: Basic …'`; `--proxy-user` does not work. A program that only reads `https_proxy` (workflow 1) cannot send that header and is refused with `401`: do not take the password away for it, ask the person. An IP group for its machine's public address, with access to `egress`, lets it in beside the password.

## Common workflows

### 1. Send a program's requests through a rented proxy

A new upstream replaces the one that is there, and its password cannot be read back: look first, and if one is set that is not yours, ask the person.

```typescript
const before = (await client.egress.upstream.get()).data!;
if (before.enabled) throw new Error(`somebody's upstream is there: ${before.host}`);      // ask
await client.egress.upstream.set('socks5h://user:pass@proxy.example.com:1080');
const s = (await client.egress.upstream.get()).data!;      // s.state must be 'active'
const proxyUrl = `https://${P}-${C}-egress-1.${N}.computers.hoody.com:443`;      // P, C, N: project id, computer id, server name
// Give proxyUrl to any client that can use a proxy, and check the address:
// curl -x "$proxyUrl" https://ip.hoody.com | jq -r .data.ip
// Undo (deletes the upstream), after a look that it is still yours:
// await client.egress.upstream.disable();
```

- `socks5h` lets the proxy look up names; `socks5` looks them up on the computer; `http` and `https` are HTTP proxies.
- Without an upstream the same address goes out with the computer's own IP.
- **In a browser on the person's own device the proxy fields do not work with it:** use a PAC file that returns `HTTPS <host>:443`. Hoody's own browser takes the address as its proxy setting (`browser`, workflow 5, step 1).

### 2. Go online with the address of the person's own machine

Run it on that machine (their own device). **While it runs, anyone who has the computer's egress address uses that internet connection:** only when the person asked for it, and with a password group on `egress` if others can reach the computer.

```typescript
import { HoodyClient, startLocalExit } from 'hoody-sdk';      // not from 'hoody-sdk/egress'
const hoody = new HoodyClient({ token });      // the account client; pass baseURL when the account is on another deployment
const { data } = await hoody.api.computers.get(C);
const exit = await startLocalExit({ client: hoody, computer: { id: C, project_id: data!.project_id, server_name: data!.server_name ?? null } });
console.log(exit.proxyUrl, exit.verification?.exitIp, exit.verification?.matches);      // matches: it is this machine's address
// at the end: const report = await exit.stop();      clears the upstream; look at the report
```

- **Only the ports 80 and 443 and public addresses are reached.** More ports: `policy: { allowPorts: [80, 443, 22] }` (the list replaces the default). Never open private addresses or all ports (`blockPrivate: false`, `allowPorts: '*'`) without access rules on `egress`: private addresses are the home network and the services on that machine, and others would get in.
- **It refuses to start when an upstream is there** (`local exit: this computer already has an upstream`). Taking over (`replaceExistingUpstream: true`) deletes that one with its password, and afterwards the computer goes back to its own address, not to the old proxy: only when the person says so.
- **If it died without clearing up, every request through egress fails.** Read the upstream; only if it is `socks5h` on `127.0.0.1` and no other exit runs, disable it (workflow 1, Undo).

### 3. An upstream that ends by itself

```typescript
if ((await client.egress.upstream.get()).data!.enabled) throw new Error("somebody's upstream is there");      // ask
const set = await client.egress.upstream.set('socks5h://user:pass@proxy.example.com:1080', { lease: 60 });
await client.egress.upstream.renewLease({ lease_id: set.data!.lease!.id });      // another 60 seconds; repeat before the time is up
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
- `exit.stop()` reports what it did: it keeps the tunnel open when it could not make sure that the upstream is cleared, and says `upstreamHandedOver` when another exit has taken over. `onSessionLost` tells when the tunnel dropped. `upstream.set('')` is the same as disable.
- The API address comes from `baseURL`, else `HOODY_BASE_URL` / `HOODY_API_URL`, else the SDK's default. `startLocalExit` throws when it is missing, a localhost or an IP address.

## Common errors

- `400 Invalid upstream URL` (or another scheme), `Upstream destination not permitted` (not a public address), `Upstream unresolvable` (name not found in time, try again), `Invalid lease: give whole seconds from 5 to 3600`, `A lease needs an upstream URL`, `Missing or invalid lease_id`, `Failed to read body`, `Body must be UTF-8`.
- `502 configured upstream proxy is unavailable`: see the first quirk. A 502 without a body while `state` is `active`: the upstream does not answer (wrong password, down, or a local exit that died), or the target cannot be reached.
- `403 destination not permitted`: the target is not a public IPv4 address. Another client or a retry does not help.
- `409 No upstream lease with this id is in force`: it ran out or was replaced. Look first which upstream is set now (`egress.upstream.get`): another one is somebody else's, and setting yours would replace it, so ask. Set yours again only when none is there and it is still wanted.
- `404 {"error":"not found"}`: the request went to the proxy as if it were a website; use the address as a proxy. A `400` without text: an `https://` URL sent without `CONNECT`, a plain-text connection to the TLS port, or a broken request.
- `405` wrong method (the health route: `Allow: GET, HEAD`), `411 Missing Content-Length`, `413 Body too large`, `408` headers too slow, `503` too many connections, `500 Failed to write config` or `Failed to read config` (the old setting stays).

## Related namespaces

`tunnel` for the other direction (a local service through the computer). `computers.proxy` for access rules on this address. `proxy.aliases` for an address without the computer id: one more public way in, so only with rules on `egress` already set. `api` for firewall rules; its `firewall/egress` routes filter packets and have nothing to do with this proxy.

## Reference

**Accessor:** `client.egress`  |  **Import:** `import * as egress from 'hoody-sdk/egress'`

Every `…Response` type here, and `ApiResponse<T>`, is the envelope `{ statusCode: number; message: string; data: T }`: read the payload from `.data`. Signatures list only the operation's own parameters. Kit methods also take `_templateVars` — `{ projectId?, computerId?, serviceIndex?, serverName? }` (`server` is the older spelling of `serverName`, which wins when both are set), which retargets the call — as a positional argument these signatures omit, and the per-call transport options `signal`, `timeoutMs`, `retries`, `retryDelayMs`, `retryOnStatuses`, `rawResponse`, `responseType`, `authRetry`, `middlewareContext`, `headers` (extra request headers for this call; `Authorization`, `X-Hoody-Client-ID` and `X-Hoody-Client-Name` are set by the client and are refused with a `TypeError` before the call is sent: configure the token on the client, a kit credential as `kitAuth` on `withComputer()` or the client config (`middlewareContext.kitAuth` replaces the client's `kitAuth` for one call), and use another client for another identity), `cache` (ignored here: only an `api` GET is cached, never a GET to a kit host), `responseIsFinal` (`true`: never sent again once it may have reached the server), `keyedInProgressWait` (`false`: a 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is the answer, not asked again), `redactBodyKeys` (body keys whose values an ApiError shows as [REDACTED]) and `maxResponseBytes` (a response body over this many bytes is refused with code RESPONSE_TOO_LARGE, and reading stops) (no `_realm`: that one is control-plane only). When the signature shows an options object (`options?: object` is one that takes the transport options only), the transport options go inside it and `_templateVars` is the argument right after it. When it does not, `_templateVars` is the next argument and the transport options an object after that — so pass `undefined` for the target you are not overriding: `method(…, undefined, { timeoutMs: 5000 })`. A signature that shows `_templateVars` itself keeps the argument order it displays.

**Reading a method.** The signature gives each parameter's type and optionality (`name?:` is optional). Tables omit undescribed parameters unless a row adds wire spelling or requiredness information. `data` is the request body. Where a **Body:** line is shown, `field*` marks a required field. A method that shows no **Returns:** returns the response type named after it, the words after `client.` joined in PascalCase plus `Response`: `client.egress.kit.getHealth()` returns `Promise<EgressKitGetHealthResponse>`.

### `client.egress.upstream` (4) — Upstream proxy the computer's egress chains through

#### `disable` — Disable upstream

```typescript
client.egress.upstream.disable()
```

**HTTP:** `DELETE /api/v1/egress/upstream`
**CLI:** `hoody egress upstream disable`

---

#### `get` — Get upstream status

```typescript
client.egress.upstream.get()
```

**HTTP:** `GET /api/v1/egress/upstream`
**CLI:** `hoody egress upstream get`

---

#### `renewLease` — Renew the upstream lease

```typescript
client.egress.upstream.renewLease(options: { lease_id: string })
```

| Parameter | In | Description |
|---|---|---|
| `lease_id` | query | The `lease.id` returned when the upstream was set |

**HTTP:** `POST /api/v1/egress/upstream/renew`
**CLI:** `hoody egress upstream lease renew <lease-id>`

---

#### `set` — Set upstream

```typescript
client.egress.upstream.set(data: string, options?: { lease?: number })
```

| Parameter | In | Description |
|---|---|---|
| `lease` | query | Lease the upstream for this many seconds. The service disables the upstream (as `DELETE` does) unless the lease is renewed before then with `POST /api/v1/egress/upstream/renew`. For an upstream that only works while its client is alive, such as the loopback exit `hoody egress local start` installs. |

**HTTP:** `PUT /api/v1/egress/upstream`
**CLI:** `hoody egress upstream set <url>`

---

### `client.egress.kit` (1) — egress

#### `getHealth` — Service health check

```typescript
client.egress.kit.getHealth()
```

**HTTP:** `GET /api/v1/egress/health`
**CLI:** `hoody egress health`

