// Share a realm: the computers the share reaches, by name, before Create. A realm share reaches
// every computer in the realm when it is used, so the list always ends with the computers added later, and a list
// that could not be read still says plainly what the share reaches.
import { ComputerRows, Disclosure, FormSection, Row, RowNote, Spinner, StatusLine, TextButton, useStrings } from "@kit";
import { hostEnv } from "@core";
import type { useShareComputers, ShareComputer } from "../data";
import strings from "../strings.en.json";
import s from "./keys.module.css";

/** First rows visible without expanding the preview. */
export const SHARE_COMPUTERS_SHOWN = 5;
const WEB = hostEnv().browserPage === true;
/** In the browser the folded list names this many. */
const NAMED = 3;

/** Each computer as the Hub's computer row: where it runs and its project under its name. `all`: the whole list, so the
 *  states of the first rows and of the rest start in one line. */
function Computers({ rows, all }: { rows: readonly ShareComputer[]; all: readonly ShareComputer[] }) {
  const t = useStrings(strings);
  return (
    <ComputerRows
      label={t("share.compTitle")}
      among={all.map((c) => c.status)}
      computers={rows.map((c) => {
        const region = c.region === "unknown" ? undefined : c.region;
        const place = [region?.city, region?.server, c.project].filter(Boolean).join(" · ");
        return { id: c.id, name: c.name, color: c.color, state: c.status, ...(place ? { place } : {}), ...(region?.flag && (region.city || region.server) ? { flag: region.flag } : {}) };
      })}
    />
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
    // Nothing is picked here: in the browser a longer list is one line with the first names, and opens.
    const folded = WEB && rows.length > 1;
    const first = folded ? [] : rows.slice(0, SHARE_COMPUTERS_SHOWN);
    const rest = rows.slice(first.length);
    body = (
      <>
        {first.length > 0 && <Computers rows={first} all={rows} />}
        {rest.length > 0 && (
          <Disclosure
            title={t("share.compAll", { count: rows.length })}
            {...(folded ? { aside: `${rows.slice(0, NAMED).map((c) => c.name).join(", ")}${rows.length > NAMED ? "…" : ""}` } : {})}
          >
            <Computers rows={rest} all={rows} />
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
