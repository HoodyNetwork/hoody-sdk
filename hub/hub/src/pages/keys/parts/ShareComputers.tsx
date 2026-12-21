// Share a realm: the computers the share reaches, by name, before Create. A realm share reaches
// every computer in the realm when it is used, so the list always ends with the computers added later, and a list
// that could not be read still says plainly what the share reaches.
import { ComputerMark, Disclosure, FormSection, Icon, Row, RowNote, Spinner, StatusLine, StatusPill, TextButton, WidgetList, flagged, useStrings } from "@kit";
import { computerColor } from "@core";
import type { useShareComputers, ShareComputer } from "../data";
import strings from "../strings.en.json";
import s from "./keys.module.css";

/** First rows visible without expanding the preview. */
export const SHARE_COMPUTERS_SHOWN = 5;

function Computers({ rows, labels }: { rows: readonly ShareComputer[]; labels: readonly string[] }) {
  const t = useStrings(strings);
  return (
    <WidgetList label={t("share.compTitle")}>
      {rows.map((c) => {
        const color = computerColor(c);
        const region = c.region === "unknown" ? undefined : c.region;
        const place = flagged(region?.flag, [region?.city, region?.server].filter(Boolean).join(" · "));
        return (
          <li key={c.id} className={s.computerEntry} data-quiet-tags="">
            <Row gap={2} align="center" wrap={false}>
              <span className={s.computer}>
                <span className={s.computerName}>
                  <span className={s.swatch}>
                    {color ? <ComputerMark color={color} size="md" /> : <Icon name="computer" size="sm" tone="muted" />}
                  </span>
                  <bdi>{c.name}</bdi>
                </span>
                <span className={s.computerDetails}>
                  <RowNote>{[place, c.project].filter(Boolean).join(" · ")}</RowNote>
                </span>
              </span>
              <StatusPill
                plain
                dot
                columnLabels={labels}
                tone={c.status === "running" ? "ok" : c.status === "failed" || c.status === "reinstalled" ? "danger" : "neutral"}
              >
                {t(`share.computer.${c.status}`)}
              </StatusPill>
            </Row>
          </li>
        );
      })}
    </WidgetList>
  );
}

/** `locked`: the drawer is sending the share; Try again waits, like the rest of the form. */
export function ShareComputers({ realm, q, locked = false }: { realm: string | undefined; q: ReturnType<typeof useShareComputers>; locked?: boolean }) {
  const t = useStrings(strings);
  if (!realm || !/^[0-9a-f]{24}$/.test(realm)) return null;
  const later = <RowNote>{t("share.compLater")}</RowNote>;
  const unreadable = !q.isPending && (q.isError || !q.data);
  let body;
  if (q.isPending) {
    body = (
      <>
        <StatusLine><Spinner /> {t("share.compReading")}</StatusLine>
        {later}
      </>
    );
  } else if (unreadable) {
    body = (
      <Row gap={2} align="center" wrap>
        <RowNote>{t("share.compFailed")}</RowNote>
        <TextButton isDisabled={locked} onPress={() => void q.refetch()}>
          {t("share.compRetry")}
        </TextButton>
      </Row>
    );
  } else if (q.data.rows.length === 0) {
    body = <RowNote>{t("share.compNone")}</RowNote>;
  } else {
    const { rows, more } = q.data;
    // Reserve the same status width before and after expanding the preview.
    const labels = [...new Set(rows.map((c) => t(`share.computer.${c.status}`)))];
    const first = rows.slice(0, SHARE_COMPUTERS_SHOWN);
    const rest = rows.slice(SHARE_COMPUTERS_SHOWN);
    body = (
      <>
        <Computers rows={first} labels={labels} />
        {rest.length > 0 && (
          <Disclosure title={t("share.compAll", { count: rows.length })}>
            <Computers rows={rest} labels={labels} />
          </Disclosure>
        )}
        {more && <RowNote>{t("share.compMore")}</RowNote>}
        {later}
      </>
    );
  }
  const n = q.data && !q.isError ? q.data.rows.length : null;
  return (
    <FormSection
      title={t("share.compTitle")}
      description={
        unreadable
          ? t("share.compEvery")
          : n !== null && n > 0
            ? t(q.data?.more ? "share.compCountMore" : "share.compCount", { count: n })
            : undefined
      }
    >
      <div className={s.newCol} data-testid="share-computers">
        {body}
      </div>
    </FormSection>
  );
}
