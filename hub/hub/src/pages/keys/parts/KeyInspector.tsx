// The inspector of one key: state, rights grouped (read-only), allowed IPs, realms, when it was made.
// It never shows a secret: the server returns a key's secret only when it is made.
// One inspector pattern (as the bare-metal one): a header with no button rows (title, status, the ⋯ with Copy and
// Delete), a summary strip, flat groups of facts, and the actions in KeyFooter (the pane's sticky footer).
import { STATE_TONE } from './KeyInspector.pure';
export { STATE_TONE } from './KeyInspector.pure';
export type { Lineage } from './KeyInspector.pure';
import type { Lineage } from './KeyInspector.pure';
import { Button, DetailFooter, DetailHeader, Facts, IdChip, Link, OutcomeBanner, PageLinkTo, Section, StatStrip, StatusPill, SubSection, Tag, TextButton, useStrings, Verdict, type Fact, type MenuEntry, type Stat } from '@kit';
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRealms as useShellRealm } from "@core";
import { links as computers } from "../../computers/links";
import { links as programs } from "../../programs/links";
import { heldGroups, leafOf, rightKind } from "../logic";
import { links as keys } from "../links";
import strings from "../strings.en.json";
import type { Catalogue, Key, Realm } from "../types";
import {
  outcomeText,
  accessText,
  dayUtc,
  groupName,
  realmName,
  rightName,
} from "./words";
import { DismissButton } from "./Dismiss";
import type { Elsewhere } from "../data";
import { ElsewhereNote } from "./Elsewhere";
import s from "./keys.module.css";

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
  onDismiss,
  dismissKey,
  onCopy,
  dismissBody,
  onDelete,
  lineage,
  onOpen,
}: KeyInspectorProps) {
  const t = useStrings(strings);
  // The banner sits near the top: when this key's change turns unconfirmed while it is open (a press in the footer or
  // the ⋯ far from it), bring the banner into view, or the person who just pressed sees nothing happen.
  // Only a change of the key on screen counts: opening a key that already was unconfirmed scrolls nothing.
  const unknownRef = useRef<HTMLDivElement>(null);
  const was = useRef({ id: k.id, unknown: unconfirmed });
  useEffect(() => {
    if (unconfirmed && was.current.id === k.id && !was.current.unknown) unknownRef.current?.scrollIntoView?.({ block: "nearest" });
    was.current = { id: k.id, unknown: unconfirmed };
  }, [k.id, unconfirmed]);
  const held =
    cat && k.perms ? cat.rights.filter((p) => leafOf(k.perms, p)) : null;
  const shown = useShellRealm().selected;
  const facts: Fact[] = [
    // A key the agent keeps: what it is for, as a fact rather than a notice.
    ...(k.managed === "boot" || k.managed === "realm"
      ? [{ label: t("insp.agent"), value: t(k.managed === "boot" ? "insp.boot" : "insp.realmKey") }]
      : []),
    {
      label: t("insp.prefix"),
      value: (
        <code className={s.mono}>{t("prefixShort", { prefix: k.prefix })}</code>
      ),
    },
    {
      label: t("insp.works"),
      value: k.allRealms ? (
        t("allRealms")
      ) : (
        <span className={s.realmChips}>
          {k.realms.map((r) => (
            <IdChip key={r} id={r} label={realmName(realms, r)} />
          ))}
        </span>
      ),
    },
    // Where the key's work is: the pages of the realm shown now, when the key works in it. Pages never switch the
    // realm, so another realm's computers are reached through the shell's realm picker. With all realms shown
    // there is no one realm to name: the row is left out. A page this Hub hides gets no link.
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
      value: k.ips.length ? (
        <span className={s.mono}>{k.ips.join(", ")}</span>
      ) : (
        t("insp.ipsAny")
      ),
    },
  ];
  // The four facts a person looks for first, in the summary strip above the rest.
  const stats: Stat[] = [
    { label: t("insp.access"), value: accessText(t, k) },
    { label: t("insp.ends"), value: k.endsAt ? t("endsUtc", { date: dayUtc(k.endsAt) }) : t("never") },
    {
      label: t("insp.lastUsed"),
      value: k.lastUsedAt
        ? k.lastUsedIp
          ? t("insp.lastUsedFrom", { date: dayUtc(k.lastUsedAt), ip: k.lastUsedIp })
          : dayUtc(k.lastUsedAt)
        : t("insp.neverUsed"),
    },
    ...(k.createdAt ? [{ label: t("insp.created"), value: dayUtc(k.createdAt) }] : []),
  ];
  const keyLink = (x: Key) =>
    onOpen ? (
      <TextButton key={x.id} onPress={() => onOpen(x)}>
        {x.name || t("unnamed")}
      </TextButton>
    ) : (
      x.name || t("unnamed")
    );
  if (lineage?.parent)
    facts.push({ label: t("insp.madeBy"), value: keyLink(lineage.parent) });
  else if (lineage?.parentHidden)
    facts.push({ label: t("insp.madeBy"), value: t("insp.madeByHidden") });
  if (lineage && lineage.children.length > 0)
    facts.push({
      label: t("insp.made", { count: lineage.children.length }),
      value: (
        // Without onOpen the names are plain text, one list (as the flags below): bare text items would run together in the chip row.
        onOpen ? (
          <span className={s.realmChips}>{lineage.children.map(keyLink)}</span>
        ) : (
          lineage.children.map((x) => x.name || t("unnamed")).join(" · ")
        )
      ),
    });
  const flags = [
    k.delegates && t("insp.canMake"),
    k.vault && t("insp.vault"),
    k.events && t("insp.events"),
  ].filter(Boolean) as string[];
  if (flags.length)
    facts.push({ label: t("insp.flags"), value: flags.join(" · ") });

  // Why this key's actions are off here, if they are: the one line under the verdict.
  const offWhy = !editable ? t("band.readonly") : onCopy && !copyOk ? t("copy.notHere") : undefined;
  // Every off item in ⋯ says why (the kit's menu rule), in the row menu's words: read-only here, a change another
  // page holds, a change that may have gone through, a change still going; for Copy, a key not copyable here.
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

  return (
    <div>
      <DetailHeader
        title={k.name || t("unnamed")}
        status={
          <StatusPill tone={unconfirmed ? "neutral" : STATE_TONE[k.state]} dot>
            {unconfirmed ? t("state.unknown") : t(`state.${k.state}`)}
          </StatusPill>
        }
        // A change not confirmed yet is the lasting state the header names; the pill says it too.
        {...(unconfirmed ? { meta: t("insp.waiting") } : {})}
        // Everything that is not the footer's: Copy with a new secret, then Delete (irreversible, it asks first).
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
        menuLabel={t("insp.more", { name: k.name || t("unnamed") })}
      />
      <div className={s.insp}>
        {/* The verdict only where it says more than the pill: a key that is not active, or actions that are off here. */}
        {(k.state !== "active" || offWhy) && (
          <Verdict label={t("insp.verdict")} {...(offWhy ? { next: offWhy } : {})}>
            {unconfirmed ? t("insp.now.unknown") : t(`insp.now.${k.state}`)}
          </Verdict>
        )}
        {unconfirmed && elsewhere && <ElsewhereNote away={elsewhere} />}
        {unconfirmed && !elsewhere && (
          // tabIndex -1: a footer Check again that proves nothing brings focus here (KeyFooter), so its words are seen and read.
          <div ref={unknownRef} className={s.unknownAnchor} tabIndex={-1} data-key-banner="">
            {/* Check again is the footer's one primary (KeyFooter); the banner keeps the warned Stop tracking. */}
            <OutcomeBanner
              kind="pending"
              title={t("insp.unknownTitle")}
              body={said ?? outcomeText(t, { outcome: "pending" }, k.name || t("unnamed"), false)}
              {...(onDismiss
                ? {
                    actions: (
                      <DismissButton
                        key={dismissKey ?? ""}
                        isDisabled={checking}
                        onDismiss={onDismiss}
                        {...(dismissBody ? { body: dismissBody } : {})}
                      />
                    ),
                  }
                : {})}
            />
          </div>
        )}
        <StatStrip items={stats} label={t("insp.summary")} narrow={stats.length % 2 === 0 ? "pairs" : "rows"} appearance="quiet-ledger" />
        <SubSection title={t("insp.details")} headingStyle="eyebrow">
          <Facts items={facts} columns={1} layout="spec" label={t("insp.details")} />
        </SubSection>
        <Section
          title={t("insp.rights")}
          description={
            k.access?.full
              ? t("access.full")
              : held === null
                ? t("insp.rightsUnknown")
                : held.length === 0
                  ? t("insp.noRights")
                  : undefined
          }
        >
          {k.access?.full || held === null || held.length === 0 ? null : (
            // By area, as "Choose rights" groups them: the plain name first, the API's id under it, and a mark
            // per right (Read or Write); an area the key holds whole says Full.
            <div className={s.heldGroups}>
              {(cat ? heldGroups(cat.rights, held) : []).map((g) => {
                const name = groupName(t, g.key);
                return (
                  <section key={g.key} aria-label={name}>
                    <div className={s.heldHead}>
                      <h4 className={s.heldTitle}>{name}</h4>
                      {g.paths.length === g.of ? (
                        <Tag tone="ok">{t("insp.markFull")}</Tag>
                      ) : (
                        <Tag>{t("insp.groupOf", { n: g.paths.length, of: g.of })}</Tag>
                      )}
                    </div>
                    <ul className={s.heldList}>
                      {g.paths.map((p) => {
                        const plain = rightName(t, p);
                        return (
                          <li key={p}>
                            <span className={s.heldName}>
                              {plain}
                              {plain !== p && (
                                <span className={s.heldId}>{p}</span>
                              )}
                            </span>
                            <Tag>
                              {rightKind(p) === "read"
                                ? t("insp.markRead")
                                : t("insp.markWrite")}
                            </Tag>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

export type KeyFooterProps = Pick<KeyInspectorProps, "k" | "editable" | "busy" | "unconfirmed" | "checking" | "elsewhere" | "onCheck" | "onToggle" | "onEdit">;

/** Whether KeyFooter has anything to draw: the page passes no footer otherwise (an empty sticky bar says nothing). */
export const keyFooterShown = ({ unconfirmed, elsewhere, onCheck, onToggle, onEdit }: Pick<KeyFooterProps, "unconfirmed" | "elsewhere" | "onCheck" | "onToggle" | "onEdit">): boolean =>
  unconfirmed ? !elsewhere && !!onCheck : !!onToggle || !!onEdit;

/** Where focus goes once a footer Check again answers, if it is still where the press left it (on the button, or
 *  dropped to the page when the button went): a proved change to the pane's title (the footer now holds other
 *  buttons, so focus never carries onto one of them), a change still held to its banner, scrolled into view, whose
 *  words say what the read found. Focus the person moved elsewhere meanwhile stays where it is. */
function landCheckFocus(from: { pane: Element | null; btn: Element | null }, proved: boolean) {
  // The pane's own document, never the global: the terminal has no DOM (no pane was found there) and traps the global.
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

/** The key's actions, in the pane's sticky footer: Pause or Resume, then Edit key as the one primary. While the last
 *  change is not confirmed, Check again (it only reads) is the one action, in Edit key's place, with Pause or Resume
 *  shown off in its own; a change that is another page's has none. Each button keeps its own key: Check again is never
 *  the same element as a button that replaces it. The page keys the footer by the open key, so a check pressed for one
 *  key never moves focus once another key is open. */
export function KeyFooter({ k, editable, busy, unconfirmed, checking = false, elsewhere, onCheck, onToggle, onEdit }: KeyFooterProps) {
  const t = useStrings(strings);
  const checkRef = useRef<HTMLButtonElement>(null);
  // The press of Check again waiting for its answer: the detail pane it was in (the footer's section) and the button.
  const pressed = useRef<{ pane: Element | null; btn: Element | null } | null>(null);
  const [answer, setAnswer] = useState<{ proved: boolean } | null>(null);
  // Proved: in the same commit that takes Check again away (a layout effect), before anything else sends the focus
  // the button dropped elsewhere (a closed drawer's focus return falls back to the page's own title).
  useLayoutEffect(() => {
    const from = pressed.current;
    if (unconfirmed || !from) return;
    pressed.current = null;
    landCheckFocus(from, true);
  }, [unconfirmed]);
  // Not proved: Check again stays, with focus on it; the banner's new words take it.
  useEffect(() => {
    const from = pressed.current;
    if (!answer || !from) return;
    pressed.current = null;
    landCheckFocus(from, answer.proved);
  }, [answer]);
  // A proved change can leave nothing to draw here (a share with no Pause or Edit): the title still takes focus.
  useLayoutEffect(
    () => () => {
      if (pressed.current) landCheckFocus(pressed.current, true);
    },
    [],
  );
  if (!keyFooterShown({ unconfirmed, elsewhere, onCheck, onToggle, onEdit })) return null;
  // Pause or Resume sits in the footer's start slot in both shapes, off while the change is held: the same button with
  // the same box, so once the change is proved a second tap on the spot Check again had never lands on it. Check again
  // stands where Edit key will.
  const toggle = onToggle ? (
    unconfirmed ? (
      <Button key="toggle" isDisabled disabledReason={!editable ? t("band.readonly") : t("act.why.unknown", { name: k.name || t("unnamed") })}>
        {k.enabled ? t("act.pause") : t("act.resume")}
      </Button>
    ) : (
      <Button key="toggle" isDisabled={!editable || busy || k.state === "expired"} onPress={onToggle}>
        {k.enabled ? t("act.pause") : t("act.resume")}
      </Button>
    )
  ) : undefined;
  if (unconfirmed) {
    if (!onCheck) return null;
    const check = () => {
      const btn = checkRef.current;
      pressed.current = { pane: typeof btn?.closest === "function" ? btn.closest("section") : null, btn: btn ?? null };
      void onCheck().then((proved) => setAnswer({ proved }));
    };
    return (
      <DetailFooter start={toggle}>
        <Button key="check" ref={checkRef} variant="primary" busy={checking} onPress={check}>
          {t("action.checkAgain")}
        </Button>
      </DetailFooter>
    );
  }
  return (
    <DetailFooter start={toggle}>
      {onEdit ? (
        <Button key="edit" variant="primary" isDisabled={!editable || busy} onPress={onEdit}>
          {t("act.editKey")}
        </Button>
      ) : null}
    </DetailFooter>
  );
}
