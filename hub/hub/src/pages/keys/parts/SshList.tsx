// SSH keys on the web: every computer of the shown realm in one list, one row each, with its key's name and date and one
// button. The list of computers brings each key with it (one read for all, core useComputersAll). What a press does, and
// every rule of the key, stays in SshTab.tsx, which opens the window; this part only draws the list.
import { Button, ComputerLetter, ComputerLink, ErrorState, InfoTip, Skeleton, TextButton, When, useDataView, useShellData, useStrings } from "@kit";
import { ListSearch } from "@kit/data/ListSearch";
import { realmDomain, realmLabel, useComputersAll, useRealms } from "@core";
import { useMemo } from "react";
import { PickFlag } from "../../../kit/pick";
import { useComputerChoice } from "../../../kit/pickers/computerChoice";
import { sshComment, sshHost, sshKeyDisplay } from "../ssh-logic";
import strings from "../strings.en.json";
import type { TopComputer } from "../types";
import m from "./SshWeb.module.css";
import { dayUtc } from "./words.pure";

const NO_COLUMNS: readonly never[] = [];
/** From this many computers on the list has a search. */
const SEARCH_FROM = 10;

export interface SshRow {
  id: string;
  name: string;
  color?: string;
  country?: string;
  city?: string;
  host: string;
  /** The public key line itself: tells whether a later read shows the same key. */
  line: string;
  key: ReturnType<typeof sshKeyDisplay> | null;
  /** The key's own name, whole. */
  comment: string;
  /** Since when the computer takes this key, where the API says so. */
  added?: string;
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");
const keyOf = (line: string) => ({ line, key: line ? sshKeyDisplay(line) : null, comment: sshComment(line) });

/** The computers as rows: the one `first` names stands on top, then by name. */
export function useSshRows(first?: string, enabled = true) {
  const all = useComputersAll({ enabled });
  const choice = useComputerChoice();
  const rows = useMemo<SshRow[] | undefined>(
    () =>
      all.rows
        ?.map((raw) => {
          const r = raw as Record<string, unknown> & { id: string };
          const c = choice({ ...r, id: r.id, name: text(r.name) });
          const country = text(r.country) || text((r.server as { country?: unknown } | null | undefined)?.country);
          return {
            id: r.id,
            name: c.name,
            ...(c.color ? { color: c.color } : {}),
            ...(country ? { country } : {}),
            ...(c.city ? { city: c.city } : {}),
            host: sshHost(text(r.ssh_hostname)) ?? "",
            ...keyOf(text(r.ssh_public_key)),
            ...(text(r.ssh_key_installed_at) ? { added: text(r.ssh_key_installed_at) } : {}),
          };
        })
        .sort((a, b) => Number(b.id === first) - Number(a.id === first) || a.name.localeCompare(b.name)),
    [all.rows, choice, first],
  );
  return { all, rows };
}

/** One computer as its own read showed it. Its key's date is this read's; the list's only while the key is the same. */
export function rowOf(c: TopComputer, r?: SshRow): SshRow {
  // A read that did not carry the key says nothing about it: the list's stays.
  const now = keyOf(c.ssh_public_key ?? r?.line ?? "");
  const { added: before, ...rest } = r ?? { id: c.id, name: c.name, host: "", added: undefined };
  const added = c.ssh_key_installed_at ?? (r?.line === now.line ? before : undefined);
  return { ...rest, ...now, host: sshHost(c.ssh_hostname) || rest.host, ...(added && now.key ? { added } : {}) };
}

/** The rows with one computer as its own, later read showed it; that computer alone while the list has not answered. */
export function withFresh(rows: readonly SshRow[] | undefined, c: TopComputer | null | undefined): readonly SshRow[] | undefined {
  if (!c) return rows;
  if (!rows) return [rowOf(c)];
  return rows.map((r) => (r.id === c.id ? rowOf(c, r) : r));
}

/** The one realm whose computers the list holds, with the way to the others where there is one; null while it holds every realm's. */
export function useSshScope(): { name: string; showAll?: () => void } | null {
  const r = useRealms();
  const { setRealm } = useShellData();
  if (r.selected === "all" || !realmDomain()) return null;
  const other = r.pinned === null && (r.rows?.length ?? 0) > 1;
  const n = realmLabel(r.selected);
  return { name: "text" in n ? n.text : n.kind, ...(other && setRealm ? { showAll: () => setRealm("all") } : {}) };
}

export interface SshListProps {
  list: { all: ReturnType<typeof useSshRows>["all"]; rows: readonly SshRow[] | undefined };
  /** The open window explains the realm and has the button to show them all: the list does not offer it a second time. */
  realmAsked: boolean;
  /** A change of this computer is on its way or not confirmed: nothing new starts from its row. */
  isBusy: (id: string) => boolean;
  /** Opens the window of this computer's key. */
  onOpen: (id: string) => void;
}

export function SshList({ list: { all, rows }, realmAsked, isBusy, onOpen }: SshListProps) {
  const t = useStrings(strings);
  const scope = useSshScope();
  const view = useDataView<SshRow>({ rows, columns: NO_COLUMNS, getRowId: (r) => r.id, search: (r) => [r.name, r.city, r.comment], param: "ssh" });
  if (!rows) return all.error ? <ErrorState title={t("ssh.list.failed")} error={all.error} onRetry={all.retry} /> : <div className={m.pad}><Skeleton rows={4} variant="list" /></div>;
  const find = view.q.trim();
  const shown = view.matchedRows;
  return (
    <>
      {rows.length >= SEARCH_FROM && <div className={m.search}><ListSearch view={view} label={t("ssh.list.search")} size="md" /></div>}
      <ul className={m.list} aria-label={t("ssh.list.title")}>
        {shown.map((r) => (
          <li key={r.id} className={m.row}>
            <span className={m.who}>
              <ComputerLetter name={r.name} color={r.color} size="md" />
              <span className={m.two}>
                <ComputerLink name={r.name} id={r.id} sign={false} />
                {r.city && <span className={m.quiet}><PickFlag code={r.country} />{r.city}</span>}
              </span>
            </span>
            <span className={m.keyOf}>
              {r.key ? (
                <>
                  <span className={m.keyLine}>
                    <bdi>{r.key.name || r.key.algo}</bdi>
                    {/* The whole name where the row cuts it, then the key's type and how it ends. */}
                    <InfoTip text={r.key.name && r.comment !== r.key.name ? `${r.comment} · ${r.key.detail}` : r.key.detail} subject={t("ssh.current")} />
                  </span>
                  {r.added ? <span className={m.quiet}><When at={r.added} text={t("ssh.list.added", { date: dayUtc(r.added) })} /></span> : null}
                </>
              ) : (
                <span className={m.quiet}>{t("ssh.list.none")}</span>
              )}
            </span>
            <Button size="sm" chip={false} aria-haspopup="dialog" isDisabled={isBusy(r.id)} aria-label={t(r.key ? "ssh.list.replaceOf" : "ssh.list.setOf", { name: r.name })} onPress={() => onOpen(r.id)}>
              {t(r.key ? "ssh.list.change" : "ssh.list.set")}
            </Button>
          </li>
        ))}
      </ul>
      {find && shown.length === 0 ? <p className={m.none}>{t("ssh.list.noMatch")}</p> : null}
      {scope && rows.length > 0 ? (
        <p className={m.none}>
          {t("ssh.list.realm", { realm: scope.name })}{" "}
          {scope.showAll && !realmAsked && <TextButton onPress={scope.showAll}>{t("band.showAll")}</TextButton>}
        </p>
      ) : null}
      {all.failed ? <ErrorState size="sm" title={t("ssh.list.rest")} error={all.error} onRetry={all.retry} /> : all.capped ? <p className={m.none}>{t("ssh.list.capped")}</p> : null}
    </>
  );
}
