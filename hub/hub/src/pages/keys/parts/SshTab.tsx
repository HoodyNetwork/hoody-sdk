// SSH key tab: the key of the computer the top bar shows (a container field; there is no account-level key).
// A private key is refused before anything else. An unknown answer reads the computer back; nothing is resent.
import {
  AnatomySection,
  Button,
  ComputerLink,
  ComputerRequired,
  ConfirmDialog,
  DetailPage,
  CopyField,
  Drawer,
  EmptyState,
  Faq,
  IconButton,
  InfoTip,
  Link,
  NoAccessState,
  OutcomeBanner,
  Row,
  RowNote,
  SettingGroup,
  SettingRow,
  Skeleton,
  SshKeyFinish,
  SshKeyHelp,
  ErrorState,
  showToast,
  TextField,
  usePageLink,
  useShellData,
  useStrings,
  useWipeOn,
  type OutcomeKind,
} from "@kit";
import {
  capture,
  computerSel,
  heldChanges,
  hostEnv,
  keepsChanges,
  onBump,
  useCurrentComputer,
  type HeldChange,
} from "@core";
import { Area } from "@kit/look";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  isOwnSshHold,
  readBackSsh,
  useChangesVersion,
  useFreshComputer,
  useSetSshKey,
  useSettleChange,
  useComputerReadFail,
  useTopComputer,
  NOT_SETTLED,
} from "../data";
import { SSH_KEY_TEXT_MAX, applied, checkSshKey, secretLike, sshHost, sshKeyDisplay } from "../ssh-logic";
import strings from "../strings.en.json";
import { links as computers, SshTip, warmSshTip, type SshTipComputer } from "../../computers/links";
import { DismissButton } from "./Dismiss";
import { hasBanner, KeysBanner, useKeysChrome, type Chrome } from "./Frame";
import { KeysLook } from "./KeysLook";
import { SshList, rowOf, useSshRows, useSshScope, withFresh } from "./SshList";
import { SshNow } from "./SshNow";
import { SshPitch } from "./SshPitch";
import m from "./SshWeb.module.css";
import { pageFaq } from "../faq";
import type { K } from "./words";
import s from "./keys.module.css";

interface Result {
  kind: OutcomeKind;
  want: string | null;
  computer: string;
  /** The computer's name at the time of the send: the banner names it, whatever the screen shows later. */
  name: string;
  code?: string;
  note?: string;
  /** Known only from core's hold (this tab's own result was lost): only core's read-back can prove it. */
  held?: true;
  /** Held for another page (Computers sent it): core frees a sender's own change only, so this page can neither
   *  prove nor dismiss it; the banner sends the person to Computers. */
  other?: true;
  /** The realm it was sent in: only that realm's host is asked about the computer. */
  realm?: string | null;
  /** This send's own number: a Check settles only the send it examined, never a later one for the computer. */
  n?: number;
  /** Core's hold of the send this result shows (its own send's, or the held entry's): the lock is the computer
   *  alone, so Check and Dismiss free only this send, never a later one of the computer. */
  hold?: string;
}

// The results live here, not in the component: a change that may have gone through is still unconfirmed after
// the person leaves this tab and comes back (core holds its lock the same way). A switch drops both.
let kept: Record<string, Result> = {};
let sends = 0;
/** Moves each time a switch of account, or a sign-out, drops the results: a send answered after it shows nothing. */
let keptEpoch = 0;
/** Tests: forget every result (what a page that never saw the change would hold). */
export const forgetKept = () => setKept(() => ({}));
const keptListeners = new Set<() => void>();
const setKept = (f: (o: Record<string, Result>) => Record<string, Result>) => {
  kept = f(kept);
  keptListeners.forEach((l) => l());
};
// Core keeps its lock across a realm switch (keepsChanges): so does the banner that says so. Only a switch of
// account, or a sign-out, drops it with the lock.
onBump((reason) => {
  if (keepsChanges(reason)) return;
  keptEpoch++;
  setKept(() => ({}));
});
/** The computer core holds an SSH change of (from its hold's identity). */
const heldComputer = (h: HeldChange): string | undefined => {
  const id = (h.identity as { computer?: unknown } | undefined)?.computer;
  return typeof id === "string" ? id : undefined;
};
/** A change known only from core's hold, named `name`: only core's read-back proves it; its hold binds Check and
 *  Dismiss to that send. */
const heldResult = (h: HeldChange, computer: string, name: string): Result => ({
  kind: "pending",
  want: null,
  computer,
  name,
  held: true,
  ...(isOwnSshHold(h) ? {} : { other: true as const }),
  realm: h.realm,
  hold: h.hold,
});
const subscribeKept = (l: () => void) => {
  keptListeners.add(l);
  return () => void keptListeners.delete(l);
};

export function SshTab({
  keysCount,
  sharedCount,
  fromLink,
}: {
  keysCount?: number;
  sharedCount?: number;
  /** The page was opened for the computer the top bar shows now (`?computer=`). */
  fromLink?: boolean;
}) {
  const t = useStrings(strings);
  const chrome = useKeysChrome({ tab: "ssh", counts: { keys: keysCount, shared: sharedCount } });
  const web = hostEnv().browserPage === true;
  /** The web's list: the row a press opened. Until then the page works on the top bar's computer, as the terminal does. */
  const [openId, setOpenId] = useState<string | undefined>();
  /** Its window is open. After a close the computer stays the one read last, so its row never shows an earlier key again. */
  const [win, setWin] = useState(false);
  /** The computer that press was for: the box opens once it is read. */
  const [ask, setAsk] = useState<string | null>(null);
  const comp = useTopComputer(openId);
  const readFail = useComputerReadFail(comp.error);
  /** The shell's realm switch; undefined while the session is pinned to one realm. */
  const { setRealm, computers: known } = useShellData();
  const top = useCurrentComputer()?.container.id;
  const list = useSshRows(top, web);
  const scope = useSshScope();
  const freshComputer = useFreshComputer();
  const settleChange = useSettleChange();
  const computersLink = usePageLink("computers");
  /** The computer opened on Computers, named by core computerSel: a full id never enters a URL. Without
   *  its name (a hold for a computer not on screen) the list. Null while this Hub hides Computers: no link then. */
  const computerHref = (id: string, name: string | null): string | null =>
    !computersLink
      ? null
      : computersLink.kind !== "hub"
        ? computersLink.href
        : name
          ? computers.item(computerSel({ id, name }))
          : computers.list;
  const set = useSetSshKey();
  const [editing, setEditing] = useState(false);
  /** A key made here that went through: its computer and file, for the steps that finish it on the person's machine. */
  const [finished, setFinished] = useState<{ computer: string; name: string; file: string } | null>(null);
  /** The key last made in the help: its public line, and the file it was downloaded as. */
  const [made, setMade] = useState<{ line: string; file: string } | null>(null);
  // Every key line sent per computer: once its key is among them, the help never again says it was not sent. A Dismiss
  // proves nothing, so nothing is taken out.
  const [sentKeys, setSentKeys] = useState<Record<string, readonly string[]>>({});
  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  // Counts the private keys (and pieces of one) the field refused since the editor was opened. Each refusal gives
  // the field a new editor: when the text was already empty and the error already shown (a second paste), nothing
  // else here changes, so nothing would draw again and the terminal's editor would keep the pasted key on screen.
  // The old editor goes with its text and its undo. After the first refusal the field is strict (secretLike).
  const [refusals, setRefusals] = useState(0);
  const [busy, setBusy] = useState(false);
  // The computers whose Check is out: each banner is busy only while its own read is out.
  const [checking, setCheckingState] = useState<ReadonlySet<string>>(new Set());
  // Read synchronously: a Dismiss confirmed while that computer's Check is out is refused.
  const checkingRef = useRef<ReadonlySet<string>>(new Set());
  const setChecking = (id: string, on: boolean) => {
    const next = new Set(checkingRef.current);
    if (on) next.add(id);
    else next.delete(id);
    checkingRef.current = next;
    setCheckingState(next);
  };
  // One result per computer it was sent for: a switch of the computer on screen moves none of them.
  const results = useSyncExternalStore(subscribeKept, () => kept);
  const [removing, setRemovingState] = useState(false);
  /** The key the open Remove question is about, as it was shown at the press; null when no question is open. */
  const asked = useRef<string | null>(null);
  const setRemoving = (key: string | false) => {
    asked.current = key === false ? null : key;
    setRemovingState(key !== false);
  };
  const live = useRef<string | undefined>(undefined);
  // A route change, page hide or core ending the context (realm, account, sign-out) drops what was typed: a key
  // text typed for one account is never left behind for the next, and a private key pasted by mistake goes too.
  const c = comp.data;
  // The computer on screen is part of what was typed: text typed for one is never saved to another.
  useWipeOn(() => {
    setEditing(false);
    setText("");
    setFieldError(undefined);
    setRemoving(false);
  }, c?.id);
  // The open row goes with its context (another realm lists other computers); not with the computer, which it chose itself.
  useWipeOn(() => {
    setWin(false);
    setOpenId(undefined);
    setAsk(null);
  });
  live.current = c?.id;
  // Asked for with the page, so that it is there when the window opens.
  useEffect(() => { void warmSshTip().catch(() => undefined); }, []);
  // A change that Computers sent and core still holds: shown here as one that may have gone through.
  const changes = useChangesVersion();
  useEffect(() => {
    const held = new Map<string, HeldChange>();
    for (const h of heldChanges("computer.ssh_key")) {
      const id = heldComputer(h);
      if (id) held.set(id, h);
    }
    setKept((o) => {
      const next: Record<string, Result> = {};
      // A hold core still keeps wins over an older ended result for that computer; a result stays only while it
      // shows that very send (the lock is the computer alone: another tab may have dismissed this page's send and
      // sent again, and that later send is shown as held, proved only by core's read-back). A hold core let go goes.
      for (const [id, r] of Object.entries(o)) {
        const h = held.get(id);
        if (
          h
            ? (r.held || r.kind === "pending") &&
              r.hold !== undefined &&
              r.hold === h.hold
            : !r.held
        )
          next[id] = r;
      }
      for (const [id, h] of held)
        if (!next[id])
          next[id] = heldResult(
            h,
            id,
            comp.data?.id === id ? comp.data.name : t("ssh.otherComputer"),
          );
      const same =
        Object.keys(next).length === Object.keys(o).length &&
        Object.keys(next).every((k) => o[k] === next[k]);
      return same ? o : next;
    });
  }, [changes, comp.data?.id, comp.data?.name, t]);
  const result = c ? (results[c.id] ?? null) : null;
  const put = (r: Result) => setKept((o) => ({ ...o, [r.computer]: r }));
  // Another page's change holds this computer's key (core freed nothing): shown as that page's, read-only.
  const notSettled = (name: string): false => {
    showToast({ title: t("op.notSettledOf", { name }), tone: "warn" });
    return false;
  };
  const heldOther = (r: Result): false => {
    // Another page's change holds the computer now: the remove dialog has nothing left to check (as on HELD_BY_OTHER).
    if (c?.id === r.computer) setRemoving(false);
    put({ ...r, held: true, other: true });
    return false;
  };
  const drop = (id: string) =>
    setKept((o) =>
      Object.fromEntries(Object.entries(o).filter(([k]) => k !== id)),
    );
  // A change that may have gone through keeps its banner and its lock: no new one starts over it, whatever opened the window.
  const open = (id: string): boolean => kept[id]?.kind === "pending";
  const startEdit = (id: string) => {
    if (open(id)) return;
    setEditing(true);
    setRefusals(0);
    drop(id);
  };
  const startRemove = (id: string, key: string | false) => {
    if (open(id)) return;
    setRemoving(key);
    drop(id);
  };
  /** A press in the web's list opens the window at once; its computer is read first, then the box opens on what that read showed. */
  const press = (id: string) => {
    setOpenId(id);
    setAsk(id);
    setWin(true);
  };
  /** Closes the window: what was typed goes, and a read still out opens nothing any more. */
  const shut = () => {
    setWin(false);
    setAsk(null);
    setEditing(false);
    setText("");
    setFieldError(undefined);
    setRemoving(false);
    setFinished(null);
  };
  const ready = ask !== null && !comp.isPending && !comp.error && c?.id === ask;
  useEffect(() => {
    if (!ready || !ask) return;
    setAsk(null);
    startEdit(ask);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per press, when its computer is read
  }, [ready, ask]);
  // A link that names a computer (its own settings): the window of its key opens at once.
  const came = useRef(fromLink === true);
  const listReady = list.rows !== undefined && c !== null && c !== undefined;
  useEffect(() => {
    if (!web || !came.current || !listReady || !c) return;
    came.current = false;
    press(c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the computer the link named
  }, [web, listReady]);
  /** Drops a result only while its computer still shows that send (a later one keeps its banner). */
  const dropShown = (r: Result) =>
    setKept((o) =>
      o[r.computer]?.hold === r.hold && o[r.computer]?.n === r.n
        ? Object.fromEntries(
            Object.entries(o).filter(([k]) => k !== r.computer),
          )
        : o,
    );

  /** `madeFile`: the key was made here and downloaded as that file; once it is set, the tab keeps the steps to put
   *  it in place and connect. */
  const send = async (want: string | null, madeFile?: string): Promise<void> => {
    if (!c) return;
    if (busy || result?.kind === "pending") return;
    // One left open by another tab or page while this one was read or asked about: its banner is shown, nothing is sent.
    if (open(c.id)) {
      setRemoving(false);
      return;
    }
    const target = c.id;
    const targetName = c.name;
    const realm = capture().realm;
    const epoch = keptEpoch;
    setBusy(true);
    drop(target);
    setFinished(null);
    if (want) setSentKeys((m) => ({ ...m, [target]: [...(m[target] ?? []), want] }));
    const r = await set({ computer: target, key: want });
    // On the web the window stays busy until the computer is read again, so nothing shows the earlier key once more.
    if (web && r.outcome === "done" && !r.cancelled && keptEpoch === epoch && live.current === target)
      await Promise.race([comp.refetch(), new Promise((go) => setTimeout(go, 8000))]).catch(() => undefined);
    setBusy(false);
    // A cancelled sign-in-code prompt sent nothing and says nothing.
    if (r.cancelled) return;
    // The account switched, or signed out, while it was out: its answer is the previous account's, and neither its
    // computer's name nor its outcome is shown to the next one (core keeps or drops its hold by its own rules).
    if (keptEpoch !== epoch) return;
    // Refused because core already holds a change of this computer (READ_BACK_FIRST): nothing went out, and what
    // is shown is that held change with its hold, never a result without one that no Check or Dismiss could bind.
    if (r.code === "READ_BACK_FIRST") {
      const h = heldChanges("computer.ssh_key").find(
        (x) => heldComputer(x) === target,
      );
      if (h) put(heldResult(h, target, targetName));
      // A hold that names no computer (an older build's, converted on load) refuses it and no banner can show it:
      // nothing was sent, and the refusal says where that hold is (the band above the tabs), never nothing.
      else put({ kind: "not_sent", want, computer: target, name: targetName, code: "READ_BACK_FIRST", realm, n: ++sends });
      return;
    }
    if (live.current !== target && r.outcome === "done") {
      // The change went through for the computer it was sent for, which is no longer the one on screen.
      showToast({
        title: t(want ? "ssh.saved" : "ssh.removed", { name: targetName }),
        tone: "ok",
      });
      // The computer it was sent for is read again, so it shows the new key when it is next on screen.
      void freshComputer(target);
      return;
    }
    if (live.current !== target && r.outcome === "not_sent") {
      // The Hub shows another computer now and nothing was sent: say so.
      put({
        kind: "not_sent",
        want,
        computer: target,
        name: targetName,
        code: "SWITCHED",
        realm,
      });
      return;
    }
    if (r.outcome === "done") {
      setEditing(false);
      setText("");
      setRemoving(false);
      if (want && madeFile) setFinished({ computer: target, name: targetName, file: madeFile });
      if (web) {
        // The last steps of a key made here stay in the window; else it closes on the row with its new key (or none).
        if (!(want && madeFile)) setWin(false);
        list.all.retry();
      }
      // Done: the terminal's tab shows the computer's key (or none) in place once it is read again (no toast).
      else void comp.refetch();
    } else {
      // Held by another page: that page's change shows read-only on the tab; the remove dialog has nothing left to check.
      if (r.code === "HELD_BY_OTHER") setRemoving(false);
      put({
        kind: r.outcome,
        want,
        computer: target,
        name: targetName,
        code: r.code,
        realm,
        n: ++sends,
        ...(r.hold ? { hold: r.hold } : {}),
        // Refused under another page's hold: that page's change is what is shown, read-only.
        ...(r.code === "HELD_BY_OTHER"
          ? { held: true, other: true as const }
          : {}),
      });
    }
  };

  /** Remove takes off whatever key the computer holds, so the computer is read again first: only the key the question
   *  was about is removed. Another key there by now, or a read that cannot tell, sends nothing and says so. */
  const remove = async (): Promise<void> => {
    const key = asked.current;
    if (!c || key === null || busy || result?.kind === "pending") return;
    const target = c.id;
    const name = c.name;
    setBusy(true);
    let now: string | undefined;
    try {
      // Its own read: one already out from before the press may answer with the key as it was.
      const r = await freshComputer(target, { own: true });
      now = r.data?.id === target ? r.data.ssh_public_key : undefined;
    } catch {
      now = undefined;
    } finally {
      setBusy(false);
    }
    // The question closed while it was read (another computer, realm or account, the page left): nothing is sent.
    if (asked.current !== key || live.current !== target) return;
    if (now !== undefined && applied(now, key)) return send(null);
    // Another key: the question was about one that is gone. The tab shows what is there now; asking again is a new press.
    if (now !== undefined) {
      setRemoving(false);
      void comp.refetch();
      if (web) list.all.retry();
    }
    // Another tab or page left a change of this computer open during that read: that change stays what is shown, with
    // its Check again. "Nothing was sent" put over it would hide it while core still refuses every send.
    const h = heldChanges("computer.ssh_key").find((x) => heldComputer(x) === target);
    if (h) {
      setRemoving(false);
      put(heldResult(h, target, name));
      return;
    }
    put({
      kind: "not_sent",
      want: null,
      computer: target,
      name,
      note: t(now === undefined ? "ssh.rmUnread" : "ssh.rmChanged", { name }),
      realm: capture().realm,
      n: ++sends,
    });
  };

  const save = () => {
    const chk = checkSshKey(text);
    if (!chk.ok) {
      setFieldError(t(`ssh.e.${chk.why}` as K));
      // A rejected text may be a private key pasted by mistake: it does not stay in the box.
      setText("");
      return;
    }
    setFieldError(undefined);
    // The key as sent (its spaces made plain), shown in the box.
    setText(chk.key);
    // A key made in the help goes with its file's name (the same key data; the comment after it may have been changed).
    void send(chk.key, made && chk.key.split(" ")[1] === made.line.split(" ")[1] ? made.file : undefined);
  };

  // True only when a fresh read proved what happened (kit rule: an unknown-outcome toast closes only on true).
  const check = async (
    result: Result | null = results[c?.id ?? ""] ?? null,
  ): Promise<boolean> => {
    // Another page's change: only that page can prove or dismiss it (the banner says so and links there).
    if (!result || result.other) return false;
    // Only the realm it was sent in knows the computer: another realm's host proves nothing (its 404 least of all).
    // Checked again after every read: a switch while it ran makes its answer another realm's.
    const otherRealm = () => {
      if (!result.realm || capture().realm === result.realm) return false;
      showToast({ title: t("ssh.otherRealm", { name: result.name }), tone: "warn" });
      return true;
    };
    if (otherRealm()) return false;
    // The send this Check examines must still be the one shown after its read: dismissed meanwhile, or replaced by
    // a later save, the answer settles nothing (it would free, or note, the later send, whose outcome is unknown).
    const stillShown = () => {
      const now = kept[result.computer];
      return (
        !!now &&
        now.kind === "pending" &&
        now.n === result.n &&
        now.want === result.want &&
        now.hold === result.hold
      );
    };
    setChecking(result.computer, true);
    if (result.held) {
      // Core reads the computer and frees this page's own change only when the read shows the key that was sent
      // (a Computers-sent hold never reaches here: check() refuses `other` above).
      // A read that throws still ends the check: "checking" clears and Dismiss comes back.
      let ok: boolean;
      try {
        ok = await readBackSsh(result.computer);
      } finally {
        setChecking(result.computer, false);
      }
      if (otherRealm() || !stillShown()) return false;
      if (!ok) {
        put({ ...result, note: t("ssh.heldNotYet", { name: result.name }) });
        return false;
      }
      drop(result.computer);
      showToast({
        title: t("ssh.checkedHeld", { name: result.name }),
        tone: "ok",
      });
      return true;
    }
    // Bound to the send this result shows: core's hold for the computer must still be that send's (or none, when
    // something freed it), else a later send of the computer holds it and this read proves nothing of it.
    let now: Awaited<ReturnType<typeof settleChange.holdOf.ssh>>;
    try {
      now = await settleChange.holdOf.ssh({
        computer: result.computer,
        key: result.want,
      });
    } catch (e) {
      setChecking(result.computer, false);
      throw e;
    }
    if (now !== undefined && now !== result.hold) {
      setChecking(result.computer, false);
      return notSettled(result.name);
    }
    const hold = result.hold;
    let r: Awaited<ReturnType<typeof freshComputer>>;
    try {
      r = await freshComputer(result.computer);
    } finally {
      setChecking(result.computer, false);
    }
    if (otherRealm()) return false;
    if (!stillShown()) return false;
    if (r.gone) {
      // The computer no longer exists in the realm the key was sent in: there is nothing left to send it to.
      const away = await settleChange.ssh(
        { computer: result.computer, key: result.want },
        hold,
      );
      if (away === NOT_SETTLED) return notSettled(result.name);
      if (away) return heldOther(result);
      dropShown(result);
      showToast({ title: t("ssh.gone", { name: result.name }), tone: "info" });
      return true;
    }
    if (r.error || !r.data || r.data.id !== result.computer) {
      // The read failed (or answered for another computer): nothing is proved, and the banner says so (as the API keys tab does).
      put({ ...result, note: t("op.readFailed", { name: result.name }) });
      return false;
    }
    if (!applied(r.data.ssh_public_key, result.want)) {
      // Another key on the computer proves nothing yet: the change may still land. Check again, or Dismiss.
      // A remove reads the key still there; a save reads another key: each says what it saw.
      put({ ...result, note: t(result.want === null ? "ssh.checkedNotRemoved" : "ssh.checkedNot", { name: result.name }) });
      return false;
    }
    const away = await settleChange.ssh(
      { computer: result.computer, key: result.want },
      hold,
    );
    if (away === NOT_SETTLED) return notSettled(result.name);
    if (away) return heldOther(result);
    dropShown(result);
    if (web) list.all.retry();
    if (c?.id === result.computer) {
      setEditing(false);
      setText("");
      setRemoving(false);
      setWin(false);
    }
    showToast({
      title: t(result.want ? "ssh.checkedHolds" : "ssh.removed", {
        name: result.name,
      }),
      tone: "ok",
    });
    return true;
  };

  /** The person's warned Dismiss of this page's own unconfirmed change: it may have gone through. */
  const dismiss = async (result: Result) => {
    // A Check is out: its answer may still settle this change (and a Dismiss now would let a second save go out).
    if (checkingRef.current.has(result.computer)) return;
    // Core frees a hold only in the realm it was sent in: dismissed from another, it would stay held.
    if (result.realm && capture().realm !== result.realm) {
      showToast({ title: t("ssh.otherRealmDismiss", { name: result.name }), tone: "warn" });
      return;
    }
    // Frees only the send this banner shows: a later send of the computer (another tab's) stays held.
    const away = await settleChange.dismiss.ssh(
      { computer: result.computer, key: result.want },
      result.hold,
    );
    if (away === NOT_SETTLED) {
      notSettled(result.name);
      return;
    }
    if (away) {
      heldOther(result);
      return;
    }
    dropShown(result);
  };

  const display = c?.ssh_public_key ? sshKeyDisplay(c.ssh_public_key) : null;
  const host = sshHost(c?.ssh_hostname);
  // The web's list: the computer read last (a press's, or the top bar's) stands in its row as that read saw it.
  const listed = withFresh(list.rows, c);
  const shownRow = listed?.find((r) => r.id === c?.id);
  const banners = Object.values(results).map((res) => ({
    res,
    otherHref: res.other
      ? computerHref(res.computer, c?.id === res.computer ? c.name : null)
      : null,
    kind: res.kind,
    title: res.kind === "pending" ? t("ssh.pendingTitle") : undefined,
    body:
      (res.other ? t("ssh.heldElsewhere", { name: res.name }) : undefined) ??
      res.note ??
      (res.kind === "pending"
        ? t("ssh.pending", { name: res.name })
        : res.code === "SSH_PUBLIC_KEY_IN_USE"
          ? t("ssh.inUse", { name: res.name })
          : res.kind === "not_sent"
          ? t(
              `ssh.refused.${res.code === "SWITCHED" || res.code === "BUSY" || res.code === "READ_BACK_FIRST" ? res.code : "other"}` as K,
              { name: res.name },
            )
          : t("ssh.failed", { name: res.name })),
  }));
  // Keyed by the send it shows too: when a later send of the computer replaces it, a Dismiss warning opened for
  // the earlier one closes instead of freeing the later one.
  const bannersOf = (which: (computer: string) => boolean) => banners.filter((b) => which(b.res.computer)).map((b) => (
    <div key={`${b.res.computer}#${b.res.hold ?? ""}`} className={s.heldBanner}>
      <OutcomeBanner
        kind={b.kind}
        attempt={b.res.hold ?? b.res.computer}
        title={b.title}
        body={b.body}
        onCheck={
          b.res.kind === "pending" && !b.res.other
            ? // A check that throws has already cleared "checking" (its reads end in finally); like the kit's own
              // Check again, the banner's ends quietly and the change stays tracked.
              () => void check(b.res).catch(() => false)
            : undefined
        }
        checking={checking.has(b.res.computer)}
        // A banner that only reports (the save failed, nothing was sent) can be hidden; a pending one is closed by
        // Dismiss beside it, and another page's change only by that page.
        onDismiss={
          b.res.kind !== "pending" && !b.res.held
            ? () => dropShown(b.res)
            : undefined
        }
      />
      {b.res.kind === "pending" && !b.res.other && (
        <span className={s.sshActions}>
          <DismissButton
            onDismiss={() => dismiss(b.res)}
            isDisabled={checking.has(b.res.computer)}
          />
        </span>
      )}
      {b.otherHref && (
        <span className={s.sshActions}>
          <Link href={b.otherHref}>{t("ssh.openComputers")}</Link>
        </span>
      )}
    </div>
  ));
  // On the web the open window says what became of its own computer's change; the page says the others'.
  const inWindow = web && win ? openId : undefined;
  // The tip about the other ways in, only over a computer that was read and whose row is known; it stays while the window closes.
  const tipOf = c && !comp.error && finished?.computer !== c.id ? list.all.rows?.find((r) => r.id === openId) : undefined;
  const bannerNodes = bannersOf((id) => id !== inWindow);

  const saveButton = (
    <Button variant="primary" busy={busy} isDisabled={result?.kind === "pending"} onPress={save}>
      {display ? t("ssh.saveReplace") : t("ssh.save")}
    </Button>
  );

  // The web's: what stands in the window, and the question of a removal.
  let place: ReactNode = null;
  let removeAsk: ReactNode = null;
  let body;
  if (comp.isPending) body = <Skeleton rows={3} />;
  else if (comp.error) {
    // Each known failure says why and what to do; Try again only where a second read can answer otherwise.
    const listHref = computerHref("", null);
    const choose = listHref && <Link href={listHref}>{t("ssh.read.choose")}</Link>;
    const retry = () => void comp.refetch();
    body =
      readFail === "realm" ? (
        <ErrorState
          // noDetails: a known failure, said in its own words with its own way on.
          title={t("ssh.read.realm.title")}
          body={t(setRealm ? "ssh.read.realm.body" : "ssh.read.realm.bodyPinned")}
          secondary={
            <>
              {setRealm && (
                <Button onPress={() => setRealm("all")}>{t("ssh.read.showAll")}</Button>
              )}
              {choose}
            </>
          }
        />
      ) : readFail === "access" || readFail === "gone" ? (
        <ErrorState
          // noDetails: a known failure, said in its own words with its own way on.
          title={t(`ssh.read.${readFail}.title`)}
          body={t(`ssh.read.${readFail}.body`)}
          secondary={choose}
        />
      ) : readFail === "signin" ? (
        // "Sign in again" begins with the shell's Sign out.
        <NoAccessState title={t("ssh.read.signin.title")} body={t("ssh.read.signin.body")} signOut />
      ) : readFail === "server" || readFail === "offline" ? (
        <ErrorState
          // noDetails: a known failure, said in its own words with its own way on.
          title={t(`ssh.read.${readFail}.title`)}
          body={t(`ssh.read.${readFail}.body`)}
          onRetry={retry}
        />
      ) : (
        <ErrorState title={t("ssh.loadFailed")} error={comp.error} onRetry={retry} />
      );
  }
  else if (!c)
    // The shell's no-computer state: these words for the pick, its own once the account has no computer at all.
    body = (
      <ComputerRequired
        inline
        state="none"
        // With no computer at all there is none to pick: the shell's own title.
        {...(known.length ? { title: t("ssh.noComputer.title") } : {})}
        body={t("ssh.noComputer.body")}
        action={
          computersLink ? (
            <Link href={computersLink.href}>{t("ssh.noComputer.action")}</Link>
          ) : null
        }
      />
    );
  // (A change sent for a computer that is no longer on screen keeps its banner below the empty state.)
  else {
    const keySummary = display ? (display.name ? `${display.name} · ${display.algo}` : display.algo) : null;
    // The terminal's rows; the web draws the same facts and presses in SshList.
    const rows = web ? null : (
        <SettingGroup label={t("ssh.group")}>
          <SettingRow label={t("ssh.computer")}>
            <ComputerLink name={c.name} id={c.id} />
          </SettingRow>
          <SettingRow
            label={t("ssh.current")}
            actions={
              !editing ? (
                <Button
                  size={display ? "sm" : "md"}
                  variant={display ? "secondary" : "primary"}
                  isDisabled={busy || result?.kind === "pending"}
                  onPress={() => startEdit(c.id)}
                >
                  {display ? t("ssh.replace") : t("ssh.set")}
                </Button>
              ) : undefined
            }
          >
            {display && keySummary ? (
              <Row gap={1} align="center" wrap>
                <bdi>{keySummary}</bdi>
                <InfoTip text={display.detail} subject={t("ssh.current")} />
              </Row>
            ) : (
              <RowNote>{t("ssh.none", { name: c.name })}</RowNote>
            )}
          </SettingRow>
          {/* Only with a key set: without one the command could not sign in. */}
          {host && display ? (
            <SettingRow label={t("ssh.connect")}>
              <CopyField value={`ssh ${host}`} copyName={t("ssh.host")} />
            </SettingRow>
          ) : null}
          {display && !editing ? (
            <SettingRow
              label={t("ssh.rmLabel", { name: c.name })}
              actions={
                <Button
                  variant="ghost"
                  tone="danger"
                  size="sm"
                  isDisabled={busy || result?.kind === "pending"}
                  onPress={() => startRemove(c.id, c.ssh_public_key ?? false)}
                >
                  {t("ssh.remove")}
                </Button>
              }
            />
          ) : null}
        </SettingGroup>
    );
    const work = editing || finished?.computer === c.id ? (
      <>
        {editing && (
          <AnatomySection id="keys-ssh-edit" headless={web} title={display ? t("ssh.saveReplace") : t("ssh.set")} state={{ kind: "ready" }}>
            <TextField
              key={refusals}
              // The editor that replaces one that refused a private key takes the focus with its error: the person
              // stays in the field.
              focusOnError={refusals > 0}
              // Replace / Set unmounts the button that had the focus: the field takes it, which also brings it into view
              // on a short screen.
              // eslint-disable-next-line jsx-a11y/no-autofocus -- opened by the person's own press, whose button is gone
              autoFocus
              label={t("ssh.field")}
              description={t("ssh.fieldH")}
              multiline
              rows={4}
              mono
              value={text}
              onChange={(v) => {
                // Size first: no key is that long, so none of it is read or kept.
                if (v.length > SSH_KEY_TEXT_MAX) {
                  setText("");
                  setFieldError(t("ssh.e.notkey"));
                  return;
                }
                // A private key pasted by mistake is refused at once: it never stays on screen until Save. So is a
                // piece of one with no armour words (a paste a terminal delivers as typed characters, in pieces),
                // and, once a private key was refused here, anything that does not start as a public key line.
                if (secretLike(v, refusals > 0)) {
                  setText("");
                  setFieldError(t("ssh.e.private"));
                  setRefusals((n) => n + 1);
                  return;
                }
                setText(v);
                setFieldError(undefined);
              }}
              errorMessage={fieldError}
              isDisabled={busy}
              {...{ "data-secret": "masked" }}
            />
            {/* A key made here is named for this computer; downloading it puts its public line in the field. Nothing is
                sent before Save, and once it is saved the finished block below shows how to connect. */}
            <SshKeyHelp
              computer={c.name}
              {...(host ? { host } : {})}
              isDisabled={busy}
              value={text}
              saveLabel={display ? t("ssh.saveReplace") : t("ssh.save")}
              finishesAfterSave
              sentKeys={sentKeys[c.id] ?? []}
              onKey={(line, file) => {
                setText(line);
                setFieldError(undefined);
                setMade(line ? { line, file } : null);
              }}
            />
            {display ? <RowNote>{t("ssh.oldKey")}</RowNote> : null}
            {/* Cancel first, then the action: the order of every form footer. The web's stand in the window's foot. */}
            {!web && (
              <Row gap={2} justify="end" wrap>
                <Button chip={false}
                  onPress={() => {
                    setEditing(false);
                    setText("");
                    setFieldError(undefined);
                  }}
                >
                  {t("ssh.cancel")}
                </Button>
                {saveButton}
              </Row>
            )}
          </AnatomySection>
        )}
        {finished && finished.computer === c.id && (
          <section
            className={s.heldBanner}
            aria-label={t("ssh.made.title", { name: finished.name })}
          >
            <OutcomeBanner
              kind="done"
              title={t("ssh.made.title", { name: finished.name })}
              body={t("ssh.made.body")}
            />
            <SshKeyFinish file={finished.file} {...(host ? { host } : {})} />
            <span className={s.sshActions}>
              <Button onPress={() => (web ? shut() : setFinished(null))}>{t("ssh.made.dismiss")}</Button>
            </span>
          </section>
        )}
      </>
    ) : null;
    const question = (
        <ConfirmDialog
          overlayId="keys-ssh-remove-confirm"
          confirmIcon="trash"
          isOpen={removing}
          onOpenChange={(o) => !o && setRemoving(false)}
          title={t("ssh.rmTitle", { name: c.name })}
          body={t("ssh.rmBody", { name: c.name })}
          confirmLabel={t("ssh.rmGo")}
          tone="danger"
          busy={busy}
          outcome={result && removing ? { kind: result.kind, message: result.note } : undefined}
          onCheck={() => check()}
          onConfirm={() => void remove()}
        />
    );
    place = (
      <>
        <SshNow row={shownRow ?? rowOf(c)} madeHere={finished?.computer === c.id} isDisabled={busy || result?.kind === "pending"} onRemove={() => startRemove(c.id, c.ssh_public_key ?? false)} />
        {work}
        {/* The box went with what was typed (the lock, a lost read) while the window stayed: the way back to it. */}
        {win && !work && ask === null && (
          <Row>
            <Button isDisabled={busy || result?.kind === "pending"} onPress={() => startEdit(c.id)}>{display ? t("ssh.replace") : t("ssh.set")}</Button>
          </Row>
        )}
      </>
    );
    removeAsk = question;
    body = (
      <div className={s.ssh}>
        {rows}
        {work}
        {bannerNodes}
        {question}
      </div>
    );
  }
  // A computer that is being read, or could not be, says so in its window.
  if (openId !== undefined && (comp.isPending || comp.error)) place = body;
  // An answer without the computer (no error, nothing in it): the press never ends in silence.
  else if (openId !== undefined && !c)
    place = (
      <ErrorState
        // noDetails: the read ended without an error, so there is none to show.
        title={t("ssh.loadFailed")}
        onRetry={() => void comp.refetch()}
      />
    );
  const none = web && listed?.length === 0 && list.all.complete;
  /** Whose window it is: from the list, so it has its name before the computer is read, and while it closes. */
  const whose = listed?.find((r) => r.id === openId)?.name ?? c?.name ?? "";

  return (
    // The page's line is about this tab's keys, as on Shared access (a computer has one key, no end date).
    <SshFrame chrome={chrome} why={t(web ? "ssh.web.sub" : c ? "ssh.sub" : "ssh.what")}>
      {web ? (
        <>
          {bannerNodes}
          {/* None in this realm; with none at all the shell's own words offer the first computer. */}
          {none && scope && known.length > 0 ? <EmptyState icon="computer" title={t("ssh.list.emptyRealm")} action={scope.showAll ? <Button onPress={scope.showAll}>{t("band.showAll")}</Button> : undefined} /> : none ? <SshPitch before={body} /> : (
            <Area
              flush
              sign="terminal"
              title={t("ssh.list.title")}
              count={listed?.length}
              note={t("ssh.web.whichWhy")}
              action={<IconButton icon="reload" label={t("ssh.list.reload")} onPress={() => list.all.retry()} />}
            >
              <SshList list={{ ...list, rows: listed }} realmAsked={win && readFail === "realm"} isBusy={(id) => busy || results[id]?.kind === "pending"} onOpen={press} />
            </Area>
          )}
          <Drawer
            sign="key"
            overlayId="keys-ssh"
            resizeKey="keys-ssh"
            height="fit"
            size="sm"
            isOpen={win}
            onOpenChange={(o) => !o && shut()}
            title={t("ssh.title", { name: whose })}
            subtitle={t("ssh.web.sub")}
            busy={busy}
            dirty={editing && text.trim() !== "" && result?.kind !== "pending"}
            {...(editing ? { cancel: t("ssh.cancel"), primary: saveButton } : {})}
          >
            <div className={m.window}>
              {bannersOf((id) => id === inWindow)}
              {tipOf ? <Suspense fallback={null}><SshTip c={tipOf as SshTipComputer} hold={busy || (editing && text.trim() !== "")} onLeave={shut} /></Suspense> : null}
              {place}
            </div>
            {removeAsk}
          </Drawer>
        </>
      ) : body}
      {/* With no computer on screen, or one that can no longer be read (deleted), the banners sit below. */}
      {!web && (!c || !!comp.error) && bannerNodes}
      {/* The page's questions, drawn as on Shared access. The search index reads them on API keys, at the page path. */}
      <Faq faq={pageFaq(t)} />
    </SshFrame>
  );
}

/** The web's lead and views, or the terminal's kit page, around the same content. */
function SshFrame({ chrome, why, children }: { chrome: Chrome; why: string; children: ReactNode }) {
  if (hostEnv().browserPage === true) return <KeysLook chrome={chrome} why={why}>{children}</KeysLook>;
  return (
    <DetailPage header={{ ...chrome.header, subtitle: why }} views={chrome.views} banner={hasBanner(chrome.held) ? <KeysBanner held={chrome.held} /> : undefined}>
      {children}
    </DetailPage>
  );
}
