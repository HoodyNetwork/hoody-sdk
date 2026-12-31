// Copy with a new secret: same rights, realms and addresses, a new key. The source is re-read first and
// nothing is sent if it changed; then the same shown-once body as New key.
import {
  Button,
  DateField,
  Drawer,
  Form,
  SegmentedControl,
  TextField,
  useStrings,
} from "@kit";
import { useRef, useState } from "react";
import { useHasPassword, useRealm } from "../data";
import { copyableIn, copyBody, RID } from "../logic";
import strings from "../strings.en.json";
import type { CopyEnds, CopyInput, Key, Realm } from "../types";
import { useMintFlow } from "./mint-flow";
import { mintBanner, mintPhaseView, type MintFoot } from "./mint-phase";
import { PROOF_FIELD_CODES, TransferProof, grantsTransfer } from "./TransferProof";
import type { Catalogue } from "../types";
import { shownName } from "./webName";
import { enterSubmits } from "./words";
import s from "./keys.module.css";

export interface CopyKeyDrawerProps {
  source: Key;
  realms: readonly Realm[] | undefined;
  cat: Catalogue | null;
  onClose: () => void;
  onChanged: () => void;
}

export function CopyKeyDrawer({
  source,
  realms,
  cat,
  onClose,
  onChanged,
}: CopyKeyDrawerProps) {
  const t = useStrings(strings);
  const [input, setInput] = useState<CopyInput>({
    name: "",
    ends: "same",
    date: "",
  });
  const initial = useRef(JSON.stringify(input));
  const [error, setError] = useState<string | undefined>();
  const [nameError, setNameError] = useState<string | undefined>();
  const { realm } = useRealm();
  const flow = useMintFlow(cat, onChanged, `copy:${source.id}`);
  // A copy of a key that can move domains is made with the account password (only in its request, never kept).
  const needsProof = grantsTransfer(source.perms);
  const hasPassword = useHasPassword();
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState<string | undefined>(undefined);
  const phase = flow.phase;
  const sending = phase.kind === "sending";
  // "Same as the key it copies" cannot be sent for a key that has ended (the API refuses to copy a past end and asks
  // for a new one): said before the press, at the footer, and nothing is sent.
  const endedAt = source.endsAt ? Date.parse(source.endsAt) : NaN;
  const sameEnded = input.ends === "same" && endedAt <= Date.now();

  const submit = async () => {
    if (sameEnded) return;
    const r = copyBody(input, Date.now());
    if (r.errors) {
      // The name's own refusal shows at the name, so a refused character never stops the press with nothing said.
      setNameError(
        r.errors.name
          ? t(`e.name.${r.errors.name}` as "e.name.chars")
          : undefined,
      );
      setError(
        r.errors.date
          ? t(`e.date.${r.errors.date}` as "e.date.bad")
          : undefined,
      );
      return;
    }
    setError(undefined);
    setNameError(undefined);
    if (needsProof && hasPassword !== false && pw === "") {
      setPwError("required");
      return;
    }
    // Checked at send, against the realm the page shows now: the row that opened this drawer may be from another.
    if (!copyableIn(source, RID.test(realm) ? realm : undefined)) {
      flow.refuse("NOT_HERE");
      return;
    }
    const alias = typeof r.body.alias === "string" ? r.body.alias : null;
    const res = await flow.start({ kind: "copy", body: r.body, source, alias, ...(needsProof && pw !== "" ? { proof: pw } : {}) });
    // The name is taken (the flow sets no banner for it): said at the Name field, as New key does.
    if (res?.code === "DUPLICATE_ALIAS") setNameError(t("out.err.DUPLICATE_ALIAS"));
    // The password refused: said at its field; anything else ends its use here.
    if (res?.code && PROOF_FIELD_CODES.has(res.code)) setPwError(res.code);
    else setPw("");
  };

  // The kit Drawer asks first when typed input or a shown-once key would be lost; this runs once it is agreed.
  const request = (open: boolean) => {
    if (open) return;
    flow.wipe();
    onClose();
  };
  // The copy is a new key: its outcome names the copy, never the original (which was not touched).
  const banner = mintBanner(t, flow, input.name.trim() || t("cp.copyOf", { name: shownName(t, source, realms) }));
  const result = mintPhaseView(t, flow, realms, banner);

  let body;
  let foot: MintFoot = {};
  let title = t("cp.title", { name: shownName(t, source, realms) });
  if (result) {
    body = result.body;
    foot = result.foot;
    if (result.title) title = result.title;
  } else {
    body = (
      <div role="presentation" onKeyDown={enterSubmits(() => void submit())}>
        <Form onSubmit={() => void submit()}>
          <div className={s.newCol}>
            <TextField
              label={t("nk.name")}
              description={t("cp.nameH")}
              value={input.name}
              onChange={(v) => {
                setInput({ ...input, name: v });
                setNameError(undefined);
              }}
              isDisabled={sending}
              maxLength={254}
              errorMessage={nameError}
              focusOnError
            />
            <SegmentedControl<CopyEnds>
              label={t("nk.ends")}
              showLabel
              fullWidth
              value={input.ends}
              onChange={(v) => setInput({ ...input, ends: v })}
              isDisabled={sending}
              items={[
                { id: "same", label: t("nk.endsSameShort") },
                { id: "never", label: t("nk.endsNever") },
                { id: "90d", label: t("nk.ends90") },
                { id: "1y", label: t("nk.ends1y") },
                { id: "date", label: t("nk.endsDate") },
              ]}
            />
            {input.ends === "date" && (
              <DateField
                label={t("nk.endsOn")}
                value={input.date}
                onChange={(v) => setInput({ ...input, date: v })}
                description={t("nk.endsUtc")}
                errorMessage={error}
              />
            )}
          </div>
          {needsProof ? (
            <TransferProof
              hasPassword={hasPassword}
              value={pw}
              onChange={(v) => {
                setPw(v);
                setPwError(undefined);
              }}
              error={pwError}
            />
          ) : null}
        </Form>
      </div>
    );
    foot = {
      dirty: JSON.stringify(input) !== initial.current,
      busy: sending,
      outcome: banner,
      ...(sameEnded ? { reason: t("cp.endsEnded") } : {}),
      primary: (
        // The busy name says what the whole wait is (read, hold, copy request; the line under the form is gone).
        // It starts with the label (WCAG 2.5.3).
        <Button
          variant="primary"
          busy={sending}
          isDisabled={sameEnded}
          {...(sameEnded ? { disabledReason: t("cp.endsEnded") } : {})}
          aria-label={sending ? t("cp.goBusy") : undefined}
          onPress={() => void submit()}
        >
          {t("cp.go")}
        </Button>
      ),
    };
  }

  return (
    <Drawer overlayId="keys-copy-drawer" resizeKey="keys-copy"
      isOpen
      onOpenChange={request}
      title={title}
      // What a copy is, in the header while the form shows (the header line, not a body paragraph).
      {...(result ? {} : { subtitle: t("cp.intro") })}
      size={result ? "sm" : "md"} height="fit"
      {...foot}
      {...(phase.kind === "shown"
        ? { discardText: t("sh.closeAsk"), discardLabel: t("sh.closeNow") }
        : {})}
    >
      {body}
    </Drawer>
  );
}
