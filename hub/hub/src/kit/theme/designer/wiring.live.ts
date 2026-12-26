// The designer's heavy half: the client, the route and the v3 adapter, which carries the
// whole v3 catalogue. wiring.ts loads this module with import() when the panel opens a session, so the Account page's
// bundle never carries the catalogue; nothing else imports it.
import type { Ctx } from '@core';
import type { DesignerDeps, ModelRow } from './client';
import type { Reading } from './loop';
import { sendCompletion } from './route';
import type { ConformNote, DesignerSession, Line } from './session';
// What the account is served: served.ts (the one place that knows it), kept in step by <ServedSync /> while the panel is
// open; unknown parts count as served (a false conform note is the worse error).
import { servedNow } from './served';
import { snapshot } from '@core/ctx';
import { keepTheme, previewTheme } from '@core/themeApply';
import { agentDeps, isPlaced } from './agentCore';
import { createAgentSession } from './agentSession';
import { panelSteps, type KeepDoc, type KeepResult } from './apply';
import { conformNotes, designerContract, read, textsOf, type Json, type V3Proposal } from './v3adapter';
import { canonicalText } from '../v3/read';
import { buildFull } from '../v3/documents';
import { layoutChanges, nameKey } from './layoutSummary';
import { vendorWord } from './words';

/** What the live half needs from core (wiring.ts binds them; tests pass fakes). */
export interface CoreSeams {
  captureCtx(): Ctx;
  alive(ctx: Ctx): boolean;
  identityEpoch(): number;
  /** Calls back on a target, realm or account change; returns the unsubscribe. */
  watch(changed: () => void): () => void;
  /** The scoped catalogue's 'explain' rows for the computer of `ctx` ([] without one). Rejects when unread. */
  explainRows(ctx: Ctx, signal?: AbortSignal): Promise<readonly ModelRow[]>;
  nowComputer: DesignerDeps<V3Proposal, Ctx>['nowComputer'];
  today(): string;
}

type O = Record<string, Json>;
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The single gate: the reader in proposal mode, then the word rule over every supplied text; the first hit refuses. */
export function readGate(text: string): Reading<V3Proposal> {
  const r = read(text);
  if (!r.ok) return r;
  for (const t of textsOf(r.doc.doc)) if (vendorWord(t.text) !== null) return { ok: false, code: 'word', path: t.path };
  return r;
}

/** A page arrangement (v3 PageArr: "default" | {view, views: {[view]: "default" | {[screen]: "default" | TemplateArr}}})
 *  -> how many of its screens it arranges, or -1 when it says nothing of its own (all "default"). A page that only
 *  picks its view counts with 0 screens. */
function screensArranged(page: Json): number {
  if (!isObj(page)) return -1;
  let screens = 0;
  if (isObj(page.views)) for (const v of Object.values(page.views)) if (isObj(v)) for (const s of Object.values(v)) if (s !== 'default') screens++;
  return screens === 0 && page.view === 'default' ? -1 : screens;
}

/** At most this many change lines on a card; the rest are counted in one "and N more" line. */
export const CHANGE_LINES_MAX = 10;

let fullNormalized: Json | null = null;
/** The document a person starts from when the session has accepted none: the Full Hub's, read like a reply; the card
 *  says so ('summary.against'). */
export function startDocument(): { normalized: Json; kind: 'full' } {
  if (fullNormalized === null) {
    const r = read(JSON.stringify(buildFull()));
    if (!r.ok) throw new Error(`startDocument: the Full Hub document is refused (${r.code} at ${r.path})`);
    fullNormalized = r.doc.normalized as Json;
  }
  return { normalized: fullNormalized, kind: 'full' };
}

/** The card's plain lines (keys of strings.en.json): the look, the menu, the shell and how many pages are arranged,
 *  then what the page layouts change against `base` (the session's last accepted document) or the start document. */
export function summarize(p: V3Proposal, base: V3Proposal | null = null): { name: string; reason: string; summary: readonly Line[] } {
  const s = summaryLines(p);
  const changes = layoutChanges(p.normalized as Json, base ? (base.normalized as Json) : startDocument().normalized);
  if (changes.length > 0) {
    s.summary.push({ key: base ? 'summary.againstLast' : 'summary.against' });
    s.summary.push(...changes.slice(0, CHANGE_LINES_MAX));
    if (changes.length > CHANGE_LINES_MAX) s.summary.push({ key: 'summary.more', vars: { count: String(changes.length - CHANGE_LINES_MAX) } });
  }
  return s;
}

function summaryLines(p: V3Proposal): { name: string; reason: string; summary: Line[] } {
  const d = isObj(p.doc) ? p.doc : {};
  const lines: Line[] = [];
  const look = d.look;
  lines.push({ key: look === 'account' ? 'summary.lookKept' : isObj(look) && 'builtin' in look ? 'summary.lookBuiltin' : 'summary.lookOwn' });
  const nav = d.nav;
  if (nav === 'account') lines.push({ key: 'summary.navKept' });
  else if (nav === 'default') lines.push({ key: 'summary.navDefault' });
  else if (isObj(nav)) {
    const groups = Array.isArray(nav.groups) ? (nav.groups as Json[]) : [];
    const entries = groups.reduce<number>((n, g) => n + (isObj(g) && Array.isArray(g.entries) ? g.entries.length : 0), 0);
    lines.push({ key: 'summary.nav', vars: { groups: String(groups.length), entries: String(entries) } });
  }
  const layout = d.layout;
  if (layout === 'account') lines.push({ key: 'summary.layoutKept' });
  else if (layout === 'default') lines.push({ key: 'summary.layoutDefault' });
  else if (isObj(layout)) {
    const shell = layout.shell;
    if (shell === 'default') lines.push({ key: 'summary.shellDefault' });
    else if (typeof shell === 'string') lines.push({ key: 'summary.shell', vars: { shell: `#${nameKey.shell(shell)}` } });
    else lines.push({ key: 'summary.shellOwn' });
    const arranged = isObj(layout.pages)
      ? Object.entries(layout.pages).map(([page, arr]) => [page, screensArranged(arr)] as const).filter(([, n]) => n >= 0)
      : [];
    lines.push({ key: 'summary.pages', vars: { count: String(arranged.length), screens: String(arranged.reduce((a, [, n]) => a + n, 0)) } });
    // Then each page it arranges, by its id, in the document's order, with its screens.
    // A page that only picks its view has no screen line (its view change is a change line): never "0 screens", which
    // the "one" form of French and Portuguese would read as one.
    for (const [page, screens] of arranged) if (screens > 0) lines.push({ key: 'summary.page', vars: { page: `#${nameKey.page(page)}`, count: String(screens) } });
  }
  return { name: typeof d.name === 'string' ? d.name : '', reason: typeof d.reason === 'string' ? d.reason : '', summary: lines };
}


/** The real deps over the given core seams: route.ts sendCompletion, the adapter and the word rule. */
export function liveDeps(core: CoreSeams): DesignerDeps<V3Proposal, Ctx> {
  return {
    call: sendCompletion,
    captureCtx: core.captureCtx,
    alive: core.alive,
    identityEpoch: core.identityEpoch,
    explainModels: (signal) => core.explainRows(core.captureCtx(), signal),
    nowComputer: core.nowComputer,
    contract: designerContract,
    // No kept document is handed in: keeping stores none.
    current: () => null,
    // The session's last accepted proposal, carried into the next message as the document being edited: its
    // canonical text (current cv, sentinels kept), never the normalized one.
    docText: (p) => canonicalText(p.doc),
    today: core.today,
    read: readGate,
    summarize,
    conform: (p): readonly ConformNote[] => conformNotes(p, { served: servedNow() }),
    watch: core.watch,
  };
}

/** The panel's session: the dashboard agent on the person's computer (agentSession.ts). The single model call above
 *  (client.ts, route.ts, loop.ts) opens no session any more. */
export const openLive = (core: CoreSeams): DesignerSession => createAgentSession(agentDeps(core, {
  read: readGate,
  summarize,
  conform: (p, place) => conformNotes(p, { served: servedNow(), place }),
}));

/** Preview and Keep through core's theme apply seam (apply.ts): Preview draws the card's NORMALIZED document (the
 *  shell resolves it per tier); Keep saves its CANONICAL document (the reader's strict one: current cv, sentinels
 *  kept), with the normalized one beside it. While no shell has registered, no preview starts and keeping answers
 *  'failed'. */
const docsOf = (doc: unknown): KeepDoc => {
  if (isPlaced(doc)) return { canonical: doc.proposal.doc, normalized: doc.proposal.normalized, place: doc.place, connections: doc.connections };
  const p = doc as V3Proposal;
  return { canonical: p.doc, normalized: p.normalized };
};
const steps = panelSteps({ previewTheme, keepTheme }, docsOf, () => snapshot().account ?? '');
export const previewLive = (doc: unknown, onEnded?: () => void): (() => void) | null => steps.preview(doc, onEnded);
export const keepLive = (doc: unknown): Promise<KeepResult> => steps.keep(doc);
