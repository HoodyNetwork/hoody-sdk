// The designer's session: the models it may use, the computer it runs on, and one
// person message at a time through runMessage. Everything outside is injected (deps), so the races are testable:
// each message pins its ctx, model, attempt number and identityEpoch(), and stillMine() is the loop's isCurrent().
import { REPAIR_HINTS, refusalKeyOf } from './codes';
import { LIST_ORDER, type ContractNode, type DesignerContract } from './contract';
import { forWire, fullSchema, type Wire } from './jsonSchema';
import { DEFAULT_CHAIN, runMessage, type CallOutcome, type Msg, type Reading } from './loop';
import { buildSystem } from './prompt';
import type { Format } from './result';
import { DESIGNER_MAX_BYTES, DESIGNER_MAX_TOKENS, DESIGNER_TIMEOUT_MS, SCHEMA_NAME, type DesignerBody } from './route';
import type { ComputerChoice, ConformNote, DesignerSession, Line, MessageOutcome, ModelChoice } from './session';
import { estimateLine, usageView } from './usage';
import { ANYWHERE_WORD, vendorWord } from './words';

/** Hoody AI's provider prefix (core/providers/catalogue.ts HOODY): its models are not offered here. */
export const HIDDEN_PREFIX = 'hoody-ai';
/** The wishes a message carries: this one and the three before it (the history bound). */
export const WISHES_KEPT = 4;
/** Whether one live call on a Messages model has been seen to accept the reduced schema built from the real document
 *  contract. Until it has, a Messages model starts where json_object would be, i.e. at plain text (Messages rejects
 *  json_object). Turning it on is this one line. */
export const MESSAGES_SCHEMA_LIVE_CHECKED = false;
/** The format chain a model starts on, by its wire. */
export const chainFor = (wire: Wire, checked = MESSAGES_SCHEMA_LIVE_CHECKED): readonly Format[] =>
  wire === 'messages' && !checked ? ['none'] : DEFAULT_CHAIN;
/** Room left under the route ceiling for the JSON framing of the body. */
const BODY_MARGIN = 4 * 1024;

/** One row of the scoped catalogue's 'explain' list (catalogue(raw) then list(cat, 'explain', …)). */
export interface ModelRow extends ModelChoice {
  /** The wire the model's provider speaks (wiring.ts wireOf: Messages for provider anthropic); 'default' when absent. */
  wire?: Wire;
}

export interface DesignerDeps<D, C = unknown> {
  /** The one send (route.ts sendCompletion). Never rejects. */
  call(body: DesignerBody, o: { ctx: C; signal: AbortSignal }): Promise<CallOutcome>;
  /** core capture(): account, computer, realm. */
  captureCtx(): C;
  /** core alive(ctx). */
  alive(ctx: C): boolean;
  /** core identityEpoch(). */
  identityEpoch(): number;
  /** The scoped catalogue's 'explain' list, read fresh at each call (selection, and again at submission), under the
   *  scope of the call; `signal` aborts when that scope ends (a target, realm or account change, or close). */
  explainModels(signal?: AbortSignal): Promise<readonly ModelRow[]>;
  /** The computer Ask would send to now; null when there is none. */
  nowComputer(): ComputerChoice | null;
  contract(): DesignerContract;
  /** The document being edited when the session has accepted none yet (the last kept one), as JSON text, or null. */
  current(): string | null;
  /** An accepted document as the JSON text the next message's prompt carries as the document being edited (the
   *  canonical document). Absent: accepted documents are not carried (current() only). */
  docText?(doc: D): string;
  today(): string;
  /** The single gate: proposal-mode reader then the word rule. */
  read(text: string): Reading<D>;
  /** The card's lines. `base` is the document this one was made from: the scope's last accepted one, or null (the
   *  start document: wiring.live.ts startDocument). */
  summarize(doc: D, base: D | null): { name: string; reason: string; summary: readonly Line[] };
  conform(doc: D): readonly ConformNote[];
  /** Calls back on a target, realm or account change (core subscribe); returns the unsubscribe. */
  watch?(changed: () => void): () => void;
  /** Whether the Messages live schema check has passed (tests only; the build reads MESSAGES_SCHEMA_LIVE_CHECKED). */
  messagesChecked?: boolean;
}

const utf8 = (s: string): number => new TextEncoder().encode(s).length;
const hidden = (spec: string): boolean => spec.slice(0, spec.indexOf('/')) === HIDDEN_PREFIX;
const endLine = (why: string): Line => ({ key: 'end.' + why });
/** Every name a document path may hold that the contract itself gives (object keys, map keys, list ids and block ids),
 *  less those the provider-word rule refuses (an icon or destination id such as a provider's own name): a refusal line
 *  never names a provider. */
export function contractNames(dc: DesignerContract): Set<string> {
  const all = allContractNames(dc);
  for (const n of [...all]) if (vendorWord(n) !== null) all.delete(n);
  return all;
}

function allContractNames(dc: DesignerContract): Set<string> {
  const names = new Set<string>();
  const seen = new Set<ContractNode>();
  const visit = (n: ContractNode): void => {
    if (seen.has(n)) return;
    seen.add(n);
    if (n.kind === 'object') for (const f of n.fields) { names.add(f.key); visit(f.node); }
    else if (n.kind === 'map') { for (const k of n.keys) names.add(k); visit(n.value); }
    else if (n.kind === 'list') visit(n.items);
    else if (n.kind === 'choice') for (const o of n.options) visit(o);
  };
  visit(dc.contract);
  for (const d of Object.values(dc.defs ?? {})) visit(d);
  for (const k of LIST_ORDER) for (const v of dc.lists[k]) names.add(v);
  for (const b of dc.blocks) names.add(b.id);
  return names;
}

/** The refusal's path as the panel shows it: each segment that is an index or a name the contract gives is kept, any
 *  other (a key the model made up: it may name a provider, a person or anything else) shows as "…". */
export function shownPath(path: string, names: ReadonlySet<string>): string {
  if (!path) return '/';
  const segs = path.split('/').slice(1);
  const unescape = (s: string): string => s.replace(/~1/g, '/').replace(/~0/g, '~');
  return '/' + segs.map((s) => (/^\d{1,4}$/.test(s) || (names.has(unescape(s)) && vendorWord(unescape(s)) === null) ? s : '…')).join('/');
}

/** A model's label as the panel shows it, in short: a router service in front of the model (words.ts ANYWHERE_WORD)
 *  reads "AI service". The label is the person's own computer's (their own providers and models). */
export function shownLabel(label: string): string {
  const out = label.replace(new RegExp(ANYWHERE_WORD.split('').join('[\\s._-]*'), 'gi'), 'AI service');
  return vendorWord(out) === ANYWHERE_WORD ? 'AI service' : out;
}

/** The panel's line for the reader's last refusal: its own strings row when codes.ts knows the code, else the generic
 *  row naming the code (the reader's own code word). The path is a JSON pointer, plain text, with only the contract's
 *  own names in it (shownPath). */
export const refusalLine = (code: string, path: string, names: ReadonlySet<string> = new Set()): Line =>
  Object.prototype.hasOwnProperty.call(REPAIR_HINTS, code)
    ? { key: refusalKeyOf(code), vars: { path: shownPath(path, names) } }
    : { key: 'refusal.other', vars: { code: /^[a-z][a-z:-]{0,31}$/.test(code) ? code : '…', path: shownPath(path, names) } };

/** The output cap: half the proposal's byte ceiling (a token is at least two bytes of JSON), at most 16384. */
export const maxTokensFor = (dc: DesignerContract): number => Math.min(DESIGNER_MAX_TOKENS, Math.ceil(dc.proposalBytes / 2));

/** The user turn: the earlier wishes (oldest first) and this one. A single turn, so the last role is always the user's. */
export function userTurn(wishes: readonly string[]): string {
  if (wishes.length === 1) return wishes[0] as string;
  const earlier = wishes.slice(0, -1).map((w) => '- ' + w).join('\n');
  return 'Earlier wishes:\n' + earlier + '\n\nNow: ' + wishes[wishes.length - 1];
}

export function createDesignerSession<D, C = unknown>(deps: DesignerDeps<D, C>): DesignerSession {
  let attempt = 0;
  let inflight: AbortController | null = null;
  let unwatch: (() => void) | null = null;
  let listed: readonly ModelRow[] = [];
  const wishes: string[] = [];
  /** Format memory per spec, for the scope's lifetime: a fresh map per scope, so a loop still writing into the old
   *  scope's map after a reset leaves the new one untouched. */
  let memory = new Map<string, Format>();
  /** The scope generation: reset() moves it on, so a read or a message begun in an older scope writes nothing. */
  let scopeGen = 0;
  /** Aborts every catalogue read of the current scope when it ends (reset, close). */
  let scopeReads = new AbortController();
  let closedNow = false;
  /** Models refused with unsupported_setting for max_tokens: never sent uncapped, never offered again. */
  const uncapped = new Set<string>();
  /** The cap the daemon applied in a result, per spec (the estimate's output side). */
  const applied = new Map<string, number>();
  /** The last accepted document of this scope (docText), carried as the document being edited. */
  let accepted: string | null = null;
  /** The same document as read (the card summary's base for the next one). */
  let acceptedDoc: D | null = null;
  const scopeListeners = new Set<() => void>();

  const bump = (): void => {
    attempt++;
    inflight?.abort();
    inflight = null;
  };
  // A target, realm or account change: the message in flight is dropped, and nothing learned or written in the old
  // scope (wishes, the accepted document, the model list and each model's memory) is kept for the new one.
  const endReads = (): void => {
    scopeGen++;
    scopeReads.abort();
    scopeReads = new AbortController();
  };
  const reset = (): void => {
    bump();
    endReads();
    wishes.length = 0;
    accepted = null;
    acceptedDoc = null;
    listed = [];
    memory = new Map();
    uncapped.clear();
    applied.clear();
    for (const l of [...scopeListeners]) l();
  };
  const arm = (): void => {
    if (!unwatch && deps.watch) unwatch = deps.watch(reset);
  };
  arm();

  const usable = (rows: readonly ModelRow[]): ModelRow[] => rows.filter((m) => !hidden(m.spec) && !uncapped.has(m.spec));

  function system(): string {
    return buildSystem({ contract: deps.contract(), current: accepted ?? deps.current(), today: deps.today() });
  }

  /** The body for one call; sizes are checked by the caller against the route ceiling. */
  function bodyOf(spec: string, sys: string, messages: readonly Msg[], format: Format, cap: number, wire: Wire): DesignerBody {
    const settings: DesignerBody['settings'] = { max_tokens: cap };
    if (format === 'json_object') settings.response_format = { type: 'json_object' };
    if (format === 'json_schema') settings.response_format = { type: 'json_schema', name: SCHEMA_NAME, schema: forWire(fullSchema(deps.contract()), wire) };
    return { model: spec, system: sys, messages: messages.map((m) => ({ role: m.role, content: m.content })), settings, timeout_ms: DESIGNER_TIMEOUT_MS };
  }

  async function send(wish: string, spec: string): Promise<MessageOutcome> {
    bump();
    arm();
    const mine = attempt;
    const gen = scopeGen;
    const mem = memory;
    const epoch = deps.identityEpoch();
    const ctx = deps.captureCtx();
    const stillMine = (): boolean => attempt === mine && scopeGen === gen && deps.identityEpoch() === epoch && deps.alive(ctx);
    const none = usageView([], 0);
    const end = (why: Extract<MessageOutcome, { k: 'end' }>['why']): MessageOutcome => ({ k: 'end', why, text: endLine(why), usage: none });

    const pc = deps.nowComputer();
    if (!pc || !pc.running) return end('noComputer');
    if (uncapped.has(spec)) return end('uncapped');
    // The submission check: the model must still be in the explain list now.
    let rows: readonly ModelRow[];
    try {
      rows = await deps.explainModels(scopeReads.signal);
    } catch {
      return stillMine() ? end('modelsUnread') : { k: 'stale' };
    }
    if (!stillMine()) return { k: 'stale' };
    listed = rows;
    const row = usable(rows).find((m) => m.spec === spec);
    if (!row) return end('noModel');

    const dc = deps.contract();
    const cap = maxTokensFor(dc);
    const sys = system();
    const wire = row.wire ?? 'default';
    // The history bound: the last WISHES_KEPT wishes, fewer when the largest body would pass the route ceiling.
    const kept = [...wishes, wish].slice(-WISHES_KEPT);
    const fits = (ws: readonly string[]): boolean => {
      const repairRoom = dc.proposalBytes + 512;
      const probe = bodyOf(spec, sys, [{ role: 'user', content: userTurn(ws) }], 'json_schema', cap, wire);
      return utf8(JSON.stringify(probe)) + repairRoom <= DESIGNER_MAX_BYTES - BODY_MARGIN;
    };
    while (kept.length > 1 && !fits(kept)) kept.shift();
    if (!fits(kept)) return end('tooLong');

    const res = await runMessage<D>({
      spec, maxTokens: cap, echoLimitBytes: dc.proposalBytes, memory: mem,
      chain: chainFor(wire, deps.messagesChecked ?? MESSAGES_SCHEMA_LIVE_CHECKED),
      history: [{ role: 'user', content: userTurn(kept) }],
      isCurrent: stillMine,
      read: deps.read,
      call: async ({ messages, format }) => {
        const ac = new AbortController();
        inflight = ac;
        const out = await deps.call(bodyOf(spec, sys, messages, format, cap, wire), { ctx, signal: ac.signal });
        if (inflight === ac) inflight = null;
        return out;
      },
    });
    // The loop's last scope check ran before it returned: a scope change in between (a microtask later) must not let
    // this answer write the old scope's wish, document, cap or refusal into the new scope.
    if (res.k === 'stale' || !stillMine()) return { k: 'stale' };
    // A wish joins the history only once the model answered it (a reply was read: a card, or an end after a reply), so a
    // resend after a cancel, a failed or refused call or a stale answer never carries it twice ("Earlier wishes: X …
    // Now: X").
    if (res.results.length > 0) {
      wishes.push(wish);
      while (wishes.length > WISHES_KEPT) wishes.shift();
    }
    for (const r of res.results) applied.set(spec, r.applied.maxTokens);
    // The loop counts admitted completions only (a pre-call refusal is not one), so usage takes its count as is.
    const usage = usageView(res.results, res.admitted);
    if (res.k === 'end') {
      // Refused max_tokens before the model ran (the loop ends only on a current answer): marked, never sent
      // uncapped and never offered again this session.
      if (res.why === 'uncapped') uncapped.add(spec);
      if (res.why === 'refusedTwice' && res.refusal) return { k: 'end', why: res.why, text: endLine(res.why), detail: refusalLine(res.refusal.code, res.refusal.path, contractNames(dc)), usage };
      return { k: 'end', why: res.why, text: endLine(res.why), usage };
    }
    const s = deps.summarize(res.doc, acceptedDoc);
    acceptedDoc = res.doc;
    if (deps.docText) accepted = deps.docText(res.doc);
    return { k: 'card', doc: res.doc, name: s.name, reason: s.reason, summary: s.summary, notes: deps.conform(res.doc), usage };
  }

  return {
    async models() {
      if (closedNow) return [];
      const gen = scopeGen;
      // A read begun in an older scope (another computer, realm or account), or before close, is aborted and answers
      // nothing: its prices are not this scope's, so it neither replaces the list the estimate reads nor reaches the
      // panel (which reads again itself).
      let rows: readonly ModelRow[];
      try {
        rows = await deps.explainModels(scopeReads.signal);
      } catch (e) {
        if (gen !== scopeGen) return [];
        throw e;
      }
      if (gen !== scopeGen) return [];
      listed = rows;
      return usable(rows).map((m) => ({ spec: m.spec, label: shownLabel(m.label), price: m.price }));
    },
    computer: () => deps.nowComputer(),
    estimate(spec, wish) {
      const row = usable(listed).find((m) => m.spec === spec);
      if (!row || !row.price) return { key: 'estimate.unlisted' };
      const dc = deps.contract();
      const turn = userTurn([...wishes, wish].slice(-WISHES_KEPT));
      return estimateLine({ price: row.price, inputBytes: utf8(system()) + utf8(turn), maxTokens: applied.get(spec) ?? maxTokensFor(dc), replyBytes: dc.proposalBytes });
    },
    send,
    cancel: bump,
    changed: bump,
    startOver() {
      bump();
      wishes.length = 0;
      accepted = null;
      acceptedDoc = null;
    },
    close() {
      bump();
      closedNow = true;
      endReads();
      unwatch?.();
      unwatch = null;
      scopeListeners.clear();
    },
    onScope(changed) {
      scopeListeners.add(changed);
      return () => scopeListeners.delete(changed);
    },
  };
}
