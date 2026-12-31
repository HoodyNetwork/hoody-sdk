// Edit a key: New key's fields, opened as the key is (logic.ts editForm), and "What will change" docked on the footer
// once something has (the changed groups, read from the body the form would send). Save sends only the groups changed, once
// (KeysTab owns the send and its held state); the drawer closes on done or on an outcome that may have gone through,
// and stays open with the reason when nothing changed. The key's secret is never read, shown or sent.
import {
  Button,
  Drawer,
  Form,
  Outcome,
  Row,
  RowNote,
  useStrings,
} from "@kit";
import { hostEnv } from "@core";
import { useEffect, useRef, useState } from "react";
import { useHasPassword, type Change } from "../data";
import { pageFaq } from "../faq";
import { editBody, editDraft, editForm, guardedEdit, keptLeaves, rebaseEdit, rebaseIps, type Body } from "../logic";
import strings from "../strings.en.json";
import type { Catalogue, Key, NewKeyForm, Realm } from "../types";
import { KeyFields, type SetField } from "./KeyFields";
import { ESCALATION_FIELDS, PROOF_FIELD_CODES, TransferProof, grantsTransfer } from "./TransferProof";
import { outcomeText, enterSubmits } from "./words";

export interface EditKeyDrawerProps {
  k: Key;
  realms: readonly Realm[] | undefined;
  cat: Catalogue | null;
  onClose: () => void;
  /** Sends the body once; the tab closes the drawer on done or pending. `fresh`: the key as read again before the send,
   *  when it had changed elsewhere since the drawer opened (EDIT_CHANGED, nothing sent). */
  /** `pw`: the account password, for an edit the API counts on a key that can move domains (only in that request). */
  onSave: (body: Body, pw?: string) => Promise<Change & { fresh?: Key }>;
}

export function EditKeyDrawer({ k, realms, cat: catNow, onClose, onSave }: EditKeyDrawerProps) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  // The catalogue the form was opened with stays its catalogue: a key opened without one shows Full for whatever it
  // holds (locked), and a catalogue that loads later must not unlock a comparison made without it.
  const [cat] = useState(catNow);
  // The key the form compares with, and its form: the key as opened, or as read again when it changed elsewhere.
  const [base, setBase] = useState<{ key: Key; form: NewKeyForm }>(() => ({ key: k, form: editForm(k, cat) }));
  const before = base.form;
  const [form, setForm] = useState<NewKeyForm>(before);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState<Change | null>(null);
  const once = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    // Set again on setup: a remount (StrictMode replays effects) keeps the ref but ran the cleanup.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const set: SetField = (f, v) => {
    setForm((cur) => ({
      ...cur,
      [f]: typeof v === "function" ? (v as (x: unknown) => unknown)(cur[f]) : v,
    }));
    setErrors((e) =>
      f in e ? Object.fromEntries(Object.entries(e).filter(([x]) => x !== f)) : e,
    );
    // A refusal is about the values Save sent: once a field changes, the footer says what Save would do now.
    setBanner(null);
  };
  // What Save would send now, what still stops it, and the groups changed (the summary reads all three).
  // Stored rights the boxes cannot show stay in the tree Save sends (keptLeaves); the summary counts from what it holds.
  const keep = keptLeaves(base.key, cat);
  const now = editDraft(before, form, cat, Date.now(), keep);
  const groups = now.groups;
  // A realm id typed and not added: Save stays offered, and says to add or clear it (editBody), never drops it.
  const draft = form.worksIn === "pick" && !!form.realmDraft?.trim();
  const nothing = !groups.length && !draft;
  // An edit in a field the API counts as widening that leaves the key able to move domains (the right added, or kept):
  // the password. Taking the right away, or a pause, needs none.
  const hasPassword = useHasPassword();
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState<string | undefined>(undefined);
  const touches = (b: Body | undefined) => !!b && ESCALATION_FIELDS.some((f) => (b as Record<string, unknown>)[f] !== undefined);
  const keeps = (b: Body | undefined) => grantsTransfer(b?.permissions !== undefined ? b.permissions : base.key.perms);
  const needsProof = touches(now.body) && keeps(now.body);

  const submit = async () => {
    if (once.current || (!groups.length && !draft)) return;
    const r = editBody(before, form, cat, Date.now(), keep);
    if (r.errors) {
      setErrors(r.errors);
      return;
    }
    const proofNeeded = touches(r.body) && keeps(r.body);
    if (proofNeeded && hasPassword !== false && pw === "") {
      setPwError("required");
      return;
    }
    once.current = true;
    setErrors({});
    setBanner(null);
    setSending(true);
    try {
      const res = await onSave(r.body, proofNeeded && pw !== "" ? pw : undefined);
      // The password refused: said at its field (typed again there); anything else ends its use here.
      if (res.code && PROOF_FIELD_CODES.has(res.code)) setPwError(res.code);
      else setPw("");
      if (!mounted.current) return;
      // The 2FA prompt was cancelled: nothing was sent, the form stays as it was.
      if (res.cancelled) return;
      if (res.code === "DUPLICATE_ALIAS") setErrors({ name: "dup" });
      else {
        // Changed elsewhere since it opened: the form is the key as it is now with the person's changes on top, so a
        // second Save sends those changes, never a revert of the other change.
        const fresh = res.fresh;
        if (res.code === "EDIT_CHANGED" && fresh) {
          const freshForm = editForm(fresh, cat);
          setBase({ key: fresh, form: freshForm });
          setForm((cur) => rebaseEdit(before, cur, freshForm));
          // Two address changes that cannot be put together: the form shows the key's own, and the banner says so.
          if (!rebaseIps(before.ips, form.ips, freshForm.ips).kept) {
            setBanner({ ...res, code: "EDIT_CHANGED_IPS" });
            return;
          }
        }
        setBanner(res);
      }
    } finally {
      once.current = false;
      if (mounted.current) setSending(false);
    }
  };

  const discard = () => {
    setForm(before);
    setErrors({});
    setBanner(null);
    setPw("");
    setPwError(undefined);
  };
  const dirtyCount = groups.length || (draft ? 1 : 0);

  const outcome = banner ? (
    <Outcome
      wrap
      outcome={banner.outcome === "not_sent" ? "not_sent" : "failed"}
      detail={outcomeText(t, banner, k.name || t("unnamed"), false)}
    />
  ) : undefined;

  return (
    <Drawer overlayId="keys-edit-drawer" resizeKey="keys-edit"
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={t("ed.title", { name: k.name || t("unnamed") })}
      subtitle={t(web ? "ed.subWeb" : "ed.sub")}
      size="md"
      dirty={!nothing}
      busy={sending}
      outcome={outcome}
      // Save always stands in the foot: off and saying why while clean; when dirty, with the change count and the 2FA note.
      // On the web Cancel stays beside it and asks before it drops a change; the terminal has Discard there.
      reasonIcon={guardedEdit(groups) ? "lock" : undefined}
      reason={guardedEdit(groups) ? t("ed.guard") : nothing ? t("ed.none") : web ? t("ed.unsaved", { count: dirtyCount }) : undefined}
      cancel={web ? t("action.cancel") : nothing ? t("action.close") : false}
      secondary={
        !nothing && !web ? (
          <Row gap={2} align="center" wrap>
            <div role="status">{/* reason: live count of unsaved changes */}
              <RowNote>{t("ed.unsaved", { count: dirtyCount })}</RowNote>
            </div>
            <Button variant="ghost" size="sm" isDisabled={sending} onPress={discard}>
              {t("ed.discard")}
            </Button>
          </Row>
        ) : undefined
      }
      primary={
        <Button
          variant="primary"
          busy={sending}
          isDisabled={nothing}
          disabledReason={nothing ? t("ed.none") : undefined}
          onPress={() => void submit()}
        >
          {sending ? t("ed.sending") : t("ed.go")}
        </Button>
      }
    >
      <div role="presentation" onKeyDown={enterSubmits(() => void submit())}>
        <Form onSubmit={() => void submit()} busy={sending}>
          <KeyFields
            form={form}
            set={set}
            errors={errors}
            cat={cat}
            realms={realms}
            realm="all"
            sending={sending}
            edit={{ limited: !k.allRealms }}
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
    </Drawer>
  );
}
