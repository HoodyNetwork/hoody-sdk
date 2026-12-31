// Billing > Documents: its data, a core source of the billing page under its own keys (it never shares a cache entry with
// data.ts). Every route is the Hoody API's, base scope, through core (never fetch):
//   GET   /wallet/billing-profile          the saved billing details (sensitive: frames refuse it)
//   PATCH /wallet/billing-profile          save or clear them (expected_version + this save's change_ref)
//   GET   /wallet/invoices                 document summaries (server paging, number search, kind and status)
//   GET   /wallet/invoices/{id}            one document's detail (the billing details it was issued with)
//   GET   /wallet/invoices/{id}/pdf        its PDF (bytes, bounded)
//   POST  /wallet/invoices/generate/{id}   create the document of a past purchase (?expected_profile_version)
//   POST  /wallet/invoices/{id}/reissue    replace an invoice with one that shows the saved details
//   GET   /wallet/transactions             Past purchases (document_status=missing)
//   GET   /wallet/transactions/{id}        one purchase (how a lost generation proves itself)
// A change whose answer is lost is held under its own lock (in every realm view: billing belongs to the account),
// nothing is resent, Check again only reads, and only a read that proves it (logic.ts saveProves, generateProves,
// reissueProves) or the person's warned Stop tracking frees it.
import { coreSource, defineRoute, downloadApi, useChangesVersion, type HeldRow, type SourceTable } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type DocDetail, type DocPage, type Generated, type ProfileBody, type ProfileView, type Purchase, type PurchasePage, type Reissued,
  LIST_MAX, generateProves, isPdf, parseDocDetail, parseDocPage, parseGenerated, parseProfileView, parsePurchase, parsePurchasePage, parseReissued, pdfName,
  reissueProves, saveProves, type DocKind,
} from './logic';

const BODY = ['expected_version', 'change_ref', 'clear', 'buyer_type', 'legal_name', 'attention', 'address_line1', 'address_line2', 'city', 'region', 'postal_code', 'country_code', 'tax_id', 'invoice_email'] as const;

/** The largest PDF the Hub saves: the API's own bound (a document is a few hundred kilobytes; more is refused before it
 *  is kept). */
export const PDF_MAX_BYTES = 10 * 1024 * 1024;

export const docRoutes = {
  profile: defineRoute({ method: 'GET', path: '/wallet/billing-profile', scope: 'base' }),
  saveProfile: defineRoute({
    method: 'PATCH', path: '/wallet/billing-profile', scope: 'base', body: [...BODY],
    codes: ['BILLING_PROFILE_INVALID', 'BILLING_PROFILE_CHANGED'],
    refuses: ['BILLING_PROFILE_INVALID', 'BILLING_PROFILE_CHANGED'],
  }),
  list: defineRoute({ method: 'GET', path: '/wallet/invoices', scope: 'base', query: ['page', 'limit', 'sort_by', 'sort_order', 'filter', 'document_kind'] }),
  detail: defineRoute({ method: 'GET', path: '/wallet/invoices/:id', scope: 'base' }),
  pdf: defineRoute({ method: 'GET', path: '/wallet/invoices/:id/pdf', scope: 'base', bytes: true, maxBytes: PDF_MAX_BYTES, codes: ['INVOICE_SUPERSEDED', 'DOCUMENT_RENDER_UNAVAILABLE'] }),
  generate: defineRoute({
    method: 'POST', path: '/wallet/invoices/generate/:id', scope: 'base', query: ['expected_profile_version'],
    codes: ['INVOICE_NOT_ELIGIBLE', 'BILLING_PROFILE_CHANGED'],
    refuses: ['INVOICE_NOT_ELIGIBLE', 'BILLING_PROFILE_CHANGED'],
  }),
  reissue: defineRoute({
    method: 'POST', path: '/wallet/invoices/:id/reissue', scope: 'base', body: ['expected_profile_version'],
    codes: ['BILLING_PROFILE_CHANGED', 'BILLING_PROFILE_REQUIRED', 'INVOICE_DETAILS_UNCHANGED', 'INVOICE_SUPERSEDED', 'INVOICE_REISSUE_REVIEW_REQUIRED'],
    refuses: ['BILLING_PROFILE_CHANGED', 'BILLING_PROFILE_REQUIRED', 'INVOICE_DETAILS_UNCHANGED', 'INVOICE_SUPERSEDED', 'INVOICE_REISSUE_REVIEW_REQUIRED'],
  }),
  purchases: defineRoute({ method: 'GET', path: '/wallet/transactions', scope: 'base', query: ['page', 'limit', 'sort_by', 'sort_order', 'purchases_only', 'document_status'] }),
  purchase: defineRoute({ method: 'GET', path: '/wallet/transactions/:id', scope: 'base' }),
} as const;

/** One lock per change kind; each across realm views (billing belongs to the account). */
export const DOC_LOCKS = { save: 'billing-docs-profile', generate: 'billing-docs-generate', reissue: 'billing-docs-reissue' } as const;

export interface SaveVars {
  body: ProfileBody;
}
export interface GenerateVars {
  tx: string;
  /** The billing details revision the person reviewed. */
  version: number;
}
export interface ReissueVars {
  id: string;
  version: number;
}
export interface PurchaseAsk {
  page: number;
  limit: number;
}

const need = <T>(v: T | null): T => {
  // A malformed or contradictory answer is a failed read, never a fact.
  if (v === null) throw new Error('BAD_SHAPE');
  return v;
};

// Reads a change's effect shows in without proving it: read again when it is proved applied (a done answer or a proving
// read-back), never part of its proof.
const lists = (keys: readonly string[]) => ({ invalidate: () => source.invalidate(keys) });

const table: SourceTable = {
  reads: {
    docProfile: { route: docRoutes.profile, select: (raw): ProfileView => need(parseProfileView(raw)), keepFailed: true },
    docList: { route: docRoutes.list, input: (q: Record<string, string>) => ({ query: q }), select: (raw): DocPage => need(parseDocPage(raw)), keepFailed: true },
    docDetail: { route: docRoutes.detail, input: (id: string) => ({ params: { id } }), select: (raw, id: string): DocDetail => need(parseDocDetail(raw, id)), keepFailed: true },
    docPurchases: {
      route: docRoutes.purchases,
      input: (p: PurchaseAsk) => ({ query: { page: String(p.page), limit: String(Math.min(p.limit, LIST_MAX)), sort_by: 'created_at', sort_order: 'desc', purchases_only: 'true', document_status: 'missing' } }),
      select: (raw): PurchasePage => need(parsePurchasePage(raw, 'missing')),
      keepFailed: true,
    },
    docPurchase: { route: docRoutes.purchase, input: (id: string) => ({ params: { id } }), select: (raw, id: string): Purchase => need(parsePurchase(raw, id)) },
  },
  changes: {
    docSave: {
      route: docRoutes.saveProfile,
      input: (v: SaveVars) => ({ body: v.body }),
      select: (raw) => parseProfileView(raw) ?? undefined,
      // A 2xx proves the save only when it is this save's own: the next revision with its change reference.
      settles: (raw, v: SaveVars) => {
        const view = parseProfileView(raw);
        return !!view && view.changeRef === v.body.change_ref && view.version > v.body.expected_version && (v.body.clear ? view.profile === null : view.profile !== null);
      },
      // Only the details prove a save; the documents (whether one may be replaced now) are read again beside it.
      reads: ['docProfile'],
      coreReads: [lists(['docDetail', 'docList'])],
      lock: DOC_LOCKS.save,
      lockKey: () => ({ profile: 1 }),
      identity: (v: SaveVars) => ({ expected: v.body.expected_version, ref: v.body.change_ref, clear: v.body.clear === true }),
      acrossRealms: true,
      proves: saveProves,
    },
    docGenerate: {
      route: docRoutes.generate,
      input: (v: GenerateVars) => ({ params: { id: v.tx }, query: { expected_profile_version: String(v.version) } }),
      select: (raw) => parseGenerated(raw) ?? undefined,
      settles: (raw) => parseGenerated(raw) !== null,
      // Only its own purchase proves it (a failing list never holds the proof up); the lists are read again beside it.
      reads: ['docPurchase'],
      coreReads: [lists(['docPurchases', 'docList'])],
      lock: DOC_LOCKS.generate,
      lockKey: (v: GenerateVars) => ({ tx: v.tx }),
      identity: (v: GenerateVars) => ({ tx: v.tx, version: v.version }),
      acrossRealms: true,
      proves: generateProves,
    },
    docReissue: {
      route: docRoutes.reissue,
      input: (v: ReissueVars) => ({ params: { id: v.id }, body: { expected_profile_version: v.version } }),
      select: (raw, v: ReissueVars) => parseReissued(raw, v.id) ?? undefined,
      settles: (raw, v: ReissueVars) => parseReissued(raw, v.id) !== null,
      // Only the replaced invoice and its successor prove it; the list is read again beside it.
      reads: ['docDetail'],
      coreReads: [lists(['docList'])],
      lock: DOC_LOCKS.reissue,
      lockKey: (v: ReissueVars) => ({ id: v.id }),
      identity: (v: ReissueVars) => ({ id: v.id, version: v.version }),
      acrossRealms: true,
      proves: reissueProves,
    },
  },
};

// No keyed fixture answers: under the fixture transport the routes go to core's fixture rules (documents/fixtures.ts), so
// paging, a held change, its read-back and Stop tracking run as they do live.
const source = coreSource('billing', table);

export const useProfile = (o?: { enabled?: boolean }) => source.useQuery<ProfileView>('docProfile', undefined, o);
export const useDocList = (q: Record<string, string>, o?: { enabled?: boolean }) => source.useQuery<DocPage, Record<string, string>>('docList', q, o);
export const useDocDetail = (id: string | undefined) => source.useQuery<DocDetail, string>('docDetail', id ?? '', { enabled: !!id });
export const usePurchases = (p: PurchaseAsk, o?: { enabled?: boolean }) => source.useQuery<PurchasePage, PurchaseAsk>('docPurchases', p, o);
export const usePurchase = (id: string | undefined) => source.useQuery<Purchase, string>('docPurchase', id ?? '', { enabled: !!id });

/** What one press of a change answered: its outcome, its parsed answer and refusal code, and its hold while unknown. */
export interface ChangeResult<T> {
  outcome: 'done' | 'pending' | 'failed' | 'not_sent' | 'stale';
  data?: T;
  code?: string;
  hold?: string;
  /** What core answered (its status, trace id and route) or what was thrown: the error a band explains. */
  error?: unknown;
  /** The person answered Cancel to the 2FA prompt: nothing was sent, nothing to say. */
  cancelled?: true;
}

/** Codes whose words and link the kit owns (a hand-off to the served Hub, a frame, a token's limits, signing in, a rate
 *  limit, a suspension, maintenance, a refused permission): a band then gives no sentence of its own. */
export const kitSpeaks = (code: string | null | undefined): boolean =>
  !!code && (/^(STANDALONE_|FRAMED_|TOKEN_)/.test(code) || ['RATE_LIMIT_EXCEEDED', 'INVALID_TOKEN', 'UNAUTHORIZED', 'ACCOUNT_BANNED', 'API_MAINTENANCE', 'INSUFFICIENT_PERMISSIONS', 'FORBIDDEN'].includes(code));

/** Codes a change is refused with when the billing details moved after they were read (another tab, another device). */
const PROFILE_MOVED = new Set(['BILLING_PROFILE_CHANGED', 'BILLING_PROFILE_REQUIRED']);
const movedListeners = new Set<(version: number) => void>();
/** Calls `cb` with the revision a change was refused against whenever the details moved; returns the unsubscribe. The
 *  details are read again by then. */
export function onProfileMoved(cb: (version: number) => void): () => void {
  movedListeners.add(cb);
  return () => void movedListeners.delete(cb);
}
/** Whether the shown revision moved past the one a change was refused against: off (false) until a fresh, newer read. */
export function useMovedGate(profile: ReturnType<typeof useProfile>): boolean {
  const [refused, setRefused] = useState<number | null>(null);
  useEffect(() => onProfileMoved((v) => setRefused((r) => (r === null ? v : Math.max(r, v)))), []);
  const fresh = refused !== null && !!profile.data && !profile.isError && !profile.isFetching && profile.data.version > refused;
  if (fresh) setRefused(null);
  return refused !== null && !fresh;
}
/** The billing details revision a change was sent against. */
const versionOf = (vars: unknown): number | null => {
  const v = vars as { version?: unknown; body?: { expected_version?: unknown } } | null;
  const n = typeof v?.version === 'number' ? v.version : v?.body?.expected_version;
  return typeof n === 'number' ? n : null;
};

/** One change of this view: one send per press (a ref turns `running` on in the press itself, so two presses in one tick
 *  send once), its held sends as core keeps them (from any mount, any tab), Check again per hold (reads only) and the
 *  warned Stop tracking of exactly the hold shown. */
function useChange<T, V>(key: 'docSave' | 'docGenerate' | 'docReissue') {
  const m = source.useMutation<T | undefined, V>(key);
  const mref = useRef(m);
  mref.current = m;
  const busy = useRef(false);
  const [running, setRunning] = useState(false);
  const run = useCallback(async (vars: V): Promise<ChangeResult<T>> => {
    if (busy.current) return { outcome: 'not_sent', code: 'BUSY' };
    busy.current = true;
    setRunning(true);
    try {
      const r = await mref.current.mutateAsync(vars);
      const out: ChangeResult<T> = { outcome: r.outcome as ChangeResult<T>['outcome'] };
      if (r.data !== undefined) out.data = r.data;
      if (r.code !== undefined) out.code = r.code;
      const hold = (r as { hold?: string }).hold;
      if (r.outcome === 'pending' && hold) out.hold = hold;
      if (r.outcome !== 'done') out.error = r;
      if ((r as { cancelled?: boolean }).cancelled === true) out.cancelled = true;
      // Refused because the details moved: read them again now, and tell the view which revision is out of date (its
      // Clear, Create invoice and Replace stay off until a fresh read shows a newer one).
      const was = versionOf(vars);
      if (r.outcome === 'failed' && r.code !== undefined && PROFILE_MOVED.has(r.code) && was !== null) {
        void source.invalidate(['docProfile']);
        for (const cb of movedListeners) cb(was);
      }
      return out;
    } catch (e) {
      return { outcome: 'failed', code: 'CALL_FAILED', error: e };
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }, []);
  // Re-read on every change of core's holds: a hold made or freed elsewhere (another tab, Stop tracking) shows here.
  useChangesVersion();
  const held = m.held();
  const check = useCallback(async (row: HeldRow): Promise<boolean> => mref.current.readBack({ hold: row.hold }).catch(() => false), []);
  const stop = useCallback(async (row: HeldRow): Promise<boolean> => mref.current.dismissHeld(row).catch(() => false), []);
  return { run, running, held, check, stop };
}

export const useSaveProfile = () => useChange<ProfileView, SaveVars>('docSave');
export const useGenerate = () => useChange<Generated, GenerateVars>('docGenerate');
export const useReissue = () => useChange<Reissued, ReissueVars>('docReissue');

/** A held change's identity as its record keeps it (lockKey + identity): never a secret. */
export const identityOf = (row: HeldRow): Record<string, unknown> => (row.identity && typeof row.identity === 'object' ? (row.identity as Record<string, unknown>) : {});

export type PdfOutcome = { ok: true } | { ok: false; code: string | null; error?: unknown };

// One download per document at a time, whichever button started it (the row's menu or the drawer): a second press while
// one runs gets the same outcome, never a second request or a second file. A failure is told to every listener (the
// view), so it stays shown when the drawer that started it has closed.
const pdfFlights = new Map<string, Promise<PdfOutcome>>();
const pdfListeners = new Set<(id: string, o: Extract<PdfOutcome, { ok: false }>) => void>();
/** Calls `cb` with every failed download (the document and why); returns the unsubscribe. */
export function onPdfFailed(cb: (id: string, o: Extract<PdfOutcome, { ok: false }>) => void): () => void {
  pdfListeners.add(cb);
  return () => void pdfListeners.delete(cb);
}

/** Downloads a document's PDF through core's bounded byte read and saves it. Only a real PDF is saved (its media type and
 *  signature): a JSON error answer is never saved as a file. */
export function savePdf(doc: { id: string; kind: DocKind; number: string }): Promise<PdfOutcome> {
  const running = pdfFlights.get(doc.id);
  if (running) return running;
  const p = fetchPdf(doc).then((o) => {
    pdfFlights.delete(doc.id);
    if (!o.ok) for (const cb of pdfListeners) cb(doc.id, o);
    return o;
  });
  pdfFlights.set(doc.id, p);
  return p;
}

async function fetchPdf(doc: { id: string; kind: DocKind; number: string }): Promise<PdfOutcome> {
  try {
    const file = await downloadApi(docRoutes.pdf, { params: { id: doc.id } });
    if (!isPdf(file.type, file.bytes)) return { ok: false, code: 'NOT_A_PDF' };
    const saved = file.save(pdfName(file.name, doc.kind, doc.number));
    return 'refused' in saved ? { ok: false, code: 'SAVE_REFUSED' } : { ok: true };
  } catch (e) {
    const code = e && typeof e === 'object' && typeof (e as { code?: unknown }).code === 'string' ? (e as { code: string }).code : null;
    return { ok: false, code, error: e };
  }
}
