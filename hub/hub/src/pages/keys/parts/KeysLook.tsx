// The keys page as the web draws it: one lead with the three views, then the tab's areas. Every tab hands it the chrome
// of Frame.tsx (title, the tab's action, the views, the held changes). The terminal keeps the kit layouts.
import { Button, When, useStrings } from "@kit";
import { Area, LookPage, PageLead, Rows, StateWord, ThingRow } from "@kit/look";
import { WayBackContext } from "@kit/look/places";
import { useContentNarrow } from "@kit/media";
import type { ReactNode } from "react";
import { useRealms } from "../data";
import { shownState } from "../logic";
import { PREFIX } from "../share-logic";
import strings from "../strings.en.json";
import type { Key, KeyRow } from "../types";
import { hasBanner, KeysBanner, type Chrome } from "./Frame";
import { webName } from "./webName";
import m from "./KeysLook.module.css";

export interface KeysLookProps {
  chrome: Chrome;
  why: string;
  /** The name of the key that is open: on a phone it has the screen to itself, under its own name with the way back. */
  opened?: string | undefined;
  /** Back to the list: the arrow before that name. */
  onBack?: () => void;
  children: ReactNode;
}

export function KeysLook({ chrome, why, opened, onBack, children }: KeysLookProps) {
  const t = useStrings(strings);
  const [narrowRef, narrow] = useContentNarrow(760);
  const { primary, primaryQuiet, actions } = chrome.header;
  return (
    <LookPage>
      <span ref={narrowRef} hidden />
      {opened !== undefined && narrow ? (
        <WayBackContext value={onBack ? { name: t("tab.keys"), back: onBack } : null}>
          <PageLead title={opened} sign="key" />
        </WayBackContext>
      ) : (
        <PageLead
          title={narrow || chrome.views.value === "keys" ? t("title") : t(`tab.${chrome.views.value}`)}
          why={why}
          sign="key"
          short={primary ? t(chrome.views.value === "shared" ? "short.share" : "short.key") : undefined}
          action={
            primary && (
              <Button
                variant={primaryQuiet ? "secondary" : "primary"}
                {...(primary.icon ? { icon: primary.icon } : {})}
                isDisabled={primary.isDisabled}
                onPress={primary.onPress}
              >
                {primary.label}
              </Button>
            )
          }
          more={actions}
          // At every width: the left menu has one row for the page.
          tabs={chrome.tabs}
        />
      )}
      {hasBanner(chrome.held) && <KeysBanner held={chrome.held} />}
      {children}
    </LookPage>
  );
}

/** The key list, and beside it the key that is open. */
export function KeysSplit({ title, scope, list, detail, onClose }: { title: string; scope?: ReactNode; list: ReactNode; detail: ReactNode; onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <div className={m.split} data-open={detail ? "" : undefined}>
      <div className={m.list}>
        <Area flush={!detail} sign="key" title={title} action={scope}>
          <div className={detail ? undefined : m.table}>{list}</div>
        </Area>
      </div>
      {detail && (
        // Esc leads back to the list, as in every list with an opened thing.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the pane only listens for Esc
        <section className={m.detail} aria-label={t("insp.pane")} onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); }}>
          {detail}
        </section>
      )}
    </div>
  );
}

/** A key's drawing, the same in the list and at the head of the opened key: the agent's own, a shared one, any other. */
export const keySign = (k: Key) => (k.managed ? "bot" : k.name.startsWith(PREFIX) ? "account" : "key");

/** What an opened key that does not simply work says first: one plain sentence and what follows from it. */
export function KeySays({ label, next, children }: { label: string; next?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={m.says}>
      <p>{children}</p>
      {next && <div className={m.saysNext}>{next}</div>}
    </div>
  );
}

export interface KeyRailProps {
  rows: readonly KeyRow[];
  openId?: string;
  onOpen: (k: Key) => void;
  /** A change of this key on its way or not confirmed: it stands instead of the last use. */
  changeOf: (k: Key) => ReactNode;
}

/** The keys by name and last use, beside the one that is open. */
export function KeyRail({ rows, openId, onOpen, changeOf }: KeyRailProps) {
  const t = useStrings(strings);
  const realms = useRealms();
  return (
    <Rows label={t("tab.keys")}>
      {rows.map(({ key: k }) => {
        const state = shownState(k);
        return (
          <ThingRow
            key={k.id}
            sign={keySign(k)}
            name={webName(t, k, realms)}
            selected={k.id === openId}
            onPress={() => onOpen(k)}
            line={
              changeOf(k) ?? (state !== "active" ? (
                <StateWord tone={state === "paused" ? "off" : "bad"} label={t(`state.${state}`)} />
              ) : k.lastUsedAt ? (
                <When at={k.lastUsedAt} />
              ) : (
                t("rail.none")
              ))
            }
          />
        );
      })}
    </Rows>
  );
}
