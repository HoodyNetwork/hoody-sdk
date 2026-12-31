// Every request the Notes page may send, declared once (a closed table). They go to
// the Notes program of a computer (kit 'notes', index 1); nothing carries credentials. A change is sent once and
// never resent; a lost answer is read back. `remove` deletes one note (to Trash if available): sent once from the
// page's confirm (remove.ts), never with a body.
import { defineRoute } from '@core';
import { createGuard, moveGuard } from './logic';

const KIB = 1024;
const notes = { scope: 'kit', kit: 'notes', index: 1 } as const;
const P = '/api/v1/notes';

export const routes = {
  caps: defineRoute({ method: 'GET', path: `${P}/capabilities`, ...notes, maxBytes: 16 * KIB, timeoutMs: 15000 }),
  me: defineRoute({ method: 'GET', path: `${P}/me`, ...notes, maxBytes: 16 * KIB, timeoutMs: 15000 }),
  recent: defineRoute({
    method: 'GET',
    path: `${P}/notebooks/:nb/recent`,
    ...notes,
    query: ['limit'],
    maxBytes: 512 * KIB,
    timeoutMs: 15000,
    guard: (c) => /^(?:[1-9]|[1-9][0-9]|100)$/.test(c.query.limit ?? ''),
  }),
  // The search over all notes: which notebooks this person reads there, then the text of each (find.ts).
  notebooks: defineRoute({ method: 'GET', path: `${P}/notebooks`, ...notes, maxBytes: 256 * KIB, timeoutMs: 15000 }),
  search: defineRoute({
    method: 'GET',
    path: `${P}/notebooks/:nb/search`,
    ...notes,
    query: ['q', 'type', 'limit'],
    maxBytes: 256 * KIB,
    timeoutMs: 15000,
    guard: (c) => /^(?:page|comment|record)$/.test(c.query.type ?? '') && /^(?:[1-9]|[1-4][0-9]|50)$/.test(c.query.limit ?? '') && (c.query.q ?? '').trim() !== '' && (c.query.q ?? '').length <= 200,
  }),
  // What is open in Notes, told live; only the tab the Hub named itself is asked about.
  views: defineRoute({
    method: 'GET',
    path: `${P}/notebooks/:nb/views/events`,
    ...notes,
    query: ['label'],
    stream: { id: 64 * KIB, noId: 1024 * KIB },
    maxBytes: 64 * KIB * KIB,
    timeoutMs: 15000,
    guard: (c) => /^hub-[0-9a-f]{16}$/.test(c.query.label ?? ''),
  }),
  node: defineRoute({ method: 'GET', path: `${P}/notebooks/:nb/nodes/:id`, ...notes, maxBytes: 64 * KIB, timeoutMs: 15000 }),
  document: defineRoute({
    method: 'GET',
    path: `${P}/notebooks/:nb/nodes/:id/document`,
    ...notes,
    query: ['output'],
    maxBytes: 5 * KIB * KIB,
    timeoutMs: 15000,
    guard: (c) => c.query.output === 'md',
  }),
  links: defineRoute({
    method: 'GET',
    path: `${P}/notebooks/:nb/nodes/:id/links`,
    ...notes,
    query: ['direction', 'limit'],
    maxBytes: 128 * KIB,
    timeoutMs: 15000,
    guard: (c) => /^(?:in|out)$/.test(c.query.direction ?? '') && c.query.limit === '20',
  }),
  create: defineRoute({
    method: 'POST',
    path: `${P}/notebooks/:nb/nodes`,
    ...notes,
    body: ['id', 'type', 'parentId', 'attributes'],
    maxBytes: 16 * KIB,
    timeoutMs: 15000,
    guard: (c) => createGuard(c.body),
  }),
  sections: defineRoute({
    method: 'GET',
    path: `${P}/notebooks/:nb/nodes`,
    ...notes,
    query: ['type', 'limit'],
    maxBytes: 512 * KIB,
    timeoutMs: 15000,
    guard: (c) => c.query.type === 'section' && c.query.limit === '100',
  }),
  people: defineRoute({ method: 'GET', path: `${P}/notebooks/:nb/nodes/:id/collaborators`, ...notes, maxBytes: 256 * KIB, timeoutMs: 15000 }),
  move: defineRoute({
    method: 'POST',
    path: `${P}/notebooks/:nb/nodes/:id/move`,
    ...notes,
    body: ['parentId', 'fromParentId', 'dryRun'],
    maxBytes: 128 * KIB,
    timeoutMs: 15000,
    guard: (c) => moveGuard(c.body),
  }),
  remove: defineRoute({ method: 'DELETE', path: `${P}/notebooks/:nb/nodes/:id`, ...notes, maxBytes: 16 * KIB, timeoutMs: 15000 }),
} as const;
