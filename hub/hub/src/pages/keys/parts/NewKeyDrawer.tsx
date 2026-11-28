// New key: basics on the left, access on the right (one column on a narrow drawer). The result replaces the
// body: the key shown once, or the plain words for an unknown outcome. The secret is wiped on close.
import { Button, Drawer, Form, useStrings } from "@kit";
import { useState } from "react";
import { pageFaq } from "../faq";
import { inRealmBody, newForm, RID, toBody } from "../logic";
import strings from "../strings.en.json";
import type { Catalogue, NewKeyForm, Realm } from "../types";
import { KeyFields } from "./KeyFields";
import { useMintFlow } from "./mint-flow";
import { mintBanner, mintPhaseView, type MintFoot } from "./mint-phase";
import { realmName } from "./words";
import { enterSubmits } from "./words";
import s from "./keys.module.css";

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
  /** Sets a field; an updater gets the field's latest value (edits made while an await ran are kept). */
  const set = <F extends keyof NewKeyForm>(
    k: F,
    v: NewKeyForm[F] | ((cur: NewKeyForm[F]) => NewKeyForm[F]),
  ) => {
    setTouched(true);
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
    if (bound && !inRealmBody(r.body, realm)) {
      flow.refuse("REALM_SCOPE");
      return;
    }
    const res = await flow.start({
      kind: "create",
      body: r.body,
      alias: r.body.alias ?? null,
    });
    if (res?.code === "DUPLICATE_ALIAS") setErrors({ name: "dup" });
  };

  // The kit Drawer asks first when typed input or a shown-once key would be lost; this runs once it is agreed.
  const request = (open: boolean) => {
    if (open) return;
    flow.wipe();
    onClose();
  };

  const banner = mintBanner(t, flow, form.name.trim() || t("unnamed"));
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
        <Form onSubmit={() => void submit()} busy={sending} className={s.newForm}>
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
        </Form>
      </div>
    );
    foot = {
      dirty: touched,
      busy: sending,
      outcome: banner,
      primary: (
        <Button variant="primary" busy={sending} onPress={() => void submit()}>
          {sending ? t("nk.sending") : t("nk.go")}
        </Button>
      ),
    };
  }

  return (
    <Drawer resizeKey="keys-new"
      isOpen
      onOpenChange={request}
      title={title}
      subtitle={sub}
      size="md"
      {...foot}
      {...(shown
        ? { discardText: t("sh.closeAsk"), discardLabel: t("sh.closeNow") }
        : {})}
    >
      {body}
    </Drawer>
  );
}
