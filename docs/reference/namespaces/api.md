# `api` — 565 methods

**Version:** 1.0.13
**Accessor:** `client.api`

```typescript
import * as api from 'hoody-sdk/api';
```

---

## `client.api.abuseNotices` (5 methods)

### `get`

**GET** `/api/v1/abuse-notices/{id}`

Read one notice with every message

```typescript
client.api.abuseNotices.get(id: string): Promise<ApiAbuseNoticesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiAbuseNoticesGetResponse`

**CLI:** `hoody abusenotices get`

---

### `list`

**GET** `/api/v1/abuse-notices`

List notices Hoody sent you about your servers

```typescript
client.api.abuseNotices.list(options?: { page?: number; limit?: number }): Promise<ApiAbuseNoticesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query |  |
| `limit` | `number` | No | query |  |

**Returns:** `ApiAbuseNoticesListResponse`

**CLI:** `hoody abusenotices list`

---

### `listAll`

**GET** `/api/v1/abuse-notices`

List notices Hoody sent you about your servers (collect all pages)

```typescript
client.api.abuseNotices.listAll(options?: { page?: number; limit?: number }): Promise<NonNullable<ApiAbuseNoticesListResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query |  |
| `limit` | `number` | No | query |  |

**Returns:** `NonNullable<ApiAbuseNoticesListResponse['data']>[number][]`

---

### `listIterator`

**GET** `/api/v1/abuse-notices`

List notices Hoody sent you about your servers (async iterator)

```typescript
client.api.abuseNotices.listIterator(options?: { page?: number; limit?: number }): AsyncIterableIterator<NonNullable<ApiAbuseNoticesListResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query |  |
| `limit` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<ApiAbuseNoticesListResponse['data']>[number]>`

---

### `reply`

**POST** `/api/v1/abuse-notices/{id}/messages`

Reply to a notice

```typescript
client.api.abuseNotices.reply(id: string, data: ApiAbuseNoticesReplyRequest): Promise<ApiAbuseNoticesReplyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiAbuseNoticesReplyRequest` | Yes | body |  |

**Returns:** `ApiAbuseNoticesReplyResponse`

**CLI:** `hoody abusenotices reply`

---

## `client.api.activity` (4 methods)

### `getStats`

**GET** `/api/v1/users/auth/activity/stats`

Get activity stats

```typescript
client.api.activity.getStats(options?: { realm_id?: string }): Promise<ApiActivityGetStatsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Filter by realm ID |

**Returns:** `ApiActivityGetStatsResponse`

**CLI:** `hoody activity stats`

---

### `list`

**GET** `/api/v1/users/auth/activity`

Get activity logs

```typescript
client.api.activity.list(options?: { page?: number; limit?: number; start_date?: string; end_date?: string; errors_only?: boolean; min_status?: number; max_status?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; realm_id?: string }): Promise<ApiActivityListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number |
| `limit` | `number` | No | query | Results per page |
| `start_date` | `string` | No | query | Filter logs after this date |
| `end_date` | `string` | No | query | Filter logs before this date |
| `errors_only` | `boolean` | No | query | Show only errors (status &gt;= 400) |
| `min_status` | `number` | No | query | Minimum status code |
| `max_status` | `number` | No | query | Maximum status code |
| `method` | `"GET" \| "POST" \| "PUT" \| "PATCH" \| "DELETE"` | No | query | Filter by HTTP method |
| `realm_id` | `string` | No | query | Filter by realm ID |

**Returns:** `ApiActivityListResponse`

**CLI:** `hoody activity list`

---

### `listAll`

**GET** `/api/v1/users/auth/activity`

Get activity logs (collect all pages)

```typescript
client.api.activity.listAll(options?: { page?: number; limit?: number; start_date?: string; end_date?: string; errors_only?: boolean; min_status?: number; max_status?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; realm_id?: string }): Promise<NonNullable<ApiActivityListResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number |
| `limit` | `number` | No | query | Results per page |
| `start_date` | `string` | No | query | Filter logs after this date |
| `end_date` | `string` | No | query | Filter logs before this date |
| `errors_only` | `boolean` | No | query | Show only errors (status &gt;= 400) |
| `min_status` | `number` | No | query | Minimum status code |
| `max_status` | `number` | No | query | Maximum status code |
| `method` | `"GET" \| "POST" \| "PUT" \| "PATCH" \| "DELETE"` | No | query | Filter by HTTP method |
| `realm_id` | `string` | No | query | Filter by realm ID |

**Returns:** `NonNullable<ApiActivityListResponse['data']>[number][]`

---

### `listIterator`

**GET** `/api/v1/users/auth/activity`

Get activity logs (async iterator)

```typescript
client.api.activity.listIterator(options?: { page?: number; limit?: number; start_date?: string; end_date?: string; errors_only?: boolean; min_status?: number; max_status?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; realm_id?: string }): AsyncIterableIterator<NonNullable<ApiActivityListResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number |
| `limit` | `number` | No | query | Results per page |
| `start_date` | `string` | No | query | Filter logs after this date |
| `end_date` | `string` | No | query | Filter logs before this date |
| `errors_only` | `boolean` | No | query | Show only errors (status &gt;= 400) |
| `min_status` | `number` | No | query | Minimum status code |
| `max_status` | `number` | No | query | Maximum status code |
| `method` | `"GET" \| "POST" \| "PUT" \| "PATCH" \| "DELETE"` | No | query | Filter by HTTP method |
| `realm_id` | `string` | No | query | Filter by realm ID |

**Returns:** `AsyncIterableIterator<NonNullable<ApiActivityListResponse['data']>[number]>`

---

## `client.api.addresses` (14 methods)

### `cancelMove`

**POST** `/api/v1/addresses/{id}/cancel-move`

Cancel a move

```typescript
client.api.addresses.cancelMove(id: string): Promise<ApiAddressesCancelMoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address id. A malformed one answers 404 ADDRESS_NOT_FOUND. |

**Returns:** `ApiAddressesCancelMoveResponse`

**CLI:** `hoody addresses move cancel`

---

### `check`

**GET** `/api/v1/addresses/availability`

Check whether a name is free

```typescript
client.api.addresses.check(options: { label: string; domain?: string }): Promise<ApiAddressesCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `label` | `string` | Yes | query | The name, checked exactly as sent |
| `domain` | `string` | No | query | A domain from GET /api/v1/addresses/limits. Left out: the first one your plan may use. |

**Returns:** `ApiAddressesCheckResponse`

**CLI:** `hoody addresses check`

---

### `create`

**POST** `/api/v1/addresses`

Create an address

```typescript
client.api.addresses.create(data: ApiAddressesCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiAddressesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAddressesCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Makes the create safe to repeat. 1 to 128 printable characters, for example a UUID; a new key for each new address. The same key with the same body answers 200 with the address as it is now; with a different body 422 IDEMPOTENCY_KEY_REUSED; after the address was deleted 410 ADDRESS_DELETED (a token limited to realms gets 422 for every address it cannot read there). Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiAddressesCreateResponse`

**CLI:** `hoody addresses create`

---

### `delete`

**DELETE** `/api/v1/addresses/{id}`

Delete an address

```typescript
client.api.addresses.delete(id: string): Promise<ApiAddressesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address id. A malformed one answers 404 ADDRESS_NOT_FOUND. |

**Returns:** `ApiAddressesDeleteResponse`

**CLI:** `hoody addresses delete`

---

### `detach`

**PATCH** `/api/v1/addresses/{id}`

Change, move, turn on or off an address

```typescript
client.api.addresses.detach(id: string, data?: Omit<ApiAddressesDetachRequest, "computer_id" | "target" | "enabled">): Promise<ApiAddressesDetachResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address id. A malformed one answers 404 ADDRESS_NOT_FOUND. |
| `data` | `object` | No | body |  |

**Returns:** `ApiAddressesDetachResponse`

**CLI:** `hoody addresses detach`

---

### `disable`

**PATCH** `/api/v1/addresses/{id}`

Change, move, turn on or off an address

```typescript
client.api.addresses.disable(id: string, data?: Omit<ApiAddressesDisableRequest, "enabled" | "target" | "computer_id">): Promise<ApiAddressesDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address id. A malformed one answers 404 ADDRESS_NOT_FOUND. |
| `data` | `object` | No | body |  |

**Returns:** `ApiAddressesDisableResponse`

**CLI:** `hoody addresses disable`

---

### `enable`

**PATCH** `/api/v1/addresses/{id}`

Change, move, turn on or off an address

```typescript
client.api.addresses.enable(id: string, data?: Omit<ApiAddressesEnableRequest, "enabled" | "target" | "computer_id">): Promise<ApiAddressesEnableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address id. A malformed one answers 404 ADDRESS_NOT_FOUND. |
| `data` | `object` | No | body |  |

**Returns:** `ApiAddressesEnableResponse`

**CLI:** `hoody addresses enable`

---

### `get`

**GET** `/api/v1/addresses/{id}`

Get an address

```typescript
client.api.addresses.get(id: string): Promise<ApiAddressesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address id. A malformed one answers 404 ADDRESS_NOT_FOUND. |

**Returns:** `ApiAddressesGetResponse`

**CLI:** `hoody addresses get`

---

### `getLimits`

**GET** `/api/v1/addresses/limits`

Get your address limits

```typescript
client.api.addresses.getLimits(): Promise<ApiAddressesGetLimitsResponse>
```

**Returns:** `ApiAddressesGetLimitsResponse`

**CLI:** `hoody addresses limits get`

---

### `list`

**GET** `/api/v1/addresses`

List your addresses

```typescript
client.api.addresses.list(options?: { computer_id?: string; project_id?: string; domain?: string; limit?: number; cursor?: string }): Promise<ApiAddressesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `computer_id` | `string` | No | query | Only addresses on this computer |
| `project_id` | `string` | No | query | Only addresses in this project |
| `domain` | `string` | No | query | Only addresses under this domain |
| `limit` | `number` | No | query | Rows per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `ApiAddressesListResponse`

**CLI:** `hoody addresses list`

---

### `listAll`

**GET** `/api/v1/addresses`

List your addresses (collect all pages)

```typescript
client.api.addresses.listAll(options?: { computer_id?: string; project_id?: string; domain?: string; limit?: number; cursor?: string }): Promise<NonNullable<NonNullable<ApiAddressesListResponse['data']>['addresses']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `computer_id` | `string` | No | query | Only addresses on this computer |
| `project_id` | `string` | No | query | Only addresses in this project |
| `domain` | `string` | No | query | Only addresses under this domain |
| `limit` | `number` | No | query | Rows per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `NonNullable<NonNullable<ApiAddressesListResponse['data']>['addresses']>[number][]`

---

### `listIterator`

**GET** `/api/v1/addresses`

List your addresses (async iterator)

```typescript
client.api.addresses.listIterator(options?: { computer_id?: string; project_id?: string; domain?: string; limit?: number; cursor?: string }): AsyncIterableIterator<NonNullable<NonNullable<ApiAddressesListResponse['data']>['addresses']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `computer_id` | `string` | No | query | Only addresses on this computer |
| `project_id` | `string` | No | query | Only addresses in this project |
| `domain` | `string` | No | query | Only addresses under this domain |
| `limit` | `number` | No | query | Rows per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiAddressesListResponse['data']>['addresses']>[number]>`

---

### `suggest`

**GET** `/api/v1/addresses/suggest`

Suggest a free name

```typescript
client.api.addresses.suggest(options?: { domain?: string }): Promise<ApiAddressesSuggestResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | No | query | A domain from GET /api/v1/addresses/limits. Left out: the first one your plan may use. |

**Returns:** `ApiAddressesSuggestResponse`

**CLI:** `hoody addresses suggest`

---

### `update`

**PATCH** `/api/v1/addresses/{id}`

Change, move, turn on or off an address

```typescript
client.api.addresses.update(id: string, data: ApiAddressesUpdateRequest): Promise<ApiAddressesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address id. A malformed one answers 404 ADDRESS_NOT_FOUND. |
| `data` | `object` | Yes | body |  |

**Returns:** `ApiAddressesUpdateResponse`

**CLI:** `hoody addresses update`

---

## `client.api.ai` (2 methods)

### `getFreeUsage`

**GET** `/api/v1/users/me/free-ai-usage`

Get free AI usage for your servers

```typescript
client.api.ai.getFreeUsage(): Promise<ApiAiGetFreeUsageResponse>
```

**Returns:** `ApiAiGetFreeUsageResponse`

**CLI:** `hoody ai freeusage get`

---

### `listModels`

**GET** `/api/v1/ai/models`

List available AI models (Hoody catalog)

```typescript
client.api.ai.listModels(): Promise<ApiAiListModelsResponse>
```

**Returns:** `ApiAiListModelsResponse`

**CLI:** `hoody ai models list`

---

## `client.api.auth` (9 methods)

### `createIdentityClaim`

**POST** `/api/v1/users/auth/identity-claim`

Issue a fresh audience-bound identity claim

```typescript
client.api.auth.createIdentityClaim(data: ApiAuthCreateIdentityClaimRequest): Promise<ApiAuthCreateIdentityClaimResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthCreateIdentityClaimRequest` | Yes | body |  |

**Returns:** `ApiAuthCreateIdentityClaimResponse`

**CLI:** `hoody auth identityclaims create`

---

### `getConfig`

**GET** `/api/v1/auth/config`

Get the public sign-in configuration

```typescript
client.api.auth.getConfig(): Promise<ApiAuthGetConfigResponse>
```

**Returns:** `ApiAuthGetConfigResponse`

**CLI:** `hoody auth config get`

---

### `login`

**POST** `/api/v1/users/auth/login`

Login with username and password

```typescript
client.api.auth.login(data: ApiAuthLoginRequest): Promise<ApiAuthLoginResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthLoginRequest` | Yes | body |  |

**Returns:** `ApiAuthLoginResponse`

---

### `logoutAll`

**POST** `/api/v1/users/auth/logout`

Log out everywhere

```typescript
client.api.auth.logoutAll(): Promise<ApiAuthLogoutAllResponse>
```

**Returns:** `ApiAuthLogoutAllResponse`

---

### `recoverPassword`

**POST** `/api/v1/auth/forgot-password`

Request password reset

```typescript
client.api.auth.recoverPassword(data: ApiAuthRecoverPasswordRequest): Promise<ApiAuthRecoverPasswordResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthRecoverPasswordRequest` | Yes | body |  |

**Returns:** `ApiAuthRecoverPasswordResponse`

**CLI:** `hoody auth password recover`

---

### `refresh`

**POST** `/api/v1/users/auth/refresh`

Refresh access token

```typescript
client.api.auth.refresh(data: ApiAuthRefreshRequest): Promise<ApiAuthRefreshResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthRefreshRequest` | Yes | body |  |

**Returns:** `ApiAuthRefreshResponse`

**CLI:** `hoody auth refresh`

---

### `resetPassword`

**POST** `/api/v1/auth/reset-password`

Reset password

```typescript
client.api.auth.resetPassword(data: ApiAuthResetPasswordRequest): Promise<ApiAuthResetPasswordResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthResetPasswordRequest` | Yes | body |  |

**Returns:** `ApiAuthResetPasswordResponse`

**CLI:** `hoody auth password reset`

---

### `signup`

**POST** `/api/v1/auth/signup`

Sign up with email and password

```typescript
client.api.auth.signup(data: ApiAuthSignupRequest): Promise<ApiAuthSignupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthSignupRequest` | Yes | body |  |

**Returns:** `ApiAuthSignupResponse`

---

### `whoami`

**GET** `/api/v1/users/auth/me`

Get current user profile

```typescript
client.api.auth.whoami(): Promise<ApiAuthWhoamiResponse>
```

**Returns:** `ApiAuthWhoamiResponse`

**CLI:** `hoody auth whoami`

---

## `client.api.auth.device` (5 methods)

### `deny`

**POST** `/api/v1/auth/device/deny`

Refuse the device ('Don't authorize')

```typescript
client.api.auth.device.deny(data: ApiAuthDeviceDenyRequest): Promise<ApiAuthDeviceDenyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthDeviceDenyRequest` | Yes | body |  |

**Returns:** `ApiAuthDeviceDenyResponse`

---

### `login`

**POST** `/api/v1/auth/device/login`

Password sign-in for the device authorize step (cookie + ticket gated)

```typescript
client.api.auth.device.login(data: ApiAuthDeviceLoginRequest): Promise<ApiAuthDeviceLoginResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthDeviceLoginRequest` | Yes | body |  |

**Returns:** `ApiAuthDeviceLoginResponse`

---

### `poll`

**POST** `/api/v1/auth/device/token`

Poll for device-flow tokens (RFC-8628-inspired)

```typescript
client.api.auth.device.poll(data: ApiAuthDevicePollRequest): Promise<ApiAuthDevicePollResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthDevicePollRequest` | Yes | body |  |

**Returns:** `ApiAuthDevicePollResponse`

**CLI:** `hoody auth device poll`

---

### `start`

**POST** `/api/v1/auth/device/code`

Start a device authorization flow (RFC-8628-inspired)

```typescript
client.api.auth.device.start(data: ApiAuthDeviceStartRequest): Promise<ApiAuthDeviceStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthDeviceStartRequest` | Yes | body |  |

**Returns:** `ApiAuthDeviceStartResponse`

**CLI:** `hoody auth device start`

---

### `verifyCode`

**POST** `/api/v1/auth/device/verify_code`

Confirm a device user_code (verification page)

```typescript
client.api.auth.device.verifyCode(data: ApiAuthDeviceVerifyCodeRequest): Promise<ApiAuthDeviceVerifyCodeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthDeviceVerifyCodeRequest` | Yes | body |  |

**Returns:** `ApiAuthDeviceVerifyCodeResponse`

---

## `client.api.auth.email` (7 methods)

### `cancelChange`

**DELETE** `/api/v1/users/me/email-change`

Cancel a pending email address change

```typescript
client.api.auth.email.cancelChange(): Promise<ApiResponse<unknown>>
```

**Returns:** `ApiResponse<unknown>`

**CLI:** `hoody auth email change cancel`

---

### `confirmChange`

**POST** `/api/v1/auth/email-change/confirm`

Confirm an email address change

```typescript
client.api.auth.email.confirmChange(data: ApiAuthEmailConfirmChangeRequest): Promise<ApiAuthEmailConfirmChangeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthEmailConfirmChangeRequest` | Yes | body |  |

**Returns:** `ApiAuthEmailConfirmChangeResponse`

**CLI:** `hoody auth email change confirm`

---

### `disown`

**POST** `/api/v1/auth/verify-email/disown`

Answer a verification email with "I didn't create this account"

```typescript
client.api.auth.email.disown(data: ApiAuthEmailDisownRequest): Promise<ApiAuthEmailDisownResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthEmailDisownRequest` | Yes | body |  |

**Returns:** `ApiAuthEmailDisownResponse`

**CLI:** `hoody auth email disown`

---

### `sendVerification`

**POST** `/api/v1/auth/resend-verification`

Resend verification email

```typescript
client.api.auth.email.sendVerification(data: ApiAuthEmailSendVerificationRequest): Promise<ApiAuthEmailSendVerificationResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthEmailSendVerificationRequest` | Yes | body |  |

**Returns:** `ApiAuthEmailSendVerificationResponse`

**CLI:** `hoody auth email verification send`

---

### `startChange`

**POST** `/api/v1/users/me/email-change`

Request an email address change

```typescript
client.api.auth.email.startChange(data: ApiAuthEmailStartChangeRequest): Promise<ApiAuthEmailStartChangeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthEmailStartChangeRequest` | Yes | body |  |

**Returns:** `ApiAuthEmailStartChangeResponse`

**CLI:** `hoody auth email change start`

---

### `undoChange`

**POST** `/api/v1/auth/email-change/revert`

Undo an email address change

```typescript
client.api.auth.email.undoChange(data: ApiAuthEmailUndoChangeRequest): Promise<ApiAuthEmailUndoChangeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthEmailUndoChangeRequest` | Yes | body |  |

**Returns:** `ApiAuthEmailUndoChangeResponse`

**CLI:** `hoody auth email change undo`

---

### `verify`

**POST** `/api/v1/auth/verify-email`

Verify email address

```typescript
client.api.auth.email.verify(data: ApiAuthEmailVerifyRequest): Promise<ApiAuthEmailVerifyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthEmailVerifyRequest` | Yes | body |  |

**Returns:** `ApiAuthEmailVerifyResponse`

**CLI:** `hoody auth email verify`

---

## `client.api.auth.oauth` (4 methods)

### `authorize`

**POST** `/api/v1/auth/authorize`

Begin a PKCE OAuth authorization

```typescript
client.api.auth.oauth.authorize(data: ApiAuthOauthAuthorizeRequest): Promise<ApiAuthOauthAuthorizeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthOauthAuthorizeRequest` | Yes | body |  |

**Returns:** `ApiAuthOauthAuthorizeResponse`

**CLI:** `hoody auth oauth authorize`

---

### `cancelIntent`

**POST** `/api/v1/auth/intent/cancel`

Cancel a pending OAuth intent or 2FA temp_token

```typescript
client.api.auth.oauth.cancelIntent(): Promise<ApiResponse<unknown>>
```

**Returns:** `ApiResponse<unknown>`

**CLI:** `hoody auth oauth intents cancel`

---

### `exchange`

**POST** `/api/v1/auth/exchange`

Exchange a PKCE authorization code for tokens

```typescript
client.api.auth.oauth.exchange(data: ApiAuthOauthExchangeRequest): Promise<ApiAuthOauthExchangeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthOauthExchangeRequest` | Yes | body |  |

**Returns:** `ApiAuthOauthExchangeResponse`

**CLI:** `hoody auth oauth exchange`

---

### `startLaunch`

**POST** `/api/v1/auth/launch/initiate`

Initiate OAuth popup-handoff launch

```typescript
client.api.auth.oauth.startLaunch(data: ApiAuthOauthStartLaunchRequest): Promise<ApiAuthOauthStartLaunchResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthOauthStartLaunchRequest` | Yes | body |  |

**Returns:** `ApiAuthOauthStartLaunchResponse`

---

## `client.api.auth.sessions` (5 methods)

### `list`

**GET** `/api/v1/users/auth/sessions`

List your sign-in sessions

```typescript
client.api.auth.sessions.list(options?: { state?: "active" | "ended"; limit?: number; cursor?: string }): Promise<ApiAuthSessionsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `state` | `"active" \| "ended"` | No | query | Open sessions, or sessions ended in the last 180 days |
| `limit` | `number` | No | query | Sessions per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `ApiAuthSessionsListResponse`

**CLI:** `hoody auth sessions list`

---

### `listAll`

**GET** `/api/v1/users/auth/sessions`

List your sign-in sessions (collect all pages)

```typescript
client.api.auth.sessions.listAll(options?: { state?: "active" | "ended"; limit?: number; cursor?: string }): Promise<ApiAuthSessionsListResponse['data']['sessions'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `state` | `"active" \| "ended"` | No | query | Open sessions, or sessions ended in the last 180 days |
| `limit` | `number` | No | query | Sessions per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `ApiAuthSessionsListResponse['data']['sessions'][number][]`

---

### `listIterator`

**GET** `/api/v1/users/auth/sessions`

List your sign-in sessions (async iterator)

```typescript
client.api.auth.sessions.listIterator(options?: { state?: "active" | "ended"; limit?: number; cursor?: string }): AsyncIterableIterator<ApiAuthSessionsListResponse['data']['sessions'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `state` | `"active" \| "ended"` | No | query | Open sessions, or sessions ended in the last 180 days |
| `limit` | `number` | No | query | Sessions per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `AsyncIterableIterator<ApiAuthSessionsListResponse['data']['sessions'][number]>`

---

### `revoke`

**DELETE** `/api/v1/users/auth/sessions/{id}`

End one of your sign-in sessions

```typescript
client.api.auth.sessions.revoke(id: string): Promise<ApiAuthSessionsRevokeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Session id, or `current` |

**Returns:** `ApiAuthSessionsRevokeResponse`

**CLI:** `hoody auth sessions revoke`

---

### `revokeOthers`

**POST** `/api/v1/users/auth/sessions/revoke-others`

End all your other sign-in sessions

```typescript
client.api.auth.sessions.revokeOthers(): Promise<ApiAuthSessionsRevokeOthersResponse>
```

**Returns:** `ApiAuthSessionsRevokeOthersResponse`

**CLI:** `hoody auth sessions revoke --others`

---

## `client.api.auth.tokens` (15 methods)

### `addRealm`

**POST** `/api/v1/auth/tokens/{id}/add-realm`

Add realm to auth token

```typescript
client.api.auth.tokens.addRealm(id: string, data: ApiAuthTokensAddRealmRequest): Promise<ApiAuthTokensAddRealmResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Auth token ID |
| `data` | `ApiAuthTokensAddRealmRequest` | Yes | body |  |

**Returns:** `ApiAuthTokensAddRealmResponse`

**CLI:** `hoody auth tokens realms add`

---

### `copy`

**POST** `/api/v1/auth/tokens/{id}/copy`

Copy auth token

```typescript
client.api.auth.tokens.copy(id: string, data: ApiAuthTokensCopyRequest): Promise<ApiAuthTokensCopyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the token |
| `data` | `ApiAuthTokensCopyRequest` | Yes | body |  |

**Returns:** `ApiAuthTokensCopyResponse`

**CLI:** `hoody auth tokens copy`

---

### `create`

**POST** `/api/v1/auth/tokens`

Create a new auth token

```typescript
client.api.auth.tokens.create(data: ApiAuthTokensCreateRequest): Promise<ApiAuthTokensCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTokensCreateRequest` | Yes | body |  |

**Returns:** `ApiAuthTokensCreateResponse`

**CLI:** `hoody auth tokens create`

---

### `delete`

**DELETE** `/api/v1/auth/tokens/{id}`

Delete auth token

```typescript
client.api.auth.tokens.delete(id: string): Promise<ApiAuthTokensDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the token |

**Returns:** `ApiAuthTokensDeleteResponse`

**CLI:** `hoody auth tokens delete`

---

### `get`

**GET** `/api/v1/auth/tokens/{id}`

Get auth token by ID

```typescript
client.api.auth.tokens.get(id: string): Promise<ApiAuthTokensGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the token |

**Returns:** `ApiAuthTokensGetResponse`

**CLI:** `hoody auth tokens get <id>`

---

### `getCurrent`

**GET** `/api/v1/auth/tokens/me`

Get current auth token details

```typescript
client.api.auth.tokens.getCurrent(): Promise<ApiAuthTokensGetCurrentResponse>
```

**Returns:** `ApiAuthTokensGetCurrentResponse`

**CLI:** `hoody auth tokens get`

---

### `getPublicProfile`

**GET** `/api/v1/auth/tokens/public-profiles/{public_key}`

Get auth token public profile by public key

```typescript
client.api.auth.tokens.getPublicProfile(public_key: string): Promise<ApiAuthTokensGetPublicProfileResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `public_key` | `string` | Yes | path | ED25519 public key to resolve |

**Returns:** `ApiAuthTokensGetPublicProfileResponse`

**CLI:** `hoody auth tokens publicprofiles get`

---

### `list`

**GET** `/api/v1/auth/tokens`

List auth tokens

```typescript
client.api.auth.tokens.list(): Promise<ApiAuthTokensListResponse>
```

**Returns:** `ApiAuthTokensListResponse`

**CLI:** `hoody auth tokens list`

---

### `listAll` `deprecated`

**GET** `/api/v1/auth/tokens`

Every token of the account, as list() answers them

```typescript
client.api.auth.tokens.listAll(): Promise<unknown[]>
```

**Returns:** `unknown[]`

---

### `listIterator` `deprecated`

**GET** `/api/v1/auth/tokens`

The tokens list() answers, one at a time (one request)

```typescript
client.api.auth.tokens.listIterator(): AsyncIterableIterator<unknown>
```

**Returns:** `AsyncIterableIterator<unknown>`

---

### `listTemplates`

**GET** `/api/v1/auth/tokens/templates`

List permission templates

```typescript
client.api.auth.tokens.listTemplates(): Promise<ApiAuthTokensListTemplatesResponse>
```

**Returns:** `ApiAuthTokensListTemplatesResponse`

**CLI:** `hoody auth tokens templates list`

---

### `removeRealm`

**POST** `/api/v1/auth/tokens/{id}/remove-realm`

Remove realm from auth token

```typescript
client.api.auth.tokens.removeRealm(id: string, data: ApiAuthTokensRemoveRealmRequest): Promise<ApiAuthTokensRemoveRealmResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Auth token ID |
| `data` | `ApiAuthTokensRemoveRealmRequest` | Yes | body |  |

**Returns:** `ApiAuthTokensRemoveRealmResponse`

**CLI:** `hoody auth tokens realms remove`

---

### `revokeCurrent`

**DELETE** `/api/v1/auth/tokens/me`

Revoke current auth token

```typescript
client.api.auth.tokens.revokeCurrent(): Promise<ApiAuthTokensRevokeCurrentResponse>
```

**Returns:** `ApiAuthTokensRevokeCurrentResponse`

**CLI:** `hoody auth tokens revoke`

---

### `update`

**PUT** `/api/v1/auth/tokens/{id}`

Update auth token

```typescript
client.api.auth.tokens.update(id: string, data: ApiAuthTokensUpdateRequest): Promise<ApiAuthTokensUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the token to update |
| `data` | `ApiAuthTokensUpdateRequest` | Yes | body |  |

**Returns:** `ApiAuthTokensUpdateResponse`

**CLI:** `hoody auth tokens update`

---

### `updatePublicProfile`

**PUT** `/api/v1/auth/tokens/me/public-profile`

Update current auth token public profile

```typescript
client.api.auth.tokens.updatePublicProfile(data: ApiAuthTokensUpdatePublicProfileRequest): Promise<ApiAuthTokensUpdatePublicProfileResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTokensUpdatePublicProfileRequest` | Yes | body |  |

**Returns:** `ApiAuthTokensUpdatePublicProfileResponse`

**CLI:** `hoody auth tokens publicprofiles update`

---

## `client.api.auth.twoFactor` (9 methods)

### `confirmSetup`

**POST** `/api/v1/users/auth/2fa/verify-setup`

Complete 2FA Setup

```typescript
client.api.auth.twoFactor.confirmSetup(data: ApiAuthTwoFactorConfirmSetupRequest): Promise<ApiAuthTwoFactorConfirmSetupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTwoFactorConfirmSetupRequest` | Yes | body |  |

**Returns:** `ApiAuthTwoFactorConfirmSetupResponse`

**CLI:** `hoody auth 2fa setup confirm`

---

### `disable`

**DELETE** `/api/v1/users/auth/2fa`

Disable 2FA

```typescript
client.api.auth.twoFactor.disable(data: ApiAuthTwoFactorDisableRequest): Promise<ApiAuthTwoFactorDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTwoFactorDisableRequest` | Yes | body |  |

**Returns:** `ApiAuthTwoFactorDisableResponse`

**CLI:** `hoody auth 2fa disable`

---

### `disableTokenGate`

**PUT** `/api/v1/users/auth/2fa/token-gate`

Set 2FA token gate preference

```typescript
client.api.auth.twoFactor.disableTokenGate(data?: Omit<ApiAuthTwoFactorDisableTokenGateRequest, "enabled">): Promise<ApiAuthTwoFactorDisableTokenGateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `object` | No | body |  |

**Returns:** `ApiAuthTwoFactorDisableTokenGateResponse`

**CLI:** `hoody auth 2fa tokengate disable`

---

### `enableTokenGate`

**PUT** `/api/v1/users/auth/2fa/token-gate`

Set 2FA token gate preference

```typescript
client.api.auth.twoFactor.enableTokenGate(data?: Omit<ApiAuthTwoFactorEnableTokenGateRequest, "enabled">): Promise<ApiAuthTwoFactorEnableTokenGateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `object` | No | body |  |

**Returns:** `ApiAuthTwoFactorEnableTokenGateResponse`

**CLI:** `hoody auth 2fa tokengate enable`

---

### `getStatus`

**GET** `/api/v1/users/auth/2fa/status`

Get 2FA Status

```typescript
client.api.auth.twoFactor.getStatus(): Promise<ApiAuthTwoFactorGetStatusResponse>
```

**Returns:** `ApiAuthTwoFactorGetStatusResponse`

**CLI:** `hoody auth 2fa status`

---

### `rotateBackupCodes`

**POST** `/api/v1/users/auth/2fa/backup-codes/regenerate`

Regenerate Backup Codes

```typescript
client.api.auth.twoFactor.rotateBackupCodes(data: ApiAuthTwoFactorRotateBackupCodesRequest): Promise<ApiAuthTwoFactorRotateBackupCodesResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTwoFactorRotateBackupCodesRequest` | Yes | body |  |

**Returns:** `ApiAuthTwoFactorRotateBackupCodesResponse`

**CLI:** `hoody auth 2fa backupcodes rotate`

---

### `startSetup`

**POST** `/api/v1/users/auth/2fa/setup`

Initialize 2FA Setup

```typescript
client.api.auth.twoFactor.startSetup(data: ApiAuthTwoFactorStartSetupRequest): Promise<ApiAuthTwoFactorStartSetupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTwoFactorStartSetupRequest` | Yes | body |  |

**Returns:** `ApiAuthTwoFactorStartSetupResponse`

**CLI:** `hoody auth 2fa setup start`

---

### `undoEnrollment`

**POST** `/api/v1/auth/two-factor/undo`

Undo a two-factor enrollment ("this was not me")

```typescript
client.api.auth.twoFactor.undoEnrollment(data: ApiAuthTwoFactorUndoEnrollmentRequest): Promise<ApiAuthTwoFactorUndoEnrollmentResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTwoFactorUndoEnrollmentRequest` | Yes | body |  |

**Returns:** `ApiAuthTwoFactorUndoEnrollmentResponse`

**CLI:** `hoody auth 2fa enrollment undo`

---

### `verify`

**POST** `/api/v1/users/auth/2fa/verify`

Verify 2FA Code During Login

```typescript
client.api.auth.twoFactor.verify(data: ApiAuthTwoFactorVerifyRequest): Promise<ApiAuthTwoFactorVerifyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiAuthTwoFactorVerifyRequest` | Yes | body |  |

**Returns:** `ApiAuthTwoFactorVerifyResponse`

**CLI:** `hoody auth 2fa verify`

---

## `client.api.botPeers` (10 methods)

### `activate`

**POST** `/api/v1/bot-peers/{id}/activate`

Activate a Bot pair

```typescript
client.api.botPeers.activate(id: string, data: ApiBotPeersActivateRequest): Promise<ApiBotPeersActivateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Pair id: `bp_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_PEER_NOT_FOUND. |
| `data` | `ApiBotPeersActivateRequest` | Yes | body |  |

**Returns:** `ApiBotPeersActivateResponse`

---

### `create`

**POST** `/api/v1/bot-peers`

Allow one Bot to ask another

```typescript
client.api.botPeers.create(data: ApiBotPeersCreateRequest): Promise<ApiBotPeersCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiBotPeersCreateRequest` | Yes | body |  |

**Returns:** `ApiBotPeersCreateResponse`

---

### `delete`

**DELETE** `/api/v1/bot-peers/{id}`

Remove a Bot pair

```typescript
client.api.botPeers.delete(id: string): Promise<ApiBotPeersDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Pair id: `bp_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_PEER_NOT_FOUND. |

**Returns:** `ApiBotPeersDeleteResponse`

---

### `get`

**GET** `/api/v1/bot-peers/{id}`

Get a Bot pair

```typescript
client.api.botPeers.get(id: string): Promise<ApiBotPeersGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Pair id: `bp_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_PEER_NOT_FOUND. |

**Returns:** `ApiBotPeersGetResponse`

---

### `list`

**GET** `/api/v1/bot-peers`

List your Bot pairs

```typescript
client.api.botPeers.list(options?: { bot_uid?: string; computer_id?: string; limit?: number; cursor?: string }): Promise<ApiBotPeersListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `bot_uid` | `string` | No | query | Only pairs with this Bot on either side. |
| `computer_id` | `string` | No | query | Only pairs with a Bot on this computer, on either side. |
| `limit` | `number` | No | query | Pairs per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `ApiBotPeersListResponse`

---

### `listAll`

**GET** `/api/v1/bot-peers`

List your Bot pairs (collect all pages)

```typescript
client.api.botPeers.listAll(options?: { bot_uid?: string; computer_id?: string; limit?: number; cursor?: string }): Promise<NonNullable<NonNullable<ApiBotPeersListResponse['data']>['bot_peers']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `bot_uid` | `string` | No | query | Only pairs with this Bot on either side. |
| `computer_id` | `string` | No | query | Only pairs with a Bot on this computer, on either side. |
| `limit` | `number` | No | query | Pairs per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `NonNullable<NonNullable<ApiBotPeersListResponse['data']>['bot_peers']>[number][]`

---

### `listIterator`

**GET** `/api/v1/bot-peers`

List your Bot pairs (async iterator)

```typescript
client.api.botPeers.listIterator(options?: { bot_uid?: string; computer_id?: string; limit?: number; cursor?: string }): AsyncIterableIterator<NonNullable<NonNullable<ApiBotPeersListResponse['data']>['bot_peers']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `bot_uid` | `string` | No | query | Only pairs with this Bot on either side. |
| `computer_id` | `string` | No | query | Only pairs with a Bot on this computer, on either side. |
| `limit` | `number` | No | query | Pairs per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiBotPeersListResponse['data']>['bot_peers']>[number]>`

---

### `pause`

**POST** `/api/v1/bot-peers/{id}/pause`

Pause a Bot pair

```typescript
client.api.botPeers.pause(id: string): Promise<ApiBotPeersPauseResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Pair id: `bp_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_PEER_NOT_FOUND. |

**Returns:** `ApiBotPeersPauseResponse`

---

### `reissueKey`

**POST** `/api/v1/bot-peers/{id}/key`

Give a Bot pair a new key

```typescript
client.api.botPeers.reissueKey(id: string, data?: ApiBotPeersReissueKeyRequest): Promise<ApiBotPeersReissueKeyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Pair id: `bp_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_PEER_NOT_FOUND. |
| `data` | `ApiBotPeersReissueKeyRequest` | No | body |  |

**Returns:** `ApiBotPeersReissueKeyResponse`

---

### `resume`

**POST** `/api/v1/bot-peers/{id}/resume`

Resume a Bot pair

```typescript
client.api.botPeers.resume(id: string, data?: ApiBotPeersResumeRequest): Promise<ApiBotPeersResumeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Pair id: `bp_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_PEER_NOT_FOUND. |
| `data` | `ApiBotPeersResumeRequest` | No | body |  |

**Returns:** `ApiBotPeersResumeResponse`

---

## `client.api.botUrls` (10 methods)

### `create`

**POST** `/api/v1/bot-urls`

Create a Bot URL

```typescript
client.api.botUrls.create(data: ApiBotUrlsCreateRequest): Promise<ApiBotUrlsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiBotUrlsCreateRequest` | Yes | body |  |

**Returns:** `ApiBotUrlsCreateResponse`

**CLI:** `hoody boturls create`

---

### `delete`

**DELETE** `/api/v1/bot-urls/{id}`

Delete a Bot URL

```typescript
client.api.botUrls.delete(id: string): Promise<ApiBotUrlsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |

**Returns:** `ApiBotUrlsDeleteResponse`

**CLI:** `hoody boturls delete`

---

### `get`

**GET** `/api/v1/bot-urls/{id}`

Get a Bot URL

```typescript
client.api.botUrls.get(id: string): Promise<ApiBotUrlsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |

**Returns:** `ApiBotUrlsGetResponse`

**CLI:** `hoody boturls get`

---

### `list`

**GET** `/api/v1/bot-urls`

List your Bot URLs

```typescript
client.api.botUrls.list(options?: { project_id?: string; computer_id?: string; limit?: number; cursor?: string }): Promise<ApiBotUrlsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `project_id` | `string` | No | query |  |
| `computer_id` | `string` | No | query |  |
| `limit` | `number` | No | query | Bot URLs per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `ApiBotUrlsListResponse`

**CLI:** `hoody boturls list`

---

### `listAll`

**GET** `/api/v1/bot-urls`

List your Bot URLs (collect all pages)

```typescript
client.api.botUrls.listAll(options?: { project_id?: string; computer_id?: string; limit?: number; cursor?: string }): Promise<NonNullable<NonNullable<ApiBotUrlsListResponse['data']>['bot_urls']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `project_id` | `string` | No | query |  |
| `computer_id` | `string` | No | query |  |
| `limit` | `number` | No | query | Bot URLs per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `NonNullable<NonNullable<ApiBotUrlsListResponse['data']>['bot_urls']>[number][]`

---

### `listIterator`

**GET** `/api/v1/bot-urls`

List your Bot URLs (async iterator)

```typescript
client.api.botUrls.listIterator(options?: { project_id?: string; computer_id?: string; limit?: number; cursor?: string }): AsyncIterableIterator<NonNullable<NonNullable<ApiBotUrlsListResponse['data']>['bot_urls']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `project_id` | `string` | No | query |  |
| `computer_id` | `string` | No | query |  |
| `limit` | `number` | No | query | Bot URLs per page |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiBotUrlsListResponse['data']>['bot_urls']>[number]>`

---

### `panic`

**POST** `/api/v1/bot-urls/{id}/panic`

Panic: turn a Bot URL off and revoke every key

```typescript
client.api.botUrls.panic(id: string): Promise<ApiBotUrlsPanicResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |

**Returns:** `ApiBotUrlsPanicResponse`

**CLI:** `hoody boturls panic`

---

### `repoint`

**POST** `/api/v1/bot-urls/{id}/repoint`

Point a Bot URL at another computer

```typescript
client.api.botUrls.repoint(id: string, data: ApiBotUrlsRepointRequest): Promise<ApiBotUrlsRepointResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |
| `data` | `ApiBotUrlsRepointRequest` | Yes | body |  |

**Returns:** `ApiBotUrlsRepointResponse`

**CLI:** `hoody boturls repoint`

---

### `suggestLabel`

**GET** `/api/v1/bot-urls/suggest-label`

Suggest a free Bot name

```typescript
client.api.botUrls.suggestLabel(): Promise<ApiBotUrlsSuggestLabelResponse>
```

**Returns:** `ApiBotUrlsSuggestLabelResponse`

**CLI:** `hoody boturls label suggest`

---

### `update`

**PATCH** `/api/v1/bot-urls/{id}`

Change Bot URL settings

```typescript
client.api.botUrls.update(id: string, data: ApiBotUrlsUpdateRequest): Promise<ApiBotUrlsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |
| `data` | `ApiBotUrlsUpdateRequest` | Yes | body |  |

**Returns:** `ApiBotUrlsUpdateResponse`

**CLI:** `hoody boturls update`

---

## `client.api.botUrls.keys` (5 methods)

### `create`

**POST** `/api/v1/bot-urls/{id}/keys`

Create a key

```typescript
client.api.botUrls.keys.create(id: string, data: ApiBotUrlsKeysCreateRequest): Promise<ApiBotUrlsKeysCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |
| `data` | `ApiBotUrlsKeysCreateRequest` | Yes | body |  |

**Returns:** `ApiBotUrlsKeysCreateResponse`

**CLI:** `hoody boturls keys create`

---

### `revoke`

**DELETE** `/api/v1/bot-urls/{id}/keys/{keyId}`

Revoke a key

```typescript
client.api.botUrls.keys.revoke(id: string, keyId: string): Promise<ApiBotUrlsKeysRevokeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |
| `keyId` | `string` | Yes | path | Key id: `bk_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_KEY_NOT_FOUND. |

**Returns:** `ApiBotUrlsKeysRevokeResponse`

**CLI:** `hoody boturls keys revoke`

---

### `revokeAll`

**POST** `/api/v1/bot-urls/{id}/keys/revoke-all`

Revoke every key

```typescript
client.api.botUrls.keys.revokeAll(id: string): Promise<ApiBotUrlsKeysRevokeAllResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |

**Returns:** `ApiBotUrlsKeysRevokeAllResponse`

**CLI:** `hoody boturls keys revoke --all`

---

### `rotate`

**POST** `/api/v1/bot-urls/{id}/keys/{keyId}/rotate`

Rotate a key

```typescript
client.api.botUrls.keys.rotate(id: string, keyId: string, data?: ApiBotUrlsKeysRotateRequest): Promise<ApiBotUrlsKeysRotateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |
| `keyId` | `string` | Yes | path | Key id: `bk_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_KEY_NOT_FOUND. |
| `data` | `ApiBotUrlsKeysRotateRequest` | No | body |  |

**Returns:** `ApiBotUrlsKeysRotateResponse`

**CLI:** `hoody boturls keys rotate`

---

### `update`

**PATCH** `/api/v1/bot-urls/{id}/keys/{keyId}`

Change a key

```typescript
client.api.botUrls.keys.update(id: string, keyId: string, data: ApiBotUrlsKeysUpdateRequest): Promise<ApiBotUrlsKeysUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Bot URL id: `bu_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_URL_NOT_FOUND. |
| `keyId` | `string` | Yes | path | Key id: `bk_` and 24 lowercase hexadecimal characters. A malformed id answers 404 BOT_KEY_NOT_FOUND. |
| `data` | `ApiBotUrlsKeysUpdateRequest` | Yes | body |  |

**Returns:** `ApiBotUrlsKeysUpdateResponse`

**CLI:** `hoody boturls keys update`

---

## `client.api.computers` (26 methods)

### `copy`

**POST** `/api/v1/computers/{id}/copy`

Copy a computer

```typescript
client.api.computers.copy(id: string, data: ApiComputersCopyRequest): Promise<ApiComputersCopyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the source computer to copy |
| `data` | `ApiComputersCopyRequest` | Yes | body |  |

**Returns:** `ApiComputersCopyResponse`

**CLI:** `hoody computers copy`

---

### `create`

**POST** `/api/v1/projects/{id}/computers`

Create a new computer

```typescript
client.api.computers.create(id: string, data: ApiComputersCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiComputersCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiComputersCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Makes the create safe to retry. 1 to 128 printable characters, for example a UUID; use a new key for each new computer. A retry with the same key and the same body gets the first answer; the same key with a different body is refused with 422 IDEMPOTENCY_KEY_REUSED. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiComputersCreateResponse`

**CLI:** `hoody computers create`

---

### `createClaim`

**POST** `/api/v1/computers/{id}/authorize`

Authorize Computer Access

```typescript
client.api.computers.createClaim(id: string): Promise<ApiComputersCreateClaimResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID (24-char hex) |

**Returns:** `ApiComputersCreateClaimResponse`

**CLI:** `hoody computers claims create`

---

### `delete`

**DELETE** `/api/v1/computers/{id}`

Delete a computer

```typescript
client.api.computers.delete(id: string): Promise<ApiComputersDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to delete |

**Returns:** `ApiComputersDeleteResponse`

**CLI:** `hoody computers delete`

---

### `disableKvm`

**PUT** `/api/v1/computers/{id}/kvm`

Enable or disable /dev/kvm (run VMs in the computer)

```typescript
client.api.computers.disableKvm(id: string, data?: Omit<ApiComputersDisableKvmRequest, "kvm" | "dev_kvm">): Promise<ApiComputersDisableKvmResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersDisableKvmResponse`

**CLI:** `hoody computers kvm disable`

---

### `enableKvm`

**PUT** `/api/v1/computers/{id}/kvm`

Enable or disable /dev/kvm (run VMs in the computer)

```typescript
client.api.computers.enableKvm(id: string, data?: Omit<ApiComputersEnableKvmRequest, "kvm" | "dev_kvm">): Promise<ApiComputersEnableKvmResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersEnableKvmResponse`

**CLI:** `hoody computers kvm enable`

---

### `get`

**GET** `/api/v1/computers/{id}`

Get a computer by ID

```typescript
client.api.computers.get(id: string, options?: { runtime?: string; include_proxy_domains?: boolean; include_proxy_permissions?: boolean }): Promise<ApiComputersGetResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to retrieve |
| `runtime` | `string` | No | query | Include live runtime information. Accepts "true", "false", or a URL-encoded JSON string like `{"displays":true}`. An empty JSON object `{}` fetches all info. Runtime information may be up to 2 seconds old. |
| `include_proxy_domains` | `boolean` | No | query | Include proxy domains (aliases) for this computer. When true, adds a proxy_domains array to the computer object. |
| `include_proxy_permissions` | `boolean` | No | query | Include the full proxy-permissions documents (computer-level proxy_permissions and parent-project-level project_proxy_permissions) for each computer. Returns proxy authentication group configuration including credentials. Request only when explicitly needed. Auth tokens additionally require the resources.proxy_aliases permission. |

**Returns:** `ApiComputersGetResponse & { etag?: string }`

**CLI:** `hoody computers get`

---

### `getStats`

**GET** `/api/v1/computers/{id}/stats`

Get computer resource statistics

```typescript
client.api.computers.getStats(id: string): Promise<ApiComputersGetStatsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer |

**Returns:** `ApiComputersGetStatsResponse`

**CLI:** `hoody computers stats`

---

### `list`

**GET** `/api/v1/computers/`

Get all computers

```typescript
client.api.computers.list(options?: { page?: number; limit?: number; sort_by?: "id" | "name" | "status" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; realm_id?: string; runtime?: string; include_proxy_domains?: boolean; include_proxy_permissions?: boolean; include_expired?: boolean; include_deleting?: boolean }): Promise<ApiComputersListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of computers to return per page - maximum 100 items |
| `sort_by` | `"id" \| "name" \| "status" \| "created_at" \| "updated_at"` | No | query | Field to sort computers by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |
| `realm_id` | `string` | No | query | Filter by realm ID. Only returns computers that belong to this realm. Alternative to using realm subdomain in URL. |
| `runtime` | `string` | No | query | Include live runtime information. Accepts "true", "false", or a URL-encoded JSON string like `{"displays":true}`. An empty JSON object `{}` fetches all info. Runtime information may be up to 2 seconds old. The list is answered within about 25 seconds: a computer whose live information was not read by then comes without it, with `runtime_status` `unavailable`; the others have theirs. |
| `include_proxy_domains` | `boolean` | No | query | Include proxy domains (aliases) for each computer. When true, adds a proxy_domains array to each computer object. |
| `include_proxy_permissions` | `boolean` | No | query | Include the full proxy-permissions documents (computer-level proxy_permissions and parent-project-level project_proxy_permissions) for each computer. Returns proxy authentication group configuration including credentials. Request only when explicitly needed. Auth tokens additionally require the resources.proxy_aliases permission. |
| `include_expired` | `boolean` | No | query | Include computers that have expired due to server termination. By default, expired computers are excluded from results. |
| `include_deleting` | `boolean` | No | query | Include computers currently being deleted. By default, deleting computers are excluded from results. |

**Returns:** `ApiComputersListResponse`

**CLI:** `hoody computers list`

---

### `listAll`

**GET** `/api/v1/computers/`

Get all computers (collect all pages)

```typescript
client.api.computers.listAll(options?: { page?: number; limit?: number; sort_by?: "id" | "name" | "status" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; realm_id?: string; runtime?: string; include_proxy_domains?: boolean; include_proxy_permissions?: boolean; include_expired?: boolean; include_deleting?: boolean }): Promise<NonNullable<NonNullable<ApiComputersListResponse['data']>['computers']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of computers to return per page - maximum 100 items |
| `sort_by` | `"id" \| "name" \| "status" \| "created_at" \| "updated_at"` | No | query | Field to sort computers by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |
| `realm_id` | `string` | No | query | Filter by realm ID. Only returns computers that belong to this realm. Alternative to using realm subdomain in URL. |
| `runtime` | `string` | No | query | Include live runtime information. Accepts "true", "false", or a URL-encoded JSON string like `{"displays":true}`. An empty JSON object `{}` fetches all info. Runtime information may be up to 2 seconds old. The list is answered within about 25 seconds: a computer whose live information was not read by then comes without it, with `runtime_status` `unavailable`; the others have theirs. |
| `include_proxy_domains` | `boolean` | No | query | Include proxy domains (aliases) for each computer. When true, adds a proxy_domains array to each computer object. |
| `include_proxy_permissions` | `boolean` | No | query | Include the full proxy-permissions documents (computer-level proxy_permissions and parent-project-level project_proxy_permissions) for each computer. Returns proxy authentication group configuration including credentials. Request only when explicitly needed. Auth tokens additionally require the resources.proxy_aliases permission. |
| `include_expired` | `boolean` | No | query | Include computers that have expired due to server termination. By default, expired computers are excluded from results. |
| `include_deleting` | `boolean` | No | query | Include computers currently being deleted. By default, deleting computers are excluded from results. |

**Returns:** `NonNullable<NonNullable<ApiComputersListResponse['data']>['computers']>[number][]`

---

### `listByProject`

**GET** `/api/v1/projects/{id}/computers`

Get all computers for a project

```typescript
client.api.computers.listByProject(id: string, options?: { page?: number; limit?: number; sort_by?: "id" | "name" | "status" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; runtime?: string; include_proxy_domains?: boolean; include_proxy_permissions?: boolean; include_expired?: boolean; include_deleting?: boolean }): Promise<ApiComputersListByProjectResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `page` | `number` | No | query | Page number, from 1. Default 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 50. |
| `sort_by` | `"id" \| "name" \| "status" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `runtime` | `string` | No | query | Include live runtime information. Accepts "true", "false", or a URL-encoded JSON string like `{"displays":true}`. An empty JSON object `{}` fetches all info. Runtime information may be up to 2 seconds old. The list is answered within about 25 seconds: a computer whose live information was not read by then comes without it, with `runtime_status` `unavailable`; the others have theirs. |
| `include_proxy_domains` | `boolean` | No | query | Include proxy domains (aliases) for each computer. When true, adds a proxy_domains array to each computer object. |
| `include_proxy_permissions` | `boolean` | No | query | Include the full proxy-permissions documents (computer-level proxy_permissions and parent-project-level project_proxy_permissions) for each computer. Returns proxy authentication group configuration including credentials. Request only when explicitly needed. Auth tokens additionally require the resources.proxy_aliases permission. |
| `include_expired` | `boolean` | No | query | Include computers that have expired due to server termination. By default, expired computers are excluded from results. |
| `include_deleting` | `boolean` | No | query | Include computers currently being deleted. By default, deleting computers are excluded from results. |

**Returns:** `ApiComputersListByProjectResponse`

**CLI:** `hoody projects computers list`

---

### `listByProjectAll`

**GET** `/api/v1/projects/{id}/computers`

Get all computers for a project (collect all pages)

```typescript
client.api.computers.listByProjectAll(id: string, options?: { page?: number; limit?: number; sort_by?: "id" | "name" | "status" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; runtime?: string; include_proxy_domains?: boolean; include_proxy_permissions?: boolean; include_expired?: boolean; include_deleting?: boolean }): Promise<NonNullable<NonNullable<ApiComputersListByProjectResponse['data']>['computers']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `page` | `number` | No | query | Page number, from 1. Default 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 50. |
| `sort_by` | `"id" \| "name" \| "status" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `runtime` | `string` | No | query | Include live runtime information. Accepts "true", "false", or a URL-encoded JSON string like `{"displays":true}`. An empty JSON object `{}` fetches all info. Runtime information may be up to 2 seconds old. The list is answered within about 25 seconds: a computer whose live information was not read by then comes without it, with `runtime_status` `unavailable`; the others have theirs. |
| `include_proxy_domains` | `boolean` | No | query | Include proxy domains (aliases) for each computer. When true, adds a proxy_domains array to each computer object. |
| `include_proxy_permissions` | `boolean` | No | query | Include the full proxy-permissions documents (computer-level proxy_permissions and parent-project-level project_proxy_permissions) for each computer. Returns proxy authentication group configuration including credentials. Request only when explicitly needed. Auth tokens additionally require the resources.proxy_aliases permission. |
| `include_expired` | `boolean` | No | query | Include computers that have expired due to server termination. By default, expired computers are excluded from results. |
| `include_deleting` | `boolean` | No | query | Include computers currently being deleted. By default, deleting computers are excluded from results. |

**Returns:** `NonNullable<NonNullable<ApiComputersListByProjectResponse['data']>['computers']>[number][]`

---

### `listByProjectIterator`

**GET** `/api/v1/projects/{id}/computers`

Get all computers for a project (async iterator)

```typescript
client.api.computers.listByProjectIterator(id: string, options?: { page?: number; limit?: number; sort_by?: "id" | "name" | "status" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; runtime?: string; include_proxy_domains?: boolean; include_proxy_permissions?: boolean; include_expired?: boolean; include_deleting?: boolean }): AsyncIterableIterator<NonNullable<NonNullable<ApiComputersListByProjectResponse['data']>['computers']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `page` | `number` | No | query | Page number, from 1. Default 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 50. |
| `sort_by` | `"id" \| "name" \| "status" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `runtime` | `string` | No | query | Include live runtime information. Accepts "true", "false", or a URL-encoded JSON string like `{"displays":true}`. An empty JSON object `{}` fetches all info. Runtime information may be up to 2 seconds old. The list is answered within about 25 seconds: a computer whose live information was not read by then comes without it, with `runtime_status` `unavailable`; the others have theirs. |
| `include_proxy_domains` | `boolean` | No | query | Include proxy domains (aliases) for each computer. When true, adds a proxy_domains array to each computer object. |
| `include_proxy_permissions` | `boolean` | No | query | Include the full proxy-permissions documents (computer-level proxy_permissions and parent-project-level project_proxy_permissions) for each computer. Returns proxy authentication group configuration including credentials. Request only when explicitly needed. Auth tokens additionally require the resources.proxy_aliases permission. |
| `include_expired` | `boolean` | No | query | Include computers that have expired due to server termination. By default, expired computers are excluded from results. |
| `include_deleting` | `boolean` | No | query | Include computers currently being deleted. By default, deleting computers are excluded from results. |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiComputersListByProjectResponse['data']>['computers']>[number]>`

---

### `listDefaultCandidates`

**GET** `/api/v1/computers/default-candidates`

List the computers that can be your default

```typescript
client.api.computers.listDefaultCandidates(): Promise<ApiComputersListDefaultCandidatesResponse>
```

**Returns:** `ApiComputersListDefaultCandidatesResponse`

**CLI:** `hoody computers default candidates list`

---

### `listIterator`

**GET** `/api/v1/computers/`

Get all computers (async iterator)

```typescript
client.api.computers.listIterator(options?: { page?: number; limit?: number; sort_by?: "id" | "name" | "status" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; realm_id?: string; runtime?: string; include_proxy_domains?: boolean; include_proxy_permissions?: boolean; include_expired?: boolean; include_deleting?: boolean }): AsyncIterableIterator<NonNullable<NonNullable<ApiComputersListResponse['data']>['computers']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of computers to return per page - maximum 100 items |
| `sort_by` | `"id" \| "name" \| "status" \| "created_at" \| "updated_at"` | No | query | Field to sort computers by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |
| `realm_id` | `string` | No | query | Filter by realm ID. Only returns computers that belong to this realm. Alternative to using realm subdomain in URL. |
| `runtime` | `string` | No | query | Include live runtime information. Accepts "true", "false", or a URL-encoded JSON string like `{"displays":true}`. An empty JSON object `{}` fetches all info. Runtime information may be up to 2 seconds old. The list is answered within about 25 seconds: a computer whose live information was not read by then comes without it, with `runtime_status` `unavailable`; the others have theirs. |
| `include_proxy_domains` | `boolean` | No | query | Include proxy domains (aliases) for each computer. When true, adds a proxy_domains array to each computer object. |
| `include_proxy_permissions` | `boolean` | No | query | Include the full proxy-permissions documents (computer-level proxy_permissions and parent-project-level project_proxy_permissions) for each computer. Returns proxy authentication group configuration including credentials. Request only when explicitly needed. Auth tokens additionally require the resources.proxy_aliases permission. |
| `include_expired` | `boolean` | No | query | Include computers that have expired due to server termination. By default, expired computers are excluded from results. |
| `include_deleting` | `boolean` | No | query | Include computers currently being deleted. By default, deleting computers are excluded from results. |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiComputersListResponse['data']>['computers']>[number]>`

---

### `listStatusHistory`

**GET** `/api/v1/computers/{id}/status-logs`

Get status logs for a computer

```typescript
client.api.computers.listStatusHistory(id: string, options?: { page?: number; limit?: number; sort_by?: "transition_time" | "created_at" | "to_status" | "from_status"; sort_order?: "asc" | "desc" }): Promise<ApiComputersListStatusHistoryResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `page` | `number` | No | query | Page number, from 1. Default 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 10. |
| `sort_by` | `"transition_time" \| "created_at" \| "to_status" \| "from_status"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `ApiComputersListStatusHistoryResponse`

**CLI:** `hoody computers statushistory list`

---

### `listStatusHistoryAll`

**GET** `/api/v1/computers/{id}/status-logs`

Get status logs for a computer (collect all pages)

```typescript
client.api.computers.listStatusHistoryAll(id: string, options?: { page?: number; limit?: number; sort_by?: "transition_time" | "created_at" | "to_status" | "from_status"; sort_order?: "asc" | "desc" }): Promise<NonNullable<NonNullable<ApiComputersListStatusHistoryResponse['data']>['logs']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `page` | `number` | No | query | Page number, from 1. Default 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 10. |
| `sort_by` | `"transition_time" \| "created_at" \| "to_status" \| "from_status"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `NonNullable<NonNullable<ApiComputersListStatusHistoryResponse['data']>['logs']>[number][]`

---

### `listStatusHistoryIterator`

**GET** `/api/v1/computers/{id}/status-logs`

Get status logs for a computer (async iterator)

```typescript
client.api.computers.listStatusHistoryIterator(id: string, options?: { page?: number; limit?: number; sort_by?: "transition_time" | "created_at" | "to_status" | "from_status"; sort_order?: "asc" | "desc" }): AsyncIterableIterator<NonNullable<NonNullable<ApiComputersListStatusHistoryResponse['data']>['logs']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `page` | `number` | No | query | Page number, from 1. Default 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 10. |
| `sort_by` | `"transition_time" \| "created_at" \| "to_status" \| "from_status"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiComputersListStatusHistoryResponse['data']>['logs']>[number]>`

---

### `pause`

**POST** `/api/v1/computers/{id}/{operation}`

Manage computer

```typescript
client.api.computers.pause(id: string, data?: ApiComputersPauseRequest): Promise<ApiComputersPauseResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to manage |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersPauseResponse`

**CLI:** `hoody computers pause`

---

### `restart`

**POST** `/api/v1/computers/{id}/{operation}`

Manage computer

```typescript
client.api.computers.restart(id: string, data?: ApiComputersRestartRequest): Promise<ApiComputersRestartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to manage |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersRestartResponse`

**CLI:** `hoody computers restart`

---

### `resume`

**POST** `/api/v1/computers/{id}/{operation}`

Manage computer

```typescript
client.api.computers.resume(id: string, data?: ApiComputersResumeRequest): Promise<ApiComputersResumeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to manage |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersResumeResponse`

**CLI:** `hoody computers resume`

---

### `setDefault`

**POST** `/api/v1/computers/{id}/make-default`

Make a computer your default

```typescript
client.api.computers.setDefault(id: string): Promise<ApiComputersSetDefaultResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | ID of the computer to make your default |

**Returns:** `ApiComputersSetDefaultResponse`

**CLI:** `hoody computers default set`

---

### `start`

**POST** `/api/v1/computers/{id}/{operation}`

Manage computer

```typescript
client.api.computers.start(id: string, data?: ApiComputersStartRequest): Promise<ApiComputersStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to manage |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersStartResponse`

**CLI:** `hoody computers start`

---

### `stop`

**POST** `/api/v1/computers/{id}/{operation}`

Manage computer

```typescript
client.api.computers.stop(id: string, data: ApiComputersStopRequest | undefined, options: { force: true }): Promise<ApiComputersStopResponse>
client.api.computers.stop(id: string, data?: ApiComputersStopRequest, options?: { force?: false }): Promise<ApiComputersStopResponse>
client.api.computers.stop(id: string, data?: ApiComputersStopRequest, options?: { force?: boolean }): Promise<ApiComputersStopResponse> | Promise<ApiComputersStopResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to manage |
| `data` | `object` | No | body |  |
| `force` | `boolean` | No | option | Kill the computer without a graceful shutdown (the force-stop operation). |

**Returns:** `ApiComputersStopResponse`

**CLI:** `hoody computers stop`

---

### `sync`

**POST** `/api/v1/computers/{id}/sync`

Sync a copied computer with its source

```typescript
client.api.computers.sync(id: string): Promise<ApiComputersSyncResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to sync (must have been created via copy) |

**Returns:** `ApiComputersSyncResponse`

**CLI:** `hoody computers sync`

---

### `update`

**PUT** `/api/v1/computers/{id}`

Update a computer

```typescript
client.api.computers.update(id: string, data: ApiComputersUpdateRequest, options?: { ifMatch?: string }): Promise<ApiComputersUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to update |
| `data` | `ApiComputersUpdateRequest` | Yes | body |  |
| `ifMatch` | `string` | No | header | Save only over the settings you read: the ETag from an earlier GET or PUT of this computer. If its editable settings now differ from the ones that tag names, the answer is 412 PRECONDITION_FAILED and nothing is saved. Without it the update is unconditional. |

**Returns:** `ApiComputersUpdateResponse`

**CLI:** `hoody computers update`

---

## `client.api.computers.env` (4 methods)

### `delete`

**DELETE** `/api/v1/computers/{id}/env/{key}`

Delete a single environment variable

```typescript
client.api.computers.env.delete(id: string, key: string): Promise<ApiComputersEnvDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `key` | `string` | Yes | path | Environment variable key. This path accepts names of at most 100 characters (a new variable never has a longer one). A name stored before that rule (101 to 128 characters) stays valid; update or remove it with a whole-computer `PUT /api/v1/computers/{id}`. |

**Returns:** `ApiComputersEnvDeleteResponse`

**CLI:** `hoody computers env delete`

---

### `list`

**GET** `/api/v1/computers/{id}/env`

List computer environment variables

```typescript
client.api.computers.env.list(id: string): Promise<ApiComputersEnvListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiComputersEnvListResponse`

**CLI:** `hoody computers env list`

---

### `set`

**PUT** `/api/v1/computers/{id}/env/{key}`

Set a single environment variable

```typescript
client.api.computers.env.set(id: string, key: string, data: ApiComputersEnvSetRequest): Promise<ApiComputersEnvSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `key` | `string` | Yes | path | Environment variable key. This path accepts names of at most 100 characters (a new variable never has a longer one). A name stored before that rule (101 to 128 characters) stays valid; update or remove it with a whole-computer `PUT /api/v1/computers/{id}`. |
| `data` | `ApiComputersEnvSetRequest` | Yes | body |  |

**Returns:** `ApiComputersEnvSetResponse`

**CLI:** `hoody computers env set`

---

### `update`

**PUT** `/api/v1/computers/{id}/env`

Bulk set computer environment variables

```typescript
client.api.computers.env.update(id: string, data: ApiComputersEnvUpdateRequest): Promise<ApiComputersEnvUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiComputersEnvUpdateRequest` | Yes | body |  |

**Returns:** `ApiComputersEnvUpdateResponse`

**CLI:** `hoody computers env update`

---

## `client.api.computers.proxy` (30 methods)

### `changePermissions`

**PATCH** `/api/v1/computers/{id}/proxy/permissions/groups`

Change several computer groups in one write

```typescript
client.api.computers.proxy.changePermissions(id: string, data: ApiComputersProxyChangePermissionsRequest, options: { ifMatch: string }): Promise<ApiComputersProxyChangePermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiComputersProxyChangePermissionsRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxyChangePermissionsResponse`

---

### `clearGroupPermissions`

**DELETE** `/api/v1/computers/{id}/proxy/permissions/permissions/{groupName}`

Remove all program permissions for a computer group

```typescript
client.api.computers.proxy.clearGroupPermissions(id: string, groupName: string, options: { ifMatch: string }): Promise<ApiComputersProxyClearGroupPermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `groupName` | `string` | Yes | path | Group name |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxyClearGroupPermissionsResponse`

**CLI:** `hoody computers proxy groups permissions clear`

---

### `clearHooks`

**DELETE** `/api/v1/computers/{id}/proxy/hooks/{service}`

Clear all hooks for a service

```typescript
client.api.computers.proxy.clearHooks(id: string, service: string, options: { ifMatch: string }): Promise<ApiComputersProxyClearHooksResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Canonical name of the computer program the hook applies to. Every program takes hooks except logs, egress and cdp, which answer 404. Adding a hook under another name, or under an alias of a program name, is refused with 422; the message lists the names that take hooks. |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition |

**Returns:** `ApiComputersProxyClearHooksResponse`

**CLI:** `hoody computers proxy hooks clear`

---

### `createHook`

**POST** `/api/v1/computers/{id}/proxy/hooks/{service}`

Append or insert a new hook

```typescript
client.api.computers.proxy.createHook(id: string, service: string, data: ApiComputersProxyCreateHookRequest, options: { ifMatch: string }): Promise<ApiComputersProxyCreateHookResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Canonical name of the computer program the hook applies to. Every program takes hooks except logs, egress and cdp, which answer 404. Adding a hook under another name, or under an alias of a program name, is refused with 422; the message lists the names that take hooks. |
| `data` | `ApiComputersProxyCreateHookRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition |

**Returns:** `ApiComputersProxyCreateHookResponse`

**CLI:** `hoody computers proxy hooks create`

---

### `deleteGroup`

**DELETE** `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}`

Remove computer authentication group

```typescript
client.api.computers.proxy.deleteGroup(id: string, groupName: string, options: { ifMatch: string }): Promise<ApiComputersProxyDeleteGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `groupName` | `string` | Yes | path | Group name to remove |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxyDeleteGroupResponse`

**CLI:** `hoody computers proxy groups delete`

---

### `deleteGroupPermission`

**DELETE** `/api/v1/computers/{id}/proxy/permissions/permissions/{groupName}/{program}`

Remove a single program permission for a computer group

```typescript
client.api.computers.proxy.deleteGroupPermission(id: string, groupName: string, program: string, options: { ifMatch: string }): Promise<ApiComputersProxyDeleteGroupPermissionResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `groupName` | `string` | Yes | path | Group name |
| `program` | `string` | Yes | path | Program name (e.g., http, ssh, files) |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxyDeleteGroupPermissionResponse`

**CLI:** `hoody computers proxy groups permissions delete`

---

### `deleteHook`

**DELETE** `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}`

Remove a hook

```typescript
client.api.computers.proxy.deleteHook(id: string, service: string, hookId: string, options: { ifMatch: string }): Promise<ApiComputersProxyDeleteHookResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Canonical name of the computer program the hook applies to. Every program takes hooks except logs, egress and cdp, which answer 404. Adding a hook under another name, or under an alias of a program name, is refused with 422; the message lists the names that take hooks. |
| `hookId` | `string` | Yes | path | 26-char Crockford base32 ULID (lowercase) |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition |

**Returns:** `ApiComputersProxyDeleteHookResponse`

**CLI:** `hoody computers proxy hooks delete`

---

### `deletePermissions`

**DELETE** `/api/v1/computers/{id}/proxy/permissions`

Delete computer proxy permissions

```typescript
client.api.computers.proxy.deletePermissions(id: string, options: { ifMatch: string }): Promise<ApiComputersProxyDeletePermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxyDeletePermissionsResponse`

**CLI:** `hoody computers proxy permissions delete`

---

### `disable`

**PATCH** `/api/v1/computers/{id}/proxy/permissions/state`

Update computer proxy enable state

```typescript
client.api.computers.proxy.disable(id: string, data: Omit<ApiComputersProxyDisableRequest, "enable_proxy"> | undefined, options: { ifMatch: string }): Promise<ApiComputersProxyDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersProxyDisableResponse`

**CLI:** `hoody computers proxy disable`

---

### `enable`

**PATCH** `/api/v1/computers/{id}/proxy/permissions/state`

Update computer proxy enable state

```typescript
client.api.computers.proxy.enable(id: string, data: Omit<ApiComputersProxyEnableRequest, "enable_proxy"> | undefined, options: { ifMatch: string }): Promise<ApiComputersProxyEnableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |
| `data` | `object` | No | body |  |

**Returns:** `ApiComputersProxyEnableResponse`

**CLI:** `hoody computers proxy enable`

---

### `getEffectivePermissions`

**GET** `/api/v1/computers/{id}/proxy/permissions/effective`

Get the proxy permissions that apply to a computer

```typescript
client.api.computers.proxy.getEffectivePermissions(id: string): Promise<ApiComputersProxyGetEffectivePermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiComputersProxyGetEffectivePermissionsResponse`

**CLI:** `hoody computers proxy permissions effective get`

---

### `getHook`

**GET** `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}`

Get a single hook by id

```typescript
client.api.computers.proxy.getHook(id: string, service: string, hookId: string): Promise<ApiComputersProxyGetHookResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Canonical name of the computer program the hook applies to. Every program takes hooks except logs, egress and cdp, which answer 404. Adding a hook under another name, or under an alias of a program name, is refused with 422; the message lists the names that take hooks. |
| `hookId` | `string` | Yes | path | 26-char Crockford base32 ULID (lowercase) |

**Returns:** `ApiComputersProxyGetHookResponse & { etag?: string }`

**CLI:** `hoody computers proxy hooks get`

---

### `getPermissions`

**GET** `/api/v1/computers/{id}/proxy/permissions`

Get computer proxy permissions

```typescript
client.api.computers.proxy.getPermissions(id: string): Promise<ApiComputersProxyGetPermissionsResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiComputersProxyGetPermissionsResponse & { etag?: string }`

**CLI:** `hoody computers proxy permissions get`

---

### `getService`

**GET** `/api/v1/computers/{id}/proxy/services/{service}`

Get merged proxy view for a service

```typescript
client.api.computers.proxy.getService(id: string, service: string): Promise<ApiComputersProxyGetServiceResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Service name, or `*` for the cells that apply to every service |

**Returns:** `ApiComputersProxyGetServiceResponse`

**CLI:** `hoody computers proxy services get`

---

### `getSettings`

**GET** `/api/v1/computers/{id}/proxy/settings`

Get computer proxy root settings

```typescript
client.api.computers.proxy.getSettings(id: string): Promise<ApiComputersProxyGetSettingsResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiComputersProxyGetSettingsResponse & { etag?: string }`

**CLI:** `hoody computers proxy settings get`

---

### `getUsage`

**GET** `/api/v1/computers/{id}/proxy-usage`

Get proxied-usage documents for a computer

```typescript
client.api.computers.proxy.getUsage(id: string, options: { from: string; to: string }): Promise<ApiComputersProxyGetUsageResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer id |
| `from` | `string` | Yes | query | First month, inclusive (YYYY-MM), from 2020-01. |
| `to` | `string` | Yes | query | Last month, inclusive (YYYY-MM), up to 2099-12 and not before `from`. At most 12 months. |

**Returns:** `ApiComputersProxyGetUsageResponse`

**CLI:** `hoody computers proxy usage get`

---

### `listGroups`

**GET** `/api/v1/computers/{id}/proxy/groups`

List computer proxy groups

```typescript
client.api.computers.proxy.listGroups(id: string): Promise<ApiComputersProxyListGroupsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiComputersProxyListGroupsResponse`

**CLI:** `hoody computers proxy groups list`

---

### `listHooks`

**GET** `/api/v1/computers/{id}/proxy/hooks`

List all proxy hooks for a computer

```typescript
client.api.computers.proxy.listHooks(id: string): Promise<ApiComputersProxyListHooksResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiComputersProxyListHooksResponse`

**CLI:** `hoody computers proxy hooks list`

---

### `listHooksByService`

**GET** `/api/v1/computers/{id}/proxy/hooks/{service}`

List hooks for a specific service

```typescript
client.api.computers.proxy.listHooksByService(id: string, service: string): Promise<ApiComputersProxyListHooksByServiceResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Canonical name of the computer program the hook applies to. Every program takes hooks except logs, egress and cdp, which answer 404. Adding a hook under another name, or under an alias of a program name, is refused with 422; the message lists the names that take hooks. |

**Returns:** `ApiComputersProxyListHooksByServiceResponse & { etag?: string }`

**CLI:** `hoody computers proxy hooks list <service>`

---

### `listServices`

**GET** `/api/v1/computers/{id}/proxy/services`

List services referenced in proxy config

```typescript
client.api.computers.proxy.listServices(id: string): Promise<ApiComputersProxyListServicesResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiComputersProxyListServicesResponse`

**CLI:** `hoody computers proxy services list`

---

### `moveHook`

**PATCH** `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}/position`

Move a hook to a new position

```typescript
client.api.computers.proxy.moveHook(id: string, service: string, hookId: string, data: ApiComputersProxyMoveHookRequest, options: { ifMatch: string }): Promise<ApiComputersProxyMoveHookResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Canonical name of the computer program the hook applies to. Every program takes hooks except logs, egress and cdp, which answer 404. Adding a hook under another name, or under an alias of a program name, is refused with 422; the message lists the names that take hooks. |
| `hookId` | `string` | Yes | path | 26-char Crockford base32 ULID (lowercase) |
| `data` | `ApiComputersProxyMoveHookRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition |

**Returns:** `ApiComputersProxyMoveHookResponse`

**CLI:** `hoody computers proxy hooks move`

---

### `setDefault`

**PATCH** `/api/v1/computers/{id}/proxy/permissions/default`

Update computer default proxy permission policy

```typescript
client.api.computers.proxy.setDefault(id: string, data: ApiComputersProxySetDefaultRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetDefaultResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiComputersProxySetDefaultRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxySetDefaultResponse`

**CLI:** `hoody computers proxy default set`

---

### `setGroupPermission`

**PUT** `/api/v1/computers/{id}/proxy/permissions/permissions/{groupName}`

Set computer group program permission

```typescript
client.api.computers.proxy.setGroupPermission(id: string, groupName: string, data: ApiComputersProxySetGroupPermissionRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetGroupPermissionResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path | A group of this computer's document or of its project. On a realm host only this document's groups and the names it already references are accepted (404 Group not found otherwise); add a new reference to a project group from the base domain. |
| `data` | `ApiComputersProxySetGroupPermissionRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxySetGroupPermissionResponse`

**CLI:** `hoody computers proxy groups permissions set`

---

### `setHook`

**PUT** `/api/v1/computers/{id}/proxy/hooks/{service}/{hookId}`

Replace a hook in place

```typescript
client.api.computers.proxy.setHook(id: string, service: string, hookId: string, data: ApiComputersProxySetHookRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetHookResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `service` | `string` | Yes | path | Canonical name of the computer program the hook applies to. Every program takes hooks except logs, egress and cdp, which answer 404. Adding a hook under another name, or under an alias of a program name, is refused with 422; the message lists the names that take hooks. |
| `hookId` | `string` | Yes | path | 26-char Crockford base32 ULID (lowercase) |
| `data` | `ApiComputersProxySetHookRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition |

**Returns:** `ApiComputersProxySetHookResponse`

**CLI:** `hoody computers proxy hooks set`

---

### `setIpGroup`

**PUT** `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/ip`

Set IP authentication group (computer)

```typescript
client.api.computers.proxy.setIpGroup(id: string, groupName: string, data: ApiComputersProxySetIpGroupRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetIpGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiComputersProxySetIpGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxySetIpGroupResponse`

**CLI:** `hoody computers proxy groups ip set`

---

### `setJwtGroup`

**PUT** `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/jwt`

Set JWT authentication group (computer)

```typescript
client.api.computers.proxy.setJwtGroup(id: string, groupName: string, data: ApiComputersProxySetJwtGroupRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetJwtGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiComputersProxySetJwtGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxySetJwtGroupResponse`

**CLI:** `hoody computers proxy groups jwt set`

---

### `setPasswordGroup`

**PUT** `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/password`

Set password authentication group (computer)

```typescript
client.api.computers.proxy.setPasswordGroup(id: string, groupName: string, data: ApiComputersProxySetPasswordGroupRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetPasswordGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiComputersProxySetPasswordGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxySetPasswordGroupResponse`

**CLI:** `hoody computers proxy groups password set`

---

### `setPermissions`

**PUT** `/api/v1/computers/{id}/proxy/permissions`

Replace computer proxy permissions JSON

```typescript
client.api.computers.proxy.setPermissions(id: string, data: ApiComputersProxySetPermissionsRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetPermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiComputersProxySetPermissionsRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxySetPermissionsResponse`

**CLI:** `hoody computers proxy permissions set`

---

### `setTokenGroup`

**PUT** `/api/v1/computers/{id}/proxy/permissions/groups/{groupName}/token`

Set token authentication group (computer)

```typescript
client.api.computers.proxy.setTokenGroup(id: string, groupName: string, data: ApiComputersProxySetTokenGroupRequest, options: { ifMatch: string }): Promise<ApiComputersProxySetTokenGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiComputersProxySetTokenGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiComputersProxySetTokenGroupResponse`

**CLI:** `hoody computers proxy groups token set`

---

### `updateSettings`

**PUT** `/api/v1/computers/{id}/proxy/settings`

Update computer proxy root settings

```typescript
client.api.computers.proxy.updateSettings(id: string, data: ApiComputersProxyUpdateSettingsRequest, options: { ifMatch: string }): Promise<ApiComputersProxyUpdateSettingsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiComputersProxyUpdateSettingsRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition |

**Returns:** `ApiComputersProxyUpdateSettingsResponse`

**CLI:** `hoody computers proxy settings update`

---

## `client.api.domains` (26 methods)

### `cancelTransferCodeRequest`

**DELETE** `/api/v1/domains/{domain}/transfer-code-request`

Cancel a transfer code request

```typescript
client.api.domains.cancelTransferCodeRequest(domain: string, options?: { request_id?: string; withdraw_sent?: boolean }): Promise<ApiDomainsCancelTransferCodeRequestResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `request_id` | `string` | No | query | The id of the request to cancel (`transfer_out.request.id`). |
| `withdraw_sent` | `boolean` | No | query | true: withdraw the request named by `request_id` even when its code was already emailed. The emailed code may still work. |

**Returns:** `ApiDomainsCancelTransferCodeRequestResponse`

**CLI:** `hoody domains transfercode cancel`

---

### `check`

**GET** `/api/v1/domains/check`

Check whether domain names are available

```typescript
client.api.domains.check(options: { names: string }): Promise<ApiDomainsCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `names` | `string` | Yes | query | Names to check, comma-separated, for example example.com,example.dev. At most 10. |

**Returns:** `ApiDomainsCheckResponse`

**CLI:** `hoody domains check`

---

### `disableAutoRenew`

**PUT** `/api/v1/domains/{domain}/auto-renew`

Turn auto-renew on or off

```typescript
client.api.domains.disableAutoRenew(domain: string, data?: Omit<ApiDomainsDisableAutoRenewRequest, "auto_renew" | "renew_lead_days">): Promise<ApiDomainsDisableAutoRenewResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `object` | No | body |  |

**Returns:** `ApiDomainsDisableAutoRenewResponse`

**CLI:** `hoody domains autorenew disable`

---

### `disableTransferLock`

**PUT** `/api/v1/domains/{domain}/transfer-lock`

Turn the transfer lock on or off

```typescript
client.api.domains.disableTransferLock(domain: string, data?: Omit<ApiDomainsDisableTransferLockRequest, "transfer_lock">): Promise<ApiDomainsDisableTransferLockResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `object` | No | body |  |

**Returns:** `ApiDomainsDisableTransferLockResponse`

**CLI:** `hoody domains transferlock disable`

---

### `disableWhoisPrivacy`

**PUT** `/api/v1/domains/{domain}/whois-privacy`

Turn WHOIS privacy on or off

```typescript
client.api.domains.disableWhoisPrivacy(domain: string, data?: Omit<ApiDomainsDisableWhoisPrivacyRequest, "whois_privacy">): Promise<ApiDomainsDisableWhoisPrivacyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `object` | No | body |  |

**Returns:** `ApiDomainsDisableWhoisPrivacyResponse`

**CLI:** `hoody domains whoisprivacy disable`

---

### `enableAutoRenew`

**PUT** `/api/v1/domains/{domain}/auto-renew`

Turn auto-renew on or off

```typescript
client.api.domains.enableAutoRenew(domain: string, data?: Omit<ApiDomainsEnableAutoRenewRequest, "auto_renew">): Promise<ApiDomainsEnableAutoRenewResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `object` | No | body |  |

**Returns:** `ApiDomainsEnableAutoRenewResponse`

**CLI:** `hoody domains autorenew enable`

---

### `enableTransferLock`

**PUT** `/api/v1/domains/{domain}/transfer-lock`

Turn the transfer lock on or off

```typescript
client.api.domains.enableTransferLock(domain: string, data?: Omit<ApiDomainsEnableTransferLockRequest, "transfer_lock">): Promise<ApiDomainsEnableTransferLockResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `object` | No | body |  |

**Returns:** `ApiDomainsEnableTransferLockResponse`

**CLI:** `hoody domains transferlock enable`

---

### `enableWhoisPrivacy`

**PUT** `/api/v1/domains/{domain}/whois-privacy`

Turn WHOIS privacy on or off

```typescript
client.api.domains.enableWhoisPrivacy(domain: string, data?: Omit<ApiDomainsEnableWhoisPrivacyRequest, "whois_privacy">): Promise<ApiDomainsEnableWhoisPrivacyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `object` | No | body |  |

**Returns:** `ApiDomainsEnableWhoisPrivacyResponse`

**CLI:** `hoody domains whoisprivacy enable`

---

### `get`

**GET** `/api/v1/domains/{domain}`

Get one domain

```typescript
client.api.domains.get(domain: string): Promise<ApiDomainsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsGetResponse`

**CLI:** `hoody domains get`

---

### `getAuthCode`

**POST** `/api/v1/domains/{domain}/auth-code`

Get the transfer code of a domain

```typescript
client.api.domains.getAuthCode(domain: string, data?: ApiDomainsGetAuthCodeRequest): Promise<ApiDomainsGetAuthCodeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsGetAuthCodeRequest` | No | body |  |

**Returns:** `ApiDomainsGetAuthCodeResponse`

**CLI:** `hoody domains authcode get`

---

### `getLimits`

**GET** `/api/v1/domains/limits`

Get your domain limits

```typescript
client.api.domains.getLimits(): Promise<ApiDomainsGetLimitsResponse>
```

**Returns:** `ApiDomainsGetLimitsResponse`

**CLI:** `hoody domains limits get`

---

### `getNameservers`

**GET** `/api/v1/domains/{domain}/nameservers`

Get the nameservers of a domain

```typescript
client.api.domains.getNameservers(domain: string): Promise<ApiDomainsGetNameserversResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsGetNameserversResponse`

**CLI:** `hoody domains nameservers get`

---

### `getRegistrant`

**GET** `/api/v1/domains/{domain}/registrant`

Get the owner of a domain

```typescript
client.api.domains.getRegistrant(domain: string): Promise<ApiDomainsGetRegistrantResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsGetRegistrantResponse`

**CLI:** `hoody domains registrant get`

---

### `getVerification`

**GET** `/api/v1/domains/{domain}/verification`

Get the owner email confirmation of a domain

```typescript
client.api.domains.getVerification(domain: string): Promise<ApiDomainsGetVerificationResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsGetVerificationResponse`

**CLI:** `hoody domains verification get`

---

### `list`

**GET** `/api/v1/domains`

List your domains

```typescript
client.api.domains.list(options?: { limit?: number; cursor?: string; status?: "pending" | "active" | "expired" | "redemption" | "pending_delete" | "deleted" | "failed" | "transferred_out" }): Promise<ApiDomainsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page. |
| `cursor` | `string` | No | query | The `next_cursor` of the page before. |
| `status` | `"pending" \| "active" \| "expired" \| "redemption" \| "pending_delete" \| "deleted" \| "failed" \| "transferred_out"` | No | query | Only domains in this status. |

**Returns:** `ApiDomainsListResponse`

**CLI:** `hoody domains list`

---

### `listAll`

**GET** `/api/v1/domains`

List your domains (collect all pages)

```typescript
client.api.domains.listAll(options?: { limit?: number; cursor?: string; status?: "pending" | "active" | "expired" | "redemption" | "pending_delete" | "deleted" | "failed" | "transferred_out" }): Promise<NonNullable<NonNullable<ApiDomainsListResponse['data']>['items']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page. |
| `cursor` | `string` | No | query | The `next_cursor` of the page before. |
| `status` | `"pending" \| "active" \| "expired" \| "redemption" \| "pending_delete" \| "deleted" \| "failed" \| "transferred_out"` | No | query | Only domains in this status. |

**Returns:** `NonNullable<NonNullable<ApiDomainsListResponse['data']>['items']>[number][]`

---

### `listIterator`

**GET** `/api/v1/domains`

List your domains (async iterator)

```typescript
client.api.domains.listIterator(options?: { limit?: number; cursor?: string; status?: "pending" | "active" | "expired" | "redemption" | "pending_delete" | "deleted" | "failed" | "transferred_out" }): AsyncIterableIterator<NonNullable<NonNullable<ApiDomainsListResponse['data']>['items']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page. |
| `cursor` | `string` | No | query | The `next_cursor` of the page before. |
| `status` | `"pending" \| "active" \| "expired" \| "redemption" \| "pending_delete" \| "deleted" \| "failed" \| "transferred_out"` | No | query | Only domains in this status. |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiDomainsListResponse['data']>['items']>[number]>`

---

### `point`

**POST** `/api/v1/domains/{domain}/point`

Point a domain at a computer

```typescript
client.api.domains.point(domain: string, data: ApiDomainsPointRequest): Promise<ApiDomainsPointResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsPointRequest` | Yes | body |  |

**Returns:** `ApiDomainsPointResponse`

**CLI:** `hoody domains point`

---

### `quote`

**GET** `/api/v1/domains/quote`

Quote a registration or renewal

```typescript
client.api.domains.quote(options: { name: string; action?: "register" | "renew"; years?: number; registration_mode?: "own_name" | "through_hoody" }): Promise<ApiDomainsQuoteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `name` | `string` | Yes | query | The domain name, for example example.com. |
| `action` | `"register" \| "renew"` | No | query |  |
| `years` | `number` | No | query |  |
| `registration_mode` | `"own_name" \| "through_hoody"` | No | query | Only read for action register. |

**Returns:** `ApiDomainsQuoteResponse`

**CLI:** `hoody domains quote`

---

### `register`

**POST** `/api/v1/domains`

Register a domain

```typescript
client.api.domains.register(data: ApiDomainsRegisterRequest): Promise<ApiDomainsRegisterResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiDomainsRegisterRequest` | Yes | body |  |

**Returns:** `ApiDomainsRegisterResponse`

**CLI:** `hoody domains register`

---

### `renew`

**POST** `/api/v1/domains/{domain}/renew`

Renew a domain

```typescript
client.api.domains.renew(domain: string, data: ApiDomainsRenewRequest): Promise<ApiDomainsRenewResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsRenewRequest` | Yes | body |  |

**Returns:** `ApiDomainsRenewResponse`

**CLI:** `hoody domains renew`

---

### `requestTransferCode`

**POST** `/api/v1/domains/{domain}/transfer-code-request`

Request the transfer code of a domain

```typescript
client.api.domains.requestTransferCode(domain: string, data?: ApiDomainsRequestTransferCodeRequest): Promise<ApiDomainsRequestTransferCodeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsRequestTransferCodeRequest` | No | body |  |

**Returns:** `ApiDomainsRequestTransferCodeResponse`

**CLI:** `hoody domains transfercode request`

---

### `sendVerification`

**POST** `/api/v1/domains/{domain}/verification/send`

Send the owner email confirmation again

```typescript
client.api.domains.sendVerification(domain: string): Promise<ApiDomainsSendVerificationResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsSendVerificationResponse`

**CLI:** `hoody domains verification send`

---

### `setNameservers`

**PUT** `/api/v1/domains/{domain}/nameservers`

Set the nameservers of a domain

```typescript
client.api.domains.setNameservers(domain: string, data: ApiDomainsSetNameserversRequest): Promise<ApiDomainsSetNameserversResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsSetNameserversRequest` | Yes | body |  |

**Returns:** `ApiDomainsSetNameserversResponse`

**CLI:** `hoody domains nameservers set`

---

### `unpoint`

**POST** `/api/v1/domains/{domain}/unpoint`

Stop pointing a domain at a computer

```typescript
client.api.domains.unpoint(domain: string): Promise<ApiDomainsUnpointResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsUnpointResponse`

**CLI:** `hoody domains unpoint`

---

### `updateRegistrant`

**PATCH** `/api/v1/domains/{domain}/registrant`

Change the address and phone of a domain's owner

```typescript
client.api.domains.updateRegistrant(domain: string, data: ApiDomainsUpdateRegistrantRequest): Promise<ApiDomainsUpdateRegistrantResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsUpdateRegistrantRequest` | Yes | body |  |

**Returns:** `ApiDomainsUpdateRegistrantResponse`

**CLI:** `hoody domains registrant update`

---

## `client.api.domains.contacts` (6 methods)

### `create`

**POST** `/api/v1/domains/contacts`

Save a contact

```typescript
client.api.domains.contacts.create(data: ApiDomainsContactsCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiDomainsContactsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiDomainsContactsCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Makes the create safe to retry. 1 to 128 printable characters, for example a UUID; use a new key for each new contact. A retry with the same key and the same body answers the contact the first request saved. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiDomainsContactsCreateResponse`

**CLI:** `hoody domains contacts create`

---

### `delete`

**DELETE** `/api/v1/domains/contacts/{id}`

Delete a contact

```typescript
client.api.domains.contacts.delete(id: string): Promise<ApiDomainsContactsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | The id of the contact. |

**Returns:** `ApiDomainsContactsDeleteResponse`

**CLI:** `hoody domains contacts delete`

---

### `get`

**GET** `/api/v1/domains/contacts/{id}`

Get one contact

```typescript
client.api.domains.contacts.get(id: string): Promise<ApiDomainsContactsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | The id of the contact. |

**Returns:** `ApiDomainsContactsGetResponse`

**CLI:** `hoody domains contacts get`

---

### `list`

**GET** `/api/v1/domains/contacts`

List your contacts

```typescript
client.api.domains.contacts.list(): Promise<ApiDomainsContactsListResponse>
```

**Returns:** `ApiDomainsContactsListResponse`

**CLI:** `hoody domains contacts list`

---

### `setDefault`

**POST** `/api/v1/domains/contacts/{id}/make-default`

Make a contact the default

```typescript
client.api.domains.contacts.setDefault(id: string): Promise<ApiDomainsContactsSetDefaultResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | The id of the contact. |

**Returns:** `ApiDomainsContactsSetDefaultResponse`

**CLI:** `hoody domains contacts default set`

---

### `update`

**PATCH** `/api/v1/domains/contacts/{id}`

Change a contact

```typescript
client.api.domains.contacts.update(id: string, data: ApiDomainsContactsUpdateRequest): Promise<ApiDomainsContactsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | The id of the contact. |
| `data` | `ApiDomainsContactsUpdateRequest` | Yes | body |  |

**Returns:** `ApiDomainsContactsUpdateResponse`

**CLI:** `hoody domains contacts update`

---

## `client.api.domains.dns` (8 methods)

### `create`

**POST** `/api/v1/domains/{domain}/dns/records`

Add a DNS record

```typescript
client.api.domains.dns.create(domain: string, data: ApiDomainsDnsCreateRequest, options?: { ifMatch?: string }): Promise<ApiDomainsDnsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsDnsCreateRequest` | Yes | body |  |
| `ifMatch` | `string` | No | header | Optional. The etag of the records as you last read them (zone:v&lt;N&gt;): the change is then refused with 412 if they changed since. |

**Returns:** `ApiDomainsDnsCreateResponse`

**CLI:** `hoody domains dns create`

---

### `delete`

**DELETE** `/api/v1/domains/{domain}/dns/records/{recordId}`

Delete a DNS record

```typescript
client.api.domains.dns.delete(domain: string, recordId: string, options?: { ifMatch?: string }): Promise<ApiDomainsDnsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `recordId` | `string` | Yes | path | The id of the record. |
| `ifMatch` | `string` | No | header | Optional. The etag of the records as you last read them (zone:v&lt;N&gt;): the change is then refused with 412 if they changed since. |

**Returns:** `ApiDomainsDnsDeleteResponse`

**CLI:** `hoody domains dns delete`

---

### `export`

**GET** `/api/v1/domains/{domain}/dns/export`

Export the DNS records as a zone file

```typescript
client.api.domains.dns.export(domain: string): Promise<ApiResponse<string>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiResponse<string>`

**CLI:** `hoody domains dns export`

---

### `get`

**GET** `/api/v1/domains/{domain}/dns/records/{recordId}`

Get one DNS record

```typescript
client.api.domains.dns.get(domain: string, recordId: string): Promise<ApiDomainsDnsGetResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `recordId` | `string` | Yes | path | The id of the record. |

**Returns:** `ApiDomainsDnsGetResponse & { etag?: string }`

**CLI:** `hoody domains dns get`

---

### `getStatus`

**GET** `/api/v1/domains/{domain}/dns`

Get the DNS status of a domain

```typescript
client.api.domains.dns.getStatus(domain: string): Promise<ApiDomainsDnsGetStatusResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsDnsGetStatusResponse`

**CLI:** `hoody domains dns status`

---

### `list`

**GET** `/api/v1/domains/{domain}/dns/records`

List the DNS records of a domain

```typescript
client.api.domains.dns.list(domain: string): Promise<ApiDomainsDnsListResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |

**Returns:** `ApiDomainsDnsListResponse & { etag?: string }`

**CLI:** `hoody domains dns list`

---

### `set`

**PUT** `/api/v1/domains/{domain}/dns/records`

Replace all DNS records

```typescript
client.api.domains.dns.set(domain: string, data: ApiDomainsDnsSetRequest, options: { ifMatch: string }): Promise<ApiDomainsDnsSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `data` | `ApiDomainsDnsSetRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | Required. The etag of the records as you last read them (zone:v&lt;N&gt;). The replace is refused with 412 if they changed since. |

**Returns:** `ApiDomainsDnsSetResponse`

**CLI:** `hoody domains dns set`

---

### `update`

**PATCH** `/api/v1/domains/{domain}/dns/records/{recordId}`

Change a DNS record

```typescript
client.api.domains.dns.update(domain: string, recordId: string, data: ApiDomainsDnsUpdateRequest, options?: { ifMatch?: string }): Promise<ApiDomainsDnsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain` | `string` | Yes | path | The domain name, for example example.com, or the id of the domain. |
| `recordId` | `string` | Yes | path | The id of the record. |
| `data` | `ApiDomainsDnsUpdateRequest` | Yes | body |  |
| `ifMatch` | `string` | No | header | Optional. The etag of the records as you last read them (zone:v&lt;N&gt;): the change is then refused with 412 if they changed since. |

**Returns:** `ApiDomainsDnsUpdateResponse`

**CLI:** `hoody domains dns update`

---

## `client.api.domains.orders` (4 methods)

### `get`

**GET** `/api/v1/domains/orders/{id}`

Get one domain order

```typescript
client.api.domains.orders.get(id: string): Promise<ApiDomainsOrdersGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | The order id. |

**Returns:** `ApiDomainsOrdersGetResponse`

**CLI:** `hoody domains orders get`

---

### `list`

**GET** `/api/v1/domains/orders`

List your domain orders

```typescript
client.api.domains.orders.list(options?: { limit?: number; cursor?: string; domain?: string }): Promise<ApiDomainsOrdersListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query |  |
| `domain` | `string` | No | query | Only the orders of this domain: its id, or its name (for example example.com). |

**Returns:** `ApiDomainsOrdersListResponse`

**CLI:** `hoody domains orders list`

---

### `listAll`

**GET** `/api/v1/domains/orders`

List your domain orders (collect all pages)

```typescript
client.api.domains.orders.listAll(options?: { limit?: number; cursor?: string; domain?: string }): Promise<NonNullable<NonNullable<ApiDomainsOrdersListResponse['data']>['items']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query |  |
| `domain` | `string` | No | query | Only the orders of this domain: its id, or its name (for example example.com). |

**Returns:** `NonNullable<NonNullable<ApiDomainsOrdersListResponse['data']>['items']>[number][]`

---

### `listIterator`

**GET** `/api/v1/domains/orders`

List your domain orders (async iterator)

```typescript
client.api.domains.orders.listIterator(options?: { limit?: number; cursor?: string; domain?: string }): AsyncIterableIterator<NonNullable<NonNullable<ApiDomainsOrdersListResponse['data']>['items']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query |  |
| `cursor` | `string` | No | query |  |
| `domain` | `string` | No | query | Only the orders of this domain: its id, or its name (for example example.com). |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiDomainsOrdersListResponse['data']>['items']>[number]>`

---

## `client.api.domains.tlds` (3 methods)

### `get`

**GET** `/api/v1/domains/tlds/{tld}`

Get one TLD

```typescript
client.api.domains.tlds.get(tld: string): Promise<ApiDomainsTldsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `tld` | `string` | Yes | path | The TLD, for example com (a leading dot is accepted). |

**Returns:** `ApiDomainsTldsGetResponse`

**CLI:** `hoody domains tlds get`

---

### `list`

**GET** `/api/v1/domains/tlds`

List the TLDs you can register

```typescript
client.api.domains.tlds.list(): Promise<ApiDomainsTldsListResponse>
```

**Returns:** `ApiDomainsTldsListResponse`

**CLI:** `hoody domains tlds list`

---

### `listPublic`

**GET** `/api/v1/meta/domain-tlds`

List the TLDs on sale

```typescript
client.api.domains.tlds.listPublic(): Promise<ApiDomainsTldsListPublicResponse>
```

**Returns:** `ApiDomainsTldsListPublicResponse`

---

## `client.api.events` (8 methods)

### `clear`

**DELETE** `/api/v1/events`

Bulk delete events

```typescript
client.api.events.clear(data: ApiEventsClearRequest): Promise<ApiEventsClearResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiEventsClearRequest` | Yes | body |  |

**Returns:** `ApiEventsClearResponse`

**CLI:** `hoody events clear`

---

### `delete`

**DELETE** `/api/v1/events/{id}`

Delete a single event

```typescript
client.api.events.delete(id: string): Promise<ApiEventsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Event ID to delete |

**Returns:** `ApiEventsDeleteResponse`

**CLI:** `hoody events delete`

---

### `get`

**GET** `/api/v1/events/{id}`

Get event details by ID

```typescript
client.api.events.get(id: string): Promise<ApiEventsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Event ID |

**Returns:** `ApiEventsGetResponse`

**CLI:** `hoody events get`

---

### `getStats`

**GET** `/api/v1/events/stats`

Get event statistics

```typescript
client.api.events.getStats(options?: { start_date?: string; end_date?: string; realm_id?: string }): Promise<ApiEventsGetStatsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `start_date` | `string` | No | query | Start of time range |
| `end_date` | `string` | No | query | End of time range |
| `realm_id` | `string` | No | query | Filter by realm |

**Returns:** `ApiEventsGetStatsResponse`

**CLI:** `hoody events stats`

---

### `list`

**GET** `/api/v1/events`

List event history

```typescript
client.api.events.list(options?: { limit?: number; offset?: number; sort_by?: "created_at" | "event_type"; sort_order?: "asc" | "desc"; event_type?: "computer.creating" | "computer.running" | "computer.stopped" | "computer.failed" | "computer.deleting" | "computer.deleted" | "computer.autostart_enabled" | "computer.autostart_disabled" | "computer.renamed" | "computer.resource_updated" | "computer.ssh_key.added" | "computer.ssh_key.removed" | "computer.snapshot.created" | "computer.snapshot.deleted" | "computer.snapshot.restored" | "computer.snapshot.renamed" | "computer.display.enabled" | "computer.paused" | "computer.copying" | "computer.updated" | "computer.env.updated" | "computer.env.applied" | "computer.env.failed" | "computer.network.created" | "computer.network.updated" | "computer.network.running" | "computer.network.stopped" | "computer.network.failed" | "computer.network.deleted" | "computer.access_suspended" | "computer.access_restored" | "computer.operation.completed" | "computer.operation.failed" | "storage.share.created" | "storage.share.updated" | "storage.share.deleted" | "storage.share.enabled" | "storage.share.disabled" | "storage.share.expiring_soon" | "storage.share.expired" | "storage.share.mount_changed" | "notification.created" | "notification.read" | "notification.deleted" | "notification.updated" | "project.created" | "project.updated" | "project.deleted" | "project.permission.granted" | "project.permission.updated" | "project.permission.revoked" | "server.created" | "server.updated" | "server.enabled" | "server.disabled" | "server.health_changed" | "server.rental_expiring" | "server.deleted" | "server.rental_started" | "server.rental_extended" | "server.rental_expired" | "server.rental_terminated" | "server.rental_hold_started" | "server.rental_updated" | "server.command.completed" | "server.command.failed" | "server.reservation.created" | "server.reservation.fulfilled" | "server.reservation.refunded" | "server.offer.published" | "server.offer.updated" | "server.offer.withdrawn" | "firewall.rule.added" | "firewall.rule.removed" | "firewall.rule.updated" | "firewall.rule.enabled" | "firewall.rule.disabled" | "proxy.alias.created" | "proxy.alias.updated" | "proxy.alias.deleted" | "proxy.alias.enabled" | "proxy.alias.disabled" | "proxy.alias.expiring_soon" | "proxy.alias.expired" | "proxy.permissions.updated" | "proxy.permissions.default_changed" | "proxy.permissions.group_added" | "proxy.permissions.group_updated" | "proxy.permissions.group_removed" | "auth.token.created" | "auth.token.updated" | "auth.token.deleted" | "auth.token.enabled" | "auth.token.disabled" | "pool.member.joined" | "pool.member.left" | "pool.member.role_changed" | "pool.invited" | "pool.invitation_revoked" | "pool.created" | "pool.updated" | "pool.deleted" | "activity.logged" | "vault.key.set" | "vault.key.deleted" | "vault.cleared" | "account.updated" | "billing.balance_changed" | "billing.payment.succeeded" | "billing.payment.failed" | "billing.payment.updated" | "billing.invoice.created" | "image.library.added" | "mail.received" | "mail.delivered" | "mail.deferred" | "mail.bounced" | "mail.send.blocked" | "mail.mailbox.created" | "mail.mailbox.updated" | "mail.mailbox.deleted" | "mail.export.ready" | "mail.domain.status_changed" | "mail.hook.failing" | "mail.usage.threshold" | "mail.inbound_limit_reached" | "mail.sending.suspended" | "mail.sending.restored" | "mail.forwarding.paused" | "domain.order.completed" | "domain.order.failed" | "domain.registered" | "domain.renewed" | "domain.renewal_failed" | "domain.expiring" | "domain.expired" | "domain.redemption_started" | "domain.deleted" | "domain.suspended" | "domain.unsuspended" | "domain.holds_changed" | "domain.verification.status_changed" | "domain.registrant.updated" | "domain.dns.published" | "domain.dns.failed" | "domain.auth_code.issued" | "domain.transferred_out" | "domain.transfer.updated" | "domain.transfer_code.requested" | "domain.whois_privacy.updated"; resource_type?: "computer" | "storage_share" | "notification" | "project" | "server" | "firewall" | "proxy_alias" | "proxy_permissions" | "auth_token" | "pool" | "activity_log" | "computer_network" | "project_permission" | "vault" | "account" | "wallet" | "payment" | "invoice" | "user_image" | "reservation" | "server_offer" | "mail_mailbox" | "mail_domain" | "mail_account" | "domain"; resource_id?: string; project_id?: string; computer_id?: string; start_date?: string; end_date?: string; realm_id?: string; after?: string; bootstrap?: boolean }): Promise<ApiEventsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Number of events to return (max 500) |
| `offset` | `number` | No | query | Number of events to skip |
| `sort_by` | `"created_at" \| "event_type"` | No | query | Field to sort by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction |
| `event_type` | `"computer.creating" \| "computer.running" \| "computer.stopped" \| "computer.failed" \| "computer.deleting" \| "computer.deleted" \| "computer.autostart_enabled" \| "computer.autostart_disabled" \| "computer.renamed" \| "computer.resource_updated" \| "computer.ssh_key.added" \| "computer.ssh_key.removed" \| "computer.snapshot.created" \| "computer.snapshot.deleted" \| "computer.snapshot.restored" \| "computer.snapshot.renamed" \| "computer.display.enabled" \| "computer.paused" \| "computer.copying" \| "computer.updated" \| "computer.env.updated" \| "computer.env.applied" \| "computer.env.failed" \| "computer.network.created" \| "computer.network.updated" \| "computer.network.running" \| "computer.network.stopped" \| "computer.network.failed" \| "computer.network.deleted" \| "computer.access_suspended" \| "computer.access_restored" \| "computer.operation.completed" \| "computer.operation.failed" \| "storage.share.created" \| "storage.share.updated" \| "storage.share.deleted" \| "storage.share.enabled" \| "storage.share.disabled" \| "storage.share.expiring_soon" \| "storage.share.expired" \| "storage.share.mount_changed" \| "notification.created" \| "notification.read" \| "notification.deleted" \| "notification.updated" \| "project.created" \| "project.updated" \| "project.deleted" \| "project.permission.granted" \| "project.permission.updated" \| "project.permission.revoked" \| "server.created" \| "server.updated" \| "server.enabled" \| "server.disabled" \| "server.health_changed" \| "server.rental_expiring" \| "server.deleted" \| "server.rental_started" \| "server.rental_extended" \| "server.rental_expired" \| "server.rental_terminated" \| "server.rental_hold_started" \| "server.rental_updated" \| "server.command.completed" \| "server.command.failed" \| "server.reservation.created" \| "server.reservation.fulfilled" \| "server.reservation.refunded" \| "server.offer.published" \| "server.offer.updated" \| "server.offer.withdrawn" \| "firewall.rule.added" \| "firewall.rule.removed" \| "firewall.rule.updated" \| "firewall.rule.enabled" \| "firewall.rule.disabled" \| "proxy.alias.created" \| "proxy.alias.updated" \| "proxy.alias.deleted" \| "proxy.alias.enabled" \| "proxy.alias.disabled" \| "proxy.alias.expiring_soon" \| "proxy.alias.expired" \| "proxy.permissions.updated" \| "proxy.permissions.default_changed" \| "proxy.permissions.group_added" \| "proxy.permissions.group_updated" \| "proxy.permissions.group_removed" \| "auth.token.created" \| "auth.token.updated" \| "auth.token.deleted" \| "auth.token.enabled" \| "auth.token.disabled" \| "pool.member.joined" \| "pool.member.left" \| "pool.member.role_changed" \| "pool.invited" \| "pool.invitation_revoked" \| "pool.created" \| "pool.updated" \| "pool.deleted" \| "activity.logged" \| "vault.key.set" \| "vault.key.deleted" \| "vault.cleared" \| "account.updated" \| "billing.balance_changed" \| "billing.payment.succeeded" \| "billing.payment.failed" \| "billing.payment.updated" \| "billing.invoice.created" \| "image.library.added" \| "mail.received" \| "mail.delivered" \| "mail.deferred" \| "mail.bounced" \| "mail.send.blocked" \| "mail.mailbox.created" \| "mail.mailbox.updated" \| "mail.mailbox.deleted" \| "mail.export.ready" \| "mail.domain.status_changed" \| "mail.hook.failing" \| "mail.usage.threshold" \| "mail.inbound_limit_reached" \| "mail.sending.suspended" \| "mail.sending.restored" \| "mail.forwarding.paused" \| "domain.order.completed" \| "domain.order.failed" \| "domain.registered" \| "domain.renewed" \| "domain.renewal_failed" \| "domain.expiring" \| "domain.expired" \| "domain.redemption_started" \| "domain.deleted" \| "domain.suspended" \| "domain.unsuspended" \| "domain.holds_changed" \| "domain.verification.status_changed" \| "domain.registrant.updated" \| "domain.dns.published" \| "domain.dns.failed" \| "domain.auth_code.issued" \| "domain.transferred_out" \| "domain.transfer.updated" \| "domain.transfer_code.requested" \| "domain.whois_privacy.updated"` | No | query | Filter by specific event type |
| `resource_type` | `"computer" \| "storage_share" \| "notification" \| "project" \| "server" \| "firewall" \| "proxy_alias" \| "proxy_permissions" \| "auth_token" \| "pool" \| "activity_log" \| "computer_network" \| "project_permission" \| "vault" \| "account" \| "wallet" \| "payment" \| "invoice" \| "user_image" \| "reservation" \| "server_offer" \| "mail_mailbox" \| "mail_domain" \| "mail_account" \| "domain"` | No | query | Filter by resource type |
| `resource_id` | `string` | No | query | Filter by specific resource ID |
| `project_id` | `string` | No | query | Filter by project ID |
| `computer_id` | `string` | No | query | Filter by computer ID |
| `start_date` | `string` | No | query | Filter events after this timestamp |
| `end_date` | `string` | No | query | Filter events before this timestamp |
| `realm_id` | `string` | No | query | Selects the realm scope in all modes; 403 on a realm-host or token conflict |
| `after` | `string` | No | query | Cursor mode: return events after this cursor, oldest first. Cannot be combined with offset, sort_by, sort_order other than asc, event_type, resource_type, resource_id, project_id, computer_id, start_date or end_date. In every mode `realm_id` selects the realm exactly as it does in offset mode: the cursor is bound to that realm, and a `realm_id` that conflicts with the realm host or lies outside the realms of the token is refused with 403. |
| `bootstrap` | `boolean` | No | query | Return no events, only the resumable boundary (`next_cursor`) and `latest_cursor` for this scope. |

**Returns:** `ApiEventsListResponse`

**CLI:** `hoody events list`

---

### `listAll`

**GET** `/api/v1/events`

List event history (collect all pages)

```typescript
client.api.events.listAll(options?: { limit?: number; offset?: number; sort_by?: "created_at" | "event_type"; sort_order?: "asc" | "desc"; event_type?: "computer.creating" | "computer.running" | "computer.stopped" | "computer.failed" | "computer.deleting" | "computer.deleted" | "computer.autostart_enabled" | "computer.autostart_disabled" | "computer.renamed" | "computer.resource_updated" | "computer.ssh_key.added" | "computer.ssh_key.removed" | "computer.snapshot.created" | "computer.snapshot.deleted" | "computer.snapshot.restored" | "computer.snapshot.renamed" | "computer.display.enabled" | "computer.paused" | "computer.copying" | "computer.updated" | "computer.env.updated" | "computer.env.applied" | "computer.env.failed" | "computer.network.created" | "computer.network.updated" | "computer.network.running" | "computer.network.stopped" | "computer.network.failed" | "computer.network.deleted" | "computer.access_suspended" | "computer.access_restored" | "computer.operation.completed" | "computer.operation.failed" | "storage.share.created" | "storage.share.updated" | "storage.share.deleted" | "storage.share.enabled" | "storage.share.disabled" | "storage.share.expiring_soon" | "storage.share.expired" | "storage.share.mount_changed" | "notification.created" | "notification.read" | "notification.deleted" | "notification.updated" | "project.created" | "project.updated" | "project.deleted" | "project.permission.granted" | "project.permission.updated" | "project.permission.revoked" | "server.created" | "server.updated" | "server.enabled" | "server.disabled" | "server.health_changed" | "server.rental_expiring" | "server.deleted" | "server.rental_started" | "server.rental_extended" | "server.rental_expired" | "server.rental_terminated" | "server.rental_hold_started" | "server.rental_updated" | "server.command.completed" | "server.command.failed" | "server.reservation.created" | "server.reservation.fulfilled" | "server.reservation.refunded" | "server.offer.published" | "server.offer.updated" | "server.offer.withdrawn" | "firewall.rule.added" | "firewall.rule.removed" | "firewall.rule.updated" | "firewall.rule.enabled" | "firewall.rule.disabled" | "proxy.alias.created" | "proxy.alias.updated" | "proxy.alias.deleted" | "proxy.alias.enabled" | "proxy.alias.disabled" | "proxy.alias.expiring_soon" | "proxy.alias.expired" | "proxy.permissions.updated" | "proxy.permissions.default_changed" | "proxy.permissions.group_added" | "proxy.permissions.group_updated" | "proxy.permissions.group_removed" | "auth.token.created" | "auth.token.updated" | "auth.token.deleted" | "auth.token.enabled" | "auth.token.disabled" | "pool.member.joined" | "pool.member.left" | "pool.member.role_changed" | "pool.invited" | "pool.invitation_revoked" | "pool.created" | "pool.updated" | "pool.deleted" | "activity.logged" | "vault.key.set" | "vault.key.deleted" | "vault.cleared" | "account.updated" | "billing.balance_changed" | "billing.payment.succeeded" | "billing.payment.failed" | "billing.payment.updated" | "billing.invoice.created" | "image.library.added" | "mail.received" | "mail.delivered" | "mail.deferred" | "mail.bounced" | "mail.send.blocked" | "mail.mailbox.created" | "mail.mailbox.updated" | "mail.mailbox.deleted" | "mail.export.ready" | "mail.domain.status_changed" | "mail.hook.failing" | "mail.usage.threshold" | "mail.inbound_limit_reached" | "mail.sending.suspended" | "mail.sending.restored" | "mail.forwarding.paused" | "domain.order.completed" | "domain.order.failed" | "domain.registered" | "domain.renewed" | "domain.renewal_failed" | "domain.expiring" | "domain.expired" | "domain.redemption_started" | "domain.deleted" | "domain.suspended" | "domain.unsuspended" | "domain.holds_changed" | "domain.verification.status_changed" | "domain.registrant.updated" | "domain.dns.published" | "domain.dns.failed" | "domain.auth_code.issued" | "domain.transferred_out" | "domain.transfer.updated" | "domain.transfer_code.requested" | "domain.whois_privacy.updated"; resource_type?: "computer" | "storage_share" | "notification" | "project" | "server" | "firewall" | "proxy_alias" | "proxy_permissions" | "auth_token" | "pool" | "activity_log" | "computer_network" | "project_permission" | "vault" | "account" | "wallet" | "payment" | "invoice" | "user_image" | "reservation" | "server_offer" | "mail_mailbox" | "mail_domain" | "mail_account" | "domain"; resource_id?: string; project_id?: string; computer_id?: string; start_date?: string; end_date?: string; realm_id?: string; after?: string; bootstrap?: boolean }): Promise<ApiEventsListResponse['data']['events'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Number of events to return (max 500) |
| `offset` | `number` | No | query | Number of events to skip |
| `sort_by` | `"created_at" \| "event_type"` | No | query | Field to sort by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction |
| `event_type` | `"computer.creating" \| "computer.running" \| "computer.stopped" \| "computer.failed" \| "computer.deleting" \| "computer.deleted" \| "computer.autostart_enabled" \| "computer.autostart_disabled" \| "computer.renamed" \| "computer.resource_updated" \| "computer.ssh_key.added" \| "computer.ssh_key.removed" \| "computer.snapshot.created" \| "computer.snapshot.deleted" \| "computer.snapshot.restored" \| "computer.snapshot.renamed" \| "computer.display.enabled" \| "computer.paused" \| "computer.copying" \| "computer.updated" \| "computer.env.updated" \| "computer.env.applied" \| "computer.env.failed" \| "computer.network.created" \| "computer.network.updated" \| "computer.network.running" \| "computer.network.stopped" \| "computer.network.failed" \| "computer.network.deleted" \| "computer.access_suspended" \| "computer.access_restored" \| "computer.operation.completed" \| "computer.operation.failed" \| "storage.share.created" \| "storage.share.updated" \| "storage.share.deleted" \| "storage.share.enabled" \| "storage.share.disabled" \| "storage.share.expiring_soon" \| "storage.share.expired" \| "storage.share.mount_changed" \| "notification.created" \| "notification.read" \| "notification.deleted" \| "notification.updated" \| "project.created" \| "project.updated" \| "project.deleted" \| "project.permission.granted" \| "project.permission.updated" \| "project.permission.revoked" \| "server.created" \| "server.updated" \| "server.enabled" \| "server.disabled" \| "server.health_changed" \| "server.rental_expiring" \| "server.deleted" \| "server.rental_started" \| "server.rental_extended" \| "server.rental_expired" \| "server.rental_terminated" \| "server.rental_hold_started" \| "server.rental_updated" \| "server.command.completed" \| "server.command.failed" \| "server.reservation.created" \| "server.reservation.fulfilled" \| "server.reservation.refunded" \| "server.offer.published" \| "server.offer.updated" \| "server.offer.withdrawn" \| "firewall.rule.added" \| "firewall.rule.removed" \| "firewall.rule.updated" \| "firewall.rule.enabled" \| "firewall.rule.disabled" \| "proxy.alias.created" \| "proxy.alias.updated" \| "proxy.alias.deleted" \| "proxy.alias.enabled" \| "proxy.alias.disabled" \| "proxy.alias.expiring_soon" \| "proxy.alias.expired" \| "proxy.permissions.updated" \| "proxy.permissions.default_changed" \| "proxy.permissions.group_added" \| "proxy.permissions.group_updated" \| "proxy.permissions.group_removed" \| "auth.token.created" \| "auth.token.updated" \| "auth.token.deleted" \| "auth.token.enabled" \| "auth.token.disabled" \| "pool.member.joined" \| "pool.member.left" \| "pool.member.role_changed" \| "pool.invited" \| "pool.invitation_revoked" \| "pool.created" \| "pool.updated" \| "pool.deleted" \| "activity.logged" \| "vault.key.set" \| "vault.key.deleted" \| "vault.cleared" \| "account.updated" \| "billing.balance_changed" \| "billing.payment.succeeded" \| "billing.payment.failed" \| "billing.payment.updated" \| "billing.invoice.created" \| "image.library.added" \| "mail.received" \| "mail.delivered" \| "mail.deferred" \| "mail.bounced" \| "mail.send.blocked" \| "mail.mailbox.created" \| "mail.mailbox.updated" \| "mail.mailbox.deleted" \| "mail.export.ready" \| "mail.domain.status_changed" \| "mail.hook.failing" \| "mail.usage.threshold" \| "mail.inbound_limit_reached" \| "mail.sending.suspended" \| "mail.sending.restored" \| "mail.forwarding.paused" \| "domain.order.completed" \| "domain.order.failed" \| "domain.registered" \| "domain.renewed" \| "domain.renewal_failed" \| "domain.expiring" \| "domain.expired" \| "domain.redemption_started" \| "domain.deleted" \| "domain.suspended" \| "domain.unsuspended" \| "domain.holds_changed" \| "domain.verification.status_changed" \| "domain.registrant.updated" \| "domain.dns.published" \| "domain.dns.failed" \| "domain.auth_code.issued" \| "domain.transferred_out" \| "domain.transfer.updated" \| "domain.transfer_code.requested" \| "domain.whois_privacy.updated"` | No | query | Filter by specific event type |
| `resource_type` | `"computer" \| "storage_share" \| "notification" \| "project" \| "server" \| "firewall" \| "proxy_alias" \| "proxy_permissions" \| "auth_token" \| "pool" \| "activity_log" \| "computer_network" \| "project_permission" \| "vault" \| "account" \| "wallet" \| "payment" \| "invoice" \| "user_image" \| "reservation" \| "server_offer" \| "mail_mailbox" \| "mail_domain" \| "mail_account" \| "domain"` | No | query | Filter by resource type |
| `resource_id` | `string` | No | query | Filter by specific resource ID |
| `project_id` | `string` | No | query | Filter by project ID |
| `computer_id` | `string` | No | query | Filter by computer ID |
| `start_date` | `string` | No | query | Filter events after this timestamp |
| `end_date` | `string` | No | query | Filter events before this timestamp |
| `realm_id` | `string` | No | query | Selects the realm scope in all modes; 403 on a realm-host or token conflict |
| `after` | `string` | No | query | Cursor mode: return events after this cursor, oldest first. Cannot be combined with offset, sort_by, sort_order other than asc, event_type, resource_type, resource_id, project_id, computer_id, start_date or end_date. In every mode `realm_id` selects the realm exactly as it does in offset mode: the cursor is bound to that realm, and a `realm_id` that conflicts with the realm host or lies outside the realms of the token is refused with 403. |
| `bootstrap` | `boolean` | No | query | Return no events, only the resumable boundary (`next_cursor`) and `latest_cursor` for this scope. |

**Returns:** `ApiEventsListResponse['data']['events'][number][]`

---

### `listIterator`

**GET** `/api/v1/events`

List event history (async iterator)

```typescript
client.api.events.listIterator(options?: { limit?: number; offset?: number; sort_by?: "created_at" | "event_type"; sort_order?: "asc" | "desc"; event_type?: "computer.creating" | "computer.running" | "computer.stopped" | "computer.failed" | "computer.deleting" | "computer.deleted" | "computer.autostart_enabled" | "computer.autostart_disabled" | "computer.renamed" | "computer.resource_updated" | "computer.ssh_key.added" | "computer.ssh_key.removed" | "computer.snapshot.created" | "computer.snapshot.deleted" | "computer.snapshot.restored" | "computer.snapshot.renamed" | "computer.display.enabled" | "computer.paused" | "computer.copying" | "computer.updated" | "computer.env.updated" | "computer.env.applied" | "computer.env.failed" | "computer.network.created" | "computer.network.updated" | "computer.network.running" | "computer.network.stopped" | "computer.network.failed" | "computer.network.deleted" | "computer.access_suspended" | "computer.access_restored" | "computer.operation.completed" | "computer.operation.failed" | "storage.share.created" | "storage.share.updated" | "storage.share.deleted" | "storage.share.enabled" | "storage.share.disabled" | "storage.share.expiring_soon" | "storage.share.expired" | "storage.share.mount_changed" | "notification.created" | "notification.read" | "notification.deleted" | "notification.updated" | "project.created" | "project.updated" | "project.deleted" | "project.permission.granted" | "project.permission.updated" | "project.permission.revoked" | "server.created" | "server.updated" | "server.enabled" | "server.disabled" | "server.health_changed" | "server.rental_expiring" | "server.deleted" | "server.rental_started" | "server.rental_extended" | "server.rental_expired" | "server.rental_terminated" | "server.rental_hold_started" | "server.rental_updated" | "server.command.completed" | "server.command.failed" | "server.reservation.created" | "server.reservation.fulfilled" | "server.reservation.refunded" | "server.offer.published" | "server.offer.updated" | "server.offer.withdrawn" | "firewall.rule.added" | "firewall.rule.removed" | "firewall.rule.updated" | "firewall.rule.enabled" | "firewall.rule.disabled" | "proxy.alias.created" | "proxy.alias.updated" | "proxy.alias.deleted" | "proxy.alias.enabled" | "proxy.alias.disabled" | "proxy.alias.expiring_soon" | "proxy.alias.expired" | "proxy.permissions.updated" | "proxy.permissions.default_changed" | "proxy.permissions.group_added" | "proxy.permissions.group_updated" | "proxy.permissions.group_removed" | "auth.token.created" | "auth.token.updated" | "auth.token.deleted" | "auth.token.enabled" | "auth.token.disabled" | "pool.member.joined" | "pool.member.left" | "pool.member.role_changed" | "pool.invited" | "pool.invitation_revoked" | "pool.created" | "pool.updated" | "pool.deleted" | "activity.logged" | "vault.key.set" | "vault.key.deleted" | "vault.cleared" | "account.updated" | "billing.balance_changed" | "billing.payment.succeeded" | "billing.payment.failed" | "billing.payment.updated" | "billing.invoice.created" | "image.library.added" | "mail.received" | "mail.delivered" | "mail.deferred" | "mail.bounced" | "mail.send.blocked" | "mail.mailbox.created" | "mail.mailbox.updated" | "mail.mailbox.deleted" | "mail.export.ready" | "mail.domain.status_changed" | "mail.hook.failing" | "mail.usage.threshold" | "mail.inbound_limit_reached" | "mail.sending.suspended" | "mail.sending.restored" | "mail.forwarding.paused" | "domain.order.completed" | "domain.order.failed" | "domain.registered" | "domain.renewed" | "domain.renewal_failed" | "domain.expiring" | "domain.expired" | "domain.redemption_started" | "domain.deleted" | "domain.suspended" | "domain.unsuspended" | "domain.holds_changed" | "domain.verification.status_changed" | "domain.registrant.updated" | "domain.dns.published" | "domain.dns.failed" | "domain.auth_code.issued" | "domain.transferred_out" | "domain.transfer.updated" | "domain.transfer_code.requested" | "domain.whois_privacy.updated"; resource_type?: "computer" | "storage_share" | "notification" | "project" | "server" | "firewall" | "proxy_alias" | "proxy_permissions" | "auth_token" | "pool" | "activity_log" | "computer_network" | "project_permission" | "vault" | "account" | "wallet" | "payment" | "invoice" | "user_image" | "reservation" | "server_offer" | "mail_mailbox" | "mail_domain" | "mail_account" | "domain"; resource_id?: string; project_id?: string; computer_id?: string; start_date?: string; end_date?: string; realm_id?: string; after?: string; bootstrap?: boolean }): AsyncIterableIterator<ApiEventsListResponse['data']['events'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Number of events to return (max 500) |
| `offset` | `number` | No | query | Number of events to skip |
| `sort_by` | `"created_at" \| "event_type"` | No | query | Field to sort by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction |
| `event_type` | `"computer.creating" \| "computer.running" \| "computer.stopped" \| "computer.failed" \| "computer.deleting" \| "computer.deleted" \| "computer.autostart_enabled" \| "computer.autostart_disabled" \| "computer.renamed" \| "computer.resource_updated" \| "computer.ssh_key.added" \| "computer.ssh_key.removed" \| "computer.snapshot.created" \| "computer.snapshot.deleted" \| "computer.snapshot.restored" \| "computer.snapshot.renamed" \| "computer.display.enabled" \| "computer.paused" \| "computer.copying" \| "computer.updated" \| "computer.env.updated" \| "computer.env.applied" \| "computer.env.failed" \| "computer.network.created" \| "computer.network.updated" \| "computer.network.running" \| "computer.network.stopped" \| "computer.network.failed" \| "computer.network.deleted" \| "computer.access_suspended" \| "computer.access_restored" \| "computer.operation.completed" \| "computer.operation.failed" \| "storage.share.created" \| "storage.share.updated" \| "storage.share.deleted" \| "storage.share.enabled" \| "storage.share.disabled" \| "storage.share.expiring_soon" \| "storage.share.expired" \| "storage.share.mount_changed" \| "notification.created" \| "notification.read" \| "notification.deleted" \| "notification.updated" \| "project.created" \| "project.updated" \| "project.deleted" \| "project.permission.granted" \| "project.permission.updated" \| "project.permission.revoked" \| "server.created" \| "server.updated" \| "server.enabled" \| "server.disabled" \| "server.health_changed" \| "server.rental_expiring" \| "server.deleted" \| "server.rental_started" \| "server.rental_extended" \| "server.rental_expired" \| "server.rental_terminated" \| "server.rental_hold_started" \| "server.rental_updated" \| "server.command.completed" \| "server.command.failed" \| "server.reservation.created" \| "server.reservation.fulfilled" \| "server.reservation.refunded" \| "server.offer.published" \| "server.offer.updated" \| "server.offer.withdrawn" \| "firewall.rule.added" \| "firewall.rule.removed" \| "firewall.rule.updated" \| "firewall.rule.enabled" \| "firewall.rule.disabled" \| "proxy.alias.created" \| "proxy.alias.updated" \| "proxy.alias.deleted" \| "proxy.alias.enabled" \| "proxy.alias.disabled" \| "proxy.alias.expiring_soon" \| "proxy.alias.expired" \| "proxy.permissions.updated" \| "proxy.permissions.default_changed" \| "proxy.permissions.group_added" \| "proxy.permissions.group_updated" \| "proxy.permissions.group_removed" \| "auth.token.created" \| "auth.token.updated" \| "auth.token.deleted" \| "auth.token.enabled" \| "auth.token.disabled" \| "pool.member.joined" \| "pool.member.left" \| "pool.member.role_changed" \| "pool.invited" \| "pool.invitation_revoked" \| "pool.created" \| "pool.updated" \| "pool.deleted" \| "activity.logged" \| "vault.key.set" \| "vault.key.deleted" \| "vault.cleared" \| "account.updated" \| "billing.balance_changed" \| "billing.payment.succeeded" \| "billing.payment.failed" \| "billing.payment.updated" \| "billing.invoice.created" \| "image.library.added" \| "mail.received" \| "mail.delivered" \| "mail.deferred" \| "mail.bounced" \| "mail.send.blocked" \| "mail.mailbox.created" \| "mail.mailbox.updated" \| "mail.mailbox.deleted" \| "mail.export.ready" \| "mail.domain.status_changed" \| "mail.hook.failing" \| "mail.usage.threshold" \| "mail.inbound_limit_reached" \| "mail.sending.suspended" \| "mail.sending.restored" \| "mail.forwarding.paused" \| "domain.order.completed" \| "domain.order.failed" \| "domain.registered" \| "domain.renewed" \| "domain.renewal_failed" \| "domain.expiring" \| "domain.expired" \| "domain.redemption_started" \| "domain.deleted" \| "domain.suspended" \| "domain.unsuspended" \| "domain.holds_changed" \| "domain.verification.status_changed" \| "domain.registrant.updated" \| "domain.dns.published" \| "domain.dns.failed" \| "domain.auth_code.issued" \| "domain.transferred_out" \| "domain.transfer.updated" \| "domain.transfer_code.requested" \| "domain.whois_privacy.updated"` | No | query | Filter by specific event type |
| `resource_type` | `"computer" \| "storage_share" \| "notification" \| "project" \| "server" \| "firewall" \| "proxy_alias" \| "proxy_permissions" \| "auth_token" \| "pool" \| "activity_log" \| "computer_network" \| "project_permission" \| "vault" \| "account" \| "wallet" \| "payment" \| "invoice" \| "user_image" \| "reservation" \| "server_offer" \| "mail_mailbox" \| "mail_domain" \| "mail_account" \| "domain"` | No | query | Filter by resource type |
| `resource_id` | `string` | No | query | Filter by specific resource ID |
| `project_id` | `string` | No | query | Filter by project ID |
| `computer_id` | `string` | No | query | Filter by computer ID |
| `start_date` | `string` | No | query | Filter events after this timestamp |
| `end_date` | `string` | No | query | Filter events before this timestamp |
| `realm_id` | `string` | No | query | Selects the realm scope in all modes; 403 on a realm-host or token conflict |
| `after` | `string` | No | query | Cursor mode: return events after this cursor, oldest first. Cannot be combined with offset, sort_by, sort_order other than asc, event_type, resource_type, resource_id, project_id, computer_id, start_date or end_date. In every mode `realm_id` selects the realm exactly as it does in offset mode: the cursor is bound to that realm, and a `realm_id` that conflicts with the realm host or lies outside the realms of the token is refused with 403. |
| `bootstrap` | `boolean` | No | query | Return no events, only the resumable boundary (`next_cursor`) and `latest_cursor` for this scope. |

**Returns:** `AsyncIterableIterator<ApiEventsListResponse['data']['events'][number]>`

---

### `purge`

**POST** `/api/v1/events/cleanup`

Cleanup old events

```typescript
client.api.events.purge(data: ApiEventsPurgeRequest): Promise<ApiEventsPurgeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiEventsPurgeRequest` | Yes | body |  |

**Returns:** `ApiEventsPurgeResponse`

**CLI:** `hoody events purge`

---

## `client.api.firewall` (2 methods)

### `listRules`

**GET** `/api/v1/computers/{id}/firewall/rules`

List computer firewall rules

```typescript
client.api.firewall.listRules(id: string): Promise<ApiFirewallListRulesResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiFirewallListRulesResponse`

**CLI:** `hoody firewall rules list`

---

### `reset`

**POST** `/api/v1/computers/{id}/firewall/reset`

Reset computer firewall

```typescript
client.api.firewall.reset(id: string): Promise<ApiFirewallResetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiFirewallResetResponse`

**CLI:** `hoody firewall reset`

---

## `client.api.firewall.egress` (4 methods)

### `create`

**POST** `/api/v1/computers/{id}/firewall/egress`

Add Egress Rule

```typescript
client.api.firewall.egress.create(id: string, data: ApiFirewallEgressCreateRequest): Promise<ApiFirewallEgressCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiFirewallEgressCreateRequest` | Yes | body |  |

**Returns:** `ApiFirewallEgressCreateResponse`

**CLI:** `hoody firewall egress create`

---

### `delete`

**DELETE** `/api/v1/computers/{id}/firewall/egress`

Remove Egress Rule(s)

```typescript
client.api.firewall.egress.delete(id: string, data: ApiFirewallEgressDeleteRequest): Promise<ApiFirewallEgressDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiFirewallEgressDeleteRequest` | Yes | body |  |

**Returns:** `ApiFirewallEgressDeleteResponse`

**CLI:** `hoody firewall egress delete`

---

### `disable`

**PATCH** `/api/v1/computers/{id}/firewall/egress`

Toggle Egress Rule State

```typescript
client.api.firewall.egress.disable(id: string, data?: Omit<ApiFirewallEgressDisableRequest, "state">): Promise<ApiFirewallEgressDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `object` | No | body |  |

**Returns:** `ApiFirewallEgressDisableResponse`

**CLI:** `hoody firewall egress disable`

---

### `enable`

**PATCH** `/api/v1/computers/{id}/firewall/egress`

Toggle Egress Rule State

```typescript
client.api.firewall.egress.enable(id: string, data?: Omit<ApiFirewallEgressEnableRequest, "state">): Promise<ApiFirewallEgressEnableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `object` | No | body |  |

**Returns:** `ApiFirewallEgressEnableResponse`

**CLI:** `hoody firewall egress enable`

---

## `client.api.firewall.ingress` (4 methods)

### `create`

**POST** `/api/v1/computers/{id}/firewall/ingress`

Add Ingress Rule

```typescript
client.api.firewall.ingress.create(id: string, data: ApiFirewallIngressCreateRequest): Promise<ApiFirewallIngressCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiFirewallIngressCreateRequest` | Yes | body |  |

**Returns:** `ApiFirewallIngressCreateResponse`

**CLI:** `hoody firewall ingress create`

---

### `delete`

**DELETE** `/api/v1/computers/{id}/firewall/ingress`

Remove Ingress Rule(s)

```typescript
client.api.firewall.ingress.delete(id: string, data: ApiFirewallIngressDeleteRequest): Promise<ApiFirewallIngressDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `ApiFirewallIngressDeleteRequest` | Yes | body |  |

**Returns:** `ApiFirewallIngressDeleteResponse`

**CLI:** `hoody firewall ingress delete`

---

### `disable`

**PATCH** `/api/v1/computers/{id}/firewall/ingress`

Toggle Ingress Rule State

```typescript
client.api.firewall.ingress.disable(id: string, data?: Omit<ApiFirewallIngressDisableRequest, "state">): Promise<ApiFirewallIngressDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `object` | No | body |  |

**Returns:** `ApiFirewallIngressDisableResponse`

**CLI:** `hoody firewall ingress disable`

---

### `enable`

**PATCH** `/api/v1/computers/{id}/firewall/ingress`

Toggle Ingress Rule State

```typescript
client.api.firewall.ingress.enable(id: string, data?: Omit<ApiFirewallIngressEnableRequest, "state">): Promise<ApiFirewallIngressEnableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |
| `data` | `object` | No | body |  |

**Returns:** `ApiFirewallIngressEnableResponse`

**CLI:** `hoody firewall ingress enable`

---

## `client.api.images` (11 methods)

### `buy`

**POST** `/api/v1/images/purchase/{id}`

Purchase image

```typescript
client.api.images.buy(id: string): Promise<ApiImagesBuyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the paid computer image to purchase |

**Returns:** `ApiImagesBuyResponse`

**CLI:** `hoody images buy`

---

### `getIcon`

**GET** `/api/v1/images/{id}/icon`

Get image icon

```typescript
client.api.images.getIcon(id: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer image to retrieve icon for |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody images icon get`

---

### `getPublic`

**GET** `/api/v1/images/public/{id}`

Get public image details

```typescript
client.api.images.getPublic(id: string): Promise<ApiImagesGetPublicResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the public computer image to retrieve details for |

**Returns:** `ApiImagesGetPublicResponse`

**CLI:** `hoody images get`

---

### `import`

**POST** `/api/v1/images/import/{id}`

Import free image

```typescript
client.api.images.import(id: string): Promise<ApiImagesImportResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the public computer image to import |

**Returns:** `ApiImagesImportResponse`

**CLI:** `hoody images import`

---

### `listMine`

**GET** `/api/v1/images/user`

List user images

```typescript
client.api.images.listMine(options?: { page?: number; limit?: number; sort_by?: "created_at"; sort_order?: "asc" | "desc" }): Promise<ApiImagesListMineResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of images to return per page - maximum 100 items |
| `sort_by` | `"created_at"` | No | query | Field to sort user images by - currently only supports creation date |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |

**Returns:** `ApiImagesListMineResponse`

**CLI:** `hoody images list --mine`

---

### `listMineAll`

**GET** `/api/v1/images/user`

List user images (collect all pages)

```typescript
client.api.images.listMineAll(options?: { page?: number; limit?: number; sort_by?: "created_at"; sort_order?: "asc" | "desc" }): Promise<NonNullable<NonNullable<ApiImagesListMineResponse['data']>['images']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of images to return per page - maximum 100 items |
| `sort_by` | `"created_at"` | No | query | Field to sort user images by - currently only supports creation date |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |

**Returns:** `NonNullable<NonNullable<ApiImagesListMineResponse['data']>['images']>[number][]`

---

### `listMineIterator`

**GET** `/api/v1/images/user`

List user images (async iterator)

```typescript
client.api.images.listMineIterator(options?: { page?: number; limit?: number; sort_by?: "created_at"; sort_order?: "asc" | "desc" }): AsyncIterableIterator<NonNullable<NonNullable<ApiImagesListMineResponse['data']>['images']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of images to return per page - maximum 100 items |
| `sort_by` | `"created_at"` | No | query | Field to sort user images by - currently only supports creation date |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiImagesListMineResponse['data']>['images']>[number]>`

---

### `listPublic`

**GET** `/api/v1/images/public`

List public images

```typescript
client.api.images.listPublic(options?: { os?: string; architecture?: string; min_price?: number; max_price?: number; min_rating?: number; max_rating?: number; search?: string; page?: number; limit?: number; sort_by?: "alias" | "added_date" | "price" | "rating"; sort_order?: "asc" | "desc" }): Promise<ApiImagesListPublicResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `os` | `string` | No | query | Filter images by operating system - e.g., debian (the platform currently carries debian/13 only) |
| `architecture` | `string` | No | query | Filter images by CPU architecture - e.g., amd64, arm64, armhf |
| `min_price` | `number` | No | query | Minimum price filter for paid images - 0 includes free images |
| `max_price` | `number` | No | query | Maximum price filter for paid images - useful for budget constraints |
| `min_rating` | `number` | No | query | Minimum average rating filter - filters images with rating &gt;= this value (0-5 stars) |
| `max_rating` | `number` | No | query | Maximum average rating filter - filters images with rating at most this value (0-5 stars) |
| `search` | `string` | No | query | Search term matched as a substring against the image alias, image name and description |
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of images to return per page - maximum 100 items |
| `sort_by` | `"alias" \| "added_date" \| "price" \| "rating"` | No | query | Field to sort images by - name, date added, price, or average rating |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |

**Returns:** `ApiImagesListPublicResponse`

**CLI:** `hoody images list`

---

### `listPublicAll`

**GET** `/api/v1/images/public`

List public images (collect all pages)

```typescript
client.api.images.listPublicAll(options?: { os?: string; architecture?: string; min_price?: number; max_price?: number; min_rating?: number; max_rating?: number; search?: string; page?: number; limit?: number; sort_by?: "alias" | "added_date" | "price" | "rating"; sort_order?: "asc" | "desc" }): Promise<NonNullable<NonNullable<ApiImagesListPublicResponse['data']>['images']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `os` | `string` | No | query | Filter images by operating system - e.g., debian (the platform currently carries debian/13 only) |
| `architecture` | `string` | No | query | Filter images by CPU architecture - e.g., amd64, arm64, armhf |
| `min_price` | `number` | No | query | Minimum price filter for paid images - 0 includes free images |
| `max_price` | `number` | No | query | Maximum price filter for paid images - useful for budget constraints |
| `min_rating` | `number` | No | query | Minimum average rating filter - filters images with rating &gt;= this value (0-5 stars) |
| `max_rating` | `number` | No | query | Maximum average rating filter - filters images with rating at most this value (0-5 stars) |
| `search` | `string` | No | query | Search term matched as a substring against the image alias, image name and description |
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of images to return per page - maximum 100 items |
| `sort_by` | `"alias" \| "added_date" \| "price" \| "rating"` | No | query | Field to sort images by - name, date added, price, or average rating |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |

**Returns:** `NonNullable<NonNullable<ApiImagesListPublicResponse['data']>['images']>[number][]`

---

### `listPublicIterator`

**GET** `/api/v1/images/public`

List public images (async iterator)

```typescript
client.api.images.listPublicIterator(options?: { os?: string; architecture?: string; min_price?: number; max_price?: number; min_rating?: number; max_rating?: number; search?: string; page?: number; limit?: number; sort_by?: "alias" | "added_date" | "price" | "rating"; sort_order?: "asc" | "desc" }): AsyncIterableIterator<NonNullable<NonNullable<ApiImagesListPublicResponse['data']>['images']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `os` | `string` | No | query | Filter images by operating system - e.g., debian (the platform currently carries debian/13 only) |
| `architecture` | `string` | No | query | Filter images by CPU architecture - e.g., amd64, arm64, armhf |
| `min_price` | `number` | No | query | Minimum price filter for paid images - 0 includes free images |
| `max_price` | `number` | No | query | Maximum price filter for paid images - useful for budget constraints |
| `min_rating` | `number` | No | query | Minimum average rating filter - filters images with rating &gt;= this value (0-5 stars) |
| `max_rating` | `number` | No | query | Maximum average rating filter - filters images with rating at most this value (0-5 stars) |
| `search` | `string` | No | query | Search term matched as a substring against the image alias, image name and description |
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of images to return per page - maximum 100 items |
| `sort_by` | `"alias" \| "added_date" \| "price" \| "rating"` | No | query | Field to sort images by - name, date added, price, or average rating |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction - ascending or descending |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiImagesListPublicResponse['data']>['images']>[number]>`

---

### `rate`

**POST** `/api/v1/images/rate/{id}`

Rate image

```typescript
client.api.images.rate(id: string, data: ApiImagesRateRequest): Promise<ApiImagesRateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer image to rate |
| `data` | `ApiImagesRateRequest` | Yes | body |  |

**Returns:** `ApiImagesRateResponse`

**CLI:** `hoody images rate`

---

## `client.api.inbox` (11 methods)

### `dismissBar`

**PUT** `/api/v1/notifications/{id}/bar/dismiss`

Close an announcement bar

```typescript
client.api.inbox.dismissBar(id: string, data?: ApiInboxDismissBarRequest): Promise<ApiInboxDismissBarResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Notification id of the bar |
| `data` | `ApiInboxDismissBarRequest` | No | body |  |

**Returns:** `ApiInboxDismissBarResponse`

**CLI:** `hoody inbox bar dismiss`

---

### `getSummary`

**GET** `/api/v1/notifications/summary`

Unread notification count and newest position

```typescript
client.api.inbox.getSummary(): Promise<ApiInboxGetSummaryResponse>
```

**Returns:** `ApiInboxGetSummaryResponse`

**CLI:** `hoody inbox summary get`

---

### `list`

**GET** `/api/v1/notifications/`

List notifications for the authenticated user

```typescript
client.api.inbox.list(options?: { page?: number; limit?: number; unread_only?: boolean; read_only?: boolean; before?: string }): Promise<ApiInboxListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (offset paging). Ignored when `before` is supplied. |
| `limit` | `number` | No | query | Rows per page (max 100). |
| `unread_only` | `boolean` | No | query | Return only notifications the user has not read. Do not combine it with the filter for read notifications: sending both is a 400. |
| `read_only` | `boolean` | No | query | Return only notifications the user HAS read (the archive half of the inbox). `pagination.total` counts the same filtered set, so it can drive page numbers directly. Do not combine it with the filter for unread notifications: sending both is a 400, not an empty page. |
| `before` | `string` | No | query | Keyset cursor from a previous response's pagination.next_cursor ("&lt;created_at&gt;,&lt;id&gt;"). Prefer this over `page` for an inbox: offset paging duplicates or skips rows when a new notification arrives mid-read. |

**Returns:** `ApiInboxListResponse`

**CLI:** `hoody inbox list`

---

### `listAll`

**GET** `/api/v1/notifications/`

List notifications for the authenticated user (collect all pages)

```typescript
client.api.inbox.listAll(options?: { page?: number; limit?: number; unread_only?: boolean; read_only?: boolean; before?: string }): Promise<NonNullable<ApiInboxListResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (offset paging). Ignored when `before` is supplied. |
| `limit` | `number` | No | query | Rows per page (max 100). |
| `unread_only` | `boolean` | No | query | Return only notifications the user has not read. Do not combine it with the filter for read notifications: sending both is a 400. |
| `read_only` | `boolean` | No | query | Return only notifications the user HAS read (the archive half of the inbox). `pagination.total` counts the same filtered set, so it can drive page numbers directly. Do not combine it with the filter for unread notifications: sending both is a 400, not an empty page. |
| `before` | `string` | No | query | Keyset cursor from a previous response's pagination.next_cursor ("&lt;created_at&gt;,&lt;id&gt;"). Prefer this over `page` for an inbox: offset paging duplicates or skips rows when a new notification arrives mid-read. |

**Returns:** `NonNullable<ApiInboxListResponse['data']>[number][]`

---

### `listAnnouncements`

**GET** `/api/v1/notifications/public`

Get all public notifications

```typescript
client.api.inbox.listAnnouncements(options?: { display?: "inbox" | "bar" | "both" }): Promise<ApiInboxListAnnouncementsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `display` | `"inbox" \| "bar" \| "both"` | No | query | Only rows shown on this surface: bar = announcement bars (bar or both), inbox = inbox rows (inbox or both), both = rows shown in both. Omit for every live public row. |

**Returns:** `ApiInboxListAnnouncementsResponse`

**CLI:** `hoody inbox announcements list`

---

### `listAnnouncementsAll`

**GET** `/api/v1/notifications/public`

Get all public notifications (collect all pages)

```typescript
client.api.inbox.listAnnouncementsAll(options?: { display?: "inbox" | "bar" | "both" }): Promise<NonNullable<ApiInboxListAnnouncementsResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `display` | `"inbox" \| "bar" \| "both"` | No | query | Only rows shown on this surface: bar = announcement bars (bar or both), inbox = inbox rows (inbox or both), both = rows shown in both. Omit for every live public row. |

**Returns:** `NonNullable<ApiInboxListAnnouncementsResponse['data']>[number][]`

---

### `listAnnouncementsIterator`

**GET** `/api/v1/notifications/public`

Get all public notifications (async iterator)

```typescript
client.api.inbox.listAnnouncementsIterator(options?: { display?: "inbox" | "bar" | "both" }): AsyncIterableIterator<NonNullable<ApiInboxListAnnouncementsResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `display` | `"inbox" \| "bar" \| "both"` | No | query | Only rows shown on this surface: bar = announcement bars (bar or both), inbox = inbox rows (inbox or both), both = rows shown in both. Omit for every live public row. |

**Returns:** `AsyncIterableIterator<NonNullable<ApiInboxListAnnouncementsResponse['data']>[number]>`

---

### `listIterator`

**GET** `/api/v1/notifications/`

List notifications for the authenticated user (async iterator)

```typescript
client.api.inbox.listIterator(options?: { page?: number; limit?: number; unread_only?: boolean; read_only?: boolean; before?: string }): AsyncIterableIterator<NonNullable<ApiInboxListResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (offset paging). Ignored when `before` is supplied. |
| `limit` | `number` | No | query | Rows per page (max 100). |
| `unread_only` | `boolean` | No | query | Return only notifications the user has not read. Do not combine it with the filter for read notifications: sending both is a 400. |
| `read_only` | `boolean` | No | query | Return only notifications the user HAS read (the archive half of the inbox). `pagination.total` counts the same filtered set, so it can drive page numbers directly. Do not combine it with the filter for unread notifications: sending both is a 400, not an empty page. |
| `before` | `string` | No | query | Keyset cursor from a previous response's pagination.next_cursor ("&lt;created_at&gt;,&lt;id&gt;"). Prefer this over `page` for an inbox: offset paging duplicates or skips rows when a new notification arrives mid-read. |

**Returns:** `AsyncIterableIterator<NonNullable<ApiInboxListResponse['data']>[number]>`

---

### `markAllRead`

**PUT** `/api/v1/notifications/read-all`

Mark all notifications as read

```typescript
client.api.inbox.markAllRead(): Promise<ApiInboxMarkAllReadResponse>
```

**Returns:** `ApiInboxMarkAllReadResponse`

**CLI:** `hoody inbox markread --all`

---

### `markBarSeen`

**POST** `/api/v1/notifications/{id}/bar/seen`

Record a view of an announcement bar

```typescript
client.api.inbox.markBarSeen(id: string, data?: ApiInboxMarkBarSeenRequest): Promise<ApiInboxMarkBarSeenResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Notification id of the bar |
| `data` | `ApiInboxMarkBarSeenRequest` | No | body |  |

**Returns:** `ApiInboxMarkBarSeenResponse`

---

### `markRead`

**PUT** `/api/v1/notifications/{id}/read`

Mark a notification as read

```typescript
client.api.inbox.markRead(id: string): Promise<ApiInboxMarkReadResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the notification to mark as read |

**Returns:** `ApiInboxMarkReadResponse`

**CLI:** `hoody inbox markread`

---

## `client.api.ip` (2 methods)

### `get`

**GET** `/api/v1/ip`

Get IP Information

```typescript
client.api.ip.get(): Promise<ApiIpGetResponse>
```

**Returns:** `ApiIpGetResponse`

**CLI:** `hoody ip get`

---

### `lookup`

**GET** `/api/v1/ip/lookup`

Look Up IP Information

```typescript
client.api.ip.lookup(options: { ip: string }): Promise<ApiIpLookupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `ip` | `string` | Yes | query | Comma-separated public IPv4 addresses, at most 25 |

**Returns:** `ApiIpLookupResponse`

**CLI:** `hoody ip lookup`

---

## `client.api.mail` (3 methods)

### `getSummary`

**GET** `/api/v1/mail/summary`

Unread counts and mail state for the Hub

```typescript
client.api.mail.getSummary(): Promise<ApiMailGetSummaryResponse>
```

**Returns:** `ApiMailGetSummaryResponse`

**CLI:** `hoody mail summary get`

---

### `getUsage`

**GET** `/api/v1/mail/usage`

Mail limits and usage

```typescript
client.api.mail.getUsage(): Promise<ApiMailGetUsageResponse>
```

**Returns:** `ApiMailGetUsageResponse`

**CLI:** `hoody mail usage get`

---

### `send`

**POST** `/api/v1/mail/mailboxes/{id}/send`

Send a message

```typescript
client.api.mail.send(id: string, data: ApiMailSendRequest, options?: { idempotencyKey?: string }): Promise<ApiMailSendResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailSendRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Required. 1 to 128 visible ASCII characters (no spaces), unique per message. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailSendResponse`

**CLI:** `hoody mail send`

---

## `client.api.mail.account` (3 methods)

### `activate`

**POST** `/api/v1/mail/account/activate`

Turn on Hoody Email for the account

```typescript
client.api.mail.account.activate(data: ApiMailAccountActivateRequest): Promise<ApiMailAccountActivateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailAccountActivateRequest` | Yes | body |  |

**Returns:** `ApiMailAccountActivateResponse`

**CLI:** `hoody mail account activate`

---

### `get`

**GET** `/api/v1/mail/account`

Get the mail account

```typescript
client.api.mail.account.get(): Promise<ApiMailAccountGetResponse>
```

**Returns:** `ApiMailAccountGetResponse`

**CLI:** `hoody mail account get`

---

### `update`

**PATCH** `/api/v1/mail/account`

Change account mail settings

```typescript
client.api.mail.account.update(data: ApiMailAccountUpdateRequest): Promise<ApiMailAccountUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailAccountUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailAccountUpdateResponse`

**CLI:** `hoody mail account update`

---

## `client.api.mail.addresses` (7 methods)

### `check`

**GET** `/api/v1/mail/addresses/check`

Check whether an address is available

```typescript
client.api.mail.addresses.check(options: { local_part: string; domain?: "base" | "subdomain" | "custom"; platform_domain_id?: string; domain_id?: string }): Promise<ApiMailAddressesCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `local_part` | `string` | Yes | query | The part before the @. |
| `domain` | `"base" \| "subdomain" \| "custom"` | No | query | Where the name lives: base = a platform domain (platform_domain_id), subdomain = your mail subdomain, custom = one of your own domains (domain_id). Default base. |
| `platform_domain_id` | `string` | No | query | Platform domain ID, for domain base. |
| `domain_id` | `string` | No | query | Your domain ID, for domain custom. |

**Returns:** `ApiMailAddressesCheckResponse`

**CLI:** `hoody mail addresses check`

---

### `create`

**POST** `/api/v1/mail/addresses`

Add an alias or a throwaway address

```typescript
client.api.mail.addresses.create(data: ApiMailAddressesCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiMailAddressesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailAddressesCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailAddressesCreateResponse`

**CLI:** `hoody mail addresses create`

---

### `delete`

**DELETE** `/api/v1/mail/addresses/{id}`

Delete an address for good (it is never issued again)

```typescript
client.api.mail.addresses.delete(id: string): Promise<ApiMailAddressesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address ID. |

**Returns:** `ApiMailAddressesDeleteResponse`

**CLI:** `hoody mail addresses delete`

---

### `list`

**GET** `/api/v1/mail/addresses`

List addresses

```typescript
client.api.mail.addresses.list(options?: { mailbox_id?: string; kind?: "primary" | "alias" | "throwaway"; state?: "active" | "paused" | "burned"; sort?: "created"; cursor?: string; limit?: number }): Promise<ApiMailAddressesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only addresses of this mailbox. |
| `kind` | `"primary" \| "alias" \| "throwaway"` | No | query | Only addresses of this kind. |
| `state` | `"active" \| "paused" \| "burned"` | No | query | Only addresses in this state. |
| `sort` | `"created"` | No | query | Sort order: by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `ApiMailAddressesListResponse`

**CLI:** `hoody mail addresses list`

---

### `listAll`

**GET** `/api/v1/mail/addresses`

List addresses (collect all pages)

```typescript
client.api.mail.addresses.listAll(options?: { mailbox_id?: string; kind?: "primary" | "alias" | "throwaway"; state?: "active" | "paused" | "burned"; sort?: "created"; cursor?: string; limit?: number }): Promise<ApiMailAddressesListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only addresses of this mailbox. |
| `kind` | `"primary" \| "alias" \| "throwaway"` | No | query | Only addresses of this kind. |
| `state` | `"active" \| "paused" \| "burned"` | No | query | Only addresses in this state. |
| `sort` | `"created"` | No | query | Sort order: by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `ApiMailAddressesListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/addresses`

List addresses (async iterator)

```typescript
client.api.mail.addresses.listIterator(options?: { mailbox_id?: string; kind?: "primary" | "alias" | "throwaway"; state?: "active" | "paused" | "burned"; sort?: "created"; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailAddressesListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only addresses of this mailbox. |
| `kind` | `"primary" \| "alias" \| "throwaway"` | No | query | Only addresses of this kind. |
| `state` | `"active" \| "paused" \| "burned"` | No | query | Only addresses in this state. |
| `sort` | `"created"` | No | query | Sort order: by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `AsyncIterableIterator<ApiMailAddressesListResponse['data']['items'][number]>`

---

### `update`

**PATCH** `/api/v1/mail/addresses/{id}`

Change an address

```typescript
client.api.mail.addresses.update(id: string, data: ApiMailAddressesUpdateRequest): Promise<ApiMailAddressesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Address ID. |
| `data` | `ApiMailAddressesUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailAddressesUpdateResponse`

**CLI:** `hoody mail addresses update`

---

## `client.api.mail.aiFilter` (3 methods)

### `get`

**GET** `/api/v1/mail/mailboxes/{id}/ai-filter`

Read the AI filter of a mailbox

```typescript
client.api.mail.aiFilter.get(id: string): Promise<ApiMailAiFilterGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailAiFilterGetResponse`

**CLI:** `hoody mail aifilter get`

---

### `set`

**PUT** `/api/v1/mail/mailboxes/{id}/ai-filter`

Set the AI filter of a mailbox

```typescript
client.api.mail.aiFilter.set(id: string, data: ApiMailAiFilterSetRequest): Promise<ApiMailAiFilterSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailAiFilterSetRequest` | Yes | body |  |

**Returns:** `ApiMailAiFilterSetResponse`

**CLI:** `hoody mail aifilter set`

---

### `test`

**POST** `/api/v1/mail/mailboxes/{id}/ai-filter/test`

Try the AI filter on one message (uses AI credit)

```typescript
client.api.mail.aiFilter.test(id: string, data: ApiMailAiFilterTestRequest): Promise<ApiMailAiFilterTestResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailAiFilterTestRequest` | Yes | body |  |

**Returns:** `ApiMailAiFilterTestResponse`

**CLI:** `hoody mail aifilter test`

---

## `client.api.mail.autoReply` (3 methods)

### `disable`

**DELETE** `/api/v1/mail/mailboxes/{id}/auto-reply`

Turn the auto-reply off

```typescript
client.api.mail.autoReply.disable(id: string): Promise<ApiMailAutoReplyDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailAutoReplyDisableResponse`

**CLI:** `hoody mail autoreply disable`

---

### `get`

**GET** `/api/v1/mail/mailboxes/{id}/auto-reply`

Read the auto-reply of a mailbox

```typescript
client.api.mail.autoReply.get(id: string): Promise<ApiMailAutoReplyGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailAutoReplyGetResponse`

**CLI:** `hoody mail autoreply get`

---

### `set`

**PUT** `/api/v1/mail/mailboxes/{id}/auto-reply`

Set the auto-reply of a mailbox

```typescript
client.api.mail.autoReply.set(id: string, data: ApiMailAutoReplySetRequest): Promise<ApiMailAutoReplySetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailAutoReplySetRequest` | Yes | body |  |

**Returns:** `ApiMailAutoReplySetResponse`

**CLI:** `hoody mail autoreply set`

---

## `client.api.mail.codes` (1 method)

### `getLatest`

**GET** `/api/v1/mail/mailboxes/{id}/latest-code`

Wait for the latest sign-in code or link

```typescript
client.api.mail.codes.getLatest(id: string, options?: { since?: number; from?: string; tag?: string; wait_seconds?: number }): Promise<ApiMailCodesGetLatestResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `since` | `number` | No | query | Only codes that arrived at or after this time, Unix seconds. |
| `from` | `string` | No | query | Only codes from this sender. |
| `tag` | `string` | No | query | Only codes sent to this +tag of a plus address. |
| `wait_seconds` | `number` | No | query | How long to wait for a code to arrive, 0 to 30 seconds. |

**Returns:** `ApiMailCodesGetLatestResponse`

**CLI:** `hoody mail codes latest get`

---

## `client.api.mail.domains` (9 methods)

### `add`

**POST** `/api/v1/mail/domains`

Add your own email domain

```typescript
client.api.mail.domains.add(data: ApiMailDomainsAddRequest, options?: { idempotencyKey?: string }): Promise<ApiMailDomainsAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailDomainsAddRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailDomainsAddResponse`

**CLI:** `hoody mail domains add`

---

### `check`

**POST** `/api/v1/mail/domains/{id}/check`

Check the DNS records of a domain now

```typescript
client.api.mail.domains.check(id: string): Promise<ApiMailDomainsCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Email domain ID. |

**Returns:** `ApiMailDomainsCheckResponse`

**CLI:** `hoody mail domains check`

---

### `get`

**GET** `/api/v1/mail/domains/{id}`

Get one of your email domains

```typescript
client.api.mail.domains.get(id: string): Promise<ApiMailDomainsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Email domain ID. |

**Returns:** `ApiMailDomainsGetResponse`

**CLI:** `hoody mail domains get`

---

### `list`

**GET** `/api/v1/mail/domains`

List your own email domains

```typescript
client.api.mail.domains.list(options?: { state?: "pending_proof" | "review" | "verified" | "active" | "failing" | "lost" | "suspended"; sort?: "name" | "created"; cursor?: string; limit?: number }): Promise<ApiMailDomainsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `state` | `"pending_proof" \| "review" \| "verified" \| "active" \| "failing" \| "lost" \| "suspended"` | No | query | Only domains in this state. |
| `sort` | `"name" \| "created"` | No | query | Sort by name or by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `ApiMailDomainsListResponse`

**CLI:** `hoody mail domains list`

---

### `listAll`

**GET** `/api/v1/mail/domains`

List your own email domains (collect all pages)

```typescript
client.api.mail.domains.listAll(options?: { state?: "pending_proof" | "review" | "verified" | "active" | "failing" | "lost" | "suspended"; sort?: "name" | "created"; cursor?: string; limit?: number }): Promise<ApiMailDomainsListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `state` | `"pending_proof" \| "review" \| "verified" \| "active" \| "failing" \| "lost" \| "suspended"` | No | query | Only domains in this state. |
| `sort` | `"name" \| "created"` | No | query | Sort by name or by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `ApiMailDomainsListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/domains`

List your own email domains (async iterator)

```typescript
client.api.mail.domains.listIterator(options?: { state?: "pending_proof" | "review" | "verified" | "active" | "failing" | "lost" | "suspended"; sort?: "name" | "created"; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailDomainsListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `state` | `"pending_proof" \| "review" \| "verified" \| "active" \| "failing" \| "lost" \| "suspended"` | No | query | Only domains in this state. |
| `sort` | `"name" \| "created"` | No | query | Sort by name or by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `AsyncIterableIterator<ApiMailDomainsListResponse['data']['items'][number]>`

---

### `listOffered`

**GET** `/api/v1/mail/platform-domains`

Email domains offered to the account

```typescript
client.api.mail.domains.listOffered(): Promise<ApiMailDomainsListOfferedResponse>
```

**Returns:** `ApiMailDomainsListOfferedResponse`

**CLI:** `hoody mail domains offered list`

---

### `remove`

**DELETE** `/api/v1/mail/domains/{id}`

Remove a domain

```typescript
client.api.mail.domains.remove(id: string, options?: { with_mailboxes?: boolean; mailbox_ids?: string }): Promise<ApiMailDomainsRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Email domain ID. |
| `with_mailboxes` | `boolean` | No | query | Also retire the mailboxes whose main address is on this name. Send their ids as mailbox_ids. |
| `mailbox_ids` | `string` | No | query | With with_mailboxes: the ids of the mailboxes you confirmed, comma separated (at most 400, which fits in a URL; with more mailboxes on the name, move or delete some first). Required whenever mailboxes use the name: a missing or empty list counts as none confirmed. The request is refused (409 MAIL_DOMAIN_IN_USE, with the current list in data.mailbox_ids) when the mailboxes that would go are not exactly these. |

**Returns:** `ApiMailDomainsRemoveResponse`

**CLI:** `hoody mail domains remove`

---

### `update`

**PATCH** `/api/v1/mail/domains/{id}`

Change a domain (catch-all, realms)

```typescript
client.api.mail.domains.update(id: string, data: ApiMailDomainsUpdateRequest): Promise<ApiMailDomainsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Email domain ID. |
| `data` | `ApiMailDomainsUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailDomainsUpdateResponse`

**CLI:** `hoody mail domains update`

---

## `client.api.mail.exports` (5 methods)

### `create`

**POST** `/api/v1/mail/mailboxes/{id}/exports`

Export a mailbox (mbox)

```typescript
client.api.mail.exports.create(id: string, data: ApiMailExportsCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiMailExportsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailExportsCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailExportsCreateResponse`

**CLI:** `hoody mail exports create`

---

### `delete`

**DELETE** `/api/v1/mail/exports/{id}`

Cancel or remove an export

```typescript
client.api.mail.exports.delete(id: string): Promise<ApiMailExportsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Export ID. |

**Returns:** `ApiMailExportsDeleteResponse`

**CLI:** `hoody mail exports delete`

---

### `download`

**GET** `/api/v1/mail/exports/{id}/download`

Download an export

```typescript
client.api.mail.exports.download(id: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Export ID. |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody mail exports download`

---

### `get`

**GET** `/api/v1/mail/exports/{id}`

Read an export

```typescript
client.api.mail.exports.get(id: string): Promise<ApiMailExportsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Export ID. |

**Returns:** `ApiMailExportsGetResponse`

**CLI:** `hoody mail exports get`

---

### `list`

**GET** `/api/v1/mail/mailboxes/{id}/exports`

List exports of a mailbox

```typescript
client.api.mail.exports.list(id: string): Promise<ApiMailExportsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailExportsListResponse`

**CLI:** `hoody mail exports list`

---

## `client.api.mail.forwarding.destinations` (5 methods)

### `add`

**POST** `/api/v1/mail/forwarding/destinations`

Add a forwarding address

```typescript
client.api.mail.forwarding.destinations.add(data: ApiMailForwardingDestinationsAddRequest, options?: { idempotencyKey?: string }): Promise<ApiMailForwardingDestinationsAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailForwardingDestinationsAddRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailForwardingDestinationsAddResponse`

**CLI:** `hoody mail forwarding destinations add`

---

### `list`

**GET** `/api/v1/mail/forwarding/destinations`

List forwarding addresses

```typescript
client.api.mail.forwarding.destinations.list(): Promise<ApiMailForwardingDestinationsListResponse>
```

**Returns:** `ApiMailForwardingDestinationsListResponse`

**CLI:** `hoody mail forwarding destinations list`

---

### `remove`

**DELETE** `/api/v1/mail/forwarding/destinations/{id}`

Remove a forwarding address

```typescript
client.api.mail.forwarding.destinations.remove(id: string): Promise<ApiMailForwardingDestinationsRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Forwarding destination ID. |

**Returns:** `ApiMailForwardingDestinationsRemoveResponse`

**CLI:** `hoody mail forwarding destinations remove`

---

### `resendConfirmation`

**POST** `/api/v1/mail/forwarding/destinations/{id}/resend-confirmation`

Send the confirmation again

```typescript
client.api.mail.forwarding.destinations.resendConfirmation(id: string, data: ApiMailForwardingDestinationsResendConfirmationRequest): Promise<ApiMailForwardingDestinationsResendConfirmationResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Forwarding destination ID. |
| `data` | `ApiMailForwardingDestinationsResendConfirmationRequest` | Yes | body |  |

**Returns:** `ApiMailForwardingDestinationsResendConfirmationResponse`

**CLI:** `hoody mail forwarding destinations confirmation resend`

---

### `resume`

**POST** `/api/v1/mail/forwarding/destinations/{id}/resume`

Resume a paused forwarding address

```typescript
client.api.mail.forwarding.destinations.resume(id: string, data: ApiMailForwardingDestinationsResumeRequest): Promise<ApiMailForwardingDestinationsResumeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Forwarding destination ID. |
| `data` | `ApiMailForwardingDestinationsResumeRequest` | Yes | body |  |

**Returns:** `ApiMailForwardingDestinationsResumeResponse`

**CLI:** `hoody mail forwarding destinations resume`

---

## `client.api.mail.forwarding.rules` (4 methods)

### `create`

**POST** `/api/v1/mail/forwarding/rules`

Create a forwarding rule

```typescript
client.api.mail.forwarding.rules.create(data: ApiMailForwardingRulesCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiMailForwardingRulesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailForwardingRulesCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailForwardingRulesCreateResponse`

**CLI:** `hoody mail forwarding rules create`

---

### `delete`

**DELETE** `/api/v1/mail/forwarding/rules/{id}`

Delete a forwarding rule

```typescript
client.api.mail.forwarding.rules.delete(id: string): Promise<ApiMailForwardingRulesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Forwarding rule ID. |

**Returns:** `ApiMailForwardingRulesDeleteResponse`

**CLI:** `hoody mail forwarding rules delete`

---

### `list`

**GET** `/api/v1/mail/forwarding/rules`

List forwarding rules

```typescript
client.api.mail.forwarding.rules.list(options?: { source_kind?: "mailbox" | "address" | "tag" | "domain"; source_id?: string }): Promise<ApiMailForwardingRulesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `source_kind` | `"mailbox" \| "address" \| "tag" \| "domain"` | No | query | What the rule forwards from. |
| `source_id` | `string` | No | query | Only rules from this mailbox, address or domain. |

**Returns:** `ApiMailForwardingRulesListResponse`

**CLI:** `hoody mail forwarding rules list`

---

### `update`

**PATCH** `/api/v1/mail/forwarding/rules/{id}`

Change a forwarding rule

```typescript
client.api.mail.forwarding.rules.update(id: string, data: ApiMailForwardingRulesUpdateRequest): Promise<ApiMailForwardingRulesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Forwarding rule ID. |
| `data` | `ApiMailForwardingRulesUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailForwardingRulesUpdateResponse`

**CLI:** `hoody mail forwarding rules update`

---

## `client.api.mail.hooks` (10 methods)

### `create`

**POST** `/api/v1/mail/hooks`

Create a mail webhook (the secret is shown once)

```typescript
client.api.mail.hooks.create(data: ApiMailHooksCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiMailHooksCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailHooksCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailHooksCreateResponse`

**CLI:** `hoody mail hooks create`

---

### `delete`

**DELETE** `/api/v1/mail/hooks/{id}`

Delete a mail webhook

```typescript
client.api.mail.hooks.delete(id: string): Promise<ApiMailHooksDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |

**Returns:** `ApiMailHooksDeleteResponse`

**CLI:** `hoody mail hooks delete`

---

### `get`

**GET** `/api/v1/mail/hooks/{id}`

Read a mail webhook

```typescript
client.api.mail.hooks.get(id: string): Promise<ApiMailHooksGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |

**Returns:** `ApiMailHooksGetResponse`

**CLI:** `hoody mail hooks get`

---

### `list`

**GET** `/api/v1/mail/hooks`

List mail webhooks

```typescript
client.api.mail.hooks.list(): Promise<ApiMailHooksListResponse>
```

**Returns:** `ApiMailHooksListResponse`

**CLI:** `hoody mail hooks list`

---

### `listDeliveries`

**GET** `/api/v1/mail/hooks/{id}/deliveries`

List webhook deliveries (no bodies)

```typescript
client.api.mail.hooks.listDeliveries(id: string, options?: { result?: "ok" | "http_error" | "timeout" | "connect_error" | "tls_error" | "invalid_answer" | "hook_unavailable" | "skipped_stale" | "skipped_busy" | "skipped_quota" | "skipped_timeout" | "skipped_paused" | "skipped_dns" | "pending"; delivery_id?: string; cursor?: string; limit?: number }): Promise<ApiMailHooksListDeliveriesResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |
| `result` | `"ok" \| "http_error" \| "timeout" \| "connect_error" \| "tls_error" \| "invalid_answer" \| "hook_unavailable" \| "skipped_stale" \| "skipped_busy" \| "skipped_quota" \| "skipped_timeout" \| "skipped_paused" \| "skipped_dns" \| "pending"` | No | query | Only deliveries with this outcome. |
| `delivery_id` | `string` | No | query | Only this delivery. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailHooksListDeliveriesResponse`

**CLI:** `hoody mail hooks deliveries list`

---

### `listDeliveriesAll`

**GET** `/api/v1/mail/hooks/{id}/deliveries`

List webhook deliveries (no bodies) (collect all pages)

```typescript
client.api.mail.hooks.listDeliveriesAll(id: string, options?: { result?: "ok" | "http_error" | "timeout" | "connect_error" | "tls_error" | "invalid_answer" | "hook_unavailable" | "skipped_stale" | "skipped_busy" | "skipped_quota" | "skipped_timeout" | "skipped_paused" | "skipped_dns" | "pending"; delivery_id?: string; cursor?: string; limit?: number }): Promise<ApiMailHooksListDeliveriesResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |
| `result` | `"ok" \| "http_error" \| "timeout" \| "connect_error" \| "tls_error" \| "invalid_answer" \| "hook_unavailable" \| "skipped_stale" \| "skipped_busy" \| "skipped_quota" \| "skipped_timeout" \| "skipped_paused" \| "skipped_dns" \| "pending"` | No | query | Only deliveries with this outcome. |
| `delivery_id` | `string` | No | query | Only this delivery. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailHooksListDeliveriesResponse['data']['items'][number][]`

---

### `listDeliveriesIterator`

**GET** `/api/v1/mail/hooks/{id}/deliveries`

List webhook deliveries (no bodies) (async iterator)

```typescript
client.api.mail.hooks.listDeliveriesIterator(id: string, options?: { result?: "ok" | "http_error" | "timeout" | "connect_error" | "tls_error" | "invalid_answer" | "hook_unavailable" | "skipped_stale" | "skipped_busy" | "skipped_quota" | "skipped_timeout" | "skipped_paused" | "skipped_dns" | "pending"; delivery_id?: string; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailHooksListDeliveriesResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |
| `result` | `"ok" \| "http_error" \| "timeout" \| "connect_error" \| "tls_error" \| "invalid_answer" \| "hook_unavailable" \| "skipped_stale" \| "skipped_busy" \| "skipped_quota" \| "skipped_timeout" \| "skipped_paused" \| "skipped_dns" \| "pending"` | No | query | Only deliveries with this outcome. |
| `delivery_id` | `string` | No | query | Only this delivery. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `AsyncIterableIterator<ApiMailHooksListDeliveriesResponse['data']['items'][number]>`

---

### `rotateSecret`

**POST** `/api/v1/mail/hooks/{id}/rotate-secret`

Rotate a webhook secret (the old one stays valid 24 h)

```typescript
client.api.mail.hooks.rotateSecret(id: string, data: ApiMailHooksRotateSecretRequest, options?: { idempotencyKey?: string }): Promise<ApiMailHooksRotateSecretResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |
| `data` | `ApiMailHooksRotateSecretRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. |

**Returns:** `ApiMailHooksRotateSecretResponse`

**CLI:** `hoody mail hooks secret rotate`

---

### `test`

**POST** `/api/v1/mail/hooks/{id}/test`

Send a test delivery to a webhook

```typescript
client.api.mail.hooks.test(id: string): Promise<ApiMailHooksTestResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |

**Returns:** `ApiMailHooksTestResponse`

**CLI:** `hoody mail hooks test`

---

### `update`

**PATCH** `/api/v1/mail/hooks/{id}`

Change a mail webhook

```typescript
client.api.mail.hooks.update(id: string, data: ApiMailHooksUpdateRequest): Promise<ApiMailHooksUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mail hook ID. |
| `data` | `ApiMailHooksUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailHooksUpdateResponse`

**CLI:** `hoody mail hooks update`

---

## `client.api.mail.mailboxes` (9 methods)

### `checkFrom`

**GET** `/api/v1/mail/mailboxes/{id}/from-check`

Check whether this mailbox can send from a name

```typescript
client.api.mail.mailboxes.checkFrom(id: string, options: { local_part: string; domain: "subdomain" | "custom"; domain_id?: string }): Promise<ApiMailMailboxesCheckFromResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `local_part` | `string` | Yes | query | The part before the @. |
| `domain` | `"subdomain" \| "custom"` | Yes | query | subdomain = your mail subdomain, custom = one of your domains (domain_id). |
| `domain_id` | `string` | No | query | Your domain ID, for domain custom. |

**Returns:** `ApiMailMailboxesCheckFromResponse`

**CLI:** `hoody mail mailboxes checkfrom`

---

### `create`

**POST** `/api/v1/mail/mailboxes`

Create a mailbox

```typescript
client.api.mail.mailboxes.create(data: ApiMailMailboxesCreateRequest, options?: { idempotencyKey?: string }): Promise<ApiMailMailboxesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailMailboxesCreateRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Optional. 1 to 128 visible ASCII characters (no spaces). A repeat with the same key and the same body returns the first result instead of creating a second one; the same key with a different body is refused. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailMailboxesCreateResponse`

**CLI:** `hoody mail mailboxes create`

---

### `delete`

**DELETE** `/api/v1/mail/mailboxes/{id}`

Delete a mailbox (restorable for 7 days)

```typescript
client.api.mail.mailboxes.delete(id: string): Promise<ApiMailMailboxesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailMailboxesDeleteResponse`

**CLI:** `hoody mail mailboxes delete`

---

### `get`

**GET** `/api/v1/mail/mailboxes/{id}`

Get a mailbox

```typescript
client.api.mail.mailboxes.get(id: string): Promise<ApiMailMailboxesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailMailboxesGetResponse`

**CLI:** `hoody mail mailboxes get`

---

### `list`

**GET** `/api/v1/mail/mailboxes`

List mailboxes you own or that are shared with you

```typescript
client.api.mail.mailboxes.list(options?: { domain_id?: string; q?: string; shared?: "with_me"; sort?: "created"; cursor?: string; limit?: number }): Promise<ApiMailMailboxesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain_id` | `string` | No | query | Only mailboxes with a live address on this domain: one of your domains or a platform domain ID. |
| `q` | `string` | No | query | Search text. |
| `shared` | `"with_me"` | No | query | with_me: only mailboxes shared with you. |
| `sort` | `"created"` | No | query | Sort order: by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `ApiMailMailboxesListResponse`

**CLI:** `hoody mail mailboxes list`

---

### `listAll`

**GET** `/api/v1/mail/mailboxes`

List mailboxes you own or that are shared with you (collect all pages)

```typescript
client.api.mail.mailboxes.listAll(options?: { domain_id?: string; q?: string; shared?: "with_me"; sort?: "created"; cursor?: string; limit?: number }): Promise<ApiMailMailboxesListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain_id` | `string` | No | query | Only mailboxes with a live address on this domain: one of your domains or a platform domain ID. |
| `q` | `string` | No | query | Search text. |
| `shared` | `"with_me"` | No | query | with_me: only mailboxes shared with you. |
| `sort` | `"created"` | No | query | Sort order: by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `ApiMailMailboxesListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/mailboxes`

List mailboxes you own or that are shared with you (async iterator)

```typescript
client.api.mail.mailboxes.listIterator(options?: { domain_id?: string; q?: string; shared?: "with_me"; sort?: "created"; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailMailboxesListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `domain_id` | `string` | No | query | Only mailboxes with a live address on this domain: one of your domains or a platform domain ID. |
| `q` | `string` | No | query | Search text. |
| `shared` | `"with_me"` | No | query | with_me: only mailboxes shared with you. |
| `sort` | `"created"` | No | query | Sort order: by creation time. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 200. |

**Returns:** `AsyncIterableIterator<ApiMailMailboxesListResponse['data']['items'][number]>`

---

### `restore`

**POST** `/api/v1/mail/mailboxes/{id}/restore`

Restore a deleted mailbox

```typescript
client.api.mail.mailboxes.restore(id: string, data?: ApiMailMailboxesRestoreRequest): Promise<ApiMailMailboxesRestoreResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailMailboxesRestoreRequest` | No | body |  |

**Returns:** `ApiMailMailboxesRestoreResponse`

**CLI:** `hoody mail mailboxes restore`

---

### `update`

**PATCH** `/api/v1/mail/mailboxes/{id}`

Change a mailbox

```typescript
client.api.mail.mailboxes.update(id: string, data: ApiMailMailboxesUpdateRequest): Promise<ApiMailMailboxesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailMailboxesUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailMailboxesUpdateResponse`

**CLI:** `hoody mail mailboxes update`

---

## `client.api.mail.messages` (13 methods)

### `createViewLink`

**POST** `/api/v1/mail/mailboxes/{id}/messages/{mid}/view`

Get a one-time link that shows the message safely

```typescript
client.api.mail.messages.createViewLink(id: string, mid: string, data: ApiMailMessagesCreateViewLinkRequest): Promise<ApiMailMessagesCreateViewLinkResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `data` | `ApiMailMessagesCreateViewLinkRequest` | Yes | body |  |

**Returns:** `ApiMailMessagesCreateViewLinkResponse`

**CLI:** `hoody mail messages viewlink create`

---

### `delete`

**DELETE** `/api/v1/mail/mailboxes/{id}/messages/{mid}`

Move a message to Trash, or delete it forever from Trash

```typescript
client.api.mail.messages.delete(id: string, mid: string, options?: { permanent?: boolean }): Promise<ApiMailMessagesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `permanent` | `boolean` | No | query | true: delete for good a message already in Trash (a message elsewhere is refused with 409 MAIL_MESSAGE_STATE); left out or false: move it to Trash. |

**Returns:** `ApiMailMessagesDeleteResponse`

**CLI:** `hoody mail messages delete`

---

### `download`

**GET** `/api/v1/mail/mailboxes/{id}/messages/{mid}/raw`

Download a message (.eml)

```typescript
client.api.mail.messages.download(id: string, mid: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody mail messages download`

---

### `forward`

**POST** `/api/v1/mail/mailboxes/{id}/messages/{mid}/forward`

Forward a message once (original attached)

```typescript
client.api.mail.messages.forward(id: string, mid: string, data: ApiMailMessagesForwardRequest, options?: { idempotencyKey?: string }): Promise<ApiMailMessagesForwardResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `data` | `ApiMailMessagesForwardRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Required. 1 to 128 visible ASCII characters (no spaces), unique per message. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailMessagesForwardResponse`

**CLI:** `hoody mail messages forward`

---

### `get`

**GET** `/api/v1/mail/mailboxes/{id}/messages/{mid}`

Read a message

```typescript
client.api.mail.messages.get(id: string, mid: string, options?: { include?: "headers" }): Promise<ApiMailMessagesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `include` | `"headers"` | No | query | headers: also return the header list. |

**Returns:** `ApiMailMessagesGetResponse`

**CLI:** `hoody mail messages get`

---

### `list`

**GET** `/api/v1/mail/messages`

List messages

```typescript
client.api.mail.messages.list(options?: { mailbox_id?: string; folder?: "inbox" | "archive" | "held" | "spam" | "sent" | "trash"; q?: string; from?: string; tag?: string; unread?: boolean; has_attachments?: boolean; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; status?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; since?: number; before?: number; cursor?: string; limit?: number }): Promise<ApiMailMessagesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only this mailbox; left out, the list spans the mailboxes you can read. |
| `folder` | `"inbox" \| "archive" \| "held" \| "spam" \| "sent" \| "trash"` | No | query | Only this folder. |
| `q` | `string` | No | query | Search text. |
| `from` | `string` | No | query | Only mail whose sender contains this text (any case): it is matched against the sender's address, display name and domain. |
| `tag` | `string` | No | query | Only mail sent to this +tag of a plus address. |
| `unread` | `boolean` | No | query | true: only unread mail; false: only read mail. |
| `has_attachments` | `boolean` | No | query | true: only mail with attachments; false: only mail without. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Delivery state of your own sends, as on listMailSends. |
| `status` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Older name of state, still accepted; state wins when both are sent. |
| `since` | `number` | No | query | Only mail at or after this time, Unix seconds. |
| `before` | `number` | No | query | Only mail before this time, Unix seconds. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailMessagesListResponse`

**CLI:** `hoody mail messages list`

---

### `listAll`

**GET** `/api/v1/mail/messages`

List messages (collect all pages)

```typescript
client.api.mail.messages.listAll(options?: { mailbox_id?: string; folder?: "inbox" | "archive" | "held" | "spam" | "sent" | "trash"; q?: string; from?: string; tag?: string; unread?: boolean; has_attachments?: boolean; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; status?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; since?: number; before?: number; cursor?: string; limit?: number }): Promise<ApiMailMessagesListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only this mailbox; left out, the list spans the mailboxes you can read. |
| `folder` | `"inbox" \| "archive" \| "held" \| "spam" \| "sent" \| "trash"` | No | query | Only this folder. |
| `q` | `string` | No | query | Search text. |
| `from` | `string` | No | query | Only mail whose sender contains this text (any case): it is matched against the sender's address, display name and domain. |
| `tag` | `string` | No | query | Only mail sent to this +tag of a plus address. |
| `unread` | `boolean` | No | query | true: only unread mail; false: only read mail. |
| `has_attachments` | `boolean` | No | query | true: only mail with attachments; false: only mail without. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Delivery state of your own sends, as on listMailSends. |
| `status` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Older name of state, still accepted; state wins when both are sent. |
| `since` | `number` | No | query | Only mail at or after this time, Unix seconds. |
| `before` | `number` | No | query | Only mail before this time, Unix seconds. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailMessagesListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/messages`

List messages (async iterator)

```typescript
client.api.mail.messages.listIterator(options?: { mailbox_id?: string; folder?: "inbox" | "archive" | "held" | "spam" | "sent" | "trash"; q?: string; from?: string; tag?: string; unread?: boolean; has_attachments?: boolean; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; status?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; since?: number; before?: number; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailMessagesListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only this mailbox; left out, the list spans the mailboxes you can read. |
| `folder` | `"inbox" \| "archive" \| "held" \| "spam" \| "sent" \| "trash"` | No | query | Only this folder. |
| `q` | `string` | No | query | Search text. |
| `from` | `string` | No | query | Only mail whose sender contains this text (any case): it is matched against the sender's address, display name and domain. |
| `tag` | `string` | No | query | Only mail sent to this +tag of a plus address. |
| `unread` | `boolean` | No | query | true: only unread mail; false: only read mail. |
| `has_attachments` | `boolean` | No | query | true: only mail with attachments; false: only mail without. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Delivery state of your own sends, as on listMailSends. |
| `status` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Older name of state, still accepted; state wins when both are sent. |
| `since` | `number` | No | query | Only mail at or after this time, Unix seconds. |
| `before` | `number` | No | query | Only mail before this time, Unix seconds. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `AsyncIterableIterator<ApiMailMessagesListResponse['data']['items'][number]>`

---

### `reply`

**POST** `/api/v1/mail/mailboxes/{id}/messages/{mid}/reply`

Reply to a message

```typescript
client.api.mail.messages.reply(id: string, mid: string, data: ApiMailMessagesReplyRequest, options?: { idempotencyKey?: string }): Promise<ApiMailMessagesReplyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `data` | `ApiMailMessagesReplyRequest` | Yes | body |  |
| `idempotencyKey` | `string` | No | header | Required. 1 to 128 visible ASCII characters (no spaces), unique per message. Omitted: a fresh key is sent, the same on every retry. |

**Returns:** `ApiMailMessagesReplyResponse`

**CLI:** `hoody mail messages reply`

---

### `report`

**POST** `/api/v1/mail/mailboxes/{id}/messages/{mid}/report`

Report a message

```typescript
client.api.mail.messages.report(id: string, mid: string, data: ApiMailMessagesReportRequest): Promise<ApiMailMessagesReportResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `data` | `ApiMailMessagesReportRequest` | Yes | body |  |

**Returns:** `ApiMailMessagesReportResponse`

**CLI:** `hoody mail messages report`

---

### `restore`

**POST** `/api/v1/mail/mailboxes/{id}/messages/{mid}/restore`

Restore a message from Trash

```typescript
client.api.mail.messages.restore(id: string, mid: string): Promise<ApiMailMessagesRestoreResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |

**Returns:** `ApiMailMessagesRestoreResponse`

**CLI:** `hoody mail messages restore`

---

### `update`

**PATCH** `/api/v1/mail/mailboxes/{id}/messages/{mid}`

Mark, flag or move a message

```typescript
client.api.mail.messages.update(id: string, mid: string, data: ApiMailMessagesUpdateRequest): Promise<ApiMailMessagesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `data` | `ApiMailMessagesUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailMessagesUpdateResponse`

**CLI:** `hoody mail messages update`

---

### `updateMany`

**POST** `/api/v1/mail/messages/batch`

Change many messages

```typescript
client.api.mail.messages.updateMany(data: ApiMailMessagesUpdateManyRequest): Promise<ApiMailMessagesUpdateManyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailMessagesUpdateManyRequest` | Yes | body |  |

**Returns:** `ApiMailMessagesUpdateManyResponse`

**CLI:** `hoody mail messages batch update`

---

## `client.api.mail.messages.attachments` (1 method)

### `download`

**GET** `/api/v1/mail/mailboxes/{id}/messages/{mid}/attachments/{aid}`

Download an attachment

```typescript
client.api.mail.messages.attachments.download(id: string, mid: string, aid: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `mid` | `string` | Yes | path | Message ID. |
| `aid` | `string` | Yes | path | Attachment ID, from the message. |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody mail messages attachments download`

---

## `client.api.mail.optouts` (6 methods)

### `add`

**POST** `/api/v1/mail/mailboxes/{id}/optouts`

Stop sending to a recipient from this mailbox

```typescript
client.api.mail.optouts.add(id: string, data: ApiMailOptoutsAddRequest): Promise<ApiMailOptoutsAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailOptoutsAddRequest` | Yes | body |  |

**Returns:** `ApiMailOptoutsAddResponse`

**CLI:** `hoody mail optouts add`

---

### `check`

**POST** `/api/v1/mail/mailboxes/{id}/optouts/check`

Check whether a recipient opted out

```typescript
client.api.mail.optouts.check(id: string, data: ApiMailOptoutsCheckRequest): Promise<ApiMailOptoutsCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `ApiMailOptoutsCheckRequest` | Yes | body |  |

**Returns:** `ApiMailOptoutsCheckResponse`

**CLI:** `hoody mail optouts check`

---

### `list`

**GET** `/api/v1/mail/mailboxes/{id}/optouts`

List recipients who opted out of this mailbox

```typescript
client.api.mail.optouts.list(id: string, options?: { cursor?: string; limit?: number }): Promise<ApiMailOptoutsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 500. |

**Returns:** `ApiMailOptoutsListResponse`

**CLI:** `hoody mail optouts list`

---

### `listAll`

**GET** `/api/v1/mail/mailboxes/{id}/optouts`

List recipients who opted out of this mailbox (collect all pages)

```typescript
client.api.mail.optouts.listAll(id: string, options?: { cursor?: string; limit?: number }): Promise<ApiMailOptoutsListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 500. |

**Returns:** `ApiMailOptoutsListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/mailboxes/{id}/optouts`

List recipients who opted out of this mailbox (async iterator)

```typescript
client.api.mail.optouts.listIterator(id: string, options?: { cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailOptoutsListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 500. |

**Returns:** `AsyncIterableIterator<ApiMailOptoutsListResponse['data']['items'][number]>`

---

### `remove`

**DELETE** `/api/v1/mail/mailboxes/{id}/optouts/{oid}`

Remove an opt-out you added

```typescript
client.api.mail.optouts.remove(id: string, oid: string): Promise<ApiMailOptoutsRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `oid` | `string` | Yes | path | Opt-out ID. |

**Returns:** `ApiMailOptoutsRemoveResponse`

**CLI:** `hoody mail optouts remove`

---

## `client.api.mail.pgpKeys` (4 methods)

### `add`

**POST** `/api/v1/mail/pgp-keys`

Add a public PGP key to an address

```typescript
client.api.mail.pgpKeys.add(data: ApiMailPgpKeysAddRequest): Promise<ApiMailPgpKeysAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailPgpKeysAddRequest` | Yes | body |  |

**Returns:** `ApiMailPgpKeysAddResponse`

**CLI:** `hoody mail pgpkeys add`

---

### `list`

**GET** `/api/v1/mail/pgp-keys`

List public PGP keys of a mailbox

```typescript
client.api.mail.pgpKeys.list(options: { mailbox_id: string }): Promise<ApiMailPgpKeysListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | Yes | query | The mailbox whose keys to list. |

**Returns:** `ApiMailPgpKeysListResponse`

**CLI:** `hoody mail pgpkeys list`

---

### `remove`

**DELETE** `/api/v1/mail/pgp-keys/{id}`

Remove a public PGP key

```typescript
client.api.mail.pgpKeys.remove(id: string): Promise<ApiMailPgpKeysRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | PGP key ID. |

**Returns:** `ApiMailPgpKeysRemoveResponse`

**CLI:** `hoody mail pgpkeys remove`

---

### `update`

**PATCH** `/api/v1/mail/pgp-keys/{id}`

Publish or unpublish a key through WKD

```typescript
client.api.mail.pgpKeys.update(id: string, data: ApiMailPgpKeysUpdateRequest): Promise<ApiMailPgpKeysUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | PGP key ID. |
| `data` | `ApiMailPgpKeysUpdateRequest` | Yes | body |  |

**Returns:** `ApiMailPgpKeysUpdateResponse`

**CLI:** `hoody mail pgpkeys update`

---

## `client.api.mail.plans` (1 method)

### `list`

**GET** `/api/v1/mail/plans`

Email limits of each plan

```typescript
client.api.mail.plans.list(): Promise<ApiMailPlansListResponse>
```

**Returns:** `ApiMailPlansListResponse`

**CLI:** `hoody mail plans list`

---

## `client.api.mail.requests` (1 method)

### `get`

**GET** `/api/v1/mail/requests`

Look up the result of an earlier create by its Idempotency-Key

```typescript
client.api.mail.requests.get(options: { route: string; key: string }): Promise<ApiMailRequestsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `route` | `string` | Yes | query | Which create: the operationId of the create call, one of createMailbox, createMailAddress, addMailDomain, createMailHook, createMailExport, addMailForwardDestination, createMailForwardRule. |
| `key` | `string` | Yes | query | The Idempotency-Key the create was sent with. |

**Returns:** `ApiMailRequestsGetResponse`

**CLI:** `hoody mail requests get`

---

## `client.api.mail.senderRules` (5 methods)

### `add`

**POST** `/api/v1/mail/sender-rules`

Add a sender block or allow rule

```typescript
client.api.mail.senderRules.add(data: ApiMailSenderRulesAddRequest): Promise<ApiMailSenderRulesAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailSenderRulesAddRequest` | Yes | body |  |

**Returns:** `ApiMailSenderRulesAddResponse`

**CLI:** `hoody mail senderrules add`

---

### `list`

**GET** `/api/v1/mail/sender-rules`

List sender block and allow rules

```typescript
client.api.mail.senderRules.list(options?: { mailbox_id?: string; list?: "block" | "allow"; cursor?: string; limit?: number }): Promise<ApiMailSenderRulesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Rules of this mailbox; left out, only account-wide rules (base host and non-realm-limited tokens only). |
| `list` | `"block" \| "allow"` | No | query | Only block or only allow rules. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 500. |

**Returns:** `ApiMailSenderRulesListResponse`

**CLI:** `hoody mail senderrules list`

---

### `listAll`

**GET** `/api/v1/mail/sender-rules`

List sender block and allow rules (collect all pages)

```typescript
client.api.mail.senderRules.listAll(options?: { mailbox_id?: string; list?: "block" | "allow"; cursor?: string; limit?: number }): Promise<ApiMailSenderRulesListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Rules of this mailbox; left out, only account-wide rules (base host and non-realm-limited tokens only). |
| `list` | `"block" \| "allow"` | No | query | Only block or only allow rules. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 500. |

**Returns:** `ApiMailSenderRulesListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/sender-rules`

List sender block and allow rules (async iterator)

```typescript
client.api.mail.senderRules.listIterator(options?: { mailbox_id?: string; list?: "block" | "allow"; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailSenderRulesListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Rules of this mailbox; left out, only account-wide rules (base host and non-realm-limited tokens only). |
| `list` | `"block" \| "allow"` | No | query | Only block or only allow rules. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 500. |

**Returns:** `AsyncIterableIterator<ApiMailSenderRulesListResponse['data']['items'][number]>`

---

### `remove`

**DELETE** `/api/v1/mail/sender-rules/{id}`

Remove a sender rule

```typescript
client.api.mail.senderRules.remove(id: string, data?: ApiMailSenderRulesRemoveRequest): Promise<ApiMailSenderRulesRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Sender rule ID. |
| `data` | `ApiMailSenderRulesRemoveRequest` | No | body |  |

**Returns:** `ApiMailSenderRulesRemoveResponse`

**CLI:** `hoody mail senderrules remove`

---

## `client.api.mail.sends` (6 methods)

### `cancel`

**POST** `/api/v1/mail/sends/{id}/cancel`

Cancel a queued or deferred send

```typescript
client.api.mail.sends.cancel(id: string): Promise<ApiMailSendsCancelResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Send ID. |

**Returns:** `ApiMailSendsCancelResponse`

**CLI:** `hoody mail sends cancel`

---

### `get`

**GET** `/api/v1/mail/sends/{id}`

Read a send and each recipient’s delivery status

```typescript
client.api.mail.sends.get(id: string): Promise<ApiMailSendsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Send ID. |

**Returns:** `ApiMailSendsGetResponse`

**CLI:** `hoody mail sends get`

---

### `getByKey`

**GET** `/api/v1/mail/mailboxes/{id}/sends/by-key`

Find a send by its Idempotency-Key

```typescript
client.api.mail.sends.getByKey(id: string, options: { key: string }): Promise<ApiMailSendsGetByKeyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `key` | `string` | Yes | query | The Idempotency-Key the send was made with. |

**Returns:** `ApiMailSendsGetByKeyResponse`

**CLI:** `hoody mail sends keys get`

---

### `list`

**GET** `/api/v1/mail/sends`

List sent messages and their delivery state

```typescript
client.api.mail.sends.list(options?: { mailbox_id?: string; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; cursor?: string; limit?: number }): Promise<ApiMailSendsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only sends of this mailbox. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Only sends in this delivery state. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailSendsListResponse`

**CLI:** `hoody mail sends list`

---

### `listAll`

**GET** `/api/v1/mail/sends`

List sent messages and their delivery state (collect all pages)

```typescript
client.api.mail.sends.listAll(options?: { mailbox_id?: string; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; cursor?: string; limit?: number }): Promise<ApiMailSendsListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only sends of this mailbox. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Only sends in this delivery state. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailSendsListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/sends`

List sent messages and their delivery state (async iterator)

```typescript
client.api.mail.sends.listIterator(options?: { mailbox_id?: string; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailSendsListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only sends of this mailbox. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Only sends in this delivery state. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `AsyncIterableIterator<ApiMailSendsListResponse['data']['items'][number]>`

---

## `client.api.mail.subdomain` (3 methods)

### `check`

**GET** `/api/v1/mail/account/subdomain/check`

Check whether a subdomain is available

```typescript
client.api.mail.subdomain.check(options: { label: string; platform_domain_id?: string }): Promise<ApiMailSubdomainCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `label` | `string` | Yes | query | The subdomain label to check. |
| `platform_domain_id` | `string` | No | query | Platform domain to check it under. |

**Returns:** `ApiMailSubdomainCheckResponse`

**CLI:** `hoody mail subdomain check`

---

### `delete`

**DELETE** `/api/v1/mail/account/subdomain`

Delete the account subdomain

```typescript
client.api.mail.subdomain.delete(options?: { with_mailboxes?: boolean; mailbox_ids?: string; address_ids?: string }): Promise<ApiMailSubdomainDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `with_mailboxes` | `boolean` | No | query | Also retire the mailboxes whose main address is on this name. Send their ids as mailbox_ids. |
| `mailbox_ids` | `string` | No | query | With with_mailboxes: the ids of the mailboxes you confirmed, comma separated (at most 400, which fits in a URL; with more mailboxes on the name, move or delete some first). Required whenever mailboxes use the name: a missing or empty list counts as none confirmed. The request is refused (409 MAIL_DOMAIN_IN_USE, with the current list in data.mailbox_ids) when the mailboxes that would go are not exactly these. |
| `address_ids` | `string` | No | query | The other addresses on the subdomain you were shown (aliases and throwaways; they are retired with it), comma separated (at most 400); empty = none. When sent, the request is refused (409 MAIL_DOMAIN_IN_USE, with the current list in data.address_ids) unless the addresses that would go are exactly these. |

**Returns:** `ApiMailSubdomainDeleteResponse`

**CLI:** `hoody mail subdomain delete`

---

### `set`

**PUT** `/api/v1/mail/account/subdomain`

Claim or rename the account subdomain

```typescript
client.api.mail.subdomain.set(data: ApiMailSubdomainSetRequest, options?: { with_mailboxes?: boolean; mailbox_ids?: string; address_ids?: string }): Promise<ApiMailSubdomainSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiMailSubdomainSetRequest` | Yes | body |  |
| `with_mailboxes` | `boolean` | No | query | Also retire the mailboxes whose main address is on this name. Send their ids as mailbox_ids. |
| `mailbox_ids` | `string` | No | query | With with_mailboxes: the ids of the mailboxes you confirmed, comma separated (at most 400, which fits in a URL; with more mailboxes on the name, move or delete some first). Required whenever mailboxes use the name: a missing or empty list counts as none confirmed. The request is refused (409 MAIL_DOMAIN_IN_USE, with the current list in data.mailbox_ids) when the mailboxes that would go are not exactly these. |
| `address_ids` | `string` | No | query | The other addresses on the subdomain you were shown (aliases and throwaways; they are retired with it), comma separated (at most 400); empty = none. When sent, the request is refused (409 MAIL_DOMAIN_IN_USE, with the current list in data.address_ids) unless the addresses that would go are exactly these. |

**Returns:** `ApiMailSubdomainSetResponse`

**CLI:** `hoody mail subdomain set`

---

## `client.api.mail.tags` (3 methods)

### `list`

**GET** `/api/v1/mail/tags`

List the plus-addressing tags of a mailbox

```typescript
client.api.mail.tags.list(options: { mailbox_id: string; cursor?: string; limit?: number }): Promise<ApiMailTagsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | Yes | query | The mailbox whose tags to list. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Tags per page. |

**Returns:** `ApiMailTagsListResponse`

**CLI:** `hoody mail tags list`

---

### `listAll`

**GET** `/api/v1/mail/tags`

List the plus-addressing tags of a mailbox (collect all pages)

```typescript
client.api.mail.tags.listAll(options: { mailbox_id: string; cursor?: string; limit?: number }): Promise<ApiMailTagsListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | Yes | query | The mailbox whose tags to list. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Tags per page. |

**Returns:** `ApiMailTagsListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/tags`

List the plus-addressing tags of a mailbox (async iterator)

```typescript
client.api.mail.tags.listIterator(options: { mailbox_id: string; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailTagsListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | Yes | query | The mailbox whose tags to list. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Tags per page. |

**Returns:** `AsyncIterableIterator<ApiMailTagsListResponse['data']['items'][number]>`

---

## `client.api.mail.threads` (6 methods)

### `get`

**GET** `/api/v1/mail/mailboxes/{id}/threads/{tid}`

Read a conversation

```typescript
client.api.mail.threads.get(id: string, tid: string, options?: { cursor?: string }): Promise<ApiMailThreadsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `tid` | `string` | Yes | path | Thread ID. |
| `cursor` | `string` | No | query | The `next_cursor` of the previous answer, to read the messages after it. |

**Returns:** `ApiMailThreadsGetResponse`

**CLI:** `hoody mail threads get`

---

### `getAll`

**GET** `/api/v1/mail/mailboxes/{id}/threads/{tid}`

Read a conversation (collect all pages)

```typescript
client.api.mail.threads.getAll(id: string, tid: string, options?: { cursor?: string }): Promise<ApiMailThreadsGetResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `tid` | `string` | Yes | path | Thread ID. |
| `cursor` | `string` | No | query | The `next_cursor` of the previous answer, to read the messages after it. |

**Returns:** `ApiMailThreadsGetResponse['data']['items'][number][]`

---

### `getIterator`

**GET** `/api/v1/mail/mailboxes/{id}/threads/{tid}`

Read a conversation (async iterator)

```typescript
client.api.mail.threads.getIterator(id: string, tid: string, options?: { cursor?: string }): AsyncIterableIterator<ApiMailThreadsGetResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `tid` | `string` | Yes | path | Thread ID. |
| `cursor` | `string` | No | query | The `next_cursor` of the previous answer, to read the messages after it. |

**Returns:** `AsyncIterableIterator<ApiMailThreadsGetResponse['data']['items'][number]>`

---

### `list`

**GET** `/api/v1/mail/threads`

List conversations

```typescript
client.api.mail.threads.list(options?: { mailbox_id?: string; folder?: "inbox" | "archive" | "held" | "spam" | "sent" | "trash"; q?: string; from?: string; tag?: string; unread?: boolean; has_attachments?: boolean; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; status?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; since?: number; before?: number; cursor?: string; limit?: number }): Promise<ApiMailThreadsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only this mailbox; left out, the list spans the mailboxes you can read. |
| `folder` | `"inbox" \| "archive" \| "held" \| "spam" \| "sent" \| "trash"` | No | query | Only this folder. |
| `q` | `string` | No | query | Search text. |
| `from` | `string` | No | query | Only mail whose sender contains this text (any case): it is matched against the sender's address, display name and domain. |
| `tag` | `string` | No | query | Only mail sent to this +tag of a plus address. |
| `unread` | `boolean` | No | query | true: only unread mail; false: only read mail. |
| `has_attachments` | `boolean` | No | query | true: only mail with attachments; false: only mail without. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Delivery state of your own sends, as on listMailSends. |
| `status` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Older name of state, still accepted; state wins when both are sent. |
| `since` | `number` | No | query | Only mail at or after this time, Unix seconds. |
| `before` | `number` | No | query | Only mail before this time, Unix seconds. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailThreadsListResponse`

**CLI:** `hoody mail threads list`

---

### `listAll`

**GET** `/api/v1/mail/threads`

List conversations (collect all pages)

```typescript
client.api.mail.threads.listAll(options?: { mailbox_id?: string; folder?: "inbox" | "archive" | "held" | "spam" | "sent" | "trash"; q?: string; from?: string; tag?: string; unread?: boolean; has_attachments?: boolean; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; status?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; since?: number; before?: number; cursor?: string; limit?: number }): Promise<ApiMailThreadsListResponse['data']['items'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only this mailbox; left out, the list spans the mailboxes you can read. |
| `folder` | `"inbox" \| "archive" \| "held" \| "spam" \| "sent" \| "trash"` | No | query | Only this folder. |
| `q` | `string` | No | query | Search text. |
| `from` | `string` | No | query | Only mail whose sender contains this text (any case): it is matched against the sender's address, display name and domain. |
| `tag` | `string` | No | query | Only mail sent to this +tag of a plus address. |
| `unread` | `boolean` | No | query | true: only unread mail; false: only read mail. |
| `has_attachments` | `boolean` | No | query | true: only mail with attachments; false: only mail without. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Delivery state of your own sends, as on listMailSends. |
| `status` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Older name of state, still accepted; state wins when both are sent. |
| `since` | `number` | No | query | Only mail at or after this time, Unix seconds. |
| `before` | `number` | No | query | Only mail before this time, Unix seconds. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `ApiMailThreadsListResponse['data']['items'][number][]`

---

### `listIterator`

**GET** `/api/v1/mail/threads`

List conversations (async iterator)

```typescript
client.api.mail.threads.listIterator(options?: { mailbox_id?: string; folder?: "inbox" | "archive" | "held" | "spam" | "sent" | "trash"; q?: string; from?: string; tag?: string; unread?: boolean; has_attachments?: boolean; state?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; status?: "submitting" | "held" | "queued" | "deferred" | "sent" | "partially_failed" | "bounced" | "blocked" | "failed" | "canceled"; since?: number; before?: number; cursor?: string; limit?: number }): AsyncIterableIterator<ApiMailThreadsListResponse['data']['items'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `mailbox_id` | `string` | No | query | Only this mailbox; left out, the list spans the mailboxes you can read. |
| `folder` | `"inbox" \| "archive" \| "held" \| "spam" \| "sent" \| "trash"` | No | query | Only this folder. |
| `q` | `string` | No | query | Search text. |
| `from` | `string` | No | query | Only mail whose sender contains this text (any case): it is matched against the sender's address, display name and domain. |
| `tag` | `string` | No | query | Only mail sent to this +tag of a plus address. |
| `unread` | `boolean` | No | query | true: only unread mail; false: only read mail. |
| `has_attachments` | `boolean` | No | query | true: only mail with attachments; false: only mail without. |
| `state` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Delivery state of your own sends, as on listMailSends. |
| `status` | `"submitting" \| "held" \| "queued" \| "deferred" \| "sent" \| "partially_failed" \| "bounced" \| "blocked" \| "failed" \| "canceled"` | No | query | Older name of state, still accepted; state wins when both are sent. |
| `since` | `number` | No | query | Only mail at or after this time, Unix seconds. |
| `before` | `number` | No | query | Only mail before this time, Unix seconds. |
| `cursor` | `string` | No | query | The next_cursor of the previous page. |
| `limit` | `number` | No | query | Items per page, 1 to 100. |

**Returns:** `AsyncIterableIterator<ApiMailThreadsListResponse['data']['items'][number]>`

---

## `client.api.mail.trash` (1 method)

### `clear`

**POST** `/api/v1/mail/mailboxes/{id}/trash/empty`

Empty Trash

```typescript
client.api.mail.trash.clear(id: string): Promise<ApiMailTrashClearResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailTrashClearResponse`

**CLI:** `hoody mail trash clear`

---

## `client.api.mail.uploads` (3 methods)

### `create`

**POST** `/api/v1/mail/mailboxes/{id}/attachments`

Stage an attachment for sending

```typescript
client.api.mail.uploads.create(id: string, data: Blob | ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string, options: { filename: string; content_type?: string; contentType?: 'application/octet-stream' }): Promise<ApiMailUploadsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `data` | `Blob \| ArrayBuffer \| Uint8Array \| ReadableStream&lt;Uint8Array&gt; \| string` | Yes | body |  |
| `filename` | `string` | Yes | query | The attachment's file name, as recipients will see it (at most 255 characters; recipients see at most the first 200). |
| `content_type` | `string` | No | query | The attachment's media type, e.g. `application/pdf` (at most 127 characters; one of 100 characters or more is sent as `application/octet-stream`). Default `application/octet-stream`. |
| `contentType` | `'application/octet-stream'` | No | header | Sent as the `Content-Type` request header: the media type of the request body. Not a query parameter. |

**Returns:** `ApiMailUploadsCreateResponse`

**CLI:** `hoody mail uploads create`

---

### `delete`

**DELETE** `/api/v1/mail/mailboxes/{id}/attachments/{upload_id}`

Remove a staged attachment

```typescript
client.api.mail.uploads.delete(id: string, upload_id: string): Promise<ApiMailUploadsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |
| `upload_id` | `string` | Yes | path | Upload ID, from stageMailAttachment. |

**Returns:** `ApiMailUploadsDeleteResponse`

**CLI:** `hoody mail uploads delete`

---

### `list`

**GET** `/api/v1/mail/mailboxes/{id}/attachments`

List the attachments staged on a mailbox

```typescript
client.api.mail.uploads.list(id: string): Promise<ApiMailUploadsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Mailbox ID. |

**Returns:** `ApiMailUploadsListResponse`

**CLI:** `hoody mail uploads list`

---

## `client.api.meta` (1 method)

### `getPublicKey`

**GET** `/api/v1/meta/public-key`

Get Hoody API Signing Public Key

```typescript
client.api.meta.getPublicKey(): Promise<ApiMetaGetPublicKeyResponse>
```

**Returns:** `ApiMetaGetPublicKeyResponse`

**CLI:** `hoody meta publickey get`

---

## `client.api.network` (5 methods)

### `delete`

**DELETE** `/api/v1/computers/{id}/network`

Remove computer network configuration

```typescript
client.api.network.delete(id: string): Promise<ApiNetworkDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to remove network configuration from |

**Returns:** `ApiNetworkDeleteResponse`

**CLI:** `hoody network delete`

---

### `get`

**GET** `/api/v1/computers/{id}/network`

Get computer network configuration

```typescript
client.api.network.get(id: string): Promise<ApiNetworkGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to retrieve network configuration for |

**Returns:** `ApiNetworkGetResponse`

**CLI:** `hoody network get`

---

### `start`

**POST** `/api/v1/computers/{id}/network/start`

Start computer network proxy/blocking

```typescript
client.api.network.start(id: string): Promise<ApiNetworkStartResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to start network for |

**Returns:** `ApiNetworkStartResponse`

**CLI:** `hoody network start`

---

### `stop`

**POST** `/api/v1/computers/{id}/network/stop`

Stop computer network proxy/blocking

```typescript
client.api.network.stop(id: string): Promise<ApiNetworkStopResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to stop network for |

**Returns:** `ApiNetworkStopResponse`

**CLI:** `hoody network stop`

---

### `update`

**PUT** `/api/v1/computers/{id}/network`

Update computer network configuration

```typescript
client.api.network.update(id: string, data: ApiNetworkUpdateRequest): Promise<ApiNetworkUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to configure network for |
| `data` | `ApiNetworkUpdateRequest` | Yes | body |  |

**Returns:** `ApiNetworkUpdateResponse`

**CLI:** `hoody network update`

---

## `client.api.pools` (7 methods)

### `create`

**POST** `/api/v1/pools`

Create pool

```typescript
client.api.pools.create(data: ApiPoolsCreateRequest): Promise<ApiPoolsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiPoolsCreateRequest` | Yes | body |  |

**Returns:** `ApiPoolsCreateResponse`

**CLI:** `hoody pools create`

---

### `delete`

**DELETE** `/api/v1/pools/{id}`

Delete pool

```typescript
client.api.pools.delete(id: string): Promise<ApiPoolsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiPoolsDeleteResponse`

**CLI:** `hoody pools delete`

---

### `get`

**GET** `/api/v1/pools/{id}`

Get pool details

```typescript
client.api.pools.get(id: string): Promise<ApiPoolsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiPoolsGetResponse`

**CLI:** `hoody pools get`

---

### `list`

**GET** `/api/v1/pools`

List user pools

```typescript
client.api.pools.list(): Promise<ApiPoolsListResponse>
```

**Returns:** `ApiPoolsListResponse`

**CLI:** `hoody pools list`

---

### `listAll`

**GET** `/api/v1/pools`

List user pools (collect all pages)

```typescript
client.api.pools.listAll(): Promise<NonNullable<ApiPoolsListResponse['data']>[number][]>
```

**Returns:** `NonNullable<ApiPoolsListResponse['data']>[number][]`

---

### `listIterator`

**GET** `/api/v1/pools`

List user pools (async iterator)

```typescript
client.api.pools.listIterator(): AsyncIterableIterator<NonNullable<ApiPoolsListResponse['data']>[number]>
```

**Returns:** `AsyncIterableIterator<NonNullable<ApiPoolsListResponse['data']>[number]>`

---

### `update`

**PUT** `/api/v1/pools/{id}`

Update pool

```typescript
client.api.pools.update(id: string, data: ApiPoolsUpdateRequest): Promise<ApiPoolsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiPoolsUpdateRequest` | Yes | body |  |

**Returns:** `ApiPoolsUpdateResponse`

**CLI:** `hoody pools update`

---

## `client.api.pools.invitations` (3 methods)

### `accept`

**POST** `/api/v1/pools/{id}/accept`

Accept invitation

```typescript
client.api.pools.invitations.accept(id: string): Promise<ApiPoolsInvitationsAcceptResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiPoolsInvitationsAcceptResponse`

**CLI:** `hoody pools invitations accept`

---

### `list`

**GET** `/api/v1/pools/invitations/pending`

List pending invitations

```typescript
client.api.pools.invitations.list(): Promise<ApiPoolsInvitationsListResponse>
```

**Returns:** `ApiPoolsInvitationsListResponse`

**CLI:** `hoody pools invitations list`

---

### `reject`

**POST** `/api/v1/pools/{id}/reject`

Reject invitation

```typescript
client.api.pools.invitations.reject(id: string): Promise<ApiPoolsInvitationsRejectResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiPoolsInvitationsRejectResponse`

**CLI:** `hoody pools invitations reject`

---

## `client.api.pools.members` (3 methods)

### `invite`

**POST** `/api/v1/pools/{id}/members`

Invite member

```typescript
client.api.pools.members.invite(id: string, data: ApiPoolsMembersInviteRequest): Promise<ApiPoolsMembersInviteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiPoolsMembersInviteRequest` | Yes | body |  |

**Returns:** `ApiPoolsMembersInviteResponse`

**CLI:** `hoody pools members invite`

---

### `remove`

**DELETE** `/api/v1/pools/{id}/members/{userId}`

Remove member

```typescript
client.api.pools.members.remove(id: string, userId: string): Promise<ApiPoolsMembersRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `userId` | `string` | Yes | path |  |

**Returns:** `ApiPoolsMembersRemoveResponse`

**CLI:** `hoody pools members remove`

---

### `setRole`

**PUT** `/api/v1/pools/{id}/members/{userId}`

Update member role

```typescript
client.api.pools.members.setRole(id: string, userId: string, data: ApiPoolsMembersSetRoleRequest): Promise<ApiPoolsMembersSetRoleResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `userId` | `string` | Yes | path |  |
| `data` | `ApiPoolsMembersSetRoleRequest` | Yes | body |  |

**Returns:** `ApiPoolsMembersSetRoleResponse`

**CLI:** `hoody pools members role set`

---

## `client.api.projects` (8 methods)

### `create`

**POST** `/api/v1/projects/`

Create a new project

```typescript
client.api.projects.create(data: ApiProjectsCreateRequest): Promise<ApiProjectsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiProjectsCreateRequest` | Yes | body |  |

**Returns:** `ApiProjectsCreateResponse`

**CLI:** `hoody projects create`

---

### `delete`

**DELETE** `/api/v1/projects/{id}`

Delete project

```typescript
client.api.projects.delete(id: string, options?: { include_deleted_items?: boolean; delete_computers?: boolean }): Promise<ApiProjectsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID to delete |
| `include_deleted_items` | `boolean` | No | query | Include a short list of the deleted computer IDs and names in the response. It lists only the computers you can read (an access token needs computers.read); the counts in `deleted` cover every computer deleted. |
| `delete_computers` | `boolean` | No | query | Also delete every computer in the project. Without it, a project that still holds computers is refused with 422 PROJECT_HAS_COMPUTERS and nothing is changed. An access token needs computers.delete as well as projects.delete for this, else 403. |

**Returns:** `ApiProjectsDeleteResponse`

**CLI:** `hoody projects delete`

---

### `get`

**GET** `/api/v1/projects/{id}`

Get project by ID

```typescript
client.api.projects.get(id: string, options?: { include_permissions?: boolean }): Promise<ApiProjectsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `include_permissions` | `boolean` | No | query | Include project permissions with user details in response. An auth token needs a projects.members capability (invite, remove or change_roles) to request it, as for the member list endpoint; a token limited to realms gets 403 whatever its capabilities |

**Returns:** `ApiProjectsGetResponse`

**CLI:** `hoody projects get`

---

### `getStats`

**GET** `/api/v1/projects/{id}/stats`

Get statistics for all computers in a project

```typescript
client.api.projects.getStats(id: string): Promise<ApiProjectsGetStatsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the project |

**Returns:** `ApiProjectsGetStatsResponse`

**CLI:** `hoody projects stats`

---

### `list`

**GET** `/api/v1/projects/`

List all projects

```typescript
client.api.projects.list(options?: { page?: number; limit?: number; sort_by?: "id" | "alias" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; realm_id?: string }): Promise<ApiProjectsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (1-based) |
| `limit` | `number` | No | query | Items per page (max 100) |
| `sort_by` | `"id" \| "alias" \| "created_at" \| "updated_at"` | No | query | Field to sort by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction |
| `realm_id` | `string` | No | query | Filter by realm ID. Only returns projects that belong to this realm. Alternative to using realm subdomain in URL. |

**Returns:** `ApiProjectsListResponse`

**CLI:** `hoody projects list`

---

### `listAll`

**GET** `/api/v1/projects/`

List all projects (collect all pages)

```typescript
client.api.projects.listAll(options?: { page?: number; limit?: number; sort_by?: "id" | "alias" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; realm_id?: string }): Promise<NonNullable<ApiProjectsListResponse['data']['projects']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (1-based) |
| `limit` | `number` | No | query | Items per page (max 100) |
| `sort_by` | `"id" \| "alias" \| "created_at" \| "updated_at"` | No | query | Field to sort by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction |
| `realm_id` | `string` | No | query | Filter by realm ID. Only returns projects that belong to this realm. Alternative to using realm subdomain in URL. |

**Returns:** `NonNullable<ApiProjectsListResponse['data']['projects']>[number][]`

---

### `listIterator`

**GET** `/api/v1/projects/`

List all projects (async iterator)

```typescript
client.api.projects.listIterator(options?: { page?: number; limit?: number; sort_by?: "id" | "alias" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; realm_id?: string }): AsyncIterableIterator<NonNullable<ApiProjectsListResponse['data']['projects']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number (1-based) |
| `limit` | `number` | No | query | Items per page (max 100) |
| `sort_by` | `"id" \| "alias" \| "created_at" \| "updated_at"` | No | query | Field to sort by |
| `sort_order` | `"asc" \| "desc"` | No | query | Sort direction |
| `realm_id` | `string` | No | query | Filter by realm ID. Only returns projects that belong to this realm. Alternative to using realm subdomain in URL. |

**Returns:** `AsyncIterableIterator<NonNullable<ApiProjectsListResponse['data']['projects']>[number]>`

---

### `update`

**PUT** `/api/v1/projects/{id}`

Update project

```typescript
client.api.projects.update(id: string, data: ApiProjectsUpdateRequest): Promise<ApiProjectsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID to update |
| `data` | `ApiProjectsUpdateRequest` | Yes | body |  |

**Returns:** `ApiProjectsUpdateResponse`

**CLI:** `hoody projects update`

---

## `client.api.projects.permissions` (6 methods)

### `add`

**POST** `/api/v1/projects/{id}/permissions`

Grant project access

```typescript
client.api.projects.permissions.add(id: string, data: ApiProjectsPermissionsAddRequest): Promise<ApiProjectsPermissionsAddResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `data` | `ApiProjectsPermissionsAddRequest` | Yes | body |  |

**Returns:** `ApiProjectsPermissionsAddResponse`

**CLI:** `hoody projects permissions add`

---

### `list`

**GET** `/api/v1/projects/{id}/permissions`

List project permissions

```typescript
client.api.projects.permissions.list(id: string, options?: { page?: number; limit?: number; sort_by?: "id" | "user_id" | "permission_level" | "created_at" | "updated_at"; sort_order?: "asc" | "desc" }): Promise<ApiProjectsPermissionsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `page` | `number` | No | query | Page number (1-based). Default: 1. |
| `limit` | `number` | No | query | Items per page, from 1 to 100. Default: 10. |
| `sort_by` | `"id" \| "user_id" \| "permission_level" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `ApiProjectsPermissionsListResponse`

**CLI:** `hoody projects permissions list`

---

### `listAll`

**GET** `/api/v1/projects/{id}/permissions`

List project permissions (collect all pages)

```typescript
client.api.projects.permissions.listAll(id: string, options?: { page?: number; limit?: number; sort_by?: "id" | "user_id" | "permission_level" | "created_at" | "updated_at"; sort_order?: "asc" | "desc" }): Promise<NonNullable<NonNullable<ApiProjectsPermissionsListResponse['data']>['permissions']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `page` | `number` | No | query | Page number (1-based). Default: 1. |
| `limit` | `number` | No | query | Items per page, from 1 to 100. Default: 10. |
| `sort_by` | `"id" \| "user_id" \| "permission_level" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `NonNullable<NonNullable<ApiProjectsPermissionsListResponse['data']>['permissions']>[number][]`

---

### `listIterator`

**GET** `/api/v1/projects/{id}/permissions`

List project permissions (async iterator)

```typescript
client.api.projects.permissions.listIterator(id: string, options?: { page?: number; limit?: number; sort_by?: "id" | "user_id" | "permission_level" | "created_at" | "updated_at"; sort_order?: "asc" | "desc" }): AsyncIterableIterator<NonNullable<NonNullable<ApiProjectsPermissionsListResponse['data']>['permissions']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `page` | `number` | No | query | Page number (1-based). Default: 1. |
| `limit` | `number` | No | query | Items per page, from 1 to 100. Default: 10. |
| `sort_by` | `"id" \| "user_id" \| "permission_level" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiProjectsPermissionsListResponse['data']>['permissions']>[number]>`

---

### `remove`

**DELETE** `/api/v1/projects/{id}/permissions/{permissionId}`

Revoke project access

```typescript
client.api.projects.permissions.remove(id: string, permissionId: string): Promise<ApiProjectsPermissionsRemoveResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `permissionId` | `string` | Yes | path | Permission ID to remove |

**Returns:** `ApiProjectsPermissionsRemoveResponse`

**CLI:** `hoody projects permissions remove`

---

### `update`

**PUT** `/api/v1/projects/{id}/permissions/{permissionId}`

Update project permission

```typescript
client.api.projects.permissions.update(id: string, permissionId: string, data: ApiProjectsPermissionsUpdateRequest): Promise<ApiProjectsPermissionsUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `permissionId` | `string` | Yes | path | Permission ID to update |
| `data` | `ApiProjectsPermissionsUpdateRequest` | Yes | body |  |

**Returns:** `ApiProjectsPermissionsUpdateResponse`

**CLI:** `hoody projects permissions update`

---

## `client.api.projects.proxy` (16 methods)

### `changePermissions`

**PATCH** `/api/v1/projects/{id}/proxy/permissions/groups`

Change several project groups in one write

```typescript
client.api.projects.proxy.changePermissions(id: string, data: ApiProjectsProxyChangePermissionsRequest, options: { ifMatch: string }): Promise<ApiProjectsProxyChangePermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `data` | `ApiProjectsProxyChangePermissionsRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxyChangePermissionsResponse`

---

### `clearGroupPermissions`

**DELETE** `/api/v1/projects/{id}/proxy/permissions/permissions/{groupName}`

Remove all program permissions for a project group

```typescript
client.api.projects.proxy.clearGroupPermissions(id: string, groupName: string, options: { ifMatch: string }): Promise<ApiProjectsProxyClearGroupPermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `groupName` | `string` | Yes | path | Group name |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxyClearGroupPermissionsResponse`

**CLI:** `hoody projects proxy groups permissions clear`

---

### `deleteGroup`

**DELETE** `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}`

Remove project authentication group

```typescript
client.api.projects.proxy.deleteGroup(id: string, groupName: string, options: { ifMatch: string }): Promise<ApiProjectsProxyDeleteGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `groupName` | `string` | Yes | path | Group name to remove |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxyDeleteGroupResponse`

**CLI:** `hoody projects proxy groups delete`

---

### `deleteGroupPermission`

**DELETE** `/api/v1/projects/{id}/proxy/permissions/permissions/{groupName}/{program}`

Remove a single program permission for a project group

```typescript
client.api.projects.proxy.deleteGroupPermission(id: string, groupName: string, program: string, options: { ifMatch: string }): Promise<ApiProjectsProxyDeleteGroupPermissionResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `groupName` | `string` | Yes | path | Group name |
| `program` | `string` | Yes | path | Program name (e.g., http, ssh, files) |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxyDeleteGroupPermissionResponse`

**CLI:** `hoody projects proxy groups permissions delete`

---

### `deletePermissions`

**DELETE** `/api/v1/projects/{id}/proxy/permissions`

Delete project proxy permissions

```typescript
client.api.projects.proxy.deletePermissions(id: string, options: { ifMatch: string }): Promise<ApiProjectsProxyDeletePermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxyDeletePermissionsResponse`

**CLI:** `hoody projects proxy permissions delete`

---

### `disable`

**PATCH** `/api/v1/projects/{id}/proxy/permissions/state`

Update project proxy enable state

```typescript
client.api.projects.proxy.disable(id: string, data: Omit<ApiProjectsProxyDisableRequest, "enable_proxy"> | undefined, options: { ifMatch: string }): Promise<ApiProjectsProxyDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |
| `data` | `object` | No | body |  |

**Returns:** `ApiProjectsProxyDisableResponse`

**CLI:** `hoody projects proxy disable`

---

### `enable`

**PATCH** `/api/v1/projects/{id}/proxy/permissions/state`

Update project proxy enable state

```typescript
client.api.projects.proxy.enable(id: string, data: Omit<ApiProjectsProxyEnableRequest, "enable_proxy"> | undefined, options: { ifMatch: string }): Promise<ApiProjectsProxyEnableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |
| `data` | `object` | No | body |  |

**Returns:** `ApiProjectsProxyEnableResponse`

**CLI:** `hoody projects proxy enable`

---

### `getPermissions`

**GET** `/api/v1/projects/{id}/proxy/permissions`

Get project proxy permissions

```typescript
client.api.projects.proxy.getPermissions(id: string): Promise<ApiProjectsProxyGetPermissionsResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |

**Returns:** `ApiProjectsProxyGetPermissionsResponse & { etag?: string }`

**CLI:** `hoody projects proxy permissions get`

---

### `getUsage`

**GET** `/api/v1/projects/{id}/proxy-usage`

Get proxied-usage documents for every computer in a project

```typescript
client.api.projects.proxy.getUsage(id: string, options: { from: string; to: string }): Promise<ApiProjectsProxyGetUsageResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project id |
| `from` | `string` | Yes | query | First month, inclusive (YYYY-MM), from 2020-01. |
| `to` | `string` | Yes | query | Last month, inclusive (YYYY-MM), up to 2099-12 and not before `from`. At most 12 months. |

**Returns:** `ApiProjectsProxyGetUsageResponse`

**CLI:** `hoody projects proxy usage get`

---

### `setDefault`

**PATCH** `/api/v1/projects/{id}/proxy/permissions/default`

Update project default proxy permission policy

```typescript
client.api.projects.proxy.setDefault(id: string, data: ApiProjectsProxySetDefaultRequest, options: { ifMatch: string }): Promise<ApiProjectsProxySetDefaultResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Project ID |
| `data` | `ApiProjectsProxySetDefaultRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxySetDefaultResponse`

**CLI:** `hoody projects proxy default set`

---

### `setGroupPermission`

**PUT** `/api/v1/projects/{id}/proxy/permissions/permissions/{groupName}`

Set project group program permission

```typescript
client.api.projects.proxy.setGroupPermission(id: string, groupName: string, data: ApiProjectsProxySetGroupPermissionRequest, options: { ifMatch: string }): Promise<ApiProjectsProxySetGroupPermissionResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiProjectsProxySetGroupPermissionRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxySetGroupPermissionResponse`

**CLI:** `hoody projects proxy groups permissions set`

---

### `setIpGroup`

**PUT** `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/ip`

Set IP authentication group (project)

```typescript
client.api.projects.proxy.setIpGroup(id: string, groupName: string, data: ApiProjectsProxySetIpGroupRequest, options: { ifMatch: string }): Promise<ApiProjectsProxySetIpGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiProjectsProxySetIpGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxySetIpGroupResponse`

**CLI:** `hoody projects proxy groups ip set`

---

### `setJwtGroup`

**PUT** `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/jwt`

Set JWT authentication group (project)

```typescript
client.api.projects.proxy.setJwtGroup(id: string, groupName: string, data: ApiProjectsProxySetJwtGroupRequest, options: { ifMatch: string }): Promise<ApiProjectsProxySetJwtGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiProjectsProxySetJwtGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxySetJwtGroupResponse`

**CLI:** `hoody projects proxy groups jwt set`

---

### `setPasswordGroup`

**PUT** `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/password`

Set password authentication group (project)

```typescript
client.api.projects.proxy.setPasswordGroup(id: string, groupName: string, data: ApiProjectsProxySetPasswordGroupRequest, options: { ifMatch: string }): Promise<ApiProjectsProxySetPasswordGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiProjectsProxySetPasswordGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxySetPasswordGroupResponse`

**CLI:** `hoody projects proxy groups password set`

---

### `setPermissions`

**PUT** `/api/v1/projects/{id}/proxy/permissions`

Replace project proxy permissions JSON

```typescript
client.api.projects.proxy.setPermissions(id: string, data: ApiProjectsProxySetPermissionsRequest, options: { ifMatch: string }): Promise<ApiProjectsProxySetPermissionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiProjectsProxySetPermissionsRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxySetPermissionsResponse`

**CLI:** `hoody projects proxy permissions set`

---

### `setTokenGroup`

**PUT** `/api/v1/projects/{id}/proxy/permissions/groups/{groupName}/token`

Set token authentication group (project)

```typescript
client.api.projects.proxy.setTokenGroup(id: string, groupName: string, data: ApiProjectsProxySetTokenGroupRequest, options: { ifMatch: string }): Promise<ApiProjectsProxySetTokenGroupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `groupName` | `string` | Yes | path |  |
| `data` | `ApiProjectsProxySetTokenGroupRequest` | Yes | body |  |
| `ifMatch` | `string` | Yes | header | file:v&lt;N&gt; ETag precondition. Read the current file_version with GET first. |

**Returns:** `ApiProjectsProxySetTokenGroupResponse`

**CLI:** `hoody projects proxy groups token set`

---

## `client.api.proxy.aliases` (9 methods)

### `create`

**POST** `/api/v1/proxy/aliases`

Create a new proxy alias

```typescript
client.api.proxy.aliases.create(data: ApiProxyAliasesCreateRequest): Promise<ApiProxyAliasesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiProxyAliasesCreateRequest` | Yes | body |  |

**Returns:** `ApiProxyAliasesCreateResponse`

**CLI:** `hoody proxy aliases create`

---

### `delete`

**DELETE** `/api/v1/proxy/aliases/{id}`

Delete proxy alias

```typescript
client.api.proxy.aliases.delete(id: string): Promise<ApiProxyAliasesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Proxy alias ID to delete |

**Returns:** `ApiProxyAliasesDeleteResponse`

**CLI:** `hoody proxy aliases delete`

---

### `disable`

**PATCH** `/api/v1/proxy/aliases/{id}/state`

Enable or disable proxy alias

```typescript
client.api.proxy.aliases.disable(id: string, data?: Omit<ApiProxyAliasesDisableRequest, "enabled">): Promise<ApiProxyAliasesDisableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Proxy alias ID |
| `data` | `object` | No | body |  |

**Returns:** `ApiProxyAliasesDisableResponse`

**CLI:** `hoody proxy aliases disable`

---

### `enable`

**PATCH** `/api/v1/proxy/aliases/{id}/state`

Enable or disable proxy alias

```typescript
client.api.proxy.aliases.enable(id: string, data?: Omit<ApiProxyAliasesEnableRequest, "enabled">): Promise<ApiProxyAliasesEnableResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Proxy alias ID |
| `data` | `object` | No | body |  |

**Returns:** `ApiProxyAliasesEnableResponse`

**CLI:** `hoody proxy aliases enable`

---

### `get`

**GET** `/api/v1/proxy/aliases/{id}`

Get proxy alias by ID

```typescript
client.api.proxy.aliases.get(id: string): Promise<ApiProxyAliasesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Proxy alias ID |

**Returns:** `ApiProxyAliasesGetResponse`

**CLI:** `hoody proxy aliases get`

---

### `list`

**GET** `/api/v1/proxy/aliases`

List proxy aliases

```typescript
client.api.proxy.aliases.list(options?: { project_id?: string; computer_id?: string; realm_id?: string; enabled?: boolean; expired?: boolean }): Promise<ApiProxyAliasesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `project_id` | `string` | No | query | Filter by project ID |
| `computer_id` | `string` | No | query | Filter by computer ID |
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |
| `enabled` | `boolean` | No | query | Filter by enabled status |
| `expired` | `boolean` | No | query | Filter by expiration: true = only expired, false = only non-expired |

**Returns:** `ApiProxyAliasesListResponse`

**CLI:** `hoody proxy aliases list`

---

### `listAll`

**GET** `/api/v1/proxy/aliases`

List proxy aliases (collect all pages)

```typescript
client.api.proxy.aliases.listAll(options?: { project_id?: string; computer_id?: string; realm_id?: string; enabled?: boolean; expired?: boolean }): Promise<NonNullable<ApiProxyAliasesListResponse['data']['aliases']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `project_id` | `string` | No | query | Filter by project ID |
| `computer_id` | `string` | No | query | Filter by computer ID |
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |
| `enabled` | `boolean` | No | query | Filter by enabled status |
| `expired` | `boolean` | No | query | Filter by expiration: true = only expired, false = only non-expired |

**Returns:** `NonNullable<ApiProxyAliasesListResponse['data']['aliases']>[number][]`

---

### `listIterator`

**GET** `/api/v1/proxy/aliases`

List proxy aliases (async iterator)

```typescript
client.api.proxy.aliases.listIterator(options?: { project_id?: string; computer_id?: string; realm_id?: string; enabled?: boolean; expired?: boolean }): AsyncIterableIterator<NonNullable<ApiProxyAliasesListResponse['data']['aliases']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `project_id` | `string` | No | query | Filter by project ID |
| `computer_id` | `string` | No | query | Filter by computer ID |
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |
| `enabled` | `boolean` | No | query | Filter by enabled status |
| `expired` | `boolean` | No | query | Filter by expiration: true = only expired, false = only non-expired |

**Returns:** `AsyncIterableIterator<NonNullable<ApiProxyAliasesListResponse['data']['aliases']>[number]>`

---

### `update`

**PATCH** `/api/v1/proxy/aliases/{id}`

Update proxy alias

```typescript
client.api.proxy.aliases.update(id: string, data: ApiProxyAliasesUpdateRequest): Promise<ApiProxyAliasesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Proxy alias ID to update |
| `data` | `ApiProxyAliasesUpdateRequest` | Yes | body |  |

**Returns:** `ApiProxyAliasesUpdateResponse`

**CLI:** `hoody proxy aliases update`

---

## `client.api.proxy.aliases.customDomains` (2 methods)

### `check`

**POST** `/api/v1/proxy/aliases/{id}/custom-domains/check`

Check HTTPS of a custom domain again

```typescript
client.api.proxy.aliases.customDomains.check(id: string, data: ApiProxyAliasesCustomDomainsCheckRequest): Promise<ApiProxyAliasesCustomDomainsCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Proxy alias ID |
| `data` | `ApiProxyAliasesCustomDomainsCheckRequest` | Yes | body |  |

**Returns:** `ApiProxyAliasesCustomDomainsCheckResponse`

**CLI:** `hoody proxy aliases customdomains check`

---

### `list`

**GET** `/api/v1/proxy/aliases/{id}/custom-domains`

List the HTTPS state of an alias's custom domains

```typescript
client.api.proxy.aliases.customDomains.list(id: string): Promise<ApiProxyAliasesCustomDomainsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Proxy alias ID |

**Returns:** `ApiProxyAliasesCustomDomainsListResponse`

**CLI:** `hoody proxy aliases customdomains list`

---

## `client.api.realms` (1 method)

### `list`

**GET** `/api/v1/realms/`

List your realm IDs

```typescript
client.api.realms.list(options?: { include_usage?: boolean }): Promise<ApiRealmsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `include_usage` | `boolean` | No | query | Include resource counts per realm_id (projects, computers, servers, auth_tokens). Adds "usage" object to response data. |

**Returns:** `ApiRealmsListResponse`

**CLI:** `hoody realms list`

---

## `client.api.referrals` (2 methods)

### `get`

**GET** `/api/v1/referrals/me`

Show your referral program status

```typescript
client.api.referrals.get(): Promise<ApiReferralsGetResponse>
```

**Returns:** `ApiReferralsGetResponse`

**CLI:** `hoody referrals get`

---

### `join`

**POST** `/api/v1/referrals/me`

Join the referral program

```typescript
client.api.referrals.join(): Promise<ApiReferralsJoinResponse>
```

**Returns:** `ApiReferralsJoinResponse`

**CLI:** `hoody referrals join`

---

## `client.api.referrals.codes` (3 methods)

### `check`

**GET** `/api/v1/referrals/me/codes/check`

Check a custom referral code

```typescript
client.api.referrals.codes.check(options: { code: string }): Promise<ApiReferralsCodesCheckResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `code` | `string` | Yes | query | The custom code to check: 4 to 20 lowercase letters or digits, single hyphens between them. |

**Returns:** `ApiReferralsCodesCheckResponse`

**CLI:** `hoody referrals codes check`

---

### `create`

**POST** `/api/v1/referrals/me/codes`

Create a custom referral code

```typescript
client.api.referrals.codes.create(data: ApiReferralsCodesCreateRequest): Promise<ApiReferralsCodesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiReferralsCodesCreateRequest` | Yes | body |  |

**Returns:** `ApiReferralsCodesCreateResponse`

**CLI:** `hoody referrals codes create`

---

### `release`

**DELETE** `/api/v1/referrals/me/codes/{code}`

Release a custom referral code

```typescript
client.api.referrals.codes.release(code: string): Promise<ApiReferralsCodesReleaseResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `code` | `string` | Yes | path | Referral code: 4 to 20 letters or digits, single hyphens between them (any letter case). |

**Returns:** `ApiReferralsCodesReleaseResponse`

**CLI:** `hoody referrals codes release`

---

## `client.api.servers` (27 methods)

### `disableAutoRenew`

**PUT** `/api/v1/rentals/{id}/auto-renew`

Set auto-renew for a dedicated server rental

```typescript
client.api.servers.disableAutoRenew(id: string, data?: Omit<ApiServersDisableAutoRenewRequest, "auto_renew">): Promise<ApiServersDisableAutoRenewResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `object` | No | body |  |

**Returns:** `ApiServersDisableAutoRenewResponse`

**CLI:** `hoody servers autorenew disable`

---

### `enableAutoRenew`

**PUT** `/api/v1/rentals/{id}/auto-renew`

Set auto-renew for a dedicated server rental

```typescript
client.api.servers.enableAutoRenew(id: string, data?: Omit<ApiServersEnableAutoRenewRequest, "auto_renew">): Promise<ApiServersEnableAutoRenewResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `object` | No | body |  |

**Returns:** `ApiServersEnableAutoRenewResponse`

**CLI:** `hoody servers autorenew enable`

---

### `extend`

**POST** `/api/v1/rentals/{id}/extend`

Extend rental

```typescript
client.api.servers.extend(id: string, data: ApiServersExtendRequest): Promise<ApiServersExtendResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiServersExtendRequest` | Yes | body |  |

**Returns:** `ApiServersExtendResponse`

**CLI:** `hoody servers extend`

---

### `get`

**GET** `/api/v1/rentals/{id}`

Get rental details

```typescript
client.api.servers.get(id: string): Promise<ApiServersGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiServersGetResponse`

**CLI:** `hoody servers get`

---

### `getJob`

**GET** `/api/v1/subserver-operations/{id}`

Status of a paid subserver operation

```typescript
client.api.servers.getJob(id: string): Promise<ApiServersGetJobResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiServersGetJobResponse`

**CLI:** `hoody servers jobs get`

---

### `getReservation`

**GET** `/api/v1/reservations/{id}`

One of your reservations

```typescript
client.api.servers.getReservation(id: string): Promise<ApiServersGetReservationResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiServersGetReservationResponse`

**CLI:** `hoody servers reservations get`

---

### `getStats`

**GET** `/api/v1/rentals/{id}/runtime`

Get live runtime info for a rented server or subserver

```typescript
client.api.servers.getStats(id: string): Promise<ApiServersGetStatsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiServersGetStatsResponse`

**CLI:** `hoody servers stats`

---

### `list`

**GET** `/api/v1/rentals`

List user rentals

```typescript
client.api.servers.list(): Promise<ApiServersListResponse>
```

**Returns:** `ApiServersListResponse`

**CLI:** `hoody servers list`

---

### `listAll`

**GET** `/api/v1/rentals`

List user rentals (collect all pages)

```typescript
client.api.servers.listAll(): Promise<NonNullable<ApiServersListResponse['data']>[number][]>
```

**Returns:** `NonNullable<ApiServersListResponse['data']>[number][]`

---

### `listCommands`

**GET** `/api/v1/servers/{serverId}/available-commands`

Get available commands

```typescript
client.api.servers.listCommands(serverId: string, options?: { category?: string; risk_level?: "low" | "medium" | "high" | "critical" }): Promise<ApiServersListCommandsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `serverId` | `string` | Yes | path | Server ID to get available commands for |
| `category` | `string` | No | query | Filter by command category |
| `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No | query | Filter by maximum risk level |

**Returns:** `ApiServersListCommandsResponse`

**CLI:** `hoody servers commands list`

---

### `listCommandsAll`

**GET** `/api/v1/servers/{serverId}/available-commands`

Get available commands (collect all pages)

```typescript
client.api.servers.listCommandsAll(serverId: string, options?: { category?: string; risk_level?: "low" | "medium" | "high" | "critical" }): Promise<NonNullable<NonNullable<ApiServersListCommandsResponse['data']>['commands']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `serverId` | `string` | Yes | path | Server ID to get available commands for |
| `category` | `string` | No | query | Filter by command category |
| `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No | query | Filter by maximum risk level |

**Returns:** `NonNullable<NonNullable<ApiServersListCommandsResponse['data']>['commands']>[number][]`

---

### `listCommandsIterator`

**GET** `/api/v1/servers/{serverId}/available-commands`

Get available commands (async iterator)

```typescript
client.api.servers.listCommandsIterator(serverId: string, options?: { category?: string; risk_level?: "low" | "medium" | "high" | "critical" }): AsyncIterableIterator<NonNullable<NonNullable<ApiServersListCommandsResponse['data']>['commands']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `serverId` | `string` | Yes | path | Server ID to get available commands for |
| `category` | `string` | No | query | Filter by command category |
| `risk_level` | `"low" \| "medium" \| "high" \| "critical"` | No | query | Filter by maximum risk level |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiServersListCommandsResponse['data']>['commands']>[number]>`

---

### `listIterator`

**GET** `/api/v1/rentals`

List user rentals (async iterator)

```typescript
client.api.servers.listIterator(): AsyncIterableIterator<NonNullable<ApiServersListResponse['data']>[number]>
```

**Returns:** `AsyncIterableIterator<NonNullable<ApiServersListResponse['data']>[number]>`

---

### `listMarketplace`

**GET** `/api/v1/servers/available`

Browse rental marketplace

```typescript
client.api.servers.listMarketplace(options?: { country?: string; region?: string; max_price_per_day?: number; available_durations?: number[]; min_cpu_cores?: number; min_cpu_score?: number; cpu_score_type?: "passmark" | "geekbench_single" | "geekbench_multi"; min_ram_gb?: number; ram_types?: ("DDR3" | "DDR4" | "DDR5" | "ECC DDR4" | "ECC DDR5")[]; min_total_storage_gb?: number; disk_types?: ("HDD" | "SSD" | "NVMe" | "SAS")[]; min_bandwidth_mbps?: number; min_traffic_tb?: number; unlimited_traffic_only?: boolean; category?: "compute" | "memory" | "storage" | "general" | "gpu"; featured_only?: boolean; discounted_only?: boolean; locale?: string }): Promise<ApiServersListMarketplaceResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `country` | `string` | No | query | Filter by country code (e.g., US, DE) |
| `region` | `string` | No | query | Filter by region (e.g., us-east, eu-central) |
| `max_price_per_day` | `number` | No | query | Maximum price per day in USD |
| `available_durations` | `number[]` | No | query | A server matches when it supports at least one of these rental durations (days). |
| `min_cpu_cores` | `number` | No | query | Minimum CPU cores |
| `min_cpu_score` | `number` | No | query | Minimum CPU benchmark score |
| `cpu_score_type` | `"passmark" \| "geekbench_single" \| "geekbench_multi"` | No | query | CPU benchmark type for score filtering |
| `min_ram_gb` | `number` | No | query | Minimum RAM in GB |
| `ram_types` | `("DDR3" \| "DDR4" \| "DDR5" \| "ECC DDR4" \| "ECC DDR5")[]` | No | query | Filter by RAM types |
| `min_total_storage_gb` | `number` | No | query | Minimum total storage in GB |
| `disk_types` | `("HDD" \| "SSD" \| "NVMe" \| "SAS")[]` | No | query | Filter servers with these disk types |
| `min_bandwidth_mbps` | `number` | No | query | Minimum network bandwidth in Mbps |
| `min_traffic_tb` | `number` | No | query | Minimum monthly traffic allowance in TB |
| `unlimited_traffic_only` | `boolean` | No | query | Show only servers with unlimited traffic |
| `category` | `"compute" \| "memory" \| "storage" \| "general" \| "gpu"` | No | query | Filter by server category |
| `featured_only` | `boolean` | No | query | Show only featured servers |
| `discounted_only` | `boolean` | No | query | Only listings with a sale running now. |
| `locale` | `string` | No | query | Language for the sale label (e.g. de, pt-BR). Wins over Accept-Language; unknown or invalid values fall back to English. |

**Returns:** `ApiServersListMarketplaceResponse`

**CLI:** `hoody servers marketplace list`

---

### `listMarketplaceAll`

**GET** `/api/v1/servers/available`

Browse rental marketplace (collect all pages)

```typescript
client.api.servers.listMarketplaceAll(options?: { country?: string; region?: string; max_price_per_day?: number; available_durations?: number[]; min_cpu_cores?: number; min_cpu_score?: number; cpu_score_type?: "passmark" | "geekbench_single" | "geekbench_multi"; min_ram_gb?: number; ram_types?: ("DDR3" | "DDR4" | "DDR5" | "ECC DDR4" | "ECC DDR5")[]; min_total_storage_gb?: number; disk_types?: ("HDD" | "SSD" | "NVMe" | "SAS")[]; min_bandwidth_mbps?: number; min_traffic_tb?: number; unlimited_traffic_only?: boolean; category?: "compute" | "memory" | "storage" | "general" | "gpu"; featured_only?: boolean; discounted_only?: boolean; locale?: string }): Promise<NonNullable<ApiServersListMarketplaceResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `country` | `string` | No | query | Filter by country code (e.g., US, DE) |
| `region` | `string` | No | query | Filter by region (e.g., us-east, eu-central) |
| `max_price_per_day` | `number` | No | query | Maximum price per day in USD |
| `available_durations` | `number[]` | No | query | A server matches when it supports at least one of these rental durations (days). |
| `min_cpu_cores` | `number` | No | query | Minimum CPU cores |
| `min_cpu_score` | `number` | No | query | Minimum CPU benchmark score |
| `cpu_score_type` | `"passmark" \| "geekbench_single" \| "geekbench_multi"` | No | query | CPU benchmark type for score filtering |
| `min_ram_gb` | `number` | No | query | Minimum RAM in GB |
| `ram_types` | `("DDR3" \| "DDR4" \| "DDR5" \| "ECC DDR4" \| "ECC DDR5")[]` | No | query | Filter by RAM types |
| `min_total_storage_gb` | `number` | No | query | Minimum total storage in GB |
| `disk_types` | `("HDD" \| "SSD" \| "NVMe" \| "SAS")[]` | No | query | Filter servers with these disk types |
| `min_bandwidth_mbps` | `number` | No | query | Minimum network bandwidth in Mbps |
| `min_traffic_tb` | `number` | No | query | Minimum monthly traffic allowance in TB |
| `unlimited_traffic_only` | `boolean` | No | query | Show only servers with unlimited traffic |
| `category` | `"compute" \| "memory" \| "storage" \| "general" \| "gpu"` | No | query | Filter by server category |
| `featured_only` | `boolean` | No | query | Show only featured servers |
| `discounted_only` | `boolean` | No | query | Only listings with a sale running now. |
| `locale` | `string` | No | query | Language for the sale label (e.g. de, pt-BR). Wins over Accept-Language; unknown or invalid values fall back to English. |

**Returns:** `NonNullable<ApiServersListMarketplaceResponse['data']>[number][]`

---

### `listMarketplaceIterator`

**GET** `/api/v1/servers/available`

Browse rental marketplace (async iterator)

```typescript
client.api.servers.listMarketplaceIterator(options?: { country?: string; region?: string; max_price_per_day?: number; available_durations?: number[]; min_cpu_cores?: number; min_cpu_score?: number; cpu_score_type?: "passmark" | "geekbench_single" | "geekbench_multi"; min_ram_gb?: number; ram_types?: ("DDR3" | "DDR4" | "DDR5" | "ECC DDR4" | "ECC DDR5")[]; min_total_storage_gb?: number; disk_types?: ("HDD" | "SSD" | "NVMe" | "SAS")[]; min_bandwidth_mbps?: number; min_traffic_tb?: number; unlimited_traffic_only?: boolean; category?: "compute" | "memory" | "storage" | "general" | "gpu"; featured_only?: boolean; discounted_only?: boolean; locale?: string }): AsyncIterableIterator<NonNullable<ApiServersListMarketplaceResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `country` | `string` | No | query | Filter by country code (e.g., US, DE) |
| `region` | `string` | No | query | Filter by region (e.g., us-east, eu-central) |
| `max_price_per_day` | `number` | No | query | Maximum price per day in USD |
| `available_durations` | `number[]` | No | query | A server matches when it supports at least one of these rental durations (days). |
| `min_cpu_cores` | `number` | No | query | Minimum CPU cores |
| `min_cpu_score` | `number` | No | query | Minimum CPU benchmark score |
| `cpu_score_type` | `"passmark" \| "geekbench_single" \| "geekbench_multi"` | No | query | CPU benchmark type for score filtering |
| `min_ram_gb` | `number` | No | query | Minimum RAM in GB |
| `ram_types` | `("DDR3" \| "DDR4" \| "DDR5" \| "ECC DDR4" \| "ECC DDR5")[]` | No | query | Filter by RAM types |
| `min_total_storage_gb` | `number` | No | query | Minimum total storage in GB |
| `disk_types` | `("HDD" \| "SSD" \| "NVMe" \| "SAS")[]` | No | query | Filter servers with these disk types |
| `min_bandwidth_mbps` | `number` | No | query | Minimum network bandwidth in Mbps |
| `min_traffic_tb` | `number` | No | query | Minimum monthly traffic allowance in TB |
| `unlimited_traffic_only` | `boolean` | No | query | Show only servers with unlimited traffic |
| `category` | `"compute" \| "memory" \| "storage" \| "general" \| "gpu"` | No | query | Filter by server category |
| `featured_only` | `boolean` | No | query | Show only featured servers |
| `discounted_only` | `boolean` | No | query | Only listings with a sale running now. |
| `locale` | `string` | No | query | Language for the sale label (e.g. de, pt-BR). Wins over Accept-Language; unknown or invalid values fall back to English. |

**Returns:** `AsyncIterableIterator<NonNullable<ApiServersListMarketplaceResponse['data']>[number]>`

---

### `listOffers`

**GET** `/api/v1/offers`

Browse machines available to order

```typescript
client.api.servers.listOffers(options?: { discounted_only?: boolean; locale?: string }): Promise<ApiServersListOffersResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `discounted_only` | `boolean` | No | query | Only listings with a sale running now. |
| `locale` | `string` | No | query | Language for the sale label (e.g. de, pt-BR). Wins over Accept-Language; unknown or invalid values fall back to English. |

**Returns:** `ApiServersListOffersResponse`

**CLI:** `hoody servers offers list`

---

### `listRegions`

**GET** `/api/v1/auth/available-regions`

Get available server regions

```typescript
client.api.servers.listRegions(): Promise<ApiServersListRegionsResponse>
```

**Returns:** `ApiServersListRegionsResponse`

**CLI:** `hoody servers regions list`

---

### `listReservations`

**GET** `/api/v1/reservations`

Your reservations

```typescript
client.api.servers.listReservations(options?: { limit?: number; offset?: number }): Promise<ApiServersListReservationsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |

**Returns:** `ApiServersListReservationsResponse`

**CLI:** `hoody servers reservations list`

---

### `listReservationsAll`

**GET** `/api/v1/reservations`

Your reservations (collect all pages)

```typescript
client.api.servers.listReservationsAll(options?: { limit?: number; offset?: number }): Promise<NonNullable<ApiServersListReservationsResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |

**Returns:** `NonNullable<ApiServersListReservationsResponse['data']>[number][]`

---

### `listReservationsIterator`

**GET** `/api/v1/reservations`

Your reservations (async iterator)

```typescript
client.api.servers.listReservationsIterator(options?: { limit?: number; offset?: number }): AsyncIterableIterator<NonNullable<ApiServersListReservationsResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<ApiServersListReservationsResponse['data']>[number]>`

---

### `rebootForced`

**POST** `/api/v1/servers/{serverId}/reboot/forced`

Reboot server (forced)

```typescript
client.api.servers.rebootForced(serverId: string): Promise<ApiServersRebootForcedResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `serverId` | `string` | Yes | path | Server ID to reboot |

**Returns:** `ApiServersRebootForcedResponse`

**CLI:** `hoody servers reboot --force`

---

### `rebootGraceful`

**POST** `/api/v1/servers/{serverId}/reboot/graceful`

Reboot server (graceful)

```typescript
client.api.servers.rebootGraceful(serverId: string): Promise<ApiServersRebootGracefulResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `serverId` | `string` | Yes | path | Server ID to reboot |

**Returns:** `ApiServersRebootGracefulResponse`

**CLI:** `hoody servers reboot`

---

### `rename`

**PATCH** `/api/v1/servers/{id}/display-name`

Rename your server

```typescript
client.api.servers.rename(id: string, data: ApiServersRenameRequest): Promise<ApiServersRenameResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Server ID, not a rental or subscription ID. |
| `data` | `ApiServersRenameRequest` | Yes | body |  |

**Returns:** `ApiServersRenameResponse`

**CLI:** `hoody servers rename`

---

### `rent`

**POST** `/api/v1/servers/{id}/rent`

Rent server

```typescript
client.api.servers.rent(id: string, data: ApiServersRentRequest): Promise<ApiServersRentResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiServersRentRequest` | Yes | body |  |

**Returns:** `ApiServersRentResponse`

**CLI:** `hoody servers rent`

---

### `reserveOffer`

**POST** `/api/v1/offers/{id}/reserve`

Reserve an offer (charges immediately)

```typescript
client.api.servers.reserveOffer(id: string, data: ApiServersReserveOfferRequest): Promise<ApiServersReserveOfferResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiServersReserveOfferRequest` | Yes | body |  |

**Returns:** `ApiServersReserveOfferResponse`

**CLI:** `hoody servers offers reserve`

---

### `runCommand`

**POST** `/api/v1/servers/{serverId}/execute-command`

Execute server command

```typescript
client.api.servers.runCommand(serverId: string, data: ApiServersRunCommandRequest): Promise<ApiServersRunCommandResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `serverId` | `string` | Yes | path | Server ID to execute command on |
| `data` | `ApiServersRunCommandRequest` | Yes | body |  |

**Returns:** `ApiServersRunCommandResponse`

**CLI:** `hoody servers commands run`

---

## `client.api.servers.plans` (4 methods)

### `list`

**GET** `/api/v1/subserver-plans`

List subserver plans available to you

```typescript
client.api.servers.plans.list(options?: { locale?: string }): Promise<ApiServersPlansListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `locale` | `string` | No | query | Language tag such as en, fr or pt-BR. Overrides Accept-Language. Unknown or invalid values are served as en. |

**Returns:** `ApiServersPlansListResponse`

**CLI:** `hoody servers plans list`

---

### `listPublic`

**GET** `/api/v1/meta/subserver-plans`

List public subserver plans

```typescript
client.api.servers.plans.listPublic(options?: { locale?: string }): Promise<ApiServersPlansListPublicResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `locale` | `string` | No | query | Language tag such as en, fr or pt-BR. Overrides Accept-Language. Unknown or invalid values are served as en. |

**Returns:** `ApiServersPlansListPublicResponse`

---

### `listRegions`

**GET** `/api/v1/subserver-subscriptions/regions`

List the regions a paid subserver plan is sold in

```typescript
client.api.servers.plans.listRegions(options: { plan_id: string }): Promise<ApiServersPlansListRegionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `plan_id` | `string` | Yes | query | Plan version id from GET /api/v1/subserver-plans. |

**Returns:** `ApiServersPlansListRegionsResponse`

**CLI:** `hoody servers plans regions list`

---

### `quote`

**GET** `/api/v1/subserver-subscriptions/quote`

Quote a paid subserver purchase

```typescript
client.api.servers.plans.quote(options: { plan_id: string; region?: string; term_months?: number }): Promise<ApiServersPlansQuoteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `plan_id` | `string` | Yes | query |  |
| `region` | `string` | No | query | Region code from GET /api/v1/subserver-subscriptions/regions. Leave out to let Hoody choose. |
| `term_months` | `number` | No | query | Billing term in calendar months, one of the plan's billing_terms. Default 1 (monthly). A term the plan does not sell is refused with 409 BILLING_TERM_NOT_AVAILABLE. |

**Returns:** `ApiServersPlansQuoteResponse`

**CLI:** `hoody servers plans quote`

---

## `client.api.servers.subscriptions` (18 methods)

### `buy`

**POST** `/api/v1/subserver-subscriptions`

Buy a paid subserver (charges immediately)

```typescript
client.api.servers.subscriptions.buy(data: ApiServersSubscriptionsBuyRequest): Promise<ApiServersSubscriptionsBuyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiServersSubscriptionsBuyRequest` | Yes | body |  |

**Returns:** `ApiServersSubscriptionsBuyResponse`

**CLI:** `hoody servers subscriptions buy`

---

### `cancel`

**POST** `/api/v1/subserver-subscriptions/{id}/cancel`

Cancel a paid subserver subscription

```typescript
client.api.servers.subscriptions.cancel(id: string): Promise<ApiServersSubscriptionsCancelResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiServersSubscriptionsCancelResponse`

**CLI:** `hoody servers subscriptions cancel`

---

### `disableAutoRenew`

**PUT** `/api/v1/subserver-subscriptions/{id}/auto-renew`

Turn auto-renew on or off

```typescript
client.api.servers.subscriptions.disableAutoRenew(id: string, data?: Omit<ApiServersSubscriptionsDisableAutoRenewRequest, "auto_renew">): Promise<ApiServersSubscriptionsDisableAutoRenewResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `object` | No | body |  |

**Returns:** `ApiServersSubscriptionsDisableAutoRenewResponse`

**CLI:** `hoody servers subscriptions autorenew disable`

---

### `enableAutoRenew`

**PUT** `/api/v1/subserver-subscriptions/{id}/auto-renew`

Turn auto-renew on or off

```typescript
client.api.servers.subscriptions.enableAutoRenew(id: string, data?: Omit<ApiServersSubscriptionsEnableAutoRenewRequest, "auto_renew">): Promise<ApiServersSubscriptionsEnableAutoRenewResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `object` | No | body |  |

**Returns:** `ApiServersSubscriptionsEnableAutoRenewResponse`

**CLI:** `hoody servers subscriptions autorenew enable`

---

### `get`

**GET** `/api/v1/subserver-subscriptions/{id}`

One of your paid subserver subscriptions

```typescript
client.api.servers.subscriptions.get(id: string, options?: { locale?: string }): Promise<ApiServersSubscriptionsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `locale` | `string` | No | query | Language tag for plan.title and plan.type_label, such as en, fr or pt-BR. Overrides Accept-Language. Unknown or invalid values are served as en. |

**Returns:** `ApiServersSubscriptionsGetResponse`

**CLI:** `hoody servers subscriptions get`

---

### `list`

**GET** `/api/v1/subserver-subscriptions`

List your paid subserver subscriptions

```typescript
client.api.servers.subscriptions.list(options?: { limit?: number; offset?: number; locale?: string }): Promise<ApiServersSubscriptionsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |
| `locale` | `string` | No | query | Language tag for plan.title and plan.type_label, such as en, fr or pt-BR. Overrides Accept-Language. Unknown or invalid values are served as en. |

**Returns:** `ApiServersSubscriptionsListResponse`

**CLI:** `hoody servers subscriptions list`

---

### `listAll`

**GET** `/api/v1/subserver-subscriptions`

List your paid subserver subscriptions (collect all pages)

```typescript
client.api.servers.subscriptions.listAll(options?: { limit?: number; offset?: number; locale?: string }): Promise<NonNullable<ApiServersSubscriptionsListResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |
| `locale` | `string` | No | query | Language tag for plan.title and plan.type_label, such as en, fr or pt-BR. Overrides Accept-Language. Unknown or invalid values are served as en. |

**Returns:** `NonNullable<ApiServersSubscriptionsListResponse['data']>[number][]`

---

### `listHistory`

**GET** `/api/v1/subserver-subscriptions/{id}/history`

History of one of your paid subserver subscriptions

```typescript
client.api.servers.subscriptions.listHistory(id: string, options?: { limit?: number; cursor?: string }): Promise<ApiServersSubscriptionsListHistoryResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 50. |
| `cursor` | `string` | No | query | next_cursor of the previous page, unchanged. Leave out for the newest entries; an empty or malformed value is refused (422 INVALID_CURSOR). |

**Returns:** `ApiServersSubscriptionsListHistoryResponse`

---

### `listHistoryAll`

**GET** `/api/v1/subserver-subscriptions/{id}/history`

History of one of your paid subserver subscriptions (collect all pages)

```typescript
client.api.servers.subscriptions.listHistoryAll(id: string, options?: { limit?: number; cursor?: string }): Promise<NonNullable<NonNullable<ApiServersSubscriptionsListHistoryResponse['data']>['items']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 50. |
| `cursor` | `string` | No | query | next_cursor of the previous page, unchanged. Leave out for the newest entries; an empty or malformed value is refused (422 INVALID_CURSOR). |

**Returns:** `NonNullable<NonNullable<ApiServersSubscriptionsListHistoryResponse['data']>['items']>[number][]`

---

### `listHistoryIterator`

**GET** `/api/v1/subserver-subscriptions/{id}/history`

History of one of your paid subserver subscriptions (async iterator)

```typescript
client.api.servers.subscriptions.listHistoryIterator(id: string, options?: { limit?: number; cursor?: string }): AsyncIterableIterator<NonNullable<NonNullable<ApiServersSubscriptionsListHistoryResponse['data']>['items']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 50. |
| `cursor` | `string` | No | query | next_cursor of the previous page, unchanged. Leave out for the newest entries; an empty or malformed value is refused (422 INVALID_CURSOR). |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiServersSubscriptionsListHistoryResponse['data']>['items']>[number]>`

---

### `listIterator`

**GET** `/api/v1/subserver-subscriptions`

List your paid subserver subscriptions (async iterator)

```typescript
client.api.servers.subscriptions.listIterator(options?: { limit?: number; offset?: number; locale?: string }): AsyncIterableIterator<NonNullable<ApiServersSubscriptionsListResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |
| `locale` | `string` | No | query | Language tag for plan.title and plan.type_label, such as en, fr or pt-BR. Overrides Accept-Language. Unknown or invalid values are served as en. |

**Returns:** `AsyncIterableIterator<NonNullable<ApiServersSubscriptionsListResponse['data']>[number]>`

---

### `listPeriods`

**GET** `/api/v1/subserver-subscriptions/{id}/periods`

Billed periods of one of your paid subserver subscriptions

```typescript
client.api.servers.subscriptions.listPeriods(id: string, options?: { limit?: number; offset?: number }): Promise<ApiServersSubscriptionsListPeriodsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |

**Returns:** `ApiServersSubscriptionsListPeriodsResponse`

---

### `listPeriodsAll`

**GET** `/api/v1/subserver-subscriptions/{id}/periods`

Billed periods of one of your paid subserver subscriptions (collect all pages)

```typescript
client.api.servers.subscriptions.listPeriodsAll(id: string, options?: { limit?: number; offset?: number }): Promise<NonNullable<ApiServersSubscriptionsListPeriodsResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |

**Returns:** `NonNullable<ApiServersSubscriptionsListPeriodsResponse['data']>[number][]`

---

### `listPeriodsIterator`

**GET** `/api/v1/subserver-subscriptions/{id}/periods`

Billed periods of one of your paid subserver subscriptions (async iterator)

```typescript
client.api.servers.subscriptions.listPeriodsIterator(id: string, options?: { limit?: number; offset?: number }): AsyncIterableIterator<NonNullable<ApiServersSubscriptionsListPeriodsResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `limit` | `number` | No | query | Items per page, 1 to 200. Default 50. |
| `offset` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<ApiServersSubscriptionsListPeriodsResponse['data']>[number]>`

---

### `pay`

**POST** `/api/v1/subserver-subscriptions/{id}/pay`

Pay a held subscription and resume it (charges one billing term, one month by default)

```typescript
client.api.servers.subscriptions.pay(id: string, data: ApiServersSubscriptionsPayRequest): Promise<ApiServersSubscriptionsPayResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiServersSubscriptionsPayRequest` | Yes | body |  |

**Returns:** `ApiServersSubscriptionsPayResponse`

**CLI:** `hoody servers subscriptions pay`

---

### `quote`

**GET** `/api/v1/subserver-subscriptions/{id}/quote`

Quote an upgrade, a payment or a billing term switch

```typescript
client.api.servers.subscriptions.quote(id: string, options: { action: "upgrade" | "pay" | "switch"; plan_id?: string; region?: string; term_months?: number }): Promise<ApiServersSubscriptionsQuoteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `action` | `"upgrade" \| "pay" \| "switch"` | Yes | query |  |
| `plan_id` | `string` | No | query |  |
| `region` | `string` | No | query | upgrade only, optional: the region you expect the subserver to be in. An upgrade never moves it: another region is refused (409). |
| `term_months` | `number` | No | query | pay: the term to pay for (default 1 month). switch: required, the term for the next renewal. Monthly is always accepted; a longer term only while the plan sells it (else 409 BILLING_TERM_NOT_AVAILABLE). |

**Returns:** `ApiServersSubscriptionsQuoteResponse`

**CLI:** `hoody servers subscriptions quote`

---

### `setBillingTerm`

**PUT** `/api/v1/subserver-subscriptions/{id}/billing-term`

Choose the billing term of the next renewal

```typescript
client.api.servers.subscriptions.setBillingTerm(id: string, data: ApiServersSubscriptionsSetBillingTermRequest): Promise<ApiServersSubscriptionsSetBillingTermResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiServersSubscriptionsSetBillingTermRequest` | Yes | body |  |

**Returns:** `ApiServersSubscriptionsSetBillingTermResponse`

**CLI:** `hoody servers subscriptions billingterm set`

---

### `upgrade`

**POST** `/api/v1/subserver-subscriptions/{id}/upgrade`

Upgrade a paid subserver (charges the difference)

```typescript
client.api.servers.subscriptions.upgrade(id: string, data: ApiServersSubscriptionsUpgradeRequest): Promise<ApiServersSubscriptionsUpgradeResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |
| `data` | `ApiServersSubscriptionsUpgradeRequest` | Yes | body |  |

**Returns:** `ApiServersSubscriptionsUpgradeResponse`

**CLI:** `hoody servers subscriptions upgrade`

---

## `client.api.snapshots` (7 methods)

### `create`

**POST** `/api/v1/computers/{id}/snapshots`

Create computer snapshot

```typescript
client.api.snapshots.create(id: string, data: ApiSnapshotsCreateRequest): Promise<ApiSnapshotsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to create snapshot for |
| `data` | `ApiSnapshotsCreateRequest` | Yes | body |  |

**Returns:** `ApiSnapshotsCreateResponse`

**CLI:** `hoody snapshots create`

---

### `delete`

**DELETE** `/api/v1/computers/{id}/snapshots/{name}`

Delete computer snapshot

```typescript
client.api.snapshots.delete(id: string, name: string): Promise<ApiSnapshotsDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer |
| `name` | `string` | Yes | path | The snapshot's canonical name as returned by the list endpoint. For a snapshot created with an alias this is the sanitized alias (letters, digits, underscore, hyphen; leading and trailing hyphens and underscores stripped; at most 64 characters); without an alias (or when sanitization leaves nothing), a timestamped snap-YYYYMMDD-HHMMSS. At most 64 characters: letters, digits, "_" and "-", not starting with "-". |

**Returns:** `ApiSnapshotsDeleteResponse`

**CLI:** `hoody snapshots delete`

---

### `list`

**GET** `/api/v1/computers/{id}/snapshots`

Get computer snapshots

```typescript
client.api.snapshots.list(id: string): Promise<ApiSnapshotsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to retrieve snapshots for |

**Returns:** `ApiSnapshotsListResponse`

**CLI:** `hoody snapshots list`

---

### `listAll`

**GET** `/api/v1/computers/{id}/snapshots`

Get computer snapshots (collect all pages)

```typescript
client.api.snapshots.listAll(id: string): Promise<NonNullable<NonNullable<ApiSnapshotsListResponse['data']>['snapshots']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to retrieve snapshots for |

**Returns:** `NonNullable<NonNullable<ApiSnapshotsListResponse['data']>['snapshots']>[number][]`

---

### `listIterator`

**GET** `/api/v1/computers/{id}/snapshots`

Get computer snapshots (async iterator)

```typescript
client.api.snapshots.listIterator(id: string): AsyncIterableIterator<NonNullable<NonNullable<ApiSnapshotsListResponse['data']>['snapshots']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to retrieve snapshots for |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiSnapshotsListResponse['data']>['snapshots']>[number]>`

---

### `restore`

**PUT** `/api/v1/computers/{id}/snapshots/{name}`

Restore computer from snapshot

```typescript
client.api.snapshots.restore(id: string, name: string, options?: { expected_created_at?: string; request_id?: string }): Promise<ApiSnapshotsRestoreResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer to restore |
| `name` | `string` | Yes | path | The snapshot's canonical name as returned by the list endpoint. For a snapshot created with an alias this is the sanitized alias (letters, digits, underscore, hyphen; leading and trailing hyphens and underscores stripped; at most 64 characters); without an alias (or when sanitization leaves nothing), a timestamped snap-YYYYMMDD-HHMMSS. At most 64 characters: letters, digits, "_" and "-", not starting with "-". |
| `expected_created_at` | `string` | No | query | Act only on the snapshot you chose: its `created_at` as the snapshot list returned it (URL-encode it). A name can be reused after a delete; when the snapshot now holding this name was created at another time, the answer is 412 SNAPSHOT_REPLACED and nothing is done. Without it the snapshot is taken by name alone. |
| `request_id` | `string` | No | query | Your own id for this restore (8 to 64 letters, digits, `_` or `-`; a UUID works), which makes the restore safe to retry for 24 hours on the same computer, from the same account. A repeat after the restore finished gets its first answer and restores nothing. While a restore for it is in progress, or its outcome is still being settled, a repeat gets 409 IDEMPOTENCY_REQUEST_IN_PROGRESS (retry after a few seconds) and never starts another one. The same request_id for another snapshot or another expected_created_at instant is refused with 422 IDEMPOTENCY_KEY_REUSED; adding or dropping expected_created_at on a repeat counts as another request too. A restore that was refused, or proven not to have run, frees the request_id. When the answer of a restore was lost, a later repeat gets 409 IDEMPOTENCY_REQUEST_IN_PROGRESS until the host's answer for it is recorded, then 200 if the host confirmed that restore, and a new restore only if the host reported it failed. If the computer was restored but did not start after it, the restore gets 409 SNAPSHOT_RESTORED_NOT_STARTED: start the computer, do not restore again. A repeat gets the same code, or at first 409 IDEMPOTENCY_REQUEST_IN_PROGRESS, and restores nothing while the request_id is held (24 hours). If its outcome cannot be confirmed either way, a repeat gets 409 SNAPSHOT_RESTORE_OUTCOME_UNKNOWN and nothing is restored again while the request_id is held (24 hours): check the computer (`last_restore_request_id` or the snapshot state), then send the request again with a new request_id. A repeat may get 409 IDEMPOTENCY_REQUEST_IN_PROGRESS instead while another repeat is being answered, and if the host's answer is recorded later, a repeat gets that result. It is also stored with the restore receipt, so a computer read tells you whether the last restore recorded is this one (`last_restore_request_id`). Without it every request restores. |

**Returns:** `ApiSnapshotsRestoreResponse`

**CLI:** `hoody snapshots restore`

---

### `setAlias`

**PUT** `/api/v1/computers/{id}/snapshots/{name}/alias`

Update snapshot alias

```typescript
client.api.snapshots.setAlias(id: string, name: string, data: ApiSnapshotsSetAliasRequest, options?: { expected_created_at?: string }): Promise<ApiSnapshotsSetAliasResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Unique identifier of the computer |
| `name` | `string` | Yes | path | The snapshot's canonical name as returned by the list endpoint. For a snapshot created with an alias this is the sanitized alias (letters, digits, underscore, hyphen; leading and trailing hyphens and underscores stripped; at most 64 characters); without an alias (or when sanitization leaves nothing), a timestamped snap-YYYYMMDD-HHMMSS. At most 64 characters: letters, digits, "_", "-" and ".". |
| `data` | `ApiSnapshotsSetAliasRequest` | Yes | body |  |
| `expected_created_at` | `string` | No | query | Act only on the snapshot you chose: its `created_at` as the snapshot list returned it (URL-encode it). A name can be reused after a delete; when the snapshot now holding this name was created at another time, the answer is 412 SNAPSHOT_REPLACED and nothing is done. Without it the snapshot is taken by name alone. |

**Returns:** `ApiSnapshotsSetAliasResponse`

**CLI:** `hoody snapshots alias set`

---

## `client.api.storage.incoming` (6 methods)

### `list`

**GET** `/api/v1/storage/incoming`

Get all incoming shares

```typescript
client.api.storage.incoming.list(options?: { realm_id?: string }): Promise<ApiStorageIncomingListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `ApiStorageIncomingListResponse`

**CLI:** `hoody storage incoming list`

---

### `listAll`

**GET** `/api/v1/storage/incoming`

Get all incoming shares (collect all pages)

```typescript
client.api.storage.incoming.listAll(options?: { realm_id?: string }): Promise<ApiStorageIncomingListResponse['data'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `ApiStorageIncomingListResponse['data'][number][]`

---

### `listByComputer`

**GET** `/api/v1/computers/{id}/storage/incoming`

Get incoming shares

```typescript
client.api.storage.incoming.listByComputer(id: string): Promise<ApiStorageIncomingListByComputerResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Computer ID |

**Returns:** `ApiStorageIncomingListByComputerResponse`

**CLI:** `hoody storage computers incoming list`

---

### `listIterator`

**GET** `/api/v1/storage/incoming`

Get all incoming shares (async iterator)

```typescript
client.api.storage.incoming.listIterator(options?: { realm_id?: string }): AsyncIterableIterator<ApiStorageIncomingListResponse['data'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `AsyncIterableIterator<ApiStorageIncomingListResponse['data'][number]>`

---

### `mount`

**PATCH** `/api/v1/computers/{id}/storage/incoming/{shareId}/mount`

Toggle incoming share mount

```typescript
client.api.storage.incoming.mount(id: string, shareId: string, data?: Omit<ApiStorageIncomingMountRequest, "mount">): Promise<ApiStorageIncomingMountResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Target computer ID (receiver computer) |
| `shareId` | `string` | Yes | path | Share ID to toggle |
| `data` | `object` | No | body |  |

**Returns:** `ApiStorageIncomingMountResponse`

**CLI:** `hoody storage incoming mount`

---

### `unmount`

**PATCH** `/api/v1/computers/{id}/storage/incoming/{shareId}/mount`

Toggle incoming share mount

```typescript
client.api.storage.incoming.unmount(id: string, shareId: string, data?: Omit<ApiStorageIncomingUnmountRequest, "mount">): Promise<ApiStorageIncomingUnmountResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Target computer ID (receiver computer) |
| `shareId` | `string` | Yes | path | Share ID to toggle |
| `data` | `object` | No | body |  |

**Returns:** `ApiStorageIncomingUnmountResponse`

**CLI:** `hoody storage incoming unmount`

---

## `client.api.storage.shares` (10 methods)

### `create`

**POST** `/api/v1/computers/{id}/storage/shares`

Create storage share

```typescript
client.api.storage.shares.create(id: string, data: ApiStorageSharesCreateRequest): Promise<ApiStorageSharesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Source computer ID |
| `data` | `ApiStorageSharesCreateRequest` | Yes | body |  |

**Returns:** `ApiStorageSharesCreateResponse`

**CLI:** `hoody storage shares create`

---

### `delete`

**DELETE** `/api/v1/storage/shares/{shareId}`

Delete storage share

```typescript
client.api.storage.shares.delete(shareId: string): Promise<ApiStorageSharesDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `shareId` | `string` | Yes | path | Share ID (globally unique, no computer ID needed) |

**Returns:** `ApiStorageSharesDeleteResponse`

**CLI:** `hoody storage shares delete`

---

### `get`

**GET** `/api/v1/computers/{id}/storage/shares/{shareId}`

Get storage share

```typescript
client.api.storage.shares.get(id: string, shareId: string): Promise<ApiStorageSharesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Source computer ID |
| `shareId` | `string` | Yes | path | Share ID |

**Returns:** `ApiStorageSharesGetResponse`

**CLI:** `hoody storage shares get`

---

### `list`

**GET** `/api/v1/storage/shares`

List all your storage shares

```typescript
client.api.storage.shares.list(options?: { realm_id?: string }): Promise<ApiStorageSharesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `ApiStorageSharesListResponse`

**CLI:** `hoody storage shares list`

---

### `listAll`

**GET** `/api/v1/storage/shares`

List all your storage shares (collect all pages)

```typescript
client.api.storage.shares.listAll(options?: { realm_id?: string }): Promise<ApiStorageSharesListResponse['data'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `ApiStorageSharesListResponse['data'][number][]`

---

### `listByComputer`

**GET** `/api/v1/computers/{id}/storage/shares`

List storage shares

```typescript
client.api.storage.shares.listByComputer(id: string, options?: { target_type?: "computer" | "project"; label?: string; status?: "active" | "failed"; enabled?: boolean; include_expired?: boolean; realm_id?: string }): Promise<ApiStorageSharesListByComputerResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Source computer ID |
| `target_type` | `"computer" \| "project"` | No | query | Filter by target type |
| `label` | `string` | No | query | Filter by label |
| `status` | `"active" \| "failed"` | No | query | Filter by status |
| `enabled` | `boolean` | No | query | Filter by enabled status |
| `include_expired` | `boolean` | No | query | Include expired shares (default: false) |
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `ApiStorageSharesListByComputerResponse`

**CLI:** `hoody storage computers shares list`

---

### `listByComputerAll`

**GET** `/api/v1/computers/{id}/storage/shares`

List storage shares (collect all pages)

```typescript
client.api.storage.shares.listByComputerAll(id: string, options?: { target_type?: "computer" | "project"; label?: string; status?: "active" | "failed"; enabled?: boolean; include_expired?: boolean; realm_id?: string }): Promise<ApiStorageSharesListByComputerResponse['data'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Source computer ID |
| `target_type` | `"computer" \| "project"` | No | query | Filter by target type |
| `label` | `string` | No | query | Filter by label |
| `status` | `"active" \| "failed"` | No | query | Filter by status |
| `enabled` | `boolean` | No | query | Filter by enabled status |
| `include_expired` | `boolean` | No | query | Include expired shares (default: false) |
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `ApiStorageSharesListByComputerResponse['data'][number][]`

---

### `listByComputerIterator`

**GET** `/api/v1/computers/{id}/storage/shares`

List storage shares (async iterator)

```typescript
client.api.storage.shares.listByComputerIterator(id: string, options?: { target_type?: "computer" | "project"; label?: string; status?: "active" | "failed"; enabled?: boolean; include_expired?: boolean; realm_id?: string }): AsyncIterableIterator<ApiStorageSharesListByComputerResponse['data'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Source computer ID |
| `target_type` | `"computer" \| "project"` | No | query | Filter by target type |
| `label` | `string` | No | query | Filter by label |
| `status` | `"active" \| "failed"` | No | query | Filter by status |
| `enabled` | `boolean` | No | query | Filter by enabled status |
| `include_expired` | `boolean` | No | query | Include expired shares (default: false) |
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `AsyncIterableIterator<ApiStorageSharesListByComputerResponse['data'][number]>`

---

### `listIterator`

**GET** `/api/v1/storage/shares`

List all your storage shares (async iterator)

```typescript
client.api.storage.shares.listIterator(options?: { realm_id?: string }): AsyncIterableIterator<ApiStorageSharesListResponse['data'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Filter by realm ID. Alternative to using realm subdomain in URL. |

**Returns:** `AsyncIterableIterator<ApiStorageSharesListResponse['data'][number]>`

---

### `update`

**PATCH** `/api/v1/computers/{id}/storage/shares/{shareId}`

Update storage share

```typescript
client.api.storage.shares.update(id: string, shareId: string, data: ApiStorageSharesUpdateRequest): Promise<ApiStorageSharesUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Source computer ID |
| `shareId` | `string` | Yes | path | Share ID |
| `data` | `ApiStorageSharesUpdateRequest` | Yes | body |  |

**Returns:** `ApiStorageSharesUpdateResponse`

**CLI:** `hoody storage shares update`

---

## `client.api.support` (1 method)

### `getLimits`

**GET** `/api/v1/support/limits`

Your support limits

```typescript
client.api.support.getLimits(): Promise<ApiSupportGetLimitsResponse>
```

**Returns:** `ApiSupportGetLimitsResponse`

**CLI:** `hoody support limits get`

---

## `client.api.support.tickets` (10 methods)

### `close`

**POST** `/api/v1/support/tickets/{id}/close`

Close a support ticket

```typescript
client.api.support.tickets.close(id: string): Promise<ApiSupportTicketsCloseResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Ticket id |

**Returns:** `ApiSupportTicketsCloseResponse`

**CLI:** `hoody support close`

---

### `create`

**POST** `/api/v1/support/tickets`

Open a support ticket

```typescript
client.api.support.tickets.create(data: ApiSupportTicketsCreateRequest): Promise<ApiSupportTicketsCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiSupportTicketsCreateRequest` | Yes | body |  |

**Returns:** `ApiSupportTicketsCreateResponse`

---

### `get`

**GET** `/api/v1/support/tickets/{id}`

Read a support ticket

```typescript
client.api.support.tickets.get(id: string, options?: { before_seq?: number; limit?: number }): Promise<ApiSupportTicketsGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Ticket id |
| `before_seq` | `number` | No | query | Only messages older than this `seq` (pass the smallest `seq` you have). Omit for the latest page, which also marks the ticket read. |
| `limit` | `number` | No | query | Messages per page |

**Returns:** `ApiSupportTicketsGetResponse`

**CLI:** `hoody support get`

---

### `getByKey`

**GET** `/api/v1/support/tickets/by-key`

Find the ticket a create with a client_key made

```typescript
client.api.support.tickets.getByKey(options: { client_key: string }): Promise<ApiSupportTicketsGetByKeyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `client_key` | `string` | Yes | query | The `client_key` your create or reply sent, exactly as sent. In a raw HTTP query string, URL-encode it (encode `+`, `&`, `#`, `%` and any non-ASCII character); the SDK and CLI encode it for you, so pass the plain key. |

**Returns:** `ApiSupportTicketsGetByKeyResponse`

**CLI:** `hoody support keys get`

---

### `getMessageByKey`

**GET** `/api/v1/support/tickets/{id}/messages/by-key`

Find the reply a client_key added to a ticket

```typescript
client.api.support.tickets.getMessageByKey(id: string, options: { client_key: string }): Promise<ApiSupportTicketsGetMessageByKeyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Ticket id |
| `client_key` | `string` | Yes | query | The `client_key` your create or reply sent, exactly as sent. In a raw HTTP query string, URL-encode it (encode `+`, `&`, `#`, `%` and any non-ASCII character); the SDK and CLI encode it for you, so pass the plain key. |

**Returns:** `ApiSupportTicketsGetMessageByKeyResponse`

**CLI:** `hoody support messages keys get`

---

### `list`

**GET** `/api/v1/support/tickets`

List your support tickets

```typescript
client.api.support.tickets.list(options?: { status?: "open" | "waiting_user" | "closed"; cursor?: string; limit?: number }): Promise<ApiSupportTicketsListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `status` | `"open" \| "waiting_user" \| "closed"` | No | query | Only tickets in this status (open: waiting for support; waiting_user: support answered; closed). Omit for all. |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |
| `limit` | `number` | No | query | Tickets per page |

**Returns:** `ApiSupportTicketsListResponse`

**CLI:** `hoody support list`

---

### `listAll`

**GET** `/api/v1/support/tickets`

List your support tickets (collect all pages)

```typescript
client.api.support.tickets.listAll(options?: { status?: "open" | "waiting_user" | "closed"; cursor?: string; limit?: number }): Promise<NonNullable<NonNullable<ApiSupportTicketsListResponse['data']>['tickets']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `status` | `"open" \| "waiting_user" \| "closed"` | No | query | Only tickets in this status (open: waiting for support; waiting_user: support answered; closed). Omit for all. |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |
| `limit` | `number` | No | query | Tickets per page |

**Returns:** `NonNullable<NonNullable<ApiSupportTicketsListResponse['data']>['tickets']>[number][]`

---

### `listChanges`

**GET** `/api/v1/support/tickets/changes`

Poll for ticket changes

```typescript
client.api.support.tickets.listChanges(options?: { since?: string; limit?: number }): Promise<ApiSupportTicketsListChangesResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `since` | `string` | No | query | `next_since` of the previous call |
| `limit` | `number` | No | query | Changed tickets per call; `has_more` is true when more are waiting |

**Returns:** `ApiSupportTicketsListChangesResponse`

**CLI:** `hoody support changes list`

---

### `listIterator`

**GET** `/api/v1/support/tickets`

List your support tickets (async iterator)

```typescript
client.api.support.tickets.listIterator(options?: { status?: "open" | "waiting_user" | "closed"; cursor?: string; limit?: number }): AsyncIterableIterator<NonNullable<NonNullable<ApiSupportTicketsListResponse['data']>['tickets']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `status` | `"open" \| "waiting_user" \| "closed"` | No | query | Only tickets in this status (open: waiting for support; waiting_user: support answered; closed). Omit for all. |
| `cursor` | `string` | No | query | `next_cursor` of the previous page |
| `limit` | `number` | No | query | Tickets per page |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiSupportTicketsListResponse['data']>['tickets']>[number]>`

---

### `reply`

**POST** `/api/v1/support/tickets/{id}/messages`

Reply to a support ticket

```typescript
client.api.support.tickets.reply(id: string, data: ApiSupportTicketsReplyRequest): Promise<ApiSupportTicketsReplyResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Ticket id |
| `data` | `ApiSupportTicketsReplyRequest` | Yes | body |  |

**Returns:** `ApiSupportTicketsReplyResponse`

---

## `client.api.users` (9 methods)

### `completeOnboardingMilestone`

**POST** `/api/v1/users/me/onboarding`

Mark an onboarding milestone as completed

```typescript
client.api.users.completeOnboardingMilestone(data: ApiUsersCompleteOnboardingMilestoneRequest): Promise<ApiUsersCompleteOnboardingMilestoneResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiUsersCompleteOnboardingMilestoneRequest` | Yes | body |  |

**Returns:** `ApiUsersCompleteOnboardingMilestoneResponse`

**CLI:** `hoody users onboardingmilestones complete`

---

### `get`

**GET** `/api/v1/users/{id}`

Get user by ID

```typescript
client.api.users.get(id: string): Promise<ApiUsersGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | User ID to retrieve |

**Returns:** `ApiUsersGetResponse`

**CLI:** `hoody users get`

---

### `getFreeTierStatus`

**GET** `/api/v1/users/me/free-tier-status`

Get free-tier claim status

```typescript
client.api.users.getFreeTierStatus(options?: { eligibility?: "full" }): Promise<ApiUsersGetFreeTierStatusResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `eligibility` | `"full"` | No | query | Include not_available and replacement_pending. Without this option both appear as pool_empty without automatic waiting. |

**Returns:** `ApiUsersGetFreeTierStatusResponse`

**CLI:** `hoody users freetier status`

---

### `listSecurityHistory`

**GET** `/api/v1/users/me/security-history`

Get your account security history

```typescript
client.api.users.listSecurityHistory(options?: { page?: number; limit?: number; include_failed?: boolean; include_security?: boolean }): Promise<ApiUsersListSecurityHistoryResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number |
| `limit` | `number` | No | query | Results per page |
| `include_failed` | `boolean` | No | query | Also return REJECTED sign-in attempts against this account. Opt-in: mixing them in by default would make failed attempts look like your own sessions. |
| `include_security` | `boolean` | No | query | Also return other account-security events already recorded for you: logout, 2FA enabled/disabled, OTP verification outcomes, backup-code regeneration. |

**Returns:** `ApiUsersListSecurityHistoryResponse`

**CLI:** `hoody users securityhistory list`

---

### `listSecurityHistoryAll`

**GET** `/api/v1/users/me/security-history`

Get your account security history (collect all pages)

```typescript
client.api.users.listSecurityHistoryAll(options?: { page?: number; limit?: number; include_failed?: boolean; include_security?: boolean }): Promise<NonNullable<ApiUsersListSecurityHistoryResponse['data']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number |
| `limit` | `number` | No | query | Results per page |
| `include_failed` | `boolean` | No | query | Also return REJECTED sign-in attempts against this account. Opt-in: mixing them in by default would make failed attempts look like your own sessions. |
| `include_security` | `boolean` | No | query | Also return other account-security events already recorded for you: logout, 2FA enabled/disabled, OTP verification outcomes, backup-code regeneration. |

**Returns:** `NonNullable<ApiUsersListSecurityHistoryResponse['data']>[number][]`

---

### `listSecurityHistoryIterator`

**GET** `/api/v1/users/me/security-history`

Get your account security history (async iterator)

```typescript
client.api.users.listSecurityHistoryIterator(options?: { page?: number; limit?: number; include_failed?: boolean; include_security?: boolean }): AsyncIterableIterator<NonNullable<ApiUsersListSecurityHistoryResponse['data']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number |
| `limit` | `number` | No | query | Results per page |
| `include_failed` | `boolean` | No | query | Also return REJECTED sign-in attempts against this account. Opt-in: mixing them in by default would make failed attempts look like your own sessions. |
| `include_security` | `boolean` | No | query | Also return other account-security events already recorded for you: logout, 2FA enabled/disabled, OTP verification outcomes, backup-code regeneration. |

**Returns:** `AsyncIterableIterator<NonNullable<ApiUsersListSecurityHistoryResponse['data']>[number]>`

---

### `redeemInvite`

**POST** `/api/v1/users/me/redeem-invite`

Redeem an invite code

```typescript
client.api.users.redeemInvite(data: ApiUsersRedeemInviteRequest, options?: { eligibility?: "full" }): Promise<ApiUsersRedeemInviteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiUsersRedeemInviteRequest` | Yes | body |  |
| `eligibility` | `"full"` | No | query | Include not_available and replacement_pending. Without this option both appear as pool_empty without automatic waiting. |

**Returns:** `ApiUsersRedeemInviteResponse`

**CLI:** `hoody users invites redeem`

---

### `retrySetup`

**POST** `/api/v1/users/me/retry-setup`

Retry free-tier account setup

```typescript
client.api.users.retrySetup(data: ApiUsersRetrySetupRequest): Promise<ApiUsersRetrySetupResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiUsersRetrySetupRequest` | Yes | body |  |

**Returns:** `ApiUsersRetrySetupResponse`

**CLI:** `hoody users setup retry`

---

### `update`

**PUT** `/api/v1/users/{id}`

Update user profile

```typescript
client.api.users.update(id: string, data: ApiUsersUpdateRequest): Promise<ApiUsersUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | User ID to update |
| `data` | `ApiUsersUpdateRequest` | Yes | body |  |

**Returns:** `ApiUsersUpdateResponse`

**CLI:** `hoody users update`

---

## `client.api.vault` (8 methods)

### `clear`

**DELETE** `/api/v1/vault`

Clear the vault of the current realm

```typescript
client.api.vault.clear(options?: { realm_id?: string }): Promise<ApiVaultClearResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |

**Returns:** `ApiVaultClearResponse`

**CLI:** `hoody vault clear`

---

### `delete`

**DELETE** `/api/v1/vault/keys/{key}`

Delete vault key

```typescript
client.api.vault.delete(key: string, options?: { realm_id?: string }): Promise<ApiVaultDeleteResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `key` | `string` | Yes | path | Vault key name (alphanumeric, dots, underscores, hyphens) |
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |

**Returns:** `ApiVaultDeleteResponse`

**CLI:** `hoody vault delete`

---

### `get`

**GET** `/api/v1/vault/keys/{key}`

Get vault key

```typescript
client.api.vault.get(key: string, options?: { realm_id?: string; if_missing?: "empty" }): Promise<ApiVaultGetResponse & { etag?: string }>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `key` | `string` | Yes | path | Vault key name (alphanumeric, dots, underscores, hyphens) |
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |
| `if_missing` | `"empty"` | No | query | Send `empty` to get a 200 answer with `value: null` and no ETag header, instead of a 404, when the key does not exist. |

**Returns:** `ApiVaultGetResponse & { etag?: string }`

**CLI:** `hoody vault get`

---

### `getStats`

**GET** `/api/v1/vault/stats`

Get vault statistics

```typescript
client.api.vault.getStats(options?: { realm_id?: string }): Promise<ApiVaultGetStatsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |

**Returns:** `ApiVaultGetStatsResponse`

**CLI:** `hoody vault stats`

---

### `list`

**GET** `/api/v1/vault/keys`

List vault keys

```typescript
client.api.vault.list(options?: { realm_id?: string; limit?: number; cursor?: string }): Promise<ApiVaultListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |
| `limit` | `number` | No | query | Keys per page (at most 1000). A page also ends early once it holds about 4 MiB of key names and metadata. |
| `cursor` | `string` | No | query | `next_cursor` of the previous page: the listing continues with the keys after it. |

**Returns:** `ApiVaultListResponse`

**CLI:** `hoody vault list`

---

### `listAll`

**GET** `/api/v1/vault/keys`

List vault keys (collect all pages)

```typescript
client.api.vault.listAll(options?: { realm_id?: string; limit?: number; cursor?: string }): Promise<ApiVaultListResponse['data'][number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |
| `limit` | `number` | No | query | Keys per page (at most 1000). A page also ends early once it holds about 4 MiB of key names and metadata. |
| `cursor` | `string` | No | query | `next_cursor` of the previous page: the listing continues with the keys after it. |

**Returns:** `ApiVaultListResponse['data'][number][]`

---

### `listIterator`

**GET** `/api/v1/vault/keys`

List vault keys (async iterator)

```typescript
client.api.vault.listIterator(options?: { realm_id?: string; limit?: number; cursor?: string }): AsyncIterableIterator<ApiVaultListResponse['data'][number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |
| `limit` | `number` | No | query | Keys per page (at most 1000). A page also ends early once it holds about 4 MiB of key names and metadata. |
| `cursor` | `string` | No | query | `next_cursor` of the previous page: the listing continues with the keys after it. |

**Returns:** `AsyncIterableIterator<ApiVaultListResponse['data'][number]>`

---

### `set`

**PUT** `/api/v1/vault/keys/{key}`

Set vault key

```typescript
client.api.vault.set(key: string, data: ApiVaultSetRequest, options?: { realm_id?: string; ifMatch?: string; ifNoneMatch?: "*" }): Promise<ApiVaultSetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `key` | `string` | Yes | path | Vault key name (alphanumeric, dots, underscores, hyphens) |
| `data` | `ApiVaultSetRequest` | Yes | body |  |
| `realm_id` | `string` | No | query | Target a specific realm (24-char hex). When omitted and not on a realm subdomain, defaults to global scope (realm_id = ""). Case-insensitive: uppercase is normalized to lowercase. |
| `ifMatch` | `string` | No | header | Save only over the version you read: the ETag from an earlier GET or PUT of this key. If the key as stored now no longer matches it (value, metadata or millisecond timestamps), or no longer exists, the answer is 412 PRECONDITION_FAILED and nothing is saved. `*` matches any existing version. |
| `ifNoneMatch` | `"*"` | No | header | Send `*` to create the key only if it does not exist yet. If it exists, the answer is 412 PRECONDITION_FAILED and nothing is saved. |

**Returns:** `ApiVaultSetResponse`

**CLI:** `hoody vault set`

---

## `client.api.wallet` (6 methods)

### `getBalances`

**GET** `/api/v1/wallet/balances`

Get aggregate balances (general + AI)

```typescript
client.api.wallet.getBalances(): Promise<ApiWalletGetBalancesResponse>
```

**Returns:** `ApiWalletGetBalancesResponse`

**CLI:** `hoody wallet balances get`

---

### `getGeneralBalance`

**GET** `/api/v1/wallet/balances/general`

Get general balance only

```typescript
client.api.wallet.getGeneralBalance(): Promise<ApiWalletGetGeneralBalanceResponse>
```

**Returns:** `ApiWalletGetGeneralBalanceResponse`

**CLI:** `hoody wallet balances general get`

---

### `getTransaction`

**GET** `/api/v1/wallet/transactions/{id}`

Get transaction by ID

```typescript
client.api.wallet.getTransaction(id: string): Promise<ApiWalletGetTransactionResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiWalletGetTransactionResponse`

**CLI:** `hoody wallet transactions get`

---

### `listTransactions`

**GET** `/api/v1/wallet/transactions`

List transactions

```typescript
client.api.wallet.listTransactions(options?: { page?: number; limit?: number; sort_by?: "id" | "transaction_type" | "status" | "amount" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; filter?: string; purchases_only?: boolean; document_status?: "missing" | "issued" }): Promise<ApiWalletListTransactionsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number, starting from 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `sort_by` | `"id" \| "transaction_type" \| "status" \| "amount" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `filter` | `string` | No | query | Optional JSON object of field filters, e.g. `{"status":"completed"}` or `{"amount":{"gte":10}}`. A plain value matches exactly; an object applies operators `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `like` (case-insensitive substring; `%` and `_` in the value are wildcards) and `in` (array, at most 100 values). Fields: `transaction_type`, `status`, `amount`, `currency`, `reason`, `created_at`, `updated_at`. Any other field or operator, a value that is not a string, number, boolean or null, or a `filter` that is not a JSON object is rejected with 400. |
| `purchases_only` | `boolean` | No | query | Only recognised purchases (server time, plans, AI balance, computer images, domains). |
| `document_status` | `"missing" \| "issued"` | No | query | Only recognised purchases that have (`issued`) or lack (`missing`) a billing document. Implies `purchases_only`. |

**Returns:** `ApiWalletListTransactionsResponse`

**CLI:** `hoody wallet transactions list`

---

### `listTransactionsAll`

**GET** `/api/v1/wallet/transactions`

List transactions (collect all pages)

```typescript
client.api.wallet.listTransactionsAll(options?: { page?: number; limit?: number; sort_by?: "id" | "transaction_type" | "status" | "amount" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; filter?: string; purchases_only?: boolean; document_status?: "missing" | "issued" }): Promise<NonNullable<NonNullable<ApiWalletListTransactionsResponse['data']>['transactions']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number, starting from 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `sort_by` | `"id" \| "transaction_type" \| "status" \| "amount" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `filter` | `string` | No | query | Optional JSON object of field filters, e.g. `{"status":"completed"}` or `{"amount":{"gte":10}}`. A plain value matches exactly; an object applies operators `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `like` (case-insensitive substring; `%` and `_` in the value are wildcards) and `in` (array, at most 100 values). Fields: `transaction_type`, `status`, `amount`, `currency`, `reason`, `created_at`, `updated_at`. Any other field or operator, a value that is not a string, number, boolean or null, or a `filter` that is not a JSON object is rejected with 400. |
| `purchases_only` | `boolean` | No | query | Only recognised purchases (server time, plans, AI balance, computer images, domains). |
| `document_status` | `"missing" \| "issued"` | No | query | Only recognised purchases that have (`issued`) or lack (`missing`) a billing document. Implies `purchases_only`. |

**Returns:** `NonNullable<NonNullable<ApiWalletListTransactionsResponse['data']>['transactions']>[number][]`

---

### `listTransactionsIterator`

**GET** `/api/v1/wallet/transactions`

List transactions (async iterator)

```typescript
client.api.wallet.listTransactionsIterator(options?: { page?: number; limit?: number; sort_by?: "id" | "transaction_type" | "status" | "amount" | "created_at" | "updated_at"; sort_order?: "asc" | "desc"; filter?: string; purchases_only?: boolean; document_status?: "missing" | "issued" }): AsyncIterableIterator<NonNullable<NonNullable<ApiWalletListTransactionsResponse['data']>['transactions']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number, starting from 1. |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `sort_by` | `"id" \| "transaction_type" \| "status" \| "amount" \| "created_at" \| "updated_at"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `filter` | `string` | No | query | Optional JSON object of field filters, e.g. `{"status":"completed"}` or `{"amount":{"gte":10}}`. A plain value matches exactly; an object applies operators `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `like` (case-insensitive substring; `%` and `_` in the value are wildcards) and `in` (array, at most 100 values). Fields: `transaction_type`, `status`, `amount`, `currency`, `reason`, `created_at`, `updated_at`. Any other field or operator, a value that is not a string, number, boolean or null, or a `filter` that is not a JSON object is rejected with 400. |
| `purchases_only` | `boolean` | No | query | Only recognised purchases (server time, plans, AI balance, computer images, domains). |
| `document_status` | `"missing" \| "issued"` | No | query | Only recognised purchases that have (`issued`) or lack (`missing`) a billing document. Implies `purchases_only`. |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiWalletListTransactionsResponse['data']>['transactions']>[number]>`

---

## `client.api.wallet.billingProfile` (2 methods)

### `get`

**GET** `/api/v1/wallet/billing-profile`

Get your billing details

```typescript
client.api.wallet.billingProfile.get(): Promise<ApiWalletBillingProfileGetResponse>
```

**Returns:** `ApiWalletBillingProfileGetResponse`

**CLI:** `hoody wallet billingprofile get`

---

### `update`

**PATCH** `/api/v1/wallet/billing-profile`

Save or clear your billing details

```typescript
client.api.wallet.billingProfile.update(data: ApiWalletBillingProfileUpdateRequest): Promise<ApiWalletBillingProfileUpdateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiWalletBillingProfileUpdateRequest` | Yes | body |  |

**Returns:** `ApiWalletBillingProfileUpdateResponse`

**CLI:** `hoody wallet billingprofile update`

---

## `client.api.wallet.credits` (5 methods)

### `get`

**GET** `/api/v1/wallet/balances/ai`

Get AI balance (limit, usage, remaining)

```typescript
client.api.wallet.credits.get(): Promise<ApiWalletCreditsGetResponse>
```

**Returns:** `ApiWalletCreditsGetResponse`

**CLI:** `hoody wallet credits get`

---

### `listFees`

**GET** `/api/v1/wallet/ai-fee-history`

Get AI credit fee history

```typescript
client.api.wallet.credits.listFees(options?: { page?: number; limit?: number; sort_by?: "created_at" | "amount" | "transaction_id"; sort_order?: "asc" | "desc" }): Promise<ApiWalletCreditsListFeesResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query |  |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `sort_by` | `"created_at" \| "amount" \| "transaction_id"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `ApiWalletCreditsListFeesResponse`

**CLI:** `hoody wallet credits fees list`

---

### `listFeesAll`

**GET** `/api/v1/wallet/ai-fee-history`

Get AI credit fee history (collect all pages)

```typescript
client.api.wallet.credits.listFeesAll(options?: { page?: number; limit?: number; sort_by?: "created_at" | "amount" | "transaction_id"; sort_order?: "asc" | "desc" }): Promise<NonNullable<NonNullable<ApiWalletCreditsListFeesResponse['data']>['fees']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query |  |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `sort_by` | `"created_at" \| "amount" \| "transaction_id"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `NonNullable<NonNullable<ApiWalletCreditsListFeesResponse['data']>['fees']>[number][]`

---

### `listFeesIterator`

**GET** `/api/v1/wallet/ai-fee-history`

Get AI credit fee history (async iterator)

```typescript
client.api.wallet.credits.listFeesIterator(options?: { page?: number; limit?: number; sort_by?: "created_at" | "amount" | "transaction_id"; sort_order?: "asc" | "desc" }): AsyncIterableIterator<NonNullable<NonNullable<ApiWalletCreditsListFeesResponse['data']>['fees']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query |  |
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `sort_by` | `"created_at" \| "amount" \| "transaction_id"` | No | query |  |
| `sort_order` | `"asc" \| "desc"` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiWalletCreditsListFeesResponse['data']>['fees']>[number]>`

---

### `transfer`

**POST** `/api/v1/wallet/transfers`

Transfer from general balance to AI credits

```typescript
client.api.wallet.credits.transfer(data: ApiWalletCreditsTransferRequest): Promise<ApiWalletCreditsTransferResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiWalletCreditsTransferRequest` | Yes | body |  |

**Returns:** `ApiWalletCreditsTransferResponse`

**CLI:** `hoody wallet credits transfer`

---

## `client.api.wallet.invoices` (7 methods)

### `create`

**POST** `/api/v1/wallet/invoices/generate/{id}`

Create the document for a past transaction

```typescript
client.api.wallet.invoices.create(id: string, options?: { expected_profile_version?: number }): Promise<ApiWalletInvoicesCreateResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Wallet transaction ID. |
| `expected_profile_version` | `number` | No | query | The billing details revision you reviewed (0 when none are saved). Checked only when a new document is created. |

**Returns:** `ApiWalletInvoicesCreateResponse`

**CLI:** `hoody wallet invoices create`

---

### `download`

**GET** `/api/v1/wallet/invoices/{id}/pdf`

Download a billing document as PDF

```typescript
client.api.wallet.invoices.download(id: string): Promise<ApiResponse<ArrayBuffer>>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Document ID. |

**Returns:** `ApiResponse<ArrayBuffer>`

**CLI:** `hoody wallet invoices download`

---

### `get`

**GET** `/api/v1/wallet/invoices/{id}`

Get a billing document

```typescript
client.api.wallet.invoices.get(id: string): Promise<ApiWalletInvoicesGetResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Document ID. |

**Returns:** `ApiWalletInvoicesGetResponse`

**CLI:** `hoody wallet invoices get`

---

### `list`

**GET** `/api/v1/wallet/invoices/`

List billing documents

```typescript
client.api.wallet.invoices.list(options?: { page?: number; limit?: number; sort_by?: string; sort_order?: "asc" | "desc"; filter?: string; document_kind?: "invoice" | "wallet_receipt" | "credit_note" | "credit_advice" | "legacy" }): Promise<ApiWalletInvoicesListResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of documents to return per page - maximum 100 |
| `sort_by` | `string` | No | query | Field to sort by. One of: id, invoice_number, status, amount, currency, issue_date, due_date, paid_date, created_at, updated_at, user_id, transaction_id, document_kind. Unrecognised values fall back to created_at. Ties are ordered by id. |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `filter` | `string` | No | query | JSON object string filtering by the sortable fields, e.g. {"status":"paid"} or {"amount":{"gte":10}}. Operators: eq, ne, gt, gte, lt, lte, like, in. Unknown fields or operators are rejected with 400. |
| `document_kind` | `"invoice" \| "wallet_receipt" \| "credit_note" \| "credit_advice" \| "legacy"` | No | query | Only documents of this kind: `invoice` (a purchase), `wallet_receipt` (a wallet top-up), `credit_note` (a refund), `credit_advice` (a credit) or `legacy` (older documents). |

**Returns:** `ApiWalletInvoicesListResponse`

**CLI:** `hoody wallet invoices list`

---

### `listAll`

**GET** `/api/v1/wallet/invoices/`

List billing documents (collect all pages)

```typescript
client.api.wallet.invoices.listAll(options?: { page?: number; limit?: number; sort_by?: string; sort_order?: "asc" | "desc"; filter?: string; document_kind?: "invoice" | "wallet_receipt" | "credit_note" | "credit_advice" | "legacy" }): Promise<NonNullable<NonNullable<ApiWalletInvoicesListResponse['data']>['invoices']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of documents to return per page - maximum 100 |
| `sort_by` | `string` | No | query | Field to sort by. One of: id, invoice_number, status, amount, currency, issue_date, due_date, paid_date, created_at, updated_at, user_id, transaction_id, document_kind. Unrecognised values fall back to created_at. Ties are ordered by id. |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `filter` | `string` | No | query | JSON object string filtering by the sortable fields, e.g. {"status":"paid"} or {"amount":{"gte":10}}. Operators: eq, ne, gt, gte, lt, lte, like, in. Unknown fields or operators are rejected with 400. |
| `document_kind` | `"invoice" \| "wallet_receipt" \| "credit_note" \| "credit_advice" \| "legacy"` | No | query | Only documents of this kind: `invoice` (a purchase), `wallet_receipt` (a wallet top-up), `credit_note` (a refund), `credit_advice` (a credit) or `legacy` (older documents). |

**Returns:** `NonNullable<NonNullable<ApiWalletInvoicesListResponse['data']>['invoices']>[number][]`

---

### `listIterator`

**GET** `/api/v1/wallet/invoices/`

List billing documents (async iterator)

```typescript
client.api.wallet.invoices.listIterator(options?: { page?: number; limit?: number; sort_by?: string; sort_order?: "asc" | "desc"; filter?: string; document_kind?: "invoice" | "wallet_receipt" | "credit_note" | "credit_advice" | "legacy" }): AsyncIterableIterator<NonNullable<NonNullable<ApiWalletInvoicesListResponse['data']>['invoices']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `page` | `number` | No | query | Page number for pagination - starts from 1 |
| `limit` | `number` | No | query | Number of documents to return per page - maximum 100 |
| `sort_by` | `string` | No | query | Field to sort by. One of: id, invoice_number, status, amount, currency, issue_date, due_date, paid_date, created_at, updated_at, user_id, transaction_id, document_kind. Unrecognised values fall back to created_at. Ties are ordered by id. |
| `sort_order` | `"asc" \| "desc"` | No | query |  |
| `filter` | `string` | No | query | JSON object string filtering by the sortable fields, e.g. {"status":"paid"} or {"amount":{"gte":10}}. Operators: eq, ne, gt, gte, lt, lte, like, in. Unknown fields or operators are rejected with 400. |
| `document_kind` | `"invoice" \| "wallet_receipt" \| "credit_note" \| "credit_advice" \| "legacy"` | No | query | Only documents of this kind: `invoice` (a purchase), `wallet_receipt` (a wallet top-up), `credit_note` (a refund), `credit_advice` (a credit) or `legacy` (older documents). |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiWalletInvoicesListResponse['data']>['invoices']>[number]>`

---

### `reissue`

**POST** `/api/v1/wallet/invoices/{id}/reissue`

Replace an invoice with one showing your billing details

```typescript
client.api.wallet.invoices.reissue(id: string, data: ApiWalletInvoicesReissueRequest): Promise<ApiWalletInvoicesReissueResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path | Document ID. |
| `data` | `ApiWalletInvoicesReissueRequest` | Yes | body |  |

**Returns:** `ApiWalletInvoicesReissueResponse`

**CLI:** `hoody wallet invoices reissue`

---

## `client.api.wallet.payments` (11 methods)

### `createCardCheckout`

**POST** `/api/v1/wallet/payments/card/checkout`

Start a card payment (card checkout)

```typescript
client.api.wallet.payments.createCardCheckout(data: ApiWalletPaymentsCreateCardCheckoutRequest): Promise<ApiWalletPaymentsCreateCardCheckoutResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiWalletPaymentsCreateCardCheckoutRequest` | Yes | body |  |

**Returns:** `ApiWalletPaymentsCreateCardCheckoutResponse`

**CLI:** `hoody wallet payments card checkout create`

---

### `createCryptoInvoice`

**POST** `/api/v1/wallet/payments/crypto/invoice`

Start a crypto payment (hosted invoice)

```typescript
client.api.wallet.payments.createCryptoInvoice(data: ApiWalletPaymentsCreateCryptoInvoiceRequest): Promise<ApiWalletPaymentsCreateCryptoInvoiceResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `data` | `ApiWalletPaymentsCreateCryptoInvoiceRequest` | Yes | body |  |

**Returns:** `ApiWalletPaymentsCreateCryptoInvoiceResponse`

**CLI:** `hoody wallet payments crypto invoices create`

---

### `getAvailability`

**GET** `/api/v1/wallet/payment-availability`

Get top-up payment availability (providers, bounds, AI transfer fee)

```typescript
client.api.wallet.payments.getAvailability(): Promise<ApiWalletPaymentsGetAvailabilityResponse>
```

**Returns:** `ApiWalletPaymentsGetAvailabilityResponse`

**CLI:** `hoody wallet payments availability get`

---

### `getCardIntent`

**GET** `/api/v1/wallet/payments/card/intents/{id}`

Get a card payment intent

```typescript
client.api.wallet.payments.getCardIntent(id: string): Promise<ApiWalletPaymentsGetCardIntentResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiWalletPaymentsGetCardIntentResponse`

**CLI:** `hoody wallet payments card intents get`

---

### `getCryptoIntent`

**GET** `/api/v1/wallet/payments/crypto/intents/{id}`

Get a crypto payment intent

```typescript
client.api.wallet.payments.getCryptoIntent(id: string): Promise<ApiWalletPaymentsGetCryptoIntentResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `id` | `string` | Yes | path |  |

**Returns:** `ApiWalletPaymentsGetCryptoIntentResponse`

**CLI:** `hoody wallet payments crypto intents get`

---

### `listCardIntents`

**GET** `/api/v1/wallet/payments/card/intents`

List card payment intents

```typescript
client.api.wallet.payments.listCardIntents(options?: { limit?: number; offset?: number }): Promise<ApiWalletPaymentsListCardIntentsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `offset` | `number` | No | query |  |

**Returns:** `ApiWalletPaymentsListCardIntentsResponse`

**CLI:** `hoody wallet payments card intents list`

---

### `listCardIntentsAll`

**GET** `/api/v1/wallet/payments/card/intents`

List card payment intents (collect all pages)

```typescript
client.api.wallet.payments.listCardIntentsAll(options?: { limit?: number; offset?: number }): Promise<NonNullable<NonNullable<ApiWalletPaymentsListCardIntentsResponse['data']>['intents']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `offset` | `number` | No | query |  |

**Returns:** `NonNullable<NonNullable<ApiWalletPaymentsListCardIntentsResponse['data']>['intents']>[number][]`

---

### `listCardIntentsIterator`

**GET** `/api/v1/wallet/payments/card/intents`

List card payment intents (async iterator)

```typescript
client.api.wallet.payments.listCardIntentsIterator(options?: { limit?: number; offset?: number }): AsyncIterableIterator<NonNullable<NonNullable<ApiWalletPaymentsListCardIntentsResponse['data']>['intents']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `offset` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiWalletPaymentsListCardIntentsResponse['data']>['intents']>[number]>`

---

### `listCryptoIntents`

**GET** `/api/v1/wallet/payments/crypto/intents`

List crypto payment intents

```typescript
client.api.wallet.payments.listCryptoIntents(options?: { limit?: number; offset?: number }): Promise<ApiWalletPaymentsListCryptoIntentsResponse>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `offset` | `number` | No | query |  |

**Returns:** `ApiWalletPaymentsListCryptoIntentsResponse`

**CLI:** `hoody wallet payments crypto intents list`

---

### `listCryptoIntentsAll`

**GET** `/api/v1/wallet/payments/crypto/intents`

List crypto payment intents (collect all pages)

```typescript
client.api.wallet.payments.listCryptoIntentsAll(options?: { limit?: number; offset?: number }): Promise<NonNullable<NonNullable<ApiWalletPaymentsListCryptoIntentsResponse['data']>['intents']>[number][]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `offset` | `number` | No | query |  |

**Returns:** `NonNullable<NonNullable<ApiWalletPaymentsListCryptoIntentsResponse['data']>['intents']>[number][]`

---

### `listCryptoIntentsIterator`

**GET** `/api/v1/wallet/payments/crypto/intents`

List crypto payment intents (async iterator)

```typescript
client.api.wallet.payments.listCryptoIntentsIterator(options?: { limit?: number; offset?: number }): AsyncIterableIterator<NonNullable<NonNullable<ApiWalletPaymentsListCryptoIntentsResponse['data']>['intents']>[number]>
```

| Parameter | Type | Required | Location | Description |
|-----------|------|----------|----------|-------------|
| `limit` | `number` | No | query | Items per page, 1 to 100. Default 20. |
| `offset` | `number` | No | query |  |

**Returns:** `AsyncIterableIterator<NonNullable<NonNullable<ApiWalletPaymentsListCryptoIntentsResponse['data']>['intents']>[number]>`

---


*Auto-generated by `generate-reference.ts`. Do not edit manually.*
