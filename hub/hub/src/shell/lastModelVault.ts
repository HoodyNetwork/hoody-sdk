// lastModelVault.ts: the model chosen last (kit/pickers/lastModel.ts) goes with the person to their other browsers and devices.
//
// - One small key of the account's own vault, in its Global part: the model, how hard it thinks, and when. Nothing else.
// - Read when an account is shown, and again on focus and online, at least READ_GAP_MS apart. The later choice wins, here and there.
// - Written a moment after a choice, once for several. What was picked before there was one memory (at 0) is never written.
// - Nothing waits for it and nothing is said when it fails: this browser keeps its own choice, and the next read or choice tries again.
//   A session without the vault's right asks nothing.
import { vaultKeyPutRoute, vaultKeyRoute, type VaultKeyAnswer } from '@core';
import { api, type HubError } from '@core/api';
import { alive, capture, loggingOut, shownId, subscribe, type Ctx } from '@core/ctx';
import { hostEnv } from '@core/host-env';
import { onTeardown } from '@core/shell';
import { can } from '@core/token';
import { chosenElsewhere, lastModel, onLastModel, type LastModel } from '@kit/pickers/lastModel';
import { parseModelPrefs } from '@kit/pickers/modelPickLogic';

const KEY = 'hoody.last-model';
const READ_GAP_MS = 60_000;
const SETTLE_MS = 1500;
const WAIT_MS = 15_000;

/** What the vault holds, as last read or written: its time and the stamp a change goes with (null: no such key). */
interface There { at: number; etag: string | null }

let account: string | null = null;
let there: There | null = null;
let busy = false;
let due = false;
let readAt = Number.NEGATIVE_INFINITY;
let timer: ReturnType<typeof setTimeout> | null = null;
let unhear: (() => void) | null = null;

const wire = (l: LastModel): string => JSON.stringify({ v: 1, model: l.spec, ...(l.level ? { level: l.level } : {}), at: l.at });
/** One the person's clock elsewhere dated ahead counts as of now, so a later choice here still wins. */
function unwire(text: string): LastModel | null {
  try {
    const o = JSON.parse(text) as { model?: unknown; level?: unknown; at?: unknown } | null;
    const l = parseModelPrefs({ last: { spec: o?.model, level: o?.level, at: o?.at } }).last;
    return l ? { ...l, at: Math.min(l.at, Date.now()) } : null;
  } catch {
    return null;
  }
}
function quiet(): Ctx {
  const ctx = capture(null);
  ctx.pendingShown = true;
  return ctx;
}

async function read(ctx: Ctx): Promise<There> {
  let text: string | null = null, etag: string | null = null;
  const scrub = (r: unknown): void => {
    const d = (r as VaultKeyAnswer | null)?.data;
    if (!d || typeof d !== 'object') return;
    text = typeof d.value === 'string' ? d.value : null;
    if ('value' in d) d.value = null;
  };
  try {
    await api(vaultKeyRoute, { params: { key: KEY }, query: { if_missing: 'empty' }, ctx, scrub, timeoutMs: WAIT_MS, onEtag: (t) => { etag = t; } });
  } catch (e) {
    if ((e as HubError | null)?.status !== 404) throw e;
  }
  if (text === null) return { at: 0, etag: null };
  const last = unwire(text);
  if (last && alive(ctx)) chosenElsewhere(last);
  return { at: last?.at ?? 0, etag };
}

/** Reads what is due, then writes a choice that is later than the vault's. One at a time. */
async function sync(fresh: boolean): Promise<void> {
  if (account === null || loggingOut() || !can('vault')) return;
  if (busy) { due = true; return; }
  busy = true;
  const ctx = quiet();
  try {
    if (fresh || !there) {
      readAt = Date.now();
      const got = await read(ctx);
      if (!alive(ctx)) return;
      there = got;
    }
    const last = lastModel();
    if (!last || last.at <= there.at) return;
    const on = there.etag;
    // Until the answer is in nobody knows what stands there: the next turn reads first.
    there = null;
    let etag: string | null = null;
    const scrub = (r: unknown): void => { const d = (r as VaultKeyAnswer | null)?.data; if (d && typeof d === 'object' && 'value' in d) d.value = null; };
    await api(vaultKeyPutRoute, { params: { key: KEY }, body: { value: wire(last) }, ctx, scrub, timeoutMs: WAIT_MS, recovers: true, onEtag: (t) => { etag = t; }, ...(on === null ? { ifNoneMatch: '*' as const } : { ifMatch: on }) });
    if (alive(ctx) && etag !== null) there = { at: last.at, etag };
  } catch {
    // The choice stands in this browser; focus, online or the next choice tries again.
  } finally {
    busy = false;
    // Another choice or another account came meanwhile: its turn, once.
    if (due) { due = false; void sync(false); }
  }
}

function drop(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  there = null;
  readAt = Number.NEGATIVE_INFINITY;
}
function shown(): void {
  const now = loggingOut() ? null : shownId();
  if (now === account) return;
  drop();
  account = now;
  if (now === null) return;
  // Only now: this file starts before the page has read anything, and the kept choices can't be opened yet then.
  unhear ??= onLastModel(chose);
  void sync(true);
}
function again(): void {
  if (Date.now() - readAt >= READ_GAP_MS) void sync(true);
}
function chose(): void {
  const last = lastModel();
  if (account === null || !last || last.at === 0 || last.at <= (there?.at ?? 0)) return;
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void sync(false); }, SETTLE_MS);
}

/** Starts it, once per page; returns the stop. */
export function startLastModelVault(): () => void {
  const offs = [
    subscribe(shown),
    hostEnv().onLifecycle('focus', again),
    hostEnv().onLifecycle('online', again),
    // The key is the account's: a realm switch changes nothing here.
    onTeardown((reason) => { if (reason !== 'switch') { account = null; drop(); } }),
  ];
  shown();
  return () => { for (const off of offs) off(); unhear?.(); unhear = null; account = null; drop(); };
}
