// Step 2 of Share a realm, as the web shows it: one sentence who gets what until when, then what they can and can't do
// side by side, then what to know before the press. The terminal lists the same facts in ShareDrawer.
import { RowNote, SignText, SubSection, useStrings, type RowSign } from "@kit";
import type { ReactNode } from "react";
import { cantList, tagsOf, type ShareTag } from "../share-logic";
import strings from "../strings.en.json";
import s from "./keys.module.css";

export interface ShareReviewProps {
  /** Who it is for, where, how much and until when, in one sentence. */
  lead: string;
  /** The end once more: this browser's zone and the UTC time the server stores, in view without hover. */
  end?: string | undefined;
  /** The computers it reaches, and from where it works. */
  reach: readonly string[];
  /** Exactly the rights Create sends. */
  held: readonly string[];
  /** The kinds of consequence among them, in the page's order. */
  tags: readonly ShareTag[];
  /** It takes the place of an older share, which keeps its own rights. */
  isNew: boolean;
}

const GRAVE: readonly ShareTag[] = ["undo", "secrets"];
const signOf = (grave: boolean): RowSign => (grave ? { icon: "warn", tone: "dangerQuiet" } : { icon: "info", tone: "muted" });

function Lines({ children }: { children: ReactNode }) {
  return <ul className={s.shareLines}>{children}</ul>;
}

export function ShareReview({ lead, end, reach, held, tags, isNew }: ShareReviewProps) {
  const t = useStrings(strings);
  return (
    <div className={s.shareStep}>
      <div className={s.shareLead}>
        <p>{lead}</p>
        {end && <RowNote>{end}</RowNote>}
        {reach.map((line) => <RowNote key={line}>{line}</RowNote>)}
      </div>
      <div className={s.shareSides} data-beside="">
        <SubSection title={t("share.rvCan")} state={{ kind: "ready" }}>
          <Lines>
            {held.map((r) => {
              // A right that can cost something carries the warning sign in place of the tick; what it means is said once, below.
              const own = tagsOf(r).filter((tag) => tag !== "account");
              const label = own.map((tag) => t(`share.tag.${tag}`)).join(" · ");
              return (
                <li key={r}>
                  <SignText sign={own.length > 0 ? { ...signOf(own.some((tag) => GRAVE.includes(tag))), label } : { icon: "check", tone: "ok" }}>
                    <bdi>{t(`share.r.${r}` as "share.r.computers.read")}</bdi>
                  </SignText>
                </li>
              );
            })}
          </Lines>
        </SubSection>
        <SubSection title={t(isNew ? "share.rvCantNew" : "share.rvCant")} state={{ kind: "ready" }}>
          <Lines>
            {cantList(held)
              .filter((c) => c !== "keyEnds")
              .map((c) => (
                <li key={c}>
                  <SignText sign={{ icon: "x", tone: "muted" }}>{t(c === "never" ? "share.cant.neverLine" : (`share.cant.${c}` as "share.cant.act"))}</SignText>
                </li>
              ))}
          </Lines>
        </SubSection>
      </div>
      <SubSection title={t("share.warnTitle")} state={{ kind: "ready" }}>
        <Lines>
          {tags.map((tag) => (
            <li key={tag}>
              <SignText sign={signOf(GRAVE.includes(tag))}>{t(`share.warn.${tag}` as "share.warn.money")}</SignText>
            </li>
          ))}
          <li>
            <SignText sign={signOf(false)}>{t("share.notePrograms")}</SignText>
          </li>
          <li>
            <SignText sign={signOf(false)}>{t("share.cant.keyEnds")}</SignText>
          </li>
        </Lines>
      </SubSection>
    </div>
  );
}
