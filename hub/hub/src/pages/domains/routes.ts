// The Domains page's routes: the Hoody API's /domains routes this page calls, one declaration per endpoint
// (contract.test.ts holds each to the API's own route). Every one is account-wide: the base host only
// (`scope: 'base'` + `baseOnly`); a session on an access key is refused unsent (the API refuses realm-bound keys too).
//
// Buying and renewing (register, renew, auto-renew) are money: each carries the idempotency key and the most it may
// charge in its BODY (the API's own fields, not the Idempotency-Key header), so a send repeated with the same key returns
// the first order and charges nothing more. Off (purchase_enabled false) they answer 503 before anything changes
// (`refuses`). The terminal and the standalone Hub send none of them (term/app/live-wire.ts isMoneyRoute; shared.js
// FRAMED_SENSITIVE_ROUTES `pay`).
//
// Not declared, because no screen calls them yet: the public catalogue (GET /meta/domain-tlds: the signed-in
// catalogue below answers the same rows), one TLD, one contact, one record and the DNS status (the domain read carries
// it). The PATCH form of the whole-set replace (the page sends PUT).
//
// Versions: a read of the records carries `etag` (`zone:v<N>`). The whole-set replace must send it as If-Match
// (`ifMatch`); the single-record writes send it too, so a change made elsewhere since the read is refused (412) instead
// of overwritten. The API takes the unquoted form the read gave. Its 412/428 carry PRECONDITION_FAILED /
// PRECONDITION_REQUIRED; the page reads them by STATUS as well (an older API sent the status text only).
import { defineRoute } from '@core';

const ANY = ['ACCOUNT_BANNED', 'INSUFFICIENT_PERMISSIONS', 'DOMAINS_TEMPORARILY_UNAVAILABLE'] as const;
const DOMAIN = ['DOMAIN_NOT_FOUND'] as const;
const DNS_WRITE = [
  'DNS_RECORD_TYPE_UNSUPPORTED', 'DNS_RECORD_INVALID', 'DNS_TTL_NOT_SUPPORTED', 'DNS_MX_TTL_FIXED', 'DNS_RECORD_MANAGED', 'DNS_RECORD_CONFLICT', 'DNS_RECORD_LIMIT_REACHED',
  'DNS_ZONE_INACTIVE', 'DOMAIN_HOLD_ACTIVE', 'PRECONDITION_FAILED', 'PRECONDITION_REQUIRED', ...DOMAIN,
] as const;
const CONTACT = ['DOMAIN_CONTACT_INVALID', 'DOMAIN_CONTACT_NOT_FOUND', 'DOMAIN_LIMIT_REACHED'] as const;
/** The refusals of the proof a change of the legal owner and the transfer code need (password, two-factor code). */
const PROOF = ['CURRENT_PASSWORD_INCORRECT', 'OTP_REQUIRED', 'INVALID_OTP_CODE', 'ACCOUNT_CHANGED', 'SESSION_REVOKED', 'TWOFACTOR_RATE_LIMIT', 'RATE_LIMIT_EXCEEDED', 'DOMAIN_TWO_FACTOR_REQUIRED'] as const;
/** The refusals of a buy or a renewal before anything is charged (after the charge every outcome is on the order). */
const BUY = [
  'INSUFFICIENT_BALANCE', 'CHARGE_CONFIRMATION_REQUIRED', 'CHARGE_EXCEEDS_MAX', 'IDEMPOTENCY_INTENT_MISMATCH', 'ACCOUNT_DELETION_IN_PROGRESS',
  'DOMAIN_TLD_NOT_SUPPORTED', 'DOMAIN_TERM_TOO_SHORT', 'DOMAIN_LIMIT_REACHED', 'RATE_LIMIT_EXCEEDED',
] as const;
/** The registrar writes (the transfer lock, the nameservers, the owner-email resend): 503 DOMAINS_TEMPORARILY_UNAVAILABLE
 *  is a definite refusal (nothing was changed: `refuses`); 503 DOMAIN_CHANGE_UNCONFIRMED is a write the API sent whose
 *  outcome it could not confirm (it may have been made). That one is not in `refuses`: core holds the send as "may have
 *  gone through" and reads the domain back, which shows what is true, as DOMAIN_POINT_INTERRUPTED on point.
 *
 * Refusals the API answers before it changes anything, on every DNS write, on point and on unpoint: the switch is
 *  off (or the redirect addresses, or the host cap), a 503 with its own code. Listed as `refuses`, so core reads them as
 *  "not changed", never as a change that may have gone through. Point's own 503 after the route was made or changed is
 *  DOMAIN_POINT_INTERRUPTED: not listed, so it stays "may have gone through" and the domain is read back. */
const OFF = ['DOMAINS_TEMPORARILY_UNAVAILABLE'] as const;
/** A registrar write sent whose outcome is not known (503): may have been made, never a refusal. */
const UNCONFIRMED = ['DOMAIN_CHANGE_UNCONFIRMED'] as const;

/** A zone file is small: 100 records of at most 1 KiB, and the managed ones. */
const ZONE_MAX = 512 * 1024;

export const routes = {
  // ── Your domains ──
  domains: defineRoute({ method: 'GET', path: '/domains', scope: 'base', baseOnly: true, query: ['limit', 'cursor', 'status'], codes: ['DOMAIN_CURSOR_INVALID', ...ANY] }),
  domain: defineRoute({ method: 'GET', path: '/domains/:domain', scope: 'base', baseOnly: true, codes: [...DOMAIN, ...ANY] }),
  limits: defineRoute({ method: 'GET', path: '/domains/limits', scope: 'base', baseOnly: true, codes: [...ANY] }),

  // ── Buy, renew, orders ──
  /** Register a name. 202 with the order (most finish within seconds); after the charge every outcome is on the order. */
  register: defineRoute({
    method: 'POST', path: '/domains', scope: 'base', baseOnly: true,
    // contact_updated_at: the saved contact's updated_at the buyer saw; the API refuses a contact edited since.
    // whois_privacy: always sent (the owner's choice); accept_public_whois: an ending without WHOIS privacy, accepted.
    body: ['name', 'years', 'registration_mode', 'contact_id', 'contact_updated_at', 'contact', 'save_contact', 'auto_renew', 'whois_privacy', 'accept_public_whois', 'accept_registration_agreement', 'idempotency_key', 'max_charge_cents'],
    codes: [...BUY, 'DOMAIN_NAME_INVALID', 'DOMAIN_CONTACT_REQUIRED', 'DOMAIN_CONTACT_INVALID', 'DOMAIN_CONTACT_NOT_FOUND', 'REGISTRATION_AGREEMENT_REQUIRED', 'DOMAIN_NAME_REVIEW_REQUIRED', 'DOMAIN_NOT_AVAILABLE', 'DOMAIN_PREMIUM_UNSUPPORTED', 'DOMAIN_PAYMENT_DISPUTE_OPEN', 'REGISTRATION_MODE_UNAVAILABLE', 'DOMAIN_PURCHASES_BLOCKED', ...ANY],
    refuses: [...OFF],
    // The contact refusal's field: contact_updated_at = the saved owner changed after it was shown. The limit refusal's
    // limit: contacts = the saved contacts are full (the details typed can't be saved as one more).
    // The agreement refusal's field: accept_public_whois = an ending without WHOIS privacy, not yet accepted.
    keepDataOn: { DOMAIN_CONTACT_INVALID: { field: 'word' }, DOMAIN_LIMIT_REACHED: { limit: 'key' }, REGISTRATION_AGREEMENT_REQUIRED: { field: 'word' } },
  }),
  /** Renew one domain against the expiry the person was shown (expected_expires_at): never applied twice. */
  renew: defineRoute({
    method: 'POST', path: '/domains/:domain/renew', scope: 'base', baseOnly: true,
    body: ['years', 'expected_expires_at', 'idempotency_key', 'max_charge_cents'],
    codes: [...BUY, 'DOMAIN_NOT_RENEWABLE', 'DOMAIN_EXPIRY_CHANGED', 'DOMAIN_RENEW_TOO_LONG', 'DOMAIN_OPERATION_IN_PROGRESS', ...DOMAIN, ...ANY],
    refuses: [...OFF],
    // The expiry moved: the refusal names the current one, which the next press is sent against.
    keepDataOn: { DOMAIN_EXPIRY_CHANGED: { expires_at: 'time' } },
  }),
  /** Auto-renew on or off, and how many days before expiry it is charged. Charges nothing itself. Turning it on is refused
   *  (403 DOMAIN_PURCHASES_BLOCKED) on an account whose domain purchases are blocked; turning it off never is. */
  autoRenew: defineRoute({
    // expected_auto_renew: the setting the drawer opened with; changed elsewhere since = 409 DOMAIN_AUTO_RENEW_CHANGED.
    method: 'PUT', path: '/domains/:domain/auto-renew', scope: 'base', baseOnly: true, body: ['auto_renew', 'renew_lead_days', 'expected_auto_renew'],
    // DOMAIN_NOT_RENEWABLE: auto-renew turned on past the expiry (the page offers no settings then; a stale tab still reads it kindly).
    codes: ['DOMAIN_HOLD_ACTIVE', 'DOMAIN_OPERATION_IN_PROGRESS', 'RATE_LIMIT_EXCEEDED', 'DOMAIN_PURCHASES_BLOCKED', 'DOMAIN_AUTO_RENEW_CHANGED', 'DOMAIN_NOT_RENEWABLE', ...DOMAIN, ...ANY],
    refuses: [...OFF],
  }),
  /** The orders, newest first, by cursor. With `domain` (a domain row's id) only that row's orders; an unknown one is an
   *  empty list, never an error. */
  orders: defineRoute({ method: 'GET', path: '/domains/orders', scope: 'base', baseOnly: true, query: ['limit', 'cursor', 'domain'], codes: ['DOMAIN_CURSOR_INVALID', ...ANY] }),
  order: defineRoute({ method: 'GET', path: '/domains/orders/:id', scope: 'base', baseOnly: true, codes: ['DOMAIN_ORDER_NOT_FOUND', ...ANY] }),

  // ── The owner, the owner email, moving away, nameservers ──
  /** The owner on record, whole (the domain read carries only the name, email and country). */
  registrant: defineRoute({ method: 'GET', path: '/domains/:domain/registrant', scope: 'base', baseOnly: true, codes: [...DOMAIN, ...ANY] }),
  /** A new owner (a saved contact, a change of the LEGAL owner: proof and agreement), or the owner's address and phone. */
  registrantSet: defineRoute({
    method: 'PATCH', path: '/domains/:domain/registrant', scope: 'base', baseOnly: true,
    body: ['contact_id', 'contact', 'opt_out_transfer_lock', 'accept_registration_agreement', 'current_password', 'otp_code'],
    codes: [
      'REGISTRANT_CHANGE_UNAVAILABLE', 'DOMAIN_CONTACT_NOT_FOUND', 'DOMAIN_CONTACT_REQUIRED', 'DOMAIN_CONTACT_INVALID', 'REGISTRATION_AGREEMENT_REQUIRED', 'REGISTRATION_MODE_UNAVAILABLE',
      'DOMAIN_HOLD_ACTIVE', 'DOMAIN_LIMIT_REACHED', 'DOMAIN_OPERATION_IN_PROGRESS', 'DOMAIN_NOT_RENEWABLE', ...PROOF, ...DOMAIN, ...ANY,
    ],
    // Why a change of the legal owner is refused (transfer_lock_opt_out: the registry keeps the 60-day lock).
    keepDataOn: { REGISTRANT_CHANGE_UNAVAILABLE: { reason: 'word' } },
    refuses: [...OFF],
  }),
  /** The registry sends the owner-email confirmation again (at most once every 15 minutes, 5 a day). */
  verifySend: defineRoute({
    method: 'POST', path: '/domains/:domain/verification/send', scope: 'base', baseOnly: true, body: [],
    codes: ['VERIFICATION_NOT_REQUIRED', 'DOMAIN_OPERATION_IN_PROGRESS', 'RATE_LIMIT_EXCEEDED', ...UNCONFIRMED, ...DOMAIN, ...ANY],
    refuses: [...OFF],
  }),
  /** The transfer lock on or off (off: the domain can be moved to another provider with its transfer code). Refused within
   *  60 days after an owner change, the refusal names the day it ends (`until`): the page says when it can be unlocked. */
  transferLock: defineRoute({
    method: 'PUT', path: '/domains/:domain/transfer-lock', scope: 'base', baseOnly: true, body: ['transfer_lock'],
    // DOMAIN_ACTION_NOT_OFFERED: this domain's lock is kept by Hoody (no lock change is offered).
    codes: ['DOMAIN_HOLD_ACTIVE', 'DOMAIN_TRANSFER_PROHIBITED', 'DOMAIN_OPERATION_IN_PROGRESS', 'DOMAIN_ACTION_NOT_OFFERED', 'RATE_LIMIT_EXCEEDED', ...UNCONFIRMED, ...DOMAIN, ...ANY],
    refuses: [...OFF],
    keepDataOn: { DOMAIN_TRANSFER_PROHIBITED: { until: 'time' } },
  }),
  /** Hoody's nameservers, or the person's own (2 to 13 host names). */
  nameservers: defineRoute({
    method: 'PUT', path: '/domains/:domain/nameservers', scope: 'base', baseOnly: true, body: ['mode', 'hosts'],
    // DOMAIN_NAME_INVALID: a host that is not one (or Hoody's own, given as custom); DNS_ZONE_INACTIVE: the domain is being
    // restored or deleted.
    codes: ['DOMAIN_NAME_INVALID', 'DOMAIN_HOLD_ACTIVE', 'DNS_ZONE_INACTIVE', 'DOMAIN_OPERATION_IN_PROGRESS', 'RATE_LIMIT_EXCEEDED', ...UNCONFIRMED, ...DOMAIN, ...ANY],
    refuses: [...OFF],
    // The hosts refused after the move unlocked the domain: transfer_lock_restored false = the lock is off now.
    // max: the most nameservers this domain takes (a list over it is refused with its count).
    keepDataOn: { DOMAIN_NAME_INVALID: { transfer_lock_restored: 'flag', max: 'count' } },
  }),
  /** The transfer code, shown once (secret: its answer is scrubbed at the boundary and held for the screen that asked).
   *  Signed in: the password when the account has one; the two-factor code is asked by core's prompt (OTP_REQUIRED). */
  authCode: defineRoute({
    method: 'POST', path: '/domains/:domain/auth-code', scope: 'base', baseOnly: true, secret: true, body: ['current_password', 'otp_code'],
    // Every 503 of the transfer code comes before a code is issued: "not available now", never "may have been given".
    refuses: [...OFF],
    // DOMAIN_ACTION_NOT_OFFERED: this domain's code is got for the owner on request (transfer-code-request below).
    codes: ['DOMAIN_HOLD_ACTIVE', 'DOMAIN_TRANSFER_PROHIBITED', 'DOMAIN_LIMIT_REACHED', 'DOMAIN_OPERATION_IN_PROGRESS', 'DOMAIN_ACTION_NOT_OFFERED', 'DOMAINS_TEMPORARILY_UNAVAILABLE', ...PROOF, ...DOMAIN, 'ACCOUNT_BANNED', 'INSUFFICIENT_PERMISSIONS'],
  }),
  /** Ask Hoody to get the transfer code of a domain whose code is not shown here: emailed to the owner's address within 5
   *  days. The same proof as the code itself. With a request already open the API answers that one (never a second). */
  transferCodeRequest: defineRoute({
    method: 'POST', path: '/domains/:domain/transfer-code-request', scope: 'base', baseOnly: true, body: ['current_password', 'otp_code'],
    codes: ['DOMAIN_HOLD_ACTIVE', 'DOMAIN_TRANSFER_PROHIBITED', 'DOMAIN_LIMIT_REACHED', 'DOMAIN_OPERATION_IN_PROGRESS', 'DOMAIN_ACTION_NOT_OFFERED', ...PROOF, ...DOMAIN, ...ANY],
    refuses: [...OFF],
    keepDataOn: { DOMAIN_TRANSFER_PROHIBITED: { until: 'time' } },
  }),
  /** Withdraw an open request, while the domain has not been unlocked for it (409 DOMAIN_OPERATION_IN_PROGRESS after
   *  that; 404 DOMAIN_NOT_FOUND: no open request, e.g. withdrawn already). */
  transferCodeCancel: defineRoute({
    // request_id: the request the page showed; another one open now is refused (409, reason request_changed), never cancelled.
    method: 'DELETE', path: '/domains/:domain/transfer-code-request', scope: 'base', baseOnly: true, query: ['request_id'],
    codes: ['DOMAIN_OPERATION_IN_PROGRESS', 'RATE_LIMIT_EXCEEDED', ...DOMAIN, ...ANY],
    refuses: [...OFF],
    keepDataOn: { DOMAIN_OPERATION_IN_PROGRESS: { reason: 'word' } },
  }),
  /** WHOIS privacy on or off (on: we ask the registry to keep the owner's contact details private). An outcome not known
   *  yet answers 200 with the status `updating` (applied later by itself). */
  whoisPrivacy: defineRoute({
    method: 'PUT', path: '/domains/:domain/whois-privacy', scope: 'base', baseOnly: true, body: ['whois_privacy'],
    // DOMAIN_ACTION_NOT_OFFERED: not offered for this domain (reason whois_privacy), or the change was refused and the
    // earlier setting stays (reason whois_privacy_refused).
    codes: ['DOMAIN_ACTION_NOT_OFFERED', 'DOMAIN_OPERATION_IN_PROGRESS', 'RATE_LIMIT_EXCEEDED', ...DOMAIN, ...ANY],
    refuses: [...OFF],
    keepDataOn: { DOMAIN_ACTION_NOT_OFFERED: { reason: 'word' } },
  }),

  // ── Find a name, what it costs ──
  tlds: defineRoute({ method: 'GET', path: '/domains/tlds', scope: 'base', baseOnly: true, codes: [...ANY] }),
  /** 1 to 10 names, comma-separated. Each name gets its own status; 503 only when no name could be asked. */
  check: defineRoute({ method: 'GET', path: '/domains/check', scope: 'base', baseOnly: true, query: ['names'], codes: ['DOMAIN_NAME_INVALID', ...ANY] }),
  quote: defineRoute({
    method: 'GET', path: '/domains/quote', scope: 'base', baseOnly: true, query: ['name', 'action', 'years', 'registration_mode'],
    codes: ['DOMAIN_NAME_INVALID', 'DOMAIN_TLD_NOT_SUPPORTED', 'DOMAIN_TERM_TOO_SHORT', 'DOMAIN_RENEW_TOO_LONG', 'DOMAIN_NAME_REVIEW_REQUIRED', 'REGISTRATION_MODE_UNAVAILABLE', 'DOMAIN_LIMIT_REACHED', 'DOMAIN_OPERATION_IN_PROGRESS', 'DOMAIN_NOT_RENEWABLE', ...DOMAIN, ...ANY],
  }),

  // ── DNS ──
  records: defineRoute({ method: 'GET', path: '/domains/:domain/dns/records', scope: 'base', baseOnly: true, codes: [...DOMAIN, ...ANY] }),
  recordAdd: defineRoute({ method: 'POST', path: '/domains/:domain/dns/records', scope: 'base', baseOnly: true, ifMatch: true, body: ['type', 'name', 'value', 'priority', 'weight', 'port', 'ttl'], codes: [...DNS_WRITE, ...ANY], refuses: [...OFF] }),
  recordSet: defineRoute({
    method: 'PATCH', path: '/domains/:domain/dns/records/:recordId', scope: 'base', baseOnly: true, ifMatch: true, body: ['type', 'name', 'value', 'priority', 'weight', 'port', 'ttl'],
    codes: ['DNS_RECORD_NOT_FOUND', ...DNS_WRITE, ...ANY],
    refuses: [...OFF],
  }),
  recordRemove: defineRoute({ method: 'DELETE', path: '/domains/:domain/dns/records/:recordId', scope: 'base', baseOnly: true, ifMatch: true, codes: ['DNS_RECORD_NOT_FOUND', ...DNS_WRITE, ...ANY], refuses: [...OFF] }),
  /** The whole set of the person's own records, against the version it was read at (If-Match, required). */
  recordsReplace: defineRoute({
    method: 'PUT', path: '/domains/:domain/dns/records', scope: 'base', baseOnly: true, ifMatch: true, body: ['records'], codes: [...DNS_WRITE, ...ANY], refuses: [...OFF],
    // max: the most records the zone holds, Hoody's own included (a set over it changes nothing).
    keepDataOn: { DNS_RECORD_LIMIT_REACHED: { max: 'count' }, DNS_MX_TTL_FIXED: { index: 'count' } },
  }),
  /** The zone file (text/plain), saved as a file. */
  export: defineRoute({ method: 'GET', path: '/domains/:domain/dns/export', scope: 'base', baseOnly: true, bytes: true, maxBytes: ZONE_MAX, codes: [...DOMAIN, ...ANY] }),

  // ── Point at a computer ──
  point: defineRoute({
    method: 'POST', path: '/domains/:domain/point', scope: 'base', baseOnly: true,
    // records_etag: the records read the Replace consent was given on; moved since = 412 PRECONDITION_FAILED, nothing deleted.
    body: ['computer_id', 'port', 'program', 'target_path', 'host', 'apex', 'replace_conflicts', 'replace_record_ids', 'records_etag'],
    // DOMAIN_POINT_CONFLICT: the records in the way are not exactly the ones the page showed (replace_record_ids): nothing
    // was deleted; the page reads the records again and lists the ones in the way from its own read.
    // DNS_RECORD_LIMIT_REACHED: the domain's DNS holds its most records (max), before anything changed.
    codes: ['PRECONDITION_FAILED', 'DOMAIN_POINT_CONFLICT', 'DOMAIN_POINT_INTERRUPTED', 'DOMAIN_APEX_REDIRECT_UNAVAILABLE', 'DNS_ZONE_INACTIVE', 'DOMAIN_HOLD_ACTIVE', 'DOMAIN_LIMIT_REACHED', 'DNS_RECORD_LIMIT_REACHED', 'PORT_REQUIRED', 'RATE_LIMIT_EXCEEDED', ...DOMAIN, ...ANY],
    refuses: [...OFF, 'DNS_RECORD_LIMIT_REACHED'],
    keepDataOn: { DNS_RECORD_LIMIT_REACHED: { max: 'count' } },
  }),
  unpoint: defineRoute({ method: 'POST', path: '/domains/:domain/unpoint', scope: 'base', baseOnly: true, body: [], codes: ['RATE_LIMIT_EXCEEDED', ...DOMAIN, ...ANY], refuses: [...OFF] }),

  // ── Contacts ──
  contacts: defineRoute({ method: 'GET', path: '/domains/contacts', scope: 'base', baseOnly: true, codes: [...ANY] }),
  contactAdd: defineRoute({
    method: 'POST', path: '/domains/contacts', scope: 'base', baseOnly: true,
    body: ['label', 'is_default', 'first_name', 'last_name', 'organization', 'email', 'phone', 'address1', 'address2', 'city', 'state', 'postal_code', 'country'],
    // One Idempotency-Key per press (core mints it); a retry of the same press (the same details) sends the same key, and
    // the API answers the contact it made the first time instead of a second one.
    idem: true,
    codes: [...CONTACT, 'IDEMPOTENCY_KEY_REUSED', ...ANY],
  }),
  contactSet: defineRoute({
    method: 'PATCH', path: '/domains/contacts/:id', scope: 'base', baseOnly: true,
    body: ['label', 'is_default', 'first_name', 'last_name', 'organization', 'email', 'phone', 'address1', 'address2', 'city', 'state', 'postal_code', 'country'],
    codes: [...CONTACT, ...ANY],
  }),
  contactRemove: defineRoute({ method: 'DELETE', path: '/domains/contacts/:id', scope: 'base', baseOnly: true, codes: ['DOMAIN_CONTACT_NOT_FOUND', ...ANY] }),
  contactDefault: defineRoute({ method: 'POST', path: '/domains/contacts/:id/make-default', scope: 'base', baseOnly: true, body: [], codes: ['DOMAIN_CONTACT_NOT_FOUND', ...ANY] }),
} as const;
