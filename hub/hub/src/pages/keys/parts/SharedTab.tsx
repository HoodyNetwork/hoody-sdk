// Shared access tab: what a share gives, "Share this realm", and the shares that are live or paused now. A share this
// page manages (shareConforms) offers Edit details, Change what they can do and Pause/Resume; any other offers Stop only.
import {
  ActionMenu,
  Band,
  Button,
  CellLines,
  ConfirmDialog,
  Drawer,
  Facts,
  Icon,
  IconButton,
  MarkCell,
  Monogram,
  RowNote,
  Stack,
  When,
  createColumnHelper,
  DataTable,
  DetailPage,
  EmptyState,
  ErrorState,
  Faq,
  OutcomeBanner,
  Skeleton,
  SR_ONLY,
  StatusPill,
  byLocale,
  fitWidth,
  formatDateTime,
  formatTime,
  showToast,
  useDataView,
  useGo,
  useLineColumn,
  useNow,
  useSearch,
  useSearchParam,
  useStrings,
  type MenuEntry,
  type OutcomeKind,
} from "@kit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Area } from "@kit/look";
import { usePagesOf } from "@kit/pick";
import { SharedStart, type FirstShare } from "./SharedStart";
import { capture, hostEnv, servedHubUrl, useAttemptsVersion, useRealms as useCoreRealms } from "@core";
import {
  anyChangePending,
  elsewhereOfChange,
  heldEditBody,
  heldElsewhere,
  isChangePending,
  useChangesVersion,
  useEditKey,
  useFreshKey,
  useFreshList,
  useKeyList,
  useKeySends,
  useSetEnabled,
  type Change,
  useSettleChange,
  useRealm,
  useRealms,
  useStopShare,
  type Elsewhere,
  NOT_SETTLED,
  useExpiryNow,
} from "../data";
import {
  shareColumns,
  shareConforms,
  shareHandle,
  dismissUnknown,
  ledgerFor,
  settle,
  shareRows,
  status,
  unknownAliases,
  utc,
  PREFIX,
  type LedgerState,
  type ShareField,
  type ShareFieldBody,
  type ShareListRow,
  mergeHeldOps,
} from "../share-logic";
import { links } from "../links";
import { editProven, enabledProven, endsNear, RID, type Body } from "../logic";
import type { RawToken } from "../types";
import strings from "../strings.en.json";
import { DismissButton, DismissDialog } from "./Dismiss";
import { hasBanner, KeysBanner, useKeysChrome } from "./Frame";
import { pageFaq } from "../faq";
import { ShareDrawer } from "./ShareDrawer";
import { ShareEditDrawer, type ShareSave } from "./ShareEditDrawer";
import { outcomeText, realmName, stopScope } from "./words";
import { KeysLook } from "./KeysLook";
import look from "./KeysLook.module.css";
import s from "./keys.module.css";

/** A stop that may have gone through: this page's (`hold`: core's hold of that send; Check again or Dismiss free
 *  only it), or another page's (`away`: read-only, with that page's link). */
type Unsure = { hold?: string; away?: Elsewhere };

/** A pause, resume or details edit of a share, from the press until it is answered, or, when it may have gone
 *  through, until a fresh read proves it or the person's warned Dismiss ends it. `want`: the state a pause or
 *  resume asked for; `edit`: the body an edit sent (null: a held edit whose body was not recorded). */
type ShareOp =
  | { kind: "busy"; word: "state.pausing" | "state.resuming" | "state.saving" }
  | {
      kind: "unknown";
      want?: boolean;
      edit?: Body | null;
      hold?: string;
      away?: Elsewhere;
      /** What the last Check again found when it proved nothing. */
      said?: { short: string; full: string };
    };
type Unknown = Extract<ShareOp, { kind: "unknown" }>;

// Highlight the last day, including when a tab stays open overnight.
const LAST_DAY = 24 * 60 * 60 * 1000;
type Share = ShareListRow & { realm: string };
const col = createColumnHelper<Share>();
const shortDate = byLocale((locale) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }));
const relativeDay = byLocale((locale) => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }));

/** "Yesterday", "3 days ago"; nothing for a time that cannot be read. */
function daysAgo(made: string, today: number): string {
  const day = dayOf(new Date(made));
  if (!Number.isFinite(day)) return "";
  // It stands alone in its cell, so it starts as a sentence does.
  const said = relativeDay().format(day - today, "day");
  return said.charAt(0).toLocaleUpperCase() + said.slice(1);
}

// Compare local calendar days. A daylight saving change can make consecutive midnights 23 or 25 hours apart.
function dayOf(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / LAST_DAY;
}

export function SharedTab({ keysCount }: { keysCount?: number }) {
  // The ledger is the account's: it is dropped when the account changes.
  const ACCOUNT = capture().account;
  const settleChange = useSettleChange();
  const changes = useChangesVersion();
  // Core's share holds (any tab): the ledgers take them in on every render.
  const attempts = useAttemptsVersion();
  const t = useStrings(strings);
  const list = useKeyList();
  const freshList = useFreshList();
  const realms = useRealms();
  const pages = usePagesOf();
  const { realm: sel } = useRealm();
  // The shell's own realm: "Show all realms" widens this page's list (sel), never what a share link may share.
  const shell = useCoreRealms().selected;
  const stop = useStopShare();
  const setEnabled = useSetEnabled();
  const editKey = useEditKey();
  const freshKey = useFreshKey();
  // Live sends, read at admission (a ref, so an async handler sees the latest render's).
  const sends = useKeySends();
  const sendsNow = useRef(sends);
  sendsNow.current = sends;
  const [ops, setOps] = useState<Record<string, ShareOp>>({});
  const opsNow = useRef(ops);
  opsNow.current = ops;
  const [editing, setEditing] = useState<(Share & { readOnly?: boolean }) | null>(null);
  const [replacing, setReplacing] = useState<Share | null>(null);
  const [drawer, setDrawer] = useState(false);
  // The access chosen on the empty page's tiles; the head's own button starts from See only.
  const [first, setFirst] = useState<FirstShare>("see");
  const [dismissing, setDismissing] = useState<
    | { kind: "stop"; id: string; realm: string; held: Unsure }
    | { kind: "op"; row: Share; op: Unknown }
    | null
  >(null);
  const [stopping, setStopping] = useState<{
    id: string;
    /** The shared realm's name, taken when Stop was pressed (its toasts name it after the row is gone). */
    realm: string;
    /** What the confirm may name, taken with the realm (stopScope). */
    scope: { wide: boolean; alias: string | null };
    busy: boolean;
    outcome?: OutcomeKind;
    /** An unconfirmed stop: core's hold of that send (its Check frees only it). */
    hold?: string;
    /** What the dialog's last Check again found when it proved nothing (shown in the dialog, never a toast). */
    said?: string;
  } | null>(null);
  // A stop that may have gone through: true (this page's, Check again or Dismiss), or another page's (read-only).
  const [unknown, setUnknown] = useState<Record<string, Unsure>>({});
  const [checking, setCheckingState] = useState(false);
  // Read synchronously by the guards: a Dismiss confirmed while the banner's Check is out is refused (its read may
  // still settle those shares), and a second Check does not start beside the first.
  const checkingRef = useRef(false);
  const setChecking = (on: boolean) => {
    checkingRef.current = on;
    setCheckingState(on);
  };
  // The shares whose row Check (of a pause, resume or edit) is out: that Check again shows it is busy and its Dismiss
  // is off until the read answers (a Dismiss now could free a change the read is about to settle). State for the
  // render, the ref for the guards. A stop needs none: it is checked in the Stop dialog, which cannot be closed while
  // its Check reads, so the row's Dismiss cannot be reached meanwhile.
  const [checkingIds, setCheckingIds] = useState<ReadonlySet<string>>(new Set());
  const checkingNow = useRef<ReadonlySet<string>>(new Set());
  const markChecking = (id: string, on: boolean) => {
    const next = new Set(checkingNow.current);
    if (on) next.add(id);
    else next.delete(id);
    checkingNow.current = next;
    setCheckingIds(next);
  };
  const [rev, bump] = useState(0);
  const bound = RID.test(sel ?? "");
  const scan = bound ? [sel as string] : (realms ?? []).map((r) => r.id);
  const search = useSearch();
  const go = useGo();
  const [preselect, setPreselect] = useState<string | undefined>(undefined);
  // The realm a link's drawer is bound to: the shell's, when the shell is on one realm.
  const [linkRealm, setLinkRealm] = useState<string | undefined>(undefined);
  // links.shareRealm (`?share=1&open_realm=<id>`, the shell's realm menu): open the drawer once, once the realm list is
  // in. Both keys leave the address so a reload or Back does not reopen it. Only a realm the account lists is
  // picked, and with the shell on one realm only that realm is shared (even after "Show all realms" on this page): a
  // link naming another opens nothing, and so does a shell realm the list lacks. A link made before open_realm says
  // `realm=<id>`: it is read the same way (the shell did not switch for it, so the rule above refuses another realm),
  // and it leaves the address too. A link naming two different realms contradicts itself and opens nothing: while
  // open_realm is in the address this page sees both keys and refuses; the shell drops share=1 with open_realm
  // (shell/realmParam.tsx), so after that the link is no share link here, whichever realm is shown by then.
  const wantShare = search.share;
  useEffect(() => {
    if (wantShare === undefined || realms === undefined) return;
    const want = search.open_realm ?? search.realm;
    const contradicts = search.open_realm !== undefined && search.realm !== undefined && search.open_realm !== search.realm;
    const rest = new URLSearchParams(
      Object.entries(search).filter(([k]) => k !== "share" && k !== "open_realm" && k !== "realm"),
    ).toString();
    go(rest ? `${links.shared}?${rest}` : links.shared, { replace: true });
    // A drawer already open keeps its own pick, send and shown secret: the link opens nothing over it.
    if (drawer || contradicts) return;
    const shellBound = RID.test(shell ?? "");
    if (shellBound ? (want !== undefined && want !== shell) || !realms.some((r) => r.id === shell) : realms.length === 0) return;
    setLinkRealm(shellBound ? shell : undefined);
    setPreselect(!shellBound && realms.some((r) => r.id === want) ? want : undefined);
    setDrawer(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per link, when the realm list is in
  }, [wantShare, realms === undefined]);
  // One array per list read, ledger change or realm choice: a new one every render rebuilds the table's rows.
  // A share that reaches several realms is one row, under the first realm shown that it reaches.
  // Judged at a time taken again on each read and at the next share's expiry (useExpiryNow).
  const listNow = useExpiryNow(list.data?.rows, LAST_DAY);
  const rows = useMemo(() => {
    if (!list.data) return [];
    const seen = new Set<string>();
    return scan.flatMap((r) =>
      shareRows(list.data?.rows ?? [], r, ledgerFor(ACCOUNT, r), listNow)
        .filter((x) => {
          if (seen.has(x.id)) return false;
          seen.add(x.id);
          return true;
        })
        .map((x) => ({ ...x, realm: r })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data, sel, realms, rev, attempts, listNow]);
  const states = scan.map((r) => status(ledgerFor(ACCOUNT, r)));
  const canManage = useCallback((r: Share) => r.conforms && !r.lost && !unknown[r.id] && !ops[r.id], [unknown, ops]);
  // Decide once at open. Saving sets the row busy and must keep the form mounted with its draft.
  const openDetails = useCallback((r: Share) => setEditing({ ...r, readOnly: !canManage(r) }), [canManage]);
  // A link to the owner's details is safe to bookmark. The recipient's sign-in link only exists at creation.
  const [details, setDetails] = useSearchParam("details");
  // A details link that names no single share here (gone, or not in this realm).
  const [missingDetails, setMissingDetails] = useState(false);
  useEffect(() => {
    if (details === undefined || !list.data || !realms || search.open_realm !== undefined) return;
    setDetails(undefined, { replace: true });
    if (wantShare !== undefined || drawer || editing || replacing || stopping) return;
    const matches = rows.filter((r) => shareHandle(r) === details);
    if (matches.length === 1) {
      setMissingDetails(false);
      openDetails(matches[0]!);
    }
    // No one share answers the link: said above the table, where the person landed, until they close it.
    else setMissingDetails(true);
  }, [details, setDetails, list.data, realms, search.open_realm, rows, wantShare, drawer, editing, replacing, stopping, openDetails, t]);
  const cantCheck = states.some((x) => x.state === "cantCheck");
  const lostText = states.some((x) => x.state === "lostSecret");

  /** A share stopped and confirmed: its ledger entries are gone, so Create is not held for it. */
  const markGone = (id: string) => {
    scan.forEach((r) =>
      ledgerFor(ACCOUNT, r).forEach((x) => {
        if (x.state === "lost" && x.id === id) x.state = "gone";
      }),
    );
    bump((n) => n + 1);
  };

  // True only when the read proved every unresolved share of these realms (kit rule: an unknown-outcome toast
  // closes only on true). A list without an unresolved share's alias proves nothing (share-logic settle).
  const check = async (): Promise<boolean> => {
    if (checkingRef.current) return false;
    setChecking(true);
    try {
      return await readShares();
    } finally {
      // A read that throws still ends the check: Dismiss comes back.
      setChecking(false);
    }
  };
  const readShares = async (): Promise<boolean> => {
    // What each ledger held when this read was sent: an entry that became unknown while it was out is not
    // something it can settle.
    const sent = new Map(
      scan.map((id) => [
        id,
        ledgerFor(ACCOUNT, id).map((x): LedgerState => x.state),
      ]),
    );
    const r = await freshList();
    if (r.error || !r.data) return false;
    scan.forEach((id) => {
      const led = ledgerFor(ACCOUNT, id);
      const was = sent.get(id) ?? [];
      settle(
        led,
        was,
        r.data?.rows ?? [],
        r.data?.truncated ?? false,
        Date.now(),
      );
    });
    bump((n) => n + 1);
    return scan.every(
      (id) => status(ledgerFor(ACCOUNT, id)).state === "notFound",
    );
  };

  /** The unresolved creates each realm shows now: what a Dismiss warning opened now would end. */
  const shownShares = scan.map((r) => ({
    realm: r,
    aliases: unknownAliases(ledgerFor(ACCOUNT, r)),
  }));
  /** The person's warned Dismiss of the unresolved shares it was shown (taken when the warning opened): Create is
   *  offered again; one may have been made. One that moved meanwhile stays, and the person is told. */
  const dismissingShares = useRef(false);
  const dismissShares = async (shown: typeof shownShares) => {
    // A Check is out: its answer may still settle these shares. One Dismiss at a time: core answers each hold's free.
    if (checkingRef.current || dismissingShares.current) return;
    dismissingShares.current = true;
    const moved: string[] = [];
    try {
      for (const x of shown)
        if (!(await dismissUnknown(ledgerFor(ACCOUNT, x.realm), x.aliases))) moved.push(realmName(realms, x.realm));
    } finally {
      dismissingShares.current = false;
    }
    bump((n) => n + 1);
    if (moved.length > 0)
      showToast({ title: t("share.dismissNotSettled", { realm: moved.join(", ") }), tone: "warn" });
  };

  /** Drops a row's unconfirmed stop only while it is still the send `shown` (a later stop keeps its row). */
  const clearStop = useCallback(
    (id: string, shown: Unsure) =>
      setUnknown((u) =>
        u[id]?.hold === shown.hold
          ? Object.fromEntries(Object.entries(u).filter(([k]) => k !== id))
          : u,
      ),
    [],
  );
  /** The person's warned Dismiss of an unconfirmed stop: the share may be stopped already, or still live. `shown`
   *  is the row's stop when the warning opened: only its send's hold is freed. */
  const dismissStop = useCallback(
    async (id: string, realm: string, shown: Unsure) => {
      const away = await settleChange.dismiss.remove({ id }, shown.hold);
      if (away === NOT_SETTLED) {
        showToast({ title: t("share.notSettled", { realm }), tone: "warn" });
        return;
      }
      if (away) {
        setUnknown((u) =>
          u[id]?.hold === shown.hold ? { ...u, [id]: { ...shown, away } } : u,
        );
        showToast({ title: t("share.heldElsewhere", { realm }), tone: "warn" });
        return;
      }
      clearStop(id, shown);
    },
    [settleChange, t, clearStop],
  );

  // A stop that may have gone through stays unconfirmed when this view is closed and opened again.
  useEffect(() => {
    if (!list.data) return;
    let live = true;
    void (async () => {
      const found: Record<string, Unsure> = {};
      // Nothing held any more clears what was synced before: the change was settled elsewhere.
      if (await anyChangePending("remove"))
        for (const r of list.data?.rows ?? [])
          if (await isChangePending("remove", { id: r.id })) {
            const away = await heldElsewhere("remove", { id: r.id });
            const hold = await settleChange.holdOf.remove({ id: r.id });
            found[r.id] = {
              ...(away ? { away } : {}),
              ...(hold ? { hold } : {}),
            };
          }
      if (live)
        // The same sends keep the same objects (a row's open Dismiss warning stays open); another send of a share
        // (a new hold) is a new entry, and its row's warning closes.
        setUnknown((u) => {
          const same =
            Object.keys(found).length === Object.keys(u).length &&
            Object.keys(found).every(
              (k) =>
                u[k]?.hold === found[k]?.hold &&
                !u[k]?.away === !found[k]?.away &&
                u[k]?.away?.from?.page === found[k]?.away?.from?.page,
            );
          return same ? u : found;
        });
    })();
    return () => {
      live = false;
    };
  }, [list.data, changes, settleChange]);

  // A pause, resume or edit of a share that may have gone through stays unconfirmed when this view is closed and opened
  // again (another tab's too: core's holds are shared), with the body an edit sent.
  useEffect(() => {
    if (!list.data) return;
    let live = true;
    const ids = (list.data.rows ?? []).filter((r) => typeof r.alias === "string" && r.alias.startsWith(PREFIX)).map((r) => r.id);
    void (async () => {
      const found: Record<string, Unknown> = {};
      if (await anyChangePending("setEnabled"))
        for (const id of ids)
          for (const on of [true, false])
            if (await isChangePending("setEnabled", { id, on })) {
              const away = await heldElsewhere("setEnabled", { id, on });
              const hold = await settleChange.holdOf.setEnabled({ id, on });
              found[id] = { kind: "unknown", want: on, ...(away ? { away } : {}), ...(hold ? { hold } : {}) };
            }
      if (await anyChangePending("edit"))
        for (const id of ids)
          if (await isChangePending("edit", { id, body: {} })) {
            const away = await heldElsewhere("edit", { id, body: {} });
            const hold = await settleChange.holdOf.edit({ id, body: {} });
            found[id] = { kind: "unknown", edit: heldEditBody(id) ?? null, ...(away ? { away } : {}), ...(hold ? { hold } : {}) };
          }
      // A sync whose reads a later change made stale never lands: every send, free, proof or Dismiss of a held change
      // bumps core's change version, and its re-render runs this cleanup before the handler that caused it goes on to
      // write its row. A row write with no core change (a Check's "not yet", an away) keeps its row through
      // mergeHeldOps' same-hold rule, so no per-row stamp is needed.
      if (!live) return;
      setOps((o) => mergeHeldOps(o, found));
    })();
    return () => {
      live = false;
    };
  }, [list.data, changes, settleChange]);

  const setOp = (id: string, op: ShareOp | null) =>
    setOps((o) => (op ? { ...o, [id]: op } : Object.fromEntries(Object.entries(o).filter(([k]) => k !== id))));
  /** Clears a row only while it still shows the send `op` (a later send of the share keeps its row). */
  const clearOp = (id: string, op: Unknown) => {
    // Nothing to clear (a later send of the share shows): that row stays.
    const shown = opsNow.current[id];
    if (shown?.kind !== "unknown" || shown.hold !== op.hold) return;
    setOps((o) => {
      const v = o[id];
      return v?.kind === "unknown" && v.hold === op.hold ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== id)) : o;
    });
  };
  /** A Check again that proved nothing says so on its row while the row still shows that send; else a toast. */
  const sayOp = (id: string, op: Unknown, short: string, full: string): false => {
    const cur = opsNow.current[id];
    if (cur?.kind === "unknown" && !cur.away && cur.hold === op.hold)
      setOps((o) => {
        const v = o[id];
        return v?.kind === "unknown" && !v.away && v.hold === op.hold ? { ...o, [id]: { ...v, said: { short, full } } } : o;
      });
    else showToast({ /* noDetails: a read-back finding (not yet, moved, cut), no rejection */ title: full, tone: "warn" });
    return false;
  };
  const nameOf = (r: { realm: string }) => t("share.nameOf", { realm: realmName(realms, r.realm) });

  /** Pause or resume a share. An edit on its way (any key, any tab) or held for this share holds it back; resume needs a
   *  share this page manages. No await before the send: the checks and the send share one tick. */
  const toggleShare = async (r: ShareListRow & { realm: string }, want: boolean) => {
    if (want && !r.conforms) return;
    const code = sendsNow.current.edit ? "KEY_SENDING" : sendsNow.current.heldNow(r.id).edit ? "KEY_BUSY" : null;
    if (code) {
      showToast({ /* noDetails: refused here before any send, no rejection */ title: outcomeText(t, { outcome: "not_sent", code }, nameOf(r), false), tone: "warn" });
      return;
    }
    setOp(r.id, { kind: "busy", word: want ? "state.resuming" : "state.pausing" });
    const c = await setEnabled({ id: r.id, on: want });
    if (c.cancelled) return setOp(r.id, null);
    if (c.outcome === "pending") {
      const away = elsewhereOfChange(c);
      setOp(r.id, { kind: "unknown", want, ...(away ? { away } : {}), ...(c.hold ? { hold: c.hold } : {}) });
      return;
    }
    setOp(r.id, null);
    // Done: the row shows its new state in place (no toast).
    if (c.outcome === "done") void list.refetch();
    // As the Keys tab: a pause or resume that did not change has no row note to show it.
    else showToast({ title: outcomeText(t, c, nameOf(r), false), tone: "info" });
  };

  /** Saves one field of a share's details. Just before the send a fresh read must show the field as the form opened
   *  it, and the share must still conform; otherwise nothing is sent and the form reloads it. */
  const saveShare = async (
    r: ShareListRow & { realm: string },
    field: ShareField,
    opened: RawToken,
    body: ShareFieldBody,
  ): Promise<ShareSave> => {
    const busy = (): Change | null =>
      sendsNow.current.other
        ? { outcome: "not_sent", code: "KEY_SENDING" }
        : sendsNow.current.heldNow(r.id).other
          ? { outcome: "not_sent", code: "KEY_BUSY" }
          : null;
    const first = busy();
    if (first) return first;
    const fresh = await freshList({ own: true });
    if (fresh.error || !fresh.data) return { outcome: "failed" };
    const now = fresh.data.rows.find((x) => x.id === r.id);
    if (!now) return fresh.data.truncated ? { outcome: "failed" } : { ended: true };
    const key = field === "who" ? "alias" : field === "ends" ? "expires_at" : "ip_whitelist";
    const same = JSON.stringify(now[key] ?? null) === JSON.stringify(opened[key] ?? null);
    if (!same || !shareConforms(now, Date.now())) return { changed: now };
    // The read was awaited: what is live or held at this point is checked again, in the send's own tick.
    const again = busy();
    if (again) return again;
    const sent = body as Body;
    setOp(r.id, { kind: "busy", word: "state.saving" });
    const c = await editKey({ id: r.id, body: sent });
    if (c.outcome === "pending" && c.code === "READ_BACK_FIRST") {
      // Another tab's edit of the share is held: nothing went out from here. The row shows that edit.
      setOp(r.id, { kind: "unknown", edit: heldEditBody(r.id) ?? null, ...(c.hold ? { hold: c.hold } : {}) });
      return { outcome: "not_sent", code: "KEY_BUSY" };
    }
    if (c.outcome === "pending") {
      const away = elsewhereOfChange(c);
      setOp(r.id, { kind: "unknown", edit: sent, ...(away ? { away } : {}), ...(c.hold ? { hold: c.hold } : {}) });
      setEditing(null);
      return c;
    }
    setOp(r.id, null);
    if (c.outcome === "done") {
      setEditing(null);
      showToast({ title: t("share.editSaved", { realm: realmName(realms, r.realm) }), tone: "ok" });
      void list.refetch();
    }
    // The share went after the fresh read: a 404 under either code the API uses for it (its spec names TOKEN_NOT_FOUND).
    if (c.outcome === "failed" && (c.code === "NOT_FOUND" || c.code === "TOKEN_NOT_FOUND")) {
      void list.refetch();
      return { ended: true };
    }
    return c;
  };

  // True only when a fresh read proves the change: the share's state asked for, or every field sent. One still showing
  // the old state proves nothing (the change may still land): it stays unconfirmed, with Check again and Dismiss.
  const checkShareOp = async (r: ShareListRow & { realm: string }, op: Unknown): Promise<boolean> => {
    if (checkingNow.current.has(r.id)) return false;
    markChecking(r.id, true);
    try {
      return await readShareOp(r, op);
    } finally {
      markChecking(r.id, false);
    }
  };
  const readShareOp = async (r: ShareListRow & { realm: string }, op: Unknown): Promise<boolean> => {
    if (op.away) return false;
    const name = nameOf(r);
    const now = await (op.edit !== undefined
      ? settleChange.holdOf.edit({ id: r.id, body: op.edit ?? {} })
      : settleChange.holdOf.setEnabled({ id: r.id, on: op.want === true }));
    if (now !== undefined && now !== op.hold) return sayOp(r.id, op, t("said.moved"), t("op.notSettledOf", { name }));
    let away: Elsewhere | undefined | typeof NOT_SETTLED;
    if (op.edit !== undefined) {
      if (!op.edit) return sayOp(r.id, op, t("said.noBody"), t("op.editNoBody", { name }));
      const got = await freshKey(r.id);
      if (got.error) return sayOp(r.id, op, t("said.readFailed"), t("op.readFailed", { name }));
      if (!editProven(op.edit, got.data, r.id)) return sayOp(r.id, op, t("said.notYet"), t("op.editNotYet", { name }));
      away = await settleChange.edit({ id: r.id, body: op.edit }, op.hold);
    } else {
      const got = await freshList();
      if (got.error || !got.data) return sayOp(r.id, op, t("said.readFailed"), t("op.readFailed", { name }));
      const row = got.data.rows.find((x) => x.id === r.id);
      if (!row && got.data.truncated) return sayOp(r.id, op, t("said.cut"), t("op.cutList", { name }));
      // Only an explicit boolean proves the state: a row without is_enabled is unknown, never "paused".
      if (row && !enabledProven(row, op.want === true)) return sayOp(r.id, op, t("said.notYet"), t("op.notYet", { name }));
      away = await settleChange.setEnabled({ id: r.id, on: op.want === true }, op.hold);
    }
    if (away === NOT_SETTLED) return sayOp(r.id, op, t("said.moved"), t("op.notSettledOf", { name }));
    if (away) {
      setOps((o) => ({ ...o, [r.id]: { ...op, away } }));
      showToast({ /* noDetails: another page holds the change, no rejection */ title: t("op.heldElsewhereOf", { name }), tone: "warn" });
      return false;
    }
    clearOp(r.id, op);
    void list.refetch();
    return true;
  };

  /** The person's warned Dismiss of a pause, resume or edit that may have gone through: only its send is freed. */
  const dismissShareOp = async (r: ShareListRow & { realm: string }, op: Unknown): Promise<void> => {
    if (op.away) return;
    // That share's Check is out: its answer may still settle this change.
    if (checkingNow.current.has(r.id)) return;
    const away =
      op.edit !== undefined
        ? await settleChange.dismiss.edit({ id: r.id, body: op.edit ?? {} }, op.hold)
        : await settleChange.dismiss.setEnabled({ id: r.id, on: op.want === true }, op.hold);
    if (away === NOT_SETTLED) {
      showToast({ /* noDetails: the hold moved meanwhile, no rejection */ title: t("op.notSettledOf", { name: nameOf(r) }), tone: "warn" });
      return;
    }
    if (away) {
      setOps((o) => ({ ...o, [r.id]: { ...op, away } }));
      showToast({ /* noDetails: another page holds the change, no rejection */ title: t("op.heldElsewhereOf", { name: nameOf(r) }), tone: "warn" });
      return;
    }
    clearOp(r.id, op);
    void list.refetch();
  };

  // What the Stop confirm names comes from the stopped share's CURRENT row: a share widened to more realms while the
  // dialog is open says so before Confirm (the stop always deletes the share everywhere). With no row, the scope taken
  // at open stays.
  const stopRowNow = stopping ? rows.find((r) => r.id === stopping.id) : undefined;
  const stopScopeNow = stopRowNow ? stopScope(realms, stopRowNow) : stopping?.scope;

  /** Opens the Stop dialog; a stop that may have gone through opens as unconfirmed, with its read-back. */
  const openStop = useCallback(
    async (id: string, realm: string, scope: { wide: boolean; alias: string | null }) => {
      const unsure = await isChangePending("remove", { id });
      const hold = unsure
        ? await settleChange.holdOf.remove({ id })
        : undefined;
      setStopping({
        id,
        realm,
        scope,
        busy: false,
        ...(unsure ? { outcome: "pending" as const } : {}),
        ...(hold ? { hold } : {}),
      });
    },
    [settleChange],
  );

  const doStop = async () => {
    if (!stopping) return;
    // An edit of the share on its way, or held, holds the stop back (as the Keys tab's Delete). No await before the
    // send: the checks and the send share one tick.
    const code = sendsNow.current.edit ? "KEY_SENDING" : sendsNow.current.heldNow(stopping.id).edit ? "KEY_BUSY" : null;
    if (code) {
      setStopping({ ...stopping, busy: false, outcome: "not_sent", said: outcomeText(t, { outcome: "not_sent", code }, t("share.nameOf", { realm: stopping.realm }), false) });
      return;
    }
    // A new attempt: what an earlier one said or ended in is not this one's.
    const { said: _said, outcome: _outcome, ...attempt } = stopping;
    setStopping({ ...attempt, busy: true });
    const r = await stop({ id: stopping.id });
    if (r.cancelled) {
      setStopping({ ...attempt, busy: false });
      return;
    }
    if (r.outcome === "done") {
      showToast({ title: t("share.stopped", { realm: stopping.realm }), tone: "ok" });
      setUnknown((u) =>
        Object.fromEntries(
          Object.entries(u).filter(([k]) => k !== stopping.id),
        ),
      );
      markGone(stopping.id);
      setStopping(null);
      void list.refetch();
    } else if (r.outcome === "pending") {
      const away = elsewhereOfChange(r);
      const hold = r.hold;
      setUnknown((u) => ({
        ...u,
        [stopping.id]: { ...(away ? { away } : {}), ...(hold ? { hold } : {}) },
      }));
      // Another page's stop: its row shows it read-only; this dialog has nothing to check.
      if (away) {
        showToast({ /* noDetails: another page holds the stop, no rejection */ title: t("share.heldElsewhere", { realm: stopping.realm }), tone: "warn" });
        setStopping(null);
      } else
        setStopping({
          ...attempt,
          busy: false,
          outcome: "pending",
          ...(hold ? { hold } : {}),
        });
    } else if (r.outcome === "failed") setStopping({ ...attempt, busy: false, outcome: "failed" });
    // Not sent, or answered after the page moved on: this attempt's own reason, said in the dialog.
    else setStopping({ ...attempt, busy: false, outcome: "not_sent", said: outcomeText(t, r, t("share.nameOf", { realm: stopping.realm }), false) });
  };

  // True only when a fresh, complete read shows the share stopped. One still showing it live proves nothing (the
  // stop may still land): it stays unconfirmed, with Check again here and Dismiss on its row.
  const checkStop = async (): Promise<boolean> => {
    if (!stopping) return false;
    const shown: Unsure = stopping.hold ? { hold: stopping.hold } : {};
    // What the check found when it proved nothing: in the dialog, while it still shows this stop.
    const say = (said: string): false => {
      setStopping((x) => (x && x.id === stopping.id && x.hold === stopping.hold ? { ...x, said } : x));
      return false;
    };
    // Bound to the stop this dialog sent: a later stop of the share is not proved or freed by this read.
    const now = await settleChange.holdOf.remove({ id: stopping.id });
    if (now !== undefined && now !== shown.hold) return say(t("op.notSettled"));
    const hold = shown.hold;
    const r = await freshList();
    if (r.error || !r.data) return say(t("share.stopReadFailed"));
    const row = r.data.rows.find((x) => x.id === stopping.id);
    // A cut list is no proof the share is gone.
    if (!row && r.data.truncated) return say(t("share.stopCut"));
    // Any row still listed, paused or not, proves nothing: only its absence from a complete list does.
    if (row) return say(t("share.stopNotYet"));
    const away = await settleChange.remove({ id: stopping.id }, hold);
    if (away === NOT_SETTLED) return say(t("op.notSettled"));
    if (away) {
      setUnknown((u) => ({ ...u, [stopping.id]: { ...shown, away } }));
      setStopping(null);
      showToast({ title: t("share.heldElsewhere", { realm: stopping.realm }), tone: "warn" });
      return false;
    }
    markGone(stopping.id);
    setStopping(null);
    clearStop(stopping.id, shown);
    showToast({ title: t("share.stopped", { realm: stopping.realm }), tone: "ok" });
    return true;
  };

  // The row actions as of this render, for cells built once per change of what they show.
  const rowActs = useRef({ toggleShare, checkShareOp, dismissShareOp });
  rowActs.current = { toggleShare, checkShareOp, dismissShareOp };
  const web = hostEnv().browserPage === true;
  const cols = useMemo(() => shareColumns(bound), [bound]);
  const today = dayOf(new Date(useNow(rows.length > 0, 60_000)));
  // The end as a medium date (the exact time on hover and focus via <When>); a share ending within a day shows its time
  // on screen, as "Today 14:30" or "Tomorrow 09:00".
  const endLabel = useCallback((r: ShareListRow) => {
    if (!r.ends) return t("share.unconfirmedEnd");
    const end = new Date(r.ends);
    if (end.getTime() > listNow + LAST_DAY) return shortDate().format(end);
    return t(dayOf(end) === today ? "share.todayAt" : "share.tomorrowAt", { time: formatTime(end) });
  }, [listNow, today, t]);
  const endsFloor = useMemo(
    () => (rows.length ? fitWidth(rows.map(endLabel)) : undefined),
    [rows, endLabel],
  );
  const columns = useMemo(() => {
    const mark = (r: Share, size: "sm" | "md") =>
      r.who ? <Monogram name={r.who} tintKey={r.who} size={size} /> : <Icon name="link" size={size} />;
    return [
      col.display({ id: "mark", meta: { table: false, list: "lead" }, cell: (c) => mark(c.row.original, "md") }),
      col.display({
        id: "recipient",
        meta: { table: false, list: "primary", listWraps: true },
        cell: (c) => c.row.original.who || t("share.linkRow"),
      }),
      col.accessor("made", {
        id: "made",
        header: t("share.colMade"),
        meta: { ...cols.made, size: "fill", headerWraps: true, grow: 2, wraps: true, listWraps: true, fitText: (r: ShareListRow) => r.who || t("share.linkRow"), fitType: "group" as const, fitPad: 52 },
        cell: function MadeCell(c) {
          const beside = useLineColumn("created");
          const r = c.row.original;
          const made = dayOf(new Date(r.made));
          const canText = r.can ? t(`share.start.${r.can}`) : null;
          return (
            <MarkCell mark={mark(r, "sm")}>
              <CellLines>
                {r.who || t("share.linkRow")}
                {beside ? null : <RowNote>
                  {canText && !web ? `${canText} · ` : null}
                  {Number.isFinite(made) ? (
                    <When at={r.made} text={t("share.madeDate", { date: relativeDay().format(made - today, "day") })} />
                  ) : null}
                </RowNote>}
              </CellLines>
            </MarkCell>
          );
        },
      }),
      // When it was made: a column where there is room, else the line under whom it is shared with.
      ...(web ? [col.accessor((r) => r.made, {
        id: "created",
        header: t("share.colCreated"),
        meta: { lineOf: "made", size: "fit" as const, fitText: (r: ShareListRow) => daysAgo(r.made, today) },
        cell: (c) => {
          const text = daysAgo(c.getValue(), today);
          return text ? <When at={c.getValue()} text={text} /> : null;
        },
      })] : []),
      ...(web ? [col.accessor((r) => (r.can ? t(`share.start.${r.can}`) : t("share.unmanaged")), {
        id: "can",
        header: t("share.can"),
        meta: { size: "fill", priority: 1, list: "meta", listWraps: true, wraps: true },
      })] : []),
      // On the web the top bar names the one realm shown: the column stands only where several are listed.
      ...(web && bound ? [] : [col.accessor((r) => realmName(realms, r.realm), {
        id: "realm",
        header: t("share.colRealm"),
        meta: { ...cols.realm, size: "fill", listWraps: true, wraps: true },
      })]),
      col.accessor((r) => r.ends ?? "", {
        id: "ends",
        header: t("share.colEnds"),
        meta: {
          ...cols.ends,
          listWraps: true,
          size: "fit",
          minWidth: endsFloor,
          wraps: true,
          fitText: endLabel,
          // The lamp before a near end, and its heavier words.
          ...(web ? { fitPad: 24, fitType: "strong" as const } : {}),
        },
        cell: (c) => {
          if (!c.getValue()) return t("share.unconfirmedEnd");
          const when = <When at={c.getValue()} text={endLabel(c.row.original)} />;
          // Marked as on the keys' list, by the same rule.
          return web && endsNear({ endsAt: c.getValue(), state: "active" }, listNow) ? <StatusPill tone="accent">{when}</StatusPill> : when;
        },
      }),
      col.display({
        id: "state",
        header: t("share.colState"),
        meta: { ...cols.state, listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          const held = unknown[r.id];
          const op = ops[r.id];
          if (held?.away || (op?.kind === "unknown" && op.away)) {
            return (
              <StatusPill plain dot tone="warn">
                {t("state.heldElsewhere")}
              </StatusPill>
            );
          }
          if (!held && op?.kind === "busy") {
            return <StatusPill dot live>{t(op.word)}</StatusPill>;
          }
          // A share whose text never reached this page says so: it is stopped and made again, never left as Active.
          if (r.lost && !held && !op) {
            return (
              <StatusPill plain dot tone="danger">
                {t("share.lostRowShort")}
              </StatusPill>
            );
          }
          const pending = !!held || op?.kind === "unknown";
          const ending = r.ends && Date.parse(r.ends) <= listNow + LAST_DAY;
          return (
            <>
              <StatusPill plain dot tone={pending ? "warn" : !r.opens ? "danger" : r.paused ? "neutral" : ending ? "warn" : "ok"}>
                {!held && op?.kind === "unknown" && op.said
                  ? op.said.short
                  : t(pending ? "state.unknown" : !r.opens ? "share.cantOpenShort" : r.paused ? "state.paused" : ending ? "share.ending" : "state.active")}
              </StatusPill>
              {!held && op?.kind === "unknown" && op.said && (
                <span className={SR_ONLY} role="status">{/* reason: spoken words of the row's last Check, which answers in place */}
                  {op.said.full}
                </span>
              )}
            </>
          );
        },
      }),
      col.display({
        id: "action",
        header: t("share.colAction"),
        meta: {
          ...cols.action,
          label: t("share.colAction"),
          listWraps: true,
        },
        cell: (c) => {
          const r = c.row.original;
          const realmLabel = realmName(realms, r.realm);
          const menuLabel = t("share.menu", { realm: realmLabel });
          if (canManage(r)) {
            const handle = shareHandle(r);
            const link = handle && servedHubUrl(`${links.shared}?details=${handle}&open_realm=${encodeURIComponent(r.realm)}`);
            return (
              <ActionMenu
                label={menuLabel}
                size="sm"
                plain
                items={[
                  r.paused
                    ? { id: "resume", label: t("share.resume"), onAction: () => void rowActs.current.toggleShare(r, true) }
                    : { id: "pause", label: t("share.pause"), onAction: () => void rowActs.current.toggleShare(r, false) },
                  {
                    id: "copy", label: t("share.copyDetails"), description: t("share.copyDetailsHint"),
                    ...(link ? { copy: link } : { isDisabled: true, disabledReason: t("share.noDetailsLink") }),
                    onAction: () => undefined,
                  },
                  { id: "edit", label: t("share.editDetails"), opens: true, onAction: () => openDetails(r) },
                  { id: "rights", label: t("share.changeRights"), opens: true, onAction: () => setReplacing(r) },
                  {
                    id: "stop", tone: "danger", label: t("share.stopGo"), opens: true,
                    onAction: () => void openStop(r.id, realmLabel, stopScope(realms, r)),
                  },
                ]}
              />
            );
          }
          const held = unknown[r.id];
          const op = ops[r.id];
          const busy = checkingIds.has(r.id);
          const items: MenuEntry[] = [];
          if (held && !held.away) {
            items.push(
              {
                id: "check-stop",
                icon: "reload",
                label: t("state.checkAgain"),
                description: t("share.stopUnknown"),
                onAction: () => void openStop(r.id, realmLabel, stopScope(realms, r)),
              },
              {
                id: "dismiss-stop",
                icon: "x",
                label: t("dismiss.act"),
                opens: true,
                onAction: () => setDismissing({ kind: "stop", id: r.id, realm: realmLabel, held }),
              },
            );
          } else if (!held && op?.kind === "unknown" && !op.away) {
            items.push(
              {
                id: "check-op",
                icon: "reload",
                label: t("state.checkAgain"),
                isDisabled: busy,
                disabledReason: busy ? t("act.why.busy", { name: r.who || realmLabel }) : undefined,
                onAction: () => void rowActs.current.checkShareOp(r, op),
              },
              {
                id: "dismiss-op",
                icon: "x",
                label: t("dismiss.act"),
                opens: true,
                isDisabled: busy,
                disabledReason: busy ? t("act.why.busy", { name: r.who || realmLabel }) : undefined,
                onAction: () => setDismissing({ kind: "op", row: r, op }),
              },
              "-",
              {
                id: "stop",
                tone: "danger",
                label: t("share.stopGo"),
                opens: true,
                onAction: () => void openStop(r.id, realmLabel, stopScope(realms, r)),
              },
            );
          } else {
            const away = held?.away ?? (op?.kind === "unknown" ? op.away : undefined);
            if (away?.from) {
              const targetPath = away.from.path;
              items.push({
                id: "open-sender",
                icon: "external",
                label: t("op.openSender"),
                description: t("op.heldElsewhere"),
                onAction: () => go(targetPath),
              });
            }
            items.push({
              id: "stop",
              tone: "danger",
              label: r.lost ? t("share.stopAgain") : t("share.stopGo"),
              opens: true,
              description: !r.conforms && !op && !held
                ? t(r.opens ? "share.notManaged" : "share.cantOpen")
                : r.lost
                  ? t("share.lostRow")
                  : undefined,
              // Only a stop another page holds keeps Stop off (that page checks or stops tracking it). A pause, resume
              // or edit another page holds leaves Stop free here.
              isDisabled: !!held?.away,
              disabledReason: held?.away
                ? t("op.heldElsewhereOf", { name: r.who || realmLabel })
                : undefined,
              onAction: () => void openStop(r.id, realmLabel, stopScope(realms, r)),
            });
          }
          return <ActionMenu label={menuLabel} size="sm" plain items={items} />;
        },
      }),
    ];
  }, [t, web, bound, cols, realms, unknown, ops, checkingIds, openStop, listNow, today, endLabel, endsFloor, canManage, openDetails, go]);
  // Stable between renders (the kit's contract): the view searches again only when the realms' names change.
  const searchRow = useCallback(
    (r: (typeof rows)[number]) => [r.made, r.ends ?? "", realmName(realms, r.realm), r.who ?? ""],
    [realms],
  );
  const dv = useDataView<(typeof rows)[number]>({
    rows: list.data ? rows : undefined,
    columns,
    getRowId: (r) => r.id,
    search: searchRow,
    sort: "-made",
    isLoading: list.isPending,
    error: list.error,
    pageSize: 25,
  });

  // A handful of shares is read at a glance: the table's tools come with the sixth.
  // A list cut short keeps its count, which says that these are only the most recent ones.
  const few = web && rows.length <= 5 && !dv.q && !list.data?.truncated;
  let body;
  if (list.isPending) body = <Skeleton variant="table" />;
  else if (list.error)
    body = (
      <ErrorState
        title={t("share.listFailed.title")}
        body={t("share.listFailed.body")}
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  else
    body = (
      <Stack gap={3}>
        {cantCheck && (
          <div className={s.heldBanner}>
            <OutcomeBanner
              kind="pending"
              title={t("share.cantCheck")}
              body={t("share.cantCheckBody")}
              onCheck={() => check()}
              checking={checking}
            />
            <span className={s.sshActions}>
              <DismissButton
                key={shownShares
                  .map((x) => `${x.realm}:${x.aliases.join(",")}`)
                  .join("|")}
                isDisabled={checking}
                onDismiss={() => dismissShares(shownShares)}
                body={t("dismiss.bodyShare")}
              />
            </span>
          </div>
        )}
        {lostText && !cantCheck && (
          <OutcomeBanner
            kind="pending"
            title={t("share.lostBanner")}
            body={t("share.lostBannerBody")}
            onCheck={() => check()}
            checking={checking}
          />
        )}
        {missingDetails && (
          <Band tone="warn" onDismiss={() => setMissingDetails(false)} /* noDetails: a link that names no share; nothing was asked of the server */>
            {t("share.missingDetails")}
          </Band>
        )}
        <DataTable
          label={t("share.active")}
          columns={columns}
          view={dv}
          // A row opens its details: editable for a managed share, read-only for one this page cannot change
          // (unmanaged, lost, busy or held), which has no other way to them.
          onRowAction={openDetails}
          onRetry={() => void list.refetch()}
          onRefresh={() => void list.refetch()}
          {...(few ? { bare: true, fill: false } : {})}
          empty={web && !list.data?.truncated && (bound || (realms ?? []).length > 0) ? (
            <SharedStart
              action={
                <Button variant="primary" icon="share" onPress={() => setDrawer(true)}>
                  {bound ? t("action.share") : t("share.titleAll")}
                </Button>
              }
              onStart={(start) => {
                setFirst(start);
                setDrawer(true);
              }}
            />
          ) : (
            <EmptyState
              icon="share"
              {...(web ? { size: "sm" as const } : { size: "md" as const, place: "frame" as const })}
              // A list cut short that shows no share does not say there is none: an older one may still be active.
              title={list.data?.truncated ? t("share.cutEmpty.title") : bound ? t("share.empty.title") : t("share.allEmpty.title")}
              body={list.data?.truncated ? t("share.truncated") : bound ? t("share.empty.body") : t("share.allEmpty.body")}
              action={
                bound || (realms ?? []).length > 0 ? (
                  <Button variant="primary" icon="share" onPress={() => setDrawer(true)}>
                    {bound ? t("action.share") : t("share.titleAll")}
                  </Button>
                ) : undefined
              }
            />
          )}
          noMatch={t("share.noMatch")}
          countLabel={(n) =>
            list.data?.truncated ? t("share.countTruncated", { count: n }) : t("share.count", { count: n })
          }
          storageKey="keys-shared"
        />
      </Stack>
    );

  const chrome = useKeysChrome({
    tab: "shared",
    primary: list.isPending || (list.data && rows.length === 0) ? undefined : {
      // With no realm chosen the drawer asks which one: the button says so too.
      label: bound ? t("action.share") : t("share.titleAll"),
      icon: "share",
      isDisabled: !bound && (realms ?? []).length === 0,
      onPress: () => setDrawer(true),
    },
    counts: { keys: keysCount, shared: list.data ? rows.length : undefined },
  });

  const page = (
    <>
      {web ? <Area
        flush
        sign="account"
        title={t(list.data && !list.data.truncated && rows.length === 0 ? "share.titleAll" : "share.active")}
        action={few && rows.length > 0 ? <IconButton icon="reload" label={t("share.reload")} busy={list.isFetching} onPress={() => void list.refetch()} /> : undefined}
      ><div className={look.inset}>{body}</div></Area> : body}
      {/* Keep the questions one section gap below the list, even on a tall screen. */}
      <Faq faq={pageFaq(t)} />
      {editing && (!editing.readOnly ? (
        <ShareEditDrawer
          key={editing.id}
          share={editing.raw}
          realm={realmName(realms, editing.realm)}
          onClose={() => setEditing(null)}
          onSave={(field, opened, body) => saveShare(editing, field, opened, body)}
        />
      ) : (
        <Drawer
          overlayId="keys-share-details"
          resizeKey="keys-share-details"
          isOpen
          onOpenChange={(open) => !open && setEditing(null)}
          title={t("share.details")}
          size="md"
          height="fit"
          cancel={t("share.done")}
        >
          <Facts items={[
            { label: t("share.colMade"), value: editing.who || t("share.linkRow") },
            { label: t("share.colRealm"), value: realmName(realms, editing.realm), href: pages.realm({ id: editing.realm, name: "" }) },
            { label: t("share.colCan"), value: editing.can ? t(`share.start.${editing.can}`) : t("share.unmanaged") },
            { label: t("share.colEnds"), value: editing.ends ? formatDateTime(editing.ends) : t("share.unconfirmedEnd") },
          ]} />
        </Drawer>
      ))}
      {replacing && (
        <ShareDrawer
          key={replacing.id}
          realms={realms}
          realm={replacing.realm}
          ledgerOf={(r) => ledgerFor(ACCOUNT, r)}
          onClose={() => setReplacing(null)}
          onChanged={() => void list.refetch()}
          replace={{
            raw: replacing.raw,
            onStopOld: () => void openStop(replacing.id, realmName(realms, replacing.realm), stopScope(realms, replacing)),
          }}
        />
      )}
      {drawer && (
        <ShareDrawer
          realms={realms}
          realm={linkRealm ?? (bound ? (sel as string) : "all")}
          preselect={preselect}
          start={first}
          ledgerOf={(r) => ledgerFor(ACCOUNT, r)}
          onClose={() => {
            setDrawer(false);
            setFirst("see");
            setPreselect(undefined);
            setLinkRealm(undefined);
          }}
          onChanged={() => void list.refetch()}
        />
      )}
      <DismissDialog
        key={dismissing?.kind === "stop" ? (dismissing.held.hold ?? "") : (dismissing?.op.hold ?? "")}
        isOpen={!!dismissing}
        onOpenChange={(o) => !o && setDismissing(null)}
        isDisabled={dismissing?.kind === "op" && checkingIds.has(dismissing.row.id)}
        body={dismissing?.kind === "op" && dismissing.op.edit !== undefined ? t("dismiss.bodyEdit") : undefined}
        onConfirm={() => {
          if (!dismissing) return;
          if (dismissing.kind === "stop") return dismissStop(dismissing.id, dismissing.realm, dismissing.held);
          return rowActs.current.dismissShareOp(dismissing.row, dismissing.op);
        }}
      />
      <ConfirmDialog
        overlayId="keys-stop-confirm"
        confirmIcon="lock"
        isOpen={!!stopping}
        onOpenChange={(o) => !o && setStopping(null)}
        toastOnLeave={false}
        title={
          stopScopeNow?.wide
            ? t("share.stopTitleWide")
            : stopScopeNow?.alias
              ? t("share.stopTitle", { realm: stopScopeNow.alias })
              : t("share.stopTitleNoName")
        }
        body={stopScopeNow?.wide ? t("share.stopConfirmWide") : t("share.stopConfirm")}
        confirmLabel={t("share.stopGo")}
        tone="danger"
        busy={stopping?.busy}
        // A refused stop is the dialog's failed outcome line, which the kit announces as an alert. A stop that was not sent
        // says why in the same slot, announced at once too (outcomeAlert): the reason is something the person must hear.
        outcome={
          stopping?.outcome === "pending"
            ? { kind: "pending", ...(stopping.said ? { message: stopping.said } : {}) }
            : stopping?.outcome === "failed"
              ? { kind: "failed", message: t("share.stopFailed") }
              : stopping?.outcome === "not_sent" && stopping.said
                ? { kind: "not_sent", message: stopping.said }
                : undefined
        }
        outcomeAlert
        onCheck={() => checkStop()}
        onConfirm={() => void doStop()}
      >
        {stopRowNow?.made && (
          <RowNote>
            {t("share.madeFor", {
              who: stopRowNow.who || t("share.linkRow"),
              date: t("share.madeDate", { date: utc(stopRowNow.made) }),
            })}
          </RowNote>
        )}
      </ConfirmDialog>
    </>
  );
  return web ? (
    <KeysLook chrome={chrome} why={t("share.tabIntro")}>{page}</KeysLook>
  ) : (
    <DetailPage header={{ ...chrome.header, subtitle: t("share.tabIntro") }} views={chrome.views} banner={hasBanner(chrome.held) ? <KeysBanner held={chrome.held} /> : undefined}>
      {page}
    </DetailPage>
  );
}
