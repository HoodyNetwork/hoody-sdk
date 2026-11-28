// New key's and Copy key's shared result phases: the key shown once, the unknown outcome being
// checked, and the key made without its secret. One implementation for both drawers; each keeps its own form phase.
import { Button, DrawerCancel, type DrawerProps, Outcome, type useStrings } from "@kit";
import type { ReactNode } from "react";
import type strings from "../strings.en.json";
import type { Realm } from "../types";
import { DismissButton } from "./Dismiss";
import { ElsewhereNote } from "./Elsewhere";
import { NoSecretPanel, PendingPanel, ShownPanel } from "./MintPanels";
import type { MintFlow } from "./mint-flow";
import { deleteMadeText, outcomeText, worksText } from "./words";

type T = ReturnType<typeof useStrings<typeof strings>>;
export type MintFoot = Pick<DrawerProps, "primary" | "secondary" | "outcome" | "reason" | "cancel" | "dirty" | "busy">;

/** The flow's banner, if any: a made key without its secret names that key; else the outcome names `name` (the key the
 *  form would make). */
export function mintBanner(t: T, flow: MintFlow, name: string): ReactNode | undefined {
  const b = flow.banner;
  if (!b) return undefined;
  const phase = flow.phase;
  return (
    <Outcome
      wrap
      outcome={b.kind === "not_sent" || b.kind === "pending" ? b.kind : "failed"}
      detail={
        b.said ??
        (phase.kind === "nosecret"
          ? deleteMadeText(t, { outcome: b.kind, code: b.code }, phase.key.name || t("unnamed"))
          : outcomeText(t, { outcome: b.kind, code: b.code }, name, true))
      }
    />
  );
}

/** The drawer's title, body and footer for a result phase; null while the form is the body (sending included). */
export function mintPhaseView(
  t: T,
  flow: MintFlow,
  realms: readonly Realm[] | undefined,
  banner: ReactNode | undefined,
): { title?: string; body: ReactNode; foot: MintFoot } | null {
  const phase = flow.phase;
  if (phase.kind === "shown") {
    const k = phase.key;
    return {
      title: t("sh.title", { name: k.name || t("unnamed") }),
      body: <ShownPanel held={phase.held} ctx={phase.ctx} where={worksText(t, k, realms)} ends={k.endsAt} />,
      // Done is the primary; it closes through the same guard as Esc (the key is shown once).
      foot: { primary: <DrawerCancel variant="secondary" label={t("sh.close")} />, cancel: false, dirty: true },
    };
  }
  if (phase.kind === "pending")
    return {
      body: (
        <PendingPanel
          candidates={phase.candidates}
          named={phase.named}
          failed={phase.failed}
          checked={phase.checked}
          settled={phase.settled === true}
        />
      ),
      foot: {
        // Settled: nothing is left to check, so Close is the primary.
        cancel: phase.settled ? false : t("pd.close"),
        // The person can always end it, warned that a key may have been made: whatever the reads show (a
        // namesake listed, a read that failed), Check again may not prove it.
        // A read proved it here (settled): nothing is left to check or dismiss.
        secondary:
          !phase.reading && !phase.settled ? (
            <DismissButton key={phase.hold ?? ""} onDismiss={() => flow.dismiss(phase)} body={t("dismiss.bodyMint")} variant="secondary" size="md" />
          ) : undefined,
        primary: phase.settled ? (
          <DrawerCancel variant="primary" label={t("pd.close")} />
        ) : (
          <Button variant="primary" icon="reload" busy={phase.reading} onPress={() => void flow.check()}>
            {t("action.checkAgain")}
          </Button>
        ),
      },
    };
  if (phase.kind === "nosecret")
    return {
      body: (
        <>
          <NoSecretPanel />
          {phase.away && <ElsewhereNote away={phase.away} />}
        </>
      ),
      foot: {
        busy: phase.reading,
        cancel: t("pd.close"),
        outcome: banner,
        // A delete that may have gone through: Check again, or the person's warned Dismiss (another page's: neither).
        secondary:
          phase.unsure && !phase.away && !phase.reading ? (
            <DismissButton key={phase.hold ?? ""} onDismiss={() => flow.dismissMade(phase)} variant="secondary" size="md" />
          ) : undefined,
        primary: phase.away ? undefined : phase.unsure ? (
          <Button variant="primary" icon="reload" busy={phase.reading} onPress={() => void flow.checkMade()}>
            {t("action.checkAgain")}
          </Button>
        ) : (
          <Button tone="danger" busy={phase.reading} onPress={() => void flow.deleteMade()}>
            {t("ns.action")}
          </Button>
        ),
      },
    };
  return null;
}
