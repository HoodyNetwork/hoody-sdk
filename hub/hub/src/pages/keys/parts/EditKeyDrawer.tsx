// Edit a key: New key's fields, opened as the key is (logic.ts editForm), and "What will change" docked on the footer
// once something has (the changed groups, read from the body the form would send). Save sends only the groups changed, once
// (KeysTab owns the send and its held state); the drawer closes on done or on an outcome that may have gone through,
// and stays open with the reason when nothing changed. The key's secret is never read, shown or sent.
import {
  Button,
  Drawer,
  Form,
  Outcome,
  useStrings,
} from "@kit";
import { useEffect, useRef, useState } from "react";
import type { Change } from "../data";
import { pageFaq } from "../faq";
import { editBody, editDraft, editForm, guardedEdit, heldLeaves, keptLeaves, rebaseEdit, type Body } from "../logic";
import strings from "../strings.en.json";
import type { Catalogue, Key, NewKeyForm, Realm } from "../types";
import { KeyFields, type SetField } from "./KeyFields";
import { KeySummary, keyFacts } from "./KeySummary";
import { outcomeText, enterSubmits } from "./words";
import s from "./keys.module.css";

export interface EditKeyDrawerProps {
  k: Key;
  realms: readonly Realm[] | undefined;
  cat: Catalogue | null;
  onClose: () => void;
  /** Sends the body once; the tab closes the drawer on done or pending. `fresh`: the key as read again before the send,
   *  when it had changed elsewhere since the drawer opened (EDIT_CHANGED, nothing sent). */
  onSave: (body: Body) => Promise<Change & { fresh?: Key }>;
}

export function EditKeyDrawer({ k, realms, cat: catNow, onClose, onSave }: EditKeyDrawerProps) {
  const t = useStrings(strings);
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

  const submit = async () => {
    if (once.current || (!groups.length && !draft)) return;
    const r = editBody(before, form, cat, Date.now(), keep);
    if (r.errors) {
      setErrors(r.errors);
      return;
    }
    once.current = true;
    setErrors({});
    setBanner(null);
    setSending(true);
    try {
      const res = await onSave(r.body);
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
        }
        setBanner(res);
      }
    } finally {
      once.current = false;
      if (mounted.current) setSending(false);
    }
  };

  // Only the changed groups.
  const facts = keyFacts(t, now.body, {
    cat,
    realms,
    ends: form.ends,
    errors: now.errors,
    before,
    held: heldLeaves(base.key),
    // A realm id typed and not added stops Save: Works in says so even when the realms did not change.
    only: draft && !groups.includes("realms") ? [...groups, "realms"] : groups,
  });

  const outcome = banner ? (
    <Outcome
      wrap
      outcome={banner.outcome === "not_sent" ? "not_sent" : "failed"}
      detail={outcomeText(t, banner, k.name || t("unnamed"), false)}
    />
  ) : undefined;

  return (
    <Drawer resizeKey="keys-edit"
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={t("ed.title", { name: k.name || t("unnamed") })}
      subtitle={t("ed.sub")}
      size="md"
      dirty={groups.length > 0 || draft}
      busy={sending}
      outcome={outcome}
      // What Save may ask for: a change to what the key can do, where or until when can need the 2FA code. With
      // nothing changed, the reason says so (Save is off).
      reason={guardedEdit(groups) ? t("ed.guard") : nothing ? t("ed.none") : undefined}
      secondary={
        <span
          className={s.help}
          role="status" // reason: live count of the changes Save would send (empty until one)
        >
          {groups.length ? t("ed.changes", { count: groups.length }) : ""}
        </span>
      }
      primary={
        <Button
          variant="primary"
          busy={sending}
          isDisabled={nothing}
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
          {facts.length > 0 && <KeySummary title={t("ed.sumTitle")} facts={facts} />}
        </Form>
      </div>
    </Drawer>
  );
}
