// The band for this page's held key changes that no row can show: a key no longer listed, or a hold an
// older build left that names no key. No read proves one, so Check again only reads the list again (a key listed
// again takes its hold to its row), and the person's warned Stop tracking frees exactly the holds the band showed
// when it was asked (data.ts useUnshownHolds, core's warned release); one that moved meanwhile stays, with a note.
// Shown on every tab.
import { HeldBand, useStrings } from "@kit";
import { useState } from "react";
import type { UnshownHold } from "../data";
import strings from "../strings.en.json";

export function UnshownHolds({ holds, onCheck, onDismiss }: {
  holds: readonly UnshownHold[];
  onCheck: () => unknown;
  onDismiss: (shown: readonly UnshownHold[]) => Promise<boolean>;
}) {
  const t = useStrings(strings);
  // What the last Stop tracking found when a hold moved while the person was asked: on the band, which stays while
  // any hold is left (never a toast: the band is where the result belongs).
  const [note, setNote] = useState<string | undefined>(undefined);
  if (holds.length === 0) return null;
  // The band's identity: the tokens it shows. Another set taking its place closes an open question (its confirm
  // then frees nothing).
  const attempt = holds.map((h) => h.row.hold).join(" ");
  const shown = holds;
  return (
    <HeldBand
      text={t("held.unshown")}
      readOnly={false}
      onCheck={onCheck}
      onDismiss={async () => {
        const all = await onDismiss(shown);
        setNote(all ? undefined : t("held.unshownNotAll"));
      }}
      note={note}
      overlayId="keys-unshown-holds-dismiss"
      dismissBody={t("dismiss.body")}
      attempt={attempt}
    />
  );
}
