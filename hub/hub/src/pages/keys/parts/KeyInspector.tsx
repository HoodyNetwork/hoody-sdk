// The inspector of one key: state, plain spec facts (access, ends with exact time on hover, last used,
// made, prefix, realms, allowed IPs, lineage), readable rights grouped by area, and footer actions.
// It never shows a secret: the server returns a key's secret only when it is made.
import { STATE_TONE } from './KeyInspector.pure';
export { STATE_TONE } from './KeyInspector.pure';
export type { Lineage } from './KeyInspector.pure';
import type { Lineage } from './KeyInspector.pure';
import {
  Button,
  CellLines,
  CopyButton,
  DetailFooter,
  DetailHeader,
  Disclosure,
  Facts,
  Link,
  OutcomeBanner,
  PageLinkTo,
  RealmChip,
  Row,
  RowNote,
  Stack,
  StatusPill,
  SubSection,
  TextButton,
  Verdict,
  When,
  useStrings,
  type Fact,
  type MenuEntry,
  type RealmColor,
} from '@kit';
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { hostEnv, useRealms as useShellRealm } from "@core";
import { links as computers } from "../../computers/links";
import { links as programs } from "../../programs/links";
import { fullRights, heldGroups, leafOf } from "../logic";
import { links as keys } from "../links";
import strings from "../strings.en.json";
import type { Catalogue, Key, Realm } from "../types";
import {
  outcomeText,
  accessText,
  dayUtc,
  groupName,
  localTime,
  realmName,
  rightName,
} from "./words";
import { HeldRights } from "./HeldRights";
import { keyMark } from "./KeyMark";
import { DismissButton } from "./Dismiss";
import type { Elsewhere } from "../data";
import { ElsewhereNote } from "./Elsewhere";
import s from "./keys.module.css";

const REALM_COLORS: ReadonlySet<string> = new Set(["blue", "green", "orange", "pink", "purple", "red", "teal", "yellow"]);
const realmColorOf = (realms: readonly Realm[] | undefined, id: string): RealmColor | undefined => {
  const c = realms?.find((r) => r.id === id)?.color;
  return c && REALM_COLORS.has(c) ? (c as RealmColor) : undefined;
};

/** Focus moves to the pane title once a held change is proved, or back to the banner when a check proves nothing. */
function landCheckFocus(from: { pane: Element | null; btn: Element | null }, proved: boolean) {
  if (!from.pane?.isConnected) return;
  const doc = from.pane.ownerDocument;
  const now = doc.activeElement;
  if (now && now !== doc.body && now !== from.btn) return;
  if (proved) {
    from.pane.querySelector<HTMLElement>("[data-hub-title]")?.focus();
    return;
  }
  const banner = from.pane.querySelector<HTMLElement>("[data-key-banner]");
  banner?.scrollIntoView?.({ block: "nearest" });
  banner?.focus({ preventScroll: true });
}

export interface KeyInspectorProps {
  k: Key;
  cat: Catalogue | null;
  realms: readonly Realm[] | undefined;
  editable: boolean;
  /** A copy keeps the source's realms: in a realm only a key of exactly that realm is copied. */
  copyOk?: boolean;
  /** An unconfirmed or running pause/resume: its actions wait. */
  busy: boolean;
  /** The last pause, resume or delete may have gone through: say so, read it back on request, or dismiss it. */
  unconfirmed?: boolean;
  /** A Check of this key's change is out: Check again shows it is busy and Dismiss is off until it answers. */
  checking?: boolean;
  /** The unconfirmed change is another page's: shown read-only with its link (no Check again, no Dismiss). */
  elsewhere?: Elsewhere;
  /** What the last Check again found when it proved nothing: the banner's words instead of the general ones. */
  said?: string;
  /** True only when a fresh read proved the change. */
  onCheck?: () => Promise<boolean>;
  /** The person's warned Dismiss (it may have gone through): here too, since a narrow screen shows no list. */
  onDismiss?: () => unknown;
  /** The hold of the send the Dismiss concerns: a later send closes an open warning instead of being freed. */
  dismissKey?: string;
  /** Pause/Resume, in the pane's footer (KeyFooter); absent: a share the Shared tab does not manage. */
  onToggle?: () => void;
  /** Copy with a new secret, in More actions (absent: a share the Shared tab does not manage, which keeps Delete alone). */
  onCopy?: () => void;
  /** The warning of the unconfirmed change's Dismiss (default: the general one). */
  dismissBody?: string;
  /** Edit, the footer's primary (KeyFooter); absent: this key is never edited here, a share or one of the agent's own. */
  onEdit?: () => void;
  onDelete: () => void;
  /** The keys this one is linked to by who made whom, from the list read. */
  lineage?: Lineage;
  /** Open another key's details. */
  onOpen?: (k: Key) => void;
}

export function KeyInspector({
  k,
  cat,
  realms,
  editable,
  copyOk = true,
  busy,
  unconfirmed,
  checking = false,
  elsewhere,
  said,
  onCheck,
  onDismiss,
  dismissKey,
  onCopy,
  dismissBody,
  onDelete,
  lineage,
  onOpen,
}: KeyInspectorProps) {
  const t = useStrings(strings);
  const unknownRef = useRef<HTMLDivElement>(null);
  const checkRef = useRef<HTMLButtonElement>(null);
  const pressed = useRef<{ pane: Element | null; btn: Element | null } | null>(null);
  const [answer, setAnswer] = useState<{ proved: boolean } | null>(null);
  const was = useRef({ id: k.id, unknown: unconfirmed });
  useEffect(() => {
    if (unconfirmed && was.current.id === k.id && !was.current.unknown) unknownRef.current?.scrollIntoView?.({ block: "nearest" });
    was.current = { id: k.id, unknown: unconfirmed };
  }, [k.id, unconfirmed]);
  useLayoutEffect(() => {
    const from = pressed.current;
    if (unconfirmed || !from) return;
    pressed.current = null;
    landCheckFocus(from, true);
  }, [unconfirmed]);
  useEffect(() => {
    const from = pressed.current;
    if (!answer || !from) return;
    pressed.current = null;
    landCheckFocus(from, answer.proved);
  }, [answer]);
  useLayoutEffect(
    () => () => {
      if (pressed.current) landCheckFocus(pressed.current, true);
    },
    [],
  );

  const held = cat && k.perms ? cat.rights.filter((p) => leafOf(k.perms, p)) : null;
  // A Full key lists only what it holds beyond Full (mail.send, which no template grants); any other key, all it holds.
  const listed = k.access?.full ? (cat && held && k.access.beyond ? held.filter((r) => !fullRights(cat).includes(r)) : []) : held;
  const shown = useShellRealm().selected;
  const facts: Fact[] = [
    ...(k.managed === "boot" || k.managed === "realm"
      ? [{ label: t("insp.agent"), value: t(k.managed === "boot" ? "insp.boot" : "insp.realmKey") }]
      : []),
    { label: t("insp.access"), value: accessText(t, k) },
    {
      label: t("insp.ends"),
      // The UTC day the key stops, and the local time under it: in view for every pointer, key and reader, not on hover.
      value: k.endsAt ? (
        <CellLines>
          {t("endsUtc", { date: dayUtc(k.endsAt) })}
          <RowNote>{t("endsLocal", { when: localTime(k.endsAt) })}</RowNote>
        </CellLines>
      ) : t("never"),
    },
    // Only with a time: a key read without one can be in daily use, so an empty value is never "not used".
    ...(k.lastUsedAt
      ? [{
          label: t("insp.lastUsed"),
          value: (
            <When
              at={k.lastUsedAt}
              text={k.lastUsedIp ? t("insp.lastUsedFrom", { date: dayUtc(k.lastUsedAt), ip: k.lastUsedIp }) : dayUtc(k.lastUsedAt)}
            />
          ),
        }]
      : []),
    ...(k.createdAt ? [{ label: t("insp.created"), value: <When at={k.createdAt} text={dayUtc(k.createdAt)} /> }] : []),
    {
      label: t("insp.prefix"),
      value: t("prefixShort", { prefix: k.prefix }),
      mono: true,
    },
    {
      label: t("insp.works"),
      value: k.allRealms ? (
        t("allRealms")
      ) : (
        <span className={s.realmChips}>
          {k.realms.map((r) => {
            const label = realmName(realms, r);
            const color = realmColorOf(realms, r);
            return (
              <Row key={r} gap={1} align="center">
                <RealmChip realm={{ name: label, ...(color ? { color } : {}) }} />
                <CopyButton variant="icon" size="sm" text={r} label={t("insp.copyRealmId", { realm: label })} />
              </Row>
            );
          })}
        </span>
      ),
    },
    ...(shown === "all"
      ? []
      : [
          {
            label: t("insp.where"),
            value:
              k.allRealms || k.realms.includes(shown) ? (
                <span className={s.whereLinks}>
                  <PageLinkTo page="computers" href={computers.list}>
                    {t("insp.whereComputers")}
                  </PageLinkTo>
                  <PageLinkTo page="programs" href={programs.list}>
                    {t("insp.wherePrograms")}
                  </PageLinkTo>
                  <Link variant="nav" href={keys.shared}>
                    {t("insp.whereShares")}
                  </Link>
                </span>
              ) : (
                t("insp.whereSwitch")
              ),
          },
        ]),
    {
      label: t("insp.ips"),
      value: k.ips.length ? k.ips.join(", ") : t("insp.ipsAny"),
      mono: k.ips.length > 0,
    },
  ];

  const keyLink = (x: Key) =>
    onOpen ? (
      <TextButton key={x.id} onPress={() => onOpen(x)}>
        {x.name || t("unnamed")}
      </TextButton>
    ) : (
      x.name || t("unnamed")
    );
  if (lineage?.parent) facts.push({ label: t("insp.madeBy"), value: keyLink(lineage.parent) });
  else if (lineage?.parentHidden) facts.push({ label: t("insp.madeBy"), value: t("insp.madeByHidden") });
  if (lineage && lineage.children.length > 0)
    facts.push({
      label: t("insp.made", { count: lineage.children.length }),
      value: onOpen ? (
        <span className={s.realmChips}>{lineage.children.map(keyLink)}</span>
      ) : (
        lineage.children.map((x) => x.name || t("unnamed")).join(" · ")
      ),
    });
  // Events is named here only when Rights, below, does not list it: a Full key, or rights that did not load.
  const eventsHere = k.events && !listed?.includes("resources.events");
  const flags = [k.delegates && t("insp.canMake"), k.vault && t("insp.vault"), eventsHere && rightName(t, "resources.events")].filter(Boolean) as string[];
  if (flags.length) facts.push({ label: t("insp.flags"), value: flags.join(" · ") });

  const offWhy = !editable ? t("band.readonly") : onCopy && !copyOk ? t("copy.notHere") : undefined;
  const name = k.name || t("unnamed");
  const heldWhy = !editable
    ? t("band.readonly")
    : unconfirmed
      ? elsewhere
        ? t("op.heldElsewhereOf", { name })
        : t("act.why.unknown", { name })
      : busy
        ? t("act.why.busy", { name })
        : undefined;

  const runCheck = () => {
    if (!onCheck) return;
    const btn = checkRef.current;
    pressed.current = { pane: typeof btn?.closest === "function" ? btn.closest("section") : null, btn: btn ?? null };
    void onCheck().then((proved) => setAnswer({ proved })).catch(() => undefined);
  };
  const rightsGroups = listed && listed.length > 0 && cat ? heldGroups(cat.rights, listed) : [];

  return (
    <div>
      <DetailHeader
        title={
          <>
            {keyMark(k.id, name)} {name}
          </>
        }
        status={
          <StatusPill tone={unconfirmed ? "warn" : STATE_TONE[k.state]} dot>
            {unconfirmed ? t("state.unknown") : t(`state.${k.state}`)}
          </StatusPill>
        }
        menu={[
          ...(onCopy
            ? [
                {
                  id: "copy",
                  label: t("act.copy"),
                  isDisabled: !editable || busy || !copyOk,
                  disabledReason: heldWhy ?? (!copyOk ? t("copy.notHere") : undefined),
                  onAction: onCopy,
                } as MenuEntry,
                "-" as MenuEntry,
              ]
            : []),
          { id: "delete", label: t("act.deleteKey"), tone: "danger", isDisabled: !editable || busy, disabledReason: heldWhy, onAction: onDelete } as MenuEntry,
        ]}
        menuLabel={t("insp.more", { name })}
      />
      <div className={s.insp} data-parts="">
        {(k.state !== "active" || offWhy) && (
          <Verdict framed={false} label={t("insp.verdict")} {...(offWhy ? { next: offWhy } : {})}>
            {unconfirmed ? t("insp.now.unknown") : t(`insp.now.${k.state}`)}
          </Verdict>
        )}
        {unconfirmed && elsewhere && <ElsewhereNote away={elsewhere} />}
        {unconfirmed && !elsewhere && (
          <div ref={unknownRef} className={s.unknownAnchor} tabIndex={-1} data-key-banner="">
            <OutcomeBanner
              kind="pending"
              title={t("insp.unknownTitle")}
              body={said ?? outcomeText(t, { outcome: "pending" }, name, false)}
              actions={
                onCheck || onDismiss ? (
                  <Row gap={2} align="center" wrap>
                    {onCheck && (
                      <Button key="check" ref={checkRef} size="sm" variant="primary" busy={checking} onPress={runCheck}>
                        {t("action.checkAgain")}
                      </Button>
                    )}
                    {onDismiss && (
                      <DismissButton
                        key={dismissKey ?? ""}
                        variant="ghost"
                        size="sm"
                        isDisabled={checking}
                        onDismiss={onDismiss}
                        {...(dismissBody ? { body: dismissBody } : {})}
                      />
                    )}
                  </Row>
                ) : undefined
              }
            />
          </div>
        )}
        {/* On the web the pane's title, the key's name, already names these lines: the first part takes no title of its own. */}
        {hostEnv().browserPage === true ? (
          <Facts items={facts} columns={1} layout="spec" label={t("insp.details")} />
        ) : (
          <SubSection title={t("insp.details")}>
            <Facts items={facts} columns={1} layout="spec" label={t("insp.details")} />
          </SubSection>
        )}
        <SubSection
          state={{ kind: "ready" }}
          title={t("insp.rights")}
          description={
            k.access?.full
              ? k.access.beyond
                ? t("access.fullPlus", { count: k.access.beyond })
                : t("access.full")
              : held === null
                ? t("insp.rightsUnknown")
                : held.length === 0
                  ? t("insp.noRights")
                  : undefined
          }
        >
          {rightsGroups.length > 0 && (
            <Stack gap={2}>
              {rightsGroups.map((g) => {
                const areaLabel = groupName(t, g.key);
                const countLabel = g.paths.length === g.of ? t("insp.markFull") : t("insp.groupOf", { n: g.paths.length, of: g.of });
                return (
                  <Disclosure key={g.key} title={areaLabel} description={countLabel} defaultExpanded={rightsGroups.length <= 3}>
                    <HeldRights paths={g.paths} />
                  </Disclosure>
                );
              })}
            </Stack>
          )}
        </SubSection>
      </div>
    </div>
  );
}

export type KeyFooterProps = Pick<KeyInspectorProps, "k" | "editable" | "busy" | "unconfirmed" | "checking" | "elsewhere" | "onCheck" | "onToggle" | "onEdit">;

/** Whether KeyFooter has anything to draw: hidden while a change is unconfirmed (its band holds Check again and Stop tracking). */
export const keyFooterShown = ({ unconfirmed, onToggle, onEdit }: Pick<KeyFooterProps, "unconfirmed" | "elsewhere" | "onCheck" | "onToggle" | "onEdit">): boolean =>
  !unconfirmed && (!!onToggle || !!onEdit);

/** The key's actions in the pane's sticky footer: Pause or Resume, then Edit key as primary. */
export function KeyFooter({ k, editable, busy, unconfirmed, elsewhere, onCheck, onToggle, onEdit }: KeyFooterProps) {
  const t = useStrings(strings);
  if (!keyFooterShown({ unconfirmed, elsewhere, onCheck, onToggle, onEdit })) return null;
  // Off, each button says why, in the words the pane's menu uses.
  const why = !editable ? t("band.readonly") : busy ? t("act.why.busy", { name: k.name || t("unnamed") }) : undefined;
  const toggle = onToggle ? (
    <Button key="toggle" isDisabled={!editable || busy || k.state === "expired"} disabledReason={why ?? (k.state === "expired" ? t("insp.now.expired") : undefined)} onPress={onToggle}>
      {k.enabled ? t("act.pause") : t("act.resume")}
    </Button>
  ) : undefined;
  return (
    <DetailFooter start={toggle}>
      {onEdit ? (
        <Button key="edit" variant="primary" isDisabled={!editable || busy} disabledReason={why} onPress={onEdit}>
          {t("act.editKey")}
        </Button>
      ) : null}
    </DetailFooter>
  );
}
