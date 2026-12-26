// New key: the key's fields (KeyFields), and "This key" docked on the footer: the
// body the press sends (draftBody), so the summary says what is made. The footer's reason names what still stops the
// key (the name first). The result replaces the body: the key shown once, or the plain words for an unknown outcome.
// The secret is wiped on close.
import { Button, Drawer, Form, RowNote, useStrings } from "@kit";
import { useState } from "react";
import { useHasPassword } from "../data";
import { pageFaq } from "../faq";
import { draftBody, inRealmBody, newForm, RID, toBody } from "../logic";
import strings from "../strings.en.json";
import type { Catalogue, NewKeyForm, Realm } from "../types";
import { KeyFields } from "./KeyFields";
import { keyFacts } from "./KeySummary";
import { PROOF_FIELD_CODES, TRANSFER_RIGHT, TransferProof } from "./TransferProof";
import { useMintFlow } from "./mint-flow";
import { mintBanner, mintPhaseView, type MintFoot } from "./mint-phase";
import { realmName, enterSubmits, type K } from "./words";

export interface NewKeyDrawerProps {
  realms: readonly Realm[] | undefined;
  /** 'all' or the realm the shell shows. */
  realm: string;
  cat: Catalogue | null;
  onClose: () => void;
  onChanged: () => void;
}

export function NewKeyDrawer({
  realms,
  realm,
  cat,
  onClose,
  onChanged,
}: NewKeyDrawerProps) {
  const t = useStrings(strings);
  const bound = RID.test(realm);
  const [form, setForm] = useState<NewKeyForm>(() => newForm(realm));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState(false);
  const flow = useMintFlow(cat, onChanged);
  // A key that can move domains is made with the account password (never kept beyond this drawer and its request).
  const hasPassword = useHasPassword();
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState<string | undefined>(undefined);
  const needsProof = form.access === "choose" && form.rights.includes(TRANSFER_RIGHT);
  // The refusal or failure a field changed after: it is about the values sent, so the footer says what stops the key
  // now. A later answer is a new banner and shows; one that may have gone through (pending) is never hidden.
  const [answered, setAnswered] = useState<typeof flow.banner>(null);
  /** Sets a field; an updater gets the field's latest value (edits made while an await ran are kept). */
  const set = <F extends keyof NewKeyForm>(
    k: F,
    v: NewKeyForm[F] | ((cur: NewKeyForm[F]) => NewKeyForm[F]),
  ) => {
    setTouched(true);
    setAnswered(flow.banner?.kind === "pending" ? null : flow.banner);
    setForm((f) => ({
      ...f,
      [k]:
        typeof v === "function"
          ? (v as (cur: NewKeyForm[F]) => NewKeyForm[F])(f[k])
          : v,
    }));
    setErrors((e) =>
      k in e
        ? Object.fromEntries(Object.entries(e).filter(([x]) => x !== k))
        : e,
    );
  };
  const phase = flow.phase;
  const sending = phase.kind === "sending";
  const shown = phase.kind === "shown";
  const submit = async () => {
    const r = toBody(form, cat, Date.now());
    if (r.errors) {
      setErrors(r.errors);
      return;
    }
    setErrors({});
    if (needsProof && hasPassword !== false && pw === "") {
      setPwError("required");
      return;
    }
    if (bound && !inRealmBody(r.body, realm)) {
      flow.refuse("REALM_SCOPE");
      return;
    }
    const res = await flow.start({
      kind: "create",
      body: r.body,
      ...(needsProof && pw !== "" ? { proof: pw } : {}),
      alias: r.body.alias ?? null,
    });
    if (res?.code === "DUPLICATE_ALIAS") setErrors({ name: "dup" });
    // The password refused: said at its field (typed again there); anything else ends its use here.
    if (res?.code && PROOF_FIELD_CODES.has(res.code)) setPwError(res.code);
    else setPw("");
  };

  // The kit Drawer asks first when typed input or a shown-once key would be lost; this runs once it is agreed.
  const request = (open: boolean) => {
    if (open) return;
    flow.wipe();
    onClose();
  };

  // Compact one-line summary in the footer (works · access · ends), keeping the body free of a sticky summary plate.
  const draft = draftBody(form, cat, Date.now());
  const summaryFacts = keyFacts(t, draft.body, { cat, realms, ends: form.ends, errors: draft.errors });
  // No right ticked yet is the footer's reason, never one of its facts.
  const footerMeta = (["works", "access", "ends"] as const)
    .filter((id) => !(id === "access" && draft.errors.rights))
    .map((id) => summaryFacts.find((f) => f.id === id)?.value)
    .filter(Boolean)
    .join(" · ");
  // What still stops the key, in the form's order (the name first): the footer names it until a press marks the field.
  const stop = ["name", "realms", "realmDraft", "date", "ips", "rights", "delegate"].find((f) => draft.errors[f]);
  const stopShown = stop !== undefined && errors[stop] !== undefined;
  const banner =
    flow.banner && flow.banner === answered && phase.kind === "form"
      ? undefined
      : mintBanner(t, flow, form.name.trim() || t("unnamed"));
  const result = mintPhaseView(t, flow, realms, banner);

  let body;
  let foot: MintFoot = {};
  let title = t("nk.title");
  let sub: string | undefined = bound
    ? t("nk.madeIn", { realm: realmName(realms, realm) })
    : t("nk.sub");
  if (result) {
    body = result.body;
    foot = result.foot;
    if (result.title) {
      title = result.title;
      sub = undefined;
    }
  } else {
    body = (
      <div role="presentation" onKeyDown={enterSubmits(() => void submit())}>
        <Form onSubmit={() => void submit()} busy={sending}>
          <KeyFields
            form={form}
            set={set}
            errors={errors}
            cat={cat}
            realms={realms}
            realm={realm}
            sending={sending}
            realmsFaq={pageFaq(t).byId.realms}
            rightsFaq={pageFaq(t).byId.rights}
          />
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
      dirty: touched,
      busy: sending,
      outcome: banner,
      secondary: footerMeta ? <RowNote>{footerMeta}</RowNote> : undefined,
      ...(stop && !stopShown && !sending ? { reason: t(`e.${stop}.${draft.errors[stop]}` as K) } : {}),
      primary: (
        <Button variant="primary" icon="key" busy={sending} onPress={() => void submit()}>
          {sending ? t("nk.sending") : t("nk.go")}
        </Button>
      ),
    };
  }

  return (
    <Drawer overlayId="keys-new-drawer" resizeKey="keys-new"
      isOpen
      onOpenChange={request}
      title={title}
      subtitle={sub}
      size={result ? "sm" : "md"}
      height={result ? "fit" : undefined}
      reasonIcon={foot.reason ? "info" : undefined}
      {...foot}
      {...(shown
        ? { discardText: t("sh.closeAsk"), discardLabel: t("sh.closeNow") }
        : {})}
    >
      {body}
    </Drawer>
  );
}
