// The inspector of one key: state, facts (access, end date and local time, last used,
// made, prefix, realms, allowed IPs, lineage), readable rights grouped by area, and actions.
// It never shows a secret: the server returns a key's secret only when it is made.
import { STATE_TONE } from './KeyInspector.pure';
export { STATE_TONE } from './KeyInspector.pure';
export type { Lineage } from './KeyInspector.pure';
import type { Lineage } from './KeyInspector.pure';
import { Area } from '@kit/look';
import { usePagesOf } from '@kit/pick';
import {
  ActionMenu,
  Button,
  IconButton,
  CellLines,
  CopyButton,
  DetailFooter,
  DetailHeader,
  Disclosure,
  Facts,
  Faq,
  PlanGrid,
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
  useMedia,
  useStrings,
  type Fact,
  type MenuEntry,
  type RealmColor,
} from '@kit';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { hostEnv, useRealms as useShellRealm } from "@core";
import { links as computers } from "../../computers/links";
import { links as programs } from "../../programs/links";
import { fullRights, heldGroups, leafOf, shownState } from "../logic";
import { links as keys } from "../links";
import { pageFaq } from "../faq";
import strings from "../strings.en.json";
import type { Catalogue, Key, Realm } from "../types";
import { shownName, storedName, webName } from "./webName";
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
import { keySign, KeySays } from "./KeysLook";
import { DismissButton } from "./Dismiss";
import type { Elsewhere } from "../data";
import { ElsewhereNote } from "./Elsewhere";
import { AccessRulesLink } from "./StillOpen";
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
    // On the web the pane is an area: its title takes the focus only when asked to.
    const title = from.pane.querySelector<HTMLElement>("[data-hub-title]") ?? from.pane.querySelector<HTMLElement>("h2");
    if (title && !title.hasAttribute("tabindex")) title.tabIndex = -1;
    title?.focus();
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
  actions?: ReactNode;
  /** Copy with a new secret, in More actions (absent: a share the Shared tab does not manage, which keeps Delete alone). */
  onCopy?: () => void;
  /** The warning of the unconfirmed change's Dismiss (default: the general one). */
  dismissBody?: string;
  onDelete: () => void;
  /** The keys this one is linked to by who made whom, from the list read. */
  lineage?: Lineage;
  /** Open another key's details. */
  onOpen?: (k: Key) => void;
  /** Back to the list (the web's own close, in the head). */
  onClose?: () => void;
  /** The page's title already is the key's name (a phone): the card doesn't say it again. */
  named?: boolean;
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
  actions,
  dismissBody,
  onDelete,
  lineage,
  onOpen,
  onClose,
  named = false,
}: KeyInspectorProps) {
  const t = useStrings(strings);
  const pages = usePagesOf();
  // A phone's head has the arrow back to the list.
  const phone = useMedia("(width < 768px)");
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
  const browser = hostEnv().browserPage === true;
  const summary: Fact[] = [
    // On the web the last use stands first: it tells whether the key can go.
    ...(browser
      ? [{
          label: t("insp.lastUsed"),
          value: k.lastUsedAt ? (
            <CellLines>
              <When at={k.lastUsedAt} />
              <RowNote>{k.lastUsedIp ? t("insp.lastUsedFrom", { date: dayUtc(k.lastUsedAt), ip: k.lastUsedIp }) : dayUtc(k.lastUsedAt)}</RowNote>
            </CellLines>
          ) : t("used.none"),
        }]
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
    {
      label: t("insp.works"),
      value: k.allRealms ? (
        t("allRealms")
      ) : (
        <span className={s.realmChips}>
          {k.realms.map((r) => {
            const label = realmName(realms, r);
            const color = realmColorOf(realms, r);
            const chip = <RealmChip realm={{ name: label, ...(color ? { color } : {}) }} />;
            const href = pages.realm({ id: r, name: label });
            return (
              <Row key={r} gap={1} align="center">
                {/* In the terminal a link is text and holds no box, so there it is the name alone. */}
                {href ? <Link variant="plain" href={href}>{browser ? chip : label}</Link> : chip}
                <CopyButton variant="icon" size="sm" text={r} label={t("insp.copyRealmId", { realm: label })} />
              </Row>
            );
          })}
        </span>
      ),
    },
    {
      label: t("insp.ips"),
      value: k.ips.length ? k.ips.join(", ") : t("insp.ipsAny"),
      mono: k.ips.length > 0,
    },
  ];
  const facts: Fact[] = [
    {
      label: t("insp.prefix"),
      value: browser && k.prefix ? (
        <Row gap={1} justify="end">
          {t("prefixShort", { prefix: k.prefix })}
          <CopyButton variant="icon" text={k.prefix} label={t("insp.copyPrefix")} />
        </Row>
      ) : t("prefixShort", { prefix: k.prefix }),
      mono: true,
    },
    ...(k.createdAt ? [{ label: t("insp.created"), value: <When at={k.createdAt} text={dayUtc(k.createdAt)} /> }] : []),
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
    ...(k.managed === "boot" || k.managed === "realm"
      ? [{ label: t("insp.agent"), value: t(k.managed === "boot" ? "insp.boot" : "insp.realmKey") }]
      : []),
    ...(browser && storedName(k) ? [{ label: t("insp.stored"), value: storedName(k) }] : []),
    // Only with a time: a key read without one can be in daily use, so an empty value is never "not used".
    ...(k.lastUsedAt && !browser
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
  ];

  const keyLink = (x: Key) =>
    onOpen ? (
      <TextButton key={x.id} onPress={() => onOpen(x)}>
        {shownName(t, x, realms)}
      </TextButton>
    ) : (
      shownName(t, x, realms)
    );
  if (lineage?.parent) facts.push({ label: t("insp.madeBy"), value: keyLink(lineage.parent) });
  else if (lineage?.parentHidden) facts.push({ label: t("insp.madeBy"), value: t("insp.madeByHidden") });
  if (lineage && lineage.children.length > 0)
    facts.push({
      label: t("insp.made", { count: lineage.children.length }),
      value: onOpen ? (
        <span className={s.realmChips}>{lineage.children.map(keyLink)}</span>
      ) : (
        lineage.children.map((x) => shownName(t, x, realms)).join(" · ")
      ),
    });
  // Events is named here only when Rights, below, does not list it: a Full key, or rights that did not load.
  const eventsHere = k.events && !listed?.includes("resources.events");
  const flags = [k.delegates && t("insp.canMake"), k.vault && t("insp.vault"), eventsHere && rightName(t, "resources.events")].filter(Boolean) as string[];
  if (flags.length) facts.push({ label: t("insp.flags"), value: flags.join(" · ") });

  const offWhy = !editable ? t("band.readonly") : onCopy && !copyOk ? t("copy.notHere") : undefined;
  // Paused or ended: what that does not close stands under it.
  const state = shownState(k);
  // Active itself, but a key it comes from stops it: why, what brings it back, and the way there.
  const off = state === "off" && !unconfirmed ? k.off : undefined;
  const offSaid = off && (off.why === "gone" ? t("insp.off.gone") : t(`insp.off.${off.why}`, { name: shownName(t, off.by, realms) }));
  const closed = k.state !== "active" && !unconfirmed;
  const name = shownName(t, k, realms);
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

  const groups = rightsGroups.map((g) => {
    const areaLabel = groupName(t, g.key);
    const countLabel = g.paths.length === g.of ? t("insp.markFull") : t("insp.groupOf", { n: g.paths.length, of: g.of });
    return (
      <Disclosure key={g.key} title={areaLabel} description={countLabel} defaultExpanded={browser || rightsGroups.length <= 3}>
        <HeldRights paths={g.paths} />
      </Disclosure>
    );
  });

  const status = (
    <StatusPill tone={unconfirmed ? "warn" : STATE_TONE[state]} dot>
      {unconfirmed ? t("state.unknown") : t(`state.${state}`)}
    </StatusPill>
  );
  const menu: MenuEntry[] = [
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
  ];
  // The terminal keeps the kit's plate; on the web its large words would be louder than the page's title.
  const Says = browser ? KeySays : Verdict;
  const plate = browser ? {} : { framed: false };
  const frame = (body: ReactNode) =>
    browser ? (
      <Area
        flush
        sign={keySign(k)}
        title={named ? t("insp.details") : webName(t, k, realms)}
        count={status}
        action={
          <>
            {actions}
            <ActionMenu items={menu} label={t("insp.more", { name })} about={{ name, sign: 'key' }} />
            {onClose && !(named && phone) && <IconButton icon="x" label={t("action.back")} onPress={onClose} />}
          </>
        }
      >
        {body}
      </Area>
    ) : (
      <div>
        <DetailHeader title={<>{keyMark(k.id, name)} {name}</>} status={status} actions={actions} menu={menu} menuLabel={t("insp.more", { name })} />
        {body}
      </div>
    );

  return frame(
      <div className={browser ? `${s.insp} ${s.plainParts}` : s.insp} data-parts="">
        {off ? (
          // What its buttons cannot do here stands at the buttons: this plate holds the one thing to know, and the way out.
          <Says {...plate} label={t("insp.verdict")} next={t(`insp.off.${off.why}Out`)}>
            {offSaid}
          </Says>
        ) : (k.state !== "active" || offWhy) && (
          <Says {...plate} label={t("insp.verdict")} {...(closed && lineage?.madeStop ? { next: t("insp.madeStop") } : offWhy ? { next: offWhy } : {})}>
            {unconfirmed ? t("insp.now.unknown") : t(`insp.now.${k.state}`)}
          </Says>
        )}
        {off && lineage?.toMaker && (
          <Row>
            <TextButton literal onPress={lineage.toMaker.onPress}>{lineage.toMaker.label}</TextButton>
          </Row>
        )}
        {closed && (
          <Says {...plate} label={t("insp.whereComputers")} next={<AccessRulesLink />}>
            {t("insp.stillOpen")}
          </Says>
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
        {browser ? (
          <Facts items={[...summary, ...facts]} columns={1} layout="spec" label={t("insp.details")} />
        ) : (
          <SubSection title={t("insp.details")}>
            <Facts items={[...summary, ...facts]} columns={1} layout="spec" label={t("insp.details")} />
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
          {groups.length > 0 && (browser ? (
            <PlanGrid columns={groups.length === 2 ? 2 : groups.length > 2 ? 3 : undefined}>{groups}</PlanGrid>
          ) : <Stack gap={2}>{groups}</Stack>)}
        </SubSection>
        {browser && <Faq faq={pageFaq(t)} titleLevel={3} />}
      </div>,
  );
}

interface KeyActionsProps extends Pick<KeyInspectorProps, "k" | "realms" | "editable" | "busy"> {
  footer: boolean;
  onToggle?: () => void;
  onEdit?: () => void;
}

/** The web header and terminal footer share the same actions and disabled reasons. */
export function KeyActions({ k, realms, editable, busy, onToggle, onEdit, footer }: KeyActionsProps) {
  const t = useStrings(strings);
  // Off, each button says why, in the words the pane's menu uses.
  const why = !editable ? t("band.readonly") : busy ? t("act.why.busy", { name: shownName(t, k, realms) }) : undefined;
  const toggle = onToggle ? (
    <Button key="toggle" isDisabled={!editable || busy || k.state === "expired"} disabledReason={why ?? (k.state === "expired" ? t("insp.now.expired") : undefined)} onPress={onToggle}>
      {k.enabled ? t("act.pause") : t("act.resume")}
    </Button>
  ) : undefined;
  const edit = onEdit ? (
    <Button key="edit" variant={footer ? "primary" : "secondary"} isDisabled={!editable || busy} disabledReason={why} onPress={onEdit}>
      {t("act.editKey")}
    </Button>
  ) : null;
  return footer ? <DetailFooter start={toggle}>{edit}</DetailFooter> : <Row wrap>{edit}{toggle}</Row>;
}
