// The free address routes (https://<name>.<a Hoody address domain>/), declared once. Scope is 'base' without baseOnly: an
// access-key session limited to a realm is sent to its realm's host, where only that realm's addresses exist.
import { defineRoute } from '@core';

const BUSY = ['COMPUTER_NOT_FOUND', 'ADDRESS_COMPUTER_NOT_READY', 'SUBSERVER_DORMANT', 'PROJECT_DELETION_IN_PROGRESS', 'ACCOUNT_DELETION_IN_PROGRESS', 'SERVER_DELETION_IN_PROGRESS'] as const;
const NAMES = ['ADDRESS_FIELD_INVALID', 'ADDRESS_PLAN_REQUIRED', 'ADDRESS_DOMAIN_UNAVAILABLE', 'ADDRESS_DOMAIN_FULL', 'ADDRESSES_DISABLED', 'RATE_LIMIT_EXCEEDED'] as const;
const OWN = ['ADDRESS_OWNER_ONLY', 'ADDRESS_NOT_FOUND', 'RATE_LIMIT_EXCEEDED'] as const;
/** What a change-limit refusal says: which limit, and when the next change is possible. */
const WAIT = { limit: 'key', max: 'count', retry_at: 'time' } as const;

export const addressRoutes = {
  limits: defineRoute({ method: 'GET', path: '/addresses/limits', scope: 'base', codes: ['RATE_LIMIT_EXCEEDED'] }),
  list: defineRoute({ method: 'GET', path: '/addresses', scope: 'base', query: ['computer_id', 'limit', 'cursor'], codes: ['ADDRESS_FIELD_INVALID', 'INVALID_CURSOR'] }),
  one: defineRoute({ method: 'GET', path: '/addresses/:id', scope: 'base', codes: [...OWN] }),
  availability: defineRoute({ method: 'GET', path: '/addresses/availability', scope: 'base', query: ['label', 'domain'], codes: [...NAMES] }),
  suggest: defineRoute({ method: 'GET', path: '/addresses/suggest', scope: 'base', query: ['domain'], codes: [...NAMES, 'ADDRESS_NAME_GENERATION_FAILED'] }),
  /** The Idempotency-Key is always sent. The same key and body again answers the address the first try made. */
  create: defineRoute({
    method: 'POST', path: '/addresses', scope: 'base', idem: true, body: ['computer_id', 'target', 'domain', 'label'],
    codes: [
      // ADDRESS_NOT_FOUND: a repeated key whose address the caller may no longer see.
      ...NAMES, ...BUSY, 'ADDRESS_NOT_FOUND', 'ADDRESS_NAME_INVALID', 'ADDRESS_PORT_RESERVED', 'ADDRESS_TARGET_NOT_ALLOWED', 'ADDRESS_OWNER_ONLY', 'ADDRESS_LIMIT_REACHED', 'ADDRESS_NAME_TAKEN', 'ADDRESS_NAME_RESERVED', 'ADDRESS_FROZEN',
      'ADDRESS_DELETED', 'IDEMPOTENCY_KEY_INVALID', 'IDEMPOTENCY_KEY_REUSED', 'ADDRESS_CHANGE_LIMIT', 'ADDRESS_NAME_GENERATION_FAILED', 'WRITE_SLOWDOWN',
    ],
    // Answered before anything changed (a 5xx without one of these codes may have gone through).
    refuses: ['ADDRESSES_DISABLED', 'ADDRESS_NAME_GENERATION_FAILED', 'ADDRESS_DOMAIN_FULL'],
    keepDataOn: { ADDRESS_CHANGE_LIMIT: WAIT, ADDRESS_PLAN_REQUIRED: { min_plan: 'key' } },
  }),
  /** One request is one change, whatever it holds. computer_id null takes the address off its computer. */
  update: defineRoute({
    method: 'PATCH', path: '/addresses/:id', scope: 'base', body: ['target', 'enabled', 'computer_id'],
    codes: [...OWN, ...BUSY, 'ADDRESS_FIELD_INVALID', 'ADDRESS_PORT_RESERVED', 'ADDRESS_TARGET_NOT_ALLOWED', 'ADDRESS_FROZEN', 'ADDRESS_MOVE_IN_PROGRESS', 'ADDRESS_DOMAIN_UNAVAILABLE', 'ADDRESS_CHANGE_LIMIT', 'ADDRESSES_DISABLED', 'WRITE_SLOWDOWN'],
    refuses: ['ADDRESSES_DISABLED'],
    keepDataOn: { ADDRESS_CHANGE_LIMIT: WAIT },
  }),
  cancelMove: defineRoute({ method: 'POST', path: '/addresses/:id/cancel-move', scope: 'base', body: [], codes: [...OWN, 'ADDRESS_MOVE_NOT_CANCELLABLE'] }),
  remove: defineRoute({ method: 'DELETE', path: '/addresses/:id', scope: 'base', codes: [...OWN] }),
} as const;
