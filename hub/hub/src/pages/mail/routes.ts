// The Email page's routes: the Hoody API's /mail routes this page calls, one declaration per endpoint (contract.test.ts
// holds each to the API's own route). Not declared, because no screen calls them: the latest sign-in code of a mailbox,
// the one-address opt-out check, and the PATCH forms of the subdomain, AI filter and auto-reply writes (the page writes
// those with PUT).
//
// Where each goes:
//   - account-wide routes (subdomain, domains writes, hooks, forwarding, account sender rules) go to the base host
//     (`scope: 'base'` + `baseOnly`). In a token session pinned to a realm core refuses them unsent
//     (TOKEN_SESSION_REFUSED); the page hides those screens there.
//   - mailbox routes follow the shown realm (`scope: 'realm'`): on a realm host only that realm's mailboxes show.
//   - creates carry an Idempotency-Key (`idem`), so Check again can find what a lost answer made.
//   - routes that may take the second factor list `otp_code` in their body (and OTP_REQUIRED / INVALID_OTP_CODE in their codes); core's 2FA
//     prompt fills it. Mail pointed at a mailbox shared with a project asks for it: the account's default mailbox, a domain's catch-all
//     target and a new address on it; so does a change of a domain's or a mailbox's realms.
//   - byte routes (the .eml, attachments, export download) and the attachment upload go through core's
//     downloadApi / uploadApi, never api().
import { defineRoute } from '@core';

const ANY = ['ACCOUNT_BANNED', 'INSUFFICIENT_PERMISSIONS', 'MAIL_UNAVAILABLE'] as const;
const LIMITS = ['MAIL_LIMIT_REACHED', 'MAIL_FEATURE_NOT_INCLUDED'] as const;
const NAMES = ['MAIL_ADDRESS_UNAVAILABLE', 'MAIL_NAME_ACCOUNT_SCOPE', 'MAIL_PLATFORM_DOMAIN_NOT_AVAILABLE'] as const;
const IDEM = ['IDEMPOTENCY_KEY_INVALID', 'IDEMPOTENCY_KEY_REUSED', 'IDEMPOTENCY_REQUEST_IN_PROGRESS'] as const;
// MAIL_FEATURE_NOT_INCLUDED: sending is not in the sender's own plan or the mailbox owner's (both are checked).
const SEND = [
  'MAIL_SEND_LIMIT_REACHED', 'MAIL_FEATURE_NOT_INCLUDED', 'MAIL_TOO_MANY_RECIPIENTS','MAIL_MESSAGE_TOO_LARGE', 'MAIL_STORAGE_FULL', 'MAIL_SENDING_SUSPENDED',
  'MAIL_INTERNAL_ONLY', 'MAIL_REPLY_ONLY', 'MAIL_EXTERNAL_SENDING_NOT_AVAILABLE', 'MAIL_ALL_RECIPIENTS_OPTED_OUT', 'MAIL_FROM_NOT_ALLOWED',
  'MAIL_DOMAIN_NOT_VERIFIED', 'MAIL_SETTINGS_SYNCING', ...IDEM,
] as const;
const OTP = ['OTP_REQUIRED', 'INVALID_OTP_CODE'] as const;
const FWD = ['MAIL_FORWARDING_SUSPENDED', 'MAIL_FORWARDING_NOT_AVAILABLE', 'MAIL_DESTINATION_REFUSED', 'MAIL_DESTINATION_UNCONFIRMED', 'MAIL_FORWARD_LOOP'] as const;

/** 25 MiB cap of key 15 at its hard bound, times the 4/3 of base64: a byte read never holds more. */
const BYTES_MAX = 64 * 1024 * 1024;

export const routes = {
  // ── Account and usage ──
  account: defineRoute({ method: 'GET', path: '/mail/account', scope: 'base', baseOnly: true, codes: [...ANY] }),
  /** idempotent by itself (it creates the mail account once). */
  activate: defineRoute({ method: 'POST', path: '/mail/account/activate', scope: 'base', baseOnly: true, body: ['subdomain_label', 'platform_domain_id'], codes: [...NAMES, ...LIMITS, ...ANY] }),
  subdomainSet: defineRoute({
    method: 'PUT', path: '/mail/account/subdomain', scope: 'base', baseOnly: true, query: ['with_mailboxes', 'mailbox_ids'], body: ['label', 'platform_domain_id', 'otp_code'],
    codes: ['MAIL_DOMAIN_IN_USE', 'MAIL_SUBDOMAIN_CHANGE_TOO_SOON', ...NAMES, ...LIMITS, ...OTP, ...ANY],
    // The mailboxes on the name now, when they are not the ones the person confirmed: the confirm shows them again.
    keepDataOn: { MAIL_DOMAIN_IN_USE: { mailbox_ids: 'ids' } },
  }),
  subdomainRemove: defineRoute({ method: 'DELETE', path: '/mail/account/subdomain', scope: 'base', baseOnly: true, query: ['with_mailboxes', 'mailbox_ids'], codes: ['MAIL_DOMAIN_IN_USE', ...ANY], keepDataOn: { MAIL_DOMAIN_IN_USE: { mailbox_ids: 'ids' } } }),
  accountSet: defineRoute({ method: 'PATCH', path: '/mail/account', scope: 'base', baseOnly: true, body: ['default_mailbox_id', 'subdomain_catch_all', 'otp_code'], codes: [...LIMITS, ...OTP, ...ANY] }),
  /** the single source of limits and use. */
  usage: defineRoute({ method: 'GET', path: '/mail/usage', scope: 'realm', codes: [...ANY] }),
  // The cheap counts are core's mailSummaryRoute (core/mail-summary.ts), read through useMailSummary.
  /** read only, claims nothing. */
  subdomainCheck: defineRoute({ method: 'GET', path: '/mail/account/subdomain/check', scope: 'base', baseOnly: true, query: ['label', 'platform_domain_id'], codes: [...ANY] }),
  platformDomains: defineRoute({ method: 'GET', path: '/mail/platform-domains', scope: 'realm', codes: [...ANY] }),

  // ── Domains ──
  domains: defineRoute({ method: 'GET', path: '/mail/domains', scope: 'realm', query: ['state', 'sort', 'cursor'], codes: [...ANY] }),
  /** the same list on the base host: every domain of the account, whichever realm is shown (a realm host lists only
   *  the domains that carry its realm). */
  domainsAccount: defineRoute({ method: 'GET', path: '/mail/domains', scope: 'base', baseOnly: true, query: ['cursor'], codes: [...ANY] }),
  domainAdd: defineRoute({
    method: 'POST', path: '/mail/domains', scope: 'base', baseOnly: true, idem: 'Idempotency-Key', body: ['name', 'realm_ids'],
    codes: ['MAIL_DOMAIN_NOT_CLAIMABLE', ...LIMITS, ...IDEM, ...ANY],
  }),
  domain: defineRoute({ method: 'GET', path: '/mail/domains/:id', scope: 'realm', codes: [...ANY] }),
  /** at most once a minute per domain (429 + Retry-After). */
  domainCheck: defineRoute({ method: 'POST', path: '/mail/domains/:id/check', scope: 'base', baseOnly: true, body: [], codes: ['MAIL_CHECK_TOO_SOON', ...ANY] }),
  domainSet: defineRoute({
    method: 'PATCH', path: '/mail/domains/:id', scope: 'base', baseOnly: true, body: ['catch_all_enabled', 'catch_all_mailbox_id', 'realm_ids', 'otp_code'],
    codes: ['MAIL_DOMAIN_NOT_VERIFIED', ...LIMITS, ...OTP, ...ANY],
  }),
  domainRemove: defineRoute({ method: 'DELETE', path: '/mail/domains/:id', scope: 'base', baseOnly: true, query: ['with_mailboxes', 'mailbox_ids'], codes: ['MAIL_DOMAIN_IN_USE', ...ANY], keepDataOn: { MAIL_DOMAIN_IN_USE: { mailbox_ids: 'ids' } } }),

  // ── Mailboxes and addresses ──
  mailboxes: defineRoute({ method: 'GET', path: '/mail/mailboxes', scope: 'realm', query: ['domain_id', 'q', 'shared', 'sort', 'cursor', 'limit'], codes: [...ANY] }),
  mailboxAdd: defineRoute({
    method: 'POST', path: '/mail/mailboxes', scope: 'realm', idem: 'Idempotency-Key',
    body: ['local_part', 'domain', 'platform_domain_id', 'domain_id', 'display_name', 'realm_ids'],
    codes: ['MAIL_DOMAIN_NOT_VERIFIED', 'MAIL_INVALID', ...NAMES, ...LIMITS, ...IDEM, ...ANY],
    // Which field the API could not take (the name, when it breaks the rule for new names): the drawer says the rule.
    // A count refusal's limit, plan, the plan that unlocks it and the ceiling: a free server's plan with more mailboxes
    // says to get the free one; only a ceiling of zero says a server is needed for a mailbox at all.
    keepDataOn: { MAIL_INVALID: { field: 'key' }, MAIL_LIMIT_REACHED: { limit: 'key', tier: 'key', unlocked_by: 'key', max: 'count' } },
  }),
  mailbox: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id', scope: 'realm', codes: [...ANY] }),
  /** realm_ids and project_id go to the base host (core MEMBERSHIP); a non-null project_id or a change of realms may take the second factor. */
  mailboxSet: defineRoute({
    method: 'PATCH', path: '/mail/mailboxes/:id', scope: 'realm',
    body: ['display_name', 'signature_text', 'retention_days', 'trash_days', 'plus_addressing', 'realm_ids', 'project_id', 'if_revision', 'otp_code'],
    codes: ['MAIL_MAILBOX_CHANGED', ...LIMITS, ...OTP, ...ANY],
  }),
  mailboxRemove: defineRoute({ method: 'DELETE', path: '/mail/mailboxes/:id', scope: 'realm', codes: [...ANY] }),
  mailboxRestore: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/restore', scope: 'realm', body: ['otp_code'], codes: ['MAIL_ADDRESS_UNAVAILABLE', ...LIMITS, ...OTP, ...ANY] }),
  addresses: defineRoute({ method: 'GET', path: '/mail/addresses', scope: 'realm', query: ['mailbox_id', 'kind', 'state', 'sort', 'cursor', 'limit'], codes: [...ANY] }),
  addressAdd: defineRoute({
    method: 'POST', path: '/mail/addresses', scope: 'realm', idem: 'Idempotency-Key',
    body: ['mailbox_id', 'kind', 'local_part', 'domain', 'platform_domain_id', 'domain_id', 'note', 'expires_at', 'otp_code'],
    codes: ['MAIL_INVALID', ...NAMES, ...LIMITS, ...IDEM, ...OTP, ...ANY],
    // As for a new mailbox: the field the API could not take, so the drawer says the name rule.
    keepDataOn: { MAIL_INVALID: { field: 'key' } },
  }),
  addressSet: defineRoute({ method: 'PATCH', path: '/mail/addresses/:id', scope: 'realm', body: ['note', 'state', 'expires_at', 'otp_code'], codes: [...OTP, ...ANY] }),
  /** burn, for good. */
  addressBurn: defineRoute({ method: 'DELETE', path: '/mail/addresses/:id', scope: 'realm', codes: [...ANY] }),
  /** the allocation check, read only. */
  addressCheck: defineRoute({ method: 'GET', path: '/mail/addresses/check', scope: 'realm', query: ['local_part', 'domain', 'platform_domain_id', 'domain_id'], codes: [...ANY] }),
  tags: defineRoute({ method: 'GET', path: '/mail/tags', scope: 'realm', query: ['mailbox_id', 'cursor'], codes: [...ANY] }),
  /** the send-From check, read only. */
  fromCheck: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/from-check', scope: 'realm', query: ['local_part', 'domain', 'domain_id'], codes: [...ANY] }),
  /** a create's receipt by its key. */
  receipt: defineRoute({ method: 'GET', path: '/mail/requests', scope: 'realm', query: ['route', 'key'], codes: [...ANY] }),
  /** the same read on the base host: the receipts of the account-wide creates (domains, webhooks, forwarding). */
  receiptBase: defineRoute({ method: 'GET', path: '/mail/requests', scope: 'base', baseOnly: true, query: ['route', 'key'], codes: [...ANY] }),

  // ── Messages ──
  messages: defineRoute({
    method: 'GET', path: '/mail/messages', scope: 'realm',
    query: ['mailbox_id', 'folder', 'q', 'from', 'tag', 'unread', 'has_attachments', 'status', 'since', 'before', 'cursor', 'limit'], codes: ['MAIL_LIST_CHOOSE_MAILBOX', ...ANY],
  }),
  threads: defineRoute({ method: 'GET', path: '/mail/threads', scope: 'realm', query: ['mailbox_id', 'folder', 'q', 'from', 'tag', 'unread', 'has_attachments', 'status', 'since', 'before', 'cursor'], codes: ['MAIL_LIST_CHOOSE_MAILBOX', ...ANY] }),
  thread: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/threads/:tid', scope: 'realm', query: ['cursor'], codes: [...ANY] }),
  message: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/messages/:mid', scope: 'realm', query: ['include'], codes: [...ANY] }),
  /** a single-load render link; never read in a frame (core's framed lock). */
  view: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/messages/:mid/view', scope: 'realm', body: ['images'], codes: ['MAIL_IMAGE_PROXY_NOT_AVAILABLE', ...ANY] }),
  /** the .eml (bytes). */
  raw: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/messages/:mid/raw', scope: 'realm', bytes: true, maxBytes: BYTES_MAX, timeoutMs: 300_000, codes: [...ANY] }),
  /** one attachment (bytes). */
  attachment: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/messages/:mid/attachments/:aid', scope: 'realm', bytes: true, maxBytes: BYTES_MAX, timeoutMs: 300_000, codes: [...ANY] }),
  messageSet: defineRoute({ method: 'PATCH', path: '/mail/mailboxes/:id/messages/:mid', scope: 'realm', body: ['read', 'flagged', 'folder'], codes: [...ANY] }),
  /** per-item results. */
  batch: defineRoute({ method: 'POST', path: '/mail/messages/batch', scope: 'realm', body: ['items', 'action'], codes: [...ANY] }),
  messageTrash: defineRoute({ method: 'DELETE', path: '/mail/mailboxes/:id/messages/:mid', scope: 'realm', query: ['permanent'], codes: [...ANY] }),
  messageRestore: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/messages/:mid/restore', scope: 'realm', body: [], codes: ['MAIL_STORAGE_FULL', ...ANY] }),
  trashEmpty: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/trash/empty', scope: 'realm', body: [], codes: [...ANY] }),
  report: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/messages/:mid/report', scope: 'realm', body: ['kind', 'note'], codes: [...ANY] }),
  exportStart: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/exports', scope: 'realm', idem: 'Idempotency-Key', body: ['folder', 'since', 'before'], codes: ['MAIL_EXPORT_RUNNING', ...IDEM, ...ANY] }),
  exports: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/exports', scope: 'realm', codes: [...ANY] }),
  exportOne: defineRoute({ method: 'GET', path: '/mail/exports/:id', scope: 'realm', codes: [...ANY] }),
  /** The raw message bytes. */
  exportDownload: defineRoute({ method: 'GET', path: '/mail/exports/:id/download', scope: 'realm', bytes: true, maxBytes: BYTES_MAX, timeoutMs: 300_000, codes: [...ANY] }),
  exportRemove: defineRoute({ method: 'DELETE', path: '/mail/exports/:id', scope: 'realm', codes: [...ANY] }),

  // ── Sending ──
  /** raw body upload (core uploadApi). */
  upload: defineRoute({
    method: 'POST', path: '/mail/mailboxes/:id/attachments', scope: 'realm', query: ['filename', 'content_type'], rawBody: true, maxBytes: BYTES_MAX, timeoutMs: 300_000,
    // MAIL_FEATURE_NOT_INCLUDED: the sender's own plan (or the owner's) sends nothing, so it stages no file to send.
    codes: ['MAIL_MESSAGE_TOO_LARGE', 'MAIL_STORAGE_FULL', 'MAIL_SETTINGS_SYNCING', 'MAIL_FEATURE_NOT_INCLUDED', ...ANY],
    // Answered before anything is stored: the file can go up again.
    refuses: ['MAIL_SETTINGS_SYNCING'],
  }),
  uploadRemove: defineRoute({ method: 'DELETE', path: '/mail/mailboxes/:id/attachments/:upload_id', scope: 'realm', codes: [...ANY] }),
  send: defineRoute({
    method: 'POST', path: '/mail/mailboxes/:id/send', scope: 'realm', idem: 'Idempotency-Key',
    body: ['from_address_id', 'from_local_part', 'from_domain_id', 'to', 'cc', 'bcc', 'subject', 'text', 'upload_ids', 'include_signature', 'list_unsubscribe'],
    codes: [...SEND, 'VALIDATION_ERROR', ...ANY], refuses: ['MAIL_SETTINGS_SYNCING', 'MAIL_MESSAGE_TOO_LARGE'],
    // Which daily count was reached (the account's or the mailbox's): Compose says the right one. And which field the
    // API could not take (to, cc or bcc when it refuses an address there): Compose says so next to that field.
    keepDataOn: { MAIL_SEND_LIMIT_REACHED: { limit: 'key' }, VALIDATION_ERROR: { field: 'key' } },
  }),
  reply: defineRoute({
    method: 'POST', path: '/mail/mailboxes/:id/messages/:mid/reply', scope: 'realm', idem: 'Idempotency-Key',
    body: ['reply_all', 'text', 'upload_ids', 'include_signature', 'from_address_id', 'expect_from', 'expect_to', 'expect_cc'], codes: ['MAIL_REPLY_FROM_CHANGED', 'MAIL_REPLY_RECIPIENTS_CHANGED', ...SEND, 'VALIDATION_ERROR', ...ANY], refuses: ['MAIL_SETTINGS_SYNCING', 'MAIL_MESSAGE_TOO_LARGE'],
    // The audience the API works out, when it is not the one the reply showed: the reply shows it and asks again. And
    // which daily count was reached (the account's or the mailbox's), as for send and forward. And the address the API
    // can't send to (one the reply carried over from the email): the reply names it, and offers a reply to the sender
    // when it is someone else's.
    keepDataOn: { MAIL_REPLY_RECIPIENTS_CHANGED: { to: 'addresses', cc: 'addresses' }, MAIL_SEND_LIMIT_REACHED: { limit: 'key' }, VALIDATION_ERROR: { field: 'key', address: 'address' } },
  }),
  forward: defineRoute({
    method: 'POST', path: '/mail/mailboxes/:id/messages/:mid/forward', scope: 'realm', idem: 'Idempotency-Key', body: ['to', 'cc', 'bcc', 'text', 'from_address_id'], codes: [...SEND, 'VALIDATION_ERROR', ...ANY], refuses: ['MAIL_SETTINGS_SYNCING', 'MAIL_MESSAGE_TOO_LARGE'],
    keepDataOn: { MAIL_SEND_LIMIT_REACHED: { limit: 'key' }, VALIDATION_ERROR: { field: 'key' } },
  }),
  sends: defineRoute({ method: 'GET', path: '/mail/sends', scope: 'realm', query: ['mailbox_id', 'state', 'cursor', 'limit'], codes: [...ANY] }),
  sendOne: defineRoute({ method: 'GET', path: '/mail/sends/:id', scope: 'realm', codes: [...ANY] }),
  /** a lost send's answer, by its key. 404: no send with this key. */
  sendByKey: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/sends/by-key', scope: 'realm', query: ['key'], codes: [...ANY] }),
  sendCancel: defineRoute({ method: 'POST', path: '/mail/sends/:id/cancel', scope: 'realm', body: [], codes: [...ANY] }),

  // ── Sender rules, opt-outs ──
  senderRules: defineRoute({ method: 'GET', path: '/mail/sender-rules', scope: 'realm', query: ['mailbox_id', 'list', 'cursor'], codes: [...ANY] }),
  senderRuleAdd: defineRoute({ method: 'POST', path: '/mail/sender-rules', scope: 'realm', body: ['mailbox_id', 'list', 'match', 'value', 'note'], codes: [...LIMITS, ...ANY] }),
  senderRuleRemove: defineRoute({ method: 'DELETE', path: '/mail/sender-rules/:id', scope: 'realm', codes: [...ANY] }),
  /** Account-wide sender rules (no mailbox) live on the base host: a realm host never reads or writes them. */
  senderRulesAccount: defineRoute({ method: 'GET', path: '/mail/sender-rules', scope: 'base', baseOnly: true, query: ['list', 'cursor'], codes: [...ANY] }),
  senderRuleAddAccount: defineRoute({ method: 'POST', path: '/mail/sender-rules', scope: 'base', baseOnly: true, body: ['list', 'match', 'value', 'note'], codes: [...LIMITS, ...ANY] }),
  senderRuleRemoveAccount: defineRoute({ method: 'DELETE', path: '/mail/sender-rules/:id', scope: 'base', baseOnly: true, codes: [...ANY] }),
  optouts: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/optouts', scope: 'realm', query: ['cursor'], codes: [...ANY] }),
  optoutAdd: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/optouts', scope: 'realm', body: ['address'], codes: [...ANY] }),
  optoutRemove: defineRoute({ method: 'DELETE', path: '/mail/mailboxes/:id/optouts/:oid', scope: 'realm', codes: ['MAIL_OPTOUT_NOT_REMOVABLE', ...ANY] }),

  // ── Webhooks ──
  /** never the secret. */
  hooks: defineRoute({ method: 'GET', path: '/mail/hooks', scope: 'base', baseOnly: true, codes: [...ANY] }),
  /** the answer holds the secret once. */
  hookAdd: defineRoute({
    method: 'POST', path: '/mail/hooks', scope: 'base', baseOnly: true, secret: true, idem: 'Idempotency-Key',
    body: ['kind', 'target_kind', 'url', 'computer_id', 'port', 'path', 'mailbox_ids', 'timeout_ms', 'on_timeout', 'otp_code'],
    codes: ['MAIL_HOOK_TARGET_INVALID', ...LIMITS, ...IDEM, ...OTP, ...ANY],
  }),
  hook: defineRoute({ method: 'GET', path: '/mail/hooks/:id', scope: 'base', baseOnly: true, codes: [...ANY] }),
  hookSet: defineRoute({
    method: 'PATCH', path: '/mail/hooks/:id', scope: 'base', baseOnly: true,
    body: ['state', 'timeout_ms', 'on_timeout', 'mailbox_ids', 'target_kind', 'url', 'computer_id', 'port', 'path', 'otp_code'],
    codes: ['MAIL_HOOK_TARGET_INVALID', ...OTP, ...ANY],
  }),
  hookRemove: defineRoute({ method: 'DELETE', path: '/mail/hooks/:id', scope: 'base', baseOnly: true, codes: [...ANY] }),
  /** the answer holds the new secret once: a secret route keeps only the codes named here. */
  hookRotate: defineRoute({ method: 'POST', path: '/mail/hooks/:id/rotate-secret', scope: 'base', baseOnly: true, secret: true, body: ['otp_code'], codes: ['MAIL_HOOK_SECRET_ROTATING', ...OTP, ...ANY] }),
  /** 202 {delivery_id}. */
  hookTest: defineRoute({ method: 'POST', path: '/mail/hooks/:id/test', scope: 'base', baseOnly: true, body: [], codes: ['MAIL_HOOKS_SUSPENDED', ...LIMITS, ...ANY] }),
  /** no bodies. */
  hookDeliveries: defineRoute({ method: 'GET', path: '/mail/hooks/:id/deliveries', scope: 'base', baseOnly: true, query: ['result', 'delivery_id', 'cursor'], codes: [...ANY] }),

  // ── AI filter, auto-reply, PGP ──
  aiFilter: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/ai-filter', scope: 'realm', codes: [...ANY] }),
  aiFilterSet: defineRoute({
    method: 'PUT', path: '/mail/mailboxes/:id/ai-filter', scope: 'realm', body: ['enabled_in', 'enabled_out', 'model', 'rules_in', 'rules_out', 'strict_mode'],
    codes: ['MAIL_FEATURE_UNAVAILABLE', ...LIMITS, ...ANY],
  }),
  /** a billed dry run. */
  aiFilterTest: defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/ai-filter/test', scope: 'realm', body: ['message_id'], codes: ['MAIL_HOOKS_SUSPENDED', 'MAIL_FEATURE_UNAVAILABLE', ...LIMITS, ...ANY] }),
  autoReply: defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/auto-reply', scope: 'realm', codes: [...ANY] }),
  autoReplySet: defineRoute({
    method: 'PUT', path: '/mail/mailboxes/:id/auto-reply', scope: 'realm', body: ['enabled', 'subject', 'body_text', 'starts_at', 'ends_at', 'once_per_sender_days'],
    codes: ['MAIL_INTERNAL_ONLY', 'MAIL_REPLY_ONLY', ...LIMITS, ...ANY],
  }),
  autoReplyOff: defineRoute({ method: 'DELETE', path: '/mail/mailboxes/:id/auto-reply', scope: 'realm', codes: [...ANY] }),
  pgpKeys: defineRoute({ method: 'GET', path: '/mail/pgp-keys', scope: 'realm', query: ['mailbox_id'], codes: [...ANY] }),
  pgpAdd: defineRoute({ method: 'POST', path: '/mail/pgp-keys', scope: 'realm', body: ['address_id', 'armored'], codes: ['MAIL_PGP_PRIVATE_KEY_REFUSED', ...ANY] }),
  pgpSet: defineRoute({ method: 'PATCH', path: '/mail/pgp-keys/:id', scope: 'realm', body: ['wkd_published'], codes: [...ANY] }),
  pgpRemove: defineRoute({ method: 'DELETE', path: '/mail/pgp-keys/:id', scope: 'realm', codes: [...ANY] }),

  // ── Forwarding ──
  destinations: defineRoute({ method: 'GET', path: '/mail/forwarding/destinations', scope: 'base', baseOnly: true, codes: [...ANY] }),
  destinationAdd: defineRoute({
    method: 'POST', path: '/mail/forwarding/destinations', scope: 'base', baseOnly: true, idem: 'Idempotency-Key', body: ['address', 'otp_code'],
    codes: [...FWD, ...LIMITS, ...IDEM, ...OTP, ...ANY],
    // Why the address was refused (invalid: one the API cannot use as typed): the form says so next to the address.
    keepDataOn: { MAIL_DESTINATION_REFUSED: { reason: 'key' } },
  }),
  destinationRemove: defineRoute({ method: 'DELETE', path: '/mail/forwarding/destinations/:id', scope: 'base', baseOnly: true, codes: [...ANY] }),
  destinationResend: defineRoute({ method: 'POST', path: '/mail/forwarding/destinations/:id/resend-confirmation', scope: 'base', baseOnly: true, body: ['otp_code'], codes: [...FWD, ...OTP, ...ANY] }),
  destinationResume: defineRoute({ method: 'POST', path: '/mail/forwarding/destinations/:id/resume', scope: 'base', baseOnly: true, body: ['otp_code'], codes: [...FWD, ...OTP, ...ANY] }),
  fwdRules: defineRoute({ method: 'GET', path: '/mail/forwarding/rules', scope: 'base', baseOnly: true, query: ['source_kind', 'source_id'], codes: [...ANY] }),
  fwdRuleAdd: defineRoute({
    method: 'POST', path: '/mail/forwarding/rules', scope: 'base', baseOnly: true, idem: 'Idempotency-Key',
    body: ['source_kind', 'source_id', 'tag', 'destination_ids', 'mode', 'filter', 'otp_code'], codes: [...FWD, ...LIMITS, ...IDEM, ...OTP, ...ANY],
  }),
  fwdRuleSet: defineRoute({ method: 'PATCH', path: '/mail/forwarding/rules/:id', scope: 'base', baseOnly: true, body: ['state', 'mode', 'filter', 'destination_ids', 'otp_code'], codes: [...FWD, ...OTP, ...ANY] }),
  fwdRuleRemove: defineRoute({ method: 'DELETE', path: '/mail/forwarding/rules/:id', scope: 'base', baseOnly: true, codes: [...ANY] }),

  // ── Sharing: the owner's projects and the people of a project (read only: a project's people and their levels are
  // the project's own, managed on the Computers page). Base host only: a key limited to one realm never reads them.
  projects: defineRoute({ method: 'GET', path: '/projects', scope: 'base', baseOnly: true, query: ['page', 'limit'], codes: [...ANY] }),
  members: defineRoute({ method: 'GET', path: '/projects/:pid/permissions', scope: 'base', baseOnly: true, query: ['page', 'limit'], codes: ['PROJECT_NOT_FOUND', ...ANY] }),
} as const;

export { BYTES_MAX };
